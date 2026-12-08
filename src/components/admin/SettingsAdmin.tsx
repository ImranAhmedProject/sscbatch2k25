"use client";
import { ExternalLink, RefreshCw, RotateCcw, Users } from "lucide-react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/EmptyState";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { recountMembers } from "@/lib/admin";
import { CONSOLE_DATA_URL, CONSOLE_RULES_URL, firebaseConfig } from "@/lib/config";
import { DEFAULT_HOME } from "@/lib/constants";
import { logAudit, refreshPublic } from "@/lib/db";
import { explain } from "@/lib/errors";
import { dbClient } from "@/lib/firebase";
import { num, toBn } from "@/lib/format";
import { useAsync } from "@/lib/use-async";
import { validateContactSettings, validateHomeSettings, type Errors, type ContactSettingsInput, type HomeSettingsInput } from "@/lib/validators";
import MaintenancePanel from "./maintenance/MaintenancePanel";
import RequirePerm from "./RequirePerm";

type Loaded = { home: Partial<HomeSettingsInput>; contact: ContactSettingsInput; members: number | null };

const AUTH_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card card-pad grid gap-4">
      <div>
        <h2 className="h2">{title}</h2>
        {hint && <p className="mt-1 text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function HomeForm({ initial }: { initial: Partial<HomeSettingsInput> }) {
  const toast = useToast();
  const [form, setForm] = useState<HomeSettingsInput>({ heroTitle: initial.heroTitle ?? DEFAULT_HOME.heroTitle, heroText: initial.heroText ?? DEFAULT_HOME.heroText });
  const [errors, setErrors] = useState<Errors<keyof HomeSettingsInput>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const checked = validateHomeSettings(form);
    setErrors(checked.errors);
    if (!checked.ok) return;
    setBusy(true);
    try {
      await setDoc(doc(dbClient(), "siteSettings", "home"), { ...checked.value, updatedAt: serverTimestamp() });
      setForm(checked.value);
      toast.success("হোম পেজের লেখা বদলানো হয়েছে");
      await logAudit("settings-home", checked.value.heroTitle);
      void refreshPublic("/");
    } catch (e) {
      toast.error(explain(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="হোম পেজের লেখা" hint="সাইটে ঢুকলেই সবার আগে এই কথাগুলো চোখে পড়ে।">
      <Field label="বড় শিরোনাম" hint={`${toBn(form.heroTitle.length)} / ১২০`} error={errors.heroTitle} required>
        <Input value={form.heroTitle} maxLength={120} invalid={!!errors.heroTitle} onChange={(e) => setForm((f) => ({ ...f, heroTitle: e.target.value }))} />
      </Field>
      <Field label="ছোট পরিচিতি" hint={`${toBn(form.heroText.length)} / ৬০০`} error={errors.heroText} required>
        <Textarea rows={4} value={form.heroText} maxLength={600} invalid={!!errors.heroText} onChange={(e) => setForm((f) => ({ ...f, heroText: e.target.value }))} />
      </Field>
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" icon={RotateCcw} onClick={() => setForm({ heroTitle: DEFAULT_HOME.heroTitle, heroText: DEFAULT_HOME.heroText })}>
          প্রথম দিকের লেখা বসান
        </Button>
        <Button loading={busy} onClick={save}>
          সংরক্ষণ করুন
        </Button>
      </div>
    </Section>
  );
}

function ContactForm({ initial }: { initial: ContactSettingsInput }) {
  const toast = useToast();
  const [form, setForm] = useState<Required<ContactSettingsInput>>({ email: initial.email ?? "", phone: initial.phone ?? "", address: initial.address ?? "", facebook: initial.facebook ?? "", hours: initial.hours ?? "" });
  const [errors, setErrors] = useState<Errors<keyof ContactSettingsInput>>({});
  const [busy, setBusy] = useState(false);
  const set = (key: keyof ContactSettingsInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async () => {
    const checked = validateContactSettings(form);
    setErrors(checked.errors);
    if (!checked.ok) return;
    setBusy(true);
    try {
      await setDoc(doc(dbClient(), "siteSettings", "contact"), { ...checked.value, updatedAt: serverTimestamp() });
      setForm(checked.value);
      toast.success("যোগাযোগের তথ্য সংরক্ষণ হয়েছে");
      await logAudit("settings-contact", checked.value.email || "যোগাযোগের তথ্য");
      void refreshPublic("/contact");
    } catch (e) {
      toast.error(explain(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="যোগাযোগের তথ্য" hint="যোগাযোগ পাতায় দেখানো হয়। যে ঘর খালি রাখবেন সেটি দেখানো হবে না।">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="ইমেইল" error={errors.email}>
          <Input type="email" inputMode="email" value={form.email} invalid={!!errors.email} onChange={set("email")} autoComplete="off" />
        </Field>
        <Field label="ফোন" error={errors.phone}>
          <Input type="tel" inputMode="tel" value={form.phone} invalid={!!errors.phone} onChange={set("phone")} autoComplete="off" />
        </Field>
      </div>
      <Field label="ফেসবুক পেজ বা গ্রুপ" hint="পুরো লিংক অথবা শুধু ইউজারনেম দিতে পারেন।" error={errors.facebook}>
        <Input value={form.facebook} invalid={!!errors.facebook} onChange={set("facebook")} autoComplete="off" />
      </Field>
      <Field label="ঠিকানা" error={errors.address}>
        <Input value={form.address} maxLength={200} invalid={!!errors.address} onChange={set("address")} />
      </Field>
      <Field label="যোগাযোগের সময়" hint="যেমন: প্রতিদিন বিকেল ৫টা থেকে রাত ৯টা।" error={errors.hours}>
        <Input value={form.hours} maxLength={200} invalid={!!errors.hours} onChange={set("hours")} />
      </Field>
      <div className="flex justify-end">
        <Button loading={busy} onClick={save}>
          সংরক্ষণ করুন
        </Button>
      </div>
    </Section>
  );
}

function MemberCount({ initial }: { initial: number | null }) {
  const toast = useToast();
  const [count, setCount] = useState(initial);
  const [busy, setBusy] = useState(false);

  const recount = async () => {
    setBusy(true);
    try {
      const n = await recountMembers();
      setCount(n);
      toast.success(`গুনে দেখা গেল ${num(n)} জন যাচাইকৃত সদস্য`);
      await logAudit("stats-recount", `${n} জন`);
      void refreshPublic("/");
    } catch (e) {
      toast.error(explain(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="সদস্য সংখ্যা" hint="হোম পেজে যে সংখ্যাটি দেখানো হয়। সদস্য অনুমোদনের সময় এটি নিজে থেকেই বদলায়। সংখ্যাটি ঠিক না লাগলে নতুন করে গুনে নিন।">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand">
            <Users className="size-6" aria-hidden />
          </span>
          <span>
            <span className="block text-2xl font-extrabold leading-none tabular-nums">{count === null ? "জানা নেই" : num(count)}</span>
            <span className="text-sm text-muted">হোম পেজে দেখানো সংখ্যা</span>
          </span>
        </p>
        <Button variant="outline" icon={RefreshCw} loading={busy} onClick={recount}>
          নতুন করে গুনুন
        </Button>
      </div>
    </Section>
  );
}

function Shortcuts() {
  const links = [
    { href: AUTH_URL, label: "লগইন করা ব্যবহারকারী", hint: "কারও অ্যাকাউন্ট পুরোপুরি সরাতে হলে।" },
    { href: CONSOLE_DATA_URL, label: "Firestore ডেটা", hint: "ভূমিকা বা তথ্য হাতে দেখতে ও বদলাতে।" },
    { href: CONSOLE_RULES_URL, label: "Firestore Rules", hint: "firestore.rules ফাইল এখানে প্রকাশ করতে হয়।" },
  ];
  return (
    <Section title="Firebase Console" hint="কিছু কাজ শুধু Firebase Console থেকেই করা যায়।">
      <ul className="grid gap-2 sm:grid-cols-3">
        {links.map((l) => (
          <li key={l.href}>
            <a href={l.href} target="_blank" rel="noopener noreferrer" className="group grid h-full gap-1 rounded-2xl border border-line px-4 py-3 transition-colors hover:border-brand hover:bg-brand-soft">
              <span className="flex items-center justify-between gap-2 font-bold">
                {l.label}
                <ExternalLink className="size-4 text-faint group-hover:text-brand" aria-hidden />
              </span>
              <span className="text-sm text-muted">{l.hint}</span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Settings() {
  const loaded = useAsync<Loaded>(async () => {
    const db = dbClient();
    const [home, contact, stats] = await Promise.all((["home", "contact", "stats"] as const).map((id) => getDoc(doc(db, "siteSettings", id))));
    const pick = (snap: typeof home) => (snap.exists() ? (snap.data() as Record<string, unknown>) : {});
    const text = (v: unknown) => (typeof v === "string" ? v : undefined);
    const h = pick(home);
    const c = pick(contact);
    const m = pick(stats).members;
    return {
      home: { heroTitle: text(h.heroTitle), heroText: text(h.heroText) },
      contact: { email: text(c.email), phone: text(c.phone), address: text(c.address), facebook: text(c.facebook), hours: text(c.hours) },
      members: typeof m === "number" ? m : null,
    };
  }, "admin-settings");

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="h1">সেটিংস</h1>
        <p className="lead mt-1">সাইটের লেখা, যোগাযোগের তথ্য আর রক্ষণাবেক্ষণ মোড এখান থেকে বদলান। কোড ছোঁয়ার দরকার নেই।</p>
      </div>
      <MaintenancePanel />
      {loaded.loading ? (
        <div className="grid gap-5">
          <Skeleton className="h-72" />
          <Skeleton className="h-96" />
        </div>
      ) : loaded.error != null || !loaded.data ? (
        <ErrorState hint error={loaded.error} onRetry={loaded.reload} />
      ) : (
        <div className="grid gap-5">
          <HomeForm initial={loaded.data.home} />
          <ContactForm initial={loaded.data.contact} />
          <MemberCount initial={loaded.data.members} />
          <Shortcuts />
        </div>
      )}
    </div>
  );
}

export default function SettingsAdmin() {
  return (
    <RequirePerm perm="settings">
      <Settings />
    </RequirePerm>
  );
}
