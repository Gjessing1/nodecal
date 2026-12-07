process.env.CALDAV_BASEURL = process.env.CALDAV_BASEURL || 'http://localhost:5232/test';
process.env.CALDAV_USERNAME = process.env.CALDAV_USERNAME || 'test';
process.env.CALDAV_PASSWORD = process.env.CALDAV_PASSWORD || 'test';

const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nodecal-tokens-'));
process.env.NODECAL_TOKENS_FILE = path.join(dir, 'tokens.json');

const { it, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const tokens = require('../server/integrations/tokens');
const glanceRouter = require('../server/routes/glance');
const { bearerGate } = require('../server/middleware/bearer');

after(() => fs.rmSync(dir, { recursive: true, force: true }));

it('stores only a hash and shows the token once', () => {
  const created = tokens.createToken('Glance phone');
  const raw = fs.readFileSync(process.env.NODECAL_TOKENS_FILE, 'utf8');
  assert.ok(!raw.includes(created.token));
  const listed = tokens.listTokens().find((record) => record.id === created.id);
  assert.deepEqual(Object.keys(listed || {}).sort(), [
    'createdAt',
    'id',
    'label',
    'lastUsedAt',
    'scope',
  ]);
  assert.equal(listed?.label, 'Glance phone');
  assert.equal(listed?.scope, 'agenda');
});

it('verifies, stamps last use, and stops working once revoked', () => {
  const created = tokens.createToken('');
  assert.equal(tokens.verifyToken('ncl_wrong'), null);
  assert.equal(tokens.verifyToken(created.token)?.id, created.id);
  const listed = tokens.listTokens().find((record) => record.id === created.id);
  assert.ok(listed?.lastUsedAt);
  assert.equal(listed?.label, 'Integration');
  assert.equal(tokens.revokeToken(created.id), true);
  assert.equal(tokens.verifyToken(created.token), null);
  assert.equal(tokens.revokeToken(created.id), false);
});

it('answers the agenda only with a valid bearer token, never with a redirect', async () => {
  const created = tokens.createToken('route');
  const app = express();
  app.use('/api', glanceRouter);
  const server = app.listen(0);
  const address = /** @type {import('net').AddressInfo} */ (server.address());
  const url = `http://127.0.0.1:${address.port}/api/glance/agenda`;
  try {
    const missing = await fetch(url, { redirect: 'manual' });
    assert.equal(missing.status, 401);
    const wrong = await fetch(url, { headers: { Authorization: 'Bearer nope' } });
    assert.equal(wrong.status, 401);
    const ok = await fetch(url, { headers: { Authorization: `Bearer ${created.token}` } });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.ok(Array.isArray(body.events));
    assert.ok(body.generatedAt);
  } finally {
    server.close();
  }
});

it('keeps tokens from before scopes read-only, and only calendar asked for opens writes', () => {
  const legacy = tokens.createToken('old');
  const stored = JSON.parse(fs.readFileSync(process.env.NODECAL_TOKENS_FILE, 'utf8'));
  for (const record of stored.tokens) delete record.scope;
  fs.writeFileSync(process.env.NODECAL_TOKENS_FILE, JSON.stringify(stored));
  assert.equal(tokens.verifyToken(legacy.token)?.scope, 'agenda');
  assert.equal(tokens.createToken('x', 'admin').scope, 'agenda');
  assert.equal(tokens.createToken('x', 'calendar').scope, 'calendar');
});

it('lets only a calendar token past the gate, and only to events and tasks', async () => {
  const calendar = tokens.createToken('termate', 'calendar');
  const agenda = tokens.createToken('glance', 'agenda');
  const app = express();
  app.use('/api', bearerGate);
  // Stands in for the routes and for the session gate with BYPASS_AUTH=true:
  // whatever gets past the bearer gate is answered.
  app.use('/api', (req, res) => {
    res.json({ path: req.path, token: res.locals.integrationToken?.label ?? null });
  });
  const server = app.listen(0);
  const address = /** @type {import('net').AddressInfo} */ (server.address());
  const base = `http://127.0.0.1:${address.port}/api`;
  /** @param {string} path @param {string|undefined} auth */
  async function status(path, auth) {
    const headers = auth === undefined ? {} : { Authorization: auth };
    const res = await fetch(`${base}${path}`, { headers });
    return res.status;
  }
  try {
    assert.equal(await status('/settings', undefined), 200, 'no header: the cookie gate decides');
    assert.equal(await status('/events', `Bearer ${calendar.token}`), 200);
    assert.equal(await status('/tasks/abc/complete', `Bearer ${calendar.token}`), 200);
    assert.equal(await status('/calendars', `Bearer ${calendar.token}`), 200);
    assert.equal(await status('/nlp/parse-task', `Bearer ${calendar.token}`), 200);
    assert.equal(await status('/settings', `Bearer ${calendar.token}`), 403);
    assert.equal(await status('/integrations/tokens', `Bearer ${calendar.token}`), 403);
    assert.equal(await status('/eventsx', `Bearer ${calendar.token}`), 403);
    assert.equal(await status('/events', `Bearer ${agenda.token}`), 403);
    assert.equal(await status('/events', 'Bearer ncl_wrong'), 401);
    assert.equal(await status('/events', 'Basic Zm9vOmJhcg=='), 401);
    assert.equal(await status('/events', ''), 401, 'an empty header still needs a token');
  } finally {
    server.close();
  }
});

it('refuses a request that repeats the Authorization header', async () => {
  const calendar = tokens.createToken('termate', 'calendar');
  const app = express();
  app.use('/api', bearerGate);
  app.use('/api', (req, res) => res.json({ ok: true }));
  const server = app.listen(0);
  const address = /** @type {import('net').AddressInfo} */ (server.address());
  try {
    // fetch merges repeated headers, so write the request by hand.
    const net = require('net');
    const reply = await new Promise((resolve, reject) => {
      const socket = net.connect(address.port, '127.0.0.1', () => {
        socket.write(
          'GET /api/events HTTP/1.1\r\nHost: x\r\nConnection: close\r\n' +
            'Authorization: \r\n' +
            `Authorization: Bearer ${calendar.token}\r\n\r\n`,
        );
      });
      let data = '';
      socket.on('data', (chunk) => (data += chunk));
      socket.on('end', () => resolve(data));
      socket.on('error', reject);
    });
    assert.match(String(reply), /^HTTP\/1\.1 401/);
  } finally {
    server.close();
  }
});
