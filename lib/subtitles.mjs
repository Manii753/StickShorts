import {
  CAPTION_POSITION_OPTIONS,
  DEFAULT_CAPTION_STYLE,
} from './constants.mjs';

/**
 * Formats seconds into ASS timestamp format: H:MM:SS.cc
 * @param {number} seconds
 * @returns {string}
 */
export function formatAssTime(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const totalCs = Math.round(safe * 100);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const min = totalMin % 60;
  const hr = Math.floor(totalMin / 60);
  return `${hr}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/**
 * Formats seconds into SRT timestamp format: HH:MM:SS,mmm
 * @param {number} seconds
 * @returns {string}
 */
export function formatSrtTime(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const totalMs = Math.round(safe * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const sec = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const min = totalMin % 60;
  const hr = Math.floor(totalMin / 60);
  return `${String(hr).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function escapeAssText(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}');
}

/**
 * Converts a #RRGGBB hex color into ASS &HAABBGGRR format.
 * @param {string} hex
 * @param {string} [alphaHex='00']
 * @returns {string}
 */
export function hexToAssColor(hex, alphaHex = '00') {
  const clean = String(hex || '#FFFFFF').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `&H${alphaHex}FFFFFF`;
  }
  const r = clean.slice(0, 2).toUpperCase();
  const g = clean.slice(2, 4).toUpperCase();
  const b = clean.slice(4, 6).toUpperCase();
  return `&H${alphaHex}${b}${g}${r}`;
}

function applyTextTransform(word, transform) {
  if (transform === 'uppercase') return word.toUpperCase();
  if (transform === 'lowercase') return word.toLowerCase();
  return word;
}

/**
 * Groups timed words into punchy phrases sized by maxWordsPerLine.
 * @param {Array<{ word: string, start: number, end: number }>} words
 * @param {number} [maxWordsPerLine=3]
 */
export function groupWordsIntoPhrases(words, maxWordsPerLine = 3) {
  const maxWords = Math.min(6, Math.max(1, Number(maxWordsPerLine) || 3));
  const maxChars = maxWords === 1 ? 14 : maxWords * 8;
  const phrases = [];
  let bucket = [];
  let charCount = 0;

  for (const w of words) {
    const cleanWord = String(w.word || '').trim();
    if (!cleanWord) continue;

    const nextLen = charCount + (bucket.length > 0 ? 1 : 0) + cleanWord.length;
    const hitSentenceBoundary =
      bucket.length > 0 && /[.!?,;:]$/.test(bucket[bucket.length - 1].word);

    if (
      bucket.length >= maxWords ||
      (bucket.length >= 2 && nextLen > maxChars) ||
      hitSentenceBoundary
    ) {
      phrases.push({
        start: bucket[0].start,
        end: bucket[bucket.length - 1].end,
        words: bucket,
      });
      bucket = [];
      charCount = 0;
    }

    bucket.push({ ...w, word: cleanWord });
    charCount += (bucket.length > 1 ? 1 : 0) + cleanWord.length;
  }

  if (bucket.length > 0) {
    phrases.push({
      start: bucket[0].start,
      end: bucket[bucket.length - 1].end,
      words: bucket,
    });
  }

  return phrases;
}

/**
 * Generates customizable word-level .ass captions positioned cleanly in the target frame.
 *
 * @param {Array<{ word: string, start: number, end: number }>} allWords
 * @param {Partial<typeof DEFAULT_CAPTION_STYLE>} [styleOverride]
 * @param {{ width?: number, height?: number }} [playRes]
 * @returns {string}
 */
export function generateAssCaptions(allWords, styleOverride = {}, playRes = {}) {
  const style = { ...DEFAULT_CAPTION_STYLE, ...(styleOverride || {}) };
  const playResX = Number(playRes.width || 1080);
  const playResY = Number(playRes.height || 1920);

  const posMeta =
    CAPTION_POSITION_OPTIONS.find((p) => p.id === style.position) ||
    CAPTION_POSITION_OPTIONS[0];
  const alignment = posMeta.alignment;
  const marginV = Number.isFinite(Number(style.marginV))
    ? Number(style.marginV)
    : posMeta.defaultMarginV;

  const isBoxed = style.boxStyle === 'boxed';
  const borderStyle = isBoxed ? 3 : 1;
  const primaryAss = hexToAssColor(style.primaryColor, '00');
  const secondaryAss = hexToAssColor(style.secondaryColor, '00');
  const outlineAss = isBoxed
    ? hexToAssColor(style.backColor || style.outlineColor, '1A')
    : hexToAssColor(style.outlineColor, '00');
  const backAss = isBoxed
    ? hexToAssColor(style.backColor || '#111111', '1A')
    : hexToAssColor(style.backColor || '#000000', '64');

  const fontSize = Math.min(120, Math.max(32, Number(style.fontSize) || 72));
  const outlineWidth = Math.min(14, Math.max(0, Number(style.outlineWidth) ?? 7));
  const shadowDepth = Math.min(10, Math.max(0, Number(style.shadowDepth) ?? 3));

  const header = `[Script Info]
Title: StickShorts Custom Captions
ScriptType: v4.00+
PlayResX: ${playResX}
PlayResY: ${playResY}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: StickKaraoke,${style.fontName || 'Arial Black'},${fontSize},${primaryAss},${secondaryAss},${outlineAss},${backAss},-1,0,0,0,100,100,1,0,${borderStyle},${outlineWidth},${shadowDepth},${alignment},70,70,${marginV},1
Style: StickOverlay,${style.fontName || 'Arial Black'},${Math.max(36, Math.round(fontSize * 0.9))},${primaryAss},${secondaryAss},${outlineAss},${backAss},-1,0,0,0,100,100,1,0,${borderStyle},${outlineWidth},${shadowDepth},8,70,70,260,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

  const phrases = groupWordsIntoPhrases(allWords, style.maxWordsPerLine);
  const lines = [header];

  for (let i = 0; i < phrases.length; i++) {
    const phrase = phrases[i];
    const nextPhrase = phrases[i + 1];
    const phraseStart = phrase.start;
    const phraseEnd = nextPhrase
      ? Math.min(nextPhrase.start, Math.max(phrase.end, phrase.end + 0.12))
      : phrase.end + 0.12;

    const popTag = style.popAnimation
      ? `\\fscx93\\fscy93\\t(0,65,\\fscx104\\fscy104)\\t(65,135,\\fscx100\\fscy100)`
      : '';

    const hasCustomPos =
      style.customX !== null &&
      style.customX !== undefined &&
      style.customY !== null &&
      style.customY !== undefined &&
      Number.isFinite(Number(style.customX)) &&
      Number.isFinite(Number(style.customY));

    const posTag = hasCustomPos
      ? `\\an5\\pos(${Math.round((Math.min(95, Math.max(5, Number(style.customX))) / 100) * playResX)},${Math.round((Math.min(95, Math.max(5, Number(style.customY))) / 100) * playResY)})`
      : '';

    const overrideBlock = popTag || posTag ? `{${posTag}${popTag}}` : '';

    let textBody = '';
    if (style.highlightMode === 'plain') {
      textBody = phrase.words
        .map((w) => escapeAssText(applyTextTransform(w.word, style.textTransform)))
        .join(' ');
    } else {
      const kTag = style.highlightMode === 'word_pop' ? '\\k' : '\\kf';
      const tokens = [];
      for (let wIdx = 0; wIdx < phrase.words.length; wIdx++) {
        const w = phrase.words[wIdx];
        const nextWordStart =
          wIdx + 1 < phrase.words.length ? phrase.words[wIdx + 1].start : phraseEnd;
        const effectiveDuration = Math.max(0.05, nextWordStart - w.start);
        const cs = Math.max(1, Math.round(effectiveDuration * 100));
        const suffixSpace = wIdx < phrase.words.length - 1 ? ' ' : '';
        const transformed = applyTextTransform(w.word, style.textTransform);
        tokens.push(`{${kTag}${cs}}${escapeAssText(transformed)}${suffixSpace}`);
      }
      textBody = tokens.join('');
    }

    lines.push(
      `Dialogue: 0,${formatAssTime(phraseStart)},${formatAssTime(phraseEnd)},StickKaraoke,,0,0,0,,${overrideBlock}${textBody}`
    );
  }

  return lines.join('\n') + '\n';
}

/**
 * Generates ASS captions from multi-track CaptionClip items (supports 2+ simultaneous overlapping tracks).
 *
 * @param {Array<{ id?: string, track?: number, text: string, start: number, end: number, customX?: number | null, customY?: number | null, words?: Array<{ word: string, start: number, end: number }> }>} clips
 * @param {Partial<typeof DEFAULT_CAPTION_STYLE>} [styleOverride]
 * @param {{ width?: number, height?: number }} [playRes]
 * @returns {string}
 */
export function generateAssCaptionsFromClips(clips, styleOverride = {}, playRes = {}) {
  const style = { ...DEFAULT_CAPTION_STYLE, ...(styleOverride || {}) };
  const playResX = Number(playRes.width || 1080);
  const playResY = Number(playRes.height || 1920);

  const posMeta =
    CAPTION_POSITION_OPTIONS.find((p) => p.id === style.position) ||
    CAPTION_POSITION_OPTIONS[0];
  const alignment = posMeta.alignment;
  const marginV = Number.isFinite(Number(style.marginV))
    ? Number(style.marginV)
    : posMeta.defaultMarginV;

  const isBoxed = style.boxStyle === 'boxed';
  const borderStyle = isBoxed ? 3 : 1;
  const primaryAss = hexToAssColor(style.primaryColor, '00');
  const secondaryAss = hexToAssColor(style.secondaryColor, '00');
  const outlineAss = isBoxed
    ? hexToAssColor(style.backColor || style.outlineColor, '1A')
    : hexToAssColor(style.outlineColor, '00');
  const backAss = isBoxed
    ? hexToAssColor(style.backColor || '#111111', '1A')
    : hexToAssColor(style.backColor || '#000000', '64');

  const fontSize = Math.min(120, Math.max(32, Number(style.fontSize) || 72));
  const outlineWidth = Math.min(14, Math.max(0, Number(style.outlineWidth) ?? 7));
  const shadowDepth = Math.min(10, Math.max(0, Number(style.shadowDepth) ?? 3));

  const header = `[Script Info]
Title: StickShorts Custom Captions
ScriptType: v4.00+
PlayResX: ${playResX}
PlayResY: ${playResY}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: StickKaraoke,${style.fontName || 'Arial Black'},${fontSize},${primaryAss},${secondaryAss},${outlineAss},${backAss},-1,0,0,0,100,100,1,0,${borderStyle},${outlineWidth},${shadowDepth},${alignment},70,70,${marginV},1
Style: StickOverlay,${style.fontName || 'Arial Black'},${Math.max(36, Math.round(fontSize * 0.9))},${primaryAss},${secondaryAss},${outlineAss},${backAss},-1,0,0,0,100,100,1,0,${borderStyle},${outlineWidth},${shadowDepth},8,70,70,260,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

  const sorted = [...(clips || [])].sort((a, b) => a.start - b.start);
  const lines = [header];

  for (const clip of sorted) {
    const track = Number(clip.track) === 1 ? 1 : 0;
    const styleName = track === 1 ? 'StickOverlay' : 'StickKaraoke';
    const startSec = Math.max(0, Number(clip.start) || 0);
    const endSec = Math.max(startSec + 0.08, Number(clip.end) || startSec + 1);

    const clipX =
      clip.customX !== null && clip.customX !== undefined
        ? Number(clip.customX)
        : track === 0 && style.customX !== null && style.customX !== undefined
        ? Number(style.customX)
        : track === 1
        ? 50
        : null;
    const clipY =
      clip.customY !== null && clip.customY !== undefined
        ? Number(clip.customY)
        : track === 0 && style.customY !== null && style.customY !== undefined
        ? Number(style.customY)
        : track === 1
        ? 22
        : null;

    const hasPos =
      clipX !== null && clipY !== null && Number.isFinite(clipX) && Number.isFinite(clipY);
    const posTag = hasPos
      ? `\\an5\\pos(${Math.round((Math.min(95, Math.max(5, clipX)) / 100) * playResX)},${Math.round((Math.min(95, Math.max(5, clipY)) / 100) * playResY)})`
      : '';
    const popTag = style.popAnimation
      ? `\\fscx93\\fscy93\\t(0,65,\\fscx104\\fscy104)\\t(65,135,\\fscx100\\fscy100)`
      : '';
    const overrideBlock = popTag || posTag ? `{${posTag}${popTag}}` : '';

    let textBody = '';
    if (Array.isArray(clip.words) && clip.words.length > 0 && style.highlightMode !== 'plain') {
      const kTag = style.highlightMode === 'word_pop' ? '\\k' : '\\kf';
      const tokens = [];
      for (let wIdx = 0; wIdx < clip.words.length; wIdx++) {
        const w = clip.words[wIdx];
        const nextWordStart =
          wIdx + 1 < clip.words.length ? clip.words[wIdx + 1].start : endSec;
        const effectiveDuration = Math.max(0.05, nextWordStart - w.start);
        const cs = Math.max(1, Math.round(effectiveDuration * 100));
        const suffixSpace = wIdx < clip.words.length - 1 ? ' ' : '';
        const transformed = applyTextTransform(w.word, style.textTransform);
        tokens.push(`{${kTag}${cs}}${escapeAssText(transformed)}${suffixSpace}`);
      }
      textBody = tokens.join('');
    } else {
      textBody = escapeAssText(applyTextTransform(String(clip.text || '').trim(), style.textTransform));
    }

    lines.push(
      `Dialogue: ${track},${formatAssTime(startSec)},${formatAssTime(endSec)},${styleName},,0,0,0,,${overrideBlock}${textBody}`
    );
  }

  return lines.join('\n') + '\n';
}

export function generateSrtCaptionsFromClips(clips, styleOverride = {}) {
  const style = { ...DEFAULT_CAPTION_STYLE, ...(styleOverride || {}) };
  const sorted = [...(clips || [])].sort((a, b) => a.start - b.start);
  return sorted
    .map((clip, idx) => {
      const text = applyTextTransform(String(clip.text || '').trim(), style.textTransform);
      return `${idx + 1}\n${formatSrtTime(clip.start)} --> ${formatSrtTime(clip.end)}\n${text}\n`;
    })
    .join('\n');
}

/**
 * Generates clean .srt captions grouped into short readable phrases.
 * @param {Array<{ word: string, start: number, end: number }>} allWords
 * @param {Partial<typeof DEFAULT_CAPTION_STYLE>} [styleOverride]
 * @returns {string}
 */
export function generateSrtCaptions(allWords, styleOverride = {}) {
  const style = { ...DEFAULT_CAPTION_STYLE, ...(styleOverride || {}) };
  const phrases = groupWordsIntoPhrases(allWords, style.maxWordsPerLine);
  const blocks = phrases.map((phrase, idx) => {
    const text = phrase.words
      .map((w) => applyTextTransform(w.word, style.textTransform))
      .join(' ');
    return `${idx + 1}\n${formatSrtTime(phrase.start)} --> ${formatSrtTime(phrase.end)}\n${text}\n`;
  });
  return blocks.join('\n');
}

/**
 * Estimates word-level timestamps proportionally across a scene's duration
 * when a TTS backend does not provide per-word timestamps.
 * @param {string} text
 * @param {number} durationSec
 * @returns {Array<{ word: string, start: number, end: number }>}
 */
export function estimateWordTimings(text, durationSec) {
  const words = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];

  const weights = words.map((w) => {
    const base = Math.max(2, w.replace(/[^a-zA-Z0-9]/g, '').length);
    const pause = /[.!?]$/.test(w) ? 3.5 : /[,;:]$/.test(w) ? 1.8 : 0;
    return base + pause;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const usableDuration = Math.max(0.2, durationSec - 0.08);
  let cursor = 0.04;

  return words.map((word, idx) => {
    const span = (weights[idx] / totalWeight) * usableDuration;
    const start = cursor;
    const end = cursor + span;
    cursor = end;
    return { word, start, end };
  });
}
