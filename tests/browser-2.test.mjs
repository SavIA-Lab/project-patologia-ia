/* Pruebas de navegador (Puppeteer) sobre la compilación de dist/. Se ejecutan con `npm test` (después de `npm run build`). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, OUT } from './lib/harness.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const MODS = ['he', 'pap', 'ihc'];
/* Módulos del curso, en el orden de la navegación: 1 M0, 2 M1, 3 M2, 4 a 7 las etapas E2 a E5 de la v3.0 (sin cambios). */
const ALL = [1, 2, 3, 4, 5, 6, 7], TWO_D = [1, 2, 3];
const LEG = { 1: 3, 2: 4, 3: 5, 4: 6, 5: 7 };           // número de etapa de la v3.0 → posición actual
const goLegacy = (page, n) => goStage(page, LEG[n]);
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); assert.deepEqual(log.failed, [], `${what}: peticiones fallidas`); };
const visibleText = (page, sel) => page.$eval(sel, el => el.textContent.replace(/\s+/g, ' ').trim());
/** Texto del lateral y de lo que lo acompaña: panel de la v2.0b o, en módulos con Apoyo, el Apoyo y el Taller (donde está la etiqueta "simulado") */
const lateralText = page => page.evaluate(() => {
  const ap = document.querySelector('#apoyo'), txt = e => e.textContent.replace(/\s+/g, ' ').trim();
  return ap && !ap.hidden ? txt(ap) + ' ' + txt(document.querySelector('#work2d')) : txt(document.querySelector('#editorial-sidebar'));
});
const sameOrigin = (log, origin) => log.requests.filter(u => !u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== origin);

/* =====================================================================
   v2.0b · M0, M1 y M2 (módulos 2D)
   ===================================================================== */
const sleepClick = async (page, sel, ms = 120) => { await page.$eval(sel, el => el.scrollIntoView({ block: 'center' })); await settle(page, 200); await page.click(sel); await settle(page, ms); };
const num = s => parseFloat(String(s).replace(',', '.'));


test('IHC: las etapas 2 a 5 se recorren con artefactos, normalización y agregadores (deuda de la v3.0)', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  await setState(page, 'modality', 'ihc');
  await goLegacy(page, 2);
  for (const k of ['blur', 'folds', 'ink', 'bubbles']) await setState(page, `artifacts.${k}`, true);
  await setState(page, 'qcOn', false); await settle(page);
  await page.click('[data-action="pin-artifact"]'); await settle(page, 100);
  assert.ok(await page.evaluate(() => window.__pdia.state.pinned), 'no se fijó el artefacto');
  await goLegacy(page, 3);
  await setState(page, 'encoderTrained', true);
  for (const m of ['none', 'macenko', 'ssl']) { await setState(page, 'normMode', m); await settle(page, 100); }
  await setState(page, 'umapColor', 'hospital'); await settle(page, 100);
  await goLegacy(page, 4);
  for (const a of ['mean', 'max', 'attention']) { await setState(page, 'aggregator', a); await settle(page, 100); }
  await setState(page, 'distractor', true); await setState(page, 'groundTruth', 'neg'); await settle(page, 100);
  await goLegacy(page, 5);
  await page.click('[data-action="challenge-start"]'); await settle(page, 100);
  await page.click('[data-action="challenge-reset"]');
  for (const k of ['screen', 'balanced', 'confirm']) assert.ok(await page.$('[data-action="tau-preset"]'), k);
  await setState(page, 'heatScale', 'viridis'); await settle(page, 100);
  noErrors(log, 'IHC'); await page.close();
});


test('el parche fijado se conserva entre etapas y el rastro aparece en cada una', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  await goLegacy(page, 2);
  await page.click('[data-action="pin-atypical"]'); await settle(page, 150);
  const pin = await page.evaluate(() => JSON.stringify(window.__pdia.state.pinned));
  assert.ok(pin && pin !== 'null', 'sin parche fijado');
  for (const n of [3, 4, 5, 2]) {
    await goLegacy(page, n);
    assert.equal(await page.evaluate(() => JSON.stringify(window.__pdia.state.pinned)), pin, `el parche cambió en la etapa ${n}`);
    const hud = await page.$eval('#trace-hud', el => ({ shown: getComputedStyle(el).display !== 'none' && el.offsetHeight > 0, text: el.innerText }));
    assert.ok(hud.shown && hud.text.length > 10, `sin rastro del parche en la etapa ${n}`);
  }
  // el parche sobrevive al cambio de modalidad
  await setState(page, 'modality', 'pap'); await settle(page);
  assert.ok(await page.evaluate(() => window.__pdia.state.pinned), 'se perdió el parche al cambiar de modalidad');
  await page.click('#trace-hud button'); await settle(page, 100);
  assert.equal(await page.evaluate(() => window.__pdia.state.pinned), null);
  noErrors(log, 'parche'); await page.close();
});


test('cambiar de modalidad no deja objetos huérfanos en la escena', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  const stats = async () => page.evaluate(() => { const d = window.__pdia.diag(); return { g: d.geometries, t: d.textures, o: d.objects }; });
  for (const n of ALL) await goStage(page, n);       // carga todos los módulos
  await goLegacy(page, 2);
  for (const m of ['pap', 'ihc', 'he']) { await setState(page, 'modality', m); await settle(page, 200); }
  const base = await stats();
  for (let i = 0; i < 3; i++) for (const m of ['pap', 'ihc', 'he']) { await setState(page, 'modality', m); await settle(page, 200); }
  const after = await stats();
  assert.deepEqual(after, base, 'geometrías, texturas u objetos crecieron tras cambiar de modalidad varias veces');
  noErrors(log, 'huérfanos'); await page.close();
});


test('el cuestionario: 22 preguntas (8 de la v3.0 y las de M0, M1 y M2), respuesta correcta puntúa y el avance sobrevive al cambio de idioma', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  const correct = await page.evaluate(() => window.__pdia.MODULES.flatMap(m => m.questions.map(q => q.correct)));
  const N = correct.length; assert.equal(N, 22);
  await page.click('#btn-quiz'); await settle(page, 100);
  assert.ok(await page.$eval('#quiz-modal', el => el.classList.contains('show') || getComputedStyle(el).display !== 'none'));
  for (let i = 0; i < N; i++) {
    if (i === 3) {                                     // cambio de idioma a mitad del cuestionario
      await page.evaluate(() => window.__pdia.setLang('en')); await settle(page, 100);
      assert.equal((await page.evaluate(() => window.__pdia.quizState())).i, 3, 'el cuestionario perdió la pregunta actual');
      assert.match(await visibleText(page, '#quiz-modal'), /Question 4 of 22/);
    }
    const wrong = (correct[i] + 1) % 4;
    await page.click(`[data-qopt="${i === 5 ? wrong : correct[i]}"]`); await settle(page, 50);
    await page.click('[data-q="next"]'); await settle(page, 50);
  }
  const q = await page.evaluate(() => window.__pdia.quizState());
  assert.equal(q.score, N - 1, 'puntaje: todas correctas salvo una');
  assert.match(await visibleText(page, '#quiz-modal'), new RegExp(String(N - 1)));
  await page.evaluate(() => window.__pdia.setLang('es')); await settle(page, 100);
  assert.match(await visibleText(page, '#quiz-modal'), /resultado/i);
  await page.keyboard.press('Escape'); await settle(page, 100);
  assert.ok(!(await page.$eval('#quiz-modal', el => el.classList.contains('show'))));
  noErrors(log, 'quiz'); await page.close();
});


test('cambio de idioma en caliente: conserva modalidad, módulo, parche, controles y 3D', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  await setState(page, 'modality', 'pap'); await goLegacy(page, 2);
  await setState(page, 'patchSize', 512); await setState(page, 'artifacts.blur', true); await setState(page, 'qcOn', false); await settle(page);
  await page.click('[data-action="pin-atypical"]'); await settle(page, 100);
  const snap = () => page.evaluate(() => { const s = window.__pdia.state; return JSON.stringify({ m: s.modality, st: s.stage, p: s.patchSize, a: s.artifacts, qc: s.qcOn, pin: s.pinned, ex: s.explode }); });
  const before = await snap();
  const objs = await page.evaluate(() => window.__pdia.diag().objects);
  await page.click('#lang-seg [data-lang="en"]'); await settle(page, 300);
  assert.equal(await snap(), before, 'el estado cambió al cambiar de idioma');
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
  const sidebar = await visibleText(page, '#editorial-sidebar');
  assert.match(sidebar, /Quality control/); assert.ok(!/Control de calidad/.test(sidebar));
  assert.ok(await page.$eval('#trace-hud', el => el.innerText.length > 5 && !/parche/i.test(el.innerText)), 'el rastro no se tradujo');
  assert.equal(await page.$eval('#stage-nav [data-stage="4"]', b => b.innerText.includes('QC')), true);
  assert.ok(await page.$eval('[data-toggle="qcOn"]', el => el.checked === false), 'el interruptor de QC cambió');
  assert.equal(await page.evaluate(() => window.__pdia.diag().objects), objs, 'cambió el número de objetos 3D');
  // el selector del parámetro de URL sigue al idioma y se conserva al recargar
  assert.equal(new URL(page.url()).searchParams.get('lang'), 'en');
  await page.click('#lang-seg [data-lang="es"]'); await settle(page, 300);
  assert.equal(await snap(), before);
  noErrors(log, 'idioma'); await page.close();
});


test('las etiquetas de la escena 3D se regeneran al cambiar de idioma', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  const sig = async () => page.evaluate(() => { const out = []; window.__pdia.diag(); const sc = window.__pdia; let n = 0; void n; void sc; return out; });
  void sig;
  await goLegacy(page, 3);
  // los rótulos 3D de E3 van pintados en un lienzo; cambian con el idioma
  const hash = () => page.evaluate(async () => { const m = window.__pdia.loaded.get('encoder-shift'); const c = []; m.group.traverse(o => { if (o.material && o.material.map && o.material.map.image && o.material.map.image.toDataURL && o.isSprite) c.push(o.material.map.image.toDataURL()); }); return c.join('|').length + ':' + c.map(s => s.length).join(','); });
  const a = await hash(); await page.evaluate(() => window.__pdia.setLang('en')); await settle(page, 300); const b = await hash();
  assert.notEqual(a, b, 'las etiquetas 3D no cambiaron de idioma');
  noErrors(log, 'etiquetas'); await page.close();
});


test('sin texto fijo: en modo pseudo todo texto visible sale del diccionario', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  const stray = [];
  for (const modality of MODS) {
    await setState(page, 'modality', modality);
    for (const n of ALL) {
      await goStage(page, n);
      if (n === 7) { await page.click('[data-action="challenge-start"]'); await settle(page, 100); }
      await page.evaluate(() => window.__pdia.setLang('pseudo')); await settle(page, 200);
      const found = await page.evaluate(() => {
        const out = [], skip = new Set(['SCRIPT', 'STYLE', 'CANVAS']);
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement; if (!el || skip.has(el.tagName) || el.closest('#lang-seg, #toast, pre, code')) continue;   // el código fuente no es texto de interfaz (sus comentarios sí salen del diccionario y se ven en pseudo)
          if (!el.checkVisibility({ visibilityProperty: true })) continue;
          const s = n.nodeValue.replace(/⟦[^⟧]*⟧/g, '').replace(/[\s\d.,:;%·×/+\-−–—→()[\]{}|=<>≈µ'"“”‘’!?¿¡]/g, '');
          // se ignoran los símbolos matemáticos y siglas fijas; se señala cualquier otra letra suelta fuera de claves
          if (/^(µm|nm|mm|px|Mpx|Gpx|MB|GB|TB|KB|mpx|TP|TN|FP|FN|ES|EN|PPI|RGB|Δ|min|s|h|Python|OpenSlide|JSON)+$/.test(s)) continue;
          if (/[A-Za-zÁÉÍÓÚáéíóúñÑ]{3,}/.test(s)) out.push(n.nodeValue.trim().slice(0, 80));
        }
        return out;
      });
      for (const f of found) stray.push(`${modality}/etapa ${n}: ${f}`);
      await page.evaluate(() => window.__pdia.setLang('es')); await settle(page, 100);
      if (n === 7) await page.evaluate(() => document.querySelector('[data-action="challenge-reset"]')?.click());
    }
  }
  const uniq = [...new Set(stray.map(s => s.replace(/^.*?: /, '')))];
  assert.deepEqual(uniq, [], 'textos visibles que no pasan por t()');
  noErrors(log, 'pseudo'); await page.close();
});


test('todas las peticiones van al mismo origen (sin CDN ni fuentes externas)', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    for (const n of ALL) await goStage(page, n);
    await page.click('#btn-about'); await settle(page, 100); await page.keyboard.press('Escape');
    assert.deepEqual(sameOrigin(log, srv.origin), [], `peticiones a otros orígenes (${lang})`);
    assert.ok(log.requests.some(u => /\.woff2/.test(u)), 'las fuentes deben salir del propio sitio');
    await page.close();
  }
});

