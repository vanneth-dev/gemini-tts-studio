import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  thumbnailUrl?: string;
}

export interface SearchableSelectProps {
  label?: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  options,
  value,
  onChange,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  disabled = false,
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(() => {
    return options.find((opt) => opt.value === value) ?? null;
  }, [options, value]);

  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (query.length === 0) {
      return options;
    }
    return options.filter((opt) => {
      const inLabel = opt.label.toLowerCase().includes(query);
      const inDescription = (opt.description ?? "").toLowerCase().includes(query);
      return inLabel || inDescription;
    });
  }, [options, search]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setSearch("");
    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleMouseDown = (event: MouseEvent): void => {
      const target = event.target;
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleToggle = (): void => {
    if (disabled) {
      return;
    }
    setOpen((prev) => !prev);
  };

  const handleSelect = (nextValue: string): void => {
    onChange(nextValue);
    setOpen(false);
  };

  let triggerLabel = placeholder;
  let triggerTextClass = "text-[#9CA3AF]";
  if (selectedOption) {
    triggerLabel = selectedOption.label;
    triggerTextClass = "text-[#14171F]";
  }

  let triggerBorderClass = "border-[#D1D5DB] hover:border-[#9CA3AF]";
  if (open) {
    triggerBorderClass = "border-[#3B82F6] ring-1 ring-[#BFDBFE]";
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <span className="block text-xs font-medium text-[#374151] mb-1">
          {label}
        </span>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 min-h-[38px] text-sm rounded-[4px] border bg-white text-left transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${triggerBorderClass}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedOption?.thumbnailUrl && (
            <img
              src={selectedOption.thumbnailUrl}
              alt={selectedOption.label}
              className="h-7 w-5 object-cover rounded-[2px] bg-[#0F1115] border border-[#E5E7EB] shrink-0"
            />
          )}
          <span className={`truncate ${triggerTextClass}`}>{triggerLabel}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#6B7280] shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[200px] bg-white border border-[#D1D5DB] rounded-[4px] shadow-md overflow-hidden">
          <div className="p-2 border-b border-[#E5E7EB] bg-[#F9FAFB]">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2.5 top-2.5" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-[4px] border border-[#D1D5DB] bg-white text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>

          <div role="listbox" className="max-h-60 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-xs text-[#6B7280] text-center">
                No matching options.
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt.value)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-[#EFF6FF] text-[#1D4ED8]"
                        : "text-[#14171F] hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {opt.thumbnailUrl && (
                        <img
                          src={opt.thumbnailUrl}
                          alt={opt.label}
                          loading="lazy"
                          className="h-10 w-6 object-cover rounded-[3px] bg-[#0F1115] border border-[#E5E7EB] shrink-0"
                        />
                      )}
                      <span className="min-w-0">
                        <span className="block font-medium truncate">{opt.label}</span>
                        {opt.description && (
                          <span className="block text-[11px] text-[#6B7280] truncate mt-0.5">
                            {opt.description}
                          </span>
                        )}
                      </span>
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
