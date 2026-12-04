# StickShorts — Automated 9:16 Stick-Figure Storytelling Pipeline

Local **Node.js + FFmpeg + Next.js** studio for creating 9:16 vertical (`1080x1920`, `30fps`) stick-figure Shorts/TikToks with voiceover-synced scenes, subtle Ken Burns motion, scene-cut pop SFX, and burned-in word-level karaoke captions.

## Project Structure

```text
StickShorts/
├── assets/
│   └── sfx_pop.mp3                  # Auto-generated subtle pop/paper transition SFX
├── lib/                             # Shared pipeline core (used by CLI & Next.js API)
├── projects/
│   └── 01_two_minute_rule/          # Pre-populated 7-scene ~50s starter project
│       ├── script.json              # Title, full_narration, and 7 timed scenes
│       ├── prompts.txt              # Batch prompts with master stick-figure style suffix
│       ├── images/                  # Drop scene_1.png ... scene_7.png here
│       ├── audio/                   # Per-scene MP3s, manifest.json, captions.ass/.srt
│       └── output/                  # Final rendered final_short.mp4
├── scripts/                         # CLI entrypoints
└── src/                             # Next.js App Router Studio UI & API routes
```

## Quick Start (Next.js Studio UI)

```bash
npm install
npm run dev
```

FFmpeg and FFprobe don't need a separate install: `npm install` adds bundled copies (`ffmpeg-static`, `@ffprobe-installer/ffprobe`). If FFmpeg is already installed on your computer, that one is used instead.

Open `http://localhost:3000` to create projects, edit scenes, copy prompts, drag-and-drop `scene_X.png` illustrations (or generate stick-figure test placeholders), synthesize voiceovers, preview karaoke captions, and render + preview `final_short.mp4`.

## Editor Studio

Open a project and pick **Editor Studio** for a full-screen, CapCut-style editor. Every edit previews live and exports identically: the motion, framing and color math is shared between the browser preview and FFmpeg.

- **Motion:** 20+ camera moves (punch zoom, push-in, fast zooms, step zoom, heartbeat, camera shake, swing, spin-in, Ken Burns…) with per-scene intensity and easing, plus **custom keyframes** (drag the start and end crop frames).
- **Photo & video edits:** fit, fill or blurred-background framing; scale, position, rotate and flip; 12 filters with strength; brightness, contrast, saturation and warmth.
- **Video clips:** speed (0.25x–4x), trim in/out, reverse, and the clip's own audio, muted or mixed.
- **Text:** captions and titles on two tracks, with templates (hook, "Did you know?", follow CTA, labels…), per-clip animations (pop, bounce, fade, slide up, zoom, word-by-word reveal), colors, size and box. Drag text directly on the preview.
- **Audio:** music and SFX clips with trim, volume and fade in/out, plus auto-ducking of background music under the voice.
- **Shorts/TikTok tools:** YouTube Shorts, TikTok and Reels safe-zone overlays, a thirds grid, a progress bar, and a readiness checklist (9:16, ≤60s, media, voice, captions).
- **Workflow:** multi-track timeline with snapping, split, duplicate, undo/redo, filmstrip thumbnails and waveforms. Press `?` for keyboard shortcuts (Space, S, ⌘Z, ⌘S, arrows…).

## Voices & Expressions

- **90+ free voices** (Edge TTS, no key): kids & teens (real child voices plus age-tuned characters), male and female narrators across US/UK/AU/CA/IE/IN/PH/KE/NG accents, and 12 languages. Optional Google Cloud voices appear under **Premium** when a key is set.
- **Voice picker:** search, category tabs, boy/girl and language filters, favorites, and a one-click audio sample on every card. The chosen voice, speed, pitch and engine are saved in `script.json` (`voice_settings`) and reused by `npm run audio`.
- **Expressions, one per line:** each narration line can start with a cue such as `(Excited)`, `(Whisper)` or `(Giggly)`. In the app you pick it from the colored chip at the start of the line, and the whole line is highlighted. A cue lasts until the end of its line. Older `(Cue) … (/Cue)` text is converted automatically.
- **24 presets** in three groups: emotion (happy, excited, confident, calm, curious, sad, angry, scared, shocked, sarcastic), delivery (whisper, shout, fast, slow, dramatic, mysterious, storyteller, pause first) and character (giggly, silly, sleepy, squeaky, monster, robot). You can also mix your own, e.g. `(Excited, fast)`.

## CLI Workflow

1. **Create a new project & split script into 7–8 scenes:**
   ```bash
   npm run new -- "The 5-Second Rule"
   # Or interactive mode / custom script file:
   npm run new -- --interactive
   npm run new -- "My Topic" --name 02_my_topic --scenes 8 --file my_script.txt
   ```
   Outputs `projects/<name>/script.json` and `prompts.txt` with the master style suffix automatically appended to every prompt.

2. **Generate voiceover (1.1x speed) & word-level karaoke captions:**
   ```bash
   npm run audio -- 01_two_minute_rule
   ```
   Uses **Google Cloud Text-to-Speech** when `GOOGLE_TTS_API_KEY` or `GOOGLE_APPLICATION_CREDENTIALS` is set in `.env`, or automatically falls back to free **Edge TTS** (`en-US-AndrewNeural`) with native word-boundary timestamps.

3. **Add scene images (`scene_1.png` ... `scene_7.png`) to `projects/<name>/images/`**
   Or generate stick-figure test placeholders immediately:
   ```bash
   npm run placeholders -- 01_two_minute_rule
   ```

4. **Render the final 9:16 Short:**
   ```bash
   npm run render -- 01_two_minute_rule
   ```
   Outputs `projects/01_two_minute_rule/output/final_short.mp4` (`1080x1920`, `30fps`, H.264 + AAC) with alternating Ken Burns zoom/pan motion, `sfx_pop.mp3` scene-cut transitions, and burned-in bold karaoke `.ass` captions.

## Environment Configuration

Copy `.env.example` to `.env` to customize TTS or optional AI script splitting:
- `GOOGLE_APPLICATION_CREDENTIALS` or `GOOGLE_TTS_API_KEY` (optional Google Cloud TTS)
- `EDGE_TTS_VOICE` (defaults to `en-US-AndrewNeural`)
- `TTS_SPEED` (defaults to `1.1`)
- `FFMPEG_PATH` / `FFPROBE_PATH` (optional: point to specific FFmpeg/FFprobe binaries)
- `GEMINI_API_KEY` / `OPENAI_API_KEY` (optional AI-assisted script splitting in `npm run new`)
