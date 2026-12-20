# Pixar 3D Character-Locked Keyframes + Cinematic Cocoa Motion (Default 3D Style)

This is the **default 3D visual pipeline** for Khmer Reel Video Studio when creating 3D animated stories, comedy dev reels, and character-led shorts. It delivers **true Pixar 3D character likeness matching `output/thumbnail.png` across every scene** with **zero external video API keys**, fast local rendering (~45s encode on Apple Silicon), and 100% deterministic `timings.json` sync.

---

## 1. Visual Architecture (Hero-Reference Lock)

1. **Step A — Generate 1 Clean 9:16 Hero Keyframe (`assets/thumb_bg.jpg`):**
   - Generate one text-free 9:16 Pixar 3D hero still of the climax/hook moment (e.g., fluffy messy brown hair, big glossy brown Pixar eyes, rosy cheeks, bright orange hoodie with cream drawstrings & pouch, cozy room/desk/props, upper-62% framing, darker clean lower third for subtitles).
   - Use `assets/thumb_bg.jpg` for **two purposes**:
     1. Composite the bold Khmer cover headline onto it to produce `output/thumbnail.png`.
     2. Reuse it directly as the climax/hook scene in `assets/scenes/` (e.g., `scene_03.jpg`) so the thumbnail and video are 100% identical.

2. **Step B — Generate Remaining Story Keyframes in Parallel (`assets/scenes/scene_01.jpg .. scene_0N.jpg`):**
   - Pass `assets/thumb_bg.jpg` as `image_references` on **every** other scene generation call (`aspect_ratio: "9:16"`).
   - Lead every prompt with:
     > `Keep the exact same 3D Pixar-style animated character (same hair, eyes, rosy cheeks, outfit) and exact same room/setting and camera framing from the reference image. Change only the pose, expression, props, and lighting: ... Frame in the upper 62% of the vertical 9:16 composition, keeping the lower third clean for subtitles. Cinematic Pixar 3D film still, zero text, no words, no numbers.`
   - Generate all remaining scenes in parallel (typically 5–6 total scenes covering Hook → Setup → Climax → Reaction → Turning Point → Payoff/Outro).

---

## 2. Cinematic Cocoa Motion Compositor (`render_pixar.m`)

Build a fast, self-contained Objective-C compositor (`clang -O3 -framework Cocoa render_pixar.m -o render_pixar`) that streams 1080×1920 @ 30fps RGBA frames directly into `ffmpeg`:

### Mandatory Technical Rules
- **Raw `CGBitmapContext` Buffer (Zero Frame Caching):**
  - Always allocate `unsigned char *pixels = calloc(1, W * H * 4)` and create `CGBitmapContextCreate(pixels, W, H, 8, W * 4, cs, kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big)` with `[NSGraphicsContext graphicsContextWithCGContext:ctx flipped:NO]`.
  - **NEVER** reuse a single `NSBitmapImageRep` for PNG exports (AppKit caches internal representations and writes identical frames). For `--previews`, call `CGBitmapContextCreateImage(ctx)` → `[[NSBitmapImageRep alloc] initWithCGImage:snap]` per frame.
- **Cinematic Camera & Beat-Synced Motion:**
  - Smooth cubic Ken Burns zoom (`1.00 ↔ 1.11`) + subtle horizontal/vertical pan + organic breathing drift (`sin(t * 1.45) * 5px`).
  - `0.35s` smooth cubic cross-dissolves at exact `timings.json` scene cut boundaries (with an optional warm white sunrise flash on night-to-morning cuts).
  - Beat-synced **camera shake + punch-zoom** on alarm/shock/pop beats from `timings.json` (`animations[]`).
  - Beat-synced **lighting tint pulses** (emerald green victory pulse, red alarm pulse, golden morning flash).
- **Ambient Particles (Face-Safe & Caption-Safe):**
  - Floating bokeh/embers/confetti particles tailored to each scene's mood.
  - Exclude particles from the lower caption zone (`py < 460`) and an exclusion ellipse around the character's face (`fdx² + fdy² < 1.0`) so dots never obscure eyes or cheeks.
- **HUD, Subtitles & Branding:**
  - **Top Progress Bar:** 6px golden bar at `y = H - 36`.
  - **Top Status Pill Badge:** Frosted dark glass pill with colored border & glowing dot at `y = H - 168` showing the current scene status (e.g., `02:00 AM • 1 TINY BUG`, `0 ERRORS! • FIXED`, `CONSOLE RED • 10 NEW BUGS!`).
  - **Lower Scrim Gradient:** Smooth dark bottom-up gradient (`y = 0..740`) so subtitles stay razor-sharp even on bright daytime/morning scenes.
  - **Crisp Khmer Captions:** `KhmerMN-Bold` (62pt) with `NSShadow` (NEVER negative stroke width, which breaks Khmer subscripts/vowels), active spoken word highlighted in glowing warm gold (`#FFE047`) driven directly from `timings.json` `captions[].words[]`, inside a subtle dark pill backdrop centered around `y = 345`.
  - **Footer Signature:** `@vannethtak · Full-Stack Developer` centered at `y = 148` (safely above TikTok/Reels bottom UI).

---

## 3. Preview Gate, Encode & Sync Verification

1. **Compile & Inspect All Scene Previews FIRST (Mandatory):**
   ```bash
   clang -O3 -framework Cocoa render_pixar.m -o render_pixar
   ./render_pixar --previews timings.json
   ```
   Visually inspect every `previews/pixar_1.png .. pixar_N.png` to confirm exact character likeness, intact Khmer subscripts, clean face zone, and zero text overflow.

2. **Encode Final `output/reel.mp4` (`libx264` — Safe in Sandbox):**
   ```bash
   export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
   ./render_pixar <totalFrames> timings.json | \
     ffmpeg -y -f rawvideo -pix_fmt rgba -s 1080x1920 -r 30 -i - \
       -i assets/audio/mixed.wav -map 0:v:0 -map 1:a:0 \
       -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p \
       -c:a aac -b:a 160k -movflags +faststart -shortest output/reel.mp4
   ```
   *(Never use `h264_videotoolbox` inside restricted sandboxes — it fails with `-12908`.)*

3. **Run Post-Render Sync Gate (Managed `python3` First in `PATH`):**
   ```bash
   python3 "$SKILL/scripts/verify_sync.py" \
     --audio assets/audio/voice.wav \
     --timings timings.json \
     --srt output/captions.srt \
     --video output/reel.mp4
   ```
