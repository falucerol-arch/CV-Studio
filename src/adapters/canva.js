const configuredBase = import.meta.env.VITE_CANVA_API_URL || '';
const base = configuredBase.replace(/\/$/, '');

export const canvaUrl = path => `${base}/api/canva/${path}`;

export async function canvaRequest(path, { csrfToken, ...options } = {}) {
  const response = await fetch(canvaUrl(path), {
    credentials: 'include',
    signal: AbortSignal.timeout(path === 'export' ? 60000 : 20000),
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}), ...options.headers },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'La API de Canva no está disponible. Comprueba la conexión del servidor.');
  return data;
}

export function httpsUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; }
  catch { return null; }
}
