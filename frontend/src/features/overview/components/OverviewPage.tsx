import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Clapperboard, Film, FolderKanban, Mic, Sparkles } from "lucide-react";
import {
  VIDEO_STYLES,
  formatBytes,
  type AudioFileItem,
  type StudioConfig,
  type StudioMemory,
  type StudioProject,
} from "../../../shared/types/studio";

interface OverviewPageProps {
  config: StudioConfig | null;
  projects: StudioProject[];
  files: AudioFileItem[];
  memory: StudioMemory | null;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  config,
  projects,
  files,
  memory,
}) => {
  const navigate = useNavigate();
  const renderedVideos = projects.filter((p) => p.hasVideo);
  const activeRules = (memory?.learnedRules ?? []).filter((r) => r.enabled).length;

  const stats = [
    {
      label: "Studio Projects",
      value: String(projects.length),
      sub: `${renderedVideos.length} with rendered MP4`,
      icon: FolderKanban,
    },
    {
      label: "Audio Takes",
      value: String(files.length),
      sub: `${config?.voices.length ?? 0} voices ready`,
      icon: Mic,
    },
    {
      label: "Video Styles",
      value: String(VIDEO_STYLES.length),
      sub: "Includes Three.js & ModernGL 3D",
      icon: Clapperboard,
    },
    {
      label: "Memory Rules",
      value: String(activeRules),
      sub: memory?.autoApply ? "Auto-apply enabled" : "Auto-apply paused",
      icon: Sparkles,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Studio Overview</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Local Khmer TTS, 10-style video engines, and project library.
          </p>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => navigate("/voice")}
            className="px-3 py-1.5 text-xs font-medium rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB]"
          >
            New Voiceover
          </button>
          <button
            type="button"
            onClick={() => navigate("/video")}
            className="px-3 py-1.5 text-xs font-medium rounded-[4px] bg-[#3B82F6] text-white hover:bg-[#2563EB]"
          >
            New Video
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white border border-[#E5E7EB] rounded-[4px] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#6B7280]">{item.label}</span>
                <Icon className="h-3.5 w-3.5 text-[#6B7280]" />
              </div>
              <div className="text-xl font-semibold mt-1 text-[#14171F]">{item.value}</div>
              <div className="text-[11px] text-[#6B7280] mt-0.5">{item.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        <div className="lg:col-span-2 bg-white border border-[#E5E7EB] rounded-[4px] p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold">Recent Video Projects</h3>
            <button
              type="button"
              onClick={() => navigate("/projects")}
              className="text-xs text-[#2563EB] hover:underline flex items-center gap-1"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {projects.length === 0 ? (
            <p className="text-xs text-[#6B7280] py-4 text-center">
              No projects found in studio/projects/ yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F3F4F6]">
              {projects.slice(0, 6).map((project) => (
                <div
                  key={project.slug}
                  className="py-1.5 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Film className="h-3.5 w-3.5 text-[#6B7280] shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {project.series.length > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] shrink-0">
                            {project.series}
                          </span>
                        )}
                        <span className="text-xs font-medium truncate">
                          {project.name || project.slug}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6B7280]">
                        {project.hasVideo ? `MP4 · ${formatBytes(project.sizeBytes)}` : "Draft project"}
                        {project.hasStoryboard ? " · storyboard.json" : ""}
                        {project.hasCaptions ? " · captions.srt" : ""}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${project.slug}`)}
                    className="text-xs px-2 py-1 rounded-[4px] border border-[#E5E7EB] hover:bg-[#F9FAFB] shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3">
          <h3 className="text-xs font-semibold mb-2">Available 3D & 2D Engines</h3>
          <div className="space-y-1.5 text-xs">
            {VIDEO_STYLES.slice(6).map((style) => (
              <div
                key={style.id}
                className="p-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-medium text-[#14171F]">
                    #{style.number} {style.name}
                  </div>
                  <div className="text-[11px] text-[#6B7280]">{style.khmerLabel}</div>
                </div>
                <span className="px-1.5 py-0.5 rounded-[3px] bg-white border border-[#E5E7EB] text-[10px] text-[#4B5563]">
                  {style.engine}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
