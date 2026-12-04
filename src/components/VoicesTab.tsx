'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  Gauge,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Subtitles,
  Upload,
  Volume2,
  Waves,
} from 'lucide-react';
import { VOICE_CATALOG, VOICE_SAMPLE_TEXT } from '@/../lib/constants.mjs';
import { EXPRESSION_CATEGORIES, EXPRESSION_PRESETS, EXPRESSIVE_DEMO_TEXT } from '@/../lib/expressions.mjs';
import type { AudioManifest, ProjectScript } from '@/../lib/index';
import ExpressionEditor from '@/components/voice/ExpressionEditor';
import VoicePicker, { VoiceAvatar, voiceDisplayName, voiceMeta, type VoiceEntry } from '@/components/voice/VoicePicker';

export type TtsProvider = 'auto' | 'edge' | 'google';
export interface VoiceSettingsState {
  provider: TtsProvider;
  voice: string;
  speed: number;
  pitchHz: number;
}

const LANG_SAMPLE_TEXT: Record<string, string> = {
  Spanish: '¡Hola! Te voy a contar una historia increíble.',
  Portuguese: 'Olá! Vou te contar uma história incrível.',
  French: 'Salut ! Je vais te raconter une histoire incroyable.',
  German: 'Hallo! Ich erzähle dir eine unglaubliche Geschichte.',
  Italian: 'Ciao! Ti racconto una storia incredibile.',
  Hindi: 'नमस्ते! आज एक कमाल की कहानी सुनिए।',
  Urdu: 'السلام علیکم! آج ایک زبردست کہانی سنیے۔',
  Arabic: 'مرحباً! استمع إلى هذه القصة الرائعة.',
  Indonesian: 'Halo! Dengarkan cerita yang luar biasa ini.',
  Turkish: 'Merhaba! Bu harika hikâyeyi dinle.',
  Japanese: 'こんにちは！すごいお話を聞いてください。',
  Korean: '안녕하세요! 놀라운 이야기를 들려드릴게요.',
};

export function sampleTextFor(v: VoiceEntry | undefined) {
  if (!v) return VOICE_SAMPLE_TEXT.male;
  if (v.lang && LANG_SAMPLE_TEXT[v.lang]) return LANG_SAMPLE_TEXT[v.lang];
  return (VOICE_SAMPLE_TEXT as Record<string, string>)[v.category] || VOICE_SAMPLE_TEXT.male;
}

const SPEED_PRESETS = [
  { label: 'Calm', value: 0.95 },
  { label: 'Natural', value: 1.0 },
  { label: 'Shorts', value: 1.1 },
  { label: 'Hype', value: 1.2 },
];

interface VoicesTabProps {
  projectName: string;
  script: ProjectScript;
  settings: VoiceSettingsState;
  onSettingsChange: (patch: Partial<VoiceSettingsState>) => void;
  onNarrationChange: (sceneIndex: number, text: string) => void;
  hasGoogleKey: boolean;
  generateCaptions: boolean;
  onGenerateCaptionsChange: (v: boolean) => void;
  generatingAudio: boolean;
  onGenerate: () => void;
  logs: string[];
  audioManifest: AudioManifest | null;
  uploadingAudioScene: number | null;
  onUploadSceneAudio: (sceneNumber: number, file: File) => void;
  onClearCustomSceneAudio: (sceneNumber: number) => void;
  captionsSrt: string;
  captionsAss: string;
  mediaBust: number;
  onError: (msg: string) => void;
}

export default function VoicesTab(props: VoicesTabProps) {
  const {
    projectName,
    script,
    settings,
    onSettingsChange,
    onNarrationChange,
    hasGoogleKey,
    generateCaptions,
    onGenerateCaptionsChange,
    generatingAudio,
    onGenerate,
    logs,
    audioManifest,
    uploadingAudioScene,
    onUploadSceneAudio,
    onClearCustomSceneAudio,
    captionsSrt,
    captionsAss,
    mediaBust,
    onError,
  } = props;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [playground, setPlayground] = useState(EXPRESSIVE_DEMO_TEXT);
  const [showSubs, setShowSubs] = useState(false);
  const [section, setSection] = useState<'script' | 'playground'>('script');

  const voice = VOICE_CATALOG.find((v) => v.id === settings.voice) as VoiceEntry | undefined;
  const isPremium = voice?.provider === 'google';

  useEffect(() => {
    const a = new Audio();
    audioRef.current = a;
    const done = () => setPlayingKey(null);
    a.addEventListener('ended', done);
    a.addEventListener('pause', done);
    return () => {
      a.pause();
      a.removeEventListener('ended', done);
      a.removeEventListener('pause', done);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const stop = () => {
    audioRef.current?.pause();
    setPlayingKey(null);
  };

  const play = async (key: string, opts: { voice: VoiceEntry | undefined; voiceId: string; pitchHz: number; text: string }) => {
    stop();
    setLoadingKey(key);
    try {
      const res = await fetch('/api/voices/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: opts.voice?.provider || 'edge',
          voice: opts.voiceId,
          speed: settings.speed,
          pitchHz: opts.pitchHz,
          text: opts.text,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Preview failed');
      }
      const blob = await res.blob();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(blob);
      const a = audioRef.current!;
      a.src = urlRef.current;
      await a.play();
      setPlayingKey(key);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Voice preview failed');
    } finally {
      setLoadingKey(null);
    }
  };

  const playWithCurrent = (key: string, text: string) =>
    play(key, { voice, voiceId: settings.voice, pitchHz: settings.pitchHz, text });

  const playScene = (sceneNumber: number) => {
    const key = `scene-audio-${sceneNumber}`;
    stop();
    const a = audioRef.current!;
    a.src = `/api/projects/${encodeURIComponent(projectName)}/files/audio/scene_${sceneNumber}.mp3?t=${mediaBust}`;
    a.play()
      .then(() => setPlayingKey(key))
      .catch(() => onError('Could not play scene audio'));
  };

  const pickVoice = (v: VoiceEntry) => {
    onSettingsChange({
      voice: v.id,
      pitchHz: v.defaultPitch ?? 0,
      ...(v.provider === 'google' && settings.provider === 'edge' ? { provider: 'auto' as TtsProvider } : {}),
    });
  };

  const narratedScenes = useMemo(
    () => script.scenes.map((s, idx) => ({ s, idx })).filter(({ s }) => s.video_audio !== 'keep_video'),
    [script.scenes]
  );

  const usedCues = useMemo(() => {
    const counts = new Map<string, number>();
    script.scenes.forEach((s) =>
      (s.narration_segment || '').split('\n').forEach((line) => {
        const m = line.match(/^\s*\(([^)]+)\)/);
        if (m) counts.set(m[1].trim().toLowerCase(), (counts.get(m[1].trim().toLowerCase()) || 0) + 1);
      })
    );
    return counts;
  }, [script.scenes]);

  const totalWords = script.scenes.reduce(
    (n, s) => n + (s.narration_segment || '').replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean).length,
    0
  );
  const estSeconds = totalWords / (2.5 * settings.speed);
  const defaultPitch = voice?.defaultPitch ?? 0;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        {/* Voice library */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <header className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Voice library</h2>
              <p className="text-xs text-slate-500">
                {VOICE_CATALOG.filter((v) => v.provider !== 'google').length} free voices, including kids, accents and 12 languages. Hover a card to hear it.
              </p>
            </div>
          </header>
          <VoicePicker
            value={settings.voice}
            onChange={pickVoice}
            hasGoogleKey={hasGoogleKey}
            previewingId={loadingKey?.startsWith('voice-') ? loadingKey.slice(6) : null}
            playingId={playingKey?.startsWith('voice-') ? playingKey.slice(6) : null}
            onPreview={(v) => play(`voice-${v.id}`, { voice: v, voiceId: v.id, pitchHz: v.defaultPitch ?? 0, text: sampleTextFor(v) })}
            onStopPreview={stop}
          />
        </section>

        {/* Script & expressions */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Expressions</h2>
              <p className="text-xs text-slate-500">
                Each line gets one expression. Click the chip at the start of a line to change it.
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              {(
                [
                  { id: 'script', label: 'Script' },
                  { id: 'playground', label: 'Playground' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSection(t.id)}
                  className={`h-7 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                    section === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </header>

          <div className="space-y-4 p-5">
            {section === 'script' ? (
              narratedScenes.length ? (
                narratedScenes.map(({ s, idx }) => (
                  <div key={s.scene_number} className="grid grid-cols-[36px_minmax(0,1fr)] gap-3">
                    <div className="pt-1.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white">
                        {s.scene_number}
                      </span>
                    </div>
                    <ExpressionEditor
                      size="sm"
                      value={s.narration_segment}
                      onChange={(text) => onNarrationChange(idx, text)}
                      onPreviewLine={(line) => playWithCurrent(`line-${s.scene_number}`, line)}
                      previewing={loadingKey === `line-${s.scene_number}`}
                      placeholder="What should the narrator say?"
                    />
                  </div>
                ))
              ) : (
                <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
                  Every scene uses its own video audio, so there is no narration to voice.
                </p>
              )
            ) : (
              <div className="space-y-3">
                <ExpressionEditor
                  value={playground}
                  onChange={setPlayground}
                  onPreviewLine={(line) => playWithCurrent('playground-line', line)}
                  previewing={loadingKey === 'playground-line'}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500">Try lines here without touching your script.</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPlayground(EXPRESSIVE_DEMO_TEXT)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(loadingKey) || !playground.trim()}
                      onClick={() => (playingKey === 'playground' ? stop() : playWithCurrent('playground', playground))}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      {loadingKey === 'playground' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : playingKey === 'playground' ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                      )}
                      Play all lines
                    </button>
                  </div>
                </div>
              </div>
            )}

            <details className="group rounded-xl bg-slate-50 px-3.5 py-2.5">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-slate-600">
                What each expression does ({EXPRESSION_PRESETS.length})
                <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" />
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {EXPRESSION_CATEGORIES.map((cat: { id: string; label: string }) => (
                  <div key={cat.id}>
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{cat.label}</p>
                    <ul className="space-y-1">
                      {EXPRESSION_PRESETS.filter((p: { category: string }) => p.category === cat.id).map(
                        (p: { id: string; label: string; cue: string; color: string; description: string }) => (
                          <li key={p.id} className="flex items-start gap-1.5 text-[11px] leading-snug text-slate-600">
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
                            <span>
                              <b className="font-semibold text-slate-800">{p.label}</b> {p.description}
                              {usedCues.get(p.cue.toLowerCase()) ? (
                                <span className="ml-1 rounded bg-white px-1 text-[9.5px] font-semibold text-slate-500">
                                  ×{usedCues.get(p.cue.toLowerCase())}
                                </span>
                              ) : null}
                            </span>
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          </div>
        </section>

        {/* Scene audio */}
        {audioManifest && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <header className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Scene audio</h2>
                <p className="text-xs text-slate-500">{audioManifest.totalDuration.toFixed(1)}s total · upload your own recording for any scene</p>
              </div>
            </header>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
              {audioManifest.scenes.map((s) => {
                const isCustom =
                  s.source === 'custom' || Boolean(script.scenes.find((sc) => sc.scene_number === s.scene_number)?.custom_audio);
                const pct = audioManifest.totalDuration ? (s.duration / audioManifest.totalDuration) * 100 : 0;
                const key = `scene-audio-${s.scene_number}`;
                return (
                  <div key={s.scene_number} className="flex flex-wrap items-center gap-3 bg-white px-3 py-2.5">
                    {s.audioFile ? (
                      <button
                        type="button"
                        onClick={() => (playingKey === key ? stop() : playScene(s.scene_number))}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white hover:bg-slate-700 cursor-pointer"
                        aria-label={`Play scene ${s.scene_number}`}
                      >
                        {playingKey === key ? <Square className="h-3 w-3 fill-current" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
                      </button>
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700" title="Uses the clip's own audio">
                        <Volume2 className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <div className="min-w-[140px] flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-800">Scene {s.scene_number}</span>
                        {isCustom && <span className="rounded bg-indigo-100 px-1.5 text-[10px] font-bold text-indigo-700">Your recording</span>}
                        {!s.audioFile && <span className="rounded bg-emerald-100 px-1.5 text-[10px] font-bold text-emerald-700">Video audio</span>}
                        <span className="ml-auto font-mono text-[11px] text-slate-400">{s.duration.toFixed(1)}s</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400" style={{ width: `${Math.max(4, pct)}%` }} />
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <label className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">
                        {uploadingAudioScene === s.scene_number ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                        Replace
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) onUploadSceneAudio(s.scene_number, f);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => onClearCustomSceneAudio(s.scene_number)}
                          disabled={uploadingAudioScene === s.scene_number}
                          title="Go back to the AI narrator"
                          className="inline-flex h-8 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-2 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Subtitles */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <button
            type="button"
            onClick={() => setShowSubs((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-4 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Subtitles className="h-4 w-4 text-slate-400" />
              <span>
                <span className="block text-sm font-bold text-slate-900">Subtitle files</span>
                <span className="block text-xs text-slate-500">
                  {captionsSrt ? 'Word-timed .srt and .ass files are ready' : 'Created when you generate audio with subtitles on'}
                </span>
              </span>
            </span>
            <span className="flex items-center gap-2">
              {captionsSrt && (
                <a
                  href={`/api/projects/${encodeURIComponent(projectName)}/files/audio/captions.srt`}
                  download={`${projectName}_captions.srt`}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> .srt
                </a>
              )}
              <ChevronDown className={`h-4 w-4 text-slate-400 transition ${showSubs ? 'rotate-180' : ''}`} />
            </span>
          </button>
          {showSubs && (
            <div className="grid gap-3 border-t border-slate-100 p-5 lg:grid-cols-2">
              <div>
                <p className="mb-1 text-[11px] font-semibold text-slate-500">SRT</p>
                <pre className="h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700">
                  {captionsSrt || 'No subtitles yet.'}
                </pre>
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold text-slate-500">ASS karaoke</p>
                <pre className="h-56 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
                  {captionsAss || 'No .ass file yet.'}
                </pre>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Sticky voice settings */}
      <aside className="xl:sticky xl:top-40 xl:self-start">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-5 text-white">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Narrator</p>
            {voice ? (
              <div className="mt-2 flex items-center gap-3">
                <VoiceAvatar voice={voice} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-bold">{voiceDisplayName(voice)}</p>
                  <p className="truncate text-xs text-white/60">{voice.style}</p>
                  <p className="mt-0.5 truncate text-[10.5px] text-white/45">{voiceMeta(voice)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => (playingKey === 'current' ? stop() : playWithCurrent('current', sampleTextFor(voice)))}
                  disabled={loadingKey === 'current'}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-900 shadow hover:bg-amber-300 cursor-pointer"
                  aria-label="Preview narrator"
                >
                  {loadingKey === 'current' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : playingKey === 'current' ? (
                    <Square className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  )}
                </button>
              </div>
            ) : (
              <p className="mt-2 text-sm text-white/70">Custom voice: {settings.voice}</p>
            )}
            {isPremium && !hasGoogleKey && (
              <p className="mt-3 rounded-lg bg-amber-400/15 px-2.5 py-1.5 text-[11px] text-amber-200">
                This premium voice needs a Google key (Settings). Without it, a free voice is used.
              </p>
            )}
          </div>

          <div className="space-y-5 p-5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Gauge className="h-3.5 w-3.5 text-slate-400" /> Speed
                </span>
                <span className="font-mono text-xs font-semibold text-slate-900">{settings.speed.toFixed(2)}×</span>
              </div>
              <div className="mb-2 grid grid-cols-4 gap-1">
                {SPEED_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => onSettingsChange({ speed: p.value })}
                    className={`h-7 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                      Math.abs(settings.speed - p.value) < 0.001 ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={0.8}
                max={1.4}
                step={0.05}
                value={settings.speed}
                onChange={(e) => onSettingsChange({ speed: Number(e.target.value) })}
                className="w-full accent-slate-900"
                aria-label="Speaking speed"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Waves className="h-3.5 w-3.5 text-slate-400" /> Pitch
                </span>
                <span className="flex items-center gap-2">
                  {settings.pitchHz !== defaultPitch && (
                    <button
                      type="button"
                      onClick={() => onSettingsChange({ pitchHz: defaultPitch })}
                      className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {settings.pitchHz >= 0 ? `+${settings.pitchHz}` : settings.pitchHz} Hz
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={60}
                step={2}
                value={settings.pitchHz}
                onChange={(e) => onSettingsChange({ pitchHz: Number(e.target.value) })}
                className="w-full accent-slate-900"
                aria-label="Voice pitch"
              />
              <div className="mt-0.5 flex justify-between text-[10px] text-slate-400">
                <span>Deeper</span>
                <span>Higher</span>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700">Engine</p>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'edge', label: 'Free' },
                    { id: 'google', label: 'Google' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={p.id === 'google' && !hasGoogleKey}
                    onClick={() => onSettingsChange({ provider: p.id })}
                    title={p.id === 'google' && !hasGoogleKey ? 'Add a Google key in Settings first' : undefined}
                    className={`h-7 rounded-md text-[11px] font-semibold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                      settings.provider === p.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[10.5px] leading-snug text-slate-400">
                {settings.provider === 'auto'
                  ? 'Free Edge voices, and Google only for premium voices when a key is set.'
                  : settings.provider === 'edge'
                  ? 'Always uses free Edge voices. No key needed.'
                  : 'Uses Google Cloud Text-to-Speech.'}
              </p>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
              <span>
                <span className="block text-xs font-semibold text-slate-800">Make subtitles</span>
                <span className="block text-[10.5px] text-slate-500">Word-timed captions for the render</span>
              </span>
              <span className="relative inline-flex">
                <input
                  type="checkbox"
                  checked={generateCaptions}
                  onChange={(e) => onGenerateCaptionsChange(e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-5 w-9 rounded-full bg-slate-200 transition peer-checked:bg-slate-900" />
                <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
              </span>
            </label>

            <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              {totalWords} words · about <b className="text-slate-700">{Math.round(estSeconds)}s</b> of narration
            </div>

            <button
              type="button"
              onClick={onGenerate}
              disabled={generatingAudio}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {generatingAudio ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4 text-amber-300" />}
              {generatingAudio ? 'Recording voiceover…' : audioManifest ? 'Regenerate voiceover' : 'Generate voiceover'}
            </button>

            {logs.length > 0 && (
              <details className="rounded-xl border border-slate-200 px-3 py-2">
                <summary className="cursor-pointer text-[11px] font-semibold text-slate-500">Last run log ({logs.length})</summary>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[10px] text-slate-500">{logs.join('\n')}</pre>
              </details>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
