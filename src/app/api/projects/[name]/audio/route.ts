import fs from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { fileExists, getProjectPaths, getProjectSummary } from '@/../lib/projects.mjs';
import { generateProjectAudio } from '@/../lib/tts.mjs';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const body = await req.json().catch(() => ({}));
    const logs: string[] = [];
    const generateCaptions = body.generateCaptions !== false;

    const manifest = await generateProjectAudio(name, {
      provider: body.provider || 'auto',
      voice: body.voice || undefined,
      speed: body.speed ? Number(body.speed) : undefined,
      pitchHz: body.pitchHz !== undefined ? Number(body.pitchHz) : undefined,
      generateCaptions,
      onProgress: (msg: string) => logs.push(msg),
    });

    const paths = getProjectPaths(name);
    const [summary, captionsAss, captionsSrt] = await Promise.all([
      getProjectSummary(name),
      (await fileExists(paths.captionsAss)) ? fs.readFile(paths.captionsAss, 'utf8') : Promise.resolve(''),
      (await fileExists(paths.captionsSrt)) ? fs.readFile(paths.captionsSrt, 'utf8') : Promise.resolve(''),
    ]);

    return NextResponse.json({
      logs,
      manifest,
      summary,
      captionsAss,
      captionsSrt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Audio generation failed' },
      { status: 500 }
    );
  }
}
