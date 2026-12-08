import Link from "next/link";

type LogoMarkProps = {
  /** The size of the mark, as Tailwind classes. */
  className?: string;
  /** Put the logo on a soft-white tile in every theme (for coloured backgrounds such as the welcome curtain). */
  tile?: boolean;
  /** How big the mark is drawn, in CSS pixels: only used to pick a file that is sharp but not heavier than it needs to be. */
  px?: number;
};

/**
 * The official batch logo (the "25" with three students and an open book), as a transparent PNG at 750 px with smaller
 * copies for small sizes. It always keeps its own navy, teal and gold: it is never recoloured or stretched. The navy would
 * vanish on the dark theme, so there it sits on a soft-white tile; pass `tile` to get that tile in the light theme too.
 */
export function LogoMark({ className = "size-9", tile = false, px = 40 }: LogoMarkProps) {
  const src = px <= 44 ? "/logo-128.png" : px <= 90 ? "/logo-256.png" : "/logo-512.png";
  const plate = tile ? "rounded-[26%] bg-white p-[8%] shadow-sm ring-1 ring-black/5" : "dark:rounded-[26%] dark:bg-white dark:p-[7%]";
  return (
    <span className={`inline-grid shrink-0 place-items-center ${plate} ${className}`} aria-hidden="true">
      <img src={src} alt="" width={px} height={px} className="size-full object-contain" decoding="async" />
    </span>
  );
}

export default function Logo({ className = "", markClassName }: { className?: string; markClassName?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 rounded-lg ${className}`} aria-label="SSC Batch 2K25, হোম পেজ">
      <LogoMark className={markClassName} />
      <span className="text-[1.08rem] font-extrabold leading-none">
        SSC Batch <span className="text-brand">2K25</span>
      </span>
    </Link>
  );
}
