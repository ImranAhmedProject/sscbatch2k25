import { describe, expect, it } from "vitest";
import { blockKind, isApiPath, isOpenPath, normalizePath } from "@/lib/maintenance-gate";

const headers = (init: Record<string, string> = {}) => new Headers(init);

describe("isOpenPath (what stays reachable while the site is closed)", () => {
  it("keeps the admin panel, login and password reset reachable", () => {
    for (const p of ["/admin", "/admin/", "/admin/settings", "/admin/members", "/admin/audit", "/login", "/login/", "/forgot"]) expect(isOpenPath(p), p).toBe(true);
  });

  it("keeps Next.js internals and the icons and manifest the maintenance screen needs reachable", () => {
    for (const p of ["/_next/static/chunks/main.js", "/_next/image", "/robots.txt", "/manifest.webmanifest", "/favicon.ico", "/icon.svg", "/icon1.png", "/apple-icon.png", "/opengraph-image.png", "/twitter-image.png", "/opengraph-image"])
      expect(isOpenPath(p), p).toBe(true);
  });

  it("closes every public page, including dynamic detail pages and the sitemap", () => {
    for (const p of ["/", "/students", "/students/u-rahim", "/gallery", "/gallery/photo-1", "/events", "/events/ev-1", "/blog", "/blog/b-1", "/notices", "/contact", "/register", "/dashboard", "/dashboard/posts", "/verify", "/sitemap.xml", "/about", "/does-not-exist", "/maintenance"])
      expect(isOpenPath(p), p).toBe(false);
  });

  it("does not let a look-alike path slip through", () => {
    for (const p of ["/administrator", "/admin-panel", "/loginx", "/login-help", "/forgot-password", "/maintenance-notes", "/students/admin", "/blog/login", "/icons", "/_nextjs", "/robots.txt.bak"]) expect(isOpenPath(p), p).toBe(false);
  });

  it("never trusts odd paths: dot segments, encoded slashes or dots, backslashes, doubled slashes", () => {
    for (const p of ["/admin/../students", "/login/../students/u1", "/admin/%2e%2e/students", "/admin%2f..%2fstudents", "/%2e%2e/admin", "/admin\\..\\students", "//admin", "/admin//x", "/_next/../students", "/admin/%00", "/admin/\u0000"])
      expect(isOpenPath(p), p).toBe(false);
  });

  it("opens only the three API routes that check a login token themselves", () => {
    for (const p of ["/api/health", "/api/revalidate", "/api/upload", "/api/upload/"]) expect(isOpenPath(p), p).toBe(true);
    for (const p of ["/api", "/api/", "/api/members", "/api/export", "/api/upload/extra", "/api/health/deep", "/api/revalidate2"]) expect(isOpenPath(p), p).toBe(false);
  });
});

describe("normalizePath / isApiPath", () => {
  it("drops trailing slashes but keeps the root", () => {
    expect(normalizePath("/admin/")).toBe("/admin");
    expect(normalizePath("/a/b///")).toBe("/a/b");
    expect(normalizePath("/")).toBe("/");
  });
  it("recognises API paths", () => {
    expect(isApiPath("/api")).toBe(true);
    expect(isApiPath("/api/x")).toBe(true);
    expect(isApiPath("/apiary")).toBe(false);
    expect(isApiPath("/students/api")).toBe(false);
  });
});

describe("blockKind (how a closed request is answered)", () => {
  it("answers API calls with JSON and other methods with a bare 503", () => {
    expect(blockKind("GET", "/api/members", headers())).toBe("api");
    expect(blockKind("POST", "/api/members", headers())).toBe("api");
    expect(blockKind("POST", "/students", headers())).toBe("method");
    expect(blockKind("DELETE", "/", headers())).toBe("method");
  });
  it("recognises Next.js navigation and prefetch requests", () => {
    expect(blockKind("GET", "/students", headers({ rsc: "1" }))).toBe("rsc");
    expect(blockKind("GET", "/students", headers({ "next-router-prefetch": "1" }))).toBe("rsc");
    expect(blockKind("GET", "/students", headers(), new URLSearchParams("_rsc=abc"))).toBe("rsc");
  });
  it("gives browsers and crawlers (GET and HEAD) the maintenance page", () => {
    expect(blockKind("GET", "/students/u-rahim", headers({ accept: "text/html" }))).toBe("page");
    expect(blockKind("HEAD", "/", headers())).toBe("page");
    expect(blockKind("get", "/", headers())).toBe("page");
  });
});
