/**
 * Smoke test for the whole site. It starts a tiny fake Firestore, BUILDS the site against it (so the pages that are drawn
 * ahead of time really contain data), starts the production server, and then checks that the pages open, that data really
 * travels from Firestore to the page, that hidden people and unapproved photos stay out of the HTML, and that the
 * protected API routes refuse strangers. It needs no Firebase account, no keys and no internet.
 *
 *   npm run test:smoke      (takes a minute or two, because it runs a full build)
 *
 * The build it makes is thrown away at the end: it holds fake data and a throw-away address, so it must never be deployed.
 * Run `npm run build` again for a real one. Stop `npm run dev` first, because both use the .next folder.
 */
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { SEED, startFakeFirestore } from "./e2e/fake-firestore.mjs";

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = async (name, fn) => {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, why: e.message });
  }
};
const expect = (cond, why) => {
  if (!cond) throw new Error(why);
};

const { server: fake, port: fakePort } = await startFakeFirestore(0);
const webPort = await freePort();
const base = `http://127.0.0.1:${webPort}`;
const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const env = {
  ...process.env,
  NODE_ENV: "production",
  FIRESTORE_EMULATOR_HOST: `127.0.0.1:${fakePort}`,
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SITE_URL: base,
};

/** Runs `next <args>` and resolves with its exit code and everything it printed (it never blocks the fake Firestore). */
let building = null;
const nextBuild = () =>
  new Promise((resolve) => {
    building = spawn(process.execPath, [nextBin, "build"], { env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    building.stdout.on("data", (d) => (out += d));
    building.stderr.on("data", (d) => (out += d));
    building.on("close", (code) => resolve({ code, out }));
  });

let web = null;
let log = "";
const cleanUp = () => {
  web?.kill();
  building?.kill();
  fake.close();
  // The test build holds fake data and a throw-away address: never leave it where `npm start` could find it.
  rmSync(new URL("../.next", import.meta.url), { recursive: true, force: true });
};
process.on("SIGINT", () => (cleanUp(), process.exit(130)));

console.log("Building the site against the fake Firestore (a minute or two)…");
const built = await nextBuild();
if (built.code !== 0) {
  console.log(built.out.trim().split("\n").slice(-40).join("\n"));
  console.log("\nFAIL the production build did not finish");
  cleanUp();
  process.exit(1);
}
web = spawn(process.execPath, [nextBin, "start", "-p", String(webPort), "-H", "127.0.0.1"], { env, stdio: ["ignore", "pipe", "pipe"] });
web.stdout.on("data", (d) => (log += d));
web.stderr.on("data", (d) => (log += d));

const get = async (path, init) => {
  const res = await fetch(base + path, { redirect: "manual", ...init });
  return { res, status: res.status, text: await res.text() };
};

try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    up = await fetch(`${base}/api/health`).then((r) => r.ok || r.status === 503, () => false);
    if (!up) await sleep(500);
  }
  expect(up, "the site did not start within 30 seconds");

  await check("health check reports Firestore as reachable", async () => {
    const { status, text } = await get("/api/health");
    const body = JSON.parse(text);
    expect(status === 200 && body.ok === true && body.firestore.ok === true, `got ${status} ${text.slice(0, 160)}`);
  });

  // These pages are drawn on the server from what Firestore returns, so their text proves the whole path works.
  const fromFirestore = [
    ["/students/u-rahim", "রহিম উদ্দিন"],
    ["/events/ev-1", "ব্যাচ রিইউনিয়ন ২০২৭"],
    ["/blog/b-1", "স্কুলের শেষ দিনটি"],
  ];
  for (const [path, text] of fromFirestore) {
    await check(`${path} answers 200 and shows the data`, async () => {
      const got = await get(path);
      expect(got.status === 200, `status ${got.status}`);
      expect(got.text.includes(text), `the page does not contain “${text}”`);
    });
  }

  // A draft post does not exist for the public: a real 404.
  await check("/blog/b-draft answers 404 and shows nothing of the draft", async () => {
    const got = await get("/blog/b-draft");
    expect(got.status === 404, `status ${got.status}`);
    expect(!got.text.includes("এখনো খসড়া"), "the draft title is in the page");
  });

  // A profile that is members-only, not yet verified, or missing is NOT a 404 on purpose: the page opens, and a signed-in
  // member's browser then asks Firestore itself (the security rules decide). The server must not put the person in the HTML,
  // and search engines must be kept out.
  for (const [path, secret] of [
    ["/students/u-members-only", "নাজমা আক্তার"],
    ["/students/u-unverified", "সুমন মিয়া"],
    ["/students/nobody", ""],
  ]) {
    await check(`${path} opens without showing the person, and is kept out of search`, async () => {
      const got = await get(path);
      expect(got.status === 200, `status ${got.status}`);
      if (secret) expect(!got.text.includes(secret), `the page leaks “${secret}”`);
      expect(/noindex/.test(got.text), "the page is not marked noindex");
    });
  }

  await check("the student list shows verified public people only", async () => {
    const got = await get("/students");
    expect(got.status === 200, `status ${got.status}`);
    expect(got.text.includes("রহিম উদ্দিন") && got.text.includes("করিম হোসেন"), "a public person is missing from the list");
    expect(!got.text.includes("নাজমা আক্তার") && !got.text.includes("সুমন মিয়া"), "a hidden person is in the list");
  });

  await check("the gallery shows approved photos only", async () => {
    const got = await get("/gallery");
    expect(got.status === 200, `status ${got.status}`);
    expect(got.text.includes("টিফিনের আড্ডা"), "the approved photo is missing");
    expect(!got.text.includes("এখনো অনুমোদন হয়নি"), "a pending photo is in the page");
  });

  for (const path of ["/", "/students", "/gallery", "/events", "/blog", "/notices", "/contact", "/login", "/register", "/forgot", "/dashboard", "/admin"]) {
    await check(`${path} opens`, async () => {
      const { status, text } = await get(path);
      expect(status === 200, `status ${status}`);
      expect(text.includes("<h1") || path === "/dashboard" || path === "/admin", "no page heading");
    });
  }

  await check("the page for a missing address is a proper 404", async () => {
    expect((await get("/no-such-page")).status === 404, "expected 404");
  });
  await check("sitemap, robots and manifest are served", async () => {
    expect((await get("/sitemap.xml")).text.includes("<urlset"), "sitemap has no <urlset>");
    expect((await get("/robots.txt")).text.includes("Disallow: /admin"), "robots.txt does not hide /admin");
    expect(JSON.parse((await get("/manifest.webmanifest")).text).name, "manifest has no name");
  });
  await check("security headers are set", async () => {
    const { res } = await get("/");
    expect(res.headers.get("x-content-type-options") === "nosniff" && res.headers.get("x-frame-options") === "DENY", "missing headers");
  });
  await check("uploading without signing in is refused", async () => {
    const { status } = await get("/api/upload", { method: "POST", body: new FormData() });
    expect(status === 401, `expected 401, got ${status}`);
  });
  await check("refreshing pages without signing in is refused", async () => {
    const { status } = await get("/api/revalidate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paths: ["/"] }) });
    expect(status === 401, `expected 401, got ${status}`);
  });

  // ---------------------------------------------------------------------------------------------------------------
  // Maintenance mode. One Firestore document (siteSettings/maintenance) closes the public site. The middleware reads it
  // on the server for every request, so these checks flip the fake document and expect the very next request to follow.
  // ---------------------------------------------------------------------------------------------------------------
  const hour = 3_600_000;
  const closeSite = (over = {}) => {
    SEED.siteSettings.maintenance = {
      enabled: true,
      reasonType: "upgrade",
      reason: "ওয়েবসাইট আপগ্রেড",
      title: "আমরা সাইটটি আরও সুন্দর করছি",
      message: "কাজ শেষ হলেই আবার দেখা হবে।",
      estimatedResumeAt: { __ts: new Date(Date.now() + 2 * hour).toISOString() },
      updatedAt: { __ts: new Date().toISOString() },
      ...over,
    };
  };
  const openSite = () => {
    SEED.siteSettings.maintenance = { ...SEED.siteSettings.maintenance, enabled: false };
  };
  const home = "পুরনো বন্ধুদের খুঁজে নিন"; // the home page's own text, which must never appear while the site is closed

  closeSite();
  await check("maintenance on: the home page is the maintenance screen, with a real 503, no cache, noindex and Retry-After", async () => {
    const got = await get("/");
    expect(got.status === 503, `status ${got.status}`);
    expect(got.text.includes("রক্ষণাবেক্ষণের কাজ চলছে") && got.text.includes("আমরা সাইটটি আরও সুন্দর করছি"), "the maintenance screen text is missing");
    expect(got.text.includes("ওয়েবসাইট আপগ্রেড") && got.text.includes("কাজ শেষ হলেই আবার দেখা হবে"), "the reason or the message from Firestore is missing");
    expect(!got.text.includes(home), "the home page leaked through");
    expect((got.res.headers.get("cache-control") ?? "").includes("no-store"), `cache-control is “${got.res.headers.get("cache-control")}”`);
    expect(/noindex/.test(got.res.headers.get("x-robots-tag") ?? ""), "the response is not marked noindex");
    expect(Number(got.res.headers.get("retry-after")) > 0, "no Retry-After although a reopening time was given");
    expect(got.text.includes("খোলার আনুমানিক সময়"), "the reopening time is not shown");
  });

  for (const [path, secret] of [["/students/u-rahim", "রহিম উদ্দিন"], ["/events/ev-1", "ব্যাচ রিইউনিয়ন ২০২৭"], ["/blog/b-1", "স্কুলের শেষ দিনটি"], ["/gallery", "টিফিনের আড্ডা"]]) {
    await check(`maintenance on: ${path} (a page built ahead of time) is closed and shows none of its data`, async () => {
      const got = await get(path);
      expect(got.status === 503, `status ${got.status}`);
      expect(!got.text.includes(secret), `the page leaks “${secret}”`);
    });
  }

  for (const path of ["/students", "/events", "/blog", "/notices", "/contact", "/register", "/dashboard", "/sitemap.xml", "/no-such-page"]) {
    await check(`maintenance on: ${path} is closed`, async () => {
      expect((await get(path)).status === 503, "expected 503");
    });
  }

  await check("maintenance on: a refresh, a HEAD request and a Next.js navigation request are all closed too", async () => {
    expect((await get("/")).status === 503, "second request was let through");
    expect((await get("/", { method: "HEAD" })).status === 503, "HEAD was let through");
    expect((await get("/students", { headers: { rsc: "1" } })).status === 503, "an RSC navigation request was let through");
  });

  for (const path of ["/admin", "/login", "/forgot", "/robots.txt", "/manifest.webmanifest"]) {
    await check(`maintenance on: ${path} stays reachable`, async () => {
      const got = await get(path);
      expect(got.status === 200, `status ${got.status}`);
    });
  }

  await check("maintenance on: the API keeps its own protection (401), and unlisted API routes are closed (503 JSON)", async () => {
    expect((await get("/api/upload", { method: "POST", body: new FormData() })).status === 401, "/api/upload is no longer protected by its token check");
    expect((await get("/api/revalidate", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status === 401, "/api/revalidate is no longer protected by its token check");
    const other = await get("/api/members");
    expect(other.status === 503 && /maintenance/.test(other.text), `an unlisted API route answered ${other.status}`);
  });

  openSite();
  await check("maintenance off: the very next request is the normal site again (nothing cached the closed state)", async () => {
    const got = await get("/");
    expect(got.status === 200 && got.text.includes(home), `status ${got.status}`);
    const person = await get("/students/u-rahim");
    expect(person.status === 200 && person.text.includes("রহিম উদ্দিন"), "the profile page did not come back");
    expect(!(got.res.headers.get("x-maintenance") ?? ""), "the open site carries the maintenance header");
  });

  await check("maintenance off: opening /maintenance by hand sends people to the home page", async () => {
    const got = await get("/maintenance");
    expect(got.status === 307 || got.status === 308, `status ${got.status}`);
  });

  closeSite({ title: "নতুন শিরোনাম", estimatedResumeAt: null });
  await check("maintenance on again: an edited message shows at once, and without a reopening time there is no time, no countdown and no Retry-After", async () => {
    const got = await get("/");
    expect(got.status === 503 && got.text.includes("নতুন শিরোনাম"), `status ${got.status}, new title missing`);
    expect(!got.text.includes("খোলার আনুমানিক সময়"), "a reopening time is shown although none was given");
    expect(got.res.headers.get("retry-after") === null, "Retry-After is set although no reopening time was given");
  });

  closeSite({ estimatedResumeAt: { __ts: new Date(Date.now() - hour).toISOString() } });
  await check("maintenance on, estimate passed: the page says so and the site stays closed (it never reopens by itself)", async () => {
    const got = await get("/");
    expect(got.status === 503, `status ${got.status}`);
    expect(got.text.includes("আনুমানিক সময় পেরিয়ে গেছে"), "the passed estimate is not mentioned");
  });

  delete SEED.siteSettings.maintenance;
  await check("no maintenance document: the site is simply open", async () => {
    expect((await get("/")).status === 200, "expected 200");
  });
} finally {
  cleanUp();
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name}${r.ok ? "" : `\n     -> ${r.why}`}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
console.log("The test build was removed. Run `npm run build` before you deploy or start the site.");
if (failed) console.log(`\n--- server log (last lines) ---\n${log.trim().split("\n").slice(-12).join("\n")}`);
process.exit(failed ? 1 : 0);
