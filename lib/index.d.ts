export type AnimationPresetId =
  | 'auto'
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_lr'
  | 'pan_rl'
  | 'float'
  | 'bounce_in'
  | 'ken_burns_up'
  | 'ken_burns_down'
  | 'pulse_beat'
  | 'micro_shake'
  | 'punch_in'
  | 'push_in'
  | 'zoom_in_fast'
  | 'zoom_out_fast'
  | 'step_zoom'
  | 'heartbeat'
  | 'camera_shake'
  | 'swing'
  | 'spin_in'
  | 'drift_up'
  | 'custom'
  | 'static';

export type MotionEasingId = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out';
export type FitModeId = 'fit' | 'fill' | 'blur';
export type FilterPresetId =
  | 'none'
  | 'vivid'
  | 'pop'
  | 'golden'
  | 'arctic'
  | 'cinematic'
  | 'matte'
  | 'dreamy'
  | 'vintage'
  | 'sepia'
  | 'bw'
  | 'noir';

export interface MotionKeyframe {
  /** zoom factor 1..4 */
  zoom: number;
  /** horizontal pan fraction 0 (left) .. 1 (right) */
  x: number;
  /** vertical pan fraction 0 (top) .. 1 (bottom) */
  y: number;
}

export interface SceneEditConfig {
  fit?: FitModeId;
  scale?: number;
  offset_x?: number;
  offset_y?: number;
  flip_h?: boolean;
  flip_v?: boolean;
  rotate?: 0 | 90 | 180 | 270;
  filter?: FilterPresetId;
  filter_intensity?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  warmth?: number;
  speed?: number;
  trim_start?: number;
  trim_end?: number | null;
  reverse?: boolean;
  motion_easing?: MotionEasingId | null;
  motion_intensity?: number | null;
  motion_custom?: { from: MotionKeyframe; to: MotionKeyframe } | null;
}

export type CaptionAnimationId =
  | 'inherit'
  | 'none'
  | 'pop'
  | 'bounce'
  | 'fade'
  | 'slide_up'
  | 'zoom'
  | 'reveal';

export interface CaptionClipStyle {
  /** spoken / primary fill color */
  highlight?: string;
  /** unspoken / base color */
  color?: string;
  /** font size multiplier */
  scale?: number;
  animation?: CaptionAnimationId;
  box?: boolean;
  boxColor?: string;
}

export type TransitionPresetId =
  | 'cut'
  | 'white_flash'
  | 'pop_zoom'
  | 'slideleft'
  | 'slideright'
  | 'slideup'
  | 'slidedown'
  | 'wipeleft'
  | 'wiperight'
  | 'fade'
  | 'fadewhite'
  | 'circleopen'
  | 'smoothleft'
  | 'zoomin';

export interface CaptionStyleConfig {
  preset: string;
  fontName: string;
  fontSize: number;
  primaryColor: string;
  secondaryColor: string;
  outlineColor: string;
  backColor: string;
  outlineWidth: number;
  shadowDepth: number;
  boxStyle: 'outline' | 'boxed';
  position: 'bottom' | 'lower_mid' | 'center' | 'top';
  marginV: number;
  customX?: number | null;
  customY?: number | null;
  maxWordsPerLine: number;
  textTransform: 'uppercase' | 'original' | 'lowercase';
  highlightMode: 'karaoke_fill' | 'word_pop' | 'plain';
  popAnimation: boolean;
}

export interface VideoSettingsConfig {
  resolution: '1080x1920' | '720x1280' | '1080x1350';
  fps: 30 | 60;
  backgroundColor: string;
  motionIntensity: number;
  transitionDuration: number;
  showProgressBar: boolean;
  progressBarColor: string;
  vignette: boolean;
  endPadSeconds: number;
  bgmVolume: number;
  sfxVolume: number;
  burnCaptions: boolean;
  bgmDucking?: boolean;
}

export type VideoAudioMode = 'narrator' | 'keep_video' | 'mix';

export interface SceneItem {
  scene_number: number;
  narration_segment: string;
  image_prompt: string;
  animation?: AnimationPresetId;
  transition?: TransitionPresetId;
  video_audio?: VideoAudioMode;
  video_audio_volume?: number;
  custom_audio?: boolean;
  edit?: SceneEditConfig;
}

export interface VoiceSettingsConfig {
  voice: string;
  speed: number;
  pitchHz: number;
  provider?: 'auto' | 'edge' | 'google';
}

export interface ProjectScript {
  title: string;
  default_animation?: AnimationPresetId;
  transition?: TransitionPresetId;
  caption_style?: CaptionStyleConfig;
  video_settings?: VideoSettingsConfig;
  voice_settings?: VoiceSettingsConfig;
  full_narration: string;
  scenes: SceneItem[];
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface CaptionClip {
  id: string;
  track: 0 | 1;
  text: string;
  start: number;
  end: number;
  customX?: number | null;
  customY?: number | null;
  words?: WordTiming[];
  style?: CaptionClipStyle;
}

export interface CustomAudioClip {
  id: string;
  filename: string;
  label: string;
  start: number;
  end: number;
  duration: number;
  volume: number;
  fadeIn?: number;
  fadeOut?: number;
  /** seconds into the source file where this clip starts (after a left trim / split) */
  offset?: number;
}

export interface AudioSceneManifest {
  scene_number: number;
  source?: 'tts' | 'video' | 'mix' | 'custom';
  audioFile: string | null;
  duration: number;
  startTime: number;
  endTime: number;
  words: WordTiming[];
}

export interface AudioManifest {
  provider: string;
  voice: string;
  speed: number;
  totalDuration: number;
  generatedAt: string;
  scenes: AudioSceneManifest[];
  caption_clips?: CaptionClip[];
  custom_audio_clips?: CustomAudioClip[];
}

export interface SceneImageStatus {
  scene_number: number;
  exists: boolean;
  filename: string | null;
  mediaType: 'image' | 'video' | null;
}

export interface ProjectSummary {
  name: string;
  title: string;
  sceneCount: number;
  readyImagesCount: number;
  images: SceneImageStatus[];
  hasAudio: boolean;
  hasBgm: boolean;
  audioProvider: string | null;
  audioVoice: string | null;
  audioSpeed: number | null;
  totalDuration: number;
  hasCaptions: boolean;
  hasOutput: boolean;
  outputSizeBytes: number;
  updatedAt: string | null;
}

export interface RenderResult {
  outputPath: string;
  duration: number;
  sizeBytes: number;
  sceneCount: number;
  captionsBurned: boolean;
}
