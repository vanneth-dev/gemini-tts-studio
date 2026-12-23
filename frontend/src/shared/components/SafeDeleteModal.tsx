import React, { useEffect, useState } from "react";
import { AlertTriangle, ShieldAlert, Trash2, X } from "lucide-react";

export type DeleteScope =
  | "scheduled_post"
  | "local_video"
  | "social_post"
  | "account";

export interface SafeDeleteTarget {
  scope: DeleteScope;
  title: string;
  itemName: string;
  platformLabel?: string;
  consequences: string[];
  safeNotes?: string[];
  requireTypedDelete?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface SafeDeleteModalProps {
  target: SafeDeleteTarget | null;
  onClose: () => void;
}

const SCOPE_META: Record<
  DeleteScope,
  { badge: string; badgeClass: string; defaultRequireTyped: boolean }
> = {
  scheduled_post: {
    badge: "Scheduled Post (Not Yet Published)",
    badgeClass: "bg-[#FEFCE8] text-[#A16207] border-[#FEF08A]",
    defaultRequireTyped: false,
  },
  local_video: {
    badge: "Local Studio Video / File",
    badgeClass: "bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]",
    defaultRequireTyped: true,
  },
  social_post: {
    badge: "Live Social Platform Post (Permanent)",
    badgeClass: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    defaultRequireTyped: true,
  },
  account: {
    badge: "Connected Account / Group",
    badgeClass: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    defaultRequireTyped: false,
  },
};

export const SafeDeleteModal: React.FC<SafeDeleteModalProps> = ({
  target,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [acknowledged, setAcknowledged] = useState(false);
  const [typedConfirm, setTypedConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStep(1);
    setAcknowledged(false);
    setTypedConfirm("");
    setSubmitting(false);
    setError(null);
  }, [target]);

  if (!target) return null;

  const meta = SCOPE_META[target.scope];
  const needsTyped = target.requireTypedDelete ?? meta.defaultRequireTyped;
  const canFinalConfirm =
    acknowledged && (!needsTyped || typedConfirm.trim().toUpperCase() === "DELETE");

  const handleFinalDelete = async () => {
    if (!canFinalConfirm || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await target.onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-[4px] shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2 bg-[#F9FAFB]">
          <div className="flex items-center gap-2 min-w-0">
            {step === 1 ? (
              <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-[#DC2626] shrink-0" />
            )}
            <h2 className="text-xs font-semibold text-[#14171F] truncate">
              {step === 1
                ? `Step 1 of 2 · Review Deletion`
                : `Step 2 of 2 · Final Permanent Approval`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="text-[#6B7280] hover:text-[#14171F] p-0.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-[3px] border ${meta.badgeClass}`}
            >
              {meta.badge}
            </span>
            {target.platformLabel && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-[3px] bg-[#F3F4F6] text-[#374151]">
                {target.platformLabel}
              </span>
            )}
          </div>

          <div>
            <div className="font-semibold text-[#14171F]">{target.title}</div>
            <div className="mt-1 p-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] font-mono text-[11px] text-[#374151] break-words">
              {target.itemName}
            </div>
          </div>

          {step === 1 ? (
            <>
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-[#991B1B]">
                  What will happen:
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#374151]">
                  {target.consequences.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              </div>

              {target.safeNotes && target.safeNotes.length > 0 && (
                <div className="p-2 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] text-[#166534] space-y-0.5">
                  {target.safeNotes.map((note, idx) => (
                    <div key={idx}>✓ {note}</div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-[11px] text-[#991B1B]">
                This action is permanent and will be recorded in the SQLite audit log (<code>studio/studio.db</code>).
              </div>

              <label className="flex items-start gap-2 text-xs text-[#14171F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I understand what is being deleted and confirm I want to proceed.
                </span>
              </label>

              {needsTyped && (
                <label className="block">
                  <span className="text-[11px] font-medium text-[#374151]">
                    Type <code className="font-mono font-bold text-[#DC2626]">DELETE</code> to unlock permanent deletion:
                  </span>
                  <input
                    type="text"
                    value={typedConfirm}
                    onChange={(e) => setTypedConfirm(e.target.value)}
                    placeholder="DELETE"
                    autoFocus
                    className="mt-1 w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] font-mono text-xs focus:outline-none focus:border-[#DC2626]"
                  />
                </label>
              )}
            </div>
          )}

          {error && (
            <div className="p-2 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-[11px] text-[#991B1B]">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={step === 2 ? () => setStep(1) : onClose}
            disabled={submitting}
            className="px-3 py-1.5 rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-xs font-medium text-[#374151]"
          >
            {step === 2 ? "Back" : "Cancel"}
          </button>

          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-3.5 py-1.5 rounded-[4px] bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-semibold"
            >
              Continue to Final Approval →
            </button>
          ) : (
            <button
              type="button"
              disabled={!canFinalConfirm || submitting}
              onClick={() => void handleFinalDelete()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {submitting ? "Deleting..." : "Confirm Permanent Delete"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
