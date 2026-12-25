/* M1 · la muestra sobre el portaobjetos, a escala: silueta de un corte (H&E, IHC) o de un extendido (Pap) hecha con el tejido sintético del curso.
 *
 * Hay una sola correspondencia entre milímetros y textura, para que lo que queda dentro del recuadro sea lo que después se escanea: la textura base (2:1) ocupa
 * `tejidoDe(modalidad)` sobre el vidrio, centrada en CENTRO_MM, y el área que escribe la persona es un recuadro centrado en el mismo punto. La silueta es la única fuente de los
 * dos dibujos (el vidrio y la imagen que genera el escaneo).
 * Los dos tamaños son elecciones del dibujo, no cifras de referencia, y dependen de la preparación:
 *  - corte (H&E, IHC), 20 x 10 mm: cabe en un casete histológico estándar, que por dentro mide unos 30 x 26 mm
 *    (Ted Pella, https://tedpella.com/embedding_html/Cellpath_Tissue_Processing_Cassettes.aspx). El área por defecto, 15 x 15 mm, es más alta que el corte;
 *  - extendido (Pap), 40 x 20 mm: no pasa por un casete, se extiende sobre las dos mitades del portaobjetos
 *    (Wisconsin State Laboratory of Hygiene, https://www.slh.wisc.edu/clinical/cytology/analytical-services/conventional-pap-smear/).
 * Lo que está a escala es el vidrio, la silueta y el recuadro. Las células no: a esa escala un núcleo real no se vería, y el pie de la figura lo dice. */
import { evaluateBiologicalSignals } from '../../engine/bio.js';
import { clamp, smoothstep, vnoise, makeCanvas } from '../../engine/util.js';

export const VIDRIO_MM = { w: 75, h: 25 }, CORTE_MM = { w: 20, h: 10 }, EXTENDIDO_MM = { w: 40, h: 20 }, CENTRO_MM = { x: 43.5, y: 12.5 };
/** Área mayor que se dibuja; los cálculos usan siempre el valor escrito */
export const AREA_MAX = { w: 48, h: 22 };
const ETIQUETA_MM = { x: 1, y: 1.5, w: 11, h: 22 }, PIE_MM = 3.25, FONDO = '#F8F8FB', VIDRIO = '#EEF2F6';
/** Tamaño del lienzo del vidrio: 16 px por mm (se ve a 8) más una franja para las medidas */
export const LIENZO = { w: VIDRIO_MM.w * 16, h: (VIDRIO_MM.h + PIE_MM) * 16 };

export const esCorte = modalidad => modalidad !== 'pap';
/** Tamaño de lo que hay sobre el vidrio, en mm */
export const tejidoDe = modalidad => (esCorte(modalidad) ? CORTE_MM : EXTENDIDO_MM);
export const areaDibujada = a => (a.w > 0 && a.h > 0 ? { w: Math.min(a.w, AREA_MAX.w), h: Math.min(a.h, AREA_MAX.h) } : null);
/** Recuadro del área sobre el vidrio, en mm */
export const recuadro = a => ({ x: CENTRO_MM.x - a.w / 2, y: CENTRO_MM.y - a.h / 2, w: a.w, h: a.h });

let cache = { clave: '', cv: null };
export const resetMuestra = () => { cache = { clave: '', cv: null }; };
/** Textura base con el fondo transparente. En el corte, el borde sale de la cobertura de tejido (la señal que usa el resto del curso) con un contorno neto e irregular;
 * en el extendido, cada célula queda suelta. */
export function silueta(fuente, modalidad) {
  if (cache.clave === modalidad) return cache.cv;
  const W = fuente.width, H = fuente.height, cv = makeCanvas(W, H), g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(fuente, 0, 0); const im = g.getImageData(0, 0, W, H), d = im.data;
  if (esCorte(modalidad)) {
    // la cobertura cambia despacio: se calcula cada 4 px y se interpola; la irregularidad del borde, píxel a píxel y solo donde hace falta
    const P = 4, gw = W / P + 1, gh = H / P + 1, c = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) c[j * gw + i] = evaluateBiologicalSignals(i * P / W, j * P / H, modalidad).tissueCoverage;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = x / P | 0, j = y / P | 0, fx = x / P - i, fy = y / P - j, k = j * gw + i;
      const s = (c[k] * (1 - fx) + c[k + 1] * fx) * (1 - fy) + (c[k + gw] * (1 - fx) + c[k + gw + 1] * fx) * fy;
      let a = s > 0.8 ? 1 : 0;
      if (s > 0.1 && s <= 0.8) { const u = x / W, v = y / H, n = vnoise(u * 90, v * 45, 77) - 0.5 + 0.7 * (vnoise(u * 30, v * 15, 78) - 0.5); a = smoothstep(0.40, 0.52, s + n * 0.34); }
      d[(y * W + x) * 4 + 3] = Math.round(255 * clamp(a));
    }
  } else for (let o = 0; o < d.length; o += 4) d[o + 3] = Math.round(255 * smoothstep(4, 40, 243 - Math.min(d[o], d[o + 1], d[o + 2])));
  g.putImageData(im, 0, 0); cache = { clave: modalidad, cv }; return cv;
}

/** Lo que hay dentro del recuadro, con la resolución de la textura: es la imagen que genera el escaneo */
export function imagenDelArea({ area, fuente, modalidad }) {
  const s = silueta(fuente, modalidad), k = s.width / tejidoDe(modalidad).w, cv = makeCanvas(Math.max(8, Math.round(area.w * k)), Math.max(8, Math.round(area.h * k))), g = cv.getContext('2d');
  g.fillStyle = FONDO; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(s, Math.round((cv.width - s.width) / 2), Math.round((cv.height - s.height) / 2)); return cv;
}

export function dibujarMuestra(cv, { area, fuente, modalidad, etiqueta, medida, regla }) {
  const q = tejidoDe(modalidad), tejido = { x: CENTRO_MM.x - q.w / 2, y: CENTRO_MM.y - q.h / 2, ...q };
  const e = cv.width / VIDRIO_MM.w, g = cv.getContext('2d'), mm = r => [r.x * e, r.y * e, r.w * e, r.h * e]; g.clearRect(0, 0, cv.width, cv.height);
  g.fillStyle = VIDRIO; g.fillRect(...mm({ x: 0, y: 0, ...VIDRIO_MM })); g.strokeStyle = '#94A3B8'; g.lineWidth = e / 8; g.strokeRect(e / 16, e / 16, VIDRIO_MM.w * e - e / 8, VIDRIO_MM.h * e - e / 8);
  g.font = `${1.6 * e}px sans-serif`; g.textAlign = 'left';
  g.fillStyle = '#E2E8F0'; g.fillRect(...mm(ETIQUETA_MM)); g.fillStyle = '#475569'; g.fillText(etiqueta, 1.8 * e, 4.3 * e);
  g.imageSmoothingQuality = 'high'; g.drawImage(silueta(fuente, modalidad), ...mm(tejido));
  // regla de 10 mm y medida del área, en su propia franja bajo el vidrio
  const yp = VIDRIO_MM.h + 2.35; g.strokeStyle = '#334155'; g.lineWidth = e / 5; g.beginPath(); g.moveTo(1 * e, (yp - 0.6) * e); g.lineTo(11 * e, (yp - 0.6) * e); g.moveTo(1 * e, (yp - 1.2) * e); g.lineTo(1 * e, yp * e); g.moveTo(11 * e, (yp - 1.2) * e); g.lineTo(11 * e, yp * e); g.stroke();
  g.fillStyle = '#334155'; g.fillText(regla, 11.9 * e, yp * e);
  if (!area) return;
  // halo claro bajo la línea punteada: se distingue también sobre las zonas oscuras
  const r = mm(recuadro(area)); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = e * 0.42; g.strokeRect(...r);
  g.strokeStyle = '#4C3A7A'; g.lineWidth = e / 4.5; g.setLineDash([e * 0.6, e * 0.4]); g.strokeRect(...r); g.setLineDash([]);
  g.textAlign = 'center'; g.fillText(medida, CENTRO_MM.x * e, yp * e); g.textAlign = 'left';
}
