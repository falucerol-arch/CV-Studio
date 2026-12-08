import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';
import { sanitizeDocumentHtml } from './documentHtml.js';
import { createAutosave } from './autosave.js';
import { readCollection } from '../hooks/useLocalCollection.js';

test('Word HTML removes executable content while retaining formatting and images', () => {
  const window = new JSDOM('').window;
  const clean = sanitizeDocumentHtml('<p><strong>Perfil</strong><a href="javascript:alert(1)">Enlace</a><img src="data:image/png;base64,AAAA" onerror="alert(1)"></p><script>alert(1)</script><iframe srcdoc="bad"></iframe>', createDOMPurify(window));
  assert.match(clean, /<strong>Perfil<\/strong>/);
  assert.match(clean, /data:image\/png/);
  assert.doesNotMatch(clean, /javascript:|onerror|script|iframe/);
  window.close();
});

test('autosave flushes the latest edit on exit and serializes writes', async () => {
  const writes = [], states = [];
  const saver = createAutosave(async value => { writes.push(value); }, { delay: 10000, onStatus: state => states.push(state) });
  saver.schedule('first'); saver.schedule('latest');
  await saver.flush();
  saver.schedule('after'); await saver.flush();
  assert.deepEqual(writes, ['latest', 'after']);
  assert.equal(states.at(-1), 'saved');
});

test('failed autosave remains retryable and never reports success', async () => {
  let fail = true;
  const states = [];
  const saver = createAutosave(async () => { if (fail) throw new Error('Quota'); }, { delay: 10000, onStatus: state => states.push(state) });
  saver.schedule({ id: 'resume' });
  await assert.rejects(saver.flush());
  assert.equal(states.at(-1), 'error');
  fail = false;
  await saver.flush();
  assert.equal(states.at(-1), 'saved');
});

test('malformed stored collections are rejected rather than overwritten', () => {
  const storage = { getItem: () => '{"broken":true}' };
  assert.throws(() => readCollection('cvstudio-resumes', () => true, storage));
});
