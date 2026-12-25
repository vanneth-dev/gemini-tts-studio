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
    thumbnails?: string;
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
  uploadStatus?: string;
  categoryId?: string;
  tags?: string[];
  channelId?: string;
  channelTitle?: string;
  thumbnailUrl?: string;
  duration?: string;
  viewCount?: string;
  likeCount?: string;
  commentCount?: string;
  watchUrl: string;
  shortsUrl?: string;
}

export interface ScheduleYouTubeProjectPayload {
  projectSlug: string;
  title: string;
  description: string;
  firstComment?: string;
  tags?: string[];
  categoryId?: string;
  publishAt?: string; // RFC3339
  publishNow?: boolean;
  privacyStatus?: "public" | "unlisted" | "private";
  madeForKids?: boolean;
  useThumbnail?: boolean;
  thumbnailFile?: File | null;
  accessToken?: string;
}

export interface ScheduleYouTubeResponse {
  ok: boolean;
  videoId: string;
  watchUrl: string;
  shortsUrl: string;
  privacyStatus: string;
  publishAt?: string;
  thumbnailUploaded?: boolean;
  thumbnailWarning?: string;
  firstCommentId?: string;
  firstCommentWarning?: string;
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

export interface YouTubeScheduledListResult {
  videos: YouTubeVideoItem[];
  source: "sqlite" | "api";
  cached: boolean;
  lastSyncedAt?: string;
}

export async function listYouTubeScheduledVideosWithMeta(
  accessToken?: string,
  forceRefresh = false,
): Promise<YouTubeScheduledListResult> {
  const url = forceRefresh
    ? `${APP_CONFIG.youtube.endpoints.scheduledVideos}?refresh=true`
    : APP_CONFIG.youtube.endpoints.scheduledVideos;
  const res = await publicApi.get<{
    ok: boolean;
    videos?: YouTubeVideoItem[];
    source?: "sqlite" | "api";
    cached?: boolean;
    lastSyncedAt?: string;
  }>(url, { headers: buildHeaders(accessToken) });
  return {
    videos: res.data.videos ?? [],
    source: res.data.source ?? (forceRefresh ? "api" : "sqlite"),
    cached: res.data.cached ?? !forceRefresh,
    lastSyncedAt: res.data.lastSyncedAt,
  };
}

export async function listYouTubeScheduledVideos(
  accessToken?: string,
  forceRefresh = false,
): Promise<YouTubeVideoItem[]> {
  const result = await listYouTubeScheduledVideosWithMeta(accessToken, forceRefresh);
  return result.videos;
}

export async function scheduleYouTubeVideoFromProject(
  payload: ScheduleYouTubeProjectPayload,
): Promise<ScheduleYouTubeResponse> {
  if (payload.thumbnailFile) {
    const form = new FormData();
    form.append("projectSlug", payload.projectSlug);
    form.append("title", payload.title);
    form.append("description", payload.description);
    if (payload.firstComment?.trim()) form.append("firstComment", payload.firstComment.trim());
    form.append("publishNow", payload.publishNow ? "true" : "false");
    form.append("madeForKids", payload.madeForKids ? "true" : "false");
    form.append("useThumbnail", payload.useThumbnail === false ? "false" : "true");
    form.append("thumbnail", payload.thumbnailFile);
    if (payload.categoryId) form.append("categoryId", payload.categoryId);
    if (payload.tags && payload.tags.length > 0) form.append("tags", payload.tags.join(","));
    if (payload.publishNow && payload.privacyStatus) {
      form.append("privacyStatus", payload.privacyStatus);
    }
    if (!payload.publishNow && payload.publishAt) {
      form.append("publishAt", payload.publishAt);
    }
    if (payload.accessToken?.trim()) {
      form.append("accessToken", payload.accessToken.trim());
    }

    const res = await publicApi.post<ScheduleYouTubeResponse>(
      APP_CONFIG.youtube.endpoints.scheduleVideo,
      form,
      {
        timeout: 300000,
        headers: {
          "Content-Type": "multipart/form-data",
          ...buildHeaders(payload.accessToken),
        },
      },
    );
    return res.data;
  }

  const res = await publicApi.post<ScheduleYouTubeResponse>(
    APP_CONFIG.youtube.endpoints.scheduleVideo,
    {
      projectSlug: payload.projectSlug,
      title: payload.title,
      description: payload.description,
      firstComment: payload.firstComment?.trim() || undefined,
      tags: payload.tags,
      categoryId: payload.categoryId,
      publishAt: payload.publishAt,
      publishNow: payload.publishNow,
      privacyStatus: payload.privacyStatus,
      madeForKids: payload.madeForKids,
      useThumbnail: payload.useThumbnail ?? true,
      accessToken: payload.accessToken,
    },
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
  firstComment?: string;
  tags?: string[];
  categoryId?: string;
  publishAt?: string;
  publishNow?: boolean;
  privacyStatus?: "public" | "unlisted" | "private";
  madeForKids?: boolean;
  useThumbnail?: boolean;
  thumbnailFile?: File | null;
  accessToken?: string;
}): Promise<ScheduleYouTubeResponse> {
  const form = new FormData();
  form.append("video", params.file);
  form.append("title", params.title);
  form.append("description", params.description);
  if (params.firstComment?.trim()) form.append("firstComment", params.firstComment.trim());
  form.append("publishNow", params.publishNow ? "true" : "false");
  form.append("madeForKids", params.madeForKids ? "true" : "false");
  form.append("useThumbnail", params.useThumbnail === false ? "false" : "true");
  if (params.thumbnailFile) {
    form.append("thumbnail", params.thumbnailFile);
  }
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

export interface YouTubePlaylistItem {
  id: string;
  title: string;
  description?: string;
  privacyStatus: "public" | "unlisted" | "private" | string;
  itemCount: number;
  publishedAt?: string;
  channelTitle?: string;
  thumbnailUrl?: string;
  url: string;
}

export async function listYouTubePlaylists(
  accessToken?: string,
): Promise<YouTubePlaylistItem[]> {
  const res = await publicApi.get<{
    ok: boolean;
    playlists?: YouTubePlaylistItem[];
  }>(APP_CONFIG.youtube.endpoints.playlists, {
    headers: buildHeaders(accessToken),
  });
  return res.data.playlists ?? [];
}

export async function createYouTubePlaylist(payload: {
  title: string;
  description?: string;
  privacyStatus?: "public" | "unlisted" | "private";
  videoIds?: string[];
  accessToken?: string;
}): Promise<{
  ok: boolean;
  playlist: YouTubePlaylistItem;
  addedCount: number;
  failedVideos?: Array<{ videoId: string; error: string }>;
}> {
  const res = await publicApi.post<{
    ok: boolean;
    playlist: YouTubePlaylistItem;
    addedCount: number;
    failedVideos?: Array<{ videoId: string; error: string }>;
  }>(APP_CONFIG.youtube.endpoints.playlists, payload, {
    headers: buildHeaders(payload.accessToken),
  });
  return res.data;
}

export async function addVideosToYouTubePlaylist(
  playlistId: string,
  videoIds: string[],
  accessToken?: string,
): Promise<{
  ok: boolean;
  playlistId: string;
  addedCount: number;
  failedVideos?: Array<{ videoId: string; error: string }>;
}> {
  const res = await publicApi.post<{
    ok: boolean;
    playlistId: string;
    addedCount: number;
    failedVideos?: Array<{ videoId: string; error: string }>;
  }>(
    APP_CONFIG.youtube.endpoints.playlistItems(playlistId),
    { videoIds, accessToken },
    { headers: buildHeaders(accessToken) },
  );
  return res.data;
}

export async function deleteYouTubePlaylist(
  playlistId: string,
  accessToken?: string,
): Promise<void> {
  await publicApi.delete(
    APP_CONFIG.youtube.endpoints.deletePlaylist(playlistId),
    { headers: buildHeaders(accessToken) },
  );
}

export interface UploadYouTubePlaylistImageResponse {
  ok: boolean;
  playlistId: string;
  imageId?: string;
  action: "insert" | "update" | string;
  width?: number;
  height?: number;
  croppedToSquare?: boolean;
}

export async function uploadYouTubePlaylistImage(
  playlistId: string,
  file: File,
  accessToken?: string,
): Promise<UploadYouTubePlaylistImageResponse> {
  const form = new FormData();
  form.append("image", file);
  if (accessToken?.trim()) {
    form.append("accessToken", accessToken.trim());
  }
  const res = await publicApi.post<UploadYouTubePlaylistImageResponse>(
    APP_CONFIG.youtube.endpoints.playlistImage(playlistId),
    form,
    {
      timeout: 120000,
      headers: {
        "Content-Type": "multipart/form-data",
        ...buildHeaders(accessToken),
      },
    },
  );
  return res.data;
}
