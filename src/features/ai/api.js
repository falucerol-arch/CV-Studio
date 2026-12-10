export const OPERATIONS = Object.freeze(['analyze', 'improve', 'experience', 'correct', 'ats', 'adapt']);
const sessions = new WeakSet();
const fail = (message, status) => Object.assign(new Error(message), { status });

export async function getAiSession(signal) {
  const response = await fetch('/api/auth/session', {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal,
    headers: { Accept: 'application/json' },
  });
  if (response.status === 404) throw fail('IA bloqueada: el backend aún no implementa /api/auth/session.', 404);
  if (!response.ok) throw fail('IA bloqueada: se requiere una sesión autenticada.', response.status);
  const value = await response.json().catch(() => null);
  if (value?.contractVersion !== 1 || value.authenticated !== true ||
      value.aiAuthorized !== true || value.processingAllowed !== true ||
      typeof value.privacyPolicyVersion !== 'string' || !value.privacyPolicyVersion.trim() ||
      typeof value.csrfToken !== 'string' || !/^[A-Za-z0-9_-]{32,256}$/.test(value.csrfToken) ||
      !Number.isFinite(Date.parse(value.expiresAt)) || Date.parse(value.expiresAt) <= Date.now()) {
    throw fail('IA bloqueada: sesión, autorización IA, aprobación de procesamiento o política de privacidad no válidas.', 401);
  }
  const session = Object.freeze({ csrfToken: value.csrfToken, expiresAt: value.expiresAt, privacyPolicyVersion: value.privacyPolicyVersion });
  sessions.add(session);
  return session;
}

export async function runAiOperation(operation, payload, signal, session) {
  if (!OPERATIONS.includes(operation)) throw fail('Operación no disponible.');
  if (!sessions.has(session) || Date.parse(session.expiresAt) <= Date.now()) throw fail('Se requiere una sesión real vigente.', 401);
  if (payload?.consent !== true) throw fail('Se requiere consentimiento.');
  const body = { consent: true, resume: payload.resume };
  if (typeof body.resume !== 'string' || !body.resume.trim() || body.resume.length > 24000) throw fail('CV vacío o superior a 24000 caracteres.');
  if (['improve', 'experience', 'correct'].includes(operation)) {
    if (typeof payload.text !== 'string' || !payload.text.trim() || payload.text.length > 12000) throw fail('Selecciona un texto de hasta 12000 caracteres.');
    body.text = payload.text;
    body.resume = payload.text;
  }
  if (['ats', 'adapt'].includes(operation) && payload.jobDescription?.trim()) {
    if (payload.jobDescription.length > 12000) throw fail('La oferta supera 12000 caracteres.');
    body.jobDescription = payload.jobDescription;
  }
  if (operation === 'adapt' && !body.jobDescription) throw fail('Introduce una oferta para adaptar el CV.');
  if (new TextEncoder().encode(JSON.stringify(body)).length > 64000) throw fail('La petición supera 64000 bytes.');
  const response = await fetch(`/api/ai/${operation}`, {
    method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
    body: JSON.stringify(body), signal,
  });
  if (!response.ok) {
    if ([401, 403].includes(response.status)) sessions.delete(session);
    throw fail(({ 401: 'La sesión ha caducado.', 403: 'Sesión o CSRF rechazados.', 429: 'Cuota alcanzada. Inténtalo más tarde.', 503: 'IA no configurada en el servidor.' })[response.status] || 'No se pudo completar la operación de IA.', response.status);
  }
  const result = await response.json().catch(() => null);
  const lists = { analyze: ['strengths', 'gaps', 'suggestions'], ats: ['matches', 'missing', 'recommendations'], adapt: ['keywords', 'changes', 'warnings'], improve: ['changes'], experience: ['changes'], correct: ['changes'] };
  const data = result?.data;
  const textKey = ['analyze', 'adapt'].includes(operation) ? 'summary' : operation === 'ats' ? null : 'improved';
  if (result?.operation !== operation || !data || (textKey && (typeof data[textKey] !== 'string' || !data[textKey].trim() || data[textKey].length > 24000)) ||
      (operation === 'ats' && (!Number.isInteger(data.score) || data.score < 0 || data.score > 100)) ||
      lists[operation].some(key => !Array.isArray(data[key]) || data[key].length > 100 || data[key].some(item => typeof item !== 'string' || item.length > 24000))) {
    throw fail('La IA devolvió una respuesta inválida.');
  }
  return result;
}

export { serializeResume } from './serializer.js';
