import React from "react";
import {
  Film,
  Globe,
  Heart,
  Link2,
  MessageCircle,
  Share2,
  ThumbsUp,
  Youtube,
} from "lucide-react";
import { formatCaptionForPlatform } from "./parsePostTxt";

interface LivePostPreviewProps {
  platform: "facebook" | "youtube";
  fbMode: "reel" | "feed";
  videoUrl: string | null;
  posterUrl?: string;
  title: string;
  caption: string;
  link?: string;
  scheduleSummary: string;
}

export const LivePostPreview: React.FC<LivePostPreviewProps> = ({
  platform,
  fbMode,
  videoUrl,
  posterUrl,
  title,
  caption,
  link,
  scheduleSummary,
}) => {
  const formattedCaption = formatCaptionForPlatform(caption, platform);

  // Facebook Feed Post Preview
  if (platform === "facebook" && fbMode === "feed") {
    return (
      <div className="space-y-2.5">
        <div className="rounded-[4px] border border-[#E5E7EB] bg-white overflow-hidden">
          {/* Post Header */}
          <div className="px-3 py-2.5 flex items-center gap-2.5 border-b border-[#F3F4F6]">
            <div className="h-8 w-8 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center text-xs font-semibold text-[#1D4ED8]">
              FB
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#14171F] leading-tight">
                Your Facebook Page
              </div>
              <div className="text-[11px] text-[#6B7280] flex items-center gap-1 mt-0.5">
                <span>{scheduleSummary}</span>
                <span>·</span>
                <Globe className="h-3 w-3" />
              </div>
            </div>
          </div>

          {/* Body */}
          <div className="px-3 py-3 text-xs text-[#14171F] whitespace-pre-wrap min-h-[96px]">
            {formattedCaption ? (
              formattedCaption
            ) : (
              <span className="text-[#9CA3AF]">
                Your Facebook post text will appear here as you type...
              </span>
            )}
          </div>

          {/* Optional Link Preview */}
          {link?.trim() && (
            <div className="mx-3 mb-3 px-2.5 py-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] flex items-center gap-2 text-[11px] text-[#1D4ED8]">
              <Link2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{link}</span>
            </div>
          )}

          {/* Action Bar */}
          <div className="px-3 py-2 border-t border-[#F3F4F6] flex items-center justify-around text-[11px] text-[#6B7280]">
            <span className="inline-flex items-center gap-1">
              <ThumbsUp className="h-3.5 w-3.5" /> Like
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="h-3.5 w-3.5" /> Comment
            </span>
            <span className="inline-flex items-center gap-1">
              <Share2 className="h-3.5 w-3.5" /> Share
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 9:16 Reels / YouTube Shorts Phone Preview
  const isYouTube = platform === "youtube";
  const displayHeadline = isYouTube
    ? title.trim() || "Your YouTube Short title..."
    : formattedCaption || "Your Reel caption will appear here...";

  return (
    <div className="flex flex-col items-center">
      <div className="w-full max-w-[270px] aspect-[9/16] rounded-[8px] overflow-hidden bg-[#0F1115] border border-[#1F2937] relative flex flex-col justify-between shadow-sm">
        {/* Video or Empty Placeholder */}
        {videoUrl ? (
          <video
            key={videoUrl}
            src={videoUrl}
            poster={posterUrl}
            controls
            playsInline
            preload="metadata"
            className="absolute inset-0 w-full h-full object-contain bg-[#0F1115]"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 text-[#9CA3AF]">
            <Film className="h-8 w-8 mb-2 opacity-60" />
            <p className="text-xs font-medium text-[#F5F7FA]">9:16 Video Preview</p>
            <p className="text-[11px] mt-1">
              Select a rendered project or upload an MP4 to preview here.
            </p>
          </div>
        )}

        {/* Top Badge (pointer-events-none so video controls remain usable) */}
        <div className="relative z-10 pointer-events-none p-2.5 flex items-center justify-between bg-gradient-to-b from-black/70 via-black/30 to-transparent">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] font-medium ${
              isYouTube
                ? "bg-[#DC2626]/90 text-white"
                : "bg-[#3B82F6]/90 text-white"
            }`}
          >
            {isYouTube ? (
              <>
                <Youtube className="h-3 w-3" /> Shorts
              </>
            ) : (
              "Reels"
            )}
          </span>
          <span className="text-[10px] text-white/85 bg-black/50 px-1.5 py-0.5 rounded-[3px]">
            {scheduleSummary}
          </span>
        </div>

        {/* Bottom Caption Overlay (sits above native video controls) */}
        <div className="relative z-10 pointer-events-none px-3 pb-11 pt-8 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11px] font-semibold text-white">
              {isYouTube ? "@yourchannel" : "Your Facebook Page"}
            </div>
            <p className="text-[11px] text-white/90 line-clamp-2 leading-snug">
              {displayHeadline}
            </p>
          </div>

          <div className="flex flex-col items-center gap-2.5 text-white/90 shrink-0">
            <Heart className="h-4 w-4" />
            <MessageCircle className="h-4 w-4" />
            <Share2 className="h-4 w-4" />
          </div>
        </div>
      </div>

      <p className="text-[11px] text-[#6B7280] mt-2 text-center">
        Use video controls to play & check audio before scheduling.
      </p>
    </div>
  );
};
