"use client";
/**
 * What the admin screens share: the readable names of audit actions and the two writes that more than one screen needs
 * (changing a member's approval status, and keeping the member count on the home page up to date).
 */
import { collection, doc, getCountFromServer, query, serverTimestamp, setDoc, where, writeBatch } from "firebase/firestore";
import { chunk } from "./db";
import { authClient, dbClient } from "./firebase";
import type { AccountStatus } from "./types";

export const AUDIT_LABELS: Record<string, string> = {
  "member-approve": "সদস্য অনুমোদন",
  "member-bulk-approve": "একসাথে অনেক সদস্য অনুমোদন",
  "member-reject": "সদস্যের অনুরোধ প্রত্যাখ্যান",
  "member-suspend": "সদস্য স্থগিত",
  "member-pending": "সদস্যকে অপেক্ষায় ফেরানো",
  "member-edit": "সদস্যের প্রোফাইল সংশোধন",
  "member-delete": "সদস্যের তথ্য মুছে ফেলা",
  "role-set": "ভূমিকা নির্ধারণ",
  "role-remove": "ভূমিকা সরানো",
  "photo-approve": "ছবি প্রকাশ",
  "photo-reject": "ছবি প্রত্যাখ্যান",
  "photo-edit": "ছবির তথ্য সংশোধন",
  "photo-delete": "ছবি মোছা",
  "photo-upload": "ছবি আপলোড",
  "post-publish": "লেখা প্রকাশ",
  "post-reject": "লেখা ফেরত",
  "post-unpublish": "লেখা প্রকাশ বন্ধ",
  "post-save": "লেখা সংরক্ষণ",
  "post-delete": "লেখা মোছা",
  "event-create": "ইভেন্ট তৈরি",
  "event-edit": "ইভেন্ট সংশোধন",
  "event-delete": "ইভেন্ট মোছা",
  "event-attendee-remove": "অংশগ্রহণকারী সরানো",
  "event-recount": "অংশগ্রহণকারীর সংখ্যা মেলানো",
  "notice-create": "নোটিশ প্রকাশ",
  "notice-edit": "নোটিশ সংশোধন",
  "notice-delete": "নোটিশ মোছা",
  "message-resolve": "বার্তা নিষ্পন্ন",
  "message-reopen": "বার্তা আবার খোলা",
  "message-delete": "বার্তা মোছা",
  "settings-home": "হোম পেজের লেখা বদল",
  "settings-contact": "যোগাযোগের তথ্য বদল",
  "stats-recount": "সদস্য সংখ্যা মেলানো",
  "maintenance-enable": "রক্ষণাবেক্ষণ মোড চালু",
  "maintenance-disable": "রক্ষণাবেক্ষণ মোড বন্ধ (সাইট খোলা)",
  "maintenance-message": "রক্ষণাবেক্ষণের বার্তা বদল",
  "maintenance-eta": "খোলার আনুমানিক সময় বদল",
};

/** The uid of the signed-in staff member. */
export const myUid = () => authClient().currentUser?.uid ?? "";

/** Counts the verified members and stores the number where the home page reads it. Returns the count. */
export async function recountMembers(): Promise<number> {
  const db = dbClient();
  const snap = await getCountFromServer(query(collection(db, "users"), where("status", "==", "verified")));
  const members = snap.data().count;
  await setDoc(doc(db, "siteSettings", "stats"), { members, updatedAt: serverTimestamp() });
  return members;
}

export type MemberRef = { id: string; hasProfile: boolean };

/**
 * Sets the approval status of members (and shows or hides their profile to match). Each member is two writes, and each write
 * makes the security rules look up the staff role, which Firestore limits to 20 lookups per batch, so members go in groups of four.
 */
export async function setMemberStatus(members: MemberRef[], status: AccountStatus, note = ""): Promise<void> {
  const db = dbClient();
  const by = myUid();
  for (const part of chunk(members, 4)) {
    const batch = writeBatch(db);
    for (const m of part) {
      batch.update(doc(db, "users", m.id), { status, statusBy: by, statusAt: serverTimestamp(), statusNote: note });
      if (m.hasProfile) batch.update(doc(db, "publicProfiles", m.id), { verified: status === "verified", updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }
}
