/**
 * The site-wide loading skeleton (app/loading.tsx) must not flash in front of the maintenance screen, so this segment has
 * a boundary of its own that shows nothing: the screen simply appears, with its own gentle entrance, when it is ready.
 */
export default function Loading() {
  return null;
}
