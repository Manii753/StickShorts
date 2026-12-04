'use client';

/* eslint-disable @next/next/no-img-element */
import React, { useId, useMemo } from 'react';
import { gradeToSvgMatrix, isIdentityGrade, resolveGrade } from '@/../lib/edit.mjs';
import { evaluateMotion, motionToCssTransform } from '@/../lib/motion.mjs';
import type { ResolvedEdit } from './utils';

/**
 * Renders a scene frame exactly like the renderer composes it:
 * framing (fit / fill / blur) → transform → color grade → camera motion.
 */
export function GradeFilterDef({ id, edit }: { id: string; edit: ResolvedEdit }) {
  const grade = resolveGrade(edit);
  if (isIdentityGrade(grade)) return null;
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <filter id={id} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={gradeToSvgMatrix(grade)} />
      </filter>
    </svg>
  );
}

export function useGradeFilter(edit: ResolvedEdit) {
  const rawId = useId();
  const id = `grade-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const identity = useMemo(() => isIdentityGrade(resolveGrade(edit)), [edit]);
  return { id, css: identity ? undefined : `url(#${id})` };
}

interface SceneVisualProps {
  src: string | null;
  isVideo: boolean;
  edit: ResolvedEdit;
  /** canvas aspect (width / height) */
  aspect: number;
  bgColor: string;
  /** CSS transform for camera motion (already evaluated) */
  motionTransform?: string;
  videoRef?: React.Ref<HTMLVideoElement>;
  /** poster used for the blurred background when the media is a video */
  posterSrc?: string | null;
  muted?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export default function SceneVisual({
  src,
  isVideo,
  edit,
  aspect,
  bgColor,
  motionTransform,
  videoRef,
  posterSrc,
  muted = true,
  className,
  style,
}: SceneVisualProps) {
  const grade = useGradeFilter(edit);
  const rot90 = edit.rotate === 90 || edit.rotate === 270;
  const objectFit = edit.fit === 'fill' ? 'cover' : 'contain';
  const sx = edit.scale * (edit.flip_h ? -1 : 1);
  const sy = edit.scale * (edit.flip_v ? -1 : 1);

  const mediaStyle: React.CSSProperties = {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: rot90 ? `${(100 / aspect).toFixed(3)}%` : '100%',
    height: rot90 ? `${(100 * aspect).toFixed(3)}%` : '100%',
    objectFit,
    transform: `translate(-50%, -50%) rotate(${edit.rotate}deg) scale(${sx}, ${sy})`,
    maxWidth: 'none',
  };

  const blurSrc = isVideo ? posterSrc : src;

  return (
    <div className={`absolute inset-0 overflow-hidden ${className || ''}`} style={{ background: bgColor, ...style }}>
      <GradeFilterDef id={grade.id} edit={edit} />
      <div
        className="absolute inset-0 will-change-transform"
        style={{ transform: motionTransform, transformOrigin: '50% 50%' }}
      >
        <div className="absolute inset-0" style={{ filter: grade.css }}>
          {edit.fit === 'blur' && blurSrc && (
            <img
              src={blurSrc}
              alt=""
              aria-hidden
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ filter: 'blur(18px) brightness(0.94)', transform: 'scale(1.12)' }}
            />
          )}
          {src && (
            <div
              className="absolute inset-0"
              style={{ transform: `translate(${edit.offset_x}%, ${edit.offset_y}%)` }}
            >
              {isVideo ? (
                <video
                  ref={videoRef}
                  src={src}
                  playsInline
                  muted={muted}
                  preload="auto"
                  style={mediaStyle}
                />
              ) : (
                <img src={src} alt="" draggable={false} style={mediaStyle} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function motionTransformAt(opts: {
  preset: string;
  sceneIndex: number;
  edit: ResolvedEdit;
  intensity: number;
  t: number;
  duration: number;
  popIn?: boolean;
  enabled?: boolean;
}) {
  if (opts.enabled === false) return undefined;
  const sample = evaluateMotion({
    preset: opts.preset,
    sceneIndex: opts.sceneIndex,
    easing: opts.edit.motion_easing,
    amp: opts.edit.motion_intensity ?? opts.intensity,
    custom: opts.edit.motion_custom,
    t: opts.t,
    duration: opts.duration,
    popIn: opts.popIn,
  });
  return motionToCssTransform(sample);
}
