import { useEffect, useState } from 'react';

export function readCollection(key, validate, storage = localStorage) {
  const raw = storage.getItem(key);
  if (raw === null) return [];
  const value = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every(validate)) throw new Error('Formato de almacenamiento no válido.');
  return value;
}

export function useLocalCollection(key, validate) {
  const [initial] = useState(() => {
    try { return { value: readCollection(key, validate) }; }
    catch { return { value: [], error: 'No se pudieron leer los datos locales. Se conserva el contenido anterior; no se sobrescribirá.' }; }
  });
  const [value, setValue] = useState(initial.value);
  const [error, setError] = useState(initial.error || '');
  useEffect(() => {
    if (initial.error) return;
    try { localStorage.setItem(key, JSON.stringify(value)); setError(''); }
    catch { setError('No se pudieron guardar los cambios. Descarga una copia JSON y libera espacio en este navegador.'); }
  }, [key, value, initial.error]);
  return [value, setValue, error];
}
