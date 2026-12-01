export const EXPRESSION_TAG_BUTTONS = [
  { label: 'Confident, fast', tag: '(Confident, fast)' },
  { label: 'Excited', tag: '(Excited)' },
  { label: 'Pause + High Squeak', tag: '(Sudden pause, high-pitched squeak)' },
  { label: 'Dramatic Pause', tag: '(Pause)' },
  { label: 'Whisper, slow', tag: '(Whisper, slow)' },
  { label: 'Deep / Scary', tag: '(Deep, slow)' },
  { label: 'Shocked / Loud', tag: '(Shocked, fast)' },
  { label: 'Sad / Deflated', tag: '(Sad, slow)' },
  { label: 'Angry / Intense', tag: '(Angry, loud)' },
  { label: 'Playful / Teasing', tag: '(Playful)' },
  { label: 'Reset Normal', tag: '(Normal)' },
];

export const EXPRESSIVE_DEMO_TEXT =
  '(Confident, fast) "Okay, watch this! One tiny flick of the wand to shrink a scary fire-breathing dragon..." (/Confident, fast)\n(Excited) "...Ta-daaa!" (/Excited)\n(Sudden pause, high-pitched squeak) "...Uh-oh. That’s a marshmallow."';

const CUE_PATTERN =
  /\b(confident|fast|quick|rapid|rush|slow|dramatic|intense|excited|hyped|enthusiastic|thrilled|happy|cheerful|energetic|pause|beat|wait|break|high-pitched|high pitch|high|squeak|squeaky|helium|low|deep|scary|monster|boss|whisper|soft|quiet|loud|shout|yell|sad|upset|deflated|disappointed|shocked|surprised|nervous|scared|angry|mad|furious|sarcastic|playful|teasing|calm|soothing|serious)\b/i;

const RESET_PATTERN = /^(\/|end\b|normal\b|reset\b|stop\b|clear\b)/i;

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

/**
 * Returns the matching closing tag for an opening tag like `(Excited)` -> `(/Excited)`.
 * @param {string} tag
 * @returns {string}
 */
export function getClosingCueTag(tag) {
  const trimmed = String(tag || '').trim();
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    return `(/${trimmed.slice(1, -1).trim()})`;
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return `[/${trimmed.slice(1, -1).trim()}]`;
  }
  return '(Normal)';
}

/**
 * Applies an acting cue tag to highlighted text, or to the full line where the cursor sits.
 * Keeps expressions active across the whole selected span or line cleanly.
 *
 * @param {string} rawText
 * @param {number} selStart
 * @param {number} selEnd
 * @param {string} cueTag
 * @returns {{ nextText: string, nextSelStart: number, nextSelEnd: number }}
 */
export function applyExpressionToSelectionOrLine(rawText, selStart, selEnd, cueTag) {
  const text = String(rawText || '');
  const isReset = cueTag === '(Normal)' || isClosingExpressionCue(cueTag.slice(1, -1));

  const stripTags = (chunk) =>
    chunk
      .replace(/(\([^)]+\)|\[[^\]]+\])/g, (tok) => {
        const inner = tok.slice(1, -1).trim();
        return isExpressionCue(inner) || isClosingExpressionCue(inner) ? '' : tok;
      })
      .replace(/\s{2,}/g, ' ')
      .trim();

  // Case 1: User highlighted specific text
  if (selEnd > selStart) {
    const selected = text.slice(selStart, selEnd);
    const cleaned = stripTags(selected);
    if (!cleaned) {
      return { nextText: text, nextSelStart: selStart, nextSelEnd: selEnd };
    }
    const replacement = isReset ? cleaned : `${cueTag} ${cleaned} ${getClosingCueTag(cueTag)}`;
    const nextText = text.slice(0, selStart) + replacement + text.slice(selEnd);
    return {
      nextText,
      nextSelStart: selStart,
      nextSelEnd: selStart + replacement.length,
    };
  }

  // Case 2: Empty input
  if (!text.trim()) {
    const replacement = isReset ? '' : `${cueTag} `;
    return {
      nextText: replacement,
      nextSelStart: replacement.length,
      nextSelEnd: replacement.length,
    };
  }

  // Case 3: Cursor inside a line — apply across that entire current line!
  const cursor = Math.max(0, Math.min(text.length, selStart));
  const lineStart = text.lastIndexOf('\n', Math.max(0, cursor - 1)) + 1;
  const rawLineEnd = text.indexOf('\n', cursor);
  const lineEnd = rawLineEnd === -1 ? text.length : rawLineEnd;
  const lineContent = text.slice(lineStart, lineEnd);
  const cleanedLine = stripTags(lineContent);

  const replacement = isReset
    ? cleanedLine
    : cleanedLine
    ? `${cueTag} ${cleanedLine} ${getClosingCueTag(cueTag)}`
    : `${cueTag} `;

  const nextText = text.slice(0, lineStart) + replacement + text.slice(lineEnd);
  return {
    nextText,
    nextSelStart: lineStart,
    nextSelEnd: lineStart + replacement.length,
  };
}

/**
 * Maps a raw cue string (e.g. "Sudden pause, high-pitched squeak") into prosody + FFmpeg timbre modifiers.
 * @param {string} cueText
 */
export function parseCueModifiers(cueText) {
  const lower = String(cueText || '').toLowerCase();
  let rateMult = 1.0;
  let pitchDeltaHz = 0;
  let volumeMult = 1.0;
  let pauseBeforeMs = 0;
  let formantFactor = 1.0;
  let eqPreset = 'none'; // 'none' | 'bright' | 'warm' | 'whisper' | 'deep'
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
  } else if (/\b(slow|dramatic)\b/.test(lower)) {
    rateMult *= 0.85;
  }

  // Emotion & character directives
  if (/\b(confident|bold)\b/.test(lower)) {
    rateMult *= 1.06;
    pitchDeltaHz += 6;
    volumeMult *= 1.12;
    eqPreset = 'warm';
  }
  if (/\b(excited|hyped|enthusiastic|thrilled|cheerful|happy|energetic)\b/.test(lower)) {
    rateMult *= 1.14;
    pitchDeltaHz += 34;
    volumeMult *= 1.18;
    eqPreset = 'bright';
    boostPunctuation = true;
  }
  if (/\b(high-pitched|high pitch|squeak|squeaky|helium)\b/.test(lower)) {
    pitchDeltaHz += 52;
    rateMult *= 1.06;
    formantFactor *= 1.12;
    volumeMult *= 1.12;
  } else if (/\bhigh\b/.test(lower)) {
    pitchDeltaHz += 30;
    formantFactor *= 1.05;
  }
  if (/\b(deep|low|scary|monster|boss|serious)\b/.test(lower)) {
    pitchDeltaHz -= 24;
    rateMult *= 0.91;
    formantFactor *= 0.87;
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
  if (/\b(nervous|scared)\b/.test(lower)) {
    pitchDeltaHz += 24;
    rateMult *= 1.08;
  }
  if (/\b(playful|teasing|sarcastic)\b/.test(lower)) {
    pitchDeltaHz += 12;
    rateMult *= 0.96;
    volumeMult *= 1.06;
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

/**
 * Parses narration containing inline OR whole-line acting cues such as:
 * `(Excited) "Look! We did it!" (/Excited) Now back to normal.`
 * or line-sticky:
 * `(Excited) First phrase. Second phrase!\nBack to normal.`
 *
 * Expressions stay sticky across the whole line (including quotes/multiple sentences)
 * until a closing tag (`(/Excited)` / `(Normal)`), a new opening `(Cue)`, or a newline `\n`
 * (when not explicitly closed on a later line).
 *
 * @param {string} rawText
 * @param {number} [baseSpeed=1.1]
 * @param {number} [basePitchHz=0]
 */
export function parseExpressionSegments(rawText, baseSpeed = 1.1, basePitchHz = 0) {
  const input = String(rawText || '').trim();
  if (!input) return [];

  const tokenRegex = /(\([^)]+\)|\[[^\]]+\])/g;
  const lines = input.split(/\r?\n/);

  const segments = [];
  let activeCue = null;
  let pendingPauseOnly = 0;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const parts = line.split(tokenRegex);

    const restText = lines.slice(li).join('\n');
    const hasExplicitCloseAhead = /\(\s*\/[^)]+\)|\[\s*\/[^\]]+\]|\(\s*(normal|end|reset|stop)\s*\)/i.test(
      restText
    );
    if (li > 0 && !hasExplicitCloseAhead) {
      activeCue = null;
    }

    let bufferedText = '';

    const flushBuffer = () => {
      if (!bufferedText.trim()) {
        bufferedText = '';
        return;
      }
      const mods = activeCue
        ? parseCueModifiers(activeCue)
        : {
            rateMult: 1,
            pitchDeltaHz: 0,
            volumeMult: 1,
            pauseBeforeMs: 0,
            formantFactor: 1.0,
            eqPreset: 'none',
            boostPunctuation: false,
          };

      const spoken = cleanSpokenChunk(bufferedText, mods.boostPunctuation);
      bufferedText = '';
      if (!spoken) return;

      const pauseMs = pendingPauseOnly || mods.pauseBeforeMs;
      pendingPauseOnly = 0;

      segments.push({
        cue: activeCue,
        text: spoken,
        speed: Number(Math.min(1.65, Math.max(0.7, baseSpeed * mods.rateMult)).toFixed(2)),
        pitchHz: Math.min(80, Math.max(-45, Math.round(basePitchHz + mods.pitchDeltaHz))),
        volume: mods.volumeMult,
        pauseBeforeMs: pauseMs,
        formantFactor: mods.formantFactor,
        eqPreset: mods.eqPreset,
      });

      if (activeCue && /^\s*(sudden pause|dramatic pause|pause|beat|wait|break|\d+\s*(ms|s))\s*$/i.test(activeCue)) {
        activeCue = null;
      }
    };

    for (const part of parts) {
      if (!part) continue;
      const isTag =
        (part.startsWith('(') && part.endsWith(')')) ||
        (part.startsWith('[') && part.endsWith(']'));

      if (isTag) {
        const inner = part.slice(1, -1).trim();
        if (isClosingExpressionCue(inner)) {
          flushBuffer();
          activeCue = null;
          continue;
        }
        if (isExpressionCue(inner)) {
          flushBuffer();
          activeCue = inner;
          const peekMods = parseCueModifiers(inner);
          pendingPauseOnly = peekMods.pauseBeforeMs;
          continue;
        }
      }

      bufferedText += part;
    }

    flushBuffer();
  }

  if (segments.length === 0) {
    const cleaned = cleanSpokenChunk(input);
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
 * Strips all inline expression cues (both opening & closing) and decorative quotes for clean captions.
 * @param {string} rawText
 * @returns {string}
 */
export function stripExpressionCues(rawText) {
  const segs = parseExpressionSegments(rawText);
  return segs.map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();
}
