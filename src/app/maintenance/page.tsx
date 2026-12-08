import type { Metadata } from "next";
import { redirect } from "next/navigation";
import MaintenanceScreen from "@/components/maintenance/MaintenanceScreen";
import { DEFAULT_MAINTENANCE } from "@/lib/constants";
import { readMaintenance } from "@/lib/maintenance";

/**
 * The screen visitors get while the site is closed. The middleware (src/middleware.ts) sends every public request here;
 * it is rendered on every request from a fresh read of `siteSettings/maintenance` (never cached, never static), and
 * served with HTTP 503. Opening this address while the site is open sends people to the home page.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "রক্ষণাবেক্ষণ চলছে",
  robots: { index: false, follow: false, nocache: true, noarchive: true, googleBot: { index: false, follow: false, noimageindex: true } },
};

export default async function MaintenancePage() {
  const check = await readMaintenance();
  if (check.ok && !check.settings.enabled) redirect("/");
  // If Firestore cannot be read (only reachable here when MAINTENANCE_FAIL_MODE=closed or by a direct visit), the page
  // still renders, with the default wording instead of an admin's message.
  const settings = check.ok ? check.settings : { ...DEFAULT_MAINTENANCE, enabled: true };
  return <MaintenanceScreen settings={settings} now={Date.now()} />;
}
