import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'ledger.json');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || 'localhost';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readBody(req, maxBytes = 5 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new Error('Payload too large');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function handleApi(req, res, pathname) {
  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, timestamp: new Date().toISOString() });
  }

  if (pathname === '/api/state' && req.method === 'GET') {
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf8');
      const data = JSON.parse(raw);
      return sendJson(res, 200, { exists: true, data });
    } catch (error) {
      if (error.code === 'ENOENT') {
        return sendJson(res, 200, { exists: false, data: null });
      }
      return sendJson(res, 500, { error: 'Failed to read ledger state' });
    }
  }

  if (pathname === '/api/state' && req.method === 'PUT') {
    try {
      const raw = await readBody(req);
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        !Array.isArray(parsed.supplies) ||
        !Array.isArray(parsed.transactions) ||
        !Array.isArray(parsed.revisions)
      ) {
        return sendJson(res, 400, { error: 'Invalid ledger state payload' });
      }
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmpFile = `${DATA_FILE}.tmp`;
      await fs.writeFile(tmpFile, JSON.stringify(parsed, null, 2), 'utf8');
      await fs.rename(tmpFile, DATA_FILE);
      return sendJson(res, 200, { ok: true, savedAt: new Date().toISOString() });
    } catch (error) {
      return sendJson(res, 400, { error: error.message || 'Invalid JSON body' });
    }
  }

  return sendJson(res, 404, { error: 'API route not found' });
}

async function serveStatic(req, res, pathname) {
  const cleanPath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let filePath = resolved;
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  } catch {
    try {
      const indexHtml = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(indexHtml);
    } catch {
      res.writeHead(404);
      res.end('Not Found');
    }
  }
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url.pathname);
      return;
    }
    await serveStatic(req, res, url.pathname);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`GrainLedger server running at http://${HOST}:${PORT}`);
  });
}
