import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createCanvaServer } from './canvaServer.js';

async function fixture(t, override = {}) {
  const calls = [];
  let clock = Date.now();
  const server = createCanvaServer({
    env: { FRONTEND_URL: 'http://localhost:5173/CV-Studio/', CANVA_CLIENT_ID: 'test-client', CANVA_CLIENT_SECRET: 'test-secret' },
    now: () => clock, wait: async () => {},
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith('/oauth/token')) return Response.json({ access_token: options.body.get('code') || 'refreshed', refresh_token: 'refresh', expires_in: 120 });
      if (url.includes('/designs?')) return Response.json({ items: [{ id: options.headers.Authorization }], continuation: 'next-page' });
      return Response.json({ job: { id: 'job', status: 'success', urls: ['https://example.com/export.pdf'] } });
    },
    ...override,
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}/api/canva/`;
  const client = () => {
    let cookie = '', csrf = '';
    const request = async (path, options = {}) => {
      const response = await fetch(base + path, { redirect: 'manual', ...options, headers: { Cookie: cookie, ...(options.method === 'POST' ? { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf } : {}), ...options.headers } });
      if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
      return response;
    };
    const status = async () => { const data = await (await request('status')).json(); csrf = data.csrfToken; return data; };
    const connect = async code => {
      await status();
      const auth = await request('connect'), state = new URL(auth.headers.get('location')).searchParams.get('state');
      const callback = await request(`callback?state=${state}&code=${code}`);
      assert.equal(new URL(callback.headers.get('location')).pathname, '/CV-Studio/');
      assert.equal(new URL(callback.headers.get('location')).searchParams.get('canva'), 'connected');
      await status();
    };
    return { request, status, connect };
  };
  return { client, calls, advance: ms => { clock += ms; } };
}

test('Canva sessions isolate tokens and disconnect only the current browser', async t => {
  const { client } = await fixture(t), a = client(), b = client();
  await a.connect('user-a'); await b.connect('user-b');
  assert.equal((await (await a.request('designs')).json()).items[0].id, 'Bearer user-a');
  assert.equal((await (await b.request('designs')).json()).items[0].id, 'Bearer user-b');
  assert.equal((await a.request('disconnect', { method: 'POST' })).status, 200);
  assert.equal((await a.status()).connected, false);
  assert.equal((await b.status()).connected, true);
});

test('rejects cross-origin mutations, missing CSRF, invalid JSON and large bodies', async t => {
  const { client } = await fixture(t), a = client();
  await a.connect('user');
  assert.equal((await a.request('disconnect', { method: 'POST', headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await a.request('disconnect', { method: 'POST', headers: { 'X-CSRF-Token': '' } })).status, 403);
  assert.equal((await a.request('export', { method: 'POST', body: '{' })).status, 400);
  assert.equal((await a.request('export', { method: 'POST', body: JSON.stringify({ designId: '../bad' }) })).status, 400);
  assert.equal((await a.request('export', { method: 'POST', body: JSON.stringify({ designId: 'x'.repeat(17000) }) })).status, 413);
  assert.equal((await a.status()).connected, true);
});

test('OAuth state is session-bound, expiring and single-use', async t => {
  const { client, advance, calls } = await fixture(t), a = client(), b = client();
  await a.status(); await b.status();
  const response = await a.request('connect'), state = new URL(response.headers.get('location')).searchParams.get('state');
  assert.equal(new URL((await b.request(`callback?state=${state}&code=stolen`)).headers.get('location')).searchParams.get('canva'), 'error');
  advance(11 * 60000);
  assert.equal(new URL((await a.request(`callback?state=${state}&code=old`)).headers.get('location')).searchParams.get('canva'), 'error');
  assert.equal(calls.length, 0);
  await a.connect('valid');
  assert.equal(new URL((await a.request(`callback?state=${state}&code=replay`)).headers.get('location')).searchParams.get('canva'), 'error');
});

test('forwards pagination, exports PDF and serializes concurrent token refresh', async t => {
  const { client, advance, calls } = await fixture(t), a = client();
  await a.connect('user');
  advance(70000);
  await Promise.all([a.request('designs?continuation=next-page'), a.request('designs')]);
  assert.equal(calls.filter(call => call.options.body?.get?.('grant_type') === 'refresh_token').length, 1);
  assert.ok(calls.some(call => call.url.includes('continuation=next-page')));
  const response = await a.request('export', { method: 'POST', body: JSON.stringify({ designId: 'DESIGN-1' }) });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).downloadUrl, 'https://example.com/export.pdf');
});

test('allows credentialed CORS only for configured frontend', async t => {
  const { client } = await fixture(t), a = client();
  const response = await a.request('status', { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.match(response.headers.get('set-cookie'), /HttpOnly/);
  assert.equal((await a.request('status', { headers: { Origin: 'https://other.example' } })).status, 403);
});
