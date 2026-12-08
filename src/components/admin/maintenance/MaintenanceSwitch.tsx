"use client";
import { Loader2 } from "lucide-react";

/**
 * The ON/OFF switch of maintenance mode. It only reports a click: the parent decides what happens (a confirmation dialog
 * first), so the switch never changes anything by itself. It stays at the saved state until the save has really happened.
 */
export default function MaintenanceSwitch({ on, busy, disabled, label, onToggle }: { on: boolean; busy?: boolean; disabled?: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      onClick={onToggle}
      className={`group relative inline-flex h-10 w-[4.6rem] shrink-0 items-center rounded-full border p-1 transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
        on ? "border-warn bg-warn-soft" : "border-line bg-surface-2"
      }`}
    >
      <span
        aria-hidden
        className={`grid size-8 place-items-center rounded-full bg-surface shadow-md ring-1 ring-black/5 transition-transform duration-200 ease-out ${on ? "translate-x-[2.1rem]" : "translate-x-0"} ${
          on ? "text-warn" : "text-muted"
        }`}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <span className={`size-2.5 rounded-full ${on ? "bg-warn" : "bg-ok"}`} />}
      </span>
    </button>
  );
}
