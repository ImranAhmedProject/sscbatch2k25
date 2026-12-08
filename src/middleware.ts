import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL } from "@/lib/config";
import { failsClosed, maintenanceHeaders, readMaintenance, verdict, type GateVerdict } from "@/lib/maintenance";
import { blockKind, isOpenPath, normalizePath } from "@/lib/maintenance-gate";

/**
 * The maintenance gate. It runs on the server before any page, cache or static render is looked up, so a closed site cannot
 * be bypassed by typing a URL, refreshing, or hitting an ISR page that was cached while the site was open.
 *
 *   open path (admin, login, assets …)  → pass through untouched
 *   site open                           → pass through (ISR caching works exactly as before)
 *   site closed                         → 503 + maintenance screen, never cached, never indexed
 *
 * The state is read by `readMaintenance()` on every request, with no cache. Rules for what stays open are in
 * lib/maintenance-gate.ts, the policy for an unreadable state is in `verdict()` (lib/maintenance.ts). See docs/MAINTENANCE.md.
 */
export async function middleware(req: NextRequest) {
  // The gate's own request for the screen (see `pageResponse`) must never be gated again: this is the loop guard.
  if (req.headers.get("x-maintenance-render") === "1") return NextResponse.next();
  if (isOpenPath(req.nextUrl.pathname)) return NextResponse.next();

  const v = verdict(await readMaintenance(), failsClosed());
  if (!v.block) {
    // The screen's own address, opened by hand while the site is open: back to the home page.
    if (normalizePath(req.nextUrl.pathname) === "/maintenance" && v.source === "live") return redirectHome(req);
    const res = NextResponse.next();
    if (v.source !== "live") res.headers.set("x-maintenance-source", v.source); // the state could not be read fresh; see docs
    return res;
  }
  return blocked(req, v);
}

export const config = {
  // Everything except Next's own static files and plain image/font files. Which of the remaining paths stay open is decided
  // in isOpenPath(); the sitemap, for example, is deliberately not exempt.
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$).*)"],
};

function redirectHome(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  return NextResponse.redirect(url, { status: 307, headers: { "cache-control": "no-store" } });
}

async function blocked(req: NextRequest, v: GateVerdict) {
  const headers = maintenanceHeaders(v.settings, Date.now(), v.settings ? {} : { "retry-after": "30" });
  if (v.source !== "live") headers["x-maintenance-source"] = v.source;

  switch (blockKind(req.method, req.nextUrl.pathname, req.headers, req.nextUrl.searchParams)) {
    case "api":
      return NextResponse.json({ error: "maintenance", message: "সাইটে এখন রক্ষণাবেক্ষণের কাজ চলছে। একটু পরে আবার চেষ্টা করুন।" }, { status: 503, headers });
    case "rsc":
    case "method":
      // No body: when Next.js gets a non-RSC answer for a navigation it falls back to a full page load, which lands on the screen below.
      return new NextResponse(null, { status: 503, headers });
    default:
      return pageResponse(req, headers);
  }
}

/** Hosts the gate may call itself on: the canonical site URL, Vercel's own URLs, and loopback while developing. */
function trustedOrigin(req: NextRequest): string | null {
  const { origin, hostname } = req.nextUrl;
  if (process.env.NODE_ENV !== "production" && (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]")) return origin;
  const known = [SITE_URL, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].flatMap((v) => {
    if (!v) return [];
    try {
      return [new URL(/^https?:\/\//.test(v) ? v : `https://${v}`).origin];
    } catch {
      return [];
    }
  });
  return known.includes(origin) ? origin : null;
}

/**
 * The maintenance screen with a real 503. A rewrite alone would render the page but Next.js may keep the page's own 200, so
 * the middleware fetches the screen from `/maintenance` and sends its HTML itself. The request goes only to a trusted origin
 * (never to whatever the Host header says), and if anything about it fails, the rewrite below still shows the screen.
 */
async function pageResponse(req: NextRequest, headers: Record<string, string>) {
  if (req.method === "HEAD") return new NextResponse(null, { status: 503, headers: { ...headers, "content-type": "text/html; charset=utf-8" } });

  const origin = trustedOrigin(req);
  if (origin) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const upstream = await fetch(`${origin}/maintenance`, {
        cache: "no-store",
        redirect: "manual", // a redirect means the site was reopened a moment ago: do not wrap the home page in a 503
        signal: controller.signal,
        headers: { accept: "text/html", "x-maintenance-render": "1" },
      });
      const type = upstream.headers.get("content-type") ?? "";
      if (upstream.status === 200 && type.startsWith("text/html")) return new NextResponse(upstream.body, { status: 503, headers: { ...headers, "content-type": type } });
      await upstream.body?.cancel().catch(() => undefined);
    } catch {
      /* timeout or network error: fall back to the rewrite */
    } finally {
      clearTimeout(timer);
    }
  }

  const url = req.nextUrl.clone();
  url.pathname = "/maintenance";
  url.search = "";
  return NextResponse.rewrite(url, { status: 503, headers });
}
