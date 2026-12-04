'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Plus, Play, Sparkles, X } from 'lucide-react';
import {
  EXPRESSION_CATEGORIES,
  EXPRESSION_PRESETS,
  findExpressionPreset,
  parseNarrationLines,
  serializeNarrationLines,
} from '@/../lib/expressions.mjs';

type Row = { key: string; cue: string | null; text: string };

let rowSeq = 0;
const nextKey = () => `r${++rowSeq}`;

/** Resolves a display preset for any cue (exact match, else first catalog word found inside it). */
export function presetForCue(cue: string | null) {
  if (!cue) return null;
  const exact = findExpressionPreset(cue);
  if (exact) return exact;
  const lower = cue.toLowerCase();
  return EXPRESSION_PRESETS.find((p) => lower.includes(p.cue.toLowerCase())) || null;
}

function toRows(value: string): Row[] {
  return parseNarrationLines(value).map((r: { cue: string | null; text: string }) => ({ key: nextKey(), cue: r.cue, text: r.text }));
}

function serialize(rows: Row[]) {
  return serializeNarrationLines(rows.map((r) => ({ cue: r.cue, text: r.text })));
}

interface ExpressionEditorProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** Audition a single line (receives the serialized `(Cue) text` line). */
  onPreviewLine?: (line: string) => void;
  previewing?: boolean;
  size?: 'sm' | 'md';
}

/**
 * Line-based narration editor. Each line is one row with its own expression chip; the whole line is
 * tinted in that expression's color. No tags to type — pick an expression from the chip menu.
 */
export default function ExpressionEditor({
  value,
  onChange,
  disabled = false,
  placeholder = 'Type a line…',
  onPreviewLine,
  previewing = false,
  size = 'md',
}: ExpressionEditorProps) {
  const [rows, setRows] = useState<Row[]>(() => toRows(value));
  const lastEmitted = useRef(value);
  const inputs = useRef(new Map<string, HTMLTextAreaElement>());
  const pendingFocus = useRef<{ key: string; pos: number } | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  // Re-sync only when the value changes from outside (e.g. undo, project switch).
  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setRows(toRows(value));
    }
  }, [value]);

  const commit = (next: Row[]) => {
    setRows(next);
    const text = serialize(next);
    lastEmitted.current = text;
    onChange(text);
  };

  useLayoutEffect(() => {
    const f = pendingFocus.current;
    if (!f) return;
    const el = inputs.current.get(f.key);
    if (el) {
      el.focus();
      el.setSelectionRange(f.pos, f.pos);
    }
    pendingFocus.current = null;
  });

  // Auto-grow every row textarea.
  useLayoutEffect(() => {
    inputs.current.forEach((el) => {
      el.style.height = '0px';
      el.style.height = `${el.scrollHeight}px`;
    });
  });

  const setRow = (key: string, patch: Partial<Row>) => commit(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const onText = (row: Row, raw: string) => {
    if (!raw.includes('\n')) return setRow(row.key, { text: raw });
    // Pasted / typed newlines → split into rows. The first piece keeps the expression.
    const pieces = raw.split(/\r?\n/);
    const idx = rows.findIndex((r) => r.key === row.key);
    const created = pieces.map((p, i) => (i === 0 ? { ...row, text: p } : { key: nextKey(), cue: null, text: p }));
    const next = [...rows.slice(0, idx), ...created, ...rows.slice(idx + 1)];
    pendingFocus.current = { key: created[created.length - 1].key, pos: created[created.length - 1].text.length };
    commit(next);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>, row: Row) => {
    const el = e.currentTarget;
    const idx = rows.findIndex((r) => r.key === row.key);
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const pos = el.selectionStart;
      const before = row.text.slice(0, pos).replace(/\s+$/, '');
      const after = row.text.slice(el.selectionEnd).replace(/^\s+/, '');
      const fresh: Row = { key: nextKey(), cue: null, text: after };
      pendingFocus.current = { key: fresh.key, pos: 0 };
      commit([...rows.slice(0, idx), { ...row, text: before }, fresh, ...rows.slice(idx + 1)]);
    } else if (e.key === 'Backspace' && el.selectionStart === 0 && el.selectionEnd === 0 && idx > 0) {
      e.preventDefault();
      const prev = rows[idx - 1];
      const joinAt = prev.text.length;
      const merged = { ...prev, text: row.text ? (prev.text ? `${prev.text} ${row.text}` : row.text) : prev.text };
      pendingFocus.current = { key: prev.key, pos: joinAt + (row.text && prev.text ? 1 : 0) };
      commit([...rows.slice(0, idx - 1), merged, ...rows.slice(idx + 1)]);
    } else if (e.key === 'ArrowUp' && el.selectionStart === 0 && idx > 0) {
      e.preventDefault();
      pendingFocus.current = { key: rows[idx - 1].key, pos: rows[idx - 1].text.length };
      setRows([...rows]);
    } else if (e.key === 'ArrowDown' && el.selectionEnd === row.text.length && idx < rows.length - 1) {
      e.preventDefault();
      pendingFocus.current = { key: rows[idx + 1].key, pos: 0 };
      setRows([...rows]);
    }
  };

  const removeRow = (key: string) => {
    if (rows.length <= 1) return commit([{ ...rows[0], cue: null, text: '' }]);
    commit(rows.filter((r) => r.key !== key));
  };

  const addRow = () => {
    const fresh: Row = { key: nextKey(), cue: null, text: '' };
    pendingFocus.current = { key: fresh.key, pos: 0 };
    commit([...rows, fresh]);
  };

  const textSize = size === 'sm' ? 'text-[13px]' : 'text-sm';

  return (
    <div className={`rounded-xl border border-slate-200 bg-white ${disabled ? 'opacity-60' : ''}`}>
      <div className="divide-y divide-slate-100">
        {rows.map((row, i) => {
          const preset = presetForCue(row.cue);
          const color = preset?.color || (row.cue ? '#64748b' : null);
          return (
            <div
              key={row.key}
              className="group relative flex items-start gap-2 py-1.5 pl-2 pr-1.5 first:rounded-t-xl last:rounded-b-xl"
              style={
                color
                  ? { background: `linear-gradient(90deg, ${color}1f, ${color}0a 55%, transparent)`, boxShadow: `inset 3px 0 0 ${color}` }
                  : undefined
              }
            >
              <span className="mt-[7px] w-4 shrink-0 text-right font-mono text-[10px] text-slate-300">{i + 1}</span>
              <div className="relative mt-[3px] shrink-0">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setMenuFor(menuFor === row.key ? null : row.key)}
                  className={`inline-flex h-6 items-center gap-1 rounded-full pl-2 pr-1.5 text-[11px] font-semibold transition cursor-pointer disabled:cursor-not-allowed ${
                    color ? 'text-white shadow-sm' : 'border border-dashed border-slate-300 text-slate-400 hover:border-slate-400 hover:text-slate-600'
                  }`}
                  style={color ? { background: color } : undefined}
                  aria-label={row.cue ? `Expression: ${row.cue}` : 'Add expression'}
                  aria-haspopup="menu"
                  aria-expanded={menuFor === row.key}
                >
                  {color ? null : <Sparkles className="h-3 w-3" />}
                  <span className="max-w-[120px] truncate">{preset ? (findExpressionPreset(row.cue) ? preset.label : row.cue) : row.cue || 'Expression'}</span>
                  <ChevronDown className="h-3 w-3 opacity-80" />
                </button>
                {menuFor === row.key && (
                  <ExpressionMenu
                    current={row.cue}
                    onPick={(cue) => {
                      setMenuFor(null);
                      setRow(row.key, { cue });
                      pendingFocus.current = { key: row.key, pos: row.text.length };
                    }}
                    onClose={() => setMenuFor(null)}
                  />
                )}
              </div>
              <textarea
                ref={(el) => {
                  if (el) inputs.current.set(row.key, el);
                  else inputs.current.delete(row.key);
                }}
                rows={1}
                value={row.text}
                disabled={disabled}
                placeholder={i === 0 ? placeholder : 'Next line…'}
                onChange={(e) => onText(row, e.target.value)}
                onKeyDown={(e) => onKeyDown(e, row)}
                className={`min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-1 leading-relaxed text-slate-900 placeholder:text-slate-300 focus:outline-none disabled:cursor-not-allowed ${textSize}`}
              />
              <div className="mt-[3px] flex shrink-0 items-center gap-0.5 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
                {onPreviewLine && row.text.trim() && (
                  <button
                    type="button"
                    disabled={disabled || previewing}
                    onClick={() => onPreviewLine(serialize([row]))}
                    title="Hear this line"
                    className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-slate-900 cursor-pointer"
                  >
                    {previewing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  </button>
                )}
                {rows.length > 1 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => removeRow(row.key)}
                    title="Remove line"
                    className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-red-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {!disabled && (
        <div className="flex items-center justify-between border-t border-slate-100 px-2.5 py-1.5">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Line
          </button>
          <span className="text-[10.5px] text-slate-400">Enter = new line · each line keeps one expression</span>
        </div>
      )}
    </div>
  );
}

function ExpressionMenu({
  current,
  onPick,
  onClose,
}: {
  current: string | null;
  onPick: (cue: string | null) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [custom, setCustom] = useState('');
  const currentPreset = useMemo(() => findExpressionPreset(current), [current]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      className="absolute left-0 top-8 z-50 w-[300px] rounded-2xl border border-slate-200 bg-white p-2.5 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)]"
    >
      <button
        type="button"
        onClick={() => onPick(null)}
        className={`mb-1.5 flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-semibold cursor-pointer ${
          !current ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50'
        }`}
      >
        Normal voice
        {!current && <Check className="h-3.5 w-3.5" />}
      </button>
      {EXPRESSION_CATEGORIES.map((cat: { id: string; label: string }) => (
        <div key={cat.id} className="mb-1.5">
          <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{cat.label}</p>
          <div className="flex flex-wrap gap-1">
            {EXPRESSION_PRESETS.filter((p: { category: string }) => p.category === cat.id).map(
              (p: { id: string; label: string; cue: string; color: string; description: string }) => {
                const active = currentPreset?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={p.description}
                    onClick={() => onPick(p.cue)}
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer"
                    style={
                      active
                        ? { background: p.color, borderColor: p.color, color: '#fff' }
                        : { borderColor: `${p.color}55`, color: p.color, background: `${p.color}10` }
                    }
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: active ? '#fff' : p.color }} />
                    {p.label}
                  </button>
                );
              }
            )}
          </div>
        </div>
      ))}
      <form
        className="mt-1 flex gap-1 border-t border-slate-100 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom.trim()) onPick(custom.trim());
        }}
      >
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Mix your own, e.g. Excited, fast"
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] focus:border-slate-400 focus:bg-white focus:outline-none"
        />
        <button type="submit" className="rounded-lg bg-slate-900 px-2 text-[11px] font-semibold text-white cursor-pointer">
          Use
        </button>
      </form>
    </div>
  );
}
