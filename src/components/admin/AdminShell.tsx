"use client";
import { CalendarDays, History, Images, Inbox, KeyRound, LayoutDashboard, Megaphone, PenLine, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LogoMark } from "@/components/layout/Logo";
import { isActive } from "@/components/layout/nav";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { ROLE_LABEL } from "@/lib/constants";
import { useAuth } from "@/lib/auth-context";
import { useScrollToCurrent } from "@/lib/use-scroll-to-current";
import type { Perm } from "@/lib/roles";
import MaintenanceBanner from "./maintenance/MaintenanceBanner";
import NoAccess from "./NoAccess";

const LINKS: { href: string; label: string; icon: typeof Users; perm: Perm }[] = [
  { href: "/admin", label: "সারসংক্ষেপ", icon: LayoutDashboard, perm: "overview" },
  { href: "/admin/members", label: "সদস্য", icon: Users, perm: "members" },
  { href: "/admin/roles", label: "ভূমিকা", icon: KeyRound, perm: "roles" },
  { href: "/admin/gallery", label: "গ্যালারি", icon: Images, perm: "gallery" },
  { href: "/admin/blog", label: "ব্লগ", icon: PenLine, perm: "blog" },
  { href: "/admin/events", label: "ইভেন্ট", icon: CalendarDays, perm: "events" },
  { href: "/admin/notices", label: "নোটিশ", icon: Megaphone, perm: "notices" },
  { href: "/admin/messages", label: "বার্তা", icon: Inbox, perm: "messages" },
  { href: "/admin/settings", label: "সেটিংস", icon: Settings, perm: "settings" },
  { href: "/admin/audit", label: "কার্যলগ", icon: History, perm: "audit" },
];

/**
 * The frame of the admin area. It is deliberately separate from the public site: its own header, and a menu that
 * lists only what the signed-in role may open. Signed-out visitors are sent to log in; signed-in people without a staff role
 * see how to create the first super admin.
 */
export default function AdminShell({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!auth.loading && !auth.signedIn) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [auth.loading, auth.signedIn, pathname, router]);

  const menu = useScrollToCurrent<HTMLElement>(pathname, !auth.loading && auth.signedIn && !!auth.role);

  if (auth.loading || !auth.signedIn) {
    return (
      <div className="container-page grid gap-4 py-10" aria-busy="true" aria-label="লোড হচ্ছে">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-72" />
      </div>
    );
  }
  if (!auth.role) return <NoAccess />;

  const name = auth.profile?.name || auth.user?.displayName || auth.user?.email || "";
  const links = LINKS.filter((l) => auth.can(l.perm));

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[300] focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2.5 focus:font-bold focus:text-brand-ink"
      >
        মূল অংশে যান
      </a>
      <header className="site-header">
        <div className="container-page flex h-14 items-center gap-3">
          <Link href="/admin" className="flex items-center gap-2.5 font-bold">
            <LogoMark className="size-8" />
            অ্যাডমিন প্যানেল
          </Link>
          <div className="ml-auto flex items-center gap-1.5">
            <Link href="/" className="btn btn-ghost btn-sm">
              সাইট দেখুন
            </Link>
            <ThemeToggle />
            <Link href="/dashboard" aria-label="আমার ড্যাশবোর্ড" title={name} className="ml-1 hidden items-center gap-2 rounded-full sm:flex">
              <Avatar name={name} src={auth.profile?.photoUrl} size={32} />
              <Badge tone="brand">{ROLE_LABEL[auth.role]}</Badge>
            </Link>
          </div>
        </div>
      </header>
      <MaintenanceBanner />

      <div className="container-page grid items-start gap-6 py-6 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:py-8">
        <nav ref={menu} aria-label="অ্যাডমিন মেনু" className="relative no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:sticky lg:top-20 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
          {links.map(({ href, label, icon: Icon }) => {
            const current = href === "/admin" ? pathname === href : isActive(pathname, href);
            return (
              <Link key={href} href={href} aria-current={current ? "page" : undefined} className="navlink shrink-0 gap-2.5 lg:w-full">
                <Icon className="size-[1.1rem]" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        <main id="main" tabIndex={-1} className="min-w-0 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
