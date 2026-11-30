import { appendStyleSuffix } from './constants.mjs';

const SCENE_BEATS = [
  {
    label: 'Hook / Relatable Struggle',
    visual: (topic) =>
      `A frustrated stick figure staring blankly at a giant intimidating task labeled "${topic}" towering over them like a mountain, sweat drops flying off their head, wide overwhelmed eyes`,
  },
  {
    label: 'Hidden Friction',
    visual: () =>
      'A stick figure sitting slumped at a desk with tangled scribbles floating above their head, paralyzed and unable to take the first step, clock ticking in the corner',
  },
  {
    label: 'Aha Moment',
    visual: () =>
      'A stick figure suddenly snapping their fingers with a giant glowing lightbulb floating above their head, eyes wide with excitement and realization',
  },
  {
    label: 'Core Principle',
    visual: (topic) =>
      `A confident stick figure pointing with a marker wand at a simple hand-drawn chalkboard showing "${topic}" broken down into one tiny easy first step`,
  },
  {
    label: 'Taking Action',
    visual: () =>
      'An energized stick figure taking one small determined step forward onto a tiny stepping stone, simple motion lines behind them, smiling calmly',
  },
  {
    label: 'Momentum Snowball',
    visual: () =>
      'A joyful stick figure running smoothly up a staircase of small blocks as a tiny rolling snowball grows bigger behind them, dynamic speed lines',
  },
  {
    label: 'Payoff & Takeaway',
    visual: () =>
      'A proud triumphant stick figure standing on top of the conquered mountain holding a small victory flag, big smile, confetti doodles floating around',
  },
  {
    label: 'Closing Call-to-Action',
    visual: () =>
      'A friendly stick figure leaning forward pointing directly at the viewer with a big encouraging grin and a subtle thumbs up',
  },
];

/**
 * Splits a raw narration script cleanly into `targetScenes` (7-8) balanced segments.
 * Preserves sentence boundaries whenever possible, falling back to clause/word splitting
 * for long single-sentence scripts.
 * @param {string} scriptText
 * @param {number} [targetScenes=7]
 * @returns {string[]}
 */
export function splitNarrationIntoSegments(scriptText, targetScenes = 7) {
  const clampedTarget = Math.min(8, Math.max(7, Number(targetScenes) || 7));
  const cleanText = String(scriptText || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanText) {
    return [];
  }

  // Extract sentences first
  let units = cleanText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // If fewer units than target scenes, split on commas/semicolons/dashes
  if (units.length < clampedTarget) {
    const expanded = [];
    for (const unit of units) {
      const clauses = unit
        .split(/(?<=[,;:\u2014])\s+/)
        .map((c) => c.trim())
        .filter(Boolean);
      expanded.push(...clauses);
    }
    units = expanded;
  }

  // If still fewer units than target scenes, split evenly by words
  if (units.length < clampedTarget) {
    const words = cleanText.split(' ').filter(Boolean);
    const actualCount = Math.min(clampedTarget, Math.max(1, words.length));
    const result = [];
    for (let i = 0; i < actualCount; i++) {
      const start = Math.floor((i * words.length) / actualCount);
      const end = Math.floor(((i + 1) * words.length) / actualCount);
      const chunk = words.slice(start, end).join(' ').trim();
      if (chunk) result.push(chunk);
    }
    return result;
  }

  // Group units into `clampedTarget` balanced segments by total word count
  const wordCounts = units.map((u) => u.split(/\s+/).length);
  const totalWords = wordCounts.reduce((sum, n) => sum + n, 0);
  const idealWordsPerScene = totalWords / clampedTarget;

  const segments = [];
  let current = [];
  let currentWords = 0;

  for (let i = 0; i < units.length; i++) {
    current.push(units[i]);
    currentWords += wordCounts[i];

    const remainingUnits = units.length - (i + 1);
    const remainingScenes = clampedTarget - (segments.length + 1);

    if (
      remainingScenes > 0 &&
      (remainingUnits <= remainingScenes || currentWords >= idealWordsPerScene * 0.88)
    ) {
      segments.push(current.join(' '));
      current = [];
      currentWords = 0;
    }
  }

  if (current.length > 0) {
    if (segments.length >= clampedTarget) {
      segments[segments.length - 1] += ' ' + current.join(' ');
    } else {
      segments.push(current.join(' '));
    }
  }

  return segments;
}

/**
 * Infers a stick-figure scene description from a narration line and beat index.
 * @param {string} narration
 * @param {number} index
 * @param {string} topic
 * @returns {string}
 */
export function buildScenePrompt(narration, index, topic, usedThemes = new Set()) {
  const lower = narration.toLowerCase();
  const beat = SCENE_BEATS[index % SCENE_BEATS.length];

  const rules = [
    {
      key: 'hook',
      match: () => index === 0,
      prompt: `A shocked stick figure pointing wide-eyed at a floating bold sign reading "${topic.slice(0, 32)}", dramatic exclamation marks above head`,
    },
    {
      key: 'couch',
      match: () => /procrastinat|stuck|freeze|overwhelm|scroll|couch|phone|delay|avoid/.test(lower),
      prompt: 'A stick figure slumped on a simple line-drawn couch staring blankly at a glowing smartphone while a pile of unfinished tasks looms behind them',
    },
    {
      key: 'timer',
      match: () => /timer|minute|clock|second|watch|time/.test(lower) && index < 5,
      prompt: 'A stick figure holding a big round stopwatch with determined eyebrows, tapping the start button',
    },
    {
      key: 'brain',
      match: () => /brain|mind|think|idea|secret|trick|rule/.test(lower) && index < 5,
      prompt: 'A stick figure tapping their forehead while a bright lightbulb and simple gear doodles pop above their head',
    },
    {
      key: 'step',
      match: () => /start|step|begin|tiny|small|one|first|write|open/.test(lower),
      prompt: 'A stick figure happily taking one tiny confident step forward onto a single small block, leaving hesitation behind',
    },
    {
      key: 'momentum',
      match: () => /momentum|habit|easy|keep|snowball|chain|flow/.test(lower),
      prompt: 'A smiling stick figure effortlessly pushing a rolling snowball down a gentle slope as motion lines trail behind',
    },
    {
      key: 'win',
      match: () => /win|done|finish|proud|success|change|today|try/.test(lower),
      prompt: 'A triumphant stick figure raising both arms in celebration with simple star doodles and a big confident smile',
    },
  ];

  let subject = '';
  for (const rule of rules) {
    if (!usedThemes.has(rule.key) && rule.match()) {
      usedThemes.add(rule.key);
      subject = rule.prompt;
      break;
    }
  }

  if (!subject) {
    subject = beat.visual(topic);
  }

  return appendStyleSuffix(subject);
}

/**
 * Generates a structured 7-scene ~50-second storytelling script when only a topic is given.
 * @param {string} topic
 * @param {number} [sceneCount=7]
 * @returns {string[]}
 */
export function generateTemplateNarration(topic, sceneCount = 7) {
  const cleanTopic = String(topic || 'Daily Focus').trim();
  const lines = [
    `Ever notice how ${cleanTopic} feels way harder in your head than it actually is in real life?`,
    `Most people wait around for a burst of motivation before they even think about starting.`,
    `But waiting for motivation is a trap because your brain naturally avoids anything that looks overwhelming.`,
    `Here is the simple shift behind ${cleanTopic}: shrink the starting line until it feels almost too easy to fail.`,
    `Do not worry about finishing the whole mountain today—just commit to the tiniest first action for sixty seconds.`,
    `Once you cross that starting line, friction disappears and momentum starts carrying you forward automatically.`,
    `Try applying ${cleanTopic} to just one thing today, and watch how fast consistency takes over.`,
  ];

  if (sceneCount >= 8) {
    lines.push(`Save this reminder for the next time you feel stuck and just take that first tiny step.`);
  }

  return lines.slice(0, Math.min(8, Math.max(7, sceneCount)));
}

/**
 * Optionally uses Gemini or OpenAI if API keys exist in env to craft bespoke narration + visual prompts.
 * Falls back gracefully to deterministic local generation if no key is configured or request fails.
 */
export async function generateWithOptionalAI({ topic, scriptText, sceneCount = 7 }) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openaiKey) {
    return null;
  }

  const systemInstruction = `You are a viral short-form stick-figure storytelling director (YouTube Shorts / TikTok, 9:16 vertical, ~50 seconds).
Return ONLY valid JSON with shape:
{
  "title": string,
  "scenes": [
    { "scene_number": 1, "narration_segment": string, "image_prompt": string }
  ]
}
Rules:
- Exactly ${sceneCount} scenes.
- Total narration across all scenes should be around 120-135 words (~45-55 seconds at 1.1x speed).
- Each image_prompt must describe a clear, funny or expressive single stick-figure scene action (DO NOT include style boilerplate; it will be appended automatically).`;

  const userPrompt = scriptText
    ? `Topic: ${topic}\nSplit and adapt this exact script into ${sceneCount} timed scenes with expressive stick-figure image prompts:\n\n${scriptText}`
    : `Topic: ${topic}\nWrite an engaging ~50-second storytelling script split into ${sceneCount} timed scenes with expressive stick-figure image prompts.`;

  try {
    if (geminiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return JSON.parse(text);
      }
    }

    if (openaiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) return JSON.parse(text);
      }
    }
  } catch {
    // Graceful fallback to offline generator
  }

  return null;
}

/**
 * Generates a complete script object `{ title, full_narration, scenes }`.
 * @param {{ topic: string, scriptText?: string, sceneCount?: number, useAI?: boolean }} opts
 */
export async function buildProjectScript({ topic, scriptText = '', sceneCount = 7, useAI = true }) {
  const clampedScenes = Math.min(8, Math.max(7, Number(sceneCount) || 7));
  const cleanTitle = String(topic || 'Untitled StickShort').trim();

  if (useAI) {
    const aiResult = await generateWithOptionalAI({
      topic: cleanTitle,
      scriptText: scriptText.trim(),
      sceneCount: clampedScenes,
    });
    if (aiResult?.scenes?.length >= 5) {
      const scenes = aiResult.scenes.map((s, idx) => ({
        scene_number: idx + 1,
        narration_segment: String(s.narration_segment || '').trim(),
        image_prompt: appendStyleSuffix(s.image_prompt || ''),
      }));
      return {
        title: String(aiResult.title || cleanTitle).trim(),
        full_narration: scenes.map((s) => s.narration_segment).join(' '),
        scenes,
      };
    }
  }

  const segments = scriptText.trim()
    ? splitNarrationIntoSegments(scriptText, clampedScenes)
    : generateTemplateNarration(cleanTitle, clampedScenes);

  const usedThemes = new Set();
  const scenes = segments.map((narration, index) => ({
    scene_number: index + 1,
    narration_segment: narration,
    image_prompt: buildScenePrompt(narration, index, cleanTitle, usedThemes),
  }));

  return {
    title: cleanTitle,
    full_narration: scenes.map((s) => s.narration_segment).join(' '),
    scenes,
  };
}
