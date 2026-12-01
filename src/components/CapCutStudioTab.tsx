'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Timeline, TimelineState } from '@xzdarcy/react-timeline-editor';

type TimelineRow = React.ComponentProps<typeof Timeline>['editorData'][number];
type TimelineAction = TimelineRow['actions'][number];
import {
  AlignHorizontalJustifyCenter,
  ArrowLeft,
  ArrowUpDown,
  Clock,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Magnet,
  Move,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  SkipBack,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { groupWordsIntoPhrases } from '@/../lib/subtitles.mjs';
import type {
  AnimationPresetId,
  AudioManifest,
  CaptionClip,
  CaptionStyleConfig,
  CustomAudioClip,
  ProjectScript,
  ProjectSummary,
  VideoSettingsConfig,
} from '@/../lib/index';

interface CapCutStudioTabProps {
  summary: ProjectSummary;
  script: ProjectScript;
  audioManifest: AudioManifest | null;
  captionStyle: CaptionStyleConfig;
  videoSettings: VideoSettingsConfig;
  mediaBust: number;
  onExitStudio: () => void;
  onChangeCaptionStyle: (next: CaptionStyleConfig) => void;
  onSaveStudio: (opts: {
    captionStyle: CaptionStyleConfig;
    captionClips: CaptionClip[];
    customAudioClips?: CustomAudioClip[];
  }) => Promise<void>;
  onUploadCustomAudio?: (file: File, startSec?: number) => Promise<CustomAudioClip | null>;
  onRenderVideo: () => Promise<void>;
  saving: boolean;
  rendering: boolean;
}

function formatClock(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(2).padStart(5, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

function getPreviewAnimClass(
  sceneAnim: AnimationPresetId | undefined,
  defaultAnim: AnimationPresetId,
  index: number
): string {
  const chosen = sceneAnim && sceneAnim !== 'auto' ? sceneAnim : defaultAnim;
  if (chosen === 'auto') {
    const cycle = ['zoom_in', 'zoom_out', 'pan_lr', 'pan_rl'];
    return `anim-preview-${cycle[index % cycle.length]}`;
  }
  return `anim-preview-${chosen}`;
}

function getStyleDefaultXY(style: CaptionStyleConfig): { x: number; y: number } {
  if (
    style.customX !== null &&
    style.customX !== undefined &&
    style.customY !== null &&
    style.customY !== undefined
  ) {
    return { x: Number(style.customX), y: Number(style.customY) };
  }
  if (style.position === 'top') return { x: 50, y: 14 };
  if (style.position === 'center') return { x: 50, y: 50 };
  if (style.position === 'lower_mid') return { x: 50, y: 68 };
  return { x: 50, y: 76 };
}

function buildInitialCaptionClips(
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
    track: 0,
    text: p.words.map((w) => w.word).join(' '),
    start: Number(p.start.toFixed(3)),
    end: Number(Math.max(p.start + 0.15, p.end).toFixed(3)),
    words: p.words,
  }));
}

const TIMELINE_EFFECTS = {
  scene: { id: 'scene', name: 'Scene' },
  voice: { id: 'voice', name: 'Voice' },
  cap0: { id: 'cap0', name: 'Caption Track 1' },
  cap1: { id: 'cap1', name: 'Caption Track 2' },
  customAudio: { id: 'customAudio', name: 'My Audio' },
};

export default function CapCutStudioTab({
  summary,
  script,
  audioManifest,
  captionStyle,
  videoSettings,
  mediaBust,
  onExitStudio,
  onChangeCaptionStyle,
  onSaveStudio,
  onUploadCustomAudio,
  onRenderVideo,
  saving,
  rendering,
}: CapCutStudioTabProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [muted, setMuted] = useState(false);
  const [muteCustomTrack, setMuteCustomTrack] = useState(false);
  const [snapCenter, setSnapCenter] = useState(true);

  const [selectedTrack, setSelectedTrack] = useState<'scenes' | 'voice' | 'cap0' | 'cap1' | 'customAudio'>('cap0');
  const [showTrack0, setShowTrack0] = useState(true);
  const [showTrack1, setShowTrack1] = useState(true);
  const [scaleWidth, setScaleWidth] = useState(95);

  const [captionClips, setCaptionClips] = useState<CaptionClip[]>(() =>
    buildInitialCaptionClips(audioManifest, captionStyle)
  );
  const [customAudioClips, setCustomAudioClips] = useState<CustomAudioClip[]>(() =>
    Array.isArray(audioManifest?.custom_audio_clips) ? audioManifest.custom_audio_clips : []
  );
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedAudioClipId, setSelectedAudioClipId] = useState<string | null>(null);
  const [uploadingCustomAudio, setUploadingCustomAudio] = useState(false);
  const [clipsDirty, setClipsDirty] = useState(false);

  const [draggingClipId, setDraggingClipId] = useState<string | null>(null);
  const [showCenterGuide, setShowCenterGuide] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(280);

  const timelineStateRef = useRef<TimelineState | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  // Measure live preview video container width so captions scale proportionally without changing actual fontSize
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setCanvasWidth(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const customAudioRefs = useRef<Map<string, HTMLAudioElement>>(new Map());
  const sceneVideoRef = useRef<HTMLVideoElement | null>(null);
  const loadedAudioSceneRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number>(0);

  // Refresh clips when manifest changes externally (e.g. re-synthesized TTS)
  useEffect(() => {
    setCaptionClips(buildInitialCaptionClips(audioManifest, captionStyle));
    setCustomAudioClips(
      Array.isArray(audioManifest?.custom_audio_clips) ? audioManifest.custom_audio_clips : []
    );
    setClipsDirty(false);
  }, [audioManifest]); // eslint-disable-line react-hooks/exhaustive-deps

  const timelineScenes = useMemo(() => {
    if (audioManifest?.scenes?.length) {
      return audioManifest.scenes.map((m, idx) => {
        const sc =
          script.scenes.find((s) => s.scene_number === m.scene_number) || script.scenes[idx];
        const img = summary.images.find((i) => i.scene_number === m.scene_number);
        return {
          scene_number: m.scene_number,
          startTime: m.startTime,
          endTime: m.endTime,
          duration: m.duration,
          source: m.source || 'tts',
          audioFile: m.audioFile,
          media: img,
          scriptScene: sc,
          index: idx,
        };
      });
    }
    let cursor = 0;
    return script.scenes.map((sc, idx) => {
      const dur = 5;
      const startTime = cursor;
      cursor += dur;
      const img = summary.images.find((i) => i.scene_number === sc.scene_number);
      return {
        scene_number: sc.scene_number,
        startTime,
        endTime: cursor,
        duration: dur,
        source: 'tts' as const,
        audioFile: null,
        media: img,
        scriptScene: sc,
        index: idx,
      };
    });
  }, [audioManifest, script.scenes, summary.images]);

  const totalDuration = useMemo(() => {
    const sceneEnd = timelineScenes[timelineScenes.length - 1]?.endTime || 0;
    const capEnd = captionClips.reduce((m, c) => Math.max(m, c.end), 0);
    return Math.max(sceneEnd, capEnd, 5);
  }, [timelineScenes, captionClips]);

  const activeScene = useMemo(() => {
    return (
      timelineScenes.find((s) => currentTime >= s.startTime && currentTime < s.endTime) ||
      timelineScenes[timelineScenes.length - 1]
    );
  }, [timelineScenes, currentTime]);

  // Active captions for Track 1 (T1) and Track 2 (T2) — supports simultaneous overlap!
  const activeTrack0Clip = useMemo(() => {
    if (!showTrack0) return null;
    return (
      captionClips.find(
        (c) => c.track === 0 && currentTime >= c.start && currentTime <= c.end + 0.08
      ) || null
    );
  }, [captionClips, currentTime, showTrack0]);

  const activeTrack1Clip = useMemo(() => {
    if (!showTrack1) return null;
    return (
      captionClips.find(
        (c) => c.track === 1 && currentTime >= c.start && currentTime <= c.end + 0.08
      ) || null
    );
  }, [captionClips, currentTime, showTrack1]);

  const selectedClip = useMemo(() => {
    if (!selectedClipId) return null;
    return captionClips.find((c) => c.id === selectedClipId) || null;
  }, [selectedClipId, captionClips]);

  const selectedAudioClip = useMemo(
    () => customAudioClips.find((c) => c.id === selectedAudioClipId) || null,
    [customAudioClips, selectedAudioClipId]
  );

  // Build TimelineRow[] for @xzdarcy/react-timeline-editor
  const editorData: TimelineRow[] = useMemo(() => {
    const sceneActions: TimelineAction[] = timelineScenes.map((sc) => ({
      id: `scene_${sc.scene_number}`,
      start: sc.startTime,
      end: sc.endTime,
      effectId: 'scene',
      movable: false,
      flexible: false,
      selected: false,
    }));

    const voiceActions: TimelineAction[] = timelineScenes.map((sc) => ({
      id: `voice_${sc.scene_number}`,
      start: sc.startTime,
      end: sc.endTime,
      effectId: 'voice',
      movable: false,
      flexible: false,
      selected: false,
    }));

    const cap0Actions: TimelineAction[] = captionClips
      .filter((c) => c.track === 0)
      .map((c) => ({
        id: c.id,
        start: c.start,
        end: c.end,
        effectId: 'cap0',
        movable: true,
        flexible: true,
        selected: !selectedAudioClipId && c.id === selectedClip?.id,
      }));

    const cap1Actions: TimelineAction[] = captionClips
      .filter((c) => c.track === 1)
      .map((c) => ({
        id: c.id,
        start: c.start,
        end: c.end,
        effectId: 'cap1',
        movable: true,
        flexible: true,
        selected: !selectedAudioClipId && c.id === selectedClip?.id,
      }));

    const customAudioActions: TimelineAction[] = customAudioClips.map((ca) => ({
      id: ca.id,
      start: ca.start,
      end: ca.end,
      effectId: 'customAudio',
      movable: true,
      flexible: true,
      selected: ca.id === selectedAudioClipId,
    }));

    return [
      { id: 'row-scenes', rowHeight: 40, actions: sceneActions },
      { id: 'row-voice', rowHeight: 40, actions: voiceActions },
      { id: 'row-cap-0', rowHeight: 40, actions: cap0Actions },
      { id: 'row-cap-1', rowHeight: 40, actions: cap1Actions },
      { id: 'row-custom-audio', rowHeight: 40, actions: customAudioActions },
    ];
  }, [timelineScenes, captionClips, customAudioClips, selectedClip?.id, selectedAudioClipId]);

  // Sync audio & video elements with playhead & play state
  const syncMediaToTime = useCallback(
    (timeSec: number, playing: boolean) => {
      const sc =
        timelineScenes.find((s) => timeSec >= s.startTime && timeSec < s.endTime) ||
        timelineScenes[timelineScenes.length - 1];
      if (!sc) return;

      const localOffset = Math.max(0, timeSec - sc.startTime);

      const audioEl = audioRef.current;
      if (audioEl) {
        if (sc.audioFile && !muted) {
          const targetSrc = `/api/projects/${encodeURIComponent(
            summary.name
          )}/files/audio/${sc.audioFile}?t=${mediaBust}`;

          if (loadedAudioSceneRef.current !== sc.scene_number) {
            loadedAudioSceneRef.current = sc.scene_number;
            audioEl.src = targetSrc;
            audioEl.currentTime = localOffset;
          } else if (Math.abs(audioEl.currentTime - localOffset) > 0.25) {
            audioEl.currentTime = localOffset;
          }
          audioEl.playbackRate = playbackRate;
          if (playing) {
            audioEl.play().catch(() => {});
          } else {
            audioEl.pause();
          }
        } else {
          audioEl.pause();
        }
      }

      const vidEl = sceneVideoRef.current;
      if (vidEl && sc.media?.mediaType === 'video') {
        const clipOffset = vidEl.duration ? localOffset % vidEl.duration : localOffset;
        if (Math.abs(vidEl.currentTime - clipOffset) > 0.28) {
          vidEl.currentTime = clipOffset;
        }
        vidEl.playbackRate = playbackRate;
        const videoAudioMode = sc.scriptScene?.video_audio || 'narrator';
        vidEl.muted = muted || videoAudioMode === 'narrator';
        vidEl.volume = sc.scriptScene?.video_audio_volume ?? (videoAudioMode === 'mix' ? 0.35 : 1);
        if (playing) {
          vidEl.play().catch(() => {});
        } else {
          vidEl.pause();
        }
      }

      const bgmEl = bgmRef.current;
      if (bgmEl && summary.hasBgm) {
        bgmEl.volume = muted ? 0 : Math.min(1, videoSettings.bgmVolume ?? 0.14);
        bgmEl.playbackRate = playbackRate;
        if (playing) {
          if (Math.abs(bgmEl.currentTime - (timeSec % (bgmEl.duration || 60))) > 0.4) {
            bgmEl.currentTime = timeSec % (bgmEl.duration || 60);
          }
          bgmEl.play().catch(() => {});
        } else {
          bgmEl.pause();
        }
      }

      for (const ca of customAudioClips) {
        const el = customAudioRefs.current.get(ca.id);
        if (!el) continue;
        const inRange = timeSec >= ca.start && timeSec < ca.end;
        if (inRange && !muted && !muteCustomTrack && ca.volume > 0) {
          const offset = Math.max(0, timeSec - ca.start);
          if (Math.abs(el.currentTime - offset) > 0.25) {
            el.currentTime = offset;
          }
          el.volume = Math.max(0, Math.min(1, ca.volume));
          el.playbackRate = playbackRate;
          if (playing) {
            el.play().catch(() => {});
          } else {
            el.pause();
          }
        } else {
          el.pause();
        }
      }
    },
    [
      timelineScenes,
      customAudioClips,
      muted,
      muteCustomTrack,
      summary.name,
      summary.hasBgm,
      mediaBust,
      playbackRate,
      videoSettings.bgmVolume,
    ]
  );

  // Playback loop via requestAnimationFrame + syncing @xzdarcy timeline cursor
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioRef.current?.pause();
      bgmRef.current?.pause();
      sceneVideoRef.current?.pause();
      customAudioRefs.current.forEach((el) => el.pause());
      return;
    }

    lastFrameTsRef.current = performance.now();

    const tick = (now: number) => {
      const dt = ((now - lastFrameTsRef.current) / 1000) * playbackRate;
      lastFrameTsRef.current = now;

      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration && totalDuration > 0) {
          setIsPlaying(false);
          timelineStateRef.current?.setTime(0);
          return 0;
        }
        timelineStateRef.current?.setTime(next);
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, playbackRate, totalDuration]);

  useEffect(() => {
    if (isPlaying) {
      syncMediaToTime(currentTime, true);
    }
  }, [currentTime, isPlaying, syncMediaToTime]);

  // Keyboard shortcuts: Space to Play/Pause, Escape to Exit Studio
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const seekTo = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(totalDuration || 0, t));
      setCurrentTime(clamped);
      timelineStateRef.current?.setTime(clamped);
      syncMediaToTime(clamped, isPlaying);
    },
    [totalDuration, isPlaying, syncMediaToTime]
  );

  // Sync drag & resize changes from @xzdarcy/react-timeline-editor back to captionClips
  const handleTimelineChange = useCallback((rows: TimelineRow[]) => {
    const cap0Row = rows.find((r) => r.id === 'row-cap-0');
    const cap1Row = rows.find((r) => r.id === 'row-cap-1');
    const actionMap = new Map<string, { start: number; end: number; track: 0 | 1 }>();

    for (const a of cap0Row?.actions || []) {
      actionMap.set(a.id, { start: a.start, end: a.end, track: 0 });
    }
    for (const a of cap1Row?.actions || []) {
      actionMap.set(a.id, { start: a.start, end: a.end, track: 1 });
    }

    setCaptionClips((prev) =>
      prev.map((clip) => {
        const updated = actionMap.get(clip.id);
        if (!updated) return clip;

        const newStart = Number(Math.max(0, updated.start).toFixed(3));
        const newEnd = Number(Math.max(newStart + 0.1, updated.end).toFixed(3));

        // Scale/shift inner words if present so karaoke sync follows clip drag/resize!
        let nextWords = clip.words;
        if (Array.isArray(clip.words) && clip.words.length > 0) {
          const oldSpan = Math.max(0.1, clip.end - clip.start);
          const newSpan = Math.max(0.1, newEnd - newStart);
          const ratio = newSpan / oldSpan;
          nextWords = clip.words.map((w) => ({
            word: w.word,
            start: Number((newStart + (w.start - clip.start) * ratio).toFixed(3)),
            end: Number((newStart + (w.end - clip.start) * ratio).toFixed(3)),
          }));
        }

        return {
          ...clip,
          track: updated.track,
          start: newStart,
          end: newEnd,
          words: nextWords,
        };
      })
    );

    const caRow = rows.find((r) => r.id === 'row-custom-audio');
    if (caRow) {
      const caMap = new Map(caRow.actions.map((a) => [a.id, a]));
      setCustomAudioClips((prev) =>
        prev.map((ca) => {
          const updated = caMap.get(ca.id);
          if (!updated) return ca;
          const start = Number(Math.max(0, updated.start).toFixed(3));
          const maxEnd = ca.duration ? start + ca.duration : updated.end;
          const end = Number(Math.min(maxEnd, Math.max(start + 0.1, updated.end)).toFixed(3));
          return { ...ca, start, end };
        })
      );
    }

    setClipsDirty(true);
  }, []);

  const handleUploadAudioToTrack = async (file: File) => {
    if (!onUploadCustomAudio) return;
    setUploadingCustomAudio(true);
    try {
      const created = await onUploadCustomAudio(file, Number(currentTime.toFixed(2)));
      if (created) {
        setSelectedAudioClipId(created.id);
        setSelectedClipId(null);
        setSelectedTrack('customAudio');
      }
    } finally {
      setUploadingCustomAudio(false);
    }
  };

  const handleUpdateCustomAudioClip = (clipId: string, patch: Partial<CustomAudioClip>) => {
    setCustomAudioClips((prev) =>
      prev.map((c) => (c.id === clipId ? { ...c, ...patch } : c))
    );
    setClipsDirty(true);
  };

  const handleDeleteCustomAudioClip = (clipId: string) => {
    setCustomAudioClips((prev) => prev.filter((c) => c.id !== clipId));
    if (selectedAudioClipId === clipId) setSelectedAudioClipId(null);
    setClipsDirty(true);
  };

  // Add new caption on T1 or overlapping T2 at current playhead
  const handleAddCaptionClip = (track: 0 | 1) => {
    const start = Number(currentTime.toFixed(2));
    const end = Number(Math.min(totalDuration || start + 3, start + 2.5).toFixed(2));
    const newClip: CaptionClip = {
      id: `cap_t${track + 1}_${Date.now()}`,
      track,
      text: track === 1 ? 'REACTION / TITLE' : 'NEW CAPTION',
      start,
      end: Math.max(start + 0.4, end),
      customX: 50,
      customY: track === 1 ? 22 : 76,
    };
    setCaptionClips((prev) => [...prev, newClip]);
    setSelectedClipId(newClip.id);
    setSelectedTrack(track === 1 ? 'cap1' : 'cap0');
    setClipsDirty(true);
  };

  const handleUpdateClip = (clipId: string, patch: Partial<CaptionClip>) => {
    setCaptionClips((prev) =>
      prev.map((c) => {
        if (c.id !== clipId) return c;
        const merged = { ...c, ...patch };
        if (patch.text !== undefined && Array.isArray(c.words)) {
          // Rebuild proportional word timings for edited text inside clip span
          const wordsArr = patch.text.trim().split(/\s+/).filter(Boolean);
          const span = Math.max(0.2, merged.end - merged.start);
          const step = wordsArr.length > 0 ? span / wordsArr.length : span;
          merged.words = wordsArr.map((w, i) => ({
            word: w,
            start: Number((merged.start + i * step).toFixed(3)),
            end: Number((merged.start + (i + 1) * step).toFixed(3)),
          }));
        }
        return merged;
      })
    );
    setClipsDirty(true);
  };

  const handleDeleteClip = (clipId: string) => {
    setCaptionClips((prev) => prev.filter((c) => c.id !== clipId));
    if (selectedClipId === clipId) setSelectedClipId(null);
    setClipsDirty(true);
  };

  const shiftAllCaptions = (deltaSec: number) => {
    setCaptionClips((prev) =>
      prev.map((c) => {
        const start = Number(Math.max(0, c.start + deltaSec).toFixed(3));
        const end = Number(Math.max(start + 0.1, c.end + deltaSec).toFixed(3));
        const words = c.words?.map((w) => ({
          ...w,
          start: Number(Math.max(0, w.start + deltaSec).toFixed(3)),
          end: Number(Math.max(0.05, w.end + deltaSec).toFixed(3)),
        }));
        return { ...c, start, end, words };
      })
    );
    setClipsDirty(true);
  };

  // Drag-and-drop caption positioning directly on video canvas (for T1 & T2 independently!)
  const handleCaptionPointerDown = (e: React.PointerEvent, clip: CaptionClip) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedAudioClipId(null);
    setSelectedClipId(clip.id);
    setSelectedTrack(clip.track === 1 ? 'cap1' : 'cap0');
    setDraggingClipId(clip.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleCaptionPointerMove = (e: React.PointerEvent, clip: CaptionClip) => {
    if (draggingClipId !== clip.id || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    let xPct = ((e.clientX - rect.left) / rect.width) * 100;
    let yPct = ((e.clientY - rect.top) / rect.height) * 100;

    xPct = Math.min(92, Math.max(8, xPct));
    yPct = Math.min(88, Math.max(8, yPct));

    if (snapCenter && Math.abs(xPct - 50) < 2.8) {
      xPct = 50;
      setShowCenterGuide(true);
    } else {
      setShowCenterGuide(false);
    }

    const roundedX = Number(xPct.toFixed(1));
    const roundedY = Number(yPct.toFixed(1));

    if (clip.track === 0 && (clip.customX === undefined || clip.customX === null)) {
      onChangeCaptionStyle({
        ...captionStyle,
        preset: 'custom',
        customX: roundedX,
        customY: roundedY,
      });
    }
    handleUpdateClip(clip.id, { customX: roundedX, customY: roundedY });
  };

  const handleCaptionPointerUp = (e: React.PointerEvent) => {
    if (!draggingClipId) return;
    setDraggingClipId(null);
    setShowCenterGuide(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const isFeed45 = videoSettings.resolution === '1080x1350';
  const baseVideoWidth = videoSettings.resolution === '720x1280' ? 720 : 1080;
  const previewScale = canvasWidth > 0 ? canvasWidth / baseVideoWidth : 280 / baseVideoWidth;
  const previewFontSize = Math.max(7, captionStyle.fontSize * previewScale);
  const outlinePx = Math.max(0.5, captionStyle.outlineWidth * previewScale);
  const captionPadX = Math.max(3, Math.round(14 * previewScale));
  const captionPadY = Math.max(1, Math.round(6 * previewScale));
  const captionGapX = Math.max(2, Math.round(12 * previewScale));
  const defaultStyleXY = getStyleDefaultXY(captionStyle);

  const formatWord = (w: string) => {
    if (captionStyle.textTransform === 'uppercase') return w.toUpperCase();
    if (captionStyle.textTransform === 'lowercase') return w.toLowerCase();
    return w;
  };

  const getClipXY = (clip: CaptionClip) => {
    if (
      clip.customX !== null &&
      clip.customX !== undefined &&
      clip.customY !== null &&
      clip.customY !== undefined
    ) {
      return { x: Number(clip.customX), y: Number(clip.customY) };
    }
    return clip.track === 1 ? { x: 50, y: 20 } : defaultStyleXY;
  };

  const renderCanvasCaption = (clip: CaptionClip) => {
    const xy = getClipXY(clip);
    const isSel = !selectedAudioClipId && selectedClip?.id === clip.id;
    const isDraggingThis = draggingClipId === clip.id;
    const scaledSize = clip.track === 1 ? previewFontSize * 0.9 : previewFontSize;
    const wordsToRender =
      clip.words && clip.words.length > 0
        ? clip.words
        : clip.text
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((w) => ({ word: w, start: clip.start, end: clip.end }));

    return (
      <div
        key={clip.id}
        onPointerDown={(e) => handleCaptionPointerDown(e, clip)}
        onPointerMove={(e) => handleCaptionPointerMove(e, clip)}
        onPointerUp={handleCaptionPointerUp}
        style={{
          left: `${xy.x}%`,
          top: `${xy.y}%`,
          transform: 'translate(-50%, -50%)',
        }}
        className={`absolute z-20 max-w-[92%] cursor-grab active:cursor-grabbing rounded-lg transition-shadow ${
          isDraggingThis || isSel
            ? 'ring-2 ring-amber-400 bg-slate-900/20 shadow-lg'
            : 'hover:ring-1 hover:ring-amber-400/70'
        }`}
      >
        <div
          className="inline-flex flex-wrap justify-center rounded-lg text-center leading-tight"
          style={{
            fontFamily: captionStyle.fontName,
            fontSize: `${scaledSize.toFixed(2)}px`,
            fontWeight: 900,
            padding: `${captionPadY}px ${captionPadX}px`,
            columnGap: `${captionGapX}px`,
            backgroundColor:
              captionStyle.boxStyle === 'boxed' ? captionStyle.backColor : 'transparent',
            textShadow:
              captionStyle.boxStyle === 'outline' && captionStyle.outlineWidth > 0
                ? `0 0 ${Math.max(1, outlinePx * 1.5).toFixed(1)}px ${captionStyle.outlineColor}, ${outlinePx.toFixed(1)}px ${outlinePx.toFixed(1)}px 0 ${captionStyle.outlineColor}, -${outlinePx.toFixed(1)}px -${outlinePx.toFixed(1)}px 0 ${captionStyle.outlineColor}, ${outlinePx.toFixed(1)}px -${outlinePx.toFixed(1)}px 0 ${captionStyle.outlineColor}, -${outlinePx.toFixed(1)}px ${outlinePx.toFixed(1)}px 0 ${captionStyle.outlineColor}`
                : 'none',
          }}
        >
          {wordsToRender.map((w, wIdx) => {
            const isSpoken =
              captionStyle.highlightMode !== 'plain' && currentTime >= w.start;
            return (
              <span
                key={`${clip.id}_${wIdx}`}
                style={{
                  color: isSpoken ? captionStyle.primaryColor : captionStyle.secondaryColor,
                }}
              >
                {formatWord(w.word)}
              </span>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#0d0f14] text-white overflow-hidden">
      <audio ref={audioRef} className="hidden" />
      {summary.hasBgm && (
        <audio
          ref={bgmRef}
          loop
          src={`/api/projects/${encodeURIComponent(summary.name)}/files/audio/bgm.mp3?t=${mediaBust}`}
          className="hidden"
        />
      )}
      {customAudioClips.map((ca) => (
        <audio
          key={ca.id}
          preload="auto"
          ref={(el) => {
            if (el) customAudioRefs.current.set(ca.id, el);
            else customAudioRefs.current.delete(ca.id);
          }}
          src={`/api/projects/${encodeURIComponent(summary.name)}/files/audio/${ca.filename}?t=${mediaBust}`}
          className="hidden"
        />
      ))}

      {/* TOP BAR (h-12) */}
      <header className="h-12 shrink-0 border-b border-slate-800 bg-[#13161e] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExitStudio}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Exit Studio
          </button>
          <span className="truncate text-xs font-bold text-slate-200">{script.title}</span>
          {activeScene && (
            <span className="hidden sm:inline rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
              Scene {activeScene.scene_number}/{timelineScenes.length}
            </span>
          )}
          {clipsDirty && (
            <span className="rounded-md bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              Unsaved edits
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleAddCaptionClip(1)}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Overlap Caption (T2)
          </button>

          <button
            type="button"
            onClick={() =>
              onSaveStudio({ captionStyle, captionClips, customAudioClips }).then(() =>
                setClipsDirty(false)
              )
            }
            disabled={saving || (!summary.hasAudio && customAudioClips.length === 0)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 text-emerald-400" />
            )}
            Save
          </button>

          <button
            type="button"
            onClick={onRenderVideo}
            disabled={rendering}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
          >
            {rendering ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Export MP4
          </button>
        </div>
      </header>

      {/* MIDDLE WORKSPACE: Video Stage + Right Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Video Stage (fit to available viewport height without scrolling) */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col items-center justify-center gap-2 bg-[#090b0f] p-3">
          <div className="flex-1 min-h-0 w-full flex items-center justify-center">
            <div
              ref={canvasRef}
              className={`relative h-full max-h-full max-w-full overflow-hidden rounded-2xl border-2 border-slate-700 shadow-2xl select-none ${
                isFeed45 ? 'aspect-[4/5]' : 'aspect-[9/16]'
              }`}
              style={{ backgroundColor: videoSettings.backgroundColor || '#FFFFFF' }}
            >
            {/* Active Scene Media */}
            {activeScene?.media?.exists && activeScene.media.filename ? (
              activeScene.media.mediaType === 'video' ? (
                <video
                  ref={sceneVideoRef}
                  key={activeScene.media.filename}
                  src={`/api/projects/${encodeURIComponent(
                    summary.name
                  )}/files/images/${activeScene.media.filename}?t=${mediaBust}`}
                  playsInline
                  loop
                  muted={muted || (activeScene.scriptScene?.video_audio || 'narrator') === 'narrator'}
                  className="h-full w-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/projects/${encodeURIComponent(
                    summary.name
                  )}/files/images/${activeScene.media.filename}?t=${mediaBust}`}
                  alt={`Scene ${activeScene.scene_number}`}
                  className={`h-full w-full object-contain ${
                    isPlaying
                      ? getPreviewAnimClass(
                          activeScene.scriptScene?.animation,
                          script.default_animation || 'auto',
                          activeScene.index
                        )
                      : ''
                  }`}
                />
              )
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                Missing Scene {activeScene?.scene_number} Media
              </div>
            )}

            {/* Progress Bar Preview */}
            {videoSettings.showProgressBar && (
              <div
                className="pointer-events-none absolute top-0 left-0 h-1"
                style={{
                  width: `${totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0}%`,
                  backgroundColor: videoSettings.progressBarColor || '#111111',
                }}
              />
            )}

            {/* Magnetic Center Snap Guide */}
            {showCenterGuide && (
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
            )}

            {/* Simultaneous Draggable Subtitles (Track 1 & Track 2!) */}
            {videoSettings.burnCaptions && activeTrack0Clip && renderCanvasCaption(activeTrack0Clip)}
            {videoSettings.burnCaptions && activeTrack1Clip && renderCanvasCaption(activeTrack1Clip)}
            </div>
          </div>

          {/* Full-Width Play Controls Directly Underneath the Video Container */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="w-full max-w-md shrink-0 rounded-xl border border-slate-800 bg-[#141720] px-3 py-1.5 shadow-lg flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => seekTo(0)}
                title="Restart (0:00)"
                className="rounded-md bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                title="Play / Pause (Space)"
                className="rounded-md bg-amber-400 px-2.5 py-1.5 text-slate-950 hover:bg-amber-300 inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                title={muted ? 'Unmute' : 'Mute'}
                className="rounded-md bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5 text-red-400" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>

            <span className="font-mono text-[11px] text-slate-200 tabular-nums">
              {formatClock(currentTime)} / {formatClock(totalDuration)}
            </span>

            <div className="flex items-center gap-1.5">
              <select
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
                className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] font-semibold text-white outline-none cursor-pointer"
              >
                <option value={0.5} className="bg-slate-900">0.5x</option>
                <option value={1} className="bg-slate-900">1x</option>
                <option value={1.25} className="bg-slate-900">1.25x</option>
                <option value={1.5} className="bg-slate-900">1.5x</option>
              </select>
              <button
                type="button"
                onClick={() => setSnapCenter((s) => !s)}
                title="Snap captions to horizontal center"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                  snapCenter ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40' : 'bg-white/10 text-slate-400'
                }`}
              >
                <Magnet className="h-3 w-3" />
                <span>Snap</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Compact Inspector Sidebar */}
        <aside className="w-80 shrink-0 border-l border-slate-800 bg-[#141720] p-3.5 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              {selectedAudioClip ? (
                <Music className="h-3.5 w-3.5 text-indigo-400" />
              ) : (
                <Type className="h-3.5 w-3.5 text-amber-400" />
              )}
              Clip Inspector
            </h3>
            <div className="flex items-center gap-1.5">
              {selectedAudioClip ? (
                <span className="rounded bg-indigo-500/20 border border-indigo-400/30 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                  My Audio (A2)
                </span>
              ) : (
                selectedClip && (
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    {selectedClip.track === 1 ? 'Track 2 (Overlap)' : 'Track 1 (Main)'}
                  </span>
                )
              )}
              {(selectedClip || selectedAudioClip) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClipId(null);
                    setSelectedAudioClipId(null);
                  }}
                  title="Deselect clip"
                  className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {selectedAudioClip ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  Audio Clip Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={selectedAudioClip.label}
                    onChange={(e) =>
                      handleUpdateCustomAudioClip(selectedAudioClip.id, { label: e.target.value })
                    }
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-indigo-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomAudioClip(selectedAudioClip.id)}
                    title="Delete custom audio clip"
                    className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 text-[10px] text-slate-500">
                  Source file duration: {selectedAudioClip.duration.toFixed(2)}s
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2">
                  <span className="block text-[10px] text-slate-400">Start (s)</span>
                  <input
                    type="number"
                    step={0.05}
                    min={0}
                    value={selectedAudioClip.start}
                    onChange={(e) => {
                      const nextStart = Math.max(0, Number(e.target.value));
                      const span = Math.max(0.1, selectedAudioClip.end - selectedAudioClip.start);
                      handleUpdateCustomAudioClip(selectedAudioClip.id, {
                        start: nextStart,
                        end: Number((nextStart + span).toFixed(3)),
                      });
                    }}
                    className="mt-0.5 w-full bg-transparent font-mono text-xs text-white focus:outline-none"
                  />
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2">
                  <span className="block text-[10px] text-slate-400">End (s)</span>
                  <input
                    type="number"
                    step={0.05}
                    min={0.1}
                    value={selectedAudioClip.end}
                    onChange={(e) => {
                      const maxEnd = selectedAudioClip.start + (selectedAudioClip.duration || 60);
                      const nextEnd = Math.min(
                        maxEnd,
                        Math.max(selectedAudioClip.start + 0.1, Number(e.target.value))
                      );
                      handleUpdateCustomAudioClip(selectedAudioClip.id, {
                        end: Number(nextEnd.toFixed(3)),
                      });
                    }}
                    className="mt-0.5 w-full bg-transparent font-mono text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
                <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                  <span>Clip Volume</span>
                  <span className="font-mono text-indigo-300">
                    {Math.round(selectedAudioClip.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={selectedAudioClip.volume}
                  onChange={(e) =>
                    handleUpdateCustomAudioClip(selectedAudioClip.id, {
                      volume: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-400"
                />
              </div>
            </div>
          ) : selectedClip ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  Caption Text
                </label>
                <textarea
                  rows={2}
                  value={selectedClip.text}
                  onChange={(e) => handleUpdateClip(selectedClip.id, { text: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateClip(selectedClip.id, {
                      track: selectedClip.track === 0 ? 1 : 0,
                      customY: selectedClip.track === 0 ? 20 : 76,
                    })
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowUpDown className="h-3 w-3 text-emerald-400" />
                  Move to {selectedClip.track === 0 ? 'Track 2 (Overlap)' : 'Track 1'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteClip(selectedClip.id)}
                  title="Delete clip"
                  className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2">
                  <span className="block text-[10px] text-slate-400">Start (s)</span>
                  <input
                    type="number"
                    step={0.05}
                    min={0}
                    value={selectedClip.start}
                    onChange={(e) =>
                      handleUpdateClip(selectedClip.id, {
                        start: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="mt-0.5 w-full bg-transparent font-mono text-xs text-white focus:outline-none"
                  />
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2">
                  <span className="block text-[10px] text-slate-400">End (s)</span>
                  <input
                    type="number"
                    step={0.05}
                    min={0.1}
                    value={selectedClip.end}
                    onChange={(e) =>
                      handleUpdateClip(selectedClip.id, {
                        end: Math.max(selectedClip.start + 0.1, Number(e.target.value)),
                      })
                    }
                    className="mt-0.5 w-full bg-transparent font-mono text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              {/* X/Y Drag Coordinates */}
              {(() => {
                const xy = getClipXY(selectedClip);
                return (
                  <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Move className="h-3 w-3 text-amber-400" />
                        Position on Video
                      </span>
                      <span className="font-mono text-[10px] text-amber-300">
                        {xy.x.toFixed(0)}%, {xy.y.toFixed(0)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="range"
                        min={8}
                        max={92}
                        value={xy.x}
                        onChange={(e) =>
                          handleUpdateClip(selectedClip.id, {
                            customX: Number(e.target.value),
                            customY: xy.y,
                          })
                        }
                        className="w-full accent-amber-400"
                      />
                      <input
                        type="range"
                        min={8}
                        max={88}
                        value={xy.y}
                        onChange={(e) =>
                          handleUpdateClip(selectedClip.id, {
                            customX: xy.x,
                            customY: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateClip(selectedClip.id, { customX: 50, customY: xy.y })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-slate-800 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        <AlignHorizontalJustifyCenter className="h-3 w-3" />
                        Center X
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateClip(selectedClip.id, {
                            customX: 50,
                            customY: selectedClip.track === 1 ? 20 : 76,
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-slate-800 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
              Click any caption block on Track 1 or Track 2 below to edit text, move between tracks, or adjust timing.
            </div>
          )}

          {/* Global Style & Sync */}
          <div className="border-t border-slate-800 pt-3 space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-400" />
              Global Caption Style & Sync
            </h4>

            <div>
              <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                <span>Font Size</span>
                <span className="font-mono">{captionStyle.fontSize}px</span>
              </div>
              <input
                type="range"
                min={42}
                max={110}
                step={2}
                value={captionStyle.fontSize}
                onChange={(e) =>
                  onChangeCaptionStyle({ ...captionStyle, fontSize: Number(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
              <label className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={captionStyle.primaryColor}
                  onChange={(e) =>
                    onChangeCaptionStyle({ ...captionStyle, primaryColor: e.target.value })
                  }
                  className="h-6 w-6 rounded border border-slate-700 bg-transparent"
                />
                Highlight
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={captionStyle.secondaryColor}
                  onChange={(e) =>
                    onChangeCaptionStyle({ ...captionStyle, secondaryColor: e.target.value })
                  }
                  className="h-6 w-6 rounded border border-slate-700 bg-transparent"
                />
                Base
              </label>
              <button
                type="button"
                onClick={() =>
                  onChangeCaptionStyle({
                    ...captionStyle,
                    boxStyle: captionStyle.boxStyle === 'boxed' ? 'outline' : 'boxed',
                  })
                }
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-semibold hover:bg-slate-800 cursor-pointer"
              >
                {captionStyle.boxStyle === 'boxed' ? 'Pill Box' : 'Outlined'}
              </button>
            </div>

            <div>
              <p className="mb-1 text-[10px] text-slate-400">Shift all captions:</p>
              <div className="grid grid-cols-4 gap-1">
                {[-0.1, -0.05, 0.05, 0.1].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => shiftAllCaptions(delta)}
                    className="rounded border border-slate-700 bg-slate-900 py-1 font-mono text-[10px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    {delta > 0 ? `+${delta}s` : `${delta}s`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* BOTTOM PINNED INTERACTIVE MULTI-TRACK TIMELINE */}
      <section className="h-[278px] shrink-0 border-t border-slate-800 bg-[#111319] flex flex-col">
        {/* Timeline Controls Header */}
        <div className="h-9 shrink-0 border-b border-slate-800 bg-[#151821] px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Layers className="h-3.5 w-3.5 text-amber-400" />
            <span className="font-semibold text-slate-200">Timeline</span>
            <span className="hidden lg:inline text-slate-500">
              • Drag blocks to move • Drag edges to trim • Upload custom audio on A2
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onUploadCustomAudio && (
              <label className="inline-flex items-center gap-1 rounded bg-indigo-500/20 border border-indigo-400/30 px-2 py-1 text-[10px] font-semibold text-indigo-300 hover:bg-indigo-500/30 cursor-pointer">
                {uploadingCustomAudio ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Upload className="h-3 w-3" />
                )}
                + Upload Audio (A2)
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadAudioToTrack(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => handleAddCaptionClip(0)}
              className="rounded bg-slate-800 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-slate-700 cursor-pointer"
            >
              + Caption T1
            </button>
            <button
              type="button"
              onClick={() => handleAddCaptionClip(1)}
              className="rounded bg-slate-800 px-2 py-1 text-[10px] font-semibold text-purple-300 hover:bg-slate-700 cursor-pointer"
            >
              + Overlap T2
            </button>
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-800">
              <ZoomIn className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="range"
                min={45}
                max={220}
                value={scaleWidth}
                onChange={(e) => setScaleWidth(Number(e.target.value))}
                className="w-20 accent-amber-400"
              />
            </div>
          </div>
        </div>

        {/* Left Track Selectors + Right @xzdarcy/react-timeline-editor */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Track Controls (aligned with 28px ruler + 4px margin + 40px rows) */}
          <div className="w-44 shrink-0 border-r border-slate-800 bg-[#151821] select-none">
            <div className="h-[32px] border-b border-slate-800 px-3 flex items-center text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Tracks
            </div>

            {/* Row 0: Scenes */}
            <div
              onClick={() => setSelectedTrack('scenes')}
              className={`h-[40px] border-b border-slate-800/80 px-2.5 flex items-center justify-between cursor-pointer ${
                selectedTrack === 'scenes' ? 'bg-amber-400/10 text-amber-300' : 'text-slate-300 hover:bg-slate-800/50'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                <Film className="h-3.5 w-3.5 text-amber-400" />
                Scenes (V1)
              </span>
            </div>

            {/* Row 1: Voice */}
            <div
              onClick={() => setSelectedTrack('voice')}
              className={`h-[40px] border-b border-slate-800/80 px-2.5 flex items-center justify-between cursor-pointer ${
                selectedTrack === 'voice' ? 'bg-sky-400/10 text-sky-300' : 'text-slate-300 hover:bg-slate-800/50'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                Voice (A1)
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMuted((m) => !m);
                }}
                className="rounded p-1 hover:bg-slate-700 cursor-pointer"
                title={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? <VolumeX className="h-3 w-3 text-red-400" /> : <Volume2 className="h-3 w-3 text-slate-400" />}
              </button>
            </div>

            {/* Row 2: Captions 1 (T1) */}
            <div
              onClick={() => setSelectedTrack('cap0')}
              className={`h-[40px] border-b border-slate-800/80 px-2.5 flex items-center justify-between cursor-pointer ${
                selectedTrack === 'cap0' ? 'bg-emerald-400/10 text-emerald-300' : 'text-slate-300 hover:bg-slate-800/50'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                <Type className="h-3.5 w-3.5 text-emerald-400" />
                Captions 1
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddCaptionClip(0);
                  }}
                  title="Add caption on Track 1"
                  className="rounded p-1 hover:bg-slate-700 cursor-pointer"
                >
                  <Plus className="h-3 w-3 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowTrack0((v) => !v);
                  }}
                  title={showTrack0 ? 'Hide Track 1' : 'Show Track 1'}
                  className="rounded p-1 hover:bg-slate-700 cursor-pointer"
                >
                  {showTrack0 ? <Eye className="h-3 w-3 text-slate-400" /> : <EyeOff className="h-3 w-3 text-red-400" />}
                </button>
              </div>
            </div>

            {/* Row 3: Captions 2 (T2 - Overlapping) */}
            <div
              onClick={() => setSelectedTrack('cap1')}
              className={`h-[40px] border-b border-slate-800/80 px-2.5 flex items-center justify-between cursor-pointer ${
                selectedTrack === 'cap1' ? 'bg-purple-400/10 text-purple-300' : 'text-slate-300 hover:bg-slate-800/50'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                <Type className="h-3.5 w-3.5 text-purple-400" />
                Captions 2
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddCaptionClip(1);
                  }}
                  title="Add overlapping caption on Track 2"
                  className="rounded p-1 hover:bg-slate-700 cursor-pointer"
                >
                  <Plus className="h-3 w-3 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowTrack1((v) => !v);
                  }}
                  title={showTrack1 ? 'Hide Track 2' : 'Show Track 2'}
                  className="rounded p-1 hover:bg-slate-700 cursor-pointer"
                >
                  {showTrack1 ? <Eye className="h-3 w-3 text-slate-400" /> : <EyeOff className="h-3 w-3 text-red-400" />}
                </button>
              </div>
            </div>

            {/* Row 4: My Audio (A2 - User Uploaded SFX/Music/Voiceover) */}
            <div
              onClick={() => setSelectedTrack('customAudio')}
              className={`h-[40px] border-b border-slate-800/80 px-2.5 flex items-center justify-between cursor-pointer ${
                selectedTrack === 'customAudio' ? 'bg-indigo-400/10 text-indigo-300' : 'text-slate-300 hover:bg-slate-800/50'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                <Music className="h-3.5 w-3.5 text-indigo-400" />
                My Audio (A2)
              </span>
              <div className="flex items-center gap-0.5">
                {onUploadCustomAudio && (
                  <label
                    onClick={(e) => e.stopPropagation()}
                    title="Upload custom audio or SFX onto My Audio track"
                    className="rounded p-1 hover:bg-slate-700 cursor-pointer"
                  >
                    {uploadingCustomAudio ? (
                      <Loader2 className="h-3 w-3 animate-spin text-indigo-300" />
                    ) : (
                      <Plus className="h-3 w-3 text-indigo-300" />
                    )}
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadAudioToTrack(f);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMuteCustomTrack((m) => !m);
                  }}
                  title={muteCustomTrack ? 'Unmute My Audio track' : 'Mute My Audio track'}
                  className="rounded p-1 hover:bg-slate-700 cursor-pointer"
                >
                  {muteCustomTrack ? (
                    <VolumeX className="h-3 w-3 text-red-400" />
                  ) : (
                    <Volume2 className="h-3 w-3 text-slate-400" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* @xzdarcy/react-timeline-editor */}
          <div className="flex-1 min-w-0 h-full capcut-timeline">
            <Timeline
              ref={timelineStateRef}
              editorData={editorData}
              effects={TIMELINE_EFFECTS}
              scale={1}
              scaleSplitCount={5}
              scaleWidth={scaleWidth}
              startLeft={14}
              rowHeight={40}
              minScaleCount={Math.max(12, Math.ceil(totalDuration) + 3)}
              gridSnap={true}
              dragLine={true}
              autoScroll={true}
              onChange={handleTimelineChange}
              onClickTimeArea={(time) => {
                seekTo(time);
                return true;
              }}
              onCursorDrag={(time) => {
                seekTo(time);
              }}
              onClickActionOnly={(_, { action, row }) => {
                if (row.id === 'row-cap-0' || row.id === 'row-cap-1') {
                  setSelectedAudioClipId(null);
                  setSelectedClipId(action.id);
                  setSelectedTrack(row.id === 'row-cap-1' ? 'cap1' : 'cap0');
                  seekTo(action.start);
                } else if (row.id === 'row-custom-audio') {
                  setSelectedAudioClipId(action.id);
                  setSelectedTrack('customAudio');
                  seekTo(action.start);
                } else {
                  setSelectedTrack(row.id === 'row-voice' ? 'voice' : 'scenes');
                  seekTo(action.start);
                }
              }}
              getScaleRender={(scale) => <span>{scale}s</span>}
              getActionRender={(action, row) => {
                if (row.id === 'row-scenes') {
                  const num = Number(action.id.replace('scene_', ''));
                  const sc = timelineScenes.find((s) => s.scene_number === num);
                  const isVid = sc?.media?.mediaType === 'video';
                  const isAct = activeScene?.scene_number === num;
                  return (
                    <div
                      className={`h-full w-full rounded-md border px-2 flex items-center justify-between text-[10px] font-bold overflow-hidden ${
                        isAct
                          ? 'border-amber-400 bg-amber-400/25 text-amber-200'
                          : 'border-slate-700 bg-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        {isVid ? (
                          <Film className="h-3 w-3 shrink-0 text-amber-400" />
                        ) : (
                          <ImageIcon className="h-3 w-3 shrink-0 text-slate-400" />
                        )}
                        Scene {num}
                      </span>
                      <span className="font-mono text-[9px] opacity-70">
                        {(action.end - action.start).toFixed(1)}s
                      </span>
                    </div>
                  );
                }

                if (row.id === 'row-voice') {
                  const num = Number(action.id.replace('voice_', ''));
                  const sc = timelineScenes.find((s) => s.scene_number === num);
                  const isClipAudio = sc?.source === 'video';
                  const isCustomAudio = sc?.source === 'custom';
                  return (
                    <div
                      className={`h-full w-full rounded-md border px-2 flex items-center text-[10px] font-semibold overflow-hidden ${
                        isClipAudio
                          ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200'
                          : isCustomAudio
                          ? 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200'
                          : sc?.source === 'mix'
                          ? 'border-purple-500/40 bg-purple-500/20 text-purple-200'
                          : 'border-sky-500/40 bg-sky-500/20 text-sky-200'
                      }`}
                    >
                      <span className="truncate">
                        {isClipAudio
                          ? `Clip Audio ${num}`
                          : isCustomAudio
                          ? `Custom ${num}`
                          : `Voice ${num}`}
                      </span>
                    </div>
                  );
                }

                if (row.id === 'row-custom-audio') {
                  const ca = customAudioClips.find((c) => c.id === action.id);
                  const isSel = selectedAudioClipId === action.id;
                  return (
                    <div
                      className={`h-full w-full rounded-md border px-2.5 flex items-center justify-between gap-1 text-[10px] font-semibold overflow-hidden cursor-grab active:cursor-grabbing ${
                        isSel
                          ? 'border-amber-400 bg-indigo-500/35 text-white ring-1 ring-amber-400'
                          : 'border-indigo-500/50 bg-indigo-500/25 text-indigo-100'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <Music className="h-3 w-3 shrink-0 text-indigo-300" />
                        <span className="truncate">{ca?.label || 'Custom Audio'}</span>
                      </span>
                      <span className="font-mono text-[9px] opacity-80 shrink-0">
                        {Math.round((ca?.volume ?? 1) * 100)}%
                      </span>
                    </div>
                  );
                }

                const clip = captionClips.find((c) => c.id === action.id);
                const isSel = !selectedAudioClipId && selectedClip?.id === action.id;
                const isT2 = row.id === 'row-cap-1';
                return (
                  <div
                    className={`h-full w-full rounded-md border px-2.5 flex items-center text-[10px] font-semibold overflow-hidden cursor-grab active:cursor-grabbing ${
                      isSel
                        ? 'border-amber-400 bg-amber-400/25 text-white ring-1 ring-amber-400'
                        : isT2
                        ? 'border-purple-500/50 bg-purple-500/25 text-purple-100'
                        : 'border-emerald-500/50 bg-emerald-500/25 text-emerald-100'
                    }`}
                  >
                    <span className="truncate">{clip?.text || 'Caption'}</span>
                  </div>
                );
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
