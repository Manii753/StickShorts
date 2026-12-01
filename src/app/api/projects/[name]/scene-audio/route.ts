import path from 'path';
import { NextResponse } from 'next/server';
import { clearCustomSceneAudio, saveCustomSceneAudio } from '@/../lib/tts.mjs';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const formData = await req.formData();
    const sceneNumber = Number(formData.get('scene_number'));
    const file = formData.get('file');

    if (!Number.isFinite(sceneNumber) || sceneNumber < 1) {
      return NextResponse.json({ error: 'Valid scene_number is required' }, { status: 400 });
    }
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'Audio file is required' }, { status: 400 });
    }

    const origExt = path.extname(file.name) || '.mp3';
    const inputBuffer = Buffer.from(await file.arrayBuffer());
    const result = await saveCustomSceneAudio(name, sceneNumber, inputBuffer, origExt);

    return NextResponse.json({
      ok: true,
      duration: result.duration,
      audioManifest: result.manifest,
      captionsAss: result.ass,
      captionsSrt: result.srt,
      script: result.script,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to upload custom scene audio' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const url = new URL(req.url);
    const sceneNumber = Number(url.searchParams.get('scene_number'));

    if (!Number.isFinite(sceneNumber) || sceneNumber < 1) {
      return NextResponse.json({ error: 'Valid scene_number is required' }, { status: 400 });
    }

    const script = await clearCustomSceneAudio(name, sceneNumber);
    return NextResponse.json({ ok: true, script });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to revert scene audio' },
      { status: 500 }
    );
  }
}
