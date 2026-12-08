/** "রক্ষণাবেক্ষণের কাজ চলছে" with a softly pulsing gold dot. The pulse is CSS and stops for people who asked for less motion. */
export default function StatusPill() {
  return (
    <p className="mt-status">
      <span className="mt-dot" aria-hidden="true" />
      রক্ষণাবেক্ষণের কাজ চলছে
    </p>
  );
}
