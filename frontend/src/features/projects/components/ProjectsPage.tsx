import React, { useEffect, useState } from "react";
import { Download, FileCode, FileText, Film, Search } from "lucide-react";
import { formatBytes, type StudioProject } from "../../../shared/types/studio";
import { fetchProjectTextAsset } from "../services/projectsService";

interface ProjectsPageProps {
  projects: StudioProject[];
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({ projects }) => {
  const [query, setQuery] = useState("");
  const [selectedSlug, setSelectedSlug] = useState<string>(projects[0]?.slug ?? "");
  const [tab, setTab] = useState<"video" | "storyboard" | "captions">("video");
  const [assetText, setAssetText] = useState<string>("");

  const filtered = projects.filter((p) =>
    p.slug.toLowerCase().includes(query.trim().toLowerCase())
  );

  const selected =
    projects.find((p) => p.slug === selectedSlug) ?? filtered[0] ?? null;

  useEffect(() => {
    if (!selected && projects[0]) {
      setSelectedSlug(projects[0].slug);
    }
  }, [projects, selected]);

  useEffect(() => {
    if (!selected || tab === "video") {
      setAssetText("");
      return;
    }
    let active = true;
    const canLoad =
      (tab === "storyboard" && selected.hasStoryboard) ||
      (tab === "captions" && selected.hasCaptions);
    if (!canLoad) {
      setAssetText(`No ${tab} file in this project.`);
      return;
    }
    fetchProjectTextAsset(selected.slug, tab)
      .then((content) => {
        if (active) {
          setAssetText(content);
        }
      })
      .catch(() => {
        if (active) {
          setAssetText(`Unable to load ${tab}.`);
        }
      });
    return () => {
      active = false;
    };
  }, [selected, tab]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Projects & MP4 Player</h2>
        <p className="text-sm text-[#6B7280] mt-0.5">
          Browse studio/projects/, preview rendered MP4s, inspect storyboard.json and Khmer SRT.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-4 flex flex-col">
          <div className="relative mb-3">
            <Search className="h-4 w-4 text-[#9CA3AF] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter projects..."
              className="w-full pl-8 pr-3 py-1.5 text-sm rounded-[4px] border border-[#D1D5DB] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="divide-y divide-[#F3F4F6] overflow-y-auto max-h-[540px]">
            {filtered.map((project) => {
              const isSelected = selected?.slug === project.slug;
              return (
                <button
                  key={project.slug}
                  type="button"
                  onClick={() => {
                    setSelectedSlug(project.slug);
                    setTab("video");
                  }}
                  className={`w-full text-left py-2.5 px-2 rounded-[4px] transition-colors ${
                    isSelected ? "bg-[#EFF6FF]" : "hover:bg-[#F9FAFB]"
                  }`}
                >
                  <div className="text-xs font-semibold truncate text-[#14171F]">
                    {project.slug}
                  </div>
                  <div className="text-[11px] text-[#6B7280] mt-0.5 flex items-center gap-2">
                    <span>{project.hasVideo ? formatBytes(project.sizeBytes) : "No MP4"}</span>
                    {project.hasStoryboard && (
                      <span className="px-1 rounded-[2px] bg-[#EEF2FF] text-[#3730A3]">
                        JSON
                      </span>
                    )}
                    {project.hasCaptions && (
                      <span className="px-1 rounded-[2px] bg-[#FEF9C3] text-[#854D0E]">
                        SRT
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="text-xs text-[#6B7280] py-8 text-center">No matching projects.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white border border-[#E5E7EB] rounded-[4px] p-5">
          {!selected ? (
            <p className="text-sm text-[#6B7280] py-12 text-center">
              Select a project on the left to inspect it.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                <div>
                  <h3 className="text-base font-semibold">{selected.slug}</h3>
                  <p className="text-xs text-[#6B7280]">
                    studio/projects/{selected.slug}/
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selected.videoUrl && (
                    <a
                      href={selected.videoUrl}
                      download={`${selected.slug}.mp4`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] bg-[#3B82F6] text-white hover:bg-[#2563EB]"
                    >
                      <Download className="h-3.5 w-3.5" /> MP4
                    </a>
                  )}
                  {selected.hasCaptions && (
                    <a
                      href={`/api/projects/${encodeURIComponent(selected.slug)}/media/captions`}
                      download={`${selected.slug}.srt`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border border-[#D1D5DB] hover:bg-[#F9FAFB]"
                    >
                      <Download className="h-3.5 w-3.5" /> SRT
                    </a>
                  )}
                </div>
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setTab("video")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border ${
                    tab === "video"
                      ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]"
                      : "bg-white border-[#E5E7EB] text-[#4B5563]"
                  }`}
                >
                  <Film className="h-3.5 w-3.5" /> Video Preview
                </button>
                <button
                  type="button"
                  onClick={() => setTab("storyboard")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border ${
                    tab === "storyboard"
                      ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]"
                      : "bg-white border-[#E5E7EB] text-[#4B5563]"
                  }`}
                >
                  <FileCode className="h-3.5 w-3.5" /> storyboard.json
                </button>
                <button
                  type="button"
                  onClick={() => setTab("captions")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border ${
                    tab === "captions"
                      ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]"
                      : "bg-white border-[#E5E7EB] text-[#4B5563]"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" /> captions.srt
                </button>
              </div>

              {tab === "video" ? (
                selected.videoUrl ? (
                  <div className="flex justify-center bg-[#0F1115] rounded-[4px] p-4">
                    <video
                      key={selected.videoUrl}
                      controls
                      src={selected.videoUrl}
                      className="max-h-[500px] rounded-[2px]"
                    />
                  </div>
                ) : (
                  <div className="py-16 text-center text-sm text-[#6B7280] bg-[#F9FAFB] rounded-[4px] border border-[#E5E7EB]">
                    No rendered output/video.mp4 found for this project.
                  </div>
                )
              ) : (
                <pre className="p-4 rounded-[4px] bg-[#0F1115] text-[#F5F7FA] text-xs overflow-auto max-h-[480px] leading-relaxed">
                  {assetText}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
