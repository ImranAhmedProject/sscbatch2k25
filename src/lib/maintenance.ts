/**
 * Everything the maintenance gate knows: how `siteSettings/maintenance` is read on the server, and the few pure helpers
 * around it (response headers, the Retry-After value, the audit lines of a change).
 *
 * Why this is NOT `getDocument()` or `getSettings()` from server-data.ts: those are cached for minutes (ISR). A gate that
 * answered with a five-minute-old state would keep letting visitors in after "close" and keep them out after "reopen".
 * `readMaintenance()` asks Firestore on every request with `cache: "no-store"`. It runs in the Edge middleware and in the
 * maintenance page, so it uses nothing but `fetch` and the Firestore REST format (no Firebase SDK, no Node-only APIs).
 *
 * If Firestore cannot be reached the failure is never reported as "maintenance is off": see `verdict()`.
 */
import { firebaseConfig, firestoreRestBase } from "./config";
import { DEFAULT_MAINTENANCE, MAINTENANCE_LIMITS, MAINTENANCE_REASONS } from "./constants";
import { decodeDoc } from "./firestore-rest";
import { dhaka, toDate } from "./format";
import type { MaintenanceReason, MaintenanceSettings } from "./types";

export const MAINTENANCE_PATH = "siteSettings/maintenance";

/* ---------- document → settings ---------- */

const REASONS = new Set<string>(MAINTENANCE_REASONS.map((r) => r.value));

/** The rules accept three times the form limits; whatever a document holds, the page never shows more than that. */
const HARD = { title: MAINTENANCE_LIMITS.title * 3, reason: MAINTENANCE_LIMITS.reason * 3, message: MAINTENANCE_LIMITS.message * 3 };

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

/** Reads a document leniently: a missing or odd field becomes the default, only `enabled === true` closes the site. */
export function toMaintenance(data: Record<string, unknown> | null | undefined): MaintenanceSettings {
  const d = data ?? {};
  const known = typeof d.reasonType === "string" && REASONS.has(d.reasonType);
  const reasonType = (known ? d.reasonType : "other") as MaintenanceReason;
  const label = known ? MAINTENANCE_REASONS.find((r) => r.value === reasonType)?.label : undefined;
  const resume = toDate(typeof d.estimatedResumeAt === "string" ? d.estimatedResumeAt : null);
  const updated = toDate(typeof d.updatedAt === "string" ? d.updatedAt : null);
  return {
    enabled: d.enabled === true,
    reasonType,
    reason: text(d.reason, HARD.reason) ?? label ?? DEFAULT_MAINTENANCE.reason,
    title: text(d.title, HARD.title) ?? DEFAULT_MAINTENANCE.title,
    message: typeof d.message === "string" ? d.message.trim().slice(0, HARD.message) : "",
    estimatedResumeAt: resume ? resume.toISOString() : null,
    updatedAt: updated ? updated.toISOString() : undefined,
  };
}

/* ---------- the dedicated reader ---------- */

export type MaintenanceCheck =
  | { ok: true; settings: MaintenanceSettings; source: "live" | "last-known" }
  | { ok: false; error: string };

const TIMEOUT_MS = 2500;
const RETRY_PAUSE_MS = 120;
/** After a failed read the next ones are answered from memory for a few seconds, so an outage cannot slow down every request. */
const COOL_DOWN_MS = 5_000;
/** How long the last good answer may stand in for a failed read. */
const LAST_KNOWN_MAX_AGE_MS = 10 * 60_000;
const MAX_CACHE_MS = 10_000;

let lastKnown: { settings: MaintenanceSettings; at: number } | null = null;
let lastFailure: { at: number; error: string } | null = null;
let inflight: Promise<MaintenanceCheck> | null = null;

class ReadError extends Error {
  constructor(message: string, public retryable: boolean) {
    super(message);
    this.name = "MaintenanceReadError";
  }
}

/**
 * Optional: MAINTENANCE_CACHE_MS lets the gate reuse an answer for up to that many milliseconds (at most 10 000). It is 0
 * unless you set it, which means every request asks Firestore. Raise it only to save reads on a very busy site.
 */
function cacheWindow(): number {
  const n = Number(process.env.MAINTENANCE_CACHE_MS);
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_CACHE_MS) : 0;
}

/** MAINTENANCE_FAIL_MODE=closed shows the maintenance page when the state cannot be read at all. The default is open. */
export const failsClosed = () => process.env.MAINTENANCE_FAIL_MODE?.trim().toLowerCase() === "closed";

async function fetchOnce(): Promise<MaintenanceSettings> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${firestoreRestBase()}/${MAINTENANCE_PATH}?key=${encodeURIComponent(firebaseConfig.apiKey)}`, {
      cache: "no-store",
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (res.status === 404) return { ...DEFAULT_MAINTENANCE }; // the document was never written: the site is simply open
    if (!res.ok) throw new ReadError(`Firestore answered ${res.status}`, res.status >= 500 || res.status === 429);
    return toMaintenance(decodeDoc(await res.json()).data);
  } catch (e) {
    if (e instanceof ReadError) throw e;
    if (controller.signal.aborted) throw new ReadError(`no answer within ${TIMEOUT_MS} ms`, false);
    throw new ReadError(e instanceof Error ? e.message : "network error", true);
  } finally {
    clearTimeout(timer);
  }
}

function fromMemory(error: string): MaintenanceCheck {
  if (lastKnown && Date.now() - lastKnown.at <= LAST_KNOWN_MAX_AGE_MS) return { ok: true, settings: lastKnown.settings, source: "last-known" };
  return { ok: false, error };
}

async function load(): Promise<MaintenanceCheck> {
  let error = "unknown error";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const settings = await fetchOnce();
      lastKnown = { settings, at: Date.now() };
      lastFailure = null;
      return { ok: true, settings, source: "live" };
    } catch (e) {
      const failure = e instanceof ReadError ? e : new ReadError(String(e), true);
      error = failure.message;
      if (!failure.retryable) break;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, RETRY_PAUSE_MS));
    }
  }
  lastFailure = { at: Date.now(), error };
  console.error(`[maintenance] could not read ${MAINTENANCE_PATH}: ${error}`);
  return fromMemory(error);
}

/**
 * The current maintenance state, straight from Firestore (never from a cache). Requests that arrive while a read is already
 * running share its answer. When Firestore cannot be read, the last good answer (up to ten minutes old) is used and marked
 * `last-known`; with no such answer the result is `{ ok: false }`, and the caller decides (see `verdict`).
 */
export function readMaintenance(): Promise<MaintenanceCheck> {
  const now = Date.now();
  const ttl = cacheWindow();
  if (ttl > 0 && lastKnown && now - lastKnown.at < ttl) return Promise.resolve({ ok: true, settings: lastKnown.settings, source: "live" });
  if (inflight) return inflight;
  if (lastFailure && now - lastFailure.at < COOL_DOWN_MS) return Promise.resolve(fromMemory(lastFailure.error));
  inflight = load().finally(() => {
    inflight = null;
  });
  return inflight;
}

/* ---------- what the gate does with an answer ---------- */

export type GateVerdict = { block: boolean; settings: MaintenanceSettings | null; source: "live" | "last-known" | "unavailable" };

/**
 * Turns a check into a decision. An answer that says "open" lets everybody in; an answer that says "closed" closes the
 * site. A failed read is the only case that needs a policy: by default the site stays open (the rest of the site keeps
 * working with cached pages too), marked `unavailable` so it is logged and visible in the response headers; with
 * MAINTENANCE_FAIL_MODE=closed the site shows the maintenance page instead. It is never silently treated as "off".
 */
export function verdict(check: MaintenanceCheck, closedOnFailure: boolean): GateVerdict {
  if (check.ok) return { block: check.settings.enabled, settings: check.settings, source: check.source };
  return { block: closedOnFailure, settings: null, source: "unavailable" };
}

/* ---------- response headers ---------- */

const RETRY_FLOOR = 60;
const RETRY_CEILING = 86_400;
const RETRY_OVERDUE = 300;

/**
 * Seconds for `Retry-After`, or null when nobody has promised a time (the header is then left out, never invented).
 * An estimate that has passed while the work goes on asks crawlers to come back in five minutes.
 */
export function retryAfterSeconds(resumeAt: string | null | undefined, now = Date.now()): number | null {
  const when = toDate(resumeAt);
  if (!when) return null;
  const left = Math.ceil((+when - now) / 1000);
  if (left <= 0) return RETRY_OVERDUE;
  return Math.min(RETRY_CEILING, Math.max(RETRY_FLOOR, left));
}

/** Headers of every response the gate sends: never cached, never indexed, and `Retry-After` only when there is a real estimate. */
export function maintenanceHeaders(settings: MaintenanceSettings | null, now = Date.now(), extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
    "x-robots-tag": "noindex, nofollow, noarchive",
    "x-maintenance": "on",
  };
  const seconds = retryAfterSeconds(settings?.estimatedResumeAt, now);
  if (seconds !== null) headers["retry-after"] = String(seconds);
  return { ...headers, ...extra };
}

/* ---------- audit lines ---------- */

export type AuditLine = { action: string; target: string };

/** The audit-log lines for a change: opened or closed, message reworded, reopening time changed (an empty list when nothing changed). */
export function diffMaintenance(before: MaintenanceSettings, after: MaintenanceSettings): AuditLine[] {
  const lines: AuditLine[] = [];
  if (before.enabled !== after.enabled) {
    lines.push(
      after.enabled
        ? { action: "maintenance-enable", target: after.estimatedResumeAt ? `${after.title} (খোলার আনুমানিক সময়: ${dhaka(after.estimatedResumeAt, true)})` : after.title }
        : { action: "maintenance-disable", target: "সাইট আবার সবার জন্য খোলা" },
    );
  }
  if (before.title !== after.title || before.reasonType !== after.reasonType || before.reason !== after.reason || before.message !== after.message) {
    lines.push({ action: "maintenance-message", target: `${after.reason}: ${after.title}` });
  }
  if ((before.estimatedResumeAt ?? null) !== (after.estimatedResumeAt ?? null)) {
    const old = before.estimatedResumeAt ? dhaka(before.estimatedResumeAt, true) : "নেই";
    const next = after.estimatedResumeAt ? dhaka(after.estimatedResumeAt, true) : "সময় মুছে ফেলা হয়েছে";
    lines.push({ action: "maintenance-eta", target: `${old} → ${next}` });
  }
  return lines.map((l) => ({ ...l, target: l.target.slice(0, 200) }));
}
