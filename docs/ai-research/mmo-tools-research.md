# MMO (Make Money Online) Faceless Video Tools Research & System Upgrade

**Researched:** December 2026  
**Target Platform:** Khmer Reel Studio (Local Go + React/Vite + SQLite)

## 1. Leading MMO Faceless Automation Tools (2026 Benchmark)

| Tool | Starting Price | Core Strength | Key Limitation for Local Khmer Creators |
| :--- | :--- | :--- | :--- |
| **AutoShorts.ai** | ~$19/mo | Set-and-forget niche series with daily auto-posting to YouTube Shorts & TikTok | Rigid templates risk YouTube inauthentic-content sweeps; weak Khmer voice quality |
| **Viibeo** | Paid Starter+ | Single-loop "Series" model (locked niche + visual look + daily auto-post across Shorts, Reels, TikTok) | Cloud credit limits; no local asset ownership |
| **AITuber** | $39/mo | End-to-end idea → script → voice → captions → scheduled YouTube upload in one screen | Subscription cost scales per channel |
| **Revid.ai** | ~$32–39/mo | High-volume viral hook templates and fast scripted short generation | Credit burn on batch volume; visibly templated |
| **Kompozy** | $199/mo | Multi-format variation (avatar + listicle + clipped shorts) governed by Persona Brief | Enterprise pricing |
| **Postiz** | Free self-host / $29/mo | Clean open-source multi-platform scheduler with queue & calendar | Scheduling only — no integrated AI video or Khmer TTS generation |

Sources:
- Kompozy 2026 Faceless Automation Roundup (`https://kompozy.io/roundups/best-faceless-youtube-automation-tools-2026`)
- Viibeo Daily Faceless Automation Benchmark (`https://www.viibeo.com/blog/best-faceless-video-automation-tool-2026`)
- AITuber 2026 Faceless YouTube Tools (`https://aituber.app/blog/best-faceless-youtube-automation-tools/`)
- CaptureFlow 2026 Social Schedulers (`https://captureflow.ai/blog/best-social-media-scheduling-tools`)

## 2. Why Creators Struggle with Multi-Page Studios

1. **Navigation Fatigue**: Jumping across 12 separate tabs (Research → Video → Voice → Projects → Publish → Calendar → Automation → Accounts → Analytics → Logs → Memory) slows down daily output.
2. **Manual One-by-One Scheduling**: When 5–10 MP4s are ready, scheduling them individually takes too many clicks.
3. **Local Machine Uptime Constraint**: A local Mac isn't online 24/7. Waiting locally to upload at `7:30 PM ICT` fails whenever the Mac sleeps.

## 3. Khmer Reel Studio MMO System Architecture Upgrades

To beat paid cloud MMO tools with **zero monthly SaaS cost** and **100% native Phnom Penh Khmer quality**:

1. **5-Tab Core MMO Navigation**:
   - Primary workflow collapsed to **5 core tabs**: **MMO Hub (`/`)**, **Create Video (`/video`)**, **Publish (`/publish`)**, **Calendar (`/calendar`)**, and **Autopilot (`/automation`)**.
   - Secondary power tools (**AI Research, Channels, Library, Voice TTS, Analytics, Audit Logs, Memory Rules**) stay 1 click away inside a clean collapsible **Studio Tools** drawer so zero functionality is lost.
2. **1-Screen MMO Command Center (`MMO Hub`)**:
   - **Quick Create Factory**: Enter any Khmer/English topic (or click a 1-click Cambodia niche preset), pick a visual style (`Stickman`, `Pixar 3D`, `Coding`, `Chibi`), and jump straight into generation or trigger the Auto-Gen worker.
   - **1-Click Bulk Schedule (2/Day ICT)**: `GET /api/mmo/unscheduled` + `POST /api/mmo/bulk-schedule` scans all unscheduled rendered MP4s, reads `post.txt` + `thumbnail.png`, assigns open `12:00 PM` & `7:30 PM ICT` slots, and **uploads immediately to YouTube (`publishAt`) & Facebook (`scheduled_publish_time`)** as `scheduled_remote`.
3. **Cloud-Safe Local Publishing**:
   - Once YouTube and Facebook jobs reach `scheduled_remote`, the Mac can sleep or shut down — the platforms publish automatically on time.
