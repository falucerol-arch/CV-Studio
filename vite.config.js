import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => ({
  // GitHub Pages hosts this project below /CV-Studio/; keep local Vite at /.
  base: mode === 'production' ? '/CV-Studio/' : '/',
  plugins: [react(), viteStaticCopy({ targets: [
    { src: 'node_modules/tesseract.js/dist/worker.min.js', dest: 'ocr', rename: { stripBase: true } },
    { src: 'node_modules/tesseract.js-core/*wasm*', dest: 'ocr/core', rename: { stripBase: true } },
    { src: 'node_modules/@tesseract.js-data/eng/4.0.0/eng.traineddata.gz', dest: 'ocr/lang', rename: { stripBase: true } },
    { src: 'node_modules/@tesseract.js-data/spa/4.0.0/spa.traineddata.gz', dest: 'ocr/lang', rename: { stripBase: true } },
  ] })],
  optimizeDeps: { include: ['@react-pdf/renderer','pdf-lib','pdfjs-dist/legacy/build/pdf.mjs','mammoth','docx','dompurify'] },
  resolve: { alias: { '@': path.resolve(projectRoot, 'src') } },
  server: { proxy: { '/api': 'http://127.0.0.1:4174' } },
  preview: { proxy: { '/api': 'http://127.0.0.1:4174' } },
}));
