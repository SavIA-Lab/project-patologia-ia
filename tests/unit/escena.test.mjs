/* Escena de células de M2 (src/modules/wsi-pyramid/nucleus.js) y nombres de los campos en los errores, sin navegador */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { escenaCelulas, detalleNucleo } from '../../src/modules/wsi-pyramid/nucleus.js';

const ZONA = { x0: -300, y0: -300, x1: 900, y1: 900 }, huella = cs => createHash('sha256').update(JSON.stringify(cs.map(c => [c.x, c.y, c.rn, c.rc, c.rot, c.k]))).digest('hex').slice(0, 16);
test('el detalle nuclear no movió ni cambió de tamaño ninguna célula: la escena es la de la v2.0b4', () => {
  const cs = escenaCelulas(ZONA); assert.equal(cs.length, 1072); assert.equal(huella(cs), 'd092ade078a89399');
  assert.notEqual(huella(cs.map((c, i) => (i ? c : { ...c, x: c.x + 0.01 }))), 'd092ade078a89399', 'control negativo: una célula corrida 0,01 µm debe cambiar la huella');
});
test('cada núcleo tiene cromatina, huecos claros y uno o dos nucléolos, en µm, dentro del núcleo; siempre los mismos, y distintos entre células', () => {
  const cs = escenaCelulas(ZONA), fuera = (c, [x, y, r]) => Math.hypot(x, y / 0.92) + r > c.rn + 0.1, vistos = new Set();
  for (const c of cs) {
    const d = detalleNucleo(c), todos = [...d.claros, ...d.cromatina, ...d.nucleolos]; assert.ok(d.cromatina.length >= 8 && d.claros.length >= 6 && [1, 2].includes(d.nucleolos.length));
    assert.ok(!todos.some(q => fuera(c, q)), `detalle fuera del núcleo ${c.id}`); assert.ok(d.cromatina.every(q => q[2] >= 0.25 && q[2] <= 0.55) && d.nucleolos.every(q => q[2] >= 0.7 && q[2] <= 1)); vistos.add(JSON.stringify(d));
  }
  assert.ok(vistos.size >= new Set(cs.map(c => c.id)).size, 'hay células con el mismo detalle');
  assert.ok(fuera({ rn: 4.5 }, [4.4, 0, 0.5]), 'control negativo: un grumo que cruza el borde debe señalarse');
  // la misma célula vista desde otra zona, o repetida un periodo más allá, lleva el mismo detalle
  const a = escenaCelulas({ x0: 0, y0: 0, x1: 100, y1: 100 }), b = escenaCelulas({ x0: 1680, y0: 0, x1: 1780, y1: 100 }); assert.deepEqual(a.map(c => c.id), b.map(c => c.id)); assert.deepEqual(a.map(detalleNucleo), b.map(detalleNucleo));
});
test('todo campo que el motor puede señalar tiene rótulo en los dos idiomas', () => {
  const src = readFileSync(new URL('../../src/ui/errores.js', import.meta.url), 'utf8'), claves = [...src.matchAll(/: '((?:m1|m2|err)\.[\w.]+)'/g)].map(m => m[1]); assert.ok(claves.length > 25);
  for (const l of ['es', 'en']) { const d = JSON.parse(readFileSync(new URL(`../../src/i18n/${l}.json`, import.meta.url), 'utf8')); assert.deepEqual(claves.filter(k => !d[k]), [], l); assert.ok(!d['m2.no.existe']); }
});
