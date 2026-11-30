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
npm run dev
```

Open `http://localhost:3000` to create projects, edit scenes, copy prompts, drag-and-drop `scene_X.png` illustrations (or generate stick-figure test placeholders), synthesize voiceovers, preview karaoke captions, and render + preview `final_short.mp4`.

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
- `GEMINI_API_KEY` / `OPENAI_API_KEY` (optional AI-assisted script splitting in `npm run new`)
