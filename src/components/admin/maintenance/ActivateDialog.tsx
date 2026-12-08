"use client";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { Modal } from "@/components/ui/Modal";
import { dhaka } from "@/lib/format";
import type { MaintenanceWrite } from "@/lib/validators";

/**
 * The last question before the public site closes. It says plainly what will happen, shows what visitors will read, and
 * offers the preview, so closing the site is never a slip of the finger.
 */
export default function ActivateDialog({
  open,
  value,
  busy,
  onCancel,
  onConfirm,
  onPreview,
}: {
  open: boolean;
  value: MaintenanceWrite | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onPreview: () => void;
}) {
  return (
    <Modal
      open={open && !!value}
      onClose={busy ? () => undefined : onCancel}
      dismissible={!busy}
      title="রক্ষণাবেক্ষণ মোড চালু করবেন?"
      footer={
        <>
          <Button variant="ghost" icon={Eye} onClick={onPreview} disabled={busy}>
            প্রিভিউ দেখুন
          </Button>
          {/* the safe choice has the focus, so a stray Enter key cannot close the site */}
          <Button variant="outline" onClick={onCancel} disabled={busy} data-autofocus>
            বাতিল
          </Button>
          <Button variant="danger" loading={busy} onClick={onConfirm}>
            সাইট বন্ধ করুন
          </Button>
        </>
      }
    >
      {value && (
        <div className="grid gap-3">
          <Callout tone="warn" title="দর্শকরা সাময়িকভাবে সাইট দেখতে পাবেন না">
            চালু করার সঙ্গে সঙ্গে সব পাবলিক পাতার বদলে রক্ষণাবেক্ষণের পর্দা দেখা যাবে। অ্যাডমিন প্যানেল আর লগইন পাতা আগের মতোই খোলা থাকবে, আর আপনি যেকোনো সময় সাইট আবার খুলে দিতে পারবেন।
          </Callout>
          <dl className="grid gap-2 rounded-2xl border border-line px-4 py-3 text-[0.95rem]">
            <div>
              <dt className="text-sm text-muted">শিরোনাম</dt>
              <dd className="font-bold">{value.title}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">কারণ</dt>
              <dd>{value.reason}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">খোলার আনুমানিক সময়</dt>
              <dd>{value.estimatedResumeAt ? dhaka(value.estimatedResumeAt, true) : "দেওয়া হয়নি"}</dd>
            </div>
          </dl>
          <p className="text-sm text-muted">আনুমানিক সময় পেরিয়ে গেলেও সাইট নিজে থেকে খুলবে না: শুধু একজন অ্যাডমিনই সাইট খুলে দিতে পারেন।</p>
        </div>
      )}
    </Modal>
  );
}
