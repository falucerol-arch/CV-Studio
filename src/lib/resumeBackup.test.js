import test from 'node:test';
import assert from 'node:assert/strict';
import { createResumeBackup, parseResumeBackup } from './resumeBackup.js';

const valid = value => typeof value?.id === 'string';

test('crea e importa respaldos sin alterar los CV', () => {
  const resumes = [{ id: 'cv-1', title: 'Mi CV' }];
  const backup = createResumeBackup(resumes);
  assert.deepEqual(parseResumeBackup(backup, valid), resumes);
});

test('rechaza archivos de respaldo inválidos', () => {
  assert.throws(() => parseResumeBackup({ resumes: [] }, valid), /copia de seguridad/);
});
