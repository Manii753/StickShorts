'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { Timeline, type TimelineState } from '@xzdarcy/react-timeline-editor';
import {
  Copy,
  Eye,
  EyeOff,
  Film,
  Lock,
  Magnet,
  Maximize2,
  Mic,
  Music,
  Plus,
  Redo2,
  Scissors,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Loader2,
  Diamond,
  Gauge,
  Sparkles,
} from 'lucide-react';
import type { CaptionClip, CustomAudioClip } from '@/../lib/index';
import { useWaveform } from './hooks';
import { cx, IconButton } from './ui';
import { clamp, formatTimecode, mediaUrl, round3, type TimelineScene, type TimeStore, useTime } from './utils';

type TimelineRow = React.ComponentProps<typeof Timeline>['editorData'][number];
type TimelineAction = TimelineRow['actions'][number];

export type Selection =
  | { kind: 'scene'; id: number }
  | { kind: 'caption'; id: string }
  | { kind: 'audio'; id: string }
  | null;

export interface TrackState {
  show0: boolean;
  show1: boolean;
  muteVoice: boolean;
  muteA2: boolean;
  lock0: boolean;
  lock1: boolean;
  lockA2: boolean;
}

const ROW = { scenes: 64, voice: 44, cap: 34, audio: 44 };
const EFFECTS = {
  scene: { id: 'scene', name: 'Scene' },
  voice: { id: 'voice', name: 'Voice' },
  cap0: { id: 'cap0', name: 'Captions' },
  cap1: { id: 'cap1', name: 'Titles' },
  customAudio: { id: 'customAudio', name: 'Audio' },
};

function Waveform({ url, offset = 0, span, color }: { url: string | null; offset?: number; span?: number; color: string }) {
  const data = useWaveform(url);
  const path = useMemo(() => {
    if (!data) return '';
    const perSec = data.peaks.length / Math.max(0.01, data.duration);
    const from = Math.floor(offset * perSec);
    const to = Math.min(data.peaks.length, Math.ceil((offset + (span ?? data.duration)) * perSec));
    const slice = data.peaks.slice(from, Math.max(from + 1, to));
    let d = '';
    slice.forEach((p, i) => {
      const h = Math.max(2, p * 92);
      d += `M${i + 0.5} ${50 - h / 2}V${50 + h / 2}`;
    });
    return { d, n: slice.length };
  }, [data, offset, span]);
  if (!path) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${path.n} 100`} preserveAspectRatio="none">
      <path d={path.d} stroke={color} strokeWidth={0.62} vectorEffect="non-scaling-stroke" fill="none" />
    </svg>
  );
}

function PlayheadTimecode({ store, fps }: { store: TimeStore; fps: number }) {
  const t = useTime(store);
  return <span className="font-mono text-[11px] tabular-nums text-[var(--st-text)]">{formatTimecode(t, fps)}</span>;
}

interface TimelinePanelProps {
  store: TimeStore;
  fps: number;
  height: number;
  scenes: TimelineScene[];
  captionClips: CaptionClip[];
  customAudioClips: CustomAudioClip[];
  totalDuration: number;
  projectName: string;
  mediaBust: number;
  posters: Record<string, string | null>;
  selection: Selection;
  activeSceneNumber: number | null;
  tracks: TrackState;
  onTracks: (patch: Partial<TrackState>) => void;
  scaleWidth: number;
  onScaleWidth: (v: number) => void;
  snap: boolean;
  onSnap: (v: boolean) => void;
  timelineRef: React.MutableRefObject<TimelineState | null>;
  onSelect: (sel: Selection) => void;
  onSeek: (t: number) => void;
  onBeginEdit: () => void;
  onRowsChange: (rows: TimelineRow[]) => void;
  onAddCaption: (track: 0 | 1) => void;
  onUploadAudio?: (file: File) => void;
  uploadingAudio: boolean;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onSplit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  canSplit: boolean;
  canDelete: boolean;
  /** keep the playhead in view while playing */
  follow: boolean;
}

function TimelinePanel(props: TimelinePanelProps) {
  const {
    store,
    fps,
    height,
    scenes,
    captionClips,
    customAudioClips,
    totalDuration,
    projectName,
    mediaBust,
    posters,
    selection,
    activeSceneNumber,
    tracks,
    onTracks,
    scaleWidth,
    onScaleWidth,
    snap,
    onSnap,
    timelineRef,
    onSelect,
    onSeek,
    onBeginEdit,
    onRowsChange,
    onAddCaption,
    onUploadAudio,
    uploadingAudio,
    onUndo,
    onRedo,
    canUndo,
    canRedo,
    onSplit,
    onDelete,
    onDuplicate,
    canSplit,
    canDelete,
    follow,
  } = props;

  const areaRef = useRef<HTMLDivElement | null>(null);
  const scrollLeftRef = useRef(0);

  // Page the timeline along with the playhead during playback.
  useEffect(() => {
    if (!follow) return;
    return store.subscribe(() => {
      const w = areaRef.current?.clientWidth || 0;
      if (!w) return;
      const x = 16 + store.get() * scaleWidth;
      const left = scrollLeftRef.current;
      if (x > left + w - 48 || x < left) timelineRef.current?.setScrollLeft(Math.max(0, x - 64));
    });
  }, [follow, store, scaleWidth, timelineRef]);

  const selCaption = selection?.kind === 'caption' ? selection.id : null;
  const selAudio = selection?.kind === 'audio' ? selection.id : null;
  const selScene = selection?.kind === 'scene' ? selection.id : null;

  const editorData: TimelineRow[] = useMemo(
    () => [
      {
        id: 'row-scenes',
        rowHeight: ROW.scenes,
        actions: scenes.map((sc) => ({
          id: `scene_${sc.scene_number}`,
          start: sc.startTime,
          end: sc.endTime,
          effectId: 'scene',
          movable: false,
          flexible: false,
        })),
      },
      {
        id: 'row-voice',
        rowHeight: ROW.voice,
        actions: scenes.map((sc) => ({
          id: `voice_${sc.scene_number}`,
          start: sc.startTime,
          end: sc.endTime,
          effectId: 'voice',
          movable: false,
          flexible: false,
        })),
      },
      {
        id: 'row-cap-0',
        rowHeight: ROW.cap,
        actions: captionClips
          .filter((c) => c.track === 0)
          .map((c) => ({ id: c.id, start: c.start, end: c.end, effectId: 'cap0', movable: !tracks.lock0, flexible: !tracks.lock0 })),
      },
      {
        id: 'row-cap-1',
        rowHeight: ROW.cap,
        actions: captionClips
          .filter((c) => c.track === 1)
          .map((c) => ({ id: c.id, start: c.start, end: c.end, effectId: 'cap1', movable: !tracks.lock1, flexible: !tracks.lock1 })),
      },
      {
        id: 'row-custom-audio',
        rowHeight: ROW.audio,
        actions: customAudioClips.map((ca) => ({
          id: ca.id,
          start: ca.start,
          end: ca.end,
          effectId: 'customAudio',
          movable: !tracks.lockA2,
          flexible: !tracks.lockA2,
        })),
      },
    ],
    [scenes, captionClips, customAudioClips, tracks.lock0, tracks.lock1, tracks.lockA2]
  );

  const fitToView = useCallback(() => {
    const w = areaRef.current?.clientWidth || 800;
    onScaleWidth(clamp((w - 60) / Math.max(1, totalDuration), 20, 400));
  }, [onScaleWidth, totalDuration]);

  // Ctrl / Cmd + wheel zooms the timeline
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      onScaleWidth(clamp(scaleWidth * (e.deltaY > 0 ? 0.9 : 1.1), 20, 400));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scaleWidth, onScaleWidth]);

  const actionRender = (action: TimelineAction, row: TimelineRow) => {
    if (row.id === 'row-scenes') {
      const num = Number(action.id.replace('scene_', ''));
      const sc = scenes.find((s) => s.scene_number === num);
      if (!sc) return null;
      const src = sc.media?.exists && sc.media.filename ? mediaUrl(projectName, 'images', sc.media.filename, mediaBust) : null;
      const thumb = src ? (sc.isVideo ? posters[src] : src) : null;
      const isSel = selScene === num;
      const isAct = activeSceneNumber === num;
      const hasFilter = sc.edit.filter !== 'none' || sc.edit.brightness || sc.edit.contrast || sc.edit.saturation || sc.edit.warmth;
      return (
        <div
          className={cx(
            'group relative h-full w-full overflow-hidden rounded-[6px] bg-[#1b1c22] transition-shadow',
            isSel ? 'ring-2 ring-[var(--st-accent)]' : isAct ? 'ring-1 ring-white/40' : 'ring-1 ring-white/10'
          )}
        >
          {thumb && (
            <div
              className="absolute inset-0 opacity-90"
              style={{ backgroundImage: `url("${thumb}")`, backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x', backgroundColor: '#fff' }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/30" />
          <div className="absolute left-1.5 right-1.5 top-1 flex items-center justify-between gap-1">
            <span className="inline-flex min-w-0 items-center gap-1 truncate text-[10px] font-semibold text-white drop-shadow">
              {sc.isVideo ? <Film className="h-3 w-3 shrink-0" /> : null}
              Scene {num}
            </span>
            {sc.isVideo && Math.abs(sc.edit.speed - 1) > 0.01 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-black/60 px-1 text-[9px] font-bold text-sky-300">
                <Gauge className="h-2.5 w-2.5" />
                {sc.edit.speed}x
              </span>
            )}
          </div>
          <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between gap-1">
            <span className="inline-flex min-w-0 items-center gap-1 truncate text-[9px] font-medium text-white/80">
              {sc.motionEnabled && sc.animation !== 'static' && <Sparkles className="h-2.5 w-2.5 shrink-0 text-[var(--st-accent)]" />}
              {hasFilter ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-fuchsia-400" /> : null}
            </span>
            <span className="font-mono text-[9px] text-white/80">{(action.end - action.start).toFixed(1)}s</span>
          </div>
          {sc.index > 0 && sc.transition && sc.transition !== 'cut' && (
            <span className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-[var(--st-accent)] p-[2px] text-[#14110a] shadow">
              <Diamond className="h-2.5 w-2.5" />
            </span>
          )}
        </div>
      );
    }

    if (row.id === 'row-voice') {
      const num = Number(action.id.replace('voice_', ''));
      const sc = scenes.find((s) => s.scene_number === num);
      const url = sc?.audioFile ? mediaUrl(projectName, 'audio', sc.audioFile, mediaBust) : null;
      const isClip = sc?.source === 'video';
      const tone = isClip ? '#34d399' : sc?.source === 'custom' ? '#a78bfa' : '#38bdf8';
      return (
        <div
          className="relative h-full w-full overflow-hidden rounded-[6px] ring-1 ring-inset"
          style={{ background: `${tone}1f`, ['--tw-ring-color' as string]: `${tone}55` }}
        >
          <Waveform url={url} color={`${tone}`} />
          <span className="absolute left-1.5 top-0.5 text-[9.5px] font-semibold" style={{ color: tone }}>
            {isClip ? `Clip audio ${num}` : sc?.source === 'custom' ? `Custom ${num}` : `Voice ${num}`}
          </span>
        </div>
      );
    }

    if (row.id === 'row-custom-audio') {
      const ca = customAudioClips.find((c) => c.id === action.id);
      const isSel = selAudio === action.id;
      const url = ca ? mediaUrl(projectName, 'audio', ca.filename, mediaBust) : null;
      return (
        <div
          className={cx(
            'relative h-full w-full overflow-hidden rounded-[6px] bg-violet-500/15 ring-inset',
            isSel ? 'ring-2 ring-[var(--st-accent)]' : 'ring-1 ring-violet-400/40'
          )}
        >
          <Waveform url={url} offset={ca?.offset || 0} span={ca ? ca.end - ca.start : undefined} color="#a78bfa" />
          <span className="absolute left-1.5 top-0.5 inline-flex max-w-[calc(100%-12px)] items-center gap-1 truncate text-[9.5px] font-semibold text-violet-200">
            <Music className="h-2.5 w-2.5 shrink-0" />
            {ca?.label || 'Audio'}
          </span>
        </div>
      );
    }

    const clip = captionClips.find((c) => c.id === action.id);
    const isSel = selCaption === action.id;
    const isT2 = row.id === 'row-cap-1';
    return (
      <div
        className={cx(
          'flex h-full w-full items-center overflow-hidden rounded-[6px] px-2 text-[10.5px] font-semibold ring-inset',
          isT2 ? 'bg-fuchsia-500/20 text-fuchsia-100' : 'bg-amber-400/15 text-amber-100',
          isSel ? 'ring-2 ring-[var(--st-accent)]' : isT2 ? 'ring-1 ring-fuchsia-400/40' : 'ring-1 ring-amber-300/35'
        )}
      >
        <Type className="mr-1 h-3 w-3 shrink-0 opacity-70" />
        <span className="truncate">{clip?.text || 'Caption'}</span>
      </div>
    );
  };

  const header = (
    opts: {
      icon: React.ComponentType<{ className?: string }>;
      label: string;
      color: string;
      h: number;
      active: boolean;
      onClick?: () => void;
    },
    actions?: React.ReactNode
  ) => (
    <div
      onClick={opts.onClick}
      className={cx(
        'group flex items-center justify-between gap-1 border-b border-[var(--st-border)] pl-2.5 pr-1.5',
        opts.onClick && 'cursor-pointer',
        opts.active ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
      )}
      style={{ height: opts.h }}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md" style={{ background: `${opts.color}22`, color: opts.color }}>
          <opts.icon className="h-3 w-3" />
        </span>
        <span className="truncate text-[11px] font-medium text-[var(--st-text)]">{opts.label}</span>
      </span>
      <span className="flex items-center opacity-70 transition group-hover:opacity-100">{actions}</span>
    </div>
  );

  const miniBtn = (label: string, Icon: React.ComponentType<{ className?: string }>, onClick: () => void, danger = false) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cx(
        'rounded p-1 hover:bg-white/10 cursor-pointer',
        danger ? 'text-red-400' : 'text-[var(--st-muted)] hover:text-[var(--st-text)]'
      )}
    >
      <Icon className="h-3 w-3" />
    </button>
  );

  return (
    <section className="flex shrink-0 flex-col border-t border-[var(--st-border)] bg-[var(--st-panel)]" style={{ height }}>
      {/* Toolbar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--st-border)] px-2">
        <div className="flex items-center gap-0.5">
          <IconButton icon={Undo2} label="Undo" shortcut="⌘Z" onClick={onUndo} disabled={!canUndo} size="sm" />
          <IconButton icon={Redo2} label="Redo" shortcut="⇧⌘Z" onClick={onRedo} disabled={!canRedo} size="sm" />
          <div className="mx-1.5 h-4 w-px bg-white/10" />
          <IconButton icon={Scissors} label="Split at playhead" shortcut="S" onClick={onSplit} disabled={!canSplit} size="sm" />
          <IconButton icon={Copy} label="Duplicate" shortcut="⌘D" onClick={onDuplicate} disabled={!canDelete} size="sm" />
          <IconButton icon={Trash2} label="Delete" shortcut="Del" onClick={onDelete} disabled={!canDelete} size="sm" tone="danger" />
          <div className="mx-1.5 h-4 w-px bg-white/10" />
          <IconButton icon={Magnet} label={snap ? 'Snapping on' : 'Snapping off'} onClick={() => onSnap(!snap)} active={snap} size="sm" />
          <div className="mx-1.5 h-4 w-px bg-white/10" />
          <button
            type="button"
            onClick={() => onAddCaption(0)}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-[var(--st-muted)] hover:bg-white/[0.06] hover:text-[var(--st-text)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Caption
          </button>
          <button
            type="button"
            onClick={() => onAddCaption(1)}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-[var(--st-muted)] hover:bg-white/[0.06] hover:text-[var(--st-text)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Title
          </button>
        </div>

        <div className="hidden md:block">
          <PlayheadTimecode store={store} fps={fps} />
        </div>

        <div className="flex items-center gap-1">
          <IconButton icon={ZoomOut} label="Zoom out" shortcut="−" onClick={() => onScaleWidth(clamp(scaleWidth / 1.25, 20, 400))} size="sm" />
          <input
            type="range"
            min={20}
            max={400}
            value={scaleWidth}
            onChange={(e) => onScaleWidth(Number(e.target.value))}
            aria-label="Timeline zoom"
            className="st-range w-24"
            style={{ ['--pct' as string]: `${((scaleWidth - 20) / 380) * 100}%` }}
          />
          <IconButton icon={ZoomIn} label="Zoom in" shortcut="+" onClick={() => onScaleWidth(clamp(scaleWidth * 1.25, 20, 400))} size="sm" />
          <IconButton icon={Maximize2} label="Fit timeline" onClick={fitToView} size="sm" />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Track headers */}
        <div className="w-[168px] shrink-0 select-none overflow-hidden border-r border-[var(--st-border)] bg-[var(--st-panel-2)]">
          <div className="flex h-[32px] items-center border-b border-[var(--st-border)] px-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--st-faint)]">
            Tracks
          </div>
          {header({ icon: Film, label: 'Video', color: '#f5c542', h: ROW.scenes, active: Boolean(selScene) })}
          {header(
            { icon: Mic, label: 'Voiceover', color: '#38bdf8', h: ROW.voice, active: false },
            miniBtn(tracks.muteVoice ? 'Unmute voice' : 'Mute voice', tracks.muteVoice ? VolumeX : Volume2, () => onTracks({ muteVoice: !tracks.muteVoice }), tracks.muteVoice)
          )}
          {header(
            { icon: Type, label: 'Captions', color: '#fbbf24', h: ROW.cap, active: false },
            <>
              {miniBtn('Add caption', Plus, () => onAddCaption(0))}
              {miniBtn(tracks.lock0 ? 'Unlock track' : 'Lock track', tracks.lock0 ? Lock : Unlock, () => onTracks({ lock0: !tracks.lock0 }), tracks.lock0)}
              {miniBtn(tracks.show0 ? 'Hide track' : 'Show track', tracks.show0 ? Eye : EyeOff, () => onTracks({ show0: !tracks.show0 }), !tracks.show0)}
            </>
          )}
          {header(
            { icon: Type, label: 'Titles', color: '#e879f9', h: ROW.cap, active: false },
            <>
              {miniBtn('Add title', Plus, () => onAddCaption(1))}
              {miniBtn(tracks.lock1 ? 'Unlock track' : 'Lock track', tracks.lock1 ? Lock : Unlock, () => onTracks({ lock1: !tracks.lock1 }), tracks.lock1)}
              {miniBtn(tracks.show1 ? 'Hide track' : 'Show track', tracks.show1 ? Eye : EyeOff, () => onTracks({ show1: !tracks.show1 }), !tracks.show1)}
            </>
          )}
          {header(
            { icon: Music, label: 'Audio', color: '#a78bfa', h: ROW.audio, active: Boolean(selAudio) },
            <>
              {onUploadAudio && (
                <label
                  onClick={(e) => e.stopPropagation()}
                  title="Add audio at playhead"
                  className="cursor-pointer rounded p-1 text-[var(--st-muted)] hover:bg-white/10 hover:text-[var(--st-text)]"
                >
                  {uploadingAudio ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadAudio(f);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              )}
              {miniBtn(tracks.lockA2 ? 'Unlock track' : 'Lock track', tracks.lockA2 ? Lock : Unlock, () => onTracks({ lockA2: !tracks.lockA2 }), tracks.lockA2)}
              {miniBtn(tracks.muteA2 ? 'Unmute track' : 'Mute track', tracks.muteA2 ? VolumeX : Volume2, () => onTracks({ muteA2: !tracks.muteA2 }), tracks.muteA2)}
            </>
          )}
        </div>

        {/* Timeline */}
        <div ref={areaRef} className="st-timeline min-w-0 flex-1">
          <Timeline
            ref={timelineRef}
            editorData={editorData}
            effects={EFFECTS}
            scale={1}
            scaleSplitCount={scaleWidth > 140 ? 10 : 5}
            scaleWidth={scaleWidth}
            startLeft={16}
            rowHeight={ROW.cap}
            minScaleCount={Math.max(10, Math.ceil(totalDuration) + 4)}
            gridSnap={snap}
            dragLine={snap}
            autoScroll
            onScroll={({ scrollLeft }) => {
              scrollLeftRef.current = scrollLeft;
            }}
            onChange={(rows) => onRowsChange(rows as TimelineRow[])}
            onActionMoveStart={() => onBeginEdit()}
            onActionResizeStart={() => onBeginEdit()}
            onClickTimeArea={(time) => {
              onSeek(time);
              return true;
            }}
            onCursorDrag={(time) => onSeek(time)}
            onClickRow={(_, { row, time }) => {
              if (row.id === 'row-scenes') return;
              onSeek(time);
            }}
            onClickActionOnly={(_, { action, row, time }) => {
              if (row.id === 'row-cap-0' || row.id === 'row-cap-1') {
                onSelect({ kind: 'caption', id: action.id });
              } else if (row.id === 'row-custom-audio') {
                onSelect({ kind: 'audio', id: action.id });
              } else {
                const num = Number(action.id.replace(/^(scene|voice)_/, ''));
                onSelect({ kind: 'scene', id: num });
              }
              onSeek(time);
            }}
            getScaleRender={(s) => <span>{Number.isInteger(s) ? `${s}s` : ''}</span>}
            getActionRender={actionRender}
          />
        </div>
      </div>
    </section>
  );
}

export default memo(TimelinePanel);

export function applyTimelineRows(
  rows: TimelineRow[],
  captionClips: CaptionClip[],
  customAudioClips: CustomAudioClip[]
): { captions: CaptionClip[]; audio: CustomAudioClip[]; changed: boolean } {
  const map = new Map<string, { start: number; end: number; track: 0 | 1 }>();
  for (const a of rows.find((r) => r.id === 'row-cap-0')?.actions || []) map.set(a.id, { start: a.start, end: a.end, track: 0 });
  for (const a of rows.find((r) => r.id === 'row-cap-1')?.actions || []) map.set(a.id, { start: a.start, end: a.end, track: 1 });
  let changed = false;

  const captions = captionClips.map((clip) => {
    const u = map.get(clip.id);
    if (!u) return clip;
    const start = round3(Math.max(0, u.start));
    const end = round3(Math.max(start + 0.1, u.end));
    if (Math.abs(start - clip.start) < 1e-4 && Math.abs(end - clip.end) < 1e-4) return clip;
    changed = true;
    let words = clip.words;
    if (Array.isArray(clip.words) && clip.words.length > 0) {
      const ratio = Math.max(0.1, end - start) / Math.max(0.1, clip.end - clip.start);
      words = clip.words.map((w) => ({
        word: w.word,
        start: round3(start + (w.start - clip.start) * ratio),
        end: round3(start + (w.end - clip.start) * ratio),
      }));
    }
    return { ...clip, start, end, words };
  });

  const caMap = new Map((rows.find((r) => r.id === 'row-custom-audio')?.actions || []).map((a) => [a.id, a]));
  const audio = customAudioClips.map((ca) => {
    const u = caMap.get(ca.id);
    if (!u) return ca;
    let start = round3(Math.max(0, u.start));
    let offset = ca.offset || 0;
    const movedStart = Math.abs(start - ca.start) > 1e-4;
    const movedEnd = Math.abs(u.end - ca.end) > 1e-4;
    if (!movedStart && !movedEnd) return ca;
    changed = true;
    if (movedStart && !movedEnd) {
      // left-edge trim → advance the source offset
      offset = clamp(offset + (start - ca.start), 0, Math.max(0, ca.duration - 0.1));
      start = round3(ca.start + (offset - (ca.offset || 0)));
    }
    const maxEnd = start + Math.max(0.1, ca.duration - offset);
    const end = round3(Math.min(maxEnd, Math.max(start + 0.1, u.end)));
    return { ...ca, start, end, offset: round3(offset) };
  });

  return { captions, audio, changed };
}
