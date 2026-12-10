import { test, expect } from '@playwright/test';

test('AI fails closed with the existing backend and never sends a CV automatically', async ({ page }) => {
  const generations = [];
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.startsWith('/api/ai/')) generations.push(request);
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi CV', exact: true }).click();
  await page.getByLabel('Nombre completo *', { exact: true }).fill('Perfil local');
  const open = page.getByRole('button', { name: 'Asistente AI', exact: true });
  if (await open.isVisible()) await open.click();
  const panel = page.getByRole('complementary', { name: 'Asistente de IA', exact: true });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Analizar CV', exact: true })).toBeDisabled();
  await expect(panel.getByRole('alert')).toBeVisible();
  expect(generations).toHaveLength(0);
  expect(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
    .filter(key => /token|secret|gemini|credential/i.test(key)))).toEqual([]);
});
