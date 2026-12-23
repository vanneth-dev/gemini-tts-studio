import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Database,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { extractErrorMessage } from "../../shared/types/studio";
import { searchAuditLogs, type AuditLogEntry } from "./api";

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [dbPath, setDbPath] = useState<string>("studio/studio.db");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("all");
  const [action, setAction] = useState("all");
  const [status, setStatus] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await searchAuditLogs({
        q: query.trim() || undefined,
        platform,
        action,
        status,
        limit: 200,
      });
      setLogs(res.logs);
      if (res.dbPath) setDbPath(res.dbPath);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [query, platform, action, status]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-3 max-w-6xl">
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-[#3B82F6]" />
          <div>
            <h1 className="text-sm font-semibold text-[#14171F] leading-tight">
              SQLite Audit Logs
              <span className="ml-1.5 text-xs font-normal text-[#525866]">
                · កំណត់ត្រាប្រព័ន្ធទាំងអស់
              </span>
            </h1>
            <p className="text-[11px] text-[#6B7280] font-mono">
              Source: {dbPath} · Every publish, schedule, edit, delete, sync & account change
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Reload ({logs.length})
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search destination, project, caption, remote ID, or error..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs focus:outline-none focus:border-[#3B82F6]"
          />
        </div>

        <select
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] bg-white text-xs"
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
          value={action}
          onChange={(e) => setAction(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] bg-white text-xs"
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
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] bg-white text-xs"
        >
          <option value="all">All Status</option>
          <option value="ok">Success (ok)</option>
          <option value="error">Errors only</option>
        </select>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* Audit Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] text-[#525866]">
            <tr>
              <th className="px-3 py-2 font-medium">Time</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Platform</th>
              <th className="px-3 py-2 font-medium">Action</th>
              <th className="px-3 py-2 font-medium">Destination / Project</th>
              <th className="px-3 py-2 font-medium">Details & Errors</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-[#6B7280]">
                  Querying SQLite audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-[#6B7280]">
                  No audit log entries match your filter.
                </td>
              </tr>
            ) : (
              logs.map((item) => (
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
  );
};
