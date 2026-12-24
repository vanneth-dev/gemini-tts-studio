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
    badgeClass:
      "bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)] border-[var(--studio-warning-border)]",
    defaultRequireTyped: false,
  },
  local_video: {
    badge: "Local Studio Video / File",
    badgeClass:
      "bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)] border-[var(--studio-warning-border)]",
    defaultRequireTyped: true,
  },
  social_post: {
    badge: "Live Social Platform Post (Permanent)",
    badgeClass:
      "bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] border-[var(--studio-danger-border)]",
    defaultRequireTyped: true,
  },
  account: {
    badge: "Connected Account / Group",
    badgeClass:
      "bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] border-[var(--studio-danger-border)]",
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

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, submitting, onClose]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safe-delete-title"
    >
      <div className="w-full max-w-md bg-[var(--studio-surface)] border border-[var(--studio-border-strong)] rounded-[3px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between gap-2 bg-[var(--studio-surface-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            {step === 1 ? (
              <AlertTriangle className="h-4 w-4 text-[var(--studio-warning-ink)] shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-[var(--studio-danger-ink)] shrink-0" />
            )}
            <h2
              id="safe-delete-title"
              className="text-xs font-semibold text-[var(--studio-ink)] truncate"
            >
              {step === 1
                ? "Step 1 of 2 · Review Deletion"
                : "Step 2 of 2 · Final Permanent Approval"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
            className="h-7 w-7 flex items-center justify-center rounded-[3px] text-[var(--studio-muted)] hover:bg-[var(--studio-border)] hover:text-[var(--studio-ink)] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-[2px] border ${meta.badgeClass}`}
            >
              {meta.badge}
            </span>
            {target.platformLabel && (
              <span className="text-xs font-mono px-2 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-secondary)]">
                {target.platformLabel}
              </span>
            )}
          </div>

          <div>
            <div className="font-semibold text-[var(--studio-ink)]">{target.title}</div>
            <div className="mt-1.5 p-2.5 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] font-mono text-xs text-[var(--studio-secondary)] break-words">
              {target.itemName}
            </div>
          </div>

          {step === 1 ? (
            <>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[var(--studio-danger-ink)]">
                  What will happen:
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--studio-secondary)]">
                  {target.consequences.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              </div>

              {target.safeNotes && target.safeNotes.length > 0 && (
                <div className="p-2.5 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-xs text-[var(--studio-success-ink)] space-y-0.5">
                  {target.safeNotes.map((note, idx) => (
                    <div key={idx}>{note}</div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="p-2.5 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)]">
                This action is permanent and will be recorded in the SQLite audit log (
                <code>studio/studio.db</code>).
              </div>

              <label className="flex items-start gap-2 text-xs text-[var(--studio-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5 rounded-[2px]"
                />
                <span>
                  I understand what is being deleted and confirm I want to proceed.
                </span>
              </label>

              {needsTyped && (
                <label className="block">
                  <span className="text-xs font-medium text-[var(--studio-secondary)]">
                    Type <code className="font-mono font-bold text-[var(--studio-danger-ink)]">DELETE</code> to unlock permanent deletion:
                  </span>
                  <input
                    type="text"
                    value={typedConfirm}
                    onChange={(e) => setTypedConfirm(e.target.value)}
                    placeholder="DELETE"
                    autoFocus
                    className="mt-1.5 w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-xs text-[var(--studio-ink)]"
                  />
                </label>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-2.5 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)]"
            >
              {error}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={step === 2 ? () => setStep(1) : onClose}
            disabled={submitting}
            className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-50"
          >
            {step === 2 ? "Back" : "Cancel"}
          </button>

          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="h-8 px-3.5 rounded-[3px] bg-[var(--studio-warning-ink)] hover:bg-[#78350F] text-white text-xs font-medium"
            >
              Continue to Final Approval
            </button>
          ) : (
            <button
              type="button"
              disabled={!canFinalConfirm || submitting}
              onClick={() => void handleFinalDelete()}
              className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-[3px] bg-[var(--studio-danger-ink)] hover:bg-[#7F1D1D] text-white text-xs font-medium disabled:opacity-40"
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
