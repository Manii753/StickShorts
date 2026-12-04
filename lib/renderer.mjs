import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpeg from './ffmpeg-path.mjs';
import {
  buildAtempoChain,
  gradeToFfmpegFilters,
  hasTransform,
  needsVideoPrep,
  resolveGrade,
  resolveSceneEdit,
} from './edit.mjs';
import { buildMotionFfmpeg } from './motion.mjs';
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

function isXfadeTransition(transitionId) {
  const meta = TRANSITION_PRESETS.find((t) => t.id === transitionId);
  return meta?.kind === 'xfade';
}

function even(n) {
  return Math.max(2, Math.round(n / 2) * 2);
}

/**
 * Builds the framing + transform + color-grade part of a scene graph.
 * Returns filtergraph statements that read [inLabel] and write [outLabel] at cw x ch.
 */
function buildComposeStatements({ inLabel, outLabel, edit, cw, ch, bgColor, prefix }) {
  const pre = ['setsar=1'];
  if (edit.flip_h) pre.push('hflip');
  if (edit.flip_v) pre.push('vflip');
  if (edit.rotate === 90) pre.push('transpose=1');
  else if (edit.rotate === 180) pre.push('hflip', 'vflip');
  else if (edit.rotate === 270) pre.push('transpose=2');

  const grade = gradeToFfmpegFilters(resolveGrade(edit));
  const post = grade.length ? `,${grade.join(',')}` : '';
  const transformed = hasTransform(edit);

  if (!transformed && edit.fit === 'fit') {
    return [
      `${inLabel}${pre.join(',')},scale=${cw}:${ch}:force_original_aspect_ratio=decrease,pad=${cw}:${ch}:(ow-iw)/2:(oh-ih)/2:color=${bgColor},setsar=1${post}${outLabel}`,
    ];
  }
  if (!transformed && edit.fit === 'fill') {
    return [
      `${inLabel}${pre.join(',')},scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},setsar=1${post}${outLabel}`,
    ];
  }

  const s = edit.scale;
  const fgW = even(cw * s);
  const fgH = even(ch * s);
  const ox = Math.round((edit.offset_x / 100) * cw);
  const oy = Math.round((edit.offset_y / 100) * ch);
  const fgMode = edit.fit === 'fill' ? 'increase' : 'decrease';
  const bgChain =
    edit.fit === 'blur'
      ? `scale=${even(cw / 4)}:${even(ch / 4)}:force_original_aspect_ratio=increase,crop=${even(cw / 4)}:${even(ch / 4)},boxblur=luma_radius=14:luma_power=2,scale=${cw}:${ch},eq=brightness=-0.04`
      : `scale=${cw}:${ch},drawbox=x=0:y=0:w=iw:h=ih:color=${bgColor}@1:t=fill`;

  return [
    `${inLabel}${pre.join(',')},split=2[${prefix}_fgs][${prefix}_bgs]`,
    `[${prefix}_bgs]${bgChain},setsar=1[${prefix}_bg]`,
    `[${prefix}_fgs]scale=${fgW}:${fgH}:force_original_aspect_ratio=${fgMode},setsar=1[${prefix}_fg]`,
    `[${prefix}_bg][${prefix}_fg]overlay=x=(W-w)/2+${ox}:y=(H-h)/2+${oy}:format=auto${post},setsar=1${outLabel}`,
  ];
}

/**
 * Full visual graph for one scene (photo or video): framing → grade → motion → timing.
 */
function buildSceneVisualStatements({
  inLabel,
  outLabel,
  prefix,
  isImage,
  edit,
  sceneIndex,
  clipDuration,
  animationPreset,
  motionEnabled,
  incomingTransition = 'cut',
  intensity = 1.0,
  width = 1080,
  height = 1920,
  fps = 30,
  bgColor = '0xFFFFFF',
  tailPad = 0,
}) {
  const statements = [];
  const frames = Math.max(2, Math.ceil(clipDuration * fps) + 2);
  const amp = edit.motion_intensity ?? intensity;
  const motion = buildMotionFfmpeg({
    preset: motionEnabled ? animationPreset : 'static',
    sceneIndex,
    easing: edit.motion_easing,
    amp,
    custom: edit.motion_custom,
    frames,
    fps,
    duration: clipDuration,
    popIn: motionEnabled && sceneIndex > 0 && incomingTransition === 'pop_zoom',
  });

  // Photos compose at 2x for crisp zooms; videos at 1x for speed.
  const cw = isImage ? width * 2 : width;
  const ch = isImage ? height * 2 : height;
  const composedLabel = `[${prefix}_c]`;
  statements.push(
    ...buildComposeStatements({ inLabel, outLabel: composedLabel, edit, cw, ch, bgColor, prefix })
  );

  const steps = [];
  if (isImage) {
    steps.push(
      `zoompan=z='${motion.z}':x='${motion.x}':y='${motion.y}':d=${frames}:s=${width}x${height}:fps=${fps}`
    );
  } else {
    steps.push(`fps=${fps}`);
    if (!motion.isStatic) {
      steps.push(
        `zoompan=z='${motion.z}':x='${motion.x}':y='${motion.y}':d=1:s=${width}x${height}:fps=${fps}`
      );
    }
  }
  if (motion.r) {
    steps.push(`rotate=a='${motion.r}':c=${bgColor}:ow=iw:oh=ih`);
  }
  if (!isImage && tailPad > 0) {
    steps.push(`tpad=stop_mode=clone:stop_duration=${(tailPad + 0.05).toFixed(4)}`);
  }
  steps.push(
    `trim=duration=${clipDuration.toFixed(4)}`,
    'setpts=PTS-STARTPTS',
    `fps=${fps}`,
    'format=yuv420p',
    'settb=AVTB'
  );
  if (sceneIndex > 0 && incomingTransition === 'white_flash') {
    steps.push('fade=t=in:st=0:d=0.12:color=white');
  }
  statements.push(`${composedLabel}${steps.join(',')}${outLabel}`);
  return statements;
}

/**
 * Pre-processes a video clip for trim / speed / reverse into a cached MP4.
 * Returns the path to use as the scene's video input.
 */
async function prepareVideoClip({ paths, sceneNumber, media, edit, log }) {
  const stat = await fs.stat(media.path);
  const key = crypto
    .createHash('md5')
    .update(
      JSON.stringify({
        f: media.filename,
        m: stat.mtimeMs,
        s: stat.size,
        ts: edit.trim_start,
        te: edit.trim_end,
        sp: edit.speed,
        rv: edit.reverse,
      })
    )
    .digest('hex')
    .slice(0, 12);
  const cacheDir = path.join(paths.outputDir, '.cache');
  const outPath = path.join(cacheDir, `scene_${sceneNumber}_${key}.mp4`);
  if (await fileExists(outPath)) return outPath;

  await fs.mkdir(cacheDir, { recursive: true });
  try {
    const stale = await fs.readdir(cacheDir);
    await Promise.all(
      stale
        .filter((f) => f.startsWith(`scene_${sceneNumber}_`))
        .map((f) => fs.rm(path.join(cacheDir, f), { force: true }))
    );
  } catch {
    // ignore cache cleanup errors
  }

  const info = await probeMediaInfo(media.path);
  const start = Math.min(Math.max(0, edit.trim_start), Math.max(0, info.duration - 0.1));
  const end = edit.trim_end === null ? info.duration : Math.min(info.duration, edit.trim_end);
  const span = Math.max(0.1, end - start);

  const vf = ['setpts=PTS-STARTPTS'];
  if (Math.abs(edit.speed - 1) > 1e-3) vf.push(`setpts=PTS/${edit.speed.toFixed(4)}`);
  if (edit.reverse) vf.push('reverse');
  const af = ['asetpts=PTS-STARTPTS', ...buildAtempoChain(edit.speed)];
  if (edit.reverse) af.push('areverse');

  log(
    `Preparing Scene ${sceneNumber} clip (trim ${start.toFixed(2)}s→${end.toFixed(2)}s, ${edit.speed}x${
      edit.reverse ? ', reversed' : ''
    })...`
  );

  await new Promise((resolve, reject) => {
    const cmd = ffmpeg(media.path)
      .inputOptions(['-ss', start.toFixed(3), '-t', span.toFixed(3)])
      .videoFilters(vf);
    if (info.hasAudio) {
      cmd.audioFilters(af).outputOptions(['-c:a', 'aac', '-b:a', '192k', '-ar', '48000']);
    } else {
      cmd.noAudio();
    }
    cmd
      .outputOptions(['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p'])
      .output(outPath)
      .on('end', () => resolve())
      .on('error', (err, _stdout, stderr) =>
        reject(new Error(`Clip prep failed for scene ${sceneNumber}: ${err.message}\n${stderr || ''}`))
      )
      .run();
  });

  return outPath;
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

    const edit = resolveSceneEdit(scene.edit);
    let visualMedia = media;
    let mediaInfo = null;
    if (media.mediaType === 'video') {
      if (needsVideoPrep(edit)) {
        const preppedPath = await prepareVideoClip({ paths, sceneNumber: num, media, edit, log });
        visualMedia = { ...media, path: preppedPath };
      }
      mediaInfo = await probeMediaInfo(visualMedia.path);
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

    const explicitAnimation = scene.animation && scene.animation !== 'auto' ? scene.animation : null;
    sceneAssets.push({
      scene_number: num,
      media: visualMedia,
      mediaInfo,
      edit,
      // Photos always move (scene override → project default); videos only move when a scene override is set.
      motionEnabled: media.mediaType === 'image' ? true : Boolean(explicitAnimation),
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
      await rebuildProjectCaptions(projectName, undefined, { retime: true });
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
        offset: Math.max(0, Number(clip.offset) || 0),
        volume: Math.max(0, Math.min(2, vol)),
        fadeIn: Math.min(Math.max(0, Number(clip.fadeIn) || 0), span / 2),
        fadeOut: Math.min(Math.max(0, Number(clip.fadeOut) || 0), span / 2),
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

    filterSteps.push(
      ...buildSceneVisualStatements({
        inLabel: `[${asset.visualInputIndex}:v]`,
        outLabel: `[${outLabel}]`,
        prefix: `s${i}`,
        isImage: asset.media.mediaType === 'image',
        edit: asset.edit,
        sceneIndex: i,
        clipDuration,
        animationPreset: asset.animation,
        motionEnabled: asset.motionEnabled,
        incomingTransition,
        intensity: motionIntensity,
        width,
        height,
        fps,
        bgColor,
        tailPad:
          asset.media.mediaType === 'video' &&
          asset.videoAudioMode === 'keep_video' &&
          overlap + tailPad > 0
            ? overlap + tailPad
            : 0,
      })
    );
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
    const bgmChain = `[${bgmInputIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${totalVideoDuration.toFixed(4)},asetpts=PTS-STARTPTS,volume=${bgmVolume},afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeStart.toFixed(3)}:d=0.8`;
    if (settings.bgmDucking) {
      // Auto-duck: compress the music whenever the narrator / clip audio is speaking.
      filterSteps.push(
        `[vo]asplit=2[vo_main][vo_sc]`,
        `${bgmChain}[bgm_pre]`,
        `[bgm_pre][vo_sc]sidechaincompress=threshold=0.02:ratio=9:attack=15:release=380:makeup=1[bgm_mix]`
      );
      mixInputs[0] = '[vo_main]';
    } else {
      filterSteps.push(`${bgmChain}[bgm_mix]`);
    }
    mixInputs.push('[bgm_mix]');
  }

  customAudioInputs.forEach((ca, idx) => {
    const caLabel = `ca_${idx}`;
    const delayMs = Math.max(0, Math.round(ca.start * 1000));
    const fades = [];
    if (ca.fadeIn > 0.01) fades.push(`afade=t=in:st=0:d=${ca.fadeIn.toFixed(3)}`);
    if (ca.fadeOut > 0.01) {
      fades.push(`afade=t=out:st=${Math.max(0, ca.span - ca.fadeOut).toFixed(3)}:d=${ca.fadeOut.toFixed(3)}`);
    }
    filterSteps.push(
      `[${ca.inputIdx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=${ca.offset.toFixed(4)}:${(ca.offset + ca.span).toFixed(4)},asetpts=PTS-STARTPTS,volume=${ca.volume.toFixed(3)}${fades.length ? `,${fades.join(',')}` : ''},adelay=${delayMs}|${delayMs}[${caLabel}]`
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
