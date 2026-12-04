'use client';

/* eslint-disable @next/next/no-img-element */
import React, { memo, useMemo, useRef, useState } from 'react';
import {
  Check,
  Film,
  ImagePlus,
  Layers,
  Loader2,
  Music,
  Palette,
  Plus,
  Sparkles,
  Type,
  Upload,
  Wand2,
  Blend,
} from 'lucide-react';
import { ANIMATION_CATEGORIES, ANIMATION_PRESETS, TEXT_TEMPLATES, TRANSITION_PRESETS } from '@/../lib/constants.mjs';
import { DEFAULT_SCENE_EDIT, FILTER_PRESETS, resolveSceneEdit } from '@/../lib/edit.mjs';
import type { CustomAudioClip, VideoSettingsConfig } from '@/../lib/index';
import { GradeFilterDef, motionTransformAt, useGradeFilter } from './SceneVisual';
import { useAnimationClock } from './hooks';
import { cx, Slider, Toggle } from './ui';
import { mediaUrl, type TimelineScene } from './utils';

export type AssetTab = 'media' | 'text' | 'audio' | 'motion' | 'filters' | 'transitions';

const TABS: Array<{ id: AssetTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'media', label: 'Media', icon: Layers },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'motion', label: 'Motion', icon: Sparkles },
  { id: 'filters', label: 'Filters', icon: Palette },
  { id: 'transitions', label: 'Transitions', icon: Blend },
];

interface AssetPanelProps {
  tab: AssetTab;
  onTab: (t: AssetTab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  scenes: TimelineScene[];
  /** the scene that motion / filter / transition picks apply to */
  target: TimelineScene | null;
  projectName: string;
  mediaBust: number;
  posters: Record<string, string | null>;
  videoSettings: VideoSettingsConfig;
  customAudioClips: CustomAudioClip[];
  hasBgm: boolean;
  uploadingAudio: boolean;
  replacingScene: number | null;
  onSelectScene: (sceneNumber: number) => void;
  onReplaceMedia?: (sceneNumber: number, file: File) => void;
  onAddText: (track: 0 | 1, template?: (typeof TEXT_TEMPLATES)[number]) => void;
  onUploadAudio?: (file: File) => void;
  onSelectAudio: (id: string) => void;
  onVideoSettings: (patch: Partial<VideoSettingsConfig>) => void;
  onApplyMotion: (preset: string, all: boolean) => void;
  onApplyFilter: (filter: string, all: boolean) => void;
  onApplyTransition: (transition: string, all: boolean) => void;
}

function thumbFor(scene: TimelineScene | null, projectName: string, bust: number, posters: Record<string, string | null>) {
  if (!scene?.media?.exists || !scene.media.filename) return null;
  const src = mediaUrl(projectName, 'images', scene.media.filename, bust);
  return scene.isVideo ? posters[src] || null : src;
}

function AssetPanel(props: AssetPanelProps) {
  const { tab, onTab, collapsed, onToggleCollapsed } = props;
  return (
    <div className="flex shrink-0 border-r border-[var(--st-border)] bg-[var(--st-panel)]">
      <nav className="flex w-[64px] shrink-0 flex-col items-center gap-1 border-r border-[var(--st-border)] py-2" aria-label="Asset library">
        {TABS.map((t) => {
          const active = tab === t.id && !collapsed;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => (tab === t.id ? onToggleCollapsed() : (onTab(t.id), collapsed && onToggleCollapsed()))}
              className={cx(
                'group flex w-[54px] flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-semibold transition cursor-pointer',
                active ? 'bg-white/[0.07] text-[var(--st-text)]' : 'text-[var(--st-muted)] hover:bg-white/[0.04] hover:text-[var(--st-text)]'
              )}
              aria-pressed={active}
            >
              <t.icon className={cx('h-[18px] w-[18px] transition', active ? 'text-[var(--st-accent)]' : 'group-hover:scale-105')} />
              {t.label}
            </button>
          );
        })}
      </nav>
      {!collapsed && (
        <div className="flex w-[268px] flex-col">
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--st-border)] px-4">
            <p className="text-[13px] font-semibold text-[var(--st-text)]">{TABS.find((t) => t.id === tab)?.label}</p>
            {props.target && ['motion', 'filters', 'transitions'].includes(tab) && (
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[var(--st-muted)]">
                Scene {props.target.scene_number}
              </span>
            )}
          </div>
          <div className="st-scroll min-h-0 flex-1 overflow-y-auto p-3">
            {tab === 'media' && <MediaTab {...props} />}
            {tab === 'text' && <TextTab {...props} />}
            {tab === 'audio' && <AudioTab {...props} />}
            {tab === 'motion' && <MotionTab {...props} />}
            {tab === 'filters' && <FiltersTab {...props} />}
            {tab === 'transitions' && <TransitionsTab {...props} />}
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(AssetPanel);

/* ------------------------------------------------------------------ Media */

function MediaTab({ scenes, projectName, mediaBust, posters, target, onSelectScene, onReplaceMedia, replacingScene }: AssetPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const pending = useRef<number | null>(null);
  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && pending.current !== null) onReplaceMedia?.(pending.current, f);
          e.target.value = '';
        }}
      />
      <p className="mb-2.5 text-[10.5px] text-[var(--st-faint)]">{scenes.length} scenes · click to jump, hover to replace</p>
      <div className="grid grid-cols-2 gap-2">
        {scenes.map((s) => {
          const thumb = thumbFor(s, projectName, mediaBust, posters);
          const active = target?.scene_number === s.scene_number;
          return (
            <div key={s.scene_number} className="group relative">
              <button
                type="button"
                onClick={() => onSelectScene(s.scene_number)}
                className={cx(
                  'relative block aspect-[9/14] w-full overflow-hidden rounded-lg bg-white ring-inset transition cursor-pointer',
                  active ? 'ring-2 ring-[var(--st-accent)]' : 'ring-1 ring-white/10 hover:ring-white/30'
                )}
              >
                {thumb ? (
                  <img src={thumb} alt={`Scene ${s.scene_number}`} draggable={false} className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-[#1b1c22] text-[10px] text-[var(--st-faint)]">No media</span>
                )}
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1 pt-4">
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-white">
                    {s.isVideo && <Film className="h-3 w-3" />}
                    {s.scene_number}
                  </span>
                  <span className="font-mono text-[9.5px] text-white/80">{s.duration.toFixed(1)}s</span>
                </span>
                {replacingScene === s.scene_number && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/60">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </span>
                )}
              </button>
              {onReplaceMedia && (
                <button
                  type="button"
                  onClick={() => {
                    pending.current = s.scene_number;
                    fileRef.current?.click();
                  }}
                  className="absolute right-1 top-1 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-1 text-[9.5px] font-semibold text-white opacity-0 backdrop-blur transition group-hover:opacity-100 hover:bg-black/90 cursor-pointer"
                >
                  <ImagePlus className="h-3 w-3" /> Replace
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ Text */

function TextTab({ onAddText }: AssetPanelProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onAddText(1)}
          className="flex h-16 flex-col items-center justify-center gap-1 rounded-xl bg-[var(--st-accent)] text-[#14110a] transition hover:brightness-110 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span className="text-[11px] font-bold">Add title</span>
        </button>
        <button
          type="button"
          onClick={() => onAddText(0)}
          className="flex h-16 flex-col items-center justify-center gap-1 rounded-xl bg-white/[0.06] text-[var(--st-text)] ring-1 ring-inset ring-white/[0.08] transition hover:bg-white/[0.1] cursor-pointer"
        >
          <Type className="h-4 w-4" />
          <span className="text-[11px] font-bold">Add caption</span>
        </button>
      </div>
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--st-muted)]">Templates</p>
        <div className="space-y-2">
          {TEXT_TEMPLATES.map((tpl) => {
            const st = tpl.style as { highlight?: string; boxColor?: string; box?: boolean };
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onAddText(1, tpl)}
                className="group flex w-full items-center gap-3 rounded-xl bg-black/25 p-2 text-left ring-1 ring-inset ring-white/[0.05] transition hover:ring-[var(--st-accent)]/50 cursor-pointer"
              >
                <span className="flex h-12 w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-[#2a2c35] to-[#17181d] px-1">
                  <span
                    className="truncate text-center text-[10px] font-black uppercase leading-tight"
                    style={{
                      color: st.highlight,
                      fontFamily: '"Arial Black", Impact, sans-serif',
                      background: st.box ? st.boxColor : undefined,
                      padding: st.box ? '1px 4px' : undefined,
                      borderRadius: 3,
                      WebkitTextStroke: st.box ? undefined : '0.5px #000',
                    }}
                  >
                    {tpl.text.split(' ').slice(0, 2).join(' ')}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-[var(--st-text)]">{tpl.label}</span>
                  <span className="block truncate text-[10.5px] text-[var(--st-faint)]">{tpl.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-[10.5px] leading-snug text-[var(--st-faint)]">Text is added at the playhead on the Titles track. Double-click it on the timeline to edit.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ Audio */

function AudioTab({ customAudioClips, uploadingAudio, onUploadAudio, onSelectAudio, videoSettings, onVideoSettings, hasBgm }: AssetPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="space-y-4">
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadAudio?.(f);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        disabled={!onUploadAudio || uploadingAudio}
        onClick={() => fileRef.current?.click()}
        className="flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-black/20 px-3 py-5 text-center transition hover:border-[var(--st-accent)]/60 hover:bg-[var(--st-accent-soft)] disabled:opacity-50 cursor-pointer"
      >
        {uploadingAudio ? <Loader2 className="h-5 w-5 animate-spin text-[var(--st-accent)]" /> : <Upload className="h-5 w-5 text-[var(--st-accent)]" />}
        <span className="text-xs font-semibold text-[var(--st-text)]">{uploadingAudio ? 'Uploading…' : 'Upload music or SFX'}</span>
        <span className="text-[10.5px] text-[var(--st-faint)]">MP3, WAV, M4A · placed at the playhead</span>
      </button>
      {customAudioClips.length > 0 && (
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--st-muted)]">On timeline</p>
          <div className="space-y-1.5">
            {customAudioClips.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectAudio(c.id)}
                className="flex w-full items-center gap-2.5 rounded-lg bg-black/25 px-2.5 py-2 text-left ring-1 ring-inset ring-white/[0.05] hover:ring-violet-400/50 cursor-pointer"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-violet-500/20 text-violet-300">
                  <Music className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11.5px] font-medium text-[var(--st-text)]">{c.label}</span>
                  <span className="block font-mono text-[10px] text-[var(--st-faint)]">
                    {c.start.toFixed(1)}s · {(c.end - c.start).toFixed(1)}s
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-3 rounded-xl bg-black/20 p-3 ring-1 ring-inset ring-white/[0.05]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--st-muted)]">Background music</p>
        {hasBgm ? (
          <>
            <Slider label="Volume" value={videoSettings.bgmVolume} min={0} max={0.6} step={0.01} defaultValue={0.14} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onVideoSettings({ bgmVolume: v })} />
            <Toggle label="Auto-duck under voice" checked={Boolean(videoSettings.bgmDucking)} onChange={(v) => onVideoSettings({ bgmDucking: v })} />
          </>
        ) : (
          <p className="text-[10.5px] leading-snug text-[var(--st-faint)]">No bgm.mp3 in this project. Upload a track above or add one on the Voices tab.</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Motion */

const PREVIEW_EDIT = resolveSceneEdit({});

function MotionTile({
  id,
  label,
  thumb,
  active,
  onClick,
  sceneIndex,
}: {
  id: string;
  label: string;
  thumb: string | null;
  active: boolean;
  onClick: () => void;
  sceneIndex: number;
}) {
  const [hover, setHover] = useState(false);
  const t = useAnimationClock(hover);
  const period = 2.4;
  const local = t % period;
  const transform = hover
    ? motionTransformAt({ preset: id, sceneIndex, edit: PREVIEW_EDIT, intensity: 1.35, t: local, duration: period, enabled: true })
    : undefined;
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="group text-left cursor-pointer"
      aria-pressed={active}
    >
      <div
        className={cx(
          'relative aspect-[9/12] overflow-hidden rounded-lg bg-white ring-inset transition',
          active ? 'ring-2 ring-[var(--st-accent)]' : 'ring-1 ring-white/10 group-hover:ring-white/30'
        )}
      >
        <div className="absolute inset-0" style={{ transform, transformOrigin: '50% 50%' }}>
          {thumb ? (
            <img src={thumb} alt="" draggable={false} className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-[linear-gradient(135deg,#ffd76a,#ff7a9c_50%,#7aa8ff)]" />
          )}
        </div>
        {active && (
          <span className="absolute right-1 top-1 rounded-full bg-[var(--st-accent)] p-0.5 text-[#14110a]">
            <Check className="h-2.5 w-2.5" />
          </span>
        )}
        {!hover && id !== 'static' && (
          <span className="absolute bottom-1 left-1 rounded bg-black/55 p-0.5 text-white/90">
            <Sparkles className="h-2.5 w-2.5" />
          </span>
        )}
      </div>
      <p className={cx('mt-1 truncate text-center text-[10.5px] font-medium', active ? 'text-[var(--st-text)]' : 'text-[var(--st-muted)]')}>{label}</p>
    </button>
  );
}

function MotionTab({ target, projectName, mediaBust, posters, onApplyMotion }: AssetPanelProps) {
  const [cat, setCat] = useState<string>('all');
  const thumb = thumbFor(target, projectName, mediaBust, posters);
  const presets = useMemo(
    () => ANIMATION_PRESETS.filter((p) => p.id !== 'auto' && p.id !== 'custom' && (cat === 'all' || p.category === cat)),
    [cat]
  );
  const current = target?.scene.animation || 'auto';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">
        {[{ id: 'all', label: 'All' }, ...ANIMATION_CATEGORIES.filter((c) => c.id !== 'custom')].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id)}
            className={cx(
              'h-6 rounded-full px-2.5 text-[10.5px] font-semibold transition cursor-pointer',
              cat === c.id ? 'bg-[var(--st-text)] text-[#0a0b0e]' : 'bg-white/[0.06] text-[var(--st-muted)] hover:text-[var(--st-text)]'
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
      {!target ? (
        <p className="text-[11px] text-[var(--st-faint)]">Select a scene to apply motion.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {presets.map((p) => (
              <MotionTile
                key={p.id}
                id={p.id}
                label={p.shortLabel}
                thumb={thumb}
                sceneIndex={target.index}
                active={current === p.id}
                onClick={() => onApplyMotion(p.id, false)}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => onApplyMotion('custom', false)}
            className={cx(
              'flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left ring-inset transition cursor-pointer',
              current === 'custom' ? 'bg-[var(--st-accent-soft)] ring-2 ring-[var(--st-accent)]' : 'bg-black/25 ring-1 ring-white/[0.06] hover:ring-white/20'
            )}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--st-accent)] text-[#14110a]">
              <Wand2 className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-xs font-semibold text-[var(--st-text)]">Custom keyframes</span>
              <span className="block text-[10.5px] text-[var(--st-faint)]">Set start & end framing yourself</span>
            </span>
          </button>
          <div className="flex gap-2 text-[10.5px]">
            <button type="button" onClick={() => onApplyMotion('auto', false)} className="font-medium text-[var(--st-muted)] hover:text-[var(--st-text)] cursor-pointer">
              {target.isVideo ? 'Remove motion' : 'Reset to default'}
            </button>
            <span className="text-[var(--st-faint)]">·</span>
            <button
              type="button"
              onClick={() => current !== 'auto' && onApplyMotion(current, true)}
              disabled={current === 'auto'}
              className="font-medium text-[var(--st-accent)] hover:underline disabled:opacity-40 cursor-pointer"
            >
              Apply current to all
            </button>
          </div>
          <p className="text-[10.5px] text-[var(--st-faint)]">Hover a tile to preview. Fine-tune intensity & easing in the inspector.</p>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Filters */

function FilterCard({ id, label, thumb, active, onClick }: { id: string; label: string; thumb: string | null; active: boolean; onClick: () => void }) {
  const edit = useMemo(() => resolveSceneEdit({ ...DEFAULT_SCENE_EDIT, filter: id, filter_intensity: 1 }), [id]);
  const grade = useGradeFilter(edit);
  return (
    <button type="button" onClick={onClick} className="group text-left cursor-pointer" aria-pressed={active}>
      <div
        className={cx(
          'relative aspect-[9/12] overflow-hidden rounded-lg bg-white ring-inset transition',
          active ? 'ring-2 ring-[var(--st-accent)]' : 'ring-1 ring-white/10 group-hover:ring-white/30'
        )}
      >
        <GradeFilterDef id={grade.id} edit={edit} />
        {thumb ? (
          <img src={thumb} alt="" draggable={false} className="h-full w-full object-cover" style={{ filter: grade.css }} />
        ) : (
          <div className="h-full w-full bg-[linear-gradient(135deg,#ffd76a,#ff7a9c_50%,#7aa8ff)]" style={{ filter: grade.css }} />
        )}
        {active && (
          <span className="absolute right-1 top-1 rounded-full bg-[var(--st-accent)] p-0.5 text-[#14110a]">
            <Check className="h-2.5 w-2.5" />
          </span>
        )}
      </div>
      <p className={cx('mt-1 truncate text-center text-[10.5px] font-medium', active ? 'text-[var(--st-text)]' : 'text-[var(--st-muted)]')}>{label}</p>
    </button>
  );
}

function FiltersTab({ target, projectName, mediaBust, posters, onApplyFilter }: AssetPanelProps) {
  if (!target) return <p className="text-[11px] text-[var(--st-faint)]">Select a scene to apply a filter.</p>;
  const thumb = thumbFor(target, projectName, mediaBust, posters);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {FILTER_PRESETS.map((f) => (
          <FilterCard key={f.id} id={f.id} label={f.label} thumb={thumb} active={target.edit.filter === f.id} onClick={() => onApplyFilter(f.id, false)} />
        ))}
      </div>
      <button
        type="button"
        onClick={() => onApplyFilter(target.edit.filter, true)}
        className="text-[10.5px] font-medium text-[var(--st-accent)] hover:underline cursor-pointer"
      >
        Apply “{FILTER_PRESETS.find((f) => f.id === target.edit.filter)?.label}” to all scenes
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ Transitions */

function TransitionGlyph({ id }: { id: string }) {
  const a = 'absolute inset-0 bg-gradient-to-br from-sky-400 to-indigo-500';
  const b = 'absolute inset-0 bg-gradient-to-br from-amber-300 to-rose-400';
  const clip: Record<string, React.CSSProperties> = {
    slideleft: { clipPath: 'inset(0 0 0 50%)' },
    slideright: { clipPath: 'inset(0 50% 0 0)' },
    slideup: { clipPath: 'inset(50% 0 0 0)' },
    slidedown: { clipPath: 'inset(0 0 50% 0)' },
    wipeleft: { clipPath: 'polygon(55% 0,100% 0,100% 100%,40% 100%)' },
    smoothleft: { clipPath: 'polygon(55% 0,100% 0,100% 100%,40% 100%)' },
    wiperight: { clipPath: 'polygon(0 0,45% 0,60% 100%,0 100%)' },
    circleopen: { clipPath: 'circle(32% at 50% 50%)' },
    fade: { opacity: 0.5 },
    fadewhite: { opacity: 0.5 },
    zoomin: { transform: 'scale(0.55)', borderRadius: 4 },
    pop_zoom: { transform: 'scale(0.75)', borderRadius: 4 },
  };
  return (
    <span className="relative block h-full w-full overflow-hidden">
      <span className={a} />
      {id !== 'cut' && id !== 'white_flash' && <span className={b} style={clip[id] || {}} />}
      {id === 'cut' && <span className={b} style={{ clipPath: 'inset(0 0 0 50%)' }} />}
      {id === 'cut' && <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-white" />}
      {(id === 'white_flash' || id === 'fadewhite') && <span className="absolute inset-0 bg-white/70" />}
    </span>
  );
}

function TransitionsTab({ target, onApplyTransition }: AssetPanelProps) {
  if (!target || target.index === 0)
    return <p className="text-[11px] text-[var(--st-faint)]">Select scene 2 or later — a transition plays into the selected scene.</p>;
  const current = target.scene.transition;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {TRANSITION_PRESETS.map((t) => {
          const active = current === t.id;
          return (
            <button key={t.id} type="button" onClick={() => onApplyTransition(t.id, false)} className="group text-left cursor-pointer" title={t.description}>
              <span
                className={cx(
                  'relative block aspect-square overflow-hidden rounded-lg ring-inset transition',
                  active ? 'ring-2 ring-[var(--st-accent)]' : 'ring-1 ring-white/10 group-hover:ring-white/30'
                )}
              >
                <TransitionGlyph id={t.id} />
                {active && (
                  <span className="absolute right-1 top-1 rounded-full bg-[var(--st-accent)] p-0.5 text-[#14110a]">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
              </span>
              <span className={cx('mt-1 block truncate text-center text-[10.5px] font-medium', active ? 'text-[var(--st-text)]' : 'text-[var(--st-muted)]')}>
                {t.label.replace(/\s*\(.*\)/, '').replace(' Shift', '').replace('Crisp ', '')}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex gap-2 text-[10.5px]">
        <button type="button" onClick={() => onApplyTransition('inherit', false)} className="font-medium text-[var(--st-muted)] hover:text-[var(--st-text)] cursor-pointer">
          Use project default
        </button>
        <span className="text-[var(--st-faint)]">·</span>
        <button
          type="button"
          disabled={!current}
          onClick={() => current && onApplyTransition(current, true)}
          className="font-medium text-[var(--st-accent)] hover:underline disabled:opacity-40 cursor-pointer"
        >
          Apply to all cuts
        </button>
      </div>
    </div>
  );
}
