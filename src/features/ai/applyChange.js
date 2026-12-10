// Compare-and-set a single allowlisted field; never interpret model output as a path.
export function applyAiChange(resumes, activeId, section, text, context) {
  if (typeof text !== 'string' || text.length > 24000 || context?.contractVersion !== 1 ||
      context.cvId !== activeId || context.section !== section ||
      !['apply', 'undo'].includes(context.action)) return null;
  const matches = resumes.filter(cv => cv.id === activeId);
  if (matches.length !== 1) return null;
  const cv = matches[0], target = context.target;
  let next;
  if (target?.section === 'personal' && section === 'personal' && target.field === 'summary') {
    if ((cv.personal.summary || '') !== context.expectedText) return null;
    next = { ...cv, personal: { ...cv.personal, summary: text } };
  } else if (target?.section === 'experience' && section === 'experience' &&
      typeof target.itemId === 'string' && target.itemId &&
      ['description', 'achievements'].includes(target.field)) {
    const items = cv.experience.filter(item => item.id === target.itemId);
    if (items.length !== 1 || (items[0][target.field] || '') !== context.expectedText) return null;
    next = { ...cv, experience: cv.experience.map(item => item.id === target.itemId ? { ...item, [target.field]: text } : item) };
  } else return null;
  return resumes.map(item => item === cv ? { ...next, updated: new Date().toISOString() } : item);
}
