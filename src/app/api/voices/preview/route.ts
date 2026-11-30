import { NextResponse } from 'next/server';
import { synthesizeVoicePreview } from '@/../lib/tts.mjs';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const audioBuffer = await synthesizeVoicePreview({
      provider: body.provider || 'edge',
      voice: body.voice,
      speed: body.speed ? Number(body.speed) : 1.1,
      pitchHz: body.pitchHz !== undefined ? Number(body.pitchHz) : undefined,
      text: body.text || 'Hey! This is how your stick-figure story will sound.',
    });

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(audioBuffer.length),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Voice preview failed' },
      { status: 500 }
    );
  }
}
