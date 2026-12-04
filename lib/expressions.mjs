/**
 * Voice-acting expressions.
 *
 * Model: ONE expression per line. A line may start with a cue — `(Excited) Look, we did it!` — and that
 * expression covers the whole line (every sentence, quote and comma in it). The next line starts fresh.
 * No closing tags are needed. Legacy text with closing tags (`(/Excited)`, `(Normal)`) and mid-line cues
 * still parses, and `normalizeExpressionText` converts it to the line model.
 */

/**
 * Expression catalog. `cue` is the exact text written into the narration, so every preset maps to the
 * same prosody every time it is used.
 */
export const EXPRESSION_PRESETS = [
  // Emotion
  { id: 'happy', label: 'Happy', cue: 'Happy', category: 'emotion', color: '#f59e0b', description: 'Warm, smiling delivery' },
  { id: 'excited', label: 'Excited', cue: 'Excited', category: 'emotion', color: '#f97316', description: 'High energy, faster, brighter' },
  { id: 'confident', label: 'Confident', cue: 'Confident', category: 'emotion', color: '#2563eb', description: 'Bold and steady' },
  { id: 'calm', label: 'Calm', cue: 'Calm', category: 'emotion', color: '#0d9488', description: 'Relaxed and soothing' },
  { id: 'curious', label: 'Curious', cue: 'Curious', category: 'emotion', color: '#0891b2', description: 'Wondering, lifted pitch' },
  { id: 'sad', label: 'Sad', cue: 'Sad', category: 'emotion', color: '#4f46e5', description: 'Slower, lower, softer' },
  { id: 'angry', label: 'Angry', cue: 'Angry', category: 'emotion', color: '#dc2626', description: 'Intense and loud' },
  { id: 'scared', label: 'Scared', cue: 'Scared', category: 'emotion', color: '#7c3aed', description: 'Nervous, shaky voice' },
  { id: 'shocked', label: 'Shocked', cue: 'Shocked', category: 'emotion', color: '#db2777', description: 'Surprised burst' },
  { id: 'sarcastic', label: 'Sarcastic', cue: 'Sarcastic', category: 'emotion', color: '#65a30d', description: 'Dry, drawn-out' },
  // Delivery
  { id: 'whisper', label: 'Whisper', cue: 'Whisper', category: 'delivery', color: '#64748b', description: 'Quiet and breathy' },
  { id: 'shout', label: 'Shout', cue: 'Shout', category: 'delivery', color: '#b91c1c', description: 'Loud and punchy' },
  { id: 'fast', label: 'Fast', cue: 'Fast', category: 'delivery', color: '#0284c7', description: 'Speed up this line' },
  { id: 'slow', label: 'Slow', cue: 'Slow', category: 'delivery', color: '#78716c', description: 'Slow down this line' },
  { id: 'dramatic', label: 'Dramatic', cue: 'Dramatic', category: 'delivery', color: '#be123c', description: 'Slow, weighty build-up' },
  { id: 'mysterious', label: 'Mysterious', cue: 'Mysterious', category: 'delivery', color: '#9333ea', description: 'Low, hushed suspense' },
  { id: 'storyteller', label: 'Storyteller', cue: 'Storyteller', category: 'delivery', color: '#059669', description: 'Warm bedtime-story narrator' },
  { id: 'pause', label: 'Pause first', cue: 'Pause', category: 'delivery', color: '#475569', description: 'A beat of silence before the line' },
  // Characters (great with kids voices)
  { id: 'giggly', label: 'Giggly', cue: 'Giggly', category: 'character', color: '#ec4899', description: 'Bubbly, laughing wobble' },
  { id: 'silly', label: 'Silly', cue: 'Silly', category: 'character', color: '#d946ef', description: 'Goofy cartoon energy' },
  { id: 'sleepy', label: 'Sleepy', cue: 'Sleepy', category: 'character', color: '#6366f1', description: 'Yawning and slow' },
  { id: 'squeaky', label: 'Squeaky', cue: 'Squeaky', category: 'character', color: '#facc15', description: 'Tiny high cartoon voice' },
  { id: 'monster', label: 'Monster', cue: 'Monster', category: 'character', color: '#166534', description: 'Deep scary growl' },
  { id: 'robot', label: 'Robot', cue: 'Robot', category: 'character', color: '#0f766e', description: 'Metallic robot voice' },
];

export const EXPRESSION_CATEGORIES = [
  { id: 'emotion', label: 'Emotion' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'character', label: 'Character' },
];

/** Legacy button list (kept for compatibility). */
export const EXPRESSION_TAG_BUTTONS = [
  ...EXPRESSION_PRESETS.map((p) => ({ label: p.label, tag: `(${p.cue})` })),
  { label: 'Normal', tag: '(Normal)' },
];

export const EXPRESSIVE_DEMO_TEXT = [
  '(Confident) Okay, watch this! One tiny flick of the wand to shrink a scary dragon...',
  '(Excited) Ta-daaa!',
  '(Pause) Uh-oh.',
  '(Squeaky) That’s a marshmallow.',
].join('\n');

const CUE_PATTERN =
  /\b(confident|bold|fast|quick|rapid|rush|slow|dramatic|intense|excited|hyped|enthusiastic|thrilled|happy|cheerful|energetic|pause|beat|wait|break|high-pitched|high pitch|high|squeak|squeaky|helium|tiny|low|deep|scary|monster|boss|whisper|soft|quiet|loud|shout|yell|sad|upset|deflated|disappointed|shocked|surprised|nervous|scared|afraid|angry|mad|furious|sarcastic|playful|teasing|calm|soothing|relaxed|serious|curious|wondering|mysterious|suspense|storyteller|narrator|giggly|giggle|laughing|silly|goofy|sleepy|tired|yawn|robot|robotic)\b/i;

const RESET_PATTERN = /^(\/|end\b|normal\b|reset\b|stop\b|clear\b)/i;

const PAUSE_ONLY_PATTERN = /^\s*(sudden pause|dramatic pause|long pause|big pause|pause|beat|wait|break|\d+(?:\.\d+)?\s*(ms|s))\s*$/i;

/**
 * Checks whether parenthetical/bracketed text looks like a voice acting cue.
 * @param {string} inner
 * @returns {boolean}
 */
export function isExpressionCue(inner) {
  const clean = String(inner || '').trim();
  return CUE_PATTERN.test(clean);
}

/**
 * Checks whether a tag closes/resets the active expression (e.g. `(/Excited)`, `(Normal)`, `(End)`).
 * @param {string} inner
 * @returns {boolean}
 */
export function isClosingExpressionCue(inner) {
  const clean = String(inner || '').trim();
  if (!clean) return false;
  if (clean.startsWith('/')) {
    return isExpressionCue(clean.slice(1).trim());
  }
  return RESET_PATTERN.test(clean);
}

/** @deprecated Closing tags are no longer written. */
export function getClosingCueTag(tag) {
  const trimmed = String(tag || '').trim();
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) return `(/${trimmed.slice(1, -1).trim()})`;
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) return `[/${trimmed.slice(1, -1).trim()}]`;
  return '(Normal)';
}

/** Finds the catalog preset for a cue string (case-insensitive), if any. */
export function findExpressionPreset(cue) {
  const c = String(cue || '').trim().toLowerCase();
  if (!c) return null;
  return EXPRESSION_PRESETS.find((p) => p.cue.toLowerCase() === c || p.id === c) || null;
}

const TAG_SPLIT = /(\([^)]+\)|\[[^\]]+\])/g;

function isTagToken(part) {
  return (part.startsWith('(') && part.endsWith(')')) || (part.startsWith('[') && part.endsWith(']'));
}

/**
 * Splits narration into lines of `{ cue, text }`. Mid-line cues start a new line, closing tags are
 * dropped, so the result is always the clean "one expression per line" model.
 * @param {string} rawText
 * @returns {Array<{ cue: string | null, text: string }>}
 */
export function parseNarrationLines(rawText) {
  const input = String(rawText || '').replace(/\r\n?/g, '\n');
  const rows = [];
  for (const line of input.split('\n')) {
    let cue = null;
    let buf = '';
    const push = () => {
      const text = buf.replace(/\s+/g, ' ').trim();
      if (text || cue) rows.push({ cue, text });
      buf = '';
    };
    for (const part of line.split(TAG_SPLIT)) {
      if (!part) continue;
      if (isTagToken(part)) {
        const inner = part.slice(1, -1).trim();
        if (isClosingExpressionCue(inner)) {
          push();
          cue = null;
          continue;
        }
        if (isExpressionCue(inner)) {
          if (buf.trim()) push();
          else buf = '';
          cue = inner;
          continue;
        }
      }
      buf += part;
    }
    if (buf.trim() || cue) push();
    else if (!line.trim()) rows.push({ cue: null, text: '' });
  }
  // drop trailing empty rows
  while (rows.length > 1 && !rows[rows.length - 1].text && !rows[rows.length - 1].cue) rows.pop();
  return rows.length ? rows : [{ cue: null, text: '' }];
}

/**
 * Serializes `{ cue, text }` lines back into narration text (`(Cue) text` per line).
 * @param {Array<{ cue: string | null, text: string }>} rows
 */
export function serializeNarrationLines(rows) {
  return (rows || [])
    .map((r) => {
      const text = String(r.text || '').replace(/\n/g, ' ');
      return r.cue ? `(${r.cue}) ${text}`.trimEnd() + (text ? '' : ' ') : text;
    })
    .join('\n');
}

/** Converts legacy text (closing tags, mid-line cues) into the clean one-expression-per-line form. */
export function normalizeExpressionText(rawText) {
  const raw = String(rawText || '');
  const hasLegacy = /\(\s*\/[^)]*\)|\[\s*\/[^\]]*\]|\(\s*(normal|end|reset|stop|clear)\s*\)/i.test(raw);
  const midLineCue = raw.split('\n').some((line) => {
    const parts = line.split(TAG_SPLIT).filter((p) => p && p.trim());
    return parts.some((p, i) => i > 0 && isTagToken(p) && isExpressionCue(p.slice(1, -1)));
  });
  if (!hasLegacy && !midLineCue) return raw;
  return serializeNarrationLines(parseNarrationLines(raw));
}

/**
 * Applies a cue to every line touched by the selection (or the line under the cursor).
 * The cue replaces any existing cue on those lines; `(Normal)` removes it.
 *
 * @param {string} rawText
 * @param {number} selStart
 * @param {number} selEnd
 * @param {string} cueTag e.g. `(Excited)`
 * @returns {{ nextText: string, nextSelStart: number, nextSelEnd: number }}
 */
export function applyExpressionToSelectionOrLine(rawText, selStart, selEnd, cueTag) {
  const text = normalizeExpressionText(String(rawText || ''));
  const inner = String(cueTag || '').trim().replace(/^[([]|[)\]]$/g, '').trim();
  const isReset = !inner || isClosingExpressionCue(inner);

  const lines = text.split('\n');
  const offsets = [];
  let acc = 0;
  for (const l of lines) {
    offsets.push(acc);
    acc += l.length + 1;
  }
  const lineAt = (pos) => {
    let idx = 0;
    for (let i = 0; i < offsets.length; i++) if (offsets[i] <= pos) idx = i;
    return idx;
  };
  const a = lineAt(Math.max(0, Math.min(text.length, selStart)));
  const b = lineAt(Math.max(0, Math.min(text.length, Math.max(selStart, selEnd - (selEnd > selStart ? 1 : 0)))));

  for (let i = a; i <= b; i++) {
    const [row] = parseNarrationLines(lines[i]);
    lines[i] = serializeNarrationLines([{ cue: isReset ? null : inner, text: row?.text || '' }]);
  }
  const nextText = lines.join('\n');
  const nextOffsets = [];
  acc = 0;
  for (const l of lines) {
    nextOffsets.push(acc);
    acc += l.length + 1;
  }
  return {
    nextText,
    nextSelStart: nextOffsets[a],
    nextSelEnd: nextOffsets[b] + lines[b].length,
  };
}

/**
 * Maps a raw cue string (e.g. "Excited" or "Sudden pause, high-pitched squeak") into prosody + FFmpeg
 * timbre modifiers. Deterministic: the same cue always produces the same delivery.
 * @param {string} cueText
 */
export function parseCueModifiers(cueText) {
  const lower = String(cueText || '').toLowerCase();
  let rateMult = 1.0;
  let pitchDeltaHz = 0;
  let volumeMult = 1.0;
  let pauseBeforeMs = 0;
  let formantFactor = 1.0;
  let eqPreset = 'none'; // 'none' | 'bright' | 'warm' | 'whisper' | 'deep' | 'robot' | 'shaky' | 'giggle'
  let boostPunctuation = false;

  // Pause directives
  const explicitMs = /(\d+(?:\.\d+)?)\s*(ms|s)\b/.exec(lower);
  if (explicitMs) {
    const val = Number(explicitMs[1]);
    pauseBeforeMs = explicitMs[2] === 's' ? Math.round(val * 1000) : Math.round(val);
  } else if (/\b(long pause|big pause)\b/.test(lower)) {
    pauseBeforeMs = 700;
  } else if (/\b(sudden pause|dramatic pause|pause|beat|wait|break)\b/.test(lower)) {
    pauseBeforeMs = 430;
  }

  // Speed directives
  if (/\b(very fast|super fast|rush|rapid)\b/.test(lower)) {
    rateMult *= 1.24;
  } else if (/\b(fast|quick)\b/.test(lower)) {
    rateMult *= 1.14;
  } else if (/\b(slow)\b/.test(lower)) {
    rateMult *= 0.85;
  }

  // Emotion & character directives
  if (/\b(confident|bold)\b/.test(lower)) {
    rateMult *= 1.06;
    pitchDeltaHz += 6;
    volumeMult *= 1.12;
    eqPreset = 'warm';
  }
  if (/\b(happy|cheerful)\b/.test(lower)) {
    rateMult *= 1.05;
    pitchDeltaHz += 18;
    volumeMult *= 1.08;
    eqPreset = 'bright';
  }
  if (/\b(excited|hyped|enthusiastic|thrilled|energetic)\b/.test(lower)) {
    rateMult *= 1.14;
    pitchDeltaHz += 34;
    volumeMult *= 1.18;
    eqPreset = 'bright';
    boostPunctuation = true;
  }
  if (/\b(calm|soothing|relaxed)\b/.test(lower)) {
    rateMult *= 0.92;
    pitchDeltaHz -= 4;
    volumeMult *= 0.95;
    eqPreset = 'warm';
  }
  if (/\b(curious|wondering)\b/.test(lower)) {
    rateMult *= 0.97;
    pitchDeltaHz += 18;
  }
  if (/\b(storyteller|narrator)\b/.test(lower)) {
    rateMult *= 0.94;
    pitchDeltaHz += 4;
    volumeMult *= 1.05;
    eqPreset = 'warm';
  }
  if (/\b(dramatic)\b/.test(lower)) {
    rateMult *= 0.85;
    volumeMult *= 1.08;
    eqPreset = 'deep';
  }
  if (/\b(mysterious|suspense)\b/.test(lower)) {
    rateMult *= 0.86;
    pitchDeltaHz -= 14;
    volumeMult *= 0.82;
    eqPreset = 'whisper';
  }
  if (/\b(high-pitched|high pitch|squeak|squeaky|helium|tiny)\b/.test(lower)) {
    pitchDeltaHz += 52;
    rateMult *= 1.06;
    formantFactor *= 1.12;
    volumeMult *= 1.12;
  } else if (/\bhigh\b/.test(lower)) {
    pitchDeltaHz += 30;
    formantFactor *= 1.05;
  }
  if (/\b(deep|low|scary|monster|boss|serious)\b/.test(lower)) {
    const monster = /\b(monster|scary)\b/.test(lower);
    pitchDeltaHz -= monster ? 34 : 24;
    rateMult *= monster ? 0.86 : 0.91;
    formantFactor *= monster ? 0.82 : 0.87;
    volumeMult *= 1.12;
    eqPreset = 'deep';
  }
  if (/\b(whisper|soft|quiet)\b/.test(lower)) {
    pitchDeltaHz -= 8;
    rateMult *= 0.89;
    volumeMult *= 0.58;
    eqPreset = 'whisper';
  }
  if (/\b(loud|shout|yell|angry|mad|furious)\b/.test(lower)) {
    pitchDeltaHz += 16;
    rateMult *= 1.09;
    volumeMult *= 1.25;
    eqPreset = 'bright';
    boostPunctuation = true;
  }
  if (/\b(sad|upset|deflated|disappointed)\b/.test(lower)) {
    pitchDeltaHz -= 16;
    rateMult *= 0.86;
    volumeMult *= 0.88;
    eqPreset = 'warm';
  }
  if (/\b(shocked|surprised)\b/.test(lower)) {
    pitchDeltaHz += 40;
    rateMult *= 1.12;
    volumeMult *= 1.18;
    eqPreset = 'bright';
    boostPunctuation = true;
  }
  if (/\b(nervous|scared|afraid)\b/.test(lower)) {
    pitchDeltaHz += 24;
    rateMult *= 1.08;
    eqPreset = 'shaky';
  }
  if (/\b(playful|teasing)\b/.test(lower)) {
    pitchDeltaHz += 12;
    rateMult *= 0.96;
    volumeMult *= 1.06;
  }
  if (/\b(sarcastic)\b/.test(lower)) {
    pitchDeltaHz -= 6;
    rateMult *= 0.9;
  }
  if (/\b(giggly|giggle|laughing)\b/.test(lower)) {
    pitchDeltaHz += 30;
    rateMult *= 1.1;
    formantFactor *= 1.06;
    volumeMult *= 1.08;
    eqPreset = 'giggle';
    boostPunctuation = true;
  }
  if (/\b(silly|goofy)\b/.test(lower)) {
    pitchDeltaHz += 26;
    rateMult *= 1.08;
    formantFactor *= 1.08;
    volumeMult *= 1.1;
    eqPreset = 'bright';
  }
  if (/\b(sleepy|tired|yawn)\b/.test(lower)) {
    pitchDeltaHz -= 10;
    rateMult *= 0.8;
    volumeMult *= 0.8;
    eqPreset = 'warm';
  }
  if (/\b(robot|robotic)\b/.test(lower)) {
    rateMult *= 0.94;
    eqPreset = 'robot';
  }

  return {
    rateMult: Math.min(1.5, Math.max(0.7, rateMult)),
    pitchDeltaHz: Math.min(72, Math.max(-45, Math.round(pitchDeltaHz))),
    volumeMult: Math.min(1.38, Math.max(0.4, volumeMult)),
    pauseBeforeMs: Math.min(2000, Math.max(0, pauseBeforeMs)),
    formantFactor: Math.min(1.25, Math.max(0.78, Number(formantFactor.toFixed(3)))),
    eqPreset,
    boostPunctuation,
  };
}

/**
 * Cleans dialogue chunk text (removes wrapping quotes and leading ellipses that TTS misreads).
 * @param {string} chunk
 * @param {boolean} [boostPunctuation=false]
 * @returns {string}
 */
function cleanSpokenChunk(chunk, boostPunctuation = false) {
  let out = String(chunk || '')
    .replace(/[“”"]/g, '')
    .replace(/^\s*\.{2,}\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (out && boostPunctuation) {
    out = out.replace(/\.+$/, '!');
    if (!/[!?]$/.test(out)) out = `${out}!`;
  }
  return out;
}

const NEUTRAL = {
  rateMult: 1,
  pitchDeltaHz: 0,
  volumeMult: 1,
  pauseBeforeMs: 0,
  formantFactor: 1.0,
  eqPreset: 'none',
  boostPunctuation: false,
};

/**
 * Parses narration into spoken segments. Each line is one segment with its line's expression applied
 * to the whole line. Lines without a cue use the neutral voice.
 *
 * @param {string} rawText
 * @param {number} [baseSpeed=1.1]
 * @param {number} [basePitchHz=0]
 */
export function parseExpressionSegments(rawText, baseSpeed = 1.1, basePitchHz = 0) {
  const input = String(rawText || '').trim();
  if (!input) return [];

  const segments = [];
  let pendingPause = 0;

  for (const row of parseNarrationLines(input)) {
    const mods = row.cue ? parseCueModifiers(row.cue) : NEUTRAL;
    const spoken = cleanSpokenChunk(row.text, mods.boostPunctuation);
    const pauseOnly = row.cue && PAUSE_ONLY_PATTERN.test(row.cue);
    if (!spoken) {
      // A bare pause line adds silence before the next spoken line.
      if (row.cue) pendingPause += mods.pauseBeforeMs;
      continue;
    }
    // "Pause" is a beat before an otherwise neutral line.
    const eff = pauseOnly ? { ...NEUTRAL, pauseBeforeMs: mods.pauseBeforeMs } : mods;
    segments.push({
      cue: pauseOnly ? null : row.cue,
      text: spoken,
      speed: Number(Math.min(1.65, Math.max(0.7, baseSpeed * eff.rateMult)).toFixed(2)),
      pitchHz: Math.min(80, Math.max(-45, Math.round(basePitchHz + eff.pitchDeltaHz))),
      volume: eff.volumeMult,
      pauseBeforeMs: Math.min(2500, pendingPause + eff.pauseBeforeMs),
      formantFactor: eff.formantFactor,
      eqPreset: eff.eqPreset,
    });
    pendingPause = 0;
  }

  if (segments.length === 0) {
    const cleaned = cleanSpokenChunk(input.replace(TAG_SPLIT, ' '));
    if (cleaned) {
      segments.push({
        cue: null,
        text: cleaned,
        speed: baseSpeed,
        pitchHz: basePitchHz,
        volume: 1.0,
        pauseBeforeMs: 0,
        formantFactor: 1.0,
        eqPreset: 'none',
      });
    }
  }

  return segments;
}

/**
 * Strips all expression cues and decorative quotes for clean captions.
 * @param {string} rawText
 * @returns {string}
 */
export function stripExpressionCues(rawText) {
  const segs = parseExpressionSegments(rawText);
  return segs.map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();
}
