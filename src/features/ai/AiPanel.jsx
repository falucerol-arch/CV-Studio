import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Badge } from '@astryxdesign/core/Badge';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Banner } from '@astryxdesign/core/Banner';
import { Sparkles, LockKeyhole, ShieldCheck } from 'lucide-react';
import { getAiSession, runAiOperation, serializeResume } from './api.js';
import { getTargets, readTarget } from './serializer.js';
import './ai.css';

const labels = { analyze: 'Analizar CV', improve: 'Mejorar texto', experience: 'Mejorar experiencia', correct: 'Corregir texto', ats: 'Evaluar ATS', adapt: 'Adaptar a oferta' };
const headings = { strengths: 'Fortalezas', gaps: 'Carencias', suggestions: 'Sugerencias', matches: 'Coincidencias', missing: 'Faltantes', recommendations: 'Recomendaciones', changes: 'Cambios', keywords: 'Palabras clave', warnings: 'Avisos' };

export default function AiPanel({ cv, section, onApply, onToast }) {
  const [session, setSession] = useState(null);
  const [consent, setConsent] = useState(false);
  const [operation, setOperation] = useState('analyze');
  const [targetIndex, setTargetIndex] = useState(0);
  const [job, setJob] = useState('');
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [errorStatus, setErrorStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sessionCheck, setSessionCheck] = useState(0);
  const request = useRef(null);
  const generation = useRef(0);
  const latest = useRef({ cv, section });
  latest.current = { cv, section };
  const targets = getTargets(cv, section);
  const target = targets[targetIndex];
  const source = readTarget(cv, target);
  const targeted = ['improve', 'experience', 'correct'].includes(operation);
  const supportsApply = onApply?.aiContractVersion === 1;
  const cancel = () => { generation.current += 1; request.current?.abort(); setBusy(false); };

  useEffect(() => {
    const controller = new AbortController();
    setSession(null); setConsent(false);
    getAiSession(controller.signal).then(value => {
      if (!controller.signal.aborted) { setSession(value); setError(''); setErrorStatus(null); }
    }).catch(e => { if (!controller.signal.aborted) { setError(e.message); setErrorStatus(e.status); } });
    return () => controller.abort();
  }, [sessionCheck]);
  useEffect(() => {
    cancel(); setResult(null); setTargetIndex(0);
    return () => { generation.current += 1; request.current?.abort(); };
  }, [cv, section]);
  useEffect(() => { setHistory([]); setConsent(false); setJob(''); }, [cv.id, section]);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => { cancel(); setSession(null); setResult(null); setHistory([]); setError('La sesión ha caducado.'); }, Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [session]);

  const clear = () => { cancel(); setResult(null); setHistory([]); setJob(''); };
  const execute = async () => {
    if (!session || !consent || busy) return;
    cancel();
    const id = generation.current;
    const snapshot = cv;
    const capturedSection = section;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setError(''); setErrorStatus(null); setResult(null);
    try {
      if (targeted && (!target || !source?.trim())) throw new Error('Selecciona un campo con contenido.');
      if (operation === 'experience' && section !== 'experience') throw new Error('Selecciona una experiencia.');
      const response = await runAiOperation(operation, { consent, resume: targeted ? source : serializeResume(cv), text: source, jobDescription: job }, controller.signal, session);
      if (id === generation.current && latest.current.cv === snapshot && latest.current.section === capturedSection) {
        setResult({ ...response, snapshot, section: capturedSection, target, original: source });
      }
    } catch (e) {
      if (id === generation.current && !controller.signal.aborted) {
        setError(e.message); setErrorStatus(e.status);
        if ([401, 403].includes(e.status)) { setSession(null); setHistory([]); }
      }
    } finally { if (id === generation.current) setBusy(false); }
  };
  const commit = (entry, undo = false) => {
    const current = latest.current;
    const expectedText = undo ? entry.proposed : entry.original;
    if (!supportsApply || !consent || !session || Date.parse(session.expiresAt) <= Date.now() ||
        current.cv.id !== entry.cvId || current.section !== entry.section ||
        (!undo && current.cv !== entry.snapshot) || readTarget(current.cv, entry.target) !== expectedText) {
      setError('El destino cambió o falta el contrato seguro del editor. No se aplicó ningún cambio.'); return;
    }
    const nextText = undo ? entry.original : entry.proposed;
    try {
      const accepted = onApply(nextText, { contractVersion: 1, cvId: entry.cvId, section: entry.section, target: entry.target, expectedText, action: undo ? 'undo' : 'apply' });
      if (accepted !== true) { setError('El editor no confirmó el cambio.'); return; }
      setHistory(items => undo ? items.filter(x => x !== entry) : [...items, {
        cvId: entry.cvId, section: entry.section, target: entry.target,
        original: entry.original, proposed: entry.proposed,
      }].slice(-10));
      setResult(null); onToast?.(undo ? 'Cambio deshecho' : 'Propuesta aplicada');
    } catch { setError('El editor rechazó el cambio.'); }
  };
  const data = result?.data;
  const last = history.at(-1);
  const cannotRun = !session || !consent || busy || (targeted && !source?.trim()) || (operation === 'experience' && section !== 'experience') || (operation === 'adapt' && !job.trim());
  return <aside className="cv-ai" aria-label="Asistente de IA">
    <header className="cv-ai__header">
      <span className="cv-ai__symbol"><Sparkles size={22} aria-hidden="true"/></span>
      <div><Text type="supporting" className="cv-ai__eyebrow">TU EDITOR PROFESIONAL</Text><Heading level={2}>CV Studio AI</Heading><Text type="supporting">Mejora tu historia. Tú decides los cambios.</Text></div>
    </header>
    <div className="cv-ai__body">
    <section className="cv-ai__session" aria-label="Estado de autorización">
      <div role="status"><Badge variant={session ? 'neutral' : 'warning'} label={session ? 'Sesión autorizada' : 'IA bloqueada'} icon={session ? <ShieldCheck size={14}/> : <LockKeyhole size={14}/>}/></div>
      <Text as="p" type="supporting">{session ? 'Sesión, permiso de IA y procesamiento verificados por el servidor.' : 'Necesitas una sesión real con autorización de IA y aprobación de procesamiento.'}</Text>
      <Text as="p" type="supporting">La sesión se gestiona en el servidor. El inicio de sesión está pendiente de integración.</Text>
      <Button size="sm" label="Verificar sesión" onClick={() => { clear(); setSession(null); setConsent(false); setSessionCheck(x => x + 1); }} isDisabled={busy}/>
    </section>
    {error && <Banner role="alert" status={errorStatus === 429 ? 'warning' : 'error'} title={errorStatus === 429 ? 'Cuota o límite alcanzado' : 'No se pudo continuar'} description={errorStatus === 429 ? `${error} No se reintentará automáticamente; espera antes de volver a solicitarlo.` : error}/>}
    <details className="cv-ai__disclosure"><summary>Privacidad y datos enviados</summary>
      <div className="cv-ai__details">
      <p>Se envía a nuestro servidor y a Google Gemini el texto del campo seleccionado, o puesto, resumen, experiencias, habilidades y titulaciones para analizar, ATS y adaptar. La oferta solo se envía en ATS y adaptación. Excluimos campos de contacto, nombre, foto, empresas e instituciones.</p>
      <p>El texto libre puede contener datos personales: revísalo antes de enviarlo. Retirar el consentimiento cancela la solicitud local y borra propuestas e historial; no revoca datos ya recibidos por el proveedor. No se promete retención cero.</p>
      {session && <p>Versión de política aprobada por el servidor: {session.privacyPolicyVersion}</p>}
      <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Condiciones y tratamiento de datos de Gemini</a>
      </div>
    </details>
    <label className="cv-ai__consent"><input type="checkbox" checked={consent} disabled={!session} onChange={e => { setConsent(e.target.checked); if (!e.target.checked) clear(); }}/><span>Autorizo enviar estos datos a Gemini para la operación seleccionada.<small>Puedes retirar el consentimiento en cualquier momento.</small></span></label>
    <section className="cv-ai__editor" aria-label="Preparar solicitud">
    <Heading level={3}>¿En qué trabajamos?</Heading>
    <label className="cv-ai__field">Operación<select value={operation} onChange={e => { cancel(); setResult(null); setOperation(e.target.value); }}>
      {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    {targeted && <label className="cv-ai__field">Campo de destino<select value={targetIndex} onChange={e => { cancel(); setResult(null); setTargetIndex(Number(e.target.value)); }}>
      {!targets.length && <option value={0}>Sin destino editable con ID estable</option>}
      {targets.map((item, index) => <option key={`${item.itemId || 'personal'}-${item.field}`} value={index}>{item.label}</option>)}
    </select></label>}
    {['ats', 'adapt'].includes(operation) && <label className="cv-ai__field">Oferta laboral {operation === 'adapt' ? '(obligatoria)' : '(opcional)'}<textarea rows={4} maxLength={12000} value={job} placeholder="Pega los requisitos y responsabilidades del puesto…" onChange={e => { cancel(); setResult(null); setJob(e.target.value); }}/><small>{job.length.toLocaleString('es')} / 12.000 caracteres</small></label>}
    <details className="cv-ai__disclosure"><summary>Revisar datos antes de enviar</summary><pre>{targeted ? source || 'Campo vacío' : serializeResume(cv)}</pre>{['ats', 'adapt'].includes(operation) && <pre>{job || 'Sin oferta'}</pre>}</details>
    <div className="cv-ai__actions">
    <Button variant="primary" label={labels[operation]} isDisabled={cannotRun} isLoading={busy} onClick={execute}/>
    {busy && <Button label="Cancelar" onClick={cancel}/>}
    </div>
    <Text as="p" type="supporting">Cada envío o regeneración puede consumir cuota. El servidor no informa el saldo disponible.</Text>
    <Text as="p" type="supporting">Gemini puede equivocarse: revisa los hechos. ATS es orientativo y no garantiza resultados.</Text>
    </section>
    {!supportsApply && <Banner status="warning" title="Aplicación pendiente de integración" description="El editor padre debe implementar el contrato de targets v1 para aplicar y deshacer de forma segura."/>}
    {data && <section className="cv-ai__results" aria-label="Resultado de IA" aria-live="polite">
      <Heading level={3}>Tu revisión está lista</Heading>
      {data.score !== undefined && <Card padding={4}><div className="cv-ai__score"><strong>{data.score}<small>/100</small></strong><Text type="supporting">Compatibilidad ATS orientativa</Text></div></Card>}
      {data.improved && <><div className="cv-ai__comparison"><Card variant="muted" padding={4}><Heading level={4}>Original</Heading><p className="cv-ai__copy">{result.original}</p></Card><Card padding={4}><Heading level={4}>Propuesta</Heading><p className="cv-ai__copy">{data.improved}</p></Card></div>
        <Button label="Aplicar al campo seleccionado" isDisabled={!supportsApply || !session || !consent} onClick={() => commit({ ...result, cvId: result.snapshot.id, proposed: data.improved })}/></>}
      {data.summary && <Card padding={4}><Text as="p">{data.summary}</Text></Card>}
      {Object.entries(headings).map(([key, label]) => data[key]?.length > 0 && <section key={key}><Heading level={4}>{label}</Heading><ul>{data[key].map((item, i) => <li key={i}>{item}</li>)}</ul></section>)}
      <div className="cv-ai__actions"><Button label="Regenerar resultado" isDisabled={cannotRun} onClick={execute}/><Button variant="ghost" label="Descartar" onClick={() => setResult(null)}/></div>
      <Text as="p" type="supporting">Regenerar envía de nuevo los datos revisados con tu consentimiento vigente. No aplica cambios al CV.</Text>
    </section>}
    <section className="cv-ai__unavailable" aria-label="Funciones no disponibles"><div className="cv-ai__section-title"><Heading level={3}>Más herramientas</Heading><Badge label="Pendientes" variant="neutral"/></div>
    <Text as="p" type="supporting">Estas funciones aún no tienen soporte del backend.</Text>
    <div className="cv-ai__unavailable-actions">{['Sugerir habilidades', 'Carta de presentación', 'Traducir CV'].map(label => <Button key={label} label={label} isDisabled/>)}</div>
    </section>
    <footer className="cv-ai__history">
    <Heading level={3}>Historial de cambios</Heading>
    <Text as="p" type="supporting">{history.length} de 10 cambios · Solo en memoria durante esta sesión del panel.</Text>
    <div className="cv-ai__actions">
    {last && <Button label="Deshacer último cambio" isDisabled={!supportsApply || !session || !consent || readTarget(cv, last.target) !== last.proposed} onClick={() => commit(last, true)}/>}
    <Button variant="ghost" size="sm" label="Borrar propuestas e historial" onClick={clear}/>
    </div></footer>
    </div>
  </aside>;
}
