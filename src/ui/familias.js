/* Dibujos de las cuatro familias genéricas de escáner (SVG propio, sin marcas ni imágenes externas).
 * Izquierda: el tipo de equipo, dibujado de forma esquemática. Derecha: dos campos vecinos con la proporción del campo y el solapamiento
 * de la familia (salen de los valores por defecto del motor, no de un dibujo a ojo). Paleta del proyecto, dos o tres colores por dibujo, sin degradados. */
import { PALETA } from './iconos.js';

const H = PALETA.hema, E = PALETA.eosina, T = PALETA.verde, A = PALETA.ambar;
const Ht = '#E4DFF0', Et = '#F6D5E0', Tt = '#CFEAE6', At = '#FBE3BD', LINEA = '#CBD5E1';

const rect = (x, y, w, h, fill, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${fill}"${o}/>`;
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const linea = (d, c = H, w = 1.4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Lámina de vidrio con una mancha de tejido */
const lamina = (x, y, w, h = 6) => `${rect(x, y, w, h, '#fff', ` stroke="${H}" stroke-width="1"`)}<ellipse cx="${x + w * 0.38}" cy="${y + h / 2}" rx="${w * 0.2}" ry="${h * 0.28}" fill="${E}"/>`;
const suelo = x2 => linea(`M2 92H${x2}`, LINEA, 1.2);

/* Alto volumen: un cargador con muchas láminas apiladas y una unidad de lectura cerrada */
const altoVolumen = () => [
  suelo(118),
  rect(4, 10, 34, 80, Ht, ` stroke="${H}" stroke-width="1.4" rx="3"`),
  ...Array.from({ length: 8 }, (_, i) => lamina(8, 15 + i * 9.4, 26, 5.4)),
  rect(38, 50, 10, 4, A, ' rx="1"'),
  rect(46, 30, 70, 60, H, ' rx="5"'),
  rect(51, 35, 60, 8, Ht, ' rx="2"'),
  rect(51, 50, 44, 24, '#fff', ' rx="2"'),
  lamina(55, 59, 30, 6),
  `<path d="M64 50h12l4 9H60z" fill="${A}" fill-opacity=".4"/>`,
  rect(99, 52, 12, 5, Tt, ' rx="1"'), dot(105, 66, 2.4, A), dot(99, 66, 2.4, T),
  rect(51, 79, 60, 5, Ht, ' rx="1.5"')
].join('');

/* Sobremesa: caja baja con la bandeja abierta y una sola lámina */
const sobremesa = () => [
  suelo(118),
  rect(14, 52, 92, 38, H, ' rx="5"'),
  rect(20, 57, 36, 4, Ht, ' rx="1.5"'),
  dot(98, 60, 2.6, A), dot(90, 60, 2.6, T),
  rect(52, 72, 60, 11, Ht, ` stroke="${H}" stroke-width="1.2" rx="2"`),
  lamina(60, 74.5, 30, 6),
  rect(24, 36, 40, 18, Ht, ` stroke="${H}" stroke-width="1.4" rx="4"`),
  `<path d="M36 54h16l5 10H31z" fill="${A}" fill-opacity=".4"/>`,
  rect(28, 40, 12, 4, H, ' rx="1.5"')
].join('');

/* Bajo costo: una cámara sencilla sobre una columna y una platina básica, sin carcasa */
const bajoCosto = () => [
  suelo(118),
  rect(18, 84, 72, 6, Ht, ` stroke="${H}" stroke-width="1.2" rx="2"`),
  rect(26, 72, 42, 12, '#fff', ` stroke="${H}" stroke-width="1.2" rx="2"`),
  lamina(32, 76, 30, 6),
  rect(86, 18, 6, 66, H, ' rx="2"'),
  linea('M92 26h-34', H, 5),
  rect(40, 22, 28, 22, H, ' rx="4"'),
  rect(46, 44, 16, 8, Ht, ` stroke="${H}" stroke-width="1.2" rx="2"`),
  dot(54, 33, 6, Ht), dot(54, 33, 2.6, A),
  `<path d="M49 52h10l3 20H46z" fill="${A}" fill-opacity=".35"/>`,
  dot(62, 26, 1.6, T)
].join('');

/* Microscopio motorizado: un microscopio común con platina motorizada y cámara arriba */
const motorizado = () => [
  suelo(118),
  rect(24, 82, 70, 8, H, ' rx="3"'),
  rect(78, 22, 10, 62, H, ' rx="3"'),
  linea('M83 26Q60 12 50 28', H, 7),
  rect(42, 26, 16, 22, Ht, ` stroke="${H}" stroke-width="1.4" rx="3"`),
  rect(46, 48, 8, 10, H, ' rx="1.5"'),
  rect(40, 3, 20, 12, Tt, ` stroke="${T}" stroke-width="1.4" rx="2.5"`), dot(50, 9, 3, T),
  rect(48, 15, 4, 11, H, ' rx="1"'),
  rect(30, 64, 46, 7, Ht, ` stroke="${H}" stroke-width="1.2" rx="1.5"`),
  lamina(38, 58, 28, 5.5),
  rect(30, 72, 46, 10, Tt, ` stroke="${T}" stroke-width="1.2" rx="1.5"`),
  rect(18, 66, 8, 7, A, ' rx="1.5"'), rect(76, 66, 8, 7, A, ' rx="1.5"'),
  `<path d="M50 58v6" stroke="${A}" stroke-width="2.2" stroke-linecap="round"/>`
].join('');

const EQUIPO = { 'high-volume': altoVolumen, benchtop: sobremesa, 'low-cost': bajoCosto, motorized: motorizado };

/** Dos campos vecinos con la proporción del campo `frame` y la fracción de solapamiento `overlap` (zona ámbar) */
function campos(frame, overlap, x0 = 128, ancho = 108) {
  const fw = Math.min(62, ancho / (2 - overlap)), fh = fw * frame.h / frame.w, dy = 7, alto = fh + dy;
  const y0 = (96 - alto) / 2 + 2, x2 = x0 + fw * (1 - overlap), ov = fw * overlap;
  return [
    rect(x0, y0, fw, fh, Et, ` stroke="${E}" stroke-width="1.4" rx="1"`),
    rect(x2, y0 + dy, fw, fh, Ht, ` stroke="${H}" stroke-width="1.4" rx="1"`),
    rect(x2, y0 + dy, ov, fh - dy, At, ` stroke="${A}" stroke-width="1.2" stroke-dasharray="2.5 1.8" rx="0"`)
  ].join('');
}

/** SVG de una familia: el equipo y sus dos campos con solapamiento. `aria` es la descripción accesible. */
export function familiaSVG(familia, frame, overlap, { aria = '', cls = '' } = {}) {
  const eq = EQUIPO[familia]; if (!eq) throw new Error(`familia desconocida: ${familia}`);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  return `<svg class="fam-svg ${cls}" data-fam="${familia}" viewBox="0 0 240 96" role="img" aria-label="${esc(aria)}">${eq()}${campos(frame, overlap)}</svg>`;
}
