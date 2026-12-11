import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeWithSample, sampleResume, sampleResumeEn } from './sampleResume.js';

const empty = { personal: {}, experience: [], education: [], skills: {}, languages: [], certifications: [], projects: [] };

test('el ejemplo completo cubre los campos y marca sus elementos', () => {
  assert.equal(sampleResume.experience.length, 3);
  assert.equal(sampleResume.education.length, 2);
  assert.ok(sampleResume.skills.technical.length + sampleResume.skills.soft.length + sampleResume.skills.tools.length >= 8);
  assert.equal(sampleResume.languages.length, 3);
  assert.equal(sampleResume.certifications.length, 2);
  assert.equal(sampleResume.projects.length, 2);
  assert.ok(sampleResume.experience.every(item => item.isSample));
  assert.ok(sampleResume.education.every(item => item.isSample));
  assert.ok(sampleResume.skills.technical.every(item => item.isSample));
  assert.match(sampleResume.personal.email, /@ejemplo\.com$/);
  assert.match(sampleResumeEn.personal.summary, /Product designer/);
});

test('un CV vacío recibe todos los datos del ejemplo', () => {
  const { resume, sampleFields } = mergeWithSample(empty);
  assert.equal(resume.personal.name, 'Ana Martínez');
  assert.equal(resume.experience.length, 3);
  assert.equal(resume.projects.length, 2);
  assert.ok(sampleFields.includes('experience'));
  assert.ok(sampleFields.includes('personal.name'));
});

test('mezcla por campo y descarta listas con elementos vacíos', () => {
  const user = { ...empty, personal: { name: 'Mi nombre', email: '  ' }, experience: [{ id: 'empty', company: '', position: '' }], skills: { technical: [{ name: 'React' }] }, languages: [{ id: 'empty-language', name: '', level: '' }] };
  const { resume } = mergeWithSample(user);
  assert.equal(resume.personal.name, 'Mi nombre');
  assert.equal(resume.personal.email, sampleResume.personal.email);
  assert.equal(resume.experience.length, 3);
  assert.deepEqual(resume.skills.technical, user.skills.technical);
  assert.equal(resume.languages.length, 3);
});

test('un CV completo no usa contenido de ejemplo', () => {
  const user = { ...sampleResume, isSample: false, personal: { ...sampleResume.personal, name: 'Lucía Usuario', email: 'lucia@ejemplo.com' }, experience: [{ id: 'real', company: 'Empresa real', position: 'Cargo real' }], education: [{ id: 'real-edu', institution: 'Institución real', degree: 'Título real' }], skills: { technical: ['Una habilidad real'], soft: [], tools: [] }, languages: [{ id: 'real-lang', name: 'Francés', level: 'B2' }], certifications: [{ id: 'real-cert', name: 'Certificación real' }], projects: [{ id: 'real-project', name: 'Proyecto real' }], additional: 'Dato real' };
  const { resume, sampleFields } = mergeWithSample(user);
  assert.equal(resume.personal.name, 'Lucía Usuario');
  assert.equal(resume.experience[0].company, 'Empresa real');
  assert.equal(resume.languages[0].name, 'Francés');
  assert.equal(resume.additional, 'Dato real');
  assert.ok(!sampleFields.includes('personal.name'));
  assert.ok(!sampleFields.includes('experience'));
});

test('acepta el ejemplo en inglés', () => {
  const { resume } = mergeWithSample(empty, sampleResumeEn);
  assert.equal(resume.personal.role, 'Senior Product Designer');
  assert.equal(resume.languages[0].name, 'Spanish');
});
