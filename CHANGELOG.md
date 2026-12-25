# Registro de cambios / Changelog

Formato: una sección por versión, la más reciente arriba. / Format: one section per version, newest first.

## v2.0b - Pulido final: M0, M1 y M2 completos / Final polish: M0, M1 and M2 complete (2026-12-25)

### Añadido / Added
- M2, parche y caso de fallo: los núcleos tienen cromatina, nucléolo y borde. En la lupa se ve qué se pierde entre la región extraída y la entrada del encoder.
- M0: al elegir un fallo, dos miniaturas muestran lo que llega sin el fallo y con él, con una frase que dice qué mirar.

### Cambiado / Changed
- M1, artefactos: un solo recorte, antes y después, con los cuatro interruptores al lado. Se pueden activar varios a la vez; las líneas separan los campos de captura y los recuadros rojos marcan los desenfocados.
- M1, salidas: con «Sin compresión» no se repite el tamaño, y la advertencia habla solo del tiempo.
- M2, caso de fallo: la frase explica que el núcleo ocupa menos píxeles porque cada píxel cubre más micras.

### Corregido / Fixed
- M1 y M2: los mensajes de valor no válido nombran el campo como aparece en pantalla.
- M1 y M2: el índice de secciones marca la sección que está arriba, también en la última pantalla.

## v2.0b4 - Las figuras de M2, dentro de su banco / M2 figures inside their benches (2026-12-24)

### Añadido / Added
- M2, límite óptico y aliasing: un banco compara el detalle que separa la óptica con lo que guardan los píxeles y avisa según la apertura numérica; otro dibuja el patrón, las muestras y la onda aparente.
- M2, parche: la cadena región extraída, tile almacenado y entrada del encoder, con tres imágenes del mismo tejido y sus píxeles, MPP y campo visual. La rejilla del borde de la lámina muestra solapamiento, huecos y la política de borde.
- M2, calculadora del parche: con el MPP original, el MPP objetivo y el tamaño del encoder dice a qué tamaño hay que extraer, con la cuenta a la vista y la aclaración de que es con resize.
- M2: «Ver en la pirámide» lleva el parche al banco de la pirámide.
- M2: temas nuevos en el Apoyo («De la lámina al encoder» y «Mismos píxeles, distinta escala»). El de aliasing explica qué pasa en el límite exacto de dos muestras por periodo.

### Cambiado / Changed
- M2: en óptica, aliasing, núcleo, parche y fallo, la figura y los controles se ven a la vez. Las tablas completas van plegadas debajo.
- M2, caso de fallo: imágenes más grandes, la misma barra de 10 µm en las tres y el campo de un escáner marcado sobre el otro.
- M2: la sección «Formatos de archivo» del Taller se llama «Tamaño del archivo»; los formatos siguen en el Apoyo.
- M2: todas las imágenes de células salen de una sola escena sintética, que no cambia con el tamaño ni con el MPP.
- M1: el corte se dibuja a 20 x 10 mm y el extendido de Pap, a 40 x 20 mm.

### Corregido / Fixed
- El símbolo «µm» ya no aparece en mayúsculas en las cabeceras de las tablas.
- M1: la página no salta al llegar las cifras de compresión.
- Quiz: la primera pregunta trata de niveles, factor de reducción y MPP, sin equivalencias con aumentos.

### Pruebas / Tests
- Proximidad entre figura y controles a 1351 x 520, 1440 x 900 y 768 x 1024, y comparación de las imágenes con el motor de cálculo.

## v2.0b3.1 - Marco académico / Academic context (2026-12-23)

### Añadido / Added
- «Acerca de» y README: secciones «Marco académico» (curso de formación de la Cátedra DemIA, en colaboración con SavIA Lab, y producto de la tesis doctoral en curso del autor) y «Financiación», en español e inglés.

### Cambiado / Changed
- Afiliaciones: Grupo BISITE primero, después SavIA Lab-INMUBO, en «Acerca de», README y `CITATION.cff`.
- La línea de derechos de «Acerca de» y del README, en español e inglés, nombra solo al autor.
- `ROADMAP.md`: mismo orden de afiliaciones en la descripción de «Acerca de».
- Financiación de la Cátedra DemIA: la redacción nombra el ministerio, la convocatoria Cátedras ENIA 2022 y la cofinanciación europea.
- `CITATION.cff`: el resumen menciona la Cátedra DemIA; la versión y la fecha no cambian.
- README: «Qué es» describe el estado de la versión 2.0b.

### Pruebas / Tests
- La prueba de «Acerca de» comprueba el orden de las secciones y de las afiliaciones, la Cátedra, la referencia de la financiación, la línea de derechos y que nada se desborde a 768 y 1440 px.

## v2.0b3 - M2 con la pirámide 3D, marco y silueta de la muestra / M2 with the 3D pyramid, frame and sample outline (2026-12-23)

### Añadido / Added
- M2 empieza con la pirámide de la lámina en 3D: niveles con el mismo tejido sintético en las tres modalidades, orden de OpenSlide (el nivel 0 es la base y el de mayor resolución), región de lectura que atraviesa los niveles y deja su huella proporcional en el nivel 0, llamada `read_region` en vivo, tres vistas fijas y uso con teclado. Las mismas cifras están en tablas.
- M2: una predicción sobre lo que cubre un cuadro de 512 px en cada nivel, y dos temas en el Apoyo («Cómo leer la pirámide» y «MPP y aumento nominal»).
- M1: la muestra es la silueta de un corte o de un extendido, a escala sobre el portaobjetos, con una regla de 10 mm. Lo que queda dentro del recuadro es lo que se escanea.
- Índice de secciones fijo en M1 y M2.
- Componente `ProcesoPasos` (`src/ui/proceso-pasos.js`), que usa «Cómo escanea» de M1.

### Cambiado / Changed
- M2: los controles de calibración, niveles y región van en un solo banco, por grupos. Desaparecen el orden visual de los niveles y el minimapa.
- M0: «Abrir M1» y «Abrir M2» están en la franja bajo el mapa; la predicción va junto al selector de fallo.
- Controles compactos en M0 y M2; M0 y la pirámide caben enteros en ventanas de poca altura.
- La suite de pruebas se reparte en tres fragmentos paralelos en Actions (`npm test -- --shard=1/3`).

### Corregido / Fixed
- Bajo 980 px, al cambiar de módulo la página vuelve arriba.
- M0: con un fallo activo, el diagrama ya no tapa la pregunta de predicción en ventanas bajas.
- M2: la esquina de la región se escribe como posición, «(60.000; 40.000)».

### Pruebas / Tests
- `marco-4`, `m2-piramide` y `m1-muestra` (navegador) y `fragmentos`, `proceso-pasos` y `muestra` (unitarias), con controles negativos.

## v2.0b2.2 - Formato numérico, M0 y correcciones / Number format, M0 and fixes (2026-12-15)

### Cambiado / Changed
- El texto en español usa coma decimal y punto de miles (`es-CO`): «0,25 µm/px», «1.452 campos». El inglés sigue con `en-US`. Los bloques de código, el perfil JSON exportable y los nombres de archivo conservan el punto (nuevo `fmt.code`). Las cifras escritas a mano en `es.json` siguen la misma regla.
- M0: el mapa del pipeline es el recorrido del curso y va justo debajo del título y del botón «Empezar por el escáner», con el diagrama primero, luego el selector de fallo y la predicción; desaparece la fila «Recorrido sugerido». Al elegir un eslabón, su tema del Apoyo ofrece «Abrir M1» o «Abrir M2» con el tiempo del registro, o la etiqueta «En camino» para E2 a E5.
- M0: un solo aviso de «simulado», la franja fina con el enlace a «Acerca de». Las cajas del mapa dicen «En camino» en lugar de «provisional» y son más bajas (122 px a 1440 x 900, antes 170); M0 baja de 1077 a 921 px de alto a 1440 x 900 en español (902 en inglés).
- `CITATION.cff` con la versión y la fecha de esta entrega.

### Corregido / Fixed
- M1: con «Sin compresión», la fila de Salidas ya no dice «Tamaño comprimido ... razón ilustrativa 1:1»; dice que no hay compresión y muestra el tamaño sin comprimir.
- Algunas cifras no pasaban por el formateador (tamaño de la franja de M1, campo y núcleo de M2, tamaño del sensor de las familias de escáner).

### Pruebas / Tests
- `tests/unit/formato.test.mjs` y `tests/correcciones.test.mjs` (formato, recorrido único, abrir el módulo desde el mapa, cajas del mapa y «Sin compresión»), cada una con control negativo.

## v2.0b2.1 - Ajustes de M1 tras la revisión del sitio / M1 adjustments after the site review (2026-12-13)

### Añadido / Added
- Dibujos SVG propios de las cuatro familias genéricas de escáner (alto volumen, sobremesa, bajo costo, microscopio motorizado), con la proporción del campo y el solapamiento de cada familia, junto al selector y en el Apoyo (`src/ui/familias.js`). Sin marcas ni fotos.
- Planos Z como corte transversal del tejido, con deslizador de relieve ilustrativo y cobertura calculada por la unión de franjas.
- Compresión: recorte más grande, lupa sin suavizar, curva de tamaño frente a calidad y nota cuando el navegador altera la lectura del lienzo.

### Cambiado / Changed
- Portada de M0 rehecha: título, botón «Empezar por el escáner», recorrido en una fila, aviso fino y «Cómo usar el curso» plegado.
- Costura: una barrida corrige las costuras entre el 80 % y el 92 % del progreso.
- El tamaño comprimido de la lámina usa la razón medida en el recorte; la barra de calidad se apaga con «Sin compresión» y «Sin pérdida» y explica por qué.
- Fuera de foco: si los planos cubren el relieve, la tarjeta muestra qué pasaría con un plano.
- Simulador de «Cómo escanea» fijo en escritorio, con figuras que se ajustan al alto útil; controles de M1 más compactos.
- Apoyo más estrecho (24 % del ancho) y con letra de 12,5 px.
- Afiliaciones del autor en «Acerca de», README y `CITATION.cff`: SavIA Lab-INMUBO, Universidad El Bosque (Colombia); Grupo BISITE, Universidad de Salamanca (España).

### Corregido / Fixed
- La parte sin cubrir de los planos Z suponía franjas contiguas aunque la separación fuera mayor que la profundidad de campo.
- Campos de MPP cortados y palabras partidas en la lista de pasos con el Apoyo abierto.

## v2.0b2 - M1 rehecho, portada de M0 y pantallas anchas / Redone M1, M0 cover and wide screens (2026-12-01)

### Añadido / Added
- Portada de M0 (pestaña «Inicio»): qué es el curso, qué podrás hacer, cómo se usa, recorrido con los tiempos del registro, aviso de simulado y botón para empezar.
- M1 rehecho: muestra y tinción en una figura; «Cómo escanea» en seis pasos con una figura por paso, control de progreso e imagen que crece; compresión visible con PNG y JPEG del navegador; artefactos ilustrados; caso de fallo con una marca común; perfil JSON plegado con «Copiar».
- Apoyo de M1: fichas de familias de escáner, causas de los artefactos, planos Z y profundidad de campo, compresión y formatos, tinción por modalidad.
- Pruebas de M1 y de la portada en `tests/m1-rehecho.test.mjs`, con control negativo.

### Cambiado / Changed
- Pantallas anchas: ancho máximo de lectura del Taller, Taller y Apoyo centrados juntos, tablas sin estirar.
- Los enlaces internos no quedan bajo el simulador fijo (`scroll-margin-top` ligado a su altura).

## v2.0b1 - Marco de diseño y M0 rehecho / Design framework and redone M0 (2026-12-01)

### Corregido / Fixed
- `[hidden]` oculta siempre, aunque una clase defina `display` (la fila manual de MPP en M2 se veía con el origen en el perfil de M1).
- La predicción de M0 muestra su retroalimentación (el estado `m0.*` no marcaba el panel en vivo).
- Se elimina el filtro de nivel de ruta (`track`) y todo lo que dependía de él.

### Añadido / Added
- Marco de diseño común a los módulos, con dos zonas (Taller para hacer y Apoyo para entender): Apoyo plegable con selector de tema, memoria por módulo y cajón por debajo de 980 px (`src/ui/apoyo.js`); ayuda «?» con ventana emergente de 40 palabras o menos (`ayuda.js`); banco de prueba con simulador fijo y franja en vivo (`banco.js`); predicción dentro del banco (`predice.js`); sección única de código plegada (`codigo.js`); glosario con buscador en español e inglés (`glosario.js`).
- M0 como diagrama de flujo con eslabones seleccionables, iconos SVG propios e inyección de cuatro fallos que muestra dónde entra cada uno y quién lo hereda (con movimiento reducido, sin animación).
- Iconos de M0 como ilustraciones SVG planas en color con la paleta del proyecto (`src/ui/iconos.js`, reutilizable, con título accesible o `aria-hidden`).
- El Apoyo nunca tapa el Taller: bajo 980 px es un bloque plegable en el flujo, bajo el Taller, y entre 980 y 1200 px el Taller conserva 640 px o más.
- «Inyectar un fallo» tiene su propia ayuda «?»; las pestañas de módulo a 768 px llevan nombre accesible y `title`.
- M1 y M2 migrados al marco (Apoyo con temas propios, banco con controles junto al simulador, predicción, franja en vivo y código solo en su sección).
- Pruebas del marco en `tests/marco-1.test.mjs`, `marco-2` y `marco-3`, cada una con control negativo.
- D49: bajo 980 px los módulos 2D fluyen en la página (un solo desplazamiento): el Taller sin ventana propia, pestañas fijas arriba, barra Anterior/Siguiente pegada abajo y simulador del banco fijo bajo las pestañas, con la predicción antes del simulador.
- La suite de navegador se divide en siete archivos que corren en paralelo (`tests/browser-1..3`, `defectos`, `marco-1..3`); `CONCURRENCIA=1` los vuelve secuenciales.

### Cambiado / Changed
- M0: la pestaña pasa de «Mapa & Glosario» a «Mapa»; desaparecen la ruta P, el glosario como bloque del Taller y las etiquetas de «próximamente».
- Los términos subrayados abren la misma ventana de ayuda, con enlace al glosario del Apoyo.
- M1 y M2 pierden el panel lateral de la v2.0b: su contenido pasa al Apoyo, al banco, a la franja en vivo y al bloque de código.

## v2.0b - Motor matemático, M0, M1 y M2 / Math engine, M0, M1 and M2 (2026-11-27)

### Añadido / Added
- `src/engine/patch-math.js`: motor puro de la ruta P (MPP por eje, campo visual, tamaño y MPP de extracción, Nyquist, Abbe y Rayleigh, pirámide configurable con índice visual y nivel OpenSlide, teselado con políticas de borde, `patchConfig` exportable) con 41 pruebas.
- `src/engine/scanner-math.js` y `src/modules/scanner/sim.js`: perfil de escáner genérico, salidas exactas y simuladas, y procesamiento de imagen de artefactos, con pruebas.
- M0 (Mapa y glosario): pipeline con enlaces a cada módulo, niveles de ruta con «próximamente» donde no hay módulos, itinerario de la ruta P, qué es simulado y qué es real, 29 términos de glosario con ventana emergente.
- M1 (Muestra y escáner): controles de familia, objetivo, modo por área o línea, planos Z, puntos de enfoque y compresión; salidas con etiqueta de procedencia; artefactos sobre imagen sintética; caso de fallo de dos escáneres; perfil exportable a JSON.
- M2 (WSI, pirámide y formatos): reemplaza al bloque `wsi-pyramid` de la v3.0. Una sola imagen fuente por semilla, núcleo a varios MPP, pirámide configurable, selector de región con modo de campo fijo o tamaño fijo, fragmentos de OpenSlide verificados (`docs/verificacion-openslide.md`), tabla MPP-aumento marcada como aproximación ilustrativa.
- Componente de etiquetas de procedencia (exacto, imagen, simulado, fuente, medido) y 14 preguntas propias de quiz (4 de M0, 5 de M1, 5 de M2).
- Documentos: `docs/perfil-escaner-generico.md`, `docs/verificacion-openslide.md`; glosario ES-EN ampliado.

### Cambiado / Changed
- Las etapas 1 a 5 de la v3.0 pasan a ser los módulos M2 y E2 a E5 (posiciones 3 a 7 de la navegación); E2 a E5 no cambian.
- Los perfiles de hospital de E3 dejan de nombrar marcas: son perfiles genéricos (alto volumen, sobremesa, bajo costo).
- El botón del quiz ya no fija el número de preguntas (ahora son 22).

### Corregido respecto de la v2.0a / Fixed relative to v2.0a
- Hallazgos 1, 2, 3 y 10 de la auditoría de M2 (MPP por eje sin valor por defecto, un MPP no equivale a un aumento, pirámide con orden visual y nivel OpenSlide a la vez, fuente única por semilla).

## v2.0a - Cimientos / Foundations (2026-11-27)

### Añadido / Added
- Proyecto Vite con JavaScript sin framework: `src/engine/`, `src/modules/<id>/`, `src/i18n/`, `public/`, `tests/`. Three.js r160 como dependencia (sin CDN); fuentes y estilos dentro del repositorio.
- Hoja de estilos propia que reemplaza el CDN de Tailwind, con el mismo aspecto.
- Registro de módulos con carga diferida. Los cinco bloques de la v3.0 son módulos provisionales (`wsi-pyramid`, `qc-tiling`, `encoder-shift`, `mil-attention`, `xai-threshold`), con el campo opcional `track` sin uso.
- Sistema ES/EN: selector visible, cambio en caliente sin perder el estado, idioma inicial por `?lang=` → guardado → navegador, números con `Intl`, etiquetas 3D regenerables y etiqueta «Traducción en borrador, pendiente de revisión» en inglés.
- Pantalla «Acerca de» (ES/EN) con autoría, herramienta, etiqueta «simulado» y sección «qué es y qué no es real».
- Pruebas unitarias y de navegador (`npm test`); informe de peso por módulo (`npm run report:size`); comparación con la v3.0 (`scripts/legacy-compare.mjs`).
- GitHub Actions: pruebas, compilación y despliegue en GitHub Pages desde `main`.
- `build:single`: un solo HTML con los dos idiomas.
- README bilingüe, `CITATION.cff`, `CONTRIBUTING.md`, plantillas de incidencias, glosario ES-EN, Open Graph bilingüe.

### Corregido respecto de la v3.0 / Fixed relative to v3.0
- Recorrido de IHC por las etapas 2 a 5.
- Los marcadores 1 y 2 del top-3 de citología Pap ya no se solapan.
- Panel lateral apilado y barra de etapas compacta en pantallas estrechas.
- La citología Pap se declara «convencional».
- Las etiquetas pintadas en lienzo se regeneran al cambiar de idioma.
- Las etiquetas de la matriz de confusión pasan a VP/VN/FP/FN en español y TP/TN/FP/FN en inglés.

### Sin cambios deliberados / Unchanged on purpose
- Los datos técnicos de fases posteriores (niveles de pirámide, resolución, perfiles de hospital, mallas de 224/512, umbral de QC, nombre del filtro de calidad simulado, texto del codificador, bolsa MIL de 200) se migraron tal como estaban.

## v3.0

Versión de partida: un solo archivo HTML con cinco etapas. Se conserva en `legacy/v3.0/`. / Starting version: a single HTML file with five stages, kept in `legacy/v3.0/`.
