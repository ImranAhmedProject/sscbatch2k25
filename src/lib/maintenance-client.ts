"use client";
/**
 * The admin panel's access to `siteSettings/maintenance`. Screens call these functions and never touch Firestore for it
 * themselves, so reading, writing, the audit trail and the shape of the form live in one place.
 * (Visitors never come through here: the gate reads the document on the server, see lib/maintenance.ts.)
 */
import { Timestamp, doc, getDocFromServer, onSnapshot, serverTimestamp, setDoc, type DocumentSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { DEFAULT_MAINTENANCE } from "./constants";
import { logAudit, plain } from "./db";
import { dbClient } from "./firebase";
import { diffMaintenance, toMaintenance } from "./maintenance";
import type { MaintenanceSettings } from "./types";
import { toLocalInput, type MaintenanceInput, type MaintenanceWrite } from "./validators";

const ref = () => doc(dbClient(), "siteSettings", "maintenance");

/** A document that does not exist yet means "never configured": closed = false, texts = the defaults. */
const fromSnapshot = (snap: DocumentSnapshot): MaintenanceSettings => (snap.exists() ? toMaintenance(plain(snap)) : { ...DEFAULT_MAINTENANCE });

/** The settings as the server has them now. It never reads the browser's offline copy: the admin must see what visitors get. */
export async function loadMaintenance(): Promise<MaintenanceSettings> {
  return fromSnapshot(await getDocFromServer(ref()));
}

/**
 * Writes the document (every field, so the rules can check the whole shape), then reads it back and logs what changed.
 * What it returns is what was actually stored, including the server's `updatedAt`. If only the read-back fails, the
 * write has still succeeded, so the values that were sent are returned instead of an error.
 */
export async function saveMaintenance(next: MaintenanceWrite, before: MaintenanceSettings): Promise<MaintenanceSettings> {
  await setDoc(ref(), {
    enabled: next.enabled,
    reasonType: next.reasonType,
    reason: next.reason,
    title: next.title,
    message: next.message,
    estimatedResumeAt: next.estimatedResumeAt ? Timestamp.fromDate(next.estimatedResumeAt) : null,
    updatedAt: serverTimestamp(),
  });
  let saved: MaintenanceSettings;
  try {
    saved = await loadMaintenance();
  } catch {
    saved = { ...next, estimatedResumeAt: next.estimatedResumeAt ? next.estimatedResumeAt.toISOString() : null };
  }
  for (const line of diffMaintenance(before, saved)) await logAudit(line.action, line.target);
  return saved;
}

/** The settings as the form holds them: plain strings, the reopening time as the text of a datetime-local input (Bangladesh time). */
export const toForm = (s: MaintenanceSettings): MaintenanceInput => ({
  enabled: s.enabled,
  reasonType: s.reasonType,
  reason: s.reason,
  title: s.title,
  message: s.message,
  estimatedResumeAt: s.estimatedResumeAt ? toLocalInput(new Date(s.estimatedResumeAt)) : "",
});

/** True when the form differs from what is saved (the `enabled` switch is not part of the form: it has its own confirmed action). */
export const isDirty = (form: MaintenanceInput, saved: MaintenanceSettings): boolean => {
  const base = toForm(saved);
  return form.reasonType !== base.reasonType || form.reason !== base.reason || form.title !== base.title || form.message !== base.message || form.estimatedResumeAt !== base.estimatedResumeAt;
};

export type MaintenanceLive = { loading: boolean; settings: MaintenanceSettings | null; error: unknown };

/**
 * Follows the document live, so a banner in the admin shell appears and disappears the moment anyone (on any device)
 * opens or closes the site. Pass `enabled: false` to wait until the person is signed in.
 */
export function useMaintenanceLive(enabled = true): MaintenanceLive {
  const [state, setState] = useState<MaintenanceLive>({ loading: enabled, settings: null, error: undefined });
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      ref(),
      (snap) => setState({ loading: false, settings: fromSnapshot(snap), error: undefined }),
      (error) => setState({ loading: false, settings: null, error }),
    );
  }, [enabled]);
  return state;
}
