import { useEffect, useMemo, useState } from 'react';
import { saveDocumentProject } from '../adapters/documentProjects.js';
import { createAutosave } from '../lib/autosave.js';

export function useProjectAutosave(projectId, onToast) {
  const [status, setStatus] = useState('saved');
  const writer = useMemo(() => createAutosave(saveDocumentProject, {
    onStatus(next, error) {
      setStatus(next);
      if (error) onToast('No se pudo guardar. Libera espacio y vuelve a intentarlo antes de salir.');
    },
  }), [projectId, onToast]);
  useEffect(() => {
    const flush = () => { writer.flush().catch(() => {}); };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, [writer]);
  useEffect(() => {
    if (status === 'saved') return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);
  return { status, schedule: writer.schedule, flush: writer.flush };
}
