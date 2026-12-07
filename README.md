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

1. **Captura y entrenamiento:** la pantalla de inicio muestra diez recuadros. Los primeros **50 tap taps de cada entrenador** capturan un Pokémon aleatorio en su primera etapa, en **nivel 1**. Cada entrenador ocupa un solo recuadro; sus siguientes taps entrenan a ese mismo Pokémon. Los botones **+1**, **+10** y **+50** permiten probarlo cambiando el nombre del participante.
2. **Cuenta atrás:** cuando se completan los diez recuadros o pasan dos minutos, se cierran taps y regalos. Se vacía la cola de capturas y evoluciones; después comienza el contador completo de **10 segundos**.
3. **Duelo:** sólo participan los Pokémon inscritos en esa ronda. Buscan rivales, se acercan, atacan y pierden PS. Un Pokémon que llega a **0 PS** queda eliminado y **no reaparece** durante ese duelo.
4. **Ganador:** cuando queda uno, el combate termina. El ganador celebra brincando y la cámara hace zoom hacia él durante unos **ocho segundos**.
5. **Nueva ronda:** vuelve automáticamente la pantalla de inicio, con los diez recuadros vacíos. Cada entrenador conserva su Pokémon, nivel, evolución y taps pendientes. Al volver a dar un tap, su Pokémon se inscribe de nuevo.

Para probar otra cadena, pulsa **Otro Pokémon aleatorio · nivel 1** en la pantalla de inicio. Elige una especie distinta que tenga evolución y sustituye al Pokémon de ese entrenador, empezando en nivel 1. **Recuperar anterior** restaura el Pokémon previo con su progreso; se conserva únicamente el cambio anterior, también al cerrar el servidor.

Después de capturar, cada **50 taps personales** suben un nivel. La primera evolución ocurre en **nivel 3** y la segunda, si existe, en **nivel 5**. Por ejemplo, 50 taps capturan a Bulbasaur en nivel 1; 100 taps personales acumulados lo llevan a nivel 2; 150 a Ivysaur en nivel 3; 250 a Venusaur en nivel 5. Un lote de 125 taps da una captura, nivel 2 y 25/50 hacia nivel 3. El máximo es nivel 100.

Las cadenas de evolución se toman de [PokéAPI](https://github.com/PokeAPI/pokeapi/blob/master/data/v2/csv/pokemon_species.csv), limitadas a las especies 1–251. Los niveles 3 y 5 son una adaptación de esta arena: también sustituyen piedras, amistad e intercambio. Las ramas como las de Eevee se eligen al azar al evolucionar y se conservan. Las especies sin evolución pueden seguir subiendo de nivel. El nivel aumenta los PS máximos: `100 + 5 × (nivel − 1)`. El daño base se multiplica por `1 + 0.04 × (nivel − 1)` y se redondea. En nivel 10 hay 145 PS y un 36% más de daño base.

Al evolucionar aparece una escena con el Pokémon anterior, silueta luminosa, partículas y la nueva forma, durante unos cinco segundos. Si un lote de taps provoca dos etapas, se muestran en secuencia. La escena se cierra automáticamente al terminar la evolución, incluidas las muestras de dos, tres o cuatro Pokémon. También aparece en la vista para stream, con una transición sencilla cuando el sistema pide movimiento reducido. Volver a abrir la página o recuperar otro Pokémon no reproduce evoluciones antiguas. La pantalla de inicio dedica el espacio disponible a los diez recuadros, sin el bloque de entrenadores inscritos.

El progreso se identifica por el **nombre del entrenador**, sin distinguir mayúsculas y minúsculas, y se guarda automáticamente en **`.local/trainers.json`**. Cambiar de nombre crea otro perfil. No borres ese archivo si quieres conservar los Pokémon; para continuar en Windows, copia también esa carpeta oculta. No se incluye en GitHub ni se sirve al navegador. El duelo de prueba no modifica estos perfiles. **Reiniciar ronda** vacía los recuadros, conservando los perfiles.

Al completarse los diez espacios se cierra el entrenamiento. Los taps durante la cuenta atrás, el duelo o la celebración no agregan Pokémon ni experiencia. Los Pokémon automáticos del streamer empiezan en nivel 1 y no modifican su perfil personal.

Los duelos son automáticos. Los controles anteriores para mover, curar o hacer reaparecer Pokémon ya no intervienen en la partida. **Reiniciar ronda** permite volver a la captura con los recuadros vacíos.

Los **251 Pokémon** tienen un repertorio propio, seleccionado entre sus movimientos registrados. **242 especies usan ocho movimientos con ocho estilos visuales diferentes**. Los efectos incluyen olas, burbujas, remolinos, tormentas eléctricas, hielo, ataques psíquicos, garras metálicas, puñetazos, patadas, enjambres, telarañas y los poderes especiales de Charizard y Venusaur.

Algunas especies tienen menos opciones útiles: Caterpie, Metapod, Weedle y Wobbuffet usan cuatro; Kakuna, seis; Magikarp, cinco; Unown usa Poder Oculto. Ditto usa Transformación y Smeargle usa Esquema para copiar los ataques del rival. Las defensas como Fortaleza reducen el siguiente golpe; las copias conservan los PS y la apariencia original del participante. Si ambos sólo pueden copiar, la arena permite Forcejeo para resolver el duelo.

Los repertorios combinan movimientos documentados de distintos juegos y métodos de aprendizaje; no representan un equipo legal de cuatro movimientos de un único juego. Los nombres españoles y la compatibilidad por especie provienen de los [datos de PokéAPI](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv). Los efectos y las reglas de daño se adaptan a esta arena. La selección y su evidencia están guardadas en `assets/pokemon/movesets.json` y `assets/pokemon/move-sources.json`. Para regenerarlas con los datos fuente: `python3 scripts/build-movesets.py` (requiere conexión si la caché está vacía).

En **Prueba sus ataques**, elige cualquier pareja y pulsa **Probar duelo**, o usa **Probar dos al azar**. Esto reinicia la ronda e inicia inmediatamente su combate. El daño reducido de esta prueba permite ver más movimientos; las rondas normales conservan su daño habitual. Abre **Ver sus movimientos** para consultar el repertorio de los seleccionados. Al terminar, se celebra al ganador y vuelve la captura normal.

Charizard y Venusaur conservan sus ocho poderes:

- **Charizard:** Lanzallamas, Giro Fuego, Llamarada, Onda Ígnea, Garra Dragón, Tajo Aéreo, Pulso Dragón y Envite Ígneo.
- **Venusaur:** Látigo Cepa, Hoja Afilada, Rayo Solar, Tormenta Floral, Bomba Germen, Bomba Lodo, Terremoto y Energibola.

En el panel **Diseño de los Pokémon**, elige entre dos juegos de imágenes diferentes: **Animados**, con pixel art GIF de Black / White, o **Estáticos**, con sprites PNG de Let's Go para Kanto y de HOME para Johto. Las imágenes estáticas son diseños originales separados. En ambos estilos los Pokémon caminan, atacan y celebran con los movimientos del juego. La elección se guarda en este navegador y también se aplica a la vista para stream abierta en el mismo navegador.

## Si no llegan tap taps durante dos minutos

La pantalla de captura permanece abierta un máximo fijo de **120 segundos desde el inicio de la ronda**. Los taps y regalos no reinician este plazo. Al llenarse diez espacios se cierra antes. Tras el cierre no se aceptan taps, Rosas ni Donitas.

- Con **cero Pokémon**, se agregan dos aleatorios a nombre del streamer.
- Con **un Pokémon**, se agrega uno aleatorio a nombre del streamer para que tenga rival.
- Con **dos a nueve Pokémon**, empieza el duelo con los que ya están inscritos.

En estos casos también se muestra la cuenta atrás de diez segundos antes de pelear. No se rellena obligatoriamente hasta diez: los Pokémon del streamer permiten que una ronda sin público tenga al menos dos participantes.

Puedes cambiar el nombre usado para estas incorporaciones en el campo **Nombre del streamer**. El valor inicial es **Streamer**. El nuevo periodo de dos minutos empieza cuando vuelve la pantalla de captura.

## Vista para stream

Durante el duelo, la etiqueta sobre cada Pokémon muestra sólo el **nombre del dueño y un avatar circular pequeño**. Si no hay foto disponible o falla su carga, aparecen sus iniciales. Las barras de PS siguen visibles. La foto llega mediante los eventos del proveedor del Live y se guarda con el entrenador. Una integración de TikTok puede enviar `avatarUrl` junto con `owner` y `count` en los eventos `tap`. Las fotos deben usar HTTPS; una cadena vacía elimina la foto guardada. Esta prueba todavía no obtiene fotos automáticamente desde TikTok.

La arena tiene una toma inclinada con profundidad, suelo nevado, árboles y rocas. **Cámara móvil** desplaza y gira suavemente la vista siguiendo a los participantes; pulsa el botón para usar **Cámara fija**. La preferencia se guarda y se comparte con la vista para stream del mismo navegador. Con movimiento reducido del sistema, el seguimiento automático se desactiva. Los Pokémon conservan sus sprites en posición vertical: esta es una escena con perspectiva y personajes 2D, no modelos 3D que puedan verse desde cualquier lado. El acercamiento al ganador sigue activo al terminar el duelo.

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

Cada evento suma al perfil indicado por **`owner`**, que debe ser el mismo identificador de entrenador en todos sus eventos. Para consultar su progreso, usa **GET `/api/trainer?owner=Ana`**.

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

Para probar dos Pokémon concretos (por ejemplo Pikachu y Blastoise), envía `{"action":"demo-duel","pokemonIds":[25,9]}` a **POST `/api/event`**. Los dos números deben ser diferentes, del 1 al 251; si se omiten, usa Charizard y Venusaur.

Consulta ese nombre con **GET `/api/settings`**. Para reiniciar la ronda manualmente, envía `{"action":"reset"}` a **POST `/api/event`**.

El servidor sólo escucha en esta computadora (`127.0.0.1`). Los mensajes JSON admiten un máximo de 8 KB. El estado de la ronda vive en memoria mientras el servidor esté abierto.

## Fuente de los sprites

La página original es [Pokémon Database: catálogo de sprites](https://pokemondb.net/sprites). Guarda el enlace para buscar otros Pokémon desde Mac o Windows.

Las fuentes y metadatos de los GIF están en `assets/pokemon/sources.json` y las de los diseños estáticos en `assets/pokemon/static-sources.json`; el catálogo local está en `assets/pokemon/catalog.json`. Los recursos de la primera prueba están documentados en `assets/sources.json`. Los personajes pertenecen a sus respectivos titulares; esta es una prueba técnica local.

## Comprobar el servidor

```sh
npm test
```

### Cambiar Pokémon con una Rosa

Durante la captura, `POST /api/event` con `{"action":"gift","gift":"rose","owner":"Nombre del viewer"}` cambia su Pokémon por otro aleatorio con evolución, en nivel 1. Durante el duelo devuelve 409; espera a la siguiente captura. El botón **Simular Rosa** permite probarlo. Hace falta conectar el receptor de regalos de TikTok a este endpoint; esta aplicación no se conecta directamente a TikTok.

### Donita: nivel 20 y megaevolución

`POST /api/event` con `{"action":"gift","gift":"donut","owner":"Nombre del viewer"}` sube al participante activo al menos a nivel 20, completa sus evoluciones normales y activa una megaforma compatible hasta el fin de la ronda. El nivel se guarda; la megaforma no. No baja niveles superiores a 20. Funciona únicamente durante la captura abierta; los regalos quedan bloqueados al cerrar el plazo o llenar los diez espacios. No revive eliminados ni incorpora nuevos participantes. Al subir de nivel añade la diferencia de PS máximos a la vida actual, conservando el daño recibido. Repetir la Donita no cura.

El botón **Simular Donita** permite probarlo sin TikTok. Se incluyen 21 megaformas clásicas de 19 especies de generaciones 1–2 (Charizard y Mewtwo alternan X/Y según la ronda). Las especies sin megaforma del paquete también reciben el nivel. Imágenes HOME locales de [Pokémon Database](https://pokemondb.net/sprites), en `assets/pokemon/mega`; son estáticas, con movimiento y ataques añadidos por la arena. Este paquete no incluye las nuevas megaformas de juegos posteriores. La recepción de regalos reales requiere conectar el receptor de TikTok y traducir la Donita al evento `donut`.

### Cola de capturas y evoluciones

Al capturar aparece una Pokébola, después el Pokémon y el nombre del viewer. Capturas, evoluciones y megaevoluciones comparten una cola sincronizada por el servidor. Se agrupan llegadas dentro de 450 ms y se muestran hasta cuatro personas distintas durante 5.6 segundos. Una animación iniciada no se divide ni interrumpe: las llegadas posteriores van al siguiente grupo. Cinco personas pendientes se presentan cuatro y después una. Las etapas de un mismo entrenador conservan su orden y no comparten grupo.

La barra superior muestra las fotos y nombres de los eventos en espera; si no se recibió foto, muestra iniciales. El cierre de captura bloquea taps y regalos, pero conserva la cola. El duelo espera a terminar todas sus animaciones y después cuenta diez segundos. La cola avanza aun sin pestañas abiertas; al reconectarse una vista muestra el evento vigente con su tiempo restante, sin repetir eventos pasados.

### Escenarios por partida

La arena alterna automáticamente entre **Valle nevado**, **Bosque esmeralda**, **Dunas del sol** y **Cráter volcánico**, según el número de ronda. Cada escenario tiene suelo, vegetación o rocas y colores propios. Todas las vistas de una misma ronda usan el mismo escenario; se conserva la cámara móvil, los ataques y el zoom del ganador.

### Tres clasificatorias y final contra el jefe

Los ganadores de tres rondas normales se muestran en la pantalla de inicio, en orden, con Pokémon y entrenador. Después de la tercera celebración entran desde abajo a una final por equipos contra un legendario rotativo, en un escenario oscuro. El jefe tiene nivel igual al promedio de los tres niveles multiplicado por 1.25 y redondeado hacia arriba (máximo 100), con tres veces los PS normales. Los finalistas conservan su especie y nivel de clasificación y comienzan con vida completa; no se atacan entre sí.

Durante la final vuelven a habilitarse los taps: cada 50 taps de un finalista curan 5% de PS de su Pokémon (máximo 10% en cinco segundos); cada 100 taps del público curan 2% al jefe (máximo global 4% en cinco segundos). La vida no supera el máximo y no se revive a los eliminados. Si un entrenador clasificó más de un Pokémon, sus taps curan sus plazas activas. Los regalos siguen bloqueados. Termina al derrotar al jefe o al caer los tres aliados, celebra el resultado y comienza un ciclo nuevo. Las pruebas de duelo no clasifican. Reiniciar ronda borra la clasificación; la clasificación del torneo vive en la sesión del servidor, mientras que el progreso personal continúa guardado en disco.

### Audios y entrada final

Los MP3 proporcionados se sirven desde `assets/audio`: captura, victoria, Gym Leader para clasificatorias y Champion para la entrada y batalla final. Wild Battle queda como alternativa sin reproducirse automáticamente. Pulsa **Activar sonido** en la vista usada para transmitir; el navegador requiere interacción para permitir audio. La pantalla de inicio no reproduce música de fondo. Durante los diez segundos de presentación final se muestran los aliados, la cámara sube y revela a Mewtwo, con las reglas de curación en pantalla.

### Recorrido manual y regalos

**Iniciar recorrido** crea diez participantes de prueba en nivel 20. El segundo botón cambia según la pantalla: **Iniciar combate**, **Mostrar ganador**, **Continuar ronda** y **Ver entrada a la final**. La captura y la celebración esperan a que pulses continuar; el combate y la entrada final se animan. Tras tres campeones se muestra la final. Este recorrido no modifica los perfiles guardados. **Reiniciar ronda** regresa al modo normal.

El título grande se sustituye por una guía compacta con imágenes locales de Rosa, Donita y Corgi. Los primeros 50 taps capturan, los siguientes entrenan; Rosa cambia Pokémon; Donita activa la megaforma compatible y sube al menos a nivel 20; **Corgi sube al nivel 100**, sin exigir una megaforma. Evento: `{"action":"gift","gift":"corgi","owner":"Nombre del viewer"}`. Los regalos siguen limitados a captura abierta. Fuentes de los iconos: `assets/gifts/sources.json`.

El único control de audio es **Activar sonido / Desactivar sonido**. Activarlo reproduce inmediatamente una muestra de captura para comprobarlo y habilita las pistas automáticas. En la vista de stream el botón también queda accesible. Ya no hay selectores de archivos. El inicio permanece sin música de fondo.

### Aperturas de combate y presentación de finalistas

Cada combate tiene una apertura de Pokébola de cinco segundos. La pista de batalla comienza al abrirse; el reloj de combate y el daño permanecen detenidos hasta terminar. Después de la tercera celebración se presentan los tres clasificados con una cuenta de diez segundos, se revela al jefe durante quince segundos con reglas centradas y, finalmente, se abre la Pokébola antes del primer ataque. Los taps de curación solo se aceptan al empezar la pelea.

El jefe alterna por finales entre Mewtwo, Ho-Oh, Mew, Raikou, Suicune, Entei y Lugia. Su nivel es 25% mayor al promedio de los finalistas (máximo 100), con PS reforzados. Si ganan los entrenadores, se muestran y celebran todos sus Pokémon sobrevivientes; si gana el jefe, celebra el jefe. El recorrido manual permite saltar cada etapa con el botón de continuar.

### Sprites direccionales y equilibrio del jefe

La tercera vista **Direccionales** usa animaciones Black/White de frente y espalda de Pokémon Database para las 251 especies. Al desplazarse o atacar hacia arriba muestra la espalda; hacia abajo muestra el frente. Se conserva el giro lateral. Son dos vistas dibujadas, no rotación 3D libre ni una hoja de caminata en ocho direcciones. Las megaformas conservan la imagen del paquete HOME. Los archivos de espalda y sus fuentes quedan en `assets/pokemon/back/`.

Los Pokémon y sus partículas se reducen; todo el plano de luchadores y efectos queda delante de la decoración. La cámara limita su desplazamiento según los luchadores vivos y el motor reserva márgenes laterales. El jefe se teletransporta a otra zona segura al cruzar por primera vez 80%, 60%, 40% y 20% de vida. Las curaciones no vuelven a activar umbrales ya cruzados.

El jefe pasa a nivel `ceil(promedio de finalistas × 1.25)`, máximo 100, con tres veces los PS normales de ese nivel: tres finalistas de nivel 20 enfrentan nivel 25 con 660 PS. El público acumula 100 taps por una curación de 2% de PS máximos, limitada globalmente a 4% durante cualquier ventana de cinco segundos, aunque sean viewers diferentes. Cada entrenador acumula 50 taps por 5% de PS de su Pokémon, con máximo de 10% en cinco segundos. Se redondean los PS hacia abajo. No se revive. Los bloques que exceden el límite se descartan, sin guardarse como curaciones futuras.

En la final del recorrido de prueba se habilitan los taps reales del panel: usa un nombre de finalista para ayudarlo o cualquier otro nombre para apoyar al jefe. **+100** y **+1000** permiten comprobar el límite; el panel muestra nivel, PS exactos, progreso y última curación. Los diez Pokémon simulados siguen en nivel 20.

### Renderizado consistente en Windows y Mac

La arena se diseña en una superficie lógica fija de 360 × 640 y se escala completa, tanto en administración como en stream. La cámara mantiene la inclinación y seguimiento usando composición 2D, sin capas `preserve-3d` anidadas. La textura del suelo es un PNG local para evitar filtros de ruido SVG en cada cuadro. Se conserva el mismo orden de decoración, Pokémon, nombres y efectos en ambos modos.

Los ataques se actualizan a 30 cuadros por segundo y usan el mismo reloj interpolado que los luchadores. Se reutilizan los contenedores SVG por efecto y no se reconstruye la lista de clasificados en cada mensaje del servidor. Los sprites del roster se precargan. Estas correcciones reducen variaciones por GPU y tamaño de ventana; el rendimiento final de Windows debe comprobarse en ese equipo con la versión actualizada.

### Animaciones completas en Windows

El juego ya no desactiva sus efectos automáticamente según `prefers-reduced-motion` del sistema operativo. Ese ajuste ocultaba confeti y Pokébola, quitaba poses de golpes y ataques y antes desactivaba la interpolación: podía provocar diferencias importantes entre equipos. El modo predeterminado del juego usa las animaciones completas. El botón **Reducir animaciones / Activar animaciones completas** permite elegirlo explícitamente para cada navegador. Incluso en modo reducido, los desplazamientos mantienen interpolación. El botón de cámara móvil sigue funcionando por separado.

### Verificar versión y fluidez

La versión de render `render-20261207-4` usa poses de caminar, atacar y daño determinadas por el reloj del servidor, y posiciona los luchadores mediante transformaciones en lugar de cambiar el layout con `left/top` cada cuadro. Los ataques consecutivos se reinician según su tiempo real aunque conserven el mismo nombre de animación.

El panel **Estado del renderizado** muestra versión, FPS, cuadros de más de 50 ms y si servidor/página coinciden. El enlace **Comprobar FPS en modo stream** abre la misma vista con su diagnóstico, sin modificar la escena. La fuente normal `?overlay=1` no muestra ese panel. Si el `.bat` encuentra un servidor antiguo en el puerto, lo avisa y no lo reutiliza silenciosamente: hay que cerrar la ventana anterior y abrirlo de nuevo. Tras actualizar en Windows, debe aparecer `render-20261207-4` y **Servidor y página actualizados**.
