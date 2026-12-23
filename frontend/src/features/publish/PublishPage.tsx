import React from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarClock, Share2, Youtube } from "lucide-react";
import type { StudioProject } from "../../shared/types/studio";
import { FacebookPage } from "../facebook";
import { YouTubePanel } from "../youtube";

interface PublishPageProps {
  projects: StudioProject[];
}

type PublishPlatform = "facebook" | "youtube";

export const PublishPage: React.FC<PublishPageProps> = ({ projects }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get("platform");
  const activePlatform: PublishPlatform = raw === "youtube" ? "youtube" : "facebook";

  const setPlatform = (next: PublishPlatform) => {
    setSearchParams({ platform: next }, { replace: true });
  };

  return (
    <div className="space-y-3 max-w-6xl">
      {/* Platform Switcher Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-[#1D4ED8]" />
          <div>
            <h1 className="text-xs font-semibold text-[#14171F]">
              Social Auto-Publisher
            </h1>
            <p className="text-[11px] text-[#6B7280]">
              Upload once to platform APIs — Facebook & YouTube publish automatically on schedule
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlatform("facebook")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium border transition-colors ${
              activePlatform === "facebook"
                ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                : "bg-white text-[#374151] border-[#D1D5DB] hover:bg-[#F9FAFB]"
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Facebook Pages
          </button>

          <button
            type="button"
            onClick={() => setPlatform("youtube")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium border transition-colors ${
              activePlatform === "youtube"
                ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                : "bg-white text-[#374151] border-[#D1D5DB] hover:bg-[#F9FAFB]"
            }`}
          >
            <Youtube className="h-3.5 w-3.5" />
            YouTube Shorts & Videos
          </button>
        </div>
      </div>

      {activePlatform === "facebook" ? (
        <FacebookPage projects={projects} />
      ) : (
        <YouTubePanel projects={projects} />
      )}
    </div>
  );
};
