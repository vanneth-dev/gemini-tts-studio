import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Database,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  RefreshCw,
  Share2,
} from "lucide-react";
import { extractErrorMessage } from "../../shared/types/studio";
import {
  getCachedAnalytics,
  PLATFORM_META,
  syncAnalyticsFromAPIs,
  type AnalyticsResponse,
  type SocialPlatform,
} from "./api";

export const AnalyticsPage: React.FC = () => {
  const [platform, setPlatform] = useState<SocialPlatform | "all">("all");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCached = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCachedAnalytics(platform);
      setData(res);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [platform]);

  useEffect(() => {
    void loadCached();
  }, [loadCached]);

  const handleSync = async () => {
    setSyncing(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await syncAnalyticsFromAPIs();
      setNotice(
        `Synced ${res.syncedCount} post(s) from connected platform APIs into local SQLite.` +
          (res.warnings && res.warnings.length > 0
            ? ` Notes: ${res.warnings.join(" | ")}`
            : ""),
      );
      await loadCached();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSyncing(false);
    }
  };

  const totals = data?.totals ?? {
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    reach: 0,
  };

  return (
    <div className="space-y-3 max-w-6xl">
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#3B82F6]" />
          <div>
            <h1 className="text-sm font-semibold text-[#14171F] leading-tight">
              Cross-Platform Analytics
              <span className="ml-1.5 text-xs font-normal text-[#525866]">
                · ស្ថិតិវីដេអូទាំងអស់
              </span>
            </h1>
            <p className="text-[11px] text-[#6B7280] flex items-center gap-1">
              <Database className="h-3 w-3 text-[#22C55E]" />
              Served from local SQLite (0 API calls) — click Sync Analytics only when you want fresh stats.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleSync()}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-medium disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing APIs..." : "Sync Analytics from APIs"}
        </button>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div className="p-2.5 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]">
          {notice}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3">
          <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>Total Views</span>
            <Eye className="h-3.5 w-3.5 text-[#3B82F6]" />
          </div>
          <div className="text-lg font-bold text-[#14171F] mt-1 font-mono">
            {totals.views.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3">
          <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>Total Likes</span>
            <Heart className="h-3.5 w-3.5 text-[#EC4899]" />
          </div>
          <div className="text-lg font-bold text-[#14171F] mt-1 font-mono">
            {totals.likes.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3">
          <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>Total Comments</span>
            <MessageCircle className="h-3.5 w-3.5 text-[#10B981]" />
          </div>
          <div className="text-lg font-bold text-[#14171F] mt-1 font-mono">
            {totals.comments.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3">
          <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>Reach / Subscribers</span>
            <Share2 className="h-3.5 w-3.5 text-[#8B5CF6]" />
          </div>
          <div className="text-lg font-bold text-[#14171F] mt-1 font-mono">
            {totals.reach.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Platform Filter */}
      <div className="flex flex-wrap gap-1.5">
        {(["all", "facebook", "youtube", "instagram", "telegram", "tiktok"] as const).map(
          (p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPlatform(p)}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-medium capitalize ${
                platform === p
                  ? "bg-[#EFF6FF] text-[#1D4ED8]"
                  : "bg-white border border-[#E5E7EB] text-[#525866]"
              }`}
            >
              {p}
            </button>
          ),
        )}
      </div>

      {/* Top Performing Posts Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] text-[#525866]">
            <tr>
              <th className="px-3 py-2 font-medium">Platform & Account</th>
              <th className="px-3 py-2 font-medium">Post / Content</th>
              <th className="px-3 py-2 font-medium text-right">Views</th>
              <th className="px-3 py-2 font-medium text-right">Likes</th>
              <th className="px-3 py-2 font-medium text-right">Comments</th>
              <th className="px-3 py-2 font-medium text-right">Reach</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-[#6B7280]">
                  Loading cached analytics...
                </td>
              </tr>
            ) : !data || data.snapshots.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-[#6B7280]">
                  No analytics snapshots cached yet. Connect accounts and click{" "}
                  <strong>Sync Analytics from APIs</strong> above.
                </td>
              </tr>
            ) : (
              data.snapshots.map((sn) => {
                const meta = PLATFORM_META[sn.platform] ?? PLATFORM_META.facebook;
                return (
                  <tr key={`${sn.destinationId}-${sn.remotePostId}`} className="hover:bg-[#F9FAFB]">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] border mr-1.5 ${meta.badgeClass}`}
                      >
                        {meta.short}
                      </span>
                      <span className="font-medium text-[#14171F]">{sn.accountName}</span>
                    </td>
                    <td className="px-3 py-2 max-w-[320px] truncate">
                      {sn.url ? (
                        <a
                          href={sn.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                        >
                          <span className="truncate">{sn.title || sn.remotePostId}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span>{sn.title || sn.remotePostId}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{sn.views.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right font-mono">{sn.likes.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right font-mono">{sn.comments.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right font-mono">{sn.reach.toLocaleString()}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
