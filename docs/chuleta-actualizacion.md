# Chuleta: actualizar diccionario, definiciones y citas

Comandos para PowerShell, desde la raíz del proyecto. Lo que generan va a `data/` (fuera del
repositorio, salvo `data/pistas.jsonl`) y a `public/datos/` y `public/coleccion/`, que sí están
en el repositorio. Para empezar desde cero, ver el [README](../README.md).

## 1. Bajar el volcado nuevo del Wikcionario

Kaikki.org regenera el volcado del Wikcionario en español cada pocos días. Con `-z`, curl
solo lo descarga si es más reciente que el que tenemos (usa la fecha del fichero local).

```powershell
curl.exe -L -z data/eswiktionary.jsonl.gz -o data/eswiktionary.jsonl.gz https://kaikki.org/eswiktionary/raw-wiktextract-data.jsonl.gz
```

Usa `curl.exe`, no `curl`: en Windows PowerShell 5.1, `curl` es un alias de
`Invoke-WebRequest` y no entiende estas opciones.

Para ver la fecha del volcado publicado sin bajarlo:

```powershell
curl.exe -sI https://kaikki.org/eswiktionary/raw-wiktextract-data.jsonl.gz
```

(mira `Last-Modified` y `Content-Length`).

### Frecuencias (casi nunca hace falta)

`data/frecuencias.txt` es la lista de OpenSubtitles 2018 de FrequencyWords. Es estática; solo
hay que bajarla si se ha borrado:

```powershell
curl.exe -L -o data/frecuencias.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_full.txt
```

## 2. Regenerar el léxico

Lee el volcado y las frecuencias y escribe `data/lexico.jsonl` y `data/palabras.tsv`.

```powershell
node tools/extraer-lexico.mjs
```

## 3. Pistas de la IA para lo nuevo

Arranca antes el servidor de LM Studio (`http://localhost:1234`) con el modelo cargado.

Cada acepción se identifica por un hash de palabra + glosa, así que la pasada solo procesa las
acepciones nuevas o cuyo texto ha cambiado; lo ya hecho se conserva en `data/pistas.jsonl`.
Se puede cortar con Ctrl+C y reanudar.

```powershell
node tools/pistas-ia.mjs --modelo openai/gpt-oss-120b
```

Al arrancar dice cuántas hay pendientes. Si se quiere solo contar sin gastar tiempo, `--limite 0`.

## 4. Repesca de las fallidas con otro modelo

Vuelve a pedir, con otro modelo, las acepciones que quedaron vacías o rechazadas. Cada modelo
las intenta una sola vez, así que repetirlo con el mismo modelo no hace nada nuevo.

```powershell
node tools/pistas-ia.mjs --repesca --modelo google/gemma-4-26b-a4b-qat
```

## 5. Empaquetar los datos de la app

Escribe `public/datos/lexico.json` con las palabras y sus pistas (las de la IA y, donde no
hay, la acepción del Wikcionario recortada).

```powershell
npm run datos
```

## 6. Probar y publicar

```powershell
npm run dev
```

```powershell
npm run build
```

Opcional, para ver que el generador sigue componiendo bien con el léxico nuevo:

```powershell
node tools/generar.mjs --filas 10 --modo negros
```

## 7. Colección de crucigramas

Compone crucigramas sin el límite de tiempo del móvil y los añade a `public/coleccion/`, que
la app sirve tal cual y `npm run build` copia a `dist/`. Cada ejecución hace **un solo tamaño y
modo**; para otro tamaño se vuelve a ejecutar con ese tamaño. Usa las pistas del paquete, así
que va después de `npm run datos`.

```powershell
node tools/coleccion.mjs --tamano 15x15 --modo negros --cantidad 14
```

```powershell
node tools/coleccion.mjs --tamano 12x12 --modo barras --cantidad 6 --tiempo 60
```

- `--tiempo`: segundos por crucigrama; 300 por defecto y 1200 como máximo, porque más tiempo
  no mejora (medido: 15×15 da 16,0 % de negras con 5 min, 15,1 % con 20 min y 15,0 % con 1 h).
- Se componen varios a la vez, uno por hilo lógico menos dos (`--hilos N` para cambiarlo).
  Con 14 a la vez cada uno tiene medio núcleo: una tanda de 14 tarda lo mismo que uno solo.
- Se puede cortar con Ctrl+C: los terminados quedan guardados.
- No conviene empezar la colección de cero (borrar `public/coleccion`): los resueltos se apuntan
  por número, en cada dispositivo y en el servicio compartido del NAS, así que una colección
  nueva heredaría esas marcas. Mejor ir añadiendo.

## 7 bis. Colección de sumsudokus

Los sumsudokus (killer) solo existen como colección: se componen aquí y se añaden a
`public/sumas/indice.json`, todos en ese fichero. Los sudokus normales no hacen falta: se
componen en el propio dispositivo. Es independiente de los pasos anteriores (no usa el léxico).

```powershell
node tools/coleccion-sumas.mjs --facil 20 --medio 20
```

- Se indica cuántos de cada nivel; se puede pedir solo uno (`--medio 30`).
- Tarda un par de segundos: cada uno lleva milisegundos.
- Cada uno se comprueba antes de guardarlo (que se resuelve razonando en su nivel, con solución
  única) y no se repite ninguno de los que ya hay. La numeración sigue a la existente.
- Fácil: jaulas de hasta 3 casillas y 8 números puestos. Medio: jaulas de hasta 5 casillas,
  4 números puestos, y pide la regla del 45. Se cambia en `CONF`, al principio de `src/sumas.mjs`.
- Como en los crucigramas, mejor no empezar de cero: los resueltos se apuntan por número.
- Si se cambia la dificultad, se pueden rehacer los que ya hay sin tocar los resueltos (sus
  números se ven en `https://<nas>:5543/api/resueltos`, en `sumas`):

  ```powershell
  node tools/coleccion-sumas.mjs --rehacer --conservar s0001,s0002
  ```

Para probar el generador (comprueba la solución única con una vuelta atrás aparte y mide):

```powershell
node tools/sumas.mjs --cantidad 20 --ver
```

Después, publicar en el NAS (paso 10), confirmar en git y, si se quiere, en el repositorio
público (paso 11):

```powershell
git add public/sumas public/coleccion
```

```powershell
git commit -m "Colección: más sumsudokus"
```

```powershell
git push origin main
```

## 8. Citas de Wikiquote (dameros)

Los dameros toman sus textos de `public/datos/citas.json`, que sale del volcado de Wikiquote
en español. Wikimedia lo regenera dos veces al mes; las citas de autores clásicos cambian poco,
así que basta con actualizarlo de tarde en tarde. Es independiente de los pasos anteriores.

Bajar el volcado (13 MB; con `-z` solo si es más reciente que el que hay):

```powershell
curl.exe -L --create-dirs -z data/wikiquote/eswikiquote.xml.bz2 -o data/wikiquote/eswikiquote.xml.bz2 https://dumps.wikimedia.org/eswikiquote/latest/eswikiquote-latest-pages-articles.xml.bz2
```

Descomprimirlo (66 MB). Windows no trae `bzip2`; se usa el de Git:

```powershell
& "C:\Program Files\Git\mingw64\bin\bzip2.exe" -dkf data/wikiquote/eswikiquote.xml.bz2
```

Extraer las citas:

```powershell
node tools/extraer-citas.mjs
```

Al terminar dice cuántas hay de cada longitud. Opciones: `--min 60` y `--max 260` (letras de
la cita), `--hasta 1945` (año de fallecimiento más reciente admitido; por defecto, hace 81 años)
y `--por-autor 40` (tope de citas por autor).

Las citas ya usadas se apuntan en cada dispositivo por el comienzo del texto, así que regenerar
el archivo no hace que se repitan.

## 9. Paquete para pasar a otras personas

Crea `paquete/CruciGramix-fuente.zip` con el código y los datos (palabras, colección y
citas) tal como estén en la carpeta. Va después de todo lo anterior, para que lleve los datos al día.

```powershell
npm run paquete
```

## 10. Publicar en el NAS (Docker)

Compila y copia la app (con los datos y las colecciones de crucigramas y sumsudokus) a la
carpeta del proyecto de Docker, junto con el servicio de resueltos compartidos (`api/`). Para
colecciones nuevas o cambios en la app no hace falta tocar nada en el NAS. Solo si cambian
`nginx.conf`, el certificado, `compose.yaml` o el servicio (el guion avisa) hay que volver a
crear el proyecto en Container Manager (Acción › Limpiar y Acción › Crear). El destino y el
certificado se leen de `deploy/nas/local.psd1`; detalles en
[despliegue-docker.md](despliegue-docker.md).

```powershell
.\publish-nas.ps1
```

## 11. Publicar en el repositorio público

Después de confirmar en `main` los cambios (y los datos nuevos), se pasan a la rama `publico` y
se suben. Detalles en [publicar.md](publicar.md).

```powershell
node tools/publicar.mjs --ver
```

```powershell
node tools/publicar.mjs "Qué cambia" --subir
```

## Todo seguido

```powershell
curl.exe -L -z data/eswiktionary.jsonl.gz -o data/eswiktionary.jsonl.gz https://kaikki.org/eswiktionary/raw-wiktextract-data.jsonl.gz
node tools/extraer-lexico.mjs
node tools/pistas-ia.mjs --modelo openai/gpt-oss-120b
node tools/pistas-ia.mjs --repesca --modelo google/gemma-4-26b-a4b-qat
npm run datos
curl.exe -L --create-dirs -z data/wikiquote/eswikiquote.xml.bz2 -o data/wikiquote/eswikiquote.xml.bz2 https://dumps.wikimedia.org/eswikiquote/latest/eswikiquote-latest-pages-articles.xml.bz2
& "C:\Program Files\Git\mingw64\bin\bzip2.exe" -dkf data/wikiquote/eswikiquote.xml.bz2
node tools/extraer-citas.mjs
node tools/coleccion-sumas.mjs --facil 20 --medio 20
npm run build
npm run paquete
.\publish-nas.ps1 -NoBuild
```

Los modelos son los que se usaron en la primera pasada (gpt-oss-120b para la mayoría,
gemma-4-26b para la repesca). Sin `--modelo`, `pistas-ia.mjs` usa el primero que tenga
cargado LM Studio.
