import { NextResponse } from 'next/server';
import { listProjects, slugifyProjectName, writeScript, getProjectSummary } from '@/../lib/projects.mjs';
import { buildProjectScript } from '@/../lib/script-generator.mjs';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const projects = await listProjects();
    return NextResponse.json({ projects });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to list projects' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const topic = String(body.topic || '').trim();
    if (!topic) {
      return NextResponse.json({ error: 'Topic is required' }, { status: 400 });
    }

    const projectName = body.name
      ? slugifyProjectName(String(body.name))
      : slugifyProjectName(topic);
    const scriptText = String(body.scriptText || '');
    const sceneCount = Math.min(8, Math.max(7, Number(body.sceneCount) || 7));
    const useAI = body.useAI !== false;

    const scriptData = await buildProjectScript({
      topic,
      scriptText,
      sceneCount,
      useAI,
    });

    const saved = await writeScript(projectName, scriptData);
    const summary = await getProjectSummary(projectName);

    return NextResponse.json({ project: summary, script: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create project' },
      { status: 500 }
    );
  }
}
