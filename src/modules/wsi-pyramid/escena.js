/* M2 · escena 3D de la pirámide: la lámina como niveles apilados, con la región de lectura que los atraviesa.
 *
 * Orden de OpenSlide: el nivel 0 (mayor resolución) es la base; el índice crece hacia arriba y la resolución baja.
 * Qué es exacto y qué no: las cifras de los rótulos vienen del motor (patch-math.js), que calcula work.js; el dibujo es ilustrativo. A escala, un nivel con
 * downsample 32 mediría 1/32 del lado y no se vería, así que el lado dibujado es 1 / downsample^0,32. Todos los niveles tienen la misma densidad de píxeles
 * en pantalla: uno más pequeño tiene menos píxeles, no una imagen peor. La región ocupa en cada nivel
 * la misma fracción que en la lámina: su huella en el nivel 0 crece lo que dicen las cifras (16 veces por lado de leer 512 px en el nivel 0 a leerlos en uno con
 * downsample 16). Si casi no se ve, una flecha oscura con rótulo la señala; el marco no se agranda.
 *
 * El lienzo es el del único renderizador de la aplicación, prestado mientras M2 está abierto (engine/scene.js). La escena, la cámara, las geometrías y las
 * texturas son de este módulo: se crean al montar y se liberan al salir. Se dibuja bajo demanda, cuando cambian el estado, la cámara o el tamaño.
 * Los rótulos son HTML sobre el lienzo (texto nítido, legible por un lector de pantalla y sin texturas que liberar), unidos a su nivel por una línea. */
import { THREE, OrbitControls, renderer, prestarLienzo, devolverLienzo, disposeObjectTree } from '../../engine/scene.js';
import { baseCanvas } from '../../engine/textures.js';
import { makeCanvas, clamp } from '../../engine/util.js';

export const TEX_MAX = 512, ALTO_ROTULOS = 220, ANCHO_ROTULOS = 440;
const LADO = 8, EXP = 0.32, COL_W = 176, FOV = 30;
/** Lado (en unidades de la escena; el nivel 0 mide 8) por debajo del cual la región lleva flecha */
const LADO_FLECHA = 0.24;
const HEMA = 0x4C3A7A, TEAL = 0x0F766E, CRIMSON = 0xBE123C, GRIS = 0x94A3B8;
/** Vistas fijas: azimut y elevación en grados */
export const VISTAS = { oblicua: [-34, 33], frontal: [0, 13], cenital: [0, 86] };
export const escalaNivel = ds => Math.pow(ds, -EXP);
const quieto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const dirDe = ([az, el]) => { const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el); return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };

export function crearEscena({ alElegir, alMover }) {
  let host = null, capa = null, escena = null, camara = null, orbita = null, obs = null, grupoN = null, grupoR = null;
  let modelo = null, geo = null, firma = '', pendiente = 0, tween = null, vista = 'oblicua', cuadros = 0, llamadas = 0, tam = [0, 0], conRotulos = true, alRotulos = null, flechas = [];
  const dir = dirDe(VISTAS.oblicua), centro = new THREE.Vector3(), rayo = new THREE.Raycaster();

  /* ------------------------------------------------------------ geometría del dibujo */
  /** Alto de la pila: con poco alto de lienzo los niveles se acercan, para que la pirámide se dibuje más grande (pasos de 0,3 para no rehacerla a cada píxel) */
  const alturaTotal = () => Math.round((2.7 + 2.7 * clamp((tam[1] - 200) / 240)) / 0.3) * 0.3;
  function medidas(m) {
    const r = m.h0 / m.w0, W = r <= 1 ? LADO : Math.max(0.8, LADO / r), H = r <= 1 ? Math.max(0.8, LADO * r) : LADO, n = m.niveles.length, paso = n > 1 ? Math.min(1.9, alturaTotal() / (n - 1)) : 0;
    return { W, H, alto: paso * (n - 1), niv: m.niveles.map((x, k) => { const s = escalaNivel(x.ds); return { y: k * paso, w: W * s, h: H * s, s }; }) };
  }
  const material = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthTest: false, ...o });
  /** Marco plano de grosor `t` sobre el plano horizontal */
  function marco(w, h, t, color, orden) {
    const s = new THREE.Shape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(p => new THREE.Vector2(...p))), a = w / 2 - Math.min(t, w * 0.4), b = h / 2 - Math.min(t, h * 0.4);
    s.holes.push(new THREE.Path([[-a, -b], [-a, b], [a, b], [a, -b]].map(p => new THREE.Vector2(...p))));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), material(color)); m.rotation.x = -Math.PI / 2; m.renderOrder = orden; return m;
  }
  const lineas = (pts, color, opacity, orden) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false })); l.renderOrder = orden; return l; };
  function textura(s) {
    const r = geo.H / geo.W, a = TEX_MAX * s, w = Math.max(8, Math.round(r <= 1 ? a : a / r)), h = Math.max(8, Math.round(r <= 1 ? a * r : a)), cv = makeCanvas(w, h), g = cv.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(baseCanvas, 0, 0, w, h);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter; tx.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); return tx;
  }
  const quitar = g => { if (g) disposeObjectTree(g); };

  function construirNiveles() {
    quitar(grupoN); grupoN = new THREE.Group(); escena.add(grupoN);
    const cantos = [];
    geo.niv.forEach((n, k) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(n.w, n.h), new THREE.MeshBasicMaterial({ map: textura(n.s), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      p.rotation.x = -Math.PI / 2; p.position.y = n.y; p.renderOrder = 1; p.userData.nivel = k; grupoN.add(p);
      const c = lineas([], k === 0 ? TEAL : HEMA, 0.9, 2); c.material.depthTest = true; const e = esquinas(k, 0, 0, 1, 1);
      c.geometry.setFromPoints(e.flatMap((q, i) => [q, e[(i + 1) % 4]])); grupoN.add(c);
      if (k) { const b = esquinas(k - 1, 0, 0, 1, 1); e.forEach((q, i) => cantos.push(b[i], q)); }
    });
    if (cantos.length) { const c = lineas(cantos, GRIS, 0.75, 2); c.material.depthTest = true; grupoN.add(c); }
  }
  /** Esquinas (en la escena) de un rectángulo dado en fracciones de la lámina, sobre el nivel k */
  function esquinas(k, u0, v0, u1, v1) { const n = geo.niv[k]; return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => new THREE.Vector3((u - 0.5) * n.w, n.y, (v - 0.5) * n.h)); }
  function ponerMarco(k, q, t, color, orden, relleno) {
    const n = geo.niv[k], w = (q.u1 - q.u0) * n.w, h = (q.v1 - q.v0) * n.h, x = ((q.u0 + q.u1) / 2 - 0.5) * n.w, z = ((q.v0 + q.v1) / 2 - 0.5) * n.h;
    // una región de pocos píxeles se rellena del todo: mismo tamaño, pero se distingue del tejido
    if (relleno) { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material(color, { opacity: Math.min(w, h) < t * 2 ? 1 : relleno })); f.rotation.x = -Math.PI / 2; f.position.set(x, n.y, z); f.renderOrder = orden - 1; grupoR.add(f); }
    const m = marco(w, h, t, color, orden); m.position.set(x, n.y, z); grupoR.add(m);
  }
  function construirRegion() {
    quitar(grupoR); grupoR = new THREE.Group(); escena.add(grupoR);
    const m = modelo, r = m.region, sel = r.nivel, u = r.x / m.w0, v = r.y / m.h0, du = r.extX / m.w0, dv = r.extY / m.h0;
    const q = { u0: u, v0: v, u1: u + du, v1: v + dv }, aristas = [];
    for (let k = 1; k <= sel; k++) { const a = esquinas(k - 1, q.u0, q.v0, q.u1, q.v1), b = esquinas(k, q.u0, q.v0, q.u1, q.v1); a.forEach((p, i) => aristas.push(p, b[i])); }
    if (aristas.length) grupoR.add(lineas(aristas, CRIMSON, 0.85, 10));
    for (let k = 1; k < sel; k++) ponerMarco(k, q, 0.03, CRIMSON, 11);
    if (sel > 0) ponerMarco(0, q, 0.07, CRIMSON, 12);
    ponerMarco(sel, q, 0.07, CRIMSON, 13, 0.3);
    if (m.fijado) ponerMarco(0, { u0: m.fijado.u, v0: m.fijado.v, u1: m.fijado.u + m.fijado.du, v1: m.fijado.v + m.fijado.dv }, 0.08, TEAL, 14, 0.25);
    // flechas: la huella en el nivel 0 y, si se lee en otro nivel, la región en él; solo las que quedan muy pequeñas
    const mini = k => Math.max(du * geo.niv[k].w, dv * geo.niv[k].h) < LADO_FLECHA;
    flechas = [0, ...(sel ? [sel] : [])].filter(mini).map(k => ({ k, q, texto: k ? m.textos.region : m.textos.huella, lado: k ? -1 : 1 }));
    return flechas.length > 0;
  }

  /* ------------------------------------------------------------ cámara */
  const colW = () => (conRotulos ? COL_W : 0);
  /** Con poco alto y ancho de sobra, los botones de vista van en columna a la izquierda y no encima de la pirámide */
  const baja = () => tam[1] < 300 && tam[0] >= 560;
  /** Píxeles que se dejan sin pirámide: bordes, botones de vista y pie de la escena */
  const libre = () => (baja() ? { izq: 132, der: 10, arriba: 8, abajo: 12 } : { izq: 14, der: 14, arriba: 40, abajo: 26 });
  /** Distancia para que la pirámide llene la parte libre del lienzo (sin la columna de rótulos) mirando desde `d`, y cuánto hay que correrla para centrarla */
  function encuadre(d) {
    const [w, h] = tam, LIBRE = libre(), aw = Math.max(60, w - colW() - LIBRE.izq - LIBRE.der), ah = Math.max(60, h - LIBRE.arriba - LIBRE.abajo), foco = h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const f = d.clone().negate(), x = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), y = new THREE.Vector3().crossVectors(x, f);
    const pts = geo.niv.flatMap((_, k) => (k && k < geo.niv.length - 1 ? [] : esquinas(k, 0, 0, 1, 1).map(e => { const p = e.sub(centro); return [p.dot(x), p.dot(y), p.dot(f)]; })));
    let D = 24, b = null;
    for (let i = 0; i < 7; i++) {
      b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
      for (const [px, py, pz] of pts) { const z = Math.max(0.5, D + pz), sx = px * foco / z, sy = -py * foco / z; b.x0 = Math.min(b.x0, sx); b.x1 = Math.max(b.x1, sx); b.y0 = Math.min(b.y0, sy); b.y1 = Math.max(b.y1, sy); }
      if (i < 6) D = Math.max(3, D * Math.max((b.x1 - b.x0) / aw, (b.y1 - b.y0) / ah));
    }
    // desplazamiento, en píxeles, que centra el dibujo en la zona libre
    return { D, dx: (b.x0 + b.x1) / 2 + w / 2 - (LIBRE.izq + aw / 2), dy: (b.y0 + b.y1) / 2 + h / 2 - (LIBRE.arriba + ah / 2) };
  }
  function colocar() {
    const [w, h] = tam; camara.aspect = w / h; centro.set(0, geo.alto / 2, 0); const { D, dx, dy } = encuadre(dir);
    camara.setViewOffset(w, h, dx, dy, w, h);
    orbita.target.copy(centro); camara.position.copy(centro).addScaledVector(dir, D); camara.lookAt(centro); camara.updateProjectionMatrix(); camara.updateMatrixWorld();
  }
  function irAVista(id) {
    if (!VISTAS[id] || !escena) return;
    vista = id; const fin = dirDe(VISTAS[id]);
    if (quieto() || !geo) { dir.copy(fin); tween = null; } else tween = { de: dir.clone(), a: fin, t0: performance.now() };
    marcarVista(); pedir();
  }
  function marcarVista() { if (host) host.querySelectorAll('[data-v][data-action="m2-vista"]').forEach(b => { const on = b.dataset.v === vista; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }

  /* ------------------------------------------------------------ dibujo bajo demanda */
  function pedir() { if (!pendiente && escena) pendiente = requestAnimationFrame(() => { pendiente = 0; dibujar(); }); }
  function dibujar() {
    if (!escena || !geo || tam[0] < 4) return;
    if (tween) { const k = clamp((performance.now() - tween.t0) / 360), e = k * k * (3 - 2 * k); dir.lerpVectors(tween.de, tween.a, e).normalize(); if (k >= 1) { dir.copy(tween.a); tween = null; } }
    colocar(); renderer.render(escena, camara); cuadros++; llamadas = renderer.info.render.calls; ponerRotulos(); ponerFlechas();
    if (tween) pedir();
  }
  function medir() {
    if (!host) return; const w = host.clientWidth, h = host.clientHeight; if (w < 4 || h < 4) return;
    const antes = conRotulos; conRotulos = h >= ALTO_ROTULOS && w >= ANCHO_ROTULOS;
    if (w !== tam[0] || h !== tam[1]) { tam = [w, h]; renderer.setSize(w, h, false); }
    host.classList.toggle('baja', baja());
    if (antes !== conRotulos || capa.hidden === conRotulos) { capa.hidden = !conRotulos; if (alRotulos) alRotulos(conRotulos); }
    if (modelo) rehacer();
    dibujar();   // en el acto: cambiar de tamaño borra el lienzo
  }

  /** Los niveles (y sus texturas) solo se rehacen si cambian ellos, la modalidad o la altura de la pila; la región, siempre */
  function rehacer() {
    const m = modelo, f = JSON.stringify([m.modalidad, m.w0, m.h0, m.niveles.map(n => n.valor), alturaTotal()]);
    if (f !== firma) { firma = f; geo = medidas(m); construirNiveles(); }
    return construirRegion();
  }

  /* ------------------------------------------------------------ rótulos */
  function textoRotulos() {
    if (!capa || !modelo) return;
    const corto = modelo.niveles.length * 50 > tam[1] - 8, k = JSON.stringify([modelo.niveles, modelo.region.nivel, corto]); if (capa.dataset.k === k) return; capa.dataset.k = k;
    capa.classList.toggle('corto', corto);
    capa.querySelector('.m2e-col').innerHTML = modelo.niveles.map((n, i) => `<button type="button" class="m2e-lbl${i === modelo.region.nivel ? ' sel' : ''}${i === 0 ? ' base' : ''}" data-nivel="${i}" data-set="m2.sel.level" data-value="${i}" data-num="1" aria-pressed="${i === modelo.region.nivel}" title="${n.titulo}"><b>${n.nombre}</b>${corto ? ` <span class="m2e-mpp">${n.mpp}</span>` : `<span>${n.detalle} · <span class="m2e-mpp">${n.mpp}</span></span><span>${n.dims}</span>`}</button>`).reverse().join('');
  }
  function ponerRotulos() {
    if (!conRotulos || !capa) return; textoRotulos();
    const [w, h] = tam, els = [...capa.querySelectorAll('.m2e-lbl')], v = new THREE.Vector3(), x0 = w - COL_W;
    const anclas = els.map(e => { const k = +e.dataset.nivel; let m = null; for (const c of esquinas(k, 0, 0, 1, 1)) { v.copy(c).project(camara); const p = { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }; if (!m || p.x > m.x) m = p; } return m; });
    // cada rótulo a la altura de su nivel; si chocan se separan sin cambiar el orden (el nivel 0, abajo)
    const alto = els.map(e => e.offsetHeight + 3), y = anclas.map((a, i) => a.y - alto[i] / 2); let min = 4;
    y.forEach((q, i) => { y[i] = Math.max(q, min); min = y[i] + alto[i]; }); let max = h - 4;
    for (let i = y.length - 1; i >= 0; i--) { y[i] = Math.min(y[i], max - alto[i]); max = y[i]; }
    els.forEach((e, i) => { e.style.transform = `translateY(${Math.round(y[i])}px)`; });
    capa.querySelector('svg').innerHTML = anclas.map((a, i) => `<path d="M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${x0 - 4} ${(y[i] + (alto[i] - 3) / 2).toFixed(1)}"${els[i].classList.contains('sel') ? ' class="sel"' : ''}/>`).join('');
  }

  /** Flechas en píxeles de pantalla, sin tocar la región: la punta queda a 4 px de su borde. La huella se señala desde abajo; la región en otro nivel, desde arriba. */
  function ponerFlechas() {
    const s = host && host.querySelector('.m2e-flechas'); if (!s) return;
    const [w, h] = tam, v = new THREE.Vector3();
    s.innerHTML = flechas.map(({ k, q, texto, lado }) => {
      const p = esquinas(k, q.u0, q.v0, q.u1, q.v1).map(c => { v.copy(c).project(camara); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; }), xs = p.map(a => a[0]), ys = p.map(a => a[1]);
      let sy = lado; if (lado > 0 && Math.max(...ys) > h - 44) sy = -1; if (lado < 0 && Math.min(...ys) < 40) sy = 1;
      const izq = (Math.min(...xs) + Math.max(...xs)) / 2 > 90 ? -lado : 1, cx = (Math.min(...xs) + Math.max(...xs)) / 2, by = sy > 0 ? Math.max(...ys) + 3 : Math.min(...ys) - 3;
      const x = cx + izq * 3, X = cx + izq * 17, Y = by + sy * 17, d = `M${X.toFixed(1)} ${Y.toFixed(1)}L${x.toFixed(1)} ${by.toFixed(1)}m${izq * 1} ${sy * 7}L${x.toFixed(1)} ${by.toFixed(1)}l${izq * 7} ${sy * 1}`;
      return `<g data-nivel="${k}"><path class="halo" d="${d}"/><path d="${d}"/><text x="${(X + izq * 3).toFixed(1)}" y="${(Y + (sy > 0 ? 8 : 0)).toFixed(1)}" text-anchor="${izq < 0 ? 'end' : 'start'}">${texto}</text></g>`;
    }).join('');
  }

  /* ------------------------------------------------------------ interacción */
  let abajo = null;
  const alBajar = e => { abajo = [e.clientX, e.clientY]; };
  function alSoltar(e) {
    const a = abajo; abajo = null; if (!a || !geo || Math.hypot(e.clientX - a[0], e.clientY - a[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect(); rayo.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camara);
    const hit = rayo.intersectObjects(grupoN.children.filter(o => o.isMesh))[0]; if (hit && hit.uv) alElegir(hit.uv.x, 1 - hit.uv.y);
  }
  function alTeclear(e) { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); alMover(...d); } }

  return {
    /** Pone el lienzo en `h` (contenedor del banco). Se llama en cada dibujo de la estructura; la escena se conserva mientras no se salga del módulo. */
    montar(h, { aria, rotulos }) {
      const cv = prestarLienzo(h, { aria }); host = h; capa = h.querySelector('.m2e-capa'); alRotulos = rotulos;
      if (!escena) {
        escena = new THREE.Scene(); escena.background = new THREE.Color('#F8FAFC'); camara = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200); camara.position.copy(dir).multiplyScalar(20);
        orbita = new OrbitControls(camara, cv); Object.assign(orbita, { enableZoom: false, enablePan: false, enableDamping: false, rotateSpeed: 0.7, minPolarAngle: 0.06, maxPolarAngle: Math.PI * 0.47, minAzimuthAngle: -Math.PI * 0.45, maxAzimuthAngle: Math.PI * 0.45 });
        cv.style.touchAction = 'pan-y';
        orbita.addEventListener('change', () => { if (!abajo) return; dir.copy(camara.position).sub(centro).normalize(); tween = null; if (vista) { vista = ''; marcarVista(); } pedir(); });
        cv.addEventListener('pointerdown', alBajar, true); cv.addEventListener('pointerup', alSoltar, true); cv.addEventListener('keydown', alTeclear);
      }
      if (obs) obs.disconnect(); obs = new ResizeObserver(medir); obs.observe(h);
      marcarVista(); if (geo) { medir(); }
    },
    /** Actualiza la escena con el modelo que calcula work.js. Devuelve si la región es tan pequeña que la señala una flecha. */
    actualizar(m) {
      if (!escena) return false;
      modelo = m; const conFlecha = rehacer(); if (!tam[0]) medir(); else pedir(); return conFlecha;
    },
    vista: irAVista,
    /** Devuelve el lienzo y libera todo lo que esta escena creó */
    salir() {
      if (!escena) return;
      const cv = renderer.domElement; cv.removeEventListener('pointerdown', alBajar, true); cv.removeEventListener('pointerup', alSoltar, true); cv.removeEventListener('keydown', alTeclear);
      if (pendiente) cancelAnimationFrame(pendiente); if (obs) obs.disconnect(); orbita.dispose(); quitar(grupoN); quitar(grupoR);
      devolverLienzo(); pendiente = 0; obs = orbita = escena = camara = grupoN = grupoR = host = capa = geo = modelo = tween = null; flechas = []; firma = ''; tam = [0, 0];
    },
    /** Datos para las pruebas y para depurar */
    info: () => ({ montada: !!escena, niveles: grupoN ? grupoN.children.filter(o => o.isMesh).length : 0, ys: geo ? geo.niv.map(n => n.y) : [], lados: geo ? geo.niv.map(n => n.w) : [], texturas: grupoN ? grupoN.children.filter(o => o.isMesh).map(o => [o.material.map.image.width, o.material.map.image.height]) : [], cuadros, llamadas, vista, dir: dir.toArray(), rotulos: conRotulos, tam: [...tam], fijado: !!(modelo && modelo.fijado),
      memoria: { geometrias: renderer.info.memory.geometries, texturas: renderer.info.memory.textures } }),
    /** Dibuja y lee el color de una cuadrícula de puntos del lienzo */
    pixeles(nx = 24, ny = 12) { if (!escena) return []; dibujar(); const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(4), out = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { gl.readPixels(Math.floor((i + 0.5) / nx * W), Math.floor((j + 0.5) / ny * H), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); out.push([px[0], px[1], px[2]]); } return out; }
  };
}
