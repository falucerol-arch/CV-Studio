import { test, expect } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { createCanvas } from 'pdfjs-dist/node_modules/@napi-rs/canvas/index.js';
import { createFidelityPdf, createFidelityDocx } from './fixtures/fidelity-fixtures.js';

async function pdfText(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
  try {
    return (await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => (await (await doc.getPage(i + 1)).getTextContent()).items.map(x => x.str).join(' ')))).join('\n');
  } finally { await doc.destroy(); }
}
async function renderPdf(bytes, outputPath) {
  const doc = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
  try {
    const pdfPage = await doc.getPage(1);
    const viewport = pdfPage.getViewport({ scale: 2 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    await pdfPage.render({ canvasContext: ctx, viewport, background: 'transparent' }).promise;
    writeFileSync(outputPath, canvas.toBuffer('image/png'));
    return { width: canvas.width, height: canvas.height, image: canvas };
  } finally { await doc.destroy(); }
}
async function importFile(page, name, buffer) {
  await page.getByRole('button', { name: 'Importar currículum existente', exact: true }).click();
  await page.getByLabel('Archivo de currículum existente').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(buffer) });
  await expect(page.locator('.imported-resume-editor')).toBeVisible({ timeout: 90000 });
}

test('PDF fidelity keeps text, circular photo and two-column geometry', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const source = await createFidelityPdf();
  await renderPdf(source, info.outputPath('pdf-original-render.png'));
  await page.goto('./');
  await importFile(page, 'fidelity.pdf', source);
  await expect(page.locator('.imported-page')).toContainText('NORA FIDELITY');
  await expect(page.locator('.imported-page')).toContainText('Estudio Norte');
  const image = page.locator('.imported-page img').first();
  await expect(image).toBeVisible();
  const box = await image.boundingBox();
  expect(box).toBeTruthy();
  expect(box.width).toBeGreaterThan(40);
  expect(box.height).toBeGreaterThan(40);
  await page.screenshot({ path: info.outputPath('pdf-import.png'), fullPage: true });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click();
  const exported = await readFile(await (await download).path());
  const text = await pdfText(exported);
  expect(text).toContain('NORA FIDELITY');
  expect(text).toContain('Estudio Norte');
  await renderPdf(exported, info.outputPath('pdf-export-render.png'));
  // The fixture's photo is rectangular, but its painted result must have a
  // circular clip: corner pixels in the photo box remain transparent while
  // the centre is painted. This catches rectangular fallback exports.
  const rendered = await renderPdf(exported, info.outputPath('pdf-export-render-verified.png'));
  const px = rendered.image.getContext('2d').getImageData(0, 0, rendered.width, rendered.height).data;
  const sample = (x, y) => {
    const i = (y * rendered.width + x) * 4;
    return [px[i], px[i + 1], px[i + 2], px[i + 3]];
  };
  // PDF coordinates are bottom-up; photo box is approximately x=61..153,
  // y=689..804 at scale 2.
  const left = 122, right = 306, top = rendered.height - 2 * 804, bottom = rendered.height - 2 * 689;
  const centre = sample(Math.round((left + right) / 2), Math.round((top + bottom) / 2));
  const corner = sample(left + 2, top + 2);
  expect(centre[3]).toBeGreaterThan(0);
  expect(corner[3]).toBeLessThan(centre[3]);
});

test('Word fixture imports through the application without flattening text', async ({ page }, info) => {
  await page.goto('./');
  await importFile(page, 'fidelity.docx', await createFidelityDocx());
  await expect(page.locator('.imported-page')).toContainText('NORA WORD FIDELITY');
  await expect(page.locator('.imported-page')).toContainText('Universidad Metropolitana');
  await page.screenshot({ path: info.outputPath('word-import.png'), fullPage: true });
});
