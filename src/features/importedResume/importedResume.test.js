import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8, zipSync, strToU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { validateDocumentBytes } from './files.js';
import { addElement, addSection, classifySections, createImportedProject, deleteElements, moveSection, updateElement } from './model.js';
import { exportImportedDocx, exportImportedPdf } from './exportResume.js';

function fixture() {
  const project=createImportedProject('curriculum.pdf','pdf',new Uint8Array([1,2,3]));
  project.layout.pages=[{id:'page',width:595,height:842,elementIds:[]}];
  for(const [text,x,y,fontSize] of [['ANA ORIGINAL',40,40,18],['Perfil profesional',40,95,14],['Ingeniera de software.',40,120,11],['Experiencia laboral',240,180,14],['Empresa Uno',240,210,11],['Formación académica',240,270,14],['Universidad Dos',240,300,11],['Habilidades',40,180,14],['JavaScript',40,210,11],['Idiomas',40,270,14],['Español',40,300,11]]){
    addElement(project,'page',{type:'text',text,originalText:text,provenance:'pdf'},{x,y,width:180,height:25,fontSize,fontFamily:'Arial',color:'#123456',lineHeight:1.2});
  }
  return classifySections(project);
}
test('classifies columns and preserves every text without inventing profile fields',()=>{
  const project=fixture();
  assert.equal(project.layout.pages[0].columns.length,3);
  for(const type of ['personal','summary','experience','education','skills','languages'])assert.ok(project.sections.some(section=>section.type===type),type);
  assert.equal(project.sections.reduce((count,section)=>count+section.elementIds.length,0),11);
});
test('content edits preserve design; section reorder/delete does not overwrite original bytes',()=>{
  const original=fixture(),id=Object.keys(original.content)[0];
  let project=updateElement(original,id,{text:'ANA MODIFICADA'});
  assert.equal(original.content[id].text,'ANA ORIGINAL');
  assert.deepEqual(project.layout.elements[id],original.layout.elements[id]);
  project=moveSection(project,project.sections[1].id,1);
  assert.equal(Object.keys(project.content).length,11);
  const section=project.sections.find(section=>section.type==='experience');
  project=deleteElements(project,section.elementIds);
  assert.ok(!Object.values(project.content).some(item=>item.text==='Empresa Uno'));
  assert.deepEqual(new Uint8Array(project.sourceBytes),new Uint8Array([1,2,3]));
  project=addSection(project,'certifications','page');
  assert.ok(project.sections.some(section=>section.type==='certifications'));
});
test('exports selectable edited PDF and editable Word text boxes without the old text',async()=>{
  let project=fixture(),id=Object.keys(project.content)[0];
  project=updateElement(project,id,{text:'ANA MODIFICADA',width:260,height:40});
  const bytes=await exportImportedPdf(project),pdf=await getDocument({data:bytes.slice(),useSystemFonts:true}).promise;
  const text=(await(await pdf.getPage(1)).getTextContent()).items.map(item=>item.str).join(' ');
  assert.match(text,/ANA MODIFICADA/);assert.doesNotMatch(text,/ANA ORIGINAL/);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
  await pdf.destroy();
  const docx=exportImportedDocx(project),xml=strFromU8(unzipSync(docx)['word/document.xml']);
  assert.match(xml,/w:txbxContent/);assert.match(xml,/ANA MODIFICADA/);assert.doesNotMatch(xml,/ANA ORIGINAL/);
  assert.equal(validateDocumentBytes(docx,'edited.docx'),'docx');
});
test('validates signatures, external resources and active content before processing',()=>{
  assert.throws(()=>validateDocumentBytes(strToU8('not a pdf'),'fake.pdf'));
  assert.throws(()=>validateDocumentBytes(strToU8('not a doc'),'fake.doc'));
  const minimal={'[Content_Types].xml':strToU8('<Types/>'),'word/document.xml':strToU8('<document/>')};
  assert.equal(validateDocumentBytes(zipSync(minimal),'cv.docx'),'docx');
  assert.throws(()=>validateDocumentBytes(zipSync({...minimal,'word/vbaProject.bin':new Uint8Array([1])}),'macro.docx'));
  assert.throws(()=>validateDocumentBytes(zipSync({...minimal,'word/_rels/document.xml.rels':strToU8('<Relationships><Relationship Type="http://example/image" TargetMode="External" Target="https://tracker.test/pixel"/></Relationships>')}),'remote.docx'));
  assert.throws(()=>validateDocumentBytes(zipSync({...minimal,'word/_rels/document.xml.rels':strToU8('<r:Relationships><r:Relationship Type = "http://example/image" TargetMode = "Extern&#97;l" Target="https://tracker.test/hyperlink"/></r:Relationships>')}),'remote.docx'));
});
