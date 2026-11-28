/* Ayuda en contexto (diseno-ux.md, sección 4).
 *  - `ayuda(clave, { topic, label })` dibuja un botón "?" accesible. Al activarlo abre una ventana emergente de 40 palabras o menos
 *    (texto help.<clave>) con el enlace "Ampliar en el apoyo" si hay tema asociado.
 *  - Los términos del glosario (botones .gl, ver glossary.js) abren la misma ventana con su definición y el enlace al glosario.
 * Una sola ventana, en la capa superior del navegador (atributo `popover`, Baseline de amplia disponibilidad), con posición fija recortada a la
 * pantalla. Escape la cierra y devuelve el foco al botón que la abrió. No conoce al Apoyo: avisa con eventos (`apoyo:abrir`, `apoyo:sincronizar`). */
import { t } from '../i18n/index.js';

export const MAX_HELP_WORDS = 40;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Botón "?". `label` es el nombre de lo que explica (para el lector de pantalla); `topic` es el tema del Apoyo que lo amplía. */
export const ayuda = (key, { topic = '', label = '' } = {}) =>
  `<button type="button" class="help" data-help="${key}"${topic ? ` data-topic="${topic}"` : ''} aria-label="${esc(label ? t('help.about', { name: label }) : t('help.btn'))}" aria-haspopup="dialog" aria-expanded="false">?</button>`;

let pop = null, opener = null;
function ensurePop() {
  if (!pop) {
    pop = document.createElement('div'); pop.id = 'help-pop'; pop.setAttribute('popover', 'manual'); pop.setAttribute('role', 'dialog'); pop.tabIndex = -1;
    document.body.appendChild(pop);
  }
  return pop;
}
export const isHelpOpen = () => !!pop && pop.matches(':popover-open');

export function closeHelp({ restore = true } = {}) {
  if (!pop) return;
  if (pop.matches(':popover-open')) { try { pop.hidePopover(); } catch (e) { /* ya cerrada */ } }
  const o = opener; opener = null;
  if (o) { o.setAttribute('aria-expanded', 'false'); if (restore && o.isConnected && o.focus) o.focus({ preventScroll: true }); }
}

function place(anchor) {
  const p = pop, r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, m = 8;
  let x = Math.min(Math.max(m, r.left), window.innerWidth - w - m);
  let y = r.bottom + 6;
  if (y + h > window.innerHeight - m) y = Math.max(m, r.top - h - 6);
  p.style.left = Math.round(x) + 'px'; p.style.top = Math.round(y) + 'px';
}

function show(anchor, html, label) {
  closeHelp({ restore: false });
  const p = ensurePop();
  p.setAttribute('aria-label', label); p.innerHTML = html;
  p.showPopover();
  opener = anchor; anchor.setAttribute('aria-expanded', 'true');
  place(anchor);
  p.focus({ preventScroll: true });
}
const moreBtn = (topic, labelKey, term = '') => `<button type="button" class="help-more" data-apoyo-open="${topic}"${term ? ` data-term="${term}"` : ''}>${t(labelKey)}</button>`;
const closeBtn = () => `<button type="button" class="help-close" data-help-close aria-label="${t('help.close')}">×</button>`;

/** Abre la ayuda de un botón "?" */
export function openHelp(btn) {
  const key = btn.dataset.help, topic = btn.dataset.topic || '';
  show(btn, `${closeBtn()}<p>${t(`help.${key}`)}</p>${topic ? moreBtn(topic, 'help.more') : ''}`, btn.getAttribute('aria-label') || t('help.btn'));
  if (topic) document.dispatchEvent(new CustomEvent('apoyo:sincronizar', { detail: { topic } }));
}
/** Abre la definición de un término del glosario (botón .gl con data-gloss) */
export function openGloss(btn) {
  const key = btn.dataset.gloss;
  show(btn, `${closeBtn()}<p><b>${t(`gloss.${key}.term`)}</b> ${t(`gloss.${key}.def`)}</p>${moreBtn('glossary', 'help.glossary', key)}`, t(`gloss.${key}.term`));
}

export function bindAyuda() {
  document.addEventListener('click', e => {
    const h = e.target.closest('.help');
    if (h) { if (opener === h && isHelpOpen()) closeHelp(); else openHelp(h); return; }
    const gl = e.target.closest('.gl');
    if (gl) { if (opener === gl && isHelpOpen()) closeHelp(); else openGloss(gl); return; }
    if (e.target.closest('[data-help-close]')) { closeHelp(); return; }
    const more = e.target.closest('#help-pop [data-apoyo-open]');
    if (more) { const topic = more.dataset.apoyoOpen, term = more.dataset.term || ''; closeHelp({ restore: false }); document.dispatchEvent(new CustomEvent('apoyo:abrir', { detail: { topic, term } })); return; }
    if (isHelpOpen() && !e.target.closest('#help-pop')) closeHelp({ restore: false });
  });
  // Escape en fase de captura: si hay una ventana abierta, solo la cierra (no cierra además el cajón ni los diálogos)
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && isHelpOpen()) { e.stopImmediatePropagation(); closeHelp(); } }, true);
  window.addEventListener('resize', () => { if (isHelpOpen() && opener) place(opener); });
  window.addEventListener('scroll', e => { if (isHelpOpen() && !(e.target && e.target.closest && e.target.closest('#help-pop'))) closeHelp({ restore: false }); }, true);
}
/** Cierra la ventana al cambiar de idioma o de módulo (su texto ya no corresponde) */
export const refreshAyuda = () => closeHelp({ restore: false });
