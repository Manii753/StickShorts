import { useSyncExternalStore } from 'react';
import { groupWordsIntoPhrases } from '@/../lib/subtitles.mjs';
import { TRANSITION_PRESETS } from '@/../lib/constants.mjs';
import { resolveSceneEdit } from '@/../lib/edit.mjs';
import type {
  AnimationPresetId,
  AudioManifest,
  CaptionClip,
  CaptionStyleConfig,
  ProjectScript,
  ProjectSummary,
  SceneImageStatus,
  SceneItem,
  TransitionPresetId,
  VideoSettingsConfig,
} from '@/../lib/index';

export type ResolvedEdit = ReturnType<typeof resolveSceneEdit>;

// ---------------------------------------------------------------------------
// Tiny external time store so only time-dependent components re-render per frame.
// ---------------------------------------------------------------------------
export interface TimeStore {
  get: () => number;
  set: (t: number) => void;
  subscribe: (fn: () => void) => () => void;
}

export function createTimeStore(initial = 0): TimeStore {
  let t = initial;
  const subs = new Set<() => void>();
  return {
    get: () => t,
    set: (v: number) => {
      if (v === t) return;
      t = v;
      subs.forEach((fn) => fn());
    },
    subscribe: (fn) => {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
}

export function useTime(store: TimeStore): number {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** Subscribes to a derived value; re-renders only when the derived value changes. */
export function useTimeSelector<T>(store: TimeStore, select: (t: number) => T): T {
  const get = () => select(store.get());
  return useSyncExternalStore(store.subscribe, get, get);
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------
export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

export function formatClock(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(2).padStart(5, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

export function formatTimecode(sec: number, fps = 30): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const frames = Math.floor((s - Math.floor(s)) * fps + 1e-6);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function round3(n: number) {
  return Number(n.toFixed(3));
}

export function mediaUrl(project: string, sub: 'images' | 'audio', filename: string, bust: number) {
  return `/api/projects/${encodeURIComponent(project)}/files/${sub}/${filename}?t=${bust}`;
}

// ---------------------------------------------------------------------------
// Scene timeline model (mirrors the renderer's timing rules)
// ---------------------------------------------------------------------------
export interface TimelineScene {
  scene_number: number;
  index: number;
  startTime: number;
  endTime: number;
  duration: number;
  source: string;
  audioFile: string | null;
  media: SceneImageStatus | undefined;
  scene: SceneItem;
  edit: ResolvedEdit;
  isVideo: boolean;
  /** resolved motion preset (scene → project default; videos only move with an explicit override) */
  animation: AnimationPresetId;
  motionEnabled: boolean;
  /** resolved incoming transition */
  transition: TransitionPresetId;
  /** overlap with the next scene during an xfade */
  overlap: number;
  /** clip length the renderer animates over (duration + overlap + tail pad) */
  motionDuration: number;
}

export function isXfade(id: string | undefined) {
  return TRANSITION_PRESETS.find((t) => t.id === id)?.kind === 'xfade';
}

export function buildTimelineScenes(
  script: ProjectScript,
  summary: ProjectSummary,
  audioManifest: AudioManifest | null,
  videoSettings: VideoSettingsConfig
): TimelineScene[] {
  const defaultAnim: AnimationPresetId = script.default_animation || 'auto';
  const defaultTransition: TransitionPresetId = script.transition || 'cut';
  const transitionDuration = clamp(Number(videoSettings.transitionDuration ?? 0.24), 0.1, 0.5);
  const endPad = clamp(Number(videoSettings.endPadSeconds ?? 0.2), 0, 1.5);

  const base = script.scenes.map((sc, idx) => {
    const m = audioManifest?.scenes?.find((s) => s.scene_number === sc.scene_number);
    const media = summary.images.find((i) => i.scene_number === sc.scene_number);
    const isVideo = media?.mediaType === 'video';
    const explicit = sc.animation && sc.animation !== 'auto' ? sc.animation : null;
    return {
      sc,
      idx,
      m,
      media,
      isVideo,
      animation: (explicit || (isVideo ? 'static' : defaultAnim)) as AnimationPresetId,
      motionEnabled: isVideo ? Boolean(explicit) : true,
      transition: (sc.transition || defaultTransition) as TransitionPresetId,
    };
  });

  const anyXfade = base.some((b, i) => i > 0 && isXfade(b.transition));
  let cursor = 0;
  return base.map((b, i) => {
    const duration = b.m?.duration ?? 5;
    const startTime = b.m ? b.m.startTime : cursor;
    const endTime = b.m ? b.m.endTime : cursor + duration;
    cursor = endTime;
    const next = base[i + 1];
    const overlap = next && anyXfade ? (isXfade(next.transition) ? transitionDuration : 0.03) : 0;
    const tail = i === base.length - 1 ? endPad : 0;
    return {
      scene_number: b.sc.scene_number,
      index: i,
      startTime,
      endTime,
      duration,
      source: b.m?.source || 'tts',
      audioFile: b.m ? b.m.audioFile : null,
      media: b.media,
      scene: b.sc,
      edit: resolveSceneEdit(b.sc.edit),
      isVideo: b.isVideo,
      animation: b.animation,
      motionEnabled: b.motionEnabled,
      transition: i === 0 ? 'cut' : b.transition,
      overlap,
      motionDuration: duration + overlap + tail,
    };
  });
}

export function findSceneAt(scenes: TimelineScene[], t: number): TimelineScene | undefined {
  return scenes.find((s) => t >= s.startTime && t < s.endTime) || scenes[scenes.length - 1];
}

// ---------------------------------------------------------------------------
// Captions
// ---------------------------------------------------------------------------
export function buildInitialCaptionClips(
  audioManifest: AudioManifest | null,
  captionStyle: CaptionStyleConfig
): CaptionClip[] {
  if (Array.isArray(audioManifest?.caption_clips) && audioManifest.caption_clips.length > 0) {
    return audioManifest.caption_clips;
  }
  const allWords = (audioManifest?.scenes || []).flatMap((s) => s.words || []);
  const phrases = groupWordsIntoPhrases(allWords, captionStyle.maxWordsPerLine);
  return phrases.map((p, idx) => ({
    id: `cap_t1_${idx + 1}`,
    track: 0 as const,
    text: p.words.map((w) => w.word).join(' '),
    start: Number(p.start.toFixed(3)),
    end: Number(Math.max(p.start + 0.15, p.end).toFixed(3)),
    words: p.words,
  }));
}

export function newId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Retimes clip words proportionally after a move / trim so karaoke stays in sync. */
export function retimeClipWords(clip: CaptionClip, start: number, end: number): CaptionClip {
  let words = clip.words;
  if (Array.isArray(clip.words) && clip.words.length > 0) {
    const oldSpan = Math.max(0.1, clip.end - clip.start);
    const ratio = Math.max(0.1, end - start) / oldSpan;
    words = clip.words.map((w) => ({
      word: w.word,
      start: round3(start + (w.start - clip.start) * ratio),
      end: round3(start + (w.end - clip.start) * ratio),
    }));
  }
  return { ...clip, start: round3(start), end: round3(end), words };
}

/** Rebuilds even word timings after the caption text is edited. */
export function rebuildWordsForText(clip: CaptionClip, text: string): CaptionClip {
  if (!Array.isArray(clip.words)) return { ...clip, text };
  const wordsArr = text.trim().split(/\s+/).filter(Boolean);
  const span = Math.max(0.2, clip.end - clip.start);
  const step = wordsArr.length > 0 ? span / wordsArr.length : span;
  return {
    ...clip,
    text,
    words: wordsArr.map((w, i) => ({
      word: w,
      start: round3(clip.start + i * step),
      end: round3(clip.start + (i + 1) * step),
    })),
  };
}

export function splitCaptionClip(clip: CaptionClip, t: number): [CaptionClip, CaptionClip] | null {
  if (t <= clip.start + 0.1 || t >= clip.end - 0.1) return null;
  const idA = newId('cap');
  const idB = newId('cap');
  if (Array.isArray(clip.words) && clip.words.length > 1) {
    const a = clip.words.filter((w) => w.start < t);
    const b = clip.words.filter((w) => w.start >= t);
    if (a.length > 0 && b.length > 0) {
      return [
        { ...clip, id: idA, end: round3(t), words: a, text: a.map((w) => w.word).join(' ') },
        { ...clip, id: idB, start: round3(t), words: b, text: b.map((w) => w.word).join(' ') },
      ];
    }
  }
  const { words: _w, ...rest } = clip;
  void _w;
  return [
    { ...rest, id: idA, end: round3(t) },
    { ...rest, id: idB, start: round3(t) },
  ];
}

export const PREVIEW_ANIM_CLASS = (id: string) => `anim-preview-${id}`;
