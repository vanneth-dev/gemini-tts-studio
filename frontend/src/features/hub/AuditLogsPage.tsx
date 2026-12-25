import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  User,
  X,
  XCircle,
} from "lucide-react";
import { extractErrorMessage } from "../../shared/types/studio";
import {
  KpiValueSkeleton,
  ShimmerBlock,
  TableRowsSkeleton,
} from "../../shared/components/PageLoader";
import {
  clearActivityLogs,
  getActivitySummary,
  listActivityLogs,
  searchAuditLogs,
  type ActivityLogEntry,
  type AuditLogEntry,
  type FeatureUsageStat,
} from "./api";

type LogsTab = "usage" | "activity" | "publish";

const TABS: ReadonlyArray<{
  id: LogsTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "usage", label: "Feature Usage & AI Brief", icon: Sparkles },
  { id: "activity", label: "Activity Stream", icon: Activity },
  { id: "publish", label: "Publish Audit", icon: Database },
];

function getRecommendationMeta(rec: string): { label: string; cls: string } {
  switch (rec) {
    case "improve_high_usage":
      return {
        label: "High Usage · Improve",
        cls: "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border-[#BFDBFE]",
      };
    case "fix_errors":
      return {
        label: "Fix Errors First",
        cls: "bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] border-[var(--studio-danger-border)]",
      };
    case "keep":
      return {
        label: "Active · Keep",
        cls: "bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)] border-[var(--studio-success-border)]",
      };
    case "low_usage":
      return {
        label: "Low Usage · Review",
        cls: "bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)] border-[var(--studio-warning-border)]",
      };
    case "unused_delete_candidate":
      return {
        label: "0 Usage · Prune",
        cls: "bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] border-[var(--studio-border-strong)]",
      };
    default:
      return {
        label: rec,
        cls: "bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] border-[var(--studio-border-strong)]",
      };
  }
}

function TableSkeleton({ cols, rows = 5 }: { cols: number; rows?: number }) {
  return <TableRowsSkeleton cols={cols} rows={rows} />;
}

export const AuditLogsPage: React.FC = () => {
  const [tab, setTab] = useState<LogsTab>("usage");
  const [dbPath, setDbPath] = useState<string>("studio/studio.db");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [days, setDays] = useState<number>(30);
  const [totalEvents, setTotalEvents] = useState(0);
  const [features, setFeatures] = useState<FeatureUsageStat[]>([]);
  const [agentBrief, setAgentBrief] = useState("");

  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);
  const [actQuery, setActQuery] = useState("");
  const [actFeature, setActFeature] = useState("all");
  const [actActor, setActActor] = useState("all");
  const [actEventType, setActEventType] = useState("all");

  const [publishLogs, setPublishLogs] = useState<AuditLogEntry[]>([]);
  const [pubQuery, setPubQuery] = useState("");
  const [pubPlatform, setPubPlatform] = useState("all");
  const [pubAction, setPubAction] = useState("all");
  const [pubStatus, setPubStatus] = useState("all");

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const cancelResetBtnRef = useRef<HTMLButtonElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (tab === "usage") {
        const res = await getActivitySummary(days);
        setFeatures(res.features);
        setTotalEvents(res.totalEvents);
        setAgentBrief(res.agentBrief);
        if (res.dbPath) setDbPath(res.dbPath);
      } else if (tab === "activity") {
        const res = await listActivityLogs({
          days,
          feature: actFeature,
          actor: actActor,
          eventType: actEventType,
          q: actQuery.trim() || undefined,
          limit: 200,
        });
        setActivityLogs(res.logs);
        if (res.dbPath) setDbPath(res.dbPath);
      } else {
        const res = await searchAuditLogs({
          q: pubQuery.trim() || undefined,
          platform: pubPlatform,
          action: pubAction,
          status: pubStatus,
          limit: 200,
        });
        setPublishLogs(res.logs);
        if (res.dbPath) setDbPath(res.dbPath);
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    tab,
    days,
    actFeature,
    actActor,
    actEventType,
    actQuery,
    pubQuery,
    pubPlatform,
    pubAction,
    pubStatus,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!confirmResetOpen) return;
    cancelResetBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmResetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmResetOpen]);

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const nextIdx =
      e.key === "ArrowRight"
        ? (idx + 1) % TABS.length
        : (idx - 1 + TABS.length) % TABS.length;
    setTab(TABS[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  const handleCopyBrief = async () => {
    if (!agentBrief) return;
    try {
      await navigator.clipboard.writeText(agentBrief);
      setCopiedBrief(true);
      setStatusMessage("AI Agent usage brief copied to clipboard.");
      window.setTimeout(() => {
        setCopiedBrief(false);
        setStatusMessage("");
      }, 2500);
    } catch {
      setErrorMsg("Clipboard copy was blocked. Select and copy from the brief panel below.");
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      await clearActivityLogs();
      setConfirmResetOpen(false);
      setStatusMessage("Activity statistics have been reset.");
      await load();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  const resetActivityFilters = () => {
    setActQuery("");
    setActFeature("all");
    setActActor("all");
    setActEventType("all");
  };

  const resetPublishFilters = () => {
    setPubQuery("");
    setPubPlatform("all");
    setPubAction("all");
    setPubStatus("all");
  };

  const hasActiveActivityFilters =
    actQuery.trim() !== "" ||
    actFeature !== "all" ||
    actActor !== "all" ||
    actEventType !== "all";

  const hasActivePublishFilters =
    pubQuery.trim() !== "" ||
    pubPlatform !== "all" ||
    pubAction !== "all" ||
    pubStatus !== "all";

  const unusedCount = features.filter(
    (f) => f.recommendation === "unused_delete_candidate" || f.recommendation === "low_usage",
  ).length;
  const highUsageCount = features.filter(
    (f) => f.recommendation === "improve_high_usage",
  ).length;
  const errorHotspots = features.filter((f) => f.recommendation === "fix_errors").length;

  return (
    <div className="space-y-5">
      <div className="sr-only" role="status" aria-live="polite">
        {statusMessage}
      </div>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-[3px] bg-[#F1F5F9] border border-[#CBD5E1] flex items-center justify-center shrink-0 mt-0.5">
            <Activity className="h-4.5 w-4.5 text-[#475569]" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
                Logs &amp; Activity Intelligence
              </h1>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-[2px] bg-[var(--studio-surface)] border border-[var(--studio-border)] text-[11px] font-mono text-[var(--studio-muted)]">
                {dbPath}
              </span>
            </div>
            <p className="text-[13px] text-[var(--studio-muted)] max-w-2xl">
              Track feature adoption across browser sessions and AI agents to decide what to keep, improve, or retire.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab !== "publish" && (
            <div className="flex items-center gap-1.5">
              <label htmlFor="activity-window" className="sr-only">
                Time window
              </label>
              <select
                id="activity-window"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-[var(--studio-surface)] text-xs font-medium text-[var(--studio-ink)] transition-colors"
              >
                <option value={7}>Last 7 days</option>
                <option value={14}>Last 14 days</option>
                <option value={30}>Last 30 days</option>
                <option value={0}>All time</option>
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {tab === "usage" && (
            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              disabled={!agentBrief}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {copiedBrief ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                  Copied Brief
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy AI Agent Brief
                </>
              )}
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--studio-border)] pb-3">
        <div
          role="tablist"
          aria-label="Log views"
          className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-[3px] bg-[var(--studio-surface)] border border-[var(--studio-border)]"
        >
          {TABS.map((t, idx) => {
            const Icon = t.icon;
            const selected = tab === t.id;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`tab-${t.id}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-[2px] text-xs font-medium transition-colors ${
                  selected
                    ? "bg-[var(--studio-primary)] text-white"
                    : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)] hover:text-[var(--studio-ink)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {tab !== "publish" && (
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="h-8 self-start sm:self-auto inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-surface)] hover:bg-[var(--studio-danger-bg)] hover:text-[var(--studio-danger-ink)] hover:border-[var(--studio-danger-border)] text-xs font-medium text-[var(--studio-muted)] transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset Activity Stats
          </button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)]"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-white border border-[var(--studio-danger-border)] text-[var(--studio-danger-ink)] hover:bg-[#FEE2E2] font-medium transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {tab === "usage" && (
        <section
          id="panel-usage"
          role="tabpanel"
          aria-labelledby="tab-usage"
          className="space-y-5"
        >
          <div className="studio-card grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--studio-border)] overflow-hidden">
            <article className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                Total Tracked Events
              </p>
              {loading ? (
                <KpiValueSkeleton className="mt-1.5 h-7 w-16" />
              ) : (
                <p className="mt-1 text-2xl font-semibold tracking-tight text-[var(--studio-ink)] tabular-nums">
                  {totalEvents.toLocaleString()}
                </p>
              )}
              <p className="mt-0.5 text-xs text-[var(--studio-muted)]">
                Browser visits &amp; API requests
              </p>
            </article>

            <article className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                High Usage · Improve
              </p>
              {loading ? (
                <KpiValueSkeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-semibold tracking-tight text-[var(--studio-accent)] tabular-nums">
                  {highUsageCount}
                </p>
              )}
              <p className="mt-0.5 text-xs text-[var(--studio-muted)]">
                Core workflows to invest in
              </p>
            </article>

            <article className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                Low / Zero Usage · Prune
              </p>
              {loading ? (
                <KpiValueSkeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-semibold tracking-tight text-[var(--studio-warning-ink)] tabular-nums">
                  {unusedCount}
                </p>
              )}
              <p className="mt-0.5 text-xs text-[var(--studio-muted)]">
                Candidates to simplify or remove
              </p>
            </article>

            <article className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                Error Hotspots
              </p>
              {loading ? (
                <KpiValueSkeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-semibold tracking-tight text-[var(--studio-danger-ink)] tabular-nums">
                  {errorHotspots}
                </p>
              )}
              <p className="mt-0.5 text-xs text-[var(--studio-muted)]">
                Features with 25%+ error rate
              </p>
            </article>
          </div>

          <div className="studio-card overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
                Feature Adoption Matrix
              </h2>
              <span className="text-xs text-[var(--studio-muted)] tabular-nums">
                {features.length} tracked modules
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-[13px]">
                <thead className="bg-[var(--studio-surface-subtle)] border-b border-[var(--studio-border)] text-[11px] uppercase tracking-wider font-medium text-[var(--studio-muted)]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">Feature</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Total</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Pages</th>
                    <th scope="col" className="px-4 py-2.5 text-right">APIs</th>
                    <th scope="col" className="px-4 py-2.5 text-right">You / AI</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Errors</th>
                    <th scope="col" className="px-4 py-2.5">Decision</th>
                    <th scope="col" className="px-4 py-2.5">Rationale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--studio-border)]">
                  {loading ? (
                    <TableSkeleton cols={8} rows={6} />
                  ) : (
                    features.map((f) => {
                      const badge = getRecommendationMeta(f.recommendation);
                      return (
                        <tr
                          key={f.feature}
                          className="hover:bg-[var(--studio-surface-subtle)] transition-colors"
                        >
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-[var(--studio-ink)]">
                              {f.label}
                            </div>
                            <div className="mt-0.5 text-xs font-mono text-[var(--studio-muted)]">
                              {f.route || f.feature}
                              {f.lastUsedAt && (
                                <span className="ml-2 font-sans">
                                  · Last used {new Date(f.lastUsedAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-[var(--studio-ink)] tabular-nums">
                            {f.totalEvents}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-[var(--studio-secondary)] tabular-nums">
                            {f.pageViews}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-[var(--studio-secondary)] tabular-nums">
                            {f.apiCalls}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-[var(--studio-secondary)] tabular-nums">
                            {f.userEvents} / {f.agentEvents}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {f.errorCount > 0 ? (
                              <span className="inline-flex items-center justify-end gap-1 text-[var(--studio-danger-ink)] font-semibold">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                {f.errorCount}
                              </span>
                            ) : (
                              <span className="text-[var(--studio-muted)]">0</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-[2px] border text-[11px] font-medium ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[var(--studio-secondary)] max-w-[280px]">
                            {f.reason}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <section className="studio-card overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
                  AI Agent Decision Brief
                </h2>
                <p className="text-xs text-[var(--studio-muted)] mt-0.5">
                  Copy into any coding agent or fetch directly from{" "}
                  <code className="px-1.5 py-0.5 rounded-[2px] bg-white border border-[var(--studio-border)] font-mono text-[11px] text-[var(--studio-ink)]">
                    GET /api/activity/summary?days={days}
                  </code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyBrief()}
                disabled={!agentBrief}
                className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-50 transition-colors"
              >
                {copiedBrief ? (
                  <Check className="h-3.5 w-3.5 text-[var(--studio-success-ink)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedBrief ? "Copied" : "Copy Markdown"}
              </button>
            </div>
            {loading ? (
              <div className="p-4 space-y-2.5 bg-[var(--studio-surface)]">
                <ShimmerBlock className="h-3.5 w-2/3" />
                <ShimmerBlock className="h-3.5 w-5/6" />
                <ShimmerBlock className="h-3.5 w-1/2" />
                <ShimmerBlock className="h-3.5 w-3/4" />
              </div>
            ) : (
              <pre className="p-4 bg-[var(--studio-surface)] text-[var(--studio-secondary)] text-xs font-mono leading-relaxed overflow-x-auto max-h-72 whitespace-pre-wrap">
                {agentBrief}
              </pre>
            )}
          </section>
        </section>
      )}

      {tab === "activity" && (
        <section
          id="panel-activity"
          role="tabpanel"
          aria-labelledby="tab-activity"
          className="space-y-4"
        >
          <div className="studio-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="act-search" className="block text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] mb-1">
                Search Events
              </label>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="act-search"
                  type="search"
                  value={actQuery}
                  onChange={(e) => setActQuery(e.target.value)}
                  placeholder="Action, endpoint, or route..."
                  className="w-full h-8 pl-8 pr-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="act-feature" className="block text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] mb-1">
                Feature
              </label>
              <select
                id="act-feature"
                value={actFeature}
                onChange={(e) => setActFeature(e.target.value)}
                className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              >
                <option value="all">All Features</option>
                <option value="overview">MMO Hub (Overview)</option>
                <option value="video">Create Video</option>
                <option value="publish">Publish &amp; Queue</option>
                <option value="calendar">Calendar</option>
                <option value="automation">Autopilot</option>
                <option value="research">AI Research</option>
                <option value="accounts">Channels</option>
                <option value="projects">Library</option>
                <option value="voice">Voice TTS</option>
                <option value="analytics">Analytics</option>
                <option value="memory">Memory Rules</option>
                <option value="logs">Logs &amp; Activity</option>
              </select>
            </div>

            <div>
              <label htmlFor="act-actor" className="block text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] mb-1">
                Actor
              </label>
              <select
                id="act-actor"
                value={actActor}
                onChange={(e) => setActActor(e.target.value)}
                className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              >
                <option value="all">All Actors</option>
                <option value="user">You (Browser)</option>
                <option value="ai_agent">AI Agent / CLI</option>
              </select>
            </div>

            <div>
              <label htmlFor="act-type" className="block text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] mb-1">
                Event Type
              </label>
              <select
                id="act-type"
                value={actEventType}
                onChange={(e) => setActEventType(e.target.value)}
                className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              >
                <option value="all">All Types</option>
                <option value="page_view">Page Views</option>
                <option value="api_call">API Calls</option>
                <option value="ui_action">UI Actions</option>
              </select>
            </div>
          </div>

          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-[13px]">
                <thead className="bg-[var(--studio-surface-subtle)] border-b border-[var(--studio-border)] text-[11px] uppercase tracking-wider font-medium text-[var(--studio-muted)]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">Timestamp</th>
                    <th scope="col" className="px-4 py-2.5">Actor</th>
                    <th scope="col" className="px-4 py-2.5">Feature</th>
                    <th scope="col" className="px-4 py-2.5">Type</th>
                    <th scope="col" className="px-4 py-2.5">Action / Route</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Status &amp; Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--studio-border)]">
                  {loading ? (
                    <TableSkeleton cols={6} rows={6} />
                  ) : activityLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center">
                        <p className="text-sm font-medium text-[var(--studio-ink)]">
                          No activity events found
                        </p>
                        <p className="mt-1 text-xs text-[var(--studio-muted)]">
                          {hasActiveActivityFilters
                            ? "Try adjusting or clearing your active filters."
                            : "Navigate through the dashboard or run API calls to populate this stream."}
                        </p>
                        {hasActiveActivityFilters && (
                          <button
                            type="button"
                            onClick={resetActivityFilters}
                            className="mt-3 h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
                          >
                            Clear Filters
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    activityLogs.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-[var(--studio-surface-subtle)] transition-colors"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs text-[var(--studio-muted)] whitespace-nowrap tabular-nums">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {item.actor === "ai_agent" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[#E9D5FF] bg-[#FAF5FF] text-[#6B21A8] text-[11px] font-medium">
                              <Bot className="h-3 w-3" /> AI Agent
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[#BFDBFE] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] text-[11px] font-medium">
                              <User className="h-3 w-3" /> You
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-secondary)] text-[11px] font-medium">
                            {item.feature}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-[var(--studio-muted)] whitespace-nowrap">
                          {item.eventType}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-[var(--studio-ink)]">
                          {item.action}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs whitespace-nowrap tabular-nums">
                          <span
                            className={
                              item.statusCode >= 400
                                ? "text-[var(--studio-danger-ink)] font-semibold"
                                : "text-[var(--studio-success-ink)] font-medium"
                            }
                          >
                            {item.statusCode}
                          </span>
                          {item.durationMs > 0 && (
                            <span className="text-[var(--studio-muted)] ml-2">
                              {item.durationMs}ms
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {tab === "publish" && (
        <section
          id="panel-publish"
          role="tabpanel"
          aria-labelledby="tab-publish"
          className="space-y-4"
        >
          <div className="studio-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="pub-search" className="block text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] mb-1">
                Search Audit Records
              </label>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="pub-search"
                  type="search"
                  value={pubQuery}
                  onChange={(e) => setPubQuery(e.target.value)}
                  placeholder="Destination, project slug, remote ID, or error..."
                  className="w-full h-8 pl-8 pr-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pub-platform" className="block text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] mb-1">
                Platform
              </label>
              <select
                id="pub-platform"
                value={pubPlatform}
                onChange={(e) => setPubPlatform(e.target.value)}
                className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              >
                <option value="all">All Platforms</option>
                <option value="facebook">Facebook</option>
                <option value="youtube">YouTube</option>
                <option value="telegram">Telegram</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="multi">Multi-Platform</option>
                <option value="system">System / Groups</option>
              </select>
            </div>

            <div>
              <label htmlFor="pub-action" className="block text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] mb-1">
                Action
              </label>
              <select
                id="pub-action"
                value={pubAction}
                onChange={(e) => setPubAction(e.target.value)}
                className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              >
                <option value="all">All Actions</option>
                <option value="publish">Publish</option>
                <option value="schedule">Schedule</option>
                <option value="edit">Edit</option>
                <option value="delete">Delete</option>
                <option value="sync">API Sync</option>
                <option value="account">Account Changes</option>
                <option value="status_refresh">Status Refresh</option>
              </select>
            </div>

            <div>
              <label htmlFor="pub-status" className="block text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] mb-1">
                Status
              </label>
              <select
                id="pub-status"
                value={pubStatus}
                onChange={(e) => setPubStatus(e.target.value)}
                className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              >
                <option value="all">All Statuses</option>
                <option value="ok">Success</option>
                <option value="error">Errors Only</option>
              </select>
            </div>
          </div>

          <div className="studio-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-[13px]">
                <thead className="bg-[var(--studio-surface-subtle)] border-b border-[var(--studio-border)] text-[11px] uppercase tracking-wider font-medium text-[var(--studio-muted)]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">Timestamp</th>
                    <th scope="col" className="px-4 py-2.5">Status</th>
                    <th scope="col" className="px-4 py-2.5">Platform</th>
                    <th scope="col" className="px-4 py-2.5">Action</th>
                    <th scope="col" className="px-4 py-2.5">Destination / Project</th>
                    <th scope="col" className="px-4 py-2.5">Details &amp; Errors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--studio-border)]">
                  {loading ? (
                    <TableSkeleton cols={6} rows={6} />
                  ) : publishLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center">
                        <p className="text-sm font-medium text-[var(--studio-ink)]">
                          No publish audit records match this filter
                        </p>
                        {hasActivePublishFilters && (
                          <button
                            type="button"
                            onClick={resetPublishFilters}
                            className="mt-3 h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
                          >
                            Clear Filters
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    publishLogs.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-[var(--studio-surface-subtle)] align-top transition-colors"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs text-[var(--studio-muted)] whitespace-nowrap tabular-nums">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {item.status === "ok" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[var(--studio-success-border)] bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)] text-[11px] font-medium">
                              <CheckCircle2 className="h-3 w-3" /> ok
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[var(--studio-danger-border)] bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] text-[11px] font-medium">
                              <XCircle className="h-3 w-3" /> error
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-secondary)] text-[11px] font-medium uppercase">
                            {item.platform}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-[var(--studio-ink)] whitespace-nowrap">
                          {item.action}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-[var(--studio-ink)]">
                            {item.destinationName || item.projectSlug || "—"}
                          </div>
                          {item.remoteId && (
                            <div className="mt-0.5 font-mono text-xs text-[var(--studio-muted)]">
                              ID: {item.remoteId}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 max-w-[380px]">
                          {item.title && (
                            <div className="font-medium text-[var(--studio-ink)] truncate">
                              {item.title}
                            </div>
                          )}
                          {item.detail && (
                            <div className="text-xs text-[var(--studio-secondary)] break-words">
                              {item.detail}
                            </div>
                          )}
                          {item.errorMessage && (
                            <div className="mt-1 text-xs text-[var(--studio-danger-ink)] break-words">
                              Error: {item.errorMessage}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          aria-describedby="reset-dialog-desc"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md studio-card overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between">
              <h2 id="reset-dialog-title" className="text-sm font-semibold text-[var(--studio-ink)]">
                Reset activity statistics?
              </h2>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                aria-label="Close dialog"
                className="p-1 rounded-[2px] text-[var(--studio-muted)] hover:bg-[var(--studio-surface-subtle)] hover:text-[var(--studio-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p id="reset-dialog-desc" className="p-4 text-[13px] text-[var(--studio-secondary)]">
              This clears tracked page views and API usage counts from{" "}
              <code className="font-mono text-xs">{dbPath}</code>. Your publish audit logs and scheduled campaigns will not be affected.
            </p>
            <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-end gap-2">
              <button
                ref={cancelResetBtnRef}
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                disabled={resetting}
                className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReset()}
                disabled={resetting}
                className="h-8 px-3.5 rounded-[3px] bg-[var(--studio-danger-ink)] hover:bg-[#7F1D1D] text-white text-xs font-medium disabled:opacity-50"
              >
                {resetting ? "Resetting..." : "Reset Activity"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
