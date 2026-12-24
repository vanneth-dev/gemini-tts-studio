import React, { useMemo, useState } from "react";
import { Brain, Plus, Trash2, XCircle } from "lucide-react";
import {
  extractErrorMessage,
  type LearnedRule,
  type StudioMemory,
} from "../../../shared/types/studio";
import {
  SearchableSelect,
  type SelectOption,
} from "../../../shared/components/SearchableSelect";
import {
  SafeDeleteModal,
  type SafeDeleteTarget,
} from "../../../shared/components/SafeDeleteModal";
import {
  deleteMemoryRule,
  setAutoApply,
  upsertMemoryRule,
} from "../services/memoryService";

const CATEGORY_OPTIONS: SelectOption[] = [
  { value: "style", label: "style" },
  { value: "pacing", label: "pacing" },
  { value: "pronunciation", label: "pronunciation" },
  { value: "visual", label: "visual" },
];

const CATEGORY_BADGES: Record<string, string> = {
  style: "bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]",
  pacing: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  pronunciation: "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]",
  visual: "bg-[#FDF4FF] text-[#A21CAF] border-[#F5D0FE]",
};

interface MemoryPageProps {
  memory: StudioMemory | null;
  onMemoryChanged: () => Promise<void>;
}

export const MemoryPage: React.FC<MemoryPageProps> = ({
  memory,
  onMemoryChanged,
}) => {
  const [category, setCategory] = useState("style");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [ruleText, setRuleText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(null);

  const rules = memory?.learnedRules ?? [];

  const filteredRules = useMemo(() => {
    if (filterCategory === "all") return rules;
    return rules.filter((r) => r.category === filterCategory);
  }, [rules, filterCategory]);

  const enabledCount = useMemo(
    () => rules.filter((r) => r.enabled).length,
    [rules],
  );

  const handleToggleAuto = async () => {
    try {
      await setAutoApply(!(memory?.autoApply ?? true));
      await onMemoryChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAddRule = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ruleText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await upsertMemoryRule({
        category,
        rule: ruleText.trim(),
        enabled: true,
      });
      setRuleText("");
      await onMemoryChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRule = async (item: LearnedRule) => {
    try {
      await upsertMemoryRule({
        id: item.id,
        category: item.category,
        rule: item.rule,
        enabled: !item.enabled,
      });
      await onMemoryChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const requestDeleteRule = (item: LearnedRule) => {
    setDeleteTarget({
      scope: "account",
      title: "Delete this memory rule?",
      itemName: `[${item.category}] ${item.rule}`,
      consequences: [
        "Removes this standing preference from your local studio memory.",
      ],
      safeNotes: [
        "Existing rendered videos and audio files are not affected.",
      ],
      onConfirm: async () => {
        await deleteMemoryRule(item.id);
        await onMemoryChanged();
      },
    });
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-[3px] bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-center shrink-0 mt-0.5">
            <Brain className="h-4.5 w-4.5 text-[#EA580C]" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
              Studio Memory Rules
            </h1>
            <p className="text-[13px] text-[var(--studio-muted)] mt-0.5">
              Persistent voice, pacing, pronunciation, and visual rules applied automatically across runs.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleToggleAuto()}
          className={`h-8 inline-flex items-center gap-2 px-3 text-xs font-medium rounded-[3px] border transition-colors self-start sm:self-auto ${
            memory?.autoApply
              ? "bg-[var(--studio-success-bg)] border-[var(--studio-success-border)] text-[var(--studio-success-ink)]"
              : "bg-white border-[var(--studio-border-strong)] text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              memory?.autoApply ? "bg-[#10B981]" : "bg-[#94A3B8]"
            }`}
          />
          Auto-Apply: {memory?.autoApply ? "ON" : "OFF"}
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)] flex items-center gap-2"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleAddRule}
        className="studio-card p-3.5 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
      >
        <SearchableSelect
          options={CATEGORY_OPTIONS}
          value={category}
          onChange={setCategory}
          searchPlaceholder="Search category..."
          className="sm:w-44"
        />
        <input
          type="text"
          value={ruleText}
          onChange={(e) => setRuleText(e.target.value)}
          placeholder="Add a standing studio rule (e.g. Always keep Khmer hooks under 3 seconds)..."
          className="flex-1 h-8 px-3 text-xs rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
        />
        <button
          type="submit"
          disabled={busy || !ruleText.trim()}
          className="h-8 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-medium rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white disabled:opacity-50 transition-colors shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Rule
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter rules by category"
          className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-[3px] bg-white border border-[var(--studio-border)]"
        >
          <button
            role="tab"
            type="button"
            aria-selected={filterCategory === "all"}
            onClick={() => setFilterCategory("all")}
            className={`h-7 px-2.5 rounded-[2px] text-xs font-medium transition-colors tabular-nums ${
              filterCategory === "all"
                ? "bg-[var(--studio-primary)] text-white"
                : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
            }`}
          >
            All ({rules.length})
          </button>
          {CATEGORY_OPTIONS.map((opt) => {
            const count = rules.filter((r) => r.category === opt.value).length;
            return (
              <button
                key={opt.value}
                role="tab"
                type="button"
                aria-selected={filterCategory === opt.value}
                onClick={() => setFilterCategory(opt.value)}
                className={`h-7 px-2.5 rounded-[2px] text-xs font-medium capitalize transition-colors tabular-nums ${
                  filterCategory === opt.value
                    ? "bg-[var(--studio-primary)] text-white"
                    : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                }`}
              >
                {opt.label} ({count})
              </button>
            );
          })}
        </div>

        <span className="text-xs text-[var(--studio-muted)] tabular-nums">
          {enabledCount} active of {rules.length} rules
        </span>
      </div>

      <div className="studio-card divide-y divide-[var(--studio-border)] overflow-hidden">
        {filteredRules.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm font-medium text-[var(--studio-ink)]">
              {rules.length === 0 ? "No learned rules yet" : "No rules in this category"}
            </p>
            <p className="mt-1 text-xs text-[var(--studio-muted)]">
              Add a rule above to guide future Khmer scripts, voiceovers, and visual pacing.
            </p>
          </div>
        ) : (
          filteredRules.map((item) => {
            const badgeCls =
              CATEGORY_BADGES[item.category] ??
              "bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] border-[var(--studio-border)]";
            return (
              <div
                key={item.id}
                className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-[var(--studio-surface-subtle)] transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        item.enabled ? "bg-[#10B981]" : "bg-[#CBD5E1]"
                      }`}
                    />
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-[2px] border ${badgeCls}`}
                    >
                      {item.category}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
                      {item.createdAt}
                    </span>
                  </div>
                  <p
                    className={`text-[13px] leading-relaxed pl-4 ${
                      item.enabled
                        ? "text-[var(--studio-ink)]"
                        : "text-[var(--studio-muted)] line-through"
                    }`}
                  >
                    {item.rule}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleRule(item)}
                    className="h-7 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] transition-colors"
                  >
                    {item.enabled ? "Disable" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestDeleteRule(item)}
                    title="Delete rule"
                    className="p-1.5 rounded-[3px] border border-[var(--studio-border)] bg-white text-[var(--studio-muted)] hover:bg-[var(--studio-danger-bg)] hover:text-[var(--studio-danger-ink)] hover:border-[var(--studio-danger-border)] transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <SafeDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
