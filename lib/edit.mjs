/**
 * Per-scene clip editing model (photos & video): framing, transform, color grading,
 * speed / trim / reverse, and motion overrides.
 *
 * Shared by the FFmpeg renderer and the Studio preview so both produce the same look.
 * Color grading is expressed as ONE 3x4 color matrix:
 *   - Studio preview  → SVG feColorMatrix (sRGB)
 *   - FFmpeg render   → colorchannelmixer (linear part) + eq (contrast / brightness)
 */

export const FIT_MODES = [
  { id: 'fit', label: 'Fit', description: 'Show the whole frame on the canvas color' },
  { id: 'fill', label: 'Fill', description: 'Crop to fill the 9:16 frame edge-to-edge' },
  { id: 'blur', label: 'Blur BG', description: 'Fit the frame over a blurred copy (Shorts style)' },
];

/**
 * Filter look presets. Params:
 *   sat   saturation multiplier (1 = unchanged, 0 = grayscale)
 *   con   contrast multiplier
 *   bri   brightness offset (-1 → 1)
 *   sepia sepia amount (0 → 1)
 *   warm  white balance (-1 cool → 1 warm)
 */
export const FILTER_PRESETS = [
  { id: 'none', label: 'Original', params: {} },
  { id: 'vivid', label: 'Vivid', params: { sat: 1.45, con: 1.08 } },
  { id: 'pop', label: 'Comic Pop', params: { sat: 1.35, con: 1.25, bri: 0.02 } },
  { id: 'golden', label: 'Golden', params: { warm: 0.65, sat: 1.12, con: 1.04 } },
  { id: 'arctic', label: 'Arctic', params: { warm: -0.6, sat: 0.95, con: 1.05 } },
  { id: 'cinematic', label: 'Cinematic', params: { con: 1.14, sat: 0.84, warm: 0.22, bri: -0.02 } },
  { id: 'matte', label: 'Matte', params: { con: 0.82, bri: 0.05, sat: 0.8 } },
  { id: 'dreamy', label: 'Dreamy', params: { bri: 0.06, con: 0.9, sat: 1.18, warm: 0.15 } },
  { id: 'vintage', label: 'Vintage', params: { sepia: 0.55, con: 0.92, bri: 0.03, sat: 0.9 } },
  { id: 'sepia', label: 'Sepia', params: { sepia: 1 } },
  { id: 'bw', label: 'B&W', params: { sat: 0 } },
  { id: 'noir', label: 'Noir', params: { sat: 0, con: 1.4, bri: -0.03 } },
];

export const SPEED_PRESETS = [0.25, 0.5, 1, 1.5, 2, 3];

export const DEFAULT_SCENE_EDIT = {
  fit: 'fit',
  scale: 1,
  offset_x: 0,
  offset_y: 0,
  flip_h: false,
  flip_v: false,
  rotate: 0,
  filter: 'none',
  filter_intensity: 1,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  speed: 1,
  trim_start: 0,
  trim_end: null,
  reverse: false,
  motion_easing: null,
  motion_intensity: null,
  motion_custom: null,
};

function clampNum(v, lo, hi, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

/**
 * Returns a fully-populated edit object with defaults applied and values clamped.
 * @param {any} raw
 */
export function resolveSceneEdit(raw) {
  const e = raw && typeof raw === 'object' ? raw : {};
  const fit = FIT_MODES.some((f) => f.id === e.fit) ? e.fit : 'fit';
  const filter = FILTER_PRESETS.some((f) => f.id === e.filter) ? e.filter : 'none';
  const rot = [0, 90, 180, 270].includes(Number(e.rotate)) ? Number(e.rotate) : 0;
  const trimStart = clampNum(e.trim_start, 0, 36000, 0);
  const trimEnd =
    e.trim_end === null || e.trim_end === undefined || e.trim_end === ''
      ? null
      : clampNum(e.trim_end, trimStart + 0.1, 36000, null);
  const easing = ['linear', 'ease_in', 'ease_out', 'ease_in_out'].includes(e.motion_easing)
    ? e.motion_easing
    : null;
  const mi =
    e.motion_intensity === null || e.motion_intensity === undefined || e.motion_intensity === ''
      ? null
      : clampNum(e.motion_intensity, 0.3, 2, null);

  let custom = null;
  if (e.motion_custom && typeof e.motion_custom === 'object') {
    const kf = (k, fb) => ({
      zoom: clampNum(k?.zoom, 1, 4, fb.zoom),
      x: clampNum(k?.x, 0, 1, fb.x),
      y: clampNum(k?.y, 0, 1, fb.y),
    });
    custom = {
      from: kf(e.motion_custom.from, { zoom: 1, x: 0.5, y: 0.5 }),
      to: kf(e.motion_custom.to, { zoom: 1.25, x: 0.5, y: 0.5 }),
    };
  }

  return {
    fit,
    scale: clampNum(e.scale, 0.3, 4, 1),
    offset_x: clampNum(e.offset_x, -100, 100, 0),
    offset_y: clampNum(e.offset_y, -100, 100, 0),
    flip_h: Boolean(e.flip_h),
    flip_v: Boolean(e.flip_v),
    rotate: rot,
    filter,
    filter_intensity: clampNum(e.filter_intensity, 0, 1, 1),
    brightness: clampNum(e.brightness, -100, 100, 0),
    contrast: clampNum(e.contrast, -100, 100, 0),
    saturation: clampNum(e.saturation, -100, 100, 0),
    warmth: clampNum(e.warmth, -100, 100, 0),
    speed: clampNum(e.speed, 0.25, 4, 1),
    trim_start: trimStart,
    trim_end: trimEnd,
    reverse: Boolean(e.reverse),
    motion_easing: easing,
    motion_intensity: mi,
    motion_custom: custom,
  };
}

/**
 * Returns only the keys that differ from defaults (what gets persisted to script.json).
 * Returns undefined when nothing is customized.
 * @param {any} raw
 */
export function compactSceneEdit(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const full = resolveSceneEdit(raw);
  const out = {};
  for (const [key, def] of Object.entries(DEFAULT_SCENE_EDIT)) {
    const val = full[key];
    if (key === 'motion_custom') {
      if (val) out[key] = val;
      continue;
    }
    if (val !== def) out[key] = val;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

// ---------------------------------------------------------------------------
// Color grading
// ---------------------------------------------------------------------------

function mul3(a, b) {
  const r = [];
  for (let i = 0; i < 3; i++) {
    r.push([0, 1, 2].map((j) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]));
  }
  return r;
}

function lerp(a, b, k) {
  return a + (b - a) * k;
}

/**
 * Resolves the final grading params from preset × intensity + manual adjustments.
 * @param {ReturnType<typeof resolveSceneEdit>} edit
 */
export function resolveGrade(edit) {
  const preset = FILTER_PRESETS.find((f) => f.id === edit.filter) || FILTER_PRESETS[0];
  const k = edit.filter_intensity;
  const p = preset.params;
  let sat = lerp(1, p.sat ?? 1, k);
  let con = lerp(1, p.con ?? 1, k);
  let bri = lerp(0, p.bri ?? 0, k);
  const sepia = lerp(0, p.sepia ?? 0, k);
  let warm = lerp(0, p.warm ?? 0, k);

  sat *= 1 + edit.saturation / 100;
  con *= 1 + (edit.contrast / 100) * 0.6;
  bri += (edit.brightness / 100) * 0.25;
  warm += edit.warmth / 100;

  return {
    sat: Math.max(0, sat),
    con: Math.max(0.2, con),
    bri: Math.min(0.6, Math.max(-0.6, bri)),
    sepia: Math.min(1, Math.max(0, sepia)),
    warm: Math.min(1.5, Math.max(-1.5, warm)),
  };
}

export function isIdentityGrade(g) {
  return (
    Math.abs(g.sat - 1) < 1e-3 &&
    Math.abs(g.con - 1) < 1e-3 &&
    Math.abs(g.bri) < 1e-3 &&
    g.sepia < 1e-3 &&
    Math.abs(g.warm) < 1e-3
  );
}

/**
 * Linear 3x3 part (saturation → sepia → white balance).
 */
export function gradeLinearMatrix(g) {
  const s = g.sat;
  const satM = [
    [0.2126 + 0.7874 * s, 0.7152 - 0.7152 * s, 0.0722 - 0.0722 * s],
    [0.2126 - 0.2126 * s, 0.7152 + 0.2848 * s, 0.0722 - 0.0722 * s],
    [0.2126 - 0.2126 * s, 0.7152 - 0.7152 * s, 0.0722 + 0.9278 * s],
  ];
  const q = g.sepia;
  const sepM = [
    [1 - q + q * 0.393, q * 0.769, q * 0.189],
    [q * 0.349, 1 - q + q * 0.686, q * 0.168],
    [q * 0.272, q * 0.534, 1 - q + q * 0.131],
  ];
  const w = g.warm;
  const warmM = [
    [1 + 0.12 * w, 0, 0],
    [0, 1 + 0.02 * w, 0],
    [0, 0, 1 - 0.14 * w],
  ];
  return mul3(warmM, mul3(sepM, satM));
}

/**
 * SVG feColorMatrix "values" string (4x5) for the Studio preview.
 */
export function gradeToSvgMatrix(g) {
  const L = gradeLinearMatrix(g);
  const c = g.con;
  const off = 0.5 * (1 - c) + g.bri;
  const rows = L.map((row) => [...row.map((v) => v * c), off]);
  rows.push([0, 0, 0, 1, 0]);
  return rows
    .map((r, i) => (i < 3 ? [r[0], r[1], r[2], 0, r[3]] : r))
    .map((r) => r.map((v) => Number(v).toFixed(4)).join(' '))
    .join('  ');
}

/**
 * FFmpeg filter steps for a grade (empty array when identity).
 */
export function gradeToFfmpegFilters(g) {
  if (isIdentityGrade(g)) return [];
  const steps = [];
  const L = gradeLinearMatrix(g);
  const isIdentityL = L.every((row, i) => row.every((v, j) => Math.abs(v - (i === j ? 1 : 0)) < 1e-4));
  if (!isIdentityL) {
    const f = (v) => Math.min(2, Math.max(-2, v)).toFixed(4);
    steps.push(
      `colorchannelmixer=rr=${f(L[0][0])}:rg=${f(L[0][1])}:rb=${f(L[0][2])}:gr=${f(L[1][0])}:gg=${f(L[1][1])}:gb=${f(L[1][2])}:br=${f(L[2][0])}:bg=${f(L[2][1])}:bb=${f(L[2][2])}`
    );
  }
  if (Math.abs(g.con - 1) > 1e-3 || Math.abs(g.bri) > 1e-3) {
    steps.push(`eq=contrast=${g.con.toFixed(4)}:brightness=${g.bri.toFixed(4)}`);
  }
  return steps;
}

// ---------------------------------------------------------------------------
// Video timing helpers
// ---------------------------------------------------------------------------

export function needsVideoPrep(edit) {
  return edit.trim_start > 0.001 || edit.trim_end !== null || Math.abs(edit.speed - 1) > 1e-3 || edit.reverse;
}

/**
 * Effective clip duration after trim + speed.
 * @param {number} sourceDuration
 * @param {ReturnType<typeof resolveSceneEdit>} edit
 */
export function getEffectiveClipDuration(sourceDuration, edit) {
  const src = Math.max(0.05, Number(sourceDuration) || 0);
  const start = Math.min(src - 0.05, edit.trim_start);
  const end = edit.trim_end === null ? src : Math.min(src, edit.trim_end);
  const span = Math.max(0.05, end - Math.max(0, start));
  return span / edit.speed;
}

/**
 * Builds an atempo chain for any speed in 0.25 → 4.
 */
export function buildAtempoChain(speed) {
  let s = Number(speed) || 1;
  const parts = [];
  while (s < 0.5) {
    parts.push('atempo=0.5');
    s /= 0.5;
  }
  while (s > 2) {
    parts.push('atempo=2');
    s /= 2;
  }
  if (Math.abs(s - 1) > 1e-4) parts.push(`atempo=${s.toFixed(4)}`);
  return parts;
}

export function hasTransform(edit) {
  return (
    Math.abs(edit.scale - 1) > 1e-3 ||
    Math.abs(edit.offset_x) > 1e-3 ||
    Math.abs(edit.offset_y) > 1e-3 ||
    edit.flip_h ||
    edit.flip_v ||
    edit.rotate !== 0
  );
}
