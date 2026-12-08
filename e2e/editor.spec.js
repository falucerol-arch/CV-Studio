import { test, expect } from '@playwright/test';
import { Document, Packer, Paragraph } from 'docx';
import { PDFDocument, StandardFonts } from 'pdf-lib';

for (const width of [360, 768, 1440]) {
  test(`CV creation, persistence and preview at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 960 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('./');
    await page.getByRole('button', { name: 'Crear mi CV', exact: true }).click();
    await page.getByLabel('Nombre completo *', { exact: true }).fill('Ana Martínez');
    await page.getByLabel('Profesión o puesto deseado *', { exact: true }).fill('Ingeniera de software');
    await page.getByLabel('Sobre mí', { exact: true }).fill('Experiencia en aplicaciones web accesibles.');
    await page.reload();
    await expect(page.getByLabel('Nombre completo *', { exact: true })).toHaveValue('Ana Martínez');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath(`editor-${width}.png`), fullPage: true });
    if (width <= 1100) {
      await page.getByRole('button', { name: 'Vista previa', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Vista previa del currículum' })).toContainText('Ana Martínez');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click();
    expect((await download).suggestedFilename()).toBe('ana-martinez.pdf');
    expect(errors).toEqual([]);
  });
}

test('Word retains typing immediately followed by navigation', async ({ page }) => {
  const buffer = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph('Perfil original')] }] }));
  await page.goto('./#/documentos');
  await page.locator('input[accept^=".docx"]').setInputFiles({ name: 'perfil.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer });
  const editor = page.getByRole('textbox', { name: 'Contenido editable del documento' });
  await expect(editor).toContainText('Perfil original');
  await editor.click(); await page.keyboard.press('Control+End'); await page.keyboard.type(' Cambio conservado');
  await page.locator('.top-nav').getByRole('button', { name: 'Documentos', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir', exact: true }).click();
  await expect(editor).toContainText('Cambio conservado');
});

test('PDF original renders and preserves new overlays after navigation', async ({ page }) => {
  const pdf = await PDFDocument.create(), source = pdf.addPage([300, 400]);
  source.drawText('Texto seleccionable', { x: 30, y: 350, size: 16, font: await pdf.embedFont(StandardFonts.Helvetica) });
  await page.goto('./#/documentos');
  await page.locator('input[accept="application/pdf,.pdf"]').setInputFiles({ name: 'original.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
  await expect(page.locator('.pdf-selectable-text')).not.toHaveCount(0);
  expect(await page.locator('.pdf-editor-page-surface canvas').evaluate(canvas => {
    const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    return data.some((channel,index)=>index%4!==3&&channel<150);
  })).toBeTruthy();
  await page.getByRole('button', { name: 'Texto', exact: true }).click();
  await page.locator('.top-nav').getByRole('button', { name: 'Documentos', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir', exact: true }).click();
  await expect(page.locator('.pdf-overlay-item')).toContainText('Texto nuevo');
});

test('corrupt storage is preserved and shows a recoverable error', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cvstudio-resumes', '{"broken":true}'));
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText('No se pudieron leer');
  expect(await page.evaluate(() => localStorage.getItem('cvstudio-resumes'))).toBe('{"broken":true}');
});

test('storage quota errors remain visible without crashing the editor', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'cvstudio-resumes' && value !== '[]') throw new DOMException('Quota full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi CV', exact: true }).click();
  await page.getByLabel('Nombre completo *', { exact: true }).fill('Copia recuperable');
  await expect(page.getByRole('alert')).toContainText('No se pudieron guardar');
  await expect(page.locator('.save-label')).toHaveText('Sin guardar');
  const download=page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar como JSON Resume' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
});

test('Canva search pagination and CSRF-protected disconnect', async ({ page }) => {
  let connected = true;
  await page.route('**/api/canva/**', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.pathname.endsWith('/status')) return route.fulfill({ json: { configured: true, connected, csrfToken: 'test-csrf' } });
    if (url.pathname.endsWith('/designs')) return route.fulfill({ json: { items: [{ id: url.searchParams.has('continuation') ? 'two' : 'one', title: url.searchParams.has('continuation') ? 'Diseño dos' : 'Diseño uno' }], continuation: url.searchParams.has('continuation') ? '' : 'page-two' } });
    expect(request.headers()['x-csrf-token']).toBe('test-csrf');
    connected = false;
    return route.fulfill({ json: { connected: false } });
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi CV', exact: true }).click();
  await page.locator('.editor-nav').getByRole('button', { name: 'Plantilla', exact: true }).click();
  await page.getByRole('button', { name: 'Cargar mis diseños' }).click();
  await expect(page.locator('.canva-design')).toHaveCount(1);
  await page.getByRole('button', { name: 'Cargar más diseños' }).click();
  await expect(page.locator('.canva-design')).toHaveCount(2);
  await page.getByRole('button', { name: 'Desconectar', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Conectar con Canva' })).toBeVisible();
});
