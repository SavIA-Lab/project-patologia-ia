/* Iconos planos del diagrama de M0 (SVG propio, 44 × 44, trazo de 2 px con el color del texto). Uno por eslabón. */
const svg = body => `<svg class="m0-ico" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const cell = (x, y, o = '') => `<rect x="${x}" y="${y}" width="9" height="9" rx="1"${o}/>`;

export const ICONS = {
  scanner: svg('<rect x="5" y="25" width="34" height="10" rx="2"/><rect x="12" y="11" width="20" height="8" rx="1" fill="currentColor" fill-opacity=".14"/><path d="M9 30h26"/>'),
  'wsi-pyramid': svg('<rect x="6" y="30" width="32" height="7" rx="1"/><rect x="12" y="20" width="20" height="7" rx="1"/><rect x="18" y="10" width="8" height="7" rx="1"/>'),
  'qc-tiling': svg([8, 17, 26].map(y => [8, 17, 26].map(x => (x === 17 && y === 17 ? '' : cell(x, y))).join('')).join('') + '<path d="M19 19l5 5M24 19l-5 5"/>'),
  'encoder-shift': svg('<rect x="4" y="15" width="12" height="12" rx="1" fill="currentColor" fill-opacity=".14"/><path d="M19 21h7M23 17l4 4-4 4"/><path d="M31 13v16M36 18v11M41 15v14" stroke-width="3"/>'),
  'mil-attention': svg('<circle cx="11" cy="9" r="3"/><circle cx="22" cy="9" r="3"/><circle cx="33" cy="9" r="3"/><path d="M6 18h32L26 29v9h-8v-9z"/>'),
  'xai-threshold': svg([8, 17, 26].map((y, r) => [8, 17, 26].map((x, c) => cell(x, y, ` fill="currentColor" fill-opacity="${[0.12, 0.2, 0.9, 0.3, 0.7, 0.45, 0.15, 0.3, 0.1][r * 3 + c]}"`)).join('')).join(''))
};
