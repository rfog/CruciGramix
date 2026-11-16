// Crea un zip con el código fuente y los datos, listo para pasárselo a otra persona:
// paquete/CruciGramix-fuente.zip. Dentro va todo lo versionado (tal como está ahora en la
// carpeta, con los cambios sin confirmar), incluidos el paquete de palabras y la colección.
// Quien lo reciba solo tiene que ejecutar el lanzador de su sistema: CruciGramix.bat (Windows),
// CruciGramix.command (macOS) o CruciGramix.sh (Linux). El zip se crea en Windows y no guarda
// el permiso de ejecución, por eso LEEME.txt explica cómo arrancarlos con «sh».
//
// Uso: npm run paquete
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const NOMBRE = 'CruciGramix';
const salida = path.resolve('paquete');
const raiz = path.join(salida, NOMBRE);
const zip = path.join(salida, `${NOMBRE}-fuente.zip`);

if (!fs.existsSync('public/datos/lexico.json')) {
  console.error('Falta public/datos/lexico.json. Ejecuta antes: npm run datos');
  process.exit(1);
}

fs.rmSync(salida, { recursive: true, force: true });
// Versionados y también los nuevos aún sin añadir a git (pero no los ignorados ni .claude/).
const archivos = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\0').filter((a) => a && !a.startsWith('.claude/'));
let n = 0;
for (const a of archivos) {
  if (!fs.existsSync(a)) continue; // borrado sin confirmar
  fs.mkdirSync(path.dirname(path.join(raiz, a)), { recursive: true });
  fs.copyFileSync(a, path.join(raiz, a));
  n++;
}
for (const carpeta of ['public/datos', 'public/coleccion']) {
  if (!fs.existsSync(carpeta)) continue;
  fs.cpSync(carpeta, path.join(raiz, carpeta), { recursive: true });
  n += fs.readdirSync(carpeta).length;
}

// tar de Windows (bsdtar) crea zip con -a; el de Git Bash no, por eso se llama por su ruta.
const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\Windows', 'System32', 'tar.exe') : 'tar';
execFileSync(tar, ['-a', '-c', '-f', zip, '-C', salida, NOMBRE], { stdio: 'inherit' });
fs.rmSync(raiz, { recursive: true, force: true });
console.log(`${zip}  (${n} archivos, ${(fs.statSync(zip).size / 1048576).toFixed(1)} MB)`);
