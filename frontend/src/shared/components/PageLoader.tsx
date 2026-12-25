import React from "react";

export const TopLoadingBar: React.FC<{ active: boolean }> = ({ active }) => {
  if (!active) return null;
  return (
    <div
      aria-hidden="true"
      className="studio-progress-track absolute left-0 right-0 bottom-0 z-40 pointer-events-none"
    >
      <div className="studio-progress-bar" />
    </div>
  );
};

export const ShimmerBlock: React.FC<{ className?: string }> = ({
  className = "",
}) => <div aria-hidden="true" className={`studio-shimmer rounded-[2px] ${className}`} />;

export const LoadingStatusStrip: React.FC<{
  label: string;
  detail?: string;
}> = ({ label, detail }) => (
  <div
    role="status"
    aria-live="polite"
    className="px-4 py-2 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between gap-2"
  >
    <span className="inline-flex items-center gap-2 text-[11px] font-medium text-[var(--studio-indigo-ink)]">
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--studio-primary)] opacity-65" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--studio-primary)]" />
      </span>
      <span>{label}</span>
    </span>
    {detail && (
      <span className="text-[11px] text-[var(--studio-muted)] truncate">
        {detail}
      </span>
    )}
  </div>
);

export const KpiValueSkeleton: React.FC<{ className?: string }> = ({
  className = "mt-1.5 h-7 w-16",
}) => <ShimmerBlock className={className} />;

export const ListRowsSkeleton: React.FC<{
  rows?: number;
  label?: string;
  detail?: string;
  showThumb?: boolean;
}> = ({
  rows = 4,
  label = "Loading items...",
  detail,
  showThumb = true,
}) => (
  <div className="overflow-hidden">
    <LoadingStatusStrip label={label} detail={detail} />
    <div className="divide-y divide-[var(--studio-border)]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {showThumb && <ShimmerBlock className="h-9 w-9 shrink-0" />}
            <div className="flex-1 space-y-2 min-w-0">
              <ShimmerBlock
                className={`h-3.5 ${i % 2 === 0 ? "w-2/3" : "w-1/2"}`}
              />
              <div className="flex items-center gap-2">
                <ShimmerBlock className="h-2.5 w-20" />
                <ShimmerBlock className="h-2.5 w-24" />
              </div>
            </div>
          </div>
          <ShimmerBlock className="h-5 w-16 shrink-0" />
        </div>
      ))}
    </div>
  </div>
);

export const CardsGridSkeleton: React.FC<{
  count?: number;
  label?: string;
  columnsClass?: string;
}> = ({
  count = 4,
  label = "Loading channels...",
  columnsClass = "grid-cols-1 md:grid-cols-2",
}) => (
  <div className="space-y-3 md:col-span-2">
    <div className="studio-card overflow-hidden">
      <LoadingStatusStrip label={label} />
      <div className={`p-3 grid ${columnsClass} gap-3`}>
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className="rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-surface)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShimmerBlock className="h-5 w-16" />
                <ShimmerBlock className="h-4 w-20" />
              </div>
              <ShimmerBlock className="h-4 w-14" />
            </div>
            <div className="space-y-1.5">
              <ShimmerBlock className="h-4 w-1/2" />
              <ShimmerBlock className="h-3 w-3/4" />
            </div>
            <div className="pt-2.5 border-t border-[var(--studio-border)] flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <ShimmerBlock className="h-7 w-16" />
                <ShimmerBlock className="h-7 w-20" />
              </div>
              <ShimmerBlock className="h-7 w-7" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const CalendarGridSkeleton: React.FC<{ label?: string }> = ({
  label = "Syncing publishing calendar...",
}) => (
  <div className="studio-card overflow-hidden">
    <LoadingStatusStrip
      label={label}
      detail="Multi-platform queue, YouTube & Facebook (ICT)"
    />
    <div className="grid grid-cols-1 md:grid-cols-7 divide-y md:divide-y-0 md:divide-x divide-[var(--studio-border)]">
      {Array.from({ length: 7 }).map((_, colIdx) => (
        <div key={colIdx} className="min-h-[340px] flex flex-col bg-white">
          <div className="px-3 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
            <div className="space-y-1.5">
              <ShimmerBlock className="h-2.5 w-8" />
              <ShimmerBlock className="h-3.5 w-14" />
            </div>
            <ShimmerBlock className="h-5 w-6" />
          </div>
          <div className="p-2 space-y-2.5 flex-1">
            <div className="rounded-[3px] border border-[var(--studio-border)] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <ShimmerBlock className="h-3 w-14" />
                <ShimmerBlock className="h-2 w-2 rounded-full" />
              </div>
              {colIdx % 2 === 0 && <ShimmerBlock className="h-20 w-full" />}
              <ShimmerBlock className="h-3.5 w-5/6" />
              <ShimmerBlock className="h-4 w-2/3" />
            </div>
            {colIdx % 3 !== 1 && (
              <div className="rounded-[3px] border border-[var(--studio-border)] p-2.5 space-y-2">
                <ShimmerBlock className="h-3 w-12" />
                <ShimmerBlock className="h-3.5 w-3/4" />
                <ShimmerBlock className="h-4 w-1/2" />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  </div>
);

const COL_WIDTHS = ["w-3/4", "w-5/6", "w-1/2", "w-2/3", "w-3/5", "w-1/2", "w-2/3", "w-4/5"];

export const TableRowsSkeleton: React.FC<{
  cols: number;
  rows?: number;
}> = ({ cols, rows = 5 }) => (
  <>
    {Array.from({ length: rows }).map((_, rowIdx) => (
      <tr key={rowIdx}>
        {Array.from({ length: cols }).map((__, colIdx) => (
          <td key={colIdx} className="px-4 py-3">
            <ShimmerBlock
              className={`h-3.5 ${COL_WIDTHS[(rowIdx + colIdx) % COL_WIDTHS.length]}`}
            />
          </td>
        ))}
      </tr>
    ))}
  </>
);

export const AutomationPageSkeleton: React.FC = () => (
  <div className="space-y-5">
    <div className="studio-card overflow-hidden">
      <LoadingStatusStrip
        label="Loading autopilot & worker configuration..."
        detail="15s background scheduler & presets"
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--studio-border)]">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="p-4 space-y-2">
            <ShimmerBlock className="h-2.5 w-28" />
            <ShimmerBlock className="h-4 w-36" />
          </div>
        ))}
      </div>
    </div>

    <div className="studio-card overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[var(--studio-border)] flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <ShimmerBlock className="h-4 w-48" />
          <ShimmerBlock className="h-3 w-72" />
        </div>
        <ShimmerBlock className="h-8 w-32" />
      </div>
      <div className="p-4 space-y-4">
        <div className="flex flex-wrap gap-6 pb-3 border-b border-[var(--studio-border)]">
          <ShimmerBlock className="h-4 w-56" />
          <ShimmerBlock className="h-4 w-48" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <ShimmerBlock className="md:col-span-6 h-9" />
          <ShimmerBlock className="md:col-span-3 h-9" />
          <ShimmerBlock className="md:col-span-3 h-9" />
        </div>
      </div>
    </div>

    <div className="studio-card overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between">
        <ShimmerBlock className="h-4 w-44" />
        <ShimmerBlock className="h-3.5 w-28" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--studio-border)]">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="p-4 bg-white space-y-2.5">
            <ShimmerBlock className="h-3.5 w-28" />
            <ShimmerBlock className="h-3 w-20" />
            <ShimmerBlock className="h-3 w-5/6" />
            <ShimmerBlock className="h-3 w-24 mt-2" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const ResearchLoadingPanel: React.FC<{
  mode: "researching" | "saved" | "history";
}> = ({ mode }) => {
  if (mode === "history") {
    return (
      <div className="divide-y divide-[var(--studio-border)]">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="space-y-1.5 flex-1 min-w-0">
              <ShimmerBlock className={`h-3.5 ${i % 2 === 0 ? "w-4/5" : "w-3/5"}`} />
              <ShimmerBlock className="h-2.5 w-24" />
            </div>
            <ShimmerBlock className="h-6 w-14 shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="studio-card overflow-hidden">
      <LoadingStatusStrip
        label={
          mode === "researching"
            ? "Researching Cambodia topics with Gemini + Google Search..."
            : "Loading saved topic ideas..."
        }
        detail={
          mode === "researching"
            ? "Scoring relevance & peak ICT slots"
            : "From local studio.db"
        }
      />
      {mode === "researching" && (
        <div className="studio-progress-track">
          <div className="studio-progress-bar" />
        </div>
      )}
      <div className="divide-y divide-[var(--studio-border)]">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShimmerBlock className="h-5 w-20" />
                <ShimmerBlock className="h-5 w-14" />
                <ShimmerBlock className="h-4 w-24" />
              </div>
              <div className="flex items-center gap-1.5">
                <ShimmerBlock className="h-7 w-14" />
                <ShimmerBlock className="h-7 w-24" />
              </div>
            </div>
            <ShimmerBlock className="h-4 w-3/4" />
            <ShimmerBlock className="h-12 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
};
