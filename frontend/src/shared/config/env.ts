/**
 * Centralized frontend environment variables (Vite).
 * Keep secret tokens (FACEBOOK_PAGE_ACCESS_TOKEN, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN)
 * strictly in the root `.env` (Go backend only).
 */
export const env = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "/api",
  facebook: {
    graphBaseUrl:
      (import.meta.env.VITE_FACEBOOK_GRAPH_BASE_URL as string | undefined)?.trim() ||
      "https://graph.facebook.com",
    graphApiVersion:
      (import.meta.env.VITE_FACEBOOK_GRAPH_API_VERSION as string | undefined)?.trim() ||
      "v26.0",
    defaultPageId:
      (import.meta.env.VITE_FACEBOOK_PAGE_ID as string | undefined)?.trim() || "",
  },
  youtube: {
    apiBaseUrl:
      (import.meta.env.VITE_YOUTUBE_API_BASE_URL as string | undefined)?.trim() ||
      "https://www.googleapis.com",
    oauthTokenUrl:
      (import.meta.env.VITE_YOUTUBE_OAUTH_TOKEN_URL as string | undefined)?.trim() ||
      "https://oauth2.googleapis.com/token",
  },
} as const;
