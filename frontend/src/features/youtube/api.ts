import { APP_CONFIG } from "../../shared/config/configuration";
import { publicApi } from "../../shared/lib/api/clients";

export interface YouTubeConfigStatus {
  configured: boolean;
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasRefreshToken: boolean;
  apiBaseUrl: string;
  oauthTokenUrl: string;
  endpoints: {
    upload: string;
    videos: string;
    channels: string;
  };
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  description?: string;
  publishedAt?: string;
  privacyStatus?: string;
  publishAt?: string;
  watchUrl: string;
}

export interface ScheduleYouTubeProjectPayload {
  projectSlug: string;
  title: string;
  description: string;
  tags?: string[];
  categoryId?: string;
  publishAt?: string; // RFC3339
  publishNow?: boolean;
  privacyStatus?: "public" | "unlisted" | "private";
  madeForKids?: boolean;
  accessToken?: string;
}

export interface ScheduleYouTubeResponse {
  ok: boolean;
  videoId: string;
  watchUrl: string;
  shortsUrl: string;
  privacyStatus: string;
  publishAt?: string;
}

function buildHeaders(accessToken?: string): Record<string, string> {
  if (accessToken?.trim()) {
    return { "X-YouTube-Access-Token": accessToken.trim() };
  }
  return {};
}

export async function getYouTubeConfig(): Promise<YouTubeConfigStatus> {
  const res = await publicApi.get<YouTubeConfigStatus>(APP_CONFIG.youtube.endpoints.config);
  return res.data;
}

export async function listYouTubeScheduledVideos(
  accessToken?: string,
): Promise<YouTubeVideoItem[]> {
  const res = await publicApi.get<{ ok: boolean; videos?: YouTubeVideoItem[] }>(
    APP_CONFIG.youtube.endpoints.scheduledVideos,
    { headers: buildHeaders(accessToken) },
  );
  return res.data.videos ?? [];
}

export async function scheduleYouTubeVideoFromProject(
  payload: ScheduleYouTubeProjectPayload,
): Promise<ScheduleYouTubeResponse> {
  const res = await publicApi.post<ScheduleYouTubeResponse>(
    APP_CONFIG.youtube.endpoints.scheduleVideo,
    payload,
    {
      timeout: 300000,
      headers: buildHeaders(payload.accessToken),
    },
  );
  return res.data;
}

export async function scheduleYouTubeVideoUpload(params: {
  file: File;
  title: string;
  description: string;
  tags?: string[];
  categoryId?: string;
  publishAt?: string;
  publishNow?: boolean;
  privacyStatus?: "public" | "unlisted" | "private";
  madeForKids?: boolean;
  accessToken?: string;
}): Promise<ScheduleYouTubeResponse> {
  const form = new FormData();
  form.append("video", params.file);
  form.append("title", params.title);
  form.append("description", params.description);
  form.append("publishNow", params.publishNow ? "true" : "false");
  form.append("madeForKids", params.madeForKids ? "true" : "false");
  if (params.categoryId) form.append("categoryId", params.categoryId);
  if (params.tags && params.tags.length > 0) form.append("tags", params.tags.join(","));
  if (params.publishNow && params.privacyStatus) {
    form.append("privacyStatus", params.privacyStatus);
  }
  if (!params.publishNow && params.publishAt) {
    form.append("publishAt", params.publishAt);
  }
  if (params.accessToken?.trim()) {
    form.append("accessToken", params.accessToken.trim());
  }

  const res = await publicApi.post<ScheduleYouTubeResponse>(
    APP_CONFIG.youtube.endpoints.scheduleVideo,
    form,
    {
      timeout: 300000,
      headers: {
        "Content-Type": "multipart/form-data",
        ...buildHeaders(params.accessToken),
      },
    },
  );
  return res.data;
}

export async function deleteYouTubeVideo(
  videoId: string,
  accessToken?: string,
): Promise<void> {
  await publicApi.delete(APP_CONFIG.youtube.endpoints.deleteVideo(videoId), {
    headers: buildHeaders(accessToken),
  });
}
