import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { extractErrorMessage } from "../../shared/types/studio";
import {
  SafeDeleteModal,
  type SafeDeleteTarget,
} from "../../shared/components/SafeDeleteModal";
import {
  CardsGridSkeleton,
  KpiValueSkeleton,
} from "../../shared/components/PageLoader";
import {
  checkDestination,
  createDestination,
  deleteDestination,
  deleteDestinationGroup,
  discoverFacebookPages,
  listDestinationGroups,
  listDestinations,
  PLATFORM_META,
  saveDestinationGroup,
  syncFacebookPages,
  updateDestination,
  type DestinationGroup,
  type DiscoveredFacebookPage,
  type SocialDestination,
  type SocialPlatform,
} from "./api";

const PLATFORMS: SocialPlatform[] = [
  "facebook",
  "youtube",
  "telegram",
  "tiktok",
  "instagram",
];

const CREDENTIAL_FIELDS: Record<
  SocialPlatform,
  Array<{ key: string; label: string; placeholder: string; secret?: boolean }>
> = {
  facebook: [
    { key: "pageId", label: "Facebook Page ID", placeholder: "e.g. 104281739281723" },
    { key: "accessToken", label: "Page Access Token", placeholder: "EAAG...", secret: true },
  ],
  youtube: [
    { key: "clientId", label: "Google OAuth Client ID", placeholder: "123456.apps.googleusercontent.com" },
    { key: "clientSecret", label: "Google OAuth Client Secret", placeholder: "GOCSPX-...", secret: true },
    { key: "refreshToken", label: "Channel Refresh Token", placeholder: "1//0g...", secret: true },
  ],
  telegram: [
    { key: "chatId", label: "Channel / Group Chat ID", placeholder: "@mykhmerchannel or -1001234567890" },
    { key: "botToken", label: "Telegram Bot Token (Admin in Channel)", placeholder: "123456789:AAH...", secret: true },
  ],
  tiktok: [
    { key: "accessToken", label: "TikTok OAuth Access Token (video.publish)", placeholder: "act.xxx...", secret: true },
    { key: "publishMode", label: "Publish Mode (direct or inbox)", placeholder: "direct" },
    { key: "privacyLevel", label: "Default Privacy (PUBLIC_TO_EVERYONE or SELF_ONLY)", placeholder: "SELF_ONLY" },
  ],
  instagram: [
    { key: "igUserId", label: "Instagram Professional User ID", placeholder: "1784140..." },
    { key: "accessToken", label: "Meta Graph Access Token (instagram_content_publish)", placeholder: "EAAG...", secret: true },
  ],
};

function statusDotClass(status: string): string {
  if (status === "connected") return "bg-[#10B981]";
  if (status === "needs_reconnect" || status === "error") return "bg-[#E11D48]";
  return "bg-[#F59E0B]";
}

export const AccountsPage: React.FC = () => {
  const [destinations, setDestinations] = useState<SocialDestination[]>([]);
  const [groups, setGroups] = useState<DestinationGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterPlatform, setFilterPlatform] = useState<SocialPlatform | "all">("all");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newPlatform, setNewPlatform] = useState<SocialPlatform>("facebook");
  const [newName, setNewName] = useState("");
  const [newHandle, setNewHandle] = useState("");
  const [newCreds, setNewCreds] = useState<Record<string, string>>({});
  const [savingDest, setSavingDest] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const [fbPages, setFbPages] = useState<DiscoveredFacebookPage[]>([]);
  const [fbLoadingPages, setFbLoadingPages] = useState(false);
  const [fbPagesError, setFbPagesError] = useState<string | null>(null);
  const [fbExchangeNote, setFbExchangeNote] = useState<string | null>(null);
  const [fbSyncing, setFbSyncing] = useState(false);
  const [fbUserTokenOverride, setFbUserTokenOverride] = useState("");

  const [reconnectId, setReconnectId] = useState<string | null>(null);
  const [reconnectCreds, setReconnectCreds] = useState<Record<string, string>>({});
  const [hiddenCredsById, setHiddenCredsById] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [groupFavorite, setGroupFavorite] = useState(true);
  const [groupSelectedIds, setGroupSelectedIds] = useState<string[]>([]);
  const [savingGroup, setSavingGroup] = useState(false);

  const handleCopySecret = async (copyId: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(copyId);
      window.setTimeout(() => setCopiedKey((prev) => (prev === copyId ? null : prev)), 1600);
    } catch {
      return;
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [d, g] = await Promise.all([listDestinations(true), listDestinationGroups()]);
      setDestinations(d);
      setGroups(g);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadFacebookPages = useCallback(
    async (overrideToken?: string) => {
      setFbLoadingPages(true);
      setFbPagesError(null);
      setFbExchangeNote(null);
      try {
        const trimmed = (overrideToken ?? fbUserTokenOverride).trim();
        const res = await discoverFacebookPages(
          trimmed ? { userAccessToken: trimmed } : undefined,
        );
        setFbPages(res.pages);
        if (res.exchanged) {
          setFbExchangeNote(
            `Exchanged token via Meta Graph API (long-lived) · found ${res.pages.length} Page(s)`,
          );
        } else if (res.exchangeWarning) {
          setFbExchangeNote(`Found ${res.pages.length} Page(s) (${res.exchangeWarning})`);
        } else {
          setFbExchangeNote(`Found ${res.pages.length} Page(s) from .env`);
        }
      } catch (err) {
        setFbPages([]);
        setFbPagesError(extractErrorMessage(err));
      } finally {
        setFbLoadingPages(false);
      }
    },
    [fbUserTokenOverride],
  );

  useEffect(() => {
    if (showAddForm && newPlatform === "facebook") {
      void loadFacebookPages();
    }
  }, [showAddForm, newPlatform, loadFacebookPages]);

  const handleSyncFacebookPages = async (selectedPages?: DiscoveredFacebookPage[]) => {
    setFbSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const trimmed = fbUserTokenOverride.trim();
      const res = await syncFacebookPages({
        userAccessToken: trimmed || undefined,
        pages: selectedPages,
      });
      await loadAll();
      if (showAddForm && newPlatform === "facebook") {
        void loadFacebookPages();
      }
      setSuccessMsg(
        `Synced ${res.syncedCount} Facebook Page(s) with AES-256-GCM encrypted never-expiring tokens.`,
      );
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setFbSyncing(false);
    }
  };

  const handleCreateDest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!newName.trim()) {
      setErrorMsg("Account / Page / Channel display name is required.");
      return;
    }
    setSavingDest(true);
    try {
      const accountIdentifier =
        newCreds.pageId || newCreds.chatId || newCreds.igUserId || newHandle || "";
      const created = await createDestination({
        platform: newPlatform,
        name: newName.trim(),
        handle: newHandle.trim(),
        accountIdentifier: accountIdentifier.trim(),
        credentials: newCreds,
        enabled: true,
      });
      setDestinations((prev) => [...prev, created]);
      setNewName("");
      setNewHandle("");
      setNewCreds({});
      setShowAddForm(false);
      setSuccessMsg(`Added "${created.name}" with AES-256-GCM encrypted credentials.`);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSavingDest(false);
    }
  };

  const handleVerify = async (id: string) => {
    setCheckingId(id);
    setErrorMsg(null);
    try {
      const res = await checkDestination(id);
      setDestinations((prev) =>
        prev.map((d) =>
          d.id === id
            ? { ...res.destination, credentials: d.credentials, encryptionSource: d.encryptionSource }
            : d,
        ),
      );
      if (res.ok) {
        setSuccessMsg(`Verified "${res.destination.name}" — ready to publish.`);
      } else {
        setErrorMsg(`Verification failed for "${res.destination.name}": ${res.destination.lastError}`);
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setCheckingId(null);
    }
  };

  const handleToggleEnabled = async (d: SocialDestination) => {
    try {
      const updated = await updateDestination(d.id, { enabled: !d.enabled });
      setDestinations((prev) => prev.map((item) => (item.id === d.id ? updated : item)));
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  const handleSaveReconnect = async (d: SocialDestination) => {
    try {
      const updated = await updateDestination(d.id, { credentials: reconnectCreds });
      setDestinations((prev) => prev.map((item) => (item.id === d.id ? updated : item)));
      setReconnectId(null);
      setReconnectCreds({});
      setSuccessMsg(`Updated encrypted tokens for "${d.name}". Click Verify to confirm.`);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  const requestRemoveDest = (d: SocialDestination) => {
    setDeleteTarget({
      scope: "account",
      title: `Disconnect "${d.name}"?`,
      itemName: `${PLATFORM_META[d.platform].label} · ${d.handle || d.accountIdentifier || d.id}`,
      platformLabel: PLATFORM_META[d.platform].label,
      consequences: [
        "Deletes this destination and its encrypted credentials from local studio.db.",
        "Future scheduled jobs targeting this destination will no longer publish to it.",
      ],
      safeNotes: [
        "Already-published posts on the social platform are NOT deleted.",
        "Your local studio MP4 files are NOT affected.",
      ],
      onConfirm: async () => {
        await deleteDestination(d.id);
        setDestinations((prev) => prev.filter((item) => item.id !== d.id));
        setSuccessMsg(`Removed destination "${d.name}".`);
      },
    });
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim() || groupSelectedIds.length === 0) {
      setErrorMsg("Enter a group name and select at least one destination.");
      return;
    }
    setSavingGroup(true);
    setErrorMsg(null);
    try {
      const created = await saveDestinationGroup({
        name: groupName.trim(),
        description: groupDesc.trim(),
        destinationIds: groupSelectedIds,
        isFavorite: groupFavorite,
      });
      setGroups((prev) => [created, ...prev.filter((g) => g.id !== created.id)]);
      setGroupName("");
      setGroupDesc("");
      setGroupSelectedIds([]);
      setSuccessMsg(`Saved reusable publishing group "${created.name}".`);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSavingGroup(false);
    }
  };

  const requestDeleteGroup = (g: DestinationGroup) => {
    setDeleteTarget({
      scope: "account",
      title: `Delete publishing group "${g.name}"?`,
      itemName: `${g.name} (${g.destinationIds.length} destinations)`,
      consequences: [
        "Removes this saved destination group preset from studio.db.",
      ],
      safeNotes: [
        "Individual connected accounts and pages inside this group remain connected.",
      ],
      onConfirm: async () => {
        await deleteDestinationGroup(g.id);
        setGroups((prev) => prev.filter((item) => item.id !== g.id));
        setSuccessMsg(`Deleted publishing group "${g.name}".`);
      },
    });
  };

  const filtered =
    filterPlatform === "all"
      ? destinations
      : destinations.filter((d) => d.platform === filterPlatform);

  const enabledCount = destinations.filter((d) => d.enabled).length;
  const connectedCount = destinations.filter((d) => d.status === "connected").length;
  const platformCount = new Set(destinations.map((d) => d.platform)).size;

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-[3px] bg-[#F0FDFA] border border-[#99F6E4] flex items-center justify-center shrink-0 mt-0.5">
            <Users className="h-4.5 w-4.5 text-[#0D9488]" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
              Channels &amp; Accounts
            </h1>
            <p className="text-[13px] text-[var(--studio-muted)] mt-0.5">
              Connect Facebook Pages, YouTube, Telegram, TikTok &amp; Instagram accounts with AES-256-GCM encryption.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSyncFacebookPages()}
            disabled={fbSyncing}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-indigo-border)] bg-[var(--studio-indigo-soft)] hover:bg-[#E0E7FF] text-xs font-medium text-[var(--studio-indigo-ink)] disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${fbSyncing ? "animate-spin" : ""}`} />
            {fbSyncing ? "Syncing FB..." : "Sync FB Pages"}
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Reload
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Connect Channel
          </button>
        </div>
      </header>

      <div className="studio-card grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--studio-border)] overflow-hidden">
        <article className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
            Connected Channels
          </p>
          {loading ? (
            <KpiValueSkeleton className="mt-1.5 h-7 w-12" />
          ) : (
            <p className="mt-1 text-2xl font-semibold tracking-tight text-[#0D9488] tabular-nums">
              {destinations.length}
            </p>
          )}
          <p className="mt-0.5 text-xs text-[var(--studio-muted)]">
            {connectedCount} verified ready
          </p>
        </article>
        <article className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
            Active &amp; Enabled
          </p>
          {loading ? (
            <KpiValueSkeleton className="mt-1.5 h-7 w-12" />
          ) : (
            <p className="mt-1 text-2xl font-semibold tracking-tight text-[var(--studio-success-ink)] tabular-nums">
              {enabledCount}
            </p>
          )}
          <p className="mt-0.5 text-xs text-[var(--studio-muted)]">
            Available in Publish Composer
          </p>
        </article>
        <article className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
            Platforms Covered
          </p>
          {loading ? (
            <KpiValueSkeleton className="mt-1.5 h-7 w-12" />
          ) : (
            <p className="mt-1 text-2xl font-semibold tracking-tight text-[var(--studio-primary)] tabular-nums">
              {platformCount}
            </p>
          )}
          <p className="mt-0.5 text-xs text-[var(--studio-muted)]">
            Out of {PLATFORMS.length} supported
          </p>
        </article>
        <article className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
            Publishing Groups
          </p>
          {loading ? (
            <KpiValueSkeleton className="mt-1.5 h-7 w-12" />
          ) : (
            <p className="mt-1 text-2xl font-semibold tracking-tight text-[#D97706] tabular-nums">
              {groups.length}
            </p>
          )}
          <p className="mt-0.5 text-xs text-[var(--studio-muted)]">
            Reusable multi-channel bundles
          </p>
        </article>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)] flex items-center gap-2"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="px-4 py-3 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-xs text-[var(--studio-success-ink)] flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={(e) => void handleCreateDest(e)}
          className="studio-card p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--studio-border)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                Add New Publishing Destination
              </h2>
              <p className="text-xs text-[var(--studio-muted)] mt-0.5">
                Credentials are encrypted with AES-256-GCM before saving to local SQLite.
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setNewPlatform(p);
                    setNewCreds({});
                  }}
                  className={`h-7 px-2.5 rounded-[2px] border text-xs font-medium transition-colors ${
                    newPlatform === p
                      ? PLATFORM_META[p].badgeClass
                      : "bg-white text-[var(--studio-secondary)] border-[var(--studio-border)] hover:bg-[var(--studio-surface-subtle)]"
                  }`}
                >
                  {PLATFORM_META[p].label}
                </button>
              ))}
            </div>
          </div>

          {newPlatform === "facebook" && (
            <div className="rounded-[3px] border border-[var(--studio-indigo-border)] bg-[var(--studio-indigo-soft)]/50 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--studio-indigo-ink)]">
                    Auto-Detected Facebook Pages (.env)
                  </div>
                  <div className="text-[11px] text-[var(--studio-secondary)]">
                    {fbExchangeNote ||
                      "Exchanges FACEBOOK_USER_ACCESS_TOKEN with FACEBOOK_APP_ID & SECRET and lists all your Pages."}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={fbLoadingPages}
                    onClick={() => void loadFacebookPages()}
                    className="h-7 inline-flex items-center gap-1 px-2.5 rounded-[3px] border border-[var(--studio-indigo-border)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] font-medium text-[var(--studio-indigo-ink)] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${fbLoadingPages ? "animate-spin" : ""}`} />
                    {fbLoadingPages ? "Loading..." : "Fetch Pages"}
                  </button>
                  {fbPages.length > 0 && (
                    <button
                      type="button"
                      disabled={fbSyncing}
                      onClick={() => void handleSyncFacebookPages(fbPages)}
                      className="h-7 inline-flex items-center gap-1 px-2.5 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-[11px] font-medium disabled:opacity-50"
                    >
                      {fbSyncing ? "Connecting..." : `Connect All (${fbPages.length})`}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={fbUserTokenOverride}
                  onChange={(e) => setFbUserTokenOverride(e.target.value)}
                  placeholder="Optional: paste fresh User Token from Graph API Explorer to override .env"
                  className="flex-1 min-w-[220px] h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-[11px] text-[var(--studio-ink)]"
                />
                {fbUserTokenOverride.trim() && (
                  <button
                    type="button"
                    disabled={fbLoadingPages}
                    onClick={() => void loadFacebookPages(fbUserTokenOverride)}
                    className="h-8 px-3 rounded-[3px] bg-[var(--studio-ink)] text-white text-xs font-medium"
                  >
                    Exchange &amp; List
                  </button>
                )}
              </div>

              {fbPagesError && (
                <div className="p-2.5 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-[11px] text-[var(--studio-danger-ink)]">
                  {fbPagesError}
                </div>
              )}

              {!fbLoadingPages && !fbPagesError && fbPages.length === 0 && (
                <div className="p-2.5 rounded-[3px] bg-white border border-[var(--studio-border)] text-[11px] text-[var(--studio-secondary)]">
                  No Facebook Pages returned yet. Generate a fresh User Token in Graph API Explorer with your Page checked, paste it above (or update <code className="font-mono">FACEBOOK_USER_ACCESS_TOKEN</code> in <code className="font-mono">.env</code>), and click <strong>Fetch Pages</strong>.
                </div>
              )}

              {fbPages.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {fbPages.map((page) => (
                    <div
                      key={page.id}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-[3px] bg-white border border-[var(--studio-border)]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {page.pictureUrl ? (
                          <img
                            src={page.pictureUrl}
                            alt=""
                            className="h-8 w-8 rounded-full object-cover border border-[var(--studio-border)] shrink-0"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-[var(--studio-indigo-soft)] text-[var(--studio-indigo-ink)] flex items-center justify-center text-xs font-bold shrink-0">
                            {page.name.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--studio-ink)] truncate flex items-center gap-1.5">
                            <span className="truncate">{page.name}</span>
                            {page.alreadyConnected && (
                              <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)] text-[10px] font-medium shrink-0">
                                Connected
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[var(--studio-muted)] font-mono truncate">
                            ID: {page.id}
                            {page.username ? ` · @${page.username}` : ""}
                            {page.category ? ` · ${page.category}` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setNewName(page.name);
                            setNewHandle(page.username ? `@${page.username}` : page.id);
                            setNewCreds({
                              pageId: page.id,
                              accessToken: page.accessToken,
                            });
                          }}
                          className="h-7 px-2 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] font-medium text-[var(--studio-secondary)]"
                        >
                          Fill
                        </button>
                        <button
                          type="button"
                          disabled={fbSyncing}
                          onClick={() => void handleSyncFacebookPages([page])}
                          className="h-7 px-2.5 rounded-[2px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-[11px] font-medium disabled:opacity-50"
                        >
                          {page.alreadyConnected ? "Update" : "Connect"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                Display Name
              </span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={`My ${PLATFORM_META[newPlatform].label}`}
                className="mt-1 w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                Handle / Label (Optional)
              </span>
              <input
                type="text"
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                placeholder="@khmertech"
                className="mt-1 w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              />
            </label>

            {CREDENTIAL_FIELDS[newPlatform].map((field) => (
              <label key={field.key} className="block">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                  {field.label}
                </span>
                <input
                  type={field.secret ? "password" : "text"}
                  value={newCreds[field.key] ?? ""}
                  onChange={(e) =>
                    setNewCreds((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  placeholder={field.placeholder}
                  className="mt-1 w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-xs text-[var(--studio-ink)]"
                />
              </label>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--studio-border)]">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingDest}
              className="h-8 px-4 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-50"
            >
              {savingDest ? "Encrypting & Saving..." : "Save Destination"}
            </button>
          </div>
        </form>
      )}

      <div
        role="tablist"
        aria-label="Filter channels by platform"
        className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-[3px] bg-white border border-[var(--studio-border)]"
      >
        <button
          role="tab"
          type="button"
          aria-selected={filterPlatform === "all"}
          onClick={() => setFilterPlatform("all")}
          className={`h-8 px-3 rounded-[2px] text-xs font-medium transition-colors tabular-nums ${
            filterPlatform === "all"
              ? "bg-[var(--studio-primary)] text-white"
              : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
          }`}
        >
          All ({destinations.length})
        </button>
        {PLATFORMS.map((p) => {
          const count = destinations.filter((d) => d.platform === p).length;
          return (
            <button
              key={p}
              role="tab"
              type="button"
              aria-selected={filterPlatform === p}
              onClick={() => setFilterPlatform(p)}
              className={`h-8 px-3 rounded-[2px] text-xs font-medium transition-colors tabular-nums ${
                filterPlatform === p
                  ? "bg-[var(--studio-primary)] text-white"
                  : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
              }`}
            >
              {PLATFORM_META[p].label} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {loading ? (
          <CardsGridSkeleton count={4} label="Loading connected channels..." />
        ) : filtered.length === 0 ? (
          <div className="md:col-span-2 studio-card p-10 text-center">
            <p className="text-sm font-medium text-[var(--studio-ink)]">
              No channels connected for this platform
            </p>
            <p className="text-xs text-[var(--studio-muted)] mt-1">
              Click <strong>Connect Channel</strong> above to add Facebook Pages, YouTube Channels, Telegram, TikTok, or Instagram.
            </p>
          </div>
        ) : (
          filtered.map((d) => {
            const meta = PLATFORM_META[d.platform] ?? PLATFORM_META.facebook;
            return (
              <article
                key={d.id}
                className={`studio-card p-4 flex flex-col justify-between gap-3 ${
                  d.enabled ? "" : "opacity-65"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--studio-secondary)]">
                          <span className={`h-2 w-2 rounded-full ${statusDotClass(d.status)}`} />
                          {d.status}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--studio-ink)] mt-1.5 truncate">
                        {d.name}
                      </h3>
                      <p className="text-[11px] text-[var(--studio-muted)] font-mono truncate">
                        {d.handle || d.accountIdentifier || d.id}
                        {d.credentialHint ? ` · token ${d.credentialHint}` : ""}
                      </p>
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--studio-secondary)] cursor-pointer shrink-0 select-none">
                      <input
                        type="checkbox"
                        checked={d.enabled}
                        onChange={() => void handleToggleEnabled(d)}
                        className="accent-[var(--studio-primary)]"
                      />
                      {d.enabled ? "Enabled" : "Disabled"}
                    </label>
                  </div>

                  {d.permissionsSummary && (
                    <p className="text-[11px] text-[var(--studio-secondary)] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] rounded-[3px] px-2.5 py-1.5">
                      {d.permissionsSummary}
                    </p>
                  )}

                  {d.lastError && (
                    <p className="text-[11px] text-[var(--studio-danger-ink)] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] rounded-[3px] px-2.5 py-1.5 flex items-start gap-1.5">
                      <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span className="break-words">{d.lastError}</span>
                    </p>
                  )}

                  {d.credentials && Object.keys(d.credentials).length > 0 && (
                    <div className="rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
                          <KeyRound className="h-3 w-3 text-[var(--studio-primary)]" />
                          Encrypted Keys
                          <span className="font-normal normal-case text-[var(--studio-muted)]">
                            ({d.encryptionSource === "env" ? ".env key" : "local key"})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setHiddenCredsById((prev) => ({ ...prev, [d.id]: !prev[d.id] }))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--studio-primary)] hover:underline"
                        >
                          {hiddenCredsById[d.id] ? (
                            <>
                              <Eye className="h-3 w-3" /> Show
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3 w-3" /> Hide
                            </>
                          )}
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {Object.entries(d.credentials).map(([k, val]) => {
                          const fieldMeta = CREDENTIAL_FIELDS[d.platform]?.find((f) => f.key === k);
                          const copyId = `${d.id}:${k}`;
                          const isHidden = Boolean(hiddenCredsById[d.id]);
                          return (
                            <div
                              key={k}
                              className="flex items-center justify-between gap-2 rounded-[2px] bg-white border border-[var(--studio-border)] px-2.5 py-1.5"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[10px] font-medium text-[var(--studio-muted)]">
                                  {fieldMeta?.label ?? k}
                                </div>
                                <div className="font-mono text-[11px] text-[var(--studio-ink)] break-all select-all">
                                  {isHidden ? "••••••••••••••••••••••••" : val}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopySecret(copyId, val)}
                                title="Copy value"
                                className="p-1 rounded-[2px] hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)] hover:text-[var(--studio-ink)] shrink-0"
                              >
                                {copiedKey === copyId ? (
                                  <Check className="h-3.5 w-3.5 text-[var(--studio-success-ink)]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {reconnectId === d.id && (
                    <div className="p-3 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border-strong)] space-y-2.5">
                      <div className="text-xs font-semibold text-[var(--studio-ink)]">
                        Edit &amp; Re-Encrypt Keys
                      </div>
                      {CREDENTIAL_FIELDS[d.platform].map((f) => (
                        <label key={f.key} className="block space-y-1">
                          <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                            {f.label}
                          </span>
                          <input
                            type="text"
                            placeholder={f.placeholder}
                            value={reconnectCreds[f.key] ?? ""}
                            onChange={(e) =>
                              setReconnectCreds((prev) => ({
                                ...prev,
                                [f.key]: e.target.value,
                              }))
                            }
                            className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-xs text-[var(--studio-ink)]"
                          />
                        </label>
                      ))}
                      <div className="flex justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setReconnectId(null)}
                          className="h-7 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-secondary)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveReconnect(d)}
                          className="h-7 px-3 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium"
                        >
                          Save &amp; Encrypt
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--studio-border)]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleVerify(d.id)}
                      disabled={checkingId === d.id}
                      className="h-7 inline-flex items-center gap-1 px-2.5 rounded-[3px] border border-[var(--studio-indigo-border)] bg-[var(--studio-indigo-soft)] hover:bg-[#E0E7FF] text-[11px] font-medium text-[var(--studio-indigo-ink)] disabled:opacity-50 transition-colors"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {checkingId === d.id ? "Checking..." : "Verify"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (reconnectId === d.id) {
                          setReconnectId(null);
                          setReconnectCreds({});
                        } else {
                          setReconnectId(d.id);
                          setReconnectCreds({ ...(d.credentials ?? {}) });
                        }
                      }}
                      className="h-7 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] font-medium text-[var(--studio-secondary)] transition-colors"
                    >
                      Edit Keys
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => requestRemoveDest(d)}
                    className="p-1.5 rounded-[3px] text-[var(--studio-muted)] hover:bg-[var(--studio-danger-bg)] hover:text-[var(--studio-danger-ink)] transition-colors"
                    title="Disconnect destination"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>

      <section className="studio-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#0D9488]" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
              Reusable Publishing Groups &amp; Favorites
            </h2>
            <p className="text-xs text-[var(--studio-muted)]">
              Bundle destinations for 1-click multi-channel selection in Publish.
            </p>
          </div>
        </div>

        <div className="p-4 space-y-4">
          <form
            onSubmit={(e) => void handleCreateGroup(e)}
            className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start"
          >
            <div className="lg:col-span-4 space-y-2">
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name (e.g. Cambodia Tech Network)"
                className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              />
              <input
                type="text"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder="Short note (optional)"
                className="w-full h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--studio-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={groupFavorite}
                  onChange={(e) => setGroupFavorite(e.target.checked)}
                  className="accent-[var(--studio-primary)]"
                />
                Mark as Favorite Group
              </label>
            </div>

            <div className="lg:col-span-6 flex flex-wrap gap-1.5">
              {destinations.map((d) => {
                const selected = groupSelectedIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      setGroupSelectedIds((prev) =>
                        prev.includes(d.id)
                          ? prev.filter((x) => x !== d.id)
                          : [...prev, d.id],
                      )
                    }
                    className={`h-7 px-2.5 rounded-[2px] border text-[11px] transition-colors ${
                      selected
                        ? "bg-[var(--studio-indigo-soft)] text-[var(--studio-indigo-ink)] border-[var(--studio-indigo-border)] font-medium"
                        : "bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] border-[var(--studio-border)] hover:bg-white"
                    }`}
                  >
                    [{PLATFORM_META[d.platform].short}] {d.name}
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-2">
              <button
                type="submit"
                disabled={savingGroup || destinations.length === 0}
                className="w-full h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-50 transition-colors"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Save Group
              </button>
            </div>
          </form>

          {groups.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--studio-border)]">
              {groups.map((g) => (
                <div
                  key={g.id}
                  className="p-3 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--studio-ink)]">
                      {g.isFavorite && (
                        <Star className="h-3.5 w-3.5 text-[#F59E0B] fill-[#F59E0B] shrink-0" />
                      )}
                      <span className="truncate">{g.name}</span>
                    </div>
                    <p className="text-[11px] text-[var(--studio-muted)] mt-0.5 tabular-nums">
                      {g.destinationIds.length} destination(s)
                      {g.description ? ` · ${g.description}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => requestDeleteGroup(g)}
                    className="p-1 rounded-[2px] text-[var(--studio-muted)] hover:bg-[var(--studio-danger-bg)] hover:text-[var(--studio-danger-ink)] transition-colors"
                    title="Delete group"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <SafeDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
