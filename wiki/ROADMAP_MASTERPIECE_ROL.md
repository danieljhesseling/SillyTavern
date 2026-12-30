---
title: Roadmap Obra Maestra de Rol — Clases, Habilidades, Magia, Objetos y Endgame
tags: [roadmap, masterpiece, rpg, clases, subclases, habilidades, dotes, magia, objetos, combate, endgame, dnd]
created: 2026-12-27
updated: 2026-12-27
author: DanielJHesseling / Antigravity AI
---

# 🏆 Roadmap: Obra Maestra de Rol (`M1`–`M10`)

> [!IMPORTANT]
> **Qué es este documento.** Tras completar las Fases 0–5 de [[MASTERPLAN_MUNDO_ABIERTO]], el pilar de Supervivencia/Crafteo (Ark/Palworld) y la unificación AAA de menús e interfaz, el motor ya sostiene un RPG de mundo abierto completo y 100 % jugable sin IA. Esta hoja de ruta traza el siguiente salto: pasar de *«un gran motor sistémico»* a **una obra maestra de rol inolvidable** en la línea de *Baldur's Gate 3*, *Divinity: Original Sin 2*, *Pathfinder*, *Persona*, *The Witcher* y *Ark/Palworld*, con **0 tokens** en todo el bucle principal.

> [!TIP]
> **Las 4 leyes de una obra maestra de rol** (las que ordenan todo este plan):
> 1. **Identidad mecánica de build:** dos personajes de la misma clase deben *jugarse distinto*, no solo sumar números distintos.
> 2. **Sinergias emergentes:** que una habilidad, un conjuro, una runa, el terreno, un compañero y un plato de cocina interactúen entre sí.
> 3. **Botín memorable:** encontrar un objeto raro o legendario debe cambiar cómo tomas decisiones en combate.
> 4. **Motivos para seguir jugando a nivel alto:** magia de círculos 4–9, jefes multifase reales, caza de alfas y endgame infinito.

**Reglas de la casa (se mantienen intactas):**
- **0 tokens** en todo el núcleo determinista (la capa opcional de IA vive aislada en `M10`).
- **Datos declarativos** en `public/compendio/` y reglas puras en `public/scripts/game-engine/rules/` o `combat/`.
- **Registro obligatorio** de cualquier clave nueva de estado en `campaign/state-registry.js`.
- **Compatibilidad total** con las 6 campañas existentes (`gremio`, `1387`, `strahd`, `costa`, `ocaso`, `pantalla`).
- **Sin tocar** `wiki/campanas/strahd/original.json` ni `wiki/GEM_DIRECTOR_UX.md`.

---

## 📊 1. Radiografía Real de Partida (medida el 2026-12-27)

Antes de diseñar nada, esto es lo que **ya existe como base real** en el repositorio y **el hueco exacto** que queda por llenar (para construir encima sin duplicar ni reinventar):

| Área | Base real existente en el repo | Hueco real que nos separa de una obra maestra |
| :--- | :--- | :--- |
| **Motor y estado** | **465 módulos** en `public/scripts/game-engine/` (464 alcanzados, 0 huérfanos), **128/128 claves** registradas, **28 archivos** en `public/compendio/`. | Los cimientos son sólidos; ahora toca **profundizar contenido y mecánicas de build**. |
| **Clases** (`clases.json`) | **14 clases** (`Guerrero`, `Bárbaro`, `Pícaro`, `Clérigo`, `Druida`, `Mago`, `Bardo`, `Explorador`, `Paladín`, `Monje`, `Soldado`, `Erudito`, `Brujo`, `Hechicero`). `rules/class-trees.js` tiene **4 árboles genéricos por familia** (`marcial`, `astuto`, `arcano`, `devoto`) de 3×3 nodos. `rules/class-features.js` cubre pasivas de 3 clases (`monk`, `paladin`, `barbarian`). `rules/class-pools.js` cubre 2 bolsas (`ki`, `imposicion`) + `rules/sorcery.js` (`puntos-hechiceria`). | Ninguna clase tiene **subclases propias** (nv. 3/6/10/14). Varias clases marciales comparten exactamente el mismo árbol. No hay **multiclase** ni recursos propios para Bárbaro, Bardo, Clérigo, Druida, Brujo, Guerrero, Pícaro, Explorador ni Mago. |
| **Habilidades y Dotes** | `habilidades.json` (**68** entradas). `rules/weapon-mastery.js` (**8 maestrías D&D 2024** en las 38 armas). `combat/maneuvers.js` (**7 maniobras**: esquivar, destrabarse, empujar, ayudar, agarrar, esconderse, preparar). `rules/level-perks.js` (**12 mejoras planas** de número). `rules/epic-boons.js` (**7 dones épicos** nv. 20+, 5 con `adapted: true` simplificados a stats). `rules/pair-moves.js` (combos por rol a **Vínculo 3**). | **No existe `public/compendio/dotes.json`** (cero dotes tácticas reales de 5e/2024). Faltan habilidades de niveles 5–15, **Estilos de Combate** elegibles, **Posturas tácticas**, cadenas de maestría y **Showtimes de Vínculo 5**. |
| **Magia** (`conjuros.json`) | **94 conjuros**: Trucos **18** · Nv.1 **29** · Nv.2 **20** · Nv.3 **18** · **Nv.4: 5 · Nv.5: 4 · Nv.6–9: 0**. 37 con upcast/escalado, 31 con concentración, 7 rituales (6 activos en `rules/rituals.js`), 3 reacciones (`hit`/`spell`/`fall` en `rules/spell-reactions.js`), 3 invocaciones (`rules/summons.js`). `rules/sorcery.js` tiene **2 metamagias** (`Conjuro rápido`, `Conjuro cuidadoso`). `rules/tags.js` tiene reacciones de terreno de 1 paso + 5 combos de Fase 3, con `veneno: {}` vacío. | **Desierto absoluto en círculos 4–9.** Metamagia incompleta (faltan 6 opciones + Fuente de Magia). Sin **superficies persistentes** por rondas estilo Divinity OS2 / BG3. Pocas invocaciones y reacciones mágicas. Falta visibilidad táctica de la **concentración** en el tablero. |
| **Objetos y Botín** | `armas.json` (**38**), `armaduras.json` (**18**), `materiales.json` (**16**), `propiedades.json` (**18**), `trastos.json` (**20**). `rules/magic-items.js` (5 pergaminos + 2 varitas base + `linkedSpell`/sintonía). `combat/throwables.js` (solo **aceite y red** + mobiliario). `rules/equipment-sets.js` son **3 loadouts/perfiles de cambio rápido**, *no* bonos de conjunto. | **0 conjuntos con bonos 2/4 piezas.** **0 sistema de runas, gemas o encantamiento.** **0 catálogo de artefactos legendarios o armas evolutivas.** Pocos consumibles tácticos (bombas, venenos de hoja, pociones especiales, munición elemental). Falta **comparador visual** y visor claro de **Sintonía (máx. 3)**. |
| **Combate, Bestiario y Jefes** | `bestiario.json` (**54 arquetipos**: 41 escalados + 13 con CR fijo entre 0.5 y 10: `0.5×2, 1×2, 2×2, 5×5, 6×1, 10×1`; **0 criaturas CR 11–20**). `combat/boss-phases.js` tiene **3 disparadores genéricos** al 50 % PG (`refuerzos`, `acorralado`, `furia`). `combat/legendary-actions.js` cableado en Fase 3. | Jefes sin kits multifase propios, sin **Resistencias Legendarias (3/día)**, sin **Acciones de Guarida** ni **ataques telegrafiados**. IA táctica mejorable ante concentración y superficies. Bestiario vacío en tiers altos y sin descubrimiento de debilidades. |
| **Compañeros y Narrativa** | `companeros.json` (**13**), `romances.json` (**15**), `personales.json` (**solo 3** misiones escritas). `razas.json` (**17** especies). | Muy pocas misiones personales escritas. Sin **banter dinámico** entre compañeros en camino/campamento. Sin **personalización de build** de compañeros al subir de nivel. |
| **Supervivencia-RPG** | Sistema Ark/Palworld recién implementado (`survival-vitals.js`, `survival-skills.js`, `survival-resources.js`, `survival-crafting.js`, `ui/survival-hub.js`). | Profundizar con **doma/monturas/mascotas por bioma**, **puestos avanzados persistentes**, alquimia/enfermedades y puente directo con encantamiento y caza de jefes. |

---

## 🗺️ 2. Mapa Visual de los 10 Pilares y 4 Oleadas

```mermaid
flowchart TD
    subgraph O1["Oleada 1 · Identidad y Build (Prioridad Máxima)"]
        M1["M1 · Clases, Subclases, Recursos y Multiclase"]
        M2["M2 · Habilidades, Dotes, Posturas y Vínculo 5"]
    end

    subgraph O2["Oleada 2 · Magia Profunda y Botín Memorable"]
        M3["M3 · Magia Nv. 4-9, Metamagia y Superficies"]
        M4["M4 · Sets 2/4, Runas, Encantamiento y Artefactos"]
    end

    subgraph O3["Oleada 3 · Combate Maestro y Compañeros Vivos"]
        M5["M5 · Jefes Multifase, Telegrafiados, IA y Bestiario 11-20"]
        M7["M7 · Banter, Builds de Compañeros y Misiones Personales"]
    end

    subgraph O4["Oleada 4 · Supervivencia Avanzada, Endgame y Pulido"]
        M6["M6 · Doma, Monturas, Puestos y Alquimia Dura"]
        M8["M8 · Torre Infinita, Caza Witcher y NG+"]
        M9["M9 · Audio Táctico, Sprites y Cierre Android APK"]
        M10["M10 · Capa Opcional de IA Mixta (Fase 6)"]
    end

    M1 --> M2
    M1 --> M3
    M2 --> M4
    M3 --> M5
    M4 --> M5
    M1 --> M7
    M2 --> M7
    M4 --> M6
    M5 --> M8
    M6 --> M8
    M7 --> M8
    M8 --> M9
    M9 -.-> M10
```

---

## 🧩 3. Desglose Extenso de los 10 Pilares

### ⚔️ Pilar M1 · Clases, Subclases Reales, Recursos Propios y Multiclase *(Prioridad Máxima)*
*Meta: que elegir clase y subir de nivel sea la decisión más emocionante del juego.*

- [x] **M1.1 · 2–3 subclases reales por cada una de las 14 clases** (`public/compendio/subclases.json` + `rules/subclasses.js`): *(✅ 40 subclases con hitos nv. 3/6/10/14)*
  Elección obligatoria en nivel 3 con hitos reales en **nv. 3, 6, 10 y 14**:

  | Clase | Subclases propuestas |
  | :--- | :--- |
  | **Guerrero** | *Maestro de Batalla* · *Campeón* · *Caballero Arcano* |
  | **Bárbaro** | *Berserker* · *Corazón Salvaje* · *Fanático* |
  | **Pícaro** | *Asesino* · *Embaucador Arcano* · *Espadachín* |
  | **Clérigo** | *Vida* · *Tempestad* · *Tumba* |
  | **Druida** | *Luna* · *Tierra* · *Esporas* |
  | **Mago** | *Evocación* · *Abjuración* · *Nigromancia* |
  | **Bardo** | *Valor* · *Saber* · *Susurros* |
  | **Explorador** | *Cazador* · *Acechador de la Penumbra* · *Señor de Bestias* |
  | **Paladín** | *Devoción* · *Venganza* · *Juramento Roto* |
  | **Monje** | *Mano Abierta* · *Sombra* · *Cuatro Elementos* |
  | **Brujo** | *Infernal* · *Filo Hex* · *Gran Antiguo* |
  | **Hechicero** | *Linaje Dracónico* · *Magia Salvaje* · *Sombra* |
  | **Soldado** | *Piquero de Formación* · *Veterano de Asedio* |
  | **Erudito** | *Archivista Arcano* · *Alquimista de Campo* |

- [x] **M1.2 · Recursos y mecánicas insignia por clase** (ampliar `rules/class-pools.js` y `rules/class-features.js`): *(✅ 10 bolsas de clase + escalado de rasgos)*
  - **Bárbaro:** *Furia* (resistencia a daño físico, bono de daño escalable y ventaja en Fuerza).
  - **Bardo:** *Inspiración Bárdica* (bolsa d6 → d8 → d10 → d12 aplicable a ataques, salvaciones y diálogos).
  - **Clérigo:** *Canalizar Divinidad* (expulsar muertos vivientes, curación grupal o máximo daño elemental).
  - **Druida:** *Forma Salvaje* jugable en el tablero (apoyada en `rules/summons.js` / transformación temporal con PG propios).
  - **Brujo:** *Invocaciones Sobrenaturales* y *Bendición de Pacto* (Cadena, Hoja, Grimorio) + ranuras que vuelven con descanso corto.
  - **Guerrero:** *Oleada de Acción* y *Dados de Superioridad* (maniobras tácticas con efecto extra).
  - **Pícaro:** *Golpe Astuto 2024 (Cunning Strike)* — sacrificar dados de ataque furtivo para derribar, envenenar, cegar o destrabarse gratis.
  - **Explorador:** *Presa del Explorador* (marca con bonos por bioma y seguimiento de rastros).
  - **Mago:** *Recuperación Arcana* en descanso corto y *Especialización de Escuela*.
- [x] **M1.3 · Árbol visual de especialización por clase** (evolucionar `rules/class-trees.js` + UI en ficha de héroe): *(✅ hitos por subclase en ficha y tarjeta de nivel)*
  Pasar de 4 árboles genéricos por familia a **1 árbol interactivo por clase** cuyas ramas reflejen la subclase elegida, combinando nodos pasivos, mejoras de recurso y habilidades activas (con *respec* en el templo o gremio).
- [x] **M1.4 · Multiclase controlada (hasta 2 clases)** (`rules/multiclass.js`): *(✅ prerrequisitos 5e, espacios combinados y etiqueta)*
  Requisitos mínimos de característica 5e (p. ej. 13 FUE/DES/INT/SAB/CAR), tabla combinada de espacios de conjuro (lanzadores completos, medios y tercios), competencias parciales al multiclasear y etiqueta clara en ficha (`Guerrero 5 / Mago 3`).
- [x] **M1.5 · Linajes, subespecies y trasfondos 2024 con Dote de Origen** (ampliar `public/compendio/razas.json` + `campaign/hero-creation.js`): *(✅ `rules/origin-traits.js` conectado en `campaign/hero.js`)*
  Rasgos activos escalables por nivel (aliento dracónico, paso feérico, aguante implacable, trance élfico en campamento) + elección de trasfondo con **dote de origen** desde nivel 1.

**Criterio de hecho:** dos guerreros, dos magos o dos pícaros de nivel 6 en el mismo grupo tienen recursos, ramas, botones de acción y estilos de combate claramente diferentes; una build multiclase pasa tests de progresión, espacios y descanso.

---

### 🛡️ Pilar M2 · Habilidades Tácticas, Dotes (`dotes.json`), Posturas y Sinergias de Grupo *(Prioridad Máxima)*
*Meta: cada turno ofrece 3–4 decisiones tácticas reales y cada subida de nivel ilusiona.*

- [x] **M2.1 · Compendio real de Dotes (35+ dotes)** (`public/compendio/dotes.json` + `rules/feats.js`, integrado en `rules/level-perks.js` y subida de nivel): *(✅ 36 dotes)*
  Categorías **Origen**, **Combate**, **Magia**, **Exploración/Supervivencia** y **Épicas**:
  *Centinela*, *Maestro en Armas Grandes*, *Tirador de Élite*, *Lanzador de Guerra*, *Alerta*, *Afortunado*, *Resiliente*, *Duro*, *Adepto Elemental*, *Móvil*, *Sanador de Campo*, *Maestro de Armadura Pesada*, *Acechador*, *Ritualista*, *Iniciado en la Magia*, *Atleta*, *Actor*, *Observador*, *Maestro de Escudos*, *Maestro de Astas*, *Combate a Dos Armas*, *Asesino de Magos*, *Experto en Ballestas*, *Cazador de Monstruos*, *Boticario*, *Forjador*, *Cartógrafo* y más.
- [x] **M2.2 · Expansión de habilidades activas (`habilidades.json`: 68 → 145+):** *(✅ 147 habilidades validadas)*
  Cubrir niveles **5–15** para las 14 clases con roles claros: intercepción/protección, provocación táctica, auras de paladín (Protección / Coraje), cantos sostenidos de bardo, marcas de cazador, ejecuciones, contraataques, movilidad acrobática y habilidades de exploración/diálogo.
- [x] **M2.3 · Estilos de Combate y Posturas Tácticas** (nuevo `rules/combat-stances.js` + evolución de `rules/weapon-mastery.js`): *(✅ 6 estilos, 4 posturas y cadenas de maestría)*
  - **Estilos de Combate** elegibles en nv. 1–2: *Defensa*, *Duelo*, *Combate con dos armas*, *Armas a dos manos*, *Tiro con arco*, *Protección*.
  - **4 Posturas activables** en combate: *Guardia Férrea* (+CA, -movimiento), *Ofensiva Temeraria* (ventaja al atacar y al ser atacado), *Vigilancia/Contraataque* (reacción reforzada), *Paso Fluido* (sin oportunidad al salir de rango).
  - **Cadenas de Maestría** sobre las 8 existentes: *Derribar* → habilita *Ejecución/Golpe pesado* con ventaja; *Empujar* contra muro, foso o fuego → daño extra de impacto y reacción de superficie.
- [x] **M2.4 · Combos de Vínculo Rango 5 («Showtimes») y Sinergias de Clase** (ampliar `rules/pair-moves.js` + `party/combat-fx.js`): *(✅ `SHOWTIME_RANK = 5`, 12 sinergias por clase)*
  Añadir ataques definitivos (1 vez por descanso largo) al alcanzar **Vínculo 5**, con combos específicos por par de clases (*Pícaro + Guerrero = Corte en Pinza*, *Mago + Paladín = Espada de Estrellas*, *Druida + Explorador = Cacería de la Manada*, *Clérigo + Bárbaro = Ira Consagrada*), banner cinemático, VFX único y frase propia.
- [x] **M2.5 · Dones Épicos reales (nv. 20+)** (ampliar `rules/epic-boons.js`): *(✅ 12 dones PHB 2024 con efectos nativos)*
  Subir de **7 → 12 Dones Épicos** de PHB 2024 y sustituir las 5 simplificaciones `adapted: true` por sus efectos reales (convertir fallo en acierto 1/turno, resistir la muerte volviendo al 50 % PG, teletransporte tras atacar, ignorar resistencias elementales, doblar concentración).

**Criterio de hecho:** `public/compendio/dotes.json` contiene 35+ dotes funcionales con efecto mecánico comprobable, las habilidades escalan hasta nivel 15 y el tablero ofrece Posturas + Cadenas de Maestría + Showtimes de Vínculo 5.

---

### ✨ Pilar M3 · Magia Profunda: Círculos 4–9, Metamagia Completa y Superficies Elementales *(Prioridad Máxima)*
*Meta: lanzar magia se siente espectacular, táctico y con progresión real hasta nivel 20.*

- [x] **M3.1 · Gran Expansión del Grimorio (`conjuros.json`: 94 → 170+, cerrando el hueco de círculos 4–9):** *(✅ 172 conjuros en círculos 0–9, 0 errores)*

  | Círculo | Hoy | Objetivo | Conjuros insignia a incorporar |
  | :---: | :---: | :---: | :--- |
  | **4** | 5 | **23** (+18) | *Polimorfar*, *Muro de fuego*, *Invisibilidad mayor*, *Destierro*, *Piel pétrea*, *Esfera elástica*, *Tentáculos negros*, *Guardián de la fe* |
  | **5** | 4 | **20** (+16) | *Muro de fuerza*, *Nube aniquiladora*, *Animar objetos*, *Destello destructivo*, *Paso arbóreo*, *Restauración mayor*, *Vínculo telepático* |
  | **6** | 0 | **14** (+14) | *Desintegrar*, *Cadena de relámpagos*, *Sanar*, *Globo de invulnerabilidad*, *Rayo solar*, *Bailarín de espadas*, *Círculo de muerte*, *Héroes del banquete* |
  | **7** | 0 | **10** (+10) | *Teletransporte*, *Tormenta de fuego*, *Dedo de la muerte*, *Jaula de fuerza*, *Regenerar*, *Espada arcana* |
  | **8** | 0 | **10** (+10) | *Explosión solar*, *Terremoto*, *Mente en blanco*, *Laberinto*, *Palabra de poder: aturdir*, *Aura sagrada* |
  | **9** | 0 | **8** (+8) | *Tormenta de meteoros*, *Parar el tiempo*, *Palabra de poder: matar*, *Sanar en masa*, *Previsión*, *Cambio de forma*, *Deseo limitado* (menú determinista de efectos épicos) |

- [x] **M3.2 · Supraconjuro (Upcasting) universal y Metamagia completa** (ampliar `rules/sorcery.js`, `rules/spell-cast.js` y selector en `ui/combat-vtt/`): *(✅ 8 metamagias + Fuente de Magia)*
  - Escalado real al **100 %** de los conjuros compatibles (más dados, objetivos, radio o duración) con selector visual del círculo al lanzar.
  - Completar las **8 Metamagias** (sumando a *Rápido* y *Cuidadoso*): *Gemelo*, *Potenciado*, *Sutil*, *Extendido*, *Transmutado* y *Aumentado*.
  - **Fuente de Magia** para convertir espacios ↔ puntos de hechicería.
- [x] **M3.3 · Superficies persistentes y reacciones en cadena (estilo Divinity OS2 / BG3)** (evolucionar `rules/tags.js` + `board/living-terrain.js`): *(✅ `board/surfaces.js` + `veneno` activo en `tags.js`)*
  Dar duración por rondas a superficies (`agua`, `aceite`, `hielo`, `fuego`, `acido`, `veneno`, `vapor`, `agua_electrificada`, `tierra_consagrada`) y activar la tabla `veneno` hoy vacía:
  - *Agua + Rayo* → **Agua electrificada** (daño recurrente y aturdimiento breve).
  - *Fuego + Agua* → **Nube de vapor** (ocultación / cobertura ligera).
  - *Veneno o Aceite + Fuego* → **Explosión en cadena** propagada por casillas adyacentes.
  - *Ácido* → reduce temporalmente la CA del objetivo.
  - *Hielo* → tirada de Destreza al entrar o cruzar para no caer derribado.
- [x] **M3.4 · Concentración táctica visible, nuevas Reacciones y Rituales de aventura** (ampliar `rules/spell-reactions.js`, `rules/rituals.js`, `ui/combat-vtt/`): *(✅ `absorb`/`retaliate`, `shelter`/`speak_dead`, insignia de concentración)*
  - Icono brillante de **Concentración** en la barra de iniciativa y el retrato, aviso antes de lanzar un segundo conjuro de concentración y tirada automática de CON al recibir daño.
  - Nuevas reacciones mágicas: *Absorber elementos*, *Reprensión infernal*, *Desviar destino*.
  - Nuevos rituales útiles fuera de combate: *Refugio diminuto de Leomund* (integrado con Supervivencia), *Hablar con los muertos*, *Hablar con los animales*, *Paso fantasmal*, *Detectar veneno y enfermedad*.
- [x] **M3.5 · Invocaciones y familiares tácticos** (ampliar `rules/summons.js` + `conjuros.json`): *(✅ nuevas invocaciones en círculos 4–6)*
  Subir de **3 → 15+** conjuros de invocación (*Invocar bestia*, *Invocar espíritu feérico*, *Invocar elemental*, *Animar muertos*, *Corcel fantasmagórico*, *Arma espiritual*, *Espíritus guardianes*), con fichas controlables en el tablero y escalado por círculo.

**Criterio de hecho:** existen conjuros jugables en todos los círculos 0–9, las superficies encadenan reacciones persistentes por rondas en el VTT y la concentración/upcasting/metamagia se gestionan con claridad visual.

---

### 💎 Pilar M4 · Objetos Legendarios, Conjuntos (Sets 2/4), Runas, Encantamiento y Botín *(Prioridad Máxima)*
*Meta: cada cofre, jefe o sesión de forja puede cambiar tu build.*

- [x] **M4.1 · Conjuntos de Equipo con Bonos de 2 y 4 piezas** (nuevo `rules/item-set-bonuses.js`, **distinto** de los loadouts de cambio rápido en `rules/equipment-sets.js`): *(✅ 12 sets 2/4)*
  **12+ sets temáticos** conseguibles en mazmorras, forja, contratos y facciones:
  *Cazador de Barovia* · *Guardia de Hierro* · *Tejedor de Bruma* · *Centinela del Alba* · *Forjador de Escarcha* · *Sombra del Gremio* · *Archimago del Velo* · *Piel de Alfa* · *Juramento de Ceniza* · *Corsario de la Costa* · *Botánico de la Raíz* · *Mártir del Templo*.
  Cada bono altera mecánicas reales (ej. 2 piezas: +1d4 contra no-muertos o +1 CD; 4 piezas: efecto pasivo/reactivo distintivo al crítico, al lanzar o al esquivar).
- [x] **M4.2 · Ranuras de Runas, Gemas y Encantamiento** (nuevo `rules/item-sockets.js`, enlazado con `campaign/survival-crafting.js` y `party/town.js`): *(✅ 12 runas ligadas a Supervivencia)*
  Armas y armaduras *Raras* o superiores traen **1–2 engarces**. Se engarzan gemas/runas halladas en mazmorras o forjadas con recursos de Supervivencia (`cristal_escarcha`, `resina_ignea`, `plata`, trofeos de jefe) para otorgar: daño elemental en hoja, robo de vida ligero, +1 CD de conjuros, resistencia elemental, recarga de habilidad o potenciación de maestría.
- [x] **M4.3 · Catálogo de Legendarios, Artefactos y Reliquias Evolutivas** (`public/compendio/objetos-legendarios.json` + `rules/evolving-relics.js`): *(✅ 26 legendarios/artefactos + 6 reliquias de 3 fases)*
  - **25+ objetos legendarios y artefactos** con historia, rareza cromática clara (`Común` → `Poco común` → `Raro` → `Muy raro` → `Legendario` → `Artefacto`), cargas activas y pasivas únicas.
  - **Reliquias Evolutivas** que despiertan **Fase II y Fase III** al cumplir hazañas reales en partida (derrotar un jefe, salvar a un aliado de la muerte, limpiar una mazmorra multipiso).
- [x] **M4.4 · Consumibles Tácticos y Alquimia de Combate** (ampliar `combat/throwables.js` y `public/compendio/trastos.json`): *(✅ 12 arrojadizos, 4 aceites/venenos de hoja, 4 pociones y pergaminos 4–7)*
  Pasar de 2 arrojadizos a **18+ herramientas tácticas**:
  - *Bombas alquímicas:* fuego alquímico, frasco de escarcha, bomba de humo, ácido corrosivo, granada aturdidora.
  - *Aceites y venenos de hoja (3 turnos):* veneno paralizante, aceite plateado anti-licántropos/no-muertos, aceite ígneo.
  - *Pociones especiales:* velocidad, resistencia elemental, invisibilidad, fuerza de gigante.
  - *Munición elemental:* flechas incendiarias, perforantes, de escarcha y de red.
  - *Pergaminos:* cobertura hasta círculo 7.
- [x] **M4.5 · UI de Sintonía, Comparador de Equipo e Identificación:** *(✅ `compareEquipment` + sets/runas/reliquias/concentración en `character-panel.js`)*
  Contador visible **`Sintonía X/3`** en ficha, **comparador lado a lado** al equipar o comprar (deltas verdes/rojos en CA, daño, maestría, runas y bono de set) y revelación vistosa de propiedades ocultas al identificar.

**Criterio de hecho:** el jugador puede equipar un set 2/4, engarzar runas fabricadas desde Supervivencia, despertar una reliquia evolutiva y comparar objetos con un vistazo sin salir de la ficha.

---

### 🧠 Pilar M5 · Combate Táctico Maestro, Jefes con Fases, Terreno Interactivo y Bestiario Alto
*Meta: cada pelea importante se recuerda como un puzle táctico épico.*

- [x] **M5.1 · Jefes Multifase Reales, Acciones de Guarida y Resistencias Legendarias** (evolucionar `combat/boss-phases.js` y `combat/legendary-actions.js`): *(✅ fases declarativas, Resistencia legendaria 3/día, Guarida Init 20 y ataques telegrafiados)*
  Fases declarativas por jefe (cambio de kit, invocaciones, alteración del terreno y texto dramático), **Resistencias Legendarias (3/día)** visibles en la barra de jefe, **Acciones de Guarida** en iniciativa 20 y **ataques telegrafiados** (casillas en rojo 1 turno antes para forzar reposicionamiento, cobertura o interrupción).
- [x] **M5.2 · Interacción de entorno estilo BG3 / Divinity** (ampliar `board/terrain.js`, `board/heights.js`, `combat/maneuvers.js`): *(✅ +2 ataque desde altura, daño por caída y props interactivos)*
  Bono real por terreno elevado (`+2` ataque a distancia desde altura), caída/empuje a fosos y trampas con daño escalado por pies, palancas, compuertas y lámparas colgantes interactivas en los tableros.
- [x] **M5.3 · IA Táctica de Élite y Bestiario de Nivel Alto (`bestiario.json`: 54 → 120+):** *(✅ 122 criaturas, 24 épicas CR 11–20, `scoreEliteTarget`, moral e `inspectCreature`)*
  Familias completas hasta **CR 15–20** (dragones jóvenes/adultos, liches, contempladores, gigantes, demonios, constructos arcanos, alfas de bioma). IA que rompe concentración de lanzadores, flanquea, aprovecha superficies y negocia/huye según moral. **Inspector de Bestiario** que revela debilidades y resistencias tras tirada de Naturaleza/Arcana o estudio en el Gremio.

**Criterio de hecho:** un jefe de campaña tiene fases propias, resistencias legendarias, acción de guarida y un ataque telegrafiado; existen al menos 20 criaturas fijas de CR 11–20 en `bestiario.json`.

---

### 🏕️ Pilar M6 · Supervivencia-RPG Profunda (Evolución Ark / Palworld × D&D)
*Meta: que el campamento y la exploración sigan creciendo junto con tu héroe.*

- [x] **M6.1 · Doma, Monturas de Combate/Carga y Criaturas por Bioma** (ampliar `campaign/mounts.js`, `campaign/pet.js`, `campaign/survival-crafting.js`): *(✅ `campaign/survival-advanced.js`: 8 criaturas domables por bioma)*
  Capturar o ganar la confianza de criaturas por bioma (lobo invernal, jabalí de carga, halcón explorador, sabueso sombrío) que aportan velocidad de viaje, capacidad de carga, ayuda pasiva en combate y eficiencia en tareas del campamento.
- [x] **M6.2 · Puestos Avanzados Persistentes en el Mapa del Mundo:** *(✅ refugio seguro y viaje rápido por puesto)*
  Construir refugios/campamentos base en regiones peligrosas con cofre compartido, hoguera persistente y punto seguro de descanso o viaje rápido.
- [x] **M6.3 · Dolencias de Bioma, Alquimia Avanzada y Modo Supervivencia Dura (opcional):** *(✅ 4 dolencias de bioma curables + desgaste/reparación opcional)*
  Enfermedades y toxinas de entorno (fiebre de pantano, congelación profunda, venenos persistentes) curables con herbolaria, cocina o medicina, más un interruptor opcional de mantenimiento/desgaste de equipo en la fragua.

**Criterio de hecho:** se puede domar una criatura de bioma, asignarle rol en un puesto avanzado y preparar remedios alquímicos que resuelvan dolencias reales de exploración.

---

### 💬 Pilar M7 · Compañeros Inolvidables, Banter Dinámico y Builds Personalizables
*Meta: sentir que viajas con un grupo vivo al nivel de Dragon Age o Baldur's Gate 3.*

- [x] **M7.1 · Personalización de build de compañeros:** *(✅ `campaign/companion-builds.js` con 4 arquetipos tácticos)*
  Al subir de nivel, elegir su subclase, dotes, conjuros preparados y arquetipo de IA táctica (*Vanguardia*, *Tirador*, *Apoyo*, *Controlador*).
- [x] **M7.2 · Banter dinámico en camino y campamento** (nuevo `campaign/party-banter.js`): *(✅ 32 conversaciones contextualizadas)*
  Conversaciones breves y reactivas entre parejas de compañeros según región, clima, estado de salud, reputación o romance activo.
- [x] **M7.3 · Expansión de Misiones Personales (`personales.json`: 3 → 13+) y Reacciones Morales:** *(✅ 13 misiones jugables completas + `moralReactionFor`)*
  Dar un arco personal jugable completo a los **13 compañeros base** del compendio y hacer que reaccionen en tiempo real (aprobación/tensión) ante crímenes, sobornos, misericordia o traiciones.

**Criterio de hecho:** los 13 compañeros base tienen arco propio, build configurable y diálogos cruzados reactivos durante el viaje y en el campamento.

---

### ♾️ Pilar M8 · Endgame Infinito, Caza de Monstruos Élite y Legado (Rejugabilidad)
*Meta: que el juego siga brillando tras completar la historia principal.*

- [x] **M8.1 · La Torre del Abismo / Mazmorra Infinita** (sobre `board/multi-floor.js`): *(✅ `campaign/endgame-master.js`: pisos procedurales, 6 modificadores y jefe cada 5 pisos)*
  Plantas procedurales crecientes con modificadores de sala (*Niebla arcana*, *Gravedad pesada*, *Lluvia ácida*, *Jefe doble*), jefe cada 5 pisos, cofres de artefactos y récords en el Salón de la Fama.
- [x] **M8.2 · Contratos de Caza Élite (estilo The Witcher / Monster Hunter):** *(✅ 6 cacerías élite en 4 fases)*
  Cacerías en 4 fases: *1. investigar pistas en la región* → *2. descubrir debilidad en el bestiario* → *3. preparar aceites, trampas y comida en Supervivencia* → *4. enfrentar al Alfa en su guarida* para obtener trofeo legendario o pieza de set.
- [x] **M8.3 · New Game+ / Legado del Gremio:** *(✅ herencia, 4 dificultades y crónica exportable)*
  Heredar el cofre de reliquias, conservar héroes retirados como maestros que enseñan técnicas únicas o mejoras del gremio, dificultad *Honor / Leyenda*, logros y crónica exportable.

**Criterio de hecho:** existe un bucle endgame completo y rejugable con progresión de récords, cacerías preparatorias y herencia entre campañas.

---

### 🎨 Pilar M9 · Presentación Audiovisual, Sonido Táctico y Cierre Android APK
*Meta: que cada clic suene, se vea y responda como un título comercial en PC y móvil.*

- [ ] **M9.1 · Arte pendiente y gestos emocionales:**
  Cerrar [[PIXELLAB_PENDIENTE]], añadir sprites para subclases, bestiario de tier alto y artefactos, y reactivar `PORTRAIT_MOODS` con calidad homogénea.
- [x] **M9.2 · Audio inmersivo y feedback táctil:** *(✅ `ui/sound-bank.js`: sintetizador WebAudio ligero integrado en `party/narration.js`)*
  Banco ligero de SFX por escuela mágica, tipo de arma, crítico, combo elemental, clima y fogata, con controles independientes de música / SFX / ambiente.
- [ ] **M9.3 · Cierre físico de APK Android (`A6–A9` de [[ROADMAP_APK_ANDROID]]):**
  Pruebas reales en móvil de copias `.partida.json`, importación de campañas, ergonomía táctil de los nuevos paneles (subclases, dotes, runas, grimorio ampliado) y rendimiento en tableros grandes.

---

### 🤖 Pilar M10 · Capa Opcional de IA Mixta (Fase 6 de [[MASTERPLAN_MUNDO_ABIERTO]])
*Meta: libertad absoluta para improvisar sin sacrificar el modo 0 tokens.*

- [x] **M10.1 · Modo Mixto con tope de gasto visible** (`I2`, `I4`). *(✅ `campaign/ai-mixed-mode.js`: presupuesto tokens/USD, aviso 80 % y repliegue a `motor`)*
- [x] **M10.2 · Caja de acción libre arbitrada por el motor determinista** (`campaign/intents.js` + `world/growth.js`): el jugador escribe cualquier acción improvisada y el motor la traduce a tirada, estado y consecuencia real. *(✅ `arbitrateFreeAction` + `buildConstrainedNarrationPrompt`)*
- [x] **M10.3 · Generación/enriquecimiento asistido de campañas y diálogos**, manteniendo 100 % operativo el juego sin IA. *(✅ `mergeAssistedFlavor` con protección de campos mecánicos y `offlineOnly`)*

---

## ⚖️ 4. Matriz de Priorización y Orden Recomendado

| Oleada | Pilares | Impacto en sensación de RPG | Esfuerzo relativo | Por qué en este orden |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **M1 · M2** *(Clases, Subclases, Dotes, Habilidades, Posturas, Vínculo 5)* | 🔥🔥🔥🔥🔥 | Alto | Cimenta la identidad de cada personaje y cada subida de nivel; todo lo demás (sets, magia, compañeros) se apoya aquí. |
| **2** | **M3 · M4** *(Magia nv. 4–9, Metamagia, Superficies, Sets 2/4, Runas, Legendarios)* | 🔥🔥🔥🔥🔥 | Alto | Cierra los dos huecos más visibles del compendio (0 conjuros nv. 6–9 y 0 sets/runas/artefactos) y multiplica las sinergias. |
| **3** | **M5 · M7** *(Jefes multifase, Telegrafiados, IA, Bestiario 11–20, Banter, 13 arcos)* | 🔥🔥🔥🔥 | Medio–Alto | Pone a prueba todas las builds nuevas contra desafíos memorables y da alma al grupo. |
| **4** | **M6 · M8 · M9 · M10** *(Doma/Puestos, Torre Infinita/Caza/NG+, Audio/APK, IA Mixta)* | 🔥🔥🔥🔥 | Medio–Alto | Consolida la supervivencia avanzada, añade rejugabilidad infinita y pule el acabado final en PC y Android. |

> [!TIP]
> **Atajo de máximo impacto:** completar **Oleada 1 + Oleada 2** (`M1`–`M4`) produce el mayor salto cualitativo percibido por el jugador, pasando de *«un motor de mundo abierto muy completo»* a *«una auténtica obra maestra de rol táctico y de progresión»*.

---

## 📍 5. Marcador Maestro de Progreso

| Pilar | Alcance clave | Archivos principales | Oleada | Estado |
| :--- | :--- | :--- | :---: | :---: |
| **M1** | Subclases (14 clases), recursos propios, árbol por clase, multiclase, linajes | `compendio/subclases.json`, `rules/subclasses.js`, `rules/multiclass.js`, `rules/class-pools.js`, `rules/class-trees.js`, `compendio/razas.json` | 1 | ✅ Hecho (2026-12-27) |
| **M2** | `dotes.json` (35+), habilidades 5–15 (145+), estilos/posturas, Showtimes Vínculo 5, Dones Épicos reales | `compendio/dotes.json`, `rules/feats.js`, `compendio/habilidades.json`, `rules/combat-stances.js`, `rules/pair-moves.js`, `rules/epic-boons.js` | 1 | ✅ Hecho (2026-12-27) |
| **M3** | Conjuros nv. 4–9 (170+), upcast universal, 8 metamagias, superficies persistentes, concentración, invocaciones | `compendio/conjuros.json`, `rules/sorcery.js`, `rules/tags.js`, `rules/spell-reactions.js`, `rules/rituals.js`, `rules/summons.js` | 2 | ✅ Hecho (2026-12-27) |
| **M4** | Sets 2/4 (12+), runas/engarces, 25+ legendarios/evolutivos, 18+ consumibles, UI Sintonía/comparador | `rules/item-set-bonuses.js`, `rules/item-sockets.js`, `compendio/objetos-legendarios.json`, `rules/evolving-relics.js`, `combat/throwables.js` | 2 | ✅ Hecho (2026-12-27) |
| **M5** | Jefes multifase/guarida/telegrafiados, altura/fosos/palancas, IA élite, bestiario CR 11–20 (120+) | `combat/boss-phases.js`, `combat/legendary-actions.js`, `combat/enemy-ai.js`, `board/heights.js`, `compendio/bestiario.json` | 3 | ✅ Hecho (2026-12-27) |
| **M6** | Doma/monturas por bioma, puestos avanzados persistentes, dolencias/alquimia dura | `campaign/survival-advanced.js`, `campaign/survival-crafting.js`, `party/survival.js` | 4 | ✅ Hecho (2026-12-27) |
| **M7** | Builds configurables de compañeros, banter dinámico, 13 arcos personales, reacciones morales | `campaign/party-banter.js`, `compendio/personales.json`, `campaign/companion-arcs.js` | 3 | ✅ Hecho (2026-12-27) |
| **M8** | Torre del Abismo infinita, contratos de caza Witcher (4 fases), New Game+ / Legado | `campaign/endgame-master.js`, `party/hub.js` | 4 | ✅ Hecho (2026-12-27) |
| **M9** | Arte pendiente, `PORTRAIT_MOODS`, banco SFX/ambiente (`M9.2` ✅), cierre físico APK Android (`A6–A9`) | `ui/sound-bank.js`, `public/img/`, `ui/pixel-art.js`, `app-android/`, `wiki/PIXELLAB_PENDIENTE.md` | 4 | 🟡 Parcial (`M9.2` ✅) |
| **M10** | Modo Mixto con tope de gasto, acción libre arbitrada, asistencia creativa opcional | `campaign/ai-mixed-mode.js`, `party/narration.js`, `campaign/intents.js`, `world/growth.js` | 4 | ✅ Hecho (2026-12-27) |

---

## 🔗 6. Enlaces

- [[HOME]] · [[MASTERPLAN_MUNDO_ABIERTO]] · [[LO_QUE_FALTA]] · [[POR_HACER]]
- [[ROADMAP_CONTENIDO_DND]] · [[ROADMAP_ENTRETENIDO]] · [[ROADMAP_APK_ANDROID]] · [[PIXELLAB_PENDIENTE]]
