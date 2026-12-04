'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/* ------------------------------------------------------------ Video posters */

const posterCache = new Map<string, Promise<string | null>>();

function capturePoster(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.playsInline = true;
    video.src = url;
    let done = false;
    const finish = (val: string | null) => {
      if (done) return;
      done = true;
      video.removeAttribute('src');
      video.load();
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 8000);
    video.addEventListener('loadeddata', () => {
      try {
        video.currentTime = Math.min(0.3, (video.duration || 1) / 3);
      } catch {
        finish(null);
      }
    });
    video.addEventListener('seeked', () => {
      try {
        const w = 270;
        const h = Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * w) || 480;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')?.drawImage(video, 0, 0, w, h);
        window.clearTimeout(timer);
        finish(canvas.toDataURL('image/jpeg', 0.78));
      } catch {
        finish(null);
      }
    });
    video.addEventListener('error', () => finish(null));
  });
}

export function useVideoPosters(urls: Array<string | null>): Record<string, string | null> {
  const [posters, setPosters] = useState<Record<string, string | null>>({});
  const key = urls.filter(Boolean).join('|');
  useEffect(() => {
    let alive = true;
    urls.forEach((u) => {
      if (!u) return;
      if (!posterCache.has(u)) posterCache.set(u, capturePoster(u));
      posterCache.get(u)!.then((p) => {
        if (alive) setPosters((prev) => (prev[u] === p ? prev : { ...prev, [u]: p }));
      });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return posters;
}

/* ------------------------------------------------------------ Waveforms */

const peakCache = new Map<string, Promise<{ peaks: Float32Array; duration: number } | null>>();
let sharedCtx: AudioContext | null = null;

async function decodePeaks(url: string): Promise<{ peaks: Float32Array; duration: number } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (!sharedCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      sharedCtx = new Ctx();
    }
    const audio = await sharedCtx.decodeAudioData(buf);
    const data = audio.getChannelData(0);
    const perSec = 60;
    const bins = Math.max(8, Math.ceil(audio.duration * perSec));
    const step = Math.max(1, Math.floor(data.length / bins));
    const peaks = new Float32Array(bins);
    let max = 0.0001;
    for (let i = 0; i < bins; i++) {
      let peak = 0;
      const startIdx = i * step;
      for (let j = 0; j < step; j += 4) {
        const v = Math.abs(data[startIdx + j] || 0);
        if (v > peak) peak = v;
      }
      peaks[i] = peak;
      if (peak > max) max = peak;
    }
    for (let i = 0; i < bins; i++) peaks[i] = Math.pow(peaks[i] / max, 0.7);
    return { peaks, duration: audio.duration };
  } catch {
    return null;
  }
}

export function useWaveform(url: string | null) {
  const [data, setData] = useState<{ peaks: Float32Array; duration: number } | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    if (!peakCache.has(url)) peakCache.set(url, decodePeaks(url));
    peakCache.get(url)!.then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [url]);
  return url ? data : null;
}

/* ------------------------------------------------------------ Media duration */

export function useMediaDuration(url: string | null) {
  const [duration, setDuration] = useState<number | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const el = document.createElement('video');
    el.preload = 'metadata';
    el.src = url;
    el.onloadedmetadata = () => alive && setDuration(Number.isFinite(el.duration) ? el.duration : null);
    return () => {
      alive = false;
      el.removeAttribute('src');
    };
  }, [url]);
  return url ? duration : null;
}

/* ------------------------------------------------------------ Undo / redo */

export function useHistory<T>(capture: () => T, restore: (snap: T) => void, limit = 80) {
  const undoStack = useRef<T[]>([]);
  const redoStack = useRef<T[]>([]);
  const lastRecord = useRef(0);
  const [, force] = useState(0);

  /** Call BEFORE mutating. Rapid successive calls (slider drags) coalesce into one step. */
  const record = useCallback(
    (coalesceMs = 600) => {
      const now = performance.now();
      if (now - lastRecord.current > coalesceMs || undoStack.current.length === 0) {
        undoStack.current.push(capture());
        if (undoStack.current.length > limit) undoStack.current.shift();
        redoStack.current = [];
        force((n) => n + 1);
      }
      lastRecord.current = now;
    },
    [capture, limit]
  );

  const undo = useCallback(() => {
    const snap = undoStack.current.pop();
    if (!snap) return;
    redoStack.current.push(capture());
    restore(snap);
    lastRecord.current = 0;
    force((n) => n + 1);
  }, [capture, restore]);

  const redo = useCallback(() => {
    const snap = redoStack.current.pop();
    if (!snap) return;
    undoStack.current.push(capture());
    restore(snap);
    lastRecord.current = 0;
    force((n) => n + 1);
  }, [capture, restore]);

  const reset = useCallback(() => {
    undoStack.current = [];
    redoStack.current = [];
    force((n) => n + 1);
  }, []);

  return {
    record,
    undo,
    redo,
    reset,
    canUndo: undoStack.current.length > 0,
    canRedo: redoStack.current.length > 0,
  };
}

/* ------------------------------------------------------------ Persisted UI state */

export function usePersistentState<T>(key: string, initial: T) {
  const [val, setVal] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) setVal(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, [key]);
  const set = useCallback(
    (next: T | ((p: T) => T)) => {
      setVal((prev) => {
        const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        try {
          window.localStorage.setItem(key, JSON.stringify(v));
        } catch {
          // ignore
        }
        return v;
      });
    },
    [key]
  );
  return [val, set] as const;
}

/* ------------------------------------------------------------ rAF clock for hover previews */

export function useAnimationClock(active: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!active) {
      setT(0);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setT((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);
  return t;
}
