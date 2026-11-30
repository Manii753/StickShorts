import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { ensureProjectDirs, getProjectSummary } from '@/../lib/projects.mjs';

export const dynamic = 'force-dynamic';

const ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];

async function saveSceneImage(imagesDir: string, sceneNumber: number, file: File) {
  const origExt = path.extname(file.name).toLowerCase();
  const ext = ALLOWED_EXTS.includes(origExt) ? origExt : '.png';

  for (const oldExt of ALLOWED_EXTS) {
    const oldPath = path.join(imagesDir, `scene_${sceneNumber}${oldExt}`);
    await fs.rm(oldPath, { force: true });
  }

  const targetPath = path.join(imagesDir, `scene_${sceneNumber}${ext}`);
  const arrayBuffer = await file.arrayBuffer();
  await fs.writeFile(targetPath, Buffer.from(arrayBuffer));
  return `scene_${sceneNumber}${ext}`;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const formData = await req.formData();
    const paths = await ensureProjectDirs(name);

    const bulkFiles = formData.getAll('files').filter((f): f is File => f instanceof File);
    if (bulkFiles.length > 0) {
      const uploaded: string[] = [];
      for (let idx = 0; idx < bulkFiles.length; idx++) {
        const file = bulkFiles[idx];
        const match = /(\d+)/.exec(file.name);
        const sceneNum = match ? Number(match[1]) : idx + 1;
        if (sceneNum >= 1) {
          uploaded.push(await saveSceneImage(paths.imagesDir, sceneNum, file));
        }
      }
      const summary = await getProjectSummary(name);
      return NextResponse.json({ ok: true, uploaded, summary });
    }

    const sceneNumber = Number(formData.get('scene_number'));
    const file = formData.get('file');

    if (!Number.isInteger(sceneNumber) || sceneNumber < 1) {
      return NextResponse.json({ error: 'Valid scene_number is required' }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Image file is required' }, { status: 400 });
    }

    const filename = await saveSceneImage(paths.imagesDir, sceneNumber, file);
    const summary = await getProjectSummary(name);
    return NextResponse.json({
      ok: true,
      filename,
      summary,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to upload image' },
      { status: 500 }
    );
  }
}
