(() => {
  const form = document.getElementById("tts-form");
  const filenameInput = document.getElementById("filename");
  const presetSelect = document.getElementById("preset");
  const voiceSelect = document.getElementById("voice");
  const modelSelect = document.getElementById("model");
  const engineEdgeBtn = document.getElementById("engine-edge-btn");
  const engineGeminiBtn = document.getElementById("engine-gemini-btn");
  const engineHint = document.getElementById("engine-hint");
  const quickTestEdgeBtn = document.getElementById("quick-test-edge-btn");
  const speedInput = document.getElementById("speed");
  const speedValue = document.getElementById("speed-value");
  const enableSfxToggle = document.getElementById("enable-sfx-toggle");
  const sfxLevelSelect = document.getElementById("sfx-level");
  const localAgentSelect = document.getElementById("local-agent");
  const styleTextarea = document.getElementById("style");
  const scriptTextarea = document.getElementById("script-text");
  const scriptStats = document.getElementById("script-stats");
  const scriptError = document.getElementById("script-error");
  const apiKeyInput = document.getElementById("api-key");
  const toggleKeyBtn = document.getElementById("toggle-key-btn");
  const generateBtn = document.getElementById("generate-btn");
  const generateSpinner = document.getElementById("generate-spinner");
  const generateBtnLabel = document.getElementById("generate-btn-label");
  const improveBtn = document.getElementById("improve-btn");
  const improveSpinner = document.getElementById("improve-spinner");
  const improveBtnLabel = document.getElementById("improve-btn-label");
  const clearBtn = document.getElementById("clear-btn");
  const cleanScriptBtn = document.getElementById("clean-script-btn");
  const refreshFilesBtn = document.getElementById("refresh-files-btn");
  const autoApplyToggle = document.getElementById("auto-apply-toggle");
  const statusBar = document.getElementById("status-bar");
  const outputDirLabel = document.getElementById("output-dir-label");
  const keyStatusBadge = document.getElementById("key-status-badge");
  const memoryBadge = document.getElementById("memory-badge");

  const playerTitle = document.getElementById("player-title");
  const playerMeta = document.getElementById("player-meta");
  const audioPlayer = document.getElementById("audio-player");
  const playerLinks = document.getElementById("player-links");
  const downloadMp3Link = document.getElementById("download-mp3-link");
  const downloadWavLink = document.getElementById("download-wav-link");
  const downloadSrtLink = document.getElementById("download-srt-link");
  const downloadVttLink = document.getElementById("download-vtt-link");
  const copySrtBtn = document.getElementById("copy-srt-btn");
  const copySkillBtn = document.getElementById("copy-skill-btn");
  const ccLiveBox = document.getElementById("cc-live-box");
  const ccLiveText = document.getElementById("cc-live-text");
  const ccDetails = document.getElementById("cc-details");
  const ccRawText = document.getElementById("cc-raw-text");

  const feedbackForm = document.getElementById("feedback-form");
  const rateGoodBtn = document.getElementById("rate-good-btn");
  const rateBadBtn = document.getElementById("rate-bad-btn");
  const feedbackNoteInput = document.getElementById("feedback-note");
  const feedbackSubmitBtn = document.getElementById("feedback-submit-btn");
  const feedbackResult = document.getElementById("feedback-result");

  const addRuleForm = document.getElementById("add-rule-form");
  const newRuleInput = document.getElementById("new-rule-input");
  const ruleListEl = document.getElementById("rule-list");
  const memoryCountEl = document.getElementById("memory-count");

  const fileListEl = document.getElementById("file-list");
  const libraryCountEl = document.getElementById("library-count");

  const deleteDialog = document.getElementById("delete-dialog");
  const deleteDialogBody = document.getElementById("delete-dialog-body");

  const videoTopicInput = document.getElementById("video-topic");
  const videoDurationSelect = document.getElementById("video-duration");
  const videoFormatSelect = document.getElementById("video-format");
  const videoStyleSelect = document.getElementById("video-style");
  const videoThemeSelect = document.getElementById("video-theme");
  const videoUseSelectedToggle = document.getElementById("video-use-selected");
  const videoSelectedLabel = document.getElementById("video-selected-label");
  const genVideoBtn = document.getElementById("gen-video-btn");
  const genVideoSpinner = document.getElementById("gen-video-spinner");
  const genVideoBtnLabel = document.getElementById("gen-video-btn-label");
  const cancelVideoBtn = document.getElementById("cancel-video-btn");
  const videoJobStatusBox = document.getElementById("video-job-status");
  const videoJobMeta = document.getElementById("video-job-meta");
  const videoJobLog = document.getElementById("video-job-log");

  let presets = [];
  let allModels = [];
  let allVoices = [];
  let activeEngine = "gemini";
  let activeBaseName = "";
  let activeVideoJobId = "";
  let videoPollTimer = null;
  let activeCues = [];
  let activeSrtRaw = "";
  let selectedRating = "";
  let pendingDeleteBase = "";
  let timerHandle = null;

  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    let pressedOutside = false;
    deleteDialog.addEventListener("pointerdown", (e) => {
      pressedOutside = isOutside(e, deleteDialog);
    });
    deleteDialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutside(e, deleteDialog)) {
        deleteDialog.close("cancel");
      }
    });
  }

  function formatDuration(sec) {
    if (!sec || sec <= 0) return "--:--";
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function formatBytes(bytes) {
    if (!bytes) return "";
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function setStatus(message, type = "info") {
    statusBar.hidden = false;
    statusBar.textContent = message;
    statusBar.className = "status-bar";
    if (type === "success") statusBar.classList.add("is-success");
    if (type === "error") statusBar.classList.add("is-error");
  }

  function updateScriptStats() {
    const len = scriptTextarea.value.trim().length;
    const estSec = Math.round(len / 14);
    scriptStats.textContent =
      len > 0
        ? `${len.toLocaleString()} chars · ~${formatDuration(estSec)}`
        : "0 chars";
  }

  function setRatingUI(rating) {
    selectedRating = rating;
    rateGoodBtn.classList.toggle("is-selected", rating === "good");
    rateGoodBtn.setAttribute("aria-pressed", String(rating === "good"));
    rateBadBtn.classList.toggle("is-selected", rating === "bad");
    rateBadBtn.setAttribute("aria-pressed", String(rating === "bad"));
  }

  function parseSRT(srtText) {
    const cues = [];
    const blocks = srtText.replace(/\r\n/g, "\n").trim().split(/\n\n+/);
    const toSec = (ts) => {
      const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
      if (!m) return 0;
      return (
        Number(m[1]) * 3600 +
        Number(m[2]) * 60 +
        Number(m[3]) +
        Number(m[4]) / 1000
      );
    };
    for (const block of blocks) {
      const lines = block.split("\n");
      if (lines.length < 3) continue;
      const times = lines[1].split("-->");
      if (times.length !== 2) continue;
      cues.push({
        start: toSec(times[0]),
        end: toSec(times[1]),
        text: lines.slice(2).join(" "),
      });
    }
    return cues;
  }

  async function loadSubtitles(srtFile) {
    activeCues = [];
    activeSrtRaw = "";
    if (!srtFile) {
      ccLiveBox.hidden = true;
      ccDetails.hidden = true;
      copySrtBtn.hidden = true;
      return;
    }
    try {
      const res = await fetch(
        `/api/audio/${encodeURIComponent(srtFile)}?t=${Date.now()}`,
      );
      if (!res.ok) throw new Error("not found");
      const text = await res.text();
      activeSrtRaw = text;
      activeCues = parseSRT(text);
      ccRawText.textContent = text;
      ccLiveText.textContent =
        activeCues[0]?.text || "Play audio to preview synced subtitles...";
      ccLiveBox.hidden = false;
      ccDetails.hidden = false;
      copySrtBtn.hidden = false;
    } catch {
      ccLiveBox.hidden = true;
      ccDetails.hidden = true;
      copySrtBtn.hidden = true;
    }
  }

  audioPlayer.addEventListener("timeupdate", () => {
    if (activeCues.length === 0) return;
    const t = audioPlayer.currentTime;
    const match = activeCues.find((c) => t >= c.start && t <= c.end);
    if (match) {
      ccLiveText.textContent = match.text;
    }
  });

  copySrtBtn.addEventListener("click", async () => {
    if (!activeSrtRaw) return;
    try {
      await navigator.clipboard.writeText(activeSrtRaw);
      const old = copySrtBtn.textContent;
      copySrtBtn.textContent = "Copied!";
      setTimeout(() => {
        copySrtBtn.textContent = old;
      }, 1500);
    } catch {
      setStatus("Could not copy SRT to clipboard.", "error");
    }
  });

  if (copySkillBtn) {
    copySkillBtn.addEventListener("click", async () => {
      try {
        const res = await fetch(`/api/skill?t=${Date.now()}`);
        if (!res.ok) throw new Error("not found");
        const text = await res.text();
        await navigator.clipboard.writeText(text);
        const old = copySkillBtn.textContent;
        copySkillBtn.textContent = "Skill Copied!";
        setTimeout(() => {
          copySkillBtn.textContent = old;
        }, 1600);
      } catch {
        setStatus("Could not copy SKILL.md to clipboard.", "error");
      }
    });
  }

  function selectAudio(group, autoplay = false) {
    activeBaseName = group.baseName;
    if (videoSelectedLabel) {
      videoSelectedLabel.textContent = group.baseName || "none";
    }
    const playable = group.mp3File || group.wavFile;
    if (!playable) return;

    audioPlayer.src = `/api/audio/${encodeURIComponent(playable)}?t=${Date.now()}`;
    playerTitle.textContent = group.baseName;
    playerMeta.textContent =
      group.durationSec > 0 ? formatDuration(group.durationSec) : "Ready";

    playerLinks.hidden = false;
    feedbackForm.hidden = false;
    feedbackResult.hidden = true;
    feedbackNoteInput.value = "";
    setRatingUI("");

    if (group.mp3File) {
      downloadMp3Link.hidden = false;
      downloadMp3Link.href = `/api/audio/${encodeURIComponent(group.mp3File)}?download=1`;
    } else {
      downloadMp3Link.hidden = true;
    }
    if (group.wavFile) {
      downloadWavLink.hidden = false;
      downloadWavLink.href = `/api/audio/${encodeURIComponent(group.wavFile)}?download=1`;
    } else {
      downloadWavLink.hidden = true;
    }
    if (group.srtFile) {
      downloadSrtLink.hidden = false;
      downloadSrtLink.href = `/api/audio/${encodeURIComponent(group.srtFile)}?download=1`;
    } else {
      downloadSrtLink.hidden = true;
    }
    if (group.vttFile) {
      downloadVttLink.hidden = false;
      downloadVttLink.href = `/api/audio/${encodeURIComponent(group.vttFile)}?download=1`;
    } else {
      downloadVttLink.hidden = true;
    }

    loadSubtitles(group.srtFile);

    if (autoplay) {
      audioPlayer.play().catch(() => {});
    }
    highlightActiveItem();
  }

  function highlightActiveItem() {
    for (const el of fileListEl.querySelectorAll(".file-item")) {
      el.classList.toggle("is-active", el.dataset.base === activeBaseName);
    }
  }

  function renderMemory(mem) {
    const rules = mem.learnedRules || [];
    const activeCount = rules.filter((r) => r.enabled).length;
    autoApplyToggle.checked = Boolean(mem.autoApply);
    memoryBadge.textContent = `Agent Rules: ${activeCount} active`;
    memoryCountEl.textContent = `${activeCount}/${rules.length} active`;

    ruleListEl.textContent = "";
    if (rules.length === 0) {
      const p = document.createElement("p");
      p.className = "empty-state";
      p.textContent =
        "No learned rules yet. Rate a voiceover or add a rule above.";
      ruleListEl.appendChild(p);
      return;
    }

    for (const rule of rules) {
      const row = document.createElement("div");
      row.className = "rule-item" + (rule.enabled ? "" : " is-disabled");

      const main = document.createElement("label");
      main.className = "rule-main";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = Boolean(rule.enabled);
      cb.addEventListener("change", async () => {
        const res = await fetch("/api/memory/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: rule.id, enabled: cb.checked }),
        });
        if (res.ok) {
          const data = await res.json();
          renderMemory(data.memory);
        }
      });

      const body = document.createElement("span");
      const tag = document.createElement("span");
      tag.className = "rule-tag";
      tag.textContent = rule.category || "style";
      body.appendChild(tag);
      body.appendChild(document.createTextNode(rule.rule));

      main.append(cb, body);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "rule-del-btn";
      del.textContent = "x";
      del.title = "Remove rule";
      del.addEventListener("click", async () => {
        const res = await fetch(
          `/api/memory/rules/${encodeURIComponent(rule.id)}`,
          {
            method: "DELETE",
          },
        );
        if (res.ok) {
          const data = await res.json();
          renderMemory(data.memory);
        }
      });

      row.append(main, del);
      ruleListEl.appendChild(row);
    }
  }

  function renderFileList(files) {
    libraryCountEl.textContent = `${files.length} ${files.length === 1 ? "file" : "files"}`;
    fileListEl.textContent = "";

    if (files.length === 0) {
      const p = document.createElement("p");
      p.className = "empty-state";
      p.textContent =
        "No voiceovers found yet. Generate your first one on the left.";
      fileListEl.appendChild(p);
      return;
    }

    for (const item of files) {
      const card = document.createElement("div");
      card.className = "file-item";
      card.dataset.base = item.baseName;
      if (item.baseName === activeBaseName) {
        card.classList.add("is-active");
      }

      const nameEl = document.createElement("div");
      nameEl.className = "file-name";
      nameEl.textContent = item.baseName;

      const metaParts = [];
      if (item.durationSec > 0)
        metaParts.push(formatDuration(item.durationSec));
      if (item.mp3Size) metaParts.push(`MP3 ${formatBytes(item.mp3Size)}`);
      if (item.wavSize) metaParts.push(`WAV ${formatBytes(item.wavSize)}`);
      if (item.modTime) metaParts.push(item.modTime);

      const metaEl = document.createElement("div");
      metaEl.className = "file-meta";
      metaEl.textContent = metaParts.join(" · ");

      const actionsEl = document.createElement("div");
      actionsEl.className = "file-actions";

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "btn btn-subtle btn-sm";
      playBtn.textContent = "Play";
      playBtn.addEventListener("click", () => selectAudio(item, true));
      actionsEl.appendChild(playBtn);

      if (item.mp3File) {
        const dlMp3 = document.createElement("a");
        dlMp3.className = "btn btn-subtle btn-sm";
        dlMp3.href = `/api/audio/${encodeURIComponent(item.mp3File)}?download=1`;
        dlMp3.textContent = "MP3";
        actionsEl.appendChild(dlMp3);
      }

      if (item.wavFile) {
        const dlWav = document.createElement("a");
        dlWav.className = "btn btn-subtle btn-sm";
        dlWav.href = `/api/audio/${encodeURIComponent(item.wavFile)}?download=1`;
        dlWav.textContent = "WAV";
        actionsEl.appendChild(dlWav);
      }

      if (item.srtFile) {
        const dlSrt = document.createElement("a");
        dlSrt.className = "btn btn-subtle btn-sm";
        dlSrt.href = `/api/audio/${encodeURIComponent(item.srtFile)}?download=1`;
        dlSrt.textContent = "SRT";
        actionsEl.appendChild(dlSrt);
      }

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger-outline btn-sm";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        pendingDeleteBase = item.baseName;
        deleteDialogBody.textContent = `Delete "${item.baseName}" (.mp3 / .wav) from disk?`;
        deleteDialog.showModal();
      });
      actionsEl.appendChild(delBtn);

      card.append(nameEl, metaEl, actionsEl);
      fileListEl.appendChild(card);
    }
  }

  async function loadConfig() {
    const res = await fetch("/api/config");
    const data = await res.json();

    outputDirLabel.textContent = `Output: ${data.outputDir}`;
    keyStatusBadge.textContent = `API Keys: ${data.keyCount} configured`;

    presets = data.stylePresets || [];
    allVoices = data.voices || [];
    allModels = data.models || [];

    applyEngineFilter("gemini");
    const localAgents = data.localAgents || [];
    localAgentSelect.textContent = "";
    if (localAgents.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No local AI agents found";
      localAgentSelect.appendChild(opt);
      localAgentSelect.disabled = true;
    } else {
      localAgentSelect.disabled = false;
      const autoOpt = document.createElement("option");
      autoOpt.value = "auto";
      autoOpt.textContent = `Auto (${localAgents[0].id} -> failover)`;
      localAgentSelect.appendChild(autoOpt);
      for (const a of localAgents) {
        const opt = document.createElement("option");
        opt.value = a.id;
        opt.textContent = a.label;
        localAgentSelect.appendChild(opt);
      }
      const savedAgent = localStorage.getItem("tts_local_agent");
      if (
        savedAgent &&
        (savedAgent === "auto" || localAgents.some((a) => a.id === savedAgent))
      ) {
        localAgentSelect.value = savedAgent;
      } else if (
        data.defaultLocalAgent &&
        localAgents.some((a) => a.id === data.defaultLocalAgent)
      ) {
        localAgentSelect.value = data.defaultLocalAgent;
      } else {
        localAgentSelect.value = "auto";
      }
    }
  }

  function syncEngineUI() {
    const isEdge = activeEngine === "edge";
    if (engineEdgeBtn && engineGeminiBtn) {
      engineEdgeBtn.classList.toggle("is-active", isEdge);
      engineEdgeBtn.setAttribute("aria-pressed", String(isEdge));
      engineGeminiBtn.classList.toggle("is-active", !isEdge);
      engineGeminiBtn.setAttribute("aria-pressed", String(!isEdge));
    }
    if (engineHint) {
      engineHint.textContent = isEdge
        ? "100% free · No API key needed"
        : "Uses Gemini API key";
    }
  }

  function applyEngineFilter(engine) {
    const isEdge = engine === "edge";
    activeEngine = isEdge ? "edge" : "gemini";

    const prevModel = modelSelect.value;
    const prevVoice = voiceSelect.value;
    const prevPreset = presetSelect.value;

    const filteredModels = allModels.filter((m) =>
      isEdge
        ? m.id === "edge-neural-khmer"
        : m.id !== "edge-neural-khmer",
    );
    modelSelect.textContent = "";
    for (const m of filteredModels) {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.description
        ? `${m.label} (${m.description})`
        : m.label;
      modelSelect.appendChild(opt);
    }
    if (filteredModels.some((m) => m.id === prevModel)) {
      modelSelect.value = prevModel;
    } else if (filteredModels.length > 0) {
      modelSelect.value = filteredModels[0].id;
    }

    const filteredVoices = allVoices.filter((v) =>
      isEdge ? v.id.startsWith("km-KH-") : !v.id.startsWith("km-KH-"),
    );
    voiceSelect.textContent = "";
    for (const v of filteredVoices) {
      const opt = document.createElement("option");
      opt.value = v.id;
      opt.textContent = v.description
        ? `${v.label} — ${v.description}`
        : v.label;
      voiceSelect.appendChild(opt);
    }
    if (filteredVoices.some((v) => v.id === prevVoice)) {
      voiceSelect.value = prevVoice;
    } else if (!isEdge && filteredVoices.some((v) => v.id === "Charon")) {
      voiceSelect.value = "Charon";
    } else if (filteredVoices.length > 0) {
      voiceSelect.value = filteredVoices[0].id;
    }

    const filteredPresets = presets.filter((p) => {
      if (p.id === "custom") return true;
      if (isEdge) return p.engine === "edge";
      return p.engine !== "edge";
    });
    presetSelect.textContent = "";
    for (const p of filteredPresets) {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name;
      presetSelect.appendChild(opt);
    }
    if (filteredPresets.some((p) => p.id === prevPreset)) {
      presetSelect.value = prevPreset;
    } else if (filteredPresets.length > 0) {
      presetSelect.value = filteredPresets[0].id;
      styleTextarea.value = filteredPresets[0].prompt;
    }

    syncEngineUI();
  }

  function selectEdgeTTSMode() {
    applyEngineFilter("edge");
  }

  function selectGeminiTTSMode() {
    applyEngineFilter("gemini");
  }

  async function loadMemory() {
    const res = await fetch("/api/memory");
    const data = await res.json();
    renderMemory(data);
    if (data.preferredVoice) {
      const prefEngine = data.preferredVoice.startsWith("km-KH-")
        ? "edge"
        : "gemini";
      applyEngineFilter(prefEngine);
      if (
        Array.from(voiceSelect.options).some(
          (o) => o.value === data.preferredVoice,
        )
      ) {
        voiceSelect.value = data.preferredVoice;
      }
    }
    if (
      data.preferredSpeed &&
      data.preferredSpeed >= 0.8 &&
      data.preferredSpeed <= 1.35
    ) {
      speedInput.value = Number(data.preferredSpeed).toFixed(2);
      speedValue.textContent = `${Number(data.preferredSpeed).toFixed(2)}x`;
    }
    syncEngineUI();
  }

  async function loadFiles(autoSelectFirst = false) {
    const res = await fetch("/api/files");
    const data = await res.json();
    const files = data.files || [];
    renderFileList(files);
    if (autoSelectFirst && files.length > 0 && !activeBaseName) {
      selectAudio(files[0], false);
    }
    return files;
  }

  presetSelect.addEventListener("change", () => {
    const match = presets.find((p) => p.id === presetSelect.value);
    if (match && match.id !== "custom") {
      styleTextarea.value = match.prompt;
    }
  });

  speedInput.addEventListener("input", () => {
    speedValue.textContent = `${Number(speedInput.value).toFixed(2)}x`;
  });

  modelSelect.addEventListener("change", () => {
    if (
      modelSelect.value === "edge-neural-khmer" &&
      !voiceSelect.value.startsWith("km-KH-")
    ) {
      voiceSelect.value = "km-KH-PisethNeural";
    } else if (
      modelSelect.value !== "edge-neural-khmer" &&
      voiceSelect.value.startsWith("km-KH-")
    ) {
      voiceSelect.value = "Charon";
    }
    syncEngineUI();
  });

  voiceSelect.addEventListener("change", () => {
    if (voiceSelect.value.startsWith("km-KH-")) {
      modelSelect.value = "edge-neural-khmer";
    } else if (modelSelect.value === "edge-neural-khmer") {
      modelSelect.value = "gemini-3.8-flash-tts";
    }
    syncEngineUI();
  });

  if (engineEdgeBtn) {
    engineEdgeBtn.addEventListener("click", () => {
      selectEdgeTTSMode();
      setStatus(
        "Switched to Edge TTS (Free · Native Khmer Male Piseth, Clean Brother style).",
        "info",
      );
    });
  }

  if (engineGeminiBtn) {
    engineGeminiBtn.addEventListener("click", () => {
      selectGeminiTTSMode();
      setStatus("Switched to Gemini / Google TTS (Charon).", "info");
    });
  }

  if (quickTestEdgeBtn) {
    quickTestEdgeBtn.addEventListener("click", () => {
      selectEdgeTTSMode();
      if (!scriptTextarea.value.trim()) {
        scriptTextarea.value =
          "សួស្តីប្អូនៗ! ថ្ងៃនេះបងសាកសំឡេង Edge TTS ភាសាខ្មែរឥតគិតថ្លៃ ស្ដាប់មើល៍ តើច្បាស់ ហើយធម្មជាតិដូចមនុស្សពិតទេ?";
        updateScriptStats();
      }
      if (!filenameInput.value.trim()) {
        filenameInput.value = "edge_tts_test";
      }
      form.requestSubmit();
    });
  }

  localAgentSelect.addEventListener("change", () => {
    localStorage.setItem("tts_local_agent", localAgentSelect.value);
  });

  scriptTextarea.addEventListener("input", () => {
    updateScriptStats();
    if (scriptTextarea.value.trim()) {
      scriptTextarea.setAttribute("aria-invalid", "false");
      scriptError.textContent = "";
    }
  });

  autoApplyToggle.addEventListener("change", async () => {
    await fetch("/api/memory/auto-apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ autoApply: autoApplyToggle.checked }),
    });
    setStatus(
      autoApplyToggle.checked
        ? "Auto-apply enabled: learned rules will automatically guide every generation."
        : "Auto-apply paused: generating with raw style prompt & script only.",
      "info",
    );
  });

  toggleKeyBtn.addEventListener("click", () => {
    const showing = apiKeyInput.type === "text";
    apiKeyInput.type = showing ? "password" : "text";
    toggleKeyBtn.setAttribute("aria-pressed", String(!showing));
    toggleKeyBtn.textContent = showing ? "Show" : "Hide";
  });

  cleanScriptBtn.addEventListener("click", () => {
    const cleaned = scriptTextarea.value
      .replace(/^\[[^\]]*\]\s*$/gm, "")
      .replace(/\s*->\s*/g, ", ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    scriptTextarea.value = cleaned;
    updateScriptStats();
    setStatus("Cleaned timestamp headers and arrows from script.", "info");
  });

  clearBtn.addEventListener("click", () => {
    scriptTextarea.value = "";
    updateScriptStats();
    scriptTextarea.focus();
  });

  refreshFilesBtn.addEventListener("click", () => {
    loadFiles(false).then(() => setStatus("File list refreshed.", "info"));
  });

  rateGoodBtn.addEventListener("click", () => setRatingUI("good"));
  rateBadBtn.addEventListener("click", () => setRatingUI("bad"));

  feedbackForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeBaseName) return;
    const rating =
      selectedRating || (feedbackNoteInput.value.trim() ? "bad" : "good");
    setRatingUI(rating);

    feedbackSubmitBtn.disabled = true;
    feedbackSubmitBtn.textContent = "Learning...";
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseName: activeBaseName,
          rating,
          feedback: feedbackNoteInput.value.trim(),
          style: styleTextarea.value.trim(),
          voice: voiceSelect.value,
          speed: Number(speedInput.value),
          agent: localAgentSelect.value,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Learning failed");

      if (data.memory) renderMemory(data.memory);
      if (data.improvedStyle) {
        styleTextarea.value = data.improvedStyle;
      }
      if (
        data.suggestedSpeed &&
        data.suggestedSpeed >= 0.8 &&
        data.suggestedSpeed <= 1.35
      ) {
        speedInput.value = Number(data.suggestedSpeed).toFixed(2);
        speedValue.textContent = `${Number(data.suggestedSpeed).toFixed(2)}x`;
      }

      feedbackResult.hidden = false;
      const via = data.agentUsed ? ` via ${data.agentUsed}` : "";
      feedbackResult.textContent = data.summary
        ? `Learned (${data.learnedCount} new${via}): ${data.summary}`
        : `Saved "${rating}" rating to agent memory.`;
      feedbackNoteInput.value = "";
    } catch (err) {
      setStatus(err.message, "error");
    } finally {
      feedbackSubmitBtn.disabled = false;
      feedbackSubmitBtn.textContent = "Learn";
    }
  });

  addRuleForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const rule = newRuleInput.value.trim();
    if (!rule) return;
    const res = await fetch("/api/memory/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "style", rule }),
    });
    if (res.ok) {
      const data = await res.json();
      renderMemory(data.memory);
      newRuleInput.value = "";
    }
  });

  improveBtn.addEventListener("click", async () => {
    const text = scriptTextarea.value.trim();
    if (!text) {
      scriptTextarea.setAttribute("aria-invalid", "true");
      scriptError.textContent =
        "Paste a script first so the AI agent can improve it.";
      scriptTextarea.focus();
      return;
    }

    const selectedAgent = localAgentSelect.value || "auto";
    improveBtn.disabled = true;
    improveSpinner.hidden = false;
    improveBtnLabel.textContent = "Improving...";
    setStatus(
      `Local AI Agent (${selectedAgent}) is polishing your style prompt and script...`,
      "info",
    );

    try {
      const res = await fetch("/api/improve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          style: styleTextarea.value.trim(),
          text,
          agent: selectedAgent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Improve failed");

      if (data.improvedStyle) styleTextarea.value = data.improvedStyle;
      if (data.improvedScript) {
        scriptTextarea.value = data.improvedScript;
        updateScriptStats();
      }
      const notes = (data.changesSummary || []).join(" · ");
      const via = data.agentUsed ? ` via ${data.agentUsed}` : "";
      setStatus(
        notes
          ? `AI Improved${via}: ${notes}`
          : `Script and style prompt improved${via}.`,
        "success",
      );
    } catch (err) {
      setStatus(err.message, "error");
    } finally {
      improveBtn.disabled = false;
      improveSpinner.hidden = true;
      improveBtnLabel.textContent = "AI Improve Script";
    }
  });

  deleteDialog.addEventListener("close", async () => {
    const choice = deleteDialog.returnValue;
    deleteDialog.returnValue = "";
    if (choice !== "delete" || !pendingDeleteBase) {
      pendingDeleteBase = "";
      return;
    }
    const target = pendingDeleteBase;
    pendingDeleteBase = "";
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(target)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      if (activeBaseName === target) {
        activeBaseName = "";
        audioPlayer.removeAttribute("src");
        audioPlayer.load();
        playerTitle.textContent = "No file selected";
        playerMeta.textContent = "Select or generate audio";
        playerLinks.hidden = true;
        feedbackForm.hidden = true;
      }
      await loadFiles(false);
      setStatus(`Deleted "${target}".`, "success");
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = scriptTextarea.value.trim();
    if (!text) {
      scriptTextarea.setAttribute("aria-invalid", "true");
      scriptError.textContent =
        "Please paste or type a script before generating.";
      scriptTextarea.focus();
      return;
    }

    const startTime = Date.now();
    generateBtn.disabled = true;
    generateSpinner.hidden = false;
    generateBtnLabel.textContent = "Generating...";
    setStatus("Calling Gemini TTS API... (0s elapsed)", "info");

    timerHandle = setInterval(() => {
      const sec = Math.floor((Date.now() - startTime) / 1000);
      setStatus(
        `Generating voiceover with ${voiceSelect.value}... (${sec}s elapsed)`,
        "info",
      );
    }, 1000);

    try {
      const payload = {
        filename: filenameInput.value.trim(),
        model: modelSelect.value,
        voice: voiceSelect.value,
        style: styleTextarea.value.trim(),
        text,
        speed: Number(speedInput.value),
        enableSfx: enableSfxToggle.checked,
        sfxLevel: sfxLevelSelect.value,
        apiKey: apiKeyInput.value.trim(),
      };

      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const memNote = data.appliedMemory ? " · learned rules applied" : "";
      const ccNote = data.srtFile
        ? ` · ${data.cueCount} CC cues (.srt/.vtt)`
        : "";
      const sfxNote =
        data.sfxCount > 0 ? ` · ${data.sfxCount} auto SFX mixed` : "";
      setStatus(
        `Saved ${data.mp3File}, ${data.wavFile} (${formatDuration(data.durationSec)}) in ${elapsed}s${sfxNote}${ccNote}${memNote}.`,
        "success",
      );

      const files = await loadFiles(false);
      const created = files.find((f) => f.baseName === data.baseName);
      if (created) {
        selectAudio(created, true);
      }
    } catch (err) {
      setStatus(err.message || "Generation failed.", "error");
    } finally {
      clearInterval(timerHandle);
      timerHandle = null;
      generateBtn.disabled = false;
      generateSpinner.hidden = true;
      generateBtnLabel.textContent = "Generate Voiceover";
    }
  });

  (async function init() {
    try {
      await loadConfig();
      await loadMemory();
      await loadFiles(true);
      updateScriptStats();
    } catch (err) {
      setStatus("Failed to load studio config: " + err.message, "error");
    }
  })();

  function stopVideoPolling() {
    if (videoPollTimer) {
      clearInterval(videoPollTimer);
      videoPollTimer = null;
    }
  }

  function setVideoBusy(busy) {
    genVideoBtn.disabled = busy;
    genVideoSpinner.hidden = !busy;
    genVideoBtnLabel.textContent = busy
      ? "Building Video..."
      : "Gen Full Video (Local AI Agent)";
    cancelVideoBtn.hidden = !busy;
  }

  async function pollVideoJob(jobId) {
    try {
      const res = await fetch(`/api/video/jobs/${encodeURIComponent(jobId)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) return;
      const job = data.job;
      videoJobStatusBox.hidden = false;
      videoJobLog.textContent = job.log || "";
      videoJobLog.scrollTop = videoJobLog.scrollHeight;

      if (job.status === "running") {
        videoJobMeta.textContent = `Running via [${job.agent}] · Folder: ${job.projectDir}`;
      } else if (job.status === "done") {
        stopVideoPolling();
        setVideoBusy(false);
        videoJobMeta.textContent = job.videoFile
          ? `Done via [${job.agent}] · Video: ${job.videoFile}`
          : `Done via [${job.agent}] · Output: ${job.projectDir}`;
        setStatus(`Full video ready in ${job.projectDir}`, "success");
      } else {
        stopVideoPolling();
        setVideoBusy(false);
        videoJobMeta.textContent = `${job.status.toUpperCase()} via [${job.agent}]: ${job.error || "Stopped"}`;
        setStatus(
          `Video generation ${job.status}: ${job.error || "Stopped"}`,
          "error",
        );
      }
    } catch {
      // keep polling on transient network blip
    }
  }

  genVideoBtn.addEventListener("click", async () => {
    const topic = videoTopicInput.value.trim();
    const script = scriptTextarea.value.trim();
    const sourceBaseName = videoUseSelectedToggle.checked ? activeBaseName : "";
    if (!topic && !script && !sourceBaseName) {
      setStatus(
        "Enter a Video Topic, paste a Script, or select an existing Voiceover first.",
        "error",
      );
      videoTopicInput.focus();
      return;
    }

    stopVideoPolling();
    setVideoBusy(true);
    videoJobStatusBox.hidden = false;
    videoJobMeta.textContent = `Launching local AI agent (${localAgentSelect.value || "auto"})...`;
    videoJobLog.textContent = "";

    try {
      const res = await fetch("/api/video/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          script,
          sourceBaseName,
          format: videoFormatSelect.value,
          duration: videoDurationSelect.value,
          visualStyle: videoStyleSelect.value,
          voiceStyle: styleTextarea.value.trim(),
          theme: videoThemeSelect.value,
          voice: voiceSelect.value,
          model: modelSelect.value,
          agent: localAgentSelect.value || "auto",
          projectName: filenameInput.value.trim() || sourceBaseName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok)
        throw new Error(data.error || "Failed to start video job");

      activeVideoJobId = data.job.id;
      videoJobMeta.textContent = `Running via [${data.job.agent}] · Folder: ${data.job.projectDir}`;
      videoJobLog.textContent = data.job.log || "";
      setStatus(
        `Local AI agent [${data.job.agent}] is building your full video in ${data.job.projectDir}...`,
        "info",
      );

      videoPollTimer = setInterval(() => pollVideoJob(activeVideoJobId), 2000);
    } catch (err) {
      setVideoBusy(false);
      videoJobMeta.textContent = `Error: ${err.message}`;
      setStatus(err.message, "error");
    }
  });

  cancelVideoBtn.addEventListener("click", async () => {
    if (!activeVideoJobId) return;
    await fetch(
      `/api/video/jobs/${encodeURIComponent(activeVideoJobId)}/cancel`,
      { method: "POST" },
    );
    stopVideoPolling();
    setVideoBusy(false);
    videoJobMeta.textContent = "Canceled by user.";
    setStatus("Video generation canceled.", "info");
  });
})();
