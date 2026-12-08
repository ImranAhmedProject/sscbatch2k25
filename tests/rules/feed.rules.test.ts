import { assertFails as no, assertSucceeds as yes, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp as now, setDoc, updateDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, it } from "vitest";

let env: RulesTestEnvironment;
const at = (path: string, uid?: string) => doc((uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore(), path);
const post = (uid: string, extra = {}) => ({ authorId: uid, authorName: uid, text: "hi", images: [], createdAt: now(), ...extra });
const comment = { authorId: "b", authorName: "b", text: "x", createdAt: new Date() };

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "ssc-feed-test", firestore: { rules: readFileSync("firestore.rules", "utf8") } });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const put = (path: string, data: object) => setDoc(doc(c.firestore(), path), data);
    for (const [id, status] of [["a", "verified"], ["b", "verified"], ["s", "suspended"]]) {
      await put(`users/${id}`, { status });
      await put(`publicProfiles/${id}`, { name: id, verified: true, visibility: id === "b" ? "private" : "members" });
    }
    await put("roles/m", { role: "moderator" });
    await put("galleryPosts/p", { ...post("a"), createdAt: new Date() });
    await put("galleryPosts/p/comments/c", comment);
  });
});

it("only verified members publish, as themselves, with allowed images", async () => {
  await yes(setDoc(at("galleryPosts/n", "a"), post("a")));
  await no(setDoc(at("galleryPosts/x", "a"), post("b")));
  await no(setDoc(at("galleryPosts/y", "s"), post("s")));
  await no(setDoc(at("galleryPosts/z", "a"), post("a", { images: ["https://evil.example/x.png"] })));
  await no(getDoc(at("galleryPosts/p")));
});

it("only authors edit posts and comments", async () => {
  await yes(updateDoc(at("galleryPosts/p", "a"), { text: "new", updatedAt: now() }));
  await no(updateDoc(at("galleryPosts/p", "b"), { text: "bad", updatedAt: now() }));
  await no(updateDoc(at("galleryPosts/p", "m"), { text: "bad", updatedAt: now() }));
  await no(updateDoc(at("galleryPosts/p", "a"), { authorId: "b" }));
  await yes(updateDoc(at("galleryPosts/p/comments/c", "b"), { text: "y", updatedAt: now() }));
  await no(updateDoc(at("galleryPosts/p/comments/c", "a"), { text: "z", updatedAt: now() }));
});

it("one reaction per member, under their own id", async () => {
  await yes(setDoc(at("galleryPosts/p/reactions/a", "a"), { type: "love" }));
  await no(setDoc(at("galleryPosts/p/reactions/b", "a"), { type: "love" }));
  await no(setDoc(at("galleryPosts/p/reactions/a", "a"), { type: "fire" }));
  await no(setDoc(at("galleryPosts/p/reactions/s", "s"), { type: "like" }));
});

it("moderators remove comments and posts; cleanup needs the deleting mark", async () => {
  await no(deleteDoc(at("galleryPosts/p/comments/c", "a")));
  await no(updateDoc(at("galleryPosts/p", "b"), { deleting: true }));
  await no(deleteDoc(at("galleryPosts/p", "a")));
  await yes(updateDoc(at("galleryPosts/p", "a"), { deleting: true }));
  await no(setDoc(at("galleryPosts/p/reactions/b", "b"), { type: "like" }));
  await yes(deleteDoc(at("galleryPosts/p/comments/c", "a")));
  await yes(deleteDoc(at("galleryPosts/p", "m")));
});

it("private profiles stay private", async () => {
  await no(getDoc(at("publicProfiles/b", "a")));
  await no(getDoc(at("publicProfiles/a")));
});
