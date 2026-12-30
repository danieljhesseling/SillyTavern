# Roadmap del Gremio · Rangos F → S y Tablón del Mundo Abierto

> **Estado:** Propuesta lista para ejecución (Oleadas G1–G4)  
> **Enfoque:** 100 % determinista (0 tokens), integrado con el **Overworld**, **Supervivencia/Crafteo**, **Localidades** y el **Tablón de Campañas** existentes.

---

## 1. Visión y referentes

La idea es transformar el arranque y la progresión del gremio en una experiencia de fantasía clásica en mundo abierto inspirada en:

- ***Goblin Slayer* / *Frieren*:** empezar con chapas humildes (*Porcelana*), aceptando encargos sencillos junto al puerto (madera, hierbas, ratas, entregas cortas) y ganándose cada ascenso con hechos reales.
- ***Monster Hunter*:** misiones urgentes / **exámenes sellados de cambio de rango** que actúan como hitos memorables (no se sube de rango solo «farmeando» puntos en piloto automático).
- ***DanMachi* / *Battle Brothers*:** economía ajustada desde el primer día (empezar casi sin dinero), fama progresiva, contratos que escalan de riesgo y recompensa, y privilegios reales al ascender.

El **Tablón de Campañas** (historias escritas) convive con el **Tablón de Anuncios** (encargos vivos del Overworld y las localidades): puedes hacer un encargo rápido de recolección o caza para pagar la posada, subir a Rango E/D y luego saltar a una campaña escrita más grande.

---

## 2. Escala de Rangos `F → S`

| Rango | Material / Título | Puntos | Prueba de ascenso | Tipos de encargo principales | Recompensa típica | Puntos / encargo |
| :--- | :--- | :---: | :--- | :--- | :---: | :---: |
| **F** | Porcelana · *Recién llegados* | `0` | — (inicio) | **Tutorial orgánico:** recolectar recursos en bosque/llanura, cocinar/craftear algo básico, limpiar alimañas cerca del puerto, recados cortos. | `8–18 oro` | `20–35 pts` |
| **E** | Obsidiana · *Iniciados* | `100` | **Examen E** | Caza menor, crafteo Tier 1, primer campamento bandido en el Overworld, escoltas cortas entre aldeas. | `20–40 oro` | `40–65 pts` |
| **D** | Acero · *Batidores* | `300` | **Examen D** | Despejar ruinas/cuevas del Overworld, patrullas de camino, entregas de riesgo, contratos locales. | `45–85 oro` | `70–110 pts` |
| **C** | Zafiro · *Veteranos* | `650` | **Examen C** | Mazmorras completas, contratos de órdenes/facciones, bandas organizadas de bandidos, recuperación de reliquias menores. | `90–160 oro` | `120–180 pts` |
| **B** | Rubí · *Campeones* | `1.200` | **Examen B** | Guaridas de Alfa en el Overworld, crisis regionales, caza mayor peligrosa, escolta de caravanas valiosas. | `180–320 oro` | `200–300 pts` |
| **A** | Plata · *Maestros* | `2.100` | **Examen A** | Cazas élite multifase, artefactos perdidos, pisos profundos de la Torre del Abismo, amenazas de reino. | `350–550 oro` | `320–450 pts` |
| **S** | Oro · *Leyendas* | `3.500` | **Examen S** | Calamidades continentales, jefes legendarios, encargos de la corona y gestas únicas. | `600–1.200+ oro` | `500+ pts` |

---

## 3. Reglas de puntuación, filtro inteligente y economía inicial

### 3.1 Inicio humilde (cero dinero fácil)
- Reducir `HUB_START_GOLD` en `public/scripts/game-engine/campaign/hub.js` de **`100` → `15 de oro`** (y `HUB_NEXT_HERO_GOLD` de `10` → `5 de oro`).
- Con `15 de oro`, el primer día alcanza para sobrevivir (sala común `1 oro`, comida caliente `1 oro`, antorchas/raciones), **no** para comprar un equipo entero ni un caballo ni un mercenario desde el minuto 1. Cada encargo de Rango F se siente valioso.

### 3.2 Ventana inteligente del Tablón (sin encargos absurdos)
El tablón de anuncios **solo genera encargos** en la ventana:
- `[rango_actual - 1, rango_actual, rango_actual + 1 (arriesgado)]`
- Un grupo de **Rango A** jamás verá «trae 3 de madera del bosque al lado del puerto».
- Los encargos `+1` (marcados como *Arriesgados* con sello rojo) pagan un `+35 %` de oro y `+40 %` de puntos.

### 3.3 Puntuación y rendimientos decrecientes
- Cada encargo completado suma `basePoints`:
  - `+25 %` si se completa con objetivos opcionales o antes del plazo.
  - `+15 %` si no cae ningún miembro del grupo.
  - `×0.5` si el encargo es de 1 rango por debajo del actual; `×0.1` (casi simbólico) si es 2 o más rangos por debajo.
- Al alcanzar el umbral del siguiente rango (`100`, `300`, `650`, `1.200`, `2.100`, `3.500`), **la barra se bloquea en `LISTO PARA EXAMEN`** y aparece automáticamente la **Misión Sellada de Ascenso** en la cabecera del tablón.

### 3.4 Los primeros rangos como tutorial orgánico
Sin carteles largos ni texto pesado: el propio Tablón en Rango F y E enseña las mecánicas haciendo encargos reales con recompensa:
1. **Recolección en el Overworld:** «Trae 4 de madera de un bosque cercano» → enseña niebla, brújula, caminata y nodos finitos con respawn.
2. **Producción / Cocina / Crafteo:** «Prepara 2 raciones o una herramienta básica» → conecta con el panel de Supervivencia y estaciones.
3. **Combate táctico inicial:** «Limpia las alimañas del muelle / camino» → enseña tablero táctico, cofres y botín.
4. **Localidades y entregas:** «Lleva un paquete sellado a la aldea vecina» → enseña viajes, posada, gastos de camino y encuentros Bannerlord.

### 3.5 Privilegios por rango
| Rango | Desbloqueos en el Gremio y el Mundo |
| :---: | :--- |
| **F** | Encargos locales básicos (puerto y alrededores). |
| **E** | Acceso a mercenarios básicos y encargos entre aldeas vecinas. |
| **D** | `-5 %` en posadas/establos, encargos de ruinas/cuevas, campañas nivel 3–5. |
| **C** | `-10 %` en tienda/forja, contratos de facción y órdenes, campañas nivel 5–8. |
| **B** | Acceso a guaridas de Alfa, mercenarios veteranos, campañas nivel 9–12. |
| **A** | Cazas élite multifase, `-15 %` en servicios, campañas nivel 13–16. |
| **S** | Encargos legendarios/reales, título público en todas las localidades, campañas nivel 17+. |

---

## 4. Plan de implementación en 4 Oleadas

### Oleada G1 · Inicio humilde, escala `F → S` y lógica de ascenso
**Objetivo:** establecer la columna vertebral de datos, umbrales, puntos, examen bloqueante y oro inicial.
- **Módulos a tocar / crear:**
  - `public/scripts/game-engine/campaign/hub.js` → ajustar `HUB_START_GOLD = 15` y `HUB_NEXT_HERO_GOLD = 5`.
  - `public/scripts/game-engine/campaign/contracts.js` → ampliar `RANKS` a `F, E, D, C, B, A, S` con escalas de oro y dificultad coherentes con el balanceo D&D 5e.
  - `public/scripts/game-engine/campaign/guild-rank.js` → actualizar `RANK_NAMES`, `GUILD_RANKS` y `RANK_BY_LEVEL` para cubrir `F → S`.
  - **Nuevo:** `public/scripts/game-engine/campaign/guild-progression.js` → puntuación (`guildPoints`), barra al siguiente rango, detección de `examReady`, `completeRankExam`, privilegios por rango y rendimientos decrecientes.
- **Tests:** unit tests de umbrales `F → S`, bloqueo en examen, rendimientos decrecientes y compatibilidad con partidas guardadas previas (migrando rango `D` inicial solo si no existía historial).

### Oleada G2 · Tablón de Anuncios del Mundo Abierto (UI + Generador)
**Objetivo:** sustituir listas frías por un tablón visual de pergaminos con sellos de rango, alimentado por **Overworld**, **Supervivencia** y **Localidades**.
- **Módulos a tocar / crear:**
  - **Nuevo:** `public/scripts/game-engine/campaign/notice-board.js` → generador determinista por localidad + semana + rango (`[rango-1, rango, rango+1]`):
    - `gather` (recolección en bioma real del Overworld usando `overworld-resources.js` / `survival-resources.js`).
    - `craft` (cocinar o fabricar usando recetas reales de `survival-crafting.js`).
    - `hunt` (alimañas en F, bandidos en E/D, alfas en B, élites en A/S).
    - `explore` (descubrir o despejar un POI real de `overworld-grid.js`).
    - `delivery` (llevar carga entre dos localidades descubiertas).
  - **Nuevo:** `public/scripts/game-engine/ui/notice-board-panel.js` + estilos en `public/css/mundo-vivo.css` → tablón visual con filtros (`Todos`, `Recolección`, `Caza`, `Exploración`, `Entregas`, `Examen`), sellos metálicos de color por rango (`F` porcelana, `E` obsidiana, `D` acero, `C` zafiro, `B` rubí, `A` plata, `S` oro) y sello destacado para la **Misión de Ascenso**.
  - Conectar en `public/scripts/party/hub.js` y `public/scripts/game-engine/campaign/guild-hall.js` (conviviendo con el Tablón de Campañas).

### Oleada G3 · Integración viva con Overworld, Localidades y Brújula
**Objetivo:** que aceptar un anuncio se sienta en el mapa abierto y en el bucle de juego diario.
- **Módulos a tocar:**
  - `public/scripts/game-engine/world/overworld-grid.js` y `public/scripts/game-engine/ui/overworld-view.js` → marcadores dorados de encargo activo en la brújula y en la casilla objetivo del Overworld.
  - `public/scripts/party/world-map.js` y `public/scripts/party/survival.js` → detección automática de progreso al recolectar recursos, cocinar/craftear, despejar POIs o llegar a la localidad de entrega.
  - `public/scripts/party/town.js` → permitir consultar tablones locales en cada pueblo/ciudad (con encargos temáticos de esa región, no solo en Puerto Alba).
  - Vuelta al gremio (o al tablón local) para cobrar oro, sumar puntos y ver aviso visual si ya toca **Examen de Ascenso**.

### Oleada G4 · Los 6 Exámenes Curados, Insignia en HUD y Reputación Viva
**Objetivo:** dar épica y visibilidad real al crecimiento del grupo.
- **Contenido y módulos:**
  - Definir los **6 exámenes sellados** en `guild-progression.js`:
    - `F → E`: *Limpieza y prueba de campo* (abastecer + limpiar un pequeño foco de bandidos/alimañas).
    - `E → D`: *La patrulla perdida* (explorar ruina/cueva en el Overworld y volver con prueba).
    - `D → C`: *Asalto a la guarida* (despejar campamento completo con jefe local).
    - `C → B`: *Caza del Alfa* (rastrear y abatir un monstruo alfa territorial).
    - `B → A`: *Crisis de la comarca* (caza élite multifase con giro narrativo).
    - `A → S`: *La prueba de leyenda* (jefe legendario / amenaza de reino).
  - Ceremonia visual de entrega de insignia al ascender (animación/toast dorado con los nuevos privilegios desbloqueados).
  - Insignia compacta de rango (`[F]`, `[E]`, …) en la cabecera del shell y en la hoja de personaje/grupo (`ui/character-panel.js`).
  - Menciones reactivas en los saludos de los NPC (`world-director.js`) según tu rango actual (un Rango F es tratado como novato; un Rango A/S despierta respeto y ofertas exclusivas).

---

## 5. Restricciones técnicas y criterios de aceptación

- **0 tokens / determinista:** todo el tablón, puntuación, exámenes y privilegios funcionan sin IA.
- **Compatibilidad total:** no romper ninguna de las 6 campañas existentes (`gremio`, `1387`, `strahd`, `costa`, `ocaso`, `pantalla`).
- **Sin tocar archivos prohibidos:** respetar `wiki/campanas/strahd/original.json` y `wiki/GEM_DIRECTOR_UX.md`.
- **Claves de estado:** cualquier nueva clave de `chat_metadata` debe registrarse simultáneamente en `party/keys.js` y `campaign/state-registry.js` (`check-state-keys.mjs` al 100 %).
- **Calidad continua en cada oleada:**
  - `node tools/check-engine-wiring.mjs` → **0 huérfanos**.
  - `node tools/check-state-keys.mjs` → **100 % registradas**.
  - `node tools/check-fork-types.mjs` → **0 errores TypeScript**.
  - Pruebas unitarias dedicadas por oleada (`tests/game-engine-oleada-g*.test.js`).
