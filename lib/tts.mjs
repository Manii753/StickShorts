import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpeg from 'fluent-ffmpeg';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import {
  DEFAULT_CAPTION_STYLE,
  DEFAULT_EDGE_VOICE,
  DEFAULT_GOOGLE_LANGUAGE,
  DEFAULT_GOOGLE_VOICE,
  DEFAULT_TTS_SPEED,
  DEFAULT_VIDEO_SETTINGS,
  VOICE_CATALOG,
} from './constants.mjs';

export function resolveVoiceSpec(voiceInput, pitchInput) {
  const entry = VOICE_CATALOG.find((v) => v.id === voiceInput);
  const voiceName = entry ? entry.voiceName : voiceInput;
  const pitchHz =
    pitchInput !== undefined && Number.isFinite(Number(pitchInput))
      ? Number(pitchInput)
      : entry?.defaultPitch ?? 0;
  return {
    id: entry?.id || voiceInput,
    voiceName,
    pitchHz: Math.min(80, Math.max(-40, Math.round(pitchHz))),
    provider: entry?.provider || null,
  };
}
import { ensureProjectDirs, fileExists, getProjectPaths, readScript } from './projects.mjs';
import { estimateWordTimings, generateAssCaptions, generateSrtCaptions } from './subtitles.mjs';

function escapeXml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Probes exact audio duration in seconds using ffprobe.
 * @param {string} filePath
 * @returns {Promise<number>}
 */
export function probeMediaDuration(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const dur = Number(metadata?.format?.duration);
      if (!Number.isFinite(dur) || dur <= 0) {
        return reject(new Error(`Unable to read valid duration for ${filePath}`));
      }
      resolve(dur);
    });
  });
}

function hasGoogleCredentials() {
  return Boolean(
    process.env.GOOGLE_TTS_API_KEY?.trim() || process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()
  );
}

/**
 * Synthesizes a single scene via Google Cloud Text-to-Speech (v1beta1 for SSML_MARK word timing).
 */
async function synthesizeWithGoogle({ text, outPath, voice, languageCode, speed, pitchHz = 0 }) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const ssmlParts = words.map((w, idx) => `<mark name="w${idx}"/>${escapeXml(w)}`);
  const ssml = `<speak>${ssmlParts.join(' ')}</speak>`;
  const googlePitch = Number((pitchHz / 12).toFixed(2));

  let audioBuffer = null;
  let timepoints = [];

  const apiKey = process.env.GOOGLE_TTS_API_KEY?.trim();
  if (apiKey) {
    const endpoint = `https://texttospeech.googleapis.com/v1beta1/text:synthesize?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { ssml },
        voice: { languageCode, name: voice },
        audioConfig: {
          audioEncoding: 'MP3',
          speakingRate: speed,
          ...(googlePitch !== 0 ? { pitch: googlePitch } : {}),
        },
        enableTimePointing: ['SSML_MARK'],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Google TTS API error (${res.status}): ${errBody}`);
    }

    const data = await res.json();
    audioBuffer = Buffer.from(data.audioContent, 'base64');
    timepoints = data.timepoints || [];
  } else {
    const ttsPkg = await import('@google-cloud/text-to-speech');
    const ClientCtor = ttsPkg.v1beta1?.TextToSpeechClient || ttsPkg.default?.v1beta1?.TextToSpeechClient;
    const client = new ClientCtor();
    const [response] = await client.synthesizeSpeech({
      input: { ssml },
      voice: { languageCode, name: voice },
      audioConfig: {
        audioEncoding: 'MP3',
        speakingRate: speed,
        ...(googlePitch !== 0 ? { pitch: googlePitch } : {}),
      },
      enableTimePointing: ['SSML_MARK'],
    });
    audioBuffer = Buffer.from(response.audioContent);
    timepoints = response.timepoints || [];
  }

  await fs.writeFile(outPath, audioBuffer);
  const duration = await probeMediaDuration(outPath);

  let wordTimings = [];
  if (timepoints.length >= words.length) {
    wordTimings = words.map((word, idx) => {
      const start = Number(timepoints[idx]?.timeSeconds ?? 0);
      const nextStart =
        idx + 1 < words.length
          ? Number(timepoints[idx + 1]?.timeSeconds ?? duration)
          : duration;
      const end = Math.max(start + 0.05, Math.min(duration, nextStart));
      return { word, start, end };
    });
  } else {
    wordTimings = estimateWordTimings(text, duration);
  }

  return { duration, wordTimings };
}

/**
 * Synthesizes a single scene via free Microsoft Edge Read-Aloud TTS with native WordBoundary timings.
 * Retries up to 3 times on transient WebSocket truncation/closes.
 */
async function synthesizeWithEdge({ text, outPath, voice, speed, pitchHz = 0 }) {
  const ratePct = Math.round((speed - 1) * 100);
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
  const pitchStr = `${pitchHz >= 0 ? '+' : ''}${Math.round(pitchHz)}Hz`;

  let audioBuffer = null;
  let boundaries = [];
  let lastError = null;

  for (let attempt = 1; attempt <= 3; attempt++) {
    const tts = new MsEdgeTTS({
      connectionTimeoutMs: 15000,
      synthesisTimeoutMs: 45000,
    });

    try {
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, {
        wordBoundaryEnabled: true,
        sentenceBoundaryEnabled: false,
      });

      const { audioStream, metadataStream } = tts.toStream(escapeXml(text), {
        rate: rateStr,
        pitch: pitchStr,
      });

      const audioChunks = [];
      const collectedBoundaries = [];

      await new Promise((resolve, reject) => {
        let audioDone = false;
        let metaDone = !metadataStream;
        let settled = false;

        const fail = (err) => {
          if (settled) return;
          settled = true;
          reject(err);
        };

        const maybeFinish = () => {
          if (!settled && audioDone && metaDone) {
            settled = true;
            resolve();
          }
        };

        audioStream.on('data', (chunk) => audioChunks.push(chunk));
        audioStream.on('error', fail);
        audioStream.on('close', () => {
          audioDone = true;
          maybeFinish();
        });
        audioStream.on('end', () => {
          audioDone = true;
          maybeFinish();
        });

        if (metadataStream) {
          metadataStream.on('data', (raw) => {
            try {
              const parsed = JSON.parse(raw.toString('utf8'));
              for (const item of parsed?.Metadata || []) {
                if (item?.Type === 'WordBoundary' && item?.Data?.text?.Text) {
                  const startSec = Number(item.Data.Offset) / 10_000_000;
                  const durSec = Number(item.Data.Duration) / 10_000_000;
                  collectedBoundaries.push({
                    word: String(item.Data.text.Text).trim(),
                    start: startSec,
                    end: startSec + Math.max(0.05, durSec),
                  });
                }
              }
            } catch {
              // ignore partial metadata chunks
            }
          });
          metadataStream.on('error', () => {
            metaDone = true;
            maybeFinish();
          });
          metadataStream.on('close', () => {
            metaDone = true;
            maybeFinish();
          });
          metadataStream.on('end', () => {
            metaDone = true;
            maybeFinish();
          });
        }
      });

      const buf = Buffer.concat(audioChunks);
      if (buf.length === 0) {
        throw new Error('Edge TTS returned empty audio stream.');
      }

      audioBuffer = buf;
      boundaries = collectedBoundaries;
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 300 * attempt));
      }
    } finally {
      try {
        tts.close();
      } catch {
        // ignore close errors
      }
    }
  }

  if (lastError || !audioBuffer) {
    throw lastError || new Error('Edge TTS synthesis failed.');
  }

  await fs.writeFile(outPath, audioBuffer);
  const duration = await probeMediaDuration(outPath);

  // Align boundary words back to original punctuation tokens when counts match,
  // otherwise keep exact boundary timings or estimate if empty.
  let wordTimings = [];
  if (boundaries.length > 0) {
    const rawWords = text.trim().split(/\s+/).filter(Boolean);
    if (boundaries.length === rawWords.length) {
      wordTimings = boundaries.map((b, i) => ({
        word: rawWords[i],
        start: Math.min(duration, b.start),
        end: Math.min(duration, b.end),
      }));
    } else {
      wordTimings = boundaries.map((b) => ({
        word: b.word,
        start: Math.min(duration, b.start),
        end: Math.min(duration, b.end),
      }));
    }
  } else {
    wordTimings = estimateWordTimings(text, duration);
  }

  return { duration, wordTimings };
}

/**
 * Generates per-scene voiceover MP3s, manifest.json, captions.ass, and captions.srt for a project.
 * @param {string} projectName
 * @param {{ provider?: 'auto' | 'google' | 'edge', voice?: string, speed?: number, pitchHz?: number, generateCaptions?: boolean, onProgress?: (msg: string) => void }} [options]
 */
export async function generateProjectAudio(projectName, options = {}) {
  const paths = await ensureProjectDirs(projectName);
  const script = await readScript(projectName);

  const requestedProvider = options.provider || 'auto';
  const speed = Number(options.speed || process.env.TTS_SPEED || DEFAULT_TTS_SPEED);
  const shouldGenerateCaptions = options.generateCaptions !== false;

  const rawVoiceInput =
    options.voice ||
    (requestedProvider === 'google'
      ? process.env.GOOGLE_TTS_VOICE || DEFAULT_GOOGLE_VOICE
      : process.env.EDGE_TTS_VOICE || DEFAULT_EDGE_VOICE);

  const resolved = resolveVoiceSpec(rawVoiceInput, options.pitchHz);

  const useGoogle =
    requestedProvider === 'google' ||
    (requestedProvider === 'auto' && resolved.provider !== 'edge' && hasGoogleCredentials());

  const provider = useGoogle ? 'google' : 'edge';
  const voice = resolved.voiceName;
  const pitchHz = resolved.pitchHz;
  const languageCode = process.env.GOOGLE_TTS_LANGUAGE || DEFAULT_GOOGLE_LANGUAGE;

  const log = options.onProgress || (() => {});
  log(
    `Using TTS provider: ${provider.toUpperCase()} (voice: ${voice}, speed: ${speed}x, pitch: ${
      pitchHz >= 0 ? '+' : ''
    }${pitchHz}Hz)`
  );

  const sceneEntries = [];
  const allWords = [];
  let cumulativeTime = 0;

  for (const scene of script.scenes) {
    const audioFilename = `scene_${scene.scene_number}.mp3`;
    const outPath = path.join(paths.audioDir, audioFilename);

    log(`Synthesizing Scene ${scene.scene_number}/${script.scenes.length}...`);

    let result;
    if (useGoogle) {
      try {
        result = await synthesizeWithGoogle({
          text: scene.narration_segment,
          outPath,
          voice,
          languageCode,
          speed,
          pitchHz,
        });
      } catch (err) {
        if (requestedProvider === 'google') throw err;
        log(`Google TTS failed (${err.message}), falling back to Edge TTS...`);
        result = await synthesizeWithEdge({
          text: scene.narration_segment,
          outPath,
          voice: process.env.EDGE_TTS_VOICE || DEFAULT_EDGE_VOICE,
          speed,
          pitchHz,
        });
      }
    } else {
      result = await synthesizeWithEdge({
        text: scene.narration_segment,
        outPath,
        voice,
        speed,
        pitchHz,
      });
    }

    const startTime = cumulativeTime;
    const endTime = cumulativeTime + result.duration;

    const shiftedWords = result.wordTimings.map((w) => ({
      word: w.word,
      start: Number((startTime + w.start).toFixed(3)),
      end: Number((startTime + Math.min(result.duration, w.end)).toFixed(3)),
    }));

    allWords.push(...shiftedWords);

    sceneEntries.push({
      scene_number: scene.scene_number,
      audioFile: audioFilename,
      duration: Number(result.duration.toFixed(4)),
      startTime: Number(startTime.toFixed(4)),
      endTime: Number(endTime.toFixed(4)),
      words: shiftedWords,
    });

    cumulativeTime = endTime;
  }

  const manifest = {
    provider,
    voice: resolved.id,
    voiceName: voice,
    speed,
    pitchHz,
    totalDuration: Number(cumulativeTime.toFixed(4)),
    generatedAt: new Date().toISOString(),
    scenes: sceneEntries,
  };

  await fs.writeFile(paths.audioManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  if (shouldGenerateCaptions) {
    const captionStyle = { ...DEFAULT_CAPTION_STYLE, ...(script.caption_style || {}) };
    const playRes = parseResolution(script.video_settings?.resolution);
    await fs.writeFile(paths.captionsAss, generateAssCaptions(allWords, captionStyle, playRes), 'utf8');
    await fs.writeFile(paths.captionsSrt, generateSrtCaptions(allWords, captionStyle), 'utf8');
    log(`Generated ${sceneEntries.length} audio clips (${manifest.totalDuration.toFixed(2)}s total) + karaoke captions.`);
  } else {
    log(`Generated ${sceneEntries.length} audio clips (${manifest.totalDuration.toFixed(2)}s total) without captions.`);
  }
  return manifest;
}

function parseResolution(resStr) {
  const [w, h] = String(resStr || DEFAULT_VIDEO_SETTINGS.resolution)
    .split('x')
    .map((n) => Number(n));
  return {
    width: Number.isFinite(w) && w > 0 ? w : 1080,
    height: Number.isFinite(h) && h > 0 ? h : 1920,
  };
}

/**
 * Rebuilds captions.ass and captions.srt instantly from existing audio/manifest.json
 * without re-running TTS synthesis.
 * @param {string} projectName
 * @param {Record<string, any>} [styleOverride]
 */
export async function rebuildProjectCaptions(projectName, styleOverride) {
  const paths = getProjectPaths(projectName);
  if (!(await fileExists(paths.audioManifest))) {
    throw new Error('No audio/manifest.json found. Generate voiceover audio first.');
  }
  const [manifest, script] = await Promise.all([
    fs.readFile(paths.audioManifest, 'utf8').then(JSON.parse),
    readScript(projectName),
  ]);

  const allWords = (manifest.scenes || []).flatMap((s) => s.words || []);
  const style = {
    ...DEFAULT_CAPTION_STYLE,
    ...(script.caption_style || {}),
    ...(styleOverride || {}),
  };
  const playRes = parseResolution(script.video_settings?.resolution);

  const ass = generateAssCaptions(allWords, style, playRes);
  const srt = generateSrtCaptions(allWords, style);
  await fs.writeFile(paths.captionsAss, ass, 'utf8');
  await fs.writeFile(paths.captionsSrt, srt, 'utf8');

  return { ass, srt, style };
}

/**
 * Generates a short MP3 voice sample buffer so users can audition voices in the Studio UI.
 */
/**
 * Generates a short MP3 voice sample buffer so users can audition voices in the Studio UI.
 * @param {{ provider?: string, voice?: string, speed?: number, pitchHz?: number, text?: string }} [options]
 */
export async function synthesizeVoicePreview({
  provider = 'edge',
  voice = DEFAULT_EDGE_VOICE,
  speed = DEFAULT_TTS_SPEED,
  pitchHz = undefined,
  text = 'Hey! This is how your stick-figure story will sound.',
} = {}) {
  const tmpDir = path.join(process.cwd(), 'assets', '.tmp_preview');
  await fs.mkdir(tmpDir, { recursive: true });
  const tmpFile = path.join(tmpDir, `preview_${Date.now()}.mp3`);
  const resolved = resolveVoiceSpec(voice, pitchHz);
  const useGoogle =
    provider === 'google' ||
    (provider === 'auto' && resolved.provider !== 'edge' && hasGoogleCredentials());

  try {
    if (useGoogle) {
      await synthesizeWithGoogle({
        text,
        outPath: tmpFile,
        voice: resolved.voiceName || DEFAULT_GOOGLE_VOICE,
        languageCode: process.env.GOOGLE_TTS_LANGUAGE || DEFAULT_GOOGLE_LANGUAGE,
        speed: Number(speed || DEFAULT_TTS_SPEED),
        pitchHz: resolved.pitchHz,
      });
    } else {
      await synthesizeWithEdge({
        text,
        outPath: tmpFile,
        voice: resolved.voiceName || DEFAULT_EDGE_VOICE,
        speed: Number(speed || DEFAULT_TTS_SPEED),
        pitchHz: resolved.pitchHz,
      });
    }
    return await fs.readFile(tmpFile);
  } finally {
    await fs.rm(tmpFile, { force: true });
  }
}
