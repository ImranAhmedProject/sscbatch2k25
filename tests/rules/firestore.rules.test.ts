/**
 * Security-rules tests. They run against the Firestore emulator:
 *
 *     npm run test:rules
 *
 * (needs Java and a one-time emulator download, which is why they are not part of `npm test`.)
 * Every case asks the same question the real site asks: "may THIS person do THAT?".
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { Timestamp, addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type FieldValue } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

const SUPER = "super1";
const ADMIN = "admin1";
const MOD = "mod1";
const EDITOR = "editor1";
const GALLERY = "gallery1";
const MEMBER = "member1";
const MEMBER2 = "member2";
const PENDING = "pending1";
const SUSPENDED = "suspended1";
const STRANGER = "stranger1"; // signed in, but never registered

const IMG = "https://i.ibb.co/abc/photo.jpg";
const EV = "ev1";
const future = () => Timestamp.fromMillis(Date.now() + 7 * 86_400_000);
const past = () => Timestamp.fromMillis(Date.now() - 7 * 86_400_000);

const as = (uid: string) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const photoDoc = (uid: string, over: Record<string, unknown> = {}) => ({ url: IMG, thumb: IMG, w: 800, h: 600, caption: "", credit: "", category: "বন্ধুরা", ownerId: uid, ownerName: "রহিম", status: "pending", createdAt: serverTimestamp(), ...over });
const profileDoc = (over: Record<string, unknown> = {}) => ({ name: "রহিম উদ্দিন", roll: "12", school: "ঢাকা কলেজিয়েট স্কুল", district: "ঢাকা", group: "বিজ্ঞান", passingYear: 2025, bio: "", college: "", facebook: "", photoUrl: "", visibility: "members", verified: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over });
const postDoc = (uid: string, over: Record<string, unknown> = {}) => ({ title: "আমাদের স্মৃতি", body: "এটি একটি দীর্ঘ লেখা যা কমপক্ষে বিশ অক্ষরের।", excerpt: "এটি একটি দীর্ঘ লেখা", authorId: uid, authorName: "রহিম উদ্দিন", status: "pending", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over });
const eventDoc = (over: Record<string, unknown> = {}) => ({ title: "রিইউনিয়ন", description: "", venue: "স্কুলের মাঠ", startsAt: future(), capacity: 2, registeredCount: 0, createdAt: serverTimestamp(), createdBy: ADMIN, updatedAt: serverTimestamp(), ...over });
const maintenanceDoc = (over: Record<string, unknown> = {}) => ({ enabled: true, reasonType: "upgrade", reason: "ওয়েবসাইট আপগ্রেড", title: "আমরা সাইটটি আরও সুন্দর করছি", message: "কিছুক্ষণের মধ্যেই ফিরে আসছি।", estimatedResumeAt: future(), updatedAt: serverTimestamp(), ...over });
const messageDoc = (over: Record<string, unknown> = {}) => ({ name: "রহিম", email: "rahim@example.com", subject: "একটি প্রশ্ন", message: "আমার একটি প্রশ্ন আছে।", status: "new", createdAt: serverTimestamp(), ...over });

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "ssc-rules-test", firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8") } });
});
afterAll(() => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const t = Timestamp.now();
    const roles: [string, string][] = [[SUPER, "superAdmin"], [ADMIN, "admin"], [MOD, "moderator"], [EDITOR, "editor"], [GALLERY, "galleryManager"]];
    for (const [uid, role] of roles) await setDoc(doc(db, "roles", uid), { role, updatedAt: t, updatedBy: SUPER });
    const accounts: [string, string][] = [[MEMBER, "verified"], [MEMBER2, "verified"], [PENDING, "pending"], [SUSPENDED, "suspended"]];
    for (const [uid, status] of accounts) await setDoc(doc(db, "users", uid), { email: `${uid}@example.com`, status, createdAt: t });
    await setDoc(doc(db, "publicProfiles", MEMBER), profileDoc({ verified: true, createdAt: t, updatedAt: t }));
    await setDoc(doc(db, "events", EV), eventDoc({ createdAt: t, updatedAt: t }));
  });
});

describe("account records (users)", () => {
  it("lets a new person create their own pending record", async () => {
    await assertSucceeds(setDoc(doc(as(STRANGER), "users", STRANGER), { email: `${STRANGER}@example.com`, status: "pending", createdAt: serverTimestamp() }));
  });
  it("refuses a record that is already verified, for someone else, or with another email", async () => {
    const db = as(STRANGER);
    await assertFails(setDoc(doc(db, "users", STRANGER), { email: `${STRANGER}@example.com`, status: "verified", createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db, "users", "other"), { email: `${STRANGER}@example.com`, status: "pending", createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db, "users", STRANGER), { email: "someone.else@example.com", status: "pending", createdAt: serverTimestamp() }));
  });
  it("does not let a person approve themselves", async () => {
    await assertFails(updateDoc(doc(as(PENDING), "users", PENDING), { status: "verified", statusBy: PENDING, statusAt: serverTimestamp() }));
  });
  it("lets a moderator approve, and records who did it", async () => {
    await assertSucceeds(updateDoc(doc(as(MOD), "users", PENDING), { status: "verified", statusBy: MOD, statusAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(MOD), "users", PENDING), { status: "verified", statusBy: ADMIN, statusAt: serverTimestamp() }));
  });
  it("keeps accounts private", async () => {
    await assertSucceeds(getDoc(doc(as(MEMBER), "users", MEMBER)));
    await assertFails(getDoc(doc(as(MEMBER), "users", MEMBER2)));
    await assertFails(getDoc(doc(anon(), "users", MEMBER)));
    await assertSucceeds(getDocs(collection(as(MOD), "users")));
    await assertFails(getDocs(collection(as(EDITOR), "users")));
  });
});

describe("student profiles (publicProfiles)", () => {
  it("lets a student create their own profile, but never as verified", async () => {
    await assertSucceeds(setDoc(doc(as(STRANGER), "publicProfiles", STRANGER), profileDoc()));
    await assertFails(setDoc(doc(as("stranger2"), "publicProfiles", "stranger2"), profileDoc({ verified: true })));
    await assertFails(setDoc(doc(as("stranger3"), "publicProfiles", STRANGER), profileDoc()));
  });
  it("refuses an unsafe facebook link or photo address", async () => {
    const db = as(STRANGER);
    await assertFails(setDoc(doc(db, "publicProfiles", STRANGER), profileDoc({ facebook: "https://evil.com/facebook.com/x" })));
    await assertFails(setDoc(doc(db, "publicProfiles", STRANGER), profileDoc({ photoUrl: "https://evil.com/me.jpg" })));
    await assertSucceeds(setDoc(doc(db, "publicProfiles", STRANGER), profileDoc({ facebook: "https://www.facebook.com/rahim", photoUrl: IMG })));
  });
  it("lets the owner edit details but not the verified flag", async () => {
    const ref = doc(as(MEMBER), "publicProfiles", MEMBER);
    await assertSucceeds(updateDoc(ref, { bio: "নতুন পরিচিতি", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { verified: false, updatedAt: serverTimestamp() }));
  });
  it("stops a suspended student from editing their profile", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), "publicProfiles", SUSPENDED), profileDoc({ createdAt: Timestamp.now(), updatedAt: Timestamp.now() })));
    await assertFails(updateDoc(doc(as(SUSPENDED), "publicProfiles", SUSPENDED), { bio: "চেষ্টা", updatedAt: serverTimestamp() }));
  });
  it("shows a verified members-only profile to members only", async () => {
    await assertSucceeds(getDoc(doc(as(MEMBER2), "publicProfiles", MEMBER)));
    await assertFails(getDoc(doc(anon(), "publicProfiles", MEMBER)));
    await assertFails(getDoc(doc(as(PENDING), "publicProfiles", MEMBER)));
  });
  it("shows a verified public profile to everyone, and an unverified one to nobody", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const t = Timestamp.now();
      await setDoc(doc(db, "publicProfiles", MEMBER2), profileDoc({ visibility: "public", verified: true, createdAt: t, updatedAt: t }));
      await setDoc(doc(db, "publicProfiles", PENDING), profileDoc({ visibility: "public", verified: false, createdAt: t, updatedAt: t }));
    });
    await assertSucceeds(getDoc(doc(anon(), "publicProfiles", MEMBER2)));
    await assertFails(getDoc(doc(anon(), "publicProfiles", PENDING)));
  });
  it("lets a moderator verify a profile", async () => {
    await assertSucceeds(updateDoc(doc(as(MOD), "publicProfiles", MEMBER), { verified: false, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(EDITOR), "publicProfiles", MEMBER), { verified: false, updatedAt: serverTimestamp() }));
  });
});

describe("staff roles", () => {
  it("lets only a super admin hand out roles", async () => {
    const data = () => ({ role: "editor", name: "রহিম", updatedAt: serverTimestamp(), updatedBy: SUPER });
    await assertSucceeds(setDoc(doc(as(SUPER), "roles", MEMBER), data()));
    await assertFails(setDoc(doc(as(ADMIN), "roles", MEMBER2), { ...data(), updatedBy: ADMIN }));
  });
  it("stops people from promoting themselves", async () => {
    await assertFails(setDoc(doc(as(MEMBER), "roles", MEMBER), { role: "superAdmin", updatedAt: serverTimestamp(), updatedBy: MEMBER }));
    await assertFails(setDoc(doc(as(STRANGER), "roles", STRANGER), { role: "admin", updatedAt: serverTimestamp(), updatedBy: STRANGER }));
  });
  it("rejects an invented role name", async () => {
    await assertFails(setDoc(doc(as(SUPER), "roles", MEMBER), { role: "godMode", updatedAt: serverTimestamp(), updatedBy: SUPER }));
  });
  it("shows a person their own role and nobody else's", async () => {
    await assertSucceeds(getDoc(doc(as(ADMIN), "roles", ADMIN)));
    await assertFails(getDoc(doc(as(ADMIN), "roles", EDITOR)));
    await assertSucceeds(getDocs(collection(as(SUPER), "roles")));
  });
});

describe("gallery photos", () => {
  it("lets a verified member upload a pending photo", async () => {
    await assertSucceeds(addDoc(collection(as(MEMBER), "galleryPhotos"), photoDoc(MEMBER)));
  });
  it("refuses a photo that is already approved, that is not on ImgBB, or that is for someone else", async () => {
    const photos = collection(as(MEMBER), "galleryPhotos");
    await assertFails(addDoc(photos, photoDoc(MEMBER, { status: "approved" })));
    await assertFails(addDoc(photos, photoDoc(MEMBER, { url: "https://evil.com/a.jpg" })));
    await assertFails(addDoc(photos, photoDoc(MEMBER2)));
    await assertFails(addDoc(photos, photoDoc(MEMBER, { category: "অজানা" })));
  });
  it("refuses uploads from people who are not verified", async () => {
    await assertFails(addDoc(collection(as(PENDING), "galleryPhotos"), photoDoc(PENDING)));
    await assertFails(addDoc(collection(as(SUSPENDED), "galleryPhotos"), photoDoc(SUSPENDED)));
    await assertFails(addDoc(collection(anon(), "galleryPhotos"), photoDoc("x")));
  });
  it("lets gallery staff publish directly", async () => {
    await assertSucceeds(addDoc(collection(as(GALLERY), "galleryPhotos"), photoDoc(GALLERY, { status: "approved" })));
  });
  describe("with photos in place", () => {
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const t = Timestamp.now();
        await setDoc(doc(db, "galleryPhotos", "pend"), photoDoc(MEMBER, { createdAt: t }));
        await setDoc(doc(db, "galleryPhotos", "okay"), photoDoc(MEMBER, { status: "approved", createdAt: t, reviewedBy: MOD, reviewedAt: t }));
      });
    });
    it("shows approved photos to everyone and pending ones only to the owner and gallery staff", async () => {
      await assertSucceeds(getDoc(doc(anon(), "galleryPhotos", "okay")));
      await assertFails(getDoc(doc(anon(), "galleryPhotos", "pend")));
      await assertFails(getDoc(doc(as(MEMBER2), "galleryPhotos", "pend")));
      await assertSucceeds(getDoc(doc(as(MEMBER), "galleryPhotos", "pend")));
      await assertSucceeds(getDoc(doc(as(GALLERY), "galleryPhotos", "pend")));
      await assertFails(getDoc(doc(as(EDITOR), "galleryPhotos", "pend")));
    });
    it("answers the two queries the site makes", async () => {
      await assertSucceeds(getDocs(query(collection(anon(), "galleryPhotos"), where("status", "==", "approved"))));
      await assertSucceeds(getDocs(query(collection(as(MEMBER), "galleryPhotos"), where("ownerId", "==", MEMBER))));
      await assertFails(getDocs(collection(as(MEMBER), "galleryPhotos")));
    });
    it("lets gallery staff approve as themselves, and nobody else", async () => {
      await assertSucceeds(updateDoc(doc(as(GALLERY), "galleryPhotos", "pend"), { status: "approved", reviewedBy: GALLERY, reviewedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(as(GALLERY), "galleryPhotos", "pend"), { status: "approved", reviewedBy: MOD, reviewedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(as(EDITOR), "galleryPhotos", "pend"), { status: "approved", reviewedBy: EDITOR, reviewedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(as(MEMBER), "galleryPhotos", "pend"), { status: "approved" }));
    });
    it("needs a fresh review stamp when staff edit a caption on a reviewed photo", async () => {
      await assertFails(updateDoc(doc(as(GALLERY), "galleryPhotos", "okay"), { caption: "নতুন ক্যাপশন" }));
      await assertSucceeds(updateDoc(doc(as(GALLERY), "galleryPhotos", "okay"), { caption: "নতুন ক্যাপশন", reviewedBy: GALLERY, reviewedAt: serverTimestamp() }));
    });
    it("lets the owner fix the caption of a pending photo, but not of an approved one", async () => {
      await assertSucceeds(updateDoc(doc(as(MEMBER), "galleryPhotos", "pend"), { caption: "ঠিক করা" }));
      await assertFails(updateDoc(doc(as(MEMBER), "galleryPhotos", "okay"), { caption: "ঠিক করা" }));
      await assertFails(updateDoc(doc(as(MEMBER), "galleryPhotos", "pend"), { url: "https://i.ibb.co/other.jpg" }));
    });
    it("lets owners and gallery staff delete", async () => {
      await assertFails(deleteDoc(doc(as(MEMBER2), "galleryPhotos", "pend")));
      await assertSucceeds(deleteDoc(doc(as(MEMBER), "galleryPhotos", "pend")));
      await assertSucceeds(deleteDoc(doc(as(GALLERY), "galleryPhotos", "okay")));
    });
  });
});

describe("blog posts", () => {
  it("lets a member send a post for review under their own name", async () => {
    await assertSucceeds(addDoc(collection(as(MEMBER), "blogPosts"), postDoc(MEMBER)));
    await assertSucceeds(addDoc(collection(as(MEMBER), "blogPosts"), postDoc(MEMBER, { status: "draft" })));
  });
  it("refuses a self-published post, a borrowed name, and a post from a non-member", async () => {
    const posts = collection(as(MEMBER), "blogPosts");
    await assertFails(addDoc(posts, postDoc(MEMBER, { status: "published", publishedAt: serverTimestamp() })));
    await assertFails(addDoc(posts, postDoc(MEMBER, { authorName: "অন্য কেউ" })));
    await assertFails(addDoc(collection(as(PENDING), "blogPosts"), postDoc(PENDING)));
  });
  it("lets blog staff publish directly", async () => {
    await assertSucceeds(addDoc(collection(as(EDITOR), "blogPosts"), postDoc(EDITOR, { status: "published", publishedAt: serverTimestamp(), authorName: "সম্পাদক" })));
    await assertFails(addDoc(collection(as(EDITOR), "blogPosts"), postDoc(EDITOR, { status: "published", authorName: "সম্পাদক" })));
  });
  describe("with posts in place", () => {
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const t = Timestamp.now();
        await setDoc(doc(db, "blogPosts", "pend"), postDoc(MEMBER, { createdAt: t, updatedAt: t }));
        await setDoc(doc(db, "blogPosts", "live"), postDoc(MEMBER, { status: "published", createdAt: t, updatedAt: t, publishedAt: t }));
        await setDoc(doc(db, "blogPosts", "back"), postDoc(MEMBER, { status: "rejected", reviewNote: "আরও লিখুন", createdAt: t, updatedAt: t }));
      });
    });
    it("shows published posts to everyone and the rest to the author and blog staff", async () => {
      await assertSucceeds(getDoc(doc(anon(), "blogPosts", "live")));
      await assertFails(getDoc(doc(anon(), "blogPosts", "pend")));
      await assertFails(getDoc(doc(as(MEMBER2), "blogPosts", "pend")));
      await assertSucceeds(getDoc(doc(as(MEMBER), "blogPosts", "pend")));
      await assertSucceeds(getDoc(doc(as(EDITOR), "blogPosts", "pend")));
      await assertFails(getDoc(doc(as(GALLERY), "blogPosts", "pend")));
    });
    it("lets staff publish and send back with a reason", async () => {
      await assertSucceeds(updateDoc(doc(as(EDITOR), "blogPosts", "pend"), { status: "published", publishedAt: serverTimestamp(), updatedAt: serverTimestamp(), reviewNote: "" }));
      await assertSucceeds(updateDoc(doc(as(ADMIN), "blogPosts", "live"), { status: "rejected", reviewNote: "সংশোধন করুন", updatedAt: serverTimestamp() }));
    });
    it("does not let the author publish their own post", async () => {
      await assertFails(updateDoc(doc(as(MEMBER), "blogPosts", "pend"), { status: "published", updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(as(MEMBER), "blogPosts", "pend"), { status: "published", publishedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    });
    it("lets the author fix a sent-back post and send it again, but not touch a published one", async () => {
      await assertSucceeds(updateDoc(doc(as(MEMBER), "blogPosts", "back"), { status: "pending", updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(as(MEMBER), "blogPosts", "live"), { title: "বদলানো শিরোনাম", updatedAt: serverTimestamp() }));
    });
    it("only lets the author delete an unpublished post", async () => {
      await assertSucceeds(deleteDoc(doc(as(MEMBER), "blogPosts", "pend")));
      await assertFails(deleteDoc(doc(as(MEMBER), "blogPosts", "live")));
      await assertSucceeds(deleteDoc(doc(as(EDITOR), "blogPosts", "live")));
    });
  });
});

describe("notices", () => {
  const notice = (over: Record<string, unknown> = {}) => ({ title: "জরুরি নোটিশ", body: "বিস্তারিত", pinned: false, publishedAt: serverTimestamp(), createdBy: EDITOR, updatedAt: serverTimestamp(), ...over });
  it("is public to read and staff-only to write", async () => {
    await assertSucceeds(addDoc(collection(as(EDITOR), "announcements"), notice()));
    await assertSucceeds(addDoc(collection(as(ADMIN), "announcements"), notice({ createdBy: ADMIN, expiresAt: future() })));
    await assertFails(addDoc(collection(as(MEMBER), "announcements"), notice({ createdBy: MEMBER })));
    await assertFails(addDoc(collection(as(MOD), "announcements"), notice({ createdBy: MOD })));
    await assertSucceeds(getDocs(collection(anon(), "announcements")));
  });
  it("lets staff edit, clear the expiry and delete", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), "announcements", "n1"), { title: "পুরনো", body: "", pinned: false, publishedAt: Timestamp.now(), createdBy: EDITOR, updatedAt: Timestamp.now(), expiresAt: future() }));
    const ref = doc(as(EDITOR), "announcements", "n1");
    await assertSucceeds(updateDoc(ref, { title: "নতুন", pinned: true, expiresAt: null, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(MEMBER), "announcements", "n1"), { pinned: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(ref));
  });
});

describe("events and sign-ups", () => {
  const reg = (uid: string, over: Record<string, unknown> = {}) => ({ eventId: EV, uid, name: "রহিম", createdAt: serverTimestamp(), ...over });
  const regId = (uid: string) => `${EV}_${uid}`;
  /** One sign-up batch: the registration document, plus the counter change (`null` leaves the counter alone). */
  const rsvp = async (uid: string, counter: FieldValue | null = increment(1), regData: Record<string, unknown> = {}, id = regId(uid)) => {
    const db = as(uid);
    const batch = writeBatch(db);
    batch.set(doc(db, "eventRegistrations", id), reg(uid, regData));
    if (counter !== null) batch.update(doc(db, "events", EV), { registeredCount: counter });
    return batch.commit();
  };

  it("lets only admins create and delete events", async () => {
    await assertSucceeds(addDoc(collection(as(ADMIN), "events"), eventDoc()));
    await assertFails(addDoc(collection(as(EDITOR), "events"), eventDoc({ createdBy: EDITOR })));
    await assertFails(addDoc(collection(as(ADMIN), "events"), eventDoc({ registeredCount: 5 })));
    await assertFails(deleteDoc(doc(as(MEMBER), "events", EV)));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), "events", EV)));
  });
  it("is public to read", async () => {
    await assertSucceeds(getDoc(doc(anon(), "events", EV)));
  });
  it("lets an admin edit details and correct the counter", async () => {
    await assertSucceeds(updateDoc(doc(as(ADMIN), "events", EV), { title: "নতুন নাম", capacity: 50, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(ADMIN), "events", EV), { registeredCount: 0, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(ADMIN), "events", EV), { registeredCount: -1, updatedAt: serverTimestamp() }));
  });

  it("lets a verified member sign up when the counter goes up by exactly one", async () => {
    await assertSucceeds(rsvp(MEMBER));
  });
  it("refuses a sign-up that skips or fakes the counter", async () => {
    await assertFails(rsvp(MEMBER, null));
    await assertFails(rsvp(MEMBER, increment(2)));
    await assertFails(rsvp(MEMBER, increment(-1)));
  });
  it("refuses sign-ups from people who are not verified, or in someone else's name", async () => {
    await assertFails(rsvp(PENDING));
    await assertFails(rsvp(STRANGER));
    await assertFails(rsvp(MEMBER, increment(1), { uid: MEMBER2 }));
    await assertFails(rsvp(MEMBER, increment(1), {}, regId(MEMBER2)));
  });
  it("refuses a sign-up when the event is full or already started", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => updateDoc(doc(ctx.firestore(), "events", EV), { registeredCount: 2 }));
    await assertFails(rsvp(MEMBER, increment(1)));
    await env.withSecurityRulesDisabled(async (ctx) => updateDoc(doc(ctx.firestore(), "events", EV), { registeredCount: 0, startsAt: past() }));
    await assertFails(rsvp(MEMBER, increment(1)));
  });
  it("allows any number of sign-ups when capacity is 0", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => updateDoc(doc(ctx.firestore(), "events", EV), { capacity: 0, registeredCount: 500 }));
    await assertSucceeds(rsvp(MEMBER, increment(1)));
  });
  it("does not let a member change the counter alone", async () => {
    await assertFails(updateDoc(doc(as(MEMBER), "events", EV), { registeredCount: increment(1) }));
    await assertFails(updateDoc(doc(as(MEMBER), "events", EV), { title: "বদলে দিলাম" }));
  });

  describe("after signing up", () => {
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, "eventRegistrations", regId(MEMBER)), reg(MEMBER, { createdAt: Timestamp.now() }));
        await updateDoc(doc(db, "events", EV), { registeredCount: 1 });
      });
    });
    it("lets a member see their own sign-up and nobody else's", async () => {
      await assertSucceeds(getDoc(doc(as(MEMBER), "eventRegistrations", regId(MEMBER))));
      await assertFails(getDoc(doc(as(MEMBER2), "eventRegistrations", regId(MEMBER))));
      await assertSucceeds(getDoc(doc(as(MEMBER2), "eventRegistrations", regId(MEMBER2)))); // not there yet, but they may ask
      await assertSucceeds(getDocs(query(collection(as(MEMBER), "eventRegistrations"), where("uid", "==", MEMBER))));
      await assertFails(getDocs(query(collection(as(MEMBER), "eventRegistrations"), where("eventId", "==", EV))));
      await assertSucceeds(getDocs(query(collection(as(ADMIN), "eventRegistrations"), where("eventId", "==", EV))));
    });
    it("lets a member withdraw when the counter goes down by exactly one", async () => {
      const db = as(MEMBER);
      const ok = writeBatch(db);
      ok.delete(doc(db, "eventRegistrations", regId(MEMBER)));
      ok.update(doc(db, "events", EV), { registeredCount: increment(-1) });
      await assertSucceeds(ok.commit());
    });
    it("refuses a withdrawal that leaves the counter alone", async () => {
      await assertFails(deleteDoc(doc(as(MEMBER), "eventRegistrations", regId(MEMBER))));
    });
    it("does not let another member remove someone's sign-up", async () => {
      const db = as(MEMBER2);
      const batch = writeBatch(db);
      batch.delete(doc(db, "eventRegistrations", regId(MEMBER)));
      batch.update(doc(db, "events", EV), { registeredCount: increment(-1) });
      await assertFails(batch.commit());
    });
    it("lets an admin remove an attendee, with or without touching the counter", async () => {
      const db = as(ADMIN);
      const batch = writeBatch(db);
      batch.delete(doc(db, "eventRegistrations", regId(MEMBER)));
      batch.update(doc(db, "events", EV), { registeredCount: increment(-1), updatedAt: serverTimestamp() });
      await assertSucceeds(batch.commit());
    });
    it("lets only an admin delete other people's sign-ups", async () => {
      await assertSucceeds(deleteDoc(doc(as(ADMIN), "eventRegistrations", regId(MEMBER))));
      await assertFails(deleteDoc(doc(as(EDITOR), "eventRegistrations", regId(MEMBER))));
    });
  });
});

describe("contact messages", () => {
  it("lets anyone send a valid message", async () => {
    await assertSucceeds(addDoc(collection(anon(), "supportMessages"), messageDoc()));
    await assertSucceeds(addDoc(collection(as(MEMBER), "supportMessages"), messageDoc({ uid: MEMBER })));
  });
  it("refuses bad email, a pre-resolved status, extra fields and a borrowed uid", async () => {
    const messages = collection(anon(), "supportMessages");
    await assertFails(addDoc(messages, messageDoc({ email: "not-an-email" })));
    await assertFails(addDoc(messages, messageDoc({ status: "resolved" })));
    await assertFails(addDoc(messages, messageDoc({ isAdmin: true })));
    await assertFails(addDoc(messages, messageDoc({ uid: MEMBER })));
    await assertFails(addDoc(collection(as(MEMBER), "supportMessages"), messageDoc({ uid: MEMBER2 })));
    await assertFails(addDoc(messages, messageDoc({ message: "ছোট" })));
  });
  describe("with a message in place", () => {
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), "supportMessages", "m1"), messageDoc({ createdAt: Timestamp.now() })));
    });
    it("is readable by message staff only", async () => {
      await assertSucceeds(getDoc(doc(as(MOD), "supportMessages", "m1")));
      await assertSucceeds(getDocs(collection(as(ADMIN), "supportMessages")));
      await assertFails(getDoc(doc(as(EDITOR), "supportMessages", "m1")));
      await assertFails(getDoc(doc(as(MEMBER), "supportMessages", "m1")));
      await assertFails(getDoc(doc(anon(), "supportMessages", "m1")));
    });
    it("can be resolved, with the resolver recorded", async () => {
      await assertSucceeds(updateDoc(doc(as(MOD), "supportMessages", "m1"), { status: "resolved", resolvedBy: MOD, resolvedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(as(MOD), "supportMessages", "m1"), { status: "resolved", resolvedBy: ADMIN, resolvedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(as(EDITOR), "supportMessages", "m1"), { status: "resolved", resolvedBy: EDITOR, resolvedAt: serverTimestamp() }));
    });
    it("can be reopened by another moderator", async () => {
      await env.withSecurityRulesDisabled(async (ctx) => updateDoc(doc(ctx.firestore(), "supportMessages", "m1"), { status: "resolved", resolvedBy: ADMIN, resolvedAt: Timestamp.now() }));
      await assertSucceeds(updateDoc(doc(as(MOD), "supportMessages", "m1"), { status: "new", resolvedBy: deleteField(), resolvedAt: deleteField() }));
    });
  });
});

describe("audit log", () => {
  const entry = (uid: string, over: Record<string, unknown> = {}) => ({ adminId: uid, adminName: "রহিম", action: "photo-approve", target: "একটি ছবি", at: serverTimestamp(), ...over });
  it("lets staff add entries under their own id", async () => {
    await assertSucceeds(addDoc(collection(as(MOD), "adminAuditLogs"), entry(MOD)));
    await assertSucceeds(addDoc(collection(as(EDITOR), "adminAuditLogs"), entry(EDITOR)));
    await assertFails(addDoc(collection(as(MOD), "adminAuditLogs"), entry(ADMIN)));
    await assertFails(addDoc(collection(as(MEMBER), "adminAuditLogs"), entry(MEMBER)));
    await assertFails(addDoc(collection(anon(), "adminAuditLogs"), entry("x")));
  });
  it("cannot be changed or erased, not even by a super admin", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), "adminAuditLogs", "a1"), entry(MOD, { at: Timestamp.now() })));
    await assertFails(updateDoc(doc(as(SUPER), "adminAuditLogs", "a1"), { target: "বদলানো" }));
    await assertFails(deleteDoc(doc(as(SUPER), "adminAuditLogs", "a1")));
  });
  it("can be read by admins only", async () => {
    await assertSucceeds(getDocs(collection(as(ADMIN), "adminAuditLogs")));
    await assertFails(getDocs(collection(as(MOD), "adminAuditLogs")));
    await assertFails(getDocs(collection(as(MEMBER), "adminAuditLogs")));
  });
});

describe("site settings", () => {
  it("is public to read", async () => {
    await assertSucceeds(getDoc(doc(anon(), "siteSettings", "home")));
  });
  it("lets admins write the home text and contact details", async () => {
    await assertSucceeds(setDoc(doc(as(ADMIN), "siteSettings", "home"), { heroTitle: "স্বাগতম", heroText: "আমাদের ঠিকানা", updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(as(ADMIN), "siteSettings", "contact"), { email: "a@b.com", phone: "", address: "", facebook: "", hours: "", updatedAt: serverTimestamp() }));
  });
  it("refuses everyone else, stray fields and unknown documents", async () => {
    await assertFails(setDoc(doc(as(EDITOR), "siteSettings", "home"), { heroTitle: "স্বাগতম", heroText: "ঠিক আছে", updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(MEMBER), "siteSettings", "home"), { heroTitle: "স্বাগতম", heroText: "ঠিক আছে", updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(ADMIN), "siteSettings", "home"), { heroTitle: "স্বাগতম", heroText: "ঠিক আছে", script: "<script>", updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(ADMIN), "siteSettings", "other"), { heroTitle: "স্বাগতম", updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(as(ADMIN), "siteSettings", "home")));
  });
  it("lets member staff keep the member count fresh", async () => {
    await assertSucceeds(setDoc(doc(as(MOD), "siteSettings", "stats"), { members: 120, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(MOD), "siteSettings", "stats"), { members: -1, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(EDITOR), "siteSettings", "stats"), { members: 120, updatedAt: serverTimestamp() }));
  });
});

describe("maintenance mode (siteSettings/maintenance)", () => {
  const seed = () => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "siteSettings", "maintenance"), maintenanceDoc({ updatedAt: Timestamp.now() })));

  it("is readable by everybody, signed in or not (the gate runs before anyone signs in)", async () => {
    await seed();
    await assertSucceeds(getDoc(doc(anon(), "siteSettings", "maintenance")));
    await assertSucceeds(getDoc(doc(as(MEMBER), "siteSettings", "maintenance")));
  });
  it("lets admins and super admins switch it on and off", async () => {
    await assertSucceeds(setDoc(doc(as(ADMIN), "siteSettings", "maintenance"), maintenanceDoc()));
    await assertSucceeds(setDoc(doc(as(SUPER), "siteSettings", "maintenance"), maintenanceDoc({ enabled: false })));
  });
  it("refuses everyone without the settings permission", async () => {
    for (const db of [as(MOD), as(EDITOR), as(GALLERY), as(MEMBER), as(PENDING), as(SUSPENDED), as(STRANGER), anon()]) {
      await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc()));
    }
  });
  it("takes a reopening time as a timestamp or as null, and every reason kind", async () => {
    const db = as(ADMIN);
    await assertSucceeds(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ estimatedResumeAt: null })));
    for (const reasonType of ["scheduled", "upgrade", "technical", "security", "server", "content", "other"]) {
      await assertSucceeds(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ reasonType })));
    }
  });
  it("accepts texts up to the limit and an empty detailed message", async () => {
    const db = as(ADMIN);
    await assertSucceeds(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ message: "" })));
    await assertSucceeds(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ title: "a".repeat(300), reason: "b".repeat(360), message: "c".repeat(2400) })));
  });
  it("refuses a document that is incomplete, has stray fields, or has the wrong types", async () => {
    const db = as(ADMIN);
    const withoutMessage: Record<string, unknown> = maintenanceDoc();
    delete withoutMessage.message;
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), withoutMessage));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ updatedBy: ADMIN })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ enabled: "true" })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ reasonType: "everything" })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ estimatedResumeAt: "tomorrow" })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ estimatedResumeAt: Date.now() })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ title: 42 })));
  });
  it("refuses texts that are too short or too long", async () => {
    const db = as(ADMIN);
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ title: "ab" })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ title: "a".repeat(301) })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ reason: "" })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ reason: "b".repeat(361) })));
    await assertFails(setDoc(doc(db, "siteSettings", "maintenance"), maintenanceDoc({ message: "c".repeat(2401) })));
  });
  it("needs the server's own time as updatedAt", async () => {
    await assertFails(setDoc(doc(as(ADMIN), "siteSettings", "maintenance"), maintenanceDoc({ updatedAt: Timestamp.now() })));
  });
  it("refuses an update that would leave it invalid, and any delete", async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(as(ADMIN), "siteSettings", "maintenance"), { enabled: false, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(ADMIN), "siteSettings", "maintenance"), { reasonType: "x", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(MOD), "siteSettings", "maintenance"), { enabled: false, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(as(ADMIN), "siteSettings", "maintenance")));
    await assertFails(deleteDoc(doc(as(SUPER), "siteSettings", "maintenance")));
  });
});

describe("everything else", () => {
  it("is closed", async () => {
    await assertFails(getDoc(doc(as(SUPER), "somethingNew", "x")));
    await assertFails(setDoc(doc(as(SUPER), "somethingNew", "x"), { a: 1 }));
    await assertFails(getDoc(doc(anon(), "somethingNew", "x")));
  });
});
