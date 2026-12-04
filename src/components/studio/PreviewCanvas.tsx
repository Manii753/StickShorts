'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CAPTION_POSITION_OPTIONS, SAFE_ZONES } from '@/../lib/constants.mjs';
import type { CaptionClip, CaptionStyleConfig, VideoSettingsConfig } from '@/../lib/index';
import SceneVisual, { motionTransformAt } from './SceneVisual';
import { cx } from './ui';
import { clamp, mediaUrl, type TimeStore, type TimelineScene, useTime } from './utils';

export type SafeZoneMode = 'off' | 'shorts' | 'tiktok' | 'reels';

interface PreviewCanvasProps {
  store: TimeStore;
  scenes: TimelineScene[];
  totalDuration: number;
  projectName: string;
  mediaBust: number;
  posters: Record<string, string | null>;
  captionClips: CaptionClip[];
  captionStyle: CaptionStyleConfig;
  videoSettings: VideoSettingsConfig;
  showTrack0: boolean;
  showTrack1: boolean;
  selectedCaptionId: string | null;
  onSelectCaption: (id: string) => void;
  onCaptionDragStart: (id: string) => void;
  onCaptionMove: (id: string, x: number, y: number) => void;
  onCanvasClick: () => void;
  safeZone: SafeZoneMode;
  showGrid: boolean;
  videoRef: React.MutableRefObject<HTMLVideoElement | null>;
  stageRef?: React.Ref<HTMLDivElement>;
}

/** ASS sizes fonts by ascender+descender; CSS by em. Ratio em / (asc+desc) per font. */
const FONT_EM_RATIO: Record<string, number> = {
  'Arial Black': 0.71,
  Impact: 0.82,
  Arial: 0.895,
  Verdana: 0.83,
  'Trebuchet MS': 0.86,
  Georgia: 0.88,
  'Courier New': 0.88,
};

function lerp(a: number, b: number, k: number) {
  return a + (b - a) * clamp(k, 0, 1);
}

function captionAnimState(anim: string, e: number, r: number) {
  let scale = 1;
  let opacity = 1;
  let dy = 0;
  switch (anim) {
    case 'pop':
      scale = e < 65 ? lerp(0.93, 1.04, e / 65) : e < 135 ? lerp(1.04, 1, (e - 65) / 70) : 1;
      break;
    case 'bounce':
      scale =
        e < 110 ? lerp(0.55, 1.16, e / 110) : e < 190 ? lerp(1.16, 0.94, (e - 110) / 80) : e < 250 ? lerp(0.94, 1, (e - 190) / 60) : 1;
      break;
    case 'fade':
      opacity = Math.min(1, e / 180, r / 140);
      break;
    case 'zoom':
      scale = lerp(0.25, 1, e / 220);
      opacity = Math.min(1, e / 140);
      break;
    case 'slide_up':
      dy = lerp(60, 0, e / 210);
      opacity = Math.min(1, e / 120);
      break;
    case 'reveal_fade':
      opacity = Math.min(1, e / 180);
      break;
    default:
      break;
  }
  return { scale, opacity: clamp(opacity, 0, 1), dy };
}

export default function PreviewCanvas(props: PreviewCanvasProps) {
  const {
    store,
    scenes,
    totalDuration,
    projectName,
    mediaBust,
    posters,
    captionClips,
    captionStyle,
    videoSettings,
    showTrack0,
    showTrack1,
    selectedCaptionId,
    onSelectCaption,
    onCaptionDragStart,
    onCaptionMove,
    onCanvasClick,
    safeZone,
    showGrid,
    videoRef,
    stageRef,
  } = props;

  const t = useTime(store);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 300, h: 533 });
  const [dragging, setDragging] = useState<string | null>(null);
  const [guides, setGuides] = useState({ x: false, y: false });

  const [resW, resH] = String(videoSettings.resolution || '1080x1920')
    .split('x')
    .map(Number);
  const playW = resW || 1080;
  const playH = resH || 1920;
  const aspect = playW / playH;

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const update = () => {
      const aw = el.clientWidth;
      const ah = el.clientHeight;
      if (aw <= 0 || ah <= 0) return;
      let h = ah;
      let w = h * aspect;
      if (w > aw) {
        w = aw;
        h = w / aspect;
      }
      setBox({ w: Math.floor(w), h: Math.floor(h) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);

  const scale = box.w / playW;
  const bgColor = videoSettings.backgroundColor || '#FFFFFF';
  const intensity = Number(videoSettings.motionIntensity ?? 1);

  const activeIdx = useMemo(() => {
    const i = scenes.findIndex((s) => t >= s.startTime && t < s.endTime);
    return i === -1 ? scenes.length - 1 : i;
  }, [scenes, t]);
  const active = scenes[activeIdx];
  const prev = activeIdx > 0 ? scenes[activeIdx - 1] : null;

  const srcFor = (s: TimelineScene | null | undefined) =>
    s?.media?.exists && s.media.filename ? mediaUrl(projectName, 'images', s.media.filename, mediaBust) : null;

  const renderScene = (s: TimelineScene, localT: number, opts: { useVideo: boolean; style?: React.CSSProperties; key: string }) => {
    const src = srcFor(s);
    const poster = src && s.isVideo ? posters[src] || null : null;
    const motion = motionTransformAt({
      preset: s.animation,
      sceneIndex: s.index,
      edit: s.edit,
      intensity,
      t: Math.max(0, localT),
      duration: s.motionDuration,
      popIn: s.index > 0 && s.transition === 'pop_zoom',
      enabled: s.motionEnabled,
    });
    if (!src) {
      return (
        <div key={opts.key} className="absolute inset-0 flex items-center justify-center" style={{ background: bgColor, ...opts.style }}>
          <span className="rounded-md bg-black/60 px-2 py-1 text-[11px] font-medium text-white">
            Scene {s.scene_number} media missing
          </span>
        </div>
      );
    }
    if (s.isVideo && !opts.useVideo) {
      // Outgoing video during a transition → use its poster frame.
      return (
        <SceneVisual
          key={opts.key}
          src={poster}
          isVideo={false}
          edit={s.edit}
          aspect={aspect}
          bgColor={bgColor}
          motionTransform={motion}
          posterSrc={poster}
          style={opts.style}
        />
      );
    }
    return (
      <SceneVisual
        key={opts.key}
        src={src}
        isVideo={s.isVideo}
        edit={s.edit}
        aspect={aspect}
        bgColor={bgColor}
        motionTransform={motion}
        videoRef={s.isVideo ? videoRef : undefined}
        posterSrc={poster}
        style={opts.style}
      />
    );
  };

  // ---- Transition preview (mirrors xfade / flash in the renderer) ----
  let layers: React.ReactNode;
  const localT = active ? t - active.startTime : 0;
  const transDur = prev ? prev.overlap : 0;
  const inTransition = Boolean(active && prev && active.transition && transDur > 0.05 && localT < transDur);
  if (active && prev && inTransition) {
    const q = clamp(localT / transDur, 0, 1);
    const prevT = t - prev.startTime;
    let aStyle: React.CSSProperties = {};
    let bStyle: React.CSSProperties = {};
    let whiteOverlay = 0;
    let bOnTop = true;
    switch (active.transition) {
      case 'fade':
        bStyle = { opacity: q };
        break;
      case 'fadewhite':
        whiteOverlay = 1 - Math.abs(2 * q - 1);
        bStyle = { opacity: q < 0.5 ? 0 : 1 };
        break;
      case 'slideleft':
        aStyle = { transform: `translateX(${-q * 100}%)` };
        bStyle = { transform: `translateX(${(1 - q) * 100}%)` };
        break;
      case 'slideright':
        aStyle = { transform: `translateX(${q * 100}%)` };
        bStyle = { transform: `translateX(${-(1 - q) * 100}%)` };
        break;
      case 'slideup':
        aStyle = { transform: `translateY(${-q * 100}%)` };
        bStyle = { transform: `translateY(${(1 - q) * 100}%)` };
        break;
      case 'slidedown':
        aStyle = { transform: `translateY(${q * 100}%)` };
        bStyle = { transform: `translateY(${-(1 - q) * 100}%)` };
        break;
      case 'wipeleft':
      case 'smoothleft':
        bStyle = { clipPath: `inset(0 0 0 ${(1 - q) * 100}%)` };
        break;
      case 'wiperight':
        bStyle = { clipPath: `inset(0 ${(1 - q) * 100}% 0 0)` };
        break;
      case 'circleopen':
        bStyle = { clipPath: `circle(${q * 75}% at 50% 50%)` };
        break;
      case 'zoomin':
        aStyle = { transform: `scale(${1 + q * 0.6})`, opacity: 1 - q };
        bOnTop = false;
        break;
      default:
        bStyle = { opacity: q };
    }
    const a = renderScene(prev, prevT, { useVideo: false, style: aStyle, key: `a_${prev.scene_number}` });
    const b = renderScene(active, localT, { useVideo: true, style: bStyle, key: `b_${active.scene_number}` });
    layers = (
      <>
        {bOnTop ? a : b}
        {bOnTop ? b : a}
        {whiteOverlay > 0 && <div className="absolute inset-0 bg-white" style={{ opacity: whiteOverlay }} />}
      </>
    );
  } else if (active) {
    const flash =
      active.index > 0 && active.transition === 'white_flash' && localT < 0.12 ? 1 - localT / 0.12 : 0;
    layers = (
      <>
        {renderScene(active, localT, { useVideo: true, key: `b_${active.scene_number}` })}
        {flash > 0 && <div className="absolute inset-0 bg-white" style={{ opacity: flash }} />}
      </>
    );
  }

  // ---- Captions ----
  const posMeta =
    CAPTION_POSITION_OPTIONS.find((p) => p.id === captionStyle.position) || CAPTION_POSITION_OPTIONS[0];
  const marginV = Number.isFinite(Number(captionStyle.marginV)) ? Number(captionStyle.marginV) : posMeta.defaultMarginV;

  const placement = (clip: CaptionClip) => {
    const hasClipPos = clip.customX !== null && clip.customX !== undefined && clip.customY !== null && clip.customY !== undefined;
    if (hasClipPos) return { x: Number(clip.customX), y: Number(clip.customY), ty: '-50%' };
    if (clip.track === 0 && captionStyle.customX !== null && captionStyle.customX !== undefined && captionStyle.customY !== null && captionStyle.customY !== undefined) {
      return { x: Number(captionStyle.customX), y: Number(captionStyle.customY), ty: '-50%' };
    }
    if (clip.track === 1) return { x: 50, y: 22, ty: '-50%' };
    if (posMeta.alignment === 8) return { x: 50, y: (marginV / playH) * 100, ty: '0%' };
    if (posMeta.alignment === 5) return { x: 50, y: 50, ty: '-50%' };
    return { x: 50, y: (1 - marginV / playH) * 100, ty: '-100%' };
  };

  const fontRatio = FONT_EM_RATIO[captionStyle.fontName] ?? 0.8;
  const transformWord = (w: string) =>
    captionStyle.textTransform === 'uppercase'
      ? w.toUpperCase()
      : captionStyle.textTransform === 'lowercase'
      ? w.toLowerCase()
      : w;

  const visibleClips = videoSettings.burnCaptions
    ? captionClips.filter(
        (c) =>
          ((c.track === 0 && showTrack0) || (c.track === 1 && showTrack1)) && t >= c.start && t < c.end
      )
    : [];

  const handlePointerDown = (e: React.PointerEvent, clip: CaptionClip) => {
    e.preventDefault();
    e.stopPropagation();
    onSelectCaption(clip.id);
    onCaptionDragStart(clip.id);
    setDragging(clip.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent, clip: CaptionClip) => {
    if (dragging !== clip.id || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    let x = clamp(((e.clientX - rect.left) / rect.width) * 100, 6, 94);
    let y = clamp(((e.clientY - rect.top) / rect.height) * 100, 5, 95);
    const snapX = Math.abs(x - 50) < 2.5;
    const snapY = Math.abs(y - 50) < 1.6;
    if (snapX) x = 50;
    if (snapY) y = 50;
    setGuides({ x: snapX, y: snapY });
    onCaptionMove(clip.id, Number(x.toFixed(1)), Number(y.toFixed(1)));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setDragging(null);
    setGuides({ x: false, y: false });
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const renderCaption = (clip: CaptionClip) => {
    const cs = clip.style || {};
    const anim = cs.animation && cs.animation !== 'inherit' ? cs.animation : captionStyle.popAnimation ? 'pop' : 'none';
    const hasWords = Array.isArray(clip.words) && clip.words.length > 0;
    const isReveal = anim === 'reveal' && hasWords;
    const e = (t - clip.start) * 1000;
    const r = (clip.end - t) * 1000;
    const st = captionAnimState(anim === 'reveal' && !hasWords ? 'reveal_fade' : anim, e, r);
    const pl = placement(clip);
    const highlight = cs.highlight || captionStyle.primaryColor;
    const base = cs.color || captionStyle.secondaryColor;
    const boxed = cs.box === undefined || cs.box === null ? captionStyle.boxStyle === 'boxed' : Boolean(cs.box);
    const boxColor = cs.boxColor || captionStyle.backColor || '#111111';
    const assSize = Math.min(120, Math.max(32, captionStyle.fontSize)) * (clip.track === 1 ? 0.9 : 1) * (cs.scale || 1);
    const fontPx = assSize * fontRatio * scale;
    const outline = Math.min(14, Math.max(0, captionStyle.outlineWidth)) * scale;
    const shadow = Math.min(10, Math.max(0, captionStyle.shadowDepth)) * scale;
    const isSel = selectedCaptionId === clip.id;
    const words = hasWords
      ? clip.words!
      : clip.text.trim().split(/\s+/).filter(Boolean).map((w) => ({ word: w, start: clip.start, end: clip.end }));
    const karaoke = captionStyle.highlightMode !== 'plain' || isReveal;

    return (
      <div
        key={clip.id}
        onPointerDown={(ev) => handlePointerDown(ev, clip)}
        onPointerMove={(ev) => handlePointerMove(ev, clip)}
        onPointerUp={handlePointerUp}
        className={cx(
          'absolute z-20 cursor-grab touch-none select-none active:cursor-grabbing',
          'rounded-[3px] outline-offset-4',
          isSel ? 'outline outline-[1.5px] outline-[var(--st-accent)]' : 'hover:outline hover:outline-1 hover:outline-white/60'
        )}
        style={{
          left: `${pl.x}%`,
          top: `${pl.y}%`,
          maxWidth: `${((playW - 140) / playW) * 100}%`,
          width: 'max-content',
          transform: `translate(-50%, ${pl.ty}) translateY(${st.dy * scale}px) scale(${st.scale})`,
          opacity: st.opacity,
          transformOrigin: '50% 50%',
        }}
      >
        <div
          className="text-center"
          style={{
            fontFamily: `"${captionStyle.fontName}", "Arial Black", Impact, sans-serif`,
            fontSize: `${fontPx.toFixed(2)}px`,
            fontWeight: 900,
            lineHeight: 1.18,
            letterSpacing: `${scale}px`,
          }}
        >
          <span
            style={{
              background: boxed ? boxColor : 'transparent',
              padding: boxed ? `${(outline * 0.9).toFixed(1)}px ${(outline * 1.2).toFixed(1)}px` : undefined,
              boxDecorationBreak: 'clone',
              WebkitBoxDecorationBreak: 'clone',
              borderRadius: boxed ? `${Math.max(1, scale * 4)}px` : undefined,
            }}
          >
            {words.map((w, i) => {
              const spoken = karaoke ? t >= w.start : true;
              const color = isReveal ? base : !karaoke ? highlight : spoken ? highlight : base;
              return (
                <React.Fragment key={`${clip.id}_${i}`}>
                  <span
                    style={{
                      color,
                      visibility: isReveal && !spoken ? 'hidden' : 'visible',
                      WebkitTextStroke: !boxed && outline > 0 ? `${(outline * 2).toFixed(2)}px ${captionStyle.outlineColor}` : undefined,
                      paintOrder: 'stroke fill',
                      textShadow:
                        !boxed && shadow > 0
                          ? `${shadow.toFixed(1)}px ${shadow.toFixed(1)}px 0 rgba(0,0,0,0.6)`
                          : undefined,
                    }}
                  >
                    {transformWord(w.word)}
                  </span>
                  {i < words.length - 1 ? ' ' : ''}
                </React.Fragment>
              );
            })}
          </span>
        </div>
      </div>
    );
  };

  const zones = safeZone !== 'off' ? SAFE_ZONES[safeZone] : null;
  const progress = totalDuration > 0 ? clamp(t / totalDuration, 0, 1) : 0;

  return (
    <div ref={areaRef} className="relative flex h-full w-full items-center justify-center">
      <div
        ref={(el) => {
          canvasRef.current = el;
          if (typeof stageRef === 'function') stageRef(el);
          else if (stageRef && typeof stageRef === 'object') (stageRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
        }}
        onPointerDown={() => onCanvasClick()}
        className="st-canvas relative select-none overflow-hidden rounded-[10px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.06)]"
        style={{ width: box.w, height: box.h, background: bgColor, containerType: 'size' }}
      >
        {layers}

        {videoSettings.vignette && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.45) 100%)' }}
          />
        )}

        {videoSettings.showProgressBar && (
          <div
            className="pointer-events-none absolute left-0 top-0 z-10"
            style={{
              width: `${progress * 100}%`,
              height: Math.max(2, 10 * scale),
              background: videoSettings.progressBarColor || '#111111',
            }}
          />
        )}

        {showGrid && (
          <div className="pointer-events-none absolute inset-0 z-30">
            {[33.333, 66.666].map((p) => (
              <React.Fragment key={p}>
                <div className="absolute inset-y-0 w-px bg-white/40 mix-blend-difference" style={{ left: `${p}%` }} />
                <div className="absolute inset-x-0 h-px bg-white/40 mix-blend-difference" style={{ top: `${p}%` }} />
              </React.Fragment>
            ))}
          </div>
        )}

        {zones && (
          <div className="pointer-events-none absolute inset-0 z-30">
            {zones.zones.map((z) => (
              <div
                key={z.label}
                className="st-safezone absolute flex items-center justify-center"
                style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%` }}
              >
                <span className="rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/90">
                  {z.label}
                </span>
              </div>
            ))}
          </div>
        )}

        {guides.x && <div className="pointer-events-none absolute inset-y-0 left-1/2 z-40 w-px bg-[#ff3ea5]" />}
        {guides.y && <div className="pointer-events-none absolute inset-x-0 top-1/2 z-40 h-px bg-[#ff3ea5]" />}

        {visibleClips.map(renderCaption)}
      </div>
    </div>
  );
}
