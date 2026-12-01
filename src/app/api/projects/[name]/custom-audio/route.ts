import path from 'path';
import { NextResponse } from 'next/server';
import { saveCustomTrackAudio, updateCustomTrackClips } from '@/../lib/tts.mjs';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const formData = await req.formData();
    const file = formData.get('file');
    const startRaw = formData.get('start');
    const startTime = startRaw !== null ? Number(startRaw) : 0;

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'Audio file is required' }, { status: 400 });
    }

    const origExt = path.extname(file.name) || '.mp3';
    const label = path.basename(file.name, origExt) || 'My Audio';
    const inputBuffer = Buffer.from(await file.arrayBuffer());
    const result = await saveCustomTrackAudio(
      name,
      inputBuffer,
      label,
      origExt,
      Number.isFinite(startTime) ? startTime : 0
    );

    return NextResponse.json({
      ok: true,
      clip: result.clip,
      audioManifest: result.manifest,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to upload custom audio clip' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const body = await req.json().catch(() => ({}));
    if (!Array.isArray(body.custom_audio_clips)) {
      return NextResponse.json({ error: 'custom_audio_clips array is required' }, { status: 400 });
    }

    const manifest = await updateCustomTrackClips(name, body.custom_audio_clips);
    return NextResponse.json({
      ok: true,
      audioManifest: manifest,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update custom audio clips' },
      { status: 500 }
    );
  }
}
