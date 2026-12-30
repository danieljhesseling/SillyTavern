---
title: Macro Roadmap — De RPG de Nodos a «Skyrim 2D»
tags: [roadmap, skyrim, mundo-abierto, overworld, mazmorras, facciones, hearthfire, inmersion, dnd]
created: 2026-12-27
updated: 2026-12-27
author: DanielJHesseling / Antigravity AI
---

# 🏔️ Macro Roadmap: De RPG de Nodos a «Skyrim 2D»

> [!IMPORTANT]
> **La tesis de este documento.** A nivel de **sistemas y reglas**, el motor ya supera a *Skyrim* (14 clases, 40 subclases, 36 dotes, 172 conjuros 0–9, 122 criaturas, sets 2/4, runas, reliquias evolutivas, supervivencia Ark/Palworld unificada, compañeros, crimen, Caza Élite, Torre del Abismo y NG+). Lo que falta no son más tablas, sino **convertir esas islas sistémicas en un mundo continuo que se camina, se desvía, sorprende y recuerda**.
>
> **Principios innegociables:**
> - **0 tokens** en todo el bucle principal (modo un jugador por defecto desde la Casa del Gremio).
> - **Compatibilidad total:** las 6 campañas existentes (`gremio`, `1387`, `strahd`, `costa`, `ocaso`, `pantalla`) siguen funcionando intactas.
> - **No tocar:** `wiki/campanas/strahd/original.json` ni `wiki/GEM_DIRECTOR_UX.md`.
> - **Cero código huérfano y 0 errores de tipos** (`check-engine-wiring`, `check-state-keys`, `check-fork-types`).

---

## 📊 1. Punto de partida real (medido el 2026-12-27)

| Métrica / Capa | Estado actual | Significado para el salto «Skyrim 2D» |
| :--- | :--- | :--- |
| **Motor (`public/scripts/game-engine/`)** | **491 módulos** (`490` alcanzables, **0 huérfanos**) | Base modular enorme ya probada y cosida sobre un mundo continuo. |
| **Claves de partida (`state-registry.js`)** | **132 / 132 registradas** | Persistencia limpia para puntos de retorno y copias `.partida.json`. |
| **Comprobación de tipos (`check-fork-types.mjs`)** | **0 errores** en **489 archivos propios** | Terreno sólido para construir sin romper contratos silenciosos. |
| **Compendio y Progresión** | 14 clases · 40 subclases · 36 dotes · 147 habilidades · 172 conjuros (0–9) · 122 criaturas · 26 legendarios · 12 sets · 12 runas | Profundidad D&D 2024 completa para recompensar exploración. |
| **Supervivencia y Endgame** | Unificados con posada/descanso/viaje · 8 criaturas domables · puestos avanzados · 6 Cazas Élite · Torre del Abismo · NG+ | Listos para activarse *in situ* en cualquier casilla del overworld. |
| **UI Principal** | Hoja de personaje AAA de **4 pestañas** con vitales · combate VTT y diálogos pulidos · barra limpia sin fugas | Referente visual para los paneles que faltan. |

---

## 🗺️ 2. Visión de Arquitectura

```mermaid
flowchart LR
    S1["Oleada S1 · SK1<br/>Overworld Explorable<br/>(Hex/Grid + Niebla + Brújula)"] --> S2["Oleada S2 · SK2 + SK4<br/>Mazmorras con Ritmo<br/>y Director de Mundo Vivo"]
    S2 --> S3["Oleada S3 · SK3 + SK5<br/>4 Gremios Ingresables,<br/>Maestría por Uso y Hogar"]
    S3 --> S4["Oleada S4 · SK6<br/>Audio Multicapa, Arte<br/>y Pulido PC + Android"]
```

---

## 🧱 3. Los 6 Grandes Pilares (`SK1`–`SK6`)

### 🌍 Pilar SK1 · Overworld Explorable Paso a Paso *(El 60 % de la «sensación Skyrim»)*
*Objetivo: pasar de «elegir un destino en una lista» a **caminar por el mundo, ver una ruina humeante a lo lejos y desviarte**.*

- [x] **SK1.1 · Rejilla regional de terreno (`world/overworld-grid.js`):** *(✅ 9 terrenos con bioma, coste y caminos)*
  Generar una cuadrícula o mapa hexagonal navegable sobre `world.regions[]` con biomas reales (`bosque`, `montaña`, `pantano`, `camino`, `río`, `nieve`, `desierto`, `costa`, `llanura`) y coste de movimiento modificado por terreno, clima, estación y monturas/fauna domada.
- [x] **SK1.2 · Niebla de guerra real y brújula estilo Skyrim (`world/overworld-fog.js` + `ui/overworld-compass.js`):** *(✅ integrados en `overworld-grid.js` y `overworld-view.js`)*
  Solo se ve con nitidez lo que exploras; las siluetas cercanas (torres, cuevas, santuarios, ruinas, campamentos bandidos, alfas de Caza Élite) aparecen en la **brújula superior** y se revelan al acercarte, desbloqueándose como puntos de **viaje rápido**.
- [x] **SK1.3 · Actores móviles sobre el mapa (`world/overworld-actors.js`):** *(✅ 5 tipos incl. Cazador con IA básica)*
  Caravanas mercantes, patrullas de la guardia, partidas de bandidos, monstruos alfa y el **Cazador** (`world/hunter.js`, p. ej. Strahd) se desplazan por franjas/pasos. El jugador decide si **interceptar, comerciar, esquivar o emboscar**.
- [x] **SK1.4 · Supervivencia y campamento *in situ*:** *(✅ Acampar, Recolectar, Supervivencia y Fundar puesto desde la casilla)*
  Desde cualquier casilla del overworld: **Acampar**, **Recolectar**, **Cazar**, **Fundar Puesto Avanzado** o abrir Supervivencia heredando directamente el bioma, clima, temperatura y nodos de esa casilla.
- [x] **SK1.5 · Visor interactivo táctil (`ui/overworld-view.js`, evolucionando `ui/campaign-map.js`):** *(✅ clic/toque, WASD/flechas, ciclo día/noche y cambio a Mapa de rutas)*
  Zoom, arrastre, clic/toque para trazar ruta y caminar paso a paso, con iluminación ambiental según la hora del día (amanecer / día / ocaso / noche) y compatibilidad total con pantallas móviles.

**Criterio de hecho:** el jugador camina libremente fuera de los caminos principales, descubre al menos un punto de interés oculto usando la brújula, acampa en su bioma real y esquiva o intercepta una patrulla móvil.

---

### 🕯️ Pilar SK2 · Mazmorras Explorables con Ritmo y Secretos *(De «sala de pelea» a cripta de Skyrim)*
*Objetivo: que explorar una cueva, torre o cripta sea entretenido incluso en las salas sin enemigos.*

- [x] **SK2.1 · Generador de mazmorras con narrativa ambiental (`world-builder/dungeon-ecology.js` sobre `dungeon-generator.js` + `multi-floor.js`):** *(✅ 5 temas, 15 notas de lore y ritmo Skyrim de 6 etapas)*
  Estructurar pisos con ritmo real: *vestíbulo de entrada → pasillo con trampas (`trap-actions.js`) → sala tranquila con nota/diario de lore → cámara de puzle/palancas (`mechanisms.js`) → sala del jefe → atajo de salida directa al inicio* (como en *Skyrim*).
- [x] **SK2.2 · Cerraduras forzables, cofres físicos y saqueo de cuerpos:** *(✅ `pickDungeonLock` y helpers persistentes en `party/board.js`)*
  Exponer de forma táctil e inmediata `board/lock-picking.js`, `board/leftovers.js` y `board/interactables.js` al acercarse a puertas cerradas, cofres escondidos, altares o cadáveres enemigos.
- [x] **SK2.3 · Sigilo, luz y enemigos dormidos (`board/light.js`, `board/sleepers.js`, `board/line-of-sight.js`):** *(✅ integrado en `stealthOpportunity` y avisos de exploración)*
  Elegir entre avanzar con antorcha (mejor visión, más fácil que te vean) o a oscuras en sigilo para **sorprender guardias dormidos**, apuñalar o robar el cofre sin iniciar combate.
- [x] **SK2.4 · Estado persistente «Limpio ✓» y repoblación orgánica:** *(✅ `evaluatePoiClearState` conectado a `party/world-map.js` y puestos avanzados)*
  Las mazmorras limpiadas se marcan en el mapa con `Limpio ✓`; semanas después pueden ser reclamadas por bandidos, cultistas o facciones si el jugador no las asegura como puesto.

**Criterio de hecho:** una mazmorra procedural ofrece al menos 1 nota/lore interactiva, 1 cerradura/trampa forjable, 1 puzle/palanca, botín físico en cofre, jefe y atajo de vuelta.

---

### ⚔️ Pilar SK3 · Facciones Ingresables y Cadenas de Gremio *(Los 4 Gremios de Skyrim)*
*Objetivo: poder ignorar la historia principal durante horas viviendo arcos completos de facción.*

- [x] **SK3.1 · Membresía real y rangos internos (`campaign/guild-orders.js`, sobre `factions.js` + `contract-chains.js`):** *(✅ 5 rangos con salario semanal y tensiones entre órdenes rivales)*
  Rangos por orden (*Iniciado → Agente → Veterano → Campeón → Maestro*) con salario/ventajas, sede propia y tensiones reales cuando dos órdenes tienen intereses opuestos.
- [x] **SK3.2 · 4 Órdenes jugables en mundo abierto** *(✅ cadenas de 5 misiones con giro en la 4.ª, radiantes infinitos y reliquia exclusiva)* (cada una con reclutador, cadena de 5–8 misiones con giro, encargos radiantes infinitos y set/reliquia exclusiva):
  1. **Orden del Alba** *(estilo Compañeros / Guardia)* — honor, purga de criptas, escoltas y defensa de aldeas.
  2. **Cofradía de la Sombra** *(estilo Gremio de Ladrones / Hermandad)* — robos planificados, chantajes, red de peristas y ganzúas maestras.
  3. **Círculo Arcano** *(estilo Colegio de Magos)* — anomalías rúnicas, tomos prohibidos, encantamiento superior y conjuros de círculo alto.
  4. **Hermandad de Cazadores** *(conectada con Caza Élite Witcher)* — rastreo de alfas, alquimia anti-monstruo y trofeos legendarios.
- [x] **SK3.3 · Reputación y *bounty* por comarca (`campaign/crime.js` + `jail.js`):** *(✅ `bountyByRegion`, `guardEncounterChoices` y `resolveBribe` en `party/travel.js`)*
  Ser venerado en una región y perseguido en otra; guardias que te reconocen al cruzar puertas, sobornos, huida o cumplir condena en calabozo.

**Criterio de hecho:** el jugador puede alistarse en al menos 2 órdenes distintas, subir de rango completando su cadena, obtener su reliquia/set exclusivo y ver reacciones locales diferenciadas por comarca.

---

### 🎭 Pilar SK4 · Mundo Vivo que te Encuentra *(Eventos Espontáneos y Rutinas)*
*Objetivo: que la aventura ocurra a tu alrededor sin depender de que pulses un botón de menú.*

- [x] **SK4.1 · Director de Encuentros Espontáneos (`campaign/world-director.js`):** *(✅ `rollWorldDirectorEvent` conectado a `travelWithTime` en `party/travel.js`)*
  Al entrar a una plaza, posada o cruce de caminos:
  - Un **mensajero** te entrega una carta sellada (`letters`) que abre una misión o aviso urgente.
  - Dos PNJ **discuten en la taberna** revelando una pista o encargo orgánico.
  - **Matones a sueldo** o rivales (`grudges.js` + `nemesis.js`) te emboscan días después de robar, estafar o traicionar.
- [x] **SK4.2 · Rutinas reales de PNJ por hora (`hours.js` + `whereabouts.js`):** *(✅ `npcRoutineStatus` y `npcReactiveGreeting` expuestos en `party/town.js`)*
  Herreros y tenderos cierran al caer la noche y acuden a la taberna; guardias cambian turno; los PNJ reaccionan a tu reputación visible (armadura legendaria, títulos, crimen o dragón abatido).
- [x] **SK4.3 · Economía dinámica regional:** *(✅ `regionalEconomyFactor` conectado a `shopHere()` en `party/town.js` con el Overworld)*
  Precios que reaccionan a estaciones, asedios y seguridad de rutas (limpiar un nido de bandidos reduce costes y atrae caravanas al pueblo).

**Criterio de hecho:** durante una hora de juego libre, al menos 2 eventos te abordan de forma espontánea (mensajero, discusión o represalia) y los PNJ cambian de lugar y comentario según la hora y tus actos.

---

### 🏡 Pilar SK5 · Progresión por Uso, Hogar Propio *(Hearthfire)* y Alquimia/Encantamiento
*Objetivo: sentir que cada acción te hace mejor y que tienes un hogar real al que volver.*

- [x] **SK5.1 · Maestría por uso (`rules/skill-mastery.js`, extendiendo `survival-skills.js`):** *(✅ 6 disciplinas, XP pasiva y micro-bonos acotados `+0..+3`)*
  Pelear con espadas/arcos, lanzar escuelas mágicas, usar sigilo, persuadir o forzar cerraduras otorga XP pasiva en esa maestría (micro-bonos equilibrados que complementan —sin romper— la curva D&D 2024).
- [x] **SK5.2 · Hogar y Base Personalizable (`campaign/homestead.js`, sobre `survival-advanced.js` + `guild-buildings.js`):** *(✅ 4 niveles de propiedad, 5 salas, trofeos, maniquíes y bonos pasivos)*
  Adquirir o construir tu propia casa/torre/bastión con:
  - **Sala de Trofeos:** colgar trofeos de Caza Élite con buffos pasivos.
  - **Armería / Maniquíes:** exponer y cambiar rápidamente sets 2/4 y reliquias.
  - **Estación de Alquimia y Encantamiento:** laboratorio propio.
  - **Establo / Corral:** ver tu fauna domada con sus bonos.
  - **Alojamiento:** compañeros descansando disponibles para conversar.
- [x] **SK5.3 · Alquimia y Encantamiento experimental:** *(✅ `experimentAlchemy` con 8 ingredientes y `disenchantItem` en `party/hub.js`)*
  Combinar ingredientes para descubrir propiedades ocultas y desencantar objetos mágicos para aprender runas/encantamientos nuevos.

**Criterio de hecho:** usar sigilo/armas/magia sube su maestría real; el jugador posee un hogar donde exhibe un trofeo de alfa y un set 2/4 en armería.

---

### 🎧 Pilar SK6 · Inmersión Sensorial AAA, Arte Completo y Cierre PC + Android
*Objetivo: acabado audiovisual y táctil de producto comercial en escritorio y móvil.*

- [x] **SK6.1 · Director de Audio Multicapa (`ui/audio-director.js`, evolucionando `scene-audio.js` + `sound-bank.js`):** *(✅ 9 perfiles de escena, 6 capas de clima/hoguera con crossfade y 8 SFX táctiles en `party/narration.js`)*
  Capas con *crossfade* suave para exploración (día/noche), clima (lluvia/tormenta/viento), taberna, mazmorra tensa, combate y jefe épico, además de SFX táctiles de UI (pergamino, monedas, acero, frasco, subida de nivel).
- [ ] **SK6.2 · Cierre de arte pendiente (`M9.1` / [[PIXELLAB_PENDIENTE]]):** *(🟡 Pipeline `tools/pixelize-art.mjs` listo; faltan lotes de imágenes finales)*
  Pipeline híbrido (**Nano Banana + postprocesado *nearest-neighbor* en Node**) o PixelLab para completar retratos, bestiario de tier alto, iconos de puntos de interés del overworld y reactivar `PORTRAIT_MOODS`.
- [ ] **SK6.3 · Fricción cero y cierre APK Android (`A6–A9` de [[ROADMAP_APK_ANDROID]]):** *(🟡 Panel AAA táctil `ui/skyrim-hub-panel.js` + CSS `.sk-*` conectado en `hub-orders-home`; faltan pruebas físicas Android `A6–A9`)*
  Elevar los últimos popups de tipo formulario al estándar visual de la nueva **Hoja de Personaje (4 pestañas)**, pulir gestos táctiles del overworld y validar la APK en dispositivo físico.

**Criterio de hecho:** el juego cambia suavemente de música/ambiente entre ciudad, taberna, mapa, mazmorra y jefe, y funciona con fluidez tanto en PC como en Android.

---

## ⚖️ 4. Plan de Ejecución por Oleadas

| Oleada | Pilares | Impacto en «sensación Skyrim» | Por qué en este orden |
| :---: | :--- | :---: | :--- |
| **S1** | **SK1 · Overworld Explorable** | 🔥🔥🔥🔥🔥 | Da sentido espacial a *todo* lo que ya existe (Supervivencia, Caza Élite, Banter, Cazador, Puestos Avanzados). |
| **S2** | **SK2 · Mazmorras + SK4 · Director de Mundo Vivo** | 🔥🔥🔥🔥🔥 | Hace que cada cueva descubierta valga la pena y que el mundo te busque a ti con eventos y rutinas. |
| **S3** | **SK3 · 4 Órdenes Ingresables + SK5 · Maestría y Hogar** | 🔥🔥🔥🔥 | Multiplica la rejugabilidad libre durante decenas de horas sin depender de una sola trama. |
| **S4** | **SK6 · Audio Multicapa, Arte y Pulido PC/Android** | 🔥🔥🔥🔥 | Remata la atmósfera, la identidad visual y el cierre en dispositivo móvil. |

> [!TIP]
> **Atajo de máximo impacto:** solo con completar **Oleada S1 (`SK1`)** el salto percibido respecto a un RPG de menús es radical: al poder caminar, desviarte hacia una ruina que viste en la brújula y acampar en mitad del bosque bajo la lluvia, el juego deja de parecer una lista de nodos y empieza a sentirse como **un verdadero mundo abierto**.

---

## 📍 5. Marcador Maestro (`SK1`–`SK6`)

| Pilar | Enfoque | Módulos principales (nuevos o evolucionados) | Oleada | Estado |
| :--- | :--- | :--- | :---: | :---: |
| **SK1** | Overworld paso a paso, niebla, brújula, actores móviles, campamento *in situ* | `world/overworld-grid.js`, `world/overworld-actors.js`, `ui/overworld-view.js`, `party/world-map.js` | S1 | ✅ Hecho (2026-12-27) |
| **SK2** | Mazmorras con ritmo/lore/atajo, cerraduras, cofres, sigilo/dormidos, `Limpio ✓` | `world-builder/dungeon-ecology.js`, `board/lock-picking.js`, `board/leftovers.js`, `board/interactables.js`, `board/sleepers.js` | S2 | ✅ Hecho (2026-12-27) |
| **SK3** | 4 Órdenes ingresables con rangos/cadenas y *bounty* por comarca | `campaign/guild-orders.js`, `campaign/factions.js`, `campaign/contract-chains.js`, `campaign/crime.js` | S3 | ✅ Hecho (2026-12-27) |
| **SK4** | Director espontáneo (mensajeros, discusiones, matones), rutinas y economía viva | `campaign/world-director.js`, `campaign/hours.js`, `campaign/grudges.js`, `campaign/nemesis.js` | S2 | ✅ Hecho (2026-12-27) |
| **SK5** | Maestría por uso, Hogar Hearthfire (trofeos/armería) y alquimia/encantamiento | `rules/skill-mastery.js`, `campaign/homestead.js`, `campaign/survival-advanced.js` | S3 | ✅ Hecho (2026-12-27) |
| **SK6** | Audio ambiental multicapa, arte pendiente y cierre físico APK Android | `ui/audio-director.js`, `ui/skyrim-hub-panel.js`, `tools/pixelize-art.mjs`, `public/img/`, `app-android/` | S4 | 🟡 Código y Audio/UI listos · Faltan lotes de arte y test físico Android |

---

## 🔗 6. Enlaces

- [[HOME]] · [[MASTERPLAN_MUNDO_ABIERTO]] · [[ROADMAP_MASTERPIECE_ROL]]
- [[ROADMAP_APK_ANDROID]] · [[PIXELLAB_PENDIENTE]] · [[LO_QUE_FALTA]] · [[POR_HACER]]
