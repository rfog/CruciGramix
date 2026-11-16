// Extrae de Wikiquote en español las citas que sirven como texto de un damero y las deja en
// public/datos/citas.json, que la app carga al componer.
//
// Solo se toman citas de autores fallecidos hace más de 80 años (según su ficha), de la sección
// de citas propias (no las «citas sobre» el autor) y de una longitud adecuada.
//
// Entrada: el volcado descomprimido. Para obtenerlo:
//   curl -L -o data/wikiquote/eswikiquote.xml.bz2 https://dumps.wikimedia.org/eswikiquote/latest/eswikiquote-latest-pages-articles.xml.bz2
//   bzip2 -dk data/wikiquote/eswikiquote.xml.bz2
//
// Uso: node tools/extraer-citas.mjs [--entrada data/wikiquote/eswikiquote.xml] [--salida public/datos/citas.json]
//        [--min 60] [--max 260] [--hasta 1945] [--por-autor 40]
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
    const [k, ...v] = a.trim().split(/\s+/);
    return [k, v.join(' ') || true];
  }),
);
const ENTRADA = args.entrada ?? 'data/wikiquote/eswikiquote.xml';
const SALIDA = args.salida ?? 'public/datos/citas.json';
const MIN = Number(args.min ?? 60), MAX = Number(args.max ?? 260);
const HASTA = Number(args.hasta ?? new Date().getFullYear() - 81);
const POR_AUTOR = Number(args['por-autor'] ?? 40);

if (!fs.existsSync(ENTRADA)) {
  console.error(`No está ${ENTRADA}. Descarga y descomprime el volcado (instrucciones al principio de este archivo).`);
  process.exit(1);
}

const desXml = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

// Texto de wiki a texto llano.
function limpiar(t) {
  return t
    .replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/<ref[^>]*>[\s\S]*$/, '')
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:[^\s\]]*\s*([^\]]*)\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

const nLetras = (t) => (t.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) ?? []).length;
// Secciones que ya no son citas del propio autor.
const FIN = /^==+\s*(citas?\s+sobre|sobre\b|acerca|referencias|v[ée]ase|bibliograf|enlaces|notas|atribuid|err[óo]ne|ap[óo]crif|dudos)/i;

const xml = fs.readFileSync(ENTRADA, 'utf8');
const citas = [];
let autores = 0, paginas = 0;
const vistas = new Set();
for (const pag of xml.split('<page>').slice(1)) {
  if (!pag.includes('<ns>0</ns>')) continue;
  paginas++;
  const ini = pag.indexOf('<text');
  if (ini < 0) continue;
  const texto = desXml(pag.slice(pag.indexOf('>', ini) + 1, pag.indexOf('</text>')));
  if (!/\{\{\s*Ficha de autor/i.test(texto)) continue;
  const ano = Number(texto.match(/\|\s*año fallecimiento\s*=\s*(\d{1,4})\b/)?.[1]);
  if (!ano || ano > HASTA || /\|\s*año fallecimiento\s*=\s*\d+\s*a\.?\s*C/i.test(texto) === false && ano < 0) continue;
  const autor = limpiar(texto.match(/\|\s*título\s*=\s*([^\n|]+)/)?.[1] ?? '') || desXml(pag.match(/<title>([^<]+)<\/title>/)?.[1] ?? '');
  if (!autor) continue;

  const propias = [];
  let dentro = false;
  for (const linea of texto.split('\n')) {
    if (/^==/.test(linea)) {
      if (FIN.test(linea)) { if (dentro) break; continue; }
      if (/^==\s*citas/i.test(linea)) dentro = true;
      continue;
    }
    if (!dentro || !/^\*\s*[^*:]/.test(linea)) continue;
    const m = linea.match(/«([\s\S]+)»/);
    if (!m) continue;
    const cita = limpiar(m[1]);
    // Fuera las citas retocadas (corchetes, puntos de omisión), con cifras o con restos de marcado.
    if (/[[\]{}|<>=…\d]|\.\.\./.test(cita) || /«|»/.test(cita)) continue;
    const n = nLetras(cita);
    if (n < MIN || n > MAX) continue;
    const clave = cita.toLowerCase().replace(/[^a-záéíóúüñ]/g, '').slice(0, 60);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    // (La obra no se guarda: deducirla de la referencia da demasiados errores.)
    propias.push([cita, autor]);
  }
  if (!propias.length) continue;
  autores++;
  // Tope por autor, para que los muy citados no copen la colección: se toman repartidas.
  const paso = Math.max(1, propias.length / POR_AUTOR);
  for (let i = 0; i < propias.length && Math.floor(i / paso) < POR_AUTOR; i += paso) citas.push(propias[Math.floor(i)]);
}

fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
fs.writeFileSync(SALIDA, JSON.stringify({ v: 1, generado: new Date().toISOString().slice(0, 10), fuente: 'Wikiquote en español (ver ATRIBUCIONES.md)', licencia: 'CC BY-SA 4.0', citas }));
const tramos = [[60, 110], [110, 170], [170, 261]].map(([a, b]) => citas.filter((c) => nLetras(c[0]) >= a && nLetras(c[0]) < b).length);
console.log(`Páginas: ${paginas}. Autores fallecidos hasta ${HASTA} con citas válidas: ${autores}.`);
console.log(`Citas: ${citas.length} (cortas ${tramos[0]}, medias ${tramos[1]}, largas ${tramos[2]})`);
console.log(`Escrito ${SALIDA} (${(fs.statSync(SALIDA).size / 1024).toFixed(0)} KB)`);
