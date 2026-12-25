# Khmer Video & Slide Skills (មគ្គុទ្ទេសក៍ និង Prompt គ្រប់ Style)

Only **3 skills** to install — clean, modular, and ready for local agents or web chatbots:

| Skill | ប្រើសម្រាប់ (Khmer) |
| :--- | :--- |
| [`khmer-video-studio`](khmer-video-studio/SKILL.md) | **ធ្វើវីដេអូខ្មែរគ្រប់ប្រភេទ** — Reels/Shorts (`9:16`, `9A`–`9H`), YouTube វែង (`16:9`, `11A`–`11N` រួមទាំងអានសៀវភៅពេញ & 2D Sitcom), សំឡេងខ្មែរ + `.srt`, Thumbnail និង `post.txt` |
| [`khmer-summary-video`](khmer-summary-video/SKILL.md) | **សង្ខេបសៀវភៅ, NotebookLM / Gemini Link, Web ឬ PDF ជាវីដេអូ 16:9** — ចែកជំពូក ១–៥, បញ្ជាក់ប្រភពដើម, សំឡេង `Charon`, `.srt`, Thumbnail & `post.txt` |
| [`khmer-slide-deck`](khmer-slide-deck/SKILL.md) | **ធ្វើស្លាយខ្មែរសម្រាប់អ្នកថ្មី** — HTML, PDF, PPTX, Google Slides ឬ Social Carousel |

---

## ⚡ វិធីដំឡើង (Install)

```bash
# ភ្ជាប់ Skills ទាំង ២ ទៅ ~/.agents, ~/.gemini, ~/.claude, ~/.codex
./install-skill.sh

# ឬ Copy SKILL.md សម្រាប់ Paste ក្នុង Gemini Web / ChatGPT / Claude.ai
./install-skill.sh --clip khmer-video-studio
```

---

## 🎯 ចាប់ផ្ដើមងាយៗ (Guided Mode)

វាយតែពាក្យនេះក្នុង Chat នោះ Agent នឹងសួររើស Style និងប្រធានបទ រួចធ្វើឱ្យចប់ស្វ័យប្រវត្តិ៖

```text
khmer-video-studio
```

---

## 📱 1. Reels & Shorts (`9:16` — `9A`–`9H`)

| Code | Style | ពន្យល់ជាភាសាខ្មែរ | Copy-Paste Prompt |
| :--- | :--- | :--- | :--- |
| **`9A`** | **2D Sitcom + Vector UI** *(San Tin)* | តុក្កតា 2D បន្ទប់ធ្វើការ/ដេក មានទឹកមុខកំប្លែង (`!!`, `💢`, `💡`, `🕶️`), Popup Error និង Bot AI (`ChatGPT/Claude/Gemini`) — ឥតគិតថ្លៃ API (`$0`) | `ប្រើ khmer-video-studio (Style 9A, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **`9B`** | **Ghibli / Anime Contrast** | គំនូរ Anime ស្អាតៗ បែប Studio Ghibli បំប្លែងរឿងប្រចាំថ្ងៃឱ្យមើលទៅដូចភាពយន្ត | `ប្រើ khmer-video-studio (Style 9B, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **`9C`** | **Claymation / Stop-Motion** | តុក្កតាដីឥដ្ឋធ្វើដោយដៃ មើលទៅគួរឱ្យស្រឡាញ់ ប្លែកភ្នែក និងកំប្លែង | `ប្រើ khmer-video-studio (Style 9C, 9:16, 35s) អំពី៖ [ប្រធានបទ]` |
| **`9D`** | **Pixar 3D Twist Mini-Movie** | តុក្កតា 3D ភ្នែកធំៗ បែប Pixar សាច់រឿងខ្លី មានចំណុចភ្ញាក់ផ្អើល 3 វិនាទីចុងក្រោយ | `ប្រើ khmer-video-studio (Style 9D, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **`9E`** | **Mind-Bending Facts / What-If** | ចំណេះដឹងវិទ្យាសាស្ត្រប្លែកៗ ឬសាកល្បង «ចុះបើ...» រហ័ស ទាក់ទាញតាំងពីវិនាទីទី ១ | `ប្រើ khmer-video-studio (Style 9E, 9:16, 35s) អំពី៖ [ប្រធានបទ]` |
| **`9F`** | **Stoic & Dark Psychology** | គំនូរងងឹតបែប Noir/Comic ពន្យល់ចិត្តវិទ្យា និងគំនិតរឹងមាំដោះស្រាយបញ្ហាជីវិត | `ប្រើ khmer-video-studio (Style 9F, 9:16, 40s) អំពី៖ [ប្រធានបទ]` |
| **`9G`** | **30s AI Tool / Tech Bite** | បង្ហាញ UI ពិត Zoom ចំៗ ណែនាំ AI Tool ថ្មីៗ ឬគន្លឹះកូដខ្លីៗ (`$0`) | `ប្រើ khmer-video-studio (Style 9G, 9:16, 35s) អំពី៖ [ប្រធានបទ]` |
| **`9H`** | **Absurdist Meme Loop** | កំប្លែងប្លែកៗ ខ្លីៗ រៀបចំឱ្យលេងវិលជុំ (Loop) រលូន ដើម្បីឱ្យគេមើលច្រើនដង | `ប្រើ khmer-video-studio (Style 9H, 9:16, 25s) អំពី៖ [ប្រធានបទ]` |

---

## 🎬 2. YouTube Long-Form (`16:9` — `11A`–`11N`)

| Code | Style | ពន្យល់ជាភាសាខ្មែរ | Copy-Paste Prompt |
| :--- | :--- | :--- | :--- |
| **`11A`** | **Cinematic Anime Documentary** *(Default)* | វីដេអូឯកសារ Anime ស្អាតៗ មានចំណងជើងជំពូក សម្រាប់ចិត្តវិទ្យា ទម្លាប់ និងអភិវឌ្ឍខ្លួន | `ប្រើ khmer-video-studio (Style 11A, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11B`** | **Flat Vector Explainer** *(Kurzgesagt)* | គំនូរ Vector 2D ពណ៌ស្រស់ ងាយយល់ សម្រាប់វិទ្យាសាស្ត្រ សុខភាព និងសេដ្ឋកិច្ច | `ប្រើ khmer-video-studio (Style 11B, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11C`** | **Whiteboard / Paper Sketch** | គំនូរគូសលើក្រដាសស ហាយឡាយពណ៌លឿង-ខៀវ សម្រាប់ហិរញ្ញវត្ថុ និងវិធីសាស្ត្រសិក្សា | `ប្រើ khmer-video-studio (Style 11C, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11D`** | **Dark Editorial / Vox Case Study** | ផ្ទៃងងឹត លាយកាតទិន្នន័យ និង Timeline សម្រាប់វិភាគអាជីវកម្ម និងក្រុមហ៊ុនធំៗ | `ប្រើ khmer-video-studio (Style 11D, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11E`** | **Cozy Lo-Fi Night Talk** | បន្ទប់ភ្លើងលឿងកក់ក្ដៅ ភ្លៀងធ្លាក់តាមបង្អួច សម្រាប់និយាយរឿងផ្លូវចិត្ត និងការសម្រាក | `ប្រើ khmer-video-studio (Style 11E, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11F`** | **Neo-Tech / AI Workflow Teardown** | បច្ចេកវិទ្យាអនាគត ដ្យាក្រាមប្រព័ន្ធ AI និងបង្រៀនសរសេរកូដស៊ីជម្រៅ | `ប្រើ khmer-video-studio (Style 11F, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11G`** | **3D Isometric Diorama / Clay** | បន្ទប់ 3D ខ្នាតតូចស្អាតៗ សម្រាប់រឿងការងារ Startup និងជីវិតប្រចាំថ្ងៃ | `ប្រើ khmer-video-studio (Style 11G, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11H`** | **Noir Mystery & Dark Psychology** | ពន្លឺងងឹតអាថ៌កំបាំង សម្រាប់ចិត្តវិទ្យាងងឹត វិភាគល្បិចបោកប្រាស់ ឬរឿងស៊ើបអង្កេត | `ប្រើ khmer-video-studio (Style 11H, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11I`** | **2D Sitcom + Vector UI** *(San Tin)* | សាច់រឿងកំប្លែង Developer វែង (5–10 នាទី) មានតួអង្គ 2D, អក្សររត់ខាងក្រោម និង Bot AI | `ប្រើ khmer-video-studio (Style 11I, 16:9, 6m) អំពី៖ [ប្រធានបទ]` |
| **`11J`** | **Historical & Map Documentary** | ផែនទីមានចលនា និងរូបប្រវត្តិសាស្ត្រ សម្រាប់រឿងប្រវត្តិសាស្ត្រ និងភូមិសាស្ត្រ | `ប្រើ khmer-video-studio (Style 11J, 16:9, 12m) អំពី៖ [ប្រធានបទ]` |
| **`11K`** | **Dark Fantasy / Graphic Novel** | គំនូរសៀវភៅកំប្លែងងងឹតៗ មានថាមពល សម្រាប់ទស្សនវិជ្ជា និងរឿងនិទានអាថ៌កំបាំង | `ប្រើ khmer-video-studio (Style 11K, 16:9, 10m) អំពី៖ [ប្រធានបទ]` |
| **`11L`** | **"What If" Science Simulation** | រូបភាពសាកល្បងវិទ្យាសាស្ត្រ និងប្រៀបធៀប «ចុះបើរឿងនេះកើតឡើង?» | `ប្រើ khmer-video-studio (Style 11L, 16:9, 8m) អំពី៖ [ប្រធានបទ]` |
| **`11M`** | **Full Book Reading / Audiobook** | **អានសៀវភៅពេញគ្រប់ជំពូក (មិនសង្ខេប)** សំឡេងស្ងប់ស្ងាត់ សម្រាប់ស្ដាប់វែង `20–120m+` | `ប្រើ khmer-video-studio (Style 11M, 16:9) អានសៀវភៅពេញ៖ [ឈ្មោះសៀវភៅ]` |
| **`11N`** | **Summary Video (Book, NotebookLM, Web)** | **សង្ខេបសៀវភៅ, NotebookLM / Gemini Link, Web ឬ PDF** ចែកជំពូកច្បាស់ + បញ្ជាក់ប្រភព `8–15m` | `ប្រើ khmer-summary-video (10m) សង្ខេបសៀវភៅ/Link៖ [ឈ្មោះសៀវភៅ, NotebookLM/Gemini Link ឬ Web]` |

---

## 🛠️ 3. Classic Local Engines, Voice-Only & Slides

| # | Style | ពន្យល់ជាភាសាខ្មែរ | Copy-Paste Prompt |
| :--- | :--- | :--- | :--- |
| **1** | **Khmer Comedy Animation** | តុក្កតាកំប្លែង Stickman, 2D Vector, Chibi ឬបែបក្រដាស (`បែបក្រដាស`) | `ប្រើ khmer-video-studio (Style 1: Stickman/Chibi, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **2** | **Cinematic Khmer Storytelling** | រឿងខ្លី ឬឯកសារបែបភាពយន្ត មានបរិយាកាស និងវប្បធម៌ខ្មែរពិតៗ | `ប្រើ khmer-video-studio (Style 2, 16:9, 3m) អំពី៖ [ប្រធានបទ]` |
| **3** | **3D Animated Characters** | តុក្កតា 3D បែប Pixar / SceneKit / ModernGL / Blender | `ប្រើ khmer-video-studio (Style 3: 3D Pixar, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **4** | **Realistic AI Cinema / Camera Edit** | កាត់តវីដេអូថតផ្ទាល់ (រក្សាសំឡេងដើម) ឬវីដេអូ AI ភាពយន្តពិតៗ | `ប្រើ khmer-video-studio (Style 4, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **5** | **Tech & Coding Explainer** | បង្រៀនសរសេរកូដ បង្ហាញ Terminal / IDE / UI-UX និងដ្យាក្រាម | `ប្រើ khmer-video-studio (Style 5, 16:9, 5m) អំពី៖ [ប្រធានបទ]` |
| **6** | **Funny AI Situations (Omni)** | ស្ថានភាពកំប្លែងបែប AI មានចលនាដៃជើង និងរូបវន្តរលូន | `ប្រើ khmer-video-studio (Style 6: Gemini Omni, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **7** | **Cambodian Everyday Life** | គំនូរជីវិតប្រចាំថ្ងៃខ្មែរកក់ក្ដៅ (ភ្នំពេញ កាហ្វេ ម៉ូតូ ការងារ) | `ប្រើ khmer-video-studio (Style 7, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **8** | **Futuristic Sci-Fi** | ភ្នំពេញអនាគត បច្ចេកវិទ្យា AI និងពិភព Sci-Fi 3D | `ប្រើ khmer-video-studio (Style 8, 9:16, 45s) អំពី៖ [ប្រធានបទ]` |
| **10** | **Khmer Voice Only + SRT** | បង្កើតតែសំឡេងនិយាយខ្មែរធម្មជាតិ (`Charon`) + ឯកសារ `.srt` | `ប្រើ khmer-video-studio (Style 10) បង្កើតសំឡេងខ្មែរ + SRT អំពី៖ [ប្រធានបទ]` |
| **—** | **From Existing Voiceover** | យកសំឡេងដែលមានស្រាប់ មកបង្កើតជាវីដេអូ | `ប្រើ khmer-video-studio ធ្វើវីដេអូ 9:16 ពីសំឡេងដែលមានស្រាប់នេះ (Style 9A)` |
| **—** | **Beginner Khmer Slides** | ធ្វើស្លាយភាសាខ្មែរស្អាតៗ សម្រាប់អ្នកថ្មី (`khmer-slide-deck`) | `ប្រើ khmer-slide-deck ធ្វើស្លាយភាសាខ្មែរសម្រាប់អ្នកថ្មី (8–10 slides) អំពី៖ [ប្រធានបទ]` |
