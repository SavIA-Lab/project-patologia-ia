/* Comprobaciones de lo que una persona ve (D46). Se usan desde varias pruebas de navegador. */

/** Elementos con el atributo `hidden` cuyo `display` calculado no es `none` (en la página y dentro del documento completo). */
export const hiddenViolations = page => page.evaluate(() => {
  const sel = el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`;
  return [...document.querySelectorAll('[hidden]')]
    .filter(el => getComputedStyle(el).display !== 'none')
    .map(el => `${sel(el)} display:${getComputedStyle(el).display}`);
});
