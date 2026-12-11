import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createAppServer } from '../server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, '..', 'data', 'ledger.json');

function invokeServer(server, { method = 'GET', url = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = new Readable({
      read() {
        if (body !== null) {
          this.push(typeof body === 'string' ? body : JSON.stringify(body));
        }
        this.push(null);
      },
    });
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:3000', ...headers };

    const chunks = [];
    let statusCode = 200;
    let responseHeaders = {};

    const res = new Writable({
      write(chunk, _encoding, cb) {
        chunks.push(Buffer.from(chunk));
        cb();
      },
    });
    res.writeHead = (code, hdrs = {}) => {
      statusCode = code;
      responseHeaders = { ...responseHeaders, ...hdrs };
      return res;
    };
    res.setHeader = (k, v) => {
      responseHeaders[k] = v;
    };
    res.on('finish', () => {
      resolve({
        status: statusCode,
        headers: responseHeaders,
        text: Buffer.concat(chunks).toString('utf8'),
      });
    });
    res.on('error', reject);

    server.emit('request', req, res);
  });
}

test('HTTP server serves app shell and persists /api/state cleanly', async (t) => {
  let previousData = null;
  let hadPrevious = false;
  try {
    previousData = await fs.readFile(DATA_FILE, 'utf8');
    hadPrevious = true;
  } catch {
    hadPrevious = false;
  }

  t.after(async () => {
    if (hadPrevious) {
      await fs.writeFile(DATA_FILE, previousData, 'utf8');
    } else {
      await fs.rm(DATA_FILE, { force: true });
    }
  });

  const server = createAppServer();

  const healthRes = await invokeServer(server, { url: '/api/health' });
  assert.equal(healthRes.status, 200);
  assert.equal(JSON.parse(healthRes.text).ok, true);

  const htmlRes = await invokeServer(server, { url: '/' });
  assert.equal(htmlRes.status, 200);
  assert.match(htmlRes.text, /GrainLedger/);

  const cssRes = await invokeServer(server, { url: '/styles.css' });
  assert.equal(cssRes.status, 200);
  assert.match(cssRes.text, /--accent:/);

  const testState = {
    supplies: [{ id: 's1', farmerName: 'Test Farmer' }],
    transactions: [],
    revisions: [{ id: 'r1', revisionNumber: 1 }],
    nextRevisionNumber: 2,
  };

  const putRes = await invokeServer(server, {
    method: 'PUT',
    url: '/api/state',
    headers: { 'content-type': 'application/json' },
    body: testState,
  });
  assert.equal(putRes.status, 200);
  assert.equal(JSON.parse(putRes.text).ok, true);

  const getRes = await invokeServer(server, { url: '/api/state' });
  assert.equal(getRes.status, 200);
  const got = JSON.parse(getRes.text);
  assert.equal(got.exists, true);
  assert.deepEqual(got.data, testState);
});
