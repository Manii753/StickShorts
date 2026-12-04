/**
 * Shared camera-motion engine.
 *
 * Every motion preset is written ONCE in a small FFmpeg-expression subset. The renderer
 * feeds those strings straight into `zoompan` / `rotate`, and the Studio preview compiles
 * the very same strings into JS functions, so what you scrub in the editor is what FFmpeg
 * renders.
 *
 * Variables inside expressions:
 *   P  eased clip progress (0 → 1)
 *   T  seconds since the clip started
 *   A  motion intensity (0.3 → 2.0, substituted as a literal)
 *
 * Outputs per preset:
 *   z   zoom factor (≥ 1)
 *   fx  horizontal pan fraction (0 = left edge, 0.5 = centered, 1 = right edge)
 *   fy  vertical pan fraction   (0 = top edge,  0.5 = centered, 1 = bottom edge)
 *   r   rotation in radians (optional)
 */

export const MOTION_EASINGS = [
  { id: 'linear', label: 'Linear' },
  { id: 'ease_in', label: 'Ease In' },
  { id: 'ease_out', label: 'Ease Out' },
  { id: 'ease_in_out', label: 'Smooth' },
];

const EASING_WRAP = {
  linear: (x) => `(${x})`,
  ease_in: (x) => `((${x})*(${x})*(${x}))`,
  ease_out: (x) => `(1-pow(1-(${x}),3))`,
  ease_in_out: (x) => `((${x})*(${x})*(3-2*(${x})))`,
};

/** @type {Record<string, { z: string, fx?: string, fy?: string, r?: string, easing?: string }>} */
export const MOTION_DEFS = {
  static: { z: '1' },
  zoom_in: { z: '1+0.08*A*P' },
  zoom_out: { z: '1+0.08*A*(1-P)' },
  pan_lr: { z: '1+0.06*A', fx: '0.12+0.76*P' },
  pan_rl: { z: '1+0.06*A', fx: '0.88-0.76*P' },
  float: { z: '1+0.04*A+0.03*A*sin(2*PI*T/3)', fy: '0.5+0.28*cos(2*PI*T/4)' },
  bounce_in: { z: 'if(lt(T,0.33),1+0.1*A-0.08*A*(T/0.33),1+0.02*A+0.05*A*P)' },
  ken_burns_up: { z: '1+0.04*A+0.05*A*P', fy: '0.85-0.7*P' },
  ken_burns_down: { z: '1+0.04*A+0.05*A*P', fy: '0.15+0.7*P' },
  pulse_beat: { z: '1+0.03*A+0.025*A*abs(sin(2*PI*T/1.4))' },
  micro_shake: {
    z: '1+0.045*A',
    fx: '0.5+0.18*sin(2*PI*T/0.45)',
    fy: '0.5+0.18*cos(2*PI*T/0.6)',
  },

  // CapCut-style zoom & camera presets
  punch_in: { z: 'if(lt(T,0.32),1+0.16*A*(1-pow(1-T/0.32,3)),1+0.16*A+0.04*A*P)' },
  push_in: { z: '1+0.15*A*P', easing: 'ease_out' },
  zoom_in_fast: { z: '1+0.3*A*P', easing: 'ease_in_out' },
  zoom_out_fast: { z: '1+0.3*A*(1-P)', easing: 'ease_in_out' },
  step_zoom: { z: '1+0.06*A*min(floor(T/0.9)+min(1,mod(T,0.9)/0.12),5)' },
  heartbeat: {
    z: '1+0.03*A+0.06*A*(exp(-pow((mod(T,1.1)-0.08)*16,2))+0.7*exp(-pow((mod(T,1.1)-0.32)*16,2)))',
  },
  camera_shake: {
    z: '1+0.07*A',
    fx: '0.5+0.32*sin(2*PI*T*6.1)*sin(2*PI*T*1.3)',
    fy: '0.5+0.32*cos(2*PI*T*7.7)*sin(2*PI*T*1.7)',
  },
  swing: { z: '1+0.1*A', r: '0.045*A*sin(2*PI*T/2.2)' },
  spin_in: {
    z: 'if(lt(T,0.45),1.32-0.22*(1-pow(1-T/0.45,3)),1.1+0.03*A*P)',
    r: 'if(lt(T,0.45),-0.22*pow(1-T/0.45,3),0)',
  },
  drift_up: { z: '1+0.12*A', fy: '0.8-0.6*P', easing: 'ease_in_out' },
};

export const AUTO_MOTION_CYCLE = ['zoom_in', 'zoom_out', 'pan_lr', 'pan_rl'];

export const DEFAULT_CUSTOM_MOTION = {
  from: { zoom: 1, x: 0.5, y: 0.5 },
  to: { zoom: 1.25, x: 0.5, y: 0.5 },
};

function clampNum(v, lo, hi, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

export function normalizeCustomMotion(raw) {
  const src = raw && typeof raw === 'object' ? raw : DEFAULT_CUSTOM_MOTION;
  const kf = (k, fb) => ({
    zoom: clampNum(k?.zoom, 1, 4, fb.zoom),
    x: clampNum(k?.x, 0, 1, fb.x),
    y: clampNum(k?.y, 0, 1, fb.y),
  });
  return {
    from: kf(src.from, DEFAULT_CUSTOM_MOTION.from),
    to: kf(src.to, DEFAULT_CUSTOM_MOTION.to),
  };
}

export function resolveMotionPreset(preset, sceneIndex = 0) {
  if (!preset || preset === 'auto') {
    return AUTO_MOTION_CYCLE[Math.abs(sceneIndex) % AUTO_MOTION_CYCLE.length];
  }
  if (preset === 'custom') return 'custom';
  return MOTION_DEFS[preset] ? preset : 'zoom_in';
}

function num(v) {
  return Number(v).toFixed(4).replace(/\.?0+$/, '') || '0';
}

/**
 * Returns the raw (un-substituted) expressions for a preset.
 */
function getDefinition(mode, custom) {
  if (mode === 'custom') {
    const c = normalizeCustomMotion(custom);
    return {
      z: `${num(c.from.zoom)}+${num(c.to.zoom - c.from.zoom)}*P`,
      fx: `${num(c.from.x)}+${num(c.to.x - c.from.x)}*P`,
      fy: `${num(c.from.y)}+${num(c.to.y - c.from.y)}*P`,
      easing: 'ease_in_out',
    };
  }
  return MOTION_DEFS[mode] || MOTION_DEFS.zoom_in;
}

function substitute(expr, { P, T, A }) {
  return String(expr)
    .replace(/\bA\b/g, `(${A})`)
    .replace(/\bP\b/g, `(${P})`)
    .replace(/\bT\b/g, `(${T})`);
}

function clampAmp(amp) {
  return Math.min(2, Math.max(0.3, Number(amp) || 1));
}

/**
 * Builds FFmpeg expressions for zoompan (z/x/y) and the optional rotate filter.
 *
 * @param {{
 *   preset: string, sceneIndex?: number, easing?: string | null, amp?: number,
 *   custom?: any, frames: number, fps: number, duration: number, popIn?: boolean,
 * }} opts
 */
export function buildMotionFfmpeg(opts) {
  const mode = resolveMotionPreset(opts.preset, opts.sceneIndex || 0);
  const def = getDefinition(mode, opts.custom);
  const easingId = opts.easing && EASING_WRAP[opts.easing] ? opts.easing : def.easing || 'linear';
  const ease = EASING_WRAP[easingId];
  const A = num(clampAmp(opts.amp));
  const frames = Math.max(2, Math.round(opts.frames));
  const fps = Math.max(1, Math.round(opts.fps));
  const dur = Math.max(0.1, Number(opts.duration) || frames / fps);

  // zoompan context
  const zpP = ease(`min(1,on/${frames - 1})`);
  const zpT = `on/${fps}`;
  let z = substitute(def.z, { P: zpP, T: zpT, A });
  if (opts.popIn && mode !== 'static' && mode !== 'bounce_in') {
    z = `(${z})*if(lt(${zpT},0.2),1+0.07*${A}*(1-${zpT}/0.2),1)`;
  }
  const fx = substitute(def.fx || '0.5', { P: zpP, T: zpT, A });
  const fy = substitute(def.fy || '0.5', { P: zpP, T: zpT, A });

  // rotate filter context (runs after zoompan, timestamps restart at 0)
  let r = null;
  if (def.r) {
    const rP = ease(`min(1,t/${num(dur)})`);
    r = substitute(def.r, { P: rP, T: 't', A });
  }

  return {
    mode,
    z: `max(1,${z})`,
    x: `(iw-iw/zoom)*max(0,min(1,${fx}))`,
    y: `(ih-ih/zoom)*max(0,min(1,${fy}))`,
    r,
    isStatic: mode === 'static' && !opts.popIn,
  };
}

// ---------------------------------------------------------------------------
// JS evaluation (Studio preview) — compiles the exact same expression strings.
// ---------------------------------------------------------------------------

const compiled = new Map();
const MATH_ARGS = ['_if', '_lt', '_gt', '_mod', 'sin', 'cos', 'abs', 'pow', 'min', 'max', 'floor', 'exp', 'PI'];
const MATH_VALUES = [
  (c, a, b) => (c ? a : b),
  (a, b) => (a < b ? 1 : 0),
  (a, b) => (a > b ? 1 : 0),
  (a, b) => a - b * Math.floor(a / b),
  Math.sin,
  Math.cos,
  Math.abs,
  Math.pow,
  Math.min,
  Math.max,
  Math.floor,
  Math.exp,
  Math.PI,
];

function compileExpr(expr) {
  const key = String(expr);
  let fn = compiled.get(key);
  if (fn) return fn;
  const js = key
    .replace(/\bif\(/g, '_if(')
    .replace(/\blt\(/g, '_lt(')
    .replace(/\bgt\(/g, '_gt(')
    .replace(/\bmod\(/g, '_mod(');
  // eslint-disable-next-line no-new-func
  fn = new Function('P', 'T', 'A', ...MATH_ARGS, `return (${js});`);
  compiled.set(key, fn);
  return fn;
}

const EASING_FN = {
  linear: (x) => x,
  ease_in: (x) => x * x * x,
  ease_out: (x) => 1 - Math.pow(1 - x, 3),
  ease_in_out: (x) => x * x * (3 - 2 * x),
};

/**
 * Evaluates a motion preset at a given clip time.
 * @param {{ preset: string, sceneIndex?: number, easing?: string | null, amp?: number,
 *   custom?: { from: { zoom: number, x: number, y: number }, to: { zoom: number, x: number, y: number } } | null,
 *   t?: number, duration?: number, popIn?: boolean }} opts
 * @returns {{ zoom: number, fx: number, fy: number, rot: number }}
 */
export function evaluateMotion({
  preset,
  sceneIndex = 0,
  easing = null,
  amp = 1,
  custom = null,
  t = 0,
  duration = 1,
  popIn = false,
}) {
  const mode = resolveMotionPreset(preset, sceneIndex);
  const def = getDefinition(mode, custom);
  const easingId = easing && EASING_FN[easing] ? easing : def.easing || 'linear';
  const lin = Math.min(1, Math.max(0, t / Math.max(0.05, duration)));
  const P = EASING_FN[easingId](lin);
  const A = clampAmp(amp);
  const call = (expr, fb) => {
    if (!expr) return fb;
    try {
      const v = compileExpr(expr)(P, t, A, ...MATH_VALUES);
      return Number.isFinite(v) ? v : fb;
    } catch {
      return fb;
    }
  };
  let zoom = call(def.z, 1);
  if (popIn && mode !== 'static' && mode !== 'bounce_in' && t < 0.2) {
    zoom *= 1 + 0.07 * A * (1 - t / 0.2);
  }
  return {
    zoom: Math.max(1, zoom),
    fx: Math.min(1, Math.max(0, call(def.fx, 0.5))),
    fy: Math.min(1, Math.max(0, call(def.fy, 0.5))),
    rot: call(def.r, 0),
  };
}

/**
 * Converts an evaluated motion sample into a CSS transform that mirrors zoompan + rotate.
 */
export function motionToCssTransform({ zoom, fx, fy, rot }) {
  const z = Math.max(1, zoom);
  const cx = (1 - 1 / z) * fx + 1 / (2 * z);
  const cy = (1 - 1 / z) * fy + 1 / (2 * z);
  const tx = ((0.5 - cx) * 100).toFixed(3);
  const ty = ((0.5 - cy) * 100).toFixed(3);
  const r = rot ? `rotate(${rot.toFixed(4)}rad) ` : '';
  return `${r}scale(${z.toFixed(4)}) translate(${tx}%, ${ty}%)`;
}
