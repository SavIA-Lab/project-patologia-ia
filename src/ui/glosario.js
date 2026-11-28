/* Tema "Glosario" del Apoyo (diseno-ux.md, sección 4): buscador que mira ES y EN a la vez, lista en orden alfabético con el término
 * del idioma activo, la equivalencia en el otro idioma y la definición breve. Sin nube de botones. */
import { t, tIn, getLang, collate } from '../i18n/index.js';
import { state } from '../engine/state.js';
import { GLOSSARY } from './glossary.js';

const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const strip = s => String(s).replace(/<[^>]+>/g, ' ');

/** Entradas del glosario en el idioma activo, en orden alfabético */
export function entradas() {
  const lang = getLang(), other = lang === 'es' ? 'en' : 'es';
  return GLOSSARY.map(key => {
    const term = t(`gloss.${key}.term`), eq = tIn(other, `gloss.${key}.term`), def = t(`gloss.${key}.def`);
    return { key, term, eq, otherLang: other, def, hay: norm(`${tIn('es', `gloss.${key}.term`)} ${tIn('en', `gloss.${key}.term`)} ${strip(def)}`), termNorm: norm(`${tIn('es', `gloss.${key}.term`)} ${tIn('en', `gloss.${key}.term`)}`) };
  }).sort((a, b) => collate(a.term.replace(/^[^\p{L}\p{N}]+/u, ''), b.term.replace(/^[^\p{L}\p{N}]+/u, '')));
}
const letterOf = s => (norm(s.replace(/^[^\p{L}\p{N}]+/u, '')).charAt(0) || '#').toUpperCase();

function itemsHTML(list) {
  if (!list.length) return `<p class="w2-sub glo-empty">${t('glo.empty')}</p>`;
  let last = '';
  return `<dl class="glo-list">${list.map(e => {
    const L = letterOf(e.term), head = L !== last ? `<div class="glo-letter" aria-hidden="true">${L}</div>` : ''; last = L;
    return `${head}<div class="glo-item" id="glo-${e.key}" tabindex="-1"><dt class="glo-term">${e.term}</dt><dd class="glo-eq"><span class="glo-lang mono" aria-hidden="true">${e.otherLang.toUpperCase()}</span><span lang="${e.otherLang}"><span class="sr">${t(e.otherLang === 'en' ? 'glo.inEn' : 'glo.inEs')}: </span>${e.eq}</span></dd><dd class="glo-def">${e.def}</dd></div>`;
  }).join('')}</dl>`;
}
export function glosarioHTML() {
  const q = state.apoyo.q || '';
  return `<div class="glo">
    <label class="glo-search" for="glo-q"><span class="sr">${t('glo.searchLabel')}</span><input id="glo-q" type="search" autocomplete="off" spellcheck="false" placeholder="${t('glo.searchPh')}" value="${q.replace(/"/g, '&quot;')}"></label>
    <p class="w2-sub glo-count" id="glo-count" role="status" aria-live="polite"></p>
    <div id="glo-results"></div></div>`;
}
/** Dibuja la lista según la búsqueda (sin tocar el campo, para no perder el foco al escribir) */
export function glosarioFiltrar() {
  const box = document.getElementById('glo-results'); if (!box) return;
  const q = norm(state.apoyo.q || '').trim(), all = entradas();
  const list = q ? all.filter(e => e.hay.includes(q)) : all;
  box.innerHTML = itemsHTML(list);
  const c = document.getElementById('glo-count'); if (c) c.textContent = t('glo.count', { n: list.length, total: all.length });
}
export function bindGlosario() {
  document.addEventListener('input', e => {
    if (e.target.id !== 'glo-q') return;
    state.apoyo.q = e.target.value; glosarioFiltrar();
  });
  document.addEventListener('keydown', e => {
    if (e.target.id === 'glo-q' && e.key === 'Escape' && e.target.value) { e.target.value = ''; state.apoyo.q = ''; glosarioFiltrar(); e.stopPropagation(); }
  });
}
/** Lleva el foco a un término (viene de una definición emergente): borra la búsqueda si lo ocultaría */
export function glosarioIrA(key) {
  const q = norm(state.apoyo.q || '').trim();
  if (q && !entradas().find(e => e.key === key)?.hay.includes(q)) { state.apoyo.q = ''; const i = document.getElementById('glo-q'); if (i) i.value = ''; glosarioFiltrar(); }
  const el = document.getElementById(`glo-${key}`); if (!el) return;
  el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true });
  el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800);
}
