import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createBlankState,
  createSeedState,
  sanitizeLedgerState,
} from './public/js/ledgerEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_STATE_FILE = path.join(__dirname, 'data', 'ledger.json');
const MAX_BODY_BYTES = 10 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export function writeLedgerState(stateFile, state) {
  const dir = path.dirname(stateFile);
  fs.mkdirSync(dir, { recursive: true });
  const sanitized = sanitizeLedgerState(state);
  sanitized.meta.updatedAt = new Date().toISOString();
  const tmpFile = `${stateFile}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(sanitized, null, 2), 'utf8');
  fs.renameSync(tmpFile, stateFile);
  return sanitized;
}

export function readLedgerState(stateFile, { seed = true } = {}) {
  if (!fs.existsSync(stateFile)) {
    const initial = seed ? createSeedState() : createBlankState();
    return writeLedgerState(stateFile, initial);
  }
  const rawText = fs.readFileSync(stateFile, 'utf8').trim();
  if (!rawText) {
    const initial = seed ? createSeedState() : createBlankState();
    return writeLedgerState(stateFile, initial);
  }
  const parsed = JSON.parse(rawText);
  return sanitizeLedgerState(parsed);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text.trim()) {
        reject(Object.assign(new Error('Request body is empty'), { statusCode: 400 }));
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

export function createServer({
  stateFile = DEFAULT_STATE_FILE,
  publicDir = DEFAULT_PUBLIC_DIR,
  seed = true,
} = {}) {
  // Ensure initial state file exists at startup
  readLedgerState(stateFile, { seed });

  const requestHandler = async (req, res) => {
    const urlObj = new URL(req.url || '/', `http://${req.headers?.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    if (pathname === '/api/health' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, app: 'GrainLedger', storage: 'json-file' });
      return;
    }

    if (pathname === '/api/state') {
      if (req.method === 'GET') {
        try {
          const state = readLedgerState(stateFile, { seed });
          sendJson(res, 200, state);
        } catch (err) {
          sendJson(res, 500, { error: err.message || 'Failed to read ledger state' });
        }
        return;
      }

      if (req.method === 'PUT' || req.method === 'POST') {
        try {
          const body = await readJsonBody(req);
          const saved = writeLedgerState(stateFile, body);
          sendJson(res, 200, saved);
        } catch (err) {
          sendJson(res, err.statusCode || 400, {
            error: err.message || 'Invalid ledger state payload',
          });
        }
        return;
      }

      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'API endpoint not found' });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    let relPath = '/';
    try {
      relPath = decodeURIComponent(pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    if (relPath === '/') {
      relPath = '/index.html';
    }

    const resolvedPublicDir = path.resolve(publicDir);
    const candidatePath = path.resolve(resolvedPublicDir, `.${relPath}`);
    if (
      candidatePath !== resolvedPublicDir &&
      !candidatePath.startsWith(`${resolvedPublicDir}${path.sep}`)
    ) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let targetFile = candidatePath;
    if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
      targetFile = path.join(resolvedPublicDir, 'index.html');
    }

    const ext = path.extname(targetFile).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    try {
      const content = fs.readFileSync(targetFile);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(content);
      }
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
  };

  const server = http.createServer(requestHandler);
  return { server, requestHandler, stateFile };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || '127.0.0.1';
  const { server } = createServer();

  server.listen(PORT, HOST, () => {
    console.log(`GrainLedger running at http://${HOST}:${PORT}`);
  });
}
