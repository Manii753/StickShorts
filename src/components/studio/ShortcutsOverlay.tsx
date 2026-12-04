'use client';

import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { Kbd } from './ui';

const GROUPS: Array<{ title: string; items: Array<[string[], string]> }> = [
  {
    title: 'Playback',
    items: [
      [['Space'], 'Play / pause'],
      [['←', '→'], 'Step one frame'],
      [['Shift', '← →'], 'Jump one second'],
      [['↑', '↓'], 'Previous / next scene'],
      [['Home', 'End'], 'Go to start / end'],
      [['M'], 'Mute preview'],
    ],
  },
  {
    title: 'Editing',
    items: [
      [['S'], 'Split at playhead'],
      [['Del'], 'Delete selection'],
      [['⌘', 'D'], 'Duplicate caption'],
      [['T'], 'Add title at playhead'],
      [['⌘', 'Z'], 'Undo'],
      [['⌘', '⇧', 'Z'], 'Redo'],
      [['⌘', 'S'], 'Save project'],
    ],
  },
  {
    title: 'View',
    items: [
      [['+', '−'], 'Zoom timeline'],
      [['G'], 'Rule-of-thirds grid'],
      [['Z'], 'Cycle safe zones'],
      [['F'], 'Fullscreen preview'],
      [['Esc'], 'Deselect / exit fullscreen'],
      [['?'], 'Show this panel'],
    ],
  },
];

export default function ShortcutsOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Keyboard shortcuts"
        onClick={(e) => e.stopPropagation()}
        className="st-pop w-full max-w-[720px] rounded-2xl border border-[var(--st-border)] bg-[var(--st-panel)] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--st-border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[var(--st-accent)]" />
            <p className="text-sm font-semibold text-[var(--st-text)]">Keyboard shortcuts</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-[var(--st-muted)] hover:bg-white/[0.06] hover:text-[var(--st-text)] cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-6 p-5 sm:grid-cols-3">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--st-faint)]">{g.title}</p>
              <ul className="space-y-2">
                {g.items.map(([keys, label]) => (
                  <li key={label} className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[var(--st-muted)]">{label}</span>
                    <span className="flex shrink-0 gap-1">
                      {keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
