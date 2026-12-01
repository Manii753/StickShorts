import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpeg from 'fluent-ffmpeg';
import {
  DEFAULT_VIDEO_SETTINGS,
  getAssetsDir,
  getPopSfxPath,
  TRANSITION_PRESETS,
} from './constants.mjs';
import {
  ensureProjectDirs,
  fileExists,
  findSceneMedia,
  readScript,
} from './projects.mjs';
import {
  probeMediaDuration,
  probeMediaInfo,
  rebuildProjectCaptions,
} from './tts.mjs';

/**
 * Escapes a file path for use inside an FFmpeg filtergraph (Windows-safe).
 * @param {string} filePath
 * @returns {string}
 */
export function escapeFfmpegFilterPath(filePath) {
  return path
    .resolve(filePath)
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}

function normalizeFfmpegColor(hex, fallback = '0xFFFFFF') {
  const clean = String(hex || '').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `0x${clean.toUpperCase()}`;
  }
  return fallback;
}

function parseResolution(resStr) {
  const [w, h] = String(resStr || DEFAULT_VIDEO_SETTINGS.resolution)
    .split('x')
    .map((n) => Number(n));
  return {
    width: Number.isFinite(w) && w >= 360 ? w : 1080,
    height: Number.isFinite(h) && h >= 640 ? h : 1920,
  };
}

/**
 * Generates a subtle, pleasant paper/pop transition sound effect via PCM WAV + FFmpeg MP3 if missing.
 * @param {string} [targetPath]
 * @returns {Promise<string>}
 */
export async function ensurePopSfx(targetPath = getPopSfxPath()) {
  if (await fileExists(targetPath)) {
    return targetPath;
  }

  await fs.mkdir(getAssetsDir(), { recursive: true });

  const sampleRate = 48000;
  const durationSec = 0.14;
  const numSamples = Math.floor(sampleRate * durationSec);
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

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.004);
    const pop = 0.52 * Math.sin(2 * Math.PI * (170 + 270 * Math.exp(-36 * t)) * t) * Math.exp(-30 * t);
    const paper = 0.08 * (Math.random() * 2 - 1) * Math.exp(-52 * t);
    const sample = Math.max(-1, Math.min(1, attack * (pop + paper)));
    wav.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  const tmpWav = targetPath.replace(/\.mp3$/i, '.tmp.wav');
  await fs.writeFile(tmpWav, wav);

  try {
    await new Promise((resolve, reject) => {
      ffmpeg(tmpWav)
        .audioFilters(['highpass=f=120', 'lowpass=f=2800'])
        .audioCodec('libmp3lame')
        .audioBitrate('192k')
        .output(targetPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(err))
        .run();
    });
  } finally {
    await fs.rm(tmpWav, { force: true });
  }

  return targetPath;
}

/**
 * Ensures a tiny 1-second 48kHz stereo silent WAV exists for silent video clip fallback.
 * @returns {Promise<string>}
 */
export async function ensureSilenceWav() {
  const targetPath = path.join(getAssetsDir(), 'silence.wav');
  if (await fileExists(targetPath)) {
    return targetPath;
  }
  await fs.mkdir(getAssetsDir(), { recursive: true });
  const sampleRate = 48000;
  const channels = 2;
  const numSamples = sampleRate;
  const dataSize = numSamples * channels * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(channels, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * channels * 2, 28);
  wav.writeUInt16LE(channels * 2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);
  await fs.writeFile(targetPath, wav);
  return targetPath;
}

function resolveAnimationPreset(preset, sceneIndex) {
  if (!preset || preset === 'auto') {
    const cycle = ['zoom_in', 'zoom_out', 'pan_lr', 'pan_rl'];
    return cycle[sceneIndex % cycle.length];
  }
  return preset;
}

function isXfadeTransition(transitionId) {
  const meta = TRANSITION_PRESETS.find((t) => t.id === transitionId);
  return meta?.kind === 'xfade';
}

/**
 * Builds an FFmpeg motion filter for a static image with configurable preset, intensity, fps, and canvas color.
 */
function buildSceneMotionFilter({
  sceneIndex,
  clipDuration,
  animationPreset = 'auto',
  incomingTransition = 'cut',
  intensity = 1.0,
  width = 1080,
  height = 1920,
  fps = 30,
  bgColor = '0xFFFFFF',
}) {
  const frames = Math.max(2, Math.ceil(clipDuration * fps) + 2);
  const progress = `on/${Math.max(1, frames - 1)}`;
  const mode = resolveAnimationPreset(animationPreset, sceneIndex);
  const amp = Math.min(1.8, Math.max(0.4, Number(intensity) || 1.0));

  const zDelta = (0.08 * amp).toFixed(4);
  const zMax = (1 + 0.08 * amp).toFixed(4);
  const panZoom = (1 + 0.06 * amp).toFixed(4);

  let zExpr = '1';
  let xExpr = 'iw/2-(iw/zoom/2)';
  let yExpr = 'ih/2-(ih/zoom/2)';

  switch (mode) {
    case 'zoom_out':
      zExpr = `${zMax}-${zDelta}*(${progress})`;
      break;
    case 'pan_lr':
      zExpr = panZoom;
      xExpr = `(iw-iw/zoom)*(0.12+0.76*(${progress}))`;
      break;
    case 'pan_rl':
      zExpr = panZoom;
      xExpr = `(iw-iw/zoom)*(0.88-0.76*(${progress}))`;
      break;
    case 'float':
      zExpr = `${(1 + 0.04 * amp).toFixed(4)}+${(0.03 * amp).toFixed(4)}*sin(2*PI*on/${fps * 3})`;
      yExpr = `(ih-ih/zoom)*(0.5+0.28*cos(2*PI*on/${fps * 4}))`;
      break;
    case 'bounce_in':
      zExpr = `if(lt(on,10),${(1 + 0.1 * amp).toFixed(4)}-${(0.08 * amp).toFixed(4)}*(on/10),${(1 + 0.02 * amp).toFixed(4)}+${(0.05 * amp).toFixed(4)}*(${progress}))`;
      break;
    case 'ken_burns_up':
      zExpr = `${(1 + 0.04 * amp).toFixed(4)}+${(0.05 * amp).toFixed(4)}*(${progress})`;
      yExpr = `(ih-ih/zoom)*(0.85-0.7*(${progress}))`;
      break;
    case 'ken_burns_down':
      zExpr = `${(1 + 0.04 * amp).toFixed(4)}+${(0.05 * amp).toFixed(4)}*(${progress})`;
      yExpr = `(ih-ih/zoom)*(0.15+0.7*(${progress}))`;
      break;
    case 'pulse_beat':
      zExpr = `${(1 + 0.03 * amp).toFixed(4)}+${(0.025 * amp).toFixed(4)}*abs(sin(2*PI*on/${Math.round(fps * 1.4)}))`;
      break;
    case 'micro_shake':
      zExpr = `${(1 + 0.045 * amp).toFixed(4)}`;
      xExpr = `(iw-iw/zoom)*(0.5+0.18*sin(2*PI*on/${Math.round(fps * 0.45)}))`;
      yExpr = `(ih-ih/zoom)*(0.5+0.18*cos(2*PI*on/${Math.round(fps * 0.6)}))`;
      break;
    case 'static':
      zExpr = '1';
      break;
    case 'zoom_in':
    default:
      zExpr = `1+${zDelta}*(${progress})`;
      break;
  }

  if (
    sceneIndex > 0 &&
    incomingTransition === 'pop_zoom' &&
    mode !== 'bounce_in' &&
    mode !== 'static'
  ) {
    zExpr = `if(lt(on,6),${(1 + 0.07 * amp).toFixed(4)}-${(0.06 * amp).toFixed(4)}*(on/6),${zExpr})`;
  }

  const steps = [
    `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=decrease`,
    `pad=${width * 2}:${height * 2}:(ow-iw)/2:(oh-ih)/2:color=${bgColor}`,
    'setsar=1',
    `zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=${frames}:s=${width}x${height}:fps=${fps}`,
    `trim=duration=${clipDuration.toFixed(4)}`,
    'setpts=PTS-STARTPTS',
    `fps=${fps}`,
    'format=yuv420p',
    'settb=AVTB',
  ];

  if (sceneIndex > 0 && incomingTransition === 'white_flash') {
    steps.push('fade=t=in:st=0:d=0.12:color=white');
  }

  return steps.join(',');
}

function buildVideoClipFilter({
  sceneIndex,
  clipDuration,
  mediaDuration,
  incomingTransition = 'cut',
  width = 1080,
  height = 1920,
  fps = 30,
  bgColor = '0xFFFFFF',
  needsTailPad = false,
  tailPadDuration = 0,
}) {
  const steps = [
    `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=${bgColor}`,
    'setsar=1',
    `fps=${fps}`,
    'format=yuv420p',
    'settb=AVTB',
  ];

  if (needsTailPad && tailPadDuration > 0 && clipDuration > mediaDuration) {
    steps.push(`tpad=stop_mode=clone:stop_duration=${(tailPadDuration + 0.05).toFixed(4)}`);
  }

  steps.push(`trim=duration=${clipDuration.toFixed(4)}`, 'setpts=PTS-STARTPTS');

  if (sceneIndex > 0 && incomingTransition === 'white_flash') {
    steps.push('fade=t=in:st=0:d=0.12:color=white');
  }

  return steps.join(',');
}

/**
 * Renders the final Short MP4 with full animation, video clip support, transition, caption, BGM, and video customization.
 *
 * @param {string} projectName
 * @param {{
 *   burnCaptions?: boolean,
 *   sfxVolume?: number,
 *   bgmVolume?: number,
 *   defaultAnimation?: string,
 *   transition?: string,
 *   videoSettings?: Record<string, any>,
 *   onProgress?: (msg: string) => void
 * }} [options]
 */
export async function renderProjectVideo(projectName, options = {}) {
  const paths = await ensureProjectDirs(projectName);
  const script = await readScript(projectName);
  const log = options.onProgress || (() => {});

  const settings = {
    ...DEFAULT_VIDEO_SETTINGS,
    ...(script.video_settings || {}),
    ...(options.videoSettings || {}),
  };

  const { width, height } = parseResolution(settings.resolution);
  const fps = Number(settings.fps) === 60 ? 60 : 30;
  const bgColor = normalizeFfmpegColor(settings.backgroundColor, '0xFFFFFF');
  const motionIntensity = Number(settings.motionIntensity ?? 1.0);
  const transitionDuration = Math.min(0.5, Math.max(0.1, Number(settings.transitionDuration ?? 0.24)));
  const endPadSeconds = Math.min(1.5, Math.max(0, Number(settings.endPadSeconds ?? 0.2)));

  const burnCaptions =
    options.burnCaptions !== undefined ? Boolean(options.burnCaptions) : Boolean(settings.burnCaptions);
  const sfxVolume = Number(options.sfxVolume ?? settings.sfxVolume ?? 0.22);
  const bgmVolume = Number(options.bgmVolume ?? settings.bgmVolume ?? 0.14);
  const defaultAnimation = options.defaultAnimation || script.default_animation || 'auto';
  const defaultTransition = options.transition || script.transition || 'cut';

  if (!script.scenes || script.scenes.length === 0) {
    throw new Error(`No scenes found in ${paths.scriptJson}`);
  }

  let manifest = null;
  if (await fileExists(paths.audioManifest)) {
    manifest = JSON.parse(await fs.readFile(paths.audioManifest, 'utf8'));
  }

  const sceneAssets = [];
  const missingMedia = [];
  const missingAudio = [];

  for (const scene of script.scenes) {
    const num = scene.scene_number;
    const media = await findSceneMedia(paths.imagesDir, num);
    if (!media) {
      missingMedia.push(`scene_${num}.png (or .mp4)`);
      continue;
    }

    const videoAudioMode =
      media.mediaType === 'video' ? scene.video_audio || 'narrator' : 'narrator';
    const videoAudioVolume =
      scene.video_audio_volume !== undefined
        ? Math.min(1.5, Math.max(0, Number(scene.video_audio_volume)))
        : videoAudioMode === 'mix'
        ? 0.35
        : 1.0;

    let mediaInfo = null;
    if (media.mediaType === 'video') {
      mediaInfo = await probeMediaInfo(media.path);
    }

    let duration = 0;
    let ttsAudioPath = null;

    if (media.mediaType === 'video' && videoAudioMode === 'keep_video') {
      duration = mediaInfo.duration;
    } else {
      const candidateAudio = path.join(paths.audioDir, `scene_${num}.mp3`);
      if (!(await fileExists(candidateAudio))) {
        missingAudio.push(`scene_${num}.mp3`);
        continue;
      }
      ttsAudioPath = candidateAudio;
      const manifestScene = manifest?.scenes?.find((s) => s.scene_number === num);
      duration =
        manifestScene?.source !== 'video' && manifestScene?.duration
          ? manifestScene.duration
          : await probeMediaDuration(candidateAudio);
    }

    sceneAssets.push({
      scene_number: num,
      media,
      mediaInfo,
      ttsAudioPath,
      videoAudioMode,
      videoAudioVolume,
      duration,
      animation: scene.animation && scene.animation !== 'auto' ? scene.animation : defaultAnimation,
      transition: scene.transition && scene.transition !== 'inherit' ? scene.transition : defaultTransition,
    });
  }

  if (missingMedia.length > 0) {
    throw new Error(
      `Missing scene media in ${paths.imagesDir}: ${missingMedia.join(', ')}. Drop your PNGs/MP4s there or generate placeholders first.`
    );
  }
  if (missingAudio.length > 0) {
    throw new Error(
      `Missing audio segments (${missingAudio.join(', ')}). Run "npm run audio -- ${projectName}" first.`
    );
  }

  // Ensure captions.ass matches the latest caption_style and resolution before burning in
  let hasAss = false;
  if (burnCaptions) {
    if (manifest) {
      await rebuildProjectCaptions(projectName);
      hasAss = true;
    } else {
      hasAss = await fileExists(paths.captionsAss);
    }
  }

  const popSfxPath = await ensurePopSfx();
  const needsSilence = sceneAssets.some(
    (s) => s.media.mediaType === 'video' && s.videoAudioMode === 'keep_video' && !s.mediaInfo?.hasAudio
  );
  const silenceWavPath = needsSilence ? await ensureSilenceWav() : null;

  const projectBgmPath = path.join(paths.audioDir, 'bgm.mp3');
  const sharedBgmPath = path.join(getAssetsDir(), 'bgm.mp3');
  const bgmPath = (await fileExists(projectBgmPath))
    ? projectBgmPath
    : (await fileExists(sharedBgmPath))
    ? sharedBgmPath
    : null;

  const count = sceneAssets.length;
  const cutTransitions = [];
  let anyXfade = false;
  for (let i = 0; i < count - 1; i++) {
    const cutTrans = sceneAssets[i + 1].transition || defaultTransition;
    if (isXfadeTransition(cutTrans)) anyXfade = true;
    cutTransitions.push(cutTrans);
  }

  const clipOverlaps = [];
  for (let i = 0; i < count - 1; i++) {
    if (!anyXfade) {
      clipOverlaps.push(0);
    } else {
      clipOverlaps.push(isXfadeTransition(cutTransitions[i]) ? transitionDuration : 0.03);
    }
  }

  const totalAudioDuration = sceneAssets.reduce((sum, s) => sum + s.duration, 0);
  const totalVideoDuration = totalAudioDuration + endPadSeconds;

  log(
    `Rendering ${count} scenes at ${width}x${height} @ ${fps}fps (shift: ${defaultTransition}${bgmPath ? ', BGM mixed' : ''})...`
  );

  const command = ffmpeg();
  let nextInputIdx = 0;

  // 1. Visual inputs (0..count-1)
  for (let i = 0; i < count; i++) {
    const asset = sceneAssets[i];
    const overlap = i < count - 1 ? clipOverlaps[i] : 0;
    const tailPad = i === count - 1 ? endPadSeconds : 0;
    const clipDuration = asset.duration + overlap + tailPad;

    asset.visualInputIndex = nextInputIdx++;
    if (asset.media.mediaType === 'image') {
      command.input(asset.media.path).inputOptions(['-loop', '1', '-framerate', String(fps)]);
    } else {
      const shouldLoopVideo =
        asset.videoAudioMode !== 'keep_video' &&
        clipDuration > (asset.mediaInfo?.duration || 0) + 0.02;
      if (shouldLoopVideo) {
        command.input(asset.media.path).inputOptions(['-stream_loop', '-1']);
      } else {
        command.input(asset.media.path);
      }
    }
  }

  // 2. TTS audio inputs (for scenes using narrator or mix)
  for (const asset of sceneAssets) {
    if (asset.ttsAudioPath) {
      asset.ttsInputIndex = nextInputIdx++;
      command.input(asset.ttsAudioPath);
    } else {
      asset.ttsInputIndex = null;
    }
  }

  // 3. Optional silent fallback input
  let silenceInputIndex = null;
  if (silenceWavPath) {
    silenceInputIndex = nextInputIdx++;
    command.input(silenceWavPath).inputOptions(['-stream_loop', '-1']);
  }

  // 4. Pop transition SFX
  const sfxInputIndex = nextInputIdx++;
  command.input(popSfxPath);

  // 5. Optional looping BGM
  let bgmInputIndex = null;
  if (bgmPath && bgmVolume > 0) {
    bgmInputIndex = nextInputIdx++;
    command.input(bgmPath).inputOptions(['-stream_loop', '-1']);
  }

  // 6. Optional user-uploaded timeline custom audio clips (My Audio A2)
  const customAudioInputs = [];
  const rawCustomClips = Array.isArray(manifest?.custom_audio_clips) ? manifest.custom_audio_clips : [];
  for (const clip of rawCustomClips) {
    if (!clip?.filename) continue;
    const vol = Number(clip.volume ?? 1);
    const span = Number(clip.end) - Number(clip.start);
    if (vol <= 0 || !Number.isFinite(span) || span <= 0.05) continue;
    const clipPath = path.join(paths.audioDir, clip.filename);
    if (await fileExists(clipPath)) {
      const inputIdx = nextInputIdx++;
      command.input(clipPath);
      customAudioInputs.push({
        inputIdx,
        start: Math.max(0, Number(clip.start) || 0),
        span: Math.max(0.05, span),
        volume: Math.max(0, Math.min(2, vol)),
      });
    }
  }

  const filterSteps = [];

  // 1. Per-scene visual animation clips
  const videoLabels = [];
  for (let i = 0; i < count; i++) {
    const asset = sceneAssets[i];
    const outLabel = `v${i}`;
    const overlap = i < count - 1 ? clipOverlaps[i] : 0;
    const tailPad = i === count - 1 ? endPadSeconds : 0;
    const clipDuration = asset.duration + overlap + tailPad;
    const incomingTransition = i > 0 ? cutTransitions[i - 1] : 'cut';

    if (asset.media.mediaType === 'image') {
      filterSteps.push(
        `[${asset.visualInputIndex}:v]${buildSceneMotionFilter({
          sceneIndex: i,
          clipDuration,
          animationPreset: asset.animation,
          incomingTransition,
          intensity: motionIntensity,
          width,
          height,
          fps,
          bgColor,
        })}[${outLabel}]`
      );
    } else {
      filterSteps.push(
        `[${asset.visualInputIndex}:v]${buildVideoClipFilter({
          sceneIndex: i,
          clipDuration,
          mediaDuration: asset.mediaInfo?.duration || asset.duration,
          incomingTransition,
          width,
          height,
          fps,
          bgColor,
          needsTailPad: asset.videoAudioMode === 'keep_video' && overlap + tailPad > 0,
          tailPadDuration: overlap + tailPad,
        })}[${outLabel}]`
      );
    }
    videoLabels.push(`[${outLabel}]`);
  }

  // 2. Stitch scenes via xfade chain (when any xfade shift is active) or clean concat
  if (count === 1) {
    filterSteps.push(`${videoLabels[0]}null[v_stitched]`);
  } else if (!anyXfade) {
    filterSteps.push(`${videoLabels.join('')}concat=n=${count}:v=1:a=0[v_stitched]`);
  } else {
    let currentLabel = videoLabels[0];
    let runningOffset = 0;
    for (let i = 0; i < count - 1; i++) {
      runningOffset += sceneAssets[i].duration;
      const transId = isXfadeTransition(cutTransitions[i]) ? cutTransitions[i] : 'fade';
      const dur = clipOverlaps[i];
      const nextLabel = i === count - 2 ? 'v_stitched' : `xf${i}`;
      filterSteps.push(
        `${currentLabel}${videoLabels[i + 1]}xfade=transition=${transId}:duration=${dur.toFixed(4)}:offset=${runningOffset.toFixed(4)}[${nextLabel}]`
      );
      currentLabel = `[${nextLabel}]`;
    }
  }

  // 3. Optional vignette & top progress bar & burned-in captions
  let currentV = '[v_stitched]';
  if (settings.vignette) {
    filterSteps.push(`${currentV}vignette=PI/5[v_vig]`);
    currentV = '[v_vig]';
  }

  if (settings.showProgressBar) {
    const barColor = normalizeFfmpegColor(settings.progressBarColor, '0x111111');
    filterSteps.push(
      `color=c=${barColor}:s=${width}x10:r=${fps}:d=${totalVideoDuration.toFixed(4)}[pbar]`,
      `${currentV}[pbar]overlay=x='-w+(w*t/${Math.max(0.1, totalVideoDuration).toFixed(4)})':y=0:shortest=1[v_bar]`
    );
    currentV = '[v_bar]';
  }

  if (hasAss) {
    const escapedAss = escapeFfmpegFilterPath(paths.captionsAss);
    filterSteps.push(`${currentV}ass='${escapedAss}',format=yuv420p[v_out]`);
  } else {
    filterSteps.push(`${currentV}format=yuv420p[v_out]`);
  }

  // 4. Per-scene audio selection (TTS narrator, keep_video audio, or mix both) + optional end pad
  const audioLabels = [];
  for (let i = 0; i < count; i++) {
    const asset = sceneAssets[i];
    const durStr = asset.duration.toFixed(4);

    if (asset.media.mediaType === 'video' && asset.videoAudioMode === 'keep_video') {
      if (asset.mediaInfo?.hasAudio) {
        filterSteps.push(
          `[${asset.visualInputIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${asset.videoAudioVolume},apad,atrim=0:${durStr},asetpts=PTS-STARTPTS[a${i}]`
        );
      } else {
        filterSteps.push(
          `[${silenceInputIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS[a${i}]`
        );
      }
    } else if (
      asset.media.mediaType === 'video' &&
      asset.videoAudioMode === 'mix' &&
      asset.mediaInfo?.hasAudio
    ) {
      filterSteps.push(
        `[${asset.visualInputIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${asset.videoAudioVolume},atrim=0:${durStr},asetpts=PTS-STARTPTS[va${i}]`,
        `[${asset.ttsInputIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=0:${durStr},asetpts=PTS-STARTPTS[ta${i}]`,
        `[ta${i}][va${i}]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a${i}]`
      );
    } else {
      filterSteps.push(
        `[${asset.ttsInputIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=0:${durStr},asetpts=PTS-STARTPTS[a${i}]`
      );
    }
    audioLabels.push(`[a${i}]`);
  }
  if (endPadSeconds > 0) {
    filterSteps.push(
      `${audioLabels.join('')}concat=n=${count}:v=0:a=1,apad=pad_dur=${endPadSeconds.toFixed(3)},atrim=0:${totalVideoDuration.toFixed(4)}[vo]`
    );
  } else {
    filterSteps.push(`${audioLabels.join('')}concat=n=${count}:v=0:a=1[vo]`);
  }

  // 5. Mix subtle pop transition SFX + optional looping BGM
  const mixInputs = ['[vo]'];

  if (count > 1 && sfxVolume > 0) {
    const cutTimesMs = [];
    let t = 0;
    for (let i = 0; i < count - 1; i++) {
      t += sceneAssets[i].duration;
      cutTimesMs.push(Math.max(0, Math.round(t * 1000) - 35));
    }

    const sfxSplitLabels = cutTimesMs.map((_, idx) => `sfx_s${idx}`);
    filterSteps.push(
      `[${sfxInputIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${sfxVolume},asplit=${cutTimesMs.length}${sfxSplitLabels.map((l) => `[${l}]`).join('')}`
    );

    for (let idx = 0; idx < cutTimesMs.length; idx++) {
      const delayMs = cutTimesMs[idx];
      const dLabel = `sfx_d${idx}`;
      filterSteps.push(`[${sfxSplitLabels[idx]}]adelay=${delayMs}|${delayMs}[${dLabel}]`);
      mixInputs.push(`[${dLabel}]`);
    }
  }

  if (bgmInputIndex !== null) {
    const fadeStart = Math.max(0, totalVideoDuration - 0.8);
    filterSteps.push(
      `[${bgmInputIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${totalVideoDuration.toFixed(4)},asetpts=PTS-STARTPTS,volume=${bgmVolume},afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeStart.toFixed(3)}:d=0.8[bgm_mix]`
    );
    mixInputs.push('[bgm_mix]');
  }

  customAudioInputs.forEach((ca, idx) => {
    const caLabel = `ca_${idx}`;
    const delayMs = Math.max(0, Math.round(ca.start * 1000));
    filterSteps.push(
      `[${ca.inputIdx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${ca.span.toFixed(4)},asetpts=PTS-STARTPTS,volume=${ca.volume.toFixed(3)},adelay=${delayMs}|${delayMs}[${caLabel}]`
    );
    mixInputs.push(`[${caLabel}]`);
  });

  if (mixInputs.length > 1) {
    filterSteps.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0[a_out]`
    );
  } else {
    filterSteps.push(`[vo]anull[a_out]`);
  }

  await new Promise((resolve, reject) => {
    command
      .complexFilter(filterSteps)
      .outputOptions([
        '-map', '[v_out]',
        '-map', '[a_out]',
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '18',
        '-pix_fmt', 'yuv420p',
        '-r', String(fps),
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ar', '48000',
        '-movflags', '+faststart',
      ])
      .output(paths.finalVideo)
      .on('progress', (prog) => {
        if (prog?.percent) {
          log(`Encoding: ${Math.min(100, Math.round(prog.percent))}%`);
        }
      })
      .on('end', () => resolve())
      .on('error', (err, stdout, stderr) => {
        reject(new Error(`FFmpeg render failed: ${err.message}\n${stderr || ''}`));
      })
      .run();
  });

  const finalDuration = await probeMediaDuration(paths.finalVideo);
  const stat = await fs.stat(paths.finalVideo);
  log(`Render complete: ${paths.finalVideo} (${finalDuration.toFixed(2)}s, ${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);

  return {
    outputPath: paths.finalVideo,
    duration: finalDuration,
    sizeBytes: stat.size,
    sceneCount: count,
    captionsBurned: hasAss,
  };
}
