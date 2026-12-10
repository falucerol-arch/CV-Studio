import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { IMPORT_LIMIT, validateDocumentBytes } from '../src/features/importedResume/files.js';

const exec = promisify(execFile);
const fail = (status, message) => Object.assign(new Error(message), { status });

export async function convertWordToPdf(bytes, format, { executable = process.env.LIBREOFFICE_PATH || 'libreoffice', signal, tempRoot = process.env.DOCUMENT_TMP_DIR || tmpdir() } = {}) {
  validateDocumentBytes(bytes, `document.${format}`);
  if (!['doc','docx'].includes(format)) throw fail(400, 'Se requiere un archivo Word.');
  const directory = await mkdtemp(path.join(tempRoot, 'cvstudio-convert-'));
  try {
    const profile = path.join(directory, 'profile'), output = path.join(directory, 'output');
    await mkdir(path.join(profile, 'user'), { recursive: true, mode: 0o700 });
    await mkdir(output, { mode: 0o700 });
    await writeFile(path.join(profile, 'user', 'registrymodifications.xcu'), `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop><prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item>
</oor:items>`, { mode: 0o600 });
    const source = path.join(directory, `document.${format}`);
    await writeFile(source, bytes, { mode: 0o600 });
    try {
      await exec(executable, [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--nologo', '--nodefault', '--nolockcheck', '--norestore', '--convert-to', 'pdf:writer_pdf_Export', '--outdir', output, source], {
        timeout: 45000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024, signal,
        env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: directory, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, cwd: directory,
      });
    } catch (error) {
      if (error.code === 'ENOENT') throw fail(503, 'Instala LibreOffice en el backend para importar DOC y DOCX.');
      if (signal?.aborted) throw fail(499, 'Importación cancelada.');
      throw fail(422, 'No se pudo convertir el Word. Comprueba que no esté dañado o protegido con contraseña.');
    }
    const result = await readFile(path.join(output, 'document.pdf')).catch(() => { throw fail(422, 'Word no convertible: puede estar cifrado, dañado o usar un formato no admitido.'); });
    if (result.length > IMPORT_LIMIT) throw fail(413, 'El documento convertido supera el límite de 30 MB.');
    return result;
  } finally { await rm(directory, { recursive: true, force: true }); }
}

export function createDocumentHandler({ env = process.env, convert = convertWordToPdf } = {}) {
  const origin = new URL(env.FRONTEND_URL || 'http://localhost:5173').origin;
  let running = 0;
  const clients = new Map();
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Origin');
    const json = (status, error) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error })); };
    const controller = new AbortController();
    res.on('close', () => { if (!res.writableEnded) controller.abort(); });
    try {
      if (req.headers.origin && req.headers.origin !== origin) throw fail(403, 'Origen no autorizado.');
      if (req.headers['sec-fetch-site'] === 'cross-site' && !req.headers.origin) throw fail(403, 'Origen no autorizado.');
      if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', origin);
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Document-Format' }); return res.end();
      }
      if (req.url.split('?')[0] !== '/api/documents/convert') throw fail(404, 'Ruta no encontrada.');
      if (req.method !== 'POST') throw fail(405, 'Usa POST para convertir el documento.');
      if (!['doc','docx'].includes(req.headers['x-document-format']) || req.headers['content-type'] !== 'application/octet-stream') throw fail(415, 'Envía un DOC o DOCX binario.');
      const now = Date.now(), ip = req.socket.remoteAddress;
      for (const [key, client] of clients) if (now-client.since > 60000) clients.delete(key);
      const client = clients.get(ip) || { count: 0, since: now };
      clients.set(ip, client);
      if (++client.count > 12 || running >= 2) { res.setHeader('Retry-After','60'); throw fail(429, 'El conversor está ocupado. Inténtalo de nuevo en un minuto.'); }
      if (Number(req.headers['content-length']) > IMPORT_LIMIT) throw fail(413, 'El archivo supera 30 MB.');
      running++;
      try {
        const bytes = await new Promise((resolve, reject) => {
          let size = 0, chunks = [], rejected = false;
          req.on('data', chunk => {
            if(rejected)return;
            size += chunk.length;
            if(size>IMPORT_LIMIT){rejected=true;chunks=[];reject(fail(413,'El archivo supera 30 MB.'));return;}
            chunks.push(chunk);
          });
          req.on('end',()=>{if(!rejected)resolve(Buffer.concat(chunks))});
          req.on('aborted',()=>{controller.abort();reject(fail(400,'Carga interrumpida.'))});
          req.on('error',()=>reject(fail(400,'No se pudo leer el archivo.')));
        });
        try { validateDocumentBytes(bytes, `document.${req.headers['x-document-format']}`); }
        catch(error){throw fail(400,error.message)}
        const pdf = await convert(bytes, req.headers['x-document-format'], { signal: controller.signal });
        if(res.destroyed)return;
        res.writeHead(200, { 'Content-Type':'application/pdf', 'Content-Length': pdf.length }); res.end(pdf);
      } finally { running--; }
    } catch(error) { if(!res.destroyed&&!res.headersSent)json(error.status||500,error.status?error.message:'No se pudo procesar el documento.'); }
  };
}
