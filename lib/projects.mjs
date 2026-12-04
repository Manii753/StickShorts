import fs from 'node:fs/promises';
import path from 'node:path';
import {
  appendStyleSuffix,
  getProjectsDir,
  VALID_IMAGE_EXTENSIONS,
  VALID_VIDEO_EXTENSIONS,
} from './constants.mjs';
import { compactSceneEdit } from './edit.mjs';

/**
 * Validates and sanitizes a project folder name to prevent path traversal.
 * @param {string} name
 * @returns {string}
 */
export function validateProjectName(name) {
  const cleaned = String(name || '').trim();
  if (!cleaned || cleaned.includes('..') || cleaned.includes('/') || cleaned.includes('\\')) {
    throw new Error(`Invalid project name: "${name}"`);
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    throw new Error(`Project name must use only letters, numbers, underscores, or hyphens: "${name}"`);
  }
  return cleaned;
}

/**
 * Converts a topic title into a clean directory slug (e.g. "02_atomic_habits").
 * @param {string} topic
 * @returns {string}
 */
export function slugifyProjectName(topic) {
  const slug = String(topic || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return slug || `project_${Date.now()}`;
}

export function getProjectPaths(projectName) {
  const safeName = validateProjectName(projectName);
  const root = path.join(getProjectsDir(), safeName);
  return {
    name: safeName,
    root,
    scriptJson: path.join(root, 'script.json'),
    promptsTxt: path.join(root, 'prompts.txt'),
    imagesDir: path.join(root, 'images'),
    audioDir: path.join(root, 'audio'),
    outputDir: path.join(root, 'output'),
    finalVideo: path.join(root, 'output', 'final_short.mp4'),
    captionsAss: path.join(root, 'audio', 'captions.ass'),
    captionsSrt: path.join(root, 'audio', 'captions.srt'),
    audioManifest: path.join(root, 'audio', 'manifest.json'),
  };
}

export async function ensureProjectDirs(projectName) {
  const paths = getProjectPaths(projectName);
  await fs.mkdir(paths.root, { recursive: true });
  await fs.mkdir(paths.imagesDir, { recursive: true });
  await fs.mkdir(paths.audioDir, { recursive: true });
  await fs.mkdir(paths.outputDir, { recursive: true });
  return paths;
}

/**
 * Formats prompts.txt for batch image generation.
 * @param {{ title: string, scenes: Array<{ scene_number: number, narration_segment: string, image_prompt: string }> }} scriptData
 * @returns {string}
 */
export function formatPromptsTxt(scriptData) {
  const lines = [
    `PROJECT: ${scriptData.title}`,
    `TOTAL SCENES: ${scriptData.scenes.length}`,
    `SAVE IMAGES AS: images/scene_1.png ... images/scene_${scriptData.scenes.length}.png`,
    '='.repeat(72),
    '',
  ];

  for (const scene of scriptData.scenes) {
    lines.push(`[Scene ${scene.scene_number}]`);
    lines.push(`Narration: "${scene.narration_segment}"`);
    lines.push(`Prompt: ${appendStyleSuffix(scene.image_prompt)}`);
    lines.push('');
  }

  return lines.join('\n');
}

export async function readScript(projectName) {
  const paths = getProjectPaths(projectName);
  const raw = await fs.readFile(paths.scriptJson, 'utf8');
  return JSON.parse(raw);
}

export async function writeScript(projectName, scriptData) {
  const paths = await ensureProjectDirs(projectName);
  const normalizedScenes = (scriptData.scenes || []).map((scene, index) => ({
    scene_number: index + 1,
    narration_segment: String(scene.narration_segment || '').trim(),
    image_prompt: appendStyleSuffix(scene.image_prompt || ''),
    ...(scene.animation && scene.animation !== 'auto' ? { animation: String(scene.animation) } : {}),
    ...(scene.transition && scene.transition !== 'inherit' ? { transition: String(scene.transition) } : {}),
    ...(scene.video_audio && scene.video_audio !== 'narrator' ? { video_audio: String(scene.video_audio) } : {}),
    ...(scene.video_audio_volume !== undefined && Number.isFinite(Number(scene.video_audio_volume))
      ? { video_audio_volume: Number(scene.video_audio_volume) }
      : {}),
    ...(scene.custom_audio ? { custom_audio: true } : {}),
    ...(compactSceneEdit(scene.edit) ? { edit: compactSceneEdit(scene.edit) } : {}),
  }));

  const fullNarration =
    (scriptData.full_narration && String(scriptData.full_narration).trim()) ||
    normalizedScenes.map((s) => s.narration_segment).join(' ');

  const normalized = {
    title: String(scriptData.title || projectName).trim(),
    ...(scriptData.default_animation ? { default_animation: String(scriptData.default_animation) } : {}),
    ...(scriptData.transition ? { transition: String(scriptData.transition) } : {}),
    ...(scriptData.caption_style ? { caption_style: scriptData.caption_style } : {}),
    ...(scriptData.video_settings ? { video_settings: scriptData.video_settings } : {}),
    ...(scriptData.voice_settings ? { voice_settings: scriptData.voice_settings } : {}),
    full_narration: fullNarration,
    scenes: normalizedScenes,
  };

  await fs.writeFile(paths.scriptJson, JSON.stringify(normalized, null, 2) + '\n', 'utf8');
  await fs.writeFile(paths.promptsTxt, formatPromptsTxt(normalized), 'utf8');
  return normalized;
}

/**
 * Finds the image or video file for a given scene_number inside images/.
 * @param {string} imagesDir
 * @param {number} sceneNumber
 * @returns {Promise<{ path: string, filename: string, mediaType: 'image' | 'video', ext: string } | null>}
 */
export async function findSceneMedia(imagesDir, sceneNumber) {
  for (const ext of VALID_IMAGE_EXTENSIONS) {
    const candidate = path.join(imagesDir, `scene_${sceneNumber}${ext}`);
    try {
      await fs.access(candidate);
      return {
        path: candidate,
        filename: `scene_${sceneNumber}${ext}`,
        mediaType: 'image',
        ext,
      };
    } catch {
      // continue checking
    }
  }
  for (const ext of VALID_VIDEO_EXTENSIONS) {
    const candidate = path.join(imagesDir, `scene_${sceneNumber}${ext}`);
    try {
      await fs.access(candidate);
      return {
        path: candidate,
        filename: `scene_${sceneNumber}${ext}`,
        mediaType: 'video',
        ext,
      };
    } catch {
      // continue checking
    }
  }
  return null;
}

/**
 * Finds the image file path for a given scene_number (backwards-compatible wrapper).
 * @param {string} imagesDir
 * @param {number} sceneNumber
 * @returns {Promise<string | null>}
 */
export async function findSceneImage(imagesDir, sceneNumber) {
  const media = await findSceneMedia(imagesDir, sceneNumber);
  return media ? media.path : null;
}

export async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function getProjectSummary(projectName) {
  const paths = getProjectPaths(projectName);
  const script = await readScript(projectName);
  const sceneCount = script.scenes?.length || 0;

  const images = [];
  for (let i = 1; i <= sceneCount; i++) {
    const media = await findSceneMedia(paths.imagesDir, i);
    images.push({
      scene_number: i,
      exists: Boolean(media),
      filename: media ? media.filename : null,
      mediaType: media ? media.mediaType : null,
    });
  }

  let audioManifest = null;
  if (await fileExists(paths.audioManifest)) {
    try {
      audioManifest = JSON.parse(await fs.readFile(paths.audioManifest, 'utf8'));
    } catch {
      audioManifest = null;
    }
  }

  const hasAss = await fileExists(paths.captionsAss);
  const hasSrt = await fileExists(paths.captionsSrt);
  const hasBgm = await fileExists(path.join(paths.audioDir, 'bgm.mp3'));
  const hasOutput = await fileExists(paths.finalVideo);
  let outputSizeBytes = 0;
  let updatedAt = null;

  try {
    const stat = await fs.stat(paths.scriptJson);
    updatedAt = stat.mtime.toISOString();
  } catch {
    // ignore
  }

  if (hasOutput) {
    try {
      const stat = await fs.stat(paths.finalVideo);
      outputSizeBytes = stat.size;
    } catch {
      // ignore
    }
  }

  return {
    name: paths.name,
    title: script.title,
    sceneCount,
    readyImagesCount: images.filter((i) => i.exists).length,
    images,
    hasAudio: Boolean(audioManifest),
    hasBgm,
    audioProvider: audioManifest?.provider || null,
    audioVoice: audioManifest?.voice || null,
    audioSpeed: audioManifest?.speed || null,
    totalDuration: audioManifest?.totalDuration || 0,
    hasCaptions: hasAss && hasSrt,
    hasOutput,
    outputSizeBytes,
    updatedAt,
  };
}

export async function listProjects() {
  const projectsDir = getProjectsDir();
  await fs.mkdir(projectsDir, { recursive: true });
  const entries = await fs.readdir(projectsDir, { withFileTypes: true });
  const summaries = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const scriptPath = path.join(projectsDir, entry.name, 'script.json');
    if (!(await fileExists(scriptPath))) continue;
    try {
      summaries.push(await getProjectSummary(entry.name));
    } catch {
      // skip malformed project folders
    }
  }

  summaries.sort((a, b) => a.name.localeCompare(b.name));
  return summaries;
}
