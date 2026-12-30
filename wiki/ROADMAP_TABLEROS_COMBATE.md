# Roadmap de Generadores de Tableros y Combate Táctico (Estándar RPG AAA)

> **Estado:** Propuesta lista para ejecución (Oleadas C1–C6)  
> **Enfoque:** Elevar los generadores procedurales de arenas/mazmorras y el combate táctico del motor 0-tokens inspirándose en ***Baldur's Gate 3***, ***Divinity: Original Sin 2***, ***Solasta: Crown of the Magister***, ***Into the Breach***, ***XCOM 2***, ***Battle Brothers*** y ***Darkest Dungeon***.

---

## 1. Diagnóstico del estado actual

El repositorio ya dispone de una base sólida y bien modularizada para tableros y combate:

| Módulo existente | Ámbito actual |
| :--- | :--- |
| `world-builder/dungeon-generator.js` | Partición binaria (`rooms`) en 3 tamaños (`small` 14×10, `medium` 20×14, `large` 26×18) y enrutado hacia `shapes.js` |
| `world-builder/shapes.js` | Formas `rooms`, `cave`, `camp`, `temple`, `floodRegions`, `connectRegions`, `applyCoverBudget` (8–15 %) y estampado de plantillas |
| `world-builder/dungeon-ecology.js` | `enrichDungeonFloor` (ritmo Skyrim, notas de lore, cerraduras, palancas, sigilo y atajos) y `buildDynamicBattleBoard` |
| `board/terrain.js` | Catálogo rico: `wall`, `difficult`, `cover_half`, `cover_three_quarters`, `door`, `chasm`, `stairs`, `water`, `deep_water`, `ice`, `mud`, `brush`, `barrel`, `chest`, `high`, `exit`, `lever`, `barricade`, `topple`, `statue`, `gem`, `rune`, `lever_pair` |
| `board/surfaces.js` | 9 superficies (`SURFACE_KINDS`) y tabla `SURFACE_REACTIONS` (*DOS2/BG3*) |
| `board/heights.js` / `board/line-of-sight.js` | Elevación, ventaja desde `high`, línea de visión y cobertura |
| `combat/enemy-ai.js` / `combat/ai-2024.js` | IA determinista por perfiles (`aggressive`, `skirmisher`, `guardian`, `coward`, `object`), maestrías 2024, armas, pociones y empujar/agarrar |
| `combat/boss-phases.js` | Fases de jefe (`PHASE_AT`), resistencias legendarias (`spendLegendaryResistance`), acciones de guarida (`pickLairAction`) y `createTelegraph`/`resolveTelegraphs` |
| `combat/opportunity.js` | Detección de ataques de oportunidad (`findOpportunityAttacks`) |
| `world-map-renderer.js` | Renderizado pixel-art por bioma, `bridgeTiles`, elevación/acantilados, niebla, zonas de conjuro y casillas interactivas |
| `party/combat-flow.js` / `party/enemy-turn.js` / `party/board-view.js` | Orquestación de combate, fases/guarida, turnos enemigos, selección de rutas y barra táctica |

### 5 brechas reales detectadas en la auditoría
1. **Arenas procedurales planas:** `buildDynamicBattleBoard` siempre genera tamaño `small` (`14×10`) y `shapes.js` únicamente coloca `#`, `.`, `c`, `C` y `~`, desaprovechando casi todo el catálogo táctico que `terrain.js` y `world-map-renderer.js` ya saben dibujar y resolver (`water`, `deep_water`, `bridgeTiles`, `high`, `chasm`, `ice`, `mud`, `brush`, `barrel`, `barricade`, `topple`, `chest`, `lever`, `exit`, `stairs`).
2. **Mazmorras lineales y ecología desconectada del mapa:** `dungeon-generator.js` (`rooms`) enlaza las salas en cadena lineal sin bucles/atajos de flanqueo ni salas secretas. Además, `enrichDungeonFloor` guarda cerraduras, palancas, notas y atajos como metadatos sin materializarlos físicamente como casillas interactivas (`chest`, `lever`, `door`, `stairs`, trampas) sobre la rejilla del tablero.
3. **Superficies elementales y telegrafiados invisibles en el VTT:** `board/surfaces.js` ya modela 9 superficies y reacciones y `combat/boss-phases.js` ya define `createTelegraph`/`resolveTelegraphs`, pero `world-map-renderer.js` aún no dibuja ninguna capa visual para superficies ni zonas telegrafiadas. Además, los telegrafiados de `combat-flow.js` son siempre 1×1 y aplican daño fijo sin tirada de salvación (`saveAbility`/`saveDc`), y las reacciones de superficie no se propagan ni se activan de forma consistente al pisar o iniciar turno.
4. **IA ciega al entorno y falta de lectura táctica previa:** `enemy-ai.js` y `ai-2024.js` no penalizan superficies letales (`fuego`, `acido`, `agua_electrificada`), los tiradores/lanzadores no buscan cobertura activamente y el jugador no ve en el tablero un aviso visual claro de ataques de oportunidad en la ruta ni un rayo táctico de línea de tiro/cobertura/altura al apuntar.
5. **Encuentros procedurales repetitivos:** fuera de las escenas escritas de campaña, casi todos los combates se reducen a «eliminar a todos» con enemigos repetidos sobre una arena parecida, desaprovechando `OBJECT_PROFILE` (cristales/altares), `exit` (escape), `waves` (oleadas) y la composición equilibrada por roles.

---

## 2. Principios de Diseño Táctico

- **El tablero es un arma más (*DOS2 / BG3*):** altura, cobertura, barriles, puentes, precipicios y superficies elementales deben cambiar cómo se gana cada pelea.
- **Información legible, cero injusticias (*Into the Breach / XCOM 2 / Solasta*):** ataques telegrafiados visibles en la rejilla, aviso de ataques de oportunidad en ruta, previsión de línea de tiro/cobertura/altura y tiradas transparentes.
- **100 % determinista y 0-tokens:** todos los generadores, compositores de encuentro e IA funcionan con semilla reproducible, conectividad garantizada y pruebas unitarias exhaustivas.
- **Identidad por bioma y variedad de objetivos:** pelear en un puente de río, una cripta con columnas o un paso helado no debe sentirse jamás como el mismo mapa con distinto color.

---

## 3. Plan en 6 Oleadas (`C1 → C6`)

### Oleada C1 · Generador de Arenas Tácticas por Bioma v2
**Referentes:** *Battle Brothers*, *Solasta*, *XCOM 2*.  
**Objetivo:** sustituir las arenas genéricas de `14×10` por campos de batalla tácticos reales con identidad por bioma, elevación, cobertura rica y despliegue inteligente por rol.
- **Archivos:**
  - **Nuevo:** `public/scripts/game-engine/world-builder/arena-templates.js`.
  - Actualizar: `public/scripts/game-engine/world-builder/shapes.js`, `public/scripts/game-engine/world-builder/dungeon-ecology.js` (`buildDynamicBattleBoard`), `public/scripts/party/combat-flow.js`, `public/scripts/party/board-view.js`.
- **Entregables:**
  - **Escalado dinámico de tamaño** según importancia del encuentro: `14×10` (escaramuza), `16×11` (encuentro estándar/patrulla), `18×12` (jefe, examen de rango o caza élite).
  - **7 arquetipos tácticos por bioma** usando el catálogo real de `terrain.js`:
    1. *Río con puente y vados* (`deep_water`, puente vía `bridgeTiles`, vados `water`).
    2. *Claro de bosque* (`brush`, `cover_half`, `cover_three_quarters`, `barrel`).
    3. *Paso de montaña / desfiladero* (`high`, `chasm`, cuello de botella central).
    4. *Cripta / ruina antigua* (`topple`, `chest`, pilares, braseros/trampas).
    5. *Pantano vivo* (`mud`, `water`, maleza y parches iniciales de `veneno`).
    6. *Paso helado* (`ice`, `high`, cobertura rocosa).
    7. *Campamento / empalizada* (`barricade`, `barrel`, `chest`, torreón `high`).
  - **Garantía algorítmica de conectividad** (`floodRegions` + `connectRegions`) y validación de que ningún héroe ni enemigo nazca atrapado o en terreno impassable.
  - **Despliegue inteligente por rol:** tiradores y lanzadores enemigos en `high` o tras cobertura; vanguardia protegiendo accesos y cuellos de botella; cofres (`chest`) situados en posiciones de riesgo/recompensa.

### Oleada C2 · Generador de Mazmorras Procedurales Multi-Sala v2
**Referentes:** *Skyrim*, *Solasta*, *Darkest Dungeon*.  
**Objetivo:** convertir las mazmorras procedurales en espacios explorables con bucles, secretos, trampas reales y ecología físicamente integrada en la rejilla.
- **Archivos:** `public/scripts/game-engine/world-builder/dungeon-generator.js`, `public/scripts/game-engine/world-builder/dungeon-ecology.js`, `public/scripts/game-engine/world-builder/shapes.js`, `public/scripts/game-engine/board/multi-floor.js`, `public/scripts/party/world-map.js`, `public/scripts/party/dungeon.js`.
- **Entregables:**
  - **Grafo de salas con bucles y flanqueos:** añadir pasillos secundarios entre salas cercanas (no solo cadena lineal) y **salas tipificadas** (*vestíbulo*, *cámara de trampas*, *cámara de tesoro*, *sala de mecanismo*, *habitación secreta* detectable y *cámara del jefe*).
  - **Materialización física de `ecology` sobre la rejilla:** colocar `chest` con cerradura real, `lever` vinculada a `door` sellada o atajo `exit`, columnas `topple`, trampas reales en `hazards` y `stairs` hacia la planta siguiente.
  - **Luz y sigilo integrados:** salas en penumbra con guardias dormidos de `board/sleepers.js`, respetando la decisión real entre llevar antorcha (detectar trampas) o ir a oscuras (sorprender/esquivar).
  - **Mazmorras multi-planta coherentes (2–3 plantas):** conectar con `board/multi-floor.js`, escalar peligrosidad/botín por planta y habilitar el atajo de salida tras despejar la planta final.

### Oleada C3 · Superficies Elementales Vivas, Reacciones en Cadena y Física Táctica
**Referentes:** *Divinity: Original Sin 2*, *Baldur's Gate 3*.  
**Objetivo:** hacer que las 9 superficies de `board/surfaces.js` sean visibles, contagiosas y determinantes en cada turno.
- **Archivos:** `public/scripts/game-engine/board/surfaces.js`, `public/scripts/world-map-renderer.js`, `public/css/combat-vtt.css`, `public/scripts/party/magic.js`, `public/scripts/party/player-actions.js`, `public/scripts/party/enemy-turn.js`, `public/scripts/party/combat-flow.js`.
- **Entregables:**
  - **Capa visual dedicada en `world-map-renderer.js`:** renderizar las 9 superficies de `SURFACE_KINDS` con estilo/animación diferenciada, tooltip con rondas restantes y resumen del efecto mecánico.
  - **Propagación BFS en cadena** en `surfaces.js` (`propagateSurfaceReaction`): encender una casilla de `aceite` o electrificar una de `agua` propaga la reacción por todo el charco contiguo (con tope seguro de casillas y daño de explosión aplicado una sola vez por víctima).
  - **Generación orgánica de superficies:** conjuros elementales, objetos arrojadizos (frasco de aceite, fuego alquímico, ácido, botella de agua) y explosiones de `barrel` crean superficies persistentes.
  - **Aplicación consistente al entrar o iniciar turno:** daño de `fuego`/`acido`/`veneno`, salvación/Acrobacias en `hielo`, aturdimiento en `agua_electrificada`, oscurecimiento en `vapor` y curación/+CA en `tierra_consagrada`.
  - **Sinergia con empujar (`Shove` / maestría *Empujar*):** empujar hacia `chasm`, `fuego`, `agua_electrificada`, `acido` o contra `topple`/`barricade`, mostrando el peligro en la previsión.

### Oleada C4 · Telegrafiado Visual, IA Táctica Consciente del Entorno y Jefes Memorables
**Referentes:** *Into the Breach*, *XCOM 2*, *Darkest Dungeon*.  
**Objetivo:** hacer a los enemigos más inteligentes respecto al terreno y convertir los ataques de jefe en puzles espaciales justos y emocionantes.
- **Archivos:** `public/scripts/game-engine/combat/boss-phases.js`, `public/scripts/game-engine/combat/enemy-ai.js`, `public/scripts/game-engine/combat/ai-2024.js`, `public/scripts/game-engine/combat/enemy-roles.js`, `public/scripts/world-map-renderer.js`, `public/scripts/party/combat-flow.js`, `public/scripts/party/enemy-turn.js`, `public/css/combat-vtt.css`.
- **Entregables:**
  - **Formas tácticas de telegrafiado (`buildTelegraphShape`)** en `boss-phases.js`: `line` (embestida), `cone` (aliento), `burst` (3×3), `ring` (onda expansiva) y `cross` (fisura). Dibujadas en `world-map-renderer.js` con pulso carmesí, icono de peligro y etiqueta de ronda/CD.
  - **Resolución justa 5e:** tirada de salvación real (`saveAbility` vs `saveDc`, mitad de daño al superar salvo efectos de todo/nada), respetando `spendLegendaryResistance` en jefes.
  - **IA consciente del entorno (`enemy-ai.js` + `ai-2024.js`):**
    - Penalizar el pathfinding sobre superficies dañinas (`fuego`, `acido`, `agua_electrificada`, `veneno`).
    - Búsqueda activa de `cover_half`/`cover_three_quarters` y `high` para `tirador` y `lanzador`.
    - Uso deliberado de `Shove`/empujar hacia precipicios o fuego cuando el objetivo está al borde.
    - Prioridad táctica contra enemigos/héroes manteniendo concentración activa.
  - **Insignia de intención táctica (*Into the Breach*):** visible en la ficha/hover de cada enemigo (ej. *«Avanza a cuerpo a cuerpo»*, *«Busca altura para disparar»*, *«Prepara Embestida (Ronda +1)»*, *«Protege al líder»*).

### Oleada C5 · Profundidad 5e (2024): Rutas con Riesgo, Reacciones Controlables y Sinergias
**Referentes:** *Baldur's Gate 3*, *Solasta*.  
**Objetivo:** dar al jugador control total sobre el riesgo espacial, sus reacciones y los combos elementales/tácticos del grupo.
- **Archivos:**
  - **Nuevo:** `public/scripts/game-engine/combat/synergies.js`.
  - Actualizar: `public/scripts/game-engine/combat/opportunity.js`, `public/scripts/game-engine/combat/attack-preview.js`, `public/scripts/party/board-view.js`, `public/scripts/party/player-actions.js`, `public/scripts/party/spell-turn.js`, `public/scripts/world-map-renderer.js`, `public/css/combat-vtt.css`.
- **Entregables:**
  - **Previsualización de Ataques de Oportunidad en ruta:** al pasar el ratón sobre una casilla destino, resaltar las casillas amenazadas y mostrar aviso rojo (`Provoca ataque de oportunidad de X`) antes de confirmar el movimiento.
  - **Línea de tiro táctica al apuntar:** trazado visual limpio entre atacante y objetivo indicando distancia en pies, cobertura (`½` +2 CA / `¾` +5 CA), ventaja por altura (`+Altura`) o bloqueo de línea de visión.
  - **Control de reacciones del jugador:** conmutador/panel discreto en la barra de combate para configurar si la Reacción se gasta automáticamente o pide confirmación en *Escudo*, *Contrahechizo*, *Ataque de oportunidad* e *Interceptar/Protección*.
  - **Motor de sinergias elementales y de estado (`combat/synergies.js`):**
    - `Mojado` (agua o lluvia) potencia frío y rayo (+50 % daño o desventaja en salvación).
    - `Aceitado` potencia fuego.
    - `Derribado` otorga ventaja cuerpo a cuerpo y desventaja a distancia.
    - Sinergias reflejadas en tiempo real dentro de `attack-preview.js`.

### Oleada C6 · Director de Encuentros, Objetivos Variados y Ritmo de Combate
**Referentes:** *XCOM 2*, *Battle Brothers*, *Baldur's Gate 3*.  
**Objetivo:** eliminar la monotonía fuera de campaña con escuadrones equilibrados, objetivos tácticos variados y ritmo configurable.
- **Archivos:**
  - **Nuevo:** `public/scripts/game-engine/combat/encounter-director.js`.
  - Actualizar: `public/scripts/party/combat-flow.js`, `public/scripts/party/world-map.js`, `public/scripts/party/combat-fx.js`, `public/scripts/game-engine/ui/combat-vtt/summary.js`, `public/css/combat-vtt.css`.
- **Entregables:**
  - **Compositor de escuadrones por presupuesto CR (`composeEncounterSquad`):** calcula presupuesto según tamaño/nivel medio del grupo y dificultad, combinando roles complementarios (vanguardia + tirador + lanzador/sanador + élite/líder) en lugar de clonar un único enemigo.
  - **6 objetivos tácticos procedurales** integrados con Overworld, POIs y Tablón:
    1. *Exterminio* (batalla clásica por roles).
    2. *Romper el ritual* (destruir focos `OBJECT_PROFILE` antes de X rondas).
    3. *Defender posición / Oleadas* (aguantar 3–4 rondas con refuerzos en `waves`).
    4. *Emboscada con huida* (alcanzar `exit` o derrotar al líder).
    5. *Rescate / Escolta* (proteger a un aliado vulnerable hasta la salida o victoria).
    6. *Caza de Alfa / Jefe con guarida* (arena 18×12, fases y telegrafiados).
  - **Banner compacto de objetivo activo** en la esquina del VTT (p. ej. `Objetivo: Destruye los 2 cristales · Ronda 2/5`).
  - **Ritmo y telemetría de combate:** selector de velocidad de turno enemigo (`1×` normal / `2×` rápido) y **resumen táctico post-combate** (`summary.js`: MVP, daño por héroe, críticos, combos elementales/ambientales logrados, botín y XP).

---

## 4. Matriz de Prioridades y Dependencias

| Oleada | Ámbito principal | Impacto | Esfuerzo | Dependencias |
| :--- | :--- | :---: | :---: | :--- |
| **C1** | Arenas tácticas por bioma v2 | Muy alto | Medio | Ninguna (usa `terrain.js` existente) |
| **C2** | Mazmorras multi-sala v2 + ecología física | Muy alto | Alto | C1 (comparte helpers de validación y despliegue) |
| **C3** | Superficies vivas, propagación y física | Muy alto | Medio-Alto | C1 (biomas con agua/aceite/hielo/barriles) |
| **C4** | Telegrafiados visuales, IA ambiental y jefes | Muy alto | Alto | C3 (IA consciente de superficies) |
| **C5** | Rutas con AoO, línea de tiro, reacciones y sinergias | Alto | Medio-Alto | C3 y C4 (sinergias + lectura de amenazas) |
| **C6** | Director de encuentros, objetivos y ritmo | Muy alto | Medio-Alto | C1, C4 y C5 (escuadrones + arenas + telegrafiados) |

---

## 5. Verificación y Garantías de Calidad

### Suites Jest dedicadas por oleada
- **C1:** `tests/game-engine-oleada-c1-arenas.test.js` (determinismo por semilla, los 7 arquetipos, conectividad 100 %, escalado 14×10–18×12, despliegue por rol).
- **C2:** `tests/game-engine-oleada-c2-mazmorras.test.js` (bucles/flanqueos, salas tipificadas, materialización física de cofres/palancas/escaleras, multi-planta coherente).
- **C3:** `tests/game-engine-oleada-c3-superficies.test.js` (propagación BFS sin bucles infinitos, daño único por explosión, ticks por turno, empujar hacia peligros).
- **C4:** `tests/game-engine-oleada-c4-ia-jefes.test.js` (formas `line`/`cone`/`burst`/`ring`/`cross`, salvaciones reales, resistencia legendaria, evasión de superficies dañinas, búsqueda de cobertura/altura).
- **C5:** `tests/game-engine-oleada-c5-tactica-5e.test.js` (detección de AoO en ruta, línea de tiro/cobertura/altura, sinergias `Mojado`/`Aceitado`/`Derribado`, control de reacciones).
- **C6:** `tests/game-engine-oleada-c6-director.test.js` (presupuesto CR y mezcla de roles, los 6 objetivos, resumen MVP/combos).

### Puertas obligatorias tras cada oleada
1. `node tools/check-engine-wiring.mjs` → **0 módulos huérfanos**.
2. `node tools/check-state-keys.mjs` → **100 % de claves de estado registradas**.
3. `node tools/check-fork-types.mjs` → **0 errores de TypeScript**.
4. Suites unitarias afectadas + suite de la oleada en verde.

### Reglas inviolables
- **100 % determinista y 0-tokens** en todos los generadores e IA.
- **Solo iconos Font Awesome Free** (nunca `fa-sword`, `fa-swords`, `fa-treasure-chest`).
- Compatibilidad total con las **6 campañas** (`gremio`, `1387`, `strahd`, `costa`, `ocaso`, `pantalla`).
- No modificar nunca `wiki/campanas/strahd/original.json` ni `wiki/GEM_DIRECTOR_UX.md`.
