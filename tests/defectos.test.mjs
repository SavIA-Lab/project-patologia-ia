/* v2.0b1 · Defectos 1 a 3 de la revisión de diseño (D46: las pruebas comprueban lo que se ve, y cada una lleva control negativo). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startServer, launch, openPage, goStage, settle, clickLibre, setState, OUT, ROOT } from './lib/harness.mjs';
import { hiddenViolations } from './lib/checks.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const MODS = ['he', 'pap', 'ihc'], ALL = [1, 2, 3, 4, 5, 6, 7];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };

/* ---------------------------------------------------------------- Defecto 1: [hidden] siempre oculta */
test('defecto 1 · [hidden] oculta siempre: ningún elemento con el atributo tiene display distinto de none (M0 a M2 y E2 a E5, 3 modalidades)', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    for (const modality of MODS) {
      await setState(page, 'modality', modality);
      for (const n of ALL) {
        await goStage(page, n); await settle(page, 120);
        assert.deepEqual(await hiddenViolations(page), [], `${lang}/${modality}/módulo ${n}`);
      }
      // estados que muestran y ocultan piezas: M1 con área grande (aviso), M2 con cada origen de MPP y cada modo de región
      await goStage(page, 2); await setState(page, 'm1.area.w', 60); await settle(page, 120);
      assert.deepEqual(await hiddenViolations(page), [], `${lang}/${modality}/M1 con aviso de área`); await setState(page, 'm1.area.w', 15);
      await goStage(page, 3);
      for (const src of ['manual', 'scanner']) for (const mode of ['px', 'fov']) {
        await setState(page, 'm2.mppSource', src); await setState(page, 'm2.sel.mode', mode); await settle(page, 120);
        assert.deepEqual(await hiddenViolations(page), [], `${lang}/${modality}/M2 origen ${src}, región ${mode}`);
      }
    }
    noErrors(log, `[hidden] ${lang}`); await page.close();
  }
});

test('defecto 1 · en M2, con el origen del MPP en el perfil de M1, los campos manuales no ocupan espacio ni se ven', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 3); await setState(page, 'm2.mppSource', 'scanner'); await settle(page, 150);
    const box = () => page.evaluate(() => {
      const row = document.querySelector('#m2-mpp-manual'), r = row.getBoundingClientRect();
      const inputs = [...row.querySelectorAll('input')].map(i => ({ w: i.getBoundingClientRect().width, h: i.getBoundingClientRect().height, shown: i.checkVisibility({ visibilityProperty: true }) }));
      return { display: getComputedStyle(row).display, w: r.width, h: r.height, inputs };
    });
    let b = await box();
    assert.equal(b.display, 'none', `${lang}: la fila manual sigue con display:${b.display}`);
    assert.equal(b.h, 0); assert.ok(b.inputs.every(i => !i.shown && i.w === 0 && i.h === 0), `${lang}: los campos manuales ocupan espacio`);
    // con el origen manual sí se ven, con los valores que se usan
    await setState(page, 'm2.mppSource', 'manual'); await settle(page, 150);
    b = await box(); assert.notEqual(b.display, 'none'); assert.ok(b.inputs.length === 2 && b.inputs.every(i => i.shown && i.w > 40));
    noErrors(log, `campos manuales ${lang}`); await page.close();
  }
});

test('defecto 1 · control negativo del detector: un elemento con hidden y display:flex se reporta', async () => {
  const { page } = await openPage(browser, srv.url, { lang: 'es' });
  await goStage(page, 3);
  assert.deepEqual(await hiddenViolations(page), []);
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'intruso'; d.hidden = true; d.style.setProperty('display', 'flex', 'important'); document.body.appendChild(d); });
  const v = await hiddenViolations(page);
  assert.equal(v.length, 1); assert.match(v[0], /#intruso display:flex/);
  await page.close();
});

/* ---------------------------------------------------------------- Defecto 2: la predicción responde */
/* Cada opción de cada predicción produce un mensaje visible, con texto y dentro de la ventana. Se hace clic de verdad (no se cambia el estado por código). */
for (const [n, id, label] of [[1, 'field-map', 'M0'], [2, 'scanner', 'M1'], [3, 'wsi-pyramid', 'M2']]) {
  test(`defecto 2 · la predicción de ${label} responde con un mensaje visible a cada opción (ES y EN, 1440 y 768 px)`, async () => {
    for (const [width, height] of [[1440, 900], [768, 1024]]) for (const lang of ['es', 'en']) {
      const { page, log } = await openPage(browser, srv.url, { width, height, lang });
      await goStage(page, n); await settle(page, 150);
      // cada pregunta del módulo por separado (M2 tiene dos desde la v2.0b3)
      const cajas = await page.$$eval('.predice, .sec:has(> .pred-opts)', els => els.map((e, k) => { e.dataset.caja = k; return e.querySelectorAll('.pred-opt').length; }));
      assert.ok(cajas.length >= 1 && cajas.every(c => c >= 2), `${label}: no hay opciones de predicción`);
      for (const [q, count] of cajas.entries()) for (let i = 0; i < count; i++) {
        const cual = `${label}/${lang}/${width}/pregunta ${q + 1}`, caja = `[data-caja="${q}"]`;
        await clickLibre(page, `${caja} .pred-opt[data-value="${i}"]`);
        const fb = await page.evaluate((c, k) => {
          const e = document.querySelector(c), f = e.querySelector('[id$="-pred-fb"]'), r = f.getBoundingClientRect(), o = e.querySelectorAll('.pred-opt')[k];
          return { shown: f.checkVisibility({ visibilityProperty: true }) && getComputedStyle(f).display !== 'none', text: f.textContent.trim(), inside: r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth, pressed: o.getAttribute('aria-pressed') };
        }, caja, i);
        assert.equal(fb.pressed, 'true', `${cual}: la opción ${i} no queda marcada`);
        assert.ok(fb.shown, `${cual}: la opción ${i} no produce un mensaje visible`);
        assert.ok(fb.text.length > 15, `${cual}: mensaje vacío en la opción ${i}`);
        assert.ok(fb.inside, `${cual}: el mensaje de la opción ${i} queda fuera de la ventana`);
      }
      noErrors(log, `predicción ${label} ${lang}`); await page.close();
    }
  });
}


/* ---------------------------------------------------------------- Defecto 3: sin filtro de nivel de ruta (D43) */

test('defecto 3 · no queda "track" en el estado, el registro, las pestañas ni las claves de idioma', async () => {
  for (const lang of ['es', 'en']) {
    const d = JSON.parse(readFileSync(join(ROOT, `src/i18n/${lang}.json`), 'utf8'));
    assert.deepEqual(Object.keys(d).filter(k => /(^|\.)track(\.|$)/.test(k)), [], `${lang}: claves m0.track.*`);
    const txt = Object.values(d).join(' ');
    assert.ok(!/nivel de ruta|niveles de ruta|track level/i.test(txt), `${lang}: el texto aún habla de niveles de ruta`);
  }
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  assert.equal(await page.evaluate(() => 'track' in window.__pdia.state), false, 'state.track existe');
  assert.deepEqual(await page.evaluate(() => window.__pdia.MODULES.filter(m => 'track' in m).map(m => m.id)), [], 'registro con campo track');
  assert.equal(await page.$$eval('#stage-nav .stage-btn', b => b.filter(x => x.hasAttribute('data-track') || x.classList.contains('off')).length), 0, 'pestañas con data-track o clase off');
  await goStage(page, 1);
  assert.equal(await page.$$eval('[data-set="track"], #m0-sec-tracks', e => e.length), 0, 'queda el filtro o la tarjeta de niveles en M0');
  noErrors(log, 'sin track'); await page.close();
});

const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('defecto 3 · las pestañas inactivas se ven como pestañas: opacidad completa, contraste suficiente y sin atenuarse al intentar fijar un nivel', async () => {
  for (const [width, height] of [[1440, 900], [768, 1024]]) for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { width, height, lang });
    await setState(page, 'track', 'researcher'); await goStage(page, 1); await settle(page, 150);   // en la v2.0b esto atenuaba seis pestañas
    for (const modality of MODS) {
      await setState(page, 'modality', modality); await settle(page, 80);
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#stage-nav .stage-btn')].filter(b => !b.classList.contains('active')).map(b => {
        const num = b.querySelector('.num'), vis = b.querySelector('.lbl'), el = getComputedStyle(vis).display !== 'none' ? vis : num;
        const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number), alpha = c => (c.match(/[\d.]+/g) || [])[3];
        let bg = null; for (let n = el; n && !bg; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && alpha(c) !== '0' && c !== 'transparent') bg = c; }
        let op = 1; for (let n = b; n; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity);
        return { cls: b.className, opacity: op, fg: rgb(getComputedStyle(el).color), bg: rgb(bg || 'rgb(255,255,255)'), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true' };
      }));
      assert.equal(tabs.length, 6);
      for (const tb of tabs) {
        assert.equal(tb.opacity, 1, `${width}/${lang}/${modality}: pestaña atenuada (${tb.cls})`);
        assert.ok(!tb.disabled && !/\boff\b/.test(tb.cls), `${width}/${lang}/${modality}: pestaña con aspecto de deshabilitada`);
        const c = contrast(tb.fg, tb.bg); assert.ok(c >= 4.5, `${width}/${lang}/${modality}: contraste ${c.toFixed(2)} < 4.5`);
      }
    }
    noErrors(log, `pestañas ${width} ${lang}`); await page.close();
  }
});
