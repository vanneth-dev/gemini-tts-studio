# Khmer Video & MMO Studio (`gemini-tts-studio`)

Local all-in-one **Khmer AI Video, Voiceover & Multi-Platform Publishing Studio** — powered by **Go**, **SQLite**, and **React + TypeScript**. Zero monthly SaaS fees, native Phnom Penh Khmer voiceovers, and cloud-safe scheduling (upload now, close your Mac, platforms publish automatically).

[Quick Start](#-quick-start) · [Dashboard](#-dashboard) · [Smart Publishing](#-smart-publishing) · [Video Skills](#-video-skills-khmer-video-studio) · [Connect Channels](#-connect-channels) · [Architecture](#-architecture)

---

## ⚡ Quick Start

**Requirements:** Go `1.24+`, `ffmpeg` + `ffprobe`, `sqlite3`, Node.js `20+`, Python `3.10+`.

```bash
# 1. Clone & configure
git clone https://github.com/vanneth-dev/gemini-tts-studio.git
cd gemini-tts-studio
cp .env.example .env          # add GEMINI_API_KEY (optional if using free Edge TTS)

# 2. Launch everything (macOS / Linux)
python3 start_studio.py       # Windows: python start_studio.py
```

Open the studio:
- **Dashboard:** [http://localhost:8788](http://localhost:8788)
- **Go API:** [http://localhost:8787](http://localhost:8787)

<details>
<summary><strong>More Launcher Commands (Auto-Start, Stop, Rebuild, Docker)</strong></summary>

```bash
python3 start_studio.py --install-autostart     # auto-start on login (macOS/Windows/Linux)
python3 start_studio.py --stop                  # stop backend + dashboard
python3 start_studio.py --rebuild               # force rebuild Go binary + frontend
python3 start_studio.py --uninstall-autostart   # remove login auto-start

# Optional full-Docker mode
docker compose --profile docker-backend up -d --build
```

</details>

---

## 🖥️ Dashboard

| Page | Route | What You Can Do |
| :--- | :--- | :--- |
| **MMO Hub** | `/` | Quick Create Video, 1-Click Bulk Schedule (1/day or 2/day ICT), live KPIs & queue |
| **Create Video** | `/video` | Pick styles, generate AUTO MODE prompts, and run local AI video jobs |
| **Publish** | `/publish` | 5-step multi-platform publish wizard, live caption preview & multi-day batch schedule |
| **Calendar** | `/calendar` | Daily / weekly / monthly Cambodia ICT schedule with reschedule & safe delete |
| **Autopilot** | `/automation` | 15s background worker, daily auto-generate pipeline, and Emergency Stop |
| **Studio Tools** | Drawer | **AI Research** (`/research`), **Channels** (`/accounts`), **Library** (`/projects`), **Voice TTS** (`/voice`), **Analytics** (`/analytics`), **Logs** (`/logs`), **Memory** (`/memory`) |

---

## 🚀 Smart Publishing

- **Cloud-Safe Scheduling:** **YouTube** (`≥ 5 min` ahead) and **Facebook** (`≥ 10 min` ahead) upload immediately with native future publish times — **you can shut down your Mac** and they still publish on schedule. **Telegram, TikTok, and Instagram** run via the local 15s worker.
- **Auto Facebook Video vs. Reel (`ffprobe`):**
  - Long (`> 90s`) or widescreen (`16:9`) → posts automatically as a **Facebook Page Video** (`/{page_id}/videos`, resumable upload + title field).
  - Short (`≤ 90s`) vertical (`9:16`) → posts automatically as a **Facebook Reel** (`/{page_id}/video_reels`).
- **Auto Caption Formatting (`post.txt`):**
  - **YouTube:** Keeps full title, description, `00:00` chapters, and CTA.
  - **Facebook:** Automatically strips chapter lists, comment CTAs, and duplicate title lines so captions stay clean (body + hashtags only).

---

## 🎬 Video Skills (`khmer-video-studio`)

Link the bundled skills (`khmer-video-studio`, `khmer-summary-video`, `khmer-slide-deck`) to your AI agents (`~/.agents`, `~/.gemini`, `~/.claude`, `~/.codex`):

```bash
./install-skill.sh
```

Then type **`khmer-video-studio`** in your agent chat (or see [skills/README.md](skills/README.md) for copy-paste prompts).

### Reels & Shorts (`9:16` — `9A`–`9H`)

| Code | Style | ពន្យល់ខ្លីៗ (Khmer) | Copy-Paste Prompt |
| :--- | :--- | :--- | :--- |
| **`9A`** | **2D Sitcom + Vector UI** *(San Tin)* | តុក្កតា 2D បន្ទប់ដេក/ធ្វើការ លាយ Popup Error និង Bot AI (`$0`) | `ប្រើ khmer-video-studio (Style 9A, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **`9B`** | **Ghibli / Anime Contrast** | រូប Anime ស្អាតៗ បែប Studio Ghibli បង្ហាញជីវិតប្រចាំថ្ងៃ | `ប្រើ khmer-video-studio (Style 9B, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **`9C`** | **Claymation / Stop-Motion** | តុក្កតាដីឥដ្ឋធ្វើដោយដៃ មើលទៅគួរឱ្យស្រឡាញ់ និងកំប្លែង | `ប្រើ khmer-video-studio (Style 9C, 9:16, 35s) អំពី៖ [ប្រធានបទ]` |
| **`9D`** | **Pixar 3D Twist Mini-Movie** | តុក្កតា 3D បែប Pixar សាច់រឿងខ្លី មានចំណុចភ្ញាក់ផ្អើលចុងក្រោយ | `ប្រើ khmer-video-studio (Style 9D, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **`9E`** | **Mind-Bending Facts / What-If** | ចំណេះដឹងប្លែកៗ ឬសាកល្បង «ចុះបើ...» រហ័ស ទាក់ទាញភ្នែក | `ប្រើ khmer-video-studio (Style 9E, 9:16, 35s) អំពី៖ [ប្រធានបទ]` |
| **`9F`** | **Stoic & Dark Psychology** | រូបគំនូរបែប Noir ងងឹតៗ ពន្យល់ចិត្តវិទ្យា និងគំនិតរឹងមាំ | `ប្រើ khmer-video-studio (Style 9F, 9:16, 40s) អំពី៖ [ប្រធានបទ]` |
| **`9G`** | **30s AI Tool / Tech Bite** | បង្ហាញ UI ពិត Zoom ចំៗ ណែនាំ AI Tool ឬគន្លឹះកូដ (`$0`) | `ប្រើ khmer-video-studio (Style 9G, 9:16, 35s) អំពី៖ [ប្រធានបទ]` |
| **`9H`** | **Absurdist Meme Loop** | កំប្លែងប្លែកៗ ខ្លីៗ អាចលេងវិលជុំ (Loop) ឱ្យគេមើលម្ដងទៀត | `ប្រើ khmer-video-studio (Style 9H, 9:16, 25s) អំពី៖ [ប្រធានបទ]` |

### YouTube Long-Form (`16:9` — `11A`–`11N`)

| Code | Style | ពន្យល់ខ្លីៗ (Khmer) | Copy-Paste Prompt |
| :--- | :--- | :--- | :--- |
| **`11A`** | **Cinematic Anime Documentary** *(Default)* | វីដេអូឯកសារ Anime ស្អាតៗ សម្រាប់ចិត្តវិទ្យា និងអភិវឌ្ឍខ្លួន | `ប្រើ khmer-video-studio (Style 11A, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11B`** | **Flat Vector Explainer** *(Kurzgesagt)* | គំនូរ Vector ពណ៌ស្រស់ ពន្យល់វិទ្យាសាស្ត្រ សុខភាព និងសេដ្ឋកិច្ច | `ប្រើ khmer-video-studio (Style 11B, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11C`** | **Whiteboard / Paper Sketch** | គំនូរគូសលើក្រដាសស-លឿង ងាយយល់ សម្រាប់ហិរញ្ញវត្ថុ និងការសិក្សា | `ប្រើ khmer-video-studio (Style 11C, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11D`** | **Dark Editorial / Vox Case Study** | ផ្ទៃងងឹត លាយក្រាហ្វិកទិន្នន័យ សម្រាប់វិភាគអាជីវកម្ម និងក្រុមហ៊ុន | `ប្រើ khmer-video-studio (Style 11D, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11E`** | **Cozy Lo-Fi Night Talk** | បន្ទប់ភ្លើងលឿងកក់ក្ដៅ ភ្លៀងធ្លាក់ និយាយរឿងផ្លូវចិត្ត និងការសម្រាក | `ប្រើ khmer-video-studio (Style 11E, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11F`** | **Neo-Tech / AI Workflow Teardown** | បច្ចេកវិទ្យាអនាគត ដ្យាក្រាមប្រព័ន្ធ AI និងបង្រៀនសរសេរកូដស៊ីជម្រៅ | `ប្រើ khmer-video-studio (Style 11F, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11G`** | **3D Isometric Diorama / Clay** | បន្ទប់ 3D ខ្នាតតូចស្អាតៗ សម្រាប់រឿងការងារ និងជីវិតប្រចាំថ្ងៃ | `ប្រើ khmer-video-studio (Style 11G, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11H`** | **Noir Mystery & Dark Psychology** | ពន្លឺងងឹតអាថ៌កំបាំង សម្រាប់ចិត្តវិទ្យាងងឹត រឿងបោកប្រាស់ ឬស៊ើបអង្កេត | `ប្រើ khmer-video-studio (Style 11H, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11I`** | **2D Sitcom + Vector UI** *(San Tin)* | សាច់រឿងកំប្លែង Developer វែង (5–10 នាទី) មានតួអង្គ 2D និង Bot AI | `ប្រើ khmer-video-studio (Style 11I, 16:9, 6m) អំពី៖ [ប្រធានបទ]` |
| **`11J`** | **Historical & Map Documentary** | ផែនទីមានចលនា និងរូបប្រវត្តិសាស្ត្រ សម្រាប់រឿងប្រវត្តិសាស្ត្រ និងភូមិសាស្ត្រ | `ប្រើ khmer-video-studio (Style 11J, 16:9, 12m) អំពី៖ [ប្រធានបទ]` |
| **`11K`** | **Dark Fantasy / Graphic Novel** | គំនូរសៀវភៅកំប្លែងងងឹតៗ សម្រាប់ទស្សនវិជ្ជា និងរឿងនិទានអាថ៌កំបាំង | `ប្រើ khmer-video-studio (Style 11K, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11L`** | **"What If" Science Simulation** | រូបភាពសាកល្បងវិទ្យាសាស្ត្រ និងប្រៀបធៀប «ចុះបើរឿងនេះកើតឡើង?» | `ប្រើ khmer-video-studio (Style 11L, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11M`** | **Full Book Reading / Audiobook** | **អានសៀវភៅពេញគ្រប់ជំពូក (មិនមែនសង្ខេប)** សំឡេងស្ងប់ស្ងាត់ `20–120m+` | `ប្រើ khmer-video-studio (Style 11M, 16:9) អានសៀវភៅពេញ៖ [ឈ្មោះសៀវភៅ]` |
| **`11N`** | **Summary Video (Book, NotebookLM, Web)** | **សង្ខេបសៀវភៅ, NotebookLM / Gemini Link, Web ឬ PDF** ចែកជំពូកច្បាស់ + បញ្ជាក់ប្រភព `8–15m` | `ប្រើ khmer-summary-video (10m) សង្ខេបសៀវភៅ/Link៖ [ឈ្មោះសៀវភៅ, NotebookLM/Gemini Link ឬ Web]` |

<details>
<summary><strong>Classic Local Engines & Voice-Only (Styles 1–8 & 10 — ពន្យល់ជាភាសាខ្មែរ + Prompt)</strong></summary>

| # | Style | ពន្យល់ខ្លីៗ (Khmer) | Copy-Paste Prompt |
| :--- | :--- | :--- | :--- |
| **1** | **Khmer Comedy Animation** | តុក្កតាកំប្លែង Stickman / 2D Vector / Chibi / ក្រដាស | `ប្រើ khmer-video-studio (Style 1: Stickman/Chibi, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **2** | **Cinematic Khmer Storytelling** | រឿងខ្លី ឬឯកសារបែបភាពយន្ត មានបរិយាកាសខ្មែរពិតៗ | `ប្រើ khmer-video-studio (Style 2, 16:9, 3m) អំពី៖ [ប្រធានបទ]` |
| **3** | **3D Animated Characters** | តុក្កតា 3D បែប Pixar / SceneKit / ModernGL / Blender | `ប្រើ khmer-video-studio (Style 3: 3D Pixar, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **4** | **Realistic AI Cinema / Camera Edit** | កាត់តវីដេអូថតផ្ទាល់ ឬ AI ភាពយន្តពិតៗ និងផ្សព្វផ្សាយ | `ប្រើ khmer-video-studio (Style 4, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **5** | **Tech & Coding Explainer** | បង្រៀនសរសេរកូដ បង្ហាញ Terminal / IDE / UI-UX | `ប្រើ khmer-video-studio (Style 5, 16:9, 5m) អំពី៖ [ប្រធានបទ]` |
| **6** | **Funny AI Situations (Omni)** | ស្ថានភាពកំប្លែងបែប AI មានចលនាដៃជើង និងរូបវន្តរលូន | `ប្រើ khmer-video-studio (Style 6: Gemini Omni, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **7** | **Cambodian Everyday Life** | គំនូរជីវិតប្រចាំថ្ងៃខ្មែរកក់ក្ដៅ (ភ្នំពេញ កាហ្វេ ម៉ូតូ ការងារ) | `ប្រើ khmer-video-studio (Style 7, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **8** | **Futuristic Sci-Fi** | ភ្នំពេញអនាគត បច្ចេកវិទ្យា AI និងពិភព Sci-Fi 3D | `ប្រើ khmer-video-studio (Style 8, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **10** | **Khmer Voice Only + SRT** | បង្កើតតែសំឡេងនិយាយខ្មែរធម្មជាតិ (`Charon`) + ឯកសារ `.srt` | `ប្រើ khmer-video-studio (Style 10) បង្កើតសំឡេងខ្មែរ + SRT អំពី៖ [ប្រធានបទ]` |

</details>

---

## 🔗 Connect Channels

Add and verify multiple accounts per platform in **`http://localhost:8788/accounts`** (stored encrypted with AES-256-GCM in `studio/studio.db`).

<details>
<summary><strong>Facebook Page Setup (Never-Expiring Page Token)</strong></summary>

Works for **Facebook Pages** (not personal profiles). Supports Reels (`10m–29d` schedule), Page Videos (`10m–180d`), and Feed posts (`10m–30d`).

1. **Create App:** Open [Meta for Developers](https://developers.facebook.com/apps/) → **Create App** → choose **"Manage everything on your Page"** → finish wizard → copy **App ID** & **App Secret** from **App Settings → Basic**.
2. **Short-Lived User Token:** Open [Graph API Explorer](https://developers.facebook.com/tools/explorer/) → pick your app → **User Token** → add `pages_show_list`, `pages_read_engagement`, `pages_manage_posts` → **Generate Access Token**.
3. **60-Day User Token:**
   ```bash
   curl -G "https://graph.facebook.com/v26.0/oauth/access_token" \
     --data-urlencode "grant_type=fb_exchange_token" \
     --data-urlencode "client_id=YOUR_APP_ID" \
     --data-urlencode "client_secret=YOUR_APP_SECRET" \
     --data-urlencode "fb_exchange_token=YOUR_SHORT_LIVED_USER_TOKEN"
   ```
4. **Never-Expiring Page Token:**
   ```bash
   curl -G "https://graph.facebook.com/v26.0/me/accounts" \
     --data-urlencode "fields=id,name,access_token" \
     --data-urlencode "access_token=YOUR_LONG_LIVED_USER_TOKEN"
   ```
   Verify `Expires: Never` in Meta's [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/).
5. **Save:** Open `http://localhost:8788/accounts` → **Add Account → Facebook Page** → paste **Page ID** + **Page Access Token** → **Verify**.

</details>

<details>
<summary><strong>YouTube Channel Setup (Data API v3 OAuth)</strong></summary>

Supports Shorts (`9:16`) and long-form (`16:9`) native scheduling (`≥ 5 min` ahead) + custom thumbnails + `.srt` captions (up to 100 uploads/day).

1. **Enable API:** In [Google Cloud Console](https://console.cloud.google.com/), enable **YouTube Data API v3**.
2. **OAuth Consent:** Choose **External** and add your Google account under **Test users** *(or click **Publish App** so refresh tokens don't expire after 7 days)*.
3. **OAuth Client:** Create **Web application** credentials with redirect URI `https://developers.google.com/oauthplayground` → copy **Client ID** & **Client Secret**.
4. **Refresh Token:** Open [OAuth 2.0 Playground](https://developers.google.com/oauthplayground/) → gear icon → check **Use your own OAuth credentials** → **Access type: Offline** → authorize `youtube.upload` and `youtube` → exchange for **`refresh_token`**.
5. **Save:** Open `http://localhost:8788/accounts` → **Add Account → YouTube Channel** → paste credentials → **Verify**.

</details>

<details>
<summary><strong>Telegram, TikTok & Instagram Setup</strong></summary>

- **Telegram:** Add Bot Token (`@BotFather`) + Channel `@username` or `-100...` Chat ID (bot must be channel admin; up to 50 MB).
- **TikTok:** Add OAuth Access Token (`video.publish` / `video.upload`) in `direct` or `inbox` mode.
- **Instagram:** Add Professional `IG User ID` + Meta Graph Access Token (`instagram_content_publish`).

</details>

---

## 🗂️ Architecture & Dev Commands

```text
gemini-tts-studio/
├── start_studio.py              # 1-command cross-platform launcher + auto-start
├── internal/
│   ├── captionfmt/              # Platform caption formatter (YouTube chapters vs clean Facebook)
│   ├── facebook/                # Auto Page Video vs Reel upload + ffprobe metadata
│   ├── hub/                     # Multi-platform adapters, 15s workers, AI research, bulk schedule
│   ├── projects/                # Project scanner, media routes & folder opener
│   ├── tts/ & video/            # Gemini/Edge Khmer TTS & local agent job runner
│   └── db/ & server/            # SQLite store (AES-256-GCM creds) & HTTP router
├── frontend/                    # React + strict TypeScript + Tailwind dashboard (:8788)
├── skills/
│   ├── khmer-video-studio/      # All-in-one Khmer Reels, YouTube Long & Audiobook skill
│   └── khmer-slide-deck/        # Beginner-friendly Khmer slide deck skill
└── studio/                      # SQLite DB, audio takes & generated video projects
```

```bash
# Run Go tests & build
go test ./internal/...
go build -o gemini-tts-studio .

# Typecheck & build frontend
cd frontend && npx tsc --noEmit && npm run build
```

<details>
<summary><strong>Credits & Licenses</strong></summary>

- 2D-in-3D World engine adapted from MIT-licensed `WinkLore/cartoon-shorts-kit` (`studio/cartoon-shorts-kit/LICENSE`).
- ModernGL 3D engine adapted from Apache 2.0 `nocodehack/animation-engine` (`studio/animation-engine/LICENSE`).

</details>
