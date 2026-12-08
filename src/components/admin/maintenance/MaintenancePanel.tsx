"use client";
import { Eye, Save, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { useConfirm } from "@/components/ui/Confirm";
import { ErrorState } from "@/components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { MAINTENANCE_LIMITS, MAINTENANCE_REASONS } from "@/lib/constants";
import { explain, type Explained } from "@/lib/errors";
import { dhaka, toBn } from "@/lib/format";
import { isDirty, loadMaintenance, saveMaintenance, toForm } from "@/lib/maintenance-client";
import type { MaintenanceReason, MaintenanceSettings } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { parseLocalInput, validateMaintenance, type Errors, type MaintenanceInput, type MaintenanceWrite } from "@/lib/validators";
import ActivateDialog from "./ActivateDialog";
import MaintenancePreview from "./MaintenancePreview";
import MaintenanceSwitch from "./MaintenanceSwitch";

const L = MAINTENANCE_LIMITS;
/** The order of the fields on screen: after a failed check the first one with an error gets the focus. */
const ORDER = ["reasonType", "reason", "title", "message", "estimatedResumeAt"] as const;
const labelOf = (reasonType: string) => MAINTENANCE_REASONS.find((r) => r.value === reasonType)?.label ?? "";
const count = (text: string, max: number) => `${toBn(text.length)} / ${toBn(max)}`;

/** The maintenance section of /admin/settings. It loads and saves its own document, so it works even if the other settings fail to load. */
export default function MaintenancePanel() {
  const loaded = useAsync<MaintenanceSettings>(loadMaintenance, "maintenance-settings");
  if (loaded.loading) return <Skeleton className="h-96" />;
  if (loaded.error != null || !loaded.data) return <ErrorState hint title="রক্ষণাবেক্ষণের সেটিং আনা যায়নি" error={loaded.error} onRetry={loaded.reload} />;
  return <Panel initial={loaded.data} />;
}

function Panel({ initial }: { initial: MaintenanceSettings }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState<MaintenanceInput>(() => toForm(initial));
  const [errors, setErrors] = useState<Errors<keyof MaintenanceInput>>({});
  const [busy, setBusy] = useState<"save" | "switch" | null>(null);
  const [failure, setFailure] = useState<Explained | null>(null);
  /** The settings waiting in the "close the site?" dialog. */
  const [pending, setPending] = useState<MaintenanceWrite | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const on = saved.enabled;
  const dirty = isDirty(form, saved);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof MaintenanceInput>(key: K, value: MaintenanceInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  /** Picking a kind fills in its wording, unless the admin has already written their own reason. */
  const pickReason = (next: string) => {
    setForm((f) => {
      const untouched = f.reason.trim() === "" || f.reason === labelOf(f.reasonType);
      return { ...f, reasonType: next, reason: untouched ? (next === "other" ? "" : labelOf(next)) : f.reason };
    });
    setErrors((e) => ({ ...e, reasonType: undefined, reason: undefined }));
  };

  /** Validates the form. On a problem it shows the messages, moves focus to the first field with one, and returns null. */
  const check = (enabled: boolean): MaintenanceWrite | null => {
    const checked = validateMaintenance({ ...form, enabled }, { previousResumeAt: saved.estimatedResumeAt });
    setErrors(checked.errors);
    if (checked.ok) return checked.value;
    const first = ORDER.find((key) => checked.errors[key]);
    if (first) document.getElementById(`mt-${first}`)?.focus();
    return null;
  };

  /** Saves, then shows what was really stored. Returns whether it worked; the message of a failure stays on screen. */
  const persist = async (kind: "save" | "switch", value: MaintenanceWrite, success: string): Promise<boolean> => {
    setBusy(kind);
    setFailure(null);
    try {
      const next = await saveMaintenance(value, saved);
      setSaved(next);
      if (kind === "save" || value.enabled) setForm(toForm(next));
      toast.success(success);
      return true;
    } catch (e) {
      const why = explain(e);
      setFailure(why);
      toast.error(why.message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const saveEdits = async () => {
    const value = check(on);
    if (value) await persist("save", value, on ? "পরিবর্তন সংরক্ষণ হয়েছে। দর্শকরা এখনই নতুন বার্তা দেখবেন।" : "সংরক্ষণ হয়েছে। সাইট এখনো সবার জন্য খোলা আছে।");
  };

  /** Step one of closing the site: check the form, then ask. Nothing is saved until the dialog is confirmed. */
  const askToClose = () => {
    const value = check(true);
    if (value) setPending(value);
  };

  const closeSite = async () => {
    if (!pending) return;
    await persist("switch", pending, "রক্ষণাবেক্ষণ মোড চালু হয়েছে। সাইট এখন দর্শকদের জন্য বন্ধ।");
    setPending(null);
  };

  /** Reopening keeps the wording that is saved (an unsaved draft stays in the form for later). */
  const reopenSite = async () => {
    const ok = await confirm({
      title: "সাইট আবার খুলে দেবেন?",
      description: "খুলে দিলে সব পাবলিক পাতা আবার সবার জন্য চালু হবে। আপনার লেখা বার্তা সংরক্ষিত থাকবে, পরের বার কাজে লাগবে।",
      confirmLabel: "সাইট খুলে দিন",
      tone: "primary",
    });
    if (!ok) return;
    await persist(
      "switch",
      {
        enabled: false,
        reasonType: saved.reasonType,
        reason: saved.reason,
        title: saved.title,
        message: saved.message,
        estimatedResumeAt: saved.estimatedResumeAt ? new Date(saved.estimatedResumeAt) : null,
      },
      "সাইট আবার চালু হয়েছে। দর্শকরা এখন সব পাতা দেখতে পাচ্ছেন।",
    );
  };

  const resume = parseLocalInput(form.estimatedResumeAt);
  /** What the preview shows: the form as it is right now, saved or not. */
  const draft = useMemo<MaintenanceSettings>(
    () => ({
      enabled: true,
      reasonType: (MAINTENANCE_REASONS.some((r) => r.value === form.reasonType) ? form.reasonType : "other") as MaintenanceReason,
      reason: form.reason,
      title: form.title,
      message: form.message,
      estimatedResumeAt: parseLocalInput(form.estimatedResumeAt)?.toISOString() ?? null,
    }),
    [form],
  );
  const kind = MAINTENANCE_REASONS.find((r) => r.value === form.reasonType);

  return (
    <section className="card card-pad grid gap-5" aria-labelledby="maintenance-title">
      <div>
        <h2 id="maintenance-title" className="h2">
          রক্ষণাবেক্ষণ মোড
        </h2>
        <p className="mt-1 text-muted">কাজ চলার সময় সাইট সাময়িকভাবে বন্ধ রাখুন। দর্শকরা তখন আপনার লেখা বার্তাসহ একটি রক্ষণাবেক্ষণের পর্দা দেখবেন, আর অ্যাডমিন প্যানেল আগের মতোই কাজ করবে।</p>
      </div>

      {/* current status + the switch */}
      <div className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-4 py-3.5 ${on ? "border-warn/40 bg-warn-soft" : "border-line bg-surface-2"}`}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative flex size-3 shrink-0" aria-hidden>
            {on && <span className="absolute inline-flex size-full animate-ping rounded-full bg-warn opacity-60" />}
            <span className={`relative inline-flex size-3 rounded-full ${on ? "bg-warn" : "bg-ok"}`} />
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-lg font-bold">
              {on ? "রক্ষণাবেক্ষণ চলছে" : "ওয়েবসাইট চালু আছে"}
              <Badge tone={on ? "warn" : "ok"}>{on ? "Maintenance Active" : "Website Online"}</Badge>
            </p>
            <p className="text-sm text-muted">
              {on ? "দর্শকরা এখন রক্ষণাবেক্ষণের পর্দা দেখছেন।" : "সব পাবলিক পাতা সবার জন্য খোলা।"} {saved.updatedAt ? `সর্বশেষ বদল: ${dhaka(saved.updatedAt, true)}।` : "এখনো কোনো বদল সংরক্ষণ করা হয়নি।"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold">{on ? "বন্ধ করতে চাপুন" : "চালু করতে চাপুন"}</span>
          <MaintenanceSwitch on={on} busy={busy === "switch"} disabled={busy === "save"} label="রক্ষণাবেক্ষণ মোড" onToggle={on ? reopenSite : askToClose} />
        </div>
      </div>

      {failure && (
        <Callout tone="bad" title="সংরক্ষণ করা যায়নি">
          {failure.message}
          {failure.hint && <span className="mt-1 block text-sm">{failure.hint}</span>}
        </Callout>
      )}

      {/* what visitors will read */}
      <div className="grid gap-4">
        <Field label="রক্ষণাবেক্ষণের ধরন" hint={kind?.hint} error={errors.reasonType} required>
          <Select id="mt-reasonType" value={form.reasonType} invalid={!!errors.reasonType} onChange={(e) => pickReason(e.target.value)}>
            {MAINTENANCE_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="কারণ (দর্শকরা যা পড়বেন)" hint={count(form.reason, L.reason)} error={errors.reason} required>
          <Input id="mt-reason" value={form.reason} maxLength={L.reason} invalid={!!errors.reason} onChange={(e) => set("reason", e.target.value)} placeholder="যেমন: সার্ভারের ডেটাবেস নতুন জায়গায় সরানো হচ্ছে" autoComplete="off" />
        </Field>
        <Field label="পর্দার শিরোনাম" hint={count(form.title, L.title)} error={errors.title} required>
          <Input id="mt-title" value={form.title} maxLength={L.title} invalid={!!errors.title} onChange={(e) => set("title", e.target.value)} autoComplete="off" />
        </Field>
        <Field label="বিস্তারিত বিবরণ" hint={`${count(form.message, L.message)}। ফাঁকা রাখলে একটি সাধারণ বার্তা দেখানো হবে। অনুচ্ছেদ আলাদা করতে একটি ফাঁকা লাইন দিন।`} error={errors.message}>
          <Textarea id="mt-message" rows={5} value={form.message} maxLength={L.message} invalid={!!errors.message} onChange={(e) => set("message", e.target.value)} />
        </Field>
        <Field
          label="খোলার আনুমানিক তারিখ ও সময় (ঐচ্ছিক)"
          hint={resume ? `দর্শকরা দেখবেন: ${dhaka(resume, true)} (বাংলাদেশ সময়)। এই সময় পেরিয়ে গেলেও সাইট নিজে থেকে খুলবে না।` : "ঢাকার সময় (UTC+৬) অনুযায়ী দিন। না দিলে দর্শকদের পর্দায় কোনো সময় বা কাউন্টডাউন দেখানো হবে না।"}
          error={errors.estimatedResumeAt}
        >
          <span className="flex flex-wrap items-center gap-2">
            <Input id="mt-estimatedResumeAt" aria-label="খোলার আনুমানিক তারিখ ও সময়" type="datetime-local" value={form.estimatedResumeAt} invalid={!!errors.estimatedResumeAt} onChange={(e) => set("estimatedResumeAt", e.target.value)} className="min-w-0 flex-1 sm:max-w-xs" />
            {form.estimatedResumeAt && (
              <Button variant="ghost" size="sm" icon={X} onClick={() => set("estimatedResumeAt", "")}>
                সময় মুছুন
              </Button>
            )}
          </span>
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {dirty ? "অসংরক্ষিত পরিবর্তন আছে।" : "সব পরিবর্তন সংরক্ষিত।"}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={Eye} onClick={() => setPreviewing(true)}>
            প্রিভিউ দেখুন
          </Button>
          <Button icon={Save} loading={busy === "save"} disabled={!dirty || busy === "switch"} onClick={saveEdits}>
            {on ? "পরিবর্তন সংরক্ষণ করুন" : "খসড়া সংরক্ষণ করুন"}
          </Button>
        </div>
      </div>

      <ActivateDialog open={!!pending && !previewing} value={pending} busy={busy === "switch"} onCancel={() => setPending(null)} onConfirm={closeSite} onPreview={() => setPreviewing(true)} />
      <MaintenancePreview open={previewing} onClose={() => setPreviewing(false)} settings={draft} />
    </section>
  );
}
