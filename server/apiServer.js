import http from 'node:http';
import { createCanvaServer } from './canvaServer.js';
import { createDocumentHandler } from './documentConversion.js';

export function createApiServer(options = {}) {
  const canva = createCanvaServer(options).listeners('request')[0];
  const documents = createDocumentHandler(options);
  return http.createServer((req, res) => req.url.startsWith('/api/documents/') ? documents(req, res) : canva(req, res));
}
