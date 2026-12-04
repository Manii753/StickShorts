'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Film,
  Image as ImageIcon,
  KeyRound,
  Mic,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';

interface HowToGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    num: '1',
    title: 'Create a Story & Script',
    icon: Sparkles,
    color: 'bg-amber-100 text-amber-800',
    points: [
      'Click "New StickShort" in the sidebar and enter any topic (or paste an existing script).',
      'Your story automatically splits into 7 or 8 timed scenes inside projects/<name>/script.json.',
      'Every scene gets a stick-figure illustration prompt with the black-marker white-background style suffix appended automatically.',
    ],
  },
  {
    num: '2',
    title: 'Add Illustrations & Pick Motion',
    icon: ImageIcon,
    color: 'bg-indigo-100 text-indigo-800',
    points: [
      'Click "Copy Full Prompt" (or use Prompts .txt) to generate art, then drag & drop or Bulk Upload PNGs or MP4/MOV video clips into scenes 1..N.',
      'For video clips, choose whether to Keep Video Audio, turn off video audio and use App Narrator instead, or Mix Both.',
      'Or click "Fill Missing Stick-Figures" for instant clean sketches (zero captions baked into images), and pick from 12 camera animations.',
    ],
  },
  {
    num: '3',
    title: 'Voices & Caption Studio',
    icon: Mic,
    color: 'bg-sky-100 text-sky-800',
    points: [
      'Browse 90+ free voices (kids & teens, accents, 12 languages) with search, filters and favorites. Hover a card to hear it. Your pick is saved with the project.',
      'Give each line an expression (Excited, Whisper, Giggly, Robot…) from the colored chip at the start of the line. It applies to the whole line, no tags to type.',
      'Open "Caption Studio" to pick presets or customize font, size, colors, pill box/outline, position, and karaoke mode with live 9:16 preview.',
      'Click "Apply & Rebuild Captions" to update subtitles in <50ms without re-generating voice audio.',
    ],
  },
  {
    num: '4',
    title: 'Customize & Export Video',
    icon: Film,
    color: 'bg-emerald-100 text-emerald-800',
    points: [
      'Open "Render & Export" to pick 14 scene-shift transitions (Slide, Wipe, Circle, Crossfade, Paper Flash, Pop-Zoom), 30/60fps, and resolution.',
      'Optionally add looping Background Music (MP3) with ducking, a top progress bar, vignette, or custom canvas color.',
      'Click "Render final_short.mp4", preview in the phone player, and download.',
    ],
  },
];

export default function HowToGuideModal({ open, onClose }: HowToGuideModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-amber-300">
                  <BookOpen className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    How to Use StickShorts Studio
                  </h2>
                  <p className="text-xs text-slate-500">
                    From idea to ready-to-upload 9:16 vertical Short in 4 simple steps
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {STEPS.map(({ num, title, icon: Icon, color, points }) => (
                  <div
                    key={num}
                    className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${color}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Step {num}
                        </p>
                        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                      </div>
                    </div>
                    <ul className="space-y-1.5 text-xs leading-relaxed text-slate-600">
                      {points.map((pt, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-emerald-900">
                    <KeyRound className="h-4 w-4 text-emerald-600" />
                    Do I Need API Keys?
                  </div>
                  <p className="text-xs leading-relaxed text-emerald-800">
                    No. Free Edge TTS (90+ voices), offline script splitting, test stick-figures, and FFmpeg video rendering all work with <strong>zero keys</strong>. Optional Google Cloud TTS, Gemini, or OpenAI keys can be added anytime under <strong>API Keys & Engines</strong>.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-amber-300">
                    <Terminal className="h-4 w-4" />
                    Terminal CLI Shortcuts
                  </div>
                  <div className="space-y-1 font-mono text-[11px] text-slate-300">
                    <p>npm run new -- &quot;Your Topic&quot;</p>
                    <p>npm run placeholders -- &lt;project&gt;</p>
                    <p>npm run audio -- &lt;project&gt;</p>
                    <p>npm run render -- &lt;project&gt;</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end border-t border-slate-100 px-6 py-3.5 bg-slate-50/70">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Got it, let&apos;s build
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
