import { publicApi } from "../../shared/lib/api/clients";

export type SocialPlatform =
  | "facebook"
  | "youtube"
  | "telegram"
  | "tiktok"
  | "instagram";

export interface SocialDestination {
  id: string;
  platform: SocialPlatform;
  name: string;
  handle: string;
  accountIdentifier: string;
  credentials?: Record<string, string>;
  encryptionSource?: "env" | "file" | "fallback" | string;
  hasCredentials: boolean;
  credentialHint?: string;
  enabled: boolean;
  status: "connected" | "unverified" | "needs_reconnect" | "error" | string;
  permissionsSummary: string;
  lastCheckedAt: string;
  lastError: string;
  createdAt: string;
  updatedAt: string;
}

export interface DestinationGroup {
  id: string;
  name: string;
  description: string;
  destinationIds: string[];
  isFavorite: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlatformOverride {
  title?: string;
  caption?: string;
  hashtags?: string;
  firstComment?: string;
  privacyLevel?: string;
  playlistId?: string;
}

export interface CampaignJob {
  id: string;
  campaignId: string;
  destinationId: string;
  platform: SocialPlatform;
  destinationName: string;
  idempotencyKey: string;
  status:
    | "queued"
    | "publishing"
    | "scheduled_remote"
    | "published"
    | "failed"
    | "canceled"
    | string;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string;
  remotePostId: string;
  remoteUrl: string;
  errorMessage: string;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublishCampaign {
  id: string;
  projectSlug: string;
  title: string;
  baseCaption: string;
  firstComment: string;
  useThumbnail: boolean;
  platformOverrides: Record<string, PlatformOverride>;
  scheduledAt: string;
  timezone: string;
  approvalStatus: "approved" | "pending_approval" | "canceled" | string;
  status:
    | "pending"
    | "running"
    | "completed"
    | "partial_failed"
    | "failed"
    | "canceled"
    | string;
  createdAt: string;
  updatedAt: string;
  jobs: CampaignJob[];
}

export interface AutoGenLiveState {
  running: boolean;
  step?: "researching" | "rendering" | "scheduling" | "done" | "error" | string;
  topic?: string;
  jobId?: string;
  projectSlug?: string;
  campaignId?: string;
  startedAt?: string;
  lastError?: string;
  trigger?: "scheduled" | "manual" | string;
}

export interface AutomationConfig {
  preset:
    | "one_per_day"
    | "two_per_day"
    | "weekdays_only"
    | "weekends_only"
    | "manual_approval"
    | "full_auto"
    | string;
  enabled: boolean;
  requireApproval: boolean;
  timezone: string;
  times: string[];
  defaultGroupId: string;
  defaultDestinationIds: string[];
  autoGenEnabled: boolean;
  autoGenNiche: string;
  autoGenStyle: string;
  autoGenFormat: string;
  autoGenDuration: string;
  autoGenDailyTarget: number;
  autoGenScheduleAfter: boolean;
  updatedAt?: string;
}

export interface AutomationRun {
  id: number;
  runType: string;
  topic: string;
  status: string;
  stepsJson: string;
  projectSlug: string;
  campaignId: string;
  errorMessage: string;
  startedAt: string;
  finishedAt: string;
}

export interface ResearchTopicIdea {
  id?: string;
  niche?: string;
  titleKhmer: string;
  category: string;
  hookKhmer: string;
  summary?: string;
  recommendedSlot: string;
  suggestedStyle: string;
  whyCambodia: string;
  sourceUrls?: string[];
  relevanceScore?: number;
  isDuplicate?: boolean;
  status?: "new" | "saved" | "used" | "dismissed" | string;
  sourceModel?: string;
  researchedAt?: string;
}

export interface DashboardSummary {
  connectedPlatforms: number;
  totalDestinations: number;
  enabledDestinations: number;
  destinationGroups: number;
  upcomingScheduled: number;
  publishedJobs: number;
  failedJobs: number;
  pendingApproval: number;
  automationEnabled: boolean;
  automationPreset: string;
  automationTimezone: string;
  autoGenEnabled?: boolean;
  autoGenLive?: AutoGenLiveState;
}

export interface AnalyticsSnapshot {
  id: number;
  destinationId: string;
  platform: SocialPlatform;
  accountName: string;
  remotePostId: string;
  title: string;
  url: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  reach: number;
  syncedAt: string;
}

export interface AnalyticsResponse {
  source: string;
  totals: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    reach: number;
  };
  snapshots: AnalyticsSnapshot[];
}

export const PLATFORM_META: Record<
  SocialPlatform,
  { label: string; short: string; badgeClass: string; dotClass: string }
> = {
  facebook: {
    label: "Facebook Page",
    short: "FB",
    badgeClass: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    dotClass: "bg-[#2563EB]",
  },
  youtube: {
    label: "YouTube Channel",
    short: "YT",
    badgeClass: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    dotClass: "bg-[#DC2626]",
  },
  telegram: {
    label: "Telegram Channel",
    short: "TG",
    badgeClass: "bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]",
    dotClass: "bg-[#0284C7]",
  },
  tiktok: {
    label: "TikTok Account",
    short: "TT",
    badgeClass: "bg-[#F3F4F6] text-[#111827] border-[#D1D5DB]",
    dotClass: "bg-[#111827]",
  },
  instagram: {
    label: "Instagram Pro",
    short: "IG",
    badgeClass: "bg-[#FDF2F8] text-[#BE185D] border-[#FBCFE8]",
    dotClass: "bg-[#DB2777]",
  },
};

// --- Destinations ---
export async function listDestinations(includeCredentials = false): Promise<SocialDestination[]> {
  const { data } = await publicApi.get<{ destinations: SocialDestination[] }>("/destinations", {
    params: includeCredentials ? { includeCredentials: "true" } : undefined,
  });
  return data.destinations ?? [];
}

export async function createDestination(payload: {
  platform: SocialPlatform;
  name: string;
  handle?: string;
  accountIdentifier?: string;
  credentials: Record<string, string>;
  enabled?: boolean;
}): Promise<SocialDestination> {
  const { data } = await publicApi.post<{ destination: SocialDestination }>("/destinations", payload);
  return data.destination;
}

export async function updateDestination(
  id: string,
  payload: {
    name?: string;
    handle?: string;
    accountIdentifier?: string;
    credentials?: Record<string, string>;
    enabled?: boolean;
  },
): Promise<SocialDestination> {
  const { data } = await publicApi.put<{ destination: SocialDestination }>(
    `/destinations/${encodeURIComponent(id)}`,
    payload,
  );
  return data.destination;
}

export async function deleteDestination(id: string): Promise<void> {
  await publicApi.delete(`/destinations/${encodeURIComponent(id)}`);
}

export async function checkDestination(id: string): Promise<{ ok: boolean; destination: SocialDestination }> {
  const { data } = await publicApi.post<{ ok: boolean; destination: SocialDestination }>(
    `/destinations/${encodeURIComponent(id)}/check`,
  );
  return data;
}

export interface DiscoveredFacebookPage {
  id: string;
  name: string;
  username?: string;
  category?: string;
  accessToken: string;
  fanCount?: number;
  pictureUrl?: string;
  alreadyConnected: boolean;
  destinationId?: string;
}

export async function discoverFacebookPages(payload?: {
  appId?: string;
  appSecret?: string;
  userAccessToken?: string;
}): Promise<{
  ok: boolean;
  exchanged: boolean;
  expiresIn: number;
  exchangeWarning?: string;
  hasEnvConfig: boolean;
  pages: DiscoveredFacebookPage[];
}> {
  const { data } = await publicApi.post<{
    ok: boolean;
    exchanged: boolean;
    expiresIn: number;
    exchangeWarning?: string;
    hasEnvConfig: boolean;
    pages: DiscoveredFacebookPage[];
  }>("/facebook/pages/discover", payload ?? {});
  return {
    ...data,
    pages: data.pages ?? [],
  };
}

export async function syncFacebookPages(payload?: {
  appId?: string;
  appSecret?: string;
  userAccessToken?: string;
  pages?: DiscoveredFacebookPage[];
}): Promise<{
  ok: boolean;
  syncedCount: number;
  destinations: SocialDestination[];
}> {
  const { data } = await publicApi.post<{
    ok: boolean;
    syncedCount: number;
    destinations: SocialDestination[];
  }>("/facebook/pages/sync", payload ?? {});
  return {
    ...data,
    destinations: data.destinations ?? [],
  };
}

// --- Destination Groups ---
export async function listDestinationGroups(): Promise<DestinationGroup[]> {
  const { data } = await publicApi.get<{ groups: DestinationGroup[] }>("/destination-groups");
  return data.groups ?? [];
}

export async function saveDestinationGroup(group: Partial<DestinationGroup>): Promise<DestinationGroup> {
  const { data } = await publicApi.post<{ group: DestinationGroup }>("/destination-groups", group);
  return data.group;
}

export async function deleteDestinationGroup(id: string): Promise<void> {
  await publicApi.delete(`/destination-groups/${encodeURIComponent(id)}`);
}

// --- Multi-Destination Campaigns ---
export async function listCampaigns(): Promise<PublishCampaign[]> {
  const { data } = await publicApi.get<{ campaigns: PublishCampaign[] }>("/campaigns");
  return data.campaigns ?? [];
}

export async function createCampaign(payload: {
  projectSlug: string;
  title: string;
  baseCaption: string;
  firstComment?: string;
  useThumbnail?: boolean;
  destinationIds: string[];
  platformOverrides?: Record<string, PlatformOverride>;
  publishNow: boolean;
  scheduledAt?: string;
  requireApproval?: boolean;
}): Promise<PublishCampaign> {
  const { data } = await publicApi.post<{ campaign: PublishCampaign }>("/campaigns", payload);
  return data.campaign;
}

export async function approveCampaign(id: string): Promise<void> {
  await publicApi.post(`/campaigns/${encodeURIComponent(id)}/approve`);
}

export async function cancelCampaign(id: string): Promise<void> {
  await publicApi.post(`/campaigns/${encodeURIComponent(id)}/cancel`);
}

export async function retryCampaignFailed(id: string, jobId?: string): Promise<{ retried: number }> {
  const path = jobId
    ? `/campaigns/${encodeURIComponent(id)}/jobs/${encodeURIComponent(jobId)}/retry`
    : `/campaigns/${encodeURIComponent(id)}/retry-failed`;
  const { data } = await publicApi.post<{ retried: number }>(path);
  return data;
}

// --- Automation & Cambodia Research ---
export async function getAutomationState(): Promise<{
  config: AutomationConfig;
  runs: AutomationRun[];
  autoGenLive?: AutoGenLiveState;
}> {
  const { data } = await publicApi.get<{
    config: AutomationConfig;
    runs: AutomationRun[];
    autoGenLive?: AutoGenLiveState;
  }>("/automation/config");
  return {
    config: data.config,
    runs: data.runs ?? [],
    autoGenLive: data.autoGenLive,
  };
}

export async function runAutoGenNow(payload?: {
  niche?: string;
  style?: string;
}): Promise<{ ok: boolean; live: AutoGenLiveState }> {
  const { data } = await publicApi.post<{ ok: boolean; live: AutoGenLiveState }>(
    "/automation/auto-gen/run",
    payload ?? {},
  );
  return data;
}

export async function getAutoGenStatus(): Promise<{
  live: AutoGenLiveState;
  jobLog: string;
}> {
  const { data } = await publicApi.get<{ live: AutoGenLiveState; jobLog?: string }>(
    "/automation/auto-gen/status",
  );
  return { live: data.live, jobLog: data.jobLog ?? "" };
}

export async function saveAutomationConfig(cfg: AutomationConfig): Promise<AutomationConfig> {
  const { data } = await publicApi.put<{ config: AutomationConfig }>("/automation/config", cfg);
  return data.config;
}

export async function pauseAutomation(): Promise<AutomationConfig> {
  const { data } = await publicApi.post<{ config: AutomationConfig }>("/automation/pause");
  return data.config;
}

export async function resumeAutomation(): Promise<AutomationConfig> {
  const { data } = await publicApi.post<{ config: AutomationConfig }>("/automation/resume");
  return data.config;
}

export async function emergencyStopAutomation(): Promise<{
  ok: boolean;
  config: AutomationConfig;
  canceledJobId?: string;
  detail: string;
}> {
  const { data } = await publicApi.post<{
    ok: boolean;
    config: AutomationConfig;
    canceledJobId?: string;
    detail: string;
  }>("/automation/emergency-stop");
  return data;
}

export async function researchCambodiaTopics(niche: string): Promise<{
  source: string;
  ideas: ResearchTopicIdea[];
}> {
  const { data } = await publicApi.post<{ source: string; ideas: ResearchTopicIdea[] }>(
    "/research/cambodia-topics",
    { niche },
  );
  return { source: data.source, ideas: data.ideas ?? [] };
}

export async function listResearchTopics(): Promise<ResearchTopicIdea[]> {
  const { data } = await publicApi.get<{ topics: ResearchTopicIdea[] }>("/research/topics");
  return data.topics ?? [];
}

export async function updateResearchTopicStatus(
  id: string,
  status: "new" | "saved" | "used" | "dismissed",
): Promise<void> {
  await publicApi.patch(`/research/topics/${encodeURIComponent(id)}`, { status });
}

// --- Dashboard Summary & Analytics ---
export async function getDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await publicApi.get<DashboardSummary>("/dashboard/summary");
  return data;
}

export async function getCachedAnalytics(platform = "all"): Promise<AnalyticsResponse> {
  const { data } = await publicApi.get<AnalyticsResponse>("/analytics", {
    params: platform !== "all" ? { platform } : undefined,
  });
  return data;
}

export async function syncAnalyticsFromAPIs(): Promise<{
  syncedCount: number;
  warnings?: string[];
  snapshots: AnalyticsSnapshot[];
}> {
  const { data } = await publicApi.post<{
    syncedCount: number;
    warnings?: string[];
    snapshots: AnalyticsSnapshot[];
  }>("/analytics/sync");
  return data;
}

// --- Audit Logs (SQLite) ---
export interface AuditLogEntry {
  id: number;
  platform: string;
  action: string;
  projectSlug: string;
  destinationId?: string;
  destinationName?: string;
  remoteId: string;
  title: string;
  status: string;
  detail: string;
  errorMessage?: string;
  createdAt: string;
}

export async function searchAuditLogs(params: {
  q?: string;
  platform?: string;
  action?: string;
  status?: string;
  limit?: number;
}): Promise<{ logs: AuditLogEntry[]; dbPath: string }> {
  const { data } = await publicApi.get<{ logs: AuditLogEntry[]; dbPath: string }>(
    "/audit-logs",
    {
      params: {
        q: params.q || undefined,
        platform: params.platform && params.platform !== "all" ? params.platform : undefined,
        action: params.action && params.action !== "all" ? params.action : undefined,
        status: params.status && params.status !== "all" ? params.status : undefined,
        limit: params.limit ?? 200,
      },
    },
  );
  return { logs: data.logs ?? [], dbPath: data.dbPath ?? "studio/studio.db" };
}

// --- Official Platform API Capabilities & Post Management ---
export interface JobCapabilities {
  canEditRemote: boolean;
  canDeleteRemote: boolean;
  canRefresh: boolean;
  reason?: string;
}

/**
 * Strictly reflects verified official platform API support.
 * Unsupported actions MUST NEVER be shown as available.
 */
export function getJobCapabilities(job: CampaignJob): JobCapabilities {
  const isRemote =
    (job.status === "published" || job.status === "scheduled_remote") &&
    Boolean(job.remotePostId);

  if (!isRemote) {
    return {
      canEditRemote: false,
      canDeleteRemote: true,
      canRefresh: false,
      reason: "Scheduled locally (not yet sent to platform)",
    };
  }

  switch (job.platform) {
    case "youtube":
      return {
        canEditRemote: true,
        canDeleteRemote: true,
        canRefresh: true,
      };
    case "telegram":
      return {
        canEditRemote: true,
        canDeleteRemote: true,
        canRefresh: false,
        reason: "Telegram Bot API supports caption edit & delete; no status polling endpoint.",
      };
    case "facebook": {
      const isFeedPost = job.remotePostId.includes("_");
      return {
        canEditRemote: isFeedPost,
        canDeleteRemote: isFeedPost,
        canRefresh: true,
        reason: isFeedPost
          ? undefined
          : "Meta Graph API does not allow editing or deleting Facebook Reels after upload (manage in Meta Business Suite).",
      };
    }
    case "instagram":
      return {
        canEditRemote: false,
        canDeleteRemote: false,
        canRefresh: true,
        reason: "Instagram Graph API does not support editing or deleting published Reels (manage in Instagram app).",
      };
    case "tiktok":
      return {
        canEditRemote: false,
        canDeleteRemote: false,
        canRefresh: true,
        reason: "TikTok Content Posting API v2 does not support editing or deleting published videos (manage in TikTok app).",
      };
    default:
      return {
        canEditRemote: false,
        canDeleteRemote: false,
        canRefresh: false,
      };
  }
}

export async function editCampaign(
  id: string,
  payload: {
    title?: string;
    baseCaption?: string;
    firstComment?: string;
    scheduledAt?: string;
  },
): Promise<{
  ok: boolean;
  id: string;
  syncedPlatforms?: string[];
  warnings?: string[];
}> {
  const { data } = await publicApi.put<{
    ok: boolean;
    id: string;
    syncedPlatforms?: string[];
    warnings?: string[];
  }>(`/campaigns/${encodeURIComponent(id)}`, payload);
  return data;
}

export async function deleteCampaign(id: string): Promise<void> {
  await publicApi.delete(`/campaigns/${encodeURIComponent(id)}`);
}

export async function editCampaignJob(
  campaignId: string,
  jobId: string,
  payload: { title?: string; caption?: string; privacyStatus?: string },
): Promise<{ ok: boolean; detail?: string }> {
  const { data } = await publicApi.put<{ ok: boolean; detail?: string }>(
    `/campaigns/${encodeURIComponent(campaignId)}/jobs/${encodeURIComponent(jobId)}`,
    payload,
  );
  return data;
}

export async function deleteCampaignJob(
  campaignId: string,
  jobId: string,
): Promise<{ ok: boolean; detail?: string }> {
  const { data } = await publicApi.delete<{ ok: boolean; detail?: string }>(
    `/campaigns/${encodeURIComponent(campaignId)}/jobs/${encodeURIComponent(jobId)}`,
  );
  return data;
}

export async function refreshCampaignJobStatus(
  campaignId: string,
  jobId: string,
): Promise<{ ok: boolean; status: string; remoteUrl?: string; detail?: string }> {
  const { data } = await publicApi.post<{
    ok: boolean;
    status: string;
    remoteUrl?: string;
    detail?: string;
  }>(
    `/campaigns/${encodeURIComponent(campaignId)}/jobs/${encodeURIComponent(jobId)}/refresh`,
  );
  return data;
}

export async function editFacebookPost(
  postId: string,
  message: string,
): Promise<{ ok: boolean }> {
  const { data } = await publicApi.put<{ ok: boolean }>(
    `/facebook/posts/${encodeURIComponent(postId)}`,
    { message },
  );
  return data;
}

export async function editYouTubeVideo(
  videoId: string,
  payload: { title: string; description: string; privacyStatus?: string },
): Promise<{ ok: boolean }> {
  const { data } = await publicApi.put<{ ok: boolean }>(
    `/youtube/videos/${encodeURIComponent(videoId)}`,
    payload,
  );
  return data;
}

// --- MMO 1-Click Bulk Native Scheduling ---
export interface MMOUnscheduledProject {
  slug: string;
  name: string;
  series: string;
  sizeBytes: number;
  hasThumbnail: boolean;
  thumbnailUrl?: string;
  hasPost: boolean;
  createdAt?: string;
  postedPlatforms?: string[];
  postedStatus?: string;
}

export interface MMOAlreadyPostedProject {
  slug: string;
  name: string;
  status: "published" | "scheduled" | string;
  platforms: string[];
  hasThumbnail: boolean;
  thumbnailUrl?: string;
}

export async function getMMOUnscheduled(): Promise<{
  totalVideos: number;
  unscheduledCount: number;
  alreadyPostedCount: number;
  projects: MMOUnscheduledProject[];
  allVideos: MMOUnscheduledProject[];
  alreadyPosted: MMOAlreadyPostedProject[];
}> {
  const { data } = await publicApi.get<{
    totalVideos: number;
    unscheduledCount: number;
    alreadyPostedCount?: number;
    projects: MMOUnscheduledProject[];
    allVideos?: MMOUnscheduledProject[];
    alreadyPosted?: MMOAlreadyPostedProject[];
  }>("/mmo/unscheduled");
  return {
    totalVideos: data.totalVideos ?? 0,
    unscheduledCount: data.unscheduledCount ?? 0,
    alreadyPostedCount: data.alreadyPostedCount ?? (data.alreadyPosted?.length ?? 0),
    projects: data.projects ?? [],
    allVideos: data.allVideos ?? data.projects ?? [],
    alreadyPosted: data.alreadyPosted ?? [],
  };
}

export async function mmoBulkSchedule(payload: {
  destinationIds?: string[];
  videosPerDay?: 1 | 2;
  times?: string[];
  maxVideos?: number;
  projectSlugs?: string[];
  youtubePlaylistId?: string;
}): Promise<{
  ok: boolean;
  scheduled: number;
  campaigns: PublishCampaign[];
  message: string;
}> {
  const { data } = await publicApi.post<{
    ok: boolean;
    scheduled: number;
    campaigns: PublishCampaign[];
    message: string;
  }>("/mmo/bulk-schedule", payload);
  return data;
}

// --- User & AI Agent Activity + Feature Usage Telemetry ---
export interface ActivityLogEntry {
  id: number;
  actor: "user" | "ai_agent" | "system" | string;
  eventType: "page_view" | "ui_action" | "api_call" | string;
  feature: string;
  action: string;
  path: string;
  method: string;
  statusCode: number;
  durationMs: number;
  metaJson: string;
  createdAt: string;
}

export interface FeatureUsageStat {
  feature: string;
  label: string;
  route: string;
  category: "core" | "tool" | string;
  totalEvents: number;
  pageViews: number;
  apiCalls: number;
  uiActions: number;
  userEvents: number;
  agentEvents: number;
  errorCount: number;
  lastUsedAt: string;
  recommendation:
    | "improve_high_usage"
    | "fix_errors"
    | "keep"
    | "low_usage"
    | "unused_delete_candidate"
    | string;
  reason: string;
}

export function trackActivity(payload: {
  feature: string;
  action: string;
  eventType?: "page_view" | "ui_action";
  path?: string;
  meta?: Record<string, unknown>;
}): void {
  void publicApi
    .post("/activity", {
      actor: "user",
      eventType: payload.eventType ?? "ui_action",
      feature: payload.feature,
      action: payload.action,
      path: payload.path ?? window.location.pathname,
      meta: payload.meta,
    })
    .catch(() => {
      // Telemetry is fire-and-forget; never interrupt UX
    });
}

export async function listActivityLogs(params: {
  days?: number;
  feature?: string;
  actor?: string;
  eventType?: string;
  q?: string;
  limit?: number;
}): Promise<{ logs: ActivityLogEntry[]; dbPath: string }> {
  const { data } = await publicApi.get<{ logs: ActivityLogEntry[]; dbPath: string }>(
    "/activity",
    {
      params: {
        days: params.days ?? 30,
        feature: params.feature && params.feature !== "all" ? params.feature : undefined,
        actor: params.actor && params.actor !== "all" ? params.actor : undefined,
        eventType:
          params.eventType && params.eventType !== "all" ? params.eventType : undefined,
        q: params.q || undefined,
        limit: params.limit ?? 200,
      },
    },
  );
  return { logs: data.logs ?? [], dbPath: data.dbPath ?? "studio/studio.db" };
}

export async function getActivitySummary(days = 30): Promise<{
  dbPath: string;
  days: number;
  totalEvents: number;
  features: FeatureUsageStat[];
  agentBrief: string;
}> {
  const { data } = await publicApi.get<{
    dbPath: string;
    days: number;
    totalEvents: number;
    features: FeatureUsageStat[];
    agentBrief: string;
  }>("/activity/summary", { params: { days } });
  return {
    dbPath: data.dbPath ?? "studio/studio.db",
    days: data.days ?? days,
    totalEvents: data.totalEvents ?? 0,
    features: data.features ?? [],
    agentBrief: data.agentBrief ?? "",
  };
}

export async function clearActivityLogs(): Promise<void> {
  await publicApi.delete("/activity");
}
