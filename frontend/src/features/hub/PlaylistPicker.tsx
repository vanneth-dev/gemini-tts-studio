import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { PlatformIcon } from "../../shared/components/PlatformIcon";
import { extractErrorMessage } from "../../shared/types/studio";
import {
  listFacebookPlaylists,
  type FacebookPlaylistItem,
} from "../facebook/api";
import {
  createYouTubePlaylist,
  listYouTubePlaylists,
  type YouTubePlaylistItem,
} from "../youtube/api";

interface PlaylistPickerProps {
  hasYouTube: boolean;
  hasFacebook: boolean;
  youtubePlaylistId: string;
  onYouTubePlaylistChange: (playlistId: string) => void;
}

export const PlaylistPicker: React.FC<PlaylistPickerProps> = ({
  hasYouTube,
  hasFacebook,
  youtubePlaylistId,
  onYouTubePlaylistChange,
}) => {
  const [ytPlaylists, setYtPlaylists] = useState<YouTubePlaylistItem[]>([]);
  const [loadingYt, setLoadingYt] = useState(false);
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newPrivacy, setNewPrivacy] = useState<"public" | "unlisted" | "private">("public");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  const [fbPlaylists, setFbPlaylists] = useState<FacebookPlaylistItem[]>([]);
  const [loadingFb, setLoadingFb] = useState(false);

  const loadYt = useCallback(async () => {
    setLoadingYt(true);
    try {
      const list = await listYouTubePlaylists();
      setYtPlaylists(list);
    } catch {
      setYtPlaylists([]);
    } finally {
      setLoadingYt(false);
    }
  }, []);

  const loadFb = useCallback(async () => {
    setLoadingFb(true);
    try {
      const res = await listFacebookPlaylists();
      setFbPlaylists(res.playlists);
    } catch {
      setFbPlaylists([]);
    } finally {
      setLoadingFb(false);
    }
  }, []);

  useEffect(() => {
    if (hasYouTube) void loadYt();
  }, [hasYouTube, loadYt]);

  useEffect(() => {
    if (hasFacebook) void loadFb();
  }, [hasFacebook, loadFb]);

  if (!hasYouTube && !hasFacebook) return null;

  const handleCreateYouTubePlaylist = async () => {
    const clean = newTitle.trim();
    if (!clean) {
      setCreateError("Enter a playlist title.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    setCreateSuccess(null);
    try {
      const res = await createYouTubePlaylist({
        title: clean,
        privacyStatus: newPrivacy,
      });
      const created = res.playlist;
      setYtPlaylists((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      onYouTubePlaylistChange(created.id);
      setNewTitle("");
      setCreatingOpen(false);
      setCreateSuccess(`Created "${created.title}"`);
      window.setTimeout(() => setCreateSuccess(null), 3000);
    } catch (err) {
      setCreateError(extractErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-2.5 text-xs">
      {hasYouTube && (
        <div className="p-3 rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--studio-secondary)]">
              <PlatformIcon platform="youtube" size={14} />
              YouTube Playlist{" "}
              <span className="font-normal text-[var(--studio-muted)]">(optional)</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setCreatingOpen((v) => !v);
                setCreateError(null);
              }}
              className="h-6 inline-flex items-center gap-1 px-2 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-indigo-soft)] hover:border-[var(--studio-indigo-border)] hover:text-[var(--studio-primary)] text-[11px] font-medium text-[var(--studio-ink)] transition-colors"
            >
              {creatingOpen ? (
                <>
                  <X className="h-3 w-3" />
                  Close
                </>
              ) : (
                <>
                  <Plus className="h-3 w-3" />
                  New Playlist
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={youtubePlaylistId}
              onChange={(e) => onYouTubePlaylistChange(e.target.value)}
              disabled={loadingYt}
              aria-label="YouTube playlist"
              className="flex-1 h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] disabled:opacity-60"
            >
              <option value="">
                {loadingYt ? "Loading playlists..." : "No playlist (standalone video)"}
              </option>
              {ytPlaylists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.title} ({pl.itemCount})
                </option>
              ))}
            </select>
          </div>

          {createSuccess && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--studio-success-ink)]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{createSuccess}</span>
            </div>
          )}

          {creatingOpen && (
            <div className="pt-2 border-t border-[var(--studio-border)] space-y-2">
              {createError && (
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--studio-danger-ink)]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-1.5">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCreateYouTubePlaylist();
                    }
                  }}
                  placeholder="New YouTube playlist title..."
                  className="flex-1 h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                />
                <select
                  value={newPrivacy}
                  onChange={(e) =>
                    setNewPrivacy(e.target.value as "public" | "unlisted" | "private")
                  }
                  aria-label="New playlist privacy"
                  className="h-8 px-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                >
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="private">Private</option>
                </select>
                <button
                  type="button"
                  disabled={creating || !newTitle.trim()}
                  onClick={() => void handleCreateYouTubePlaylist()}
                  className="h-8 inline-flex items-center justify-center gap-1 px-3 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-45 shrink-0"
                >
                  {creating && <Loader2 className="h-3 w-3 animate-spin" />}
                  Create
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {hasFacebook && (
        <div className="p-3 rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--studio-secondary)]">
              <PlatformIcon platform="facebook" size={14} />
              Facebook Reels Playlists
              {!loadingFb && fbPlaylists.length > 0 && (
                <span className="text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
                  ({fbPlaylists.length})
                </span>
              )}
            </span>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-[2px] border border-[var(--studio-border)] bg-white text-[var(--studio-muted)]">
              Meta Business Suite
            </span>
          </div>

          {loadingFb ? (
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--studio-muted)]">
              <Loader2 className="h-3 w-3 animate-spin" />
              Loading Facebook Page playlists...
            </div>
          ) : fbPlaylists.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {fbPlaylists.map((pl) => (
                <span
                  key={pl.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[var(--studio-border)] bg-white text-[11px] text-[var(--studio-ink)]"
                >
                  <span className="truncate max-w-[160px]">{pl.title}</span>
                  <span className="font-mono text-[10px] text-[var(--studio-muted)] tabular-nums">
                    ({pl.itemCount})
                  </span>
                </span>
              ))}
            </div>
          ) : null}

          <p className="text-[11px] text-[var(--studio-muted)]">
            Meta Graph API is read-only for Facebook Reels playlists — create or attach reels in Meta Business Suite (Content → Collections → Playlists).
          </p>
        </div>
      )}
    </div>
  );
};
