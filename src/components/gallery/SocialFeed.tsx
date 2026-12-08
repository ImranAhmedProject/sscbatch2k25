"use client";
import { addDoc, collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, updateDoc, writeBatch, limit, limitToLast, onSnapshot, orderBy, query, serverTimestamp, setDoc, type DocumentData } from "firebase/firestore";
import { BadgeCheck, ImagePlus, Pencil, MessageCircle, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import Lightbox from "@/components/gallery/Lightbox";
import { Avatar } from "@/components/ui/Avatar";
import { useConfirm } from "@/components/ui/Confirm";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/lib/auth-context";
import { dbClient } from "@/lib/firebase";
import { dhaka, num, timeAgo } from "@/lib/format";
import type { Photo } from "@/lib/types";
import { useUpload } from "@/lib/use-upload";

type Row = DocumentData & { id: string };
const EMOJI: Record<string, string> = { like: "👍", love: "❤️", care: "🥰", haha: "😂", wow: "😮", sad: "😢", angry: "😡" };
const card = "rounded-2xl border border-line bg-surface p-4";
const btn = "inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-semibold hover:bg-surface-2 disabled:opacity-50";
const primary = "min-h-11 rounded-lg bg-brand px-5 font-semibold text-brand-ink disabled:opacity-50";
const col = (...p: string[]) => collection(dbClient(), "galleryPosts", ...p);

/** Live list; unsubscribes on unmount. `path` is relative to galleryPosts. */
function useLive(path: string | null, max: number) {
  const [state, set] = useState<{ rows: Row[] | null; error: boolean }>({ rows: null, error: false });
  useEffect(() => {
    if (path === null) return;
    const base = col(...path.split("/").filter(Boolean));
    const q = path.endsWith("reactions") ? query(base) : query(base, orderBy("createdAt", path ? "asc" : "desc"), path ? limitToLast(max) : limit(max));
    return onSnapshot(q, (s) => set({ rows: s.docs.map((d) => ({ ...d.data({ serverTimestamps: "estimate" }), id: d.id })), error: false }), () => set({ rows: [], error: true }));
  }, [path, max]);
  return state;
}

function useMe() {
  const { user, profile, isMember, can } = useAuth();
  const author = user && profile && isMember ? { authorId: user.uid, authorName: profile.name } : null;
  return { photo: profile?.photoUrl, uid: user?.uid ?? "", author, staff: can("gallery"), reader: isMember || can("gallery") };
}

function useAct() {
  const toast = useToast();
  const confirm = useConfirm();
  const run = (p: Promise<unknown>) => p.catch(() => toast.error("কাজটি হয়নি। আবার চেষ্টা করুন।"));
  const remove = async (title: string, ...path: string[]) => {
    if (await confirm({ title, confirmLabel: "মুছুন", tone: "danger" })) await run(deleteDoc(doc(col(), ...path)));
  };
  return { toast, run, remove };
}

const profiles = new Map<string, Promise<DocumentData | undefined>>();
/** The author's profile as the viewer may see it now: private profiles give no photo, link or badge. */
function useProfile(id: string) {
  const viewer = useAuth().user?.uid;
  const [p, set] = useState<DocumentData>();
  useEffect(() => {
    const key = `${viewer}:${id}`;
    if (!profiles.has(key)) profiles.set(key, getDoc(doc(dbClient(), "publicProfiles", id)).then((d) => d.data()).catch(() => undefined));
    void profiles.get(key)!.then((v) => set(v && (v.visibility !== "private" || id === viewer) ? v : undefined));
  }, [id, viewer]);
  return p;
}

function Byline({ row, children }: { row: Row; children?: ReactNode }) {
  const p = useProfile(row.authorId);
  return (
    <div className="flex items-center gap-3">
      <Avatar key={p?.photoUrl} name={row.authorName} src={p?.photoUrl} size={40} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1 font-bold">
          {p ? <Link href={`/students/${row.authorId}`} className="truncate hover:underline">{row.authorName}</Link> : <span className="truncate">{row.authorName}</span>}
          {p?.verified && <BadgeCheck className="size-4 shrink-0 text-brand" aria-label="যাচাইকৃত সদস্য" />}
        </p>
        <time className="text-sm text-muted" title={dhaka(row.createdAt, true)}>{timeAgo(row.createdAt)}{row.updatedAt ? " (সম্পাদিত)" : ""}</time>
      </div>
      {children}
    </div>
  );
}

function Body({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 320 || text.split("\n").length > 6;
  return (
    <div className="mt-3">
      <p className={`whitespace-pre-wrap break-words ${long && !open ? "line-clamp-6" : ""}`}>
        {text.split(/(https?:\/\/\S+)/g).map((s, i) => (i % 2 ? <a key={i} href={s} target="_blank" rel="noopener noreferrer nofollow" className="text-brand underline">{s}</a> : s))}
      </p>
      {long && <button type="button" className="font-semibold text-muted" onClick={() => setOpen(!open)}>{open ? "কম দেখুন" : "আরও দেখুন"}</button>}
    </div>
  );
}

function Composer() {
  const { author, photo } = useMe();
  const { toast } = useAct();
  const { upload, progress } = useUpload();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<{ file: File; src: string }[]>([]);
  const [busy, setBusy] = useState(false);
  if (!author) return null;

  const publish = async () => {
    setBusy(true);
    try {
      const images: string[] = [];
      for (const f of files) images.push((await upload(f.file)).url);
      await addDoc(col(), { ...author, text: text.trim(), images, createdAt: serverTimestamp() });
      files.forEach((f) => URL.revokeObjectURL(f.src));
      setText("");
      setFiles([]);
      toast.success("পোস্ট প্রকাশিত হয়েছে।");
    } catch (e) {
      toast.error(e instanceof Error && /[ঀ-৿]/.test(e.message) ? e.message : "পোস্ট প্রকাশ করা যায়নি।");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={card}>
      <div className="flex gap-3">
        <Avatar name={author.authorName} src={photo} />
        <textarea aria-label="পোস্টের লেখা" value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} rows={3} disabled={busy} placeholder={`${author.authorName}, কী মনে পড়ছে?`} className="w-full resize-y rounded-xl bg-surface-2 p-3" />
      </div>
      {files.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {files.map((f) => (
            <button key={f.src} type="button" disabled={busy} aria-label="ছবিটি বাদ দিন" className="relative" onClick={() => setFiles(files.filter((x) => x !== f))}>
              <img src={f.src} alt="" className="aspect-square w-full rounded-lg object-cover" />
              <Trash2 className="absolute right-1 top-1 size-6 rounded-full bg-surface p-1" />
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between">
        <label className={`${btn} cursor-pointer focus-within:outline-2`}>
          <ImagePlus className="size-5" /> ছবি যোগ করুন
          <input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => {
            const added = Array.from(e.target.files ?? []).map((file) => ({ file, src: URL.createObjectURL(file) }));
            setFiles((old) => [...old, ...added].slice(0, 10));
            e.target.value = "";
          }} />
        </label>
        <button type="button" className={primary} disabled={busy || (!text.trim() && !files.length)} onClick={publish}>
          {busy ? (progress === null ? "প্রকাশ হচ্ছে…" : `আপলোড ${num(Math.round(progress))}%`) : "প্রকাশ করুন"}
        </button>
      </div>
    </section>
  );
}

function CommentItem({ postId, c }: { postId: string; c: Row }) {
  const { uid, author, staff } = useMe();
  const { run, remove } = useAct();
  const [draft, setDraft] = useState<string | null>(null);
  const own = !!author && c.authorId === uid;
  const save = () => {
    const text = draft?.trim();
    if (!text) return;
    void run(updateDoc(doc(col(postId, "comments"), c.id), { text, updatedAt: serverTimestamp() }).then(() => setDraft(null)));
  };
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <Byline row={c}>
        {own && <button type="button" className={btn} aria-label="মন্তব্য সম্পাদনা" onClick={() => setDraft(draft === null ? c.text : null)}><Pencil className="size-4" /></button>}
        {(staff || own) && <button type="button" className={btn} aria-label="মন্তব্য মুছুন" onClick={() => remove("মন্তব্যটি মুছবেন?", postId, "comments", c.id)}><Trash2 className="size-4" /></button>}
      </Byline>
      {draft === null ? <p className="mt-2 whitespace-pre-wrap break-words">{c.text}</p> : (
        <div className="mt-2 flex gap-2">
          <textarea aria-label="মন্তব্য সম্পাদনা" maxLength={1000} value={draft} onChange={(e) => setDraft(e.target.value)} className="w-full rounded-lg bg-surface p-2" />
          <button type="button" className={primary} onClick={save}>সংরক্ষণ</button>
        </div>
      )}
    </div>
  );
}

function Comments({ postId }: { postId: string }) {
  const { author } = useMe();
  const { run } = useAct();
  const { rows, error } = useLive(`${postId}/comments`, 100);
  const [text, setText] = useState("");
  const send = () => {
    const value = text.trim();
    if (!author || !value) return;
    setText("");
    void run(addDoc(col(postId, "comments"), { ...author, text: value, createdAt: serverTimestamp() }).catch((e) => { setText(value); throw e; }));
  };
  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      {error ? <p className="text-bad">মন্তব্য আনা যায়নি।</p> : !rows ? <p className="text-muted">লোড হচ্ছে…</p> : !rows.length && <p className="text-muted">প্রথম মন্তব্যটি আপনিই করুন।</p>}
      {rows?.map((c) => (
        <CommentItem key={c.id} postId={postId} c={c} />
      ))}
      {author && <textarea aria-label="মন্তব্য" rows={1} maxLength={1000} value={text} placeholder="মন্তব্য লিখে Enter চাপুন" className="w-full rounded-xl bg-surface-2 p-3" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
      }} />}
    </div>
  );
}

/** Marks the post first (rules then allow clearing its children), then deletes everything. Safe to retry. */
async function removePost(id: string) {
  const post = doc(col(), id);
  await updateDoc(post, { deleting: true });
  for (const name of ["comments", "reactions"]) {
    for (;;) {
      const snap = await getDocs(query(col(id, name), limit(400)));
      if (snap.empty) break;
      const batch = writeBatch(dbClient());
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  await deleteDoc(post);
}

function PostEditor({ post, done }: { post: Row; done: () => void }) {
  const { toast } = useAct();
  const { upload, busy } = useUpload();
  const [text, setText] = useState<string>(post.text);
  const [images, setImages] = useState<string[]>(post.images);
  const [saving, setSaving] = useState(false);
  const add = async (files: File[]) => {
    try {
      for (const f of files.slice(0, 10 - images.length)) { const { url } = await upload(f); setImages((old) => [...old, url]); }
    } catch { toast.error("ছবি আপলোড হয়নি।"); }
  };
  const save = async () => {
    setSaving(true);
    try { await updateDoc(doc(col(), post.id), { text: text.trim(), images, updatedAt: serverTimestamp() }); done(); }
    catch { toast.error("সংরক্ষণ করা যায়নি।"); setSaving(false); }
  };
  return (
    <div className="mt-3 space-y-2">
      <textarea aria-label="পোস্ট সম্পাদনা" rows={4} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-xl bg-surface-2 p-3" />
      <div className="grid grid-cols-4 gap-2">
        {images.map((src, i) => <button key={src + i} type="button" aria-label="ছবিটি বাদ দিন" className="relative" onClick={() => setImages(images.filter((_, n) => n !== i))}><img src={src} alt="" className="aspect-square rounded-lg object-cover" /><Trash2 className="absolute right-1 top-1 size-6 rounded-full bg-surface p-1" /></button>)}
      </div>
      <input type="file" accept="image/*" multiple aria-label="ছবি যোগ করুন" disabled={busy || images.length >= 10} onChange={(e) => { void add(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      <div className="flex justify-end gap-2">
        <button type="button" className={btn} onClick={done}>বাতিল</button>
        <button type="button" className={primary} disabled={busy || saving || (!text.trim() && !images.length)} onClick={save}>সংরক্ষণ</button>
      </div>
    </div>
  );
}

function PostCard({ post, open: initial }: { post: Row; open?: boolean }) {
  const { uid, author, staff } = useMe();
  const { toast, run } = useAct();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const del = async () => { if (await confirm({ title: "পোস্টটি মুছবেন?", confirmLabel: "মুছুন", tone: "danger" })) await run(removePost(post.id)); };
  const reactions = useLive(`${post.id}/reactions`, 0).rows ?? [];
  const [picker, setPicker] = useState(false);
  const [open, setOpen] = useState(!!initial);
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    getCountFromServer(col(post.id, "comments")).then((s) => setCount(s.data().count)).catch(() => {});
  }, [post.id, open]);
  const mine = reactions.find((r) => r.id === uid)?.type as string | undefined;
  const react = (type: string) => {
    setPicker(false);
    if (!author) return;
    const ref = doc(col(post.id, "reactions"), uid);
    void run(type === mine ? deleteDoc(ref) : setDoc(ref, { type }));
  };
  const share = async () => {
    const url = `${location.origin}/gallery?post=${post.id}`;
    try {
      if (navigator.share) await navigator.share({ url });
      else { await navigator.clipboard.writeText(url); toast.success("লিংক কপি হয়েছে।"); }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("শেয়ার করা যায়নি।");
    }
  };
  const images: string[] = post.images;
  return (
    <article className={card}>
      <Byline row={post}>
        {!!author && post.authorId === uid && <button type="button" className={btn} aria-label="পোস্ট সম্পাদনা" onClick={() => setEditing(!editing)}><Pencil className="size-4" /></button>}
        {(staff || post.authorId === uid) && <button type="button" className={btn} aria-label="পোস্ট মুছুন" onClick={del}><Trash2 className="size-4" /></button>}
      </Byline>
      {editing ? <PostEditor post={post} done={() => setEditing(false)} /> : post.text && <Body text={post.text} />}
      {!editing && images.length > 0 && (
        <div className={`mt-3 grid gap-1 overflow-hidden rounded-xl ${images.length > 1 ? "grid-cols-2" : ""}`}>
          {images.map((src, i) => (
            <button type="button" key={src + i} onClick={() => setView(i)} className={images.length % 2 && i === 0 ? "col-span-full" : ""}>
              <img src={src} alt={`${post.authorName}-এর ছবি ${i + 1}`} loading="lazy" className={`w-full object-cover ${images.length > 1 ? "aspect-square" : "max-h-[36rem]"} ${images.length % 2 && i === 0 && images.length > 1 ? "!aspect-video" : ""}`} />
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-sm text-muted">
        {Object.entries(EMOJI).map(([k, e]) => { const n = reactions.filter((r) => r.type === k).length; return n ? <span key={k} className="mr-3">{e} {num(n)}</span> : null; })}
        {count ? <span>{num(count)}টি মন্তব্য</span> : null}
      </p>
      <div className="relative mt-2 flex justify-between border-t border-line pt-2" onMouseLeave={() => setPicker(false)}>
        {picker && (
          <div className="absolute bottom-full left-0 flex rounded-full border border-line bg-surface p-1">
            {Object.entries(EMOJI).map(([k, e]) => <button key={k} type="button" aria-label={k} aria-pressed={mine === k} className={`size-11 rounded-full text-2xl hover:bg-surface-2 ${mine === k ? "bg-brand-soft" : ""}`} onClick={() => react(k)}>{e}</button>)}
          </div>
        )}
        <span className="flex" onMouseEnter={() => setPicker(!!author)}>
          <button type="button" className={`${btn} ${mine ? "text-brand" : ""}`} disabled={!author} onClick={() => react(mine ?? "like")}>{EMOJI[mine ?? "like"]} {mine ? "দিয়েছেন" : "লাইক"}</button>
          <button type="button" className={btn} disabled={!author} aria-label="অন্য রিঅ্যাকশন" aria-expanded={picker} onClick={() => setPicker(!picker)}>▴</button>
        </span>
        <button type="button" className={btn} aria-expanded={open} onClick={() => setOpen(!open)}><MessageCircle className="size-5" /> মন্তব্য</button>
        <button type="button" className={btn} onClick={share}><Share2 className="size-5" /> শেয়ার</button>
      </div>
      {open && <Comments postId={post.id} />}
      {view !== null && <Lightbox photos={images.map((url, i) => ({ id: `${post.id}-${i}`, url, caption: "", category: "", credit: "", ownerName: post.authorName }) as unknown as Photo)} index={view} onIndex={setView} onClose={() => setView(null)} />}
    </article>
  );
}

function Feed() {
  const [max, setMax] = useState(10);
  const [shared] = useState(() => (typeof window === "undefined" ? null : new URLSearchParams(location.search).get("post")?.match(/^\w{1,40}$/)?.[0] ?? null));
  const { rows, error } = useLive("", max);
  const [one, setOne] = useState<Row | null | undefined>();
  useEffect(() => {
    if (!shared) return;
    return onSnapshot(doc(col(), shared), (d) => setOne(d.exists() ? { ...d.data({ serverTimestamps: "estimate" }), id: d.id } : null), () => setOne(null));
  }, [shared]);
  const { uid, staff } = useMe();
  const posts = (shared ? (one ? [one] : []) : (rows ?? [])).filter((p) => !p.deleting || staff || p.authorId === uid);
  const loading = shared ? one === undefined : !rows;
  return (
    <div className="space-y-4">
      {shared ? <a href="/gallery" className="font-semibold text-brand">সব পোস্ট দেখুন</a> : <Composer />}
      {loading ? <div className={`${card} h-40 animate-pulse`} aria-label="লোড হচ্ছে" /> : !posts.length && <p className={card}>{shared ? "পোস্টটি পাওয়া যায়নি।" : error ? "ফিড আনা যায়নি। পাতাটি রিফ্রেশ করুন।" : "এখনও কোনো পোস্ট নেই। প্রথম স্মৃতিটি শেয়ার করুন।"}</p>}
      {posts.map((p) => <PostCard key={p.id} post={p} open={!!shared} />)}
      {!shared && rows?.length === max && <button type="button" className={primary} onClick={() => setMax(max + 10)}>আরও পোস্ট দেখুন</button>}
    </div>
  );
}

export default function GalleryTabs({ archive }: { archive: ReactNode }) {
  const [tab, setTab] = useState<"feed" | "archive">("feed");
  const { reader } = useMe();
  const { loading } = useAuth();
  return (
    <>
      <Tabs value={tab} onChange={setTab} label="গ্যালারি" items={[{ value: "feed", label: "ফিড" }, { value: "archive", label: "ছবির আর্কাইভ" }]} />
      <div className="mt-6">
        {tab === "archive" ? archive : (
          <div className="mx-auto max-w-2xl">
            {loading ? <p className={card}>লোড হচ্ছে…</p> : reader ? <Feed /> : <p className={card}>ফিড শুধু যাচাইকৃত সদস্যদের জন্য। <Link href="/login" className="font-semibold text-brand underline">লগইন করুন</Link></p>}
          </div>
        )}
      </div>
    </>
  );
}
