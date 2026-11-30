import { NextResponse } from 'next/server';
import { generatePlaceholderImages } from '@/../lib/placeholders.mjs';
import { getProjectSummary } from '@/../lib/projects.mjs';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const body = await req.json().catch(() => ({}));
    const generated = await generatePlaceholderImages(name, {
      overwrite: Boolean(body.overwrite),
    });
    const summary = await getProjectSummary(name);
    return NextResponse.json({ generated, summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate placeholders' },
      { status: 500 }
    );
  }
}
