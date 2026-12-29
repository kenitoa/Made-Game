import { open, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, relative } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT ?? 4173);
const ROOT = await realpath(fileURLToPath(new URL('.', import.meta.url)));
const SYSTEM = dirname(ROOT);
const ASSETS = new Map([
  ['/assets/prism-break.mp3', join(SYSTEM, 'Assets', 'prism-break.mp3')],
  ['/assets/prism-break.webp', join(dirname(SYSTEM), 'interface', 'Assets', 'prism-break.webp')],
]);
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
};

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new RangeError('PORT must be an integer from 0 to 65535.');
}

function staticPath(url) {
  const pathname = url.split('?', 1)[0];
  if (pathname === '/' || pathname === '/index.html') return join(ROOT, 'index.html');
  if (pathname === '/src/styles.css' || /^\/src\/[\w-]+\.mjs$/.test(pathname)) return join(ROOT, pathname.slice(1));
  return ASSETS.get(pathname) ?? null;
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!match || (!match[1] && !match[2]) || size === 0) return null;

  if (!match[1]) {
    const length = Number(match[2]);
    if (length === 0) return null;
    return { start: Math.max(size - length, 0), end: size - 1 };
  }

  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start < size && start <= end ? { start, end } : null;
}

async function serve(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const path = staticPath(request.url);
  if (!path) {
    response.writeHead(404).end();
    return;
  }

  let file;
  try {
    const resolvedPath = await realpath(path);
    if (relative(path, resolvedPath) !== '') {
      response.writeHead(404).end();
      return;
    }

    file = await open(resolvedPath, 'r');
    const stats = await file.stat();
    if (!stats.isFile()) {
      response.writeHead(404).end();
      return;
    }

    const { size } = stats;
    const headers = {
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Type': CONTENT_TYPES[extname(path)],
      'Content-Length': size,
    };
    const requestedRange = request.headers.range;
    const range = requestedRange ? byteRange(requestedRange, size) : null;
    if (requestedRange && !range) {
      response.writeHead(416, {
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes */${size}`,
      }).end();
      return;
    }

    if (range) {
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
      headers['Content-Length'] = range.end - range.start + 1;
    }
    response.writeHead(range ? 206 : 200, headers);
    if (request.method === 'HEAD' || size === 0) {
      response.end();
      return;
    }

    const stream = file.createReadStream(range ?? undefined);
    file = undefined;
    await pipeline(stream, response);
  } catch (error) {
    if (response.destroyed) return;
    if (response.headersSent) {
      response.destroy();
      return;
    }
    response.writeHead(error.code === 'ENOENT' || error.code === 'ENOTDIR' ? 404 : 500).end();
  } finally {
    await file?.close();
  }
}

const server = createServer(serve);
server.listen(PORT, HOST, () => {
  console.log(`MuWorld: http://${HOST}:${server.address().port}`);
});
