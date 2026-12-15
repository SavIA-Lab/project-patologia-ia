/* `npm test`: pruebas unitarias → compilación → pruebas de navegador. Se detiene en el primer fallo. */
import { spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (label, cmd, args) => {
  console.log(`\n▶ ${label}`);
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) { console.error(`\n✖ Falló: ${label}`); process.exit(r.status || 1); }
};
run('Pruebas unitarias', process.execPath, ['--test', 'tests/unit/i18n.test.mjs', 'tests/unit/vocabulary.test.mjs', 'tests/unit/engine.test.mjs', 'tests/unit/patch-math.test.mjs', 'tests/unit/scanner-math.test.mjs', 'tests/unit/formato.test.mjs']);
run('Compilación (npm run build)', process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build']);
/* Cada archivo abre su propio servidor y su propio navegador, así que corren en paralelo (D34). CONCURRENCIA=1 los vuelve secuenciales. */
const FILES = ['browser-1', 'browser-2', 'browser-3', 'defectos', 'marco-1', 'marco-2', 'marco-3', 'm1-rehecho', 'correcciones'].map(f => `tests/${f}.test.mjs`);
const CONC = process.env.CONCURRENCIA || String(Math.min(FILES.length, Math.max(1, availableParallelism())));
run(`Pruebas de navegador (${FILES.length} archivos, concurrencia ${CONC})`, process.execPath, ['--test', `--test-concurrency=${CONC}`, '--test-timeout=900000', ...FILES]);
console.log('\n✔ Todas las pruebas pasaron');
