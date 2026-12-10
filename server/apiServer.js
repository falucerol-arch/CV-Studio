import http from 'node:http';
import { createCanvaServer } from './canvaServer.js';
import { createDocumentHandler } from './documentConversion.js';
import { createGeminiServer } from './geminiServer.js';

export function createApiServer(options = {}) {
  const canva = createCanvaServer(options).listeners('request')[0];
  const documents = createDocumentHandler(options);
  const ai = createGeminiServer(options);
  return http.createServer((req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    return req.url.startsWith('/api/documents/') ? documents(req, res) : req.url.startsWith('/api/ai/') ? ai(req, res) : canva(req, res);
  });
}
