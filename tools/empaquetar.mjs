// Genera el paquete de datos de la app: las palabras que usa el generador con sus pistas.
//
// Para cada palabra reúne hasta 4 pistas: la de la IA (data/pistas.jsonl) si existe y, si no,
// la acepción del Wikcionario recortada. Las formas flexivas (plurales, conjugaciones) toman
// la pista de su palabra base y le añaden la forma entre paréntesis.
//
// Uso: node tools/empaquetar.mjs [--min-frec 300] [--salida public/datos/lexico.json]

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import crypto from 'node:crypto';
import { normalizar, contieneRespuesta } from './texto.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
    const [k, ...v] = a.trim().split(/\s+/);
    return [k, v.join(' ') || true];
  }),
);
const MIN_FREC = Number(args['min-frec'] ?? 300);
const SALIDA = args.salida ?? 'public/datos/lexico.json';
const MAX_PISTAS = 4;
const LARGO_MAX = 100;

const clave = (p, t) => crypto.createHash('sha1').update(`${p}|${t}`).digest('hex').slice(0, 16);

// Pistas de la IA, si ya hay alguna.
const ia = new Map();
if (fs.existsSync('data/pistas.jsonl')) {
  for (const l of fs.readFileSync('data/pistas.jsonl', 'utf8').split('\n')) {
    if (!l) continue;
    try { const r = JSON.parse(l); if (r.pista) ia.set(r.k, r.pista); } catch { /* línea truncada */ }
  }
}

// Recorta una acepción del Wikcionario para usarla como pista cuando no hay pista de la IA.
function recortar(t) {
  let s = t.replace(/^\([^)]*\)\s*/, ''); // nombre científico o acotación inicial
  const punto = s.search(/\.\s/);
  if (punto > 20) s = s.slice(0, punto);
  s = s.replace(/\.$/, '');
  if (s.length > LARGO_MAX) {
    const coma = s.lastIndexOf(',', LARGO_MAX);
    s = coma > 40 ? s.slice(0, coma) : s.slice(0, LARGO_MAX).replace(/\s+\S*$/, '') + '…';
  }
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

// «Primera persona del singular (yo) del futuro de indicativo de acercar.» -> «1.ª pers. sing. fut. ind.»
function abreviarForma(t, lema) {
  let s = t.replace(/\([^)]*\)/g, ' ').replace(/\.$/, '');
  const i = s.toLowerCase().lastIndexOf(` de ${lema.toLowerCase()}`);
  if (i > 0) s = s.slice(0, i);
  s = s
    .replace(/^Forma (del|de la|de)\s+/i, '')
    .replace(/Primera persona/gi, '1.ª pers.').replace(/Segunda persona/gi, '2.ª pers.').replace(/Tercera persona/gi, '3.ª pers.')
    .replace(/del singular/gi, 'sing.').replace(/del plural/gi, 'pl.')
    .replace(/del presente/gi, 'pres.').replace(/del pretérito imperfecto/gi, 'imperf.')
    .replace(/del pretérito perfecto simple/gi, 'pret.').replace(/del pretérito indefinido/gi, 'pret.').replace(/del pretérito/gi, 'pret.')
    .replace(/del futuro/gi, 'fut.').replace(/del condicional/gi, 'cond.').replace(/del imperativo/gi, 'imper.')
    .replace(/de indicativo/gi, 'ind.').replace(/de subjuntivo/gi, 'subj.')
    .replace(/\s+/g, ' ').trim();
  return s.toLowerCase().startsWith('participio') ? 'participio' : s;
}

// --- Primera pasada: pistas propias de cada palabra y sus formas ---
const propias = new Map(); // palabra -> pistas de sus acepciones
const fichas = [];         // palabras que entran en el paquete
let conIA = 0, recortadas = 0;
const rl = readline.createInterface({ input: fs.createReadStream('data/lexico.jsonl'), crlfDelay: Infinity });
for await (const l of rl) {
  if (!l) continue;
  const f = JSON.parse(l);
  const aptas = f.defs.filter((d) => !d.x && !d.fija);
  const pistas = [];
  for (const d of aptas) {
    if (pistas.length >= MAX_PISTAS) break;
    let p = ia.get(clave(f.p, d.t));
    if (p) conIA++;
    else {
      if (d.auto) continue; // la glosa delata la respuesta y no hay pista de la IA que la sustituya
      p = recortar(d.t);
      if (!p || contieneRespuesta(p, f.p)) continue;
      recortadas++;
    }
    if (!pistas.includes(p)) pistas.push(p);
  }
  if (!pistas.length) { // palabra gramatical: su pista fija solo si no hay nada mejor
    const fija = f.defs.find((d) => d.fija);
    if (fija) pistas.push(fija.t);
  }
  if (pistas.length) propias.set(f.p, pistas);
  if (f.fr >= MIN_FREC) {
    const soloSigla = aptas.length > 0 && aptas.every((d) => d.pos === 'abbrev' || d.pos === 'name') && !f.formas.length;
    // Grafía con tildes de la primera acepción, para mostrar la palabra fuera de la cuadrícula
    // (lista de la sopa de letras). Solo se guarda si difiere de la forma normalizada.
    const w = (aptas[0] ?? f.defs[0])?.w?.toUpperCase();
    fichas.push({ p: f.p, fr: f.fr, tipo: !aptas.length ? 'F' : soloSigla ? 'S' : 'D', formas: f.formas, w: w && w !== f.p && !/[^A-ZÑÁÉÍÓÚÜ]/.test(w) ? w : undefined });
  }
}

// --- Segunda pasada: completar con pistas derivadas de la palabra base ---
const palabras = [];
let sinPista = 0, soloDerivadas = 0;
for (const f of fichas) {
  const pistas = [...(propias.get(f.p) ?? [])];
  const propiasN = pistas.length;
  const lemas = new Set();
  for (const fo of f.formas) {
    if (pistas.length >= MAX_PISTAS || lemas.size >= 2) break;
    const lema = normalizar(fo.de);
    if (!lema || lema === f.p || lemas.has(lema)) continue;
    const base = propias.get(lema)?.[0];
    if (!base || contieneRespuesta(base, f.p)) continue;
    lemas.add(lema);
    pistas.push(`${base} (${abreviarForma(fo.t, fo.de)})`);
  }
  if (!pistas.length) { sinPista++; continue; }
  if (!propiasN) soloDerivadas++;
  // Con pista propia (aunque sea la fija de una palabra gramatical) cuenta como palabra plena.
  const ficha = [f.p, f.fr, propiasN && f.tipo === 'F' ? 'D' : f.tipo, pistas];
  if (f.w) ficha.push(f.w);
  palabras.push(ficha);
}

fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
fs.writeFileSync(SALIDA, JSON.stringify({
  v: 1, generado: new Date().toISOString().slice(0, 10),
  fuente: 'Wikcionario en español, frecuencias de FrequencyWords y pistas redactadas por IA a partir del Wikcionario (ver ATRIBUCIONES.md)',
  licencia: 'CC BY-SA 4.0', palabras,
}));
console.log(`Palabras con frecuencia >= ${MIN_FREC}: ${fichas.length}`);
console.log(`  en el paquete: ${palabras.length}  (solo con pista derivada de su palabra base: ${soloDerivadas})`);
console.log(`  descartadas por no tener ninguna pista utilizable: ${sinPista}`);
console.log(`Pistas de acepciones: ${conIA} de la IA, ${recortadas} recortadas del Wikcionario`);
console.log(`Escrito ${SALIDA} (${(fs.statSync(SALIDA).size / 1048576).toFixed(1)} MB)`);
