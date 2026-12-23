/* Cuenta las pruebas que registra cada archivo, sin ejecutarlas: lo carga con un `node:test` de mentira que solo cuenta.
 * Contar con una expresión regular no sirve, porque varias pruebas se registran dentro de un bucle. Se usa desde `contarPruebas` (fragmentos.mjs).
 * Uso: node tests/lib/contar.mjs tests/a.test.mjs tests/unit/b.test.mjs  →  {"tests/a.test.mjs": 4, ...} */
import { register } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FALSO = 'data:text/javascript,' + encodeURIComponent(`
const nada = () => {}; const test = () => { globalThis.__pruebas++; };
test.skip = test; test.todo = test; test.only = test; test.before = nada; test.after = nada;
export default test; export { test, test as it, test as describe }; export const before = nada, after = nada, beforeEach = nada, afterEach = nada, mock = {};`);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return s === 'node:test' ? { url: ${JSON.stringify(FALSO)}, shortCircuit: true } : next(s, c); }`));

const out = {};
for (const f of process.argv.slice(2)) { globalThis.__pruebas = 0; await import(pathToFileURL(join(ROOT, f)).href); out[f] = globalThis.__pruebas; }
process.stdout.write(JSON.stringify(out), () => process.exit(0));
