'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

interface EnvStatus {
  hasGoogleTtsKey: boolean;
  hasGoogleCredentials: boolean;
  hasGeminiKey: boolean;
  hasOpenaiKey: boolean;
  edgeVoice: string;
  ttsSpeed: number;
  googleCredentialsPath: string;
}

export default function SettingsModal({ open, onClose, onSaved }: SettingsModalProps) {
  const [status, setStatus] = useState<EnvStatus | null>(null);
  const [googleTtsKey, setGoogleTtsKey] = useState('');
  const [googleCredPath, setGoogleCredPath] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMsg(null);
    fetch('/api/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.status) {
          setStatus(d.status);
          setGoogleCredPath(d.status.googleCredentialsPath || '');
        }
      })
      .catch(() => {});
  }, [open]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const payload: Record<string, string> = {};
      if (googleTtsKey.trim()) payload.GOOGLE_TTS_API_KEY = googleTtsKey.trim();
      if (googleCredPath.trim() !== (status?.googleCredentialsPath || '')) {
        payload.GOOGLE_APPLICATION_CREDENTIALS = googleCredPath.trim();
      }
      if (geminiKey.trim()) payload.GEMINI_API_KEY = geminiKey.trim();
      if (openaiKey.trim()) payload.OPENAI_API_KEY = openaiKey.trim();

      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to save keys');
      setGoogleTtsKey('');
      setGeminiKey('');
      setOpenaiKey('');
      setMsg('Saved to local .env file');
      onSaved();
      setTimeout(() => onClose(), 700);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <KeyRound className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">API Keys & Engine Setup</h2>
                  <p className="text-xs text-slate-500">All keys are optional — Edge TTS works free with zero keys</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">Zero-Key Mode Active by Default</p>
                <p className="mt-0.5 text-emerald-700">
                  Voiceovers run via Microsoft Edge Read-Aloud TTS (free) and script splitting works offline. Add keys below only if you want Google Cloud Studio voices or AI script writing.
                </p>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Google Cloud TTS API Key
                  </label>
                  {status?.hasGoogleTtsKey && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                      <CheckCircle2 className="h-3 w-3" /> Configured
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={googleTtsKey}
                  onChange={(e) => setGoogleTtsKey(e.target.value)}
                  placeholder={status?.hasGoogleTtsKey ? '•••••••• (enter new key to replace)' : 'AIza... (optional)'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Or Google Service Account JSON Path
                  </label>
                  {status?.hasGoogleCredentials && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                      <CheckCircle2 className="h-3 w-3" /> Set
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={googleCredPath}
                  onChange={(e) => setGoogleCredPath(e.target.value)}
                  placeholder="C:\keys\google-tts.json (optional)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs focus:border-slate-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">Gemini API Key</label>
                    {status?.hasGeminiKey && (
                      <span className="text-[11px] font-medium text-emerald-600">Set</span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder={status?.hasGeminiKey ? '••••••••' : 'Optional AI scripts'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-400 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">OpenAI API Key</label>
                    {status?.hasOpenaiKey && (
                      <span className="text-[11px] font-medium text-emerald-600">Set</span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={openaiKey}
                    onChange={(e) => setOpenaiKey(e.target.value)}
                    placeholder={status?.hasOpenaiKey ? '••••••••' : 'Optional AI scripts'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-400 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {msg && (
                <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
                  {msg}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save to .env
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
