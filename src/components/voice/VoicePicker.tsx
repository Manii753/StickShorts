'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, KeyRound, Loader2, Play, Search, Star, Square } from 'lucide-react';
import { VOICE_CATALOG, VOICE_CATEGORIES } from '@/../lib/constants.mjs';

export type VoiceEntry = (typeof VOICE_CATALOG)[number] & { age?: string; lang?: string };

const CATEGORY_HUE: Record<string, number> = { kids: 28, male: 228, female: 312, world: 165, google: 210 };

function hashId(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function VoiceAvatar({ voice, size = 40 }: { voice: VoiceEntry; size?: number }) {
  const base = CATEGORY_HUE[voice.category] ?? 228;
  const hue = base + ((hashId(voice.id) % 50) - 25);
  const sat = voice.category === 'google' ? 18 : 80;
  const name = voiceDisplayName(voice).split(/[\s—(-]+/)[0];
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-bold shadow-inner"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(135deg, hsl(${hue + 20} ${sat}% 86%), hsl(${hue} ${sat}% 64%))`,
        color: `hsl(${hue} 60% 18%)`,
      }}
      aria-hidden
    >
      {name.slice(0, 2)}
    </span>
  );
}

export function voiceDisplayName(v: VoiceEntry) {
  return v.label.replace(/\s*\((US|UK|AU|CA|IE|NZ|SG|HK|ZA|IN|PH|KE|NG|TZ|Google)\)/, '');
}

export function voiceMeta(v: VoiceEntry) {
  return [v.lang, v.age, v.category === 'kids' ? v.gender : v.gender, v.accent].filter(Boolean).join(' · ');
}

interface VoicePickerProps {
  value: string;
  onChange: (voice: VoiceEntry) => void;
  hasGoogleKey: boolean;
  /** id of the voice currently being auditioned */
  previewingId: string | null;
  playingId: string | null;
  onPreview: (voice: VoiceEntry) => void;
  onStopPreview: () => void;
}

const FAV_KEY = 'stickshorts.voiceFavorites';

export default function VoicePicker({ value, onChange, hasGoogleKey, previewingId, playingId, onPreview, onStopPreview }: VoicePickerProps) {
  const selected = VOICE_CATALOG.find((v) => v.id === value) as VoiceEntry | undefined;
  const [category, setCategory] = useState<string>(selected?.category || 'all');
  const [query, setQuery] = useState('');
  const [gender, setGender] = useState<'all' | 'boy' | 'girl' | 'male' | 'female'>('all');
  const [lang, setLang] = useState('all');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favOnly, setFavOnly] = useState(false);

  useEffect(() => {
    try {
      setFavorites(JSON.parse(window.localStorage.getItem(FAV_KEY) || '[]'));
    } catch {
      // ignore
    }
  }, []);
  const toggleFav = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: VOICE_CATALOG.length };
    VOICE_CATALOG.forEach((v) => (c[v.category] = (c[v.category] || 0) + 1));
    return c;
  }, []);

  const languages = useMemo(
    () => Array.from(new Set((VOICE_CATALOG as VoiceEntry[]).filter((v) => v.lang).map((v) => v.lang as string))).sort(),
    []
  );

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (VOICE_CATALOG as VoiceEntry[]).filter((v) => {
      if (favOnly && !favorites.includes(v.id)) return false;
      if (category !== 'all' && v.category !== category) return false;
      if (category === 'world' && lang !== 'all' && v.lang !== lang) return false;
      if (gender !== 'all') {
        const g = String(v.gender).toLowerCase();
        if (gender === 'boy' && !/boy/.test(g)) return false;
        if (gender === 'girl' && !/girl/.test(g)) return false;
        if (gender === 'male' && g !== 'male') return false;
        if (gender === 'female' && g !== 'female') return false;
      }
      if (!q) return true;
      return [v.label, v.style, v.accent, v.gender, v.age, v.lang].filter(Boolean).join(' ').toLowerCase().includes(q);
    });
  }, [query, category, gender, lang, favOnly, favorites]);

  const genderOptions =
    category === 'kids'
      ? [
          { id: 'all', label: 'All' },
          { id: 'boy', label: 'Boys' },
          { id: 'girl', label: 'Girls' },
        ]
      : category === 'male' || category === 'female'
      ? []
      : [
          { id: 'all', label: 'All' },
          { id: 'male', label: 'Male' },
          { id: 'female', label: 'Female' },
        ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search voices, accents, styles…"
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => setFavOnly((f) => !f)}
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition cursor-pointer ${
            favOnly ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${favOnly ? 'fill-amber-400 text-amber-500' : ''}`} />
          Favorites{favorites.length ? ` (${favorites.length})` : ''}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {VOICE_CATEGORIES.map((c: { id: string; label: string }) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setCategory(c.id);
              setGender('all');
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition cursor-pointer ${
              category === c.id ? 'bg-slate-900 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            {c.label}
            <span className={`rounded-full px-1.5 text-[10px] ${category === c.id ? 'bg-white/15' : 'bg-white text-slate-500'}`}>{counts[c.id] || 0}</span>
          </button>
        ))}
      </div>

      {(genderOptions.length > 0 || category === 'world') && (
        <div className="flex flex-wrap items-center gap-2">
          {genderOptions.length > 0 && (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              {genderOptions.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGender(g.id as typeof gender)}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition cursor-pointer ${
                    gender === g.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}
          {category === 'world' && (
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700"
            >
              <option value="all">All languages</option>
              {languages.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          )}
          {category === 'world' && <span className="text-[11px] text-slate-400">Write the narration in the voice&apos;s language.</span>}
          {category === 'kids' && <span className="text-[11px] text-slate-400">Ana & Maisie are real child voices; others are tuned for age.</span>}
        </div>
      )}

      <div className="grid max-h-[460px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((v) => {
          const active = v.id === value;
          const isPremium = v.provider === 'google';
          const locked = isPremium && !hasGoogleKey;
          const loading = previewingId === v.id;
          const playing = playingId === v.id;
          const fav = favorites.includes(v.id);
          return (
            <div
              key={v.id}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              onClick={() => onChange(v)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onChange(v))}
              className={`group relative flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                active ? 'border-slate-900 bg-slate-900 text-white shadow-md' : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
              }`}
            >
              <div className="relative">
                <VoiceAvatar voice={v} />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (playing) onStopPreview();
                    else onPreview(v);
                  }}
                  disabled={locked || Boolean(previewingId && !loading)}
                  aria-label={playing ? `Stop ${v.label}` : `Play ${v.label} sample`}
                  className={`absolute inset-0 flex items-center justify-center rounded-full bg-slate-900/70 text-white transition cursor-pointer disabled:cursor-not-allowed ${
                    loading || playing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                  }`}
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : playing ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[13px] font-semibold">{voiceDisplayName(v)}</p>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
                </div>
                <p className={`truncate text-[11px] ${active ? 'text-white/70' : 'text-slate-500'}`}>{v.style}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <span className={`rounded px-1.5 py-px text-[9.5px] font-semibold ${active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {voiceMeta(v)}
                  </span>
                  {isPremium ? (
                    <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-px text-[9.5px] font-bold ${active ? 'bg-white/15 text-white' : 'bg-slate-800 text-white'}`}>
                      <KeyRound className="h-2.5 w-2.5" /> Key
                    </span>
                  ) : (
                    <span className={`rounded px-1.5 py-px text-[9.5px] font-bold ${active ? 'bg-emerald-400/20 text-emerald-200' : 'bg-emerald-50 text-emerald-700'}`}>
                      FREE
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFav(v.id);
                }}
                aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
                className={`absolute right-1.5 top-1.5 rounded-md p-1 transition cursor-pointer ${
                  fav ? 'text-amber-400' : `opacity-0 group-hover:opacity-100 ${active ? 'text-white/50 hover:text-white' : 'text-slate-300 hover:text-slate-500'}`
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${fav ? 'fill-amber-400' : ''}`} />
              </button>
            </div>
          );
        })}
        {list.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
            No voices match. Try another search or category.
          </div>
        )}
      </div>
    </div>
  );
}
