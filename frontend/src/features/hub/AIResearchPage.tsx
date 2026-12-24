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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyHook = async (idea: ResearchTopicIdea, idx: number) => {
    const text = `${idea.titleKhmer}\n\n${idea.hookKhmer}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Clipboard may be unavailable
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
      // Non-blocking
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

  const visibleIdeas = useMemo(() => {
    return ideas.filter((item) => {
      if (item.status === "dismissed") return false;
      if (statusFilter === "all") return true;
      return (item.status || "new") === statusFilter;
    });
  }, [ideas, statusFilter]);

  const recentNiches = useMemo(() => history.slice(0, 10), [history]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5E7EB] pb-4">
        <div className="space-y-1">
          <div className="text-xs text-[#5B6270] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Cambodia Grounded Research Engine · Asia/Phnom_Penh (ICT)</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#14171F]">
            AI Topic Research
            <span className="ml-2 text-sm font-normal text-[#6B7280]">
              ស្រាវជ្រាវប្រធានបទកម្ពុជា
            </span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/automation")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151]"
          >
            <Bot className="h-3.5 w-3.5" />
            Automation Policy
          </button>
          <button
            type="button"
            onClick={() => navigate("/video")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#14171F] hover:bg-[#272B36] text-white text-xs font-medium"
          >
            <Clapperboard className="h-3.5 w-3.5" />
            Video Studio
          </button>
        </div>
      </div>

      {/* Main 12-column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Prompt Bar + Persisted Grounded Results */}
        <div className="lg:col-span-8 space-y-5">
          {/* Prompt & Niche Selector */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runResearch();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Describe your niche, audience, or trending topic in Cambodia..."
                  className="w-full pl-9 pr-3 py-2 rounded-md border border-[#D1D5DB] text-xs text-[#14171F] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <button
                type="submit"
                disabled={researching || !niche.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors disabled:opacity-50 shrink-0"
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

            {/* Quick Cambodia Niche Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[#6B7280] mr-1">
                Quick niches:
              </span>
              {CAMBODIA_NICHE_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={researching}
                  onClick={() => void runResearch(chip.query)}
                  className="px-2.5 py-1 rounded-md border border-[#E5E7EB] bg-[#FAFAF8] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] hover:text-[#1D4ED8] text-[11px] font-medium text-[#374151] transition-colors disabled:opacity-50"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </section>

          {/* Error Banner */}
          {error && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void runResearch()}
                className="font-semibold underline shrink-0"
              >
                Try Again
              </button>
            </div>
          )}

          {/* Results Area */}
          {researching ? (
            <div className="bg-white border border-[#E5E7EB] rounded-lg p-10 text-center space-y-2">
              <Loader2 className="h-5 w-5 animate-spin text-[#2563EB] mx-auto" />
              <div className="text-xs font-medium text-[#14171F]">
                Researching Cambodia topics with Gemini + Google Search grounding...
              </div>
              <div className="text-[11px] text-[#6B7280]">
                Saving scored ideas &amp; source URLs to studio/studio.db
              </div>
            </div>
          ) : loadingSaved && ideas.length === 0 ? (
            <div className="bg-white border border-[#E5E7EB] rounded-lg p-8 text-center text-xs text-[#6B7280]">
              Loading saved research topics...
            </div>
          ) : visibleIdeas.length === 0 ? (
            <div className="bg-white border border-[#E5E7EB] rounded-lg p-10 text-center space-y-3">
              <div className="text-sm font-medium text-[#14171F]">
                Pick a Cambodia niche or enter your own topic above
              </div>
              <p className="text-xs text-[#6B7280] max-w-md mx-auto">
                AI Research discovers grounded Khmer video titles, opening 3-second hooks, relevance scores, source URLs, and peak Phnom Penh (ICT) posting times — persisted in SQLite.
              </p>
              <button
                type="button"
                onClick={() => void runResearch()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Run First Research Batch
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B6270]">
                <div className="flex items-center gap-1.5">
                  {(["all", "new", "saved", "used"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize ${
                        statusFilter === tab
                          ? "bg-[#14171F] text-white"
                          : "bg-white border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                  {source && (
                    <span className="ml-1.5 font-mono text-[11px] text-[#6B7280]">
                      · {source}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void runResearch()}
                  className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium"
                >
                  <RefreshCw className="h-3 w-3" />
                  Research More
                </button>
              </div>

              <div className="bg-white border border-[#E5E7EB] rounded-lg divide-y divide-[#E5E7EB]">
                {visibleIdeas.map((idea, idx) => (
                  <article key={idea.id || idx} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] font-medium">
                          {idea.category}
                        </span>
                        {typeof idea.relevanceScore === "number" && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F0FDF4] text-[#15803D] font-mono font-semibold">
                            {idea.relevanceScore}/100
                          </span>
                        )}
                        {idea.isDuplicate && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FEFCE8] text-[#A16207] font-medium">
                            Duplicate
                          </span>
                        )}
                        {idea.status === "used" && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#4B5563] font-medium">
                            Sent to Studio
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono text-[#374151]">
                          <Clock className="h-3 w-3 text-[#9CA3AF]" />
                          {idea.recommendedSlot}
                        </span>
                        {idea.suggestedStyle && (
                          <span className="text-[#6B7280]">
                            · <strong className="text-[#374151]">{idea.suggestedStyle}</strong>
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
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium ${
                              idea.status === "saved"
                                ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                                : "border-[#E5E7EB] text-[#4B5563] hover:bg-[#F3F4F6]"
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
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[11px] font-medium text-[#374151]"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-[#16A34A]" />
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#14171F] hover:bg-[#272B36] text-white text-[11px] font-medium"
                        >
                          Create Video
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        {idea.id && (
                          <button
                            type="button"
                            onClick={() => void handleSetStatus(idea, "dismissed")}
                            className="p-1 text-[#9CA3AF] hover:text-[#DC2626]"
                            title="Dismiss topic"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="text-sm font-semibold text-[#14171F] leading-snug">
                      {idea.titleKhmer}
                    </h3>

                    <div className="pl-3 border-l-2 border-[#2563EB] text-xs text-[#374151]">
                      <span className="text-[11px] font-medium text-[#6B7280] block mb-0.5">
                        3-Second Opening Hook
                      </span>
                      {idea.hookKhmer}
                    </div>

                    {idea.summary && (
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        {idea.summary}
                      </p>
                    )}

                    {idea.whyCambodia && (
                      <p className="text-[11px] text-[#5B6270] leading-relaxed">
                        <strong className="text-[#374151]">Why Cambodia:</strong>{" "}
                        {idea.whyCambodia}
                      </p>
                    )}

                    {idea.sourceUrls && idea.sourceUrls.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] font-medium text-[#6B7280]">
                          Sources:
                        </span>
                        {idea.sourceUrls.slice(0, 3).map((u, uIdx) => (
                          <a
                            key={uIdx}
                            href={u}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#BFDBFE] text-[10px] text-[#2563EB] truncate max-w-[220px]"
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

        {/* Right 4 cols: Recent Research History */}
        <aside className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#4B5563]" />
              <h2 className="text-sm font-semibold text-[#14171F]">
                Recent Research Runs
              </h2>
            </div>
            <span className="text-[11px] font-mono text-[#6B7280]">
              {recentNiches.length}
            </span>
          </div>

          {loadingHistory ? (
            <div className="p-5 text-xs text-[#6B7280] text-center">
              Loading history...
            </div>
          ) : recentNiches.length === 0 ? (
            <div className="p-5 text-xs text-[#6B7280] text-center">
              Your past topic research prompts will appear here for 1-click re-runs.
            </div>
          ) : (
            <div className="divide-y divide-[#F3F4F6]">
              {recentNiches.map((run) => (
                <div
                  key={run.id}
                  className="px-4 py-3 flex items-start justify-between gap-2 hover:bg-[#FAFAF8] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#14171F] line-clamp-2">
                      {run.topic || "Cambodia Topic Research"}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-[#6B7280]">
                      {formatICT(run.startedAt)} ICT
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={researching}
                    onClick={() => void runResearch(run.topic)}
                    className="text-[11px] font-medium text-[#2563EB] hover:underline shrink-0 pt-0.5 disabled:opacity-50"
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
