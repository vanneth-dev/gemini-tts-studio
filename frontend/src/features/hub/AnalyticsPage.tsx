import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  RefreshCw,
  Share2,
  XCircle,
} from "lucide-react";
import { extractErrorMessage } from "../../shared/types/studio";
import {
  KpiValueSkeleton,
  TableRowsSkeleton,
} from "../../shared/components/PageLoader";
import {
  getCachedAnalytics,
  PLATFORM_META,
  syncAnalyticsFromAPIs,
  type AnalyticsResponse,
  type SocialPlatform,
} from "./api";

const PLATFORM_TABS: ReadonlyArray<SocialPlatform | "all"> = [
  "all",
  "facebook",
  "youtube",
  "instagram",
  "telegram",
  "tiktok",
];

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
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-[3px] bg-[#ECFEFF] border border-[#A5F3FC] flex items-center justify-center shrink-0 mt-0.5">
            <BarChart3 className="h-4.5 w-4.5 text-[#0891B2]" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
              Cross-Platform Analytics
            </h1>
            <p className="text-[13px] text-[var(--studio-muted)] mt-0.5 flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10B981] shrink-0" />
              Served from local SQLite cache (0 API calls) — sync on demand for fresh metrics.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleSync()}
          disabled={syncing}
          className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-50 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing APIs..." : "Sync Analytics from APIs"}
        </button>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)] flex items-center gap-2"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="px-4 py-3 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-xs text-[var(--studio-success-ink)] flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="studio-card grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--studio-border)] overflow-hidden">
        <article className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
              Total Views
            </p>
            <Eye className="h-3.5 w-3.5 text-[var(--studio-primary)]" />
          </div>
          {loading ? (
            <KpiValueSkeleton className="mt-2 h-7 w-20" />
          ) : (
            <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--studio-primary)] tabular-nums">
              {totals.views.toLocaleString()}
            </p>
          )}
        </article>
        <article className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
              Total Likes
            </p>
            <Heart className="h-3.5 w-3.5 text-[#E11D48]" />
          </div>
          {loading ? (
            <KpiValueSkeleton className="mt-2 h-7 w-16" />
          ) : (
            <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#E11D48] tabular-nums">
              {totals.likes.toLocaleString()}
            </p>
          )}
        </article>
        <article className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
              Total Comments
            </p>
            <MessageCircle className="h-3.5 w-3.5 text-[#059669]" />
          </div>
          {loading ? (
            <KpiValueSkeleton className="mt-2 h-7 w-16" />
          ) : (
            <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#059669] tabular-nums">
              {totals.comments.toLocaleString()}
            </p>
          )}
        </article>
        <article className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
              Reach / Subscribers
            </p>
            <Share2 className="h-3.5 w-3.5 text-[#0891B2]" />
          </div>
          {loading ? (
            <KpiValueSkeleton className="mt-2 h-7 w-20" />
          ) : (
            <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#0891B2] tabular-nums">
              {totals.reach.toLocaleString()}
            </p>
          )}
        </article>
      </div>

      <div
        role="tablist"
        aria-label="Filter analytics by platform"
        className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-[3px] bg-white border border-[var(--studio-border)]"
      >
        {PLATFORM_TABS.map((p) => (
          <button
            key={p}
            role="tab"
            type="button"
            aria-selected={platform === p}
            onClick={() => setPlatform(p)}
            className={`h-8 px-3 rounded-[2px] text-xs font-medium capitalize transition-colors ${
              platform === p
                ? "bg-[var(--studio-primary)] text-white"
                : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
            }`}
          >
            {p === "all" ? "All Platforms" : PLATFORM_META[p].label}
          </button>
        ))}
      </div>

      <div className="studio-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
            Post Performance Snapshots
          </h2>
          <span className="text-xs text-[var(--studio-muted)] tabular-nums">
            {data?.snapshots.length ?? 0} tracked posts
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[13px]">
            <thead className="bg-[var(--studio-surface-subtle)] border-b border-[var(--studio-border)] text-[11px] uppercase tracking-wider font-medium text-[var(--studio-muted)]">
              <tr>
                <th scope="col" className="px-4 py-2.5">Platform &amp; Account</th>
                <th scope="col" className="px-4 py-2.5">Post / Content</th>
                <th scope="col" className="px-4 py-2.5 text-right">Views</th>
                <th scope="col" className="px-4 py-2.5 text-right">Likes</th>
                <th scope="col" className="px-4 py-2.5 text-right">Comments</th>
                <th scope="col" className="px-4 py-2.5 text-right">Reach</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--studio-border)]">
              {loading ? (
                <TableRowsSkeleton cols={6} rows={5} />
              ) : !data || data.snapshots.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-[var(--studio-ink)]">
                      No analytics snapshots cached yet
                    </p>
                    <p className="mt-1 text-xs text-[var(--studio-muted)]">
                      Connect channels and click <strong>Sync Analytics from APIs</strong> above to pull post stats.
                    </p>
                  </td>
                </tr>
              ) : (
                data.snapshots.map((sn) => {
                  const meta = PLATFORM_META[sn.platform] ?? PLATFORM_META.facebook;
                  return (
                    <tr
                      key={`${sn.destinationId}-${sn.remotePostId}`}
                      className="hover:bg-[var(--studio-surface-subtle)] transition-colors"
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] border mr-2 ${meta.badgeClass}`}
                        >
                          {meta.short}
                        </span>
                        <span className="font-medium text-[var(--studio-ink)]">
                          {sn.accountName}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 max-w-[340px] truncate">
                        {sn.url ? (
                          <a
                            href={sn.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-[var(--studio-primary)] hover:underline"
                          >
                            <span className="truncate">{sn.title || sn.remotePostId}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-[var(--studio-secondary)]">
                            {sn.title || sn.remotePostId}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-medium text-[var(--studio-ink)] tabular-nums">
                        {sn.views.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--studio-secondary)] tabular-nums">
                        {sn.likes.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--studio-secondary)] tabular-nums">
                        {sn.comments.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--studio-secondary)] tabular-nums">
                        {sn.reach.toLocaleString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
