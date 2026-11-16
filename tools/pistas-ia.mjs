// Reescribe las acepciones del léxico como pistas de crucigrama con un modelo local
// servido por LM Studio (API compatible con OpenAI).
//
// Es incremental: cada acepción se identifica por un hash de palabra + glosa y el resultado
// se añade a data/pistas.jsonl. Al volver a ejecutarlo (por ejemplo tras actualizar el
// Wikcionario) solo se procesan las acepciones nuevas o cambiadas. Se puede interrumpir
// y reanudar sin perder nada.
//
// Uso: node tools/pistas-ia.mjs [--url http://localhost:1234/v1] [--modelo id]
//        [--lote 20] [--limite N] [--min-letras N] [--max-letras N] [--min-frec N] [--razonar none|low|medium|high]
//        [--max-acep 4] [--muestra] [--repesca] [--lexico ruta] [--salida ruta]
//
// Con --repesca no se procesa lo pendiente sino lo que ya falló: las acepciones que otro
// modelo dejó sin pista (vacía) o cuyas respuestas se rechazaron. Sirve para darles una
// segunda oportunidad con un modelo distinto (--modelo). Cada modelo las intenta una sola vez.
//
// Ctrl+C termina el lote en curso, guarda y sale. Cada lote se escribe en disco al acabar,
// así que un corte brusco pierde como mucho el lote que estaba en marcha.

import fs from 'node:fs';
import readline from 'node:readline';
import crypto from 'node:crypto';
import { contieneRespuesta } from './texto.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
    const [k, ...v] = a.trim().split(/\s+/);
    return [k, v.join(' ') || true];
  }),
);
const URL_BASE = (args.url ?? 'http://localhost:1234/v1').replace(/\/$/, '');
const LOTE = Number(args.lote ?? 20);
const LIMITE = args.limite ? Number(args.limite) : Infinity;
const MAX_LETRAS = args['max-letras'] ? Number(args['max-letras']) : Infinity;
const MIN_LETRAS = args['min-letras'] ? Number(args['min-letras']) : 0;
const MAX_ACEP = args['max-acep'] !== undefined ? Number(args['max-acep']) : 4; // 0 = todas
const MIN_FREC =args['min-frec'] ? Number(args['min-frec']) : 0;
const LEXICO = args.lexico ?? 'data/lexico.jsonl';
const SALIDA = args.salida ?? 'data/pistas.jsonl';
const RAZONAR = args.razonar ?? 'none';
const REPESCA = !!args.repesca;
const PISTA_MAX = 60;

const SISTEMA = `Eres redactor de crucigramas en español para una revista de pasatiempos.
Recibirás una lista JSON de elementos {id, palabra, categoria, definicion}. Para cada uno escribe una pista de crucigrama cuya solución sea "palabra", basada SOLO en el sentido que da "definicion". Cada elemento es independiente de los demás.
Reglas:
- Fidelidad ante todo: la pista debe describir exactamente el mismo significado que la definición. Puedes omitir detalles, pero no inventarlos: no añadas datos que no estén en la definición, no cambies a otro sentido más conocido de la palabra y no sustituyas un término por otro que no sea sinónimo estricto. Ante la duda, limítate a acortar la definición.
- Breve: como máximo ${PISTA_MAX} caracteres, idealmente entre 2 y 7 palabras. Si la definición ya es breve y buena, mejórala o déjala.
- No uses la palabra solución ni ninguna palabra de su misma familia o raíz.
- Estilo de revista de pasatiempos: directa, natural, sin punto final, sin nombres científicos ni paréntesis. Evita fórmulas de diccionario como "Acción y efecto de", "Perteneciente o relativo a", "Dícese de".
- La pista debe poder sustituir a la solución, con la misma categoría, género y número: si la solución es un sustantivo singular, la pista es un sintagma nominal singular; si es un verbo en infinitivo, empieza por un infinitivo; si es un adjetivo, es un adjetivo o empieza por "Que..." o "De...".
- Si el sentido es regional, anticuado o técnico, puedes indicarlo de forma breve ("En Chile, ...").
- Solo si la definición es incomprensible o no describe ningún significado, devuelve la pista como cadena vacía.
Ejemplos:
gato (sustantivo): "Animal carnívoro de la familia de los felinos, domesticado como animal de compañía" -> "Felino doméstico"
abarcar (verbo): "Ceñir con los brazos o con la mano alguna cosa" -> "Rodear con los brazos"
abacial (adjetivo): "Perteneciente o relativo al abad, a la abadesa o a la abadía" -> "Propio de un monasterio"
Responde únicamente con JSON: {"pistas":[{"id":"...","pista":"..."}]}`;

const CATEGORIA = {
  noun: 'sustantivo', verb: 'verbo', adj: 'adjetivo', adv: 'adverbio', name: 'nombre propio',
  intj: 'interjección', abbrev: 'sigla o abreviatura', pron: 'pronombre', num: 'numeral', participle: 'participio',
};

const ESQUEMA = {
  type: 'json_schema',
  json_schema: {
    name: 'pistas',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        pistas: {
          type: 'array',
          items: {
            type: 'object',
            properties: { id: { type: 'string' }, pista: { type: 'string' } },
            required: ['id', 'pista'],
          },
        },
      },
      required: ['pistas'],
    },
  },
};

const clave = (p, t) => crypto.createHash('sha1').update(`${p}|${t}`).digest('hex').slice(0, 16);

async function leerLineas(ruta, fn) {
  if (!fs.existsSync(ruta)) return;
  const rl = readline.createInterface({ input: fs.createReadStream(ruta), crlfDelay: Infinity });
  for await (const l of rl) {
    if (!l) continue;
    try { fn(JSON.parse(l)); } catch { /* línea truncada por una interrupción: se ignora */ }
  }
}

// 1. Modelo.
let modelo = args.modelo;
if (!modelo) {
  let r;
  try { r = await fetch(`${URL_BASE}/models`); } catch (e) {
    console.error(`No hay respuesta de LM Studio en ${URL_BASE}. Arranca el servidor local y carga un modelo.`);
    process.exit(1);
  }
  modelo = (await r.json()).data?.find((m) => !/embed/i.test(m.id))?.id;
  if (!modelo) { console.error('LM Studio no tiene ningún modelo cargado.'); process.exit(1); }
}
console.log(`Modelo: ${modelo}`);

// 2. Lo ya hecho. Una acepción está resuelta si tiene pista (aunque sea vacía) o si el modelo
// ha dado ya MAX_RECHAZOS respuestas inválidas para ella. Las líneas escritas en una repesca
// llevan «rep» y no cuentan como rechazos de la pasada normal.
const MAX_RECHAZOS = 2;
const hechas = new Set();
const rechazos = new Map();
const conPista = new Set();   // tienen una pista válida de algún modelo
const falladas = new Set();   // quedaron vacías o con algún rechazo
const repescadas = new Set(); // ya intentadas en repesca por este mismo modelo
await leerLineas(SALIDA, (r) => {
  if (r.rep === modelo) repescadas.add(r.k);
  if (typeof r.pista === 'string') {
    hechas.add(r.k);
    if (r.pista) conPista.add(r.k); else falladas.add(r.k);
  } else {
    falladas.add(r.k);
    if (r.rep) return;
    const n = (rechazos.get(r.k) ?? 0) + 1;
    rechazos.set(r.k, n);
    if (n >= MAX_RECHAZOS) hechas.add(r.k);
  }
});
// Si un corte dejó la última línea a medias, se cierra para que la siguiente no se pegue a ella.
if (fs.existsSync(SALIDA)) {
  const tam = fs.statSync(SALIDA).size;
  if (tam > 0) {
    const fd = fs.openSync(SALIDA, 'r');
    const ultimo = Buffer.alloc(1);
    fs.readSync(fd, ultimo, 0, 1, tam - 1);
    fs.closeSync(fd);
    if (ultimo[0] !== 10) fs.appendFileSync(SALIDA, '\n');
  }
}

// 3. Lo pendiente (o, en repesca, lo fallado que este modelo aún no ha intentado).
const pendientes = [];
let totalDefs = 0;
await leerLineas(LEXICO, (f) => {
  if (f.p.length > MAX_LETRAS || f.p.length < MIN_LETRAS) return;
  if ((f.fr ?? 0) < MIN_FREC) return;
  // Fuera: pistas fijas de palabras gramaticales y acepciones excluidas (vulgares, ofensivas).
  // De las restantes solo las primeras de cada palabra, que son los sentidos habituales.
  const aptas = f.defs.filter((d) => !d.fija && !d.x);
  for (const d of MAX_ACEP ? aptas.slice(0, MAX_ACEP) : aptas) {
    totalDefs++;
    const k = clave(f.p, d.t);
    const toca = REPESCA ? falladas.has(k) && !conPista.has(k) && !repescadas.has(k) : !hechas.has(k);
    if (toca) pendientes.push({ k, p: f.p, w: d.w, pos: d.pos, t: d.t, fr: f.fr ?? 0 });
  }
});
// Primero las palabras más usadas: son las que el generador elegirá antes.
// Con --muestra el orden es pseudoaleatorio pero estable, para comparar modelos sobre lo mismo.
if (args.muestra) pendientes.sort((a, b) => (a.k < b.k ? -1 : 1));
else pendientes.sort((a, b) => b.fr - a.fr || a.p.length - b.p.length);
const cola = pendientes.slice(0, LIMITE);
if (REPESCA) console.log(`Repesca: ${pendientes.length} acepciones sin pista que este modelo no ha intentado. En esta pasada: ${cola.length}.`);
else console.log(`Acepciones: ${totalDefs}. Ya hechas: ${totalDefs - pendientes.length}. Pendientes: ${pendientes.length}. En esta pasada: ${cola.length}.`);
if (!cola.length) process.exit(0);

async function pedir(lote) {
  const r = await fetch(`${URL_BASE}/chat/completions`, {
    method: 'POST',
    signal: AbortSignal.timeout(180_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: modelo,
      temperature: 0.4,
      // Sin razonamiento: en esta tarea multiplica el tiempo por lote sin mejorar el resultado.
      reasoning_effort: RAZONAR,
      max_tokens: 60 * lote.length + 200 + (RAZONAR === 'none' ? 0 : 6000),
      response_format: ESQUEMA,
      messages: [
        { role: 'system', content: SISTEMA },
        { role: 'user', content: JSON.stringify(lote.map((x) => ({ id: x.k, palabra: x.w, categoria: CATEGORIA[x.pos] ?? x.pos, definicion: x.t }))) },
      ],
    }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const texto = (await r.json()).choices?.[0]?.message?.content ?? '';
  const json = JSON.parse(texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1));
  return new Map((json.pistas ?? []).map((x) => [x.id, String(x.pista ?? '').trim().replace(/\.$/, '')]));
}

// 4. Bucle por lotes.
let ok = 0, vacias = 0, rechazadas = 0, fallos = 0, parar = false, procesadas = 0;
process.on('SIGINT', () => {
  if (parar) process.exit(130); // segundo Ctrl+C: salir ya
  parar = true;
  process.stdout.write('\nInterrupción pedida: termino el lote en curso y salgo...\n');
});
const t0 = Date.now();
for (let i = 0; i < cola.length && !parar; i += LOTE) {
  const lote = cola.slice(i, i + LOTE);
  let res;
  try {
    res = await pedir(lote);
    // Un lote que vuelve mayoritariamente vacío suele ser un fallo del modelo con el lote,
    // no un juicio sobre cada definición: se repite en trozos pequeños.
    const vaciasLote = lote.filter((x) => res.get(x.k) === '').length;
    if (lote.length > 5 && vaciasLote > lote.length / 2) {
      res = new Map();
      for (let j = 0; j < lote.length; j += 5) for (const [k, v] of await pedir(lote.slice(j, j + 5))) res.set(k, v);
    }
  } catch (e) {
    fallos++;
    console.error(`Lote ${i / LOTE + 1} fallido: ${e.message}`);
    if (fallos >= 5) { console.error('Demasiados fallos seguidos; se detiene. Lo hecho está guardado.'); break; }
    await new Promise((r) => setTimeout(r, 5000 * fallos)); // el lote se reintentará en la próxima ejecución
    continue;
  }
  fallos = 0;
  let lineas = '';
  for (const x of lote) {
    const pista = res.get(x.k);
    // Sin respuesta, demasiado larga o que delata la solución: se anota el rechazo. Tras
    // MAX_RECHAZOS la acepción se da por imposible para la IA y no se vuelve a pedir.
    // Cada línea guarda el modelo (m) y, en repesca, la marca de que este ya lo intentó (rep).
    const marca = REPESCA ? { m: modelo, rep: modelo } : { m: modelo };
    if (pista === undefined || pista.length > PISTA_MAX || contieneRespuesta(pista, x.p)) {
      rechazadas++;
      lineas += JSON.stringify({ k: x.k, p: x.p, rech: 1, ...marca }) + '\n';
      continue;
    }
    if (pista === '') vacias++; else ok++;
    lineas += JSON.stringify({ k: x.k, p: x.p, pista, ...marca }) + '\n';
  }
  fs.appendFileSync(SALIDA, lineas); // escritura síncrona: el lote queda en disco antes de seguir
  procesadas = Math.min(i + LOTE, cola.length);
  const seg = (Date.now() - t0) / 1000;
  const resto = (cola.length - procesadas) * (seg / procesadas);
  const quedan = resto >= 5400 ? `${(resto / 3600).toFixed(1)} h` : `${(resto / 60).toFixed(0)} min`;
  process.stdout.write(`\r${procesadas}/${cola.length}  ${(procesadas / seg).toFixed(1)} def/s  quedan ~${quedan}   `);
}
if (REPESCA) console.log(`\nRepesca: ${ok} pistas recuperadas. Siguen sin pista: ${vacias + rechazadas}. Sin intentar todavía: ${pendientes.length - ok - vacias - rechazadas}.`);
else console.log(`\nPistas guardadas: ${ok}. Sin pista posible: ${vacias}. Rechazadas: ${rechazadas}. Pendientes para otra ejecución: ${pendientes.length - ok - vacias}.`);
