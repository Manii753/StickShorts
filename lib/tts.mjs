import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpeg from './ffmpeg-path.mjs';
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
    formantFactor: Number(entry?.formantFactor ?? 1.0),
    provider: entry?.provider || null,
  };
}
import {
  ensureProjectDirs,
  fileExists,
  findSceneMedia,
  getProjectPaths,
  readScript,
  writeScript,
} from './projects.mjs';
import {
  estimateWordTimings,
  generateAssCaptions,
  generateAssCaptionsFromClips,
  generateSrtCaptions,
  generateSrtCaptionsFromClips,
} from './subtitles.mjs';
import { parseExpressionSegments, stripExpressionCues } from './expressions.mjs';
import { getEffectiveClipDuration, resolveSceneEdit } from './edit.mjs';

function escapeXml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Probes exact audio/video metadata in seconds using ffprobe.
 * @param {string} filePath
 * @returns {Promise<{ duration: number, hasVideo: boolean, hasAudio: boolean, width: number, height: number }>}
 */
export function probeMediaInfo(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const streams = metadata?.streams || [];
      const videoStream = streams.find((s) => s.codec_type === 'video');
      const audioStream = streams.find((s) => s.codec_type === 'audio');
      const dur = Number(
        metadata?.format?.duration || videoStream?.duration || audioStream?.duration
      );
      if (!Number.isFinite(dur) || dur <= 0) {
        return reject(new Error(`Unable to read valid duration for ${filePath}`));
      }
      resolve({
        duration: dur,
        hasVideo: Boolean(videoStream),
        hasAudio: Boolean(audioStream),
        width: Number(videoStream?.width || 0),
        height: Number(videoStream?.height || 0),
      });
    });
  });
}

/**
 * Probes exact audio duration in seconds using ffprobe.
 * @param {string} filePath
 * @returns {Promise<number>}
 */
export function probeMediaDuration(filePath) {
  return probeMediaInfo(filePath).then((info) => info.duration);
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
async function synthesizeWithEdge({ text, outPath, voice, speed, pitchHz = 0, volumeMult = 1.0 }) {
  const ratePct = Math.round((speed - 1) * 100);
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
  const pitchStr = `${pitchHz >= 0 ? '+' : ''}${Math.round(pitchHz)}Hz`;
  const volPct = Math.round((Math.min(1.5, Math.max(0.4, volumeMult)) - 1) * 100);
  const volStr = `${volPct >= 0 ? '+' : ''}${volPct}%`;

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
        ...(Math.abs(volPct) >= 3 ? { volume: volStr } : {}),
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

async function writeSilenceWav(filePath, durationSec) {
  const sampleRate = 48000;
  const numSamples = Math.max(480, Math.round(sampleRate * durationSec));
  const dataSize = numSamples * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);
  await fs.writeFile(filePath, wav);
  return numSamples / sampleRate;
}

function buildSegmentAudioFilter({
  formantFactor = 1.0,
  eqPreset = 'none',
  volume = 1.0,
}) {
  const steps = ['aresample=48000', 'aformat=sample_fmts=fltp:channel_layouts=mono'];

  if (Math.abs(formantFactor - 1.0) > 0.015) {
    const shiftedRate = Math.round(48000 * formantFactor);
    const invTempo = Math.min(2.0, Math.max(0.5, 1 / formantFactor));
    steps.push(`asetrate=${shiftedRate}`, 'aresample=48000', `atempo=${invTempo.toFixed(4)}`);
  }

  if (eqPreset === 'bright') {
    steps.push('treble=g=4:f=3200', 'acompressor=threshold=-16dB:ratio=2.4:attack=8:release=80');
  } else if (eqPreset === 'warm') {
    steps.push('equalizer=f=240:t=q:w=1.2:g=2.5', 'treble=g=2:f=4000');
  } else if (eqPreset === 'whisper') {
    steps.push('highpass=f=260', 'lowpass=f=4800', 'acompressor=threshold=-20dB:ratio=2');
  } else if (eqPreset === 'deep') {
    steps.push('bass=g=5:f=140', 'lowpass=f=5500');
  } else if (eqPreset === 'robot') {
    steps.push(
      "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75",
      'aecho=0.8:0.7:12:0.3',
      'highpass=f=180'
    );
  } else if (eqPreset === 'shaky') {
    steps.push('vibrato=f=5.5:d=0.18');
  } else if (eqPreset === 'giggle') {
    steps.push('vibrato=f=7:d=0.12', 'treble=g=3:f=3200');
  }

  if (Math.abs(volume - 1.0) > 0.02) {
    steps.push(`volume=${volume.toFixed(2)}`);
  }

  // Back to 16-bit PCM after modulation effects: some LAME builds abort on vibrato's float output.
  if (steps.length && (eqPreset === 'shaky' || eqPreset === 'giggle' || eqPreset === 'robot')) {
    steps.push('aformat=sample_fmts=s16');
  }

  return steps.join(',');
}

/**
 * Synthesizes a single narration string, automatically acting out inline & whole-line cues
 * (`(Excited) ... (/Excited)` or `(Confident, fast)`) via multi-chunk prosody, formant timbre tuning,
 * FFmpeg EQ/punch, and smooth stitching.
 */
async function synthesizeExpressiveText({
  text,
  outPath,
  useGoogle,
  requestedProvider,
  voice,
  languageCode,
  speed,
  pitchHz,
  formantFactor = 1.0,
  log = () => {},
}) {
  const segments = parseExpressionSegments(text, speed, pitchHz);
  if (segments.length === 0) {
    throw new Error('Narration segment has no speakable text.');
  }

  const synthSingle = async (segText, segOut, segSpeed, segPitch, segVol = 1.0) => {
    if (useGoogle) {
      try {
        return await synthesizeWithGoogle({
          text: segText,
          outPath: segOut,
          voice,
          languageCode,
          speed: segSpeed,
          pitchHz: segPitch,
        });
      } catch (err) {
        if (requestedProvider === 'google') throw err;
        log(`Google TTS failed (${err.message}), falling back to Edge TTS...`);
        return await synthesizeWithEdge({
          text: segText,
          outPath: segOut,
          voice: process.env.EDGE_TTS_VOICE || DEFAULT_EDGE_VOICE,
          speed: segSpeed,
          pitchHz: segPitch,
          volumeMult: segVol,
        });
      }
    }
    return await synthesizeWithEdge({
      text: segText,
      outPath: segOut,
      voice,
      speed: segSpeed,
      pitchHz: segPitch,
      volumeMult: segVol,
    });
  };

  // Single-chunk fast path (apply FFmpeg formant/EQ only when non-neutral)
  if (segments.length === 1 && segments[0].pauseBeforeMs === 0) {
    const seg = segments[0];
    const effFormant = Number((formantFactor * (seg.formantFactor || 1.0)).toFixed(3));
    const needsFilter =
      Math.abs(effFormant - 1.0) > 0.015 ||
      (seg.eqPreset && seg.eqPreset !== 'none') ||
      Math.abs((seg.volume || 1.0) - 1.0) > 0.02;

    if (!needsFilter) {
      return synthSingle(seg.text, outPath, seg.speed, seg.pitchHz, seg.volume);
    }

    const tmpRaw = `${outPath}.raw_${Date.now()}.mp3`;
    try {
      const res = await synthSingle(seg.text, tmpRaw, seg.speed, seg.pitchHz, seg.volume);
      const chain = buildSegmentAudioFilter({
        formantFactor: effFormant,
        eqPreset: seg.eqPreset || 'none',
        volume: seg.volume || 1.0,
      });
      await new Promise((resolve, reject) => {
        ffmpeg(tmpRaw)
          .audioFilters(chain)
          .audioCodec('libmp3lame')
          .audioBitrate('192k')
          .output(outPath)
          .on('end', () => resolve())
          .on('error', reject)
          .run();
      });
      const finalDuration = await probeMediaDuration(outPath);
      return {
        duration: finalDuration,
        wordTimings: res.wordTimings.map((w) => ({
          word: w.word,
          start: Math.min(finalDuration, w.start),
          end: Math.min(finalDuration, w.end),
        })),
      };
    } finally {
      await fs.rm(tmpRaw, { force: true });
    }
  }

  // Multi-cue expressive path
  const tmpDir = `${outPath}.chunks_${Date.now()}`;
  await fs.mkdir(tmpDir, { recursive: true });

  const parts = []; // { filePath, volume, formantFactor, eqPreset }
  const combinedWords = [];
  let cursorSec = 0;

  try {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];

      if (seg.pauseBeforeMs > 0) {
        const pausePath = path.join(tmpDir, `pause_${i}.wav`);
        const exactPauseSec = await writeSilenceWav(pausePath, seg.pauseBeforeMs / 1000);
        parts.push({ filePath: pausePath, volume: 1.0, formantFactor: 1.0, eqPreset: 'none' });
        cursorSec += exactPauseSec;
      }

      const chunkPath = path.join(tmpDir, `chunk_${i}.mp3`);
      const chunkRes = await synthSingle(seg.text, chunkPath, seg.speed, seg.pitchHz, seg.volume);

      for (const w of chunkRes.wordTimings) {
        combinedWords.push({
          word: w.word,
          start: Number((cursorSec + w.start).toFixed(3)),
          end: Number((cursorSec + Math.min(chunkRes.duration, w.end)).toFixed(3)),
        });
      }

      parts.push({
        filePath: chunkPath,
        volume: seg.volume,
        formantFactor: Number((formantFactor * (seg.formantFactor || 1.0)).toFixed(3)),
        eqPreset: seg.eqPreset || 'none',
      });
      cursorSec += chunkRes.duration;
    }

    await new Promise((resolve, reject) => {
      const cmd = ffmpeg();
      for (const part of parts) {
        cmd.input(part.filePath);
      }
      const filterSteps = [];
      const labels = [];
      for (let i = 0; i < parts.length; i++) {
        const chain = buildSegmentAudioFilter({
          formantFactor: parts[i].formantFactor,
          eqPreset: parts[i].eqPreset,
          volume: parts[i].volume,
        });
        filterSteps.push(`[${i}:a]${chain}[c${i}]`);
        labels.push(`[c${i}]`);
      }
      filterSteps.push(`${labels.join('')}concat=n=${parts.length}:v=0:a=1[out_a]`);

      cmd
        .complexFilter(filterSteps)
        .outputOptions(['-map', '[out_a]'])
        .audioCodec('libmp3lame')
        .audioBitrate('192k')
        .output(outPath)
        .on('end', () => resolve())
        .on('error', reject)
        .run();
    });

    const totalDuration = await probeMediaDuration(outPath);
    return { duration: totalDuration, wordTimings: combinedWords };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Generates per-scene voiceover MP3s, manifest.json, captions.ass, and captions.srt for a project.
 * @param {string} projectName
 * @param {{ provider?: 'auto' | 'google' | 'edge', voice?: string, speed?: number, pitchHz?: number, generateCaptions?: boolean, onProgress?: (msg: string) => void }} [options]
 */
export async function generateProjectAudio(projectName, options = {}) {
  const paths = await ensureProjectDirs(projectName);
  const script = await readScript(projectName);

  // The project's saved voice (picked in the UI) is the default for CLI / API runs too.
  const saved = script.voice_settings || {};
  const requestedProvider = options.provider || saved.provider || 'auto';
  const speed = Number(options.speed || saved.speed || process.env.TTS_SPEED || DEFAULT_TTS_SPEED);
  const shouldGenerateCaptions = options.generateCaptions !== false;
  if (options.pitchHz === undefined && !options.voice && Number.isFinite(Number(saved.pitchHz))) {
    options = { ...options, pitchHz: Number(saved.pitchHz) };
  }

  const rawVoiceInput =
    options.voice ||
    saved.voice ||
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

  let existingManifest = null;
  if (await fileExists(paths.audioManifest)) {
    try {
      existingManifest = JSON.parse(await fs.readFile(paths.audioManifest, 'utf8'));
    } catch {
      existingManifest = null;
    }
  }

  const sceneEntries = [];
  const allWords = [];
  let cumulativeTime = 0;

  for (const scene of script.scenes) {
    const media = await findSceneMedia(paths.imagesDir, scene.scene_number);
    const videoAudioMode = scene.video_audio || 'narrator';

    if (media?.mediaType === 'video' && videoAudioMode === 'keep_video') {
      const info = await probeMediaInfo(media.path);
      const clipDuration = getEffectiveClipDuration(info.duration, resolveSceneEdit(scene.edit));
      const startTime = cumulativeTime;
      const endTime = cumulativeTime + clipDuration;

      log(
        `Scene ${scene.scene_number}/${script.scenes.length}: keeping video clip audio (${clipDuration.toFixed(2)}s, TTS skipped).`
      );

      sceneEntries.push({
        scene_number: scene.scene_number,
        source: 'video',
        audioFile: null,
        duration: Number(clipDuration.toFixed(4)),
        startTime: Number(startTime.toFixed(4)),
        endTime: Number(endTime.toFixed(4)),
        words: [],
      });

      cumulativeTime = endTime;
      continue;
    }

    const audioFilename = `scene_${scene.scene_number}.mp3`;
    const outPath = path.join(paths.audioDir, audioFilename);

    let result;
    let sourceLabel = media?.mediaType === 'video' && videoAudioMode === 'mix' ? 'mix' : 'tts';

    if (scene.custom_audio && (await fileExists(outPath))) {
      const dur = await probeMediaDuration(outPath);
      const cleanText = stripExpressionCues(scene.narration_segment);
      result = {
        duration: dur,
        wordTimings: estimateWordTimings(cleanText, dur),
      };
      sourceLabel = 'custom';
      log(`Scene ${scene.scene_number}/${script.scenes.length}: keeping custom uploaded audio (${dur.toFixed(2)}s).`);
    } else {
      log(`Synthesizing Scene ${scene.scene_number}/${script.scenes.length}...`);
      result = await synthesizeExpressiveText({
        text: scene.narration_segment,
        outPath,
        useGoogle,
        requestedProvider,
        voice,
        languageCode,
        speed,
        pitchHz,
        formantFactor: resolved.formantFactor,
        log,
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
      source: sourceLabel,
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
    ...(Array.isArray(existingManifest?.custom_audio_clips)
      ? { custom_audio_clips: existingManifest.custom_audio_clips }
      : {}),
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
 * without re-running TTS synthesis. Optionally updates word timings or applies a timing offset.
 * @param {string} projectName
 * @param {Record<string, any>} [styleOverride]
 * @param {{ captionClips?: Array<Record<string, any>>, updatedWords?: Array<{ word: string, start: number, end: number }>, captionOffsetSec?: number }} [timingOptions]
 */
/**
 * Re-times scenes whose duration comes from the video clip itself (keep_video), e.g. after a
 * trim or speed change in the Studio, and shifts later words / caption clips to match.
 * Mutates the manifest in place. Returns true when anything moved.
 */
async function retimeVideoScenes(manifest, script, paths) {
  const scenes = Array.isArray(manifest.scenes) ? manifest.scenes : [];
  const shifts = [];
  let cursor = 0;
  let changed = false;

  for (const entry of scenes) {
    const oldStart = Number(entry.startTime) || 0;
    const oldEnd = Number(entry.endTime) || oldStart + (Number(entry.duration) || 0);
    let duration = Number(entry.duration) || 0;

    if (entry.source === 'video') {
      const scene = script.scenes?.find((s) => s.scene_number === entry.scene_number);
      const media = await findSceneMedia(paths.imagesDir, entry.scene_number);
      if (scene && media?.mediaType === 'video') {
        try {
          const info = await probeMediaInfo(media.path);
          duration = getEffectiveClipDuration(info.duration, resolveSceneEdit(scene.edit));
        } catch {
          // keep existing duration
        }
      }
    }

    const delta = cursor - oldStart;
    if (Math.abs(delta) > 1e-3 || Math.abs(duration - (Number(entry.duration) || 0)) > 1e-3) {
      changed = true;
    }
    if (Math.abs(delta) > 1e-4) {
      entry.words = (entry.words || []).map((w) => ({
        ...w,
        start: Number((w.start + delta).toFixed(3)),
        end: Number((w.end + delta).toFixed(3)),
      }));
    }
    shifts.push({ oldStart, oldEnd, delta });
    entry.startTime = Number(cursor.toFixed(4));
    entry.duration = Number(duration.toFixed(4));
    entry.endTime = Number((cursor + duration).toFixed(4));
    cursor += duration;
  }

  if (!changed) return false;
  manifest.totalDuration = Number(cursor.toFixed(4));

  if (Array.isArray(manifest.caption_clips)) {
    manifest.caption_clips = manifest.caption_clips.map((clip) => {
      const owner =
        shifts.find((sh) => clip.start >= sh.oldStart && clip.start < sh.oldEnd) ||
        shifts[shifts.length - 1];
      const delta = owner ? owner.delta : 0;
      if (Math.abs(delta) < 1e-4) return clip;
      return {
        ...clip,
        start: Number(Math.max(0, clip.start + delta).toFixed(3)),
        end: Number(Math.max(0.1, clip.end + delta).toFixed(3)),
        ...(Array.isArray(clip.words)
          ? {
              words: clip.words.map((w) => ({
                ...w,
                start: Number(Math.max(0, w.start + delta).toFixed(3)),
                end: Number(Math.max(0.05, w.end + delta).toFixed(3)),
              })),
            }
          : {}),
      };
    });
  }
  return true;
}

export async function rebuildProjectCaptions(projectName, styleOverride, timingOptions = {}) {
  const paths = getProjectPaths(projectName);
  if (!(await fileExists(paths.audioManifest))) {
    throw new Error('No audio/manifest.json found. Generate voiceover audio first.');
  }
  const [manifest, script] = await Promise.all([
    fs.readFile(paths.audioManifest, 'utf8').then(JSON.parse),
    readScript(projectName),
  ]);

  const style = {
    ...DEFAULT_CAPTION_STYLE,
    ...(script.caption_style || {}),
    ...(styleOverride || {}),
  };
  const playRes = parseResolution(script.video_settings?.resolution);

  if (Array.isArray(timingOptions.captionClips)) {
    manifest.caption_clips = timingOptions.captionClips;
  }
  if (Array.isArray(timingOptions.customAudioClips)) {
    manifest.custom_audio_clips = timingOptions.customAudioClips;
  }
  let retimed = false;
  if (timingOptions.retime) {
    retimed = await retimeVideoScenes(manifest, script, paths);
  }
  if (retimed || Array.isArray(timingOptions.customAudioClips)) {
    await fs.writeFile(paths.audioManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  }

  if (Array.isArray(timingOptions.captionClips)) {
    await fs.writeFile(paths.audioManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    const ass = generateAssCaptionsFromClips(manifest.caption_clips, style, playRes);
    const srt = generateSrtCaptionsFromClips(manifest.caption_clips, style);
    await fs.writeFile(paths.captionsAss, ass, 'utf8');
    await fs.writeFile(paths.captionsSrt, srt, 'utf8');
    return { ass, srt, style, manifest };
  }

  let allWords;
  if (Array.isArray(timingOptions.updatedWords) && timingOptions.updatedWords.length > 0) {
    allWords = timingOptions.updatedWords.map((w) => ({
      word: String(w.word),
      start: Math.max(0, Number(w.start)),
      end: Math.max(0.05, Number(w.end)),
    }));
    for (const scene of manifest.scenes || []) {
      scene.words = allWords.filter(
        (w) => w.start >= scene.startTime - 0.05 && w.start < scene.endTime + 0.05
      );
    }
    delete manifest.caption_clips;
    await fs.writeFile(paths.audioManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  } else if (
    timingOptions.captionOffsetSec !== undefined &&
    Number.isFinite(Number(timingOptions.captionOffsetSec)) &&
    Number(timingOptions.captionOffsetSec) !== 0
  ) {
    const offset = Number(timingOptions.captionOffsetSec);
    for (const scene of manifest.scenes || []) {
      scene.words = (scene.words || []).map((w) => ({
        word: w.word,
        start: Number(Math.max(0, w.start + offset).toFixed(3)),
        end: Number(Math.max(0.05, w.end + offset).toFixed(3)),
      }));
    }
    if (Array.isArray(manifest.caption_clips)) {
      manifest.caption_clips = manifest.caption_clips.map((c) => ({
        ...c,
        start: Number(Math.max(0, c.start + offset).toFixed(3)),
        end: Number(Math.max(0.08, c.end + offset).toFixed(3)),
      }));
    }
    await fs.writeFile(paths.audioManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    allWords = (manifest.scenes || []).flatMap((s) => s.words || []);
  } else {
    allWords = (manifest.scenes || []).flatMap((s) => s.words || []);
  }

  const ass = Array.isArray(manifest.caption_clips)
    ? generateAssCaptionsFromClips(manifest.caption_clips, style, playRes)
    : generateAssCaptions(allWords, style, playRes);
  const srt = Array.isArray(manifest.caption_clips)
    ? generateSrtCaptionsFromClips(manifest.caption_clips, style)
    : generateSrtCaptions(allWords, style);

  await fs.writeFile(paths.captionsAss, ass, 'utf8');
  await fs.writeFile(paths.captionsSrt, srt, 'utf8');

  return { ass, srt, style, manifest };
}

async function normalizeToMp3(inputBuffer, origExt, outMp3Path) {
  const safeExt = origExt && origExt.startsWith('.') ? origExt : '.mp3';
  const tmpIn = `${outMp3Path}.upload${safeExt}`;
  await fs.writeFile(tmpIn, inputBuffer);
  try {
    await new Promise((resolve, reject) => {
      ffmpeg(tmpIn)
        .noVideo()
        .audioFrequency(48000)
        .audioChannels(2)
        .audioCodec('libmp3lame')
        .audioBitrate('192k')
        .output(outMp3Path)
        .on('end', () => resolve())
        .on('error', reject)
        .run();
    });
  } finally {
    await fs.rm(tmpIn, { force: true });
  }
  return probeMediaDuration(outMp3Path);
}

/**
 * Saves a user's custom audio file for a single scene, normalizes it to audio/scene_<N>.mp3,
 * updates script.json (`custom_audio: true`), recomputes manifest timings, and rebuilds captions.
 */
export async function saveCustomSceneAudio(projectName, sceneNumber, inputBuffer, origExt = '.mp3') {
  const paths = await ensureProjectDirs(projectName);
  const script = await readScript(projectName);
  const audioFilename = `scene_${sceneNumber}.mp3`;
  const outPath = path.join(paths.audioDir, audioFilename);

  const duration = await normalizeToMp3(inputBuffer, origExt, outPath);

  const nextScenes = (script.scenes || []).map((s) =>
    s.scene_number === sceneNumber ? { ...s, custom_audio: true } : s
  );
  const updatedScript = await writeScript(projectName, { ...script, scenes: nextScenes });

  let manifest = null;
  if (await fileExists(paths.audioManifest)) {
    manifest = JSON.parse(await fs.readFile(paths.audioManifest, 'utf8'));
  } else {
    manifest = {
      provider: 'custom',
      voice: 'custom',
      speed: 1.0,
      pitchHz: 0,
      totalDuration: 0,
      generatedAt: new Date().toISOString(),
      scenes: [],
    };
  }

  let cursor = 0;
  const rebuiltScenes = [];
  for (const sc of updatedScript.scenes) {
    const prev = (manifest.scenes || []).find((m) => m.scene_number === sc.scene_number);
    if (sc.scene_number === sceneNumber) {
      const cleanText = stripExpressionCues(sc.narration_segment);
      const localWords = estimateWordTimings(cleanText, duration).map((w) => ({
        word: w.word,
        start: Number((cursor + w.start).toFixed(3)),
        end: Number((cursor + w.end).toFixed(3)),
      }));
      rebuiltScenes.push({
        scene_number: sc.scene_number,
        source: 'custom',
        audioFile: audioFilename,
        duration: Number(duration.toFixed(4)),
        startTime: Number(cursor.toFixed(4)),
        endTime: Number((cursor + duration).toFixed(4)),
        words: localWords,
      });
      cursor += duration;
    } else if (prev) {
      const shift = cursor - prev.startTime;
      const shiftedWords = (prev.words || []).map((w) => ({
        word: w.word,
        start: Number(Math.max(cursor, w.start + shift).toFixed(3)),
        end: Number(Math.max(cursor + 0.05, w.end + shift).toFixed(3)),
      }));
      rebuiltScenes.push({
        ...prev,
        startTime: Number(cursor.toFixed(4)),
        endTime: Number((cursor + prev.duration).toFixed(4)),
        words: shiftedWords,
      });
      cursor += prev.duration;
    } else {
      const estDur = 4.0;
      const cleanText = stripExpressionCues(sc.narration_segment);
      const localWords = estimateWordTimings(cleanText, estDur).map((w) => ({
        word: w.word,
        start: Number((cursor + w.start).toFixed(3)),
        end: Number((cursor + w.end).toFixed(3)),
      }));
      rebuiltScenes.push({
        scene_number: sc.scene_number,
        source: 'tts',
        audioFile: null,
        duration: estDur,
        startTime: Number(cursor.toFixed(4)),
        endTime: Number((cursor + estDur).toFixed(4)),
        words: localWords,
      });
      cursor += estDur;
    }
  }

  manifest.scenes = rebuiltScenes;
  manifest.totalDuration = Number(cursor.toFixed(4));
  manifest.generatedAt = new Date().toISOString();
  delete manifest.caption_clips;
  await fs.writeFile(paths.audioManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const rebuilt = await rebuildProjectCaptions(projectName);
  return { duration, manifest: rebuilt.manifest, ass: rebuilt.ass, srt: rebuilt.srt, script: updatedScript };
}

export async function clearCustomSceneAudio(projectName, sceneNumber) {
  const script = await readScript(projectName);
  const nextScenes = (script.scenes || []).map((s) => {
    if (s.scene_number !== sceneNumber) return s;
    const copy = { ...s };
    delete copy.custom_audio;
    return copy;
  });
  return writeScript(projectName, { ...script, scenes: nextScenes });
}

/**
 * Saves an uploaded custom audio / SFX clip onto the Studio Mode custom audio track (A2).
 */
export async function saveCustomTrackAudio(
  projectName,
  inputBuffer,
  label = 'My Audio',
  origExt = '.mp3',
  startTime = 0
) {
  const paths = await ensureProjectDirs(projectName);
  const customDir = path.join(paths.audioDir, 'custom');
  await fs.mkdir(customDir, { recursive: true });

  const id = `aud_${Date.now()}`;
  const relFilename = `custom/${id}.mp3`;
  const outPath = path.join(paths.audioDir, relFilename);
  const duration = await normalizeToMp3(inputBuffer, origExt, outPath);

  let manifest = null;
  if (await fileExists(paths.audioManifest)) {
    manifest = JSON.parse(await fs.readFile(paths.audioManifest, 'utf8'));
  } else {
    manifest = {
      provider: 'custom',
      voice: 'custom',
      speed: 1.0,
      pitchHz: 0,
      totalDuration: duration,
      generatedAt: new Date().toISOString(),
      scenes: [],
    };
  }

  const start = Math.max(0, Number(startTime) || 0);
  const clip = {
    id,
    filename: relFilename,
    label: String(label || 'Custom Audio').replace(/\.[^.]+$/, '').slice(0, 40),
    start: Number(start.toFixed(3)),
    end: Number((start + duration).toFixed(3)),
    duration: Number(duration.toFixed(3)),
    volume: 0.9,
  };

  manifest.custom_audio_clips = [...(manifest.custom_audio_clips || []), clip];
  await fs.writeFile(paths.audioManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { clip, manifest };
}

export async function updateCustomTrackClips(projectName, clips) {
  const paths = getProjectPaths(projectName);
  if (!(await fileExists(paths.audioManifest))) {
    throw new Error('No audio/manifest.json found.');
  }
  const manifest = JSON.parse(await fs.readFile(paths.audioManifest, 'utf8'));
  const prevClips = manifest.custom_audio_clips || [];
  const nextIds = new Set((clips || []).map((c) => c.id));
  const nextFiles = new Set((clips || []).map((c) => c.filename));

  // Delete removed clip files cleanly (split clips can share one source file)
  for (const old of prevClips) {
    if (!nextIds.has(old.id) && old.filename && !nextFiles.has(old.filename)) {
      await fs.rm(path.join(paths.audioDir, old.filename), { force: true });
    }
  }

  manifest.custom_audio_clips = (clips || []).map((c) => ({
    id: c.id,
    filename: c.filename,
    label: c.label,
    start: Number(Math.max(0, Number(c.start) || 0).toFixed(3)),
    end: Number(Math.max(0.1, Number(c.end) || 0.2).toFixed(3)),
    duration: Number(Number(c.duration || 1).toFixed(3)),
    volume: Math.min(1.5, Math.max(0, Number(c.volume ?? 0.9))),
    ...(Number(c.offset) > 0 ? { offset: Number(Number(c.offset).toFixed(3)) } : {}),
    ...(Number(c.fadeIn) > 0 ? { fadeIn: Number(Number(c.fadeIn).toFixed(3)) } : {}),
    ...(Number(c.fadeOut) > 0 ? { fadeOut: Number(Number(c.fadeOut).toFixed(3)) } : {}),
  }));

  await fs.writeFile(paths.audioManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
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
    await synthesizeExpressiveText({
      text,
      outPath: tmpFile,
      useGoogle,
      requestedProvider: provider,
      voice: resolved.voiceName || (useGoogle ? DEFAULT_GOOGLE_VOICE : DEFAULT_EDGE_VOICE),
      languageCode: process.env.GOOGLE_TTS_LANGUAGE || DEFAULT_GOOGLE_LANGUAGE,
      speed: Number(speed || DEFAULT_TTS_SPEED),
      pitchHz: resolved.pitchHz,
      formantFactor: resolved.formantFactor,
    });
    return await fs.readFile(tmpFile);
  } finally {
    await fs.rm(tmpFile, { force: true });
  }
}
