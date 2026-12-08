import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Copy,Download,FilePlus,Image as ImageIcon,Minus,Move,Plus,RotateCw,Square,Trash2,Type} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {createDocxProject,createPdfProject,deleteDocumentProject,listDocumentProjects,loadDocumentProject} from '../adapters/documentProjects.js';
import {useProjectAutosave} from '../hooks/useProjectAutosave.js';
import {duplicatePage,downloadPdfProject,insertBlankPage,reorderPages} from '../adapters/pdfEditing.js';

const newId=()=>globalThis.crypto?.randomUUID?.()||`layer-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const updateProject=(setProject,fn)=>setProject(old=>old?fn(old):old);
const DocxEditor=React.lazy(()=>import('./DocxDocumentEditor.jsx').then(module=>({default:module.DocxDocumentEditor})));
const ImportedResumeEditor=React.lazy(()=>import('../features/importedResume/ImportedResumeEditor.jsx'));

export function DocumentLibrary({onOpen,onToast}) {
  const [projects,setProjects]=useState([]),[loading,setLoading]=useState(true),input=useRef(null),wordInput=useRef(null);
  const refresh=async()=>{setLoading(true);try{setProjects(await listDocumentProjects())}catch{onToast('No se pudieron cargar los documentos guardados')}finally{setLoading(false)}};
  useEffect(()=>{refresh()},[]);
  const importFile=async(file,type)=>{if(!file)return;try{const project=type==='docx'?await createDocxProject(file):await createPdfProject(file);await refresh();onOpen(project.id)}catch(error){onToast(error.message||`No se pudo importar el ${type.toUpperCase()}`)}};
  return <main className="documents-page">
    <div className="documents-heading">
      <div><span>DOCUMENTOS</span><h1>Edita tus archivos originales.</h1><p>Los documentos y currículums importados se guardan como proyectos independientes en este navegador; el archivo fuente nunca se sobrescribe.</p></div>
      <div className="documents-import-actions">
        <Button className="button-primary" onClick={()=>input.current?.click()}><FilePlus size={16}/> Importar PDF</Button>
        <Button variant="outline" onClick={()=>wordInput.current?.click()}>Importar DOCX</Button>
        <input ref={input} hidden type="file" accept="application/pdf,.pdf" onChange={event=>{const file=event.target.files?.[0];event.target.value='';importFile(file,'pdf')}}/>
        <input ref={wordInput} hidden type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={event=>{const file=event.target.files?.[0];event.target.value='';importFile(file,'docx')}}/>
      </div>
    </div>
    <div className="document-project-grid">
      {loading?<p>Cargando documentos…</p>:projects.length?projects.map(project=><article className="document-project-card" key={project.id}>
        <div className="document-project-icon">{project.type==='imported-resume'?'CV':project.type==='docx'?'DOCX':'PDF'}</div>
        <div><b>{project.name}</b><span>{project.type==='imported-resume'?'Currículum editable · ':project.type==='docx'?'Word · ':`${project.pageCount} página(s) · `}{new Date(project.updatedAt).toLocaleDateString()}</span></div>
        <Button variant="outline" onClick={()=>onOpen(project.id)}>Abrir</Button>
        <button className="text-danger" title="Eliminar proyecto" onClick={async()=>{try{await deleteDocumentProject(project.id);await refresh()}catch{onToast('No se pudo eliminar el proyecto. Vuelve a intentarlo.')}}}><Trash2 size={15}/></button>
      </article>):<div className="documents-empty"><FilePlus size={24}/><b>Aún no hay documentos</b><span>Importa un PDF o DOCX para editarlo como proyecto nuevo.</span></div>}
    </div>
  </main>;
}

function PdfThumbnail({document,descriptor,index,selected,onClick,baseRotation}) {
  const canvasRef=useRef(null);
  useEffect(()=>{let cancelled=false,task;if(!canvasRef.current)return;if(descriptor.sourcePage===null){const canvas=canvasRef.current;canvas.width=100;canvas.height=Math.round(100*(descriptor.height/descriptor.width));const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);return} (async()=>{const {renderPdfPage}=await import('../adapters/pdfImport.js');task=await renderPdfPage(document,descriptor.sourcePage+1,canvasRef.current,16,(baseRotation[descriptor.sourcePage]||0)+(descriptor.rotation||0));if(cancelled){task.cancel();return}await task.promise})().catch(()=>{});return()=>{cancelled=true;task?.cancel()}},[document,descriptor,baseRotation]);
  return <button className={`pdf-page-thumbnail ${selected?'selected':''}`} draggable onClick={onClick} onDragStart={event=>event.dataTransfer.setData('text/pdf-page-index',String(index))} onDragOver={event=>{if(event.dataTransfer.types.includes('text/pdf-page-index'))event.preventDefault()}} onDrop={event=>{event.preventDefault();const raw=event.dataTransfer.getData('text/pdf-page-index');if(raw!==''&&Number.isInteger(Number(raw)))onClick({moveFrom:Number(raw)})}}><canvas ref={canvasRef}/><span>Página {index+1}</span></button>;
}

function PdfEditorSurface({document,descriptor,project,selectedOverlayId,setSelectedOverlayId,updateOverlay,onSelectText,zoom,onToast}) {
  const canvasRef=useRef(null),surfaceRef=useRef(null),gesture=useRef(null),[dimensions,setDimensions]=useState({width:595,height:842}),[textItems,setTextItems]=useState([]),[textViewport,setTextViewport]=useState(null);
  const sourcePage=descriptor.sourcePage;
  useEffect(()=>{let cancelled=false,task;if(sourcePage===null){const sideways=(descriptor.rotation||0)%180!==0;setDimensions({width:(sideways?descriptor.height:descriptor.width)*zoom/100,height:(sideways?descriptor.width:descriptor.height)*zoom/100});setTextItems([]);setTextViewport(null);return} (async()=>{const {renderPdfPage}=await import('../adapters/pdfImport.js'),page=await document.getPage(sourcePage+1),rotation=(project.originalRotations?.[sourcePage]||0)+(descriptor.rotation||0);if(cancelled)return;task=await renderPdfPage(document,sourcePage+1,canvasRef.current,zoom,rotation);if(cancelled){task.cancel();await task.promise.catch(()=>{});return}await task.promise;if(cancelled)return;setDimensions({width:task.width,height:task.height});setTextViewport(task.viewport);const content=await page.getTextContent();if(!cancelled)setTextItems(content.items)})().catch(error=>{if(!cancelled&&error.name!=='RenderingCancelledException')onToast(error.message||'No se pudo representar esta página')});return()=>{cancelled=true;task?.cancel()}},[document,sourcePage,descriptor.id,descriptor.rotation,descriptor.width,descriptor.height,project.originalRotations,zoom,onToast]);
  const textBoxes=useMemo(()=>{if(!textViewport)return[];return textItems.filter(item=>item.str?.trim()).map((item,index)=>{const [a,b,c,d,e,f]=item.transform,[left,baseline]=textViewport.convertToViewportPoint(e,f),fontSize=Math.hypot(a,b)*(zoom/100),top=baseline-fontSize;return{id:index,text:item.str,leftPx:left,topPx:top,widthPx:item.width*(zoom/100),heightPx:fontSize*1.3,fontSize:fontSize/(zoom/100),x:left/dimensions.width,y:top/dimensions.height,w:item.width*(zoom/100)/dimensions.width,h:fontSize*1.3/dimensions.height}})},[textItems,textViewport,zoom,dimensions]);
  const pointerDown=(event,overlay,mode='move')=>{event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);const bounds=surfaceRef.current.getBoundingClientRect();gesture.current={id:overlay.id,mode,startX:event.clientX,startY:event.clientY,initial:{...overlay},bounds}};
  const pointerMove=event=>{const current=gesture.current;if(!current)return;const dx=(event.clientX-current.startX)/current.bounds.width,dy=(event.clientY-current.startY)/current.bounds.height;updateOverlay(current.id,current.mode==='resize'?{w:Math.max(.04,current.initial.w+dx),h:Math.max(.03,current.initial.h+dy)}:{x:Math.max(0,Math.min(1-current.initial.w,current.initial.x+dx)),y:Math.max(0,Math.min(1-current.initial.h,current.initial.y+dy))})};
  const pointerEnd=()=>{gesture.current=null};
  return <div className="pdf-editor-scroll"><div ref={surfaceRef} className="pdf-editor-page-surface" style={{width:dimensions.width,height:dimensions.height}} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}>
    {sourcePage===null?<div className="pdf-blank-page"/>:<canvas ref={canvasRef}/>}
    {textBoxes.map(box=><button key={box.id} className="pdf-selectable-text" style={{left:box.leftPx,top:box.topPx,width:Math.max(8,box.widthPx),height:Math.max(8,box.heightPx)}} title="Seleccionar texto original" onClick={()=>onSelectText(box)}/ >)}
    {(descriptor.overlays||[]).map(overlay=><div key={overlay.id} className={`pdf-overlay-item overlay-${overlay.type} ${selectedOverlayId===overlay.id?'selected':''}`} style={{left:`${overlay.x*100}%`,top:`${overlay.y*100}%`,width:`${overlay.w*100}%`,height:`${overlay.h*100}%`,color:overlay.color,fontFamily:overlay.font||'Helvetica',fontSize:`${overlay.fontSize*zoom/100}px`,borderColor:overlay.color,background:overlay.type==='redaction'?'#fff':overlay.fill||undefined}} onPointerDown={event=>pointerDown(event,overlay)} onClick={event=>{event.stopPropagation();setSelectedOverlayId(overlay.id)}}>{overlay.type==='image'?<img src={overlay.dataUrl} alt="Elemento insertado" draggable="false"/>:overlay.type==='line'?<span/>:overlay.text}<button className="pdf-overlay-resize" onPointerDown={event=>pointerDown(event,overlay,'resize')} aria-label="Cambiar tamaño"/> </div>)}
  </div></div>;
}

export function PdfDocumentEditor({projectId,onBack,onToast}) {
  const [project,setProject]=useState(null),[document,setDocument]=useState(null),[selectedPage,setSelectedPage]=useState(0),[selectedOverlayId,setSelectedOverlayId]=useState(null),[selectedText,setSelectedText]=useState(null),[zoom,setZoom]=useState(100),[fontSize]=useState(18),[font]=useState('Helvetica'),[color]=useState('#202020'),[exporting,setExporting]=useState(false),[loadError,setLoadError]=useState(''),imageInput=useRef(null),exportLock=useRef(false);
  useEffect(()=>{let cancelled=false;let loadedDocument;(async()=>{try{const saved=await loadDocumentProject(projectId);if(!saved)throw new Error('No se encontró el proyecto en este navegador');loadedDocument=await (await import('../adapters/pdfImport.js')).openPdfDocument(saved.sourceBytes);if(cancelled){await loadedDocument.destroy();return}setProject(saved);setDocument(loadedDocument)}catch(error){if(!cancelled)setLoadError(error.message||'No se pudo abrir el PDF')}})();return()=>{cancelled=true;loadedDocument?.destroy()}},[projectId]);
  const {status:savingStatus,schedule,flush}=useProjectAutosave(projectId,onToast);
  useEffect(()=>{if(project)schedule(project)},[project,schedule]);
  const leave=async()=>{try{await flush();onBack()}catch{onToast('No se pudo guardar. Reintenta o descarga el PDF antes de salir.')}};
  const page=project?.pages?.[selectedPage],selectedOverlay=page?.overlays?.find(item=>item.id===selectedOverlayId);
  useEffect(()=>{setSelectedText(null);setSelectedOverlayId(null)},[page?.id,page?.rotation]);
  const setPages=fn=>updateProject(setProject,old=>({...old,pages:fn(old.pages)}));
  const updateOverlay=(id,changes)=>setPages(pages=>pages.map((item,index)=>index===selectedPage?{...item,overlays:item.overlays.map(overlay=>overlay.id===id?{...overlay,...changes}:overlay)}:item));
  const addOverlay=(type,extra={})=>{if(!page)return;const layer={id:newId(),type,x:.15,y:.13,w:type==='line'?.55:.45,h:type==='line'?.025:.1,text:type==='text'?'Texto nuevo':type==='annotation'?'Anotación':undefined,font,fontSize,color,...extra};setPages(pages=>pages.map((item,index)=>index===selectedPage?{...item,overlays:[...item.overlays,layer]}:item));setSelectedOverlayId(layer.id);setSelectedText(null)};
  const addBlank=position=>{setPages(pages=>insertBlankPage(pages,position==='start'?0:position==='end'?pages.length:selectedPage+1,page,newId()));setSelectedPage(position==='start'?0:position==='end'?project.pages.length:selectedPage+1)};
  const duplicate=()=>{setPages(pages=>duplicatePage(pages,selectedPage,newId()));setSelectedPage(selectedPage+1)};
  const remove=()=>{if(project.pages.length<=1){onToast('El proyecto debe conservar al menos una página');return}setPages(pages=>pages.filter((_,index)=>index!==selectedPage));setSelectedPage(Math.max(0,selectedPage-1))};
  const rotate=()=>setPages(pages=>pages.map((item,index)=>index===selectedPage?{...item,rotation:((item.rotation||0)+90)%360}:item));
  const movePage=(from,to)=>{if(from===to)return;setPages(pages=>reorderPages(pages,from,to));setSelectedPage(to)};
  const addImage=event=>{const file=event.target.files?.[0];event.target.value='';if(!file)return;if(!['image/png','image/jpeg'].includes(file.type)){onToast('Elige una imagen PNG o JPG');return}const reader=new FileReader();reader.onload=()=>addOverlay('image',{dataUrl:reader.result,w:.25,h:.25});reader.readAsDataURL(file)};
  const replaceText=()=>{if(!selectedText)return;const value=window.prompt('Texto de reemplazo (se cubrirá visualmente el texto original):',selectedText.text);if(value===null)return;const mask={id:newId(),type:'redaction',x:selectedText.x,y:selectedText.y,w:Math.max(selectedText.w,.02),h:Math.max(selectedText.h,.025),color:'#ffffff'};const layer={...mask,id:newId(),type:'text',text:value,font,fontSize:selectedText.fontSize,color};addOverlay('redaction',mask);addOverlay('text',layer);setSelectedText(null);onToast('Corrección visual agregada; el texto interno original sigue en el PDF')};
  const exportPdf=async()=>{if(exportLock.current)return;exportLock.current=true;setExporting(true);try{await downloadPdfProject(project);onToast('PDF editado descargado; el original permanece intacto')}catch(error){onToast(error.message||'No se pudo exportar el PDF')}finally{exportLock.current=false;setExporting(false)}};
  if(loadError)return <main className="pdf-editor-loading"><button onClick={onBack}>Volver a documentos</button><p role="alert">{loadError}</p></main>;
  if(!project||!document)return <main className="pdf-editor-loading"><button onClick={onBack}><ArrowLeft size={16}/> Documentos</button><p>Abriendo documento…</p></main>;
  return <main className="pdf-document-editor">
    <header className="pdf-editor-topbar">
      <button onClick={leave}><ArrowLeft size={16}/> Documentos</button>
      <div><b>{project.name}</b><small role="status">{savingStatus==='saving'?'Guardando…':savingStatus==='error'?'Error al guardar':'Guardado en este navegador'}</small></div>
      <Button className="button-primary" disabled={exporting} onClick={exportPdf}><Download size={15}/>{exporting?'Preparando…':'Descargar PDF'}</Button>
    </header>
    <section className="pdf-editor-workspace">
      <aside className="pdf-pages-sidebar">
        <div className="pdf-pages-heading"><b>Páginas · {project.pages.length}</b><button title="Agregar página en blanco al inicio" onClick={()=>addBlank('start')}><FilePlus size={15}/></button><button title="Agregar página en blanco al final" onClick={()=>addBlank('end')}><Plus size={15}/></button></div>
        {project.pages.map((descriptor,index)=><div key={descriptor.id}>
          <PdfThumbnail document={document} descriptor={descriptor} index={index} selected={index===selectedPage} baseRotation={project.originalRotations||[]} onClick={event=>event?.moveFrom!==undefined?movePage(event.moveFrom,index):setSelectedPage(index)}/>
          <div className="pdf-thumb-actions">
            <button title="Duplicar página" onClick={()=>{setSelectedPage(index+1);setPages(pages=>duplicatePage(pages,index,newId()))}}><Copy size={12}/></button>
            <button title="Eliminar página" disabled={project.pages.length<=1} onClick={()=>{setPages(pages=>pages.filter((_,i)=>i!==index));setSelectedPage(Math.max(0,index-1))}}><Trash2 size={12}/></button>
          </div>
        </div>)}
      </aside>
      <div className="pdf-editor-center">
        <div className="pdf-edit-toolbar">
          <button onClick={()=>addBlank('start')}><FilePlus size={14}/> Página al inicio</button>
          <button onClick={()=>addBlank('after')}><FilePlus size={14}/> Página después</button>
          <button onClick={()=>addBlank('end')}><FilePlus size={14}/> Página al final</button>
          <button onClick={duplicate}><Copy size={14}/> Duplicar</button>
          <button onClick={remove} disabled={project.pages.length<=1}><Trash2 size={14}/> Eliminar</button>
          <button onClick={rotate}><RotateCw size={14}/> Girar 90°</button><span/>
          <button onClick={()=>addOverlay('text')}><Type size={14}/> Texto</button>
          <button onClick={()=>imageInput.current?.click()}><ImageIcon size={14}/> Imagen</button>
          <input ref={imageInput} hidden type="file" accept="image/png,image/jpeg" onChange={addImage}/>
          <button onClick={()=>addOverlay('rectangle')}><Square size={14}/> Cuadro</button>
          <button onClick={()=>addOverlay('line')}><Minus size={14}/> Línea</button>
          <button onClick={()=>addOverlay('annotation')}><Move size={14}/> Anotación</button>
          <label>Zoom <input type="range" min="60" max="160" step="10" value={zoom} onChange={event=>setZoom(Number(event.target.value))}/>{zoom}%</label>
        </div>
        <PdfEditorSurface document={document} descriptor={page} project={project} selectedOverlayId={selectedOverlayId} setSelectedOverlayId={setSelectedOverlayId} updateOverlay={updateOverlay} onSelectText={box=>{setSelectedText(box);setSelectedOverlayId(null)}} zoom={zoom} onToast={onToast}/>
        <div className="pdf-editor-bottom"><span>Página {selectedPage+1} de {project.pages.length} · el contenido original se conserva en su lugar</span><div><button disabled={selectedPage<=0} onClick={()=>movePage(selectedPage,selectedPage-1)}><ArrowLeft size={13}/> Subir</button><button disabled={selectedPage>=project.pages.length-1} onClick={()=>movePage(selectedPage,selectedPage+1)}>Bajar <ArrowRight size={13}/></button></div></div>
      </div>
      <aside className="pdf-properties-panel">
        <b>{selectedOverlay?'Elemento agregado':selectedText?'Texto original seleccionado':'Documento original'}</b>
        {selectedOverlay?<>
          <label>Texto<textarea value={selectedOverlay.text||''} onChange={event=>updateOverlay(selectedOverlay.id,{text:event.target.value})}/></label>
          <label>Tipografía<select value={selectedOverlay.font||'Helvetica'} onChange={event=>updateOverlay(selectedOverlay.id,{font:event.target.value})}><option>Helvetica</option><option>Helvetica-Bold</option><option>Times-Roman</option><option>Courier</option></select></label>
          <label>Tamaño <input type="number" min="6" max="100" value={selectedOverlay.fontSize||18} onChange={event=>updateOverlay(selectedOverlay.id,{fontSize:Math.max(6,Math.min(100,Number(event.target.value)||18))})}/></label>
          <label>Color <input type="color" value={selectedOverlay.color||'#202020'} onChange={event=>updateOverlay(selectedOverlay.id,{color:event.target.value})}/></label>
          <Button variant="outline" onClick={()=>setPages(pages=>pages.map((item,index)=>index===selectedPage?{...item,overlays:item.overlays.filter(overlay=>overlay.id!==selectedOverlay.id)}:item))}><Trash2 size={14}/> Quitar elemento</Button>
        </>:selectedText?<>
          <p>“{selectedText.text}”</p><p className="pdf-editor-note">No se reemplaza el texto interno del PDF. La corrección lo cubrirá y añadirá texto encima; el aspecto puede variar sobre fondos complejos.</p>
          <Button variant="outline" onClick={replaceText}><Type size={14}/> Cubrir y reemplazar visualmente</Button>
        </>:<>
          <p>{project.pages.length} páginas en el proyecto. Los originales permanecen sin cambios.</p>
          <p className="pdf-editor-note">Haz clic sobre el texto para seleccionarlo. Si el PDF no contiene texto seleccionable (por ejemplo, un escaneo), se mostrará la página, pero no se podrá seleccionar hasta aplicar OCR.</p>
        </>}
      </aside>
    </section>
  </main>;
}

export function DocumentEditorRouter({projectId,onBack,onToast}){
  const [type,setType]=useState(null),[error,setError]=useState('');
  useEffect(()=>{let cancelled=false;setType(null);setError('');loadDocumentProject(projectId).then(project=>{if(!project)throw new Error('No se encontró el proyecto guardado en este navegador');if(!cancelled)setType(project.type||'pdf')}).catch(error=>{if(!cancelled)setError(error.message||'No se pudo abrir el documento')});return()=>{cancelled=true}},[projectId]);
  if(error)return <main className="pdf-editor-loading"><button onClick={onBack}>Volver a documentos</button><p role="alert">{error}</p></main>;
  if(!type)return <main className="pdf-editor-loading">Abriendo documento…</main>;
  if(type==='imported-resume')return <React.Suspense fallback={<main className="pdf-editor-loading">Abriendo currículum importado…</main>}><ImportedResumeEditor key={projectId} projectId={projectId} onBack={onBack} onToast={onToast}/></React.Suspense>;
  if(type==='docx')return <React.Suspense fallback={<main className="pdf-editor-loading">Cargando editor Word…</main>}><DocxEditor key={projectId} projectId={projectId} onBack={onBack} onToast={onToast}/></React.Suspense>;
  return <PdfDocumentEditor key={projectId} projectId={projectId} onBack={onBack} onToast={onToast}/>;
}
