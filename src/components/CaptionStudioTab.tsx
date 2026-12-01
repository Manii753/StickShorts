'use client';

import React, { useEffect, useState } from 'react';
import { Check, Download, Loader2, Sparkles, Type } from 'lucide-react';
import {
  CAPTION_FONT_OPTIONS,
  CAPTION_POSITION_OPTIONS,
  CAPTION_PRESETS,
} from '@/../lib/constants.mjs';
import type { CaptionStyleConfig } from '@/../lib/index';

interface CaptionStudioTabProps {
  projectName: string;
  captionStyle: CaptionStyleConfig;
  onChangeStyle: (next: CaptionStyleConfig) => void;
  hasAudio: boolean;
  captionsSrt: string;
  captionsAss: string;
  previewImageUrl: string | null;
  onRebuildCaptions: () => Promise<void>;
  rebuilding: boolean;
}

const SAMPLE_WORDS = ['SHRINK', 'ANY', 'HABIT'];

export default function CaptionStudioTab({
  projectName,
  captionStyle,
  onChangeStyle,
  hasAudio,
  captionsSrt,
  captionsAss,
  previewImageUrl,
  onRebuildCaptions,
  rebuilding,
}: CaptionStudioTabProps) {
  const [activeWordIdx, setActiveWordIdx] = useState(1);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveWordIdx((i) => (i + 1) % SAMPLE_WORDS.length);
    }, 700);
    return () => clearInterval(id);
  }, []);

  const updateField = <K extends keyof CaptionStyleConfig>(
    key: K,
    value: CaptionStyleConfig[K]
  ) => {
    onChangeStyle({ ...captionStyle, preset: 'custom', [key]: value });
  };

  const applyPreset = (presetId: string) => {
    const found = CAPTION_PRESETS.find((p) => p.id === presetId);
    if (found) {
      onChangeStyle({ ...(found.style as CaptionStyleConfig) });
    }
  };

  const previewFontSize = Math.max(13, Math.round((captionStyle.fontSize / 1080) * 260));
  const posAlignClass =
    captionStyle.position === 'top'
      ? 'top-8'
      : captionStyle.position === 'center'
      ? 'top-1/2 -translate-y-1/2'
      : captionStyle.position === 'lower_mid'
      ? 'bottom-24'
      : 'bottom-12';

  const formatSampleWord = (w: string) => {
    if (captionStyle.textTransform === 'uppercase') return w.toUpperCase();
    if (captionStyle.textTransform === 'lowercase') return w.toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
      {/* Left: Controls & Inspector */}
      <div className="space-y-5">
        {/* Preset Strip */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Type className="h-4.5 w-4.5 text-amber-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Caption Style Studio
                </h2>
                <p className="text-xs text-slate-500">
                  Customize typography, colors, karaoke mode, and placement without re-synthesizing voice audio.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRebuildCaptions}
              disabled={rebuilding || !hasAudio}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              {rebuilding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              )}
              Apply & Rebuild Captions
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {CAPTION_PRESETS.map((preset) => {
              const active = captionStyle.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    active
                      ? 'border-slate-900 bg-amber-50/70 shadow-sm'
                      : 'border-slate-200 bg-slate-50/60 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {preset.label}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-amber-700" />}
                  </div>
                  <div className="mt-1.5 flex items-center gap-1">
                    <span
                      className="h-3 w-3 rounded-full border border-slate-300"
                      style={{ backgroundColor: preset.style.secondaryColor }}
                    />
                    <span
                      className="h-3 w-3 rounded-full border border-slate-300"
                      style={{ backgroundColor: preset.style.primaryColor }}
                    />
                    <span className="ml-1 text-[10px] text-slate-500 truncate">
                      {preset.style.fontName}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Granular Grid */}
          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Font Family
              </label>
              <select
                value={captionStyle.fontName}
                onChange={(e) => updateField('fontName', e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                {CAPTION_FONT_OPTIONS.map((font) => (
                  <option key={font} value={font}>
                    {font}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Highlight Mode
              </label>
              <select
                value={captionStyle.highlightMode}
                onChange={(e) =>
                  updateField(
                    'highlightMode',
                    e.target.value as CaptionStyleConfig['highlightMode']
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                <option value="karaoke_fill">Smooth Karaoke Sweep (\kf)</option>
                <option value="word_pop">Instant Word Pop (\k)</option>
                <option value="plain">Clean Phrase (No Highlight)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Text Case
              </label>
              <select
                value={captionStyle.textTransform}
                onChange={(e) =>
                  updateField(
                    'textTransform',
                    e.target.value as CaptionStyleConfig['textTransform']
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                <option value="uppercase">ALL CAPS</option>
                <option value="original">Original Case</option>
                <option value="lowercase">lowercase</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Screen Position
              </label>
              <select
                value={captionStyle.position}
                onChange={(e) => {
                  const posId = e.target.value as CaptionStyleConfig['position'];
                  const posMeta = CAPTION_POSITION_OPTIONS.find((p) => p.id === posId);
                  onChangeStyle({
                    ...captionStyle,
                    preset: 'custom',
                    position: posId,
                    marginV: posMeta?.defaultMarginV ?? captionStyle.marginV,
                    customX: null,
                    customY: null,
                  });
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                {CAPTION_POSITION_OPTIONS.map((pos) => (
                  <option key={pos.id} value={pos.id}>
                    {pos.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Border Style
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'outline', label: 'Outlined' },
                    { id: 'boxed', label: 'Pill Box' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('boxStyle', opt.id)}
                    className={`rounded-xl border py-2 text-xs font-semibold cursor-pointer ${
                      captionStyle.boxStyle === opt.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Words Per Burst</span>
                <span className="font-mono">{captionStyle.maxWordsPerLine}</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={captionStyle.maxWordsPerLine}
                onChange={(e) => updateField('maxWordsPerLine', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
          </div>

          {/* Sliders + Colors */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Font Size</span>
                <span className="font-mono">{captionStyle.fontSize}px</span>
              </div>
              <input
                type="range"
                min={42}
                max={110}
                step={2}
                value={captionStyle.fontSize}
                onChange={(e) => updateField('fontSize', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Outline Thickness</span>
                <span className="font-mono">{captionStyle.outlineWidth}</span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={captionStyle.outlineWidth}
                onChange={(e) => updateField('outlineWidth', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Shadow Depth</span>
                <span className="font-mono">{captionStyle.shadowDepth}</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={1}
                value={captionStyle.shadowDepth}
                onChange={(e) => updateField('shadowDepth', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Vertical Offset</span>
                <span className="font-mono">{captionStyle.marginV}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={750}
                step={20}
                value={captionStyle.marginV}
                onChange={(e) => updateField('marginV', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4">
            {[
              { key: 'primaryColor' as const, label: 'Active Word' },
              { key: 'secondaryColor' as const, label: 'Base Text' },
              { key: 'outlineColor' as const, label: 'Outline' },
              { key: 'backColor' as const, label: 'Box / Shadow' },
            ].map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="color"
                  value={captionStyle[key]}
                  onChange={(e) => updateField(key, e.target.value)}
                  className="h-7 w-7 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                />
                <span>{label}</span>
              </label>
            ))}

            <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={captionStyle.popAnimation}
                onChange={(e) => updateField('popAnimation', e.target.checked)}
                className="h-4 w-4 accent-slate-900"
              />
              <span>Phrase Pop-In Bounce</span>
            </label>
          </div>
        </div>

        {/* Raw SRT & ASS Inspector */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Generated Subtitles (.srt / .ass)</h3>
            {captionsSrt && (
              <a
                href={`/api/projects/${encodeURIComponent(projectName)}/files/audio/captions.srt`}
                download={`${projectName}_captions.srt`}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                Download .SRT
              </a>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <pre className="h-48 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 whitespace-pre-wrap">
              {captionsSrt || 'Generate audio first to inspect timed SRT chunks.'}
            </pre>
            <pre className="h-48 overflow-auto rounded-xl bg-slate-900 p-3 font-mono text-[10px] text-emerald-300 whitespace-pre-wrap">
              {captionsAss || 'No .ass karaoke script generated yet.'}
            </pre>
          </div>
        </div>
      </div>

      {/* Right: Live 9:16 Caption Style Mockup */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col items-center h-fit">
        <div className="mb-3 flex w-full items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Live Caption Preview
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            9:16 Safe Zone
          </span>
        </div>

        <div className="relative w-full max-w-[270px] aspect-[9/16] overflow-hidden rounded-[24px] border-4 border-slate-900 bg-white shadow-lg">
          {previewImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewImageUrl}
              alt="Scene backdrop"
              className="h-full w-full object-contain opacity-90"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-white text-xs text-slate-300">
              9:16 Canvas
            </div>
          )}

          {/* Safe bottom UI overlay guide */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 border-t border-dashed border-slate-300/80 bg-slate-900/5 flex items-center justify-center">
            <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              TikTok / Shorts UI Zone
            </span>
          </div>

          {/* Live Styled Caption */}
          <div
            className={`pointer-events-none absolute inset-x-3 flex justify-center text-center ${posAlignClass}`}
          >
            <div
              className="inline-flex flex-wrap justify-center gap-x-1.5 rounded-lg px-2.5 py-1 leading-tight"
              style={{
                fontFamily: captionStyle.fontName,
                fontSize: `${previewFontSize}px`,
                fontWeight: 900,
                backgroundColor:
                  captionStyle.boxStyle === 'boxed' ? captionStyle.backColor : 'transparent',
                textShadow:
                  captionStyle.boxStyle === 'outline' && captionStyle.outlineWidth > 0
                    ? `0 0 4px ${captionStyle.outlineColor}, 1px 1px 0 ${captionStyle.outlineColor}, -1px -1px 0 ${captionStyle.outlineColor}, 1px -1px 0 ${captionStyle.outlineColor}, -1px 1px 0 ${captionStyle.outlineColor}`
                    : 'none',
              }}
            >
              {SAMPLE_WORDS.slice(0, Math.min(3, captionStyle.maxWordsPerLine)).map(
                (word, idx) => {
                  const isActive =
                    captionStyle.highlightMode !== 'plain' && idx <= activeWordIdx;
                  return (
                    <span
                      key={word}
                      style={{
                        color: isActive
                          ? captionStyle.primaryColor
                          : captionStyle.secondaryColor,
                      }}
                    >
                      {formatSampleWord(word)}
                    </span>
                  );
                }
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
