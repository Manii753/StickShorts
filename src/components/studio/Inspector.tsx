'use client';

/* eslint-disable @next/next/no-img-element */
import React, { memo, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  CircleAlert,
  Clapperboard,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Gauge,
  Layers,
  Maximize,
  Minimize,
  Music,
  Palette,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Wand2,
  Rewind,
  Volume2,
  MonitorPlay,
  Film,
  Captions,
} from 'lucide-react';
import {
  ANIMATION_CATEGORIES,
  ANIMATION_PRESETS,
  CAPTION_ANIMATIONS,
  CAPTION_FONT_OPTIONS,
  CAPTION_PRESETS,
  TRANSITION_PRESETS,
  VIDEO_AUDIO_MODES,
} from '@/../lib/constants.mjs';
import { FILTER_PRESETS, FIT_MODES, SPEED_PRESETS, resolveSceneEdit } from '@/../lib/edit.mjs';
import { DEFAULT_CUSTOM_MOTION, MOTION_EASINGS } from '@/../lib/motion.mjs';
import type {
  AnimationPresetId,
  CaptionClip,
  CaptionClipStyle,
  CaptionStyleConfig,
  CustomAudioClip,
  MotionKeyframe,
  ProjectScript,
  ProjectSummary,
  SceneEditConfig,
  SceneItem,
  TransitionPresetId,
  VideoSettingsConfig,
} from '@/../lib/index';
import { GradeFilterDef, useGradeFilter } from './SceneVisual';
import { useMediaDuration } from './hooks';
import type { Selection } from './TimelinePanel';
import {
  Button,
  ColorInput,
  cx,
  EmptyHint,
  Field,
  NumberField,
  Section,
  Segmented,
  Select,
  Slider,
  Toggle,
} from './ui';
import { clamp, formatClock, mediaUrl, round3, type TimelineScene } from './utils';

export type SceneTab = 'animation' | 'adjust' | 'canvas' | 'speed';

interface InspectorProps {
  selection: Selection;
  scenes: TimelineScene[];
  script: ProjectScript;
  summary: ProjectSummary;
  captionClips: CaptionClip[];
  customAudioClips: CustomAudioClip[];
  captionStyle: CaptionStyleConfig;
  videoSettings: VideoSettingsConfig;
  totalDuration: number;
  projectName: string;
  mediaBust: number;
  posters: Record<string, string | null>;
  sceneTab: SceneTab;
  onSceneTab: (t: SceneTab) => void;
  onSceneEdit: (sceneNumber: number, patch: Partial<SceneEditConfig>) => void;
  onSceneField: (sceneNumber: number, patch: Partial<SceneItem>) => void;
  onApplyToAll: (sceneNumber: number, what: 'animation' | 'grade' | 'canvas' | 'transition') => void;
  onCaptionChange: (id: string, patch: Partial<CaptionClip>) => void;
  onCaptionText: (id: string, text: string) => void;
  onCaptionStyleAll: (id: string) => void;
  onGlobalCaptionStyle: (next: CaptionStyleConfig) => void;
  onAudioChange: (id: string, patch: Partial<CustomAudioClip>) => void;
  onDelete: () => void;
  onSplit: () => void;
  onScript: (patch: Partial<ProjectScript>) => void;
  onVideoSettings: (patch: Partial<VideoSettingsConfig>) => void;
  getTime: () => number;
  onSeek: (t: number) => void;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`);

/* =================================================================== */

function Inspector(props: InspectorProps) {
  const { selection } = props;
  let title = 'Project';
  let subtitle = 'Canvas, defaults & export';
  let Icon: React.ComponentType<{ className?: string }> = Clapperboard;

  const scene = selection?.kind === 'scene' ? props.scenes.find((s) => s.scene_number === selection.id) : null;
  const caption = selection?.kind === 'caption' ? props.captionClips.find((c) => c.id === selection.id) : null;
  const audio = selection?.kind === 'audio' ? props.customAudioClips.find((c) => c.id === selection.id) : null;

  if (scene) {
    title = `Scene ${scene.scene_number}`;
    subtitle = `${scene.isVideo ? 'Video clip' : 'Photo'} · ${scene.duration.toFixed(1)}s`;
    Icon = scene.isVideo ? Film : Layers;
  } else if (caption) {
    title = caption.track === 1 ? 'Title text' : 'Caption';
    subtitle = `${formatClock(caption.start)} → ${formatClock(caption.end)}`;
    Icon = Type;
  } else if (audio) {
    title = audio.label || 'Audio clip';
    subtitle = `Music & SFX · ${(audio.end - audio.start).toFixed(1)}s`;
    Icon = Music;
  }

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-l border-[var(--st-border)] bg-[var(--st-panel)]">
      <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-[var(--st-border)] px-4">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-[var(--st-text)]">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight text-[var(--st-text)]">{title}</p>
          <p className="truncate text-[10.5px] text-[var(--st-faint)]">{subtitle}</p>
        </div>
      </div>
      <div className="st-scroll min-h-0 flex-1 overflow-y-auto">
        {scene ? (
          <SceneInspector {...props} scene={scene} />
        ) : caption ? (
          <CaptionInspector {...props} clip={caption} />
        ) : audio ? (
          <AudioInspector {...props} clip={audio} />
        ) : (
          <ProjectInspector {...props} />
        )}
      </div>
    </aside>
  );
}

export default memo(Inspector);

/* =================================================================== Scene */

function sceneThumb(props: InspectorProps, scene: TimelineScene) {
  const src = scene.media?.exists && scene.media.filename ? mediaUrl(props.projectName, 'images', scene.media.filename, props.mediaBust) : null;
  if (!src) return null;
  return scene.isVideo ? props.posters[src] || null : src;
}

function SceneInspector(props: InspectorProps & { scene: TimelineScene }) {
  const { scene, sceneTab, onSceneTab } = props;
  const tabs: Array<{ id: SceneTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'animation', label: 'Animate', icon: Sparkles },
    { id: 'adjust', label: 'Adjust', icon: Palette },
    { id: 'canvas', label: 'Frame', icon: Crop },
    ...(scene.isVideo ? [{ id: 'speed' as SceneTab, label: 'Speed', icon: Gauge }] : []),
  ];
  const tab = tabs.some((t) => t.id === sceneTab) ? sceneTab : 'animation';

  return (
    <div>
      <div className="sticky top-0 z-10 flex gap-1 border-b border-[var(--st-border)] bg-[var(--st-panel)] px-3 py-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onSceneTab(t.id)}
            className={cx(
              'flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10.5px] font-semibold transition cursor-pointer',
              tab === t.id ? 'bg-white/[0.08] text-[var(--st-text)]' : 'text-[var(--st-muted)] hover:bg-white/[0.04] hover:text-[var(--st-text)]'
            )}
          >
            <t.icon className={cx('h-3.5 w-3.5', tab === t.id && 'text-[var(--st-accent)]')} />
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'animation' && <AnimationTab {...props} />}
      {tab === 'adjust' && <AdjustTab {...props} />}
      {tab === 'canvas' && <CanvasTab {...props} />}
      {tab === 'speed' && scene.isVideo && <SpeedTab {...props} />}
    </div>
  );
}

function AnimationTab(props: InspectorProps & { scene: TimelineScene }) {
  const { scene, onSceneEdit, onSceneField, script, videoSettings, onApplyToAll, onVideoSettings } = props;
  const sceneAnim = scene.scene.animation || 'auto';
  const projectDefault = script.default_animation || 'auto';
  const effective = scene.animation;
  const isCustom = effective === 'custom';
  const preset = ANIMATION_PRESETS.find((p) => p.id === effective);
  const edit = scene.edit;
  const custom = edit.motion_custom || DEFAULT_CUSTOM_MOTION;
  const thumb = sceneThumb(props, scene);
  const globalIntensity = Number(videoSettings.motionIntensity ?? 1);

  const setPreset = (id: string) => {
    onSceneField(scene.scene_number, { animation: id as AnimationPresetId });
    if (id === 'custom' && !edit.motion_custom) onSceneEdit(scene.scene_number, { motion_custom: DEFAULT_CUSTOM_MOTION });
  };

  return (
    <>
      <Section title="Motion" icon={Sparkles}>
        <div className="flex items-center gap-3 rounded-xl bg-gradient-to-br from-[var(--st-accent-soft)] to-transparent p-3 ring-1 ring-inset ring-[var(--st-accent)]/20">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--st-accent)] text-[#14110a]">
            <Wand2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[var(--st-text)]">
              {scene.motionEnabled ? preset?.label || 'Static' : 'No motion (video plays as-is)'}
            </p>
            <p className="line-clamp-2 text-[10.5px] leading-snug text-[var(--st-muted)]">
              {sceneAnim === 'auto' ? `Inherits project default · ${preset?.description || ''}` : preset?.description}
            </p>
          </div>
        </div>
        <Field label="Preset">
          <Select value={sceneAnim} onChange={setPreset}>
            <option value="auto">
              {scene.isVideo ? 'None (play video as-is)' : `Project default (${ANIMATION_PRESETS.find((p) => p.id === projectDefault)?.shortLabel})`}
            </option>
            {ANIMATION_CATEGORIES.map((cat) => (
              <optgroup key={cat.id} label={cat.label}>
                {ANIMATION_PRESETS.filter((p) => p.category === cat.id && p.id !== 'auto').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        {scene.motionEnabled && effective !== 'static' && (
          <>
            <Slider
              label="Intensity"
              value={edit.motion_intensity ?? globalIntensity}
              min={0.3}
              max={2}
              step={0.05}
              defaultValue={globalIntensity}
              format={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => onSceneEdit(scene.scene_number, { motion_intensity: Math.abs(v - globalIntensity) < 0.01 ? null : v })}
            />
            <Field label="Easing">
              <Segmented
                size="sm"
                value={edit.motion_easing || 'preset'}
                onChange={(v) => onSceneEdit(scene.scene_number, { motion_easing: v === 'preset' ? null : (v as SceneEditConfig['motion_easing']) })}
                options={[{ value: 'preset', label: 'Auto' }, ...MOTION_EASINGS.map((e) => ({ value: e.id, label: e.label.replace('Ease ', ''), title: e.label }))]}
              />
            </Field>
          </>
        )}
        <Button size="sm" variant="ghost" onClick={() => onApplyToAll(scene.scene_number, 'animation')} className="w-full">
          Apply motion to all {scene.isVideo ? 'clips' : 'photos'}
        </Button>
      </Section>

      {isCustom && (
        <Section title="Keyframes" icon={Maximize}>
          <p className="-mt-1 text-[10.5px] leading-snug text-[var(--st-faint)]">
            Drag the frame to set where the camera starts and ends. Scroll on it to zoom.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {(['from', 'to'] as const).map((k) => (
              <KeyframeEditor
                key={k}
                label={k === 'from' ? 'Start' : 'End'}
                thumb={thumb}
                value={custom[k]}
                onJump={() => props.onSeek(k === 'from' ? scene.startTime + 0.001 : Math.max(scene.startTime, scene.endTime - 0.04))}
                onChange={(kf) =>
                  onSceneEdit(scene.scene_number, {
                    motion_custom: { ...custom, [k]: kf },
                  })
                }
              />
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="flex-1"
              onClick={() => onSceneEdit(scene.scene_number, { motion_custom: { from: custom.to, to: custom.from } })}
            >
              Swap
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="flex-1"
              onClick={() => onSceneEdit(scene.scene_number, { motion_custom: DEFAULT_CUSTOM_MOTION })}
            >
              Reset
            </Button>
          </div>
        </Section>
      )}

      {scene.index > 0 && (
        <Section title="Transition in" icon={Layers}>
          <Field label={`Into Scene ${scene.scene_number}`}>
            <Select
              value={scene.scene.transition || 'inherit'}
              onChange={(v) => onSceneField(scene.scene_number, { transition: v === 'inherit' ? undefined : (v as TransitionPresetId) })}
            >
              <option value="inherit">
                Project default ({TRANSITION_PRESETS.find((t) => t.id === (script.transition || 'cut'))?.label})
              </option>
              {TRANSITION_PRESETS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <Slider
            label="Blend duration (all)"
            value={Number(videoSettings.transitionDuration ?? 0.24)}
            min={0.12}
            max={0.5}
            step={0.02}
            defaultValue={0.24}
            format={(v) => `${v.toFixed(2)}s`}
            onChange={(v) => onVideoSettings({ transitionDuration: v })}
          />
          <Button size="sm" variant="ghost" className="w-full" onClick={() => onApplyToAll(scene.scene_number, 'transition')}>
            Use this transition everywhere
          </Button>
        </Section>
      )}
    </>
  );
}

function KeyframeEditor({
  label,
  thumb,
  value,
  onChange,
  onJump,
}: {
  label: string;
  thumb: string | null;
  value: MotionKeyframe;
  onChange: (kf: MotionKeyframe) => void;
  onJump: () => void;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; y: number; fx: number; fy: number } | null>(null);
  const w = 100 / value.zoom;
  const left = (100 - w) * value.x;
  const top = (100 - w) * value.y;

  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    drag.current = { x: e.clientX, y: e.clientY, fx: value.x, fy: value.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const free = 1 - 1 / value.zoom;
    if (free < 1e-3) return;
    const dx = (e.clientX - drag.current.x) / rect.width / free;
    const dy = (e.clientY - drag.current.y) / rect.height / free;
    onChange({ ...value, x: round3(clamp(drag.current.fx + dx, 0, 1)), y: round3(clamp(drag.current.fy + dy, 0, 1)) });
  };
  const onUp = () => {
    drag.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    onChange({ ...value, zoom: round3(clamp(value.zoom * (e.deltaY > 0 ? 0.95 : 1.05), 1, 4)) });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[var(--st-text)]">{label}</span>
        <button type="button" onClick={onJump} className="text-[10px] font-medium text-[var(--st-accent)] hover:underline cursor-pointer">
          Preview
        </button>
      </div>
      <div
        ref={boxRef}
        onWheel={onWheel}
        className="relative aspect-[9/16] w-full overflow-hidden rounded-lg bg-white ring-1 ring-white/10"
      >
        {thumb && <img src={thumb} alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain opacity-60" />}
        <div
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          className="absolute cursor-move touch-none rounded-[3px] ring-2 ring-[var(--st-accent)] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
          style={{ left: `${left}%`, top: `${top}%`, width: `${w}%`, height: `${w}%` }}
        >
          <span className="absolute left-1 top-1 rounded bg-[var(--st-accent)] px-1 font-mono text-[9px] font-bold text-[#14110a]">
            {value.zoom.toFixed(2)}x
          </span>
        </div>
      </div>
      <input
        type="range"
        min={1}
        max={4}
        step={0.01}
        value={value.zoom}
        aria-label={`${label} zoom`}
        onChange={(e) => onChange({ ...value, zoom: Number(e.target.value) })}
        className="st-range"
        style={{ ['--pct' as string]: `${((value.zoom - 1) / 3) * 100}%` }}
      />
    </div>
  );
}

function FilterTile({
  id,
  label,
  thumb,
  edit,
  active,
  onClick,
}: {
  id: string;
  label: string;
  thumb: string | null;
  edit: ReturnType<typeof resolveSceneEdit>;
  active: boolean;
  onClick: () => void;
}) {
  const grade = useGradeFilter(edit);
  return (
    <button type="button" onClick={onClick} className="group text-left cursor-pointer" aria-pressed={active} data-filter={id}>
      <div
        className={cx(
          'relative aspect-square overflow-hidden rounded-lg bg-white ring-inset transition',
          active ? 'ring-2 ring-[var(--st-accent)]' : 'ring-1 ring-white/10 group-hover:ring-white/30'
        )}
      >
        <GradeFilterDef id={grade.id} edit={edit} />
        {thumb && (
          <img src={thumb} alt="" draggable={false} className="h-full w-full object-cover" style={{ filter: grade.css }} />
        )}
        {active && (
          <span className="absolute right-1 top-1 rounded-full bg-[var(--st-accent)] p-0.5 text-[#14110a]">
            <Check className="h-2.5 w-2.5" />
          </span>
        )}
      </div>
      <p className={cx('mt-1 truncate text-center text-[10.5px] font-medium', active ? 'text-[var(--st-text)]' : 'text-[var(--st-muted)]')}>
        {label}
      </p>
    </button>
  );
}

function AdjustTab(props: InspectorProps & { scene: TimelineScene }) {
  const { scene, onSceneEdit, onApplyToAll } = props;
  const edit = scene.edit;
  const thumb = sceneThumb(props, scene);
  const set = (patch: Partial<SceneEditConfig>) => onSceneEdit(scene.scene_number, patch);
  return (
    <>
      <Section title="Filters" icon={Palette}>
        <div className="grid grid-cols-4 gap-2">
          {FILTER_PRESETS.map((f) => (
            <FilterTile
              key={f.id}
              id={f.id}
              label={f.label}
              thumb={thumb}
              edit={resolveSceneEdit({ filter: f.id, filter_intensity: 1 })}
              active={edit.filter === f.id}
              onClick={() => set({ filter: f.id as SceneEditConfig['filter'] })}
            />
          ))}
        </div>
        {edit.filter !== 'none' && (
          <Slider
            label="Filter strength"
            value={edit.filter_intensity}
            min={0}
            max={1}
            step={0.01}
            defaultValue={1}
            format={pct}
            onChange={(v) => set({ filter_intensity: v })}
          />
        )}
      </Section>
      <Section
        title="Adjust"
        icon={SlidersHorizontal}
        action={
          <button
            type="button"
            onClick={() => set({ brightness: 0, contrast: 0, saturation: 0, warmth: 0 })}
            className="text-[10.5px] font-medium text-[var(--st-muted)] hover:text-[var(--st-text)] cursor-pointer"
          >
            Reset
          </button>
        }
      >
        <Slider label="Brightness" value={edit.brightness} min={-100} max={100} defaultValue={0} format={signed} onChange={(v) => set({ brightness: v })} />
        <Slider label="Contrast" value={edit.contrast} min={-100} max={100} defaultValue={0} format={signed} onChange={(v) => set({ contrast: v })} />
        <Slider label="Saturation" value={edit.saturation} min={-100} max={100} defaultValue={0} format={signed} onChange={(v) => set({ saturation: v })} />
        <Slider label="Warmth" value={edit.warmth} min={-100} max={100} defaultValue={0} format={signed} onChange={(v) => set({ warmth: v })} />
        <Button size="sm" variant="ghost" className="w-full" onClick={() => onApplyToAll(scene.scene_number, 'grade')}>
          Apply look to all scenes
        </Button>
      </Section>
    </>
  );
}

function CanvasTab(props: InspectorProps & { scene: TimelineScene }) {
  const { scene, onSceneEdit, onApplyToAll, videoSettings, onVideoSettings } = props;
  const edit = scene.edit;
  const set = (patch: Partial<SceneEditConfig>) => onSceneEdit(scene.scene_number, patch);
  return (
    <>
      <Section title="Fit to frame" icon={Crop}>
        <div className="grid grid-cols-3 gap-2">
          {FIT_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => set({ fit: m.id as SceneEditConfig['fit'] })}
              title={m.description}
              className={cx(
                'flex flex-col items-center gap-1.5 rounded-lg p-2 text-[10.5px] font-semibold ring-inset transition cursor-pointer',
                edit.fit === m.id ? 'bg-[var(--st-accent-soft)] text-[var(--st-text)] ring-2 ring-[var(--st-accent)]' : 'bg-black/25 text-[var(--st-muted)] ring-1 ring-white/[0.06] hover:text-[var(--st-text)]'
              )}
            >
              <FitIcon mode={m.id} />
              {m.label}
            </button>
          ))}
        </div>
        <ColorInput label="Canvas color (project)" value={videoSettings.backgroundColor || '#FFFFFF'} onChange={(v) => onVideoSettings({ backgroundColor: v })} />
      </Section>
      <Section
        title="Transform"
        icon={Maximize}
        action={
          <button
            type="button"
            onClick={() => set({ scale: 1, offset_x: 0, offset_y: 0, rotate: 0, flip_h: false, flip_v: false })}
            className="text-[10.5px] font-medium text-[var(--st-muted)] hover:text-[var(--st-text)] cursor-pointer"
          >
            Reset
          </button>
        }
      >
        <Slider label="Scale" value={edit.scale} min={0.3} max={3} step={0.01} defaultValue={1} format={pct} onChange={(v) => set({ scale: v })} />
        <Slider label="Position X" value={edit.offset_x} min={-60} max={60} step={0.5} defaultValue={0} format={(v) => `${v.toFixed(0)}%`} onChange={(v) => set({ offset_x: v })} />
        <Slider label="Position Y" value={edit.offset_y} min={-60} max={60} step={0.5} defaultValue={0} format={(v) => `${v.toFixed(0)}%`} onChange={(v) => set({ offset_y: v })} />
        <div className="grid grid-cols-4 gap-1.5">
          <ToolTile icon={RotateCw} label={`${edit.rotate}°`} onClick={() => set({ rotate: ((edit.rotate + 90) % 360) as SceneEditConfig['rotate'] })} active={edit.rotate !== 0} />
          <ToolTile icon={FlipHorizontal2} label="Flip H" onClick={() => set({ flip_h: !edit.flip_h })} active={edit.flip_h} />
          <ToolTile icon={FlipVertical2} label="Flip V" onClick={() => set({ flip_v: !edit.flip_v })} active={edit.flip_v} />
          <ToolTile icon={AlignCenterHorizontal} label="Center" onClick={() => set({ offset_x: 0, offset_y: 0 })} />
        </div>
        <Button size="sm" variant="ghost" className="w-full" onClick={() => onApplyToAll(scene.scene_number, 'canvas')}>
          Apply framing to all scenes
        </Button>
      </Section>
    </>
  );
}

function FitIcon({ mode }: { mode: string }) {
  return (
    <span className="relative block h-9 w-6 overflow-hidden rounded-[3px] bg-white/10 ring-1 ring-white/20">
      {mode === 'blur' && <span className="absolute inset-0 bg-gradient-to-b from-sky-400/40 to-fuchsia-400/40 blur-[2px]" />}
      <span
        className={cx('absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[2px] bg-gradient-to-br from-sky-300 to-fuchsia-400', mode === 'fill' ? 'h-9 w-14' : 'h-3.5 w-6')}
      />
    </span>
  );
}

function ToolTile({
  icon: Icon,
  label,
  onClick,
  active,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-semibold ring-inset transition cursor-pointer',
        active ? 'bg-[var(--st-accent-soft)] text-[var(--st-accent)] ring-1 ring-[var(--st-accent)]/40' : 'bg-black/25 text-[var(--st-muted)] ring-1 ring-white/[0.06] hover:text-[var(--st-text)]'
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

function SpeedTab(props: InspectorProps & { scene: TimelineScene }) {
  const { scene, onSceneEdit, onSceneField, projectName, mediaBust } = props;
  const edit = scene.edit;
  const set = (patch: Partial<SceneEditConfig>) => onSceneEdit(scene.scene_number, patch);
  const src = scene.media?.filename ? mediaUrl(projectName, 'images', scene.media.filename, mediaBust) : null;
  const sourceDuration = useMediaDuration(src);
  const srcDur = sourceDuration || Math.max(edit.trim_end ?? 0, 10);
  const trimEnd = edit.trim_end ?? srcDur;
  const audioMode = scene.scene.video_audio || 'narrator';
  const effective = Math.max(0.05, trimEnd - edit.trim_start) / edit.speed;

  return (
    <>
      <Section title="Speed" icon={Gauge}>
        <div className="grid grid-cols-6 gap-1">
          {SPEED_PRESETS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => set({ speed: s })}
              className={cx(
                'h-7 rounded-md font-mono text-[10.5px] font-semibold ring-inset transition cursor-pointer',
                Math.abs(edit.speed - s) < 0.001 ? 'bg-[var(--st-accent)] text-[#14110a]' : 'bg-black/25 text-[var(--st-muted)] ring-1 ring-white/[0.06] hover:text-[var(--st-text)]'
              )}
            >
              {s}x
            </button>
          ))}
        </div>
        <Slider label="Custom speed" value={edit.speed} min={0.25} max={4} step={0.05} defaultValue={1} format={(v) => `${v.toFixed(2)}x`} onChange={(v) => set({ speed: v })} />
        <Toggle
          label="Reverse clip"
          hint="Plays backwards in the export (preview shows forward)"
          checked={edit.reverse}
          onChange={(v) => set({ reverse: v })}
        />
      </Section>
      <Section title="Trim" icon={Scissors}>
        <div className="relative h-8 rounded-md bg-black/30 ring-1 ring-inset ring-white/[0.06]">
          <div
            className="absolute inset-y-0 rounded-md bg-[var(--st-accent-soft)] ring-1 ring-inset ring-[var(--st-accent)]/50"
            style={{ left: `${(edit.trim_start / srcDur) * 100}%`, right: `${100 - (trimEnd / srcDur) * 100}%` }}
          />
          <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] text-[var(--st-text)]">
            {edit.trim_start.toFixed(2)}s → {trimEnd.toFixed(2)}s
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="In" value={edit.trim_start} min={0} onChange={(v) => set({ trim_start: clamp(v, 0, trimEnd - 0.1) })} />
          <NumberField
            label="Out"
            value={trimEnd}
            min={0.1}
            onChange={(v) => {
              const next = clamp(v, edit.trim_start + 0.1, srcDur);
              set({ trim_end: Math.abs(next - srcDur) < 0.01 ? null : next });
            }}
          />
        </div>
        <p className="text-[10.5px] text-[var(--st-faint)]">
          Source {sourceDuration ? `${sourceDuration.toFixed(2)}s` : '…'} · plays for{' '}
          <span className="font-semibold text-[var(--st-text)]">{effective.toFixed(2)}s</span>
          {audioMode !== 'keep_video' && ' (loops to fit the narration)'}
        </p>
      </Section>
      <Section title="Clip audio" icon={Volume2}>
        <div className="space-y-1.5">
          {VIDEO_AUDIO_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                onSceneField(scene.scene_number, {
                  video_audio: m.id as SceneItem['video_audio'],
                  video_audio_volume: m.id === 'mix' ? scene.scene.video_audio_volume ?? 0.35 : m.id === 'keep_video' ? 1 : scene.scene.video_audio_volume,
                })
              }
              className={cx(
                'flex w-full items-start gap-2 rounded-lg p-2 text-left ring-inset transition cursor-pointer',
                audioMode === m.id ? 'bg-[var(--st-accent-soft)] ring-1 ring-[var(--st-accent)]/50' : 'bg-black/20 ring-1 ring-white/[0.05] hover:ring-white/[0.12]'
              )}
            >
              <span className={cx('mt-0.5 h-3 w-3 shrink-0 rounded-full ring-2', audioMode === m.id ? 'bg-[var(--st-accent)] ring-[var(--st-accent)]/30' : 'ring-white/20')} />
              <span>
                <span className="block text-[11px] font-semibold text-[var(--st-text)]">{m.label}</span>
                <span className="block text-[10px] text-[var(--st-faint)]">{m.description}</span>
              </span>
            </button>
          ))}
        </div>
        {audioMode !== 'narrator' && (
          <Slider
            label="Clip volume"
            value={scene.scene.video_audio_volume ?? (audioMode === 'mix' ? 0.35 : 1)}
            min={0}
            max={1}
            step={0.05}
            format={pct}
            onChange={(v) => onSceneField(scene.scene_number, { video_audio_volume: v })}
          />
        )}
        <p className="flex gap-1.5 text-[10.5px] leading-snug text-[var(--st-faint)]">
          <CircleAlert className="mt-px h-3 w-3 shrink-0" />
          Switching audio source needs a voiceover rebuild (Voices tab). Trim & speed re-sync on save.
        </p>
      </Section>
    </>
  );
}

/* =================================================================== Caption */

function CaptionInspector(props: InspectorProps & { clip: CaptionClip }) {
  const { clip, onCaptionChange, onCaptionText, captionStyle, onDelete, onSplit, getTime, onCaptionStyleAll } = props;
  const cs: CaptionClipStyle = clip.style || {};
  const setStyle = (patch: Partial<CaptionClipStyle>) => {
    const next: CaptionClipStyle = { ...cs, ...patch };
    (Object.keys(next) as Array<keyof CaptionClipStyle>).forEach((k) => {
      if (next[k] === undefined) delete next[k];
    });
    onCaptionChange(clip.id, { style: Object.keys(next).length ? next : undefined });
  };
  const anim = cs.animation || 'inherit';
  const pos = {
    x: clip.customX ?? (clip.track === 1 ? 50 : captionStyle.customX ?? 50),
    y: clip.customY ?? (clip.track === 1 ? 22 : captionStyle.customY ?? (captionStyle.position === 'top' ? 14 : captionStyle.position === 'center' ? 50 : captionStyle.position === 'lower_mid' ? 68 : 76)),
  };

  return (
    <>
      <Section title="Text" icon={Type}>
        <textarea
          rows={3}
          value={clip.text}
          onChange={(e) => onCaptionText(clip.id, e.target.value)}
          className="w-full resize-none rounded-lg bg-black/25 px-3 py-2 text-[13px] font-semibold leading-snug text-[var(--st-text)] outline-none ring-1 ring-inset ring-white/[0.06] focus:ring-[var(--st-accent)]/60"
        />
        <Segmented
          size="sm"
          value={clip.track}
          onChange={(v) => onCaptionChange(clip.id, { track: v as 0 | 1, ...(v === 1 && clip.customY === undefined ? { customX: 50, customY: 22 } : {}) })}
          options={[
            { value: 0, label: 'Captions track' },
            { value: 1, label: 'Titles track' },
          ]}
        />
      </Section>

      <Section title="Animation" icon={Sparkles}>
        <div className="grid grid-cols-4 gap-1.5">
          {CAPTION_ANIMATIONS.map((a) => (
            <button
              key={a.id}
              type="button"
              title={a.description}
              onClick={() => setStyle({ animation: a.id === 'inherit' ? undefined : (a.id as CaptionClipStyle['animation']) })}
              className={cx(
                'h-8 rounded-md px-1 text-[10px] font-semibold ring-inset transition cursor-pointer',
                anim === a.id ? 'bg-[var(--st-accent)] text-[#14110a]' : 'bg-black/25 text-[var(--st-muted)] ring-1 ring-white/[0.06] hover:text-[var(--st-text)]'
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Style" icon={Palette} action={
        clip.style ? (
          <button type="button" onClick={() => onCaptionChange(clip.id, { style: undefined })} className="text-[10.5px] font-medium text-[var(--st-muted)] hover:text-[var(--st-text)] cursor-pointer">
            Use global
          </button>
        ) : null
      }>
        <div className="grid grid-cols-2 gap-2">
          <ColorInput label="Highlight" value={cs.highlight || captionStyle.primaryColor} onChange={(v) => setStyle({ highlight: v })} onReset={cs.highlight ? () => setStyle({ highlight: undefined }) : undefined} />
          <ColorInput label="Base" value={cs.color || captionStyle.secondaryColor} onChange={(v) => setStyle({ color: v })} onReset={cs.color ? () => setStyle({ color: undefined }) : undefined} />
        </div>
        <Slider label="Size" value={cs.scale ?? 1} min={0.4} max={2.5} step={0.05} defaultValue={1} format={pct} onChange={(v) => setStyle({ scale: Math.abs(v - 1) < 0.01 ? undefined : v })} />
        <Toggle
          label="Background box"
          checked={cs.box ?? captionStyle.boxStyle === 'boxed'}
          onChange={(v) => setStyle({ box: v === (captionStyle.boxStyle === 'boxed') ? undefined : v })}
        />
        {(cs.box ?? captionStyle.boxStyle === 'boxed') && (
          <ColorInput label="Box color" value={cs.boxColor || captionStyle.backColor} onChange={(v) => setStyle({ boxColor: v })} onReset={cs.boxColor ? () => setStyle({ boxColor: undefined }) : undefined} />
        )}
        <Button size="sm" variant="ghost" className="w-full" onClick={() => onCaptionStyleAll(clip.id)}>
          Apply style to all on this track
        </Button>
      </Section>

      <Section title="Position" icon={Maximize}>
        <div className="grid grid-cols-4 gap-1.5">
          <ToolTile icon={ArrowUpToLine} label="Top" onClick={() => onCaptionChange(clip.id, { customX: 50, customY: 16 })} />
          <ToolTile icon={AlignCenterVertical} label="Middle" onClick={() => onCaptionChange(clip.id, { customX: 50, customY: 50 })} />
          <ToolTile icon={ArrowDownToLine} label="Bottom" onClick={() => onCaptionChange(clip.id, { customX: 50, customY: 72 })} />
          <ToolTile icon={AlignCenterHorizontal} label="Center X" onClick={() => onCaptionChange(clip.id, { customX: 50, customY: pos.y })} />
        </div>
        <Slider label="Horizontal" value={pos.x} min={6} max={94} step={0.5} defaultValue={50} format={(v) => `${v.toFixed(0)}%`} onChange={(v) => onCaptionChange(clip.id, { customX: v, customY: pos.y })} />
        <Slider label="Vertical" value={pos.y} min={5} max={95} step={0.5} format={(v) => `${v.toFixed(0)}%`} onChange={(v) => onCaptionChange(clip.id, { customX: pos.x, customY: v })} />
        <p className="text-[10.5px] text-[var(--st-faint)]">Tip: drag text directly on the preview. Turn on safe zones to avoid app UI.</p>
      </Section>

      <Section title="Timing" icon={Scissors}>
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="Start" value={clip.start} min={0} onChange={(v) => onCaptionChange(clip.id, { start: clamp(v, 0, clip.end - 0.1) })} />
          <NumberField label="End" value={clip.end} min={0.1} onChange={(v) => onCaptionChange(clip.id, { end: Math.max(clip.start + 0.1, v) })} />
          <NumberField label="Length" value={clip.end - clip.start} min={0.1} onChange={(v) => onCaptionChange(clip.id, { end: clip.start + Math.max(0.1, v) })} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" onClick={() => onCaptionChange(clip.id, { start: clamp(getTime(), 0, clip.end - 0.1) })}>Start at playhead</Button>
          <Button size="sm" onClick={() => onCaptionChange(clip.id, { end: Math.max(clip.start + 0.1, getTime()) })}>End at playhead</Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" onClick={onSplit}>
            <Scissors className="h-3.5 w-3.5" /> Split
          </Button>
          <Button size="sm" variant="danger" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        </div>
      </Section>
    </>
  );
}

/* =================================================================== Audio */

function AudioInspector(props: InspectorProps & { clip: CustomAudioClip }) {
  const { clip, onAudioChange, onDelete, onSplit } = props;
  const span = clip.end - clip.start;
  const offset = clip.offset || 0;
  return (
    <>
      <Section title="Clip" icon={Music}>
        <Field label="Name">
          <input
            value={clip.label}
            onChange={(e) => onAudioChange(clip.id, { label: e.target.value })}
            className="h-8 w-full rounded-lg bg-black/25 px-2.5 text-xs text-[var(--st-text)] outline-none ring-1 ring-inset ring-white/[0.06] focus:ring-[var(--st-accent)]/60"
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Start"
            value={clip.start}
            min={0}
            onChange={(v) => {
              const s = Math.max(0, v);
              onAudioChange(clip.id, { start: round3(s), end: round3(s + span) });
            }}
          />
          <NumberField
            label="Length"
            value={span}
            min={0.1}
            onChange={(v) => onAudioChange(clip.id, { end: round3(clip.start + clamp(v, 0.1, clip.duration - offset)) })}
          />
        </div>
        <p className="text-[10.5px] text-[var(--st-faint)]">
          Source {clip.duration.toFixed(2)}s{offset > 0 ? ` · starts ${offset.toFixed(2)}s in` : ''}
        </p>
      </Section>
      <Section title="Volume & fades" icon={Volume2}>
        <Slider label="Volume" value={clip.volume} min={0} max={1.5} step={0.01} defaultValue={1} format={pct} onChange={(v) => onAudioChange(clip.id, { volume: v })} />
        <Slider label="Fade in" value={clip.fadeIn || 0} min={0} max={Math.min(5, span / 2)} step={0.05} defaultValue={0} format={(v) => `${v.toFixed(2)}s`} onChange={(v) => onAudioChange(clip.id, { fadeIn: v })} />
        <Slider label="Fade out" value={clip.fadeOut || 0} min={0} max={Math.min(5, span / 2)} step={0.05} defaultValue={0} format={(v) => `${v.toFixed(2)}s`} onChange={(v) => onAudioChange(clip.id, { fadeOut: v })} />
      </Section>
      <Section title="Edit" icon={Scissors}>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" onClick={onSplit}>
            <Scissors className="h-3.5 w-3.5" /> Split
          </Button>
          <Button size="sm" variant="danger" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        </div>
      </Section>
    </>
  );
}

/* =================================================================== Project */

function ProjectInspector(props: InspectorProps) {
  const { script, videoSettings, onScript, onVideoSettings, captionStyle, onGlobalCaptionStyle, summary, totalDuration, customAudioClips } = props;
  const checks = useMemo(() => {
    const allMedia = summary.sceneCount > 0 && summary.readyImagesCount === summary.sceneCount;
    return [
      { ok: videoSettings.resolution !== '1080x1350', label: 'Vertical 9:16 frame', detail: videoSettings.resolution },
      { ok: totalDuration <= 60, warn: totalDuration > 60 && totalDuration <= 180, label: 'Length under 60s', detail: `${totalDuration.toFixed(1)}s${totalDuration > 60 ? ' · Shorts allows up to 3 min' : ''}` },
      { ok: allMedia, label: 'Every scene has media', detail: `${summary.readyImagesCount}/${summary.sceneCount}` },
      { ok: summary.hasAudio || customAudioClips.length > 0, label: 'Voiceover generated', detail: summary.hasAudio ? 'Ready' : 'Missing' },
      { ok: videoSettings.burnCaptions, label: 'Captions burned in', detail: videoSettings.burnCaptions ? 'On' : 'Off — most viewers watch muted' },
    ];
  }, [summary, videoSettings, totalDuration, customAudioClips.length]);
  const passed = checks.filter((c) => c.ok).length;

  return (
    <>
      <Section title="Shorts & TikTok readiness" icon={MonitorPlay}>
        <div className="flex items-center gap-3">
          <div className="relative h-11 w-11 shrink-0">
            <svg viewBox="0 0 36 36" className="h-11 w-11 -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
              <circle
                cx="18"
                cy="18"
                r="15.5"
                fill="none"
                stroke={passed === checks.length ? '#34d399' : 'var(--st-accent)'}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={`${(passed / checks.length) * 97.4} 97.4`}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-[var(--st-text)]">
              {passed}/{checks.length}
            </span>
          </div>
          <p className="text-[11px] leading-snug text-[var(--st-muted)]">
            {passed === checks.length ? 'Ready to post. Export and upload.' : 'A few things to check before you post.'}
          </p>
        </div>
        <ul className="space-y-1.5">
          {checks.map((c) => (
            <li key={c.label} className="flex items-start gap-2">
              <span
                className={cx(
                  'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                  c.ok ? 'bg-emerald-400/15 text-emerald-300' : c.warn ? 'bg-amber-400/15 text-amber-300' : 'bg-red-400/15 text-red-300'
                )}
              >
                {c.ok ? <Check className="h-2.5 w-2.5" /> : <CircleAlert className="h-2.5 w-2.5" />}
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-medium text-[var(--st-text)]">{c.label}</span>
                <span className="block text-[10px] text-[var(--st-faint)]">{c.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Format" icon={Minimize}>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: '1080x1920', label: '9:16', sub: '1080p', w: 14, h: 24 },
            { id: '720x1280', label: '9:16', sub: '720p', w: 14, h: 24 },
            { id: '1080x1350', label: '4:5', sub: 'Feed', w: 19, h: 24 },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onVideoSettings({ resolution: f.id as VideoSettingsConfig['resolution'] })}
              className={cx(
                'flex flex-col items-center gap-1 rounded-lg py-2 ring-inset transition cursor-pointer',
                videoSettings.resolution === f.id ? 'bg-[var(--st-accent-soft)] ring-2 ring-[var(--st-accent)]' : 'bg-black/25 ring-1 ring-white/[0.06] hover:ring-white/[0.15]'
              )}
            >
              <span className="rounded-[2px] border-2 border-current text-[var(--st-muted)]" style={{ width: f.w, height: f.h }} />
              <span className="text-[11px] font-semibold text-[var(--st-text)]">{f.label}</span>
              <span className="text-[9.5px] text-[var(--st-faint)]">{f.sub}</span>
            </button>
          ))}
        </div>
        <Field label="Frame rate">
          <Segmented
            size="sm"
            value={videoSettings.fps}
            onChange={(v) => onVideoSettings({ fps: v as 30 | 60 })}
            options={[
              { value: 30, label: '30 fps' },
              { value: 60, label: '60 fps' },
            ]}
          />
        </Field>
        <ColorInput label="Canvas color" value={videoSettings.backgroundColor || '#FFFFFF'} onChange={(v) => onVideoSettings({ backgroundColor: v })} />
      </Section>

      <Section title="Motion & transitions" icon={Sparkles}>
        <Field label="Default photo motion">
          <Select value={script.default_animation || 'auto'} onChange={(v) => onScript({ default_animation: v as AnimationPresetId })}>
            {ANIMATION_PRESETS.filter((p) => p.id !== 'custom').map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Slider
          label="Motion intensity"
          value={Number(videoSettings.motionIntensity ?? 1)}
          min={0.4}
          max={1.8}
          step={0.05}
          defaultValue={1}
          format={(v) => `${v.toFixed(2)}x`}
          onChange={(v) => onVideoSettings({ motionIntensity: v })}
        />
        <Field label="Default transition">
          <Select value={script.transition || 'cut'} onChange={(v) => onScript({ transition: v as TransitionPresetId })}>
            {TRANSITION_PRESETS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Slider
          label="Transition length"
          value={Number(videoSettings.transitionDuration ?? 0.24)}
          min={0.12}
          max={0.5}
          step={0.02}
          defaultValue={0.24}
          format={(v) => `${v.toFixed(2)}s`}
          onChange={(v) => onVideoSettings({ transitionDuration: v })}
        />
      </Section>

      <Section title="Overlays" icon={Layers}>
        <Toggle label="Burn captions into video" checked={videoSettings.burnCaptions} onChange={(v) => onVideoSettings({ burnCaptions: v })} />
        <Toggle label="Progress bar" hint="Thin bar across the top — boosts retention" checked={videoSettings.showProgressBar} onChange={(v) => onVideoSettings({ showProgressBar: v })} />
        {videoSettings.showProgressBar && (
          <ColorInput label="Bar color" value={videoSettings.progressBarColor || '#111111'} onChange={(v) => onVideoSettings({ progressBarColor: v })} />
        )}
        <Toggle label="Vignette" checked={videoSettings.vignette} onChange={(v) => onVideoSettings({ vignette: v })} />
      </Section>

      <Section title="Audio mix" icon={Volume2}>
        <Slider label="Music volume" value={videoSettings.bgmVolume} min={0} max={0.6} step={0.01} defaultValue={0.14} format={pct} onChange={(v) => onVideoSettings({ bgmVolume: v })} />
        <Toggle label="Auto-duck music under voice" hint="Lowers music whenever someone speaks" checked={Boolean(videoSettings.bgmDucking)} onChange={(v) => onVideoSettings({ bgmDucking: v })} />
        <Slider label="Scene-cut pop SFX" value={videoSettings.sfxVolume} min={0} max={0.6} step={0.01} defaultValue={0.22} format={pct} onChange={(v) => onVideoSettings({ sfxVolume: v })} />
        <Slider label="End hold" value={videoSettings.endPadSeconds} min={0} max={1.5} step={0.05} defaultValue={0.2} format={(v) => `${v.toFixed(2)}s`} onChange={(v) => onVideoSettings({ endPadSeconds: v })} />
      </Section>

      <Section title="Caption style" icon={Captions} collapsible defaultOpen={false}>
        <div className="grid grid-cols-2 gap-1.5">
          {CAPTION_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onGlobalCaptionStyle({ ...(p.style as CaptionStyleConfig), customX: captionStyle.customX, customY: captionStyle.customY })}
              className={cx(
                'rounded-lg px-2 py-2 text-left ring-inset transition cursor-pointer',
                captionStyle.preset === p.id ? 'bg-[var(--st-accent-soft)] ring-2 ring-[var(--st-accent)]' : 'bg-black/25 ring-1 ring-white/[0.06] hover:ring-white/[0.15]'
              )}
            >
              <span className="block truncate text-[11px] font-black uppercase" style={{ color: p.style.primaryColor, fontFamily: p.style.fontName, WebkitTextStroke: '0.6px #000' }}>
                {p.label.split(' ')[0]}
              </span>
              <span className="block truncate text-[9.5px] text-[var(--st-faint)]">{p.label}</span>
            </button>
          ))}
        </div>
        <Field label="Font">
          <Select value={captionStyle.fontName} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', fontName: v })}>
            {CAPTION_FONT_OPTIONS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
        </Field>
        <Slider label="Size" value={captionStyle.fontSize} min={42} max={120} step={2} defaultValue={72} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', fontSize: v })} format={(v) => `${v}px`} />
        <Slider label="Outline" value={captionStyle.outlineWidth} min={0} max={14} step={1} defaultValue={7} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', outlineWidth: v })} format={(v) => `${v}px`} />
        <div className="grid grid-cols-2 gap-2">
          <ColorInput label="Highlight" value={captionStyle.primaryColor} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', primaryColor: v })} />
          <ColorInput label="Base" value={captionStyle.secondaryColor} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', secondaryColor: v })} />
          <ColorInput label="Outline" value={captionStyle.outlineColor} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', outlineColor: v })} />
          <ColorInput label="Box" value={captionStyle.backColor} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', backColor: v })} />
        </div>
        <Field label="Letter case">
          <Segmented
            size="sm"
            value={captionStyle.textTransform}
            onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', textTransform: v })}
            options={[
              { value: 'uppercase', label: 'AA' },
              { value: 'original', label: 'Aa' },
              { value: 'lowercase', label: 'aa' },
            ]}
          />
        </Field>
        <Field label="Highlight mode">
          <Segmented
            size="sm"
            value={captionStyle.highlightMode}
            onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', highlightMode: v })}
            options={[
              { value: 'karaoke_fill', label: 'Karaoke' },
              { value: 'word_pop', label: 'Word pop' },
              { value: 'plain', label: 'Plain' },
            ]}
          />
        </Field>
        <Toggle label="Box style" checked={captionStyle.boxStyle === 'boxed'} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', boxStyle: v ? 'boxed' : 'outline' })} />
        <Toggle label="Pop-in animation" checked={captionStyle.popAnimation} onChange={(v) => onGlobalCaptionStyle({ ...captionStyle, preset: 'custom', popAnimation: v })} />
      </Section>

      <div className="px-4 py-6">
        <EmptyHint icon={Layers} title="Select anything to edit it" body="Click a scene, caption or audio clip in the timeline — or a caption on the preview." />
      </div>
    </>
  );
}
