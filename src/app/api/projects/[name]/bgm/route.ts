import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { ensureProjectDirs, getProjectPaths, getProjectSummary } from '@/../lib/projects.mjs';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Audio file is required' }, { status: 400 });
    }

    const paths = await ensureProjectDirs(name);
    const targetPath = path.join(paths.audioDir, 'bgm.mp3');
    const arrayBuffer = await file.arrayBuffer();
    await fs.writeFile(targetPath, Buffer.from(arrayBuffer));

    const summary = await getProjectSummary(name);
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'BGM upload failed' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const paths = getProjectPaths(name);
    await fs.rm(path.join(paths.audioDir, 'bgm.mp3'), { force: true });
    const summary = await getProjectSummary(name);
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to remove BGM' },
      { status: 500 }
    );
  }
}
