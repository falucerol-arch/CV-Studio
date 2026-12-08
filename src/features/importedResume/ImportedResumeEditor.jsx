import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, ArrowDown, Download, Eye, GripVertical, ImagePlus, Plus, Trash2, Undo2, X } from 'lucide-react';
import { loadDocumentProject } from '../../adapters/documentProjects.js';
import { useProjectAutosave } from '../../hooks/useProjectAutosave.js';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { SECTION_TYPES, addElement, addSection, deleteElements, layoutWarnings, moveSection, uid, updateElement } from './model.js';
import './styles.css';

function OriginalDialog({project,onClose}) {
  const ref=useDialogFocus(true,onClose),[url,setUrl]=useState('');
  useEffect(()=>{const value=URL.createObjectURL(new Blob([project.referencePdf],{type:'application/pdf'}));setUrl(value);return()=>URL.revokeObjectURL(value)},[project.referencePdf]);
  return <div className="resume-import-overlay"><section ref={ref} className="original-resume-dialog" role="dialog" aria-modal="true" aria-label="Documento original de referencia"><header><h2>Original de referencia</h2><button className="icon-btn" aria-label="Cerrar original" onClick={onClose}><X size={20}/></button></header><iframe src={url} title="Currículum original"/><p>Esta vista no cambia al editar. La descarga utiliza los elementos reconstruidos del proyecto.</p></section></div>;
}
function ElementContent({item,box,assets}) {
  if(item.type==='image')return <img src={assets[item.assetId]?.dataUrl} alt={item.decoration?'Decoración':'Fotografía o imagen importada'} draggable="false"/>;
  if(item.type==='shape')return <svg viewBox={item.viewBox.join(' ')} preserveAspectRatio="none" aria-hidden="true"><path d={item.path} fill={box.fill||item.fill||'none'} stroke={item.stroke||'none'} strokeWidth={box.strokeWidth||1}/></svg>;
  const unchanged=['pdf','ocr'].includes(item.provenance)&&item.text===item.originalText&&!item.text.includes('\n');
  let stretch=1;
  if(unchanged&&item.text){
    const context=document.createElement('canvas').getContext('2d');
    context.font=`${box.italic?'italic ':''}${box.bold?'bold ':''}${box.fontSize}px "${box.fontFamily}"`;
    const width=context.measureText(item.text).width;
    if(width)stretch=box.width/width;
  }
  return <div className="imported-text-content" style={{fontFamily:box.fontFamily,fontSize:box.fontSize,fontWeight:box.bold?700:400,fontStyle:box.italic?'italic':'normal',lineHeight:box.lineHeight||1.25,color:box.color,...(unchanged?{whiteSpace:'pre',transform:`scaleX(${stretch})`,transformOrigin:'top left'}:{})}}>{item.text||<span className="empty-text-placeholder">Escribe aquí…</span>}</div>;
}
export default function ImportedResumeEditor({projectId,onBack,onToast}) {
  const [project,setProject]=useState(null),[error,setError]=useState(''),[pageId,setPageId]=useState(''),[selected,setSelected]=useState(''),[editing,setEditing]=useState('');
  const [zoom,setZoom]=useState(90),[sectionType,setSectionType]=useState('experience'),[original,setOriginal]=useState(false),[exporting,setExporting]=useState(false),[exportError,setExportError]=useState(''),[historyCount,setHistoryCount]=useState(0);
  const history=useRef([]),current=useRef(null),surface=useRef(null),gesture=useRef(null),imageInput=useRef(null),exportLock=useRef(false);
  const {status,schedule,flush}=useProjectAutosave(projectId,onToast);
  useEffect(()=>{let cancelled=false;loadDocumentProject(projectId).then(value=>{
    if(!value||value.type!=='imported-resume'||value.schemaVersion!==1)throw new Error('No se encontró un proyecto importado compatible.');
    if(!cancelled){current.current=value;setProject(value);setPageId(value.layout.pages[0].id);}
  }).catch(error=>{if(!cancelled)setError(error.message)});return()=>{cancelled=true}},[projectId]);
  useEffect(()=>{if(project)schedule(project)},[project,schedule]);
  const change=fn=>{
    const before=current.current,next=fn(before);if(next===before)return;
    history.current=[...history.current.slice(-24),before];setHistoryCount(history.current.length);
    current.current=next;setProject(next);
  };
  const undo=()=>{const previous=history.current.pop();if(!previous)return;current.current=previous;setProject(previous);setHistoryCount(history.current.length);setEditing('');setSelected('');if(!previous.layout.pages.some(p=>p.id===pageId))setPageId(previous.layout.pages[0].id)};
  const page=project?.layout.pages.find(page=>page.id===pageId)||project?.layout.pages[0],item=project?.content[selected],box=project?.layout.elements[selected];
  const select=id=>{setSelected(id);setEditing('');if(project.layout.elements[id])setPageId(project.layout.elements[id].pageId)};
  const alter=changes=>change(value=>updateElement(value,selected,changes));
  const remove=ids=>{change(value=>deleteElements(value,ids));setSelected('');setEditing('')};
  const leave=async()=>{try{await flush();onBack()}catch{onToast('No se pudo guardar. Descarga el documento o vuelve a intentarlo.')}};
  const addGroup=()=>{const next=addSection(current.current,sectionType,page.id);change(()=>next);const first=next.sections.at(-1).elementIds[0];setPageId(next.layout.elements[first].pageId);setSelected(first)};
  const addText=()=>{let id;change(value=>{const next={...value,content:{...value.content},layout:{...value.layout,elements:{...value.layout.elements},pages:value.layout.pages.map(p=>({...p,elementIds:[...p.elementIds]}))}};id=addElement(next,page.id,{type:'text',text:'',originalText:''},{x:40,y:40,width:250,height:50,fontFamily:'Arial',fontSize:12,color:'#202326',lineHeight:1.25});return next});setSelected(id);setEditing(id)};
  const addImage=async event=>{
    const file=event.target.files?.[0];event.target.value='';if(!file)return;
    try{
      if(!['image/png','image/jpeg'].includes(file.type)||file.size>5*1024*1024)throw new Error('Selecciona una imagen PNG/JPG de hasta 5 MB.');
      const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
      const image=new Image();image.src=dataUrl;await image.decode();if(image.width*image.height>20_000_000)throw new Error('La imagen tiene demasiados píxeles.');
      const assetId=uid();let nextId=selected;
      change(value=>{
        const next={...value,assets:{...value.assets,[assetId]:{dataUrl,width:image.width,height:image.height}},content:{...value.content},layout:{...value.layout,elements:{...value.layout.elements},pages:value.layout.pages.map(p=>({...p,elementIds:[...p.elementIds]}))}};
        if(value.content[selected]?.type==='image')next.content[selected]={...value.content[selected],assetId};
        else nextId=addElement(next,page.id,{type:'image',assetId},{x:40,y:40,width:100,height:100*image.height/image.width});
        return next;
      });setSelected(nextId);
    }catch(error){onToast(error.message||'No se pudo abrir la imagen.')}
  };
  const startGesture=(event,id,mode)=>{
    if(event.button!==0)return;event.preventDefault();event.stopPropagation();select(id);
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current={id,mode,x:event.clientX,y:event.clientY,box:{...current.current.layout.elements[id]},before:current.current};
  };
  const moveGesture=event=>{
    const drag=gesture.current;if(!drag)return;
    const dx=(event.clientX-drag.x)/(zoom/100),dy=(event.clientY-drag.y)/(zoom/100);
    const changeBox=drag.mode==='resize'?{width:Math.max(10,Math.min(page.width-drag.box.x,drag.box.width+dx)),height:Math.max(8,Math.min(page.height-drag.box.y,drag.box.height+dy))}:{x:Math.max(0,Math.min(page.width-drag.box.width,drag.box.x+dx)),y:Math.max(0,Math.min(page.height-drag.box.height,drag.box.y+dy))};
    const next=updateElement(current.current,drag.id,changeBox);current.current=next;setProject(next);
  };
  const endGesture=()=>{if(!gesture.current)return;history.current=[...history.current.slice(-24),gesture.current.before];setHistoryCount(history.current.length);gesture.current=null};
  const fitHeight=()=>{
    const element=surface.current?.querySelector(`[data-element-id="${selected}"] .imported-text-content`);
    if(element)alter({height:Math.max(box.fontSize*1.3,element.scrollHeight+box.fontSize*.5)});
  };
  const assignSection=sectionId=>change(value=>({
    ...value,content:{...value.content,[selected]:{...value.content[selected],sectionId}},
    sections:value.sections.map(section=>({...section,elementIds:[...section.elementIds.filter(id=>id!==selected),...(section.id===sectionId?[selected]:[])]})),
  }));
  const download=async format=>{
    if(exportLock.current)return;exportLock.current=true;setExporting(true);setExportError('');
    try{await(await import('./exportResume.js')).downloadImportedResume(current.current,format);onToast(`Currículum ${format.toUpperCase()} descargado`)}
    catch(error){setExportError(error.message||'No se pudo exportar.')}
    finally{exportLock.current=false;setExporting(false)}
  };
  if(error)return <main className="pdf-editor-loading"><button onClick={onBack}>Volver a documentos</button><p role="alert">{error}</p></main>;
  if(!project)return <main className="pdf-editor-loading" role="status">Abriendo currículum importado…</main>;
  return <main className="imported-resume-editor">
    <header className="imported-editor-header">
      <button className="button-secondary" onClick={leave}><ArrowLeft size={16}/> Documentos</button>
      <div><strong>{project.name}</strong><span role="status">{status==='saving'?'Guardando…':status==='error'?'Error al guardar':'Proyecto editable guardado en este navegador'}</span></div>
      <button className="button-secondary" onClick={()=>setOriginal(true)}><Eye size={16}/> Ver original</button>
      <button className="button-secondary" disabled={!historyCount} onClick={undo}><Undo2 size={16}/> Deshacer</button>
      <button className="button-secondary" disabled={exporting} onClick={()=>download('docx')}><Download size={16}/> Word</button>
      <button className="button-primary" disabled={exporting} onClick={()=>download('pdf')}><Download size={16}/>{exporting?'Generando…':'Descargar PDF'}</button>
    </header>
    <details className="imported-fidelity"><summary>Reconstrucción editable · {project.warnings.length} aviso(s) de fidelidad</summary><ul>{project.warnings.map((warning,i)=><li key={i}>{warning}</li>)}</ul><p>Las secciones se identifican mediante sus encabezados. Puedes corregir la clasificación; no se completa información ausente.</p></details>
    {layoutWarnings(project).map(warning=><p className="resume-import-error" role="alert" key={warning}>{warning}</p>)}
    {exportError&&<p className="resume-import-error imported-export-error" role="alert">{exportError}</p>}
    <div className="imported-editor-workspace">
      <aside className="imported-sections">
        <h2>Secciones detectadas</h2>
        {project.sections.map((section,index)=><article key={section.id} className={item?.sectionId===section.id?'selected':''}>
          <button onClick={()=>section.elementIds[0]&&select(section.elementIds[0])}><b>{section.label}</b><small>{SECTION_TYPES[section.type]} · {section.elementIds.length} elementos</small></button>
          <div><button aria-label={`Subir sección ${section.label}`} disabled={!index} onClick={()=>change(value=>moveSection(value,section.id,-1))}><ArrowUp size={15}/></button><button aria-label={`Bajar sección ${section.label}`} disabled={index===project.sections.length-1} onClick={()=>change(value=>moveSection(value,section.id,1))}><ArrowDown size={15}/></button><button aria-label={`Eliminar sección ${section.label}`} onClick={()=>remove(section.elementIds)}><Trash2 size={15}/></button></div>
        </article>)}
        <label>Tipo de nueva sección<select value={sectionType} onChange={event=>setSectionType(event.target.value)}>{Object.entries(SECTION_TYPES).filter(([key])=>key!=='photo').map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <button className="button-secondary" onClick={addGroup}><Plus size={15}/> Agregar sección</button>
        <h2>Elementos de la página</h2>
        <div className="imported-element-list">{page.elementIds.map(id=><button key={id} className={selected===id?'selected':''} onClick={()=>select(id)}>{project.content[id].type==='text'?(project.content[id].text||'Texto vacío').slice(0,45):project.content[id].type==='image'?(project.content[id].decoration?'Fondo / icono':'Fotografía / imagen'):'Forma / línea'}</button>)}</div>
      </aside>
      <section className="imported-canvas-area">
        <div className="imported-canvas-toolbar">
          <label>Página <select value={page.id} onChange={event=>{setPageId(event.target.value);setSelected('');setEditing('')}}>{project.layout.pages.map((p,i)=><option key={p.id} value={p.id}>{i+1}</option>)}</select> de {project.layout.pages.length}</label>
          <label>Zoom <input type="range" min="30" max="160" value={zoom} onChange={event=>setZoom(Number(event.target.value))}/>{zoom}%</label>
          <button className="button-secondary" onClick={addText}><Plus size={14}/> Texto</button>
          <button className="button-secondary" onClick={()=>imageInput.current?.click()}><ImagePlus size={14}/> Imagen</button>
          <input ref={imageInput} type="file" accept="image/png,image/jpeg" hidden onChange={addImage}/>
        </div>
        <div className="imported-canvas-scroll" onPointerMove={moveGesture} onPointerUp={endGesture} onPointerCancel={endGesture}>
          <div className="imported-page-space" style={{width:page.width*zoom/100,height:page.height*zoom/100}}>
            <div ref={surface} className="imported-page" style={{width:page.width,height:page.height,transform:`scale(${zoom/100})`}} onClick={event=>{if(event.target===event.currentTarget){setSelected('');setEditing('')}}}>
              {page.elementIds.map(id=>{
                const data=project.content[id],position=project.layout.elements[id];
                return <div key={id} data-element-id={id} className={`imported-element ${selected===id?'selected':''} ${editing===id?'editing':''}`} style={{left:position.x,top:position.y,width:position.width,height:position.height,transform:`rotate(${position.rotation||0}deg)`,opacity:position.opacity??1}} tabIndex={0} role="group" aria-label={data.type==='text'?`Texto: ${data.text.slice(0,70)}`:data.type==='image'?'Imagen importada':'Forma importada'} onClick={event=>{event.stopPropagation();if(selected!==id)select(id)}} onDoubleClick={()=>{select(id);if(data.type==='text')setEditing(id)}} onKeyDown={event=>{if(event.target.tagName==='TEXTAREA')return;if(event.key==='Enter'){select(id);if(data.type==='text')setEditing(id)}if(event.key==='Delete'){event.preventDefault();remove([id])}}}>
                  <ElementContent item={data} box={position} assets={project.assets}/>
                  {editing===id&&data.type==='text'&&<textarea autoFocus className="imported-inline-editor" aria-label="Editar texto directamente" style={{fontSize:position.fontSize,fontFamily:position.fontFamily,color:position.color}} value={data.text} onChange={event=>change(value=>updateElement(value,id,{text:event.target.value}))} onBlur={()=>setEditing('')}/>}
                  {selected===id&&<><button className="imported-move-handle" aria-label="Mover elemento" onPointerDown={event=>startGesture(event,id,'move')}><GripVertical size={14}/></button><button className="imported-resize-handle" aria-label="Cambiar tamaño del elemento" onPointerDown={event=>startGesture(event,id,'resize')}/></>}
                </div>;
              })}
            </div>
          </div>
        </div>
        <p className="imported-editor-hint">Doble clic o Enter para editar texto. Selecciona un elemento para moverlo o ajustar sus propiedades. Usa la lista para acceder a elementos superpuestos.</p>
      </section>
      <aside className="imported-properties">
        <h2>{item?'Editar elemento':'Propiedades'}</h2>
        {!item?<p>Selecciona un texto, una fotografía o una forma del documento.</p>:<>
          {item.type==='text'&&<>
            <label>Contenido<textarea aria-label="Contenido" value={item.text} rows={5} onChange={event=>alter({text:event.target.value})}/></label>
            {item.provenance==='ocr'&&<small>OCR · confianza {Math.round(item.confidence||0)} %. Revisa el texto.</small>}
            <label>Tipografía<select value={box.fontFamily||'Arial'} onChange={event=>alter({fontFamily:event.target.value})}>{['Arial','Times New Roman','Courier New','Georgia','Verdana'].map(font=><option key={font}>{font}</option>)}</select></label>
            <label>Tamaño (pt)<input type="number" min="5" max="100" value={box.fontSize} onChange={event=>alter({fontSize:Math.max(5,Math.min(100,Number(event.target.value)||11))})}/></label>
            <label>Color<input type="color" value={box.color||'#202326'} onChange={event=>alter({color:event.target.value})}/></label>
            <div className="imported-style-toggles"><label><input type="checkbox" checked={!!box.bold} onChange={event=>alter({bold:event.target.checked})}/> Negrita</label><label><input type="checkbox" checked={!!box.italic} onChange={event=>alter({italic:event.target.checked})}/> Cursiva</label></div>
            <button className="button-secondary" onClick={fitHeight}>Ajustar altura</button>
          </>}
          {item.type==='image'&&<button className="button-secondary" onClick={()=>imageInput.current?.click()}>Reemplazar imagen</button>}
          {item.type==='shape'&&<label>Color de relleno<input type="color" value={box.fill||item.fill||'#ffffff'} onChange={event=>alter({fill:event.target.value})}/></label>}
          <div className="imported-dimensions">{[['x','Posición X'],['y','Posición Y'],['width','Ancho'],['height','Alto']].map(([key,label])=><label key={key}>{label}<input type="number" step="1" min={key==='x'||key==='y'?0:1} value={Math.round(box[key]*10)/10} onChange={event=>alter({[key]:Math.max(key==='x'||key==='y'?0:1,Number(event.target.value)||0)})}/></label>)}</div>
          <label>Sección<select value={item.sectionId||''} onChange={event=>assignSection(event.target.value)}><option value="">Sin clasificar</option>{project.sections.map(section=><option key={section.id} value={section.id}>{section.label}</option>)}</select></label>
          <button className="button-secondary" onClick={()=>remove([selected])}><Trash2 size={15}/> Eliminar elemento</button>
        </>}
      </aside>
    </div>
    {original&&<OriginalDialog project={project} onClose={()=>setOriginal(false)}/>}
  </main>;
}
