import React, { useEffect, useRef, useState } from 'react';
import { Upload, X, FileText } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { importExistingResume } from './importResume.js';
import './styles.css';

export default function ImportResumeDialog({ onClose, onImported }) {
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState({message:'',progress:0});
  const [forceOcr,setForceOcr]=useState(false),[dragging,setDragging]=useState(false),input=useRef(null),controller=useRef(null),lock=useRef(false);
  const close=()=>{controller.current?.abort();onClose()};
  const dialog=useDialogFocus(true,close);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const start=async files=>{
    if(lock.current)return;
    if(files.length!==1){setError('Selecciona un solo currículum cada vez.');return;}
    lock.current=true;setBusy(true);setError('');controller.current=new AbortController();
    try{
      const project=await importExistingResume(files[0],{signal:controller.current.signal,onProgress:setStatus,forceOcr});
      if(!controller.current.signal.aborted)onImported(project);
    }catch(error){if(!controller.current.signal.aborted)setError(error?.message||(typeof error==='string'?error:'No se pudo importar el documento.'));}
    finally{lock.current=false;setBusy(false);}
  };
  return <div className="resume-import-overlay"><section ref={dialog} className="resume-import-dialog" role="dialog" aria-modal="true" aria-labelledby="resume-import-title">
    <header><div><span className="eyebrow">RECUPERA TU CURRÍCULUM</span><h2 id="resume-import-title">Importar y editar currículum existente</h2></div><button className="icon-btn" onClick={close} aria-label="Cerrar importación"><X size={20}/></button></header>
    <p>Conserva la distribución del documento y edita sus textos, fotografías y elementos sin elegir otra plantilla.</p>
    <div className={`resume-dropzone ${dragging?'dragging':''}`} onDragOver={event=>{event.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={event=>{event.preventDefault();setDragging(false);start([...event.dataTransfer.files])}}>
      <Upload size={32}/><strong>{busy?'Procesando tu documento…':'Arrastra tu currículum aquí'}</strong>
      <span>PDF, DOCX o DOC · hasta 30 MB y 30 páginas</span>
      <button className="button-primary" disabled={busy} onClick={()=>input.current?.click()}><FileText size={16}/> Seleccionar currículum</button>
      <input ref={input} hidden type="file" aria-label="Archivo de currículum existente" accept=".pdf,.docx,.doc,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={event=>{const files=[...(event.target.files||[])];event.target.value='';if(files.length)start(files)}}/>
    </div>
    <label className="resume-ocr-choice"><input type="checkbox" checked={forceOcr} disabled={busy} onChange={event=>setForceOcr(event.target.checked)}/> Aplicar OCR en todas las páginas (PDF con texto dentro de imágenes)</label>
    <p className="resume-import-privacy"><b>Tratamiento de archivos:</b> PDF y OCR se procesan en este dispositivo, sin enviar su contenido. DOC y DOCX se envían al backend de CV Studio para una conversión temporal con LibreOffice y se eliminan allí al terminar. Los proyectos se guardan en este navegador.</p>
    <p className="resume-import-note">El OCR se activa automáticamente en páginas sin texto seleccionable. Las secciones e imágenes detectadas se pueden corregir; fuentes, gráficos complejos y escaneos pueden necesitar ajustes.</p>
    {busy&&<div role="status" className="resume-import-progress"><progress max="1" value={status.progress}/><span>{status.message}</span><button className="text-button" onClick={close}>Cancelar importación</button></div>}
    {error&&<p className="resume-import-error" role="alert">{error}</p>}
  </section></div>;
}
