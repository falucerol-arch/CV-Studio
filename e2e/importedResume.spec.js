import { test, expect } from '@playwright/test';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Document, Packer, Paragraph } from 'docx';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { unzipSync, strFromU8 } from 'fflate';

async function pdfText(bytes) {
  const pdf=await getDocument({data:new Uint8Array(bytes),useSystemFonts:true}).promise;
  try {return (await Promise.all(Array.from({length:pdf.numPages},async(_,i)=>(await(await pdf.getPage(i+1)).getTextContent()).items.map(item=>item.str).join(' ')))).join('\n').replace(/\s+/g,' ');}
  finally{await pdf.destroy();}
}
async function importFile(page,name,buffer) {
  await page.getByRole('button',{name:'Importar currículum existente',exact:true}).click();
  await page.getByLabel('Archivo de currículum existente').setInputFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from(buffer)});
  await expect(page.locator('.imported-resume-editor')).toBeVisible({timeout:90000});
}
async function createFixture(twoColumns=true) {
  const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),page=pdf.addPage([595,842]);
  page.drawRectangle({x:20,y:20,width:175,height:710,color:rgb(.9,.93,.97)});
  const photo=await pdf.embedPng(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l7sAAAAASUVORK5CYII=','base64'));
  page.drawImage(photo,{x:470,y:735,width:70,height:70});
  const lines=[['ANA ORIGINAL',40,790,20],['Perfil profesional',40,740,12],['Ingeniera web',40,715,11],['Habilidades',40,650,12],['JavaScript',40,625,11],['Idiomas',40,580,12],['Español',40,555,11],
    ['Experiencia laboral',twoColumns?250:40,twoColumns?650:510,14],['Empresa Uno',twoColumns?250:40,twoColumns?620:480,11],['Formación académica',twoColumns?250:40,twoColumns?550:430,14],['Universidad Dos',twoColumns?250:40,twoColumns?520:400,11]];
  for(const [text,x,y,size] of lines)page.drawText(text,{x,y,size,font,color:rgb(.1,.2,.3)});
  return pdf.save();
}

test('imports two-column PDF, edits actual text, manages sections and reopens both exports',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:1440,height:1000});await page.goto('./');
  await importFile(page,'columnas.pdf',await createFixture());
  await expect(page.locator('.imported-sections')).toContainText('Experiencia laboral');
  await expect(page.locator('.imported-page img')).toHaveCount(1);
  await page.locator('.imported-element-list').getByRole('button',{name:'ANA ORIGINAL',exact:true}).click();
  await page.getByLabel('Contenido',{exact:true}).fill('ANA EDITADA');
  await page.getByRole('button',{name:'Ajustar altura',exact:true}).click();
  await expect(page.locator('.imported-page')).toContainText('ANA EDITADA');
  await page.getByLabel('Tipo de nueva sección').selectOption('certifications');
  await page.getByRole('button',{name:'Agregar sección',exact:true}).click();
  await expect(page.locator('.imported-sections')).toContainText('Certificaciones');
  await page.getByRole('button',{name:'Eliminar sección Certificaciones',exact:true}).click();
  await page.getByRole('button',{name:'Bajar sección Habilidades',exact:true}).click();
  await page.getByRole('button',{name:'Deshacer',exact:true}).click();
  await page.screenshot({path:info.outputPath('imported-columns.png'),fullPage:true});
  let download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Descargar PDF',exact:true}).click();
  const pdfBytes=await readFile(await(await download).path());
  expect(await pdfText(pdfBytes)).toContain('ANA EDITADA');
  expect(await pdfText(pdfBytes)).not.toContain('ANA ORIGINAL');
  download=page.waitForEvent('download');await page.getByRole('button',{name:'Word',exact:true}).click();
  const wordBytes=await readFile(await(await download).path());
  expect(strFromU8(unzipSync(wordBytes)['word/document.xml'])).toContain('ANA EDITADA');
  await page.locator('.imported-editor-header').getByRole('button',{name:'Documentos',exact:true}).click();
  await page.getByRole('button',{name:'Abrir',exact:true}).click();
  await expect(page.locator('.imported-page')).toContainText('ANA EDITADA');
  await page.reload();await expect(page.locator('.imported-page')).toContainText('ANA EDITADA');
  expect(errors).toEqual([]);
});

for(const format of ['docx','doc']){
  test(`imports real ${format.toUpperCase()} through LibreOffice`,async({page})=>{
    let buffer=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('MARIA WORD'),new Paragraph('Perfil profesional'),new Paragraph('Arquitecta'),new Paragraph('Experiencia laboral'),new Paragraph('Estudio Original')]}]}));
    let temp;
    try{
      if(format==='doc'){
        temp=await mkdtemp(path.join(tmpdir(),'cv-e2e-'));
        await writeFile(path.join(temp,'input.docx'),buffer);
        await promisify(execFile)('libreoffice',[`-env:UserInstallation=file://${temp}/profile`,'--headless','--convert-to','doc:MS Word 97','--outdir',temp,path.join(temp,'input.docx')]);
        buffer=await readFile(path.join(temp,'input.doc'));
      }
      await page.goto('./');await importFile(page,`word.${format}`,buffer);
      await expect(page.locator('.imported-page')).toContainText('MARIA WORD');
      await page.locator('.imported-element-list').getByRole('button',{name:'MARIA WORD',exact:true}).click();
      await page.getByLabel('Contenido',{exact:true}).fill('MARIA EDITADA');
      await page.getByRole('button',{name:'Ajustar altura',exact:true}).click();
      const download=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar PDF',exact:true}).click();
      expect(await pdfText(await readFile(await(await download).path()))).toContain('MARIA EDITADA');
    }finally{if(temp)await rm(temp,{recursive:true,force:true});}
  });
}

test('scanned PDF runs real local OCR and exports replacement selectable text',async({page},info)=>{
  test.setTimeout(180000);
  await page.goto('./');
  const png=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=1190;canvas.height=1684;
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1190,1684);ctx.fillStyle='#111';
    ctx.font='bold 48px Arial';ctx.fillText('ANA SCAN',90,130);
    ctx.font='36px Arial';ctx.fillText('EXPERIENCIA LABORAL',90,230);ctx.fillText('Empresa Original',90,295);
    ctx.fillText('IDIOMAS',90,400);ctx.fillText('English',90,465);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const pdf=await PDFDocument.create(),sheet=pdf.addPage([595,842]),image=await pdf.embedPng(Buffer.from(png,'base64'));
  sheet.drawImage(image,{x:0,y:0,width:595,height:842});
  const requests=[];page.on('request',request=>{if(!request.url().startsWith('http://127.0.0.1:5175')&&!request.url().startsWith('data:')&&!request.url().startsWith('blob:'))requests.push(request.url());});
  await importFile(page,'escaneado.pdf',await pdf.save());
  await expect(page.locator('.imported-page')).toContainText('ANA SCAN');
  await page.locator('.imported-element-list').getByRole('button',{name:'ANA SCAN',exact:true}).click();
  await page.getByLabel('Contenido',{exact:true}).fill('ANA OCR EDITADA');
  await page.getByLabel('Ancho',{exact:true}).fill('300');
  await page.getByRole('button',{name:'Ajustar altura',exact:true}).click();
  await page.screenshot({path:info.outputPath('ocr-editable.png'),fullPage:true});
  const download=page.waitForEvent('download',{timeout:20000});await page.getByRole('button',{name:'Descargar PDF',exact:true}).click();
  const text=await pdfText(await readFile(await(await download).path()));
  expect(text).toContain('ANA OCR EDITADA');expect(text).not.toContain('ANA SCAN');
  expect(requests).toEqual([]);
});

test('drop upload validates contents and works on mobile',async({page})=>{
  await page.setViewportSize({width:360,height:960});await page.goto('./');
  await page.getByRole('button',{name:'Importar currículum existente',exact:true}).click();
  await page.getByLabel('Archivo de currículum existente').setInputFiles({name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('invalid')});
  await expect(page.getByRole('alert')).toContainText('PDF válido');
  const bytes=Array.from(await createFixture(false));
  await page.locator('.resume-dropzone').evaluate((node,bytes)=>{
    const dataTransfer=new DataTransfer();dataTransfer.items.add(new File([new Uint8Array(bytes)],'one-column.pdf',{type:'application/pdf'}));
    node.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer}));
  },bytes);
  await expect(page.locator('.imported-resume-editor')).toBeVisible();
  await expect(page.locator('.imported-page')).toContainText('ANA ORIGINAL');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});
