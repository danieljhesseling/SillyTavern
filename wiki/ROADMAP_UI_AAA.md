# Roadmap de Rediseño y Pulido de UI (Estándar RPG AAA)

> **Estado:** Propuesta lista para ejecución (Oleadas U1–U6)  
> **Enfoque:** Unificar, modernizar y elevar toda la experiencia visual y táctil del motor 0-tokens inspirándose en ***Baldur's Gate 3***, ***Solasta***, ***Pillars of Eternity II***, ***The Witcher 3***, ***Skyrim***, ***Persona 5***, ***Darkest Dungeon*** y ***Bannerlord***.

---

## 1. Diagnóstico del estado actual

El motor ya cuenta con una base funcional enorme (~60 módulos en `public/scripts/game-engine/ui/` y `ui/shell/` y **8 hojas CSS principales ~416 KB**):

| Hoja CSS | Tamaño | Ámbito actual |
| :--- | ---: | :--- |
| `combat-vtt.css` | 138 KB | Tablero táctico, barra de acciones, iniciativa |
| `game-shell.css` | 127 KB | Shell principal, cabecera, toasts, novela visual |
| `mundo-vivo.css` | 47 KB | Overworld, órdenes/hogar (`SK6`), tablón (`G2–G4`) |
| `combat-cues.css` | 45 KB | Hoja de personaje, árbol de habilidades, cofres |
| `town-scene.css` | 31 KB | Escena de pueblo, mostradores, taberna y tienda |
| `quedadas.css` | 15 KB | Escenas sociales, invitaciones y selectores |
| `combat-log.css` | 6 KB | Registro de combate |
| `dialogos.css` | 5 KB | Ventana de diálogos con ramas |

### Fricciones principales detectadas en partida real
1. **Fragmentación visual:** cada generación de paneles definió sus propios colores, bordes, radios, tipografías y scrollbars; algunos botones ocasionales aún caían en el estilo blanco del navegador o en toasts naranja plano de Toastr.
2. **Densidad y visibilidad:** algunos modales tienen alturas rígidas que cortan la última fila en resoluciones portátiles (`1366×768` / `1440×900`) o carecen de separación temática clara.
3. **Información clave escondida:** el jugador no siempre ve de un vistazo en el HUD principal su **rango de gremio**, **oro actual**, **encargo activo**, **estado crítico de supervivencia** o **atributos/atajos**.
4. **Falta de previsión y respuesta táctil:** en combate, comercio y diálogos conviene anticipar decisiones (*probabilidad de impacto / daño estimado / cobertura*, *comparativa de equipo +2 CA / −1 daño*, *dado d20 visual contra CD*).

---

## 2. Principios de Diseño RPG AAA

- **Claridad táctica sin ruido (*BG3* / *Solasta*):** economía de acciones codificada por color, rarezas D&D inmediatas, previsión antes de confirmar y cero texto sobrante.
- **Inmersión diegética (*Pillars of Eternity II* / *Skyrim* / *Witcher 3*):** paleta obsidiana, bronce envejecido, pergamino oscuro y acentos dorados coherentes en **cada** pantalla (cero estética web/Bootstrap).
- **Menos clics, más contexto (*Persona 5* / *Bannerlord*):** la información esencial vive en la cabecera y en los retratos, con atajos visibles (`[M]`, `[J]`, `[G]`, `[S]`, `[C]`, `[?]`).
- **Accesibilidad y rendimiento:** `prefers-reduced-motion`, contraste AA+, solo iconos Font Awesome Free y fluidez de `1366×768` hasta `4K`.

---

## 3. Plan en 6 Oleadas (`U1 → U6`)

### Oleada U1 · Design System Unificado y Limpieza Global
**Referentes:** *Pillars of Eternity II*, *Skyrim*.  
**Objetivo:** una única fuente de verdad visual para que todo el juego parezca diseñado por el mismo estudio.
- **Archivos:**
  - **Nuevo:** `public/css/rpg-tokens.css` (importado antes que las demás hojas del shell).
  - Ajuste puntual en `game-shell.css`, `town-scene.css`, `mundo-vivo.css`, `combat-cues.css`, `dialogos.css`, `quedadas.css`.
- **Entregables:**
  - Tokens CSS de color (fondos obsidiana/ébano, texto hueso/pergamino, acentos bronce/oro, peligro, éxito, hielo, fuego, arcano).
  - **Colores de rareza D&D unificados:** Común (`#b8b0a0`), Poco común (`#4ade80`), Rara (`#60a5fa`), Muy rara (`#c084fc`), Legendaria (`#fbbf24`), Misión (`#f59e0b`).
  - Primitivas reutilizables para botones (`.rpg-btn`, primaria/secundaria/peligro/oro), insignias, barras de progreso, scrollbars oscuras, tooltips y animaciones respetando `prefers-reduced-motion`.
  - Auditoría para eliminar cualquier botón sin estilo, `táleros` residuales, iconos FA Pro o desbordamientos horizontales en `1366×768`.

### Oleada U2 · HUD Principal y Retratos del Grupo
**Referentes:** *Baldur's Gate 3*, *Darkest Dungeon*.  
**Objetivo:** que toda la información crítica del grupo y del mundo se lea en 1 segundo.
- **Archivos:** `ui/shell/game-shell.js`, `ui/shell/party-strip.js`, `game-shell.css`.
- **Entregables:**
  - **Cabecera enriquecida:**
    - Chapa metálica clicable del **Rango `F → S`** (con brillo dorado si hay Examen Sellado disponible; abre el Tablón de Anuncios).
    - **Bolsa de oro** siempre visible y actualizada en vivo.
    - **Rastreador compacto** de misión principal / encargo activo del tablón (1 línea con destino).
    - Etiquetas sutiles de atajo de teclado en los botones principales (`[D]` Diario, `[M]` Mapa, `[G]` Grupo, `[S]` Supervivencia).
  - **Tira inferior de retratos (`party-strip.js`):**
    - Barra de PG con tramo azul separado para **PG temporales** (p. ej. Suite de la posada).
    - Micro-iconos de alerta junto al retrato: hambre, sed, frío/calor, dolencia, condición de combate.
    - Indicador animado **`↑`** cuando un miembro puede subir de nivel o tiene puntos en el Árbol de Habilidades.
    - Clic derecho / botón rápido para abrir hoja, inventario o árbol sin dar rodeos.

### Oleada U3 · Combate Táctico VTT
**Referentes:** *Baldur's Gate 3*, *Solasta*, *XCOM 2*.  
**Objetivo:** convertir cada turno en una decisión táctica clara, vistosa y satisfactoria.
- **Archivos:** `combat-vtt.css`, `party/board-view.js`, `party/combat-bar.js`, `party/combat-fx.js`, `ui/combat-log.js`.
- **Entregables:**
  - **Cinta superior de iniciativa** con retratos claros, marcador de ronda, estado de vida y resaltado nítido del turno activo (aliado en dorado, enemigo en carmesí).
  - **Economía de acciones con código de color** en la barra táctica: Acción (esmeralda), Adicional (ámbar), Reacción (violeta), barra de movimiento en pies y **puntos/huecos de conjuro** en tiempo real.
  - **Tooltip de previsión de ataque/hechizo** al pasar el ratón sobre un objetivo: `% de acierto estimado`, `rango de daño`, ventaja/desventaja y bonificador de cobertura (`½` / `¾`).
  - Números flotantes más nítidos (críticos más grandes con sacudida sutil, curas en verde, daño elemental por color).
  - **Registro de combate plegable** con filtros rápidos (*Todo*, *Daño*, *Magia*, *Botín*) para no tapar el tablero.

### Oleada U4 · Hoja de Personaje «Paper-Doll», Comparativa y Árbol Visual
**Referentes:** *The Witcher 3*, *Baldur's Gate 3*, *Path of Exile* (ligero).  
**Objetivo:** que equipar, comparar objetos y progresar se sienta táctil y profesional.
- **Archivos:** `ui/character-panel.js`, `ui/shell/character-sheet.js`, `combat-cues.css`.
- **Entregables:**
  - **Silueta / distribución «Paper-Doll»** en Equipo: ranuras organizadas alrededor del retrato (Cabeza, Cuello/Amuleto, Cuerpo, Manos, Anillos, Pies, Arma, Escudo) con borde coloreado por rareza.
  - **Comparativa instantánea estilo *Witcher 3*** al pasar por un objeto de la mochila: muestra `+2 CA`, `+1d8→+1d10`, diferencias de peso/precio en verde (mejora) o rojo (peor).
  - Barra visual de **capacidad de carga** (con alerta de sobrecarga).
  - **Árbol de habilidades con conectores visuales** (líneas/nodos luminosos de Tier 1 → Tier 2 → Tier 3) y previsualización clara de cada rama.
  - Acceso directo desde la cabecera de la hoja a la pestaña de Supervivencia cuando haya hambre, sed o frío.

### Oleada U5 · Diálogos Cinematográficos con Dado d20 Visual, Comercio y Taberna
**Referentes:** *Baldur's Gate 3*, *Persona 5*, *Disco Elysium*.  
**Objetivo:** que hablar, negociar y comerciar tengan peso dramático y cero fricción.
- **Archivos:** `ui/dialogue-window.js`, `ui/meetup-scene.js`, `ui/shell/town-scene.js`, `dialogos.css`, `town-scene.css`.
- **Entregables:**
  - **Dado d20 visual animado** en tiradas de diálogo (*Persuasión*, *Intimidación*, *Engaño*, encuentros Bannerlord): muestra el d20 girando, el bonificador sumado y la CD objetivo, con destello verde/carmesí y crítico `20` / pifia `1`.
  - **Cajón de historial colapsado por defecto** (botón discreto `Historial`) para mantener la caja de diálogo limpia (sin repetir líneas leídas ni ecos `TÚ ...`).
  - **Comercio y herrería mejorados:** comparativa verde/roja contra lo que llevas equipado en cada tarjeta de la tienda, filtros por rareza/categoría y botón claro de *Vender chatarra*.
  - Afinidad real de cada vendedor (mostrando el origen real del descuento: vínculo, fama o rango `D → S` del gremio).

### Oleada U6 · Overworld Táctico Vivo y Diario Unificado
**Referentes:** *Skyrim*, *Battle Brothers*, *The Witcher 3*.  
**Objetivo:** cerrar el círculo de exploración y memoria del mundo en una interfaz cohesionada.
- **Archivos:** `ui/overworld-view.js`, `ui/story-book.js`, `ui/notice-board-panel.js`, `mundo-vivo.css`, `ui/shell/shortcuts.js`.
- **Entregables:**
  - **Tooltip táctico rico** en las casillas del Overworld (bioma, coste en horas, recursos disponibles y cargas/respawn, peligro estimado o estado del POI).
  - Controles rápidos en el Overworld: **recentrar en el grupo (`[C]`)**, alternar niebla/leyenda colapsable y filtros de brújula.
  - **Diario Unificado (`[D]`/`[J]`)** con 4 pestañas claras: *Historia principal*, *Tablón de anuncios activo*, *Crónica y decisiones*, *Bestiario y rumores*.
  - **Guía visual de atajos (`[?]`)** accesible desde la cabecera o el menú de pausa.

---

## 4. Orden recomendado y métricas de verificación

| Prioridad | Oleada | Impacto visual / UX | Esfuerzo |
| :---: | :--- | :---: | :---: |
| 1 | **U1 · Design Tokens y limpieza global** | Muy alto (mejora toda la app) | Bajo-medio |
| 2 | **U2 · HUD principal y retratos del grupo** | Muy alto (visible siempre) | Medio |
| 3 | **U3 · Combate táctico VTT + previsión** | Muy alto (núcleo jugable) | Medio-alto |
| 4 | **U4 · Paper-Doll, comparativa y árbol** | Alto | Medio |
| 5 | **U5 · Dado d20 visual y comercio** | Alto | Medio |
| 6 | **U6 · Overworld tooltips y Diario unificado** | Medio-alto | Medio |

### Criterios de aceptación en cada oleada
- **Sin regresiones funcionales** (0-token, compatibilidad con las 6 campañas existentes).
- **Solo iconos Font Awesome Free** (nunca `fa-sword`, `fa-swords`, `fa-treasure-chest`).
- **Legibilidad verificada** en `1366×768`, `1920×1080` y pantallas panorámicas (sin cortes ni scrollbars horizontales).
- `node tools/check-engine-wiring.mjs` → **0 huérfanos**.
- `node tools/check-state-keys.mjs` → **100 % registradas**.
- `node tools/check-fork-types.mjs` → **0 errores TypeScript**.
- Suite unitaria por oleada (`tests/game-engine-oleada-u*.test.js`).
