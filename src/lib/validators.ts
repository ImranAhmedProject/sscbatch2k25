/**
 * Input checks shared by every form. Each `validate*` returns the cleaned value and a map of Bengali error messages.
 * The Firestore rules re-check the same limits on the server side, so keep the numbers in step with firestore.rules.
 */
import { CATEGORIES, GROUPS, IMGBB_URL, MAINTENANCE_LIMITS, MAINTENANCE_REASONS } from "./constants";
import { fromBn, toBn } from "./format";
import type { MaintenanceReason, Visibility } from "./types";

export type Errors<K extends string = string> = Partial<Record<K, string>>;
export type Checked<T, K extends string = string> = { ok: boolean; value: T; errors: Errors<K> };

/** Trims and collapses runs of spaces. Line breaks are kept when `multiline` is true. */
export const clean = (s: unknown, multiline = false): string => {
  const t = typeof s === "string" ? s.normalize("NFC").trim() : "";
  return multiline ? t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : t.replace(/\s+/g, " ");
};

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 254;

const FACEBOOK_URL = /^https:\/\/((www|m|web)\.)?(facebook|fb)\.com\/.+/i;

/** The security rules match the scheme and host in lower case only, so a pasted "HTTPS://WWW.Facebook.com/Rahim" is lower-cased up to the path (the path keeps its case). */
const lowerHost = (url: string) => url.replace(/^(https:\/\/)([^/]+)/i, (_all, scheme: string, host: string) => scheme.toLowerCase() + host.toLowerCase());

/** "rahim.uddin", "fb.com/rahim" and full links all become https://www.facebook.com/…; anything else is rejected (returns null). */
export function normalizeFacebook(input: string): string | null {
  const v = input.trim();
  if (!v) return "";
  if (FACEBOOK_URL.test(v)) return lowerHost(v);
  if (/^(www\.|m\.)?(facebook|fb)\.com\//i.test(v)) return lowerHost(`https://${v}`);
  if (/^[a-z0-9.]{5,50}$/i.test(v)) return `https://www.facebook.com/${v}`;
  return null;
}

export type ProfileInput = {
  name: string;
  roll?: string;
  school: string;
  district: string;
  group: string;
  passingYear: string | number;
  bio?: string;
  college?: string;
  facebook?: string;
  photoUrl?: string;
  visibility?: Visibility;
};

export type ProfileWrite = {
  name: string;
  roll: string;
  school: string;
  district: string;
  group: string;
  passingYear: number;
  bio: string;
  college: string;
  facebook: string;
  photoUrl: string;
  visibility: Visibility;
};

export function validateProfile(input: ProfileInput): Checked<ProfileWrite, keyof ProfileWrite> {
  const errors: Errors<keyof ProfileWrite> = {};
  const name = clean(input.name);
  const roll = fromBn(clean(input.roll));
  const school = clean(input.school);
  const district = clean(input.district);
  const group = clean(input.group);
  const bio = clean(input.bio, true);
  const college = clean(input.college);
  const photoUrl = clean(input.photoUrl);
  const year = Number(fromBn(String(input.passingYear ?? "").trim()));
  const visibility = (["private", "members", "public"] as const).find((v) => v === input.visibility) ?? "private";
  const facebook = normalizeFacebook(clean(input.facebook));

  if (name.length < 2) errors.name = "নাম কমপক্ষে ২ অক্ষরের হতে হবে।";
  else if (name.length > 80) errors.name = "নাম ৮০ অক্ষরের বেশি হতে পারবে না।";
  if (roll && !/^\d{1,8}$/.test(roll)) errors.roll = "রোল শুধু সংখ্যা হতে পারবে (সর্বোচ্চ ৮ অঙ্ক)।";
  if (!school) errors.school = "বিদ্যালয়ের নাম লিখুন।";
  else if (school.length > 120) errors.school = "বিদ্যালয়ের নাম ১২০ অক্ষরের মধ্যে লিখুন।";
  if (!district) errors.district = "জেলা বাছাই করুন।";
  else if (district.length > 60) errors.district = "জেলার নাম ৬০ অক্ষরের মধ্যে লিখুন।";
  if (!(GROUPS as readonly string[]).includes(group)) errors.group = "বিভাগ বাছাই করুন।";
  if (!Number.isInteger(year) || year < 2000 || year > 2100) errors.passingYear = "পাসের সাল ২০০০ থেকে ২১০০-এর মধ্যে দিন।";
  if (bio.length > 500) errors.bio = "পরিচিতি ৫০০ অক্ষরের মধ্যে লিখুন।";
  if (college.length > 120) errors.college = "প্রতিষ্ঠানের নাম ১২০ অক্ষরের মধ্যে লিখুন।";
  if (facebook === null) errors.facebook = "ফেসবুক লিংক বা ইউজারনেম সঠিক নয়।";
  else if (facebook.length > 200) errors.facebook = "লিংকটি অনেক বড়।";
  if (photoUrl && !IMGBB_URL.test(photoUrl)) errors.photoUrl = "ছবির লিংকটি সঠিক নয়।";

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: { name, roll, school, district, group, passingYear: year, bio, college, facebook: facebook ?? "", photoUrl, visibility },
  };
}

/** The checklist behind the "profile completeness" meter. */
export function profileCompleteness(p: Partial<Record<string, unknown>> | null | undefined) {
  const items = [
    { key: "name", label: "নাম", done: !!p?.name },
    { key: "photoUrl", label: "প্রোফাইল ছবি", done: !!p?.photoUrl },
    { key: "school", label: "বিদ্যালয়", done: !!p?.school },
    { key: "district", label: "জেলা", done: !!p?.district },
    { key: "group", label: "বিভাগ", done: !!p?.group },
    { key: "roll", label: "রোল", done: !!p?.roll },
    { key: "college", label: "বর্তমান প্রতিষ্ঠান", done: !!p?.college },
    { key: "bio", label: "পরিচিতি", done: !!p?.bio },
  ];
  const done = items.filter((i) => i.done).length;
  return { items, done, total: items.length, percent: Math.round((done / items.length) * 100) };
}

export type ContactInput = { name: string; email: string; subject: string; message: string };

export function validateContact(input: ContactInput): Checked<ContactInput, keyof ContactInput> {
  const errors: Errors<keyof ContactInput> = {};
  const value = { name: clean(input.name), email: clean(input.email).toLowerCase(), subject: clean(input.subject), message: clean(input.message, true) };
  if (value.name.length < 2 || value.name.length > 80) errors.name = "আপনার নাম লিখুন (২–৮০ অক্ষর)।";
  if (!isEmail(value.email)) errors.email = "সঠিক ইমেইল ঠিকানা দিন।";
  if (value.subject.length < 3 || value.subject.length > 120) errors.subject = "বিষয় লিখুন (৩–১২০ অক্ষর)।";
  if (value.message.length < 10) errors.message = "বার্তা কমপক্ষে ১০ অক্ষরের হতে হবে।";
  else if (value.message.length > 2000) errors.message = "বার্তা ২০০০ অক্ষরের মধ্যে লিখুন।";
  return { ok: Object.keys(errors).length === 0, errors, value };
}

export type PhotoInput = { caption?: string; credit?: string; category: string };

export function validatePhoto(input: PhotoInput): Checked<Required<PhotoInput>, keyof PhotoInput> {
  const errors: Errors<keyof PhotoInput> = {};
  const value = { caption: clean(input.caption), credit: clean(input.credit), category: clean(input.category) };
  if (value.caption.length > 200) errors.caption = "ক্যাপশন ২০০ অক্ষরের মধ্যে লিখুন।";
  if (value.credit.length > 80) errors.credit = "ছবির কৃতিত্ব ৮০ অক্ষরের মধ্যে লিখুন।";
  if (!(CATEGORIES as readonly string[]).includes(value.category)) errors.category = "ক্যাটাগরি বাছাই করুন।";
  return { ok: Object.keys(errors).length === 0, errors, value };
}

export type PostInput = { title: string; body: string };

export function validatePost(input: PostInput): Checked<PostInput & { excerpt: string }, keyof PostInput> {
  const errors: Errors<keyof PostInput> = {};
  const title = clean(input.title);
  const body = clean(input.body, true);
  if (title.length < 3 || title.length > 140) errors.title = "শিরোনাম ৩–১৪০ অক্ষরের হতে হবে।";
  if (body.length < 20) errors.body = "লেখা কমপক্ষে ২০ অক্ষরের হতে হবে।";
  else if (body.length > 20000) errors.body = "লেখা ২০,০০০ অক্ষরের মধ্যে রাখুন।";
  const plain = body.replace(/[#>*_`[\]()-]+/g, " ").replace(/\s+/g, " ").trim();
  return { ok: Object.keys(errors).length === 0, errors, value: { title, body, excerpt: plain.slice(0, 180) } };
}

export type EventInput = { title: string; description?: string; venue?: string; startsAt: string; capacity: string | number };

export function validateEvent(input: EventInput): Checked<{ title: string; description: string; venue: string; startsAt: Date | null; capacity: number }, keyof EventInput> {
  const errors: Errors<keyof EventInput> = {};
  const title = clean(input.title);
  const description = clean(input.description, true);
  const venue = clean(input.venue);
  const startsAt = parseLocalInput(input.startsAt);
  const capacity = Number(fromBn(String(input.capacity ?? 0).trim() || "0"));
  if (title.length < 3 || title.length > 120) errors.title = "ইভেন্টের নাম ৩–১২০ অক্ষরের হতে হবে।";
  if (description.length > 2000) errors.description = "বিবরণ ২০০০ অক্ষরের মধ্যে লিখুন।";
  if (venue.length > 160) errors.venue = "স্থানের নাম ১৬০ অক্ষরের মধ্যে লিখুন।";
  if (!startsAt) errors.startsAt = "তারিখ ও সময় দিন।";
  if (!Number.isInteger(capacity) || capacity < 0 || capacity > 10000) errors.capacity = "আসন সংখ্যা ০ থেকে ১০,০০০-এর মধ্যে দিন (০ মানে সীমাহীন)।";
  return { ok: Object.keys(errors).length === 0, errors, value: { title, description, venue, startsAt, capacity } };
}

export type NoticeInput = { title: string; body?: string; pinned?: boolean };

export function validateNotice(input: NoticeInput): Checked<{ title: string; body: string; pinned: boolean }, keyof NoticeInput> {
  const errors: Errors<keyof NoticeInput> = {};
  const title = clean(input.title);
  const body = clean(input.body, true);
  if (title.length < 3 || title.length > 140) errors.title = "নোটিশের শিরোনাম ৩–১৪০ অক্ষরের হতে হবে।";
  if (body.length > 3000) errors.body = "বিবরণ ৩০০০ অক্ষরের মধ্যে লিখুন।";
  return { ok: Object.keys(errors).length === 0, errors, value: { title, body, pinned: !!input.pinned } };
}

export type HomeSettingsInput = { heroTitle: string; heroText: string };

export function validateHomeSettings(input: HomeSettingsInput): Checked<HomeSettingsInput, keyof HomeSettingsInput> {
  const errors: Errors<keyof HomeSettingsInput> = {};
  const heroTitle = clean(input.heroTitle);
  const heroText = clean(input.heroText, true);
  if (heroTitle.length < 3 || heroTitle.length > 120) errors.heroTitle = "শিরোনাম ৩–১২০ অক্ষরের হতে হবে।";
  if (heroText.length < 10 || heroText.length > 600) errors.heroText = "পরিচিতি ১০–৬০০ অক্ষরের হতে হবে।";
  return { ok: Object.keys(errors).length === 0, errors, value: { heroTitle, heroText } };
}

export type ContactSettingsInput = { email?: string; phone?: string; address?: string; facebook?: string; hours?: string };

/** The batch's public contact details. Every field is optional; a field left empty is simply not shown on the Contact page. */
export function validateContactSettings(input: ContactSettingsInput): Checked<Required<ContactSettingsInput>, keyof ContactSettingsInput> {
  const errors: Errors<keyof ContactSettingsInput> = {};
  const email = clean(input.email).toLowerCase();
  const phone = clean(input.phone);
  const address = clean(input.address);
  const hours = clean(input.hours);
  const facebook = normalizeFacebook(clean(input.facebook));
  if (email && !isEmail(email)) errors.email = "সঠিক ইমেইল ঠিকানা দিন।";
  if (phone && !/^[0-9০-৯+\-()\s]{5,30}$/.test(phone)) errors.phone = "ফোন নম্বরে শুধু সংখ্যা, স্পেস, + ও - ব্যবহার করুন।";
  if (address.length > 200) errors.address = "ঠিকানা ২০০ অক্ষরের মধ্যে লিখুন।";
  if (hours.length > 200) errors.hours = "সময় ২০০ অক্ষরের মধ্যে লিখুন।";
  if (facebook === null) errors.facebook = "ফেসবুক লিংক বা ইউজারনেম সঠিক নয়।";
  else if (facebook.length > 200) errors.facebook = "লিংকটি অনেক বড়।";
  return { ok: Object.keys(errors).length === 0, errors, value: { email, phone, address, facebook: facebook ?? "", hours } };
}

export type MaintenanceInput = {
  enabled: boolean;
  reasonType: string;
  reason: string;
  title: string;
  message: string;
  /** The text of a <input type="datetime-local"> (read as Bangladesh time), or "" when no time is promised. */
  estimatedResumeAt: string;
};

export type MaintenanceWrite = {
  enabled: boolean;
  reasonType: MaintenanceReason;
  reason: string;
  title: string;
  message: string;
  estimatedResumeAt: Date | null;
};

const MINUTE = 60_000;
const YEAR = 365 * 86_400_000;

/**
 * Checks the maintenance form (the Firestore rules re-check the same shape). A newly chosen reopening time must lie in the
 * future and within a year: "we will be back yesterday" helps nobody. A time that is already saved may stay while the work
 * drags on, so pass it as `previousResumeAt`; otherwise rewording the message after the estimate has passed would fail.
 */
export function validateMaintenance(
  input: MaintenanceInput,
  { now = Date.now(), previousResumeAt = null }: { now?: number; previousResumeAt?: string | null } = {},
): Checked<MaintenanceWrite, keyof MaintenanceInput> {
  const errors: Errors<keyof MaintenanceInput> = {};
  const L = MAINTENANCE_LIMITS;
  const reasonType = MAINTENANCE_REASONS.find((r) => r.value === input.reasonType)?.value;
  const reason = clean(input.reason);
  const title = clean(input.title);
  const message = clean(input.message, true);
  const raw = typeof input.estimatedResumeAt === "string" ? input.estimatedResumeAt.trim() : "";
  const resume = raw ? parseLocalInput(raw) : null;

  if (!reasonType) errors.reasonType = "কারণের ধরন বাছাই করুন।";
  if (reason.length < 3 || reason.length > L.reason) errors.reason = `কারণ ৩–${toBn(L.reason)} অক্ষরের হতে হবে।`;
  if (title.length < 3 || title.length > L.title) errors.title = `শিরোনাম ৩–${toBn(L.title)} অক্ষরের হতে হবে।`;
  if (message.length > L.message) errors.message = `বিবরণ ${toBn(L.message)} অক্ষরের মধ্যে লিখুন।`;

  if (raw && !resume) errors.estimatedResumeAt = "তারিখ ও সময় সঠিক নয়।";
  else if (resume) {
    // datetime-local has minute precision, so "unchanged" means the same minute as the saved time.
    const unchanged = previousResumeAt != null && Math.floor(+new Date(previousResumeAt) / MINUTE) === Math.floor(+resume / MINUTE);
    if (!unchanged && +resume <= now) errors.estimatedResumeAt = "খোলার সময় ভবিষ্যতের হতে হবে।";
    else if (+resume > now + YEAR) errors.estimatedResumeAt = "খোলার সময় এক বছরের বেশি দূরে হতে পারবে না।";
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: { enabled: input.enabled === true, reasonType: reasonType ?? "other", reason, title, message, estimatedResumeAt: resume },
  };
}

/**
 * Reads the text of an <input type="datetime-local"> ("YYYY-MM-DDTHH:mm"). The input has no time zone and the batch lives
 * in Bangladesh, so the text is read as UTC+6. Returns null for empty or invalid text.
 */
export function parseLocalInput(text: string | undefined | null): Date | null {
  const v = (text ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v)) return null;
  const d = new Date(`${v}${v.length === 16 ? ":00" : ""}+06:00`);
  return Number.isNaN(+d) ? null : d;
}

/** Converts a Date to the "YYYY-MM-DDTHH:mm" text a <input type="datetime-local"> wants, in Bangladesh time. */
export function toLocalInput(d: Date | null): string {
  if (!d) return "";
  const shifted = new Date(+d + 6 * 3600_000);
  return shifted.toISOString().slice(0, 16);
}
