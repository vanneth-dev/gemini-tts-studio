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
  HardDrive,
  MessageSquareText,
  RotateCcw,
  Search,
  Send,
  X,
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
} from "../services/projectsService";

const STATUS_OPTIONS: SelectOption[] = [
  { value: "all", label: "All status" },
  { value: "with_video", label: "With MP4" },
  { value: "with_storyboard", label: "With JSON" },
  { value: "with_captions", label: "With SRT" },
  { value: "draft_only", label: "Draft only" },
];

const SORT_OPTIONS: SelectOption[] = [
  { value: "created_desc", label: "Newest first" },
  { value: "created_asc", label: "Oldest first" },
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

type AssetTab = "video" | "post" | "storyboard" | "captions";

const ASSET_TABS: ReadonlyArray<{
  id: AssetTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "video", label: "Preview", icon: Film },
  { id: "post", label: "Post Caption", icon: MessageSquareText },
  { id: "storyboard", label: "Storyboard", icon: FileCode },
  { id: "captions", label: "Subtitles (SRT)", icon: FileText },
];

function toTimestamp(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatShortDate(iso?: string): string {
  if (!iso) return "";
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "";
  return new Date(parsed).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function matchesStatus(project: StudioProject, status: StatusFilter): boolean {
  if (status === "with_video") return project.hasVideo;
  if (status === "with_storyboard") return project.hasStoryboard;
  if (status === "with_captions") return project.hasCaptions;
  if (status === "draft_only") return !project.hasVideo;
  return true;
}

function compareProjects(
  a: StudioProject,
  b: StudioProject,
  sortBy: SortOption,
): number {
  const aName = a.name || a.slug;
  const bName = b.name || b.slug;

  if (sortBy === "created_desc") {
    const diff =
      toTimestamp(b.createdAt || b.updatedAt) -
      toTimestamp(a.createdAt || a.updatedAt);
    return diff !== 0 ? diff : aName.localeCompare(bName);
  }
  if (sortBy === "created_asc") {
    const diff =
      toTimestamp(a.createdAt || a.updatedAt) -
      toTimestamp(b.createdAt || b.updatedAt);
    return diff !== 0 ? diff : aName.localeCompare(bName);
  }
  if (sortBy === "updated_desc") {
    const diff = toTimestamp(b.updatedAt) - toTimestamp(a.updatedAt);
    return diff !== 0 ? diff : aName.localeCompare(bName);
  }
  if (sortBy === "name_asc") {
    return aName.localeCompare(bName);
  }
  const diff = b.sizeBytes - a.sizeBytes;
  return diff !== 0 ? diff : aName.localeCompare(bName);
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({ projects }) => {
  const params = useParams();
  const navigate = useNavigate();
  const routeSlug = params["*"] ?? "";

  const [query, setQuery] = useState("");
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("created_desc");
  const [tab, setTab] = useState<AssetTab>("video");
  const [assetText, setAssetText] = useState<string>("");
  const [assetAvailable, setAssetAvailable] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<"mp4" | "cmd" | "asset" | null>(null);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [folderCommand, setFolderCommand] = useState<string | null>(null);

  const stats = useMemo(() => {
    let mp4Count = 0;
    let srtCount = 0;
    let totalBytes = 0;
    for (const p of projects) {
      if (p.hasVideo) {
        mp4Count += 1;
        totalBytes += p.sizeBytes;
      }
      if (p.hasCaptions) srtCount += 1;
    }
    return { mp4Count, srtCount, totalBytes };
  }, [projects]);

  const seriesPills = useMemo<SeriesPill[]>(() => {
    const seriesCounts = new Map<string, number>();
    let standaloneCount = 0;

    for (const project of projects) {
      if (project.series.length > 0) {
        seriesCounts.set(project.series, (seriesCounts.get(project.series) ?? 0) + 1);
      } else {
        standaloneCount += 1;
      }
    }

    const pills: SeriesPill[] = [
      { id: "all", label: "All Projects", count: projects.length },
      { id: "standalone", label: "Standalone", count: standaloneCount },
    ];

    const sortedSeries = Array.from(seriesCounts.keys()).sort((a, b) =>
      a.localeCompare(b),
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
        if (project.series.length > 0) return false;
      } else if (seriesFilter !== "all") {
        if (project.series !== seriesFilter) return false;
      }

      if (!matchesStatus(project, statusFilter)) return false;

      if (normalizedQuery.length === 0) return true;
      return (
        project.slug.toLowerCase().includes(normalizedQuery) ||
        project.name.toLowerCase().includes(normalizedQuery) ||
        project.series.toLowerCase().includes(normalizedQuery)
      );
    });

    return [...matched].sort((a, b) => compareProjects(a, b, sortBy));
  }, [projects, query, seriesFilter, statusFilter, sortBy]);

  const selected = useMemo<StudioProject | null>(() => {
    if (routeSlug.length > 0) {
      const matched = projects.find((p) => p.slug === routeSlug);
      if (matched) return matched;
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
    setFolderError(null);
    setFolderCommand(null);
  }, [selected?.slug]);

  const handleSelectProject = (project: StudioProject): void => {
    setTab("video");
    navigate(`/projects/${project.slug}`);
  };

  const handleListKeyDown = (e: React.KeyboardEvent, idx: number): void => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const nextIdx =
      e.key === "ArrowDown"
        ? Math.min(filtered.length - 1, idx + 1)
        : Math.max(0, idx - 1);
    const nextProject = filtered[nextIdx];
    if (nextProject) handleSelectProject(nextProject);
  };

  const handleResetFilters = (): void => {
    setQuery("");
    setSeriesFilter("all");
    setStatusFilter("all");
    setSortBy("created_desc");
  };

  const handleCopyText = async (
    value: string,
    key: "mp4" | "cmd" | "asset",
  ): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      return;
    }
  };

  const handleOpenFolder = (slug: string): void => {
    setFolderError(null);
    setFolderCommand(null);
    void openProjectFolder(slug).then((result) => {
      if (!result.ok) {
        setFolderError(result.error ?? "Unable to open folder.");
        setFolderCommand(result.openCommand ?? null);
      }
    });
  };

  const hasCustomFilters =
    query.trim().length > 0 ||
    seriesFilter !== "all" ||
    statusFilter !== "all" ||
    sortBy !== "created_desc";

  const selectedVideoUrl =
    selected && selected.hasVideo ? projectMediaUrl(selected.slug, "video") : "";
  const selectedCaptionsUrl =
    selected && selected.hasCaptions ? projectMediaUrl(selected.slug, "captions") : "";
  const downloadBaseName = selected ? selected.name || selected.slug : "";
  const selectedDateLabel = selected
    ? formatShortDate(selected.createdAt || selected.updatedAt)
    : "";
  const selectedVideoPath = selected?.videoPath ?? "";

  const hasAssetForTab = (t: AssetTab): boolean => {
    if (!selected) return false;
    if (t === "video") return selected.hasVideo;
    if (t === "post") return Boolean(selected.hasPost);
    if (t === "storyboard") return selected.hasStoryboard;
    return selected.hasCaptions;
  };

  const renderPreviewContent = (): React.ReactNode => {
    if (tab !== "video") {
      let fileLabel = "post.txt";
      let copyLabel = "Copy Caption";
      if (tab === "storyboard") {
        fileLabel = "storyboard.json";
        copyLabel = "Copy JSON";
      } else if (tab === "captions") {
        fileLabel = "captions.srt";
        copyLabel = "Copy SRT";
      }

      if (!assetAvailable) {
        return (
          <div className="py-16 text-center text-xs text-[var(--studio-muted)] bg-[#F8F9FD] rounded-[3px] border border-[var(--studio-border)]">
            {assetText}
          </div>
        );
      }

      return (
        <div className="rounded-[3px] border border-[var(--studio-border)] overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F8F9FD] border-b border-[var(--studio-border)]">
            <span className="text-xs font-mono font-medium text-[var(--studio-secondary)]">
              {fileLabel}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyText(assetText, "asset")}
              className="h-7 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[#EEF2FF] hover:text-[#4338CA] text-[var(--studio-ink)] transition-colors"
            >
              {copiedKey === "asset" ? (
                <Check className="h-3.5 w-3.5 text-[#059669]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === "asset" ? "Copied" : copyLabel}
            </button>
          </div>
          {tab === "post" ? (
            <div className="p-4 bg-white text-[var(--studio-ink)] text-[13px] whitespace-pre-wrap leading-relaxed max-h-[calc(100vh-360px)] overflow-auto">
              {assetText}
            </div>
          ) : (
            <pre className="p-4 bg-[#0F172A] text-[#E2E8F0] text-xs font-mono overflow-auto max-h-[calc(100vh-360px)] leading-relaxed">
              {assetText}
            </pre>
          )}
        </div>
      );
    }

    if (selectedVideoUrl.length > 0) {
      return (
        <div className="flex justify-center items-center bg-[#0B1120] rounded-[3px] p-4 border border-[#1E293B]">
          <video
            key={selectedVideoUrl}
            controls
            src={selectedVideoUrl}
            className="max-h-[calc(100vh-350px)] w-auto rounded-[2px]"
          />
        </div>
      );
    }

    return (
      <div className="py-16 text-center bg-[#F8F9FD] rounded-[3px] border border-[var(--studio-border)]">
        <Film className="h-7 w-7 text-[#94A3B8] mx-auto mb-2" />
        <p className="text-xs font-medium text-[var(--studio-secondary)]">
          No rendered MP4 yet
        </p>
        <p className="text-[11px] text-[var(--studio-muted)] mt-0.5">
          This project folder does not contain an output/video.mp4 file.
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-[3px] bg-[#EEF2FF] border border-[#C7D2FE] flex items-center justify-center shrink-0">
            <Film className="h-4.5 w-4.5 text-[#4F46E5]" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)] leading-tight">
              Projects &amp; Media Library
            </h1>
            <p className="text-xs text-[var(--studio-muted)] mt-0.5">
              Preview rendered MP4 reels, captions, and storyboards from local studio folders.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <div className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--studio-border)] bg-[#F8F9FD] text-[var(--studio-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[#4F46E5]" />
            <strong className="text-[var(--studio-ink)]">{projects.length}</strong> total
          </div>
          <div className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-[3px] border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            <strong>{stats.mp4Count}</strong> MP4
          </div>
          <div className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-[3px] border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]">
            <strong>{stats.srtCount}</strong> SRT
          </div>
          <div className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--studio-border)] bg-white text-[var(--studio-muted)] font-mono">
            <HardDrive className="h-3.5 w-3.5 text-[#0891B2]" />
            {formatBytes(stats.totalBytes)}
          </div>
        </div>
      </header>

      <div className="rounded-[3px] border border-[var(--studio-border)] bg-[#F8F9FD] p-2.5 space-y-2">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by project name, slug, or series..."
              className="w-full h-8 pl-8 pr-8 text-xs rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <SearchableSelect
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as StatusFilter)}
              searchPlaceholder="Filter status..."
              className="w-36"
            />
            <SearchableSelect
              options={SORT_OPTIONS}
              value={sortBy}
              onChange={(val) => setSortBy(val as SortOption)}
              searchPlaceholder="Sort by..."
              className="w-40"
            />
            {hasCustomFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="h-8 px-2.5 inline-flex items-center gap-1 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[#EEF2FF] text-xs font-medium text-[#4F46E5] transition-colors shrink-0"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {seriesPills.map((pill) => {
            const isActive = seriesFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setSeriesFilter(pill.id)}
                className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-[11px] font-medium rounded-[2px] border whitespace-nowrap transition-colors shrink-0 ${
                  isActive
                    ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                    : "bg-white border-[var(--studio-border)] text-[var(--studio-secondary)] hover:border-[#C7D2FE] hover:text-[#4338CA]"
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    isActive ? "text-white/80" : "text-[var(--studio-muted)]"
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="lg:col-span-4 studio-card overflow-hidden">
          <div className="px-3 py-2 border-b border-[var(--studio-border)] bg-[#F8F9FD] flex items-center justify-between text-[11px]">
            <span className="font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
              Library List
            </span>
            <span className="font-mono text-[var(--studio-muted)] tabular-nums">
              {filtered.length} / {projects.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--studio-border)] overflow-y-auto max-h-[calc(100vh-280px)]">
            {filtered.map((project, idx) => {
              const isSelected = selected?.slug === project.slug;
              const dateLabel = formatShortDate(project.createdAt || project.updatedAt);
              return (
                <button
                  key={project.slug}
                  type="button"
                  onClick={() => handleSelectProject(project)}
                  onKeyDown={(e) => handleListKeyDown(e, idx)}
                  className={`w-full text-left px-3 py-2.5 border-l-2 transition-colors ${
                    isSelected
                      ? "bg-[#EEF2FF] border-l-[#4F46E5]"
                      : "bg-white border-l-transparent hover:bg-[#F8F9FD]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      title={project.hasVideo ? "MP4 ready" : "Draft only"}
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        project.hasVideo ? "bg-[#10B981]" : "bg-[#CBD5E1]"
                      }`}
                    />
                    <span
                      className={`text-[13px] font-medium truncate ${
                        isSelected ? "text-[#3730A3] font-semibold" : "text-[var(--studio-ink)]"
                      }`}
                    >
                      {project.name || project.slug}
                    </span>
                  </div>

                  <div className="mt-1.5 pl-4 flex items-center justify-between gap-2 text-[10px] tabular-nums">
                    <div className="flex items-center gap-1 flex-wrap min-w-0">
                      {project.series.length > 0 && (
                        <span className="px-1.5 py-0.5 font-medium rounded-[2px] bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE] truncate max-w-[110px]">
                          {project.series}
                        </span>
                      )}
                      {project.hasPost && (
                        <span className="px-1 py-0.5 font-mono font-medium rounded-[2px] bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
                          POST
                        </span>
                      )}
                      {project.hasStoryboard && (
                        <span className="px-1 py-0.5 font-mono font-medium rounded-[2px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                          JSON
                        </span>
                      )}
                      {project.hasCaptions && (
                        <span className="px-1 py-0.5 font-mono font-medium rounded-[2px] bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE]">
                          SRT
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[var(--studio-muted)] shrink-0">
                      {project.hasVideo ? formatBytes(project.sizeBytes) : dateLabel}
                    </span>
                  </div>
                </button>
              );
            })}

            {filtered.length === 0 && (
              <div className="px-4 py-12 text-center space-y-2">
                <p className="text-xs font-semibold text-[var(--studio-ink)]">
                  No matching projects
                </p>
                <p className="text-[11px] text-[var(--studio-muted)]">
                  Try another search term or clear your active filters.
                </p>
                {hasCustomFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="h-7 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[#EEF2FF] text-xs font-medium text-[#4F46E5]"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>

        <section className="lg:col-span-8 studio-card overflow-hidden">
          {!selected ? (
            <div className="p-16 text-center">
              <Film className="h-8 w-8 text-[#CBD5E1] mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-[var(--studio-ink)]">
                Select a project to inspect
              </p>
              <p className="text-xs text-[var(--studio-muted)] mt-1">
                Pick any item on the left to watch its MP4 or inspect its caption and storyboard.
              </p>
            </div>
          ) : (
            <div>
              <div className="p-4 border-b border-[var(--studio-border)] space-y-3 bg-white">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          selected.hasVideo ? "bg-[#10B981]" : "bg-[#CBD5E1]"
                        }`}
                      />
                      <h2 className="text-base font-semibold text-[var(--studio-ink)] truncate">
                        {selected.name || selected.slug}
                      </h2>
                      {selected.series.length > 0 && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-[2px] bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE]">
                          {selected.series}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--studio-muted)] font-mono tabular-nums">
                      <span>{selected.slug}</span>
                      {selectedDateLabel.length > 0 && <span>· {selectedDateLabel}</span>}
                      {selected.hasVideo && (
                        <span className="text-[#047857] font-medium">
                          · {formatBytes(selected.sizeBytes)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {selected.hasVideo && (
                      <button
                        type="button"
                        onClick={() => navigate("/publish")}
                        className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-medium rounded-[3px] bg-[#4F46E5] hover:bg-[#4338CA] text-white transition-colors"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Publish Reel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenFolder(selected.slug)}
                      className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[#F8F9FD] text-[var(--studio-ink)] transition-colors"
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-[#0D9488]" />
                      Folder
                    </button>
                    {selectedVideoUrl.length > 0 && (
                      <a
                        href={selectedVideoUrl}
                        download={`${downloadBaseName}.mp4`}
                        className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[#F8F9FD] text-[var(--studio-ink)] transition-colors"
                      >
                        <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                        MP4
                      </a>
                    )}
                    {selectedCaptionsUrl.length > 0 && (
                      <a
                        href={selectedCaptionsUrl}
                        download={`${downloadBaseName}.srt`}
                        className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[#F8F9FD] text-[var(--studio-ink)] transition-colors"
                      >
                        <Download className="h-3.5 w-3.5 text-[#6D28D9]" />
                        SRT
                      </a>
                    )}
                  </div>
                </div>

                {folderError && (
                  <div className="px-3 py-2 rounded-[3px] bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C] flex flex-wrap items-center justify-between gap-2">
                    <span>{folderError}</span>
                    {folderCommand && (
                      <button
                        type="button"
                        onClick={() => void handleCopyText(folderCommand, "cmd")}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono rounded-[2px] border border-[#FECDD3] bg-white text-[#BE123C]"
                      >
                        {copiedKey === "cmd" ? (
                          <Check className="h-3 w-3 text-[#059669]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedKey === "cmd" ? "Copied" : folderCommand}
                      </button>
                    )}
                  </div>
                )}

                {selectedVideoPath.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCopyText(selectedVideoPath, "mp4")}
                    title="Click to copy MP4 path"
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-[3px] bg-[#F8F9FD] border border-[var(--studio-border)] hover:border-[#C7D2FE] text-left transition-colors"
                  >
                    <span className="text-[11px] font-mono text-[var(--studio-secondary)] truncate">
                      {selectedVideoPath}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4F46E5] shrink-0">
                      {copiedKey === "mp4" ? (
                        <>
                          <Check className="h-3 w-3 text-[#059669]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy Path
                        </>
                      )}
                    </span>
                  </button>
                )}
              </div>

              <div className="p-4 space-y-3 bg-white">
                <div
                  role="tablist"
                  aria-label="Project asset tabs"
                  className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-[3px] bg-[#F8F9FD] border border-[var(--studio-border)]"
                >
                  {ASSET_TABS.map((t) => {
                    const Icon = t.icon;
                    const active = tab === t.id;
                    const available = hasAssetForTab(t.id);
                    return (
                      <button
                        key={t.id}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => setTab(t.id)}
                        className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[2px] transition-colors ${
                          active
                            ? "bg-[#4F46E5] text-white"
                            : "text-[var(--studio-secondary)] hover:bg-white hover:text-[var(--studio-ink)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{t.label}</span>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            available
                              ? active
                                ? "bg-[#A7F3D0]"
                                : "bg-[#10B981]"
                              : active
                                ? "bg-white/40"
                                : "bg-[#CBD5E1]"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                {renderPreviewContent()}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
