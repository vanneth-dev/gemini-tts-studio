import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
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

interface MemoryPageProps {
  memory: StudioMemory | null;
  onMemoryChanged: () => Promise<void>;
}

export const MemoryPage: React.FC<MemoryPageProps> = ({
  memory,
  onMemoryChanged,
}) => {
  const [category, setCategory] = useState("style");
  const [ruleText, setRuleText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules = memory?.learnedRules ?? [];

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
    if (!ruleText.trim()) {
      return;
    }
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

  const handleDeleteRule = async (id: string) => {
    const confirmed = window.confirm("Delete this memory rule?");
    if (!confirmed) {
      return;
    }
    try {
      await deleteMemoryRule(id);
      await onMemoryChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Studio Memory Rules</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Persistent voice and production preferences applied automatically across runs.
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleAuto}
          className={`px-3 py-1.5 text-xs font-medium rounded-[4px] border ${
            memory?.autoApply
              ? "bg-[#F0FDF4] border-[#86EFAC] text-[#166534]"
              : "bg-white border-[#D1D5DB] text-[#374151]"
          }`}
        >
          Auto-Apply: {memory?.autoApply ? "ON" : "OFF"}
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      <form
        onSubmit={handleAddRule}
        className="bg-white border border-[#E5E7EB] rounded-[4px] p-3 flex flex-col sm:flex-row gap-2"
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
          placeholder="Add a standing studio rule..."
          className="flex-1 px-2.5 py-1.5 text-xs rounded-[4px] border border-[#D1D5DB] focus:outline-none focus:border-[#3B82F6]"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-[4px] bg-[#3B82F6] text-white hover:bg-[#2563EB] disabled:opacity-60"
        >
          <Plus className="h-3.5 w-3.5" /> Add Rule
        </button>
      </form>

      <div className="bg-white border border-[#E5E7EB] rounded-[4px] divide-y divide-[#F3F4F6]">
        {rules.length === 0 ? (
          <p className="text-xs text-[#6B7280] py-6 text-center">No learned rules yet.</p>
        ) : (
          rules.map((item) => (
            <div key={item.id} className="p-2.5 flex items-start justify-between gap-2.5">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-[3px] bg-[#F3F4F6] text-[#374151]">
                    {item.category}
                  </span>
                  <span className="text-[10px] text-[#9CA3AF]">{item.createdAt}</span>
                </div>
                <p
                  className={`text-xs ${
                    item.enabled ? "text-[#14171F]" : "text-[#9CA3AF] line-through"
                  }`}
                >
                  {item.rule}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleRule(item)}
                  className="px-2 py-1 text-xs rounded-[4px] border border-[#D1D5DB] hover:bg-[#F9FAFB]"
                >
                  {item.enabled ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteRule(item.id)}
                  className="p-1 rounded-[4px] border border-[#E5E7EB] text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
