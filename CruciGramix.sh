#!/bin/sh
# Instala lo necesario (la primera vez), prepara la app y la arranca en este equipo.
# Linux y macOS. Requiere Node.js 20 o posterior: https://nodejs.org
cd "$(dirname "$0")" || exit 1

fin() {
  echo
  printf 'Pulsa Intro para cerrar...'
  read -r _
  exit 1
}

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo
  echo "Falta Node.js. Instálalo desde https://nodejs.org (versión LTS) o con el gestor de"
  echo "paquetes de tu sistema, y vuelve a ejecutar este archivo."
  fin
fi

if [ ! -f public/datos/lexico.json ]; then
  echo
  echo "Falta el archivo de palabras (public/datos/lexico.json). Pide el paquete completo a quien te lo pasó."
  fin
fi

fallo() {
  echo
  echo "Algo ha fallado. Copia el texto de esta ventana y envíaselo a quien te pasó el programa."
  fin
}

if [ ! -d node_modules/vite ]; then
  echo
  echo "Instalando dependencias (solo la primera vez, necesita internet)..."
  npm install || fallo
fi

echo
echo "Preparando la aplicación..."
npm run build || fallo

echo
echo "CruciGramix se abrirá en el navegador."
echo "Para usarlo desde el móvil (en la misma wifi), abre en él la dirección \"Network\" que aparece abajo."
echo "Para cerrarlo, pulsa Ctrl+C o cierra esta ventana."
echo
npx vite preview --host --open
