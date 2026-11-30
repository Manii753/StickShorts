import { NextResponse } from 'next/server';
import { getProjectSummary } from '@/../lib/projects.mjs';
import { renderProjectVideo } from '@/../lib/renderer.mjs';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const body = await req.json().catch(() => ({}));
    const logs: string[] = [];

    const result = await renderProjectVideo(name, {
      burnCaptions: body.burnCaptions,
      sfxVolume: body.sfxVolume !== undefined ? Number(body.sfxVolume) : undefined,
      bgmVolume: body.bgmVolume !== undefined ? Number(body.bgmVolume) : undefined,
      defaultAnimation: body.defaultAnimation || undefined,
      transition: body.transition || undefined,
      videoSettings: body.videoSettings || undefined,
      onProgress: (msg: string) => logs.push(msg),
    });

    const summary = await getProjectSummary(name);
    return NextResponse.json({ logs, result, summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Video render failed' },
      { status: 500 }
    );
  }
}
