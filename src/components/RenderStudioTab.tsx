'use client';

import React, { useState } from 'react';
import {
  Download,
  Film,
  Loader2,
  Music,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ANIMATION_PRESETS,
  TRANSITION_PRESETS,
} from '@/../lib/constants.mjs';
import type {
  AnimationPresetId,
  ProjectSummary,
  TransitionPresetId,
  VideoSettingsConfig,
} from '@/../lib/index';

interface RenderStudioTabProps {
  summary: ProjectSummary;
  defaultAnimation: AnimationPresetId;
  transition: TransitionPresetId;
  videoSettings: VideoSettingsConfig;
  onChangeDefaultAnimation: (val: AnimationPresetId) => void;
  onChangeTransition: (val: TransitionPresetId) => void;
  onChangeVideoSettings: (next: VideoSettingsConfig) => void;
  onRender: () => Promise<void>;
  rendering: boolean;
  logs: string[];
  mediaBust: number;
  onBgmUpdated: () => Promise<void>;
}

const BG_SWATCHES = [
  { label: 'Pure White', hex: '#FFFFFF' },
  { label: 'Warm Paper', hex: '#FAF7F0' },
  { label: 'Sketch Cream', hex: '#F3EFE0' },
  { label: 'Chalk Dark', hex: '#141414' },
];

function formatBytes(bytes: number): string {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function RenderStudioTab({
  summary,
  defaultAnimation,
  transition,
  videoSettings,
  onChangeDefaultAnimation,
  onChangeTransition,
  onChangeVideoSettings,
  onRender,
  rendering,
  logs,
  mediaBust,
  onBgmUpdated,
}: RenderStudioTabProps) {
  const [uploadingBgm, setUploadingBgm] = useState(false);

  const selectedTransMeta = TRANSITION_PRESETS.find((t) => t.id === transition);
  const isXfade = selectedTransMeta?.kind === 'xfade';

  const updateSetting = <K extends keyof VideoSettingsConfig>(
    key: K,
    value: VideoSettingsConfig[K]
  ) => {
    onChangeVideoSettings({ ...videoSettings, [key]: value });
  };

  const handleBgmUpload = async (file: File) => {
    setUploadingBgm(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/projects/${encodeURIComponent(summary.name)}/bgm`, {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) throw new Error('BGM upload failed');
      await onBgmUpdated();
    } finally {
      setUploadingBgm(false);
    }
  };

  const handleRemoveBgm = async () => {
    setUploadingBgm(true);
    try {
      await fetch(`/api/projects/${encodeURIComponent(summary.name)}/bgm`, {
        method: 'DELETE',
      });
      await onBgmUpdated();
    } finally {
      setUploadingBgm(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {/* Scene Shifts & Motion */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Scene Shift Transitions & Motion
            </h2>
            <p className="text-xs text-slate-500">
              Control camera movement intensity and smooth FFmpeg scene-shift transitions (audio stays 100% synced).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Scene Shift Transition (14 Modes)
              </label>
              <select
                value={transition}
                onChange={(e) => onChangeTransition(e.target.value as TransitionPresetId)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
              >
                <optgroup label="Instant Cuts & Flash">
                  {TRANSITION_PRESETS.filter((t) => t.kind === 'instant').map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Smooth Scene Shifts (FFmpeg xfade)">
                  {TRANSITION_PRESETS.filter((t) => t.kind === 'xfade').map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Default Camera Animation (12 Modes)
              </label>
              <select
                value={defaultAnimation}
                onChange={(e) =>
                  onChangeDefaultAnimation(e.target.value as AnimationPresetId)
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
              >
                {ANIMATION_PRESETS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Motion Intensity</span>
                <span className="font-mono">{videoSettings.motionIntensity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.6}
                step={0.1}
                value={videoSettings.motionIntensity}
                onChange={(e) => updateSetting('motionIntensity', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>

            <div
              className={`rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 ${
                isXfade ? '' : 'opacity-50'
              }`}
            >
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Shift Duration (xfade)</span>
                <span className="font-mono">
                  {videoSettings.transitionDuration.toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={0.12}
                max={0.5}
                step={0.02}
                disabled={!isXfade}
                value={videoSettings.transitionDuration}
                onChange={(e) =>
                  updateSetting('transitionDuration', Number(e.target.value))
                }
                className="w-full accent-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Video Format, Overlays & Audio Mix */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Canvas, Overlays & Audio Mix
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Resolution & Aspect
              </label>
              <select
                value={videoSettings.resolution}
                onChange={(e) =>
                  updateSetting(
                    'resolution',
                    e.target.value as VideoSettingsConfig['resolution']
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                <option value="1080x1920">1080x1920 (9:16 Full HD)</option>
                <option value="720x1280">720x1280 (9:16 Fast Render)</option>
                <option value="1080x1350">1080x1350 (4:5 Feed)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Frame Rate
              </label>
              <select
                value={videoSettings.fps}
                onChange={(e) =>
                  updateSetting('fps', Number(e.target.value) as 30 | 60)
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                <option value={30}>30 fps (Standard Shorts)</option>
                <option value={60}>60 fps (Ultra-Smooth Motion)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                End Hold Pad
              </label>
              <select
                value={videoSettings.endPadSeconds}
                onChange={(e) =>
                  updateSetting('endPadSeconds', Number(e.target.value))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                <option value={0}>0.0s (Immediate cut)</option>
                <option value={0.2}>0.2s (Clean breath)</option>
                <option value={0.5}>0.5s (CTA hold)</option>
                <option value={1.0}>1.0s (Long hold)</option>
              </select>
            </div>
          </div>

          {/* Background Color Swatches */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-700">Canvas Fill:</span>
            {BG_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                onClick={() => updateSetting('backgroundColor', sw.hex)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  videoSettings.backgroundColor.toUpperCase() === sw.hex
                    ? 'border-slate-900 bg-slate-100'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-slate-300"
                  style={{ backgroundColor: sw.hex }}
                />
                {sw.label}
              </button>
            ))}
            <input
              type="color"
              value={videoSettings.backgroundColor}
              onChange={(e) => updateSetting('backgroundColor', e.target.value)}
              title="Custom canvas color"
              className="h-7 w-7 cursor-pointer rounded-lg border border-slate-200 p-0.5"
            />
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 cursor-pointer">
              <span className="text-xs font-semibold text-slate-800">Burn Captions</span>
              <input
                type="checkbox"
                checked={videoSettings.burnCaptions}
                onChange={(e) => updateSetting('burnCaptions', e.target.checked)}
                className="h-4 w-4 accent-slate-900"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 cursor-pointer">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-800">Progress Bar</span>
                {videoSettings.showProgressBar && (
                  <input
                    type="color"
                    value={videoSettings.progressBarColor}
                    onChange={(e) => updateSetting('progressBarColor', e.target.value)}
                    className="h-5 w-5 rounded border border-slate-300"
                  />
                )}
              </div>
              <input
                type="checkbox"
                checked={videoSettings.showProgressBar}
                onChange={(e) => updateSetting('showProgressBar', e.target.checked)}
                className="h-4 w-4 accent-slate-900"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 cursor-pointer">
              <span className="text-xs font-semibold text-slate-800">Soft Vignette</span>
              <input
                type="checkbox"
                checked={videoSettings.vignette}
                onChange={(e) => updateSetting('vignette', e.target.checked)}
                className="h-4 w-4 accent-slate-900"
              />
            </label>
          </div>

          {/* Audio Mixing: Pop SFX + BGM */}
          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Scene Pop SFX Volume</span>
                <span className="font-mono">{Math.round(videoSettings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.02}
                value={videoSettings.sfxVolume}
                onChange={(e) => updateSetting('sfxVolume', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Music className="h-3.5 w-3.5 text-slate-500" />
                  Background Music
                </span>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                    {uploadingBgm ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Upload className="h-3 w-3" />
                    )}
                    {summary.hasBgm ? 'Replace MP3' : 'Upload MP3'}
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleBgmUpload(f);
                      }}
                    />
                  </label>
                  {summary.hasBgm && (
                    <button
                      type="button"
                      onClick={handleRemoveBgm}
                      className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      title="Remove BGM"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {summary.hasBgm && (
                <div>
                  <div className="mb-0.5 flex justify-between text-[11px] font-semibold text-slate-600">
                    <span>BGM Ducking Volume</span>
                    <span className="font-mono">{Math.round(videoSettings.bgmVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.35}
                    step={0.02}
                    value={videoSettings.bgmVolume}
                    onChange={(e) => updateSetting('bgmVolume', Number(e.target.value))}
                    className="w-full accent-slate-900"
                  />
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onRender}
            disabled={rendering}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {rendering ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-amber-300" />
            )}
            {rendering ? 'Rendering Final Video...' : 'Render final_short.mp4'}
          </button>
        </div>

        {/* FFmpeg Console */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 text-white shadow-sm">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            FFmpeg Render Console
          </p>
          <pre className="h-36 overflow-auto font-mono text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
            {logs.length > 0
              ? logs.join('\n')
              : 'Ready. Configure scene animations, captions, and transitions above, then click Render.'}
          </pre>
        </div>
      </div>

      {/* Right: 9:16 Phone Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col items-center h-fit">
        <div className="mb-3 flex w-full items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Output Preview
          </span>
          {summary.hasOutput && (
            <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
              {formatBytes(summary.outputSizeBytes)}
            </span>
          )}
        </div>

        <div className="w-full max-w-[290px] aspect-[9/16] overflow-hidden rounded-[26px] border-4 border-slate-900 bg-black flex items-center justify-center shadow-lg">
          {summary.hasOutput ? (
            <video
              key={mediaBust}
              controls
              playsInline
              className="h-full w-full object-contain"
              src={`/api/projects/${encodeURIComponent(
                summary.name
              )}/files/output/final_short.mp4?t=${mediaBust}`}
            />
          ) : (
            <div className="p-6 text-center text-xs text-slate-400">
              <Film className="mx-auto mb-2 h-8 w-8 opacity-40" />
              No <code className="font-mono">final_short.mp4</code> rendered yet.
            </div>
          )}
        </div>

        {summary.hasOutput && (
          <a
            href={`/api/projects/${encodeURIComponent(
              summary.name
            )}/files/output/final_short.mp4?t=${mediaBust}`}
            download={`${summary.name}_final_short.mp4`}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-4 w-4" />
            Download final_short.mp4
          </a>
        )}
      </div>
    </div>
  );
}
