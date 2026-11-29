# CruciGramix

Crucigramas, sopas de letras, dameros, sudokus y sumsudokus en español, compuestos al momento en el propio dispositivo. Es una aplicación web instalable (PWA) que funciona sin conexión, pensada sobre todo para el móvil y la tableta.

- **Crucigramas** con casillas negras o con barras, cuadrados o no (de 8 a 13 casillas de lado en el móvil), con palabras propias opcionales.
- **Colección**: crucigramas grandes compuestos con calma en un ordenador y servidos con la app.
- **Sopas de letras** y **dameros** (un texto escondido que se descubre resolviendo definiciones; los textos son citas de Wikiquote).
- **Sudokus** en tres niveles. La dificultad se mide por las técnicas que pide resolverlos razonando, no por el número de pistas; todos tienen solución única y ninguno obliga a probar a ciegas.
- **Sumsudokus** (killer sudoku) en fácil y medio: una colección compuesta en un ordenador y servida con la app. Fácil se resuelve con las combinaciones de cada jaula y trae 8 números puestos; medio trae 4 y pide además la regla del 45. Todos tienen solución única.
- **Tiempo** de cada partida y, si se elige al crearla, **contrarreloj**: cada palabra (o fila, columna o caja del sudoku) completada da tiempo extra, y si se acaba se puede seguir y recuperarlo: cuenta cómo se termina.
- Exportación a **PDF** de cualquier pasatiempo, con la solución aparte si se quiere.
- Todo se guarda en el navegador, sin cuentas. Con el docker (ver [docs/despliegue-docker.md](docs/despliegue-docker.md)), los crucigramas y sumsudokus de las colecciones resueltos en un dispositivo salen resueltos en todos.

Las palabras y las acepciones salen del Wikcionario en español, y la mayoría de las definiciones las redactó un modelo de lenguaje local a partir de ellas.

## Requisitos

- [Node.js](https://nodejs.org) 20 o posterior.
- Para regenerar los datos (opcional): unos 300 MB de disco para los volcados y, para las definiciones nuevas, [LM Studio](https://lmstudio.ai) u otro servidor local compatible con la API de OpenAI.
- Para servirla con Docker (opcional): Docker o un NAS con soporte de contenedores.

## Empezar

Los datos ya preparados (`public/datos/`) y la colección (`public/coleccion/`) están en el repositorio, así que basta con:

```bash
npm install
npm run dev
```

y abrir la dirección que muestra (`http://localhost:5183`).

## Servirla en local

| Orden | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga al guardar, en el puerto 5183. Escucha en toda la red (`--host`): desde el móvil, en la misma wifi, abre la dirección «Network» que muestra |
| `npm run build` | Compila la app en `dist/` (comprueba antes los tipos). `dist/` es una web estática que se puede servir con cualquier servidor |
| `npm run preview` | Sirve `dist/` en el puerto 4173, también para la red, para probar la versión compilada |

Por HTTP la app funciona desde cualquier dispositivo, pero el navegador solo permite **instalarla y usarla sin conexión** por HTTPS (o en `localhost`). Para eso, el contenedor de Docker de abajo.

Las partidas se guardan en cada navegador y por dirección: lo jugado en `localhost:5183` no aparece en `localhost:4173` ni en otro equipo.

### Para quien no programa

`npm run paquete` crea `paquete/CruciGramix-fuente.zip` con todo lo necesario y unos lanzadores (`CruciGramix.bat` en Windows, `CruciGramix.command` o `CruciGramix.sh` en macOS y Linux) que instalan, compilan y abren la app con un doble clic. Las instrucciones para quien lo recibe están en [LEEME.txt](LEEME.txt).

## Servirla con Docker

Con la imagen oficial de nginx y la app montada como volumen, por HTTPS en el puerto 5543 (el 5180 redirige). No hay que construir ninguna imagen.

```powershell
.\publish-nas.ps1 -Nombres mi-nas,192.168.1.10 -Deploy \\mi-nas\docker\CruciGramix
```

y crear el proyecto con el `compose.yaml` que queda en esa carpeta (o `docker compose up -d` dentro de ella). El guion es de PowerShell; los pasos equivalentes a mano para Linux y macOS, los certificados y la actualización están en [docs/despliegue-docker.md](docs/despliegue-docker.md).

## Los datos

La app solo necesita dos ficheros, que genera `tools/`:

| Fichero | Contenido | Lo genera |
|---|---|---|
| `public/datos/lexico.json` | ~26.000 palabras con su frecuencia, tipo y hasta 4 definiciones | `npm run datos` |
| `public/datos/citas.json` | ~3.400 citas para los dameros | `node tools/extraer-citas.mjs` |

### Cómo se preparan

```
Wikcionario (kaikki.org) ──► extraer-lexico ──► data/lexico.jsonl ──┬──► pistas-ia (LLM local) ──► data/pistas.jsonl
FrequencyWords ────────────────────┘                                │                                   │
                                                                    └──────────► empaquetar ◄───────────┘
                                                                                     │
                                                                          public/datos/lexico.json
Wikiquote (Wikimedia) ──► extraer-citas ──► public/datos/citas.json
```

1. **Descargar** el volcado del Wikcionario de [kaikki.org](https://kaikki.org/eswiktionary/) (~100 MB, se regenera cada pocos días) y la lista de frecuencias de [FrequencyWords](https://github.com/hermitdave/FrequencyWords) a `data/`.
2. **`node tools/extraer-lexico.mjs`**: se queda con las palabras que caben en un crucigrama (A-Z y Ñ, sin tildes), con sus acepciones y sus formas flexivas, y les pone la frecuencia.
3. **`node tools/pistas-ia.mjs`** (opcional): pide a un modelo local que reescriba cada acepción como definición de crucigrama, breve y sin contener la palabra. Es **incremental**: cada acepción se identifica por un hash de palabra y texto, y las ya hechas se conservan en `data/pistas.jsonl` (que está en el repositorio). Tras actualizar el Wikcionario solo se procesan las nuevas o cambiadas. Con `--repesca` y otro modelo se reintentan las que fallaron.
4. **`npm run datos`**: empaqueta las palabras con sus definiciones. Donde no hay definición de la IA usa la acepción del Wikcionario recortada, así que el paso 3 se puede saltar.
5. **Citas**: descargar el volcado de Wikiquote, descomprimirlo y `node tools/extraer-citas.mjs` (solo autores fallecidos hace más de 80 años).

Los comandos exactos para Windows, con las URL de descarga y las opciones, están en la [chuleta de actualización](docs/chuleta-actualizacion.md).

Tras cambiar el léxico, sube el nombre de la caché en `public/sw.js` (`crucigramix-v1`): el service worker guarda los datos y, si no, los dispositivos que ya tenían la app seguirían con los antiguos.

### La colección

```bash
node tools/coleccion.mjs --tamano 15x15 --modo negros --cantidad 14
```

Compone crucigramas sin el límite de tiempo del móvil (5 min cada uno por defecto, 20 como máximo), varios a la vez, y los añade a `public/coleccion/`. Cada ejecución hace un solo tamaño y modo. Detalles y medidas en la [chuleta](docs/chuleta-actualizacion.md#7-colección-de-crucigramas) y en [docs/coleccion-en-servidor.md](docs/coleccion-en-servidor.md).

### Los sumsudokus

```bash
node tools/coleccion-sumas.mjs --facil 50 --medio 50
```

Los añade a `public/sumas/indice.json` (todos en ese fichero; cada uno ocupa unos cientos de bytes). Cada uno tarda unos milisegundos. `node tools/sumas.mjs --ver` prueba el generador (`src/sumas.mjs`) y comprueba la solución única con una vuelta atrás aparte.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `src/` | La app (TypeScript, sin framework). `generador.mjs`, `sopa.mjs`, `damero.mjs`, `sudoku.mjs` y `sumas.mjs` componen los pasatiempos y también se usan desde `tools/`; `trabajador.ts` ejecuta el generador en un Web Worker |
| `public/` | Lo que se sirve tal cual: manifiesto, service worker, icono, `datos/`, `coleccion/` y `sumas/` |
| `tools/` | Preparación de datos, colección, paquete y pruebas de consola (`generar.mjs`, `pdf-prueba.mjs`, `sudoku.mjs`, `sumas.mjs`) |
| `deploy/nas/` | Docker: nginx y el servicio de resueltos compartidos (`api/servidor.mjs`) |
| `deploy/nas/` | `compose.yaml` y `nginx.conf` del contenedor |
| `data/` | Volcados y resultados intermedios; solo `pistas.jsonl` va en el repositorio |
| `docs/` | Notas de diseño, despliegue, la chuleta y cómo se publica este repositorio ([publicar.md](docs/publicar.md)) |

## Licencias

- **Código**: [MIT](LICENSE).
- **Datos** (`public/datos/`, `public/coleccion/`, `public/sumas/`, `data/pistas.jsonl` y lo que la app compone con ellos): [CC BY-SA 4.0](LICENSE-DATOS.md), la licencia de sus fuentes. Quien los reutilice debe citar la autoría y mantener la misma licencia.

Fuentes y bibliotecas, con su autoría y licencia, en [ATRIBUCIONES.md](ATRIBUCIONES.md). La app las muestra en el menú, en «Créditos y licencias».
