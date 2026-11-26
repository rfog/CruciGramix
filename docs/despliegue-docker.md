# CruciGramix con Docker

CruciGramix es una web estática: después de `npm run build`, la app entera está en `dist/` (con los datos y la colección). Para servirla en la red de casa basta un contenedor con la imagen oficial `nginx:stable-alpine`, sin construir ninguna imagen propia: la app se monta como volumen. Sirve igual un NAS (Synology Container Manager, QNAP Container Station, Portainer…) que cualquier equipo con Docker.

En los ejemplos, `mi-nas` es el nombre del equipo, `192.168.1.10` su dirección y `\\mi-nas\docker\CruciGramix` la carpeta compartida donde va el proyecto. Cámbialos por los tuyos.

## Por qué HTTPS

El navegador solo deja instalar la app (PWA) y jugar sin conexión cuando se sirve por HTTPS, salvo en `localhost`. Por eso el contenedor escucha en dos puertos:

- `5543`: HTTPS, la dirección buena (`https://mi-nas:5543`).
- `5180`: HTTP, que solo redirige al 5543. Para el navegador, `http://` y `https://` son sitios distintos, cada uno con sus partidas guardadas, así que conviene no usar los dos.

## 1. Preparar y copiar (Windows)

`publish-nas.ps1` compila, monta `dist-nas/` y, con `-Deploy`, lo copia a la carpeta del proyecto:

```powershell
.\publish-nas.ps1 -Nombres mi-nas,192.168.1.10 -Deploy \\mi-nas\docker\CruciGramix
```

| Qué | Para qué |
|---|---|
| `compose.yaml` | Definición de los contenedores (de `deploy/nas/`) |
| `nginx.conf` | Configuración de nginx (de `deploy/nas/`) |
| `web/` | La app compilada, con `datos/`, `coleccion/` y `sumas/`. En el destino se replica tal cual: lo que se borre aquí se borra allí |
| `certs/` | `crucigramix.crt` y `crucigramix.key`, en PEM |
| `api/` | El servicio de resueltos compartidos (`servidor.mjs`, de `deploy/nas/api/`) |

En el destino, el guion crea además `estado/` si no existe, para los resueltos compartidos (`resueltos.json`), y no la vuelve a tocar. Container Manager de Synology no crea las carpetas de los volúmenes y sin ella el contenedor `crucigramix-api` no arranca («Bind mount failed»); si preparas la carpeta a mano, créala tú.

Opciones:

- `-NoBuild`: copia el `dist/` que ya haya, sin compilar.
- Sin `-Deploy`: solo deja `dist-nas/`, para copiarlo a mano.
- `-Pfx C:\certs\servidor.pfx`: usa un certificado propio (la contraseña, en `servidor.pfx.password`). Si tienes una autoridad propia instalada en los dispositivos, es la mejor opción: no saldrá ningún aviso.
- Sin `-Pfx`: crea un certificado **autofirmado** para `localhost`, `127.0.0.1` y los `-Nombres` que indiques, y lo guarda en `certs/` (fuera de git) para reutilizarlo. Cada dispositivo avisará la primera vez y habrá que aceptarlo; en iPhone y iPad hay que instalarlo como perfil y activarlo en Ajustes › General › Información › Ajustes de confianza de certificados.

Para no repetir las opciones, se pueden guardar en `deploy/nas/local.psd1`, que git ignora:

```powershell
@{ Deploy = '\\mi-nas\docker\CruciGramix'; Nombres = 'mi-nas,192.168.1.10' }
```

Y entonces basta con `.\publish-nas.ps1`.

## 1 bis. Preparar a mano (Linux, macOS)

El guion es de PowerShell; sin él, los pasos son estos:

```bash
npm run build
mkdir -p dist-nas/certs
cp -r dist dist-nas/web
cp deploy/nas/compose.yaml deploy/nas/nginx.conf dist-nas/
cp -r deploy/nas/api dist-nas/api
mkdir -p dist-nas/estado
openssl req -x509 -newkey rsa:2048 -nodes -days 825 -subj /CN=CruciGramix \
  -addext "subjectAltName=DNS:mi-nas,IP:192.168.1.10,DNS:localhost,IP:127.0.0.1" \
  -keyout dist-nas/certs/crucigramix.key -out dist-nas/certs/crucigramix.crt
```

y copiar el contenido de `dist-nas/` a la carpeta del proyecto.

## 2. Arrancar los contenedores

Son dos: `crucigramix` (nginx, sirve la app) y `crucigramix-api` (Node, guarda los resueltos compartidos; nginx le pasa `/api/`). Ninguno necesita construir imagen.

- **Con Docker en la línea de órdenes**, dentro de la carpeta: `docker compose up -d`.
- **En un Synology**: Container Manager › Proyecto › Crear, con la ruta de la carpeta y «usar el compose.yaml existente».
- **En Portainer**: Stacks › Add stack, pegando `compose.yaml` y ajustando las rutas de los volúmenes a la carpeta.

Al terminar de bajar la imagen arranca solo, y se reinicia con el equipo (`restart: unless-stopped`). Si el equipo tiene cortafuegos, hay que abrir los puertos 5180 y 5543 en la red local. Para usar otros puertos, cambia los de la izquierda en `compose.yaml` y el `5543` de la redirección en `nginx.conf`.

Para probarlo en el propio PC con Docker Desktop: `.\publish-nas.ps1`, después `docker compose up -d` dentro de `dist-nas/` y abrir `https://localhost:5543`.

## Actualizar

- **La app o la colección**: volver a ejecutar el guion (o copiar `web/` de nuevo). No hace falta reiniciar: nginx sirve los ficheros nuevos al momento, y los dispositivos los recogen la siguiente vez que abran la app (la página y el índice de la colección se piden a la red primero).
- **`nginx.conf`, el certificado, `compose.yaml` o el servicio (`api/`)**: lo mismo y volver a desplegar el proyecto (`docker compose up -d`, o «Construir» en Container Manager) o reiniciar los contenedores. El guion avisa cuando han cambiado. La primera vez tras añadir el servicio hay que volver a desplegar, para que se cree `crucigramix-api`.
- Un certificado de 825 días es el máximo que aceptan iOS y macOS; antes de que caduque hay que renovarlo y reiniciar.

## Lo que hay que saber

- **Resueltos compartidos**: los crucigramas y sumsudokus de las colecciones que se terminan se envían a `crucigramix-api`, y al abrir la colección cada dispositivo recibe los de los demás; así lo resuelto en uno sale resuelto en todos. Es una sola lista para toda la casa, sin usuarios. Sin conexión se apuntan y se envían la próxima vez. Cada dispositivo envía todos los suyos al sincronizar, así que borrar `estado/resueltos.json` no lo vacía: se vuelve a llenar con lo que tenga cada uno. Sin el docker (alojamiento estático) todo sigue funcionando, cada dispositivo con lo suyo.
- Las partidas se guardan en cada navegador, por dirección: lo jugado en `http://localhost:5183` (el servidor de desarrollo) no aparece en el contenedor, ni lo de `https://mi-nas:5543` en `https://192.168.1.10:5543`. Conviene usar siempre la misma dirección en cada dispositivo.
- El service worker guarda el léxico (`datos/lexico.json`) en su caché y no lo vuelve a pedir: tras `npm run datos` con pistas nuevas, los dispositivos que ya tenían la app seguirán con las antiguas hasta que cambie el nombre de la caché en `public/sw.js` (`crucigramix-v1`).
- nginx manda `no-cache` en todo salvo en `assets/` (que lleva la huella en el nombre), así que el navegador pregunta siempre por la versión nueva y recibe un 304 si no ha cambiado. El léxico se sirve comprimido.
- La clave del certificado queda sin cifrar en `certs/`: no pongas esa carpeta donde la vea quien no deba.
