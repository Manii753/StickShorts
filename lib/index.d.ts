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
  | 'static';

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
}

export interface SceneItem {
  scene_number: number;
  narration_segment: string;
  image_prompt: string;
  animation?: AnimationPresetId;
  transition?: TransitionPresetId;
}

export interface ProjectScript {
  title: string;
  default_animation?: AnimationPresetId;
  transition?: TransitionPresetId;
  caption_style?: CaptionStyleConfig;
  video_settings?: VideoSettingsConfig;
  full_narration: string;
  scenes: SceneItem[];
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface AudioSceneManifest {
  scene_number: number;
  audioFile: string;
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
}

export interface SceneImageStatus {
  scene_number: number;
  exists: boolean;
  filename: string | null;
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
