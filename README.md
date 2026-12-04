# Poké Arena · captura y duelo por rondas

Prueba local para capturar Pokémon con tap taps y enfrentarlos en un duelo automático. Incluye los **251 Pokémon de primera y segunda generación**: 151 de Kanto y 100 de Johto. Los sprites animan al Pokémon en reposo; el juego añade los movimientos, proyectiles, impactos y celebración.

## Abrir en Mac o Windows

En Mac, haz doble clic en **Iniciar Pokemon.command**. Se abrirán Terminal y el navegador en **http://127.0.0.1:8765**. Mantén Terminal abierta; **Ctrl+C** detiene el servidor. También puedes ejecutarlo desde Terminal, dentro de esta carpeta:

```sh
node server.mjs --open
```

Requiere **Node.js 18 o posterior**. No necesita `npm install`. Para otro puerto: `PORT=8766 node server.mjs --open`.

En Windows, copia la carpeta completa, incluida **assets/pokemon/**, instala Node.js si hace falta y abre **Iniciar Pokemon.bat**. Los 251 GIF ocupan aproximadamente **8.8 MiB** y se sirven desde la computadora: no hace falta descargarlos al iniciar cada partida.

## Cómo funciona cada ronda

1. **Captura:** la pantalla de inicio muestra diez recuadros. Cada **50 tap taps** completa uno con un Pokémon aleatorio. Los botones **+1**, **+10** y **+50** permiten probarlo sin un directo. El contador es compartido; quien completa los 50 taps da nombre al entrenador de esa captura.
2. **Cuenta atrás:** cuando se completan los diez recuadros, comienza un contador de **10 segundos**. Desde ese momento quedan cerradas las capturas.
3. **Duelo:** sólo participan los Pokémon inscritos en esa ronda. Buscan rivales, se acercan, atacan y pierden PS. Un Pokémon que llega a **0 PS** queda eliminado y **no reaparece** durante ese duelo.
4. **Ganador:** cuando queda uno, el combate termina. El ganador celebra brincando y la cámara hace zoom hacia él durante unos **ocho segundos**.
5. **Nueva ronda:** vuelve automáticamente la pantalla de inicio, con los diez recuadros vacíos y el progreso de tap taps en cero.

Los sobrantes se conservan mientras se está capturando: por ejemplo, **125 taps generan dos capturas y dejan 25/50**. Al llenarse el décimo recuadro se ignora cualquier excedente del lote. Los taps enviados durante la cuenta atrás, el duelo o la celebración no agregan Pokémon ni se guardan para la siguiente ronda.

Los duelos son automáticos. Los controles anteriores para mover, curar o hacer reaparecer Pokémon ya no intervienen en la partida. **Reiniciar ronda** permite volver a la captura con los recuadros vacíos.

## Si no llegan tap taps durante dos minutos

El plazo es de **120 segundos sin recibir nuevos tap taps aceptados** durante la captura. Cualquier incremento válido reinicia ese tiempo, aunque todavía no complete los 50 taps de una captura.

- Con **cero Pokémon**, se agregan dos aleatorios a nombre del streamer.
- Con **un Pokémon**, se agrega uno aleatorio a nombre del streamer para que tenga rival.
- Con **dos a nueve Pokémon**, empieza el duelo con los que ya están inscritos.

En estos casos también se muestra la cuenta atrás de diez segundos antes de pelear. No se rellena obligatoriamente hasta diez: los Pokémon del streamer permiten que una ronda sin público tenga al menos dos participantes.

Puedes cambiar el nombre usado para estas incorporaciones en el campo **Nombre del streamer**. El valor inicial es **Streamer**. El nuevo periodo de dos minutos empieza cuando vuelve la pantalla de captura.

## Vista para stream

Abre **http://127.0.0.1:8765/?overlay=1** para una vista limpia y vertical. En una fuente de navegador para captura, usa **1080 × 1920**.

La página y la captura reciben la misma ronda desde el servidor: comparten recuadros, cuenta atrás, vida, ataques y ganador. La partida continúa aunque la pestaña de controles esté oculta o cerrada, siempre que el servidor siga abierto. Si se pierde la conexión, la vista lo indica y se reconecta automáticamente.

Esta prueba **no está conectada a TikTok**, a tu cuenta ni a la configuración de la otra PC. Los botones simulan tap taps. Para conectar eventos reales más adelante, el programa que los reciba debe enviarlos a la API local.

## API local

Para sumar 50 tap taps y completar una captura a nombre de Ana:

```sh
curl -X POST http://127.0.0.1:8765/api/event \
  -H 'Content-Type: application/json' \
  -d '{"action":"tap","count":50,"owner":"Ana"}'
```

**`count` es un incremento**, no el total acumulado del Live. Debe ser un entero entre **1 y 10000**; si se omite, suma uno. Si TikTok entrega un total acumulado, envía sólo la diferencia respecto al último total procesado para evitar duplicados. `owner` es opcional y admite hasta 40 caracteres; si se omite se usa **Espectador**.

El servidor aplica el límite de diez capturas y el cierre de ingresos. Una petición de tap taps durante una fase cerrada devuelve `accepted: false`; no altera la ronda. Las acciones manuales anteriores (`move`, `attack`, `hit`, `heal` y `respawn`) se rechazan con **HTTP 409**.

Para consultar toda la ronda:

```sh
curl http://127.0.0.1:8765/api/round
```

El mismo estado se publica en **GET `/api/events`**, mediante eventos SSE llamados **`round`**. Al conectarse, cada vista recibe inmediatamente el estado actual.

Para configurar el nombre del streamer:

```sh
curl -X POST http://127.0.0.1:8765/api/settings \
  -H 'Content-Type: application/json' \
  -d '{"streamerName":"Mi canal"}'
```

Consulta ese nombre con **GET `/api/settings`**. Para reiniciar la ronda manualmente, envía `{"action":"reset"}` a **POST `/api/event`**.

El servidor sólo escucha en esta computadora (`127.0.0.1`). Los mensajes JSON admiten un máximo de 8 KB. El estado de la ronda vive en memoria mientras el servidor esté abierto.

## Fuente de los sprites

La página original es [Pokémon Database: catálogo de sprites](https://pokemondb.net/sprites). Guarda el enlace para buscar otros Pokémon desde Mac o Windows.

Las fuentes y metadatos están en `assets/pokemon/sources.json`; el catálogo local está en `assets/pokemon/catalog.json`. Los recursos de la primera prueba están documentados en `assets/sources.json`. Los personajes pertenecen a sus respectivos titulares; esta es una prueba técnica local.

## Comprobar el servidor

```sh
npm test
```
