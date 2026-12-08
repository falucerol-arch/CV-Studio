import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { convertWordToPdf } from './documentConversion.js';
import { exportImportedDocx } from '../src/features/importedResume/exportResume.js';
import { createImportedProject, addElement } from '../src/features/importedResume/model.js';
import { createDocumentHandler } from './documentConversion.js';
import http from 'node:http';
import { once } from 'node:events';

test('conversion endpoint rejects unauthorized origins, invalid signatures and oversized uploads',async()=>{
  let conversions=0;
  const server=http.createServer(createDocumentHandler({env:{FRONTEND_URL:'https://cv.example'},convert:async()=>{conversions++;return Buffer.from('%PDF-1.7')} }));
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url=`http://127.0.0.1:${server.address().port}/api/documents/convert`;
  try{
    let response=await fetch(url,{method:'POST',headers:{Origin:'https://other.example'}});
    assert.equal(response.status,403);
    response=await fetch(url,{method:'POST',headers:{Origin:'https://cv.example','Content-Type':'application/octet-stream','X-Document-Format':'docx'},body:'fake word'});
    assert.equal(response.status,400);assert.equal(conversions,0);
    response=await fetch(url,{method:'OPTIONS',headers:{Origin:'https://cv.example'}});
    assert.equal(response.status,204);assert.equal(response.headers.get('access-control-allow-origin'),'https://cv.example');
    const oversizedStatus=await new Promise((resolve,reject)=>{
      const request=http.request(url,{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Document-Format':'docx','Content-Length':31*1024*1024}},response=>{response.resume();resolve(response.statusCode)});
      request.on('error',reject);request.end();
    });
    assert.equal(oversizedStatus,413);assert.equal(conversions,0);
    const bytes=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('Test')]}]}));
    response=await fetch(url,{method:'POST',headers:{Origin:'https://cv.example','Content-Type':'application/octet-stream','X-Document-Format':'docx'},body:bytes});
    assert.equal(response.status,200);assert.equal(conversions,1);assert.equal(response.headers.get('cache-control'),'no-store');
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('LibreOffice converts Word into real text and removes all temporary files',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'cvstudio-test-'));
  try{
    const bytes=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph({children:[new TextRun({text:'ANA WORD',bold:true,size:36})]}),new Paragraph('Experiencia laboral'),new Paragraph('Empresa de prueba')]}]}));
    const result=await convertWordToPdf(bytes,'docx',{tempRoot:root});
    const pdf=await getDocument({data:new Uint8Array(result),useSystemFonts:true}).promise;
    const text=(await(await pdf.getPage(1)).getTextContent()).items.map(item=>item.str).join(' ');
    assert.match(text,/ANA WORD/);assert.match(text,/Empresa de prueba/);
    await pdf.destroy();
    assert.deepEqual(await readdir(root),[]);
  }finally{await rm(root,{recursive:true,force:true});}
});
test('exported Word layout reopens in LibreOffice with editable text on both pages',async()=>{
  const project=createImportedProject('edited.docx','docx',new Uint8Array([1]));
  project.layout.pages=[{id:'one',width:595,height:842,elementIds:[]},{id:'two',width:612,height:792,elementIds:[]}];
  for(const [id,text] of [['one','FIRST EDITED PAGE'],['two','SECOND EDITED PAGE']])addElement(project,id,{type:'text',text},{x:50,y:60,width:350,height:60,fontSize:18,fontFamily:'Arial',color:'#123456'});
  const result=await convertWordToPdf(exportImportedDocx(project),'docx');
  const pdf=await getDocument({data:new Uint8Array(result),useSystemFonts:true}).promise;
  assert.equal(pdf.numPages,2);
  for(let index=1;index<=2;index++){
    const text=(await(await pdf.getPage(index)).getTextContent()).items.map(item=>item.str).join(' ');
    assert.match(text,index===1?/FIRST EDITED PAGE/:/SECOND EDITED PAGE/);
  }
  await pdf.destroy();
});

test('failed and cancelled conversions also remove source bytes and isolated profiles',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'cvstudio-cleanup-'));
  const bytes=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('Private source text')]}]}));
  try{
    await assert.rejects(convertWordToPdf(bytes,'docx',{tempRoot:root,executable:path.join(root,'missing-converter')}),/Instala LibreOffice/);
    assert.deepEqual(await readdir(root),[]);
    const controller=new AbortController();controller.abort();
    await assert.rejects(convertWordToPdf(bytes,'docx',{tempRoot:root,signal:controller.signal}),/cancelada/);
    assert.deepEqual(await readdir(root),[]);
  }finally{await rm(root,{recursive:true,force:true});}
});
