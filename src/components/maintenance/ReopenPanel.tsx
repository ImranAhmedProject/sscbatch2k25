import { dayParts } from "@/lib/format";

/**
 * The estimated reopening time, in Bangladesh time. It is only rendered when an admin has given a time (there is never an
 * invented countdown). When the time has passed while the work goes on, it says so honestly instead of showing a stale
 * promise, and the site still stays closed until an admin reopens it.
 */
export default function ReopenPanel({ resumeAt, now }: { resumeAt: string; now: number }) {
  if (+new Date(resumeAt) <= now) {
    return (
      <div className="mt-eta" data-late="">
        <p className="mt-eta-label">আনুমানিক সময় পেরিয়ে গেছে</p>
        <p className="mt-eta-time">কাজ শেষ হতে আরেকটু সময় লাগছে</p>
        <p className="mt-eta-note">কিছুক্ষণ পর আবার চেষ্টা করুন।</p>
      </div>
    );
  }
  const p = dayParts(resumeAt);
  return (
    <div className="mt-eta">
      <p className="mt-eta-label">খোলার আনুমানিক সময়</p>
      <p className="mt-eta-time">
        <time dateTime={resumeAt}>{p.time}</time>
      </p>
      <p className="mt-eta-date">
        {p.weekday}, {p.day} {p.month} {p.year}
      </p>
      <p className="mt-eta-note">বাংলাদেশ সময় অনুযায়ী</p>
    </div>
  );
}
