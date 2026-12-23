import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Download, FileCode, FileText, Film, Search } from "lucide-react";
import { formatBytes, type StudioProject } from "../../../shared/types/studio";
import { fetchProjectTextAsset, projectMediaUrl } from "../services/projectsService";

interface ProjectsPageProps {
  projects: StudioProject[];
}

interface SeriesPill {
  id: string;
  label: string;
  count: number;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({ projects }) => {
  const params = useParams();
  const navigate = useNavigate();
  const routeSlug = params["*"] ?? "";

  const [query, setQuery] = useState("");
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [tab, setTab] = useState<"video" | "storyboard" | "captions">("video");
  const [assetText, setAssetText] = useState<string>("");

  const seriesPills = useMemo<SeriesPill[]>(() => {
    const seriesCounts = new Map<string, number>();
    let standaloneCount = 0;

    for (const project of projects) {
      if (project.series.length > 0) {
        const prev = seriesCounts.get(project.series) ?? 0;
        seriesCounts.set(project.series, prev + 1);
      } else {
        standaloneCount += 1;
      }
    }

    const pills: SeriesPill[] = [
      { id: "all", label: "All", count: projects.length },
      { id: "standalone", label: "Standalone", count: standaloneCount },
    ];

    const sortedSeries = Array.from(seriesCounts.keys()).sort((a, b) =>
      a.localeCompare(b)
    );
    for (const seriesName of sortedSeries) {
      pills.push({
        id: seriesName,
        label: seriesName,
        count: seriesCounts.get(seriesName) ?? 0,
      });
    }

    return pills;
  }, [projects]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return projects.filter((project) => {
      if (seriesFilter === "standalone") {
        if (project.series.length > 0) {
          return false;
        }
      } else if (seriesFilter !== "all") {
        if (project.series !== seriesFilter) {
          return false;
        }
      }

      if (normalizedQuery.length === 0) {
        return true;
      }
      const inSlug = project.slug.toLowerCase().includes(normalizedQuery);
      const inName = project.name.toLowerCase().includes(normalizedQuery);
      const inSeries = project.series.toLowerCase().includes(normalizedQuery);
      return inSlug || inName || inSeries;
    });
  }, [projects, query, seriesFilter]);

  const selected = useMemo<StudioProject | null>(() => {
    if (routeSlug.length > 0) {
      const matched = projects.find((p) => p.slug === routeSlug);
      if (matched) {
        return matched;
      }
    }
    return filtered[0] ?? null;
  }, [filtered, projects, routeSlug]);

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

  const handleSelectProject = (project: StudioProject): void => {
    setTab("video");
    navigate(`/projects/${project.slug}`);
  };

  const selectedVideoUrl =
    selected && selected.hasVideo ? projectMediaUrl(selected.slug, "video") : "";
  const selectedCaptionsUrl =
    selected && selected.hasCaptions
      ? projectMediaUrl(selected.slug, "captions")
      : "";
  const downloadBaseName = selected ? selected.name || selected.slug : "";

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
          <div className="flex flex-wrap gap-1.5 mb-3">
            {seriesPills.map((pill) => {
              const isActive = seriesFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSeriesFilter(pill.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[4px] border transition-colors ${
                    isActive
                      ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]"
                      : "bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`text-[10px] px-1 py-0.2 rounded-[2px] ${
                      isActive
                        ? "bg-[#DBEAFE] text-[#1E40AF]"
                        : "bg-[#F3F4F6] text-[#6B7280]"
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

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
                  onClick={() => handleSelectProject(project)}
                  className={`w-full text-left py-2.5 px-2 rounded-[4px] transition-colors ${
                    isSelected ? "bg-[#EFF6FF]" : "hover:bg-[#F9FAFB]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {project.series.length > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] shrink-0">
                        {project.series}
                      </span>
                    )}
                    <span className="text-xs font-semibold truncate text-[#14171F]">
                      {project.name || project.slug}
                    </span>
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
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {selected.series.length > 0 && (
                      <span className="px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                        {selected.series}
                      </span>
                    )}
                    <h3 className="text-base font-semibold truncate">
                      {selected.name || selected.slug}
                    </h3>
                  </div>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    studio/projects/{selected.slug}/
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedVideoUrl.length > 0 && (
                    <a
                      href={selectedVideoUrl}
                      download={`${downloadBaseName}.mp4`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] bg-[#3B82F6] text-white hover:bg-[#2563EB]"
                    >
                      <Download className="h-3.5 w-3.5" /> MP4
                    </a>
                  )}
                  {selectedCaptionsUrl.length > 0 && (
                    <a
                      href={selectedCaptionsUrl}
                      download={`${downloadBaseName}.srt`}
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

              {tab === "video" && selectedVideoUrl.length > 0 && (
                <div className="flex justify-center bg-[#0F1115] rounded-[4px] p-4">
                  <video
                    key={selectedVideoUrl}
                    controls
                    src={selectedVideoUrl}
                    className="max-h-[500px] rounded-[2px]"
                  />
                </div>
              )}
              {tab === "video" && selectedVideoUrl.length === 0 && (
                <div className="py-16 text-center text-sm text-[#6B7280] bg-[#F9FAFB] rounded-[4px] border border-[#E5E7EB]">
                  No rendered output/video.mp4 found for this project.
                </div>
              )}
              {tab !== "video" && (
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
