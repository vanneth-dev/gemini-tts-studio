import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  User,
  XCircle,
} from "lucide-react";
import { extractErrorMessage } from "../../shared/types/studio";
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

function recommendationBadge(rec: string): { label: string; cls: string } {
  switch (rec) {
    case "improve_high_usage":
      return {
        label: "High Usage · Improve",
        cls: "bg-blue-50 text-blue-700 border-blue-200",
      };
    case "fix_errors":
      return {
        label: "High Errors · Fix First",
        cls: "bg-red-50 text-red-700 border-red-200",
      };
    case "keep":
      return {
        label: "Active · Keep",
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "low_usage":
      return {
        label: "Low Usage · Review",
        cls: "bg-amber-50 text-amber-800 border-amber-200",
      };
    case "unused_delete_candidate":
      return {
        label: "0 Usage · Delete / Hide",
        cls: "bg-slate-100 text-slate-600 border-slate-200",
      };
    default:
      return {
        label: rec,
        cls: "bg-slate-100 text-slate-700 border-slate-200",
      };
  }
}

export const AuditLogsPage: React.FC = () => {
  const [tab, setTab] = useState<LogsTab>("usage");
  const [dbPath, setDbPath] = useState<string>("studio/studio.db");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);

  // Feature Usage Summary state
  const [days, setDays] = useState<number>(30);
  const [totalEvents, setTotalEvents] = useState(0);
  const [features, setFeatures] = useState<FeatureUsageStat[]>([]);
  const [agentBrief, setAgentBrief] = useState("");

  // Activity stream state
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);
  const [actQuery, setActQuery] = useState("");
  const [actFeature, setActFeature] = useState("all");
  const [actActor, setActActor] = useState("all");
  const [actEventType, setActEventType] = useState("all");

  // Publish audit logs state
  const [publishLogs, setPublishLogs] = useState<AuditLogEntry[]>([]);
  const [pubQuery, setPubQuery] = useState("");
  const [pubPlatform, setPubPlatform] = useState("all");
  const [pubAction, setPubAction] = useState("all");
  const [pubStatus, setPubStatus] = useState("all");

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

  const handleCopyBrief = async () => {
    if (!agentBrief) return;
    try {
      await navigator.clipboard.writeText(agentBrief);
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 2500);
    } catch {
      setErrorMsg("Clipboard copy failed. You can copy from the report box below.");
    }
  };

  const handleClearActivity = async () => {
    if (!window.confirm("Reset all tracked activity & feature usage stats?")) return;
    try {
      await clearActivityLogs();
      await load();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  const unusedCount = features.filter(
    (f) => f.recommendation === "unused_delete_candidate" || f.recommendation === "low_usage",
  ).length;
  const highUsageCount = features.filter(
    (f) => f.recommendation === "improve_high_usage",
  ).length;
  const errorHotspots = features.filter((f) => f.recommendation === "fix_errors").length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="studio-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-[#2563EB]" />
          <div>
            <h1 className="text-sm font-semibold text-[#14171F] leading-tight">
              Logs &amp; Activity Intelligence
              <span className="ml-1.5 text-xs font-normal text-[#525866]">
                · កំណត់ត្រាការប្រើប្រាស់សម្រាប់អ្នក &amp; AI Agents
              </span>
            </h1>
            <p className="text-[11px] text-[#6B7280] font-mono">
              Source: {dbPath} · Tracks pages, UI clicks, API calls &amp; publish audits
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab !== "publish" && (
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs font-medium text-[#374151]"
            >
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
              <option value={0}>All time</option>
            </select>
          )}

          {tab === "usage" && (
            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              disabled={!agentBrief}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#111827] hover:bg-[#1F2937] text-white text-xs font-medium disabled:opacity-50"
            >
              {copiedBrief ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied for AI Agent
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Report for AI Agent
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D8DCE6] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Reload
          </button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-1 gap-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("usage")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
              tab === "usage"
                ? "bg-[#EFF6FF] text-[#1D4ED8]"
                : "text-[#4B5563] hover:bg-[#F3F4F6]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Feature Usage &amp; AI Report
          </button>
          <button
            type="button"
            onClick={() => setTab("activity")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
              tab === "activity"
                ? "bg-[#EFF6FF] text-[#1D4ED8]"
                : "text-[#4B5563] hover:bg-[#F3F4F6]"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            My Activity Log
          </button>
          <button
            type="button"
            onClick={() => setTab("publish")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
              tab === "publish"
                ? "bg-[#EFF6FF] text-[#1D4ED8]"
                : "text-[#4B5563] hover:bg-[#F3F4F6]"
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            Publish Audit Logs
          </button>
        </div>

        {tab !== "publish" && (
          <button
            type="button"
            onClick={() => void handleClearActivity()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E5E7EB] bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs text-[#6B7280]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset Activity Stats
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: FEATURE USAGE & AI DECISION REPORT */}
      {tab === "usage" && (
        <div className="space-y-4">
          {/* Quick KPI Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="studio-card p-3">
              <div className="text-[11px] text-[#6B7280]">Total Tracked Events</div>
              <div className="text-xl font-bold text-[#111827] mt-0.5 tabular-nums">
                {totalEvents}
              </div>
              <div className="text-[10px] text-[#6B7280] mt-0.5">
                Auto-logged pages + API calls
              </div>
            </div>
            <div className="studio-card p-3">
              <div className="text-[11px] text-[#6B7280]">High Usage (Improve)</div>
              <div className="text-xl font-bold text-[#1D4ED8] mt-0.5 tabular-nums">
                {highUsageCount}
              </div>
              <div className="text-[10px] text-[#6B7280] mt-0.5">
                Core features you rely on most
              </div>
            </div>
            <div className="studio-card p-3">
              <div className="text-[11px] text-[#6B7280]">Unused / Low (Delete)</div>
              <div className="text-xl font-bold text-[#B45309] mt-0.5 tabular-nums">
                {unusedCount}
              </div>
              <div className="text-[10px] text-[#6B7280] mt-0.5">
                Candidates to prune or simplify
              </div>
            </div>
            <div className="studio-card p-3">
              <div className="text-[11px] text-[#6B7280]">Error Hotspots</div>
              <div className="text-xl font-bold text-[#B91C1C] mt-0.5 tabular-nums">
                {errorHotspots}
              </div>
              <div className="text-[10px] text-[#6B7280] mt-0.5">
                Features with &ge;25% error rate
              </div>
            </div>
          </div>

          {/* Feature Breakdown Table */}
          <div className="studio-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] text-[#525866]">
                <tr>
                  <th className="px-3 py-2 font-medium">Feature</th>
                  <th className="px-3 py-2 font-medium text-right">Total</th>
                  <th className="px-3 py-2 font-medium text-right">Pages</th>
                  <th className="px-3 py-2 font-medium text-right">APIs</th>
                  <th className="px-3 py-2 font-medium text-right">You / AI</th>
                  <th className="px-3 py-2 font-medium text-right">Errors</th>
                  <th className="px-3 py-2 font-medium">Decision</th>
                  <th className="px-3 py-2 font-medium">Why</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-[#6B7280]">
                      Analyzing feature usage...
                    </td>
                  </tr>
                ) : (
                  features.map((f) => {
                    const badge = recommendationBadge(f.recommendation);
                    return (
                      <tr key={f.feature} className="hover:bg-[#F9FAFB] align-middle">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[#14171F]">{f.label}</div>
                          <div className="text-[10px] font-mono text-[#6B7280]">
                            {f.route || f.feature}
                            {f.lastUsedAt && (
                              <span className="ml-2">
                                · last: {new Date(f.lastUsedAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#111827]">
                          {f.totalEvents}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[#4B5563]">
                          {f.pageViews}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[#4B5563]">
                          {f.apiCalls}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[#4B5563]">
                          {f.userEvents} / {f.agentEvents}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {f.errorCount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                              <AlertTriangle className="h-3 w-3" />
                              {f.errorCount}
                            </span>
                          ) : (
                            <span className="text-[#9CA3AF]">0</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-semibold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[#4B5563] max-w-[300px]">
                          {f.reason}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* AI-Agent Ready Markdown Brief */}
          <div className="studio-card p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-[#14171F]">
                  AI Agent Decision Brief (Markdown)
                </h2>
                <p className="text-[11px] text-[#6B7280]">
                  Paste this into Gemini / Codex / Claude — or tell your AI agent to query{" "}
                  <code className="px-1 py-0.5 bg-[#F3F4F6] rounded font-mono text-[10px]">
                    GET /api/activity/summary?days={days}
                  </code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyBrief()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#D8DCE6] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151]"
              >
                {copiedBrief ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedBrief ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="p-3 rounded-md bg-[#0F172A] text-[#E2E8F0] text-[11px] font-mono overflow-x-auto max-h-64 whitespace-pre-wrap">
              {agentBrief || "Loading report..."}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 2: MY ACTIVITY LOG STREAM */}
      {tab === "activity" && (
        <div className="space-y-3">
          <div className="studio-card p-3 flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={actQuery}
                onChange={(e) => setActQuery(e.target.value)}
                placeholder="Search action, path, or feature..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <select
              value={actFeature}
              onChange={(e) => setActFeature(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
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

            <select
              value={actActor}
              onChange={(e) => setActActor(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
            >
              <option value="all">All Actors</option>
              <option value="user">You (Browser)</option>
              <option value="ai_agent">AI Agent / CLI</option>
            </select>

            <select
              value={actEventType}
              onChange={(e) => setActEventType(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
            >
              <option value="all">All Types</option>
              <option value="page_view">Page Views</option>
              <option value="api_call">API Calls</option>
              <option value="ui_action">UI Actions</option>
            </select>
          </div>

          <div className="studio-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] text-[#525866]">
                <tr>
                  <th className="px-3 py-2 font-medium">Time</th>
                  <th className="px-3 py-2 font-medium">Actor</th>
                  <th className="px-3 py-2 font-medium">Feature</th>
                  <th className="px-3 py-2 font-medium">Type</th>
                  <th className="px-3 py-2 font-medium">Action / Path</th>
                  <th className="px-3 py-2 font-medium text-right">Status / Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-[#6B7280]">
                      Loading activity stream...
                    </td>
                  </tr>
                ) : activityLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-[#6B7280]">
                      No activity recorded yet for this filter.
                    </td>
                  </tr>
                ) : (
                  activityLogs.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F9FAFB]">
                      <td className="px-3 py-2 font-mono text-[10px] text-[#525866] whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {item.actor === "ai_agent" ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-semibold">
                            <Bot className="h-3 w-3" /> AI Agent
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold">
                            <User className="h-3 w-3" /> You
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#374151] text-[10px] font-semibold uppercase">
                          {item.feature}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] text-[#6B7280] whitespace-nowrap">
                        {item.eventType}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#14171F]">
                        {item.action}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[10px] whitespace-nowrap">
                        <span
                          className={
                            item.statusCode >= 400
                              ? "text-red-600 font-semibold"
                              : "text-emerald-700"
                          }
                        >
                          {item.statusCode}
                        </span>
                        {item.durationMs > 0 && (
                          <span className="text-[#6B7280] ml-1.5">{item.durationMs}ms</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: EXISTING PUBLISH AUDIT LOGS */}
      {tab === "publish" && (
        <div className="space-y-3">
          <div className="studio-card p-3 flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pubQuery}
                onChange={(e) => setPubQuery(e.target.value)}
                placeholder="Search destination, project, caption, remote ID, or error..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <select
              value={pubPlatform}
              onChange={(e) => setPubPlatform(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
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

            <select
              value={pubAction}
              onChange={(e) => setPubAction(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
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

            <select
              value={pubStatus}
              onChange={(e) => setPubStatus(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
            >
              <option value="all">All Status</option>
              <option value="ok">Success (ok)</option>
              <option value="error">Errors only</option>
            </select>
          </div>

          <div className="studio-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] text-[#525866]">
                <tr>
                  <th className="px-3 py-2 font-medium">Time</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Platform</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                  <th className="px-3 py-2 font-medium">Destination / Project</th>
                  <th className="px-3 py-2 font-medium">Details &amp; Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-[#6B7280]">
                      Querying SQLite audit logs...
                    </td>
                  </tr>
                ) : publishLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-[#6B7280]">
                      No audit log entries match your filter.
                    </td>
                  </tr>
                ) : (
                  publishLogs.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F9FAFB] align-top">
                      <td className="px-3 py-2 font-mono text-[10px] text-[#525866] whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {item.status === "ok" ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#F0FDF4] text-[#15803D] text-[10px] font-medium">
                            <CheckCircle2 className="h-3 w-3" /> ok
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#FEF2F2] text-[#B91C1C] text-[10px] font-medium">
                            <XCircle className="h-3 w-3" /> error
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 rounded-[3px] bg-[#F3F4F6] text-[#374151] text-[10px] font-semibold uppercase">
                          {item.platform}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#14171F] whitespace-nowrap">
                        {item.action}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-[#14171F]">
                          {item.destinationName || item.projectSlug || "—"}
                        </div>
                        {item.remoteId && (
                          <div className="font-mono text-[10px] text-[#6B7280]">
                            ID: {item.remoteId}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 max-w-[380px]">
                        {item.title && (
                          <div className="font-medium text-[#14171F] truncate">
                            {item.title}
                          </div>
                        )}
                        {item.detail && (
                          <div className="text-[11px] text-[#4B5563] break-words">
                            {item.detail}
                          </div>
                        )}
                        {item.errorMessage && (
                          <div className="mt-0.5 text-[11px] text-[#B91C1C] break-words">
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
      )}
    </div>
  );
};
