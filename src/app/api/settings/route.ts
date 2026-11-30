import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const MANAGED_KEYS = [
  'GOOGLE_TTS_API_KEY',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'GEMINI_API_KEY',
  'OPENAI_API_KEY',
  'EDGE_TTS_VOICE',
  'TTS_SPEED',
] as const;

function parseEnvFile(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    out[k] = v;
  }
  return out;
}

export async function GET() {
  try {
    const envPath = path.join(process.cwd(), '.env');
    let fileEnv: Record<string, string> = {};
    try {
      const raw = await fs.readFile(envPath, 'utf8');
      fileEnv = parseEnvFile(raw);
    } catch {
      // .env does not exist yet
    }

    const status = {
      hasGoogleTtsKey: Boolean(fileEnv.GOOGLE_TTS_API_KEY || process.env.GOOGLE_TTS_API_KEY),
      hasGoogleCredentials: Boolean(
        fileEnv.GOOGLE_APPLICATION_CREDENTIALS || process.env.GOOGLE_APPLICATION_CREDENTIALS
      ),
      hasGeminiKey: Boolean(fileEnv.GEMINI_API_KEY || process.env.GEMINI_API_KEY),
      hasOpenaiKey: Boolean(fileEnv.OPENAI_API_KEY || process.env.OPENAI_API_KEY),
      edgeVoice: fileEnv.EDGE_TTS_VOICE || process.env.EDGE_TTS_VOICE || 'en-US-AndrewNeural',
      ttsSpeed: Number(fileEnv.TTS_SPEED || process.env.TTS_SPEED || 1.1),
      googleCredentialsPath:
        fileEnv.GOOGLE_APPLICATION_CREDENTIALS || process.env.GOOGLE_APPLICATION_CREDENTIALS || '',
    };

    return NextResponse.json({ status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to read settings' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const envPath = path.join(process.cwd(), '.env');

    let existing: Record<string, string> = {};
    try {
      existing = parseEnvFile(await fs.readFile(envPath, 'utf8'));
    } catch {
      // new .env
    }

    for (const key of MANAGED_KEYS) {
      if (body[key] !== undefined) {
        const val = String(body[key]).trim();
        if (val === '') {
          delete existing[key];
          delete process.env[key];
        } else {
          existing[key] = val;
          process.env[key] = val;
        }
      }
    }

    const lines = [
      '# StickShorts Studio Local Environment Configuration',
      ...Object.entries(existing).map(([k, v]) => `${k}=${v}`),
      '',
    ];
    await fs.writeFile(envPath, lines.join('\n'), 'utf8');

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save .env settings' },
      { status: 500 }
    );
  }
}
