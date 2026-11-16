// Utilidades de texto compartidas por las herramientas del léxico.

// Convierte una palabra escrita en su forma de casillas: mayúsculas, sin tildes ni diéresis,
// conservando la Ñ. Devuelve '' si contiene algo que no sea una letra del alfabeto español
// (espacios, guiones, cifras, apóstrofos...).
export function normalizar(palabra) {
  if (typeof palabra !== 'string') return '';
  const s = palabra
    .toUpperCase()
    .replace(/Ñ/g, '\u0001')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\u0001/g, 'Ñ');
  return /^[A-ZÑ]+$/.test(s) ? s : '';
}

// Limpia una glosa del Wikcionario: quita los subíndices de remisión a otra acepción
// («Ir₁», «rápida₁»), las marcas de «cita requerida» y los espacios sobrantes.
export function limpiarGlosa(glosa) {
  if (typeof glosa !== 'string') return '';
  return glosa
    .replace(/[₀-₉]+/g, '')
    .replace(/\s*\^?\(\[cita requerida\]\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Palabras frecuentes cuya raíz coincide por casualidad con trozos de muchas respuestas.
const VACIAS = new Set([
  'ENTRE', 'SOBRE', 'DESDE', 'HASTA', 'CONTRA', 'DONDE', 'CUANDO', 'ALGUN', 'ALGUNA', 'ALGUNO', 'ALGUNOS',
  'ALGUNAS', 'OTROS', 'OTRAS', 'PARTE', 'FORMA', 'MANERA', 'COSAS', 'TIENE', 'DICHO', 'DICHA', 'PERSONA',
  'RELATIVO', 'ESPECIE', 'ANTES', 'DURANTE', 'MEDIANTE', 'CIERTO', 'CIERTA', 'CIERTOS', 'CIERTAS',
]);

const raizDe = (n) => n.slice(0, Math.max(4, n.length - (n.length <= 6 ? 1 : 2)));

// ¿El texto delata la respuesta? Cierto si alguna palabra del texto coincide con la respuesta
// o comparte raíz con ella en cualquier posición: CANTAR / cantante, ABAJEZA / bajeza,
// ABARBAR / barba.
export function contieneRespuesta(texto, respuesta) {
  const raizResp = respuesta.length >= 5 ? raizDe(respuesta) : null;
  for (const trozo of texto.split(/[^\p{L}]+/u)) {
    const n = normalizar(trozo);
    if (!n) continue;
    if (n === respuesta) return true;
    if (n.length < 5 || VACIAS.has(n)) continue;
    if (raizResp && n.includes(raizResp)) return true;
    if (respuesta.includes(raizDe(n))) return true;
    // Mismo arranque largo: CONTINENTE / contiene.
    let c = 0;
    while (c < n.length && c < respuesta.length && n[c] === respuesta[c]) c++;
    if (c >= 5 && c >= 0.6 * Math.min(n.length, respuesta.length)) return true;
  }
  return false;
}
