import { describe, expect, it } from "vitest";
import { MAINTENANCE_REASONS } from "@/lib/constants";
import { toLocalInput, validateMaintenance, type MaintenanceInput } from "@/lib/validators";

const NOW = Date.parse("2030-06-01T06:00:00Z"); // noon in Dhaka
const input = (over: Partial<MaintenanceInput> = {}): MaintenanceInput => ({
  enabled: true,
  reasonType: "upgrade",
  reason: "ওয়েবসাইট আপগ্রেড",
  title: "আমরা সাইটটি আরও সুন্দর করছি",
  message: "কিছুক্ষণের মধ্যেই ফিরে আসছি।",
  estimatedResumeAt: "",
  ...over,
});
const check = (over: Partial<MaintenanceInput> = {}, opts: { previousResumeAt?: string | null } = {}) => validateMaintenance(input(over), { now: NOW, ...opts });

describe("validateMaintenance", () => {
  it("accepts a complete form, with no reopening time", () => {
    const r = check();
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual({});
    expect(r.value).toMatchObject({ enabled: true, reasonType: "upgrade", title: "আমরা সাইটটি আরও সুন্দর করছি", estimatedResumeAt: null });
  });

  it("accepts every reason kind and refuses an unknown one", () => {
    for (const { value } of MAINTENANCE_REASONS) expect(check({ reasonType: value }).ok, value).toBe(true);
    expect(check({ reasonType: "everything" }).errors.reasonType).toBeTruthy();
  });

  it("cleans the texts and enforces the limits (title 3–100, reason 3–120, message up to 800)", () => {
    expect(check({ title: "  সাইট   বন্ধ  " }).value.title).toBe("সাইট বন্ধ");
    expect(check({ title: "ab" }).errors.title).toBeTruthy();
    expect(check({ title: "a".repeat(100) }).ok).toBe(true);
    expect(check({ title: "a".repeat(101) }).errors.title).toContain("১০০");
    expect(check({ reason: "" }).errors.reason).toBeTruthy();
    expect(check({ reason: "a".repeat(121) }).errors.reason).toContain("১২০");
    expect(check({ message: "" }).ok).toBe(true);
    expect(check({ message: "a".repeat(800) }).ok).toBe(true);
    expect(check({ message: "a".repeat(801) }).errors.message).toContain("৮০০");
  });

  it("keeps paragraph breaks in the message", () => {
    expect(check({ message: "প্রথম অনুচ্ছেদ\n\nদ্বিতীয় অনুচ্ছেদ" }).value.message).toBe("প্রথম অনুচ্ছেদ\n\nদ্বিতীয় অনুচ্ছেদ");
  });

  it("reads the reopening time as Bangladesh time and stores it as one exact instant (UTC)", () => {
    const r = check({ estimatedResumeAt: "2030-06-02T18:30" });
    expect(r.ok).toBe(true);
    expect(r.value.estimatedResumeAt?.toISOString()).toBe("2030-06-02T12:30:00.000Z");
    expect(toLocalInput(r.value.estimatedResumeAt)).toBe("2030-06-02T18:30");
  });

  it("refuses a new reopening time that is not a date, is in the past, or is more than a year away", () => {
    expect(check({ estimatedResumeAt: "tomorrow" }).errors.estimatedResumeAt).toBe("তারিখ ও সময় সঠিক নয়।");
    expect(check({ estimatedResumeAt: "2030-06-01T11:00" }).errors.estimatedResumeAt).toBe("খোলার সময় ভবিষ্যতের হতে হবে।");
    expect(check({ estimatedResumeAt: "2031-06-02T12:00" }).errors.estimatedResumeAt).toContain("এক বছর");
    expect(check({ estimatedResumeAt: "2030-06-01T12:01" }).ok).toBe(true);
  });

  it("lets a saved reopening time stay after it has passed, so rewording the message still saves", () => {
    const saved = "2030-06-01T04:00:00.000Z"; // 10:00 in Dhaka, two hours ago
    expect(check({ estimatedResumeAt: "2030-06-01T10:00" }).ok).toBe(false);
    expect(check({ estimatedResumeAt: "2030-06-01T10:00" }, { previousResumeAt: saved }).ok).toBe(true);
    // but a different past time is still refused
    expect(check({ estimatedResumeAt: "2030-06-01T09:00" }, { previousResumeAt: saved }).ok).toBe(false);
  });

  it("passes the switch through as a real boolean", () => {
    expect(check({ enabled: false }).value.enabled).toBe(false);
    expect(validateMaintenance({ ...input(), enabled: "yes" as unknown as boolean }, { now: NOW }).value.enabled).toBe(false);
  });
});
