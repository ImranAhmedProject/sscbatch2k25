/**
 * The official logo on a soft-white plate with a breathing glow behind it. The plate is light in both themes on purpose:
 * the logo is navy and teal, so it keeps its own colours and stays readable on the dark night theme. The logo itself is
 * never animated, recoloured or resized by the animation: only the glow breathes.
 */
export default function LogoSeal() {
  return (
    <div className="mt-seal-wrap">
      <div className="mt-seal">
        <div className="mt-seal-plate">
          <img src="/logo-512.png" width={512} height={512} alt="SSC Batch 2K25 এর লোগো" decoding="async" fetchPriority="high" />
        </div>
      </div>
    </div>
  );
}
