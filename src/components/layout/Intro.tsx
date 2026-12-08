"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "./Logo";

/**
 * The welcome curtain. Whether it plays is decided before the first paint by the boot script in layout.tsx
 * (home page, first visit of the session, no reduced motion), which sets data-intro="1" on <html>; the CSS then shows it
 * and fades it out by itself. This component only takes it out of the page afterwards and remembers that it played.
 */
export default function Intro() {
  const pathname = usePathname();
  const [startedOnHome] = useState(pathname === "/");
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!startedOnHome) return;
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem("ssc-intro", "1");
      } catch {
        /* the curtain just plays again next visit */
      }
      setGone(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [startedOnHome]);

  if (!startedOnHome || gone) return null;
  return (
    <div className="intro pointer-events-none" aria-hidden="true">
      <div className="intro-mark">
        {/* On the blue curtain the logo sits on a white tile, so it keeps its own colours. */}
        <LogoMark className="size-24" tile px={96} />
      </div>
    </div>
  );
}
