import test from 'node:test';
import assert from 'node:assert/strict';
import { createResumeBackup, parseResumeBackup } from './resumeBackup.js';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const valid = value => typeof value?.id === 'string';

test('crea e importa respaldos sin alterar los CV', () => {
  const resumes = [{ id: 'cv-1', title: 'Mi CV' }];
  const backup = createResumeBackup(resumes);
  assert.deepEqual(parseResumeBackup(backup, valid), resumes);
});

test('rechaza archivos de respaldo inválidos', () => {
  assert.throws(() => parseResumeBackup({ resumes: [] }, valid), /copia de seguridad/);
});

test('importa el fixture local de Fredy cuando está disponible', { skip: !existsSync(resolve('local-fixtures/fredy-lucero.backup.json')) }, () => {
  const fixture = JSON.parse(readFileSync(resolve('local-fixtures/fredy-lucero.backup.json'), 'utf8'));
  const resumes = parseResumeBackup(fixture, value => typeof value?.id === 'string' && value.personal && Array.isArray(value.experience));
  assert.equal(resumes.length, 2);
  assert.equal(resumes[0].personal.name, 'Fredy Lucero');
  assert.equal(resumes[1].title, 'Fredy Lucero (prueba larga)');
});
