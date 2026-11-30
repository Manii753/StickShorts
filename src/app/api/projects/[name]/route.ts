import fs from 'node:fs/promises';
import { NextResponse } from 'next/server';
import {
  fileExists,
  getProjectPaths,
  getProjectSummary,
  readScript,
  writeScript,
} from '@/../lib/projects.mjs';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const paths = getProjectPaths(name);

    if (!(await fileExists(paths.scriptJson))) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const [summary, script] = await Promise.all([
      getProjectSummary(name),
      readScript(name),
    ]);

    const promptsTxt = (await fileExists(paths.promptsTxt))
      ? await fs.readFile(paths.promptsTxt, 'utf8')
      : '';
    const audioManifest = (await fileExists(paths.audioManifest))
      ? JSON.parse(await fs.readFile(paths.audioManifest, 'utf8'))
      : null;
    const captionsAss = (await fileExists(paths.captionsAss))
      ? await fs.readFile(paths.captionsAss, 'utf8')
      : '';
    const captionsSrt = (await fileExists(paths.captionsSrt))
      ? await fs.readFile(paths.captionsSrt, 'utf8')
      : '';

    return NextResponse.json({
      summary,
      script,
      promptsTxt,
      audioManifest,
      captionsAss,
      captionsSrt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load project' },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const body = await req.json();
    const saved = await writeScript(name, body);
    const summary = await getProjectSummary(name);
    const paths = getProjectPaths(name);
    const promptsTxt = await fs.readFile(paths.promptsTxt, 'utf8');

    return NextResponse.json({ summary, script: saved, promptsTxt });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save script' },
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
    await fs.rm(paths.root, { recursive: true, force: true });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete project' },
      { status: 500 }
    );
  }
}
