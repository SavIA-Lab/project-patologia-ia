/* M1 · "Cómo escanea": un paso, una figura, y la imagen que se va generando.
 * Seis pasos (la serpentina y la captura de campos con solapamiento van juntas porque son un mismo movimiento de la platina):
 * objetivo y apertura, cámara e iluminación, mapa de enfoque, captura en serpentina, costura y calibración de color.
 * El control de progreso (0 a 1) recorre los pasos; cada uno ocupa un tramo de ese intervalo (UMBRAL).
 * Las figuras son SVG planos en la paleta del proyecto. Todo es ilustrativo: las proporciones no son las de un equipo.
 * La imagen generada usa la textura sintética de la modalidad: los campos capturados se ven con viñeteo y diferencias de brillo (costuras),
 * la costura los une y el color del perfil se aplica al final. Procedencia: procesamiento real de imagen sobre una imagen sintética. */
import { t, fmt } from '../../i18n/index.js';
import { aplicarColor, mulberry32 } from './sim.js';

export const PASOS = ['obj', 'cam', 'focus', 'capture', 'stitch', 'color'];
/** Inicio de cada paso en el intervalo de progreso (el último valor cierra el intervalo) */
export const UMBRAL = [0, 0.08, 0.16, 0.30, 0.80, 0.92, 1];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const H = '#4C3A7A', E = '#C95B82', T = '#0F766E', A = '#D97706', C = '#BE123C', Ht = '#EDE9F6', Et = '#FBE7EE', Tt = '#D5EFEC', Gs = '#94A3B8', Gl = '#E2E8F0', Gt = '#475569';

/** Paso activo y avance dentro de él (0 a 1) para un progreso dado */
export function pasoDe(p) {
  const q = clamp(p, 0, 1);
  for (let i = 0; i < PASOS.length; i++) if (q < UMBRAL[i + 1]) return { i, id: PASOS[i], local: (q - UMBRAL[i]) / (UMBRAL[i + 1] - UMBRAL[i]) };
  return { i: PASOS.length - 1, id: PASOS[PASOS.length - 1], local: 1 };
}
const orden = (i, nx) => { const r = Math.floor(i / nx), c = i % nx; return { r, c: r % 2 ? nx - 1 - c : c }; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tx = (x, y, s, o = '') => `<text x="${x}" y="${y}" font-size="9" fill="${Gt}" ${o}>${esc(s)}</text>`;

/* ------------------------------------------------------------------ figuras (viewBox 240 x 150) */
function figObj(l, cfg) {
  const half = cfg.objective >= 40 ? 40 : 24;
  return `<rect x="20" y="110" width="200" height="8" rx="2" fill="${Gl}" stroke="${Gs}"/>
    <ellipse cx="120" cy="108" rx="34" ry="5" fill="${E}" opacity=".6"/>
    <path d="M${120 - half} 108 L108 70 L132 70 L${120 + half} 108 Z" fill="${A}" opacity=".24"/>
    <path d="M94 12 h52 v40 l-14 18 h-24 l-14 -18 z" fill="${Ht}" stroke="${H}" stroke-width="2"/>
    <text x="120" y="39" text-anchor="middle" font-size="15" font-weight="700" fill="${H}">${cfg.objective}×</text>
    ${tx(120 + half + 6, 98, t('m1.fig.aperture'))}${tx(26, 134, t('m1.fig.slide'))}`;
}
function figCam(l, cfg) {
  const linea = cfg.modo === 'line';
  const sensor = linea
    ? `<rect x="102" y="22" width="36" height="3" fill="${T}"/>`
    : [0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(c => `<rect x="${99 + c * 8}" y="${15 + r * 7}" width="7" height="6" fill="${Tt}" stroke="${T}" stroke-width=".8"/>`).join('')).join('');
  return `<rect x="20" y="86" width="200" height="8" rx="2" fill="${Gl}" stroke="${Gs}"/>
    <ellipse cx="120" cy="84" rx="30" ry="4" fill="${E}" opacity=".6"/>
    <rect x="86" y="8" width="68" height="38" rx="5" fill="#fff" stroke="${H}" stroke-width="2"/>${sensor}
    <path d="M112 46 v14 M128 46 v14 M112 60 h16" stroke="${H}" stroke-width="2" fill="none"/>
    <path d="M120 60 V84" stroke="${A}" stroke-width="2" stroke-dasharray="3 3"/>
    <path d="M112 134 L100 98 L140 98 L128 134 Z" fill="${A}" opacity=".24"/>
    <circle cx="120" cy="140" r="8" fill="${A}"/>
    ${tx(160, 30, linea ? t('m1.fig.line') : `${cfg.frame.w} × ${cfg.frame.h} px`)}${tx(160, 44, t('m1.fig.sensor'))}${tx(132, 142, t('m1.fig.lamp'))}`;
}
function figFocus(l, cfg) {
  const y = x => 76 + 15 * Math.sin(x / 24) + 6 * Math.sin(x / 9);
  const n = Math.min(cfg.focusPoints, 14), k = n ? clamp(Math.ceil(l * n), 1, n) : 0;
  let d = ''; for (let x = 16; x <= 224; x += 4) d += `${x === 16 ? 'M' : 'L'}${x} ${y(x).toFixed(1)} `;
  const pts = Array.from({ length: n }, (_, i) => { const x = n === 1 ? 120 : 24 + (192 * i) / (n - 1); return { x, y: y(x) }; });
  const est = pts.slice(0, k).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  return `<path d="${d}" fill="none" stroke="${H}" stroke-width="2.2"/>
    ${est && k > 1 ? `<path d="${est}" fill="none" stroke="${T}" stroke-width="1.6" stroke-dasharray="4 3"/>` : ''}
    ${pts.slice(0, k).map(p => `<path d="M${p.x} 20 V${p.y - 4}" stroke="${Gs}" stroke-dasharray="2 3"/><circle cx="${p.x}" cy="${p.y}" r="3.6" fill="${T}" stroke="#fff"/>`).join('')}
    <rect x="12" y="112" width="216" height="14" fill="${Ht}" opacity=".0"/>
    <path d="M16 137 h12" stroke="${H}" stroke-width="2"/>${tx(32, 140, t('m1.fig.relief'))}
    <path d="M104 137 h12" stroke="${T}" stroke-width="2" stroke-dasharray="3 2"/>${tx(120, 140, t('m1.fig.est'))}
    ${tx(120, 12, t('m1.fig.focusN', { n: fmt.int(cfg.focusPoints) }) + (cfg.focusPoints > 14 ? ` (${t('m1.fig.focusDraw', { k: 14 })})` : ''), 'text-anchor="middle"')}`;
}
function figCapture(l, cfg) {
  const linea = cfg.modo === 'line', ov = cfg.overlap;
  const nx = linea ? Math.min(cfg.nx, 8) : Math.min(cfg.nx, 6), ny = linea ? 1 : Math.min(cfg.ny, 4);
  const X0 = 20, Y0 = 14, AW = 200, AH = 110;
  const fw = AW / (1 + (nx - 1) * (1 - ov)), fh = linea ? AH : AH / (1 + (ny - 1) * (1 - ov));
  const sx = fw * (1 - ov), sy = fh * (1 - ov), total = nx * ny, done = Math.floor(l * total), cur = Math.min(done, total - 1);
  let rects = '', path = '';
  for (let i = 0; i < total; i++) {
    const { r, c } = orden(i, nx), x = X0 + c * sx, y = Y0 + r * sy;
    rects += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" fill="${i < done ? T : 'none'}" fill-opacity=".22" stroke="${T}" stroke-opacity=".7" stroke-width="1"/>`;
    path += `${i ? 'L' : 'M'}${(x + fw / 2).toFixed(1)} ${(y + fh / 2).toFixed(1)} `;
  }
  const { r, c } = orden(cur, nx), cx = X0 + c * sx, cy = Y0 + r * sy;
  const band = nx > 1 ? `<rect x="${(X0 + sx).toFixed(1)}" y="${Y0}" width="${(fw - sx).toFixed(1)}" height="${fh.toFixed(1)}" fill="${A}" fill-opacity=".35"/>` : '';
  return `<rect x="${X0}" y="${Y0}" width="${AW}" height="${AH}" fill="${Et}" stroke="${Gs}" stroke-dasharray="4 3"/>${rects}${band}
    <path d="${path}" fill="none" stroke="${H}" stroke-width="1.6" stroke-opacity=".75"/>
    <rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" fill="none" stroke="${C}" stroke-width="2.4"/>
    <rect x="120" y="132" width="9" height="8" fill="${A}" fill-opacity=".5"/>${tx(133, 140, t('m1.fig.overlap', { pct: fmt.pct(ov, 0) }))}
    ${tx(X0, 140, linea ? t('m1.fig.strips') : t('m1.fig.fields'))}`;
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mezcla = (a, b, k) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`; };
function figStitch(l, cfg) {
  /* Arriba, dos campos vecinos con su zona de solapamiento. Abajo, el resultado de unirlos: al inicio la mitad derecha queda desnivelada y de otro brillo
   * (costura visible); a medida que avanza el paso se alinea, se iguala y la línea roja desaparece. */
  const ov = cfg.overlap, w = 192 / (2 - ov), x2 = 24 + w * (1 - ov), k = clamp(l, 0, 1), off = (1 - k) * 8;
  return `<rect x="24" y="14" width="${w.toFixed(1)}" height="48" rx="3" fill="${Et}" stroke="${T}" stroke-width="1.6"/>
    <rect x="${x2.toFixed(1)}" y="24" width="${w.toFixed(1)}" height="48" rx="3" fill="${Ht}" fill-opacity=".85" stroke="${H}" stroke-width="1.6"/>
    <rect x="${x2.toFixed(1)}" y="24" width="${(w * ov).toFixed(1)}" height="38" fill="${A}" fill-opacity=".4"/>
    <path d="M40 76 v14 m-5 -5 l5 5 l5 -5" fill="none" stroke="${Gs}" stroke-width="2"/>
    <rect x="24" y="98" width="96" height="30" fill="${Et}" stroke="${Gs}"/>
    <rect x="120" y="${(98 + off).toFixed(1)}" width="96" height="30" fill="${mezcla(Ht, Et, k)}" stroke="${Gs}"/>
    <path d="M120 ${(96 + off * 0).toFixed(1)} V${(130 + off).toFixed(1)}" stroke="${C}" stroke-width="2.4" stroke-dasharray="3 2" opacity="${(1 - k).toFixed(2)}"/>
    ${tx(134, 80, t('m1.fig.overlap', { pct: fmt.pct(ov, 0) }))}${tx(24, 144, t('m1.fig.stitchSeam'))}
    <text x="216" y="93" font-size="10" font-weight="700" text-anchor="end" fill="${k >= 1 ? T : C}">${esc(t('m1.fig.stitchPct', { pct: fmt.pct(k, 0) }))}</text>`;
}
const REF = [[201, 91, 130], [76, 58, 122], [236, 190, 206], [170, 140, 210], [240, 240, 244], [15, 118, 110]];
function figColor(l, cfg) {
  const arr = new Uint8ClampedArray(REF.flatMap(c => [...c, 255])); aplicarColor(arr, cfg.color);
  const sw = (i, y, rgb) => `<rect x="${22 + i * 33}" y="${y}" width="28" height="28" rx="4" fill="rgb(${rgb.map(Math.round)})" stroke="${Gs}"/>`;
  return REF.map((c, i) => sw(i, 22, c)).join('') + REF.map((c, i) => sw(i, 82, [arr[i * 4], arr[i * 4 + 1], arr[i * 4 + 2]])).join('')
    + `${tx(22, 16, t('m1.fig.ref'))}${tx(22, 76, t('m1.fig.cal'))}
    <path d="M214 54 v18 m-5 -5 l5 5 l5 -5" fill="none" stroke="${Gs}" stroke-width="2"/>
    ${tx(22, 128, t('m1.fig.colorVals', { sat: fmt.num(cfg.color.sat, 2), gamma: fmt.num(cfg.color.gamma, 2) }))}`;
}
const FIGURAS = { obj: figObj, cam: figCam, focus: figFocus, capture: figCapture, stitch: figStitch, color: figColor };

/** SVG de la figura del paso `id` con su avance local (0 a 1) y la configuración vigente */
export const figuraSVG = (id, local, cfg) => `<svg viewBox="0 0 240 150" class="m1-svg" data-fit role="img" aria-label="${esc(t(`m1.step.${id}.t`))}" xmlns="http://www.w3.org/2000/svg">${FIGURAS[id](local, cfg)}</svg>`;

/* ------------------------------------------------------------------ imagen que se va generando */
const lienzos = new Map();
function lienzo(clave, w, h) {
  let e = lienzos.get(clave); if (!e || e.width !== w || e.height !== h) { e = document.createElement('canvas'); e.width = w; e.height = h; lienzos.set(clave, e); }
  return e;
}
export const resetGenerada = () => lienzos.clear();
let vig = null;
function vigneta(w, h) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d'), r = Math.hypot(c.width, c.height) / 2;
  const gr = g.createRadialGradient(c.width / 2, c.height / 2, r * 0.25, c.width / 2, c.height / 2, r);
  gr.addColorStop(0, 'rgba(15,23,42,0)'); gr.addColorStop(1, 'rgba(15,23,42,.38)'); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Dibuja la imagen generada en `cv`. cfg: { progress, nx, ny, modo, overlap, color, aspecto, fuente (canvas de la textura), clave } */
export function dibujarGenerada(cv, cfg) {
  const W = 360, Hh = Math.round(clamp(W / clamp(cfg.aspecto, 0.4, 2.6), 90, 360));
  if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, Hh);
  const src = cfg.fuente, ar = W / Hh, sw = Math.min(src.width, src.height * ar), sh = sw / ar;
  const crudo = lienzo('crudo|' + cfg.clave + '|' + W + 'x' + Hh, W, Hh);
  if (!crudo.dataset.listo) { crudo.getContext('2d').drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, W, Hh); crudo.dataset.listo = '1'; }
  const final = lienzo('final|' + cfg.clave + '|' + W + 'x' + Hh + '|' + JSON.stringify(cfg.color), W, Hh);
  if (!final.dataset.listo) { const fg = final.getContext('2d'); fg.drawImage(crudo, 0, 0); const im = fg.getImageData(0, 0, W, Hh); aplicarColor(im.data, cfg.color); fg.putImageData(im, 0, 0); final.dataset.listo = '1'; }
  g.fillStyle = '#EEF2F6'; g.fillRect(0, 0, W, Hh);
  const p = cfg.progress, cp = clamp((p - UMBRAL[3]) / (UMBRAL[4] - UMBRAL[3]), 0, 1), sp = clamp((p - UMBRAL[4]) / (UMBRAL[5] - UMBRAL[4]), 0, 1), cc = clamp((p - UMBRAL[5]) / (UMBRAL[6] - UMBRAL[5]), 0, 1);
  const linea = cfg.modo === 'line', dnx = linea ? Math.min(cfg.nx, 18) : Math.min(cfg.nx, 12), dny = linea ? 1 : Math.min(cfg.ny, 8), total = dnx * dny;
  const ov = cfg.overlap, tw = W / (1 + (dnx - 1) * (1 - ov)), th = linea ? Hh : Hh / (1 + (dny - 1) * (1 - ov)), sx = tw * (1 - ov), sy = th * (1 - ov);
  const hecho = Math.floor(cp * total);
  if (hecho > 0) {
    /* Capa con costuras: cada campo con viñeteo, un desnivel de brillo propio y su borde. Capa corregida: los mismos campos unidos sin esos defectos.
     * Durante la costura (sp de 0 a 1) la capa corregida avanza de izquierda a derecha, así se ve qué se corrige y qué falta. */
    const cap = lienzo('capa|' + W + 'x' + Hh, W, Hh), cg = cap.getContext('2d'); cg.globalCompositeOperation = 'source-over'; cg.clearRect(0, 0, W, Hh);
    if (!vig || vig.width !== Math.round(tw) || vig.height !== Math.round(th)) vig = vigneta(tw, th);
    const rng = mulberry32(7), pos = [];
    for (let i = 0; i < hecho; i++) {
      const { r, c } = orden(i, dnx), x = Math.min(W - tw, c * sx), y = Math.min(Hh - th, r * sy), d = (rng() - 0.5) * 0.3;
      pos.push([x, y]);
      cg.drawImage(crudo, x, y, tw, th, x, y, tw, th);
      cg.drawImage(vig, x, y, tw, th);
      cg.fillStyle = d > 0 ? `rgba(255,255,255,${d})` : `rgba(15,23,42,${-d})`; cg.fillRect(x, y, tw, th);
      cg.strokeStyle = 'rgba(190,18,60,.55)'; cg.lineWidth = 1; cg.strokeRect(x + 0.5, y + 0.5, tw - 1, th - 1);
    }
    if (sp > 0) {
      cg.save(); cg.beginPath(); cg.rect(0, 0, W * sp, Hh); cg.clip();
      for (const [x, y] of pos) cg.drawImage(crudo, x, y, tw, th, x, y, tw, th);
      cg.restore();
    }
    cg.globalCompositeOperation = 'source-atop'; cg.fillStyle = 'rgba(148,163,184,.26)'; cg.globalAlpha = 1 - cc; cg.fillRect(0, 0, W, Hh); cg.globalAlpha = 1;
    g.drawImage(cap, 0, 0);
    if (cc > 0) { g.globalAlpha = cc; g.drawImage(final, 0, 0); g.globalAlpha = 1; }
    if (sp > 0 && sp < 1) { const bx = Math.round(W * sp) + 0.5; g.strokeStyle = T; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx, Hh); g.stroke(); }
    // serpentina recorrida
    g.strokeStyle = T; g.lineWidth = 1.6; g.globalAlpha = 0.85 * (1 - sp); g.beginPath();
    for (let i = 0; i <= Math.min(hecho, total - 1); i++) { const { r, c } = orden(i, dnx), x = Math.min(W - tw, c * sx) + tw / 2, y = Math.min(Hh - th, r * sy) + th / 2; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke(); g.globalAlpha = 1;
  }
  if (hecho < total && p >= UMBRAL[3] && p < UMBRAL[4]) {
    const { r, c } = orden(hecho, dnx), x = Math.min(W - tw, c * sx), y = Math.min(Hh - th, r * sy);
    g.strokeStyle = C; g.lineWidth = 2.5; g.strokeRect(x + 1, y + 1, tw - 2, th - 2);
  }
  if (hecho === 0) { g.strokeStyle = Gs; g.setLineDash([5, 4]); g.lineWidth = 1; g.strokeRect(0.5, 0.5, W - 1, Hh - 1); g.setLineDash([]); }
  return { cp, sp, cc, hecho };
}
