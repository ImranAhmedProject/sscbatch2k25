# Foundation reference

Generated index of what already exists. Open the real file when you need exact props or behaviour.

## src/lib

### `src/lib/auth-context.tsx`
- `export type AuthValue = State &`
- `export function AuthProvider({ children }: { children: ReactNode })`
- `export function useAuth(): AuthValue`

### `src/lib/config.ts`
- `export const firebaseConfig =`
- `export const SITE_URL = withProtocol(pick(process.env.NEXT_PUBLIC_SITE_URL, "http://localhost:3000")).replace(/\/+$/, "");`
- `export const SITE_NAME = "SSC Batch 2K25";`
- `export const TAGLINE = "আমাদের স্মৃতি। আমাদের কমিউনিটি। আমাদের পরিচয়।";`
- `export const CONSOLE_DATA_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/-default-/data`;` — Link to this project's Firestore data page in the Firebase console (used by the first-admin guide).
- `export const CONSOLE_RULES_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/-default-/rules`;`
- `export function firestoreRestBase(): string` — Server only. Where the Firestore REST API lives. When FIRESTORE_EMULATOR_HOST is set (the Firebase emulator, or the fake server used by the browser tests) the same REST calls go there instead of to Go

### `src/lib/constants.ts`
- `export const GROUPS = ["বিজ্ঞান", "ব্যবসায় শিক্ষা", "মানবিক"] as const;`
- `export const CATEGORIES = ["SSC স্মৃতি", "স্কুলজীবন", "বন্ধুরা", "ব্যাচ ইভেন্ট", "রিইউনিয়ন", "অন্যান্য"] as const;` — Gallery categories. The Firestore rules check the very same strings, so change both together.
- `export const DISTRICTS = [ "ঢাকা", "গাজীপুর", "নারায়ণগঞ্জ", "নরসিংদী", "মানিকগঞ্জ", "মুন্সীগঞ্জ", "কিশোরগঞ্জ", "টাঙ্গাইল", "ফরিদপুর", "গোপালগঞ্জ", "মাদারীপুর", "রাজবাড়ী", "শরীয়তপুর", "চট্টগ্রাম", "কক্সবাজার", "কুমিল্লা", "ফেনী"`
- `export const VISIBILITY: { value: Visibility; label: string; hint: string }[] = [ { value: "private", label: "শুধু আমি", hint: "অন্য কেউ আপনার প্রোফাইল দেখতে পাবে না।" }, { value: "members", label: "যাচাইকৃত সদস্যরা", hint: "অ্যাড`
- `export const ACCOUNT_STATUS: Record<AccountStatus, { label: string; tone: Tone }> =`
- `export const PHOTO_STATUS: Record<string, { label: string; tone: Tone }> =`
- `export const POST_STATUS: Record<string, { label: string; tone: Tone }> =`
- `export const ROLE_LABEL: Record<Role | "student", string> =`
- `export const IMGBB_URL = /^https:\/\/i\.ibb\.co(\.com)?\//;` — Photos are hosted on ImgBB. The Firestore rules only accept URLs that match this.
- `export const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;`
- `export const NAV = [ { href: "/students", label: "শিক্ষার্থী" }, { href: "/gallery", label: "গ্যালারি" }, { href: "/events", label: "ইভেন্ট" }, { href: "/notices", label: "নোটিশ" }, { href: "/blog", label: "ব্লগ" }, { href: "/cont` — Public navigation, in the order people should meet it.

### `src/lib/db.ts`
- `export function plain<T = Record<string, unknown>>(snap: SnapLike): T & { id: string }` — A snapshot as a plain object with `id`, where every Timestamp has become an ISO string.
- `export const chunk = <T,>(items: readonly T[], size: number): T[][] =>`
- `export async function getByIds<T = Record<string, unknown>>(db: Firestore, name: string, ids: readonly string[]): Promise<(T & { id: string })[]>` — Loads several documents of one collection by id (Firestore allows 30 ids per `in` query).
- `export type Cond = readonly [field: string, op: WhereFilterOp, value: unknown];`
- `export type ListOptions = { where?: readonly Cond[]; orderBy?: readonly [field: string, direction?: "asc" | "desc"]; limit?: number };`
- `export async function listDocs<T = Record<string, unknown>>(name: string, { where: conds = [], orderBy, limit: max = DEFAULT_LIMIT }: ListOptions = {}): Promise<(T & { id: string })[]>` — Lists documents of a collection as plain objects (with `id`, timestamps as ISO strings). Firestore needs a composite index for "filter + order"; until the indexes are deployed that query fails with `f
- `export async function logAudit(action: string, target: string): Promise<void>` — Writes one line to the audit trail. Never throws: a logging hiccup must not undo a real action.
- `export async function refreshPublic(...paths: string[]): Promise<void>` — Asks the server to refresh cached public pages after a change, so visitors see it at once. Never throws.

### `src/lib/errors.ts`
- `export type Explained = { code: string; message: string; hint?: string };` — Turns any Firebase / network error into a Bengali sentence for people and, where useful, a hint for the site owner. `explain(e).message` is safe to show to anyone. `.hint` is for admins and developers
- `export const FALLBACK = "কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।";`
- `export function explain(error: unknown): Explained`
- `export const errorText = (error: unknown) => explain(error).message;` — Shorthand when only the sentence is needed.

### `src/lib/firebase.ts`
- `export const authClient = () => getAuth(app);` — Lazy getters: only called in the browser, so the build never starts Firebase Auth or Firestore.
- `export function dbClient(): Firestore`

### `src/lib/firestore-rest.ts`
- `export type RestDoc = { id: string; data: Record<string, unknown> };`
- `export class FirestoreRestError extends Error` — `code` is the lower-case Firestore status, e.g. "permission-denied" or "failed-precondition".
- `export function decodeValue(v: FsValue): unknown`
- `export function decodeFields(fields: Record<string, FsValue> = {}): Record<string, unknown>`
- `export const decodeDoc = (doc: FsDocument): RestDoc => ({ id: doc.name.split("/").pop() ?? "", data: decodeFields(doc.fields) });`
- `export function encodeValue(v: unknown): FsValue`
- `export type Op = "==" | "!=" | "<" | "<=" | ">" | ">=" | "in" | "array-contains";`
- `export type Where = readonly [field: string, op: Op, value: unknown];`
- `export type OrderBy = readonly [field: string, direction?: "asc" | "desc"];`
- `export type QueryOptions =`
- `export function buildQuery(collection: string, o: QueryOptions = {})`
- `export function sortDocs(docs: RestDoc[], orderBy: readonly OrderBy[]): RestDoc[]`
- `export async function runQuery(collection: string, options: QueryOptions = {}): Promise<RestDoc[]>`
- `export async function countDocs(collection: string, where: readonly Where[] = [], revalidate = 60): Promise<number>`
- `export async function getDocument(path: string, revalidate = 60): Promise<RestDoc | null>` — One document by path ("events/abc"). Returns null when it does not exist. Throws for any other failure, including permission-denied.

### `src/lib/format.ts`
- `export function toDate(v: DateLike): Date | null` — Turns anything date-like into a Date, or null when it is missing or invalid.
- `export const toBn = (n: number | string) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);` — 12 → ১২ (Bengali digits).
- `export const fromBn = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));` — ১২ → 12 (ASCII digits).
- `export const sl = (n: number, width = 2) => toBn(String(n).padStart(width, "0"));` — Serial number shown in lists: 3 → ০৩.
- `export const num = (n: number) => new Intl.NumberFormat("bn-BD").format(n);` — 1234567 → ১২,৩৪,৫৬৭
- `export function dhaka(v: DateLike, withTime = false): string` — Formats a date in Bangladesh time, in Bengali.
- `export function dayParts(v: DateLike)`
- `export function timeAgo(v: DateLike, now = Date.now()): string` — "৫ মিনিট আগে", "গতকাল", or the date for anything older than a month.
- `export const initial = (name?: string) => [...(name?.trim() || "?")][0];` — First visible letter of a name, used for avatars.
- `export function summary(text: string | undefined, max = 160): string` — A short plain-text summary of a longer text.
- `export function hash(s: string): number` — A stable number from a string, used to pick an avatar colour for a name.
- `export function rollValue(roll?: string): number` — Numeric value of a roll such as "১২" or "07", for sorting. Rolls without digits sort last.

### `src/lib/image.ts`
- `export type UploadResult = { url: string; thumb?: string; w?: number; h?: number };`
- `export const ACCEPT_ATTR = "image/jpeg,image/png,image/webp";`
- `export function checkImageFile(file: File): string | null`
- `export type CompressOptions = { maxSide?: number; quality?: number; square?: boolean };`
- `export async function compressImage(file: File, { maxSide = 1600, quality = 0.85, square = false }: CompressOptions = {}): Promise<File>` — Scales the image down (and optionally crops it to a centred square) and re-encodes it as JPEG. Small photos that need no change are returned as they are. Throws a Bengali message if the file cannot be
- `export function uploadImage(file: File, token: string, onProgress?: (percent: number) => void): Promise<UploadResult>` — Sends one image to /api/upload with progress. Rejects with a Bengali message.

### `src/lib/maintenance-client.ts`
- `export async function loadMaintenance(): Promise<MaintenanceSettings>` — The admin's read of siteSettings/maintenance, always from the server.
- `export async function saveMaintenance(next: MaintenanceWrite, before: MaintenanceSettings): Promise<MaintenanceSettings>` — Writes the whole document, reads it back, logs what changed (logAudit).
- `export const toForm`, `export const isDirty`, `export function useMaintenanceLive(enabled?: boolean): MaintenanceLive` — Form shape, unsaved-change check, and a live listener for the admin banner.

### `src/lib/maintenance-gate.ts`
- `export function isOpenPath(pathname: string): boolean` — Which requests stay reachable while the site is closed (admin, login, forgot, Next internals, icons, three self-protecting API routes).
- `export function blockKind(method, pathname, headers, searchParams?): BlockKind` — How a closed request is answered: page, rsc, api or method.
- `export const normalizePath`, `export const isApiPath`

### `src/lib/maintenance.ts`
- `export function readMaintenance(): Promise<MaintenanceCheck>` — The dedicated, never-cached reader of the maintenance document (Edge-safe: fetch only).
- `export function verdict(check, closedOnFailure): GateVerdict`, `export const failsClosed` — What the gate does with an answer, including an unreadable one.
- `export function toMaintenance(data)`, `export function retryAfterSeconds(resumeAt, now?)`, `export function maintenanceHeaders(settings, now?, extra?)`, `export function diffMaintenance(before, after): AuditLine[]`

### `src/lib/roles.ts`
- `export const ROLES: Role[] = ["superAdmin", "admin", "moderator", "editor", "galleryManager"];`
- `export const PERMS =` — Who may open which admin area. The Firestore rules enforce the very same table, so this list only decides what the interface shows; it is never the security boundary.
- `export type Perm = keyof typeof PERMS;`
- `export const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as string[]).includes(v);`
- `export const can = (role: Role | null | undefined, perm: Perm): boolean => !!role && (PERMS[perm] as readonly string[]).includes(role);`
- `export const isStaff = (role: Role | null | undefined) => can(role, "members");` — Staff may moderate members; the other roles manage one area each.

### `src/lib/server-data.ts`
- `export type Loaded<T> = { data: T; failed: boolean };`
- `export const DEFAULT_HOME: HomeSettings =`
- `export const getDirectory = cache(async (): Promise<Loaded<DirectoryEntry[]>> =>` — Everyone whose profile is public and verified, newest registrations last. Capped at 1000.
- `export const getProfile = cache(async (id: string): Promise<Loaded<Profile | null>> =>` — A public profile, or null when it does not exist or is not public (the rules answer 403 for those).
- `export const getNotices = cache(async (limit = 50): Promise<Loaded<Notice[]>> =>` — Pinned first, then newest. Expired notices are dropped.
- `export type SplitEvents = { upcoming: EventItem[]; past: EventItem[] };`
- `export const getEvents = cache(async (): Promise<Loaded<SplitEvents>> =>`
- `export const getEvent = cache(async (id: string): Promise<Loaded<EventItem | null>> =>`
- `export const getPhotos = cache(async (category?: string, limit = 48): Promise<Loaded<Photo[]>> =>`
- `export const getPosts = cache(async (limit = 30): Promise<Loaded<Post[]>> =>`
- `export const getPost = cache(async (id: string): Promise<Loaded<Post | null>> =>`
- `export type SiteSettings = { home: HomeSettings; contact: ContactSettings; stats: Stats | null };`
- `export const getSettings = cache(async (): Promise<Loaded<SiteSettings>> =>`
- `export const getPublicCounts = cache(async (): Promise<Loaded<{ photos: number; upcomingEvents: number }>> =>` — Numbers for the home page. Counts are rounded to 5-minute windows so the request body (and its cache key) stays stable.
- `export async function getSitemapIds(): Promise<{ profiles: string[]; posts: string[]; events: string[] }>` — Ids for the sitemap.

### `src/lib/types.ts`
- `export type Visibility = "private" | "members" | "public";` — Shared document shapes. Every date is an ISO-8601 string, whether the document came from the server (Firestore REST) or from the browser SDK (see `plain()` in db.ts), so the same objects can be passed
- `export type AccountStatus = "pending" | "verified" | "rejected" | "suspended";`
- `export type Role = "superAdmin" | "admin" | "moderator" | "editor" | "galleryManager";`
- `export type Tone = "neutral" | "brand" | "ok" | "warn" | "bad";`
- `export type Profile =`
- `export type DirectoryEntry = Pick<Profile, "id" | "name" | "roll" | "school" | "district" | "group" | "passingYear" | "photoUrl" | "visibility" | "createdAt">;` — What the public directory needs. Never contains email or anything private.
- `export type Account = { id: string; email?: string; status: AccountStatus; createdAt?: string };`
- `export type Photo =`
- `export type Post =`
- `export type EventItem =`
- `export type Notice = { id: string; title: string; body?: string; pinned: boolean; publishedAt?: string; expiresAt?: string | null };`
- `export type Message = { id: string; name: string; email: string; subject: string; message: string; status: "new" | "resolved"; createdAt?: string };`
- `export type AuditLog = { id: string; adminId: string; adminName?: string; action: string; target: string; at?: string };`
- `export type RoleDoc = { id: string; role: Role; email?: string; name?: string; updatedAt?: string };`
- `export type HomeSettings = { heroTitle: string; heroText: string };`
- `export type ContactSettings = { email?: string; phone?: string; address?: string; facebook?: string; hours?: string };`
- `export type Stats = { members: number };`

### `src/lib/use-async.ts`
- `export type AsyncState<T> =`
- `export function useAsync<T>(load: () => Promise<T>, key: string, enabled = true): AsyncState<T>` — Loads data in an effect and keeps the three states every screen needs (loading, error, data) in one place. A slow response from an earlier call can never overwrite a newer one. Pass `enabled: false` t

### `src/lib/use-upload.ts`
- `export function useUpload()` — Picks a photo → shrinks it in the browser → sends it to /api/upload → gives back the hosted URLs.  const { upload, busy, progress } = useUpload(); const { url, thumb, w, h } = await upload(file, { squ

### `src/lib/validators.ts`
- `export type Errors<K extends string = string> = Partial<Record<K, string>>;`
- `export type Checked<T, K extends string = string> = { ok: boolean; value: T; errors: Errors<K> };`
- `export const clean = (s: unknown, multiline = false): string =>` — Trims and collapses runs of spaces. Line breaks are kept when `multiline` is true.
- `export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 254;`
- `export function normalizeFacebook(input: string): string | null` — "rahim.uddin", "fb.com/rahim" and full links all become https://www.facebook.com/…; anything else is rejected (returns null).
- `export type ProfileInput =`
- `export type ProfileWrite =`
- `export function validateProfile(input: ProfileInput): Checked<ProfileWrite, keyof ProfileWrite>`
- `export function profileCompleteness(p: Partial<Record<string, unknown>> | null | undefined)` — The checklist behind the "profile completeness" meter.
- `export type ContactInput = { name: string; email: string; subject: string; message: string };`
- `export function validateContact(input: ContactInput): Checked<ContactInput, keyof ContactInput>`
- `export type PhotoInput = { caption?: string; credit?: string; category: string };`
- `export function validatePhoto(input: PhotoInput): Checked<Required<PhotoInput>, keyof PhotoInput>`
- `export type PostInput = { title: string; body: string };`
- `export function validatePost(input: PostInput): Checked<PostInput & { excerpt: string }, keyof PostInput>`
- `export type EventInput = { title: string; description?: string; venue?: string; startsAt: string; capacity: string | number };`
- `export function validateEvent(input: EventInput): Checked<{ title: string; description: string; venue: string; startsAt: Date | null; capacity: number }, keyof EventInput>`
- `export type NoticeInput = { title: string; body?: string; pinned?: boolean };`
- `export function validateNotice(input: NoticeInput): Checked<{ title: string; body: string; pinned: boolean }, keyof NoticeInput>`
- `export function toLocalInput(d: Date | null): string` — Converts a Date to the "YYYY-MM-DDTHH:mm" text a <input type="datetime-local"> wants, in Bangladesh time.

### `src/lib/verify-token.ts`
- `export type Caller = { uid: string; email?: string; emailVerified: boolean };`
- `export async function verifyIdToken(token: string, keys?: JWTVerifyGetKey): Promise<Caller | null>`
- `export const bearer = (req: Request) => (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();` — The token from an `Authorization: Bearer …` header, or an empty string.
- `export function createLimiter(max: number, windowMs: number)` — A tiny in-memory limiter (per server instance): at most `max` hits per `windowMs` for each key.

## src/components/ui

### `src/components/ui/Avatar.tsx`
- `export function Avatar({ name, src, size = 44, className = "" }: { name?: string; src?: string; size?: number; className?: string })` — A round profile picture. Falls back to the first letter of the name on a tint picked from the name (also if the image fails to load).

### `src/components/ui/Badge.tsx`
- `export function Badge({ tone = "neutral", icon: Icon, children, className = "" }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string })` — A small status pill. Tone carries meaning: ok = done/verified, warn = waiting, bad = refused/problem.

### `src/components/ui/Button.tsx`
- `export type ButtonVariant = "primary" | "soft" | "outline" | "ghost" | "danger" | "success";`
- `export type ButtonSize = "sm" | "md" | "lg";`
- `export function buttonClass({ variant = "primary", size = "md", full = false, iconOnly = false }: Own & { iconOnly?: boolean } = {}, extra = ""): string` — The class list of a button, for places that need a styled <a> or <label> instead of a <button>.
- `export function Button(props: ButtonProps | LinkProps)` — One button for the whole site. Pass `href` and it becomes a link with the same look. Buttons never submit a form unless you ask: `type` defaults to "button".
- `export function IconButton(` — A square icon-only button. `label` is required: it is the accessible name and the tooltip.

### `src/components/ui/Confirm.tsx`
- `export type ConfirmOptions =`
- `export function ConfirmProvider({ children }: { children: ReactNode })` — Replaces the browser's confirm() with a proper dialog: `if (await confirm({ title: "ছবিটি মুছবেন?" })) …`
- `export const useConfirm = () => useContext(Ctx);`

### `src/components/ui/CopyButton.tsx`
- `export function CopyButton({ text, label = "কপি করুন", size = "sm" }: { text: string; label?: string; size?: "sm" | "md" })` — Copies `text` to the clipboard and says so.

### `src/components/ui/EmptyState.tsx`
- `export function EmptyState({ icon: Icon, title, children, action, className = "" }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; className?: string })` — What to show when there is nothing yet. It should say what the screen is for and offer the next step.
- `export function ErrorState({ error, onRetry, hint = false, title, className = "" }: { error?: unknown; onRetry?: () => void; hint?: boolean; title?: string; className?: string })` — What to show when loading failed: a plain Bengali sentence, an optional hint for the site owner (`hint` is meant for admin screens), and a retry button.

### `src/components/ui/Field.tsx`
- `export function Field(` — A labelled form control with a hint and an error message. By default the <label> wraps the control, so clicking the text focuses it. Use as="div" for groups of radios.
- `export function Input({ className = "", invalid, ...rest }: ComponentProps<"input"> & Invalid)`
- `export function Textarea({ className = "", invalid, ...rest }: ComponentProps<"textarea"> & Invalid)`
- `export function Select({ className = "", invalid, children, ...rest }: ComponentProps<"select"> & Invalid)`
- `export function PasswordInput({ className = "", invalid, ...rest }: Omit<ComponentProps<"input">, "type"> & Invalid)` — A password box with a show/hide toggle (people mistype passwords on phones).

### `src/components/ui/FileDrop.tsx`
- `export function FileDrop(` — A drop zone that is also a normal file button (works with the keyboard and on phones). It only hands the chosen file(s) to `onFiles`; what happens next (compress, upload, preview) is up to the screen.

### `src/components/ui/Modal.tsx`
- `export function Modal(` — A dialog that slides up from the bottom on phones and pops in the middle on larger screens. Escape and a click on the backdrop close it, focus stays inside while it is open and returns afterwards, and

### `src/components/ui/PageHeader.tsx`
- `export function PageHeader({ title, description, actions, className = "" }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string })` — The title block at the top of every page: a heading, one sentence of purpose, and the page's main actions.
- `export function Section(` — A titled block of a public page (home, notices…). Headings stay plain: structure comes from spacing, not decoration.

### `src/components/ui/Prose.tsx`
- `export default function Prose({ text, className = "" }: { text: string; className?: string })` — Renders plain text with a tiny, safe subset of Markdown (it never injects HTML). Blocks are separated by a blank line: "## heading", "- list", "1. numbered", "> quote", "**bold**", "[text](https://lin

### `src/components/ui/Skeleton.tsx`
- `export function Skeleton({ className = "" }: { className?: string })` — A shimmering placeholder. Size it with Tailwind classes: <Skeleton className="h-6 w-40" />.
- `export function SkeletonList({ rows = 4, className = "", rowClassName = "h-16" }: { rows?: number; className?: string; rowClassName?: string })` — Placeholder rows for a list that is still loading.

### `src/components/ui/Stat.tsx`
- `export function Stat({ label, value, icon: Icon, tone = "brand", href, note }: { label: string; value: string; icon: LucideIcon; tone?: Tone; href?: string; note?: string })` — A number with a label and an icon. With `href` the whole tile is a link (used for the admin queues).

### `src/components/ui/Tabs.tsx`
- `export type TabItem<T extends string> = { value: T; label: string; count?: number };`
- `export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (value: T) => void; items: TabItem<T>[]; label?: string })` — Pill tabs. Arrow keys move between them, as people expect from tabs.

### `src/components/ui/Toast.tsx`
- `export function ToastProvider({ children }: { children: ReactNode })` — Short messages that confirm what just happened ("Published") or what went wrong. Use `const toast = useToast()`. The same word the button used is the word the toast uses.
- `export const useToast = () => useContext(Ctx);`

## src/components/layout

### `src/components/layout/Intro.tsx`
- `export default function Intro()` — The welcome curtain. Whether it plays is decided before the first paint by the boot script in layout.tsx (home page, first visit of the session, no reduced motion), which sets data-intro="1" on <html>

### `src/components/layout/Logo.tsx`
- `export function LogoMark({ className = "size-9", tile = false, px = 40 }: LogoMarkProps)` — The official batch logo (the "25" with three students and an open book) as a transparent PNG (public/logo-128.png, -256, -512; the 750 px master is public/logo.png). It keeps its own colours: on the dark theme it sits on a soft-white tile, `tile` forces the tile in every theme.
- `export default function Logo({ className = "", markClassName }: { className?: string; markClassName?: string })`

### `src/components/layout/SiteChrome.tsx`
- `export default function SiteChrome({ children }: { children: ReactNode })` — The frame of every public page: header, footer and the phone tab bar around the page.

### `src/components/layout/SiteFooter.tsx`
- `export default async function SiteFooter()` — Server-rendered: contact details come from the site settings that admins edit, and refresh on their own every few minutes.

### `src/components/layout/SiteHeader.tsx`
- `export default function SiteHeader()` — Sticky top bar. On phones the main links move to the bottom tab bar, so the header only keeps the logo and the account.

### `src/components/layout/TabBar.tsx`
- `export default function TabBar()` — The phone navigation: four main places and a sheet for the rest. Hidden on wide screens, where the header has the links.

### `src/components/layout/ThemeToggle.tsx`
- `export default function ThemeToggle()` — Switches between light and dark. The icon is picked by CSS (`dark:` variants), so the server-rendered button is already right and nothing flashes. The choice is remembered in localStorage; the boot sc

### `src/components/layout/UserMenu.tsx`
- `export default function UserMenu()` — The right end of the header: login buttons when signed out, an avatar with a small menu when signed in.

### `src/components/layout/nav.ts`
- `export const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));` — True when `href` is the page being shown, or a section that contains it ("/gallery" is active on "/gallery/…").

## src/components

### `src/components/NotFoundView.tsx`
- `export default function NotFoundView({ title = "পাতাটি খুঁজে পাওয়া যায়নি", children }: { title?: string; children?: string })` — Shown for a page that does not exist. It is a roll-call joke: this name is not on the list.

### `src/components/Providers.tsx`
- `export default function Providers({ children }: { children: ReactNode })` — Everything that needs React context for the whole site: who is signed in, toasts, and confirmation dialogs.

### `src/components/maintenance/MaintenanceScreen.tsx`
- `export default function MaintenanceScreen({ settings, now, preview?, theme? }: MaintenanceScreenProps)` — The visitor-facing maintenance screen (also used by the admin preview). Server-renderable, no client JavaScript; parts: AmbientBackdrop, LogoSeal, StatusPill, ReopenPanel, ActivityLine; styles in maintenance.css (`mt-` classes).

### `src/components/admin/maintenance/MaintenancePanel.tsx`
- `export default function MaintenancePanel()` — The maintenance section of /admin/settings. Siblings: MaintenanceSwitch (the ON/OFF switch), ActivateDialog (the "close the site?" dialog), MaintenancePreview (preview in a phone or desktop frame), MaintenanceBanner (the strip in AdminShell while the site is closed).

## CSS tokens (src/app/globals.css)

Use through Tailwind utilities (`bg-surface`, `text-muted`, `border-line`, `text-brand`, `bg-brand-soft`, `text-ok`, `bg-warn-soft`, `text-bad`, `rounded-card`, `shadow-float`…) rather than raw variables.

`--accent`, `--accent-ink`, `--accent-soft`, `--bad`, `--bad-soft`, `--bg`, `--brand`, `--brand-ink`, `--brand-soft`, `--brand-strong`, `--btn-h`, `--color-accent`, `--color-accent-ink`, `--color-accent-soft`, `--color-bad`, `--color-bad-soft`, `--color-bg`, `--color-brand`, `--color-brand-ink`, `--color-brand-soft`, `--color-brand-strong`, `--color-faint`, `--color-ink`, `--color-line`, `--color-line-strong`, `--color-muted`, `--color-ok`, `--color-ok-soft`, `--color-surface`, `--color-surface-2`, `--color-warn`, `--color-warn-soft`, `--elev-float`, `--elev-pop`, `--faint`, `--font-body`, `--font-sans`, `--hero-wait`, `--ink`, `--line`, `--line-strong`, `--muted`, `--notch`, `--ok`, `--ok-soft`, `--radius-card`, `--radius-control`, `--shadow-float`, `--shadow-pop`, `--step`, `--stub`, `--surface`, `--surface-2`, `--warn`, `--warn-soft`

## Component classes (src/app/globals.css, `@layer components`)

`.dark`, `.container-page`, `.container-narrow`, `.display`, `.h1`, `.h2`, `.lead`, `.btn`, `.btn-primary`, `.btn-soft`, `.btn-outline`, `.btn-ghost`, `.btn-danger`, `.btn-success`, `.btn-sm`, `.btn-lg`, `.btn-icon`, `.field`, `.field-label`, `.field-hint`, `.field-error`, `.input`, `.choice`, `.card`, `.card-pad`, `.card-hover`, `.chip`, `.badge`, `.badge-brand`, `.badge-ok`, `.badge-warn`, `.badge-bad`, `.tabs`, `.tab`, `.tab-count`, `.skeleton`, `.stamp`, `.stamp-ok`, `.stamp-warn`, `.register`, `.register-row`, `.register-sl`, `.ruled`, `.ticket`, `.ticket-stub`, `.ticket-past`, `.slip`, `.slip-pinned`, `.id-card`, `.id-card-band`, `.id-card-photo`, `.site-header`, `.navlink`, `.tabbar`, `.tabbar-item`, `.has-tabbar`, `.overlay`, `.modal`, `.modal-wide`, `.toast-region`, `.toast`, `.data-table`, `.prose-bn`, `.masonry`, `.no-scrollbar`, `.intro`, `.intro-mark`, `.avatar-fallback`

Keyframes: `shimmer`, `fade`, `sheet`, `pop`, `toast-in`, `row-in`, `intro-out`, `intro-mark`

## Added in the final pass

- `src/lib/format.ts`: `clock()` writes the time of day in Bangla for Asia/Dhaka ("সকাল ৯:৩০", "দুপুর ১২টা") and never prints AM or PM. `dhaka(date, true)` and `dayParts().time` use it.
- `src/lib/csv.ts`: `toCsv()` and `downloadCsv()`. The file starts with a byte-order mark so Bengali opens correctly in Excel, and a cell that starts with `= + - @` gets a leading apostrophe so a spreadsheet never runs visitor text as a formula.
- `src/lib/use-scroll-to-current.ts`: `useScrollToCurrent(key, ready)` centres the current item of a menu that scrolls sideways on a phone. The dashboard tab bar and the admin menu use it.
- `src/lib/validators.ts`: the settings forms use `validateHomeSettings` and `validateContactSettings`. The same file validates profiles, photos, posts, events, notices and the contact form.
- `src/components/blog/BodyBox.tsx`: the writing box shared by members and staff. A text area with a small formatting toolbar, a live preview drawn by `Prose`, and a reading-time label.
- `src/components/ui/Stat.tsx`: the `stacked` prop puts the icon above the label on narrow screens (the admin overview tiles use it).
- `src/components/auth/LoginForm.tsx`: reads `?next=` from `window.location` only when needed, after login. `useSearchParams()` would put the whole form behind a Suspense fallback, and the server HTML of `/login` would be empty.
- `src/app/globals.css`: `@layer base` gives `.grid` one `minmax(0, 1fr)` column, so a lone grid item can never push a phone-width page wider than the screen. Explicit `grid-cols-*` classes still win.
- `src/app/(site)/students/[id]/page.tsx`: a hidden, unverified or missing profile answers 200 on purpose, not 404. The page opens, and `ProfileFallback` lets a signed-in member's browser ask Firestore, where the rules decide. The server HTML never contains the person, and the page is marked `noindex`.
- `tests/smoke.mjs` and `tests/e2e/fake-firestore.mjs`: the smoke test starts a fake Firestore REST server, builds the site against it, starts the site and checks the pages, hidden data, 404s, security headers and API refusals. It deletes its own `.next` when it finishes, so run `npm run build` again before deploying.
- Icons and share images: `public/icons/*`, `src/app/apple-icon.png`, `src/app/opengraph-image.png` and `src/app/twitter-image.png`, with `.alt.txt` files holding the share images' alt text.
