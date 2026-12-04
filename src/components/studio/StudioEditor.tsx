'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TimelineState } from '@xzdarcy/react-timeline-editor';
import {
  ArrowLeft,
  ChevronDown,
  Download,
  Grid3x3,
  Keyboard,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  Save,
  ShieldCheck,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
  Check,
} from 'lucide-react';
import { DEFAULT_CUSTOM_MOTION } from '@/../lib/motion.mjs';
import { SAFE_ZONES, TEXT_TEMPLATES } from '@/../lib/constants.mjs';
import type {
  AudioManifest,
  CaptionClip,
  CaptionClipStyle,
  CaptionStyleConfig,
  CustomAudioClip,
  ProjectScript,
  ProjectSummary,
  SceneEditConfig,
  SceneItem,
  TransitionPresetId,
  AnimationPresetId,
  VideoSettingsConfig,
} from '@/../lib/index';
import AssetPanel, { type AssetTab } from './AssetPanel';
import Inspector, { type SceneTab } from './Inspector';
import PreviewCanvas, { type SafeZoneMode } from './PreviewCanvas';
import ShortcutsOverlay from './ShortcutsOverlay';
import TimelinePanel, { applyTimelineRows, type Selection, type TrackState } from './TimelinePanel';
import { useHistory, usePersistentState, useVideoPosters } from './hooks';
import { cx, IconButton } from './ui';
import {
  buildInitialCaptionClips,
  buildTimelineScenes,
  clamp,
  createTimeStore,
  findSceneAt,
  formatClock,
  mediaUrl,
  newId,
  rebuildWordsForText,
  retimeClipWords,
  round3,
  splitCaptionClip,
  useTime,
  useTimeSelector,
  type TimeStore,
} from './utils';

type TimelineRows = Parameters<React.ComponentProps<typeof TimelinePanel>['onRowsChange']>[0];

export interface StudioEditorProps {
  summary: ProjectSummary;
  script: ProjectScript;
  audioManifest: AudioManifest | null;
  captionStyle: CaptionStyleConfig;
  videoSettings: VideoSettingsConfig;
  mediaBust: number;
  scriptDirty: boolean;
  onExitStudio: () => void;
  onChangeScript: (next: ProjectScript) => void;
  /** Persists script + captions + custom audio. Resolves with the refreshed manifest (or null on failure). */
  onSaveStudio: (opts: {
    captionStyle: CaptionStyleConfig;
    captionClips: CaptionClip[];
    customAudioClips: CustomAudioClip[];
  }) => Promise<AudioManifest | null>;
  onUploadCustomAudio?: (file: File, startSec?: number) => Promise<CustomAudioClip | null>;
  onReplaceMedia?: (sceneNumber: number, file: File) => void | Promise<void>;
  replacingScene?: number | null;
  onRenderVideo: () => Promise<void>;
  saving: boolean;
  rendering: boolean;
}

interface Snapshot {
  captions: CaptionClip[];
  audio: CustomAudioClip[];
  script: ProjectScript;
}

const SAFE_ORDER: SafeZoneMode[] = ['off', 'shorts', 'tiktok', 'reels'];

function isTypingTarget(el: EventTarget | null) {
  const node = el as HTMLElement | null;
  if (!node) return false;
  const tag = node.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (node as HTMLInputElement).type;
    return !['range', 'checkbox', 'radio', 'button', 'color'].includes(type);
  }
  return node.isContentEditable;
}

export default function StudioEditor(props: StudioEditorProps) {
  const {
    summary,
    script,
    audioManifest,
    captionStyle,
    videoSettings,
    mediaBust,
    scriptDirty,
    onExitStudio,
    onChangeScript,
    onSaveStudio,
    onUploadCustomAudio,
    onReplaceMedia,
    replacingScene = null,
    onRenderVideo,
    saving,
    rendering,
  } = props;
  const projectName = summary.name;

  /* ------------------------------------------------------------ core state */
  const store = useMemo<TimeStore>(() => createTimeStore(0), []);
  const [captionClips, setCaptionClips] = useState<CaptionClip[]>(() => buildInitialCaptionClips(audioManifest, captionStyle));
  const [customAudioClips, setCustomAudioClips] = useState<CustomAudioClip[]>(() => audioManifest?.custom_audio_clips || []);
  const [localDirty, setLocalDirty] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const [sceneTab, setSceneTab] = useState<SceneTab>('animation');
  const [assetTab, setAssetTab] = usePersistentState<AssetTab>('stickshorts.studio.assetTab', 'motion');
  const [assetCollapsed, setAssetCollapsed] = usePersistentState('stickshorts.studio.assetCollapsed', false);
  const [timelineHeight, setTimelineHeight] = usePersistentState('stickshorts.studio.timelineHeight', 300);
  const [scaleWidth, setScaleWidth] = usePersistentState('stickshorts.studio.scaleWidth', 90);
  const [snap, setSnap] = usePersistentState('stickshorts.studio.snap', true);
  const [safeZone, setSafeZone] = usePersistentState<SafeZoneMode>('stickshorts.studio.safeZone', 'off');
  const [showGrid, setShowGrid] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [safeMenu, setSafeMenu] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [tracks, setTracks] = useState<TrackState>({
    show0: true,
    show1: true,
    muteVoice: false,
    muteA2: false,
    lock0: false,
    lock1: false,
    lockA2: false,
  });

  const timelineRef = useRef<TimelineState | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const voiceRef = useRef<HTMLAudioElement | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const customAudioRefs = useRef(new Map<string, HTMLAudioElement>());
  const loadedVoiceScene = useRef<number | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);

  /* ------------------------------------------------------------ derived */
  const scenes = useMemo(
    () => buildTimelineScenes(script, summary, audioManifest, videoSettings),
    [script, summary, audioManifest, videoSettings]
  );
  const endPad = clamp(Number(videoSettings.endPadSeconds ?? 0.2), 0, 1.5);
  const totalDuration = useMemo(() => {
    const last = scenes[scenes.length - 1];
    return Math.max(0.5, (last?.endTime ?? 0) + endPad);
  }, [scenes, endPad]);
  const fps = Number(videoSettings.fps) || 30;

  const videoUrls = useMemo(
    () =>
      scenes
        .filter((s) => s.isVideo && s.media?.exists && s.media.filename)
        .map((s) => mediaUrl(projectName, 'images', s.media!.filename!, mediaBust)),
    [scenes, projectName, mediaBust]
  );
  const posters = useVideoPosters(videoUrls);

  const activeSceneNumber = useTimeSelector(store, (t) => findSceneAt(scenes, t)?.scene_number ?? null);
  const selectedScene = selection?.kind === 'scene' ? scenes.find((s) => s.scene_number === selection.id) || null : null;
  const targetScene = selectedScene || scenes.find((s) => s.scene_number === activeSceneNumber) || null;

  /* ------------------------------------------------------------ refs to latest values (stable callbacks) */
  const latest = useRef({ captionClips, customAudioClips, script, scenes, totalDuration, selection, captionStyle, videoSettings });
  latest.current = { captionClips, customAudioClips, script, scenes, totalDuration, selection, captionStyle, videoSettings };

  /* ------------------------------------------------------------ history */
  const capture = useCallback(
    (): Snapshot => ({ captions: latest.current.captionClips, audio: latest.current.customAudioClips, script: latest.current.script }),
    []
  );
  const restore = useCallback(
    (snap: Snapshot) => {
      setCaptionClips(snap.captions);
      setCustomAudioClips(snap.audio);
      if (snap.script !== latest.current.script) onChangeScript(snap.script);
      setLocalDirty(true);
    },
    [onChangeScript]
  );
  const history = useHistory<Snapshot>(capture, restore);
  const { record } = history;

  /* ------------------------------------------------------------ script mutations */
  const commitScript = useCallback(
    (next: ProjectScript, coalesce = 600) => {
      record(coalesce);
      onChangeScript(next);
    },
    [record, onChangeScript]
  );

  const updateScenes = useCallback(
    (fn: (s: SceneItem) => SceneItem, coalesce = 600) => {
      const cur = latest.current.script;
      commitScript({ ...cur, scenes: cur.scenes.map(fn) }, coalesce);
    },
    [commitScript]
  );

  const onSceneEdit = useCallback(
    (sceneNumber: number, patch: Partial<SceneEditConfig>) =>
      updateScenes((s) => (s.scene_number === sceneNumber ? { ...s, edit: { ...(s.edit || {}), ...patch } } : s)),
    [updateScenes]
  );

  const onSceneField = useCallback(
    (sceneNumber: number, patch: Partial<SceneItem>) =>
      updateScenes((s) => {
        if (s.scene_number !== sceneNumber) return s;
        const next = { ...s, ...patch };
        (Object.keys(patch) as Array<keyof SceneItem>).forEach((k) => {
          if (patch[k] === undefined) delete next[k];
        });
        return next;
      }, 0),
    [updateScenes]
  );

  const onApplyToAll = useCallback(
    (sceneNumber: number, what: 'animation' | 'grade' | 'canvas' | 'transition') => {
      const cur = latest.current.script;
      const src = cur.scenes.find((s) => s.scene_number === sceneNumber);
      if (!src) return;
      const e = src.edit || {};
      if (what === 'transition') {
        commitScript(
          {
            ...cur,
            transition: (src.transition || cur.transition || 'cut') as TransitionPresetId,
            scenes: cur.scenes.map((s) => {
              const { transition: _t, ...rest } = s;
              void _t;
              return rest as SceneItem;
            }),
          },
          0
        );
        return;
      }
      const srcIsVideo = latest.current.scenes.find((s) => s.scene_number === sceneNumber)?.isVideo;
      const pick: Array<keyof SceneEditConfig> =
        what === 'animation'
          ? ['motion_intensity', 'motion_easing', 'motion_custom']
          : what === 'grade'
          ? ['filter', 'filter_intensity', 'brightness', 'contrast', 'saturation', 'warmth']
          : ['fit', 'scale', 'offset_x', 'offset_y', 'rotate', 'flip_h', 'flip_v'];
      commitScript(
        {
          ...cur,
          scenes: cur.scenes.map((s) => {
            if (s.scene_number === sceneNumber) return s;
            const isVideo = latest.current.scenes.find((x) => x.scene_number === s.scene_number)?.isVideo;
            if (what === 'animation' && isVideo !== srcIsVideo) return s;
            const edit: SceneEditConfig = { ...(s.edit || {}) };
            pick.forEach((k) => {
              (edit as Record<string, unknown>)[k] = (e as Record<string, unknown>)[k];
            });
            return { ...s, edit, ...(what === 'animation' ? { animation: src.animation } : {}) };
          }),
        },
        0
      );
    },
    [commitScript]
  );

  const onScript = useCallback(
    (patch: Partial<ProjectScript>) => commitScript({ ...latest.current.script, ...patch }, 0),
    [commitScript]
  );

  const onVideoSettings = useCallback(
    (patch: Partial<VideoSettingsConfig>) => {
      const cur = latest.current.script;
      commitScript({ ...cur, video_settings: { ...latest.current.videoSettings, ...patch } });
    },
    [commitScript]
  );

  const onGlobalCaptionStyle = useCallback(
    (next: CaptionStyleConfig) => commitScript({ ...latest.current.script, caption_style: next }),
    [commitScript]
  );

  /* ------------------------------------------------------------ asset panel actions */
  const selectScene = useCallback(
    (sceneNumber: number, seek = true) => {
      setSelection({ kind: 'scene', id: sceneNumber });
      const sc = latest.current.scenes.find((s) => s.scene_number === sceneNumber);
      if (sc && seek) seekRef.current(sc.startTime + 0.001);
    },
    []
  );

  const onApplyMotion = useCallback(
    (preset: string, all: boolean) => {
      const target = targetRef.current;
      if (!target) return;
      const cur = latest.current.script;
      const anim = preset === 'auto' ? undefined : (preset as AnimationPresetId);
      commitScript(
        {
          ...cur,
          scenes: cur.scenes.map((s) => {
            const sc = latest.current.scenes.find((x) => x.scene_number === s.scene_number);
            const hit = all ? sc?.isVideo === target.isVideo : s.scene_number === target.scene_number;
            if (!hit) return s;
            const next: SceneItem = { ...s };
            if (anim) next.animation = anim;
            else delete next.animation;
            if (preset === 'custom' && !s.edit?.motion_custom) next.edit = { ...(s.edit || {}), motion_custom: DEFAULT_CUSTOM_MOTION };
            return next;
          }),
        },
        0
      );
      setSelection({ kind: 'scene', id: target.scene_number });
      setSceneTab('animation');
    },
    [commitScript]
  );

  const onApplyFilter = useCallback(
    (filter: string, all: boolean) => {
      const target = targetRef.current;
      if (!target) return;
      updateScenes(
        (s) =>
          all || s.scene_number === target.scene_number
            ? { ...s, edit: { ...(s.edit || {}), filter: filter as SceneEditConfig['filter'], filter_intensity: s.edit?.filter_intensity ?? 1 } }
            : s,
        0
      );
      setSelection({ kind: 'scene', id: target.scene_number });
      setSceneTab('adjust');
    },
    [updateScenes]
  );

  const onApplyTransition = useCallback(
    (transition: string, all: boolean) => {
      const target = targetRef.current;
      if (!target) return;
      const cur = latest.current.script;
      if (all) {
        commitScript(
          {
            ...cur,
            transition: transition as TransitionPresetId,
            scenes: cur.scenes.map((s) => {
              const { transition: _t, ...rest } = s;
              void _t;
              return rest as SceneItem;
            }),
          },
          0
        );
      } else {
        onSceneField(target.scene_number, { transition: transition === 'inherit' ? undefined : (transition as TransitionPresetId) });
      }
      seekRef.current(Math.max(0, target.startTime - 0.5));
    },
    [commitScript, onSceneField]
  );

  /* ------------------------------------------------------------ caption + audio mutations */
  const mutateCaptions = useCallback(
    (fn: (clips: CaptionClip[]) => CaptionClip[], coalesce = 600) => {
      record(coalesce);
      setCaptionClips(fn);
      setLocalDirty(true);
    },
    [record]
  );
  const mutateAudio = useCallback(
    (fn: (clips: CustomAudioClip[]) => CustomAudioClip[], coalesce = 600) => {
      record(coalesce);
      setCustomAudioClips(fn);
      setLocalDirty(true);
    },
    [record]
  );

  const onCaptionChange = useCallback(
    (id: string, patch: Partial<CaptionClip>) =>
      mutateCaptions((clips) =>
        clips.map((c) => {
          if (c.id !== id) return c;
          const timing = patch.start !== undefined || patch.end !== undefined;
          const base = timing ? retimeClipWords(c, patch.start ?? c.start, patch.end ?? c.end) : c;
          const { start: _s, end: _e, ...rest } = patch;
          void _s;
          void _e;
          const next = { ...base, ...rest };
          if ('style' in patch && patch.style === undefined) delete next.style;
          return next;
        })
      ),
    [mutateCaptions]
  );

  const onCaptionText = useCallback(
    (id: string, text: string) => mutateCaptions((clips) => clips.map((c) => (c.id === id ? rebuildWordsForText(c, text) : c)), 1200),
    [mutateCaptions]
  );

  const onCaptionStyleAll = useCallback(
    (id: string) =>
      mutateCaptions((clips) => {
        const src = clips.find((c) => c.id === id);
        if (!src) return clips;
        return clips.map((c) => (c.track === src.track ? { ...c, style: src.style ? { ...src.style } : undefined } : c));
      }, 0),
    [mutateCaptions]
  );

  const onCaptionMove = useCallback((id: string, x: number, y: number) => {
    setCaptionClips((clips) => clips.map((c) => (c.id === id ? { ...c, customX: x, customY: y } : c)));
    setLocalDirty(true);
  }, []);

  const onAudioChange = useCallback(
    (id: string, patch: Partial<CustomAudioClip>) => mutateAudio((clips) => clips.map((c) => (c.id === id ? { ...c, ...patch } : c))),
    [mutateAudio]
  );

  const addText = useCallback(
    (track: 0 | 1, tpl?: (typeof TEXT_TEMPLATES)[number]) => {
      const t = store.get();
      const dur = tpl?.duration ?? (track === 1 ? 2.5 : 1.6);
      // Drop new text in the first free slot at/after the playhead on that track.
      let s0 = clamp(t, 0, Math.max(0, latest.current.totalDuration - 0.3));
      const sameTrack = latest.current.captionClips.filter((c) => c.track === track).sort((a, b) => a.start - b.start);
      for (const c of sameTrack) if (s0 >= c.start - 0.05 && s0 < c.end) s0 = c.end;
      if (s0 > latest.current.totalDuration - 0.3) s0 = clamp(t, 0, Math.max(0, latest.current.totalDuration - 0.3));
      const start = round3(s0);
      const end = round3(Math.min(latest.current.totalDuration, start + dur));
      const clip: CaptionClip = {
        id: newId(track === 1 ? 'title' : 'cap'),
        track,
        text: tpl?.text || (track === 1 ? 'YOUR TITLE' : 'New caption'),
        start,
        end: Math.max(start + 0.3, end),
        ...(tpl ? { customX: tpl.customX, customY: tpl.customY, style: { ...(tpl.style as CaptionClipStyle) } } : track === 1 ? { customX: 50, customY: 20 } : {}),
      };
      mutateCaptions((clips) => [...clips, clip], 0);
      setSelection({ kind: 'caption', id: clip.id });
      if (Math.abs(start - t) > 0.01) seekRef.current(start + 0.01);
      setTracks((tr) => ({ ...tr, [track === 1 ? 'show1' : 'show0']: true }));
    },
    [mutateCaptions, store]
  );

  const uploadAudio = useCallback(
    async (file: File) => {
      if (!onUploadCustomAudio) return;
      setUploadingAudio(true);
      try {
        const clip = await onUploadCustomAudio(file, Number(store.get().toFixed(2)));
        if (clip) {
          mutateAudio((clips) => [...clips.filter((c) => c.id !== clip.id), clip], 0);
          setSelection({ kind: 'audio', id: clip.id });
        }
      } finally {
        setUploadingAudio(false);
      }
    },
    [onUploadCustomAudio, mutateAudio, store]
  );

  const onRowsChange = useCallback((rows: TimelineRows) => {
    const res = applyTimelineRows(rows, latest.current.captionClips, latest.current.customAudioClips);
    if (!res.changed) return;
    setCaptionClips(res.captions);
    setCustomAudioClips(res.audio);
    setLocalDirty(true);
  }, []);

  /* ------------------------------------------------------------ split / delete / duplicate */
  const t = useTimeSelector(store, (x) => Math.round(x * 20) / 20);
  const selCaption = selection?.kind === 'caption' ? captionClips.find((c) => c.id === selection.id) : null;
  const selAudio = selection?.kind === 'audio' ? customAudioClips.find((c) => c.id === selection.id) : null;
  const splitCandidate =
    selCaption ||
    selAudio ||
    (selection === null ? captionClips.find((c) => c.track === 0 && t > c.start + 0.1 && t < c.end - 0.1) : null);
  const canSplit = Boolean(splitCandidate && t > splitCandidate.start + 0.1 && t < splitCandidate.end - 0.1);
  const canDelete = Boolean(selCaption || selAudio);

  const doSplit = useCallback(() => {
    const now = store.get();
    const sel = latest.current.selection;
    if (sel?.kind === 'audio') {
      const ca = latest.current.customAudioClips.find((c) => c.id === sel.id);
      if (!ca || now <= ca.start + 0.1 || now >= ca.end - 0.1) return;
      const b: CustomAudioClip = { ...ca, id: newId('ca'), start: round3(now), offset: round3((ca.offset || 0) + (now - ca.start)), fadeIn: 0 };
      mutateAudio((clips) => clips.flatMap((c) => (c.id === ca.id ? [{ ...c, end: round3(now), fadeOut: 0 }, b] : [c])), 0);
      setSelection({ kind: 'audio', id: b.id });
      return;
    }
    const clip =
      sel?.kind === 'caption'
        ? latest.current.captionClips.find((c) => c.id === sel.id)
        : latest.current.captionClips.find((c) => c.track === 0 && now > c.start + 0.1 && now < c.end - 0.1);
    if (!clip) return;
    const parts = splitCaptionClip(clip, now);
    if (!parts) return;
    mutateCaptions((clips) => clips.flatMap((c) => (c.id === clip.id ? parts : [c])), 0);
    setSelection({ kind: 'caption', id: parts[1].id });
  }, [mutateAudio, mutateCaptions, store]);

  const doDelete = useCallback(() => {
    const sel = latest.current.selection;
    if (sel?.kind === 'caption') {
      mutateCaptions((clips) => clips.filter((c) => c.id !== sel.id), 0);
      setSelection(null);
    } else if (sel?.kind === 'audio') {
      mutateAudio((clips) => clips.filter((c) => c.id !== sel.id), 0);
      setSelection(null);
    }
  }, [mutateAudio, mutateCaptions]);

  const doDuplicate = useCallback(() => {
    const sel = latest.current.selection;
    if (sel?.kind === 'caption') {
      const c = latest.current.captionClips.find((x) => x.id === sel.id);
      if (!c) return;
      const len = c.end - c.start;
      const copy = retimeClipWords({ ...c, id: newId('cap') }, c.end, c.end + len);
      mutateCaptions((clips) => [...clips, copy], 0);
      setSelection({ kind: 'caption', id: copy.id });
    } else if (sel?.kind === 'audio') {
      const a = latest.current.customAudioClips.find((x) => x.id === sel.id);
      if (!a) return;
      const len = a.end - a.start;
      const copy = { ...a, id: newId('ca'), start: round3(a.end), end: round3(a.end + len) };
      mutateAudio((clips) => [...clips, copy], 0);
      setSelection({ kind: 'audio', id: copy.id });
    }
  }, [mutateAudio, mutateCaptions]);

  /* ------------------------------------------------------------ media sync */
  const syncMedia = (time: number, isPlaying: boolean) => {
    const sc = findSceneAt(scenes, time);
    const local = sc ? Math.max(0, time - sc.startTime) : 0;

    // Voiceover (one file per scene)
    const voice = voiceRef.current;
    if (voice) {
      const voiceOn = sc && sc.audioFile && !muted && !tracks.muteVoice && time < (sc?.endTime ?? 0);
      if (voiceOn && sc) {
        if (loadedVoiceScene.current !== sc.scene_number) {
          loadedVoiceScene.current = sc.scene_number;
          voice.src = mediaUrl(projectName, 'audio', sc.audioFile!, mediaBust);
          voice.currentTime = local;
        } else if (Math.abs(voice.currentTime - local) > (isPlaying ? 0.25 : 0.02)) {
          voice.currentTime = local;
        }
        if (isPlaying) {
          if (voice.paused && local < (voice.duration || Infinity)) voice.play().catch(() => {});
        } else voice.pause();
      } else voice.pause();
    }

    // Scene video
    const vid = videoRef.current;
    if (vid && sc?.isVideo) {
      const e = sc.edit;
      const srcDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : null;
      const trimEnd = e.trim_end ?? srcDur ?? Infinity;
      const span = Math.max(0.05, (Number.isFinite(trimEnd) ? trimEnd : 1e6) - e.trim_start);
      const target = e.trim_start + ((local * e.speed) % span);
      if (Math.abs(vid.currentTime - target) > (isPlaying ? 0.3 : 0.03)) {
        try {
          vid.currentTime = target;
        } catch {
          // not ready yet
        }
      }
      const mode = sc.scene.video_audio || 'narrator';
      vid.playbackRate = clamp(e.speed, 0.25, 4);
      vid.muted = muted || mode === 'narrator';
      vid.volume = clamp(sc.scene.video_audio_volume ?? (mode === 'mix' ? 0.35 : 1), 0, 1);
      if (isPlaying) {
        if (vid.paused) vid.play().catch(() => {});
      } else if (!vid.paused) vid.pause();
    }

    // Background music (+ preview ducking)
    const bgm = bgmRef.current;
    if (bgm && summary.hasBgm) {
      const ducked = videoSettings.bgmDucking && sc?.audioFile && !tracks.muteVoice;
      bgm.volume = muted ? 0 : clamp((videoSettings.bgmVolume ?? 0.14) * (ducked ? 0.4 : 1), 0, 1);
      if (isPlaying) {
        const dur = bgm.duration || 60;
        if (Math.abs(bgm.currentTime - (time % dur)) > 0.4) bgm.currentTime = time % dur;
        if (bgm.paused) bgm.play().catch(() => {});
      } else bgm.pause();
    }

    // Music & SFX clips
    for (const ca of customAudioClips) {
      const el = customAudioRefs.current.get(ca.id);
      if (!el) continue;
      const inRange = time >= ca.start && time < ca.end;
      if (inRange && !muted && !tracks.muteA2 && ca.volume > 0) {
        const pos = (ca.offset || 0) + (time - ca.start);
        if (Math.abs(el.currentTime - pos) > (isPlaying ? 0.25 : 0.05)) el.currentTime = pos;
        let gain = ca.volume;
        if (ca.fadeIn && time - ca.start < ca.fadeIn) gain *= (time - ca.start) / ca.fadeIn;
        if (ca.fadeOut && ca.end - time < ca.fadeOut) gain *= (ca.end - time) / ca.fadeOut;
        el.volume = clamp(gain, 0, 1);
        if (isPlaying) {
          if (el.paused) el.play().catch(() => {});
        } else el.pause();
      } else el.pause();
    }
  };
  const syncRef = useRef(syncMedia);
  syncRef.current = syncMedia;
  const playingRef = useRef(playing);
  playingRef.current = playing;

  const seek = useCallback(
    (time: number) => {
      const tt = clamp(time, 0, latest.current.totalDuration);
      store.set(tt);
      timelineRef.current?.setTime(tt);
      syncRef.current(tt, playingRef.current);
    },
    [store]
  );
  const seekRef = useRef(seek);
  seekRef.current = seek;
  const targetRef = useRef(targetScene);
  targetRef.current = targetScene;

  // Keep paused media frames in sync after edits (trim, speed, scene swaps).
  useEffect(() => {
    if (!playing) {
      const id = window.setTimeout(() => syncRef.current(store.get(), false), 60);
      return () => window.clearTimeout(id);
    }
  }, [scenes, playing, store, activeSceneNumber]);

  // Playback clock
  useEffect(() => {
    if (!playing) {
      voiceRef.current?.pause();
      bgmRef.current?.pause();
      videoRef.current?.pause();
      customAudioRefs.current.forEach((el) => el.pause());
      return;
    }
    if (store.get() >= latest.current.totalDuration - 0.05) seek(0);
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let next = store.get() + dt;
      if (next >= latest.current.totalDuration) {
        next = latest.current.totalDuration;
        store.set(next);
        timelineRef.current?.setTime(next);
        setPlaying(false);
        return;
      }
      store.set(next);
      timelineRef.current?.setTime(next);
      syncRef.current(next, true);
      raf = requestAnimationFrame(tick);
    };
    syncRef.current(store.get(), true);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, seek, store]);

  /* ------------------------------------------------------------ save / export / exit */
  const unsaved = localDirty || scriptDirty;

  const save = useCallback(async () => {
    const manifest = await onSaveStudio({
      captionStyle: latest.current.captionStyle,
      captionClips: latest.current.captionClips,
      customAudioClips: latest.current.customAudioClips,
    });
    if (manifest) {
      // The server may re-time scenes (trim / speed on clip-audio scenes) → adopt its timings.
      if (Array.isArray(manifest.caption_clips) && manifest.caption_clips.length > 0) setCaptionClips(manifest.caption_clips);
      if (Array.isArray(manifest.custom_audio_clips)) setCustomAudioClips(manifest.custom_audio_clips);
      setLocalDirty(false);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 1800);
    }
    return manifest;
  }, [onSaveStudio]);

  const exportVideo = useCallback(async () => {
    setPlaying(false);
    if (localDirty || scriptDirty) {
      const ok = await save();
      if (!ok) return;
    }
    await onRenderVideo();
  }, [localDirty, scriptDirty, save, onRenderVideo]);

  const exit = useCallback(() => {
    if (localDirty && !window.confirm('You have unsaved timeline changes (captions / audio). Leave the editor anyway?')) return;
    setPlaying(false);
    onExitStudio();
  }, [localDirty, onExitStudio]);

  /* ------------------------------------------------------------ fullscreen */
  const toggleFullscreen = useCallback(() => {
    const el = viewerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  }, []);
  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  /* ------------------------------------------------------------ keyboard */
  const stepScene = useCallback(
    (dir: 1 | -1) => {
      const now = store.get();
      const list = latest.current.scenes;
      if (list.length === 0) return;
      const hit = list.findIndex((s) => now >= s.startTime && now < s.endTime);
      const idx = hit === -1 ? (now <= 0 ? 0 : list.length - 1) : hit;
      let target = list[idx];
      if (dir === -1) target = now - list[idx].startTime > 0.25 ? list[idx] : list[Math.max(0, idx - 1)];
      else target = list[Math.min(list.length - 1, idx + 1)];
      if (!target) return;
      seek(target.startTime + 0.001);
      if (latest.current.selection?.kind === 'scene') setSelection({ kind: 'scene', id: target.scene_number });
    },
    [seek, store]
  );

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) {
      if (e.key === 'Escape') (e.target as HTMLElement).blur();
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key;
    if (mod && k.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) history.redo();
      else history.undo();
      return;
    }
    if (mod && k.toLowerCase() === 'y') {
      e.preventDefault();
      history.redo();
      return;
    }
    if (mod && k.toLowerCase() === 's') {
      e.preventDefault();
      if (!saving) void save();
      return;
    }
    if (mod && k.toLowerCase() === 'd') {
      e.preventDefault();
      doDuplicate();
      return;
    }
    if (mod) return;
    const frame = 1 / fps;
    switch (k) {
      case ' ':
        e.preventDefault();
        setPlaying((p) => !p);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        seek(store.get() - (e.shiftKey ? 1 : frame));
        break;
      case 'ArrowRight':
        e.preventDefault();
        seek(store.get() + (e.shiftKey ? 1 : frame));
        break;
      case 'ArrowUp':
        e.preventDefault();
        stepScene(-1);
        break;
      case 'ArrowDown':
        e.preventDefault();
        stepScene(1);
        break;
      case 'Home':
        e.preventDefault();
        seek(0);
        break;
      case 'End':
        e.preventDefault();
        seek(latest.current.totalDuration);
        break;
      case 's':
      case 'S':
        doSplit();
        break;
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        doDelete();
        break;
      case 't':
      case 'T':
        addText(1);
        break;
      case 'm':
      case 'M':
        setMuted((m) => !m);
        break;
      case 'g':
      case 'G':
        setShowGrid((g) => !g);
        break;
      case 'z':
      case 'Z':
        setSafeZone((z) => SAFE_ORDER[(SAFE_ORDER.indexOf(z) + 1) % SAFE_ORDER.length]);
        break;
      case 'f':
      case 'F':
        toggleFullscreen();
        break;
      case '+':
      case '=':
        setScaleWidth((w) => clamp(w * 1.25, 20, 400));
        break;
      case '-':
      case '_':
        setScaleWidth((w) => clamp(w / 1.25, 20, 400));
        break;
      case '?':
        setShowShortcuts((s) => !s);
        break;
      case 'Escape':
        if (showShortcuts) setShowShortcuts(false);
        else if (safeMenu) setSafeMenu(false);
        else setSelection(null);
        break;
      default:
        break;
    }
  };
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  // Warn before closing the tab with unsaved timeline edits.
  useEffect(() => {
    if (!localDirty) return;
    const fn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [localDirty]);

  /* ------------------------------------------------------------ timeline resize */
  const resizeDrag = useRef<{ y: number; h: number } | null>(null);
  const onResizeDown = (e: React.PointerEvent) => {
    resizeDrag.current = { y: e.clientY, h: timelineHeight };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onResizeMove = (e: React.PointerEvent) => {
    if (!resizeDrag.current) return;
    const max = Math.max(220, window.innerHeight - 320);
    setTimelineHeight(clamp(resizeDrag.current.h - (e.clientY - resizeDrag.current.y), 180, max));
  };
  const onResizeUp = () => {
    resizeDrag.current = null;
  };

  /* ------------------------------------------------------------ readiness */
  const readiness = useMemo(() => {
    const checks = [
      videoSettings.resolution !== '1080x1350',
      totalDuration <= 60,
      summary.sceneCount > 0 && summary.readyImagesCount === summary.sceneCount,
      summary.hasAudio,
      videoSettings.burnCaptions,
    ];
    return { passed: checks.filter(Boolean).length, total: checks.length };
  }, [videoSettings, totalDuration, summary]);

  const onTracks = useCallback((patch: Partial<TrackState>) => setTracks((tr) => ({ ...tr, ...patch })), []);
  const getTime = useCallback(() => store.get(), [store]);

  /* ------------------------------------------------------------ render */
  return (
    <div className="st-root fixed inset-0 z-40 flex flex-col overflow-hidden bg-[var(--st-bg)] text-[var(--st-text)]">
      {/* hidden media elements */}
      <audio ref={voiceRef} preload="auto" className="hidden" />
      {summary.hasBgm && (
        <audio ref={bgmRef} loop preload="auto" src={mediaUrl(projectName, 'audio', 'bgm.mp3', mediaBust)} className="hidden" />
      )}
      {customAudioClips.map((ca) => (
        <audio
          key={ca.id}
          preload="auto"
          src={mediaUrl(projectName, 'audio', ca.filename, mediaBust)}
          ref={(el) => {
            if (el) customAudioRefs.current.set(ca.id, el);
            else customAudioRefs.current.delete(ca.id);
          }}
          className="hidden"
        />
      ))}

      {/* ---------------- top bar ---------------- */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--st-border)] bg-[var(--st-panel)] px-3">
        <button
          type="button"
          onClick={exit}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[var(--st-muted)] transition hover:bg-white/[0.06] hover:text-[var(--st-text)] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="h-6 w-px bg-white/10" />
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#ffd76a] to-[#f59e0b] text-[13px] font-black text-[#1a1305] shadow-[0_4px_14px_-4px_rgba(245,197,66,0.6)]">
            S
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight">{script.title || summary.title || projectName}</p>
            <p className="flex items-center gap-1.5 text-[10.5px] text-[var(--st-faint)]">
              {saving ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> Saving…
                </>
              ) : savedFlash ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" /> Saved
                </>
              ) : unsaved ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--st-accent)]" /> Unsaved changes
                </>
              ) : (
                'All changes saved'
              )}
            </p>
          </div>
        </div>

        <div className="mx-auto hidden items-center gap-2 lg:flex">
          <span className="rounded-full bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] text-[var(--st-muted)] ring-1 ring-inset ring-white/[0.06]">
            {videoSettings.resolution} · {fps}fps · {formatClock(totalDuration)}
          </span>
          <button
            type="button"
            onClick={() => setSelection(null)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition cursor-pointer',
              readiness.passed === readiness.total
                ? 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25 hover:bg-emerald-400/15'
                : 'bg-amber-400/10 text-amber-200 ring-amber-400/25 hover:bg-amber-400/15'
            )}
            title="Open project readiness checklist"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Shorts ready {readiness.passed}/{readiness.total}
          </button>
        </div>

        <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
          <IconButton icon={Keyboard} label="Keyboard shortcuts" shortcut="?" onClick={() => setShowShortcuts(true)} />
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-xs font-semibold text-[var(--st-text)] ring-1 ring-inset ring-white/[0.08] transition hover:bg-white/[0.1] disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save
          </button>
          <button
            type="button"
            onClick={() => void exportVideo()}
            disabled={rendering || saving}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--st-accent)] px-3.5 text-xs font-bold text-[#14110a] shadow-[0_6px_20px_-8px_var(--st-accent)] transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
          >
            {rendering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            {rendering ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </header>

      {/* ---------------- workspace ---------------- */}
      <div className="flex min-h-0 flex-1">
        <AssetPanel
          tab={assetTab}
          onTab={setAssetTab}
          collapsed={assetCollapsed}
          onToggleCollapsed={() => setAssetCollapsed((c) => !c)}
          scenes={scenes}
          target={targetScene}
          projectName={projectName}
          mediaBust={mediaBust}
          posters={posters}
          videoSettings={videoSettings}
          customAudioClips={customAudioClips}
          hasBgm={summary.hasBgm}
          uploadingAudio={uploadingAudio}
          replacingScene={replacingScene}
          onSelectScene={selectScene}
          onReplaceMedia={onReplaceMedia ? (n, f) => void onReplaceMedia(n, f) : undefined}
          onAddText={addText}
          onUploadAudio={onUploadCustomAudio ? (f) => void uploadAudio(f) : undefined}
          onSelectAudio={(id) => setSelection({ kind: 'audio', id })}
          onVideoSettings={onVideoSettings}
          onApplyMotion={onApplyMotion}
          onApplyFilter={onApplyFilter}
          onApplyTransition={onApplyTransition}
        />

        <main className="flex min-w-0 flex-1 flex-col">
          <div ref={viewerRef} className={cx('st-viewer relative flex min-h-0 flex-1 flex-col', fullscreen && 'bg-black')}>
            <div className="min-h-0 flex-1 px-6 pb-3 pt-5">
              <PreviewCanvas
                store={store}
                scenes={scenes}
                totalDuration={totalDuration}
                projectName={projectName}
                mediaBust={mediaBust}
                posters={posters}
                captionClips={captionClips}
                captionStyle={captionStyle}
                videoSettings={videoSettings}
                showTrack0={tracks.show0}
                showTrack1={tracks.show1}
                selectedCaptionId={selection?.kind === 'caption' ? selection.id : null}
                onSelectCaption={(id) => setSelection({ kind: 'caption', id })}
                onCaptionDragStart={() => record(0)}
                onCaptionMove={onCaptionMove}
                onCanvasClick={() => {
                  const sc = findSceneAt(latest.current.scenes, store.get());
                  if (sc) setSelection({ kind: 'scene', id: sc.scene_number });
                }}
                safeZone={safeZone}
                showGrid={showGrid}
                videoRef={videoRef}
              />
            </div>

            {/* transport */}
            <div className="relative flex h-12 shrink-0 items-center justify-between gap-2 px-4">
              <div className="flex min-w-[140px] items-center gap-1.5 font-mono text-[12px] tabular-nums">
                <TimeReadout store={store} />
                <span className="text-[var(--st-faint)]">/ {formatClock(totalDuration)}</span>
              </div>
              <div className="flex items-center gap-1">
                <IconButton icon={SkipBack} label="Go to start" shortcut="Home" onClick={() => seek(0)} />
                <IconButton icon={StepBack} label="Previous scene" shortcut="↑" onClick={() => stepScene(-1)} />
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  aria-label={playing ? 'Pause' : 'Play'}
                  data-tip={playing ? 'Pause  Space' : 'Play  Space'}
                  className="st-tip mx-1 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--st-text)] text-[#0a0b0e] shadow-[0_6px_24px_-6px_rgba(255,255,255,0.35)] transition hover:scale-105 active:scale-95 cursor-pointer"
                >
                  {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
                </button>
                <IconButton icon={StepForward} label="Next scene" shortcut="↓" onClick={() => stepScene(1)} />
                <IconButton icon={SkipForward} label="Go to end" shortcut="End" onClick={() => seek(totalDuration)} />
              </div>
              <div className="flex min-w-[140px] items-center justify-end gap-0.5">
                <IconButton icon={muted ? VolumeX : Volume2} label={muted ? 'Unmute' : 'Mute'} shortcut="M" onClick={() => setMuted((m) => !m)} active={muted} />
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSafeMenu((v) => !v)}
                    data-tip="Safe zones  Z"
                    className={cx(
                      'st-tip inline-flex h-8 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition cursor-pointer',
                      safeZone !== 'off' ? 'bg-[var(--st-accent-soft)] text-[var(--st-accent)]' : 'text-[var(--st-muted)] hover:bg-white/[0.06] hover:text-[var(--st-text)]'
                    )}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span className="hidden xl:inline">{safeZone === 'off' ? 'Safe zone' : SAFE_ZONES[safeZone].label}</span>
                    <ChevronDown className="h-3 w-3" />
                  </button>
                  {safeMenu && (
                    <div className="st-pop absolute bottom-10 right-0 z-50 w-44 rounded-xl border border-[var(--st-border)] bg-[var(--st-panel-2)] p-1 shadow-2xl">
                      {SAFE_ORDER.map((z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => {
                            setSafeZone(z);
                            setSafeMenu(false);
                          }}
                          className={cx(
                            'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition cursor-pointer',
                            safeZone === z ? 'bg-white/[0.07] text-[var(--st-text)]' : 'text-[var(--st-muted)] hover:bg-white/[0.04] hover:text-[var(--st-text)]'
                          )}
                        >
                          {z === 'off' ? 'Off' : SAFE_ZONES[z].label}
                          {safeZone === z && <Check className="h-3.5 w-3.5 text-[var(--st-accent)]" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <IconButton icon={Grid3x3} label="Thirds grid" shortcut="G" onClick={() => setShowGrid((g) => !g)} active={showGrid} />
                <IconButton icon={fullscreen ? Minimize : Maximize} label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} shortcut="F" onClick={toggleFullscreen} />
              </div>
            </div>
          </div>
        </main>

        <Inspector
          selection={selection}
          scenes={scenes}
          script={script}
          summary={summary}
          captionClips={captionClips}
          customAudioClips={customAudioClips}
          captionStyle={captionStyle}
          videoSettings={videoSettings}
          totalDuration={totalDuration}
          projectName={projectName}
          mediaBust={mediaBust}
          posters={posters}
          sceneTab={sceneTab}
          onSceneTab={setSceneTab}
          onSceneEdit={onSceneEdit}
          onSceneField={onSceneField}
          onApplyToAll={onApplyToAll}
          onCaptionChange={onCaptionChange}
          onCaptionText={onCaptionText}
          onCaptionStyleAll={onCaptionStyleAll}
          onGlobalCaptionStyle={onGlobalCaptionStyle}
          onAudioChange={onAudioChange}
          onDelete={doDelete}
          onSplit={doSplit}
          onScript={onScript}
          onVideoSettings={onVideoSettings}
          getTime={getTime}
          onSeek={seek}
        />
      </div>

      {/* ---------------- timeline ---------------- */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize timeline"
        onPointerDown={onResizeDown}
        onPointerMove={onResizeMove}
        onPointerUp={onResizeUp}
        onDoubleClick={() => setTimelineHeight(300)}
        className="group relative z-10 -mb-[3px] h-[6px] shrink-0 cursor-row-resize touch-none"
      >
        <span className="absolute inset-x-0 top-[2px] h-[2px] bg-transparent transition group-hover:bg-[var(--st-accent)]/60" />
      </div>
      <TimelinePanel
        store={store}
        fps={fps}
        height={timelineHeight}
        scenes={scenes}
        captionClips={captionClips}
        customAudioClips={customAudioClips}
        totalDuration={totalDuration}
        projectName={projectName}
        mediaBust={mediaBust}
        posters={posters}
        selection={selection}
        activeSceneNumber={activeSceneNumber}
        tracks={tracks}
        onTracks={onTracks}
        scaleWidth={scaleWidth}
        onScaleWidth={setScaleWidth}
        snap={snap}
        onSnap={setSnap}
        timelineRef={timelineRef}
        onSelect={setSelection}
        onSeek={seek}
        onBeginEdit={() => record(0)}
        onRowsChange={onRowsChange}
        onAddCaption={(track) => addText(track)}
        onUploadAudio={onUploadCustomAudio ? (f) => void uploadAudio(f) : undefined}
        uploadingAudio={uploadingAudio}
        onUndo={history.undo}
        onRedo={history.redo}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onSplit={doSplit}
        onDelete={doDelete}
        onDuplicate={doDuplicate}
        canSplit={canSplit}
        canDelete={canDelete}
        follow={playing}
      />

      {showShortcuts && <ShortcutsOverlay onClose={() => setShowShortcuts(false)} />}
    </div>
  );
}

function TimeReadout({ store }: { store: TimeStore }) {
  const t = useTime(store);
  return <span className="text-[var(--st-text)]">{formatClock(t)}</span>;
}
