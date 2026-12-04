import { NextResponse } from 'next/server';
import { readScript, writeScript } from '@/../lib/projects.mjs';
import { rebuildProjectCaptions } from '@/../lib/tts.mjs';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    const body = await req.json().catch(() => ({}));

    if (body.caption_style) {
      const script = await readScript(name);
      await writeScript(name, {
        ...script,
        caption_style: body.caption_style,
      });
    }

    const result = await rebuildProjectCaptions(name, body.caption_style, {
      captionClips: body.captionClips,
      updatedWords: body.updatedWords,
      captionOffsetSec: body.captionOffsetSec,
      retime: Boolean(body.retime),
    });
    return NextResponse.json({
      captionsAss: result.ass,
      captionsSrt: result.srt,
      style: result.style,
      audioManifest: result.manifest,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to rebuild captions' },
      { status: 500 }
    );
  }
}
