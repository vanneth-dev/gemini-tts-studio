import { APP_CONFIG } from "../../shared/config/configuration";
import { publicApi } from "../../shared/lib/api/clients";

export interface FacebookConfigStatus {
  configured: boolean;
  hasPageId: boolean;
  hasAccessToken: boolean;
  pageId: string;
  graphBaseUrl: string;
  graphApiVersion: string;
  endpoints: {
    feed: string;
    scheduledPosts: string;
    videoReels: string;
  };
}

export interface FacebookCredentialOverride {
  pageId?: string;
  accessToken?: string;
}

export interface FacebookScheduledPost {
  id: string;
  message?: string;
  created_time?: string;
  scheduled_publish_time?: number;
  permalink_url?: string;
  full_picture?: string;
}

export interface ScheduleFeedPostPayload extends FacebookCredentialOverride {
  message: string;
  link?: string;
  firstComment?: string;
  scheduledPublishTime?: number;
  publishNow?: boolean;
}

export interface ScheduleFeedPostResponse {
  ok: boolean;
  postId: string;
  pageId: string;
  published: boolean;
  scheduledPublishTime?: number;
  firstCommentId?: string;
  firstCommentWarning?: string;
}

export interface ScheduleReelProjectPayload extends FacebookCredentialOverride {
  projectSlug: string;
  title?: string;
  description: string;
  firstComment?: string;
  scheduledPublishTime?: number;
  publishNow?: boolean;
  useThumbnail?: boolean;
  thumbnailFile?: File | null;
}

export interface ScheduleReelResponse {
  ok: boolean;
  videoId: string;
  pageId: string;
  publishType?: "reel" | "video";
  videoState: "SCHEDULED" | "PUBLISHED";
  scheduledPublishTime?: number;
  thumbnailUploaded?: boolean;
  thumbnailWarning?: string;
  firstCommentId?: string;
  firstCommentWarning?: string;
}

export interface ReelStatusResponse {
  ok: boolean;
  videoId: string;
  status: Record<string, unknown>;
}

function buildOverrideHeaders(override?: FacebookCredentialOverride): Record<string, string> {
  const headers: Record<string, string> = {};
  if (override?.pageId?.trim()) {
    headers["X-Facebook-Page-Id"] = override.pageId.trim();
  }
  if (override?.accessToken?.trim()) {
    headers["X-Facebook-Access-Token"] = override.accessToken.trim();
  }
  return headers;
}

export async function getFacebookConfig(): Promise<FacebookConfigStatus> {
  const res = await publicApi.get<FacebookConfigStatus>(APP_CONFIG.facebook.endpoints.config);
  return res.data;
}

export interface FacebookScheduledListResult {
  posts: FacebookScheduledPost[];
  source: "sqlite" | "api";
  cached: boolean;
  lastSyncedAt?: string;
}

export async function listFacebookScheduledPostsWithMeta(
  override?: FacebookCredentialOverride,
  forceRefresh = false,
): Promise<FacebookScheduledListResult> {
  const url = forceRefresh
    ? `${APP_CONFIG.facebook.endpoints.scheduledPosts}?refresh=true`
    : APP_CONFIG.facebook.endpoints.scheduledPosts;
  const res = await publicApi.get<{
    ok: boolean;
    posts?: FacebookScheduledPost[];
    source?: "sqlite" | "api";
    cached?: boolean;
    lastSyncedAt?: string;
  }>(url, { headers: buildOverrideHeaders(override) });
  return {
    posts: res.data.posts ?? [],
    source: res.data.source ?? (forceRefresh ? "api" : "sqlite"),
    cached: res.data.cached ?? !forceRefresh,
    lastSyncedAt: res.data.lastSyncedAt,
  };
}

export async function listFacebookScheduledPosts(
  override?: FacebookCredentialOverride,
  forceRefresh = false,
): Promise<FacebookScheduledPost[]> {
  const result = await listFacebookScheduledPostsWithMeta(override, forceRefresh);
  return result.posts;
}

export async function scheduleFacebookFeedPost(
  payload: ScheduleFeedPostPayload,
): Promise<ScheduleFeedPostResponse> {
  const res = await publicApi.post<ScheduleFeedPostResponse>(
    APP_CONFIG.facebook.endpoints.scheduleFeedPost,
    payload,
    { headers: buildOverrideHeaders(payload) },
  );
  return res.data;
}

export async function scheduleFacebookReelFromProject(
  payload: ScheduleReelProjectPayload,
): Promise<ScheduleReelResponse> {
  // If a custom thumbnail file is attached, send multipart so backend reads project MP4 + custom thumbnail
  if (payload.thumbnailFile) {
    const form = new FormData();
    form.append("projectSlug", payload.projectSlug);
    form.append("description", payload.description);
    if (payload.firstComment?.trim()) form.append("firstComment", payload.firstComment.trim());
    form.append("publishNow", payload.publishNow ? "true" : "false");
    form.append("useThumbnail", payload.useThumbnail === false ? "false" : "true");
    form.append("thumbnail", payload.thumbnailFile);
    if (!payload.publishNow && payload.scheduledPublishTime) {
      form.append("scheduledPublishTime", String(payload.scheduledPublishTime));
    }
    if (payload.pageId?.trim()) form.append("pageId", payload.pageId.trim());
    if (payload.accessToken?.trim()) form.append("accessToken", payload.accessToken.trim());

    const res = await publicApi.post<ScheduleReelResponse>(
      APP_CONFIG.facebook.endpoints.scheduleReel,
      form,
      {
        timeout: 300000,
        headers: {
          "Content-Type": "multipart/form-data",
          ...buildOverrideHeaders(payload),
        },
      },
    );
    return res.data;
  }

  const res = await publicApi.post<ScheduleReelResponse>(
    APP_CONFIG.facebook.endpoints.scheduleReel,
    {
      projectSlug: payload.projectSlug,
      description: payload.description,
      firstComment: payload.firstComment?.trim() || undefined,
      scheduledPublishTime: payload.scheduledPublishTime,
      publishNow: payload.publishNow,
      useThumbnail: payload.useThumbnail ?? true,
      pageId: payload.pageId,
      accessToken: payload.accessToken,
    },
    {
      timeout: 300000,
      headers: buildOverrideHeaders(payload),
    },
  );
  return res.data;
}

export async function scheduleFacebookReelUpload(params: {
  file: File;
  description: string;
  firstComment?: string;
  scheduledPublishTime?: number;
  publishNow?: boolean;
  useThumbnail?: boolean;
  thumbnailFile?: File | null;
  override?: FacebookCredentialOverride;
}): Promise<ScheduleReelResponse> {
  const form = new FormData();
  form.append("video", params.file);
  form.append("description", params.description);
  if (params.firstComment?.trim()) form.append("firstComment", params.firstComment.trim());
  form.append("publishNow", params.publishNow ? "true" : "false");
  form.append("useThumbnail", params.useThumbnail === false ? "false" : "true");
  if (params.thumbnailFile) {
    form.append("thumbnail", params.thumbnailFile);
  }
  if (!params.publishNow && params.scheduledPublishTime) {
    form.append("scheduledPublishTime", String(params.scheduledPublishTime));
  }
  if (params.override?.pageId?.trim()) {
    form.append("pageId", params.override.pageId.trim());
  }
  if (params.override?.accessToken?.trim()) {
    form.append("accessToken", params.override.accessToken.trim());
  }

  const res = await publicApi.post<ScheduleReelResponse>(
    APP_CONFIG.facebook.endpoints.scheduleReel,
    form,
    {
      timeout: 300000,
      headers: {
        "Content-Type": "multipart/form-data",
        ...buildOverrideHeaders(params.override),
      },
    },
  );
  return res.data;
}

export async function getFacebookReelStatus(
  videoId: string,
  override?: FacebookCredentialOverride,
): Promise<ReelStatusResponse> {
  const res = await publicApi.get<ReelStatusResponse>(
    APP_CONFIG.facebook.endpoints.reelStatus(videoId),
    { headers: buildOverrideHeaders(override) },
  );
  return res.data;
}

export async function deleteFacebookScheduledPost(
  postId: string,
  override?: FacebookCredentialOverride,
): Promise<void> {
  await publicApi.delete(APP_CONFIG.facebook.endpoints.deletePost(postId), {
    headers: buildOverrideHeaders(override),
  });
}

export interface FacebookPlaylistItem {
  id: string;
  title: string;
  description?: string;
  thumbnailUrl?: string;
  itemCount: number;
}

export async function listFacebookPlaylists(
  override?: FacebookCredentialOverride,
): Promise<{
  pageId: string;
  playlists: FacebookPlaylistItem[];
}> {
  const res = await publicApi.get<{
    ok: boolean;
    pageId?: string;
    playlists?: FacebookPlaylistItem[];
  }>("/facebook/playlists", {
    headers: buildOverrideHeaders(override),
  });
  return {
    pageId: res.data.pageId ?? "",
    playlists: res.data.playlists ?? [],
  };
}
