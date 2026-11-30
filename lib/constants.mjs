import path from 'node:path';

export const MASTER_STYLE_SUFFIX =
  ', 2D minimalist hand-drawn thick black marker stick figure illustration on a pure clean white background, high contrast, crisp lines, simple expressive facial expressions, flat vector doodle style, no shading, 9:16 vertical aspect ratio';

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_FPS = 30;

export const DEFAULT_TTS_SPEED = 1.1;
export const DEFAULT_EDGE_VOICE = 'en-US-AndrewNeural';
export const DEFAULT_GOOGLE_VOICE = 'en-US-Studio-Q';
export const DEFAULT_GOOGLE_LANGUAGE = 'en-US';

export const ANIMATION_PRESETS = [
  { id: 'auto', label: 'Auto Mix (Cycles Zoom & Pan)', shortLabel: 'Auto Mix', description: 'Alternates zoom-in, zoom-out, and pans per scene' },
  { id: 'zoom_in', label: 'Gentle Zoom In', shortLabel: 'Zoom In', description: 'Slow smooth zoom into subject' },
  { id: 'zoom_out', label: 'Gentle Zoom Out', shortLabel: 'Zoom Out', description: 'Slow pull-back reveal' },
  { id: 'pan_lr', label: 'Pan Left -> Right', shortLabel: 'Pan L->R', description: 'Horizontal camera glide left to right' },
  { id: 'pan_rl', label: 'Pan Right -> Left', shortLabel: 'Pan R->L', description: 'Horizontal camera glide right to left' },
  { id: 'float', label: 'Breathing Float', shortLabel: 'Float', description: 'Organic breathing zoom and vertical drift' },
  { id: 'bounce_in', label: 'Pop-In Bounce', shortLabel: 'Pop Bounce', description: 'Snappy entrance overshoot followed by slow zoom' },
  { id: 'ken_burns_up', label: 'Tilt Up + Zoom', shortLabel: 'Tilt Up', description: 'Vertical rise combined with push-in' },
  { id: 'ken_burns_down', label: 'Tilt Down + Zoom', shortLabel: 'Tilt Down', description: 'Vertical drop combined with push-in' },
  { id: 'pulse_beat', label: 'Rhythmic Pulse', shortLabel: 'Pulse', description: 'Gentle repeating energy pulse' },
  { id: 'micro_shake', label: 'Sketch Wiggle', shortLabel: 'Wiggle', description: 'Subtle hand-drawn jitter energy' },
  { id: 'static', label: 'Static (No Motion)', shortLabel: 'Static', description: 'Keep illustration completely still' },
];

export const TRANSITION_PRESETS = [
  { id: 'cut', label: 'Crisp Cut + Pop SFX', kind: 'instant', description: 'Instant Shorts cut synced to pop SFX' },
  { id: 'white_flash', label: 'Paper Flash (0.12s)', kind: 'instant', description: 'Quick bright white flash between scenes' },
  { id: 'pop_zoom', label: 'Snappy Pop-Zoom', kind: 'instant', description: 'Energetic entrance scale snap per scene' },
  { id: 'slideleft', label: 'Slide Left Shift', kind: 'xfade', description: 'Smooth horizontal slide to the left' },
  { id: 'slideright', label: 'Slide Right Shift', kind: 'xfade', description: 'Smooth horizontal slide to the right' },
  { id: 'slideup', label: 'Slide Up Shift', kind: 'xfade', description: 'Vertical swipe up between scenes' },
  { id: 'slidedown', label: 'Slide Down Shift', kind: 'xfade', description: 'Vertical swipe down between scenes' },
  { id: 'wipeleft', label: 'Wipe Left', kind: 'xfade', description: 'Clean editorial wipe left' },
  { id: 'wiperight', label: 'Wipe Right', kind: 'xfade', description: 'Clean editorial wipe right' },
  { id: 'fade', label: 'Smooth Crossfade', kind: 'xfade', description: 'Gentle dissolve blend between scenes' },
  { id: 'fadewhite', label: 'White Paper Dissolve', kind: 'xfade', description: 'Blends through clean white paper' },
  { id: 'circleopen', label: 'Circle Reveal', kind: 'xfade', description: 'Iris circle reveal into next scene' },
  { id: 'smoothleft', label: 'Silky Glide Left', kind: 'xfade', description: 'Soft feathered slide left' },
  { id: 'zoomin', label: 'Zoom-Through Shift', kind: 'xfade', description: 'Dynamic zoom transition into next scene' },
];

export const CAPTION_FONT_OPTIONS = [
  'Arial Black',
  'Impact',
  'Arial',
  'Verdana',
  'Trebuchet MS',
  'Georgia',
  'Courier New',
];

export const CAPTION_POSITION_OPTIONS = [
  { id: 'bottom', label: 'Safe Bottom (Shorts/TikTok)', alignment: 2, defaultMarginV: 340 },
  { id: 'lower_mid', label: 'Lower Third', alignment: 2, defaultMarginV: 540 },
  { id: 'center', label: 'Dead Center', alignment: 5, defaultMarginV: 0 },
  { id: 'top', label: 'Safe Top', alignment: 8, defaultMarginV: 240 },
];

export const DEFAULT_CAPTION_STYLE = {
  preset: 'karaoke_yellow',
  fontName: 'Arial Black',
  fontSize: 72,
  primaryColor: '#FFE135',
  secondaryColor: '#FFFFFF',
  outlineColor: '#000000',
  backColor: '#000000',
  outlineWidth: 7,
  shadowDepth: 3,
  boxStyle: 'outline', // 'outline' | 'boxed'
  position: 'bottom', // 'bottom' | 'lower_mid' | 'center' | 'top'
  marginV: 340,
  maxWordsPerLine: 3,
  textTransform: 'uppercase', // 'uppercase' | 'original' | 'lowercase'
  highlightMode: 'karaoke_fill', // 'karaoke_fill' | 'word_pop' | 'plain'
  popAnimation: true,
};

export const CAPTION_PRESETS = [
  {
    id: 'karaoke_yellow',
    label: 'Classic Shorts Karaoke',
    description: 'White text filling bright yellow with bold outline',
    style: { ...DEFAULT_CAPTION_STYLE },
  },
  {
    id: 'mrbeast_pop',
    label: 'High-Impact Pop',
    description: 'Oversized Impact font, 2-word bursts, vivid cyan highlight',
    style: {
      ...DEFAULT_CAPTION_STYLE,
      preset: 'mrbeast_pop',
      fontName: 'Impact',
      fontSize: 88,
      primaryColor: '#00F0FF',
      secondaryColor: '#FFFFFF',
      outlineWidth: 9,
      shadowDepth: 4,
      maxWordsPerLine: 2,
      highlightMode: 'word_pop',
      popAnimation: true,
    },
  },
  {
    id: 'clean_marker',
    label: 'Clean Black Marker',
    description: 'Minimalist ink-black captions for pure white backgrounds',
    style: {
      ...DEFAULT_CAPTION_STYLE,
      preset: 'clean_marker',
      fontName: 'Trebuchet MS',
      fontSize: 66,
      primaryColor: '#F59E0B',
      secondaryColor: '#111111',
      outlineColor: '#FFFFFF',
      outlineWidth: 6,
      shadowDepth: 0,
      maxWordsPerLine: 4,
      textTransform: 'original',
      highlightMode: 'karaoke_fill',
      popAnimation: false,
    },
  },
  {
    id: 'boxed_badge',
    label: 'Solid Pill Badge',
    description: 'Opaque dark pill box behind crisp yellow & white text',
    style: {
      ...DEFAULT_CAPTION_STYLE,
      preset: 'boxed_badge',
      fontName: 'Arial Black',
      fontSize: 64,
      primaryColor: '#FFE135',
      secondaryColor: '#FFFFFF',
      outlineColor: '#111111',
      backColor: '#111111',
      outlineWidth: 10,
      shadowDepth: 0,
      boxStyle: 'boxed',
      maxWordsPerLine: 3,
      highlightMode: 'word_pop',
    },
  },
  {
    id: 'neon_mint',
    label: 'Neon Mint Pulse',
    description: 'High-contrast white to electric mint karaoke sweep',
    style: {
      ...DEFAULT_CAPTION_STYLE,
      preset: 'neon_mint',
      fontName: 'Arial Black',
      fontSize: 74,
      primaryColor: '#22FF88',
      secondaryColor: '#FFFFFF',
      outlineWidth: 8,
      shadowDepth: 3,
      maxWordsPerLine: 3,
      highlightMode: 'karaoke_fill',
    },
  },
];

export const DEFAULT_VIDEO_SETTINGS = {
  resolution: '1080x1920', // '1080x1920' | '720x1280' | '1080x1350'
  fps: 30, // 30 | 60
  backgroundColor: '#FFFFFF',
  motionIntensity: 1.0, // 0.5 .. 1.6
  transitionDuration: 0.24, // 0.12 .. 0.5
  showProgressBar: false,
  progressBarColor: '#111111',
  vignette: false,
  endPadSeconds: 0.2,
  bgmVolume: 0.14,
  sfxVolume: 0.22,
  burnCaptions: true,
};

export const VOICE_CATALOG = [
  // Kids & Youth (Free Edge TTS)
  { id: 'kid_girl_ana', voiceName: 'en-US-AnaNeural', label: 'Ana — Kid Girl (US)', accent: 'US', gender: 'Kid Girl', category: 'kids', style: 'Cute Young Kid', defaultPitch: 0, provider: 'edge' },
  { id: 'kid_girl_maisie', voiceName: 'en-GB-MaisieNeural', label: 'Maisie — Kid Girl (UK)', accent: 'UK', gender: 'Kid Girl', category: 'kids', style: 'Playful British Kid', defaultPitch: 0, provider: 'edge' },
  { id: 'kid_boy_liam', voiceName: 'en-CA-LiamNeural', label: 'Leo — Kid Boy (Playful)', accent: 'CA', gender: 'Kid Boy', category: 'kids', style: 'Energetic Kid Boy', defaultPitch: 45, provider: 'edge' },
  { id: 'kid_boy_roger', voiceName: 'en-US-RogerNeural', label: 'Milo — Kid Boy (Lively)', accent: 'US', gender: 'Kid Boy', category: 'kids', style: 'Cartoon / Story Boy', defaultPitch: 42, provider: 'edge' },
  { id: 'kid_boy_steffan', voiceName: 'en-US-SteffanNeural', label: 'Sam — Young Boy', accent: 'US', gender: 'Kid Boy', category: 'kids', style: 'Curious Young Boy', defaultPitch: 38, provider: 'edge' },
  { id: 'kid_girl_ava', voiceName: 'en-US-AvaNeural', label: 'Mia — Young Teen Girl', accent: 'US', gender: 'Kid Girl', category: 'kids', style: 'Bright Young Teen', defaultPitch: 24, provider: 'edge' },

  // Male Narrators (Free Edge TTS)
  { id: 'en-US-AndrewNeural', voiceName: 'en-US-AndrewNeural', label: 'Andrew (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Warm Storyteller', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-ChristopherNeural', voiceName: 'en-US-ChristopherNeural', label: 'Christopher (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Crisp Documentary', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-GuyNeural', voiceName: 'en-US-GuyNeural', label: 'Guy (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Energetic Narrator', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-BrianNeural', voiceName: 'en-US-BrianNeural', label: 'Brian (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Calm Conversational', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-EricNeural', voiceName: 'en-US-EricNeural', label: 'Eric (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Clear & Punchy', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-RogerNeural', voiceName: 'en-US-RogerNeural', label: 'Roger (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Lively Host', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-SteffanNeural', voiceName: 'en-US-SteffanNeural', label: 'Steffan (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Sharp Explainer', defaultPitch: 0, provider: 'edge' },
  { id: 'en-GB-RyanNeural', voiceName: 'en-GB-RyanNeural', label: 'Ryan (UK)', accent: 'UK', gender: 'Male', category: 'male', style: 'British Crisp', defaultPitch: 0, provider: 'edge' },
  { id: 'en-GB-ThomasNeural', voiceName: 'en-GB-ThomasNeural', label: 'Thomas (UK)', accent: 'UK', gender: 'Male', category: 'male', style: 'British Warm', defaultPitch: 0, provider: 'edge' },
  { id: 'en-IE-ConnorNeural', voiceName: 'en-IE-ConnorNeural', label: 'Connor (IE)', accent: 'IE', gender: 'Male', category: 'male', style: 'Irish Friendly', defaultPitch: 0, provider: 'edge' },
  { id: 'en-CA-LiamNeural', voiceName: 'en-CA-LiamNeural', label: 'Liam (CA)', accent: 'CA', gender: 'Male', category: 'male', style: 'Canadian Casual', defaultPitch: 0, provider: 'edge' },
  { id: 'en-IN-PrabhatNeural', voiceName: 'en-IN-PrabhatNeural', label: 'Prabhat (IN)', accent: 'IN', gender: 'Male', category: 'male', style: 'Indian Clear', defaultPitch: 0, provider: 'edge' },

  // Female Narrators (Free Edge TTS)
  { id: 'en-US-AvaNeural', voiceName: 'en-US-AvaNeural', label: 'Ava (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Expressive & Caring', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-EmmaNeural', voiceName: 'en-US-EmmaNeural', label: 'Emma (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Cheerful & Clear', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-AriaNeural', voiceName: 'en-US-AriaNeural', label: 'Aria (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Positive & Bright', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-JennyNeural', voiceName: 'en-US-JennyNeural', label: 'Jenny (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Friendly Natural', defaultPitch: 0, provider: 'edge' },
  { id: 'en-US-MichelleNeural', voiceName: 'en-US-MichelleNeural', label: 'Michelle (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Warm Smooth', defaultPitch: 0, provider: 'edge' },
  { id: 'en-GB-SoniaNeural', voiceName: 'en-GB-SoniaNeural', label: 'Sonia (UK)', accent: 'UK', gender: 'Female', category: 'female', style: 'British Clear', defaultPitch: 0, provider: 'edge' },
  { id: 'en-GB-LibbyNeural', voiceName: 'en-GB-LibbyNeural', label: 'Libby (UK)', accent: 'UK', gender: 'Female', category: 'female', style: 'British Bright', defaultPitch: 0, provider: 'edge' },
  { id: 'en-AU-NatashaNeural', voiceName: 'en-AU-NatashaNeural', label: 'Natasha (AU)', accent: 'AU', gender: 'Female', category: 'female', style: 'Australian Clear', defaultPitch: 0, provider: 'edge' },
  { id: 'en-CA-ClaraNeural', voiceName: 'en-CA-ClaraNeural', label: 'Clara (CA)', accent: 'CA', gender: 'Female', category: 'female', style: 'Canadian Friendly', defaultPitch: 0, provider: 'edge' },
  { id: 'en-IN-NeerjaExpressiveNeural', voiceName: 'en-IN-NeerjaExpressiveNeural', label: 'Neerja (IN)', accent: 'IN', gender: 'Female', category: 'female', style: 'Indian Expressive', defaultPitch: 0, provider: 'edge' },

  // Google Cloud TTS (API Key Required)
  { id: 'en-US-Studio-Q', voiceName: 'en-US-Studio-Q', label: 'Studio-Q (Google)', accent: 'US', gender: 'Male', category: 'google', style: 'Studio Narrator', defaultPitch: 0, provider: 'google' },
  { id: 'en-US-Studio-O', voiceName: 'en-US-Studio-O', label: 'Studio-O (Google)', accent: 'US', gender: 'Female', category: 'google', style: 'Studio Warm', defaultPitch: 0, provider: 'google' },
  { id: 'en-US-Neural2-J', voiceName: 'en-US-Neural2-J', label: 'Neural2-J (Google)', accent: 'US', gender: 'Male', category: 'google', style: 'Clear Neural', defaultPitch: 0, provider: 'google' },
  { id: 'en-US-Neural2-F', voiceName: 'en-US-Neural2-F', label: 'Neural2-F (Google)', accent: 'US', gender: 'Female', category: 'google', style: 'Bright Neural', defaultPitch: 0, provider: 'google' },
];

export function getRootDir() {
  return process.cwd();
}

export function getProjectsDir() {
  return path.join(getRootDir(), 'projects');
}

export function getAssetsDir() {
  return path.join(getRootDir(), 'assets');
}

export function getPopSfxPath() {
  return path.join(getAssetsDir(), 'sfx_pop.mp3');
}

export function appendStyleSuffix(rawPrompt) {
  const trimmed = String(rawPrompt || '').trim();
  const suffixCore = MASTER_STYLE_SUFFIX.replace(/^,\s*/, '').toLowerCase();
  if (trimmed.toLowerCase().includes(suffixCore)) {
    return trimmed;
  }
  const cleanBase = trimmed.replace(/[,\s]+$/, '');
  if (!cleanBase) {
    return MASTER_STYLE_SUFFIX.replace(/^,\s*/, '');
  }
  return `${cleanBase}${MASTER_STYLE_SUFFIX}`;
}

export function stripStyleSuffix(prompt) {
  const text = String(prompt || '').trim();
  const idx = text.toLowerCase().indexOf('2d minimalist hand-drawn thick black marker');
  if (idx === -1) return text;
  return text.slice(0, idx).replace(/[,\s]+$/, '').trim();
}
