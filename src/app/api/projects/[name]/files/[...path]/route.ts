import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getProjectPaths } from '@/../lib/projects.mjs';

export const dynamic = 'force-dynamic';

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ass': 'text/plain; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
};

const STREAMABLE_EXTS = new Set(['.mp4', '.m4v', '.mov', '.webm', '.mkv', '.mp3']);

export async function GET(
  req: Request,
  context: { params: Promise<{ name: string; path: string[] }> }
) {
  try {
    const { name, path: segments } = await context.params;
    const projectPaths = getProjectPaths(name);

    const safeRel = segments.join('/');
    if (!safeRel || safeRel.includes('..')) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 });
    }

    const resolved = path.resolve(projectPaths.root, ...segments);
    if (!resolved.startsWith(path.resolve(projectPaths.root) + path.sep)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    let stat;
    try {
      stat = await fsp.stat(resolved);
    } catch {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    if (!stat.isFile()) {
      return NextResponse.json({ error: 'Not a file' }, { status: 400 });
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_MAP[ext] || 'application/octet-stream';
    const fileSize = stat.size;
    const rangeHeader = req.headers.get('range');

    if (rangeHeader && STREAMABLE_EXTS.has(ext)) {
      const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(fileSize - 1, Number(match[2])) : fileSize - 1;
        const chunkSize = end - start + 1;
        const stream = fs.createReadStream(resolved, { start, end });

        return new NextResponse(stream as unknown as ReadableStream, {
          status: 206,
          headers: {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkSize),
            'Content-Type': contentType,
            'Cache-Control': 'no-store',
          },
        });
      }
    }

    const data = await fsp.readFile(resolved);
    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(fileSize),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to serve file' },
      { status: 500 }
    );
  }
}
