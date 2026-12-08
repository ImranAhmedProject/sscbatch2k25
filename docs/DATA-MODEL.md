# Data model

The single source of truth for `firestore.rules`, the pages, and the tests. If you change a field here, change the rules
(`firestore.rules`), the validators (`src/lib/validators.ts`) and the types (`src/lib/types.ts`) in the same commit.

All times are Firestore `Timestamp`s. "now" always means `serverTimestamp()`, never a client clock (the rules check
`createdAt == request.time`). Reads through the browser SDK are converted to ISO strings by `plain()` in `src/lib/db.ts`;
reads through the REST API (`src/lib/firestore-rest.ts`) already come back as ISO strings.

Optional text fields are written as `""` when empty (never `null`/missing), so the rules can use `is string`.

## Who is who

| Who | How the rules know | Can do |
| --- | --- | --- |
| Visitor | `request.auth == null` | Read public data, send a contact message |
| Account | signed in, `users/{uid}` exists | Own `users` / `publicProfiles` records |
| Member | `users/{uid}.status == "verified"` | Upload photos, write posts, RSVP, read "members only" profiles |
| Staff | `roles/{uid}.role` (or a custom claim `role`) | See `PERMS` in `src/lib/roles.ts` — the rules mirror that table exactly |

The first `superAdmin` is created by hand in the Firebase Console: collection `roles`, document id = the person's uid,
field `role` = `"superAdmin"`. After that, super admins manage roles from `/admin/roles`.

## Collections

### `users/{uid}` — private account record (never public)
`email` string (equals the token email) · `status` `"pending" | "verified" | "rejected" | "suspended"` · `createdAt` ·
`statusBy` uid · `statusAt` · `statusNote` string ≤ 200 (shown to the member, e.g. why a request was declined).
- Create: owner only, keys exactly `email, status, createdAt`, `status == "pending"`.
- Update: staff with `members`, keys ⊆ `status, statusBy, statusAt, statusNote`.
- Read: owner, staff with `members`.

### `publicProfiles/{uid}` — the member's profile
`name` 2–80 · `roll` digits ≤ 8 or `""` · `school` 1–120 · `district` 1–60 · `group` ∈ GROUPS · `passingYear` int 2000–2100 ·
`bio` ≤ 500 · `college` ≤ 120 · `facebook` `""` or https facebook/fb link ≤ 200 · `photoUrl` `""` or an ImgBB URL ·
`visibility` `"private" | "members" | "public"` · `verified` bool · `createdAt` · `updatedAt`.
- Create: owner, `verified == false`.
- Update: owner, keys ⊆ the editable set (everything except `verified`, `createdAt`), `verified` unchanged, not while suspended.
  Staff with `members`: keys ⊆ `verified, name, bio, photoUrl, updatedAt` (approve, fix a typo, remove an unsuitable photo/bio).
- Read: anybody if `visibility == "public" && verified`; a verified member if `visibility in ["members","public"] && verified`;
  the owner always; staff with `members` always.
- Delete: staff with `members` (superAdmin/admin only in practice).
- Approving a member = batch of `users/{uid}.status = "verified"` + `publicProfiles/{uid}.verified = true` (+ `stats/members` refresh).

### `roles/{uid}` — staff roles
`role` ∈ `superAdmin | admin | moderator | editor | galleryManager` · `email` · `name` · `updatedAt` · `updatedBy`.
- Read: owner (the app reads its own role on sign-in) and superAdmin. Write: superAdmin only.

### `galleryPhotos/{id}`
`url`, `thumb` (ImgBB URLs) · `w`, `h` ints 1–10000 · `caption` ≤ 200 · `credit` ≤ 80 · `category` ∈ CATEGORIES ·
`ownerId` · `ownerName` ≤ 80 · `status` `"pending" | "approved" | "rejected"` · `createdAt` · `reviewedBy` · `reviewedAt`.
- Read: anybody if `status == "approved"`; owner; staff with `gallery`.
- Create: a verified member with `ownerId == uid`, `status == "pending"`; staff with `gallery` may create `approved`.
- Update: staff with `gallery` — keys ⊆ `status, caption, credit, category, reviewedBy, reviewedAt`;
  owner while pending — keys ⊆ `caption, credit, category`.
- Delete: owner, staff with `gallery`.

### `blogPosts/{id}`
`title` 3–140 · `body` 20–20000 · `excerpt` ≤ 180 · `authorId` · `authorName` ≤ 80 · `status`
`"draft" | "pending" | "published" | "rejected"` · `createdAt` · `updatedAt` · `publishedAt` · `reviewNote` ≤ 200.
- Read: anybody if `published`; the author; staff with `blog`.
- Create: verified member, `authorId == uid`, `authorName ==` the name in their profile, `status in ["draft","pending"]`.
  Staff with `blog` may create `published` directly.
- Update: author while `draft | pending | rejected` — keys ⊆ `title, body, excerpt, status, updatedAt`, status stays in `draft | pending`.
  Staff with `blog`: any change (publish sets `publishedAt`, reject sets `reviewNote`).
- Delete: author (not while published), staff with `blog`.

### `announcements/{id}` — notices
`title` 3–140 · `body` ≤ 3000 · `pinned` bool · `publishedAt` · `expiresAt` (timestamp or null) · `createdBy` · `updatedAt`.
- Read: anybody. Write: staff with `notices`.

### `events/{id}`
`title` 3–120 · `description` ≤ 2000 · `venue` ≤ 160 · `startsAt` · `capacity` int 0–10000 (0 = unlimited) ·
`registeredCount` int ≥ 0 · `createdAt` · `createdBy` · `updatedAt`.
- Read: anybody. Create/delete: staff with `events` (create needs `registeredCount == 0`).
- Update: staff with `events` (they may also correct `registeredCount`, e.g. after removing an attendee), **or** a verified member changing only `registeredCount` by exactly ±1 in the
  same batch as their registration document (`existsAfter`/`getAfter` in the rules), within capacity and before `startsAt`.

### `eventRegistrations/{eventId}_{uid}`
`eventId` · `uid` · `name` ≤ 80 · `createdAt`.
- Create: verified member, id == `eventId_uid`, together with `registeredCount + 1` on the event.
- Delete: the member (together with `registeredCount - 1`) or staff with `events`.
- Read: the member, staff with `events` (the attendee list).

### `supportMessages/{id}` — contact form
`name` 2–80 · `email` ≤ 254 · `subject` 3–120 · `message` 10–2000 · `status` `"new" | "resolved"` · `createdAt` · `uid` (optional, only if signed in).
- Create: **anybody**, with exactly those keys and `status == "new"`. Read/delete: staff with `messages`.
  Update: staff with `messages`, keys ⊆ `status, resolvedBy, resolvedAt`.

### `adminAuditLogs/{id}`
`adminId` (== the writer's uid) · `adminName` ≤ 80 · `action` ≤ 60 · `target` ≤ 200 · `at`.
- Create: any staff member. Read: staff with `audit`. Never updated or deleted.

### `siteSettings/{id}` — ids `home`, `contact`, `stats`, `maintenance`
- `home`: `heroTitle` ≤ 120, `heroText` ≤ 600. `contact`: `email`, `phone`, `address`, `facebook`, `hours` (each ≤ 200). `stats`: `members` int.
- `maintenance`: the switch that closes the public site (details in [MAINTENANCE.md](MAINTENANCE.md)). Always written whole, with exactly these fields:
  `enabled` bool, `reasonType` one of `scheduled | upgrade | technical | security | server | content | other`,
  `reason` 3–120 (what visitors read as the reason; for `other` it is the admin's own words), `title` 3–100 (headline),
  `message` 0–800 (the explanation; may be empty), `estimatedResumeAt` timestamp or `null` (stored in UTC; it is only an
  estimate and never reopens the site), `updatedAt` server time. It holds nothing private: no admin name or uid (the audit
  log says who changed it). The rules allow three times these limits, like everywhere else.
- Read: anybody. Write: staff with `settings`; staff with `members` may also write `stats` (`members`, `updatedAt` only).

Everything else is denied.

## Reads and writes by layer

- **Public pages** (server components) read through `src/lib/server-data.ts` → REST, signed out, so only what the rules
  show to a visitor can appear. They are cached for 1–5 minutes; after a change the browser asks `/api/revalidate` to refresh
  the affected pages (`refreshPublic("/gallery")` in `src/lib/db.ts`).
- **The maintenance gate** (`src/middleware.ts`) is the one exception to caching: it reads `siteSettings/maintenance`
  through its own reader, `readMaintenance()` in `src/lib/maintenance.ts`, with `cache: "no-store"` on every request.
- **Signed-in screens** (client components) use the Firebase SDK directly; the rules are the only gatekeeper.
  `listDocs()` in `src/lib/db.ts` wraps queries and falls back to sorting in memory when an index is missing.
- **Uploads** go to `/api/upload` (ImgBB key stays on the server); the returned URL is then stored in a document.

## Rules details the client code depends on

- Every staff update must set `updatedAt` to the server time (`request.time`). A staff update of a gallery photo must also set `reviewedBy` to the staff member's UID and `reviewedAt` to the server time, on every edit (approve, reject, change the category, hide), not only on the first review.
- Reopening a support message removes `resolvedBy` and `resolvedAt` with `deleteField()`.
- A post that staff publish gets `publishedAt` set to the server time in the same write that sets `status: "published"`.
- Joining or leaving an event is one batch: the registration document is created or deleted and `registeredCount` changes by exactly 1. The rules check both sides with `existsAfter` and `getAfter`.
- A rules request may make at most 10 access calls (`get`, `exists`, ...) for one operation and 20 for a batch, and every staff write already spends two on its permission check. That is why bulk actions are cut into small groups: members in fours, photo approvals up to eight, event registration deletes up to six.
- Image URLs must match `https://i.ibb.co/...` (or `i.ibb.co.com`), and text fields have length limits; the client validators in `src/lib/validators.ts` check the same limits first, so people see a friendly message instead of a rules error.
- The security rules have not been run against the Firebase emulator in the environment that built this project. Run `npm run test:rules` once (see `docs/SETUP.md`).

## galleryPosts/{postId} (member feed)

Fields: authorId, authorName, text, images (up to 10 ImgBB URLs), createdAt.
Subcollections: `reactions/{uid}` {type}; `comments/{id}` {authorId, authorName, text, createdAt, updatedAt?}.
Read: verified members and gallery staff. Delete: owner or gallery staff. No stored counters.
Authors edit text and images (updatedAt). Deleting sets `deleting: true`, clears subcollections, then removes the post.
Photos are not copied into posts; they are read from publicProfiles so visibility settings apply.
