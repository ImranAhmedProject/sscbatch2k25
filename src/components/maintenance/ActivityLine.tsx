/**
 * A thin moving gradient that says "something is going on". It is purely decorative: it is not a progress bar, carries no
 * percentage, and is hidden from assistive technology, because nothing tracks how far the work has come.
 */
export default function ActivityLine() {
  return <div className="mt-activity" aria-hidden="true" />;
}
