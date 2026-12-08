"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import MaintenanceScreen from "@/components/maintenance/MaintenanceScreen";
import type { MaintenanceSettings } from "@/lib/types";

type Device = "phone" | "desktop";
type Theme = "light" | "dark";

/**
 * Shows the real visitor screen (the same component the public page renders) with the values currently in the form, before
 * anything is saved. The frame can be a phone or a wide window, in the light or the dark look.
 */
export default function MaintenancePreview({ open, onClose, settings }: { open: boolean; onClose: () => void; settings: MaintenanceSettings }) {
  const [device, setDevice] = useState<Device>("phone");
  const [theme, setTheme] = useState<Theme>("light");
  return (
    <Modal open={open} onClose={onClose} wide title="দর্শকরা যা দেখবেন">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs<Device> label="পর্দার মাপ" value={device} onChange={setDevice} items={[{ value: "phone", label: "মোবাইল" }, { value: "desktop", label: "ডেস্কটপ" }]} />
          <Tabs<Theme> label="থিম" value={theme} onChange={setTheme} items={[{ value: "light", label: "আলো" }, { value: "dark", label: "অন্ধকার" }]} />
        </div>
        <div className="grid justify-items-center rounded-2xl border border-line bg-surface-2 p-2 sm:p-3">
          <div className={`w-full overflow-hidden rounded-xl border border-line shadow-lg ${device === "phone" ? "max-w-[24rem]" : ""}`} style={{ height: "min(70vh, 40rem)" }}>
            <MaintenanceScreen settings={settings} now={Date.now()} preview theme={theme} />
          </div>
        </div>
        <p className="text-sm text-muted">এটি শুধু প্রিভিউ: সংরক্ষণ বা চালু না করা পর্যন্ত কিছুই বদলায় না।</p>
      </div>
    </Modal>
  );
}
