---
title: Masterplan — De Campañas Guiadas a Mundo Semiabierto y Abierto
tags: [masterplan, roadmap, mundo-semiabierto, mundo-abierto, sandbox, mejora-grafica, dnd]
created: 2026-12-27
updated: 2026-12-27
author: DanielJHesseling / Antigravity AI
---

# 🗺️ Masterplan: Mundo Semiabierto → Abierto (con Mejora Gráfica)

> [!IMPORTANT]
> **Qué es este documento.** Es la hoja de ruta unificada que ordena todos los planes activos del proyecto hacia un RPG de rol sistémico donde el jugador pueda moverse libremente y hacer lo que quiera, primero en modo **semiabierto** (campañas con historia fuerte y libertad de exploración) y después en modo **abierto / sandbox** (mundos vivos e infinitos sin raíles obligatorios), con un **pilar transversal de mejora gráfica**.
>
> **Reglas que se mantienen:**
> - El motor decide; **0 tokens** para todo el bucle sistémico (la IA es opcional, en Fase 6).
> - **Nada se rompe ni se borra:** las campañas guiadas (`gremio`, `1387`, `costa`, `ocaso`, `pantalla`) siguen funcionando igual (`world.mode: "guiado"` por defecto). Lo oculto sigue en [[LO_OCULTO]].
> - **El contenido es datos** editables sin programar.
> - **No se toca [[GEM_DIRECTOR_UX]]** (se usa externamente con capturas).

---

## 📊 1. Radiografía real del proyecto (medida el 2026-12-27)

| Capa | Estado real en el repo | Qué significa |
| :--- | :--- | :--- |
| **Motor (`public/scripts/game-engine/`)** | **439 módulos** (438 alcanzados por el juego, 1 solo de herramientas: `gem-guide.js`) | Combate D&D 2024, magia, lesiones, economía, facciones, crimen, reputación, gremio, vínculos, romances, mazmorras multipiso, botín y generación procedural. |
| **Cableado (`public/scripts/party/`)** | **72 módulos** | Separado por dominios tras J15.1 (`party.js` es solo fachada). |
| **Pruebas (`tests/`)** | **277 suites** + bots E2E (`ProbarCampañas.exe`) | Red de seguridad sólida para iterar sin romper campañas existentes. |
| **Compendio y campañas** | **28 archivos de compendio** y **6 campañas completas** (`gremio`, `1387`, `strahd`, `costa`, `ocaso`, `pantalla`) | Masa crítica de datos (frases, charlas, quedadas, actos, romances, misiones personales). |
| **Arte PixelLab** | **280+ sprites** (retratos, escenarios, bestias, objetos y piezas de tablero) | Base visual pixel art lista y ampliable desde [[PIXELLAB_PENDIENTE]]. |
| **Dupla / Modo Manager** | **E10 implementado** (`strategist.js`) | Estratega + Guardaespaldas y control flexible (0 a todos manuales). |
| **APK Android** | **En marcha** (commit `96736cf01`) | «Servidor de bolsillo» en `public/scripts/sin-servidor/` (`cargador.js`, `disco.js`, `interceptor.js`, `rutas.js`), `app-android/` (Capacitor), `tools/apk.mjs`, `CrearAPK.exe`, `MontarAPK.exe` y [[TUTORIAL_APK_ANDROID]]. |

---

## 🔎 2. Diagnóstico: la paradoja de tu proyecto

> **~70 % del motor de un RPG de mundo abierto ya existe y está probado, pero hoy está encerrado detrás de interruptores globales o sin una capa de agencia que el jugador pueda tocar.**

En el código ya viven y pasan tests:
- **Libertad de mundo:** `world/growth.js` (explorar y descubrir sitios nuevos), `travel.js`, `road.js`, `road-cards.js`, `mounts.js`, `ships.js`, `seasons.js`, `festivals.js`, `fortune.js`, `news.js`, `people-fate.js`, `hours.js`, `whereabouts.js`.
- **Libertad de acción:** `campaign/crime.js` (robar en tiendas, nivel de buscado, guardias), `jail.js`, `grudges.js`, `rivals.js`, `nemesis.js`, `prisoners.js`, `word-duel.js` (convencer/regatear), `tavern-brawl.js`, `tavern-dice.js`, `card-game.js`, `cases.js`, `forage.js`, `patronage.js`, `trophies.js`, `rules/field-magic.js`.
- **Consecuencias y memoria:** `factions.js`, `world-marks.js`, `world-memory.js`, `world-echoes.js`, `aftermath.js`, `campfire-arguments.js`, `departures.js`.

**Los 4 cuellos de botella que frenaban la sensación de «hacer lo que quieras»:**
1. **Interruptores globales:** `GUIDED_MODE`, `FACTION_WORLD` y `STORY_DEADLINES` eran globales para todo el juego en vez de depender de cada campaña (`world.mode`).
2. **Falta de gramática de verbos libres con cualquier PNJ:** solo unos pocos PNJ tienen diálogo con ramas; faltan opciones universales (preguntar rumor, pedir encargo, regatear, intimidar, sobornar, robar, retar, reclutar) cableadas a los módulos ya construidos.
3. **Mundo estático entre visitas y viaje sin riesgo:** faltan regiones con nivel/peligro, encuentros por franja horaria, estados mutables de localizaciones (`states[]`) y mazmorras multipiso persistentes.
4. **Separar libertad sistémica (0 tokens) de libertad libre con IA (J17):** sin IA el techo ya es altísimo (*Battle Brothers + Mount & Blade + Persona + Curse of Strahd*); la IA opcional en Fase 6 desbloquea la acción improvisada escrita.

---

## 🧩 3. Encaje de roadmaps existentes

| Roadmap / Análisis | Estado | Papel en este Masterplan |
| :--- | :---: | :--- |
| [[ROADMAP_SIN_CONEXION]] | ✅ 100 % | Base terminada (cerrable / archivable). |
| [[ROADMAP_ENTRETENIDO]] | ✅ ~99 % | Base terminada tras enganchar `estatua-gema.png` (hecho en Fase 0) y cerrar decisiones de cifras. |
| [[ROADMAP_CONTENIDO_DND]] | 🟡 ~90 % | Reglas 2024: falta bolsa compartida Ki/Imposición de manos, magia nivel 1 paladín/explorador y acciones legendarias para jefes de Fase 3. |
| [[ROADMAP_APK_ANDROID]] | 🟡 ~65 % | Servidor de bolsillo y Capacitor ya en código (`96736cf01`). Faltan pruebas y copias reales en móvil (A6–A9). |
| [[ROADMAP_MUNDO_SEMIABIERTO_STRAHD]] | ⬜ 0 % → arrancado | **Columna vertebral del Semiabierto** (S0–S11). S0.2/S0.3/S0.5 arrancan en Fase 0. |
| [[ROADMAP_AUTOMATIZAR]] | ⬜ Futuro | **Columna vertebral del Abierto / Sandbox** (G1–G6). G1.1 y G5 se adelantan a Fase 2; G4 cierra Fase 5. |
| [[ANALISIS_JUGABILIDAD_CONTENIDO]] | 🟡 E10 hecho | Integra **E9.1** (agendas/fiestas/coste de vida), **E9.2** (trofeos únicos), **E9.3** (sumideros de oro) y **E9.4** (encargos de 3–5 pasos). |
| [[LO_QUE_FALTA]] | Activo | Rescata `T9` (`hours.js`), `K4` (error 500 guardado), `B6` (reglas de tablero en datos), `T8` (crónica unificada) e `I1–I4` (capa de IA). |

---

## 🛣️ 4. Las 6 fases del Masterplan

```mermaid
flowchart LR
    F0["Fase 0: Cierre, Saneamiento y Cimientos (3 modos)"] --> F1["Fase 1: Mapa, Regiones, Viaje y Peligro"]
    F1 --> F2["Fase 2: Agencia Libre (Verbos, Crimen, Caza y Sandbox)"]
    F2 --> F3["Fase 3: Mundo Vivo (Estados, Facciones, Tarokka y Cazador)"]
    F3 --> F4["Fase 4: Mazmorras Multipiso, Curva 1-10 y Rendimiento"]
    F4 --> F5["Fase 5: Mundo Abierto Infinito y Editor Universal"]
    F5 -.-> F6["Fase 6 (Opcional): Capa de IA Mixta (Acción Libre)"]
```

### Fase 0 · Cierre, Saneamiento y Cimientos (3 modos por campaña)
*Objetivo: dejar la casa ordenada y separar `guiado`, `semiabierto` y `abierto` sin romper ninguna campaña.*
- [x] **Masterplan y wiki al día:** creado este documento, actualizados [[HOME]] y el estado de [[ROADMAP_APK_ANDROID]].
- [x] **Saneamiento de claves (`state-registry.js`):** registradas `commander` y `companyName` (de E10) para puntos de retorno y comprobador en verde.
- [x] **Sprite `estatua-gema.png` conectado (MG1):** `terrainTile` en `ui/pixel-art.js` ya dibuja la estatua con gema cuando `cell.on` es verdadero (y usa `estatua` como respaldo).
- [x] **Cimientos de 3 modos (`S0.2`, `S0.3`, `S0.5`):** `campaign/world-mode.js` (`guiado` | `semiabierto` | `abierto`, alias `sandbox`, e interruptor `SEMIOPEN_PREVIEW`), `campaign/schema-mundo.js`, integración con `guided-mode.js`, `factions.js`, `plot.js`, `campaign-pack-schema.js`, `campaign-pack.js`, `campaign-importer.js`, `party/world.js` y regeneración de [[GEM_CREAR_CAMPANA]].
- [ ] **Cierre de APK en móvil (A6–A9):** probar copias `.partida.json`, importación de campañas y rendimiento real en Android.
- [x] **Cierre D&D 2024 (tanda 2):** bolsa compartida de Ki (monje, descanso corto) e Imposición de manos (paladín, 5 × nivel, descanso largo) en `rules/class-pools.js`, y magia desde nivel 1 para medio lanzadores (paladín y explorador). Queda decidir cifras finales de [[ROADMAP_ENTRETENIDO]] / [[ROADMAP_CONTENIDO_DND]].
- [x] **Reconciliar y trocear Strahd (`S0.4`):** `wiki/campanas/strahd/` repartido en `comun.json` + 7 `regiones/*.json` (preservando `original.json` y mejoras E1.4/E1.5 en `comedor_ravenloft` y `patio_argynvostholt`), con soporte regional y compatibilidad legada en `tools/campana-a-paquete.mjs` y `tools/guion-word.mjs`.
- [x] **Línea base de Strahd (`S0.6`):** `public/mundos/strahd.pack.json` = **221,9 KB (227.253 bytes)**, 14 localizaciones (8 iniciales, 6 escondidas), 18 tableros, 36 PNJ, 5 confidentes, 19 bichos, 28 objetos, 15 encargos, 41 rumores, 13 hitos, densidad «Llega al listón».
- [x] **Pendientes técnicos previos verificados:** `K4` (error 500 al guardar chat) ya resuelto en commit `3b97eb4be` (`tryWriteFileWithRetry` en `src/util.js` y `src/endpoints/chats.js`); `T9` (`hours.js`) ya conectado en `party/town.js` modo B con `closeShopCards`.

> **Estado de Fase 0:** toda la parte de código, motor y cimientos está **100 % terminada** y lista para arrancar la **Fase 1**. Solo quedan las pruebas físicas de la APK en móvil (`A6–A9`).

### Fase 1 · Mapa, Regiones, Viaje Libre y Riesgo (`S1` + `S2` + `E9.1`) ✅ **Hecho (2026-12-27)**
*Objetivo: abrir el mapa y sentir que moverte por el mundo es jugar.*
- [x] `world.regions[]` con nivel recomendado, bioma, peligro y encuentros (`S1.1`, `world/regions.js`, `campaign/schema-mundo.js`, `campaign-pack-schema.js`, `campaign-importer.js`, `party/world.js`).
- [x] Rutas en **franjas horarias** (1–3), tipo de camino (`camino`, `sendero`, `rio`, `paso`, `campo_traviesa`) y peligro propio (`S1.2`, `world/travel.js`, `campaign-import.js`, `text-map.js`).
- [x] Viaje libre con aviso de nivel, tipo/peligro de ruta, llegada de noche y opción «Esperar al alba» (`S1.3`, `S2.3`, `party/travel.js`).
- [x] Mapa del mundo sobre imagen (`worldMapImage`), etiquetas de región con nivel, marcas en franjas y zoom/arrastre ratón+táctil (`S1.4`, **MG1**, `world/map-layout.js`, `ui/campaign-map.js`, `public/css/mundo-vivo.css`, `party/world-map.js`).
- [x] Encuentros por región/franja/estación, ritmo sin fatiga (`MAX_FIGHT_STREAK = 2`, `G6.1`), triviales rápidos y tableros con salida (`S2.1`, `S2.4`, `world/encounters.js`, `travelStreak` en `state-registry.js`).
- [x] Sucesos con disparadores `when.region` y `when.franja` (`S2.2`, `campaign/suceso-triggers.js`, `party/narration.js`).
- [x] Presión de tiempo orgánica (`E9.1`, `campaign/schedule-pressure.js`, `townAgendaLines()` en `party/town.js`).
- [x] **Barovia (Strahd) poblada (`S1.6`, `S2.6`):** 7 regiones con encuentros de día y de noche (100 % enemigos reales del bestiario), coordenadas `map: { x, y }` en las 14 localizaciones y tramos cortos en franjas. Pruebas en `tests/game-engine-fase1-mundo.test.js`.

### Fase 2 · Agencia Libre sin IA («Hacer lo que quieras») + Creación Procedural Rica ✅ **Hecho (2026-12-27)**
*Objetivo: que al llegar a un sitio sin misión escrita sigas teniendo un RPG lleno de decisiones, con mundos generados mucho más ricos y retratos sin siluetas.*
- [x] **Menú de verbos universales con cualquier PNJ (`G1.1`, `MG3`):** `campaign/npc-agency.js` integrado en `party/talk.js` (`Pedir encargo`, `Sobornar`, `Carterismo` con CD y `wanted` de `crime.js`, `Jugar a los dados`) y estilos táctiles en `public/css/mundo-vivo.css`.
- [x] **Modelo de creación procedural rico (`G1.4`, `G3.2–G3.4`, `G2.3`):** `world-builder/procedural-world.js` con 5 arquetipos (`frontera`, `terror`, `intriga`, `guerra`, `misterio`), regiones con niveles y encuentros día/noche del bestiario real, coordenadas de mapa orgánicas, sitios enriquecidos con `sights` y rumores cruzados, PNJ con secreto/miedo/voz/agenda, reliquias procedurales con historia, ganchos de trasfondo y `enrichDiscoveredPlace()` en `party/world-growth.js` y `campaign/seed-pack.js`.
- [x] **Retratos deterministas sin silueta (`MG2`, `G1.5`):** `proceduralPortrait()` en `ui/pixel-art.js` (elige siempre un PNG existente por oficio/género/hash en `retratos/heroes/`), conectado con `fallback: true` en `ui/shell/town-scene.js`.
- [x] **Trofeos de jefes únicos y forja ampliada (`E9.2`):** `BOSS_TROPHIES`, clase `esencia`, 4 recetas nuevas (`capa_sigilo`, `amuleto_esencia`, `brazales_caza`, `arma_plata`) y `craftedItemFor()` conectados en `party/town.js`.
- [x] **Encargos en cadenas de 3–5 pasos (`E9.4`):** `campaign/contract-chains.js` (`rastro`, `obstaculo`, `giro`, `climax`, `entrega`), clave `contractChain` registrada en `state-registry.js` e integrada en `party/contracts.js` con diálogo limpio `openContractChainStep()`.
- [x] **Economía de compañía de nivel alto (`E9.3`, `E10`):** `campaign/company-investments.js` con 5 inversiones (500–2500 oro), conectadas en `party/hub.js`, recompensa en `party/contracts.js` y `scoutBonus` en `party/travel.js` / `world/encounters.js`.
- [x] **Botones claros en UI sin comandos:** fichas `contract-step` y `case-open` en `ui/shell/action-chips.js` + `party/shell.js`, y tira de agenda diaria (`ts-agenda`) en `ui/shell/town-scene.js`. Pruebas en `tests/game-engine-fase2-agencia.test.js`.

### Fase 3 · Un Mundo que Cambia Contigo + Gran Mejora de Combate ✅ **Hecho (2026-12-27)**
*Objetivo: que el mundo tenga agenda propia, dos partidas nunca sean iguales y el combate resulte táctico, variado y vistoso.*
- [x] **Estados mutables de localización con variantes gráficas (`S3`, `MG1`):** `world/location-states.js` (`normalizeLocationStates`, `applyLocationState`, `stateBackdropFor`, `matchStateForFactionOutcome`), clave `locationStates` en `state-registry.js`, activación automática en `party/factions.js`, aplicación en `party/world.js`, insignia `.ts-state-badge` y fondo `stateArt` en `ui/shell/town-scene.js`.
- [x] **Facciones vivas medidas (`G3.1`):** `MAX_ACTIVE_CLOCKS = 3`, `activeFactionClocks()` y `spokenFactionNews()` en `campaign/factions.js` y `party/factions.js`.
- [x] **Hilos paralelos + hitos ancla + sugerencia de compañero (`S4`, `G6.3`):** `campaign/parallel-threads.js` conectado con `thread`/`anchor` en `campaign/plot.js`, `activeThreadsNow()`/`companionLeadNow()` en `party/plot.js` y sugerencia sutil en `party/shell.js`.
- [x] **Sorteo del mundo / Tarokka (`S6`):** `world/world-draws.js` + clave `worldDraws` en `state-registry.js` + 3 lecturas reales de Tarokka en `wiki/campanas/strahd/comun.json`.
- [x] **Enemigo cazador (`S7`):** `world/hunter.js` + clave `hunterState` en `state-registry.js` + Strahd von Zarovich acechando en Barovia (`party/travel.js`).
- [x] **Nuevos conjuros y habilidades de combate:** +9 conjuros de niveles 2–5 en `public/compendio/conjuros.json` (*Ráfaga de viento*, *Tormenta de hielo*, *Marchitar*, *Puerta dimensional*, *Custodia contra la muerte*, *Cono de frío*, *Golpe flamígero*, *Curar heridas en masa*, *Inmovilizar monstruo*) y +8 habilidades tácticas en `public/compendio/habilidades.json` (druida, brujo, clérigo, mago/hechicero).
- [x] **Combos elementales explosivos:** 5 nuevos combos en `rules/tags.js` (*¡Electrocución!*, *¡Deflagración!*, *¡Fractura helada!*, *¡Purificación!*, *¡Llamarada!*) con daño extra real aplicado en `party/magic.js`.
- [x] **Acciones legendarias de jefes épicos:** `combat/legendary-actions.js` conectado en `party/combat-flow.js` (recarga por turno del jefe, disparo al acabar turno de un héroe).
- [x] **Mejoras gráficas del combate VTT (`MG1`, `MG3`):** nuevos pasos `aoe`, `combo` y `legendary` en `ui/combat-vtt/fx.js` + `party/combat-fx.js`, proyectiles coloreados por elemento, sacudida `.vfx-board-shake` en críticos y estilos GPU-friendly en `public/css/combat-vtt.css`. Pruebas en `tests/game-engine-fase3-mundo-combate.test.js`.

### Fase 4 · Mazmorras Multipiso, Curva 1–10 y Rendimiento + Rediseño de Avisos (`MG3`) ✅ **Hecho (2026-12-27)**
*Objetivo: exploración de mazmorras persistentes, equilibrio por regiones, rendimiento fluido en PC y Android, y avisos/toasts limpios.*
- [x] **Rediseño y filtrado de avisos y toasts (`MG3`):** `shouldShowToast()` en `ui/shell/notices.js` + `party/shell.js` (oculta consejos/guardados rutinarios que quedan en la bandeja), `filterInterestingAsides()` en `ui/vn-aside.js` + `game-shell.js` (quita spam mecánico de ataques/daño de la novela visual) y estilo de cristal oscuro en esquina superior derecha en `public/css/game-shell.css`.
- [x] **Mazmorras multipiso persistentes (`S5`):** `board/multi-floor.js` (`normalizeFloors`, `floorTransition`, `snapshotFloorState`, `applyFloorState`, hasta 40×30), clave `dungeonMemory` en `state-registry.js`, conectada en `party/board.js`.
- [x] **Curva 1–10 por regiones (`S8`):** `campaign/level-curve.js` (`analyzeRegionCurve`), integrado en `checkCurrentWorld()` en `party/menus.js`.
- [x] **Reglas declarativas de tablero (`B6`):** `board/board-rules.js` (`normalizeBoardRules`, `evaluateBoardRules`), conectado en `party/combat-flow.js`.
- [x] **Crónica unificada (`T8`):** `unifiedChronicle()` en `campaign/chronicle.js` + `unifiedChronicleNow()` en `party/menus.js`.
- [x] **Guardado ligero con diffs y poda (`S9`):** `campaign/save-diff.js` (`computeStateDiff`, `applyStateDiff`, `pruneMetadataForSave`, `estimateSaveSizeBytes`), conectado en `party/checkpoints.js`. Pruebas en `tests/game-engine-fase4-mazmorras-ux.test.js`.

### Fase 5 · Mundo Abierto Infinito y Editor Universal (`G2` + `G4` + `S10` + `S11` + `K9`) ✅ **Hecho (2026-12-27)**
*Objetivo: mundos semiabiertos/abiertos sin programar, tanto por botón como con Gems.*
- [x] **Botón y generador «Mundo abierto nuevo» (`G4`):** `world-builder/open-world-generator.js` (5 arquetipos, 3 tamaños `pequeno`/`mediano`/`grande`, regiones escalonadas 1–10, facciones vivas, cazador temático por arquetipo, 3 cartas de destino, estados mutables y mazmorra multipiso con `floors[]` y `rules[]`), modal `ui/open-world-creator.js`, botón `#cw-new-open-world` en `ui/campaign-wizard.js` y flujo `startOpenWorldCreator()` en `public/scripts/campaigns.js`.
- [x] **Arcos personales, romances y ganchos procedurales (`G2`, `G2.3`):** `generateProceduralCompanionArcs()` genera romances completos (3 citas + noche + pareja + epílogo), misiones personales jugables y charlas iniciales, más gancho de trasfondo del héroe en el hito ancla inicial.
- [x] **Pestaña «Mundo» en el editor y el taller (`S10`):** ampliados `campaign/campaign-editor.js` y `ui/campaign-editor.js` (modo, imagen de mapa, regiones, cazador y sorteo preservando `encounters`/`omens`), y nueva opción `Configurar mundo` en `ui/world-workshop.js` / `party/menus.js`.
- [x] **Contrato único para ambos Gems (`K9`) y soporte de `floors`/`rules`:** `BOARD_FLOORS_PROPERTY`, `BOARD_RULES_PROPERTY`, `UNIFIED_GEM_CONTRACT`, `validateUnifiedGemContract` y `gemOpenWorldContractMarkdown` en `campaign/schema-mundo.js`, conectados en `campaign-pack-schema.js`, `campaign-pack.js`, `campaign-importer.js`, `ui/campaign-workshop.js` y `tools/gem-instructions.mjs`.
- [x] **Prueba de fuego (`S11`):** segunda campaña grande («La Marca de Ceniza») verificada de punta a punta en `tests/game-engine-fase5-mundo-abierto.test.js` (`normalizePack` → `validatePack` → `analyzeRegionCurve` → `checkWorldDensity` → `rollWorldDraws` → `advanceHunter` → `applyLocationState` → `evaluateBoardRules` → `normalizeFloors` → `importPack`).

### Fase 6 (Opcional) · Capa de IA «Libertad de Mesa» (`J17` + `I1–I4`) ✅ **Hecho (2026-12-27)**
*Objetivo: improvisación libre manteniendo 0 tokens en el resto del juego.*
- [x] Modo «Mixto» con tope de gasto estimado (`I2`, `I4`, `campaign/ai-mixed-mode.js`: aviso al 80 % y repliegue automático a `motor`).
- [x] Árbitro determinista de acción libre conectado a `campaign/intents.js`, detección de exploración (`growth.js`) y prompt mínimo acotado (`buildConstrainedNarrationPrompt`).
- [x] Enriquecimiento narrativo asistido opcional (`mergeAssistedFlavor` con `offlineOnly` y protección de campos mecánicos). *(Queda solo probar con proveedor real si el usuario activa modo Mixto.)*

### Pilar Extra · Supervivencia, Cocina, Crafteo y Campamento (estilo Ark / Palworld) ✅ **Hecho (2026-12-27)**
*Objetivo: que sobrevivir, recolectar, cocinar, aprender planos y automatizar tu campamento sea un bucle RPG profundo con 0 tokens.*
- [x] **Vitales y termorregulación en °C:** `rules/survival-vitals.js` (`hipotermia`, `frio`, `templado`, `calor`, `insolacion` según bioma, estación, franja, clima, equipo térmico, estaciones de campamento y buffos de comida).
- [x] **6 Habilidades de Supervivencia y Puntos de Plano (Engramas):** `rules/survival-skills.js` (niveles 1–10 en `recoleccion`, `mineria`, `caza`, `cocina`, `artesania`, `construccion`, +2 pts de plano por subida).
- [x] **20 Recursos, Nodos por Bioma, Herramientas T1–T2 y Despiece de Bestias:** `campaign/survival-resources.js` conectado al botín de combate en `party/loot.js` y a forrajear en `party/travel.js`.
- [x] **7 Estaciones, 9 Recetas de Cocina y 17 Recetas de Crafteo (Tiers 1–4):** `campaign/survival-crafting.js` (`hoguera`, `refugio`, `banco`, `caldero`, `forja`, `trampas`, `empalizada`, platos con buffos reales y objetos D&D entregados al inventario).
- [x] **Automatización de campamento estilo Palworld:** tareas asignables a compañeros (`talar`, `minar`, `cazar`, `recolectar`, `cocinar`, `vigilar`) + ayuda automática de la mascota y red de trampas al pasar cada día.
- [x] **UI interactiva y acceso directo:** `ui/survival-hub.js` (5 pestañas en vivo), estilos `.sv-*` en `public/css/mundo-vivo.css`, botón **«Supervivencia»** con punto de alerta en `game-shell.js`, ficha rápida en `action-chips.js` y comando `/supervivencia [pestaña]` en `party/commands.js`. Pruebas en `tests/game-engine-supervivencia-crafteo.test.js`.

---

## 🎨 5. Pilar Transversal · Mejora Gráfica (MG)

Petición explícita de Daniel para elevar el acabado visual en paralelo a las fases del Masterplan:

| Línea | Alcance | Cuándo | Estado |
| :--- | :--- | :---: | :---: |
| **MG1 · Tablero VTT y Mundo** | • Conectar sprite `estatua-gema.png` en `terrainTile`.<br>• Fondos y variantes por estado de localización (fiesta, incendio, noche, estación — ✅ `stateArt` Fase 3).<br>• Mapa del mundo ilustrado con niebla, regiones y rutas interactivas (`S1.4` hecho).<br>• Iluminación ambiental, feedback visual de combate (`aoe`, `combo`, `legendary`, proyectiles elementales, sacudida en críticos — ✅ Fase 3) y microtransiciones CSS ligeras para móvil. | Fase 0 → Fase 1 → Fase 3 | ✅ Núcleo hecho (estatua, mapa, estados y VFX combate) |
| **MG2 · Retratos, Bestiario e Iconografía** | • Completar tanda pendiente en [[PIXELLAB_PENDIENTE]] (`El paladín y el monje` y nuevos bichos/retratos).<br>• Selección/variación de retratos por especie, clase y paleta para que ningún PNJ generado en mundo abierto salga con silueta (`G1.5`, ✅ `proceduralPortrait()`).<br>• Revisar y reactivar `PORTRAIT_MOODS` (gestos faciales) cuando la calidad sea homogénea. | Fase 0 → Fase 2 → Fase 3 | 🟡 En progreso (`proceduralPortrait()` hecho) |
| **MG3 · Interfaz, Novela Visual y Móvil** | • Unificar tarjetas y modales antiguos con los nuevos (`H4`).<br>• Diseñar la composición de la novela visual y el menú de verbos libres de agencia para que sea limpio y táctil (✅ Fase 2).<br>• Rediseño de avisos/toasts (cristal oscuro arriba-derecha) y filtrado inteligente de spam mecánico (✅ Fase 4).<br>• **Rediseño visual AAA de combate y diálogo/hablar (✅ Fase 5):** estética obsidiana/latón-oro unificada en barra táctica VTT, botones por rol cromático, grimorio/muelle, iniciativa con anillos metálicos, cartel de turno cinemático, bandeja de dados, novela visual, charlas escritas/quedadas (`.qd-*`/`.dw-*`) y charla libre (`.tk-*`) con retrato real del PNJ.<br>• **Auditoría y unificación de menús/UI (Bloques 1–4, ✅ 2026-12-27):** menú de Pausa simplificado, barra superior depurada, botón «Mundo abierto nuevo» en portada, `.gs-panel` aplicado en 20+ modales/popups y deduplicación de mecánicas (campamento/herrería/charla).<br>• Pulido responsive/ergonómico en la APK de Android (revisando capturas con [[GEM_DIRECTOR_UX]] sin editar sus instrucciones). | Fase 1 → Fase 5 | ✅ Hecho (rediseño AAA combate + hablar + avisos + menús unificados) |

---

## 📍 6. Marcador rápido de Fase 0

| Pieza | Archivo clave | Estado |
| :--- | :--- | :---: |
| Masterplan y enlace en wiki | `wiki/MASTERPLAN_MUNDO_ABIERTO.md`, `wiki/HOME.md`, `wiki/ROADMAP_APK_ANDROID.md` | ✅ Hecho (2026-12-27) |
| Claves `commander` y `companyName` | `game-engine/campaign/state-registry.js` | ✅ Hecho (2026-12-27) |
| Sprite `estatua-gema.png` (MG1) | `game-engine/ui/pixel-art.js`, `tests/game-engine-pixel-art.test.js` | ✅ Hecho (2026-12-27) |
| 3 modos por campaña (`S0.2`, `S0.3`, `S0.5`) | `world-mode.js`, `schema-mundo.js`, `guided-mode.js`, `factions.js`, `plot.js`, `campaign-pack-schema.js`, `campaign-pack.js`, `campaign-importer.js`, `party/world.js` | ✅ Hecho (2026-12-27) |
| Pruebas de modos | `tests/game-engine-world-mode.test.js` | ✅ Hecho (2026-12-27) |
| APK en móvil (`A6–A9`) | `app-android/`, `public/scripts/sin-servidor/` | 🟡 En marcha |
| Bolsa Ki/Manos + magia nv. 1 | `rules/class-pools.js`, `rules/abilities.js`, `rules/spell-slots.js`, `compendio/` | ✅ Hecho (2026-12-27) |
| Strahd por regiones (`S0.4`) y línea base (`S0.6`) | `wiki/campanas/strahd/{comun.json,regiones/*.json}`, `tools/campana-a-paquete.mjs`, `tools/guion-word.mjs` | ✅ Hecho (2026-12-27) |
| `K4` (error 500) y `T9` (`hours.js`) | `src/util.js`, `src/endpoints/chats.js`, `party/town.js` | ✅ Verificado (2026-12-27) |

---

## 🔗 Enlaces

- **Siguiente gran salto (mundo continuo):** [[ROADMAP_SKYRIM_2D]] *(SK1–SK6: overworld explorable, mazmorras con ritmo, 4 órdenes ingresables, mundo vivo, hogar Hearthfire y audio multicapa)*
- **Roadmap de rol completado:** [[ROADMAP_MASTERPIECE_ROL]] *(M1–M10: subclases, dotes, magia nv. 4–9, sets/runas/artefactos, jefes multifase, compañeros, endgame y capa IA Mixta)*
- [[HOME]] · [[POR_HACER]] · [[LO_QUE_FALTA]] · [[LO_OCULTO]]
- [[ROADMAP_MUNDO_SEMIABIERTO_STRAHD]] · [[ROADMAP_AUTOMATIZAR]] · [[ROADMAP_APK_ANDROID]]
- [[ROADMAP_ENTRETENIDO]] · [[ROADMAP_CONTENIDO_DND]] · [[ANALISIS_JUGABILIDAD_CONTENIDO]]
- [[PIXELLAB_PENDIENTE]] · [[GEM_CREAR_CAMPANA]] · [[GEM_GUIONISTA]]
