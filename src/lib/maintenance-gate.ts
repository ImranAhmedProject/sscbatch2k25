/**
 * The rules about WHICH requests the maintenance gate lets through while the site is closed. Pure functions only (no
 * Firestore, no Next.js), so they are tested directly and the middleware stays a thin layer around them.
 *
 * Open while closed: the admin panel (so an admin can log in and reopen the site), login and password reset, Next.js
 * internals and the icons and manifest the maintenance screen needs, and exactly three API routes that verify a Firebase
 * login token on their own. Everything else is a public page and gets the maintenance screen: that includes every dynamic
 * detail page, the sitemap, the maintenance page's own address, and any API route that is not on the list below.
 */

/** API routes that stay reachable: each checks the caller's Firebase ID token itself, and /api/health only answers yes or no. */
const OPEN_API = new Set(["/api/health", "/api/revalidate", "/api/upload"]);

const OPEN_EXACT = new Set(["/login", "/forgot", "/robots.txt", "/manifest.webmanifest", "/favicon.ico"]);

/** Icons and share images Next.js generates from files in src/app (icon.svg, apple-icon.png, opengraph-image.png …). */
const ICON_FILES = /^\/(?:icon|apple-icon|opengraph-image|twitter-image)\d*(?:\.[a-z0-9]+)?$/;

/** Dot segments, encoded slashes or dots, backslashes, doubled slashes and control characters are never trusted as "open". */
const ODD_PATH = /(?:\.\.|%2e|%2f|%5c|%00|\\|\/\/|[\u0000-\u001f])/i;

/** "/admin/" → "/admin", "/" stays "/". */
export const normalizePath = (pathname: string): string => (pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname);

export const isApiPath = (pathname: string): boolean => {
  const p = normalizePath(pathname);
  return p === "/api" || p.startsWith("/api/");
};

/** True when the request must pass the gate untouched even while the site is closed. */
export function isOpenPath(pathname: string): boolean {
  if (ODD_PATH.test(pathname)) return false;
  const p = normalizePath(pathname);
  if (p === "/admin" || p.startsWith("/admin/")) return true;
  if (p.startsWith("/_next/") || p.startsWith("/__nextjs")) return true;
  return OPEN_EXACT.has(p) || ICON_FILES.test(p) || OPEN_API.has(p);
}

export type BlockKind =
  /** A page a browser or crawler asked for (GET, HEAD): answered with the maintenance screen. */
  | "page"
  /** Next.js navigating inside an open tab, or prefetching: answered with a bare 503 so the browser does a full page load. */
  | "rsc"
  /** An API route that is not on the open list: answered with a small JSON 503. */
  | "api"
  /** Anything else (POST …) sent to a page: a bare 503. */
  | "method";

type HeaderReader = { get(name: string): string | null };

export function blockKind(method: string, pathname: string, headers: HeaderReader, searchParams?: URLSearchParams): BlockKind {
  if (isApiPath(pathname)) return "api";
  const m = method.toUpperCase();
  if (m !== "GET" && m !== "HEAD") return "method";
  if (headers.get("rsc") === "1" || headers.get("next-router-prefetch") !== null || searchParams?.has("_rsc")) return "rsc";
  return "page";
}
