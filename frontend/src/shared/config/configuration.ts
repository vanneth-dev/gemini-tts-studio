import { env } from "./env";

export const APP_CONFIG = {
  apiBaseUrl: env.apiBaseUrl,
  facebook: {
    graphBaseUrl: env.facebook.graphBaseUrl,
    graphApiVersion: env.facebook.graphApiVersion,
    defaultPageId: env.facebook.defaultPageId,
    endpoints: {
      config: "/facebook/config",
      scheduledPosts: "/facebook/scheduled-posts",
      scheduleFeedPost: "/facebook/posts/schedule",
      scheduleReel: "/facebook/reels/schedule",
      reelStatus: (videoId: string) =>
        `/facebook/reels/status/${encodeURIComponent(videoId)}`,
      deletePost: (postId: string) =>
        `/facebook/posts/${encodeURIComponent(postId)}`,
    },
    limits: {
      minLeadMinutes: 10,
      feedMaxDays: 30,
      reelsMaxDays: 29,
      maxReelsPer24Hours: 30,
    },
  },
  youtube: {
    apiBaseUrl: env.youtube.apiBaseUrl,
    oauthTokenUrl: env.youtube.oauthTokenUrl,
    endpoints: {
      config: "/youtube/config",
      scheduledVideos: "/youtube/scheduled-videos",
      scheduleVideo: "/youtube/videos/schedule",
      deleteVideo: (videoId: string) =>
        `/youtube/videos/${encodeURIComponent(videoId)}`,
      playlists: "/youtube/playlists",
      playlistItems: (playlistId: string) =>
        `/youtube/playlists/${encodeURIComponent(playlistId)}/items`,
      playlistImage: (playlistId: string) =>
        `/youtube/playlists/${encodeURIComponent(playlistId)}/image`,
      deletePlaylist: (playlistId: string) =>
        `/youtube/playlists/${encodeURIComponent(playlistId)}`,
    },
    defaultCategoryId: "28", // Science & Technology
  },
  publish: {
    endpoints: {
      logs: "/publish/logs",
    },
  },
} as const;
