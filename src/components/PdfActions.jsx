import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus.js';

export default function PdfActions({ cv, generate, onToast }) {
  const [busy, setBusy] = useState(false), [preview, setPreview] = useState('');
  const cached = useRef(null), running = useRef(false);
  const dialog = useDialogFocus(Boolean(preview), () => setPreview(''));
  useEffect(() => () => { if (cached.current) URL.revokeObjectURL(cached.current.url); }, []);
  const filename = `${(cv.personal.name || 'mi-cv').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
  const run = async mode => {
    if (running.current) return;
    running.current = true; setBusy(true);
    try {
      if (cached.current?.cv !== cv) {
        const blob = await generate(cv);
        if (cached.current) URL.revokeObjectURL(cached.current.url);
        cached.current = { cv, url: URL.createObjectURL(blob) };
      }
      if (mode === 'preview') setPreview(cached.current.url);
      else {
        const anchor = document.createElement('a');
        anchor.href = cached.current.url; anchor.download = filename; anchor.click();
        onToast('PDF generado y listo para descargar');
      }
    } catch (error) { onToast(error.message || 'No se pudo generar el PDF. Inténtalo de nuevo.'); }
    finally { running.current = false; setBusy(false); }
  };
  return <>
    <button className="button-secondary json-button" disabled={busy} onClick={() => run('preview')} aria-label="Ver PDF"><Eye size={15}/><span>Ver PDF</span></button>
    <button className="button-primary download-button" disabled={busy} aria-busy={busy} onClick={() => run('download')}>{busy?<span className="spinner"/>:<Download size={16}/>}<span>{busy?'Preparando…':'Descargar PDF'}</span></button>
    {preview&&<div className="pdf-preview-overlay"><section ref={dialog} className="pdf-preview-dialog" role="dialog" aria-modal="true" aria-label="Vista previa del PDF">
      <header><h2>Tu currículum en PDF</h2><a className="button-primary" href={preview} download={filename}><Download size={15}/> Descargar</a><button className="icon-btn" aria-label="Cerrar vista previa PDF" onClick={()=>setPreview('')}><X size={20}/></button></header>
      <iframe title="PDF generado" src={preview}/>
      <p>El documento contiene texto seleccionable. <a href={preview} target="_blank" rel="noreferrer">Abrir en otra pestaña</a></p>
    </section></div>}
  </>;
}
