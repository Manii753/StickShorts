import path from 'node:path';

export const MASTER_STYLE_SUFFIX =
  ', 2D minimalist hand-drawn thick black marker stick figure illustration on a pure clean white background, high contrast, crisp lines, simple expressive facial expressions, flat vector doodle style, no shading, 9:16 vertical aspect ratio';

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_FPS = 30;

export const VALID_IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
export const VALID_VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm', '.mkv', '.m4v'];

export const VIDEO_AUDIO_MODES = [
  { id: 'narrator', label: 'App Narrator (Mute Video)', description: 'Turns off video audio and plays app TTS narrator' },
  { id: 'keep_video', label: 'Keep Video Audio', description: 'Uses video clip audio and skips app narrator for this scene' },
  { id: 'mix', label: 'Mix Both (Video + Narrator)', description: 'Plays video audio underneath the app narrator' },
];

export const DEFAULT_TTS_SPEED = 1.1;
export const DEFAULT_EDGE_VOICE = 'en-US-AndrewNeural';
export const DEFAULT_GOOGLE_VOICE = 'en-US-Studio-Q';
export const DEFAULT_GOOGLE_LANGUAGE = 'en-US';

export const ANIMATION_PRESETS = [
  { id: 'auto', label: 'Auto Mix (Cycles Zoom & Pan)', shortLabel: 'Auto Mix', category: 'basic', description: 'Alternates zoom-in, zoom-out, and pans per scene' },
  { id: 'zoom_in', label: 'Gentle Zoom In', shortLabel: 'Zoom In', category: 'basic', description: 'Slow smooth zoom into subject' },
  { id: 'zoom_out', label: 'Gentle Zoom Out', shortLabel: 'Zoom Out', category: 'basic', description: 'Slow pull-back reveal' },
  { id: 'pan_lr', label: 'Pan Left -> Right', shortLabel: 'Pan L->R', category: 'basic', description: 'Horizontal camera glide left to right' },
  { id: 'pan_rl', label: 'Pan Right -> Left', shortLabel: 'Pan R->L', category: 'basic', description: 'Horizontal camera glide right to left' },
  { id: 'ken_burns_up', label: 'Tilt Up + Zoom', shortLabel: 'Tilt Up', category: 'basic', description: 'Vertical rise combined with push-in' },
  { id: 'ken_burns_down', label: 'Tilt Down + Zoom', shortLabel: 'Tilt Down', category: 'basic', description: 'Vertical drop combined with push-in' },
  { id: 'float', label: 'Breathing Float', shortLabel: 'Float', category: 'basic', description: 'Organic breathing zoom and vertical drift' },
  { id: 'punch_in', label: 'Punch Zoom In', shortLabel: 'Punch In', category: 'zoom', description: 'CapCut-style snap zoom on the first beat, then a slow drift' },
  { id: 'push_in', label: 'Cinematic Push', shortLabel: 'Push In', category: 'zoom', description: 'Strong push-in that decelerates smoothly' },
  { id: 'zoom_in_fast', label: 'Fast Zoom In', shortLabel: 'Fast In', category: 'zoom', description: 'Aggressive eased zoom for hooks and reveals' },
  { id: 'zoom_out_fast', label: 'Fast Zoom Out', shortLabel: 'Fast Out', category: 'zoom', description: 'Aggressive eased pull-back reveal' },
  { id: 'step_zoom', label: 'Step Zoom', shortLabel: 'Step', category: 'zoom', description: 'Zooms in one snappy step per beat' },
  { id: 'bounce_in', label: 'Pop-In Bounce', shortLabel: 'Pop Bounce', category: 'zoom', description: 'Snappy entrance overshoot followed by slow zoom' },
  { id: 'drift_up', label: 'Drift Up', shortLabel: 'Drift Up', category: 'zoom', description: 'Zoomed-in vertical glide, great for tall images' },
  { id: 'heartbeat', label: 'Heartbeat', shortLabel: 'Heartbeat', category: 'energy', description: 'Double-thump zoom pulse on a loop' },
  { id: 'pulse_beat', label: 'Rhythmic Pulse', shortLabel: 'Pulse', category: 'energy', description: 'Gentle repeating energy pulse' },
  { id: 'camera_shake', label: 'Camera Shake', shortLabel: 'Shake', category: 'energy', description: 'Handheld impact shake for dramatic moments' },
  { id: 'micro_shake', label: 'Sketch Wiggle', shortLabel: 'Wiggle', category: 'energy', description: 'Subtle hand-drawn jitter energy' },
  { id: 'swing', label: 'Swing', shortLabel: 'Swing', category: 'energy', description: 'Pendulum rotation with a slight zoom' },
  { id: 'spin_in', label: 'Spin Zoom In', shortLabel: 'Spin In', category: 'energy', description: 'Rotating zoom entrance that settles' },
  { id: 'custom', label: 'Custom Keyframes', shortLabel: 'Keyframes', category: 'custom', description: 'Set your own start & end framing' },
  { id: 'static', label: 'Static (No Motion)', shortLabel: 'Static', category: 'basic', description: 'Keep illustration completely still' },
];

export const ANIMATION_CATEGORIES = [
  { id: 'zoom', label: 'Zoom' },
  { id: 'basic', label: 'Camera' },
  { id: 'energy', label: 'Energy' },
  { id: 'custom', label: 'Custom' },
];

export const CAPTION_ANIMATIONS = [
  { id: 'inherit', label: 'Default', description: 'Use the global caption pop setting' },
  { id: 'none', label: 'None', description: 'Appears instantly' },
  { id: 'pop', label: 'Pop', description: 'Quick scale pop' },
  { id: 'bounce', label: 'Bounce', description: 'Springy overshoot' },
  { id: 'fade', label: 'Fade', description: 'Soft fade in & out' },
  { id: 'slide_up', label: 'Slide Up', description: 'Rises into place' },
  { id: 'zoom', label: 'Zoom', description: 'Grows from small' },
  { id: 'reveal', label: 'Word Reveal', description: 'Each word appears as it is spoken' },
];

export const TEXT_TEMPLATES = [
  {
    id: 'hook',
    label: 'Hook Title',
    description: 'Bold top hook for the first seconds',
    text: 'WAIT FOR THE END...',
    duration: 2.5,
    customX: 50,
    customY: 18,
    style: { highlight: '#FFE135', scale: 1.05, animation: 'bounce', box: false },
  },
  {
    id: 'did_you_know',
    label: 'Did You Know?',
    description: 'Curiosity badge in a pill box',
    text: 'DID YOU KNOW?',
    duration: 2,
    customX: 50,
    customY: 16,
    style: { highlight: '#FFFFFF', boxColor: '#E11D48', scale: 0.85, animation: 'pop', box: true },
  },
  {
    id: 'cta_follow',
    label: 'Follow CTA',
    description: 'End-card call to action',
    text: 'FOLLOW FOR PART 2',
    duration: 2.5,
    customX: 50,
    customY: 42,
    style: { highlight: '#22FF88', scale: 0.95, animation: 'slide_up', box: false },
  },
  {
    id: 'label',
    label: 'Chapter Label',
    description: 'Small label like “Step 1”',
    text: 'STEP 1',
    duration: 2,
    customX: 50,
    customY: 12,
    style: { highlight: '#111111', boxColor: '#FFE135', scale: 0.7, animation: 'fade', box: true },
  },
  {
    id: 'big_number',
    label: 'Big Number',
    description: 'Huge stat or countdown number',
    text: '#1',
    duration: 1.5,
    customX: 50,
    customY: 40,
    style: { highlight: '#FFE135', scale: 1.9, animation: 'zoom', box: false },
  },
  {
    id: 'reaction',
    label: 'Reaction',
    description: 'Short punchy reaction text',
    text: 'NO WAY!',
    duration: 1.5,
    customX: 50,
    customY: 30,
    style: { highlight: '#00F0FF', scale: 1.2, animation: 'pop', box: false },
  },
];

/**
 * Approximate platform UI overlays (percent of frame) for safe-zone guides.
 */
export const SAFE_ZONES = {
  shorts: {
    label: 'YouTube Shorts',
    zones: [
      { x: 0, y: 0, w: 100, h: 8, label: 'Top bar' },
      { x: 84, y: 44, w: 16, h: 40, label: 'Actions' },
      { x: 0, y: 81, w: 84, h: 19, label: 'Title & channel' },
    ],
  },
  tiktok: {
    label: 'TikTok',
    zones: [
      { x: 0, y: 0, w: 100, h: 10, label: 'Following / For You' },
      { x: 85, y: 38, w: 15, h: 47, label: 'Actions' },
      { x: 0, y: 80, w: 85, h: 20, label: 'Caption & sound' },
    ],
  },
  reels: {
    label: 'Instagram Reels',
    zones: [
      { x: 0, y: 0, w: 100, h: 9, label: 'Header' },
      { x: 86, y: 50, w: 14, h: 36, label: 'Actions' },
      { x: 0, y: 82, w: 86, h: 18, label: 'Caption' },
    ],
  },
};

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
  customX: null, // optional 0..100 % horizontal position for CapCut-style drag placement
  customY: null, // optional 0..100 % vertical position for CapCut-style drag placement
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
  bgmDucking: false,
};

export const VOICE_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'kids', label: 'Kids & Teens' },
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'world', label: 'Languages' },
  { id: 'google', label: 'Premium' },
];

/** Short audition lines per category. */
export const VOICE_SAMPLE_TEXT = {
  kids: "Hi! I'm going to tell you the coolest story ever. Ready?",
  male: 'Here is a tiny habit that quietly changes everything.',
  female: 'Here is a tiny habit that quietly changes everything.',
  google: 'Here is a tiny habit that quietly changes everything.',
  world: 'Hello! This voice can read your story in its own language.',
};

export const VOICE_CATALOG = [
  // Kids & youth (free Edge TTS; true child voices + pitch/formant-tuned character voices)
  { id: 'kid_girl_ana', voiceName: 'en-US-AnaNeural', label: 'Ana', accent: 'US', gender: 'Girl', age: 'Kid (8-10)', category: 'kids', style: 'Real child voice · cute & natural', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'kid_girl_maisie', voiceName: 'en-GB-MaisieNeural', label: 'Maisie', accent: 'UK', gender: 'Girl', age: 'Kid (8-10)', category: 'kids', style: 'Real child voice · playful British', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'kid_girl_lily', voiceName: 'en-US-AnaNeural', label: 'Lily', accent: 'US', gender: 'Girl', age: 'Little (5-7)', category: 'kids', style: 'Tiny little sister', defaultPitch: 14, formantFactor: 1.07, provider: 'edge' },
  { id: 'kid_girl_rosie', voiceName: 'en-GB-MaisieNeural', label: 'Rosie', accent: 'UK', gender: 'Girl', age: 'Little (5-7)', category: 'kids', style: 'Little British girl', defaultPitch: 12, formantFactor: 1.06, provider: 'edge' },
  { id: 'kid_boy_toby', voiceName: 'en-US-AnaNeural', label: 'Toby', accent: 'US', gender: 'Boy', age: 'Little (5-7)', category: 'kids', style: 'Little brother', defaultPitch: 2, formantFactor: 0.95, provider: 'edge' },
  { id: 'boy_12_leo', voiceName: 'en-US-AnaNeural', label: 'Leo', accent: 'US', gender: 'Boy', age: 'Kid (8-10)', category: 'kids', style: 'Natural young boy', defaultPitch: -12, formantFactor: 0.9, provider: 'edge' },
  { id: 'boy_12_oliver', voiceName: 'en-GB-MaisieNeural', label: 'Oliver', accent: 'UK', gender: 'Boy', age: 'Kid (8-10)', category: 'kids', style: 'British young boy', defaultPitch: -10, formantFactor: 0.91, provider: 'edge' },
  { id: 'boy_12_max', voiceName: 'en-US-AvaNeural', label: 'Max', accent: 'US', gender: 'Boy', age: 'Tween (11-13)', category: 'kids', style: 'Lively story kid', defaultPitch: -16, formantFactor: 0.89, provider: 'edge' },
  { id: 'boy_12_sam', voiceName: 'en-US-AndrewNeural', label: 'Sam', accent: 'US', gender: 'Boy', age: 'Tween (11-13)', category: 'kids', style: 'Bright young teen', defaultPitch: 12, formantFactor: 1.13, provider: 'edge' },
  { id: 'girl_12_chloe', voiceName: 'en-US-AnaNeural', label: 'Chloe', accent: 'US', gender: 'Girl', age: 'Tween (11-13)', category: 'kids', style: 'Expressive pre-teen girl', defaultPitch: -4, formantFactor: 0.96, provider: 'edge' },
  { id: 'girl_12_zoe', voiceName: 'en-GB-MaisieNeural', label: 'Zoe', accent: 'UK', gender: 'Girl', age: 'Tween (11-13)', category: 'kids', style: 'British pre-teen girl', defaultPitch: -4, formantFactor: 0.96, provider: 'edge' },
  { id: 'kid_girl_aria', voiceName: 'en-AU-NatashaNeural', label: 'Ruby', accent: 'AU', gender: 'Girl', age: 'Tween (11-13)', category: 'kids', style: 'Aussie kid', defaultPitch: 26, formantFactor: 1.12, provider: 'edge' },
  { id: 'kid_girl_priya', voiceName: 'en-IN-NeerjaNeural', label: 'Priya', accent: 'IN', gender: 'Girl', age: 'Tween (11-13)', category: 'kids', style: 'Indian English kid', defaultPitch: 24, formantFactor: 1.1, provider: 'edge' },
  { id: 'teen_boy_ethan', voiceName: 'en-US-BrianNeural', label: 'Ethan', accent: 'US', gender: 'Boy', age: 'Teen (14-16)', category: 'kids', style: 'Chill teenage boy', defaultPitch: 16, formantFactor: 1.09, provider: 'edge' },
  { id: 'kid_girl_ava', voiceName: 'en-US-EmmaNeural', label: 'Mia', accent: 'US', gender: 'Girl', age: 'Teen (14-16)', category: 'kids', style: 'Cheerful teen narrator', defaultPitch: 8, formantFactor: 1.06, provider: 'edge' },
  { id: 'teen_girl_ella', voiceName: 'en-US-JennyNeural', label: 'Ella', accent: 'US', gender: 'Girl', age: 'Teen (14-16)', category: 'kids', style: 'Friendly teenage girl', defaultPitch: 14, formantFactor: 1.07, provider: 'edge' },
  { id: 'kid_boy_milo', voiceName: 'en-US-RogerNeural', label: 'Milo', accent: 'US', gender: 'Boy', age: 'Cartoon', category: 'kids', style: 'Animated comedy kid', defaultPitch: 14, formantFactor: 1.16, provider: 'edge' },
  { id: 'kid_cartoon_pip', voiceName: 'en-US-AnaNeural', label: 'Pip', accent: 'US', gender: 'Character', age: 'Cartoon', category: 'kids', style: 'Squeaky chipmunk sidekick', defaultPitch: 40, formantFactor: 1.18, provider: 'edge' },
  { id: 'kid_cartoon_bolt', voiceName: 'en-US-GuyNeural', label: 'Bolt', accent: 'US', gender: 'Character', age: 'Cartoon', category: 'kids', style: 'Goofy cartoon hero', defaultPitch: 22, formantFactor: 1.14, provider: 'edge' },

  // Male Narrators (Free Edge TTS)
  { id: 'en-US-AndrewNeural', voiceName: 'en-US-AndrewNeural', label: 'Andrew (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Warm Storyteller', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-AndrewMultilingualNeural', voiceName: 'en-US-AndrewMultilingualNeural', label: 'Andrew HD (Multilingual)', accent: 'US', gender: 'Male', category: 'male', style: 'Ultra-Natural Storyteller', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-BrianNeural', voiceName: 'en-US-BrianNeural', label: 'Brian (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Calm Conversational', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-BrianMultilingualNeural', voiceName: 'en-US-BrianMultilingualNeural', label: 'Brian HD (Multilingual)', accent: 'US', gender: 'Male', category: 'male', style: 'Sincere & Casual', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-ChristopherNeural', voiceName: 'en-US-ChristopherNeural', label: 'Christopher (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Crisp Documentary', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-GuyNeural', voiceName: 'en-US-GuyNeural', label: 'Guy (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Passionate & Energetic', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-EricNeural', voiceName: 'en-US-EricNeural', label: 'Eric (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Clear & Punchy', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-RogerNeural', voiceName: 'en-US-RogerNeural', label: 'Roger (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Lively Host', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-SteffanNeural', voiceName: 'en-US-SteffanNeural', label: 'Steffan (US)', accent: 'US', gender: 'Male', category: 'male', style: 'Sharp Explainer', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-GB-RyanNeural', voiceName: 'en-GB-RyanNeural', label: 'Ryan (UK)', accent: 'UK', gender: 'Male', category: 'male', style: 'British Crisp', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-GB-ThomasNeural', voiceName: 'en-GB-ThomasNeural', label: 'Thomas (UK)', accent: 'UK', gender: 'Male', category: 'male', style: 'British Warm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-AU-WilliamMultilingualNeural', voiceName: 'en-AU-WilliamMultilingualNeural', label: 'William HD (AU)', accent: 'AU', gender: 'Male', category: 'male', style: 'Australian Friendly', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-IE-ConnorNeural', voiceName: 'en-IE-ConnorNeural', label: 'Connor (IE)', accent: 'IE', gender: 'Male', category: 'male', style: 'Irish Friendly', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-CA-LiamNeural', voiceName: 'en-CA-LiamNeural', label: 'Liam (CA)', accent: 'CA', gender: 'Male', category: 'male', style: 'Canadian Casual', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-NZ-MitchellNeural', voiceName: 'en-NZ-MitchellNeural', label: 'Mitchell (NZ)', accent: 'NZ', gender: 'Male', category: 'male', style: 'New Zealand Clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-SG-WayneNeural', voiceName: 'en-SG-WayneNeural', label: 'Wayne (SG)', accent: 'SG', gender: 'Male', category: 'male', style: 'Clean Neutral Male', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-HK-SamNeural', voiceName: 'en-HK-SamNeural', label: 'Sam (HK)', accent: 'HK', gender: 'Male', category: 'male', style: 'Balanced Narrator', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-ZA-LukeNeural', voiceName: 'en-ZA-LukeNeural', label: 'Luke (ZA)', accent: 'ZA', gender: 'Male', category: 'male', style: 'Deep Warm Male', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-IN-PrabhatNeural', voiceName: 'en-IN-PrabhatNeural', label: 'Prabhat (IN)', accent: 'IN', gender: 'Male', category: 'male', style: 'Indian Clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-PH-JamesNeural', voiceName: 'en-PH-JamesNeural', label: 'James (PH)', accent: 'PH', gender: 'Male', category: 'male', style: 'Friendly Filipino English', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-KE-ChilembaNeural', voiceName: 'en-KE-ChilembaNeural', label: 'Chilemba (KE)', accent: 'KE', gender: 'Male', category: 'male', style: 'Kenyan Warm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-NG-AbeoNeural', voiceName: 'en-NG-AbeoNeural', label: 'Abeo (NG)', accent: 'NG', gender: 'Male', category: 'male', style: 'Nigerian Bold', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-TZ-ElimuNeural', voiceName: 'en-TZ-ElimuNeural', label: 'Elimu (TZ)', accent: 'TZ', gender: 'Male', category: 'male', style: 'Tanzanian Calm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'deep_narrator_atlas', voiceName: 'en-US-ChristopherNeural', label: 'Atlas — Trailer Voice', accent: 'US', gender: 'Male', category: 'male', style: 'Deep movie-trailer narrator', defaultPitch: -14, formantFactor: 0.9, provider: 'edge' },

  // Female Narrators (Free Edge TTS)
  { id: 'en-US-AvaNeural', voiceName: 'en-US-AvaNeural', label: 'Ava (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Expressive & Caring', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-AvaMultilingualNeural', voiceName: 'en-US-AvaMultilingualNeural', label: 'Ava HD (Multilingual)', accent: 'US', gender: 'Female', category: 'female', style: 'Rich Expressive Host', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-EmmaNeural', voiceName: 'en-US-EmmaNeural', label: 'Emma (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Cheerful & Clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-EmmaMultilingualNeural', voiceName: 'en-US-EmmaMultilingualNeural', label: 'Emma HD (Multilingual)', accent: 'US', gender: 'Female', category: 'female', style: 'Conversational Bright', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-AriaNeural', voiceName: 'en-US-AriaNeural', label: 'Aria (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Positive & Confident', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-JennyNeural', voiceName: 'en-US-JennyNeural', label: 'Jenny (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Friendly Natural', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-US-MichelleNeural', voiceName: 'en-US-MichelleNeural', label: 'Michelle (US)', accent: 'US', gender: 'Female', category: 'female', style: 'Warm Smooth', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-GB-SoniaNeural', voiceName: 'en-GB-SoniaNeural', label: 'Sonia (UK)', accent: 'UK', gender: 'Female', category: 'female', style: 'British Clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-GB-LibbyNeural', voiceName: 'en-GB-LibbyNeural', label: 'Libby (UK)', accent: 'UK', gender: 'Female', category: 'female', style: 'British Bright', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-AU-NatashaNeural', voiceName: 'en-AU-NatashaNeural', label: 'Natasha (AU)', accent: 'AU', gender: 'Female', category: 'female', style: 'Australian Clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-CA-ClaraNeural', voiceName: 'en-CA-ClaraNeural', label: 'Clara (CA)', accent: 'CA', gender: 'Female', category: 'female', style: 'Canadian Friendly', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-IE-EmilyNeural', voiceName: 'en-IE-EmilyNeural', label: 'Emily (IE)', accent: 'IE', gender: 'Female', category: 'female', style: 'Irish Warm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-NZ-MollyNeural', voiceName: 'en-NZ-MollyNeural', label: 'Molly (NZ)', accent: 'NZ', gender: 'Female', category: 'female', style: 'New Zealand Friendly', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-SG-LunaNeural', voiceName: 'en-SG-LunaNeural', label: 'Luna (SG)', accent: 'SG', gender: 'Female', category: 'female', style: 'Crisp Bright Female', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-HK-YanNeural', voiceName: 'en-HK-YanNeural', label: 'Yan (HK)', accent: 'HK', gender: 'Female', category: 'female', style: 'Soft Narrative', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-ZA-LeahNeural', voiceName: 'en-ZA-LeahNeural', label: 'Leah (ZA)', accent: 'ZA', gender: 'Female', category: 'female', style: 'Rich Storyteller', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-IN-NeerjaExpressiveNeural', voiceName: 'en-IN-NeerjaExpressiveNeural', label: 'Neerja (IN)', accent: 'IN', gender: 'Female', category: 'female', style: 'Indian Expressive', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-IN-NeerjaNeural', voiceName: 'en-IN-NeerjaNeural', label: 'Neerja Calm (IN)', accent: 'IN', gender: 'Female', category: 'female', style: 'Indian Clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-PH-RosaNeural', voiceName: 'en-PH-RosaNeural', label: 'Rosa (PH)', accent: 'PH', gender: 'Female', category: 'female', style: 'Bright Filipino English', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-KE-AsiliaNeural', voiceName: 'en-KE-AsiliaNeural', label: 'Asilia (KE)', accent: 'KE', gender: 'Female', category: 'female', style: 'Kenyan Friendly', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-NG-EzinneNeural', voiceName: 'en-NG-EzinneNeural', label: 'Ezinne (NG)', accent: 'NG', gender: 'Female', category: 'female', style: 'Nigerian Warm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'en-TZ-ImaniNeural', voiceName: 'en-TZ-ImaniNeural', label: 'Imani (TZ)', accent: 'TZ', gender: 'Female', category: 'female', style: 'Tanzanian Soft', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },

  // World languages (free Edge TTS — write the narration in that language)
  { id: 'es-ES-AlvaroNeural', voiceName: 'es-ES-AlvaroNeural', label: 'Álvaro', accent: 'ES', lang: 'Spanish', gender: 'Male', category: 'world', style: 'Spain · clear narrator', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'es-ES-ElviraNeural', voiceName: 'es-ES-ElviraNeural', label: 'Elvira', accent: 'ES', lang: 'Spanish', gender: 'Female', category: 'world', style: 'Spain · warm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'es-MX-JorgeNeural', voiceName: 'es-MX-JorgeNeural', label: 'Jorge', accent: 'MX', lang: 'Spanish', gender: 'Male', category: 'world', style: 'Mexico · friendly', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'es-MX-DaliaNeural', voiceName: 'es-MX-DaliaNeural', label: 'Dalia', accent: 'MX', lang: 'Spanish', gender: 'Female', category: 'world', style: 'Mexico · bright', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'pt-BR-AntonioNeural', voiceName: 'pt-BR-AntonioNeural', label: 'Antônio', accent: 'BR', lang: 'Portuguese', gender: 'Male', category: 'world', style: 'Brazil · energetic', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'pt-BR-FranciscaNeural', voiceName: 'pt-BR-FranciscaNeural', label: 'Francisca', accent: 'BR', lang: 'Portuguese', gender: 'Female', category: 'world', style: 'Brazil · cheerful', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'fr-FR-HenriNeural', voiceName: 'fr-FR-HenriNeural', label: 'Henri', accent: 'FR', lang: 'French', gender: 'Male', category: 'world', style: 'France · smooth', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'fr-FR-DeniseNeural', voiceName: 'fr-FR-DeniseNeural', label: 'Denise', accent: 'FR', lang: 'French', gender: 'Female', category: 'world', style: 'France · clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'de-DE-ConradNeural', voiceName: 'de-DE-ConradNeural', label: 'Conrad', accent: 'DE', lang: 'German', gender: 'Male', category: 'world', style: 'Germany · confident', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'de-DE-KatjaNeural', voiceName: 'de-DE-KatjaNeural', label: 'Katja', accent: 'DE', lang: 'German', gender: 'Female', category: 'world', style: 'Germany · friendly', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'it-IT-DiegoNeural', voiceName: 'it-IT-DiegoNeural', label: 'Diego', accent: 'IT', lang: 'Italian', gender: 'Male', category: 'world', style: 'Italy · lively', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'it-IT-ElsaNeural', voiceName: 'it-IT-ElsaNeural', label: 'Elsa', accent: 'IT', lang: 'Italian', gender: 'Female', category: 'world', style: 'Italy · warm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'hi-IN-MadhurNeural', voiceName: 'hi-IN-MadhurNeural', label: 'Madhur', accent: 'IN', lang: 'Hindi', gender: 'Male', category: 'world', style: 'Hindi · storyteller', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'hi-IN-SwaraNeural', voiceName: 'hi-IN-SwaraNeural', label: 'Swara', accent: 'IN', lang: 'Hindi', gender: 'Female', category: 'world', style: 'Hindi · bright', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'ur-PK-AsadNeural', voiceName: 'ur-PK-AsadNeural', label: 'Asad', accent: 'PK', lang: 'Urdu', gender: 'Male', category: 'world', style: 'Urdu · warm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'ur-PK-UzmaNeural', voiceName: 'ur-PK-UzmaNeural', label: 'Uzma', accent: 'PK', lang: 'Urdu', gender: 'Female', category: 'world', style: 'Urdu · soft', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'ar-SA-HamedNeural', voiceName: 'ar-SA-HamedNeural', label: 'Hamed', accent: 'SA', lang: 'Arabic', gender: 'Male', category: 'world', style: 'Arabic · deep', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'ar-SA-ZariyahNeural', voiceName: 'ar-SA-ZariyahNeural', label: 'Zariyah', accent: 'SA', lang: 'Arabic', gender: 'Female', category: 'world', style: 'Arabic · clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'id-ID-ArdiNeural', voiceName: 'id-ID-ArdiNeural', label: 'Ardi', accent: 'ID', lang: 'Indonesian', gender: 'Male', category: 'world', style: 'Indonesia · casual', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'id-ID-GadisNeural', voiceName: 'id-ID-GadisNeural', label: 'Gadis', accent: 'ID', lang: 'Indonesian', gender: 'Female', category: 'world', style: 'Indonesia · sweet', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'tr-TR-AhmetNeural', voiceName: 'tr-TR-AhmetNeural', label: 'Ahmet', accent: 'TR', lang: 'Turkish', gender: 'Male', category: 'world', style: 'Turkey · clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'tr-TR-EmelNeural', voiceName: 'tr-TR-EmelNeural', label: 'Emel', accent: 'TR', lang: 'Turkish', gender: 'Female', category: 'world', style: 'Turkey · warm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'ja-JP-KeitaNeural', voiceName: 'ja-JP-KeitaNeural', label: 'Keita', accent: 'JP', lang: 'Japanese', gender: 'Male', category: 'world', style: 'Japan · calm', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'ja-JP-NanamiNeural', voiceName: 'ja-JP-NanamiNeural', label: 'Nanami', accent: 'JP', lang: 'Japanese', gender: 'Female', category: 'world', style: 'Japan · bright', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'ko-KR-InJoonNeural', voiceName: 'ko-KR-InJoonNeural', label: 'InJoon', accent: 'KR', lang: 'Korean', gender: 'Male', category: 'world', style: 'Korea · friendly', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },
  { id: 'ko-KR-SunHiNeural', voiceName: 'ko-KR-SunHiNeural', label: 'SunHi', accent: 'KR', lang: 'Korean', gender: 'Female', category: 'world', style: 'Korea · clear', defaultPitch: 0, formantFactor: 1.0, provider: 'edge' },

  // Google Cloud TTS (API Key Required)
  { id: 'en-US-Studio-Q', voiceName: 'en-US-Studio-Q', label: 'Studio-Q (Google)', accent: 'US', gender: 'Male', category: 'google', style: 'Studio Narrator', defaultPitch: 0, formantFactor: 1.0, provider: 'google' },
  { id: 'en-US-Studio-O', voiceName: 'en-US-Studio-O', label: 'Studio-O (Google)', accent: 'US', gender: 'Female', category: 'google', style: 'Studio Warm', defaultPitch: 0, formantFactor: 1.0, provider: 'google' },
  { id: 'en-US-Neural2-J', voiceName: 'en-US-Neural2-J', label: 'Neural2-J (Google)', accent: 'US', gender: 'Male', category: 'google', style: 'Clear Neural', defaultPitch: 0, formantFactor: 1.0, provider: 'google' },
  { id: 'en-US-Neural2-F', voiceName: 'en-US-Neural2-F', label: 'Neural2-F (Google)', accent: 'US', gender: 'Female', category: 'google', style: 'Bright Neural', defaultPitch: 0, formantFactor: 1.0, provider: 'google' },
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
