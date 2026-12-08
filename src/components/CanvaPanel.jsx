import React, { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, FileText, Link2, RefreshCw, Search } from 'lucide-react';
import { canvaRequest, canvaUrl, httpsUrl } from '../adapters/canva.js';

export default function CanvaPanel({ onToast }) {
  const [status, setStatus] = useState(null), [error, setError] = useState('');
  const [designs, setDesigns] = useState([]), [busy, setBusy] = useState(false), [query, setQuery] = useState('');
  const [continuation, setContinuation] = useState(''), searchQuery = useRef(''), locked = useRef(false);
  const refresh = async () => {
    try { const data = await canvaRequest('status'); setStatus(data); setError(''); return data; }
    catch (error) { setError(error.message); return null; }
  };
  useEffect(() => {
    const controller = new AbortController();
    canvaRequest('status', { signal: controller.signal }).then(setStatus).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);
  const run = async task => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try { await task(); }
    catch (error) { const message = error.name === 'TimeoutError' ? 'Canva tardó demasiado. Inténtalo de nuevo.' : error.message; setError(message); onToast(message); }
    finally { locked.current = false; setBusy(false); }
  };
  const load = (more = false) => run(async () => {
    if (!more) searchQuery.current = query.trim();
    const params = new URLSearchParams({ query: searchQuery.current });
    if (more && continuation) params.set('continuation', continuation);
    const data = await canvaRequest(`designs?${params}`);
    setDesigns(previous => {
      const rows = more ? [...previous, ...(data.items || [])] : data.items || [];
      return [...new Map(rows.map(row => [row.id, row])).values()];
    });
    setContinuation(data.continuation || '');
  });
  const disconnect = () => run(async () => {
    await canvaRequest('disconnect', { method: 'POST', csrfToken: status?.csrfToken });
    setDesigns([]); setContinuation(''); await refresh(); onToast('Canva desconectado');
  });
  const exportDesign = id => {
    if (locked.current) return;
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    run(async () => {
      try {
        const data = await canvaRequest('export', { method: 'POST', csrfToken: status?.csrfToken, body: JSON.stringify({ designId: id }) });
        const url = httpsUrl(data.downloadUrl);
        if (!url) throw new Error('La descarga de Canva no es válida.');
        if (popup) popup.location.replace(url); else window.location.assign(url);
        onToast('PDF de Canva listo para descargar');
      } catch (error) { popup?.close(); throw error; }
    });
  };
  return <section className="form-section canva-section" aria-busy={busy}>
    <div className="section-heading"><span className="section-icon canva-icon">C</span><div><h3>Canva Connect <span className="pill">Opcional</span></h3><p>Consulta tus diseños autorizados y descarga una copia PDF.</p></div></div>
    {error&&<div className="canva-info" role="alert"><span>{error}</span><button className="text-button" onClick={refresh} disabled={busy}>Reintentar conexión</button></div>}
    {!status&&!error&&<p role="status">Comprobando conexión…</p>}
    {status&&!status.configured&&<div className="canva-info"><Link2 size={16}/><span>Configura Canva Connect en el backend para conectar tu cuenta. Consulta la configuración en el README.</span></div>}
    {status?.configured&&!status.connected&&<a className="button-secondary" href={canvaUrl('connect')}><ExternalLink size={15}/> Conectar con Canva</a>}
    {status?.connected&&<>
      <div className="canva-actions"><button className="button-secondary" onClick={()=>load()} disabled={busy}><RefreshCw size={14}/>{busy?'Procesando…':'Cargar mis diseños'}</button><button className="text-button" onClick={disconnect} disabled={busy}>Desconectar</button></div>
      <form className="canva-search" onSubmit={event=>{event.preventDefault();load()}}><Search size={14}/><input aria-label="Buscar diseños Canva" maxLength={256} value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar entre mis diseños"/><button disabled={busy}>Buscar</button></form>
      <div className="canva-design-list">{designs.map(item=><article className="canva-design" key={item.id}>
        {httpsUrl(item.thumbnail?.url)?<img src={httpsUrl(item.thumbnail.url)} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<div className="canva-no-thumb"><FileText size={20}/></div>}
        <span><b>{item.title||'Diseño sin título'}</b><small>{item.updated_at?new Date(item.updated_at*1000).toLocaleDateString('es'):'Diseño autorizado'}</small></span>
        <div>{httpsUrl(item.urls?.edit_url)&&<a href={httpsUrl(item.urls.edit_url)} target="_blank" rel="noreferrer" aria-label={`Abrir ${item.title||'diseño'} en Canva`}><ExternalLink size={16}/></a>}<button aria-label={`Exportar ${item.title||'diseño'} a PDF`} disabled={busy} onClick={()=>exportDesign(item.id)}><Download size={16}/></button></div>
      </article>)}</div>
      {!designs.length&&!busy&&<p className="field-help">Carga tus diseños o prueba otra búsqueda.</p>}
      {continuation&&<button className="button-secondary" disabled={busy} onClick={()=>load(true)}>Cargar más diseños</button>}
    </>}
  </section>;
}
