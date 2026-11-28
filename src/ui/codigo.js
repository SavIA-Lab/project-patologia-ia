/* Sección de código del módulo (diseno-ux.md, sección 8): una sola sección al final del Taller, plegada por defecto, con selector de fragmento
 * y una línea de contexto. Ningún bloque de código vive fuera de ella. `path` es la ruta del estado que guarda el fragmento elegido. */
import { t } from '../i18n/index.js';
import { codeBlock } from './work2d.js';

/** snippets: [{ id, tab, note?, code }] (tab y note ya traducidos). `context` es la línea que dice qué hace y con qué valores se calculó. */
export function codigoModulo({ id, path, title, context, snippets, extra = '' }) {
  return `<details class="sec-d codigo-mod" id="${id}" data-apoyo-section="code"><summary>${title || t('code.title')}</summary><div class="sec-b">
    <p class="w2-sub" id="${id}-ctx">${context}</p>
    ${snippets.length > 1 ? `<div class="seg-sm" role="group" aria-label="${t('code.pick')}">${snippets.map(s => `<button type="button" data-set="${path}" data-value="${s.id}">${s.tab}</button>`).join('')}</div>` : ''}
    ${snippets.map((s, i) => `<div class="codigo-frag" data-frag="${s.id}"${snippets.length > 1 && i > 0 ? ' hidden' : ''}>${codeBlock(s.tab, s.code, s.note || '')}</div>`).join('')}
    ${extra}</div></details>`;
}
/** Muestra solo el fragmento elegido */
export function codigoLive(id, active) {
  const box = document.getElementById(id); if (!box) return;
  box.querySelectorAll('.codigo-frag').forEach(f => { f.hidden = f.dataset.frag !== active; });
}
