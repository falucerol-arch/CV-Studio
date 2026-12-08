import { readImportFile } from './files.js';
import { createImportedProject } from './model.js';
import { saveDocumentProject } from '../../adapters/documentProjects.js';

export async function importExistingResume(file, { onProgress=()=>{}, signal, forceOcr=false }={}) {
  onProgress({message:'Validando documento…',progress:0});
  const {bytes,format}=await readImportFile(file);
  const project=createImportedProject(file.name,format,bytes);
  let pdfBytes=bytes,ocr;
  try{
    if(format!=='pdf'){
      onProgress({message:'Convirtiendo Word en el backend temporal…',progress:.05});
      const base=(import.meta.env.VITE_DOCUMENT_API_URL||'').replace(/\/$/,'');
      const response=await fetch(`${base}/api/documents/convert`,{
        method:'POST',headers:{'Content-Type':'application/octet-stream','X-Document-Format':format},
        body:bytes,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(60000),
      });
      if(!response.ok)throw new Error((await response.json().catch(()=>null))?.error||'El conversor Word no está disponible. Inicia el backend con npm run dev:api.');
      if(!response.headers.get('content-type')?.includes('application/pdf'))throw new Error('No se encontró la API de conversión Word. Inicia npm run dev:api o configura VITE_DOCUMENT_API_URL.');
      pdfBytes=new Uint8Array(await response.arrayBuffer());
      project.warnings.push('Word se reconstruye a partir de su maquetación en LibreOffice. Las fuentes ausentes, campos y elementos complejos pueden variar respecto a Microsoft Word.');
    }
    await import('../../adapters/pdfImport.js'); // Configure the PDF.js worker with Vite's production base.
    const {extractPdfLayout}=await import('./pdfExtractor.js');
    await extractPdfLayout(pdfBytes,project,{signal,onProgress,forceOcr,recognize:async(...args)=>{
      if(!ocr)ocr=await(await import('./ocr.js')).createOcrRecognizer({signal,onProgress});
      await ocr.recognize(...args);
    }});
    if(signal?.aborted)throw new DOMException('Importación cancelada.','AbortError');
    onProgress({message:'Guardando proyecto editable…',progress:.98});
    await saveDocumentProject(project);
    onProgress({message:'Documento listo para editar',progress:1});
    return project;
  } finally {if(ocr)await ocr.terminate();}
}
