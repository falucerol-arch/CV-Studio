import React,{useEffect,useRef,useState} from 'react';
import {ArrowLeft,Download,FileWarning} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {loadDocumentProject} from '../adapters/documentProjects.js';
import {sanitizeDocumentHtml} from '../lib/documentHtml.js';
import {useProjectAutosave} from '../hooks/useProjectAutosave.js';

function htmlToDocx(html,api){
  const {Document,Paragraph,TextRun,Packer,HeadingLevel}=api;
  const parser=new DOMParser(),doc=parser.parseFromString(html||'<p></p>','text/html');
  const nodes=[...doc.body.querySelectorAll('p,h1,h2,h3,li,blockquote')];
  const paragraphs=nodes.map(node=>{
    const runs=[];
    const walk=(element,format={})=>{for(const child of element.childNodes){if(child.nodeType===Node.TEXT_NODE){if(child.textContent)runs.push(new TextRun({text:child.textContent,bold:format.bold,italics:format.italics,underline:format.underline}))}else if(child.nodeType===Node.ELEMENT_NODE){const tag=child.tagName.toLowerCase();walk(child,{bold:format.bold||tag==='b'||tag==='strong',italics:format.italics||tag==='i'||tag==='em',underline:format.underline||tag==='u'})}}};
    walk(node);const heading={h1:HeadingLevel.HEADING_1,h2:HeadingLevel.HEADING_2,h3:HeadingLevel.HEADING_3}[node.tagName.toLowerCase()];
    return new Paragraph({children:runs.length?runs:[new TextRun('')],heading,bullet:node.tagName.toLowerCase()==='li'?{indent:360}:undefined,spacing:{after:100}});
  });
  return Packer.toBlob(new Document({sections:[{children:paragraphs.length?paragraphs:[new Paragraph('')]}]}));
}

export function DocxDocumentEditor({projectId,onBack,onToast}){
  const [project,setProject]=useState(null),[error,setError]=useState(''),[downloading,setDownloading]=useState(false);
  const content=useRef(null),latestHtml=useRef('');
  const {status,schedule,flush}=useProjectAutosave(projectId,onToast);
  useEffect(()=>{let cancelled=false;setProject(null);setError('');loadDocumentProject(projectId).then(saved=>{if(!saved||saved.type!=='docx')throw new Error('No se encontró el documento Word guardado');if(!cancelled){const html=sanitizeDocumentHtml(saved.html||'<p></p>');latestHtml.current=html;setProject({...saved,html})}}).catch(error=>{if(!cancelled)setError(error.message||'No se pudo abrir el DOCX')});return()=>{cancelled=true}},[projectId]);
  const changeHtml=value=>{latestHtml.current=sanitizeDocumentHtml(value);schedule({...project,html:latestHtml.current})};
  const leave=async()=>{try{await flush();onBack()}catch{onToast('No se pudo guardar. Reintenta antes de salir.')}};
  const paste=event=>{
    event.preventDefault();
    const html=event.clipboardData.getData('text/html'),text=event.clipboardData.getData('text/plain');
    const selection=window.getSelection();
    if(!selection?.rangeCount)return;
    const range=selection.getRangeAt(0);
    if(!content.current?.contains(range.commonAncestorContainer))return;
    range.deleteContents();
    const fragment=html?range.createContextualFragment(sanitizeDocumentHtml(html)):document.createTextNode(text),last=fragment.lastChild||fragment;
    range.insertNode(fragment);range.setStartAfter(last);range.collapse(true);selection.removeAllRanges();selection.addRange(range);
    changeHtml(content.current.innerHTML);
  };
  const download=async()=>{if(downloading)return;setDownloading(true);try{const docx=await import('docx'),blob=await htmlToDocx(latestHtml.current,docx),url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=`${project.name.replace(/\.docx$/i,'')}-editado.docx`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);onToast('Se descargó una copia DOCX; el original permanece guardado')}catch(error){onToast(error.message||'No se pudo generar el DOCX')}finally{setDownloading(false)}};
  if(error)return <main className="pdf-editor-loading"><button onClick={onBack}>Volver a documentos</button><p role="alert">{error}</p></main>;
  if(!project)return <main className="pdf-editor-loading"><button onClick={onBack}><ArrowLeft size={16}/> Documentos</button><p>Abriendo documento Word…</p></main>;
  return <main className="docx-document-editor">
    <header className="pdf-editor-topbar">
      <button onClick={leave}><ArrowLeft size={16}/> Documentos</button>
      <div><b>{project.name}</b><small role="status">{status==='saving'?'Guardando…':status==='error'?'Error al guardar':'Guardado en este navegador'}</small></div>
      <Button className="button-primary" disabled={downloading} onClick={download}><Download size={15}/>{downloading?'Preparando…':'Descargar DOCX'}</Button>
    </header>
    <div className="docx-format-warning"><FileWarning size={18}/><span><b>El archivo original se conserva sin cambios.</b> La importación de Word muestra y edita el contenido en un formato web. Columnas, cuadros de texto, encabezados, imágenes y algunos estilos complejos pueden simplificarse o no pasar a la copia exportada. La descarga crea un DOCX nuevo; revisa el resultado antes de compartirlo.</span></div>
    {project.conversionWarnings?.length>0&&<p className="docx-import-notes">Avisos al importar: {project.conversionWarnings.slice(0,4).join(' · ')}</p>}
    <section className="docx-editor-paper">
      <div className="docx-editor-toolbar"><span>Editor DOCX · cambios guardados localmente</span></div>
      <article ref={content} className="docx-editable-content" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Contenido editable del documento" onPaste={paste} onDrop={event=>event.preventDefault()} onInput={event=>changeHtml(event.currentTarget.innerHTML)} dangerouslySetInnerHTML={{__html:project.html}}/>
    </section>
  </main>;
}
