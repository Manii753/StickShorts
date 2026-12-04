'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  CopyPlus,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Mic,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Type,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import StudioEditor from '@/components/studio/StudioEditor';
import CaptionStudioTab from '@/components/CaptionStudioTab';
import HowToGuideModal from '@/components/HowToGuideModal';
import NewProjectModal from '@/components/NewProjectModal';
import RenderStudioTab from '@/components/RenderStudioTab';
import SettingsModal from '@/components/SettingsModal';
import {
  ANIMATION_PRESETS,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_VIDEO_SETTINGS,
  TRANSITION_PRESETS,
  VIDEO_AUDIO_MODES,
  VOICE_CATALOG,
} from '@/../lib/constants.mjs';
import { stripExpressionCues } from '@/../lib/expressions.mjs';
import VoicesTab, { type VoiceSettingsState } from '@/components/VoicesTab';
import ExpressionEditor from '@/components/voice/ExpressionEditor';
import type {
  AnimationPresetId,
  AudioManifest,
  CaptionClip,
  CaptionStyleConfig,
  CustomAudioClip,
  ProjectScript,
  ProjectSummary,
  SceneItem,
  TransitionPresetId,
  VideoAudioMode,
  VideoSettingsConfig,
} from '@/../lib/index';

const MASTER_SUFFIX =
  ', 2D minimalist hand-drawn thick black marker stick figure illustration on a pure clean white background, high contrast, crisp lines, simple expressive facial expressions, flat vector doodle style, no shading, 9:16 vertical aspect ratio';

type TabKey = 'storyboard' | 'audio' | 'captions' | 'studio' | 'render' | 'prompts';

interface ProjectDetailResponse {
  summary: ProjectSummary;
  script: ProjectScript;
  promptsTxt: string;
  audioManifest: AudioManifest | null;
  captionsAss: string;
  captionsSrt: string;
}

function stripSuffix(prompt: string): string {
  const idx = prompt.toLowerCase().indexOf('2d minimalist hand-drawn thick black marker');
  if (idx === -1) return prompt;
  return prompt.slice(0, idx).replace(/[,\s]+$/, '').trim();
}

function withSuffix(subject: string): string {
  const clean = subject.trim().replace(/[,\s]+$/, '');
  if (!clean) return MASTER_SUFFIX.replace(/^,\s*/, '');
  if (clean.toLowerCase().includes('2d minimalist hand-drawn thick black marker')) return clean;
  return `${clean}${MASTER_SUFFIX}`;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function resolvePreviewAnimClass(
  sceneAnim: AnimationPresetId | undefined,
  defaultAnim: AnimationPresetId,
  index: number
): string {
  const chosen = sceneAnim && sceneAnim !== 'auto' ? sceneAnim : defaultAnim;
  if (chosen === 'auto') {
    const cycle = ['zoom_in', 'zoom_out', 'pan_lr', 'pan_rl'];
    return `anim-preview-${cycle[index % cycle.length]}`;
  }
  return `anim-preview-${chosen}`;
}

export default function StickShortsStudioPage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [editableScript, setEditableScript] = useState<ProjectScript | null>(null);
  const [dirty, setDirty] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>('storyboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [projectQuery, setProjectQuery] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [hasGoogleKey, setHasGoogleKey] = useState(false);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [savingScript, setSavingScript] = useState(false);
  const [generatingAudio, setGeneratingAudio] = useState(false);
  const [rebuildingCaptions, setRebuildingCaptions] = useState(false);
  const [previewingLineScene, setPreviewingLineScene] = useState<number | null>(null);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [generatingPlaceholders, setGeneratingPlaceholders] = useState(false);
  const [uploadingScene, setUploadingScene] = useState<number | null>(null);
  const [uploadingAudioScene, setUploadingAudioScene] = useState<number | null>(null);
  const [uploadingBulk, setUploadingBulk] = useState(false);
  const [animatingScenePreview, setAnimatingScenePreview] = useState<number | null>(null);

  const [ttsProvider, setTtsProvider] = useState<'auto' | 'edge' | 'google'>('auto');
  const [ttsVoice, setTtsVoice] = useState<string>('en-US-AndrewNeural');
  const [ttsSpeed, setTtsSpeed] = useState<number>(1.1);
  const [ttsPitchHz, setTtsPitchHz] = useState<number>(0);
  const [generateCaptions, setGenerateCaptions] = useState(true);

  const [logs, setLogs] = useState<string[]>([]);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mediaBust, setMediaBust] = useState<number>(Date.now());

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const updateVoiceSettings = (patch: Partial<VoiceSettingsState>) => {
    if (patch.provider !== undefined) setTtsProvider(patch.provider);
    if (patch.voice !== undefined) setTtsVoice(patch.voice);
    if (patch.speed !== undefined) setTtsSpeed(patch.speed);
    if (patch.pitchHz !== undefined) setTtsPitchHz(patch.pitchHz);
    setEditableScript((prev) => {
      if (!prev) return prev;
      const base = prev.voice_settings || { voice: ttsVoice, speed: ttsSpeed, pitchHz: ttsPitchHz, provider: ttsProvider };
      return { ...prev, voice_settings: { ...base, ...patch } };
    });
    setDirty(true);
  };

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((curr) => (curr?.text === text ? null : curr)), 4500);
  }, []);

  const refreshEnvStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      const data = await res.json();
      if (data.status) {
        setHasGoogleKey(
          Boolean(data.status.hasGoogleTtsKey || data.status.hasGoogleCredentials)
        );
      }
    } catch {
      // ignore
    }
  }, []);

  const loadProjects = useCallback(
    async (selectAfter?: string) => {
      setLoadingList(true);
      try {
        const res = await fetch('/api/projects', { cache: 'no-store' });
        const data = await res.json();
        const list: ProjectSummary[] = data.projects || [];
        setProjects(list);
        setSelectedName((prev) => {
          if (selectAfter && list.some((p) => p.name === selectAfter)) return selectAfter;
          if (prev && list.some((p) => p.name === prev)) return prev;
          return list[0]?.name || null;
        });
      } catch {
        showToast('err', 'Failed to load projects list');
      } finally {
        setLoadingList(false);
      }
    },
    [showToast]
  );

  const loadProjectDetail = useCallback(
    async (name: string) => {
      setLoadingDetail(true);
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(name)}`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Could not load project');
        const data: ProjectDetailResponse = await res.json();
        setDetail(data);
        setEditableScript(data.script);
        const vs = data.script.voice_settings;
        if (vs) {
          if (vs.voice) setTtsVoice(vs.voice);
          if (Number.isFinite(vs.speed)) setTtsSpeed(vs.speed);
          if (Number.isFinite(vs.pitchHz)) setTtsPitchHz(vs.pitchHz);
          if (vs.provider) setTtsProvider(vs.provider);
        }
        setDirty(false);
        setMediaBust(Date.now());
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Failed to load project');
      } finally {
        setLoadingDetail(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadProjects();
    refreshEnvStatus();
  }, [loadProjects, refreshEnvStatus]);

  useEffect(() => {
    if (selectedName) {
      loadProjectDetail(selectedName);
    } else {
      setDetail(null);
      setEditableScript(null);
    }
  }, [selectedName, loadProjectDetail]);

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleSceneChange = (
    idx: number,
    field:
      | 'narration_segment'
      | 'image_prompt'
      | 'animation'
      | 'transition'
      | 'video_audio'
      | 'video_audio_volume',
    value: string | number
  ) => {
    if (!editableScript) return;
    const nextScenes = editableScript.scenes.map((s, i) => {
      if (i !== idx) return s;
      if (field === 'animation') {
        return { ...s, animation: value as AnimationPresetId };
      }
      if (field === 'transition') {
        return {
          ...s,
          transition: value === 'inherit' ? undefined : (value as TransitionPresetId),
        };
      }
      if (field === 'video_audio') {
        const mode = value as VideoAudioMode;
        return {
          ...s,
          video_audio: mode,
          video_audio_volume:
            mode === 'mix' ? s.video_audio_volume ?? 0.35 : mode === 'keep_video' ? 1.0 : s.video_audio_volume,
        };
      }
      if (field === 'video_audio_volume') {
        return { ...s, video_audio_volume: Number(value) };
      }
      return {
        ...s,
        [field]: field === 'image_prompt' ? withSuffix(String(value)) : String(value),
      };
    });
    setEditableScript({
      ...editableScript,
      full_narration: nextScenes.map((s) => s.narration_segment).join(' '),
      scenes: nextScenes,
    });
    setDirty(true);
  };

  const handleMoveScene = (idx: number, dir: -1 | 1) => {
    if (!editableScript) return;
    const target = idx + dir;
    if (target < 0 || target >= editableScript.scenes.length) return;
    const copy = [...editableScript.scenes];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    const renumbered = copy.map((s, i) => ({ ...s, scene_number: i + 1 }));
    setEditableScript({
      ...editableScript,
      full_narration: renumbered.map((s) => s.narration_segment).join(' '),
      scenes: renumbered,
    });
    setDirty(true);
  };

  const handleDuplicateScene = (idx: number) => {
    if (!editableScript) return;
    const copy = [...editableScript.scenes];
    const src = copy[idx];
    copy.splice(idx + 1, 0, { ...src });
    const renumbered = copy.map((s, i) => ({ ...s, scene_number: i + 1 }));
    setEditableScript({
      ...editableScript,
      full_narration: renumbered.map((s) => s.narration_segment).join(' '),
      scenes: renumbered,
    });
    setDirty(true);
  };

  const handleAddScene = () => {
    if (!editableScript) return;
    const nextNum = editableScript.scenes.length + 1;
    const nextScenes: SceneItem[] = [
      ...editableScript.scenes,
      {
        scene_number: nextNum,
        narration_segment: '',
        image_prompt: withSuffix('A stick figure illustrating the next point clearly'),
      },
    ];
    setEditableScript({ ...editableScript, scenes: nextScenes });
    setDirty(true);
  };

  const handleRemoveScene = (idx: number) => {
    if (!editableScript || editableScript.scenes.length <= 1) return;
    const nextScenes = editableScript.scenes
      .filter((_, i) => i !== idx)
      .map((s, i) => ({ ...s, scene_number: i + 1 }));
    setEditableScript({
      ...editableScript,
      full_narration: nextScenes.map((s) => s.narration_segment).join(' '),
      scenes: nextScenes,
    });
    setDirty(true);
  };

  const persistScriptIfNeeded = async () => {
    if (!selectedName || !editableScript) return;
    const res = await fetch(`/api/projects/${encodeURIComponent(selectedName)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editableScript),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save');
    setEditableScript(data.script);
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            summary: data.summary,
            script: data.script,
            promptsTxt: data.promptsTxt,
          }
        : prev
    );
    setDirty(false);
    await loadProjects(selectedName);
  };

  const handleSaveScript = async () => {
    setSavingScript(true);
    try {
      await persistScriptIfNeeded();
      showToast('ok', 'Saved script, motion settings, and prompts.txt');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingScript(false);
    }
  };

  const handleImageUpload = async (sceneNumber: number, file: File) => {
    if (!selectedName) return;
    setUploadingScene(sceneNumber);
    try {
      const fd = new FormData();
      fd.append('scene_number', String(sceneNumber));
      fd.append('file', file);
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/images`,
        { method: 'POST', body: fd }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setMediaBust(Date.now());
      await loadProjectDetail(selectedName);
      await loadProjects(selectedName);
      showToast('ok', `Uploaded ${data.filename}`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingScene(null);
    }
  };

  /** Media swap from inside the editor: keeps the editor mounted and unsaved edits intact. */
  const handleStudioReplaceMedia = async (sceneNumber: number, file: File) => {
    if (!selectedName) return;
    setUploadingScene(sceneNumber);
    try {
      if (dirty) await persistScriptIfNeeded();
      const fd = new FormData();
      fd.append('scene_number', String(sceneNumber));
      fd.append('file', file);
      const res = await fetch(`/api/projects/${encodeURIComponent(selectedName)}/images`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      const detailRes = await fetch(`/api/projects/${encodeURIComponent(selectedName)}`, { cache: 'no-store' });
      if (detailRes.ok) {
        const fresh: ProjectDetailResponse = await detailRes.json();
        setDetail((prev) => (prev ? { ...prev, summary: fresh.summary } : fresh));
      }
      setMediaBust(Date.now());
      showToast('ok', `Replaced Scene ${sceneNumber} media`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingScene(null);
    }
  };

  const handleGeneratePlaceholders = async (overwrite = false) => {
    if (!selectedName) return;
    setGeneratingPlaceholders(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/placeholders`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ overwrite }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate stick-figures');
      setMediaBust(Date.now());
      await loadProjectDetail(selectedName);
      await loadProjects(selectedName);
      showToast(
        'ok',
        data.generated.length > 0
          ? `Generated ${data.generated.length} clean stick-figure PNGs (no captions baked in)`
          : 'All scene images already exist (use Regenerate Clean PNGs to replace)'
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGeneratingPlaceholders(false);
    }
  };

  const handlePreviewVoice = async (text: string, sceneNumber: number) => {
    setPreviewingLineScene(sceneNumber);
    try {
      const selectedVoiceMeta = VOICE_CATALOG.find((v) => v.id === ttsVoice);
      const res = await fetch('/api/voices/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedVoiceMeta?.provider || 'edge',
          voice: ttsVoice,
          speed: ttsSpeed,
          pitchHz: ttsPitchHz,
          text,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Preview failed');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (audioPlayerRef.current) {
        audioPlayerRef.current.src = url;
        await audioPlayerRef.current.play();
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Voice preview failed');
    } finally {
      setPreviewingLineScene(null);
    }
  };

  const handleGenerateAudio = async () => {
    if (!selectedName) return;
    setGeneratingAudio(true);
    setLogs(['Starting voiceover synthesis...']);
    try {
      if (dirty) await persistScriptIfNeeded();
      const selectedVoiceMeta = VOICE_CATALOG.find((v) => v.id === ttsVoice);
      const effectiveProvider =
        ttsProvider === 'auto'
          ? selectedVoiceMeta?.provider === 'google' && hasGoogleKey
            ? 'google'
            : 'edge'
          : ttsProvider;

      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/audio`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: effectiveProvider,
            voice: ttsVoice,
            speed: ttsSpeed,
            pitchHz: ttsPitchHz,
            generateCaptions,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audio generation failed');
      setLogs(data.logs || []);
      setMediaBust(Date.now());
      await loadProjectDetail(selectedName);
      await loadProjects(selectedName);
      showToast(
        'ok',
        `Voiceover ready (${data.manifest.totalDuration.toFixed(1)}s)`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Audio failed';
      setLogs((l) => [...l, `ERROR: ${msg}`]);
      showToast('err', msg);
    } finally {
      setGeneratingAudio(false);
    }
  };

  const handleBulkImageUpload = async (fileList: FileList) => {
    if (!selectedName || fileList.length === 0) return;
    setUploadingBulk(true);
    try {
      const fd = new FormData();
      Array.from(fileList).forEach((f) => fd.append('files', f));
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/images`,
        { method: 'POST', body: fd }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk upload failed');
      setMediaBust(Date.now());
      await loadProjectDetail(selectedName);
      await loadProjects(selectedName);
      showToast('ok', `Uploaded ${data.uploaded?.length || 0} scene images`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Bulk upload failed');
    } finally {
      setUploadingBulk(false);
    }
  };

  const handleRebuildCaptions = async (customOpts?: {
    captionStyle?: CaptionStyleConfig;
    captionClips?: CaptionClip[];
    customAudioClips?: CustomAudioClip[];
  }): Promise<AudioManifest | null> => {
    if (!selectedName || !editableScript) return null;
    setRebuildingCaptions(true);
    try {
      // Scene edits (trim / speed / motion) must be on disk before captions are re-timed.
      if (dirty) await persistScriptIfNeeded();
      const style = customOpts?.captionStyle || {
        ...(DEFAULT_CAPTION_STYLE as CaptionStyleConfig),
        ...(editableScript.caption_style || {}),
      };
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/captions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            caption_style: style,
            retime: true,
            ...(customOpts?.captionClips ? { captionClips: customOpts.captionClips } : {}),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Caption rebuild failed');

      let latestManifest = data.audioManifest;
      if (customOpts?.customAudioClips) {
        const audioRes = await fetch(
          `/api/projects/${encodeURIComponent(selectedName)}/custom-audio`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ custom_audio_clips: customOpts.customAudioClips }),
          }
        );
        const audioData = await audioRes.json();
        if (!audioRes.ok) throw new Error(audioData.error || 'Failed to save custom audio clips');
        latestManifest = audioData.audioManifest || latestManifest;
      }

      setDetail((prev) =>
        prev
          ? {
              ...prev,
              captionsAss: data.captionsAss,
              captionsSrt: data.captionsSrt,
              audioManifest: latestManifest || prev.audioManifest,
            }
          : prev
      );
      setDirty(false);
      showToast('ok', 'Saved edits, captions & audio — export is up to date');
      return (latestManifest as AudioManifest) || null;
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Caption rebuild failed');
      return null;
    } finally {
      setRebuildingCaptions(false);
    }
  };

  const handleUploadSceneAudio = async (sceneNumber: number, file: File) => {
    if (!selectedName) return;
    setUploadingAudioScene(sceneNumber);
    try {
      if (dirty) await persistScriptIfNeeded();
      const fd = new FormData();
      fd.append('scene_number', String(sceneNumber));
      fd.append('file', file);
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/scene-audio`,
        { method: 'POST', body: fd }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Scene audio upload failed');
      setMediaBust(Date.now());
      await loadProjectDetail(selectedName);
      await loadProjects(selectedName);
      showToast(
        'ok',
        `Saved custom audio for Scene ${sceneNumber} (${Number(data.duration).toFixed(2)}s)`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Scene audio upload failed');
    } finally {
      setUploadingAudioScene(null);
    }
  };

  const handleClearCustomSceneAudio = async (sceneNumber: number) => {
    if (!selectedName) return;
    setUploadingAudioScene(sceneNumber);
    try {
      if (dirty) await persistScriptIfNeeded();
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/scene-audio?scene_number=${sceneNumber}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revert scene audio');
      await loadProjectDetail(selectedName);
      showToast('ok', `Scene ${sceneNumber} reverted to AI narrator (regenerate voiceover to update MP3)`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Revert failed');
    } finally {
      setUploadingAudioScene(null);
    }
  };

  const handleUploadCustomTrackAudio = async (
    file: File,
    startSec = 0
  ): Promise<CustomAudioClip | null> => {
    if (!selectedName) return null;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('start', String(startSec));
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/custom-audio`,
        { method: 'POST', body: fd }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Custom audio upload failed');
      setMediaBust(Date.now());
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              audioManifest: data.audioManifest || prev.audioManifest,
            }
          : prev
      );
      showToast('ok', `Added "${data.clip.label}" to My Audio (A2) track`);
      return data.clip as CustomAudioClip;
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Custom audio upload failed');
      return null;
    }
  };

  const handleRenderVideo = async () => {
    if (!selectedName) return;
    setRenderingVideo(true);
    setActiveTab('render');
    setLogs(['Launching FFmpeg render pipeline...']);
    try {
      if (dirty) await persistScriptIfNeeded();
      const vs: VideoSettingsConfig = {
        ...(DEFAULT_VIDEO_SETTINGS as VideoSettingsConfig),
        ...(editableScript?.video_settings || {}),
      };
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedName)}/render`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            burnCaptions: vs.burnCaptions,
            sfxVolume: vs.sfxVolume,
            bgmVolume: vs.bgmVolume,
            defaultAnimation: editableScript?.default_animation || 'auto',
            transition: editableScript?.transition || 'cut',
            videoSettings: vs,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Render failed');
      setLogs(data.logs || []);
      setMediaBust(Date.now());
      await loadProjectDetail(selectedName);
      await loadProjects(selectedName);
      showToast('ok', `Rendered final_short.mp4 (${data.result.duration.toFixed(1)}s)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Render failed';
      setLogs((l) => [...l, `ERROR: ${msg}`]);
      showToast('err', msg);
    } finally {
      setRenderingVideo(false);
    }
  };

  const handleDeleteProject = async (name: string) => {
    if (!window.confirm(`Delete project "${name}" and all its files?`)) return;
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed');
      showToast('ok', `Deleted ${name}`);
      await loadProjects();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const playSceneAudio = (sceneNumber: number) => {
    if (!selectedName || !audioPlayerRef.current) return;
    audioPlayerRef.current.src = `/api/projects/${encodeURIComponent(
      selectedName
    )}/files/audio/scene_${sceneNumber}.mp3?t=${mediaBust}`;
    audioPlayerRef.current.play().catch(() => {});
  };

  const summary = detail?.summary;
  const defaultAnim: AnimationPresetId = editableScript?.default_animation || 'auto';
  const selectedTransition: TransitionPresetId = editableScript?.transition || 'cut';
  const captionStyle: CaptionStyleConfig = {
    ...(DEFAULT_CAPTION_STYLE as CaptionStyleConfig),
    ...(editableScript?.caption_style || {}),
  };
  const videoSettings: VideoSettingsConfig = {
    ...(DEFAULT_VIDEO_SETTINGS as VideoSettingsConfig),
    ...(editableScript?.video_settings || {}),
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (dirty && selectedName && editableScript) {
          e.preventDefault();
          handleSaveScript();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const imagesReady =
    Boolean(summary) &&
    summary!.sceneCount > 0 &&
    summary!.readyImagesCount === summary!.sceneCount;

  const filteredProjects = projects.filter((p) => {
    const q = projectQuery.trim().toLowerCase();
    return !q || p.title.toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
  });

  const pipelineSteps = summary
    ? [
        { key: 'storyboard' as TabKey, n: 1, label: 'Scenes', hint: `${summary.readyImagesCount}/${summary.sceneCount} visuals`, done: imagesReady, icon: ImageIcon },
        { key: 'audio' as TabKey, n: 2, label: 'Voice', hint: summary.hasAudio ? `${summary.totalDuration.toFixed(1)}s voiceover` : 'Pick a narrator', done: summary.hasAudio, icon: Mic },
        { key: 'captions' as TabKey, n: 3, label: 'Captions', hint: summary.hasCaptions ? 'Styled & timed' : 'Style subtitles', done: summary.hasCaptions, icon: Type },
        { key: 'studio' as TabKey, n: 4, label: 'Edit', hint: 'Timeline, zooms, effects', done: summary.hasAudio && imagesReady, icon: Clapperboard },
        { key: 'render' as TabKey, n: 5, label: 'Export', hint: summary.hasOutput ? formatBytes(summary.outputSizeBytes) + ' MP4' : 'Render 9:16 MP4', done: summary.hasOutput, icon: Film },
      ]
    : [];

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-[#f4f5f9] text-slate-900">
      <audio ref={audioPlayerRef} className="hidden" />

      {/* Sidebar */}
      <aside
        className={`w-full shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-white flex flex-col lg:h-screen lg:overflow-hidden transition-[width] duration-200 ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[280px]'
        }`}
      >
        <div className={`flex items-center px-4 pt-4 pb-3 ${sidebarCollapsed ? 'flex-col gap-3' : 'justify-between'}`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 text-[15px] font-black text-amber-300 shadow-sm ring-1 ring-black/5">
              S
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-400" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-bold leading-tight tracking-tight text-slate-900">StickShorts</h1>
                <p className="truncate text-[11px] font-medium text-slate-400">Shorts studio · 9:16</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <div className="px-4">
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            title="New StickShort"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-[13px] font-semibold text-white shadow-sm shadow-slate-900/20 hover:bg-slate-800 transition cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0 text-amber-300" />
            {!sidebarCollapsed && <span>New Short</span>}
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="px-4 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Projects · {projects.length}</span>
              <button
                type="button"
                onClick={() => loadProjects()}
                title="Refresh projects"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>
            {projects.length > 4 && (
              <label className="relative mb-2 block">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={projectQuery}
                  onChange={(e) => setProjectQuery(e.target.value)}
                  placeholder="Find a project"
                  className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 text-xs focus:border-slate-400 focus:bg-white focus:outline-none"
                />
              </label>
            )}
          </div>
        )}

        <nav className={`flex-1 min-h-0 overflow-y-auto pb-3 ${sidebarCollapsed ? 'mt-4 space-y-2 px-3' : 'space-y-1 px-2.5'}`}>
          {filteredProjects.map((p) => {
            const active = p.name === selectedName;
            const thumb = p.images.find((im) => im.exists && im.mediaType === 'image' && im.filename);
            const stages = [
              p.readyImagesCount === p.sceneCount && p.sceneCount > 0,
              p.hasAudio,
              p.hasCaptions,
              p.hasOutput,
            ];
            const doneCount = stages.filter(Boolean).length;
            const thumbEl = (
              <span className="relative flex h-12 w-[27px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/projects/${encodeURIComponent(p.name)}/files/images/${thumb.filename}?t=${mediaBust}`}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <Film className="h-3.5 w-3.5 text-slate-300" />
                )}
              </span>
            );

            if (sidebarCollapsed) {
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => setSelectedName(p.name)}
                  title={p.title}
                  className={`flex w-full justify-center rounded-xl p-1.5 transition cursor-pointer ${
                    active ? 'bg-amber-100 ring-2 ring-slate-900' : 'hover:bg-slate-100'
                  }`}
                >
                  {thumbEl}
                </button>
              );
            }

            return (
              <div
                key={p.name}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedName(p.name)}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedName(p.name)}
                className={`group relative flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                  active ? 'bg-slate-900 text-white shadow-sm' : 'hover:bg-slate-100/80'
                }`}
              >
                {thumbEl}
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[13px] font-semibold ${active ? 'text-white' : 'text-slate-800'}`}>{p.title}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="flex gap-0.5" aria-label={`${doneCount} of 4 steps done`}>
                      {stages.map((ok, i) => (
                        <span
                          key={i}
                          className={`h-1 w-4 rounded-full ${ok ? (active ? 'bg-amber-300' : 'bg-emerald-500') : active ? 'bg-white/20' : 'bg-slate-200'}`}
                        />
                      ))}
                    </div>
                    <span className={`truncate text-[10.5px] ${active ? 'text-white/60' : 'text-slate-400'}`}>
                      {p.hasOutput ? 'Exported' : p.hasAudio ? `${p.totalDuration.toFixed(0)}s · voiced` : `${p.sceneCount} scenes`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteProject(p.name);
                  }}
                  title="Delete project"
                  aria-label={`Delete ${p.title}`}
                  className={`rounded-md p-1 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer ${
                    active ? 'text-white/50 hover:bg-white/10 hover:text-red-300' : 'text-slate-400 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}

          {!loadingList && projects.length === 0 && !sidebarCollapsed && (
            <div className="mx-1.5 rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
              No projects yet. Create your first Short to begin.
            </div>
          )}
          {projects.length > 0 && filteredProjects.length === 0 && !sidebarCollapsed && (
            <p className="px-2 py-3 text-center text-xs text-slate-400">No match for “{projectQuery}”.</p>
          )}
        </nav>

        <div className={`shrink-0 space-y-1 border-t border-slate-100 py-3 ${sidebarCollapsed ? 'px-3' : 'px-2.5'}`}>
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            title="How to use StickShorts"
            className={`flex w-full items-center gap-2.5 rounded-xl py-2 text-left text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer ${
              sidebarCollapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0 text-amber-600" />
            {!sidebarCollapsed && <span className="text-[13px] font-medium">How it works</span>}
          </button>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            title="API keys & engines"
            className={`flex w-full items-center gap-2.5 rounded-xl py-2 text-left text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer ${
              sidebarCollapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
          >
            <KeyRound className="h-4 w-4 shrink-0 text-slate-500" />
            {!sidebarCollapsed && (
              <>
                <span className="flex-1 text-[13px] font-medium">Settings</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {hasGoogleKey ? 'Free + Google' : 'Free voices'}
                </span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main workspace */}
      <main className="flex-1 min-w-0 lg:h-screen lg:overflow-y-auto">
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              role="status"
              className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl px-4 py-3 text-[13px] font-medium shadow-xl ${
                toast.type === 'ok' ? 'bg-slate-900 text-white' : 'bg-red-600 text-white'
              }`}
            >
              {toast.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" /> : <span className="text-base leading-none">!</span>}
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>

        {!selectedName || !editableScript || !summary ? (
          <div className="flex h-[80vh] items-center justify-center p-6">
            {loadingDetail ? (
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            ) : (
              <div className="max-w-md text-center">
                <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-200 to-rose-200 shadow-inner">
                  <Clapperboard className="h-7 w-7 text-slate-800" />
                </div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">Make your first Short</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">
                  Write a story, drop in stick-figure art or clips, pick a free voice, then edit and export a 9:16 video.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-amber-300" /> New Short
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Sticky project header */}
            <header className="z-30 border-b lg:sticky lg:top-0 border-slate-200/70 bg-[#f4f5f9]/85 backdrop-blur-md">
              <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pt-4 sm:px-6 lg:px-8">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-400">
                      <span>Projects</span>
                      <span>/</span>
                      <span className="font-mono text-slate-500">{summary.name}</span>
                      {dirty ? (
                        <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Unsaved
                        </span>
                      ) : (
                        <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-semibold text-slate-500 ring-1 ring-slate-200">
                          <Check className="h-3 w-3 text-emerald-600" /> Saved
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={editableScript.title}
                      aria-label="Project title"
                      onChange={(e) => {
                        setEditableScript({ ...editableScript, title: e.target.value });
                        setDirty(true);
                      }}
                      className="-ml-1 mt-0.5 w-full rounded-lg bg-transparent px-1 text-xl font-bold tracking-tight text-slate-900 hover:bg-white/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-200 sm:text-2xl"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('prompts')}
                      title="Export all image prompts as a .txt file"
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition cursor-pointer ${
                        activeTab === 'prompts' ? 'bg-slate-200 text-slate-900' : 'text-slate-600 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" /> Prompts
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveScript}
                      disabled={savingScript || !dirty}
                      title="Save (Ctrl/Cmd + S)"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-40 transition cursor-pointer"
                    >
                      {savingScript ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('studio')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3.5 text-xs font-bold text-slate-950 shadow-sm shadow-orange-500/20 hover:brightness-105 transition cursor-pointer"
                    >
                      <Wand2 className="h-3.5 w-3.5" /> Open Editor
                    </button>
                    <button
                      type="button"
                      onClick={handleRenderVideo}
                      disabled={renderingVideo}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 transition cursor-pointer"
                    >
                      {renderingVideo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5 text-amber-300" />}
                      {renderingVideo ? 'Rendering…' : 'Export MP4'}
                    </button>
                  </div>
                </div>

                {/* Stepper */}
                <nav aria-label="Workflow" className="-mx-1 flex overflow-x-auto pb-0">
                  {pipelineSteps.map(({ key, n, label, hint, done, icon: Icon }, i) => {
                    const isActive = activeTab === key;
                    return (
                      <React.Fragment key={key}>
                        <button
                          type="button"
                          onClick={() => setActiveTab(key)}
                          aria-current={isActive ? 'step' : undefined}
                          className={`group relative flex min-w-[150px] flex-1 items-center gap-2.5 px-2 pb-3 pt-1 text-left transition cursor-pointer ${
                            isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition ${
                              isActive
                                ? 'bg-slate-900 text-amber-300 shadow-sm'
                                : done
                                ? 'bg-emerald-500 text-white'
                                : 'bg-white text-slate-400 ring-1 ring-slate-200 group-hover:ring-slate-300'
                            }`}
                          >
                            {done && !isActive ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : isActive ? <Icon className="h-3.5 w-3.5" /> : n}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold leading-tight">{label}</span>
                            <span className="block truncate text-[10.5px] font-medium text-slate-400">{hint}</span>
                          </span>
                          <span
                            className={`absolute inset-x-2 bottom-0 h-[2.5px] rounded-full transition ${
                              isActive ? 'bg-slate-900' : 'bg-transparent group-hover:bg-slate-300'
                            }`}
                          />
                        </button>
                        {i < pipelineSteps.length - 1 && (
                          <span className="hidden shrink-0 items-center pb-3 sm:flex" aria-hidden>
                            <span className={`h-px w-5 ${done ? 'bg-emerald-400' : 'bg-slate-300'}`} />
                          </span>
                        )}
                      </React.Fragment>
                    );
                  })}
                </nav>
              </div>
            </header>

          <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
            {/* Animated Tab Content */}
            <AnimatePresence mode="wait">
              {activeTab === 'storyboard' && (
                <motion.div
                  key="storyboard"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  {/* Toolbar */}
                  <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Default Scene Animation
                        </label>
                        <select
                          value={defaultAnim}
                          onChange={(e) => {
                            setEditableScript({
                              ...editableScript,
                              default_animation: e.target.value as AnimationPresetId,
                            });
                            setDirty(true);
                          }}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none"
                        >
                          {ANIMATION_PRESETS.map((preset) => (
                            <option key={preset.id} value={preset.id}>
                              {preset.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="max-w-sm text-xs text-slate-500">
                        Images stay 100% clean (no text or captions baked into generated images). Click{' '}
                        <span className="font-semibold text-slate-700">Preview Motion</span> on any card to watch its animation.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                        {uploadingBulk ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5 text-slate-600" />
                        )}
                        Bulk Upload Media
                        <input
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,video/x-matroska"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files) handleBulkImageUpload(e.target.files);
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => handleGeneratePlaceholders(false)}
                        disabled={generatingPlaceholders}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {generatingPlaceholders ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Wand2 className="h-3.5 w-3.5 text-amber-600" />
                        )}
                        Fill Missing Stick-Figures
                      </button>

                      {summary.readyImagesCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleGeneratePlaceholders(true)}
                          disabled={generatingPlaceholders}
                          title="Regenerate clean stick-figure sketches without baked captions"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Regenerate Clean PNGs
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleAddScene}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Scene
                      </button>
                    </div>
                  </div>

                  {/* Scene Cards */}
                  <div className="grid grid-cols-1 gap-4">
                    {editableScript.scenes.map((scene, idx) => {
                      const imgInfo = summary.images.find(
                        (i) => i.scene_number === scene.scene_number
                      );
                      const audioScene = detail?.audioManifest?.scenes.find(
                        (a) => a.scene_number === scene.scene_number
                      );
                      const subjectOnly = stripSuffix(scene.image_prompt);
                      const fullPrompt = withSuffix(subjectOnly);
                      const isPreviewing = animatingScenePreview === scene.scene_number;
                      const previewClass = isPreviewing
                        ? resolvePreviewAnimClass(scene.animation, defaultAnim, idx)
                        : '';

                      const isVideoMedia = imgInfo?.mediaType === 'video';
                      const videoAudioMode: VideoAudioMode = scene.video_audio || 'narrator';
                      const isKeepVideoAudio = isVideoMedia && videoAudioMode === 'keep_video';

                      return (
                        <motion.div
                          layout
                          key={scene.scene_number}
                          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm grid grid-cols-1 md:grid-cols-[195px_1fr] gap-5"
                        >
                          {/* 9:16 Visual / Video Card */}
                          <div className="flex flex-col items-center gap-2">
                            {isVideoMedia && imgInfo?.filename ? (
                              <div
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const file = e.dataTransfer.files?.[0];
                                  if (file) handleImageUpload(scene.scene_number, file);
                                }}
                                className="relative flex aspect-[9/16] w-full max-w-[195px] items-center justify-center overflow-hidden rounded-xl border-2 border-slate-800 bg-black"
                              >
                                <video
                                  key={`${imgInfo.filename}_${mediaBust}`}
                                  src={`/api/projects/${encodeURIComponent(
                                    summary.name
                                  )}/files/images/${imgInfo.filename}?t=${mediaBust}`}
                                  controls
                                  muted={videoAudioMode === 'narrator'}
                                  playsInline
                                  className="h-full w-full object-contain"
                                />
                                <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 shadow">
                                  VIDEO
                                </span>
                                <label className="absolute top-2 right-2 cursor-pointer rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-900 shadow hover:bg-white">
                                  Replace
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,video/x-matroska"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleImageUpload(scene.scene_number, file);
                                    }}
                                  />
                                </label>
                              </div>
                            ) : (
                              <label
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const file = e.dataTransfer.files?.[0];
                                  if (file) handleImageUpload(scene.scene_number, file);
                                }}
                                className="group relative flex aspect-[9/16] w-full max-w-[195px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 transition hover:border-slate-500 hover:bg-amber-50/40"
                              >
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,video/x-matroska"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleImageUpload(scene.scene_number, file);
                                  }}
                                />
                                {uploadingScene === scene.scene_number ? (
                                  <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
                                ) : imgInfo?.exists && imgInfo.filename ? (
                                  <>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={`/api/projects/${encodeURIComponent(
                                        summary.name
                                      )}/files/images/${imgInfo.filename}?t=${mediaBust}`}
                                      alt={`Scene ${scene.scene_number}`}
                                      className={`h-full w-full object-contain bg-white transition-transform ${previewClass}`}
                                    />
                                    <div className="absolute inset-0 flex items-center justify-center bg-slate-900/45 opacity-0 transition group-hover:opacity-100">
                                      <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 shadow">
                                        Replace Media
                                      </span>
                                    </div>
                                  </>
                                ) : (
                                  <div className="p-4 text-center">
                                    <Upload className="mx-auto mb-1.5 h-6 w-6 text-slate-400" />
                                    <p className="text-xs font-semibold text-slate-700">
                                      scene_{scene.scene_number}.png / .mp4
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-slate-400">
                                      Drop image or video
                                    </p>
                                  </div>
                                )}
                              </label>
                            )}

                            {!isVideoMedia && (
                              <div className="flex w-full max-w-[195px] items-center gap-1.5">
                                <select
                                  value={scene.animation || 'auto'}
                                  onChange={(e) =>
                                    handleSceneChange(idx, 'animation', e.target.value)
                                  }
                                  title="Camera motion for this scene"
                                  className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 focus:outline-none"
                                >
                                  <option value="auto">Inherit Motion</option>
                                  {ANIMATION_PRESETS.filter((p) => p.id !== 'auto').map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.shortLabel}
                                    </option>
                                  ))}
                                </select>
                                {imgInfo?.exists && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAnimatingScenePreview(
                                        isPreviewing ? null : scene.scene_number
                                      )
                                    }
                                    title="Preview Motion"
                                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                                      isPreviewing
                                        ? 'border-amber-500 bg-amber-100 text-amber-900'
                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    <Play className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            )}

                            {idx > 0 && (
                              <select
                                value={scene.transition || 'inherit'}
                                onChange={(e) =>
                                  handleSceneChange(idx, 'transition', e.target.value)
                                }
                                title="Scene shift transition entering this scene"
                                className="w-full max-w-[195px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 focus:outline-none"
                              >
                                <option value="inherit">Shift: Project Default</option>
                                {TRANSITION_PRESETS.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    Shift: {t.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          {/* Narration & Prompt Editor */}
                          <div className="flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex h-6 items-center rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white">
                                  Scene {scene.scene_number}
                                </span>
                                {isKeepVideoAudio ? (
                                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                    Using Video Audio
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                    {(() => {
                                      const spoken = stripExpressionCues(scene.narration_segment);
                                      const words = spoken ? spoken.split(/\s+/).length : 0;
                                      return words
                                        ? `${words} words • ~${(words / (2.5 * ttsSpeed)).toFixed(1)}s`
                                        : '0 words';
                                    })()}
                                  </span>
                                )}
                                {audioScene && (
                                  audioScene.audioFile ? (
                                    <button
                                      type="button"
                                      onClick={() => playSceneAudio(scene.scene_number)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 cursor-pointer"
                                    >
                                      <Volume2 className="h-3.5 w-3.5" />
                                      {audioScene.duration.toFixed(2)}s
                                    </button>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                                      <Volume2 className="h-3.5 w-3.5" />
                                      {audioScene.duration.toFixed(2)}s (Clip)
                                    </span>
                                  )
                                )}
                                {scene.custom_audio && (
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                                    <Music className="h-3 w-3" />
                                    Custom Audio
                                  </span>
                                )}
                                <label
                                  title="Upload your own voiceover or audio file for this scene"
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  {uploadingAudioScene === scene.scene_number ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Upload className="h-3 w-3" />
                                  )}
                                  {scene.custom_audio ? 'Replace Audio' : 'My Audio'}
                                  <input
                                    type="file"
                                    accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) handleUploadSceneAudio(scene.scene_number, f);
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                                {scene.custom_audio && (
                                  <button
                                    type="button"
                                    onClick={() => handleClearCustomSceneAudio(scene.scene_number)}
                                    disabled={uploadingAudioScene === scene.scene_number}
                                    title="Revert back to AI narrator TTS on next audio build"
                                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    Revert TTS
                                  </button>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleMoveScene(idx, -1)}
                                  disabled={idx === 0}
                                  title="Move scene up"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveScene(idx, 1)}
                                  disabled={idx === editableScript.scenes.length - 1}
                                  title="Move scene down"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDuplicateScene(idx)}
                                  title="Duplicate scene"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                                >
                                  <CopyPlus className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy(`prompt_${scene.scene_number}`, fullPrompt)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  {copiedKey === `prompt_${scene.scene_number}` ? (
                                    <>
                                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                                      Copied
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3.5 w-3.5" />
                                      Copy Full Prompt
                                    </>
                                  )}
                                </button>
                                {editableScript.scenes.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveScene(idx)}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                    title="Remove scene"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {isVideoMedia && (
                              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                                    Video Clip Audio Source
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {VIDEO_AUDIO_MODES.map((mode) => (
                                      <button
                                        key={mode.id}
                                        type="button"
                                        onClick={() =>
                                          handleSceneChange(idx, 'video_audio', mode.id)
                                        }
                                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                                          videoAudioMode === mode.id
                                            ? 'border-slate-900 bg-slate-900 text-white'
                                            : 'border-amber-200 bg-white text-slate-700 hover:bg-amber-100/60'
                                        }`}
                                      >
                                        {mode.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                {(videoAudioMode === 'keep_video' || videoAudioMode === 'mix') && (
                                  <div className="flex items-center gap-3">
                                    <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                                      Clip Volume: {Math.round((scene.video_audio_volume ?? (videoAudioMode === 'mix' ? 0.35 : 1.0)) * 100)}%
                                    </span>
                                    <input
                                      type="range"
                                      min={0}
                                      max={1}
                                      step={0.05}
                                      value={scene.video_audio_volume ?? (videoAudioMode === 'mix' ? 0.35 : 1.0)}
                                      onChange={(e) =>
                                        handleSceneChange(
                                          idx,
                                          'video_audio_volume',
                                          Number(e.target.value)
                                        )
                                      }
                                      className="w-full accent-slate-900"
                                    />
                                  </div>
                                )}
                              </div>
                            )}

                            <div>
                              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                  Spoken Narration{' '}
                                  {isKeepVideoAudio
                                    ? '· skipped, using the clip audio'
                                    : '· one expression per line'}
                                </label>
                              </div>
                              {isKeepVideoAudio ? (
                                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-400">
                                  {stripExpressionCues(scene.narration_segment) || 'No narration'}
                                </p>
                              ) : (
                                <ExpressionEditor
                                  size="sm"
                                  value={scene.narration_segment}
                                  onChange={(next) => handleSceneChange(idx, 'narration_segment', next)}
                                  onPreviewLine={(line) => handlePreviewVoice(line, scene.scene_number)}
                                  previewing={previewingLineScene === scene.scene_number}
                                  placeholder="What should the narrator say?"
                                />
                              )}
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Illustration Subject (stick-figure style auto-appended)
                              </label>
                              <textarea
                                rows={2}
                                value={subjectOnly}
                                onChange={(e) =>
                                  handleSceneChange(idx, 'image_prompt', e.target.value)
                                }
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 focus:border-slate-400 focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* STEP 3: VOICES & CAPTIONS */}
              {activeTab === 'audio' && editableScript && (
                <motion.div
                  key="audio"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                >
                  <VoicesTab
                    projectName={summary.name}
                    script={editableScript}
                    settings={{ provider: ttsProvider, voice: ttsVoice, speed: ttsSpeed, pitchHz: ttsPitchHz }}
                    onSettingsChange={updateVoiceSettings}
                    onNarrationChange={(i, text) => handleSceneChange(i, 'narration_segment', text)}
                    hasGoogleKey={hasGoogleKey}
                    generateCaptions={generateCaptions}
                    onGenerateCaptionsChange={setGenerateCaptions}
                    generatingAudio={generatingAudio}
                    onGenerate={handleGenerateAudio}
                    logs={logs}
                    audioManifest={detail.audioManifest}
                    uploadingAudioScene={uploadingAudioScene}
                    onUploadSceneAudio={handleUploadSceneAudio}
                    onClearCustomSceneAudio={handleClearCustomSceneAudio}
                    captionsSrt={detail.captionsSrt}
                    captionsAss={detail.captionsAss}
                    mediaBust={mediaBust}
                    onError={(msg) => showToast('err', msg)}
                  />
                </motion.div>
              )}

              {/* STEP 4: CAPTION STUDIO */}
              {activeTab === 'captions' && (
                <motion.div
                  key="captions"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                >
                  <CaptionStudioTab
                    projectName={summary.name}
                    captionStyle={captionStyle}
                    onChangeStyle={(next) => {
                      setEditableScript({ ...editableScript, caption_style: next });
                      setDirty(true);
                    }}
                    hasAudio={summary.hasAudio}
                    captionsSrt={detail?.captionsSrt || ''}
                    captionsAss={detail?.captionsAss || ''}
                    previewImageUrl={
                      summary.images[0]?.exists && summary.images[0]?.filename
                        ? `/api/projects/${encodeURIComponent(
                            summary.name
                          )}/files/images/${summary.images[0].filename}?t=${mediaBust}`
                        : null
                    }
                    onRebuildCaptions={async () => {
                      await handleRebuildCaptions();
                    }}
                    rebuilding={rebuildingCaptions}
                  />
                </motion.div>
              )}

              {/* CAPCUT-STYLE FULL-SCREEN STUDIO MODE */}
              {activeTab === 'studio' && (
                <StudioEditor
                  summary={summary}
                  script={editableScript}
                  audioManifest={detail?.audioManifest || null}
                  captionStyle={captionStyle}
                  videoSettings={videoSettings}
                  mediaBust={mediaBust}
                  scriptDirty={dirty}
                  onExitStudio={() => setActiveTab('storyboard')}
                  onChangeScript={(next) => {
                    setEditableScript(next);
                    setDirty(true);
                  }}
                  onSaveStudio={({ captionStyle: st, captionClips, customAudioClips }) =>
                    handleRebuildCaptions({ captionStyle: st, captionClips, customAudioClips })
                  }
                  onUploadCustomAudio={handleUploadCustomTrackAudio}
                  onReplaceMedia={handleStudioReplaceMedia}
                  replacingScene={uploadingScene}
                  onRenderVideo={handleRenderVideo}
                  saving={rebuildingCaptions}
                  rendering={renderingVideo}
                />
              )}

              {/* STEP 5: RENDER & PREVIEW */}
              {activeTab === 'render' && (
                <motion.div
                  key="render"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                >
                  <RenderStudioTab
                    summary={summary}
                    defaultAnimation={defaultAnim}
                    transition={selectedTransition}
                    videoSettings={videoSettings}
                    onChangeDefaultAnimation={(val) => {
                      setEditableScript({ ...editableScript, default_animation: val });
                      setDirty(true);
                    }}
                    onChangeTransition={(val) => {
                      setEditableScript({ ...editableScript, transition: val });
                      setDirty(true);
                    }}
                    onChangeVideoSettings={(next) => {
                      setEditableScript({ ...editableScript, video_settings: next });
                      setDirty(true);
                    }}
                    onRender={handleRenderVideo}
                    rendering={renderingVideo}
                    logs={logs}
                    mediaBust={mediaBust}
                    onBgmUpdated={async () => {
                      await loadProjectDetail(summary.name);
                      await loadProjects(summary.name);
                    }}
                  />
                </motion.div>
              )}

              {/* STEP 5: PROMPTS.TXT */}
              {activeTab === 'prompts' && (
                <motion.div
                  key="prompts"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">prompts.txt</h2>
                      <p className="text-xs text-slate-500">
                        Batch-ready prompts with the stick-figure illustration style suffix appended.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy('all_prompts', detail.promptsTxt)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedKey === 'all_prompts' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                            Copied All
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy All Prompts
                          </>
                        )}
                      </button>
                      <a
                        href={`/api/projects/${encodeURIComponent(summary.name)}/files/prompts.txt`}
                        download={`${summary.name}_prompts.txt`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download .txt
                      </a>
                    </div>
                  </div>

                  <pre className="max-h-[65vh] overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                    {detail.promptsTxt}
                  </pre>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          </>
        )}
      </main>

      <NewProjectModal
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        onCreated={(newName) => loadProjects(newName)}
      />

      <SettingsModal
        open={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        onSaved={() => refreshEnvStatus()}
      />

      <HowToGuideModal
        open={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />
    </div>
  );
}
