"use client";
import { Hourglass } from "lucide-react";
import Link from "next/link";
import { dhaka } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";
import { useMaintenanceLive } from "@/lib/maintenance-client";

/**
 * A quiet but unmistakable strip at the top of every admin page while the site is closed, so nobody forgets that visitors
 * are seeing the maintenance screen. It follows the document live: it appears when anyone closes the site, and goes away the
 * moment anyone reopens it. Nothing is shown while the site is open, or while the state is still unknown.
 */
export default function MaintenanceBanner() {
  const auth = useAuth();
  const live = useMaintenanceLive(auth.signedIn && !!auth.role);
  if (!live.settings?.enabled) return null;
  const { estimatedResumeAt } = live.settings;
  return (
    <div role="status" className="border-b border-warn/30 bg-warn-soft">
      <div className="container-page flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-[0.95rem]">
        <Hourglass className="size-[1.1rem] shrink-0 text-warn" aria-hidden />
        <p className="min-w-0 flex-1">
          <b>রক্ষণাবেক্ষণ মোড চালু আছে।</b> <span className="text-muted">সাধারণ দর্শকরা এখন সাইট দেখতে পাচ্ছেন না।{estimatedResumeAt ? ` খোলার আনুমানিক সময়: ${dhaka(estimatedResumeAt, true)}।` : ""}</span>
        </p>
        {auth.can("settings") && (
          <Link href="/admin/settings" className="font-bold text-warn underline underline-offset-4">
            ব্যবস্থাপনা
          </Link>
        )}
      </div>
    </div>
  );
}
