import { LogoMark } from "./layout/Logo";

/** Older helper kept for compatibility (nothing imports it today). It draws the official logo; `draw` and `invert` no longer apply. */
export function Mark({ size = 40 }: { size?: number; draw?: boolean; invert?: boolean }) {
  return (
    <span style={{ width: size, height: size }} className="inline-flex">
      <LogoMark className="size-full" px={size} />
    </span>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span style={{ width: size, height: size }} className="inline-flex">
        <LogoMark className="size-full" px={size} />
      </span>
      <span className="text-[15px] font-extrabold leading-none tracking-[.12em]">
        SSC BATCH <span className="text-brand">2K25</span>
      </span>
    </span>
  );
}
