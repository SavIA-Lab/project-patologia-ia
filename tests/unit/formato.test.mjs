/* Formato numérico del español (D56, v2.0b2.2): es-CO en el texto de la interfaz, en-US en inglés, punto siempre en código y JSON.
 * Cada comprobación lleva su control negativo: la misma regla aplicada a lo que no debe pasar tiene que fallar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flatten, fmt, setLang, getLocale, INTL_LOCALE } from '../../src/i18n/index.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const es = flatten(JSON.parse(readFileSync(join(ROOT, 'src/i18n/es.json'), 'utf8')));

/* setLang toca document.documentElement.lang; en Node basta con un objeto vacío */
globalThis.document = globalThis.document || { documentElement: {} };

/** Una variante cumple D56 si escribe la coma decimal y el punto de miles (también en números de cuatro cifras, como 1452) */
const cumpleD56 = locale => {
  const dec = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(0.25);
  const mil = new Intl.NumberFormat(locale, { useGrouping: true }).format(1452);
  return dec === '0,25' && mil === '1.452';
};

test('D56: la variante del español es es-CO y cumple la regla; el inglés sigue en en-US', () => {
  assert.equal(INTL_LOCALE.es, 'es-CO');
  assert.equal(INTL_LOCALE.en, 'en-US');
  assert.ok(cumpleD56(INTL_LOCALE.es), `${INTL_LOCALE.es} no da 0,25 y 1.452`);
  // control negativo: la variante anterior (es-419) no cumple la regla
  assert.equal(cumpleD56('es-419'), false, 'control negativo: es-419 debería fallar');
  assert.equal(cumpleD56('en-US'), false, 'control negativo: en-US debería fallar');
});

test('fmt: coma decimal y punto de miles en español, lo contrario en inglés; fmt.code siempre con punto y sin miles', () => {
  setLang('es', { persist: false });
  assert.equal(getLocale(), 'es-CO');
  assert.equal(fmt.num(0.25, 2), '0,25'); assert.equal(fmt.auto(0.5), '0,5'); assert.equal(fmt.int(1452), '1.452');
  assert.equal(fmt.num(10.8, 1), '10,8'); assert.equal(fmt.pct(0.8775, 2), '87,75%');
  assert.equal(fmt.code(0.25), '0.25'); assert.equal(fmt.code(4.0002), '4.0002'); assert.equal(fmt.code(1452), '1452');
  setLang('en', { persist: false });
  assert.equal(fmt.num(0.25, 2), '0.25'); assert.equal(fmt.auto(0.5), '0.5'); assert.equal(fmt.int(1452), '1,452');
  assert.equal(fmt.code(0.25), '0.25'); assert.equal(fmt.code(1452), '1452');
  setLang('es', { persist: false });
});

/* Cifras escritas a mano en es.json. Quedan con punto solo: referencias (DOI, volúmenes), comentarios de los bloques de código
 * (m*.code.c.*), nombres de versión (v2.1b) y el nombre del modelo de la declaración de uso de IA. */
const CON_PUNTO = k => k.startsWith('ref.') || /^m\d\.code\.c\./.test(k) || k === 'about.tool';
const limpiar = s => String(s).replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+|doi:\S+/g, ' ').replace(/\bv\d+\.\d+\w*/g, ' ');
/* El punto de miles (25.400, 40.000) es correcto: se quita antes de buscar el punto decimal */
const sinMiles = s => s.replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?![\d.,]\d)/g, ' ');
const malas = dict => Object.entries(dict).filter(([k, v]) => !CON_PUNTO(k) && /\d\.\d/.test(sinMiles(limpiar(v)))).map(([k]) => k);
const milesConEspacio = dict => Object.entries(dict).filter(([k, v]) => !CON_PUNTO(k) && /(?<!\d)\d{1,3}[   ]\d{3}(?!\d)/.test(limpiar(v))).map(([k]) => k);

test('es.json: ninguna cifra escrita a mano usa el punto decimal ni el espacio de miles fuera de las excepciones', () => {
  assert.deepEqual(malas(es), [], 'cifras con punto decimal en el texto en español');
  assert.deepEqual(milesConEspacio(es), [], 'miles separados con espacio en el texto en español');
  // control negativo: una cadena con la forma anterior se detecta
  assert.deepEqual(malas({ 'x.y': 'Un parche a 0.5 µm/px' }), ['x.y'], 'control negativo: 0.5 no se detectó');
  assert.deepEqual(milesConEspacio({ 'x.y': 'Cada eje tiene 10 000 µm' }), ['x.y'], 'control negativo: 10 000 no se detectó');
  assert.deepEqual(malas({ 'ref.a': 'doi:10.1038/x', 'm2.code.c.lds': 'el nivel 0 vale 1.0', 'x.v': 'la v2.1b' }), [], 'control negativo: las excepciones se señalaron');
});
