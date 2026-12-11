import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {createServer} from 'vite';
import * as renderer from '@react-pdf/renderer';
import {openPdfDocument} from '../adapters/pdfImportCore.js';
import {TEMPLATE_REGISTRY} from './registry.js';
import {sampleResume,sampleResumeEn,mergeWithSample,hasResumeContent} from '../data/sampleResume.js';

let server,PDFDoc,layouts;
test.before(async()=>{
  server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
  ({PDFDoc}=await server.ssrLoadModule('/src/App.jsx'));
  layouts=await server.ssrLoadModule('/src/templates/PdfTemplateLayouts.jsx');
});
test.after(async()=>{await server?.close()});

async function render(cv){const stream=await renderer.pdf(React.createElement(PDFDoc,{cv,components:{...renderer,...layouts}})).toBuffer(),chunks=[];for await(const chunk of stream)chunks.push(chunk);return new Uint8Array(Buffer.concat(chunks))}
async function readPdf(bytes){const doc=await openPdfDocument(bytes),pages=[];for(let index=1;index<=doc.numPages;index+=1)pages.push((await(await doc.getPage(index)).getTextContent()).items.map(item=>item.str).join(' '));await doc.destroy();return pages}
function resume(template,customization={}){
  return{id:'template-test',template,title:'Prueba',customization:{font:'Arial',color:'#34466d',...customization},personal:{name:'Ana Martínez',role:'Diseñadora de producto',email:'ana@example.com',summary:'Perfil profesional de prueba.'},skills:{technical:['Diseño de sistemas','Investigación']},languages:[{name:'Español',level:'Nativo'}],experience:Array.from({length:16},(_,index)=>({id:`job-${index}`,position:`Cargo ${index+1}`,company:`Empresa ${index+1}`,start:'2020',end:'2022',description:'Responsabilidades profesionales con información detallada para comprobar el salto entre páginas y la integridad del texto.'})),education:[{id:'edu',degree:'Diseño',institution:'Universidad de prueba',start:'2016',end:'2020'}],certifications:[{id:'cert',name:'Certificación técnica',issuer:'Academia'}],projects:[{id:'project',name:'Proyecto Alfa',description:'Proyecto de demostración',technologies:'React'}],badges:[],awards:[],volunteering:[],references:[],additional:'Disponibilidad inmediata'};
}

test('Ejecutivo, Tecnológico y Editorial generan PDFs distintos y conservan el contenido al paginar',async()=>{
  const renders=[];
  for(const template of ['executive','tech','editorial','modern','minimal','creative','chronological','ats'])renders.push({template,bytes:await render(resume(template,{pageSize:'LETTER'}))});
  assert.notDeepEqual(renders[0].bytes,renders[1].bytes);
  assert.notDeepEqual(renders[1].bytes,renders[2].bytes);
  for(const result of renders){
    const pages=await readPdf(result.bytes),text=pages.join(' ');
    assert.ok(pages.length>1,`${result.template} debe paginar un CV extenso`);
    for(const expected of ['Ana Martínez','Perfil profesional de prueba.','Cargo 1','Cargo 16','Universidad de prueba','Certificación técnica','Proyecto Alfa','Disponibilidad inmediata'])assert.ok(text.includes(expected),`${result.template} perdió: ${expected}`);
  }
});

test('ATS preserves linear reading with old sidebar customizations and very long entries',async()=>{
  const cv=resume('ats',{layout:{experience:'side',skills:'side'}});
  cv.experience=[{id:'long',position:'Cargo extenso',description:'Contenido importante. '.repeat(500)+'FIN DE EXPERIENCIA'}];
  const text=(await readPdf(await render(cv))).join(' ').replace(/\s+/g,' ');
  assert.ok(text.includes('FIN DE EXPERIENCIA'));
  assert.ok(text.indexOf('Ana Martínez')<text.indexOf('Cargo extenso'));
  assert.doesNotMatch(text,/undefined/);
});

test('editorial retains a section moved to the side',async()=>{
  const cv=resume('editorial',{layout:{experience:'side',certifications:'main'}});
  const text=(await readPdf(await render(cv))).join(' ');
  assert.ok(text.includes('Cargo 16'));
  assert.ok(text.includes('Certificación técnica'));
});

test('el diseño ATS mantiene lectura lineal y permite exportar A4 o Carta',async()=>{
  for(const pageSize of ['A4','LETTER']){
    const bytes=await render(resume('ats',{pageSize})),doc=await openPdfDocument(bytes);
    assert.equal(doc.numPages>0,true);
    const firstPage=await doc.getPage(1);assert.ok(Math.abs(firstPage.view[2]-(pageSize==='A4'?595:612))<3);
    const text=(await readPdf(bytes)).join(' ');assert.ok(text.includes('Cargo 16'));
    await doc.destroy();
  }
});

test('todas las plantillas del registry renderizan el ejemplo en español e inglés',async()=>{
  for(const language of [sampleResume,sampleResumeEn]){
    for(const template of TEMPLATE_REGISTRY){
      const cv={...language,template:template.id,customization:{...language.customization,pageSize:'A4'}};
      const pages=await readPdf(await render(cv)),text=pages.join(' ');
      assert.ok(text.includes(language.personal.name),`${template.id} no muestra el nombre`);
      assert.ok(text.includes(language.personal.role),`${template.id} no muestra el cargo`);
      assert.ok(text.includes(language.experience[0].position),`${template.id} no muestra experiencia`);
      assert.ok(pages.every(page=>page.length>0),`${template.id} generó una página vacía`);
    }
  }
});

test('la mezcla de ejemplo conserva el criterio de listas y campos',()=>{
  const empty={personal:{},experience:[],education:[],skills:{},languages:[],certifications:[],projects:[]};
  assert.equal(mergeWithSample(empty).resume.experience.length,3);
  assert.equal(mergeWithSample({...empty,personal:{name:'Solo nombre'}}).resume.personal.name,'Solo nombre');
  assert.equal(mergeWithSample({...empty,experience:[{id:'real',company:'Real'}]}).resume.experience.length,1);
  assert.equal(mergeWithSample({...empty,experience:[{id:'empty',company:''}]}).resume.experience.length,3);
  assert.equal(mergeWithSample(sampleResume).sampleFields.length,0);
});

test('los adaptadores reciben únicamente datos reales, nunca la marca de ejemplo',()=>{
  const partial={...sampleResume,personal:{name:'Nombre real'},experience:[],education:[],skills:{technical:[],soft:[],tools:[]},languages:[],certifications:[],projects:[]};
  assert.equal(hasResumeContent({personal:{}}),false);
  assert.equal(hasResumeContent(partial),true);
  assert.equal(JSON.stringify(partial).includes('isSample'),true);
  assert.equal(JSON.stringify(mergeWithSample(partial).resume).includes('isSample'),true);
});
