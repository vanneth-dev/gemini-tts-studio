import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Check,
  Copy,
  Download,
  FileCode,
  FileText,
  Film,
  FolderKanban,
  FolderOpen,
  MessageSquareText,
  RotateCcw,
  Search,
  Send,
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

type AssetTab = "video" | "post" | "storyboard" | "captions";

const ASSET_TABS: ReadonlyArray<{
  id: AssetTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "video", label: "Video Preview", icon: Film },
  { id: "post", label: "post.txt", icon: MessageSquareText },
  { id: "storyboard", label: "storyboard.json", icon: FileCode },
  { id: "captions", label: "captions.srt", icon: FileText },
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

  const renderedCount = useMemo(
    () => projects.filter((p) => p.hasVideo).length,
    [projects],
  );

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
      { id: "all", label: "All", count: projects.length },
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

  const renderPreviewContent = (): React.ReactNode => {
    if (tab !== "video") {
      let fileLabel = "post.txt";
      let copyLabel = "Copy Post";
      if (tab === "storyboard") {
        fileLabel = "storyboard.json";
        copyLabel = "Copy JSON";
      } else if (tab === "captions") {
        fileLabel = "captions.srt";
        copyLabel = "Copy SRT";
      }

      if (!assetAvailable) {
        return (
          <div className="py-14 text-center text-xs text-[var(--studio-muted)] bg-[var(--studio-surface-subtle)] rounded-[3px] border border-[var(--studio-border)]">
            {assetText}
          </div>
        );
      }

      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)]">
            <span className="text-xs font-mono font-medium text-[var(--studio-secondary)]">
              {fileLabel}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyText(assetText, "asset")}
              className="h-7 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] transition-colors"
            >
              {copiedKey === "asset" ? (
                <Check className="h-3.5 w-3.5 text-[var(--studio-success-ink)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === "asset" ? "Copied" : copyLabel}
            </button>
          </div>
          {tab === "post" ? (
            <div className="p-4 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-ink)] text-[13px] whitespace-pre-wrap leading-relaxed max-h-[calc(100vh-300px)] overflow-auto">
              {assetText}
            </div>
          ) : (
            <pre className="p-4 rounded-[3px] bg-[#0F172A] text-[#F1F5F9] text-xs font-mono overflow-auto max-h-[calc(100vh-300px)] leading-relaxed">
              {assetText}
            </pre>
          )}
        </div>
      );
    }

    if (selectedVideoUrl.length > 0) {
      return (
        <div className="flex justify-center bg-[#0F172A] rounded-[3px] p-3 border border-[var(--studio-border)]">
          <video
            key={selectedVideoUrl}
            controls
            src={selectedVideoUrl}
            className="max-h-[calc(100vh-300px)] rounded-[2px]"
          />
        </div>
      );
    }

    return (
      <div className="py-14 text-center text-xs text-[var(--studio-muted)] bg-[var(--studio-surface-subtle)] rounded-[3px] border border-[var(--studio-border)]">
        No rendered output/video.mp4 found for this project.
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-[3px] bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center shrink-0 mt-0.5">
            <FolderKanban className="h-4.5 w-4.5 text-[#D97706]" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
              Media Library
            </h1>
            <p className="text-[13px] text-[var(--studio-muted)] mt-0.5">
              Browse local projects, preview rendered MP4 reels, and inspect captions or storyboards.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--studio-muted)] tabular-nums">
          <span className="px-2.5 py-1 rounded-[3px] bg-white border border-[var(--studio-border)] font-medium text-[var(--studio-secondary)]">
            {projects.length} projects
          </span>
          <span className="px-2.5 py-1 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] font-medium text-[var(--studio-success-ink)]">
            {renderedCount} rendered MP4
          </span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="lg:col-span-4 studio-card overflow-hidden flex flex-col">
          <div className="p-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] space-y-2.5">
            <div className="flex flex-wrap gap-1">
              {seriesPills.map((pill) => {
                const isActive = seriesFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setSeriesFilter(pill.id)}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded-[2px] border transition-colors ${
                      isActive
                        ? "bg-[var(--studio-indigo-soft)] border-[var(--studio-indigo-border)] text-[var(--studio-indigo-ink)]"
                        : "bg-white border-[var(--studio-border)] text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span className="text-[10px] font-mono tabular-nums opacity-75">
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search projects or series..."
                className="w-full h-8 pl-8 pr-2.5 text-xs rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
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

            <div className="flex items-center justify-between text-[11px] text-[var(--studio-muted)] pt-0.5 tabular-nums">
              <span>
                Showing {filtered.length} of {projects.length}
              </span>
              {hasCustomFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 font-medium text-[var(--studio-primary)] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[var(--studio-border)] overflow-y-auto max-h-[calc(100vh-280px)]">
            {filtered.map((project) => {
              const isSelected = selected?.slug === project.slug;
              const dateLabel = formatShortDate(project.createdAt || project.updatedAt);
              return (
                <button
                  key={project.slug}
                  type="button"
                  onClick={() => handleSelectProject(project)}
                  className={`w-full text-left px-3 py-2.5 transition-colors ${
                    isSelected
                      ? "bg-[var(--studio-indigo-soft)]"
                      : "hover:bg-[var(--studio-surface-subtle)]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        project.hasVideo ? "bg-[#10B981]" : "bg-[#CBD5E1]"
                      }`}
                    />
                    {project.series.length > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide rounded-[2px] bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] shrink-0">
                        {project.series}
                      </span>
                    )}
                    <span
                      className={`text-xs font-semibold truncate ${
                        isSelected
                          ? "text-[var(--studio-indigo-ink)]"
                          : "text-[var(--studio-ink)]"
                      }`}
                    >
                      {project.name || project.slug}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--studio-muted)] mt-1 pl-4 flex items-center justify-between gap-2 tabular-nums">
                    <span className="flex items-center gap-1 min-w-0">
                      <span className="font-mono">
                        {project.hasVideo ? formatBytes(project.sizeBytes) : "Draft"}
                      </span>
                      {project.hasPost && (
                        <span className="px-1 py-0.5 text-[10px] rounded-[2px] bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)]">
                          POST
                        </span>
                      )}
                      {project.hasStoryboard && (
                        <span className="px-1 py-0.5 text-[10px] rounded-[2px] bg-[var(--studio-indigo-soft)] text-[var(--studio-indigo-ink)]">
                          JSON
                        </span>
                      )}
                      {project.hasCaptions && (
                        <span className="px-1 py-0.5 text-[10px] rounded-[2px] bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)]">
                          SRT
                        </span>
                      )}
                    </span>
                    {dateLabel.length > 0 && (
                      <span className="text-[10px] shrink-0">{dateLabel}</span>
                    )}
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="px-4 py-10 text-center">
                <p className="text-xs font-medium text-[var(--studio-ink)]">
                  No matching projects
                </p>
                {hasCustomFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-2 h-7 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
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
            <div className="p-14 text-center">
              <FolderKanban className="h-7 w-7 text-[var(--studio-muted)] mx-auto mb-2 opacity-60" />
              <p className="text-sm font-medium text-[var(--studio-ink)]">
                Select a project to inspect
              </p>
              <p className="text-xs text-[var(--studio-muted)] mt-1">
                Choose any item from the library list to preview its MP4, caption text, or storyboard.
              </p>
            </div>
          ) : (
            <div>
              <div className="p-4 border-b border-[var(--studio-border)] space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {selected.series.length > 0 && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-[2px] bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                          {selected.series}
                        </span>
                      )}
                      <h2 className="text-base font-semibold text-[var(--studio-ink)] truncate">
                        {selected.name || selected.slug}
                      </h2>
                    </div>
                    <p className="text-xs font-mono text-[var(--studio-muted)] mt-1 tabular-nums">
                      studio/projects/{selected.slug}/
                      {selectedDateLabel.length > 0 ? ` · ${selectedDateLabel}` : ""}
                      {selected.hasVideo ? ` · ${formatBytes(selected.sizeBytes)}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {selected.hasVideo && (
                      <button
                        type="button"
                        onClick={() => navigate("/publish")}
                        className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-medium rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white transition-colors"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Publish
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenFolder(selected.slug)}
                      className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] transition-colors"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Open Folder
                    </button>
                    {selectedVideoUrl.length > 0 && (
                      <a
                        href={selectedVideoUrl}
                        download={`${downloadBaseName}.mp4`}
                        className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        MP4
                      </a>
                    )}
                    {selectedCaptionsUrl.length > 0 && (
                      <a
                        href={selectedCaptionsUrl}
                        download={`${downloadBaseName}.srt`}
                        className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        SRT
                      </a>
                    )}
                  </div>
                </div>

                {folderError && (
                  <div className="px-3 py-2 rounded-[3px] bg-[var(--studio-warning-bg)] border border-[var(--studio-warning-border)] text-xs text-[var(--studio-warning-ink)] flex flex-wrap items-center justify-between gap-2">
                    <span>{folderError}</span>
                    {folderCommand && (
                      <button
                        type="button"
                        onClick={() => void handleCopyText(folderCommand, "cmd")}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono rounded-[2px] border border-[var(--studio-warning-border)] bg-white text-[var(--studio-warning-ink)]"
                      >
                        {copiedKey === "cmd" ? (
                          <Check className="h-3 w-3 text-[var(--studio-success-ink)]" />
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
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-left transition-colors"
                  >
                    <span className="text-[11px] font-mono text-[var(--studio-secondary)] truncate">
                      <span className="text-[var(--studio-muted)] mr-1.5">MP4:</span>
                      {selectedVideoPath}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--studio-primary)] shrink-0">
                      {copiedKey === "mp4" ? (
                        <>
                          <Check className="h-3 w-3 text-[var(--studio-success-ink)]" />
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

              <div className="p-4 space-y-3">
                <div
                  role="tablist"
                  aria-label="Project asset tabs"
                  className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)]"
                >
                  {ASSET_TABS.map((t) => {
                    const Icon = t.icon;
                    const active = tab === t.id;
                    return (
                      <button
                        key={t.id}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => setTab(t.id)}
                        className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-[2px] transition-colors ${
                          active
                            ? "bg-[var(--studio-primary)] text-white"
                            : "text-[var(--studio-secondary)] hover:bg-white hover:text-[var(--studio-ink)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {t.label}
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
