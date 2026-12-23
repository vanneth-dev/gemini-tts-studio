import React, { useEffect, useMemo } from "react";
import { Film, Upload } from "lucide-react";
import {
  SearchableSelect,
  type SelectOption,
} from "../../shared/components/SearchableSelect";
import {
  formatBytes,
  type StudioProject,
} from "../../shared/types/studio";

export type VideoPickerSource = "project" | "upload";

interface ProjectVideoPickerProps {
  projects: StudioProject[];
  source: VideoPickerSource;
  onSourceChange: (next: VideoPickerSource) => void;
  selectedSlug: string;
  onSelectSlug: (slug: string) => void;
  uploadFile: File | null;
  onUploadFileChange: (file: File | null) => void;
  accent?: "blue" | "red";
  uploadHint?: string;
}

export const ProjectVideoPicker: React.FC<ProjectVideoPickerProps> = ({
  projects,
  source,
  onSourceChange,
  selectedSlug,
  onSelectSlug,
  uploadFile,
  onUploadFileChange,
  accent = "blue",
  uploadHint = "Choose 9:16 MP4 Video",
}) => {
  const options = useMemo<SelectOption[]>(() => {
    return projects.map((p) => {
      const metaParts = [formatBytes(p.sizeBytes)];
      if (p.series) metaParts.push(`Series: ${p.series}`);
      if (p.styleId) metaParts.push(p.styleId);
      if (p.hasPost) metaParts.push("has post.txt");
      return {
        value: p.slug,
        label: p.slug,
        description: metaParts.join(" · "),
        thumbnailUrl: p.hasThumbnail ? p.thumbnailUrl : undefined,
      };
    });
  }, [projects]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.slug === selectedSlug) ?? null,
    [projects, selectedSlug],
  );

  const uploadObjectUrl = useMemo(() => {
    if (!uploadFile) return null;
    return URL.createObjectURL(uploadFile);
  }, [uploadFile]);

  useEffect(() => {
    return () => {
      if (uploadObjectUrl) {
        URL.revokeObjectURL(uploadObjectUrl);
      }
    };
  }, [uploadObjectUrl]);

  const activeTabClass =
    accent === "red"
      ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] font-medium"
      : "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] font-medium";

  const previewVideoUrl =
    source === "project" ? selectedProject?.videoUrl ?? null : uploadObjectUrl;
  const previewPosterUrl =
    source === "project" && selectedProject?.hasThumbnail
      ? selectedProject.thumbnailUrl
      : undefined;

  return (
    <div className="space-y-2.5">
      {/* Source toggle */}
      <div className="flex items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => onSourceChange("project")}
          className={`px-2.5 py-1 rounded-[4px] border ${
            source === "project"
              ? activeTabClass
              : "bg-white text-[#4B5563] border-[#D1D5DB]"
          }`}
        >
          From Studio Project ({projects.length})
        </button>
        <button
          type="button"
          onClick={() => onSourceChange("upload")}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border ${
            source === "upload"
              ? activeTabClass
              : "bg-white text-[#4B5563] border-[#D1D5DB]"
          }`}
        >
          <Upload className="h-3 w-3" />
          Upload MP4 File
        </button>
      </div>

      {/* Select2 or File Upload */}
      {source === "project" ? (
        <SearchableSelect
          label="Select Rendered Project MP4"
          options={options}
          value={selectedSlug}
          onChange={onSelectSlug}
          placeholder={
            projects.length === 0
              ? "No rendered MP4 projects found"
              : "Select a rendered project..."
          }
          searchPlaceholder="Search project name, series, or style..."
          disabled={projects.length === 0}
        />
      ) : (
        <label className="block">
          <span className="text-xs font-medium text-[#374151]">{uploadHint}</span>
          <input
            type="file"
            accept="video/mp4"
            onChange={(e) => onUploadFileChange(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-xs text-[#374151] file:mr-3 file:py-1.5 file:px-3 file:rounded-[4px] file:border file:border-[#D1D5DB] file:bg-white file:text-xs file:font-medium hover:file:bg-[#F9FAFB]"
          />
        </label>
      )}

      {/* Live Video Preview Card */}
      {previewVideoUrl && (
        <div className="rounded-[4px] border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 flex flex-col sm:flex-row gap-3 items-start">
          <div className="w-full sm:w-[150px] shrink-0 rounded-[4px] overflow-hidden bg-[#0F1115] border border-[#1F2937] flex items-center justify-center">
            <video
              key={previewVideoUrl}
              src={previewVideoUrl}
              poster={previewPosterUrl}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-[266px] object-contain"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5 text-xs">
            <div className="font-medium text-[#14171F] flex items-center gap-1.5 truncate">
              <Film className="h-3.5 w-3.5 text-[#3B82F6] shrink-0" />
              <span className="truncate">
                {source === "project"
                  ? selectedProject?.slug
                  : uploadFile?.name}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="px-1.5 py-0.5 rounded-[3px] bg-white border border-[#E5E7EB] font-mono text-[#374151]">
                {formatBytes(
                  source === "project"
                    ? selectedProject?.sizeBytes ?? 0
                    : uploadFile?.size ?? 0,
                )}
              </span>
              {source === "project" && selectedProject?.styleId && (
                <span className="px-1.5 py-0.5 rounded-[3px] bg-white border border-[#E5E7EB] text-[#4B5563]">
                  {selectedProject.styleId}
                </span>
              )}
              {source === "project" && selectedProject?.hasPost && (
                <span className="px-1.5 py-0.5 rounded-[3px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
                  post.txt auto-loaded
                </span>
              )}
            </div>

            {source === "project" && selectedProject?.videoPath && (
              <p className="text-[11px] font-mono text-[#6B7280] break-all">
                {selectedProject.videoPath}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
