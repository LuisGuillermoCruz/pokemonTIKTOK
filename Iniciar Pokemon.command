#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  print 'Se necesita Node.js 18 o posterior. Instálalo desde https://nodejs.org y vuelve a abrir este archivo.'
  read '?Presiona Enter para cerrar.'
  exit 1
fi
node server.mjs --open
result=$?
if [ "$result" -ne 0 ]; then read '?Presiona Enter para cerrar.'; fi
exit "$result"
