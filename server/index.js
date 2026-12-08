import { createApiServer } from './apiServer.js';

const port = Number(process.env.API_PORT || 4174);
const host = process.env.API_HOST || '127.0.0.1';
const server = createApiServer();
server.requestTimeout = 60000;
server.headersTimeout = 10000;
server.listen(port, host, () => console.log(`CV Studio API disponible en http://${host}:${port}`));
