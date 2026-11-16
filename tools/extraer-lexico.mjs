// Extrae del volcado de kaikki.org (Wikcionario en español, JSONL comprimido)
// el léxico de CruciGramix: una línea por palabra de crucigrama (A-Z y Ñ, sin tildes),
// con sus acepciones separadas (defs) y sus lecturas como forma flexiva (formas).
//
// Uso: node tools/extraer-lexico.mjs [entrada.jsonl.gz] [salida.jsonl]

import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { normalizar, limpiarGlosa, contieneRespuesta } from './texto.mjs';

const entrada = process.argv[2] ?? 'data/eswiktionary.jsonl.gz';
const salida = process.argv[3] ?? 'data/lexico.jsonl';
const FRECUENCIAS = process.argv[4] ?? 'data/frecuencias.txt';

const LONG_MIN = 2;
const LONG_MAX = 15;
const GLOSA_CORTA = 60; // caracteres: por debajo se considera pista utilizable tal cual

// Categorías que no dan respuestas de crucigrama.
const POS_EXCLUIDAS = new Set([
  'phrase', 'proverb', 'suffix', 'prefix', 'infix', 'character', 'symbol', 'syllable', 'particle', 'unknown',
]);

// Etiquetas que marcan una acepción como poco apta por defecto (se conserva, pero señalada).
const TAGS_REGISTRO = new Set(['vulgar', 'derogatory', 'slang', 'obsolete', 'outdated', 'rare', 'Lunfardo']);
const TAGS_GRAMATICALES = new Set([
  'form-of', 'noun', 'adjective', 'adverb', 'masculine', 'feminine', 'plural', 'transitive', 'intransitive',
  'pronominal', 'colloquial', 'figurative', 'literary', 'formal', 'jocular', 'ironic', 'euphemism', 'childish',
  'academic', 'neologism', 'lower case', 'no-gloss',
]);

// Palabras gramaticales: sus acepciones («Indica la causa», «Indica el origen»...) no sirven
// de pista, así que se sustituyen por una única pista fija que no pasa por la IA.
const PISTA_FIJA = { prep: 'Preposición', article: 'Artículo', conj: 'Conjunción', contraction: 'Contracción' };

// Acepciones que no deben salir en un crucigrama salvo que se pida expresamente.
const TAGS_EXCLUYENTES = new Set(['vulgar', 'derogatory', 'slang', 'Lunfardo']);
const GLOSA_OFENSIVA = /\b(pene|vagina|vulva|test[ií]culos?|prostitu\w*|puta|ramera|coito|c[oó]pula|sexual(es|mente)?|semen|masturb\w*|eyacul\w*|negroide|homosexual\w*|excremento\w*|defecar|heces|ano)\b/i;

// Glosas sin valor como pista.
const GLOSA_DESCARTADA = /^(Apellido|Nombre de pila|Nombre propio)\b/i;
// Glosas que solo remiten a otra palabra («Participio de abanar», «Grafía alternativa de ay»,
// «Variante de hijo», «Diminutivo de ababa»): se tratan como formas de esa palabra.
const GLOSA_REMISION = /^(?:Participio|Gerundio|Diminutivo|Aumentativo|Superlativo|Plural|Femenino|Apócope|Variante|Grafía|Forma)\b[^.]{0,40}?\bde ([\p{L}]+)\.?$/iu;

// Frecuencia de uso (opcional): líneas «palabra recuento». Se suman las grafías que dan
// la misma forma de casillas (mas / más).
const frecuencias = new Map();
if (fs.existsSync(FRECUENCIAS)) {
  for (const l of fs.readFileSync(FRECUENCIAS, 'utf8').split('\n')) {
    const i = l.lastIndexOf(' ');
    if (i < 0) continue;
    const n = normalizar(l.slice(0, i));
    const c = Number(l.slice(i + 1));
    if (n && c) frecuencias.set(n, (frecuencias.get(n) ?? 0) + c);
  }
}

const lexico = new Map(); // palabra normalizada -> { defs: Map, formas: Map }

function ficha(p) {
  let f = lexico.get(p);
  if (!f) lexico.set(p, (f = { defs: new Map(), formas: new Map() }));
  return f;
}

const rl = readline.createInterface({
  input: fs.createReadStream(entrada).pipe(zlib.createGunzip()),
  crlfDelay: Infinity,
});

let leidas = 0;
for await (const linea of rl) {
  if (!linea) continue;
  leidas++;
  let e;
  try { e = JSON.parse(linea); } catch { continue; }
  if (e.lang_code !== 'es' || POS_EXCLUIDAS.has(e.pos)) continue;

  const p = normalizar(e.word);
  if (!p || p.length < LONG_MIN || p.length > LONG_MAX) continue;

  for (const s of e.senses ?? []) {
    const texto = limpiarGlosa(s.glosses?.[0]);
    if (!texto || GLOSA_DESCARTADA.test(texto)) continue;
    const f = ficha(p);

    if (PISTA_FIJA[e.pos]) {
      const t = PISTA_FIJA[e.pos];
      f.defs.set(`${e.pos}|${t}`, { w: e.word, pos: e.pos, t, fija: true });
      continue;
    }

    const remision = s.form_of?.length ? null : GLOSA_REMISION.exec(texto);
    if (s.form_of?.length || remision) {
      const de = remision ? remision[1] : s.form_of[0].word;
      const clave = `${e.pos}|${de}|${texto}`;
      if (!f.formas.has(clave)) f.formas.set(clave, { w: e.word, pos: e.pos, de, t: texto });
      continue;
    }

    const tags = s.tags ?? [];
    // n: posición de la acepción en el Wikcionario; las primeras son los sentidos habituales.
    const def = { w: e.word, pos: e.pos, n: Number.parseInt(s.sense_index, 10) || 99, t: texto };
    // x: acepción excluida por defecto (vulgar, despectiva, sexual u ofensiva).
    if (tags.some((t) => TAGS_EXCLUYENTES.has(t)) || GLOSA_OFENSIVA.test(texto)) def.x = true;
    const registro = tags.filter((t) => TAGS_REGISTRO.has(t));
    const regiones = tags.filter((t) => !TAGS_REGISTRO.has(t) && !TAGS_GRAMATICALES.has(t));
    if (registro.length) def.reg = registro;
    if (regiones.length) def.zona = regiones;
    if (s.topics?.length) def.tema = s.topics;
    if (contieneRespuesta(texto, p)) def.auto = true; // la glosa delata la respuesta
    const clave = `${e.pos}|${texto}`;
    if (!f.defs.has(clave)) f.defs.set(clave, def);
  }
}

// --- Escritura y estadísticas ---
const palabras = [...lexico.keys()].sort((a, b) => a.localeCompare(b, 'es'));
const out = fs.createWriteStream(salida);
const est = {
  conFrecuencia: 0, conDefsYFrecuencia: 0, comunesConDefs: 0, defsExcluidas: 0, soloExcluidas: 0,
  palabras: 0, conDefs: 0, soloFormas: 0, defs: 0, formas: 0,
  defsCortasLimpias: 0, palabrasConPistaDirecta: 0,
  defsAuto: 0, defsRegistro: 0, defsRegionales: 0, defsLargas: 0,
};
const porLongitud = new Map(); // longitud -> [total, con defs]
const listaPalabras = [];

for (const p of palabras) {
  const f = lexico.get(p);
  const defs = [...f.defs.values()].sort((a, b) => a.n - b.n);
  const formas = [...f.formas.values()];
  if (!defs.length && !formas.length) continue; // todas sus glosas eran descartables
  const fr = frecuencias.get(p) ?? 0;
  out.write(JSON.stringify({ p, fr, defs, formas }) + '\n');
  // Lista compacta para el generador: D = tiene acepción propia apta, S = solo como sigla,
  // abreviatura o nombre propio, F = solo forma flexiva.
  const aptas = defs.filter((d) => !d.x);
  const apta = aptas.length > 0;
  const soloSigla = apta && aptas.every((d) => d.pos === 'abbrev' || d.pos === 'name');
  if (apta || formas.length) {
    listaPalabras.push(`${p}\t${fr}\t${!apta ? 'F' : soloSigla && !formas.length ? 'S' : 'D'}`);
    if (!apta) est.soloExcluidas += defs.length ? 1 : 0;
  }
  est.defsExcluidas += defs.filter((d) => d.x).length;

  est.palabras++;
  if (fr) est.conFrecuencia++;
  if (fr && defs.length) est.conDefsYFrecuencia++;
  if (fr >= 100 && defs.length) est.comunesConDefs++;
  est.defs += defs.length;
  est.formas += formas.length;
  if (defs.length) est.conDefs++; else est.soloFormas++;
  let directa = false;
  for (const d of defs) {
    if (d.auto) est.defsAuto++;
    if (d.reg) est.defsRegistro++;
    if (d.zona) est.defsRegionales++;
    if (d.t.length > GLOSA_CORTA) est.defsLargas++;
    if (!d.auto && !d.reg && !d.zona && d.t.length <= GLOSA_CORTA) { est.defsCortasLimpias++; directa = true; }
  }
  if (directa) est.palabrasConPistaDirecta++;
  const l = porLongitud.get(p.length) ?? [0, 0];
  l[0]++;
  if (defs.length) l[1]++;
  porLongitud.set(p.length, l);
}
await new Promise((r) => out.end(r));

console.log(`Entradas leídas del volcado: ${leidas}`);
console.log(`Palabras de crucigrama (${LONG_MIN}-${LONG_MAX} letras): ${est.palabras}`);
console.log(`  con acepciones propias: ${est.conDefs}`);
console.log(`  solo como forma flexiva: ${est.soloFormas}`);
console.log(`Acepciones: ${est.defs}  (media ${(est.defs / est.conDefs).toFixed(2)} por palabra con acepciones)`);
console.log(`  utilizables tal cual (<=${GLOSA_CORTA} car., sin marcas): ${est.defsCortasLimpias}`);
console.log(`  palabras con al menos una así: ${est.palabrasConPistaDirecta}`);
console.log(`  largas (>${GLOSA_CORTA} car.): ${est.defsLargas}`);
console.log(`  que delatan la respuesta: ${est.defsAuto}`);
console.log(`  de registro marcado (vulgar, anticuado, raro...): ${est.defsRegistro}`);
console.log(`  regionales: ${est.defsRegionales}`);
console.log(`  excluidas por vulgares u ofensivas: ${est.defsExcluidas}`);
console.log(`Lecturas como forma flexiva: ${est.formas}`);
const rutaLista = salida.replace(/[^/\\]+$/, 'palabras.tsv');
fs.writeFileSync(rutaLista, listaPalabras.join('\n') + '\n');
console.log(`Escrito ${rutaLista}: ${listaPalabras.length} palabras para el generador`);
console.log(`Con frecuencia de uso conocida: ${est.conFrecuencia}  (con acepciones: ${est.conDefsYFrecuencia})`);
console.log(`  comunes (>=100 apariciones) con acepciones: ${est.comunesConDefs}`);
console.log('Por longitud (letras: palabras / con acepciones):');
for (const [n, [t, c]] of [...porLongitud.entries()].sort((a, b) => a[0] - b[0])) {
  console.log(`  ${String(n).padStart(2)}: ${String(t).padStart(7)} / ${c}`);
}
console.log(`Escrito ${salida} (${(fs.statSync(salida).size / 1048576).toFixed(1)} MB)`);
