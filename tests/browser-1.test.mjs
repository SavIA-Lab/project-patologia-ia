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


for (const lang of ['es', 'en']) {
  test(`arranque sin errores de consola (${lang.toUpperCase()}) y recorrido de los 7 módulos`, async () => {
    const { page, log } = await openPage(browser, srv.url, { lang });
    assert.equal(await page.evaluate(() => document.documentElement.lang), lang);
    for (const n of ALL) {
      await goStage(page, n);
      assert.equal(await page.evaluate(() => window.__pdia.state.stage), n);
      assert.ok((await lateralText(page)).length > 200, `panel vacío en la etapa ${n}`);
      assert.ok(await page.$eval(`#stage-nav [data-stage="${n}"]`, b => b.classList.contains('active') || b.getAttribute('aria-current') === 'true' || /active|on/.test(b.className)), `etapa ${n} sin marcar`);
    }
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes('⟦FALTA'), 'clave sin traducir visible');
    noErrors(log, lang); await page.close();
  });
}


for (const modality of MODS) {
  test(`recorrido de los 7 módulos en la modalidad ${modality} (ES y EN)`, async () => {
    for (const lang of ['es', 'en']) {
      const { page, log } = await openPage(browser, srv.url, { lang });
      await setState(page, 'modality', modality); await settle(page);
      for (const n of ALL) {
        await goStage(page, n);
        const text = await lateralText(page);
        assert.ok(text.length > 200 && !text.includes('⟦'), `${modality}/${lang}: panel de la etapa ${n} incompleto`);
        assert.ok(/simulad|simulated/i.test(text), `${modality}/${lang}: falta la etiqueta "simulado" en la etapa ${n}`);
      }
      // en la etapa E5 (módulo 7) el desafío y la curva ROC funcionan en cada modalidad
      await page.click('[data-action="challenge-start"]'); await settle(page, 100);
      assert.equal(await page.evaluate(() => window.__pdia.state.challenge.active), true);
      await page.click('[data-action="challenge-reset"]'); await settle(page, 100);
      await page.click('[data-action="tau-preset"][data-v="0.25"]'); await settle(page, 100);
      assert.equal(await page.evaluate(() => window.__pdia.state.tau), 0.25);
      noErrors(log, `${modality}/${lang}`); await page.close();
    }
  });
}

