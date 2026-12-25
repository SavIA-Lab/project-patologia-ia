/* M1 · geometría de la muestra sobre el portaobjetos (src/modules/scanner/muestra.js), sin navegador */
import test from 'node:test';
import assert from 'node:assert/strict';
import { VIDRIO_MM, CORTE_MM, EXTENDIDO_MM, CENTRO_MM, AREA_MAX, areaDibujada, recuadro, esCorte, tejidoDe } from '../../src/modules/scanner/muestra.js';

const FIN_ETIQUETA = 12, dentro = r => r.x > FIN_ETIQUETA && r.y >= 0 && r.x + r.w <= VIDRIO_MM.w && r.y + r.h <= VIDRIO_MM.h;
test('el área y el tejido quedan dentro del portaobjetos y fuera de la etiqueta, con cualquier tamaño escrito', () => {
  for (const w of [0.5, 1, 15, 40, 48, 60, 500]) for (const h of [0.5, 1, 15, 20, 22, 25, 500]) { const r = recuadro(areaDibujada({ w, h })); assert.ok(dentro(r), `${w} x ${h}: ${JSON.stringify(r)}`); assert.ok(r.w <= AREA_MAX.w && r.h <= AREA_MAX.h); }
  for (const q of [CORTE_MM, EXTENDIDO_MM]) assert.ok(dentro({ x: CENTRO_MM.x - q.w / 2, y: CENTRO_MM.y - q.h / 2, ...q }));
  assert.ok(!dentro(recuadro({ w: 70, h: 10 })) && !dentro(recuadro({ w: 10, h: 30 })), 'control negativo: un recuadro que se sale debe señalarse');
});
test('un área que no es un número positivo no se dibuja; el corte cabe en un casete, el extendido es mayor y la textura no se deforma (2:1)', () => {
  for (const a of [{ w: 0, h: 5 }, { w: -3, h: 5 }, { w: NaN, h: 5 }, { w: undefined, h: 5 }]) assert.equal(areaDibujada(a), null);
  const cabe = r => r.w <= 30 && r.h <= 26;   // interior de un casete histológico estándar, en mm (Ted Pella; ver muestra.js)
  assert.ok(cabe(CORTE_MM)); assert.ok(!cabe(EXTENDIDO_MM), 'control negativo: el extendido no cabe en un casete, y no le hace falta');
  assert.deepEqual(['he', 'pap', 'ihc'].map(tejidoDe), [CORTE_MM, EXTENDIDO_MM, CORTE_MM]);
  for (const q of [CORTE_MM, EXTENDIDO_MM]) assert.equal(q.w / q.h, 2); assert.deepEqual(['he', 'pap', 'ihc'].map(esCorte), [true, false, true]);
});
