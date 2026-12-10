import test from 'node:test';
import assert from 'node:assert/strict';
import { getAiSession, runAiOperation } from './api.js';

const validSession = () => ({ contractVersion: 1, authenticated: true, aiAuthorized: true, processingAllowed: true, privacyPolicyVersion: '2026-12', csrfToken: 'a'.repeat(32), expiresAt: new Date(Date.now() + 60000).toISOString() });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });

test('session 404 and malformed/anonymous sessions fail closed', async t => {
  for (const [value, status] of [[{}, 404], [{}, 200], [{ ...validSession(), authenticated: false }, 200], [{ ...validSession(), expiresAt: '2000-01-01' }, 200]]) {
    t.mock.method(globalThis, 'fetch', async () => json(value, status));
    await assert.rejects(getAiSession(), /bloqueada/);
    t.mock.restoreAll();
  }
});

test('fabricated sessions, unsupported endpoints and absent consent never fetch', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected'); });
  await assert.rejects(runAiOperation('improve', { consent: true }, undefined, validSession()), /sesión real/);
  await assert.rejects(runAiOperation('translate', {}, undefined, validSession()), /no disponible/);
  assert.equal(mock.mock.callCount(), 0);
});

test('authenticated users without AI scope, provider approval or privacy version remain blocked', async t => {
  for (const flags of [
    { aiAuthorized: false }, { aiAuthorized: undefined }, { aiAuthorized: 'true' },
    { processingAllowed: false }, { processingAllowed: undefined }, { processingAllowed: 1 },
    { privacyPolicyVersion: '' }, { privacyPolicyVersion: '  ' }, { privacyPolicyVersion: undefined },
  ]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => json({ ...validSession(), ...flags }));
    await assert.rejects(getAiSession(), /bloqueada/);
    assert.equal(mock.mock.callCount(), 1);
    assert.equal(mock.mock.calls[0].arguments[0], '/api/auth/session');
    t.mock.restoreAll();
  }
});

test('verified session uses same-origin cookies, CSRF and minimal payload; never bearer', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return url === '/api/auth/session' ? json(validSession()) : json({ operation: 'improve', data: { improved: 'Mejor', changes: [] } });
  });
  const session = await getAiSession();
  const controller = new AbortController();
  await assert.rejects(runAiOperation('improve', { consent: false }, undefined, session), /consentimiento/);
  await runAiOperation('improve', { consent: true, resume: 'Full CV', text: 'Selected field', jobDescription: 'Unneeded', secret: 'excluded' }, controller.signal, session);
  assert.equal(calls[0].options.credentials, 'same-origin');
  assert.equal(calls[0].options.cache, 'no-store');
  const { options } = calls[1];
  assert.equal(options.credentials, 'same-origin');
  assert.equal(options.redirect, 'error');
  assert.equal(options.signal, controller.signal);
  assert.equal(options.headers['X-CSRF-Token'], 'a'.repeat(32));
  assert.equal(options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(options.body), { consent: true, resume: 'Selected field', text: 'Selected field' });
});

test('reject malformed output and invalidate a rejected session', async t => {
  let status = 200;
  t.mock.method(globalThis, 'fetch', async url => url === '/api/auth/session' ? json(validSession()) : json({ operation: 'ats', data: { score: 101 } }, status));
  const session = await getAiSession();
  const payload = { consent: true, resume: 'CV' };
  await assert.rejects(runAiOperation('ats', payload, undefined, session), /inválida/);
  status = 403;
  await assert.rejects(runAiOperation('ats', payload, undefined, session), /CSRF/);
  await assert.rejects(runAiOperation('ats', payload, undefined, session), /sesión real/);
});

test('six supported operations enforce actual backend schemas and input limits', async t => {
  let result;
  t.mock.method(globalThis, 'fetch', async url => url === '/api/auth/session' ? json(validSession()) : json(result));
  const session = await getAiSession();
  const outputs = {
    analyze: { summary: 'Resumen', strengths: [], gaps: [], suggestions: ['Revisar'] },
    improve: { improved: 'Texto', changes: [] }, experience: { improved: 'Texto', changes: [] },
    correct: { improved: 'Texto', changes: [] },
    ats: { score: 75, matches: [], missing: [], recommendations: [] },
    adapt: { summary: 'Adaptación', keywords: [], changes: [], warnings: [] },
  };
  for (const [operation, data] of Object.entries(outputs)) {
    result = { operation, data };
    assert.deepEqual(await runAiOperation(operation, { consent: true, resume: 'CV', text: 'Campo', jobDescription: 'Oferta' }, undefined, session), result);
  }
  await assert.rejects(runAiOperation('adapt', { consent: true, resume: 'CV' }, undefined, session), /oferta/);
  await assert.rejects(runAiOperation('analyze', { consent: true, resume: 'x'.repeat(24001) }, undefined, session), /24000/);
  await assert.rejects(runAiOperation('analyze', { consent: true, resume: '漢'.repeat(24000) }, undefined, session), /64000/);
});

test('abort signal propagates without treating cancellation as successful output', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/auth/session') return json(validSession());
    options.signal.throwIfAborted();
  });
  const session = await getAiSession();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runAiOperation('analyze', { consent: true, resume: 'CV' }, controller.signal, session), { name: 'AbortError' });
});
