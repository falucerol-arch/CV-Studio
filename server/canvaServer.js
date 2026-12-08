import http from 'node:http';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const random = () => randomBytes(32).toString('base64url');
const same = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};
const failure = (status, message) => Object.assign(new Error(message), { status });
const cookieValue = req => (req.headers.cookie || '').split(';').map(value => value.trim()).find(value => value.startsWith('cv_canva_session='))?.slice(17);

function readBody(req) {
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) throw failure(415, 'Se requiere JSON.');
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [], exceeded = false;
    req.on('data', chunk => {
      if (exceeded) return;
      size += chunk.length;
      if (size > 16384) { exceeded = true; chunks = []; reject(failure(413, 'La petición supera el límite permitido.')); }
      else chunks.push(chunk);
    });
    req.on('end', () => {
      if (exceeded) return;
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
        resolve(value);
      } catch { reject(failure(400, 'El cuerpo JSON no es válido.')); }
    });
    req.on('error', () => reject(failure(400, 'No se pudo leer la petición.')));
  });
}

export function createCanvaServer({ env = process.env, fetchImpl = fetch, wait = delay, now = Date.now } = {}) {
  const frontend = new URL(env.FRONTEND_URL || 'http://localhost:5173');
  const redirectUri = env.CANVA_REDIRECT_URI || `http://localhost:${env.API_PORT || 4174}/api/canva/callback`;
  const redirect = new URL(redirectUri), secure = redirect.protocol === 'https:';
  const crossSite = frontend.hostname !== redirect.hostname;
  const sessions = new Map(), ttl = 8 * 60 * 60 * 1000;
  const configured = () => Boolean(env.CANVA_CLIENT_ID && env.CANVA_CLIENT_SECRET);
  const sessionCookie = id => `cv_canva_session=${id}; HttpOnly; Path=/api/canva; Max-Age=${ttl / 1000}; SameSite=${crossSite && secure ? 'None' : 'Lax'}${secure ? '; Secure' : ''}`;
  const authHeaders = () => ({
    Authorization: `Basic ${Buffer.from(`${env.CANVA_CLIENT_ID}:${env.CANVA_CLIENT_SECRET}`).toString('base64')}`,
    'Content-Type': 'application/x-www-form-urlencoded',
  });
  const request = async (url, options) => {
    let response;
    try { response = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(15000) }); }
    catch { throw failure(504, 'Canva no respondió a tiempo. Inténtalo de nuevo.'); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw failure(response.status === 401 ? 401 : 502, response.status === 401 ? 'La conexión con Canva caducó. Vuelve a conectarte.' : 'Canva no pudo completar la solicitud. Inténtalo de nuevo.');
    return data;
  };
  const tokenFrom = data => {
    if (typeof data.access_token !== 'string') throw failure(502, 'Canva devolvió una autorización no válida.');
    return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresAt: now() + (data.expires_in || 14400) * 1000 };
  };
  const api = async (session, path, options = {}) => {
    if (!session.token) throw failure(401, 'Conecta Canva para continuar.');
    if (session.token.expiresAt < now() + 60000) {
      if (!session.token.refreshToken) { session.token = null; throw failure(401, 'La conexión caducó. Vuelve a conectar Canva.'); }
      if (!session.refreshing) {
        const previous = session.token;
        session.refreshing = request('https://api.canva.com/rest/v1/oauth/token', {
          method: 'POST', headers: authHeaders(), body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: previous.refreshToken }),
        }).then(data => {
          if (session.token !== previous) throw failure(401, 'La sesión de Canva cambió.');
          session.token = { ...tokenFrom(data), refreshToken: data.refresh_token || previous.refreshToken };
        }).catch(error => {
          if (error.status === 401 && session.token === previous) session.token = null;
          throw error;
        }).finally(() => { session.refreshing = null; });
      }
      await session.refreshing;
    }
    if (!session.token) throw failure(401, 'Conecta Canva para continuar.');
    try {
      return await request(`https://api.canva.com/rest/v1${path}`, { ...options, headers: { Authorization: `Bearer ${session.token.accessToken}`, 'Content-Type': 'application/json' } });
    } catch (error) { if (error.status === 401) session.token = null; throw error; }
  };

  return http.createServer(async (req, res) => {
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
    const goBack = result => {
      const destination = new URL(frontend);
      destination.searchParams.set('canva', result);
      res.writeHead(302, { Location: destination.href }); res.end();
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Vary', 'Origin');
    try {
      const url = new URL(req.url, 'http://localhost');
      const routes = { status: 'GET', connect: 'GET', callback: 'GET', disconnect: 'POST', designs: 'GET', export: 'POST' };
      const action = url.pathname.replace('/api/canva/', '');
      if (!url.pathname.startsWith('/api/canva/') || !Object.hasOwn(routes, action)) return send(404, { error: 'Ruta no encontrada.' });
      const origin = req.headers.origin;
      if (origin && origin !== frontend.origin) throw failure(403, 'Origen no autorizado.');
      if (origin) {
        res.setHeader('Access-Control-Allow-Origin', frontend.origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      }
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token' });
        return res.end();
      }
      if (req.method !== routes[action]) { res.setHeader('Allow', routes[action]); return send(405, { error: 'Método no permitido.' }); }
      for (const [id, session] of sessions) if (session.expiresAt <= now()) sessions.delete(id);
      let sessionId = cookieValue(req), session = sessions.get(sessionId);
      if (!session) {
        if (action === 'callback') return goBack('error');
        if (!['status','connect'].includes(action)) throw failure(401, 'Conecta Canva para continuar.');
        if (sessions.size >= 1000) throw failure(503, 'El servicio está ocupado. Inténtalo más tarde.');
        sessionId = random();
        session = { csrf: random(), expiresAt: now() + ttl, token: null, attempts: 0, windowStart: now() };
        sessions.set(sessionId, session);
        res.setHeader('Set-Cookie', sessionCookie(sessionId));
      }
      if (now() - session.windowStart >= 60000) { session.attempts = 0; session.windowStart = now(); }
      if (++session.attempts > 90) { res.setHeader('Retry-After', '60'); throw failure(429, 'Demasiadas solicitudes. Espera un minuto.'); }
      if (req.method === 'POST' && !same(req.headers['x-csrf-token'], session.csrf)) throw failure(403, 'La sesión cambió. Actualiza la conexión de Canva.');

      if (action === 'status') return send(200, { configured: configured(), connected: Boolean(session.token && (session.token.expiresAt > now() || session.token.refreshToken)), csrfToken: session.csrf });
      if (action === 'connect') {
        if (!configured()) throw failure(503, 'Configura Canva en el servidor para habilitar la conexión.');
        const verifier = random(), state = random();
        session.authVersion = (session.authVersion || 0) + 1;
        session.pending = { verifier, state, expiresAt: now() + 10 * 60000 };
        const auth = new URL('https://www.canva.com/api/oauth/authorize');
        for (const [key, value] of Object.entries({
          client_id: env.CANVA_CLIENT_ID, response_type: 'code', redirect_uri: redirectUri,
          scope: 'design:meta:read design:content:read', state,
          code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 's256',
        })) auth.searchParams.set(key, value);
        res.writeHead(302, { Location: auth.href }); return res.end();
      }
      if (action === 'callback') {
        const pending = session.pending;
        if (!pending || pending.expiresAt <= now() || !same(url.searchParams.get('state'), pending.state)) return goBack('error');
        session.pending = null;
        const authVersion = session.authVersion;
        const code = url.searchParams.get('code');
        if (!code) return goBack('error');
        try {
          const data = await request('https://api.canva.com/rest/v1/oauth/token', {
            method: 'POST', headers: authHeaders(),
            body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: pending.verifier, redirect_uri: redirectUri }),
          });
          if(session.authVersion !== authVersion)return goBack('error');
          session.token = tokenFrom(data); session.csrf = random();
          return goBack('connected');
        } catch { return goBack('error'); }
      }
      if (action === 'disconnect') { session.token = null; session.pending = null; session.authVersion = (session.authVersion || 0) + 1; session.csrf = random(); return send(200, { connected: false }); }
      if (action === 'designs') {
        const query = new URLSearchParams({ limit: '100', sort_by: 'modified_descending' });
        for (const key of ['query','continuation']) if (url.searchParams.has(key)) {
          const value = url.searchParams.get(key);
          if (value.length > (key === 'query' ? 256 : 4096)) throw failure(400, 'La búsqueda no es válida.');
          query.set(key, value);
        }
        return send(200, await api(session, `/designs?${query}`));
      }
      if (action === 'export') {
        const { designId } = await readBody(req);
        if (typeof designId !== 'string' || !/^[\w-]{1,128}$/.test(designId)) throw failure(400, 'El identificador del diseño no es válido.');
        if (session.exporting) throw failure(409, 'Ya hay una exportación en curso.');
        session.exporting = true;
        try {
          let result = await api(session, '/exports', { method: 'POST', body: JSON.stringify({ design_id: designId, format: { type: 'pdf' } }) });
          const id = result.job?.id;
          if (!id) throw failure(502, 'Canva no devolvió el identificador de exportación.');
          for (let i = 0; i < 24 && result.job?.status === 'in_progress'; i++) {
            await wait(1250);
            if (res.destroyed) return;
            result = await api(session, `/exports/${encodeURIComponent(id)}`);
          }
          if (result.job?.status === 'failed') throw failure(502, 'Canva no pudo exportar este diseño.');
          const downloadUrl = result.job?.urls?.[0];
          if (result.job?.status !== 'success' || !downloadUrl) throw failure(504, 'La exportación sigue procesándose. Inténtalo de nuevo en unos momentos.');
          if (new URL(downloadUrl).protocol !== 'https:') throw failure(502, 'Canva devolvió una descarga no válida.');
          return send(200, { downloadUrl });
        } finally { session.exporting = false; }
      }
    } catch (error) { if (!res.destroyed && !res.headersSent) send(error.status || 500, { error: error.status ? error.message : 'No se pudo completar la solicitud.' }); }
  });
}
