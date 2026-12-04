'use client';

import React, { useId, useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

/* ---------------------------------------------------------------- Buttons */

export function IconButton({
  icon: Icon,
  label,
  onClick,
  active = false,
  disabled = false,
  shortcut,
  className,
  size = 'md',
  tone = 'default',
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  shortcut?: string;
  className?: string;
  size?: 'sm' | 'md';
  tone?: 'default' | 'danger';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      data-tip={shortcut ? `${label}  ${shortcut}` : label}
      className={cx(
        'st-tip inline-flex items-center justify-center rounded-md transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer',
        size === 'sm' ? 'h-7 w-7' : 'h-8 w-8',
        active
          ? 'bg-[var(--st-accent-soft)] text-[var(--st-accent)]'
          : tone === 'danger'
          ? 'text-[var(--st-muted)] hover:bg-red-500/10 hover:text-red-400'
          : 'text-[var(--st-muted)] hover:bg-white/[0.06] hover:text-[var(--st-text)]',
        className
      )}
    >
      <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </button>
  );
}

export function Button({
  children,
  onClick,
  variant = 'secondary',
  disabled,
  className,
  title,
  size = 'md',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  className?: string;
  title?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-all disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none',
        size === 'sm' ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-xs',
        variant === 'primary' &&
          'bg-[var(--st-accent)] text-[#14110a] hover:brightness-110 shadow-[0_0_0_1px_rgba(255,255,255,0.08)_inset,0_6px_20px_-8px_var(--st-accent)]',
        variant === 'secondary' &&
          'bg-white/[0.06] text-[var(--st-text)] hover:bg-white/[0.1] ring-1 ring-inset ring-white/[0.06]',
        variant === 'ghost' && 'text-[var(--st-muted)] hover:text-[var(--st-text)] hover:bg-white/[0.05]',
        variant === 'danger' && 'bg-red-500/10 text-red-300 hover:bg-red-500/20 ring-1 ring-inset ring-red-500/20',
        className
      )}
    >
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- Layout */

export function Section({
  title,
  children,
  action,
  collapsible = false,
  defaultOpen = true,
  icon: Icon,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-[var(--st-border)] px-4 py-3.5 last:border-b-0">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--st-muted)] cursor-pointer hover:text-[var(--st-text)]"
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            {title}
            <ChevronDown className={cx('h-3 w-3 transition-transform', !open && '-rotate-90')} />
          </button>
        ) : (
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--st-muted)]">
            {Icon && <Icon className="h-3.5 w-3.5" />}
            {title}
          </h3>
        )}
        {action}
      </div>
      {(!collapsible || open) && <div className="space-y-3">{children}</div>}
    </section>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <div className="mb-1.5 text-[11px] font-medium text-[var(--st-muted)]">{label}</div>
      {children}
      {hint && <p className="mt-1 text-[10.5px] leading-snug text-[var(--st-faint)]">{hint}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- Inputs */

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  defaultValue,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  defaultValue?: number;
  disabled?: boolean;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  const isDefault = defaultValue === undefined || Math.abs(value - defaultValue) < step / 2;
  return (
    <div className={cx(disabled && 'opacity-40 pointer-events-none')}>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className="text-[11px] font-medium text-[var(--st-muted)]">
          {label}
        </label>
        <div className="flex items-center gap-1">
          {!isDefault && (
            <button
              type="button"
              onClick={() => onChange(defaultValue!)}
              aria-label={`Reset ${label}`}
              className="rounded p-0.5 text-[var(--st-faint)] hover:text-[var(--st-text)] cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
          <span className="min-w-[38px] text-right font-mono text-[11px] tabular-nums text-[var(--st-text)]">
            {format ? format(value) : value}
          </span>
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => defaultValue !== undefined && onChange(defaultValue)}
        className="st-range"
        style={{ ['--pct' as string]: `${clampPct(pct)}%` }}
      />
    </div>
  );
}

function clampPct(p: number) {
  return Math.min(100, Math.max(0, p));
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  size = 'md',
}: {
  value: T;
  options: Array<{ value: T; label: React.ReactNode; title?: string }>;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="flex rounded-lg bg-black/30 p-0.5 ring-1 ring-inset ring-white/[0.05]">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex flex-1 items-center justify-center gap-1 rounded-md font-semibold transition-all cursor-pointer',
            size === 'sm' ? 'h-6 px-1.5 text-[10.5px]' : 'h-7 px-2 text-[11px]',
            value === o.value
              ? 'bg-white/[0.1] text-[var(--st-text)] shadow-sm'
              : 'text-[var(--st-muted)] hover:text-[var(--st-text)]'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span>
        <span className="block text-xs font-medium text-[var(--st-text)]">{label}</span>
        {hint && <span className="block text-[10.5px] text-[var(--st-faint)]">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative h-[18px] w-8 shrink-0 rounded-full transition-colors cursor-pointer',
          checked ? 'bg-[var(--st-accent)]' : 'bg-white/[0.12]'
        )}
      >
        <span
          className={cx(
            'absolute left-0 top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-[16px]' : 'translate-x-[2px]'
          )}
        />
      </button>
    </label>
  );
}

export function ColorInput({
  label,
  value,
  onChange,
  onReset,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onReset?: () => void;
}) {
  return (
    <label className="group flex cursor-pointer items-center gap-2 rounded-lg bg-black/25 px-2 py-1.5 ring-1 ring-inset ring-white/[0.05] hover:ring-white/[0.12]">
      <span className="relative h-5 w-5 shrink-0 overflow-hidden rounded-md ring-1 ring-white/20" style={{ background: value }}>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[10.5px] text-[var(--st-muted)]">{label}</span>
        <span className="block font-mono text-[10.5px] uppercase text-[var(--st-text)]">{value}</span>
      </span>
      {onReset && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onReset();
          }}
          aria-label={`Reset ${label}`}
          className="rounded p-0.5 text-[var(--st-faint)] opacity-0 transition group-hover:opacity-100 hover:text-[var(--st-text)] cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      )}
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  step = 0.05,
  min,
  suffix = 's',
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  suffix?: string;
}) {
  return (
    <label className="block rounded-lg bg-black/25 px-2.5 py-1.5 ring-1 ring-inset ring-white/[0.05] focus-within:ring-[var(--st-accent)]/60">
      <span className="block text-[10px] font-medium uppercase tracking-wider text-[var(--st-faint)]">{label}</span>
      <span className="flex items-baseline gap-1">
        <input
          type="number"
          step={step}
          min={min}
          value={Number.isFinite(value) ? Number(value.toFixed(3)) : 0}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full bg-transparent font-mono text-xs tabular-nums text-[var(--st-text)] outline-none"
        />
        <span className="text-[10px] text-[var(--st-faint)]">{suffix}</span>
      </span>
    </label>
  );
}

export function Select<T extends string>({
  value,
  onChange,
  children,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('relative', className)}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-8 w-full cursor-pointer appearance-none rounded-lg bg-black/25 pl-2.5 pr-7 text-xs font-medium text-[var(--st-text)] outline-none ring-1 ring-inset ring-white/[0.06] hover:ring-white/[0.12] focus:ring-[var(--st-accent)]/60"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--st-muted)]" />
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-white/10 bg-white/[0.06] px-1 font-mono text-[10px] font-semibold text-[var(--st-text)]">
      {children}
    </kbd>
  );
}

export function EmptyHint({ icon: Icon, title, body }: { icon: React.ComponentType<{ className?: string }>; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.05] ring-1 ring-white/[0.06]">
        <Icon className="h-5 w-5 text-[var(--st-muted)]" />
      </div>
      <p className="text-xs font-semibold text-[var(--st-text)]">{title}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-[var(--st-faint)]">{body}</p>
    </div>
  );
}
