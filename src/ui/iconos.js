/* Iconos planos en color (SVG propio, 64 x 64). Reutilizables en cualquier módulo.
   Paleta del proyecto, con tintes claros. Dos o tres colores por icono, sin degradados.
   Uso: icono('scanner')                                  -> decorativo (aria-hidden), el rótulo va al lado
        icono('scanner', { titulo: 'Escáner', size: 56 }) -> con nombre accesible (role="img" y <title>) */

export const PALETA = { hema: '#4C3A7A', eosina: '#C95B82', verde: '#0F766E', ambar: '#D97706', carmesi: '#BE123C' };
const H = PALETA.hema, E = PALETA.eosina, T = PALETA.verde, A = PALETA.ambar, C = PALETA.carmesi;
const Ht = '#E4DFF0', Et = '#F6D5E0', Tt = '#CFEAE6', At = '#FBE3BD';

const rect = (x, y, w, h, fill, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill}"${o}/>`;
const dot = (x, y, r, fill, op = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${op < 1 ? ` fill-opacity="${op}"` : ''}/>`;

/* Escáner: cuerpo, lámina con tejido y haz de lectura desde el cabezal */
const scanner = () => [
  rect(5, 36, 54, 17, H, ' rx="4"'),
  rect(10, 40, 22, 3, Ht, ' rx="1.5"'),
  dot(50, 44.5, 2.5, A),
  rect(12, 29, 40, 9, '#fff', ` rx="1.5" stroke="${H}" stroke-width="1.5"`),
  rect(42, 30.5, 8, 6, Et, ' rx="1"'),
  `<ellipse cx="25" cy="33.5" rx="9" ry="2.8" fill="${E}"/>`,
  rect(16, 6, 32, 11, H, ' rx="3.5"'),
  `<path d="M27 17h10l4 12H23z" fill="${A}" fill-opacity=".35"/>`,
  `<path d="M23 29h18" stroke="${A}" stroke-width="2.5" stroke-linecap="round"/>`
].join('');

/* Losa de la pirámide: cara superior, frente y lado derecho, con ligera perspectiva */
const losa = (top, front, side, cTop, cStroke, cFront) =>
  `<polygon points="${front}" fill="${cFront}"/><polygon points="${side}" fill="${cFront}" fill-opacity=".7"/><polygon points="${top}" fill="${cTop}" stroke="${cStroke}" stroke-width="1.5" stroke-linejoin="round"/>`;

/* Pirámide de la imagen: tres niveles apilados, el más fino arriba */
const pyramid = () => `<g transform="translate(0 -7)">${[
  losa('4,45 40,45 60,33 24,33', '4,45 40,45 40,51 4,51', '40,45 60,33 60,39 40,51', Tt, T, T),
  losa('14,37 36,37 48,30 26,30', '14,37 36,37 36,41 14,41', '36,37 48,30 48,34 36,41', Ht, H, H),
  losa('22,32 33,32 41,27 30,27', '22,32 33,32 33,35.5 22,35.5', '33,32 41,27 41,30.5 33,35.5', At, A, A)
].join('')}</g>`;

/* Malla de parches con un parche borroso y su marca de descarte */
const tiling = () => {
  const xs = [5.5, 24.5, 43.5];
  const tejido = { '0,0': [[5, 5, 2.2, H], [10, 10, 1.6, E]], '1,0': [[7, 6, 2.4, E]], '2,0': [[5, 6, 2, H], [10, 10, 1.6, E]], '0,1': [[6, 7, 2.4, E]], '1,1': [[5, 6, 2, H], [10, 10, 1.6, E]], '0,2': [[6, 6, 2, H]], '1,2': [[8, 7, 2.4, E]], '2,2': [[5, 6, 2, H], [10, 10, 1.6, E]] };
  let g = '';
  xs.forEach((y, r) => xs.forEach((x, c) => {
    const k = `${c},${r}`;
    if (k === '2,1') return;
    g += rect(x, y, 15, 15, Et, ` stroke="${E}" stroke-width="1.2"`) + (tejido[k] || []).map(d => dot(x + d[0], y + d[1], d[2], d[3])).join('');
  }));
  const bx = 43.5, by = 24.5;
  g += rect(bx, by, 15, 15, At, ` stroke="${A}" stroke-width="1.4" stroke-dasharray="2.5 2"`) + dot(bx + 7.5, by + 7.5, 6, A, 0.22) + dot(bx + 7.5, by + 7.5, 4, A, 0.4) + dot(bx + 7.5, by + 7.5, 2, A, 0.75);
  g += `<circle cx="58" cy="26" r="5.2" fill="${C}"/><path d="M55.8 23.8l4.4 4.4M60.2 23.8l-4.4 4.4" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`;
  return g;
};

/* Encoder: parche que entra, embudo y vector de barras */
const encoder = () => [
  rect(3, 23, 19, 19, Et, ` stroke="${E}" stroke-width="1.4"`),
  dot(10, 29, 2.4, H), dot(16, 35, 3, E), dot(9, 37, 1.6, H),
  `<polygon points="25,17 40,25 40,40 25,48" fill="${H}"/>`,
  `<path d="M30 27l5 5.5-5 5.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  rect(42, 30, 4, 16, T, ' rx="1"'), rect(47.5, 20, 4, 26, T, ' rx="1"'), rect(53, 34, 4, 12, T, ' rx="1"'), rect(58.5, 26, 4, 20, A, ' rx="1"'),
  `<rect x="41" y="46.5" width="22" height="1.6" rx=".8" fill="${Ht}"/>`
].join('');

/* Bolsa de instancias con embudo hacia un solo puntaje */
const bag = () => {
  let g = rect(8, 3, 48, 24, Ht, ` rx="6" stroke="${H}" stroke-width="1.5"`);
  [7.5, 16.5].forEach((y, r) => [13.5, 23.5, 33.5, 43.5].forEach((x, c) => {
    const alto = (r === 0 && c === 2) || (r === 1 && c === 0);
    g += rect(x, y, 7, 7, alto ? E : Et, ` rx="1.5"${alto ? '' : ` stroke="${E}" stroke-width="1"`}`);
  }));
  g += `<polygon points="9,30 55,30 38,43 26,43" fill="${H}"/>` + rect(28, 43, 8, 6, H, ' rx="1"') + dot(32, 54.5, 5, T);
  return g;
};

/* Mapa de calor 5 x 5 con la zona más intensa y su contorno de umbral */
const heat = () => {
  const paso = v => (v < 0.12 ? At : v < 0.3 ? '#F2A93B' : v < 0.55 ? A : v < 0.8 ? '#D9402E' : C);
  let g = '';
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    const v = Math.exp(-(((c - 3) ** 2) + ((r - 1.5) ** 2)) / 2.2) + 0.28 * Math.exp(-(((c - 0.8) ** 2) + ((r - 3.5) ** 2)) / 1.5);
    g += rect(5 + c * 11, 5 + r * 11, 10, 10, paso(v), ' rx="1.5"');
  }
  return g + `<circle cx="43" cy="21" r="13.5" fill="none" stroke="${H}" stroke-width="2" stroke-dasharray="3.5 2.5"/>`;
};

/* Taller: ventana con una columna de controles (deslizadores) y una figura con tejido */
const taller = () => [
  rect(4, 8, 56, 48, '#fff', ` rx="5" stroke="${H}" stroke-width="2"`),
  rect(8, 13, 17, 38, Ht, ' rx="3"'),
  `<path d="M11 21h11M11 31h11M11 41h11" stroke="${H}" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>`,
  dot(15, 21, 3.4, T), dot(19, 31, 3.4, A), dot(13.5, 41, 3.4, E),
  rect(29, 13, 27, 38, Et, ' rx="3"'),
  dot(38, 24, 4, E), dot(47, 31, 3, H), dot(40, 38, 2.6, H), dot(49, 42, 3.4, E),
  `<rect x="33" y="19" width="19" height="25" rx="2" fill="none" stroke="${T}" stroke-width="1.8" stroke-dasharray="3 2.4"/>`
].join('');

/* Apoyo: la misma ventana con el lateral lleno de líneas de texto, una bombilla y el botón de plegar */
const apoyo = () => [
  rect(4, 8, 56, 48, '#fff', ` rx="5" stroke="${H}" stroke-width="2"`),
  rect(8, 13, 25, 38, Et, ' rx="3"'),
  dot(16, 25, 3.6, E), dot(25, 36, 3, H),
  rect(36, 13, 20, 38, Ht, ' rx="3"'),
  `<path d="M40 19h12M40 24h12M40 29h8" stroke="${H}" stroke-width="2" stroke-linecap="round"/>`,
  dot(46, 40, 4.6, A), rect(43.6, 44, 4.8, 3, H, ' rx="1"'),
  `<path d="M33.6 28.5l-2.6 2.6 2.6 2.6" fill="none" stroke="${T}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
].join('');

/* Ayuda: globo con el signo de interrogación y un control pequeño al que explica */
const ayudaIco = () => [
  rect(6, 6, 52, 34, At, ` rx="12" stroke="${A}" stroke-width="2"`),
  `<polygon points="18,38 14,52 30,40" fill="${At}" stroke="${A}" stroke-width="2" stroke-linejoin="round"/>`,
  `<path d="M26.5 18.5c0-4.6 3.2-6.8 6.6-6.8 3.6 0 6.4 2.2 6.4 5.8 0 4.8-6 5-6 10" fill="none" stroke="${H}" stroke-width="3.2" stroke-linecap="round"/>`,
  dot(33.4, 33, 2.1, H),
  rect(40, 48, 18, 8, '#fff', ` rx="4" stroke="${T}" stroke-width="1.8"`), dot(53, 52, 2.4, T)
].join('');

export const ICONOS = { scanner: scanner(), 'wsi-pyramid': pyramid(), 'qc-tiling': tiling(), 'encoder-shift': encoder(), 'mil-attention': bag(), 'xai-threshold': heat(), taller: taller(), apoyo: apoyo(), ayuda: ayudaIco() };

let n = 0;
/** SVG de un icono. Sin `titulo` es decorativo (aria-hidden); con `titulo` lleva role="img" y <title>. */
export function icono(nombre, { titulo = '', size = 64, cls = '' } = {}) {
  if (!ICONOS[nombre]) throw new Error(`icono desconocido: ${nombre}`);
  const acc = titulo ? `role="img" aria-labelledby="ico-t${++n}"` : 'aria-hidden="true" focusable="false"';
  const tit = titulo ? `<title id="ico-t${n}">${titulo.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>` : '';
  return `<svg class="ico ${cls}" data-ico="${nombre}" viewBox="0 0 64 64" width="${size}" height="${size}" ${acc}>${tit}${ICONOS[nombre]}</svg>`;
}
