import { APP_CONFIG } from "../../shared/config/configuration";
import { publicApi } from "../../shared/lib/api/clients";

export interface PublishLogEntry {
  id: number;
  platform: "facebook" | "youtube" | string;
  action: string;
  projectSlug: string;
  remoteId: string;
  title: string;
  caption: string;
  scheduledAt: string;
  status: "ok" | "error" | string;
  thumbnailUploaded: boolean;
  firstCommentId: string;
  detail: string;
  createdAt: string;
}

export async function listPublishLogs(
  platform: "facebook" | "youtube" | "all" = "all",
  limit = 50,
): Promise<{ logs: PublishLogEntry[]; dbPath?: string }> {
  const res = await publicApi.get<{
    ok: boolean;
    dbPath?: string;
    logs?: PublishLogEntry[];
  }>(`${APP_CONFIG.publish.endpoints.logs}?platform=${encodeURIComponent(platform)}&limit=${limit}`);
  return {
    logs: res.data.logs ?? [],
    dbPath: res.data.dbPath,
  };
}
