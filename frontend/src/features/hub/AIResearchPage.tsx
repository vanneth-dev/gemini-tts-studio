import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Bot,
  Check,
  Clapperboard,
  Clock,
  Copy,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  getAutomationState,
  listResearchTopics,
  researchCambodiaTopics,
  updateResearchTopicStatus,
  type AutomationRun,
  type ResearchTopicIdea,
} from "./api";

const CAMBODIA_NICHE_CHIPS = [
  {
    label: "Khmer Tech & AI",
    query: "Khmer tech, AI tools, coding tutorials and productivity tips for Cambodia",
  },
  {
    label: "Developer Comedy",
    query: "Relatable Khmer software developer comedy, office life, bugs and code reviews",
  },
  {
    label: "KHQR & Fintech",
    query: "Cambodia digital payments, KHQR, webhooks, online banking and security tips",
  },
  {
    label: "Digital Safety",
    query: "Scam prevention, password security, Telegram & Facebook safety for Cambodians",
  },
  {
    label: "Student Productivity",
    query: "Free AI study tools, career advice, and coding roadmap for Cambodian students",
  },
  {
    label: "Small Business KH",
    query: "Social media marketing, Reels hooks, and automation for Cambodian SMEs",
  },
];

function formatICT(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    timeZone: "Asia/Phnom_Penh",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const AIResearchPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialNiche =
    searchParams.get("niche") ||
    "Khmer tech, AI tools, coding comedy & digital safety for Cambodia";

  const [niche, setNiche] = useState(initialNiche);
  const [ideas, setIdeas] = useState<ResearchTopicIdea[]>([]);
  const [source, setSource] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "new" | "saved" | "used">("all");
  const [researching, setResearching] = useState(false);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [history, setHistory] = useState<AutomationRun[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const loadPersisted = useCallback(async () => {
    setLoadingSaved(true);
    setLoadingHistory(true);
    try {
      const [topics, state] = await Promise.all([
        listResearchTopics().catch(() => [] as ResearchTopicIdea[]),
        getAutomationState().catch(() => null),
      ]);
      if (topics.length > 0) {
        setIdeas(topics);
        setSource(topics[0].sourceModel || "sqlite");
      }
      if (state) {
        setHistory(
          (state.runs ?? []).filter((r) =>
            r.runType.toLowerCase().includes("research"),
          ),
        );
      }
    } finally {
      setLoadingSaved(false);
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadPersisted();
  }, [loadPersisted]);

  const runResearch = useCallback(
    async (queryOverride?: string) => {
      const targetNiche = (queryOverride ?? niche).trim();
      if (!targetNiche) return;
      if (queryOverride) setNiche(queryOverride);
      setResearching(true);
      setError(null);
      try {
        const res = await researchCambodiaTopics(targetNiche);
        setIdeas((prev) => [...(res.ideas ?? []), ...prev]);
        setSource(res.source || "gemini");
        setStatusFilter("all");
        const state = await getAutomationState().catch(() => null);
        if (state) {
          setHistory(
            (state.runs ?? []).filter((r) =>
              r.runType.toLowerCase().includes("research"),
            ),
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not generate Cambodia topic ideas.",
        );
      } finally {
        setResearching(false);
      }
    },
    [niche],
  );

  useEffect(() => {
    const paramNiche = searchParams.get("niche");
    if (paramNiche) {
      void runResearch(paramNiche);
    }
  }, []);

  const handleCopyHook = async (idea: ResearchTopicIdea, idx: number) => {
    const text = `${idea.titleKhmer}\n\n${idea.hookKhmer}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      return;
    }
  };

  const handleSetStatus = async (
    idea: ResearchTopicIdea,
    nextStatus: "new" | "saved" | "used" | "dismissed",
  ) => {
    if (!idea.id) return;
    setIdeas((prev) =>
      prev.map((item) =>
        item.id === idea.id ? { ...item, status: nextStatus } : item,
      ),
    );
    try {
      await updateResearchTopicStatus(idea.id, nextStatus);
    } catch {
      return;
    }
  };

  const handleSendToStudio = (idea: ResearchTopicIdea) => {
    if (idea.id) {
      void handleSetStatus(idea, "used");
    }
    const topicText = `${idea.titleKhmer} — ${idea.hookKhmer}`;
    const params = new URLSearchParams();
    params.set("topic", topicText);
    if (idea.suggestedStyle) params.set("style", idea.suggestedStyle);
    navigate(`/video?${params.toString()}`);
  };

  const activeIdeas = useMemo(
    () => ideas.filter((item) => item.status !== "dismissed"),
    [ideas],
  );

  const visibleIdeas = useMemo(() => {
    return activeIdeas.filter((item) => {
      if (statusFilter === "all") return true;
      return (item.status || "new") === statusFilter;
    });
  }, [activeIdeas, statusFilter]);

  const tabCounts = useMemo(
    () => ({
      all: activeIdeas.length,
      new: activeIdeas.filter((i) => (i.status || "new") === "new").length,
      saved: activeIdeas.filter((i) => i.status === "saved").length,
      used: activeIdeas.filter((i) => i.status === "used").length,
    }),
    [activeIdeas],
  );

  const recentNiches = useMemo(() => history.slice(0, 10), [history]);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-[3px] bg-[#FDF4FF] border border-[#F5D0FE] flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="h-4.5 w-4.5 text-[#C026D3]" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
              AI Topic Research
            </h1>
            <p className="text-[13px] text-[var(--studio-muted)] mt-0.5">
              Grounded Cambodia reel ideas, 3-second Khmer hooks, and peak ICT posting slots.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/automation")}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] transition-colors"
          >
            <Bot className="h-3.5 w-3.5" />
            Autopilot
          </button>
          <button
            type="button"
            onClick={() => navigate("/video")}
            className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium transition-colors"
          >
            <Clapperboard className="h-3.5 w-3.5" />
            Create Video
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <section className="studio-card p-4 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runResearch();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Describe your niche, audience, or trending topic in Cambodia..."
                  className="w-full h-9 pl-9 pr-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
                />
              </div>
              <button
                type="submit"
                disabled={researching || !niche.trim()}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0"
              >
                {researching ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Researching...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Research Topics
                  </>
                )}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[var(--studio-muted)] mr-1">
                Quick niches:
              </span>
              {CAMBODIA_NICHE_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={researching}
                  onClick={() => void runResearch(chip.query)}
                  className="h-7 px-2.5 rounded-[2px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] hover:bg-[var(--studio-indigo-soft)] hover:border-[var(--studio-indigo-border)] hover:text-[var(--studio-indigo-ink)] text-[11px] font-medium text-[var(--studio-secondary)] transition-colors disabled:opacity-50"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </section>

          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)]"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void runResearch()}
                className="font-semibold underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {researching ? (
            <div className="studio-card p-10 text-center space-y-2">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--studio-primary)] mx-auto" />
              <div className="text-xs font-semibold text-[var(--studio-ink)]">
                Researching Cambodia topics with Gemini + Google Search grounding...
              </div>
              <div className="text-[11px] text-[var(--studio-muted)]">
                Saving scored ideas &amp; source URLs to local studio.db
              </div>
            </div>
          ) : loadingSaved && ideas.length === 0 ? (
            <div className="studio-card p-4 space-y-3 animate-pulse">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="space-y-2 py-2">
                  <div className="h-3.5 w-1/3 rounded-[2px] bg-[var(--studio-border)]" />
                  <div className="h-4 w-3/4 rounded-[2px] bg-[var(--studio-surface-subtle)]" />
                  <div className="h-10 w-full rounded-[2px] bg-[var(--studio-surface-subtle)]" />
                </div>
              ))}
            </div>
          ) : visibleIdeas.length === 0 ? (
            <div className="studio-card p-10 text-center space-y-3">
              <div className="text-sm font-semibold text-[var(--studio-ink)]">
                {activeIdeas.length === 0
                  ? "Pick a Cambodia niche or enter your own topic above"
                  : "No ideas in this filter"}
              </div>
              <p className="text-xs text-[var(--studio-muted)] max-w-md mx-auto">
                AI Research discovers grounded Khmer video titles, opening 3-second hooks, relevance scores, source URLs, and peak Phnom Penh (ICT) posting times.
              </p>
              {activeIdeas.length === 0 ? (
                <button
                  type="button"
                  onClick={() => void runResearch()}
                  className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-[3px] bg-[var(--studio-indigo-soft)] border border-[var(--studio-indigo-border)] text-[var(--studio-indigo-ink)] text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Run First Research Batch
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs font-medium text-[var(--studio-ink)]"
                >
                  Show All ({activeIdeas.length})
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <div
                    role="tablist"
                    aria-label="Topic status filter"
                    className="inline-flex items-center gap-1 p-0.5 rounded-[3px] bg-white border border-[var(--studio-border)]"
                  >
                    {(["all", "new", "saved", "used"] as const).map((tab) => (
                      <button
                        key={tab}
                        role="tab"
                        type="button"
                        aria-selected={statusFilter === tab}
                        onClick={() => setStatusFilter(tab)}
                        className={`h-7 px-2.5 rounded-[2px] text-[11px] font-medium capitalize transition-colors tabular-nums ${
                          statusFilter === tab
                            ? "bg-[var(--studio-primary)] text-white"
                            : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                        }`}
                      >
                        {tab} ({tabCounts[tab]})
                      </button>
                    ))}
                  </div>
                  {source && (
                    <span className="font-mono text-[11px] text-[var(--studio-muted)]">
                      {source}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void runResearch()}
                  className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-primary)] transition-colors"
                >
                  <RefreshCw className="h-3 w-3" />
                  Research More
                </button>
              </div>

              <div className="studio-card divide-y divide-[var(--studio-border)] overflow-hidden">
                {visibleIdeas.map((idea, idx) => (
                  <article key={idea.id || idx} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-[2px] bg-[#FDF4FF] border border-[#F5D0FE] text-[#A21CAF] font-medium">
                          {idea.category}
                        </span>
                        {typeof idea.relevanceScore === "number" && (
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-[var(--studio-success-ink)] font-mono font-semibold tabular-nums">
                            {idea.relevanceScore}/100
                          </span>
                        )}
                        {idea.isDuplicate && (
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-warning-bg)] border border-[var(--studio-warning-border)] text-[var(--studio-warning-ink)] font-medium">
                            Duplicate
                          </span>
                        )}
                        {idea.status === "used" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-secondary)] font-medium">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                            Sent to Studio
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono text-[var(--studio-secondary)] tabular-nums">
                          <Clock className="h-3 w-3 text-[var(--studio-muted)]" />
                          {idea.recommendedSlot}
                        </span>
                        {idea.suggestedStyle && (
                          <span className="text-[var(--studio-muted)]">
                            · <strong className="text-[var(--studio-secondary)]">{idea.suggestedStyle}</strong>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {idea.id && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSetStatus(
                                idea,
                                idea.status === "saved" ? "new" : "saved",
                              )
                            }
                            className={`h-7 inline-flex items-center gap-1 px-2 rounded-[3px] border text-[11px] font-medium transition-colors ${
                              idea.status === "saved"
                                ? "border-[var(--studio-indigo-border)] bg-[var(--studio-indigo-soft)] text-[var(--studio-indigo-ink)]"
                                : "border-[var(--studio-border-strong)] bg-white text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                            }`}
                            title="Bookmark topic"
                          >
                            <Bookmark className="h-3 w-3" />
                            {idea.status === "saved" ? "Saved" : "Save"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyHook(idea, idx)}
                          className="h-7 inline-flex items-center gap-1 px-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] font-medium text-[var(--studio-secondary)] transition-colors"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-[var(--studio-success-ink)]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendToStudio(idea)}
                          className="h-7 inline-flex items-center gap-1 px-2.5 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-[11px] font-medium transition-colors"
                        >
                          Create Video
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        {idea.id && (
                          <button
                            type="button"
                            onClick={() => void handleSetStatus(idea, "dismissed")}
                            className="p-1 rounded-[2px] text-[var(--studio-muted)] hover:bg-[var(--studio-danger-bg)] hover:text-[var(--studio-danger-ink)] transition-colors"
                            title="Dismiss topic"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="text-sm font-semibold text-[var(--studio-ink)] leading-snug">
                      {idea.titleKhmer}
                    </h3>

                    <div className="pl-3 py-1 border-l-2 border-[var(--studio-primary)] bg-[var(--studio-surface-subtle)]/60 rounded-r-[2px] text-xs text-[var(--studio-secondary)]">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] block mb-0.5">
                        3-Second Opening Hook
                      </span>
                      {idea.hookKhmer}
                    </div>

                    {idea.summary && (
                      <p className="text-xs text-[var(--studio-secondary)] leading-relaxed">
                        {idea.summary}
                      </p>
                    )}

                    {idea.whyCambodia && (
                      <p className="text-[11px] text-[var(--studio-muted)] leading-relaxed">
                        <strong className="text-[var(--studio-secondary)]">Why Cambodia:</strong>{" "}
                        {idea.whyCambodia}
                      </p>
                    )}

                    {idea.sourceUrls && idea.sourceUrls.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--studio-muted)]">
                          Sources:
                        </span>
                        {idea.sourceUrls.slice(0, 3).map((u, uIdx) => (
                          <a
                            key={uIdx}
                            href={u}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] hover:border-[var(--studio-indigo-border)] text-[10px] text-[var(--studio-primary)] truncate max-w-[240px]"
                          >
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{u.replace(/^https?:\/\//, "")}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 studio-card overflow-hidden lg:sticky lg:top-16">
          <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--studio-muted)]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
                Recent Research Runs
              </h2>
            </div>
            <span className="text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
              {recentNiches.length}
            </span>
          </div>

          {loadingHistory ? (
            <div className="p-4 space-y-3 animate-pulse">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="h-3.5 w-4/5 rounded-[2px] bg-[var(--studio-border)]" />
                  <div className="h-2.5 w-1/3 rounded-[2px] bg-[var(--studio-surface-subtle)]" />
                </div>
              ))}
            </div>
          ) : recentNiches.length === 0 ? (
            <div className="p-6 text-xs text-[var(--studio-muted)] text-center">
              Past topic research prompts will appear here for 1-click re-runs.
            </div>
          ) : (
            <div className="divide-y divide-[var(--studio-border)]">
              {recentNiches.map((run) => (
                <div
                  key={run.id}
                  className="px-4 py-3 flex items-start justify-between gap-2 hover:bg-[var(--studio-surface-subtle)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--studio-ink)] line-clamp-2">
                      {run.topic || "Cambodia Topic Research"}
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
                      {formatICT(run.startedAt)} ICT
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={researching}
                    onClick={() => void runResearch(run.topic)}
                    className="h-6 px-2 rounded-[2px] border border-[var(--studio-border)] bg-white hover:bg-[var(--studio-indigo-soft)] hover:text-[var(--studio-indigo-ink)] text-[11px] font-medium text-[var(--studio-secondary)] shrink-0 disabled:opacity-50 transition-colors"
                  >
                    Re-run
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
