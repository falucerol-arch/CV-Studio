const text = value => typeof value === 'string' ? value : '';
const rows = value => Array.isArray(value) ? value : [];

// Explicit allowlist: never serialize contact details, photos, imports or metadata.
export function serializeResume(cv = {}) {
  return [
    `Puesto: ${text(cv.personal?.role)}`,
    `Resumen: ${text(cv.personal?.summary)}`,
    ...rows(cv.experience).map(x => `Experiencia: ${text(x.position)}. ${text(x.description)} ${text(x.achievements)}`),
    `Habilidades: ${rows(cv.skills?.technical).filter(x => typeof x === 'string').join(', ')}; ${rows(cv.skills?.soft).filter(x => typeof x === 'string').join(', ')}`,
    ...rows(cv.education).map(x => `Educación: ${text(x.degree)}`),
  ].join('\n');
}

export function getTargets(cv, section) {
  if (!cv?.id) return [];
  if (section === 'personal') return [{ section, field: 'summary', label: 'Resumen profesional' }];
  if (section !== 'experience') return [];
  return rows(cv.experience).filter(x => x.id && cv.experience.filter(y => y.id === x.id).length === 1).flatMap(x =>
    ['description', 'achievements'].map(field => ({ section, itemId: x.id, field, label: `${text(x.position) || 'Experiencia'} · ${field === 'description' ? 'Descripción' : 'Logros'}` })));
}

export function readTarget(cv, target) {
  if (target?.section === 'personal' && target.field === 'summary') return text(cv.personal?.summary);
  if (target?.section !== 'experience' || !['description', 'achievements'].includes(target.field)) return undefined;
  const matches = rows(cv.experience).filter(x => x.id === target.itemId);
  return matches.length === 1 ? text(matches[0][target.field]) : undefined;
}
