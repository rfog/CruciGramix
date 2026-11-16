// Publica el estado de main en la rama «publico», que es la que se sube al repositorio público.
//
// «publico» lleva su propio historial, sin el de main: cada publicación es un commit nuevo encima
// del anterior con el árbol del último commit de main tal cual (lo no confirmado no se publica).
// Así el repositorio público no arrastra versiones viejas de los ficheros ni mensajes de commit
// privados.
//
// Uso: node tools/publicar.mjs "Mensaje del commit" [--subir] [--rama main]
//      node tools/publicar.mjs --ver        (solo muestra qué ha cambiado desde la última vez)
//
// Configuración local (en .git/config, no se publica):
//   git config publico.email  1234567+usuario@users.noreply.github.com   (autor de los commits)
//   git config publico.remoto github                                      (para --subir; por defecto «github»)
// Y, opcionalmente, .publico-prohibido en la raíz (git lo ignora): una expresión regular por línea
// con lo que no debe salir nunca (nombres de equipos, direcciones, rutas). Si alguna aparece en
// algún fichero de texto del árbol, no se publica.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const git = (args, opciones = {}) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opciones }).trimEnd();
const intentar = (args) => { try { return git(args, { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
const fallar = (m) => { console.error(m); process.exit(1); };

const argv = process.argv.slice(2);
const opcion = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
const bandera = (n) => { const i = argv.indexOf(n); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const RAMA = opcion('--rama') ?? 'main';
const SUBIR = bandera('--subir');
const VER = bandera('--ver');
const mensaje = argv.join(' ').trim();

const origen = intentar(['rev-parse', '--verify', `${RAMA}^{commit}`]) || fallar(`No existe la rama ${RAMA}.`);
const arbol = git(['rev-parse', `${origen}^{tree}`]);
const anterior = intentar(['rev-parse', '--verify', 'publico^{commit}']);
if (!anterior) fallar('No existe la rama «publico». Se crea la primera vez a mano (ver docs/publicar.md).');

if (git(['rev-parse', 'publico^{tree}']) === arbol) {
  console.log(`«publico» ya tiene el mismo contenido que ${RAMA}. No hay nada que publicar.`);
  process.exit(0);
}
if (git(['status', '--porcelain', '--untracked-files=no'])) {
  console.log(`Aviso: hay cambios sin confirmar; se publica el último commit de ${RAMA}, no la carpeta.\n`);
}

// Qué cambia respecto a lo publicado, y qué commits de main lo traen (desde la última publicación).
console.log('Ficheros que cambian:');
console.log(git(['diff', '--stat=100', 'publico', origen]).split('\n').map((l) => ` ${l}`).join('\n'));
const ultimo = intentar(['config', 'publico.ultimo']);
const esAncestro = (a, b) => { try { execFileSync('git', ['merge-base', '--is-ancestor', a, b], { stdio: 'ignore' }); return true; } catch { return false; } };
if (ultimo && esAncestro(ultimo, origen)) {
  const log = intentar(['log', '--format=  %h %s', `${ultimo}..${origen}`]);
  if (log) console.log(`\nCommits de ${RAMA} desde la última publicación (para redactar el mensaje):\n${log}`);
}
if (VER) process.exit(0);
if (!mensaje) fallar('\nFalta el mensaje: node tools/publicar.mjs "Qué cambia" [--subir]');

// Comprobación de lo prohibido en todo el árbol (solo ficheros de texto; git grep salta los binarios).
if (fs.existsSync('.publico-prohibido')) {
  const patrones = fs.readFileSync('.publico-prohibido', 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (patrones.length) {
    let hallado = '';
    try { hallado = git(['grep', '-I', '-n', '-i', '-E', ...patrones.flatMap((p) => ['-e', p]), arbol]); } catch { /* sin coincidencias: código 1 */ }
    if (hallado) {
      const lineas = hallado.split('\n');
      fallar(`\nNo se publica: aparece algo de .publico-prohibido.\n${lineas.slice(0, 20).map((l) => `  ${l.slice(41, 220)}`).join('\n')}${lineas.length > 20 ? `\n  … y ${lineas.length - 20} más` : ''}`);
    }
  }
}

// Commit nuevo encima de «publico» con el árbol de main, firmado con el correo público.
const email = intentar(['config', 'publico.email']) || fallar('\nFalta el correo del autor: git config publico.email TU_ID+usuario@users.noreply.github.com');
const nombre = intentar(['config', 'user.name']) || fallar('Falta git config user.name.');
const entorno = { ...process.env, GIT_AUTHOR_NAME: nombre, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: nombre, GIT_COMMITTER_EMAIL: email };
const nuevo = git(['commit-tree', arbol, '-p', anterior, '-F', '-'], { input: `${mensaje}\n`, env: entorno });
git(['update-ref', '-m', `publicar: ${mensaje}`, 'refs/heads/publico', nuevo, anterior]);
git(['config', 'publico.ultimo', origen]);
console.log(`\n«publico» -> ${nuevo.slice(0, 7)} ${mensaje}`);

if (SUBIR) {
  const remoto = intentar(['config', 'publico.remoto']) || 'github';
  execFileSync('git', ['push', remoto, 'publico:main'], { stdio: 'inherit' });
} else {
  console.log(`Para subirlo: git push ${intentar(['config', 'publico.remoto']) || 'github'} publico:main`);
}
