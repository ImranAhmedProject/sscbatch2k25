import Link from "next/link";
import type { CSSProperties } from "react";
import { DEFAULT_MAINTENANCE } from "@/lib/constants";
import type { MaintenanceSettings } from "@/lib/types";
import ActivityLine from "./ActivityLine";
import AmbientBackdrop from "./AmbientBackdrop";
import LogoSeal from "./LogoSeal";
import ReopenPanel from "./ReopenPanel";
import StatusPill from "./StatusPill";
import "./maintenance.css";

export type MaintenanceScreenProps = {
  settings: MaintenanceSettings;
  /** "Now" in milliseconds: decides whether the estimated time has passed. The page passes the time of the request. */
  now: number;
  /** Shown inside the admin preview: the frame sizes itself and the links do nothing. */
  preview?: boolean;
  /** Preview only: force the light or the dark look, whatever theme the admin panel is in. */
  theme?: "light" | "dark";
};

/**
 * What visitors see while the site is closed. Everything that is text comes from `settings` (Firestore); the sentences
 * below are only the fixed frame around it, and `DEFAULT_MAINTENANCE` fills in whatever an admin left empty.
 * It is a plain server-renderable component: no state, no effects, so the page ships no JavaScript of its own.
 */
export default function MaintenanceScreen({ settings, now, preview = false, theme }: MaintenanceScreenProps) {
  const title = settings.title.trim() || DEFAULT_MAINTENANCE.title;
  const reason = settings.reason.trim() || DEFAULT_MAINTENANCE.reason;
  const paragraphs = (settings.message.trim() || DEFAULT_MAINTENANCE.message)
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const Main = preview ? "div" : "main";
  const Heading = preview ? "h2" : "h1";

  return (
    <div className="mt-root" data-preview={preview ? "" : undefined} data-theme={theme}>
      <AmbientBackdrop />
      <Main className="mt-main">
        <div className="mt-side">
          <LogoSeal />
        </div>
        <div className="mt-body">
          <StatusPill />
          <Heading className="mt-title">{title}</Heading>
          <p className="mt-reason">
            <b>কারণ</b>
            <span>{reason}</span>
          </p>
          <div className="mt-message">
            {paragraphs.map((text, i) => (
              <p key={i} style={{ "--mt-n": i } as CSSProperties}>
                {text}
              </p>
            ))}
          </div>
          {settings.estimatedResumeAt && <ReopenPanel resumeAt={settings.estimatedResumeAt} now={now} />}
          <ActivityLine />
          <div className="mt-closing">
            <p className="mt-thanks">ধৈর্য ধরে অপেক্ষা করার জন্য আপনাকে ধন্যবাদ।</p>
            <div className="mt-actions">
              {preview ? (
                <span className="mt-btn" aria-disabled="true">
                  আবার চেষ্টা করুন
                </span>
              ) : (
                // A form with no fields: it loads this very address again, with no script and no empty `href`.
                <form method="get">
                  <button type="submit" className="mt-btn" style={{ cursor: "pointer" }}>
                    আবার চেষ্টা করুন
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </Main>
      <footer className="mt-foot">
        <span>SSC Batch 2K25</span>
        {preview ? (
          <span data-inert="">অ্যাডমিন লগইন</span>
        ) : (
          <Link href="/login" prefetch={false}>
            অ্যাডমিন লগইন
          </Link>
        )}
      </footer>
    </div>
  );
}
