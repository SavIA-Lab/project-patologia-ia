/* Términos del glosario. Salen del diccionario (gloss.<clave>.term y gloss.<clave>.def) y coinciden con docs/glosario-es-en.md.
 * En el texto, [[clave]] se convierte en un botón subrayado con puntos que abre la definición (una sola forma por idioma). */
import { t, has } from '../i18n/index.js';
import { $ } from './dom.js';

/** Claves del glosario de M0, M1 y M2, en orden de aparición */
export const GLOSSARY = [
  'wsi', 'pyramid', 'level0', 'downsample', 'mpp', 'nominal-magnification', 'digital-zoom', 'optical-resolution', 'nyquist', 'aliasing',
  'dpi', 'field-of-view', 'tile', 'patch', 'encoder', 'embedding', 'mil', 'qc', 'stain', 'scanner', 'focus-map', 'stitching', 'z-plane',
  'compression', 'read-region', 'ome-tiff', 'dicom-wsi', 'resize', 'provenance'
];
export const g = key => `<button type="button" class="gl" data-gloss="${key}" aria-haspopup="dialog" aria-expanded="false">${t(`gloss.${key}.term`)}</button>`;
/** Sustituye [[clave]] por el botón del glosario (si la clave existe). En modo pseudo no hay marcadores, así que no cambia nada. */
export const rich = s => String(s).replace(/\[\[([\w-]+)\]\]/g, (m, k) => (has(`gloss.${k}.term`) ? g(k) : m));
export const tr = (key, params) => rich(t(key, params));

/* Los términos subrayados abren la ventana de ayuda (src/ui/ayuda.js) con su definición y el enlace al glosario del Apoyo. */
export { bindAyuda as bindGlossary, refreshAyuda as refreshGlossary } from './ayuda.js';
void $;
