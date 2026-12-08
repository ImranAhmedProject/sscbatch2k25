import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
const s = (stringValue: string) => ({ stringValue });
const NAME = "projects/p/databases/(default)/documents/siteSettings/maintenance";
const doc = (enabled: boolean, over: Record<string, unknown> = {}) => ({
  name: NAME,
  fields: { enabled: { booleanValue: enabled }, reasonType: s("upgrade"), reason: s("ওয়েবসাইট আপগ্রেড"), title: s("সাইট বন্ধ আছে"), message: s("কাজ চলছে"), estimatedResumeAt: { timestampValue: new Date(Date.now() + 2 * 3600_000).toISOString() }, ...over },
});

let fetchMock: ReturnType<typeof vi.fn>;
const isFirestore = (url: unknown) => String(url).includes("firestore.googleapis.com") || String(url).includes("/documents/siteSettings/maintenance");
const callsTo = (match: (url: unknown) => boolean) => fetchMock.mock.calls.filter(([url]) => match(url));

/** Fake network: Firestore answers with `firestore()`, the maintenance page with `page()`. */
const network = ({ firestore, page }: { firestore: () => Response | Promise<Response>; page?: () => Response | Promise<Response> }) =>
  fetchMock.mockImplementation(async (url: unknown) => (isFirestore(url) ? firestore() : page ? page() : html("<html>unexpected</html>")));

beforeEach(() => {
  vi.resetModules();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const run = async (url: string, init?: ConstructorParameters<typeof NextRequest>[1]) => {
  const { middleware } = await import("@/middleware");
  return middleware(new NextRequest(url, init));
};
const BASE = "http://localhost:3000";

describe("middleware: site open", () => {
  it("sends people who open the maintenance screen's own address by hand to the home page", async () => {
    network({ firestore: () => json(doc(false)) });
    const res = await run(`${BASE}/maintenance`);
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location") ?? "").pathname).toBe("/");
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("lets every request through untouched (pages stay cacheable)", async () => {
    network({ firestore: () => json(doc(false)) });
    const res = await run(`${BASE}/students/u-rahim`);
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("cache-control")).toBeNull();
    expect(res.status).toBe(200);
  });

  it("asks Firestore on every request instead of remembering the answer", async () => {
    network({ firestore: () => json(doc(false)) });
    await run(`${BASE}/`);
    await run(`${BASE}/`);
    expect(callsTo(isFirestore)).toHaveLength(2);
  });
});

describe("middleware: site closed", () => {
  const closed = () => network({ firestore: () => json(doc(true)), page: () => html("<html><h1>সাইট বন্ধ আছে</h1></html>") });

  it("serves the maintenance screen with a real 503, never cached, never indexed, with Retry-After", async () => {
    closed();
    const res = await run(`${BASE}/students/u-rahim`, { headers: { accept: "text/html" } });
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("সাইট বন্ধ আছে");
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow, noarchive");
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(3000);
  });

  it("closes the home page, list pages and dynamic detail pages alike", async () => {
    closed();
    for (const path of ["/", "/students", "/students/u-rahim", "/gallery", "/events/ev-1", "/blog/b-1", "/register", "/dashboard", "/sitemap.xml"]) {
      const res = await run(`${BASE}${path}`);
      expect(res.status, path).toBe(503);
    }
  });

  it("leaves the admin panel, login and password reset open, without even asking Firestore", async () => {
    closed();
    for (const path of ["/admin", "/admin/settings", "/login", "/forgot", "/robots.txt", "/manifest.webmanifest", "/icon.svg"]) {
      const res = await run(`${BASE}${path}`);
      expect(res.headers.get("x-middleware-next"), path).toBe("1");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats the maintenance screen's own address like any other page: 503 while closed", async () => {
    closed();
    expect((await run(`${BASE}/maintenance`)).status).toBe(503);
  });

  it("does not wrap the gate's own request for the screen again (no loop), and does not even ask Firestore", async () => {
    closed();
    const res = await run(`${BASE}/maintenance`, { headers: { "x-maintenance-render": "1" } });
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps only the three self-protecting API routes open and answers other API calls with JSON 503", async () => {
    closed();
    for (const path of ["/api/health", "/api/revalidate", "/api/upload"]) expect((await run(`${BASE}${path}`)).headers.get("x-middleware-next"), path).toBe("1");
    const res = await run(`${BASE}/api/members`);
    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toMatchObject({ error: "maintenance" });
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("answers Next.js navigation and prefetch requests with a bare 503, so the browser loads the real page", async () => {
    closed();
    const navigations: { headers: Record<string, string> }[] = [{ headers: { rsc: "1" } }, { headers: { "next-router-prefetch": "1" } }];
    for (const init of navigations) {
      const res = await run(`${BASE}/events`, init);
      expect(res.status).toBe(503);
      expect(await res.text()).toBe("");
    }
    expect((await run(`${BASE}/events?_rsc=abc`)).status).toBe(503);
  });

  it("answers POST and other methods with a bare 503", async () => {
    closed();
    const res = await run(`${BASE}/students`, { method: "POST", body: "x" });
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).not.toBeNull();
  });

  it("answers HEAD with the status and headers only, without fetching the page", async () => {
    closed();
    const res = await run(`${BASE}/`, { method: "HEAD" });
    expect(res.status).toBe(503);
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    expect(callsTo((u) => !isFirestore(u))).toHaveLength(0);
  });

  it("leaves Retry-After out when no reopening time was given", async () => {
    network({ firestore: () => json(doc(true, { estimatedResumeAt: { nullValue: null } })), page: () => html("<html>x</html>") });
    const res = await run(`${BASE}/`);
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBeNull();
  });

  it("falls back to a rewrite (still 503, still no-store) when the page cannot be fetched", async () => {
    network({ firestore: () => json(doc(true)), page: () => html("boom", 500) });
    const res = await run(`${BASE}/students`);
    expect(res.status).toBe(503);
    expect(res.headers.get("x-middleware-rewrite")).toContain("/maintenance");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("does not wrap a redirect in a 503 (the site was reopened a moment ago)", async () => {
    network({ firestore: () => json(doc(true)), page: () => new Response(null, { status: 307, headers: { location: "/" } }) });
    const res = await run(`${BASE}/students`);
    expect(res.headers.get("x-middleware-rewrite")).toContain("/maintenance");
  });

  it("only ever calls its own maintenance page, never a host taken from the request", async () => {
    closed();
    const res = await run("http://evil.example/students", { headers: { host: "evil.example" } });
    expect(callsTo((u) => String(u).includes("evil.example"))).toHaveLength(0);
    expect(res.status).toBe(503);
    expect(res.headers.get("x-middleware-rewrite")).toContain("/maintenance");
  });
});

describe("middleware: Firestore cannot be read", () => {
  it("keeps the site open by default but says so (header + log), never as a quiet 'off'", async () => {
    network({ firestore: () => json({ error: { status: "PERMISSION_DENIED" } }, 403) });
    const res = await run(`${BASE}/students`);
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("x-maintenance-source")).toBe("unavailable");
    expect(console.error).toHaveBeenCalled();
  });

  it("shows the maintenance screen instead when MAINTENANCE_FAIL_MODE=closed", async () => {
    vi.stubEnv("MAINTENANCE_FAIL_MODE", "closed");
    network({ firestore: () => json({}, 403), page: () => html("<html>fallback</html>") });
    const res = await run(`${BASE}/students`);
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("30");
    expect(res.headers.get("x-maintenance-source")).toBe("unavailable");
  });

  it("still keeps the admin panel reachable in fail-closed mode", async () => {
    vi.stubEnv("MAINTENANCE_FAIL_MODE", "closed");
    network({ firestore: () => json({}, 403) });
    expect((await run(`${BASE}/admin`)).headers.get("x-middleware-next")).toBe("1");
  });
});
