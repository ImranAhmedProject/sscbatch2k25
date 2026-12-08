import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MAINTENANCE } from "@/lib/constants";
import { diffMaintenance, maintenanceHeaders, retryAfterSeconds, toMaintenance, verdict } from "@/lib/maintenance";
import type { MaintenanceSettings } from "@/lib/types";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const s = (stringValue: string) => ({ stringValue });
const b = (booleanValue: boolean) => ({ booleanValue });
const t = (timestampValue: string) => ({ timestampValue });
const NAME = "projects/p/databases/(default)/documents/siteSettings/maintenance";
const closedDoc = (over: Record<string, unknown> = {}) => ({
  name: NAME,
  fields: { enabled: b(true), reasonType: s("upgrade"), reason: s("ওয়েবসাইট আপগ্রেড"), title: s("সাইট বন্ধ আছে"), message: s("কাজ চলছে"), estimatedResumeAt: t("2030-01-01T10:00:00Z"), updatedAt: t("2029-12-31T10:00:00Z"), ...over },
});
const openDoc = () => closedDoc({ enabled: b(false) });

const settings = (over: Partial<MaintenanceSettings> = {}): MaintenanceSettings => ({ ...DEFAULT_MAINTENANCE, enabled: true, ...over });

describe("toMaintenance (document → settings)", () => {
  it("falls back to the defaults for a missing document or empty fields", () => {
    expect(toMaintenance(undefined)).toEqual({ ...DEFAULT_MAINTENANCE, reasonType: "other", message: "" });
    const empty = toMaintenance({});
    expect(empty.enabled).toBe(false);
    expect(empty.title).toBe(DEFAULT_MAINTENANCE.title);
    expect(empty.reason).toBe(DEFAULT_MAINTENANCE.reason);
    expect(empty.message).toBe("");
    expect(empty.estimatedResumeAt).toBeNull();
  });

  it("reads every field and normalises the reopening time to ISO (UTC)", () => {
    const m = toMaintenance({ enabled: true, reasonType: "security", reason: " নিরাপত্তার কাজ ", title: "বন্ধ", message: "বিবরণ", estimatedResumeAt: "2030-01-01T16:00:00+06:00", updatedAt: "2029-12-31T00:00:00Z" });
    expect(m).toEqual({ enabled: true, reasonType: "security", reason: "নিরাপত্তার কাজ", title: "বন্ধ", message: "বিবরণ", estimatedResumeAt: "2030-01-01T10:00:00.000Z", updatedAt: "2029-12-31T00:00:00.000Z" });
  });

  it("closes the site only for a real boolean true", () => {
    for (const enabled of ["true", 1, "yes", null, undefined]) expect(toMaintenance({ enabled }).enabled).toBe(false);
    expect(toMaintenance({ enabled: true }).enabled).toBe(true);
  });

  it("uses the label of the kind when the reason text is missing, and 'other' for an unknown kind", () => {
    expect(toMaintenance({ reasonType: "server" }).reason).toBe("সার্ভার রক্ষণাবেক্ষণ");
    expect(toMaintenance({ reasonType: "nonsense" }).reasonType).toBe("other");
  });

  it("ignores a reopening time that is not a date and never shows more than the rules allow", () => {
    expect(toMaintenance({ estimatedResumeAt: "soon" }).estimatedResumeAt).toBeNull();
    expect(toMaintenance({ estimatedResumeAt: 12345 }).estimatedResumeAt).toBeNull();
    expect(toMaintenance({ title: "ক".repeat(1000), message: "খ".repeat(5000) }).title).toHaveLength(300);
    expect(toMaintenance({ title: "ক".repeat(1000), message: "খ".repeat(5000) }).message).toHaveLength(2400);
  });
});

describe("retryAfterSeconds", () => {
  const now = Date.parse("2030-01-01T00:00:00Z");
  it("is null when nobody promised a time", () => {
    expect(retryAfterSeconds(null, now)).toBeNull();
    expect(retryAfterSeconds(undefined, now)).toBeNull();
    expect(retryAfterSeconds("not a date", now)).toBeNull();
  });
  it("counts the seconds to the estimate, between one minute and one day", () => {
    expect(retryAfterSeconds("2030-01-01T02:00:00Z", now)).toBe(7200);
    expect(retryAfterSeconds("2030-01-01T00:00:10Z", now)).toBe(60);
    expect(retryAfterSeconds("2030-03-01T00:00:00Z", now)).toBe(86_400);
  });
  it("asks to come back in five minutes when the estimate has passed but the work goes on", () => {
    expect(retryAfterSeconds("2029-12-31T23:00:00Z", now)).toBe(300);
  });
});

describe("maintenanceHeaders", () => {
  it("never allows caching or indexing, and says Retry-After only when there is an estimate", () => {
    const withTime = maintenanceHeaders(settings({ estimatedResumeAt: "2030-01-01T02:00:00Z" }), Date.parse("2030-01-01T00:00:00Z"));
    expect(withTime["cache-control"]).toContain("no-store");
    expect(withTime["x-robots-tag"]).toBe("noindex, nofollow, noarchive");
    expect(withTime["retry-after"]).toBe("7200");
    const without = maintenanceHeaders(settings());
    expect(without["retry-after"]).toBeUndefined();
    expect(maintenanceHeaders(null)["retry-after"]).toBeUndefined();
  });
  it("lets the caller add or override headers", () => {
    expect(maintenanceHeaders(null, Date.now(), { "retry-after": "30" })["retry-after"]).toBe("30");
  });
});

describe("verdict (what the gate does with an answer)", () => {
  it("closes the site when the state says so and leaves it open otherwise", () => {
    expect(verdict({ ok: true, settings: settings(), source: "live" }, false).block).toBe(true);
    expect(verdict({ ok: true, settings: settings({ enabled: false }), source: "live" }, false).block).toBe(false);
    expect(verdict({ ok: true, settings: settings(), source: "last-known" }, false)).toMatchObject({ block: true, source: "last-known" });
  });
  it("never treats an unreadable state as a quiet 'off': it is marked unavailable, and MAINTENANCE_FAIL_MODE=closed closes the site", () => {
    expect(verdict({ ok: false, error: "x" }, false)).toEqual({ block: false, settings: null, source: "unavailable" });
    expect(verdict({ ok: false, error: "x" }, true)).toEqual({ block: true, settings: null, source: "unavailable" });
  });
});

describe("diffMaintenance (audit lines)", () => {
  const before = settings({ enabled: false, estimatedResumeAt: null });
  it("logs nothing when nothing changed", () => {
    expect(diffMaintenance(before, { ...before })).toEqual([]);
  });
  it("logs closing and opening the site", () => {
    expect(diffMaintenance(before, { ...before, enabled: true }).map((l) => l.action)).toEqual(["maintenance-enable"]);
    expect(diffMaintenance({ ...before, enabled: true }, { ...before, enabled: false }).map((l) => l.action)).toEqual(["maintenance-disable"]);
  });
  it("logs a reworded message and a changed reopening time separately", () => {
    const lines = diffMaintenance({ ...before, enabled: true }, { ...before, enabled: true, title: "নতুন শিরোনাম", estimatedResumeAt: "2030-01-01T10:00:00.000Z" });
    expect(lines.map((l) => l.action)).toEqual(["maintenance-message", "maintenance-eta"]);
    expect(lines[0].target).toContain("নতুন শিরোনাম");
    expect(lines[1].target).toContain("নেই →");
  });
  it("says so when the reopening time is removed, and keeps every target within the audit limit", () => {
    const lines = diffMaintenance({ ...before, estimatedResumeAt: "2030-01-01T10:00:00.000Z" }, { ...before, estimatedResumeAt: null, title: "ক".repeat(500) });
    expect(lines.find((l) => l.action === "maintenance-eta")?.target).toContain("সময় মুছে ফেলা হয়েছে");
    for (const l of lines) expect(l.target.length).toBeLessThanOrEqual(200);
  });
});

describe("readMaintenance (always fresh, never silently 'off')", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  const load = () => import("@/lib/maintenance");

  it("asks Firestore for siteSettings/maintenance with no-store and none of the ISR caching options", async () => {
    fetchMock.mockResolvedValueOnce(json(closedDoc()));
    const { readMaintenance } = await load();
    const check = await readMaintenance();
    expect(check).toMatchObject({ ok: true, source: "live" });
    expect(check.ok && check.settings.enabled).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/documents/siteSettings/maintenance?key=");
    expect(init.cache).toBe("no-store");
    expect(init.next).toBeUndefined();
  });

  it("reads the newest state on every call, so closing and reopening take effect at once", async () => {
    fetchMock.mockResolvedValueOnce(json(closedDoc())).mockResolvedValueOnce(json(openDoc())).mockResolvedValueOnce(json(closedDoc()));
    const { readMaintenance } = await load();
    const seen: boolean[] = [];
    for (let i = 0; i < 3; i++) {
      const c = await readMaintenance();
      seen.push(c.ok && c.settings.enabled);
    }
    expect(seen).toEqual([true, false, true]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("treats a missing document as 'never configured': the site is open", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { status: "NOT_FOUND" } }, 404));
    const { readMaintenance } = await load();
    const c = await readMaintenance();
    expect(c.ok && c.settings.enabled).toBe(false);
  });

  it("lets requests that arrive during a read share its answer", async () => {
    let release: (r: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (release = resolve)));
    const { readMaintenance } = await load();
    const both = Promise.all([readMaintenance(), readMaintenance(), readMaintenance()]);
    release(json(closedDoc()));
    const results = await both;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r.ok && r.settings.enabled)).toBe(true);
  });

  it("reports a refusal (403) as a failure, without retrying, and never as 'off'", async () => {
    fetchMock.mockResolvedValue(json({ error: { status: "PERMISSION_DENIED" } }, 403));
    const { readMaintenance } = await load();
    const c = await readMaintenance();
    expect(c).toEqual({ ok: false, error: "Firestore answered 403" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once on a server error or a network error before giving up", async () => {
    fetchMock.mockResolvedValue(json({}, 503));
    const { readMaintenance } = await load();
    const pending = readMaintenance();
    await vi.advanceTimersByTimeAsync(500);
    expect(await pending).toEqual({ ok: false, error: "Firestore answered 503" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up after the time limit instead of holding every visitor", async () => {
    fetchMock.mockImplementation(
      (_url: string, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))),
    );
    const { readMaintenance } = await load();
    const pending = readMaintenance();
    await vi.advanceTimersByTimeAsync(2600);
    expect(await pending).toMatchObject({ ok: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to the last good answer (marked last-known) while Firestore is unreachable", async () => {
    fetchMock.mockResolvedValueOnce(json(closedDoc())).mockResolvedValue(json({}, 500));
    const { readMaintenance } = await load();
    expect(await readMaintenance()).toMatchObject({ ok: true, source: "live" });
    const pending = readMaintenance();
    await vi.advanceTimersByTimeAsync(500);
    const c = await pending;
    expect(c).toMatchObject({ ok: true, source: "last-known" });
    expect(c.ok && c.settings.enabled).toBe(true);
  });

  it("does not hammer a failing Firestore: later calls are answered from memory for a few seconds", async () => {
    fetchMock.mockResolvedValue(json({}, 403));
    const { readMaintenance } = await load();
    await readMaintenance();
    await readMaintenance();
    await readMaintenance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(6000);
    await readMaintenance();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("can reuse an answer for a short time when MAINTENANCE_CACHE_MS is set (it is off by default)", async () => {
    vi.stubEnv("MAINTENANCE_CACHE_MS", "5000");
    fetchMock.mockImplementation(async () => json(closedDoc())); // a fresh Response each time: a body can be read only once
    const { readMaintenance } = await load();
    await readMaintenance();
    await readMaintenance();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5100);
    await readMaintenance();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reads MAINTENANCE_FAIL_MODE: open unless it says closed", async () => {
    const { failsClosed } = await load();
    expect(failsClosed()).toBe(false);
    vi.stubEnv("MAINTENANCE_FAIL_MODE", " Closed ");
    expect(failsClosed()).toBe(true);
  });
});
