const sampleId = (prefix, index) => `sample-${prefix}-${index}`;

const esExperience = [
  { id: sampleId('experience', 1), isSample: true, position: 'Diseñadora senior de producto', company: 'Nube Clara', start: '2022-03', end: '2025-01', description: 'Diseñé productos digitales accesibles para equipos de educación y servicios públicos.', achievements: '• Aumenté la activación de usuarios un 28 % mediante investigación y pruebas.\n• Coordiné un sistema de diseño adoptado por 5 equipos.\n• Reduje el tiempo de entrega de prototipos en un 35 %.' },
  { id: sampleId('experience', 2), isSample: true, position: 'Diseñadora UX', company: 'Estudio Norte', start: '2019-06', end: '2022-02', description: 'Convertí necesidades de negocio y usuarios en experiencias web y móviles claras.', achievements: '• Lideré 18 sesiones de entrevistas y pruebas de usabilidad.\n• Mejoré la conversión del registro en un 22 %.\n• Documenté patrones reutilizables para producto e ingeniería.' },
  { id: sampleId('experience', 3), isSample: true, position: 'Diseñadora visual', company: 'Taller Abierto', start: '2017-01', end: '2019-05', description: 'Creé identidades visuales y piezas digitales para organizaciones en crecimiento.', achievements: '• Desarrollé 12 identidades de marca.\n• Organicé entregables para tres lanzamientos simultáneos.\n• Presenté propuestas a clientes y equipos directivos.' },
];
const enExperience = [
  { id: sampleId('experience-en', 1), isSample: true, position: 'Senior Product Designer', company: 'Clear Cloud', start: '2022-03', end: '2025-01', description: 'Designed accessible digital products for education and public-service teams.', achievements: '• Increased user activation by 28% through research and testing.\n• Coordinated a design system adopted by 5 teams.\n• Reduced prototype delivery time by 35%.' },
  { id: sampleId('experience-en', 2), isSample: true, position: 'UX Designer', company: 'North Studio', start: '2019-06', end: '2022-02', description: 'Turned business and user needs into clear web and mobile experiences.', achievements: '• Led 18 interview and usability-testing sessions.\n• Improved sign-up conversion by 22%.\n• Documented reusable patterns for product and engineering.' },
  { id: sampleId('experience-en', 3), isSample: true, position: 'Visual Designer', company: 'Open Workshop', start: '2017-01', end: '2019-05', description: 'Created visual identities and digital assets for growing organizations.', achievements: '• Developed 12 brand identities.\n• Organized deliverables for three simultaneous launches.\n• Presented proposals to clients and leadership teams.' },
];

const makeResume = (english = false) => english ? {
  id: 'sample-resume-en', isSample: true, title: 'Sample resume', template: 'professional',
  personal: { isSample: true, name: 'Ana Martínez', role: 'Senior Product Designer', email: 'ana.martinez@ejemplo.com', phone: '+502 5555 0101', address: 'Zona 4', location: 'Guatemala City', linkedin: 'linkedin.com/in/ana-martinez', github: 'github.com/ana-martinez', website: 'ana-martinez.ejemplo.com', photo: '', summary: 'Product designer with 8+ years of experience creating useful, accessible digital products.\nI connect research, strategy and visual design to solve complex problems.\nI work closely with multidisciplinary teams from discovery to launch.' },
  experience: enExperience,
  education: [{ id: sampleId('education-en', 1), isSample: true, degree: 'Master of Human-Computer Interaction', institution: 'Universidad del Valle', start: '2018', end: '2020' }, { id: sampleId('education-en', 2), isSample: true, degree: 'Bachelor of Visual Communication', institution: 'Universidad Rafael Landívar', start: '2012', end: '2016' }],
  skills: { technical: ['Product strategy', 'UX research', 'Design systems', 'Figma'].map((name, i) => ({ name, isSample: true, id: sampleId('skill-en', i) })), soft: ['Facilitation', 'Clear communication', 'Mentoring'].map((name, i) => ({ name, isSample: true, id: sampleId('soft-en', i) })), tools: [{ name: 'FigJam', isSample: true, id: sampleId('tool-en', 1) }] },
  languages: [{ id: sampleId('language-en', 1), isSample: true, name: 'Spanish', level: 'Native' }, { id: sampleId('language-en', 2), isSample: true, name: 'English', level: 'Advanced (C1)' }, { id: sampleId('language-en', 3), isSample: true, name: 'Portuguese', level: 'Intermediate (B1)' }],
  certifications: [{ id: sampleId('cert-en', 1), isSample: true, name: 'Google UX Design Certificate', issuer: 'Google', date: '2021' }, { id: sampleId('cert-en', 2), isSample: true, name: 'Accessibility for Designers', issuer: 'Deque University', date: '2023' }],
  projects: [{ id: sampleId('project-en', 1), isSample: true, name: 'Civic access portal', description: 'A simpler way to find public services.', technologies: 'Figma, Research', url: 'https://portal.ejemplo.com', results: 'Used by 40,000 people' }, { id: sampleId('project-en', 2), isSample: true, name: 'Open design system', description: 'A shared interface language for a growing product team.', technologies: 'Figma, Storybook', url: 'https://sistema.ejemplo.com', results: '120 documented components' }],
  badges: [], awards: [], volunteering: [], references: [], additional: 'Available for remote collaboration.'
} : {
  id: 'sample-resume-es', isSample: true, title: 'Currículum de ejemplo', template: 'professional',
  personal: { isSample: true, name: 'Ana Martínez', role: 'Diseñadora senior de producto', email: 'ana.martinez@ejemplo.com', phone: '+502 5555 0101', address: 'Zona 4', location: 'Ciudad de Guatemala', linkedin: 'linkedin.com/in/ana-martinez', github: 'github.com/ana-martinez', website: 'ana-martinez.ejemplo.com', photo: '', summary: 'Diseñadora de producto con más de 8 años creando productos digitales útiles y accesibles.\nConecto investigación, estrategia y diseño visual para resolver problemas complejos.\nTrabajo con equipos multidisciplinarios desde el descubrimiento hasta el lanzamiento.' },
  experience: esExperience,
  education: [{ id: sampleId('education', 1), isSample: true, degree: 'Maestría en Interacción Humano-Computadora', institution: 'Universidad del Valle', start: '2018', end: '2020' }, { id: sampleId('education', 2), isSample: true, degree: 'Licenciatura en Comunicación Visual', institution: 'Universidad Rafael Landívar', start: '2012', end: '2016' }],
  skills: { technical: ['Estrategia de producto', 'Investigación UX', 'Sistemas de diseño', 'Figma'].map((name, i) => ({ name, isSample: true, id: sampleId('skill', i) })), soft: ['Facilitación', 'Comunicación clara', 'Mentoría'].map((name, i) => ({ name, isSample: true, id: sampleId('soft', i) })), tools: [{ name: 'FigJam', isSample: true, id: sampleId('tool', 1) }] },
  languages: [{ id: sampleId('language', 1), isSample: true, name: 'Español', level: 'Nativo' }, { id: sampleId('language', 2), isSample: true, name: 'Inglés', level: 'Avanzado (C1)' }, { id: sampleId('language', 3), isSample: true, name: 'Portugués', level: 'Intermedio (B1)' }],
  certifications: [{ id: sampleId('cert', 1), isSample: true, name: 'Certificado de Diseño UX de Google', issuer: 'Google', date: '2021' }, { id: sampleId('cert', 2), isSample: true, name: 'Accesibilidad para diseñadores', issuer: 'Deque University', date: '2023' }],
  projects: [{ id: sampleId('project', 1), isSample: true, name: 'Portal de acceso ciudadano', description: 'Una forma más sencilla de encontrar servicios públicos.', technologies: 'Figma, Investigación', url: 'https://portal.ejemplo.com', results: 'Utilizado por 40.000 personas' }, { id: sampleId('project', 2), isSample: true, name: 'Sistema de diseño abierto', description: 'Un lenguaje visual compartido para un equipo de producto en crecimiento.', technologies: 'Figma, Storybook', url: 'https://sistema.ejemplo.com', results: '120 componentes documentados' }],
  badges: [], awards: [], volunteering: [], references: [], additional: 'Disponibilidad para colaborar de forma remota.'
};

export const sampleResume = makeResume();
export const sampleResumeEn = makeResume(true);
export const getSampleResume = language => language === 'en' ? sampleResumeEn : sampleResume;

const hasContent = value => {
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.some(hasContent);
  if (value && typeof value === 'object') return Object.entries(value).some(([key, item]) => key !== 'isSample' && key !== 'id' && hasContent(item));
  return Boolean(value);
};
const hasListContent = value => Array.isArray(value) && value.some(item => hasContent(item));
export const hasResumeContent = cv => {
  const personal = cv?.personal || {};
  return Object.values(personal).some(value => typeof value === 'string' && value.trim()) ||
    ['experience', 'education', 'certifications', 'languages', 'projects', 'badges', 'awards', 'volunteering', 'references'].some(key => hasListContent(cv?.[key])) ||
    Object.values(cv?.skills || {}).some(hasListContent) || hasContent(cv?.additional);
};

export function mergeWithSample(userResume = {}, sample = sampleResume) {
  const personal = { ...(sample.personal || {}) };
  const sampleFields = [];
  for (const key of new Set([...Object.keys(personal), ...Object.keys(userResume.personal || {})])) {
    const value = userResume.personal?.[key];
    if (hasContent(value)) personal[key] = value;
    else if (hasContent(personal[key])) sampleFields.push(`personal.${key}`);
  }
  const result = { ...sample, ...userResume, personal };
  for (const key of ['experience', 'education', 'certifications', 'languages', 'projects']) {
    if (hasListContent(userResume[key])) result[key] = userResume[key];
    else { result[key] = sample[key] || []; sampleFields.push(key); }
  }
  const skills = { ...(sample.skills || {}), ...(userResume.skills || {}) };
  for (const key of ['technical', 'soft', 'tools']) {
    if (hasListContent(userResume.skills?.[key])) skills[key] = userResume.skills[key];
    else { skills[key] = sample.skills?.[key] || []; sampleFields.push(`skills.${key}`); }
  }
  result.skills = skills;
  for (const key of ['additional']) {
    if (hasContent(userResume[key])) result[key] = userResume[key];
    else if (hasContent(sample[key])) { result[key] = sample[key]; sampleFields.push(key); }
  }
  if (sampleFields.length === 0) return { resume: result, sampleFields };
  return { resume: result, sampleFields };
}
