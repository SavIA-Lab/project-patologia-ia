/* Ayudantes comunes de las pruebas de navegador: servidor de la compilación, navegador, registro de errores y de peticiones. */
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome } from './chrome.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OUT = join(ROOT, 'tests', '.output');

/** Sirve la carpeta dist/ con la misma base que en GitHub Pages. Exige haber ejecutado `npm run build`. */
export async function startServer() {
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('Falta dist/. Ejecuta `npm run build` antes de las pruebas de navegador.');
  const server = await preview({ root: ROOT, preview: { port: 0, host: '127.0.0.1', strictPort: false, open: false }, logLevel: 'silent' });
  const url = server.resolvedUrls.local[0];
  return { url, origin: new URL(url).origin, close: () => new Promise(res => server.httpServer.close(res)) };
}

export async function launch() {
  return puppeteer.launch({
    executablePath: findChrome(), headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage']
  });
}

/** Abre una página y recoge errores de consola, errores de página y peticiones */
export async function openPage(browser, url, { width = 1440, height = 900, lang = 'es', storedLang } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const log = { console: [], pageErrors: [], requests: [], failed: [] };
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) log.console.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => log.pageErrors.push(String(e && e.message || e)));
  page.on('request', r => log.requests.push(r.url()));
  page.on('requestfailed', r => log.failed.push(`${r.url()} ${r.failure() && r.failure().errorText}`));
  if (storedLang) await page.evaluateOnNewDocument(l => { try { localStorage.setItem('pdia.lang', l); } catch (e) { /* sin almacenamiento */ } }, storedLang);
  const target = new URL(url); if (lang) target.searchParams.set('lang', lang);
  await page.goto(target.href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pdia && window.__pdia.ready, { timeout: 30000 });
  await page.evaluate(() => window.__pdia.processDirty());
  return { page, log };
}

/** Espera a que los fotogramas pendientes se dibujen */
export const settle = (page, ms = 250) => page.evaluate(m => new Promise(r => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), m)), ms);
/** Espera a que la página deje de cambiar de alto: ningún bloque sigue calculando (`data-ready` vacío, la compresión de M1) y el alto del Taller no se mueve durante `quieto` ms.
 * Si no se estabiliza en `max` ms lanza un error con los altos vistos: una página que nunca para de moverse es un defecto, no una espera más larga. */
export async function altoEstable(page, { quieto = 300, max = 20000 } = {}) {
  const r = await page.evaluate(async (q, m) => {
    const vp = document.querySelector('#viewport'), w = document.querySelector('#work2d'), t0 = performance.now(), vistos = []; let alto = '', desde = t0;
    for (;;) {
      await new Promise(res => requestAnimationFrame(res));
      const h = `${vp.offsetHeight}/${w.scrollHeight}`, t = performance.now();
      if (h !== alto) { vistos.push(`${Math.round(t - t0)} ms: ${h}`); alto = h; desde = t; }
      if (!w.querySelector('[data-ready=""]') && t - desde >= q) return { ok: true };
      if (t - t0 > m) return { ok: false, vistos };
    }
  }, quieto, max);
  if (!r.ok) throw new Error(`el alto de la página no se estabiliza: ${r.vistos.slice(-6).join(', ')}`);
}
export const goStage = async (page, n) => { await page.evaluate(k => window.__pdia.setStage(k, true), n); await settle(page, 150); };
export const setState = (page, path, v) => page.evaluate((p, x) => window.__pdia.setState(p, x), path, v);

/** Clic en un elemento que no queda bajo el simulador fijo ni bajo la barra inferior: lo centra y, si otro elemento recibe el clic, corre la vista hasta que lo reciba el propio elemento. */
export async function clickLibre(page, sel, ms = 150) {
  for (let k = 0; k < 8; k++) {
    const libre = await page.$eval(sel, (el, k) => { el.scrollIntoView({ block: 'center' }); const w = document.getElementById('work2d'), d = k * 60 * (k % 2 ? 1 : -1); if (w && w.scrollHeight > w.clientHeight + 1) w.scrollTop += d; else window.scrollBy(0, d); const b = el.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && (t === el || el.contains(t)); }, k);
    await settle(page, 100);
    if (libre) break;
  }
  await page.click(sel); await settle(page, ms);
}
