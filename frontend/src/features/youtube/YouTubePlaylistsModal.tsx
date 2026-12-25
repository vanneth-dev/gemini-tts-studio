import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  ListPlus,
  ListVideo,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { extractErrorMessage } from "../../shared/types/studio";
import {
  addVideosToYouTubePlaylist,
  createYouTubePlaylist,
  deleteYouTubePlaylist,
  listYouTubePlaylists,
  uploadYouTubePlaylistImage,
  type YouTubePlaylistItem,
} from "./api";

export interface SelectedPlaylistVideo {
  videoId: string;
  title: string;
}

interface YouTubePlaylistsModalProps {
  open: boolean;
  onClose: () => void;
  selectedVideos?: SelectedPlaylistVideo[];
  onCompleted?: (message: string) => void;
}

async function prepareSquarePlaylistImage(
  file: File,
): Promise<{ file: File; previewUrl: string; cropped: boolean }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read selected image file."));
      el.src = objectUrl;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) {
      throw new Error("Selected image has invalid dimensions.");
    }

    const maxDim = Math.max(w, h);
    const needsCrop = Math.abs(w - h) / maxDim > 0.045;
    const isSupportedType =
      file.type === "image/jpeg" || file.type === "image/png";

    if (!needsCrop && isSupportedType && maxDim <= 1400) {
      return { file, previewUrl: objectUrl, cropped: false };
    }

    const side = Math.min(w, h);
    const sx = Math.floor((w - side) / 2);
    const sy = Math.floor((h - side) / 2);
    const targetSize = Math.min(side, 1080);

    const canvas = document.createElement("canvas");
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { file, previewUrl: objectUrl, cropped: false };
    }
    ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

    const outMime = file.type === "image/png" ? "image/png" : "image/jpeg";
    const outExt = outMime === "image/png" ? ".png" : ".jpg";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outMime, 0.92),
    );
    if (!blob) {
      return { file, previewUrl: objectUrl, cropped: false };
    }

    URL.revokeObjectURL(objectUrl);
    const baseName = file.name.replace(/\.[^.]+$/, "") || "playlist-cover";
    const outFile = new File([blob], `${baseName}${outExt}`, { type: outMime });
    const previewUrl = URL.createObjectURL(outFile);
    return { file: outFile, previewUrl, cropped: needsCrop };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export const YouTubePlaylistsModal: React.FC<YouTubePlaylistsModalProps> = ({
  open,
  onClose,
  selectedVideos = [],
  onCompleted,
}) => {
  const [playlists, setPlaylists] = useState<YouTubePlaylistItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [privacyStatus, setPrivacyStatus] = useState<
    "public" | "unlisted" | "private"
  >("public");
  const [creating, setCreating] = useState(false);
  const [addingPlaylistId, setAddingPlaylistId] = useState<string | null>(null);
  const [deletingPlaylistId, setDeletingPlaylistId] = useState<string | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadingImageId, setUploadingImageId] = useState<string | null>(null);
  const [localThumbnails, setLocalThumbnails] = useState<
    Record<string, string>
  >({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetPlaylistRef = useRef<YouTubePlaylistItem | null>(null);
  const localThumbnailsRef = useRef<Record<string, string>>({});
  localThumbnailsRef.current = localThumbnails;

  const loadPlaylists = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listYouTubePlaylists();
      setPlaylists(list);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotice(null);
    setConfirmDeleteId(null);
    void loadPlaylists();
  }, [open, loadPlaylists]);

  useEffect(() => {
    return () => {
      Object.values(localThumbnailsRef.current).forEach((u) =>
        URL.revokeObjectURL(u),
      );
    };
  }, []);

  if (!open) return null;

  const videoIds = selectedVideos.map((v) => v.videoId);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await createYouTubePlaylist({
        title: title.trim(),
        description: description.trim(),
        privacyStatus,
        videoIds: videoIds.length > 0 ? videoIds : undefined,
      });
      setTitle("");
      setDescription("");
      const msg =
        videoIds.length > 0
          ? `Created playlist "${res.playlist.title}" and added ${res.addedCount}/${videoIds.length} video${videoIds.length === 1 ? "" : "s"}.`
          : `Created YouTube playlist "${res.playlist.title}".`;
      setNotice(msg);
      if (res.failedVideos && res.failedVideos.length > 0) {
        setError(
          `${res.failedVideos.length} video(s) could not be added: ${res.failedVideos[0].error}`,
        );
      }
      onCompleted?.(msg);
      await loadPlaylists();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleAddToExisting = async (pl: YouTubePlaylistItem) => {
    if (videoIds.length === 0) return;
    setAddingPlaylistId(pl.id);
    setError(null);
    setNotice(null);
    try {
      const res = await addVideosToYouTubePlaylist(pl.id, videoIds);
      const msg = `Added ${res.addedCount}/${videoIds.length} video${videoIds.length === 1 ? "" : "s"} to "${pl.title}".`;
      setNotice(msg);
      if (res.failedVideos && res.failedVideos.length > 0) {
        setError(
          `${res.failedVideos.length} video(s) failed: ${res.failedVideos[0].error}`,
        );
      }
      onCompleted?.(msg);
      await loadPlaylists();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setAddingPlaylistId(null);
    }
  };

  const handleDelete = async (pl: YouTubePlaylistItem) => {
    setDeletingPlaylistId(pl.id);
    setError(null);
    setNotice(null);
    try {
      await deleteYouTubePlaylist(pl.id);
      setPlaylists((prev) => prev.filter((item) => item.id !== pl.id));
      setConfirmDeleteId(null);
      setNotice(`Deleted playlist "${pl.title}".`);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setDeletingPlaylistId(null);
    }
  };

  const triggerPhotoUpload = (pl: YouTubePlaylistItem) => {
    uploadTargetPlaylistRef.current = pl;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handlePhotoSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const picked = e.target.files?.[0];
    const targetPl = uploadTargetPlaylistRef.current;
    if (!picked || !targetPl) return;

    if (!picked.type.startsWith("image/")) {
      setError("Please select an image file (JPG, PNG, or WebP).");
      return;
    }
    if (picked.size > 20 * 1024 * 1024) {
      setError("Image file must be 20 MB or smaller.");
      return;
    }

    setUploadingImageId(targetPl.id);
    setError(null);
    setNotice(null);

    let previewUrl: string | null = null;
    try {
      const prepared = await prepareSquarePlaylistImage(picked);
      previewUrl = prepared.previewUrl;
      const res = await uploadYouTubePlaylistImage(targetPl.id, prepared.file);

      setLocalThumbnails((prev) => {
        if (prev[targetPl.id]) {
          URL.revokeObjectURL(prev[targetPl.id]);
        }
        return { ...prev, [targetPl.id]: prepared.previewUrl };
      });
      previewUrl = null;

      const cropNote =
        prepared.cropped || res.croppedToSquare
          ? " (auto-cropped to 1:1 square)"
          : "";
      const verb = res.action === "update" ? "Updated" : "Uploaded";
      const msg = `${verb} cover photo for "${targetPl.title}"${cropNote}.`;
      setNotice(msg);
      onCompleted?.(msg);
      void loadPlaylists();
    } catch (err) {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setError(extractErrorMessage(err));
    } finally {
      setUploadingImageId(null);
      uploadTargetPlaylistRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => void handlePhotoSelected(e)}
      />

      <div className="w-full max-w-2xl bg-white border border-[var(--studio-border)] rounded-[3px] overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#E5E7EB] bg-[#FAFAF8] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListVideo className="h-4 w-4 text-[#DC2626]" />
            <h3 className="text-sm font-semibold text-[#14171F]">
              YouTube Playlists
            </h3>
            <span className="text-[11px] text-[#6B7280]">
              Create playlists &amp; organize videos
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#F3F4F6] text-[#6B7280]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Selected Videos Context Banner */}
          {selectedVideos.length > 0 && (
            <div className="p-3 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-xs space-y-1">
              <div className="font-semibold text-[#1E3A8A]">
                Ready to add {selectedVideos.length} YouTube video
                {selectedVideos.length === 1 ? "" : "s"}
              </div>
              <div className="text-[11px] text-[#1D4ED8] line-clamp-2">
                {selectedVideos.map((v) => v.title).join(" · ")}
              </div>
            </div>
          )}

          {/* Feedback */}
          {error && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="flex-1">{error}</span>
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Create Playlist Form */}
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="p-3.5 rounded-md border border-[#E5E7EB] bg-[#FAFAF8] space-y-3 text-xs"
          >
            <div className="font-semibold text-[#14171F] flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5 text-[#DC2626]" />
              Create New Playlist
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="sm:col-span-2 block space-y-1">
                <span className="font-medium text-[#374151]">Title</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Coding for Beginners (Khmer)"
                  className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#2563EB]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-[#374151]">Visibility</span>
                <select
                  value={privacyStatus}
                  onChange={(e) =>
                    setPrivacyStatus(
                      e.target.value as "public" | "unlisted" | "private",
                    )
                  }
                  className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="private">Private</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-medium text-[#374151]">
                Description (optional)
              </span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Series description for your YouTube playlist..."
                className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#2563EB]"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creating || !title.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {creating
                  ? "Creating..."
                  : videoIds.length > 0
                    ? `Create & Add ${videoIds.length} Video${videoIds.length === 1 ? "" : "s"}`
                    : "Create Playlist"}
              </button>
            </div>
          </form>

          {/* Existing Playlists */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#14171F]">
                Your Channel Playlists ({playlists.length})
              </span>
              <button
                type="button"
                onClick={() => void loadPlaylists()}
                disabled={loading}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[11px] text-[#374151] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>

            {loading && playlists.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading YouTube playlists...
              </div>
            ) : playlists.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6B7280] border border-dashed border-[#E5E7EB] rounded-md">
                No playlists found on your YouTube channel yet. Create one above!
              </div>
            ) : (
              <div className="border border-[#E5E7EB] rounded-md divide-y divide-[#F3F4F6]">
                {playlists.map((pl) => {
                  const thumbSrc = localThumbnails[pl.id] || pl.thumbnailUrl;
                  const isUploadingPhoto = uploadingImageId === pl.id;
                  return (
                    <div
                      key={pl.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-[#FAFAF8]"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => triggerPhotoUpload(pl)}
                          disabled={isUploadingPhoto}
                          title="Click to upload playlist cover photo (auto-cropped 1:1)"
                          className="group relative h-11 w-16 rounded overflow-hidden border border-[#E5E7EB] bg-[#F3F4F6] shrink-0 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 disabled:opacity-60"
                        >
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
                              alt=""
                              className="h-full w-full object-cover bg-[#14171F]"
                            />
                          ) : (
                            <div className="h-full w-full text-[#9CA3AF] flex items-center justify-center">
                              <ListVideo className="h-4 w-4" />
                            </div>
                          )}
                          <span
                            className={`absolute inset-0 flex items-center justify-center bg-black/50 text-white transition-opacity ${
                              isUploadingPhoto
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                            }`}
                          >
                            {isUploadingPhoto ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Camera className="h-3.5 w-3.5" />
                            )}
                          </span>
                        </button>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14171F] truncate">
                            {pl.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-[#6B7280]">
                            <span className="capitalize px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#374151]">
                              {pl.privacyStatus}
                            </span>
                            <span>
                              {pl.itemCount} video{pl.itemCount === 1 ? "" : "s"}
                            </span>
                          </div>
                          {pl.description && (
                            <p className="text-[11px] text-[#6B7280] line-clamp-1 mt-0.5">
                              {pl.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {videoIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleAddToExisting(pl)}
                            disabled={addingPlaylistId === pl.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium disabled:opacity-50"
                          >
                            {addingPlaylistId === pl.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <ListPlus className="h-3.5 w-3.5" />
                            )}
                            Add ({videoIds.length})
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => triggerPhotoUpload(pl)}
                          disabled={isUploadingPhoto}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[11px] text-[#374151] disabled:opacity-50"
                          title="Upload custom playlist cover photo (auto-cropped 1:1 for YouTube)"
                        >
                          {isUploadingPhoto ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3.5 w-3.5 text-[#4F46E5]" />
                          )}
                          {isUploadingPhoto ? "Uploading..." : "Photo"}
                        </button>

                        <a
                          href={pl.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[11px] text-[#374151]"
                          title="Open playlist on YouTube"
                        >
                          Open
                          <ExternalLink className="h-3 w-3" />
                        </a>

                        {confirmDeleteId === pl.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDelete(pl)}
                              disabled={deletingPlaylistId === pl.id}
                              className="px-2 py-1.5 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-medium disabled:opacity-50"
                            >
                              {deletingPlaylistId === pl.id ? "..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded border border-[#D1D5DB] bg-white text-[11px] text-[#374151]"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(pl.id)}
                            className="p-1.5 rounded border border-[#E5E7EB] text-[#6B7280] hover:text-[#DC2626] hover:border-[#FECACA]"
                            title="Delete playlist"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
