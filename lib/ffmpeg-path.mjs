import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import ffmpeg from 'fluent-ffmpeg';

const require = createRequire(import.meta.url);

function works(bin) {
  try {
    const res = spawnSync(bin, ['-version'], { stdio: 'ignore', timeout: 5000, windowsHide: true });
    return res.status === 0;
  } catch {
    return false;
  }
}

function bundled(load) {
  try {
    const p = load();
    return p && existsSync(p) ? p : null;
  } catch {
    return null;
  }
}

/**
 * Picks an ffmpeg/ffprobe binary: env override → system install on PATH → bundled npm binary.
 * Bundled binaries mean the app works even when FFmpeg is not installed on the computer.
 */
function resolveBinary(name, envVar, loadBundled) {
  const fromEnv = process.env[envVar]?.trim();
  if (fromEnv && existsSync(fromEnv)) return { path: fromEnv, source: 'env' };
  if (works(name)) return { path: name, source: 'system' };
  const b = bundled(loadBundled);
  if (b) return { path: b, source: 'bundled' };
  return { path: null, source: 'missing' };
}

let status = null;

export function configureFfmpeg() {
  if (status) return status;
  const ff = resolveBinary('ffmpeg', 'FFMPEG_PATH', () => require('ffmpeg-static'));
  const probe = resolveBinary('ffprobe', 'FFPROBE_PATH', () => require('@ffprobe-installer/ffprobe').path);
  if (ff.path) ffmpeg.setFfmpegPath(ff.path);
  if (probe.path) ffmpeg.setFfprobePath(probe.path);
  status = { ffmpeg: ff, ffprobe: probe };
  return status;
}

configureFfmpeg();

export default ffmpeg;
