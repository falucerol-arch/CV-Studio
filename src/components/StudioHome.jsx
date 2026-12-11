import React, { useId, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, Heading } from '@astryxdesign/core';
import { ArrowDown, ArrowRight, Check, FileText, FolderOpen, LayoutDashboard, LayoutTemplate, Plus, Search, Sparkles, Upload, X } from 'lucide-react';
import '../studio-home.css';
import '../ai-feature.css';

const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const updatedTime = resume => Date.parse(resume.updated) || 0;
const formatDate = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Sin fecha de edición' : `Editado el ${date.toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;
};

function EditorialDocument() {
  return (
    <div className="studio-document" aria-hidden="true">
      <div className="studio-document-top"><span>CV / 01</span><span>PERFIL PROFESIONAL</span></div>
      <div className="studio-document-name">Alex<br />Morgan<span>.</span></div>
      <p>DISEÑO DE PRODUCTO & ESTRATEGIA</p>
      <div className="studio-document-rule" />
      <div className="studio-document-columns">
        <div><b>Una mirada diferente.</b><p>Ideas claras. Experiencias que conectan. Un nuevo capítulo por escribir.</p><b>Experiencia</b><strong>Product Designer</strong><small>Estudio creativo · 2022 — Actualidad</small><i /><i /><i /><b>Educación</b><strong>Diseño y comunicación</strong><i /><i /></div>
        <div><b>Contacto</b><small>hola@alexmorgan.com</small><small>Madrid, España</small><b>Habilidades</b><small>Diseño de producto</small><small>Investigación UX</small><small>Estrategia</small><b>Idiomas</b><small>Español · Inglés</small></div>
      </div>
    </div>
  );
}

export default function StudioHome({
  resumes = [], onCreate, onMy, onTemplate, onEdit, onImport,
  templates = [], TemplateTile, ResumePreview, previewResume,
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [visibleCount, setVisibleCount] = useState(6);
  const [showAiInfo, setShowAiInfo] = useState(false);
  const [showExample, setShowExample] = useState(true);
  const galleryRef = useRef(null);
  const id = useId();
  const categories = useMemo(() => [...new Set(templates.map(template => template.category).filter(Boolean))], [templates]);
  const filteredTemplates = useMemo(() => templates.filter(template =>
    (!category || template.category === category) &&
    normalize([template.name, template.desc, template.category, template.tag].join(' ')).includes(normalize(query.trim())),
  ), [templates, category, query]);
  const recent = useMemo(() => [...resumes].sort((a, b) => updatedTime(b) - updatedTime(a)).slice(0, 3), [resumes]);
  const browseTemplates = () => {
    galleryRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    galleryRef.current?.focus({ preventScroll: true });
  };
  const resetFilters = () => { setQuery(''); setCategory(''); setVisibleCount(6); };

  return (
    <main className="studio-home">
      <nav className="studio-dashboard-nav" aria-label="Navegación del estudio">
        <div className="studio-dashboard-links">
          <span className="studio-current" aria-current="page"><LayoutDashboard size={16} /> Mi espacio</span>
          <Button variant="ghost" label="Mis currículums" icon={<FolderOpen size={16} />} onClick={onMy} />
          <Button variant="ghost" label="Plantillas" icon={<LayoutTemplate size={16} />} onClick={browseTemplates} />
        </div>
        <span className="studio-local-note"><span /> Tu estudio personal</span>
      </nav>

      <section className="studio-hero" aria-labelledby={`${id}-title`}>
        <div className="studio-hero-copy">
          <Badge className="studio-hero-badge" label="TU PRÓXIMO CAPÍTULO EMPIEZA AQUÍ" icon={<Sparkles size={13} />} />
          <Heading level={1} id={`${id}-title`} className="studio-hero-title">Tu talento.<br />Tu historia.<br /><span>Tu próximo paso.</span></Heading>
          <p>Un currículum que habla de ti. Dale forma a tu experiencia con un diseño cuidado y haz espacio para lo que viene.</p>
          <div className="studio-hero-actions">
            <Button className="studio-primary" label="Crear mi CV" size="lg" onClick={onCreate} endContent={<ArrowRight size={18} />} />
            <Button className="studio-hero-secondary" label="Explorar plantillas" variant="ghost" onClick={browseTemplates} />
          </div>
          <div className="studio-hero-details"><span><Check size={14} /> Sin cuenta</span><span><Check size={14} /> A tu ritmo</span><span><Check size={14} /> Exportación PDF</span></div>
        </div>
        <div className="studio-hero-art">
          <div className="studio-art-orbit" />
          <div className="studio-paper-back" />
          <EditorialDocument />
          <div className="studio-art-label"><span><LayoutTemplate size={19} /></span><div>Diseñado para destacar<small>El contenido lo pones tú.</small></div></div>
          <span className="studio-art-caption">UNA HISTORIA ÚNICA. LA TUYA.</span>
        </div>
      </section>

      <section className="studio-start" aria-labelledby={`${id}-start`}>
        <div className="studio-section-heading"><div><span className="studio-eyebrow">DE LA IDEA AL DOCUMENTO</span><Heading level={2} id={`${id}-start`}>¿Por dónde empezamos?</Heading></div><span className="studio-section-aside">Tú eliges el punto de partida.</span></div>
        <div className="studio-action-grid">
          <Card className="studio-action-card" padding={0}>
            <span className="studio-action-icon studio-icon-mint"><Plus size={23} /></span><span className="studio-action-number">01</span>
            <Heading level={3}>Una página en blanco</Heading><p>Tu experiencia merece su propio espacio. Construye tu CV paso a paso.</p>
            <Button variant="ghost" label="Empezar desde cero" onClick={onCreate} endContent={<ArrowRight size={16} />} />
          </Card>
          <Card className="studio-action-card" padding={0}>
            <span className="studio-action-icon studio-icon-peach"><Upload size={22} /></span><span className="studio-action-number">02</span>
            <Heading level={3}>Dale una nueva vida</Heading><p>¿Ya tienes un currículum? Importa tu documento y continúa desde ahí.</p>
            <Button variant="ghost" label="Importar currículum existente" onClick={onImport} isDisabled={!onImport} endContent={<ArrowRight size={16} />} />
          </Card>
          <Card className="studio-action-card studio-ai-card" padding={0}>
            <span className="studio-action-icon studio-icon-mint"><Sparkles size={22} /></span><Badge className="studio-ai-badge" label="ASISTENCIA IA" variant="neutral" />
            <Heading level={3}>Otra perspectiva</Heading><p>Conoce cómo la asistencia de escritura puede ayudarte a revisar tu perfil.</p>
            <Button variant="ghost" label={showAiInfo ? 'Ocultar detalles' : 'Conocer la asistencia'} onClick={() => setShowAiInfo(value => !value)} aria-expanded={showAiInfo} aria-controls={`${id}-ai`} endContent={<ArrowRight size={16} />} />
          </Card>
        </div>
        {showAiInfo && <div className="studio-ai-info" id={`${id}-ai`}><Sparkles size={20} /><p><strong>Tu voz, con una segunda mirada.</strong> La asistencia IA se configura desde el editor y requiere un proveedor disponible. Puedes crear y editar tu CV manualmente en cualquier momento.</p><Button variant="ghost" label="Cerrar información de IA" isIconOnly icon={<X size={16} />} onClick={() => setShowAiInfo(false)} /></div>}
      </section>

      <section className="studio-ai-feature" aria-labelledby={`${id}-assistant-title`}>
        <div className="studio-ai-feature-copy">
          <span className="studio-eyebrow"><Sparkles size={15} aria-hidden="true" /> CV-STUDIO AI</span>
          <Heading level={2} id={`${id}-assistant-title`}>Tu experiencia.<br />Una segunda mirada.</Heading>
          <p>Haz que tu trayectoria se entienda mejor. Revisa la redacción, identifica oportunidades y adapta tu presentación sin perder tu propia voz.</p>
          <div className="studio-ai-feature-actions">
            <Button label={resumes.length ? 'Elegir un CV para revisar' : 'Preparar mi CV'} variant="primary" onClick={resumes.length ? onMy : onCreate} endContent={<ArrowRight size={16}/>} />
            <span>Siempre decides qué aplicar.</span>
          </div>
          <p className="studio-ai-feature-privacy">La IA requiere una sesión autorizada, disponibilidad del servicio y tu consentimiento. No enviamos tu CV automáticamente.</p>
        </div>
        <ol className="studio-ai-feature-steps" aria-label="Cómo funciona el asistente">
          <li><span aria-hidden="true">01</span><div><h3>Comprende tu perfil</h3><p>Análisis y evaluación ATS orientativa, sin promesas de contratación.</p></div></li>
          <li><span aria-hidden="true">02</span><div><h3>Refina tu mensaje</h3><p>Mejora el perfil, corrige textos y contrasta tu experiencia con una oferta.</p></div></li>
          <li><span aria-hidden="true">03</span><div><h3>Revisa antes de cambiar</h3><p>Compara el original y la propuesta. Acepta, descarta o deshaz tus cambios.</p></div></li>
        </ol>
      </section>

      <section className="studio-recents" aria-labelledby={`${id}-recent`}>
        <div className="studio-section-heading"><div><span className="studio-eyebrow">TU TRABAJO, SIEMPRE A MANO</span><Heading level={2} id={`${id}-recent`}>Continúa tu historia</Heading></div><Button variant="ghost" label={`Mis currículums (${resumes.length})`} onClick={onMy} endContent={<ArrowRight size={16} />} /></div>
        {recent.length ? <div className="studio-recent-grid">{recent.map(cv => (
          <Card className="studio-recent-card" padding={0} key={cv.id}>
            <button type="button" className="studio-recent-open" onClick={() => onEdit(cv)} aria-label={`Editar ${cv.title || cv.personal?.name || 'Mi currículum'}`}>
              <div className="studio-recent-thumb" aria-hidden="true">{ResumePreview ? <div className="studio-recent-sheet"><ResumePreview cv={cv} template={cv.template} thumbnail /></div> : <FileText size={32} />}</div>
              <span className="studio-recent-copy"><strong>{cv.title || cv.personal?.name || 'Mi currículum'}</strong><span>{cv.personal?.role || 'Tu próximo paso profesional'}</span><small>{formatDate(cv.updated)}</small></span><ArrowRight size={18} />
            </button>
          </Card>
        ))}</div> : <Card className="studio-empty-recent" padding={0}><span className="studio-action-icon"><FileText size={24} /></span><div><Heading level={3}>Aquí empieza tu colección</Heading><p>Tus currículums aparecerán aquí para que puedas retomarlos cuando quieras.</p></div><Button label="Crear mi primer CV" variant="secondary" onClick={onCreate} icon={<Plus size={16} />} /></Card>}
      </section>

      <section className="studio-gallery" ref={galleryRef} tabIndex={-1} aria-labelledby={`${id}-gallery`}>
        <div className="studio-section-heading"><div><span className="studio-eyebrow">BUEN DISEÑO. MEJOR PRIMERA IMPRESIÓN.</span><Heading level={2} id={`${id}-gallery`}>Encuentra tu estilo<span className="studio-title-dot">.</span></Heading><p>Una base cuidada para una trayectoria que solo tú puedes contar.</p></div><Badge label={`${templates.length} diseños para explorar`} variant="neutral" /></div>
        <div className="studio-gallery-tools">
          <label className="studio-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label="Buscar plantillas" placeholder="Buscar por nombre, estilo o categoría…" value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(6); }} /></label>
          <label className="studio-category"><span>Estilo</span><select value={category} onChange={event => { setCategory(event.target.value); setVisibleCount(6); }}><option value="">Todos los estilos</option>{categories.map(item => <option value={item} key={item}>{item.charAt(0).toUpperCase() + item.slice(1)}</option>)}</select></label>
        </div>
         <div className="studio-gallery-status"><span role="status" aria-live="polite">{filteredTemplates.length} {filteredTemplates.length === 1 ? 'plantilla disponible' : 'plantillas disponibles'}</span><div className="studio-gallery-status-actions">{previewResume&&<label className="sample-toggle"><input type="checkbox" checked={showExample} onChange={event=>setShowExample(event.target.checked)}/><span>{showExample?'Ver con ejemplo':'Ver con mis datos'}</span></label>}{(query || category) && <Button label="Limpiar filtros" variant="ghost" size="sm" onClick={resetFilters} icon={<X size={13} />} />}</div></div>
        {filteredTemplates.length ? <div className="studio-template-grid">{filteredTemplates.slice(0, visibleCount).map((template, index) => (
          <div className="studio-template-wrap" key={template.id}>
            <span className="studio-template-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
             {TemplateTile ? <TemplateTile template={template} cv={showExample?null:previewResume} onClick={() => onTemplate(template.id)} /> : <Button label={template.name} onClick={() => onTemplate(template.id)} />}
          </div>
        ))}</div> : <div className="studio-no-results"><Search size={28} /><Heading level={3}>{templates.length ? 'No encontramos ese estilo' : 'La colección está por llegar'}</Heading><p>{templates.length ? 'Prueba otro nombre o explora todos los diseños.' : 'Puedes empezar creando tu primer currículum.'}</p><Button label={templates.length ? 'Ver todas las plantillas' : 'Crear mi CV'} onClick={templates.length ? resetFilters : onCreate} /></div>}
        {visibleCount < filteredTemplates.length && <div className="studio-load-more"><Button label="Ver más plantillas" variant="secondary" onClick={() => setVisibleCount(count => count + 6)} endContent={<ArrowDown size={16} />} /><span>Mostrando {Math.min(visibleCount, filteredTemplates.length)} de {filteredTemplates.length}</span></div>}
      </section>
      <footer className="studio-home-footer"><span>CV Studio <span> / </span> Diseña tu siguiente capítulo.</span><span>Hecho para avanzar, a tu manera.</span></footer>
    </main>
  );
}
