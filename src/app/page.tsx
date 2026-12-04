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
  FolderOpen,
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
  Sparkles,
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
import {
  applyExpressionToSelectionOrLine,
  EXPRESSION_TAG_BUTTONS,
  EXPRESSIVE_DEMO_TEXT,
  stripExpressionCues,
} from '@/../lib/expressions.mjs';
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
  const [showNewModal, setShowNewModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [hasGoogleKey, setHasGoogleKey] = useState(false);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [savingScript, setSavingScript] = useState(false);
  const [generatingAudio, setGeneratingAudio] = useState(false);
  const [rebuildingCaptions, setRebuildingCaptions] = useState(false);
  const [previewingVoice, setPreviewingVoice] = useState(false);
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
  const [voiceCategory, setVoiceCategory] = useState<'all' | 'kids' | 'male' | 'female' | 'google'>('all');
  const [generateCaptions, setGenerateCaptions] = useState(true);
  const [expressionTestText, setExpressionTestText] = useState(EXPRESSIVE_DEMO_TEXT);
  const [previewingExpressive, setPreviewingExpressive] = useState(false);

  const [logs, setLogs] = useState<string[]>([]);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mediaBust, setMediaBust] = useState<number>(Date.now());

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const narrationRefs = useRef<Map<number, HTMLTextAreaElement>>(new Map());
  const testerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const applyCueToField = (
    el: HTMLTextAreaElement | null | undefined,
    currentVal: string,
    cueTag: string,
    commit: (nextVal: string) => void
  ) => {
    const start = el ? el.selectionStart : currentVal.length;
    const end = el ? el.selectionEnd : currentVal.length;
    const { nextText, nextSelStart, nextSelEnd } = applyExpressionToSelectionOrLine(
      currentVal,
      start,
      end,
      cueTag
    );
    commit(nextText);
    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextSelStart, nextSelEnd);
      });
    }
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

  const handlePreviewVoice = async (customText?: string) => {
    const isCustom = typeof customText === 'string';
    if (isCustom) setPreviewingExpressive(true);
    else setPreviewingVoice(true);
    try {
      const selectedVoiceMeta = VOICE_CATALOG.find((v) => v.id === ttsVoice);
      const providerForVoice = selectedVoiceMeta?.provider || 'edge';
      const res = await fetch('/api/voices/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: providerForVoice,
          voice: ttsVoice,
          speed: ttsSpeed,
          pitchHz: ttsPitchHz,
          ...(isCustom ? { text: customText } : {}),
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
      setPreviewingVoice(false);
      setPreviewingExpressive(false);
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

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-[#f5f6fa] text-slate-900">
      <audio ref={audioPlayerRef} className="hidden" />

      {/* Fixed Non-Scrolling Collapsible Sidebar */}
      <aside
        className={`w-full shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col lg:h-screen lg:overflow-hidden transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-[72px] p-3' : 'lg:w-72 p-4'
        }`}
      >
        <div
          className={`mb-4 flex items-center ${
            sidebarCollapsed ? 'flex-col gap-2' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-amber-300 font-black text-base shadow-sm">
              S
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <h1 className="text-base font-bold leading-tight text-slate-900 truncate">
                  StickShorts
                </h1>
                <p className="text-[11px] font-medium text-slate-500 truncate">
                  9:16 Video Studio
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => loadProjects()}
                title="Refresh projects"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftClose className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          title="New StickShort"
          className={`mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 transition cursor-pointer ${
            sidebarCollapsed ? 'px-0' : 'px-3'
          }`}
        >
          <Plus className="h-4 w-4 shrink-0 text-amber-300" />
          {!sidebarCollapsed && <span>New StickShort</span>}
        </button>

        {!sidebarCollapsed && (
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Projects ({projects.length})
            </span>
          </div>
        )}

        <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
          {projects.map((p, idx) => {
            const active = p.name === selectedName;
            const imgsDone = p.readyImagesCount === p.sceneCount && p.sceneCount > 0;

            if (sidebarCollapsed) {
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => setSelectedName(p.name)}
                  title={`${p.title} (${p.readyImagesCount}/${p.sceneCount} imgs)`}
                  className={`flex h-10 w-full items-center justify-center rounded-xl border text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'border-slate-900 bg-amber-100 text-slate-900 shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </button>
              );
            }

            return (
              <div
                key={p.name}
                onClick={() => setSelectedName(p.name)}
                className={`group cursor-pointer rounded-xl border p-2.5 transition ${
                  active
                    ? 'border-slate-900 bg-amber-50/60 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">{p.title}</p>
                    <p className="truncate font-mono text-[10px] text-slate-400">
                      {p.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteProject(p.name);
                    }}
                    title="Delete project"
                    className="opacity-0 group-hover:opacity-100 rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] font-semibold">
                  <span
                    className={`rounded-md px-1.5 py-0.5 ${
                      imgsDone
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.readyImagesCount}/{p.sceneCount} imgs
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 ${
                      p.hasAudio
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.hasAudio ? `${p.totalDuration.toFixed(1)}s` : 'No VO'}
                  </span>
                  {p.hasOutput && (
                    <span className="rounded-md bg-amber-200 px-1.5 py-0.5 text-amber-950">
                      MP4
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {!loadingList && projects.length === 0 && !sidebarCollapsed && (
            <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
              No projects yet. Click &ldquo;New StickShort&rdquo; to begin.
            </div>
          )}
        </div>

        <div className="mt-3 space-y-2 pt-3 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            title="How to Use StickShorts"
            className={`flex w-full items-center rounded-xl border border-amber-200 bg-amber-50/70 py-2 text-left hover:bg-amber-100/70 transition cursor-pointer ${
              sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
            }`}
          >
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-amber-700" />
              {!sidebarCollapsed && (
                <div>
                  <p className="text-xs font-semibold text-slate-900">How to Use Guide</p>
                  <p className="text-[10px] text-slate-500">4-step workflow & tips</p>
                </div>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            title="API Keys & Engines"
            className={`flex w-full items-center rounded-xl border border-slate-200 bg-slate-50 py-2 text-left hover:bg-slate-100 transition cursor-pointer ${
              sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
            }`}
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 shrink-0 text-slate-600" />
              {!sidebarCollapsed && (
                <div>
                  <p className="text-xs font-semibold text-slate-800">API Keys & Engines</p>
                  <p className="text-[10px] text-slate-500">
                    {hasGoogleKey ? 'Google TTS + Free Edge' : 'Free Edge TTS Active'}
                  </p>
                </div>
              )}
            </div>
            {!sidebarCollapsed && <span className="h-2 w-2 rounded-full bg-emerald-500" />}
          </button>
        </div>
      </aside>

      {/* Independently Scrolling Main Workspace */}
      <main className="flex-1 min-w-0 lg:h-screen lg:overflow-y-auto p-4 sm:p-6 lg:p-8">
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-lg ${
                toast.type === 'ok'
                  ? 'border-slate-800 bg-slate-900 text-white'
                  : 'border-red-600 bg-red-600 text-white'
              }`}
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>

        {!selectedName || !editableScript || !summary ? (
          <div className="flex h-[70vh] items-center justify-center">
            {loadingDetail ? (
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            ) : (
              <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                <FolderOpen className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                <h2 className="text-lg font-bold text-slate-900">Select or Create a StickShort</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Write your story, add stick-figure illustrations with smooth animations, pick a voice, and export a 9:16 MP4.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-6xl space-y-5">
            {/* Project Header + Guided 4-Step Pipeline */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex-1 min-w-0">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                      projects/{summary.name}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {editableScript.scenes.length} Scenes
                    </span>
                    {summary.hasAudio && (
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                        {summary.totalDuration.toFixed(1)}s Voiceover
                      </span>
                    )}
                    {dirty && (
                      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Unsaved edits
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={editableScript.title}
                    onChange={(e) => {
                      setEditableScript({ ...editableScript, title: e.target.value });
                      setDirty(true);
                    }}
                    className="w-full bg-transparent text-xl sm:text-2xl font-bold tracking-tight text-slate-900 focus:outline-none focus:underline"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGuideModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Guide
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveScript}
                    disabled={savingScript || !dirty}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition cursor-pointer"
                  >
                    {savingScript ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Save Changes
                  </button>

                  <button
                    type="button"
                    onClick={handleRenderVideo}
                    disabled={renderingVideo}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 transition cursor-pointer"
                  >
                    {renderingVideo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Film className="h-3.5 w-3.5 text-amber-300" />
                    )}
                    Render MP4
                  </button>
                </div>
              </div>

              {/* Guided Stepper */}
              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 border-t border-slate-100 pt-4">
                {[
                  {
                    key: 'storyboard' as TabKey,
                    step: 'Step 1 & 2',
                    label: 'Scenes & Motion',
                    done: imagesReady,
                    icon: ImageIcon,
                  },
                  {
                    key: 'audio' as TabKey,
                    step: 'Step 3',
                    label: 'Voices & Timing',
                    done: summary.hasAudio,
                    icon: Volume2,
                  },
                  {
                    key: 'captions' as TabKey,
                    step: 'Step 4',
                    label: 'Caption Studio',
                    done: summary.hasCaptions,
                    icon: Type,
                  },
                  {
                    key: 'studio' as TabKey,
                    step: 'Editor',
                    label: 'Editor Studio',
                    done: summary.hasAudio && imagesReady,
                    icon: Clapperboard,
                  },
                  {
                    key: 'render' as TabKey,
                    step: 'Step 5',
                    label: 'Render & Export',
                    done: summary.hasOutput,
                    icon: Film,
                  },
                  {
                    key: 'prompts' as TabKey,
                    step: 'Export',
                    label: 'Prompts (.txt)',
                    done: true,
                    icon: FileText,
                  },
                ].map(({ key, step, label, done, icon: Icon }) => {
                  const isActive = activeTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveTab(key)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          isActive
                            ? 'bg-white/15 text-amber-300'
                            : done
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200/70 text-slate-500'
                        }`}
                      >
                        {done && !isActive && key !== 'prompts' ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <Icon className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-[10px] font-semibold uppercase tracking-wider ${
                            isActive ? 'text-amber-300' : 'text-slate-400'
                          }`}
                        >
                          {step}
                        </p>
                        <p className="truncate text-xs font-semibold">{label}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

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
                          <div className="flex flex-col justify-between gap-3">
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
                                    ? '(Skipped — using video clip audio)'
                                    : '(Select any line or text, then click a cue — stays active for the whole line)'}
                                </label>
                              </div>
                              <textarea
                                rows={3}
                                ref={(el) => {
                                  if (el) narrationRefs.current.set(scene.scene_number, el);
                                  else narrationRefs.current.delete(scene.scene_number);
                                }}
                                value={scene.narration_segment}
                                disabled={isKeepVideoAudio}
                                onChange={(e) =>
                                  handleSceneChange(idx, 'narration_segment', e.target.value)
                                }
                                className={`w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none ${
                                  isKeepVideoAudio
                                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                    : 'bg-slate-50 text-slate-900 focus:bg-white'
                                }`}
                              />
                              {!isKeepVideoAudio && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                  <span className="text-[10px] font-semibold text-slate-400 mr-1">
                                    Apply to Line / Selection:
                                  </span>
                                  {EXPRESSION_TAG_BUTTONS.map((btn) => (
                                    <button
                                      key={btn.tag}
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() =>
                                        applyCueToField(
                                          narrationRefs.current.get(scene.scene_number),
                                          scene.narration_segment,
                                          btn.tag,
                                          (nextVal) =>
                                            handleSceneChange(idx, 'narration_segment', nextVal)
                                        )
                                      }
                                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                        btn.tag === '(Normal)'
                                          ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900'
                                      }`}
                                    >
                                      {btn.label}
                                    </button>
                                  ))}
                                </div>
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
              {activeTab === 'audio' && (
                <motion.div
                  key="audio"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="grid grid-cols-1 gap-6 lg:grid-cols-2"
                >
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Voiceover & Timing</h2>
                      <p className="text-xs text-slate-500">
                        Pick a voice, preview how it sounds, and synthesize aligned scene audio.
                      </p>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        TTS Provider
                      </label>
                      <select
                        value={ttsProvider}
                        onChange={(e) =>
                          setTtsProvider(e.target.value as 'auto' | 'edge' | 'google')
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800"
                      >
                        <option value="auto">
                          Auto ({hasGoogleKey ? 'Google Cloud for Google voices, Edge for free voices' : 'Free Edge TTS'})
                        </option>
                        <option value="edge">Edge TTS (Free — 28 Voices incl. Kids, No Key Needed)</option>
                        <option value="google">Google Cloud Text-to-Speech (Requires Key)</option>
                      </select>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700">
                          Narrator Voice ({VOICE_CATALOG.length} Presets)
                        </label>
                        <button
                          type="button"
                          onClick={() => handlePreviewVoice()}
                          disabled={previewingVoice}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-200 cursor-pointer"
                        >
                          {previewingVoice ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                          Audition Voice
                        </button>
                      </div>

                      {/* Voice Category Filter Pills */}
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {[
                          { id: 'all' as const, label: 'All Voices' },
                          { id: 'kids' as const, label: 'Kids & Youth' },
                          { id: 'male' as const, label: 'Male' },
                          { id: 'female' as const, label: 'Female' },
                          { id: 'google' as const, label: 'Google Cloud' },
                        ].map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setVoiceCategory(cat.id);
                              if (cat.id !== 'all') {
                                const firstMatch = VOICE_CATALOG.find((v) => v.category === cat.id);
                                if (firstMatch) {
                                  setTtsVoice(firstMatch.id);
                                  setTtsPitchHz(firstMatch.defaultPitch ?? 0);
                                }
                              }
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                              voiceCategory === cat.id
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>

                      <select
                        value={ttsVoice}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setTtsVoice(nextId);
                          const found = VOICE_CATALOG.find((v) => v.id === nextId);
                          if (found) setTtsPitchHz(found.defaultPitch ?? 0);
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800"
                      >
                        {(
                          [
                            { cat: 'kids', heading: 'Kids & Youth (Free Edge TTS — Boy & Girl)' },
                            { cat: 'male', heading: 'Male Narrators (Free Edge TTS)' },
                            { cat: 'female', heading: 'Female Narrators (Free Edge TTS)' },
                            { cat: 'google', heading: 'Google Cloud TTS (API Key Required)' },
                          ] as const
                        )
                          .filter((g) => voiceCategory === 'all' || voiceCategory === g.cat)
                          .map((group) => (
                            <optgroup key={group.cat} label={group.heading}>
                              {VOICE_CATALOG.filter((v) => v.category === group.cat).map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.label} — {v.gender} • {v.style}
                                  {v.defaultPitch ? ` (+${v.defaultPitch}Hz)` : ''}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                          <span>Speaking Speed</span>
                          <span className="font-mono text-slate-900">{ttsSpeed.toFixed(2)}x</span>
                        </div>
                        <input
                          type="range"
                          min={0.85}
                          max={1.35}
                          step={0.05}
                          value={ttsSpeed}
                          onChange={(e) => setTtsSpeed(Number(e.target.value))}
                          className="w-full accent-slate-900"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                          <span>Voice Pitch</span>
                          <span className="font-mono text-slate-900">
                            {ttsPitchHz >= 0 ? `+${ttsPitchHz}` : ttsPitchHz}Hz
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-30}
                          max={60}
                          step={2}
                          value={ttsPitchHz}
                          onChange={(e) => setTtsPitchHz(Number(e.target.value))}
                          className="w-full accent-slate-900"
                        />
                      </div>
                    </div>

                    <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          Generate Karaoke Subtitles (.ass & .srt)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Word-synced overlay file for video render (never drawn onto images)
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={generateCaptions}
                        onChange={(e) => setGenerateCaptions(e.target.checked)}
                        className="h-4 w-4 accent-slate-900"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={handleGenerateAudio}
                      disabled={generatingAudio}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                      {generatingAudio ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Mic className="h-4 w-4 text-amber-300" />
                      )}
                      Generate Scene Audio
                    </button>

                    {detail.audioManifest && (
                      <div className="space-y-2 pt-2">
                        <p className="text-xs font-semibold text-slate-500">
                          Synced Scene Durations ({detail.audioManifest.totalDuration.toFixed(2)}s total)
                        </p>
                        <div className="space-y-1.5">
                          {detail.audioManifest.scenes.map((s) => {
                            const isCustom =
                              s.source === 'custom' ||
                              Boolean(
                                editableScript?.scenes.find(
                                  (sc) => sc.scene_number === s.scene_number
                                )?.custom_audio
                              );
                            return (
                              <div
                                key={s.scene_number}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-slate-800">
                                    Scene {s.scene_number}
                                  </span>
                                  {isCustom && (
                                    <span className="rounded-md bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                                      Custom
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-slate-500">
                                  {s.startTime.toFixed(2)}s → {s.endTime.toFixed(2)}s ({s.duration.toFixed(2)}s)
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                                    {uploadingAudioScene === s.scene_number ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Upload className="h-3 w-3" />
                                    )}
                                    Upload
                                    <input
                                      type="file"
                                      accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleUploadSceneAudio(s.scene_number, f);
                                        e.currentTarget.value = '';
                                      }}
                                    />
                                  </label>
                                  {isCustom && (
                                    <button
                                      type="button"
                                      onClick={() => handleClearCustomSceneAudio(s.scene_number)}
                                      disabled={uploadingAudioScene === s.scene_number}
                                      title="Revert to AI narrator TTS"
                                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                    </button>
                                  )}
                                  {s.audioFile ? (
                                    <button
                                      type="button"
                                      onClick={() => playSceneAudio(s.scene_number)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                    >
                                      <Volume2 className="h-3 w-3" />
                                      Play
                                    </button>
                                  ) : (
                                    <span className="rounded-lg bg-emerald-100 px-2 py-1 text-[11px] font-semibold text-emerald-800">
                                      Video Audio
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-5">
                    {/* Expressive Voice Acting Tester */}
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base font-bold text-slate-900">
                            Expressive Acting Tester
                          </h2>
                          <p className="text-xs text-slate-600">
                            Inline stage directions like <code className="font-mono font-semibold">(Confident, fast)</code>,{' '}
                            <code className="font-mono font-semibold">(Excited)</code>, and{' '}
                            <code className="font-mono font-semibold">(Sudden pause, high-pitched squeak)</code> change speed, pitch, volume, and pauses mid-sentence—and are stripped from captions automatically.
                          </p>
                        </div>
                      </div>

                      <textarea
                        rows={4}
                        ref={testerTextareaRef}
                        value={expressionTestText}
                        onChange={(e) => setExpressionTestText(e.target.value)}
                        className="w-full rounded-xl border border-amber-200 bg-white p-3 text-xs leading-relaxed text-slate-800 focus:border-amber-400 focus:outline-none"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1">
                          {EXPRESSION_TAG_BUTTONS.map((btn) => (
                            <button
                              key={btn.tag}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() =>
                                applyCueToField(
                                  testerTextareaRef.current,
                                  expressionTestText,
                                  btn.tag,
                                  setExpressionTestText
                                )
                              }
                              className="rounded-md border border-amber-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => handlePreviewVoice(expressionTestText)}
                          disabled={previewingExpressive || !expressionTestText.trim()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                          {previewingExpressive ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                          )}
                          Audition Expressive Line
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">Subtitles (.srt / .ass)</h2>
                        <p className="text-xs text-slate-500">
                          Applied only during video render when &ldquo;Burn Karaoke Captions&rdquo; is enabled.
                        </p>
                      </div>
                      {detail.captionsSrt && (
                        <a
                          href={`/api/projects/${encodeURIComponent(
                            summary.name
                          )}/files/audio/captions.srt`}
                          download={`${summary.name}_captions.srt`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          .SRT
                        </a>
                      )}
                    </div>

                    <div>
                      <p className="mb-1 text-xs font-semibold text-slate-500">SRT Preview</p>
                      <pre className="h-64 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 whitespace-pre-wrap">
                        {detail.captionsSrt ||
                          'No captions generated yet. Generate audio with karaoke subtitles enabled.'}
                      </pre>
                    </div>

                    <div>
                      <p className="mb-1 text-xs font-semibold text-slate-500">
                        ASS Karaoke Script (9:16 Safe Center-Bottom Zone)
                      </p>
                      <pre className="h-44 overflow-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-emerald-300 whitespace-pre-wrap">
                        {detail.captionsAss || 'No .ass captions generated yet.'}
                      </pre>
                    </div>
                  </div>
                  </div>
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
