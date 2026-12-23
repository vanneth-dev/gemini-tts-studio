import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Check,
  Copy,
  Download,
  FileCode,
  FileText,
  Film,
  FolderOpen,
  MessageSquareText,
  RotateCcw,
  Search,
} from "lucide-react";
import { formatBytes, type StudioProject } from "../../../shared/types/studio";
import {
  SearchableSelect,
  type SelectOption,
} from "../../../shared/components/SearchableSelect";
import {
  fetchProjectTextAsset,
  openProjectFolder,
  projectMediaUrl,
  type OpenFolderResult,
} from "../services/projectsService";

const STATUS_OPTIONS: SelectOption[] = [
  { value: "all", label: "All status" },
  { value: "with_video", label: "With MP4" },
  { value: "with_storyboard", label: "With JSON" },
  { value: "with_captions", label: "With SRT" },
  { value: "draft_only", label: "Draft only" },
];

const SORT_OPTIONS: SelectOption[] = [
  { value: "created_desc", label: "Newest created" },
  { value: "created_asc", label: "Oldest created" },
  { value: "updated_desc", label: "Recently updated" },
  { value: "name_asc", label: "Name (A–Z)" },
  { value: "size_desc", label: "Largest MP4" },
];

interface ProjectsPageProps {
  projects: StudioProject[];
}

interface SeriesPill {
  id: string;
  label: string;
  count: number;
}

type StatusFilter =
  | "all"
  | "with_video"
  | "with_storyboard"
  | "with_captions"
  | "draft_only";

type SortOption =
  | "created_desc"
  | "created_asc"
  | "updated_desc"
  | "name_asc"
  | "size_desc";

function toTimestamp(iso?: string): number {
  if (!iso) {
    return 0;
  }
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return 0;
  }
  return parsed;
}

function formatShortDate(iso?: string): string {
  if (!iso) {
    return "";
  }
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return "";
  }
  return new Date(parsed).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function matchesStatus(project: StudioProject, status: StatusFilter): boolean {
  if (status === "with_video") {
    return project.hasVideo;
  } else if (status === "with_storyboard") {
    return project.hasStoryboard;
  } else if (status === "with_captions") {
    return project.hasCaptions;
  } else if (status === "draft_only") {
    return !project.hasVideo;
  } else {
    return true;
  }
}

function compareProjects(
  a: StudioProject,
  b: StudioProject,
  sortBy: SortOption
): number {
  const aName = a.name || a.slug;
  const bName = b.name || b.slug;

  if (sortBy === "created_desc") {
    const diff =
      toTimestamp(b.createdAt || b.updatedAt) -
      toTimestamp(a.createdAt || a.updatedAt);
    if (diff !== 0) {
      return diff;
    }
    return aName.localeCompare(bName);
  } else if (sortBy === "created_asc") {
    const diff =
      toTimestamp(a.createdAt || a.updatedAt) -
      toTimestamp(b.createdAt || b.updatedAt);
    if (diff !== 0) {
      return diff;
    }
    return aName.localeCompare(bName);
  } else if (sortBy === "updated_desc") {
    const diff = toTimestamp(b.updatedAt) - toTimestamp(a.updatedAt);
    if (diff !== 0) {
      return diff;
    }
    return aName.localeCompare(bName);
  } else if (sortBy === "name_asc") {
    return aName.localeCompare(bName);
  } else {
    const diff = b.sizeBytes - a.sizeBytes;
    if (diff !== 0) {
      return diff;
    }
    return aName.localeCompare(bName);
  }
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({ projects }) => {
  const params = useParams();
  const navigate = useNavigate();
  const routeSlug = params["*"] ?? "";

  const [query, setQuery] = useState("");
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("created_desc");
  const [tab, setTab] = useState<"video" | "post" | "storyboard" | "captions">("video");
  const [assetText, setAssetText] = useState<string>("");
  const [assetAvailable, setAssetAvailable] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<"mp4" | "cmd" | "asset" | null>(null);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [folderFeedback, setFolderFeedback] = useState<OpenFolderResult | null>(null);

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
    const matched = projects.filter((project) => {
      if (seriesFilter === "standalone") {
        if (project.series.length > 0) {
          return false;
        }
      } else if (seriesFilter !== "all") {
        if (project.series !== seriesFilter) {
          return false;
        }
      }

      if (!matchesStatus(project, statusFilter)) {
        return false;
      }

      if (normalizedQuery.length === 0) {
        return true;
      }
      const inSlug = project.slug.toLowerCase().includes(normalizedQuery);
      const inName = project.name.toLowerCase().includes(normalizedQuery);
      const inSeries = project.series.toLowerCase().includes(normalizedQuery);
      return inSlug || inName || inSeries;
    });

    return [...matched].sort((a, b) => compareProjects(a, b, sortBy));
  }, [projects, query, seriesFilter, statusFilter, sortBy]);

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
      setAssetAvailable(false);
      return;
    }
    let active = true;
    let canLoad = false;
    let missingLabel: string = tab;
    if (tab === "storyboard") {
      canLoad = selected.hasStoryboard;
      missingLabel = "storyboard.json";
    } else if (tab === "captions") {
      canLoad = selected.hasCaptions;
      missingLabel = "captions.srt";
    } else {
      canLoad = Boolean(selected.hasPost);
      missingLabel = "post.txt";
    }

    if (!canLoad) {
      setAssetAvailable(false);
      setAssetText(`No ${missingLabel} file in this project.`);
      return;
    }
    fetchProjectTextAsset(selected.slug, tab)
      .then((content) => {
        if (active) {
          setAssetAvailable(true);
          setAssetText(content);
        }
      })
      .catch(() => {
        if (active) {
          setAssetAvailable(false);
          setAssetText(`Unable to load ${missingLabel}.`);
        }
      });
    return () => {
      active = false;
    };
  }, [selected, tab]);

  useEffect(() => {
    setFolderFeedback(null);
  }, [selected?.slug]);

  const handleSelectProject = (project: StudioProject): void => {
    setTab("video");
    navigate(`/projects/${project.slug}`);
  };

  const handleResetFilters = (): void => {
    setQuery("");
    setSeriesFilter("all");
    setStatusFilter("all");
    setSortBy("created_desc");
  };

  const handleCopyText = async (
    value: string,
    key: "mp4" | "cmd" | "asset"
  ): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => {
          if (prev === key) {
            return null;
          } else {
            return prev;
          }
        });
      }, 1800);
    } catch {
      return;
    }
  };

  const handleOpenFolder = async (slug: string): Promise<void> => {
    setOpeningFolder(true);
    setFolderFeedback(null);
    try {
      const result = await openProjectFolder(slug);
      setFolderFeedback(result);
      if (result.ok) {
        window.setTimeout(() => {
          setFolderFeedback((prev) => {
            if (prev?.ok) {
              return null;
            } else {
              return prev;
            }
          });
        }, 2500);
      }
    } finally {
      setOpeningFolder(false);
    }
  };

  const hasCustomFilters =
    query.trim().length > 0 ||
    seriesFilter !== "all" ||
    statusFilter !== "all" ||
    sortBy !== "created_desc";

  let selectedVideoUrl = "";
  let selectedCaptionsUrl = "";
  let downloadBaseName = "";
  let selectedDateLabel = "";
  let selectedVideoPath = "";

  if (selected) {
    if (selected.hasVideo) {
      selectedVideoUrl = projectMediaUrl(selected.slug, "video");
    }
    if (selected.hasCaptions) {
      selectedCaptionsUrl = projectMediaUrl(selected.slug, "captions");
    }
    downloadBaseName = selected.name || selected.slug;
    selectedDateLabel = formatShortDate(selected.createdAt || selected.updatedAt);
    selectedVideoPath = selected.videoPath ?? "";
  }

  const renderPreviewContent = (): React.ReactNode => {
    if (tab !== "video") {
      let fileLabel = "post.txt";
      let copyLabel = "Copy Post";
      if (tab === "storyboard") {
        fileLabel = "storyboard.json";
        copyLabel = "Copy Text";
      } else if (tab === "captions") {
        fileLabel = "captions.srt";
        copyLabel = "Copy Text";
      }

      if (!assetAvailable) {
        return (
          <div className="py-12 text-center text-sm text-[#6B7280] bg-[#F9FAFB] rounded-[4px] border border-[#E5E7EB]">
            {assetText}
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
            <span className="text-xs font-medium text-[#374151]">{fileLabel}</span>
            <button
              type="button"
              onClick={() => void handleCopyText(assetText, "asset")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[#14171F]"
            >
              {copiedKey === "asset" ? (
                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === "asset" ? "Copied!" : copyLabel}
            </button>
          </div>
          {tab === "post" ? (
            <div className="p-4 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] text-[#14171F] text-sm whitespace-pre-wrap leading-relaxed max-h-[500px] overflow-auto">
              {assetText}
            </div>
          ) : (
            <pre className="p-4 rounded-[4px] bg-[#0F1115] text-[#F5F7FA] text-xs overflow-auto max-h-[480px] leading-relaxed">
              {assetText}
            </pre>
          )}
        </div>
      );
    }
    if (selectedVideoUrl.length > 0) {
      return (
        <div className="flex justify-center bg-[#0F1115] rounded-[4px] p-4">
          <video
            key={selectedVideoUrl}
            controls
            src={selectedVideoUrl}
            className="max-h-[500px] rounded-[2px]"
          />
        </div>
      );
    }
    return (
      <div className="py-16 text-center text-sm text-[#6B7280] bg-[#F9FAFB] rounded-[4px] border border-[#E5E7EB]">
        No rendered output/video.mp4 found for this project.
      </div>
    );
  };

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

          <div className="relative mb-2.5">
            <Search className="h-4 w-4 text-[#9CA3AF] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter projects..."
              className="w-full pl-8 pr-3 py-1.5 text-sm rounded-[4px] border border-[#D1D5DB] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 mb-2.5">
            <SearchableSelect
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as StatusFilter)}
              searchPlaceholder="Filter status..."
            />
            <SearchableSelect
              options={SORT_OPTIONS}
              value={sortBy}
              onChange={(val) => setSortBy(val as SortOption)}
              searchPlaceholder="Sort by..."
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#6B7280] pb-2 border-b border-[#F3F4F6]">
            <span>
              {filtered.length} of {projects.length} projects
            </span>
            {hasCustomFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
          </div>

          <div className="divide-y divide-[#F3F4F6] overflow-y-auto max-h-[540px]">
            {filtered.map((project) => {
              const isSelected = selected?.slug === project.slug;
              const dateLabel = formatShortDate(project.createdAt || project.updatedAt);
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
                  <div className="text-[11px] text-[#6B7280] mt-0.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span>{project.hasVideo ? formatBytes(project.sizeBytes) : "No MP4"}</span>
                      {project.hasPost && (
                        <span className="px-1 rounded-[2px] bg-[#ECFDF5] text-[#065F46]">
                          POST
                        </span>
                      )}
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
                    </span>
                    {dateLabel.length > 0 && (
                      <span className="text-[10px] text-[#9CA3AF] shrink-0">{dateLabel}</span>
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
              <div className="space-y-2.5 pb-3 border-b border-[#E5E7EB]">
                <div className="flex flex-wrap items-start justify-between gap-2">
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
                      {selectedDateLabel.length > 0 ? ` · ${selectedDateLabel}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedVideoPath.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleCopyText(selectedVideoPath, "mp4")}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#374151]"
                      >
                        {copiedKey === "mp4" ? (
                          <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedKey === "mp4" ? "Copied MP4" : "Copy MP4"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={openingFolder}
                      onClick={() => void handleOpenFolder(selected.slug)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#374151] disabled:opacity-60"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      {openingFolder ? "Opening..." : "Open Folder"}
                    </button>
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

                {folderFeedback && folderFeedback.ok && (
                  <div className="px-2.5 py-1.5 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>Opened in Folder Manager</span>
                  </div>
                )}

                {folderFeedback && !folderFeedback.ok && (
                  <div className="px-2.5 py-2 rounded-[4px] bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex flex-wrap items-center justify-between gap-2">
                    <span>{folderFeedback.error ?? "Unable to open folder."}</span>
                    {folderFeedback.openCommand && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(folderFeedback.openCommand ?? "", "cmd")
                        }
                        className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-mono rounded-[4px] border border-[#F59E0B] bg-white hover:bg-[#FEF3C7] text-[#92400E]"
                      >
                        {copiedKey === "cmd" ? (
                          <Check className="h-3 w-3 text-[#16A34A]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedKey === "cmd" ? "Copied command" : folderFeedback.openCommand}
                      </button>
                    )}
                  </div>
                )}

                {selectedVideoPath.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCopyText(selectedVideoPath, "mp4")}
                    title="Click to copy MP4 path"
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] hover:bg-[#F3F4F6] text-left transition-colors"
                  >
                    <span className="text-[11px] font-mono text-[#374151] truncate">
                      <span className="text-[#6B7280] mr-1.5">MP4:</span>
                      {selectedVideoPath}
                    </span>
                    <span className="text-[10px] text-[#6B7280] shrink-0">
                      {copiedKey === "mp4" ? "Copied" : "Copy"}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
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
                  onClick={() => setTab("post")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border ${
                    tab === "post"
                      ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]"
                      : "bg-white border-[#E5E7EB] text-[#4B5563]"
                  }`}
                >
                  <MessageSquareText className="h-3.5 w-3.5" /> post.txt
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

              {renderPreviewContent()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
