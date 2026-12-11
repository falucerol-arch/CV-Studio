export const uid = () => globalThis.crypto.randomUUID();
/** Resolves the editor object-fit:cover crop in document units. */
export function imageGeometry(box, asset) {
  if(!box.crop)return {x:0,y:0,width:box.width,height:box.height};
  const aw=Math.max(1,asset?.width||1), ah=Math.max(1,asset?.height||1);
  const scale=Math.max(box.width/aw,box.height/ah), width=aw*scale, height=ah*scale;
  const crop=box.crop||{}, x=Math.max(0,Math.min(100,Number(crop.x??50))), y=Math.max(0,Math.min(100,Number(crop.y??50)));
  return {width,height,x:(box.width-width)*x/100,y:(box.height-height)*y/100};
}
export const SECTION_TYPES = {
  personal: 'Información personal', photo: 'Fotografía', summary: 'Perfil profesional',
  experience: 'Experiencia laboral', education: 'Formación académica', skills: 'Habilidades',
  certifications: 'Certificaciones', languages: 'Idiomas', references: 'Referencias',
  projects: 'Proyectos', other: 'Otros elementos',
};
const patterns = {
  personal: /^(informaci[oó]n personal|datos personales|contacto|contact|personal (information|details))$/i,
  summary: /^(perfil( profesional)?|sobre m[ií]|resumen|summary|professional summary|profile|about me|objetivo)$/i,
  experience: /^(experiencia( laboral| profesional)?|trayectoria( profesional)?|work experience|professional experience|employment( history)?|experience)$/i,
  education: /^(educaci[oó]n|formaci[oó]n( acad[eé]mica)?|estudios|education|academic background)$/i,
  skills: /^(habilidades( t[eé]cnicas)?|competencias|aptitudes|skills|technical skills|core competencies)$/i,
  certifications: /^(certificaciones|certificados|cursos|certifications|certificates|licenses)$/i,
  languages: /^(idiomas|languages)$/i, references: /^(referencias( personales| laborales)?|references)$/i,
  projects: /^(proyectos|projects|portfolio)$/i,
};
export const headingType = text => Object.entries(patterns).find(([, pattern]) => pattern.test(text.trim().replace(/[:：]\s*$/, '')))?.[0];
export const normalizeSectionLabel = text => {
  const value = String(text||'').trim().replace(/[:：]\s*$/, '');
  return value ? value.charAt(0).toLocaleUpperCase('es') + value.slice(1) : value;
};

export function createImportedProject(name, format, sourceBytes) {
  return {
    id: uid(), type: 'imported-resume', schemaVersion: 1, name, createdAt: new Date().toISOString(),
    sourceBytes: sourceBytes.slice().buffer, source: { name, format },
    content: {}, layout: { pages: [], elements: {} }, assets: {}, sections: [], warnings: [],
  };
}
export function addElement(project, pageId, content, box) {
  if(project.layout.pages.reduce((count,page)=>count+page.elementIds.length,0)>=15000)throw new Error('El documento contiene demasiados elementos para editarlo en el navegador. Divide el archivo antes de importarlo.');
  const id = uid();
  project.content[id] = { id, ...content };
  project.layout.elements[id] = { pageId, x: 0, y: 0, width: 100, height: 16, rotation: 0, ...box };
  project.layout.pages.find(page => page.id === pageId).elementIds.push(id);
  return id;
}
export function classifySections(project) {
  const sections = [], continuation = new Map();
  for (const page of project.layout.pages) {
    const textIds = page.elementIds.filter(id => project.content[id].type === 'text');
    // Separate columns by repeated left edges, without combining text from a shared row.
    const starts = textIds.map(id => project.layout.elements[id].x).sort((a,b)=>a-b);
    let split = null;
    for (let i = 1; i < starts.length; i++) {
      if (starts[i] - starts[i-1] > page.width * .16 && i >= 3 && starts.length-i >= 3) {
        split = (starts[i]+starts[i-1])/2; break;
      }
    }
    page.columns = split ? [0, split, page.width] : [0, page.width];
    for (let column = 0; column < page.columns.length-1; column++) {
      const ids = textIds.filter(id => {
        const x=project.layout.elements[id].x;
        return x>=page.columns[column]&&x<page.columns[column+1];
      }).sort((a,b)=>project.layout.elements[a].y-project.layout.elements[b].y||project.layout.elements[a].x-project.layout.elements[b].x);
      let current = null;
      for (const id of ids) {
        const kind = headingType(project.content[id].text);
        if (kind || !current) {
          const type=kind||continuation.get(column)?.type||'personal';
          current = { id: uid(), type, label: kind ? normalizeSectionLabel(project.content[id].text) : SECTION_TYPES[type], elementIds: [] };
          sections.push(current);
        }
        current.elementIds.push(id);
        project.content[id].sectionId = current.id;
      }
      if(current)continuation.set(column,current);
    }
    for (const id of page.elementIds.filter(id=>project.content[id].type==='image'&&!project.content[id].decoration)) {
      const section={id:uid(),type:'photo',label:'Fotografía / imagen por revisar',elementIds:[id]};
      project.content[id].sectionId=section.id; sections.push(section);
    }
  }
  project.sections = sections;
  return project;
}
export function updateElement(project, id, { text, assetId, ...design }) {
  const resetLines=['fontFamily','fontSize','bold','italic','color','lineHeight'].some(key=>Object.hasOwn(design,key));
  return {
    ...project,
    content: { ...project.content, [id]: { ...project.content[id], ...(resetLines?{originalLines:undefined}:{}), ...(text!==undefined?{text}:{}), ...(assetId?{assetId}:{}) } },
    layout: { ...project.layout, elements: { ...project.layout.elements, [id]: { ...project.layout.elements[id], ...design } } },
  };
}
export function deleteElements(project, ids) {
  const removed=new Set(ids),content={...project.content},elements={...project.layout.elements};
  for(const id of ids){delete content[id];delete elements[id];}
  return {...project,content,layout:{...project.layout,elements,pages:project.layout.pages.map(page=>({...page,elementIds:page.elementIds.filter(id=>!removed.has(id))}))},sections:project.sections.map(section=>({...section,elementIds:section.elementIds.filter(id=>!removed.has(id))})).filter(section=>section.elementIds.length)};
}
export function sectionBounds(project, section) {
  const boxes=section.elementIds.map(id=>project.layout.elements[id]).filter(Boolean);
  if(!boxes.length)return null;
  return {pageId:boxes[0].pageId,x:Math.min(...boxes.map(b=>b.x)),y:Math.min(...boxes.map(b=>b.y)),right:Math.max(...boxes.map(b=>b.x+b.width)),bottom:Math.max(...boxes.map(b=>b.y+b.height))};
}
export function moveSection(project, sectionId, direction) {
  const index=project.sections.findIndex(s=>s.id===sectionId),target=index+direction;
  if(index<0||target<0||target>=project.sections.length)return project;
  const sections=[...project.sections],a=sections[index],b=sections[target],aa=sectionBounds(project,a),bb=sectionBounds(project,b);
  if(!aa||!bb)return project;
  const next=cloneForEdit(project);
  const relocate=(section,from,to)=>{
    for(const id of section.elementIds){
      const box=next.layout.elements[id];
      box.x+=to.x-from.x;box.y+=to.y-from.y;box.pageId=to.pageId;
      for(const page of next.layout.pages)page.elementIds=page.elementIds.filter(key=>key!==id);
      next.layout.pages.find(page=>page.id===to.pageId).elementIds.push(id);
    }
  };
  // In a shared column preserve the gap and the total occupied height.
  if(aa.pageId===bb.pageId&&Math.abs(aa.x-bb.x)<25) {
    const first=aa.y<=bb.y?aa:bb,second=aa.y<=bb.y?bb:aa,gap=Math.max(4,second.y-first.bottom);
    if(aa.y<=bb.y){relocate(b,bb,{...aa});relocate(a,aa,{...bb,y:aa.y+(bb.bottom-bb.y)+gap});}
    else{relocate(a,aa,{...bb});relocate(b,bb,{...aa,y:bb.y+(aa.bottom-aa.y)+gap});}
  } else {relocate(a,aa,bb);relocate(b,bb,aa);}
  [next.sections[index],next.sections[target]]=[next.sections[target],next.sections[index]];
  return next;
}
export function addSection(project, type, pageId) {
  const next=cloneForEdit(project);
  let page=next.layout.pages.find(p=>p.id===pageId)||next.layout.pages.at(-1);
  let y=Math.max(36,...page.elementIds.filter(id=>next.content[id].type==='text').map(id=>next.layout.elements[id].y+next.layout.elements[id].height))+24;
  if(y+90>page.height){page={id:uid(),width:page.width,height:page.height,elementIds:[]};next.layout.pages.push(page);y=40;}
  const section={id:uid(),type,label:SECTION_TYPES[type]||'Nueva sección',elementIds:[]};
  section.elementIds.push(addElement(next,page.id,{type:'text',text:section.label,originalText:'',sectionId:section.id},{x:40,y,width:page.width-80,height:24,fontSize:14,fontFamily:'Arial',bold:true,color:'#34466d',lineHeight:1.2}));
  section.elementIds.push(addElement(next,page.id,{type:'text',text:'',originalText:'',sectionId:section.id},{x:40,y:y+30,width:page.width-80,height:40,fontSize:11,fontFamily:'Arial',color:'#202326',lineHeight:1.25}));
  next.sections.push(section);
  return next;
}
function cloneForEdit(project) {
  return {...structuredClone({...project,sourceBytes:null,referencePdf:null,assets:null}),sourceBytes:project.sourceBytes,referencePdf:project.referencePdf,assets:project.assets};
}
export function layoutWarnings(project) {
  const result=[];
  for(const page of project.layout.pages)for(const id of page.elementIds){
    const b=project.layout.elements[id];
    const angle=(b.rotation||0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    const corners=[[0,0],[b.width,0],[0,b.height],[b.width,b.height]].map(([x,y])=>[b.x+c*x-s*y,b.y+s*x+c*y]);
    if(corners.some(([x,y])=>x<-.5||y<-.5||x>page.width+.5||y>page.height+.5))result.push('Hay elementos fuera de los límites de una página. Revisa sus posiciones antes de exportar.');
  }
  return [...new Set(result)];
}
