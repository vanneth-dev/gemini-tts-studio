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

export const AccountsPage: React.FC = () => {
  const [destinations, setDestinations] = useState<SocialDestination[]>([]);
  const [groups, setGroups] = useState<DestinationGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterPlatform, setFilterPlatform] = useState<SocialPlatform | "all">("all");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(null);

  // Add Account Modal / Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newPlatform, setNewPlatform] = useState<SocialPlatform>("facebook");
  const [newName, setNewName] = useState("");
  const [newHandle, setNewHandle] = useState("");
  const [newCreds, setNewCreds] = useState<Record<string, string>>({});
  const [savingDest, setSavingDest] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  // Auto-discovered Facebook Pages from .env (FACEBOOK_APP_ID + FACEBOOK_APP_SECRET + FACEBOOK_USER_ACCESS_TOKEN)
  const [fbPages, setFbPages] = useState<DiscoveredFacebookPage[]>([]);
  const [fbLoadingPages, setFbLoadingPages] = useState(false);
  const [fbPagesError, setFbPagesError] = useState<string | null>(null);
  const [fbExchangeNote, setFbExchangeNote] = useState<string | null>(null);
  const [fbSyncing, setFbSyncing] = useState(false);
  const [fbUserTokenOverride, setFbUserTokenOverride] = useState("");

  // Reconnect inline state & decrypted key display controls
  const [reconnectId, setReconnectId] = useState<string | null>(null);
  const [reconnectCreds, setReconnectCreds] = useState<Record<string, string>>({});
  const [hiddenCredsById, setHiddenCredsById] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Destination Group Form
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
      // clipboard unavailable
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

  const loadFacebookPages = useCallback(async (overrideToken?: string) => {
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
  }, [fbUserTokenOverride]);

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

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="studio-card px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#3B82F6]" />
          <div>
            <h1 className="text-sm font-semibold text-[#14171F] leading-tight">
              Connected Accounts, Pages & Channels
              <span className="ml-1.5 text-xs font-normal text-[#525866]">
                · គណនី និងផេកទាំងអស់
              </span>
            </h1>
            <p className="text-[11px] text-[#6B7280]">
              Connect multiple Facebook Pages, YouTube Channels, Telegram Channels, TikTok & Instagram Pro accounts (AES-256-GCM encrypted).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleSyncFacebookPages()}
            disabled={fbSyncing}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-medium text-[#1D4ED8] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${fbSyncing ? "animate-spin" : ""}`} />
            {fbSyncing ? "Syncing FB..." : "Sync FB Pages (.env)"}
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white hover:bg-[#F9FAFB] text-xs text-[#374151]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Reload
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            Connect Account / Page
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-2.5 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}

      {/* Add Account / Page / Channel Form */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleCreateDest(e)}
          className="bg-white border border-[#BFDBFE] rounded-[4px] p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#14171F]">
              Add New Publishing Destination
            </h2>
            <span className="text-[11px] text-[#525866]">
              Tokens are encrypted with AES-256-GCM before saving to SQLite
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PLATFORMS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setNewPlatform(p);
                  setNewCreds({});
                }}
                className={`px-2.5 py-1 rounded-[4px] border text-xs font-medium ${
                  newPlatform === p
                    ? PLATFORM_META[p].badgeClass
                    : "bg-white text-[#525866] border-[#D1D5DB]"
                }`}
              >
                {PLATFORM_META[p].label}
              </button>
            ))}
          </div>

          {/* Auto-List Facebook Pages from .env (FACEBOOK_APP_ID + SECRET + USER_ACCESS_TOKEN) */}
          {newPlatform === "facebook" && (
            <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#1E3A8A]">
                    Auto-Detected Facebook Pages (from .env)
                  </div>
                  <div className="text-[11px] text-[#1D4ED8]">
                    {fbExchangeNote ||
                      "Exchanges FACEBOOK_USER_ACCESS_TOKEN with FACEBOOK_APP_ID & SECRET and lists all your Pages."}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={fbLoadingPages}
                    onClick={() => void loadFacebookPages()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#93C5FD] bg-white hover:bg-[#EFF6FF] text-[11px] font-medium text-[#1D4ED8] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${fbLoadingPages ? "animate-spin" : ""}`} />
                    {fbLoadingPages ? "Loading..." : "Fetch Pages"}
                  </button>
                  {fbPages.length > 0 && (
                    <button
                      type="button"
                      disabled={fbSyncing}
                      onClick={() => void handleSyncFacebookPages(fbPages)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium disabled:opacity-50"
                    >
                      {fbSyncing ? "Connecting..." : `Connect All (${fbPages.length})`}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={fbUserTokenOverride}
                  onChange={(e) => setFbUserTokenOverride(e.target.value)}
                  placeholder="Optional: paste fresh User Token from Graph API Explorer to override .env"
                  className="flex-1 min-w-[220px] px-2.5 py-1 rounded-md border border-[#BFDBFE] bg-white font-mono text-[11px] text-[#111827]"
                />
                {fbUserTokenOverride.trim() && (
                  <button
                    type="button"
                    disabled={fbLoadingPages}
                    onClick={() => void loadFacebookPages(fbUserTokenOverride)}
                    className="px-2.5 py-1 rounded-md bg-[#111827] text-white text-[11px] font-medium"
                  >
                    Exchange &amp; List
                  </button>
                )}
              </div>

              {fbPagesError && (
                <div className="p-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-[11px] text-[#991B1B]">
                  {fbPagesError}
                </div>
              )}

              {!fbLoadingPages && !fbPagesError && fbPages.length === 0 && (
                <div className="p-2 rounded bg-white border border-[#DBEAFE] text-[11px] text-[#4B5563]">
                  No Facebook Pages returned yet. After creating a new Page, generate a fresh User Token in Graph API Explorer with your Page checked, paste it above (or update <code>FACEBOOK_USER_ACCESS_TOKEN</code> in <code>.env</code>), and click <strong>Fetch Pages</strong>.
                </div>
              )}

              {fbPages.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {fbPages.map((page) => (
                    <div
                      key={page.id}
                      className="flex items-center justify-between gap-2.5 p-2 rounded-md bg-white border border-[#DBEAFE]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {page.pictureUrl ? (
                          <img
                            src={page.pictureUrl}
                            alt=""
                            className="h-8 w-8 rounded-full object-cover border border-[#E5E7EB] shrink-0"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center text-xs font-bold shrink-0">
                            {page.name.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#111827] truncate flex items-center gap-1.5">
                            <span className="truncate">{page.name}</span>
                            {page.alreadyConnected && (
                              <span className="px-1.5 py-0.5 rounded bg-[#F0FDF4] text-[#15803D] text-[10px] font-medium shrink-0">
                                Connected
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#6B7280] font-mono truncate">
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
                          className="px-2 py-1 rounded border border-[#D8DCE6] bg-white hover:bg-[#F9FAFB] text-[10px] font-medium text-[#374151]"
                        >
                          Fill
                        </button>
                        <button
                          type="button"
                          disabled={fbSyncing}
                          onClick={() => void handleSyncFacebookPages([page])}
                          className="px-2.5 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[10px] font-medium disabled:opacity-50"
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium text-[#374151]">
                Display Name (e.g. Khmer Tech Page A)
              </span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={`My ${PLATFORM_META[newPlatform].label}`}
                className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs focus:outline-none focus:border-[#3B82F6]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[#374151]">
                Handle / Label (optional)
              </span>
              <input
                type="text"
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                placeholder="@khmertech"
                className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs focus:outline-none focus:border-[#3B82F6]"
              />
            </label>

            {CREDENTIAL_FIELDS[newPlatform].map((field) => (
              <label key={field.key} className="block">
                <span className="text-[11px] font-medium text-[#374151]">
                  {field.label}
                </span>
                <input
                  type={field.secret ? "password" : "text"}
                  value={newCreds[field.key] ?? ""}
                  onChange={(e) =>
                    setNewCreds((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  placeholder={field.placeholder}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] font-mono text-xs focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded-md border border-[#D8DCE6] text-xs text-[#374151]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingDest}
              className="px-3.5 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium disabled:opacity-50"
            >
              {savingDest ? "Encrypting & Saving..." : "Save Destination"}
            </button>
          </div>
        </form>
      )}

      {/* Platform Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFilterPlatform("all")}
          className={`px-2.5 py-1 rounded-[4px] text-xs font-medium ${
            filterPlatform === "all"
              ? "bg-[#EFF6FF] text-[#1D4ED8]"
              : "bg-white border border-[#E5E7EB] text-[#525866]"
          }`}
        >
          All ({destinations.length})
        </button>
        {PLATFORMS.map((p) => {
          const count = destinations.filter((d) => d.platform === p).length;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setFilterPlatform(p)}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-medium ${
                filterPlatform === p
                  ? "bg-[#EFF6FF] text-[#1D4ED8]"
                  : "bg-white border border-[#E5E7EB] text-[#525866]"
              }`}
            >
              {PLATFORM_META[p].label} ({count})
            </button>
          );
        })}
      </div>

      {/* Connected Destinations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 studio-card p-8 text-center text-xs text-[#6B7280]">
            No destinations connected for this platform yet. Click <strong>Connect Account / Page</strong> above to add multiple Pages, Channels, or Accounts.
          </div>
        ) : (
          filtered.map((d) => {
            const meta = PLATFORM_META[d.platform] ?? PLATFORM_META.facebook;
            return (
              <div
                key={d.id}
                className={`bg-white border rounded-[4px] p-3.5 space-y-2.5 ${
                  d.enabled ? "border-[#E5E7EB]" : "border-[#E5E7EB] opacity-65"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded-[3px] ${
                          d.status === "connected"
                            ? "bg-[#F0FDF4] text-[#15803D]"
                            : d.status === "needs_reconnect" || d.status === "error"
                              ? "bg-[#FEF2F2] text-[#B91C1C]"
                              : "bg-[#FEFCE8] text-[#A16207]"
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    <h3 className="text-xs font-semibold text-[#14171F] mt-1 truncate">
                      {d.name}
                    </h3>
                    <p className="text-[11px] text-[#6B7280] font-mono truncate">
                      {d.handle || d.accountIdentifier || d.id}
                      {d.credentialHint ? ` · token ${d.credentialHint}` : ""}
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[#374151] cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={d.enabled}
                      onChange={() => void handleToggleEnabled(d)}
                    />
                    {d.enabled ? "Enabled" : "Disabled"}
                  </label>
                </div>

                {d.permissionsSummary && (
                  <p className="text-[11px] text-[#4B5563] bg-[#F9FAFB] border border-[#E5E7EB] rounded-[3px] px-2 py-1">
                    {d.permissionsSummary}
                  </p>
                )}

                {d.lastError && (
                  <p className="text-[11px] text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-[3px] px-2 py-1 flex items-start gap-1">
                    <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span className="break-words">{d.lastError}</span>
                  </p>
                )}

                {d.credentials && Object.keys(d.credentials).length > 0 && (
                  <div className="rounded-[4px] border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#374151]">
                        <KeyRound className="h-3 w-3 text-[#2563EB]" />
                        Decrypted Keys
                        <span className="font-normal text-[#6B7280]">
                          · encrypted in DB ({d.encryptionSource === "env" ? ".env key" : "local key"})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setHiddenCredsById((prev) => ({ ...prev, [d.id]: !prev[d.id] }))
                        }
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#2563EB] hover:underline"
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
                    <div className="space-y-1">
                      {Object.entries(d.credentials).map(([k, val]) => {
                        const fieldMeta = CREDENTIAL_FIELDS[d.platform]?.find((f) => f.key === k);
                        const copyId = `${d.id}:${k}`;
                        const isHidden = Boolean(hiddenCredsById[d.id]);
                        return (
                          <div
                            key={k}
                            className="flex items-center justify-between gap-2 rounded bg-white border border-[#E5E7EB] px-2 py-1"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[10px] font-medium text-[#6B7280]">
                                {fieldMeta?.label ?? k}
                              </div>
                              <div className="font-mono text-[11px] text-[#111827] break-all select-all">
                                {isHidden ? "••••••••••••••••••••••••" : val}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopySecret(copyId, val)}
                              title="Copy decrypted value"
                              className="p-1 rounded hover:bg-[#F3F4F6] text-[#6B7280] hover:text-[#111827] shrink-0"
                            >
                              {copiedKey === copyId ? (
                                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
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
                  <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#D1D5DB] space-y-2">
                    <div className="text-[11px] font-medium text-[#14171F]">
                      Edit &amp; Re-Encrypt Keys for {d.name}
                    </div>
                    {CREDENTIAL_FIELDS[d.platform].map((f) => (
                      <label key={f.key} className="block space-y-0.5">
                        <span className="text-[10px] font-medium text-[#4B5563]">{f.label}</span>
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
                          className="w-full px-2 py-1 rounded-md border border-[#D8DCE6] bg-white font-mono text-[11px]"
                        />
                      </label>
                    ))}
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReconnectId(null)}
                        className="px-2 py-1 text-[11px] text-[#525866]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveReconnect(d)}
                        className="px-2.5 py-1 rounded-[3px] bg-[#3B82F6] text-white text-[11px] font-medium"
                      >
                        Save &amp; Encrypt
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-[#F3F4F6]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleVerify(d.id)}
                      disabled={checkingId === d.id}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[11px] font-medium text-[#1D4ED8] disabled:opacity-50"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      {checkingId === d.id ? "Checking..." : "Verify Permissions"}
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
                      className="px-2 py-1 rounded-md border border-[#D8DCE6] bg-white hover:bg-[#F9FAFB] text-[11px] text-[#374151]"
                    >
                      Edit Keys
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => requestRemoveDest(d)}
                    className="p-1 text-[#9CA3AF] hover:text-[#DC2626]"
                    title="Remove destination (2-step confirmation)"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Reusable Destination Groups & Favorites */}
      <div className="studio-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#3B82F6]" />
          <div>
            <h2 className="text-xs font-semibold text-[#14171F]">
              Reusable Publishing Groups & Favorites
              <span className="ml-1.5 font-normal text-[#6B7280]">
                · ក្រុមផេកសម្រាប់ផុសព្រមគ្នា
              </span>
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              Save destination bundles (e.g. "All Khmer Tech Pages", "FB + Telegram + YT") for 1-click multi-platform publishing.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleCreateGroup(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
          <div className="lg:col-span-4 space-y-2">
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. Cambodia Tech Network)"
              className="w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
            />
            <input
              type="text"
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="Short note (optional)"
              className="w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={groupFavorite}
                onChange={(e) => setGroupFavorite(e.target.checked)}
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
                  className={`px-2 py-1 rounded-[4px] border text-[11px] transition-colors ${
                    selected
                      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#3B82F6] font-medium"
                      : "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]"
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
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#14171F] hover:bg-[#374151] text-white text-xs font-medium disabled:opacity-50"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Save Group
            </button>
          </div>
        </form>

        {groups.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-[#F3F4F6]">
            {groups.map((g) => (
              <div
                key={g.id}
                className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-xs font-semibold text-[#14171F]">
                    {g.isFavorite && <Star className="h-3 w-3 text-[#F59E0B] fill-[#F59E0B]" />}
                    <span className="truncate">{g.name}</span>
                  </div>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    {g.destinationIds.length} destination(s)
                    {g.description ? ` · ${g.description}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => requestDeleteGroup(g)}
                  className="text-[#9CA3AF] hover:text-[#DC2626] p-0.5"
                  title="Delete group (2-step confirmation)"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      <SafeDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
