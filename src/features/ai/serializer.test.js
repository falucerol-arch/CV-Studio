import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeResume, getTargets, readTarget } from './serializer.js';

test('serialization allowlist excludes identity, contact, image and imported metadata', () => {
  const result = serializeResume({
    personal: { name: 'PRIVATE_NAME', email: 'PRIVATE_EMAIL', phone: 'PRIVATE_PHONE', photo: 'PRIVATE_PHOTO', role: 'Developer', summary: 'Resumen' },
    experience: [{ company: 'PRIVATE_COMPANY', position: 'Engineer', description: 'Descripción', achievements: 'Logros' }],
    education: [{ degree: 'Degree', institution: 'PRIVATE_INSTITUTION' }],
    skills: { technical: ['JS', { secret: 'PRIVATE_SKILL' }], soft: ['Trabajo en equipo'] },
    imports: 'PRIVATE_IMPORT',
  });
  assert.doesNotMatch(result, /PRIVATE/);
  for (const text of ['Developer', 'Resumen', 'Engineer', 'Descripción', 'Logros', 'Degree', 'JS']) assert.ok(result.includes(text));
  assert.ok(serializeResume({ personal: { summary: 'x'.repeat(25000) } }).length > 24000, 'oversized input is rejected by API, never silently truncated');
});

test('experience targets select stable IDs and individual fields, never concatenate', () => {
  const cv = { id: 'cv1', experience: [{ id: 'a', description: 'First' }, { id: 'b', description: 'Second', achievements: 'Achievement' }] };
  const target = getTargets(cv, 'experience').find(x => x.itemId === 'b' && x.field === 'description');
  assert.equal(readTarget(cv, target), 'Second');
  assert.equal(readTarget({ ...cv, experience: [...cv.experience].reverse() }, target), 'Second');
  assert.equal(readTarget({ ...cv, experience: [cv.experience[0]] }, target), undefined);
  assert.deepEqual(getTargets({ ...cv, experience: [{ id: 'a' }, { id: 'a' }, {}] }, 'experience'), []);
  assert.deepEqual(getTargets({}, 'personal'), []);
  assert.deepEqual(getTargets(cv, 'skills'), []);
});
