# SSC Batch 2K25

আমাদের ব্যাচের নিজস্ব ঠিকানা: শিক্ষার্থীদের তালিকা ও পরিচয়পত্র, ছবির গ্যালারি, ইভেন্ট, ব্যাচের লেখা, নোটিশ আর পুরো সাইট চালানোর অ্যাডমিন প্যানেল।

Next.js 15 (App Router), React 19, Tailwind CSS 4, TypeScript, Firebase (Authentication ও Firestore)। ছবি রাখা হয় ImgBB-তে।

> **প্রথমবার চালু করছেন?** [docs/SETUP.md](docs/SETUP.md) খুলুন। Firebase-এ নিয়ম (rules) বসানো আর প্রথম সুপার অ্যাডমিন বানানো ছাড়া অ্যাডমিন প্যানেল খুলবে না। কাজটা দশ মিনিটের।

## সাইটে কী কী আছে

**সবার জন্য, লগইন ছাড়াই**
- হোম পাতা: সবশেষ নাম লেখানো সদস্যদের রোল-কলের মতো তালিকা, শেষে নিজের নাম লেখার ফাঁকা লাইন
- শিক্ষার্থীর তালিকা: নাম, রোল, স্কুল বা জেলা লিখে খোঁজা, গ্রুপ দিয়ে ছাঁটা। প্রতিজনের জন্য পরিচয়পত্রের মতো প্রোফাইল পাতা
- ছবির গ্যালারি (শুধু অনুমোদিত ছবি, ক্যাটাগরি আর বড় করে দেখা)
- ইভেন্ট (ক্যালেন্ডারে যোগ করার বোতামসহ), ব্যাচের লেখা, নোটিশ
- যোগাযোগের ফর্ম

**সদস্যের জন্য** (নাম লিখে লগইন করলে নিজের ড্যাশবোর্ড)
- প্রোফাইল সম্পাদনা: ছবি, স্কুল, জেলা, গ্রুপ, পরিচিতি আর কারা দেখতে পাবে (সবাই, শুধু সদস্য, নাকি শুধু নিজে)
- নিজের ছবি জমা দেওয়া (অ্যাডমিন অনুমোদন করলে গ্যালারিতে ওঠে)
- লেখা লিখে জমা দেওয়া (খসড়া, অনুমোদনের জন্য পাঠানো, ফেরত এলে কারণসহ দেখা)
- ইভেন্টে নাম লেখা ও বাদ দেওয়া, আসন সংখ্যা মেনে

**অ্যাডমিন প্যানেল** (`/admin`): কে কোন অংশ দেখতে ও বদলাতে পারে তা ভূমিকা (role) দিয়ে ঠিক হয়

| ভূমিকা | যা করতে পারেন |
| --- | --- |
| superAdmin | সবকিছু, আর অন্যদের ভূমিকা ঠিক করা |
| admin | সদস্য, গ্যালারি, লেখা, নোটিশ, ইভেন্ট, বার্তা, সেটিংস, অডিট লগ |
| moderator | সদস্য যাচাই, গ্যালারি অনুমোদন, বার্তা |
| editor | লেখা আর নোটিশ |
| galleryManager | গ্যালারি অনুমোদন |

অংশগুলো: সারসংক্ষেপ, সদস্য (যাচাই, বাতিল, একসাথে অনেকজন), ভূমিকা, গ্যালারি, লেখা (প্রকাশ বা কারণসহ ফেরত), ইভেন্ট (নিবন্ধিতদের তালিকা, CSV নামানো), নোটিশ, যোগাযোগের বার্তা, সাইটের সেটিংস (এখান থেকেই **রক্ষণাবেক্ষণ মোড** চালু বা বন্ধ করা যায়, [docs/MAINTENANCE.md](docs/MAINTENANCE.md)), অডিট লগ।

## দ্রুত শুরু

```bash
npm install
cp .env.example .env.local     # তারপর IMGBB_API_KEY বসান
npm run dev                    # http://localhost:3000
```

Firebase প্রকল্প, নিয়ম বসানো আর প্রথম অ্যাডমিন বানানোর ধাপগুলো [docs/SETUP.md](docs/SETUP.md)-এ।

## কমান্ড

| কমান্ড | কাজ |
| --- | --- |
| `npm run dev` | নিজের কম্পিউটারে চালানো |
| `npm run build` ও `npm start` | আসল সাইটের মতো চালানো |
| `npm run typecheck` | টাইপের ভুল খোঁজা |
| `npm run lint` | কোডের ভুল ও অসঙ্গতি খোঁজা |
| `npm test` | ইউনিট টেস্ট (১২১টি) |
| `npm run test:smoke` | নকল Firestore-এর সাথে সাইট বানিয়ে সব পাতা, ৪০৪, এপিআই আর তথ্য ফাঁস পরীক্ষা (দুই মিনিটের মতো লাগে, শেষে নিজের বানানো বিল্ড মুছে দেয়) |
| `npm run test:rules` | Firestore নিয়মের ৬৪টি টেস্ট, Firebase emulator দরকার (Java লাগে) |
| `npm run deploy:rules` | নিয়ম আর index Firebase-এ পাঠানো |
| `npm run verify` | typecheck, lint, test আর smoke একসাথে |

## ফোল্ডার

```
src/app            পাতা ও এপিআই (সাইট, dashboard, admin, api)
src/components     ui, layout, admin, dashboard ইত্যাদি অংশ
src/lib            Firebase, তথ্য আনা, যাচাই, ফরম্যাট, ভূমিকা
firestore.rules    নিরাপত্তার নিয়ম
tests              ইউনিট, নিয়মের টেস্ট আর smoke টেস্ট
docs               SETUP, SECURITY, DATA-MODEL, FOUNDATION, DESIGN
```

## আরও পড়ুন

- [docs/SETUP.md](docs/SETUP.md): চালু করার ধাপ ও সমস্যার সমাধান
- [docs/SECURITY.md](docs/SECURITY.md): কী সুরক্ষিত, কী নয়, আর আপনাকে কী করতে হবে
- [docs/DATA-MODEL.md](docs/DATA-MODEL.md): ডেটাবেসের গঠন
- [docs/FOUNDATION.md](docs/FOUNDATION.md): `src/lib` ও কম্পোনেন্টের নির্দেশিকা
- [docs/DESIGN.md](docs/DESIGN.md): ডিজাইনের সিদ্ধান্ত

---

## English summary

A community site for a school batch: a student directory with ID-card style profiles, a photo gallery, events with sign-up, member-written posts, notices, and an admin panel with five staff roles.

- **Architecture:** no server-side Firebase Admin SDK or service account. Public pages are rendered on the server from the Firestore REST API (read-only, public web key, ISR). Everything privileged (approving members, moderating photos, publishing posts, managing roles) runs in the browser and is enforced by `firestore.rules`. The three API routes (`/api/health`, `/api/upload`, `/api/revalidate`) verify Firebase ID tokens with `jose` and Google's public keys.
- **Setup:** see [docs/SETUP.md](docs/SETUP.md). You must deploy `firestore.rules` and `firestore.indexes.json`, enable Email/Password sign-in, set `IMGBB_API_KEY` and `NEXT_PUBLIC_SITE_URL`, and create the first `superAdmin` by hand in the Firebase Console (`roles/{uid}` with `role: "superAdmin"`).
- **Checks:** `npm run verify` runs typecheck, lint, unit tests and a smoke test that builds the site against a fake Firestore. `npm run test:rules` runs the rules tests against the Firebase emulator.
- **Security notes:** see [docs/SECURITY.md](docs/SECURITY.md), including what has and has not been verified.
