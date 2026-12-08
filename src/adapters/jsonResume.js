// Maps CV Studio's single editor model to/from the JSON Resume 1.x data shape.
// CV Studio-only fields are namespaced under `custom.cvStudio` so other tools
// can safely ignore them without losing data on a round trip.
const list = value => Array.isArray(value) ? value : [];
const date = value => value || undefined;
const itemId = () => globalThis.crypto?.randomUUID?.() || `item-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function toJsonResume(cv) {
  const p = cv.personal || {};
  const custom = {
    cvStudio: {
      title: cv.title,
      template: cv.template,
      customization: cv.customization || {},
      photoOriginal: p.photo || '',
      photoCrop: p.photoCrop || '',
      photoShape: p.photoShape || 'circle',
      skills: cv.skills || { technical: [], soft: [], tools: [] },
      additional: cv.additional || '',
      volunteering: list(cv.volunteering),
      projects: list(cv.projects).map(x => ({ ...x })),
      badges: list(cv.badges).map(x => ({ ...x })),
      education: list(cv.education).map(x => ({ ...x })),
    },
  };
  return {
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: {
      name: p.name || '', label: p.role || '', image: p.photoCrop || p.photo || '', email: p.email || '', phone: p.phone || '',
      url: p.website || '', summary: p.summary || '', location: { address: p.address || '', city: p.location || '' },
      profiles: [p.linkedin && { network: 'LinkedIn', url: p.linkedin }, p.github && { network: 'GitHub', url: p.github }].filter(Boolean),
    },
    work: list(cv.experience).map(x => ({ name: x.company || '', position: x.position || '', startDate: date(x.start), endDate: x.current ? undefined : date(x.end), summary: x.description || '', highlights: x.achievements ? x.achievements.split('\n').map(y => y.trim()).filter(Boolean) : [] })),
    education: list(cv.education).map(x => ({ institution: x.institution || '', studyType: x.degree || '', startDate: date(x.start), endDate: date(x.end), area: x.status || '', courses: x.description ? [x.description] : [] })),
    skills: [
      ['technical', 'Técnicas'], ['soft', 'Blandas'], ['tools', 'Herramientas'],
    ].flatMap(([key, name]) => (cv.skills?.[key] || []).length ? [{ name, keywords: cv.skills[key] }] : []),
    certificates: list(cv.certifications).map(x => ({ name: x.name || '', issuer: x.issuer || '', date: date(x.date), url: x.url || '' })),
    languages: list(cv.languages).map(x => ({ language: x.name || '', fluency: x.level || '' })),
    projects: list(cv.projects).map(x => ({ name: x.name || '', description: x.description || '', summary: x.description || '', keywords: (x.technologies || '').split(',').map(y => y.trim()).filter(Boolean), url: x.url || '', highlights: x.results ? [x.results] : [] })),
    awards: list(cv.awards).map(x => ({ title: x.name || '', awarder: x.organization || '', summary: x.description || '' })),
    volunteer: list(cv.volunteering).map(x => ({ position: x.name || '', organization: x.organization || '', summary: x.description || '' })),
    references: list(cv.references).map(x => ({ name: x.name || '', reference: x.contact || '', relationship: x.description || '', organization: x.organization || '' })),
    meta: { version: 'v1.0.0', lastModified: cv.updated || new Date().toISOString(), theme: 'cv-studio' },
    custom,
  };
}

export function fromJsonResume(resume) {
  const errors = validateJsonResume(resume);
  if (errors.length) throw new Error(errors.join(' '));
  const b = resume.basics || {};
  const cvCustom = resume.custom?.cvStudio || {};
  const profile = name => (b.profiles || []).find(x => (x.network || '').toLowerCase() === name.toLowerCase())?.url || '';
  const cv = {
    id: globalThis.crypto?.randomUUID?.() || itemId(),
    title: cvCustom.title || b.name || 'CV importado', updated: new Date().toISOString(), template: cvCustom.template || 'professional',
    customization: cvCustom.customization || {},
    personal: { name: b.name || '', role: b.label || '', email: b.email || '', phone: b.phone || '', address: b.location?.address || '', location: b.location?.city || b.location?.region || '', linkedin: profile('LinkedIn'), github: profile('GitHub'), website: b.url || '', summary: b.summary || '', photo: cvCustom.photoOriginal || b.image || '', photoCrop: cvCustom.photoCrop || '', photoShape: cvCustom.photoShape || 'circle' },
    experience: list(resume.work).map(x => ({ id:itemId(), company:x.name || '', position:x.position || '', start:x.startDate || '', end:x.endDate || '', current:!x.endDate && !!x.startDate, description:x.summary || '', achievements:list(x.highlights).join('\n') })),
    education: cvCustom.education?.map(x=>({...x,id:typeof x.id==='string'?x.id:itemId()})) || list(resume.education).map(x => ({ id:itemId(), institution:x.institution || '', degree:x.studyType || x.area || '', start:x.startDate || '', end:x.endDate || '', status:x.endDate ? 'Graduado' : '', description:list(x.courses).join(', ') })),
    skills: { technical:[], soft:[], tools:[], ...cvCustom.skills },
    badges: list(cvCustom.badges).map(x=>({...x,id:typeof x.id==='string'?x.id:itemId()})),
    certifications: list(resume.certificates).map(x => ({ id:itemId(), name:x.name || '', issuer:x.issuer || '', date:x.date || '', url:x.url || '' })),
    languages: list(resume.languages).map(x => ({ id:itemId(), name:x.language || '', level:x.fluency || '' })),
    projects: cvCustom.projects?.map(x=>({...x,id:typeof x.id==='string'?x.id:itemId()})) || list(resume.projects).map(x => ({ id:itemId(), name:x.name || '', description:x.description || x.summary || '', technologies:list(x.keywords).join(', '), url:x.url || '', results:list(x.highlights).join('\n') })),
    awards: list(resume.awards).map(x => ({ id:itemId(), name:x.title || '', organization:x.awarder || '', description:x.summary || '' })),
    volunteering: cvCustom.volunteering?.map(x=>({...x,id:typeof x.id==='string'?x.id:itemId()})) || list(resume.volunteer).map(x => ({ id:itemId(), name:x.position || '', organization:x.organization || '', description:x.summary || '' })),
    references: list(resume.references).map(x => ({ id:itemId(), name:x.name || '', organization:x.organization || '', description:x.relationship || '', contact:x.reference || '' })),
    additional: cvCustom.additional || '',
  };
  const skills = list(resume.skills);
  for (const skill of skills) {
    const key = ({ 'técnicas':'technical', 'blandas':'soft', 'herramientas':'tools' })[String(skill.name || '').toLowerCase()];
    if (key) cv.skills[key] = [...new Set([...(cv.skills[key] || []), ...list(skill.keywords)])];
    else cv.skills.technical = [...new Set([...(cv.skills.technical || []), ...(skill.name ? [skill.name] : []), ...list(skill.keywords)])];
  }
  return cv;
}

export function validateJsonResume(value) {
  const errors = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['La raíz del documento debe ser un objeto JSON.'];
  for (const key of ['work','education','skills','certificates','languages','projects','awards','volunteer','references']) {
    if (value[key] !== undefined && !Array.isArray(value[key])) errors.push(`"${key}" debe ser una lista según JSON Resume.`);
    else if (value[key]?.some(item => !item || typeof item !== 'object' || Array.isArray(item))) errors.push(`"${key}" contiene elementos no válidos.`);
  }
  if (value.basics !== undefined && (!value.basics || typeof value.basics !== 'object' || Array.isArray(value.basics))) errors.push('"basics" debe ser un objeto.');
  const object = item => item && typeof item === 'object' && !Array.isArray(item);
  if (value.basics?.profiles !== undefined && (!Array.isArray(value.basics.profiles) || value.basics.profiles.some(item => !object(item) || (item.network !== undefined && typeof item.network !== 'string')))) errors.push('Los perfiles de contacto no son válidos.');
  if (value.basics?.location !== undefined && !object(value.basics.location)) errors.push('La ubicación debe ser un objeto.');
  const custom = value.custom?.cvStudio;
  if (value.custom !== undefined && !object(value.custom)) errors.push('La extensión custom debe ser un objeto.');
  if (custom !== undefined && !object(custom)) errors.push('La extensión cvStudio debe ser un objeto.');
  for (const key of ['projects','volunteering','badges','education']) {
    if (custom?.[key] !== undefined && (!Array.isArray(custom[key]) || custom[key].some(item => !object(item)))) errors.push(`La extensión "${key}" no es válida.`);
  }
  if (custom?.skills !== undefined && (!object(custom.skills) || ['technical','soft','tools'].some(key => custom.skills[key] !== undefined && (!Array.isArray(custom.skills[key]) || custom.skills[key].some(item => typeof item !== 'string'))))) errors.push('Las habilidades de CV Studio deben contener listas de texto.');
  const design=custom?.customization;
  if(design!==undefined){
    if(!object(design))errors.push('La personalización debe ser un objeto.');
    else {
      for(const key of ['color','secondaryColor'])if(design[key]!==undefined&&(typeof design[key]!=='string'||!/^#[0-9a-f]{6}$/i.test(design[key])))errors.push(`El color "${key}" no es válido.`);
      for(const key of ['font','pageSize','sidebarSide'])if(design[key]!==undefined&&typeof design[key]!=='string')errors.push(`"${key}" debe ser texto.`);
      for(const [key,min,max] of [['fontSize',50,200],['margin',0,100],['sectionGap',0,100],['sidebarWidth',10,60]])if(design[key]!==undefined&&(!Number.isFinite(design[key])||design[key]<min||design[key]>max))errors.push(`"${key}" está fuera del rango permitido.`);
      if(design.layout!==undefined&&(!object(design.layout)||Object.values(design.layout).some(zone=>!['side','main'].includes(zone))))errors.push('La distribución de columnas no es válida.');
      if(design.layoutOrder!==undefined&&(!object(design.layoutOrder)||Object.values(design.layoutOrder).some(order=>!Array.isArray(order)||order.some(key=>typeof key!=='string'))))errors.push('El orden de las secciones no es válido.');
    }
  }
  // Fields consumed as strings by the editor must never contain nested objects.
  const textFields = ['name','label','image','email','phone','url','summary','address','city','region','network','position','startDate','endDate','studyType','area','institution','issuer','date','language','fluency','description','title','awarder','organization','reference','relationship','contact','technologies','results','company','degree','start','end','status','achievements','additional','template','photoOriginal','photoCrop','photoShape'];
  const records = [value.basics, value.basics?.location, ...(Array.isArray(value.basics?.profiles) ? value.basics.profiles : []), custom,
    ...['work','education','skills','certificates','languages','projects','awards','volunteer','references'].flatMap(key => list(value[key])),
    ...['projects','volunteering','badges','education'].flatMap(key => list(custom?.[key]))];
  for (const record of records.filter(object)) {
    if (textFields.some(key => record[key] !== undefined && typeof record[key] !== 'string')) errors.push('Los campos de texto deben contener cadenas de texto.');
    for (const key of ['keywords','highlights','courses']) if (record[key] !== undefined && (!Array.isArray(record[key]) || record[key].some(item => typeof item !== 'string'))) errors.push(`"${key}" debe ser una lista de texto.`);
  }
  return errors;
}
