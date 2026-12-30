/**
 * El registro del estado: todo lo que una partida guarda, declarado una vez (U2 del pegamento).
 *
 * Una partida guardaba más de sesenta claves en los metadatos del chat, cada una declarada
 * donde hizo falta. Nadie tenía la lista entera, y se notaba en el primer sitio que la
 * necesitaba: el punto de retorno guardaba siete cosas y volver a él dejaba el hilo, el
 * tablón o lo que os buscan como estaban. Aquí está la lista, y cada clave dice:
 *
 * - **de quién es**: el módulo que la escribe;
 * - **qué es**, dicho para quien juega (sale en el panel del estado);
 * - **de qué clase**: `juego` (lo que pasa en la partida: vuelve con un punto de retorno),
 *   `ajuste` (cómo quieres jugar: un punto no te lo cambia), `registro` (lo que se apunta
 *   de la sesión, no del mundo), `puntos` (los puntos mismos) o `sistema` (de SillyTavern:
 *   no se toca).
 *
 * `tools/check-state-keys.mjs` falla si el código usa una clave que no está aquí. Es lo que
 * impide que la lista vuelva a quedarse corta.
 *
 * J4.2 (la partida es el gremio): algunas claves dicen además **de dónde son** (`scope`). Las
 * de `partida` (el gremio, su almacén, quien espera en casa y la mascota) son una sola para el
 * gremio y todas sus campañas: viven en el almacén del mundo del gremio (`game-state.js`) y el
 * chat de cada campaña lleva una copia de trabajo. Las demás son de cada chat, como siempre.
 *
 * Lo que vive en el **mundo** (sitios, facciones, dónde está cada persona) no está en los
 * metadatos del chat sino en el lorebook; `WORLD_PARTS` dice qué parte cambia jugando.
 *
 * Puro: datos y cuatro funciones. Quien llama guarda y restaura.
 *
 * Ver wiki/ROADMAP_PEGAMENTO.md, U2.
 */

/** @typedef {'juego'|'ajuste'|'registro'|'puntos'|'sistema'} StateKind */

/**
 * J4.2: de dónde es una clave. `partida`: una para el gremio y todas sus campañas. Sin
 * `scope`, de cada chat.
 *
 * @typedef {'partida'} StateScope
 */

/**
 * @typedef {Object} StateEntry
 * @property {string} key La clave en los metadatos del chat.
 * @property {StateKind} kind
 * @property {string} owner Quién la escribe.
 * @property {string} what Qué es, para quien juega.
 * @property {StateScope} [scope] J4.2: si es de la partida entera y no de cada chat.
 */

/** @type {StateEntry[]} */
export const STATE_KEYS = [
    // --- El grupo y dónde está
    { key: 'party', kind: 'juego', owner: 'party.js', what: 'El grupo: fichas, vida, cosas y dónde está cada uno' },
    { key: 'currentLocation', kind: 'juego', owner: 'party.js', what: 'El sitio donde estáis' },
    { key: 'currentBoard', kind: 'juego', owner: 'party.js', what: 'El tablero en el que estáis' },
    { key: 'combatEncounter', kind: 'juego', owner: 'party.js', what: 'El combate en curso' },
    { key: 'calendar', kind: 'juego', owner: 'party/campaign-state.js', what: 'El día, la franja y el tiempo' },
    { key: 'bonds', kind: 'juego', owner: 'party/campaign-state.js', what: 'Los vínculos con los compañeros' },
    { key: 'social', kind: 'juego', owner: 'campaign/social.js', what: 'Tu gente (J14): las charlas oídas, las quedadas jugadas, lo que ha abierto cada vínculo y en qué se fue cada parte del día' },
    { key: 'campaignMap', kind: 'juego', owner: 'party/campaign-state.js', what: 'El mapa de la campaña y lo explorado' },
    { key: 'mounts', kind: 'juego', owner: 'party.js', what: 'Las monturas del grupo' },
    { key: 'bench', kind: 'juego', owner: 'party.js', what: 'Quién se quedó en el gremio (banquillo)', scope: 'partida' },
    // J7.4: se lee con `readFormation` (campaign/formation.js); la guarda `party/companions.js`.
    { key: 'party_formation', kind: 'juego', owner: 'party/companions.js', what: 'El orden de marcha y quién cura, habla, guía, vigila y caza' },
    // J14.7 y J14.8: lo guarda `party/travel.js` con `recordNight` (campaign/nights.js).
    { key: 'noches', kind: 'juego', owner: 'party/travel.js', what: 'Lo que ya pasó de noche: quién llegó, las rondas y las charlas de pareja ya oídas' },
    // J14.9: lo guarda `party/companions.js` (campaign/companion-quests.js).
    { key: 'misionesPersonales', kind: 'juego', owner: 'party/companions.js', what: 'Las misiones personales de tus compañeros: en qué paso van y cómo acabaron' },
    // J14.11: lo guarda `party/pastimes.js` (campaign/pastimes.js).
    { key: 'pastimes', kind: 'juego', owner: 'party/pastimes.js', what: 'Los trabajos y ratos libres: los días de forja que lleva cada herrero para mejoraros un arma' },
    // J14.10: lo guarda `party/romance.js` (campaign/romance.js); viaja con el grupo, como lo social.
    { key: 'romances', kind: 'juego', owner: 'party/romance.js', what: 'Los romances: con quién, en qué cita vais y si sois pareja' },
    { key: 'dispatches', kind: 'juego', owner: 'party.js', what: 'Quién está fuera haciendo un encargo sin el héroe' },
    // E5.3: los guarda `party/guild-pay.js`; se cuentan en cuanto la pantalla está libre.
    { key: 'dispatchReports', kind: 'juego', owner: 'party/guild-pay.js', what: 'Lo que tienen que contar los que volvieron de un encargo' },
    { key: 'misionesMercenarios', kind: 'juego', owner: 'party/roce.js', what: 'Las misiones de los mercenarios con vínculo 3: cuál le tocó a cada uno y por qué paso va (E4.3)' },
    { key: 'rencillas', kind: 'juego', owner: 'party/roce.js', what: 'Los disgustos de las dos últimas semanas, las subidas de paga y quién se fue (E4.1)' },
    { key: 'papeles_noche', kind: 'juego', owner: 'party/road-choices.js', what: 'Quién cocina, quién vigila y quién estudia en el campamento (E6.2)' },
    { key: 'survivalState', kind: 'juego', owner: 'party/survival.js', what: 'Supervivencia y crafteo: recursos, despensa, platos, habilidades, planos desbloqueados, estaciones de campamento, vitals térmicos y tareas de compañeros' },
    { key: 'upkeepAwayDays', kind: 'juego', owner: 'party/time.js', what: 'Los días de la semana pasados fuera (camino o al raso), que no pagan comida ni posada' },
    { key: 'cases', kind: 'juego', owner: 'party.js', what: 'El caso abierto, sus pistas encontradas y los ya cerrados' },
    { key: 'duels', kind: 'juego', owner: 'party.js', what: 'Con quién se habló ya hoy (un duelo de palabras por persona y día)' },
    { key: 'visited', kind: 'juego', owner: 'party.js', what: 'Dónde habéis estado' },
    { key: 'pet', kind: 'juego', owner: 'party.js', what: 'La mascota del héroe: quién es, su carácter y su vínculo (R5)', scope: 'partida' },
    { key: 'nemeses', kind: 'juego', owner: 'party.js', what: 'Los que escaparon y pueden volver: la némesis (R7)' },
    { key: 'gone', kind: 'juego', owner: 'party.js', what: 'Los compañeros que se fueron, con su ficha, por si vuelven (R8)' },
    { key: 'petPetted', kind: 'juego', owner: 'party.js', what: 'El día en que se acarició a la mascota por última vez' },
    { key: 'mapNotes', kind: 'juego', owner: 'party.js', what: 'Tus notas en el mapa' },
    { key: 'prisoners', kind: 'juego', owner: 'party.js', what: 'Los prisioneros' },
    { key: 'boardsWon', kind: 'juego', owner: 'party.js', what: 'Los tableros cuya pelea escrita ya se ganó: sus enemigos no vuelven' },
    { key: 'objectiveLeft', kind: 'juego', owner: 'party.js', what: 'La misión de un tablero que quedó a medias al acabar su pelea: se cumple andando (tanda 16)' },
    { key: 'graves', kind: 'juego', owner: 'party.js', what: 'Las tumbas de los caídos' },
    { key: 'relicsGiven', kind: 'juego', owner: 'party.js', what: 'Las reliquias ya entregadas' },
    // --- El dinero y el gremio
    { key: 'upkeepDueDay', kind: 'juego', owner: 'party.js', what: 'Cuándo vence la cuenta de la semana' },
    { key: 'debt', kind: 'juego', owner: 'party.js', what: 'La deuda con un patrón' },
    { key: 'guild', kind: 'juego', owner: 'party.js', what: 'El gremio: reputación, edificios y plantilla', scope: 'partida' },
    // E8.3: los héroes que se quedaron de maestros; son del gremio, no de una campaña.
    { key: 'mentors', kind: 'juego', owner: 'party/long-life.js', what: 'Los maestros del gremio: los héroes que se retiraron y lo que enseñan', scope: 'partida' },
    { key: 'guildStorage', kind: 'juego', owner: 'party.js', what: 'El almacén del gremio', scope: 'partida' },
    // E5.1: los libros de bichos de la biblioteca (`campaign/guild-perks.js`).
    { key: 'guildBooks', kind: 'juego', owner: 'party/guild-pay.js', what: 'Los libros de bichos de la biblioteca del gremio: lo que aguanta cada uno', scope: 'partida' },
    // J4.2: la guarda `party/game-state.js`. Es de juego para que un punto de retorno la devuelva
    // con lo demás: uno de antes del último viaje deja al chat por detrás del almacén, y el gremio
    // se vuelve a traer de él (no se deshace lo que se hizo en otra campaña).
    { key: 'hubStateRev', kind: 'juego', owner: 'party/game-state.js', what: 'Qué versión del gremio compartido tiene esta campaña' },
    { key: 'hubCampaignName', kind: 'juego', owner: 'campaigns.js', what: 'Cómo se llama en el tablón la campaña que se juega (D-J19)' },
    { key: 'commander', kind: 'juego', owner: 'campaigns.js', what: 'El Estratega / líder de la compañía (E10)' },
    { key: 'companyName', kind: 'juego', owner: 'campaigns.js', what: 'El nombre de la compañía del jugador (E10)' },
    { key: 'contractBoard', kind: 'juego', owner: 'party.js', what: 'El tablón de encargos' },
    { key: 'contractTaken', kind: 'juego', owner: 'party.js', what: 'El encargo aceptado' },
    { key: 'contractChain', kind: 'juego', owner: 'party/contracts.js', what: 'Los pasos de la cadena del encargo activo (E9.4)' },
    { key: 'recruitsMet', kind: 'juego', owner: 'party.js', what: 'A quién se ha conocido para reclutar' },
    { key: 'writtenDone', kind: 'juego', owner: 'party.js', what: 'Los encargos escritos ya cumplidos' },
    { key: 'haggle', kind: 'juego', owner: 'party.js', what: 'Los regateos de hoy' },
    { key: 'tavernDice', kind: 'juego', owner: 'party.js', what: 'Las partidas de dados en cada posada' },
    { key: 'tavernBrawls', kind: 'juego', owner: 'party/brawl.js', what: 'Las peleas de taberna y los duelos: quién os buscó pelea, cuáles armasteis y quién os retó' },
    { key: 'itemOffers', kind: 'juego', owner: 'party.js', what: 'Lo que el narrador ofrece y aún no se ha cogido' },
    // --- El hilo
    { key: 'plot', kind: 'juego', owner: 'party.js', what: 'El hilo de la campaña' },
    { key: 'plotState', kind: 'juego', owner: 'party.js', what: 'Por dónde va el hilo: hitos abiertos y cumplidos' },
    { key: 'plotAnnounced', kind: 'juego', owner: 'party.js', what: 'Si la mecha ya se contó' },
    // J9.2: se escribe con `rememberScene` (campaign/plot-scenes.js).
    { key: 'plotScenesPlayed', kind: 'juego', owner: 'party.js', what: 'Las escenas del hilo que ya se jugaron' },
    { key: 'plotDecisions', kind: 'juego', owner: 'party.js', what: 'Lo que decidisteis en las escenas del hilo' },
    { key: 'plotEnding', kind: 'juego', owner: 'party.js', what: 'El final alcanzado' },
    { key: 'campaignStart', kind: 'juego', owner: 'party.js', what: 'Cómo empezó el grupo la campaña: para contar al final lo que se lleva cada uno' },
    { key: 'omensTold', kind: 'juego', owner: 'party.js', what: 'Si el presagio ya se contó' },
    { key: 'threadHints', kind: 'juego', owner: 'party.js', what: 'Las pistas del hilo ya dadas' },
    { key: 'villainSeen', kind: 'juego', owner: 'party.js', what: 'Las veces que el villano se ha dejado ver' },
    { key: 'actSummaries', kind: 'juego', owner: 'party.js', what: 'Los resúmenes de los actos cerrados' },
    { key: 'actStarts', kind: 'juego', owner: 'party.js', what: 'Dónde empezó cada acto en el chat' },
    { key: 'heroFit', kind: 'juego', owner: 'party.js', what: 'Qué hitos son para este héroe' },
    // --- El mundo, visto desde la partida
    { key: 'deeds', kind: 'juego', owner: 'party.js', what: 'Lo que el mundo recuerda que hicisteis' },
    // J11.3: se lee con `readMarks` y se escribe con `addMark` (campaign/world-marks.js).
    { key: 'worldMarks', kind: 'juego', owner: 'campaign/world-marks.js', what: 'Las huellas que habéis dejado en cada pueblo: qué hicisteis, dónde y cuándo' },
    { key: 'sharedMemories', kind: 'juego', owner: 'party.js', what: 'Lo que el grupo recuerda haber vivido junto' },
    { key: 'fame', kind: 'juego', owner: 'party.js', what: 'La fama del grupo, sitio a sitio' },
    // J10.1: se leen con `route-gates.js` (`keyringOf`, `newlyOpened`).
    { key: 'worldKeys', kind: 'juego', owner: 'party/world.js', what: 'Lo que abre caminos sin ser un objeto: una barca, un guía que se ha ofrecido' },
    { key: 'gatesOpen', kind: 'juego', owner: 'party/world.js', what: 'Los caminos con puerta que ya se habían abierto, para avisar una vez del que se abre' },
    { key: 'wanted', kind: 'juego', owner: 'party.js', what: 'Dónde os buscan' },
    { key: 'attitudes', kind: 'juego', owner: 'party.js', what: 'Cómo os mira cada persona' },
    // J13.7: lo guarda `party/known-people.js` (campaign/known-people.js).
    { key: 'knownPeople', kind: 'juego', owner: 'party/known-people.js', what: 'A quién conoces por su nombre: quién se presentó, quién te lo dijo y qué día' },
    { key: 'npcSecrets', kind: 'juego', owner: 'party.js', what: 'Los secretos ya sonsacados' },
    { key: 'rumorsHeard', kind: 'juego', owner: 'party.js', what: 'Los rumores ya oídos' },
    { key: 'rumorsHeardOn', kind: 'juego', owner: 'party.js', what: 'Qué día se oyó cada rumor' },
    // J8.6: se lee y se escribe con `readDialogueMemory` y `rememberDialogue` (campaign/dialogues.js).
    { key: 'dialogues', kind: 'juego', owner: 'party.js', what: 'Las charlas con ramas: lo ya dicho y lo que os contaron' },
    // J13.8: lo guarda `party/greetings.js` (campaign/human-lines.js).
    { key: 'greetings', kind: 'juego', owner: 'party/greetings.js', what: 'Quién te ha visto ya en su sitio y cuántas veces has entrado: te saluda distinto la primera vez' },
    { key: 'sceneChoices', kind: 'juego', owner: 'party/greetings.js', what: 'Lo que elegiste en las escenas de la historia, para que la gente se acuerde' },
    { key: 'newsPending', kind: 'juego', owner: 'party.js', what: 'Las noticias que esperan a que lleguéis' },
    { key: 'arrivalsHeard', kind: 'juego', owner: 'party.js', what: 'Lo que ya se contó al llegar a cada sitio' },
    { key: 'letters', kind: 'juego', owner: 'party.js', what: 'Las cartas que esperan en la posada' },
    { key: 'lettersSent', kind: 'juego', owner: 'party.js', what: 'Las cartas ya escritas' },
    { key: 'festivalTold', kind: 'juego', owner: 'party.js', what: 'Las fiestas ya contadas' },
    { key: 'placeProposals', kind: 'juego', owner: 'party.js', what: 'Los sitios que propuso el narrador' },
    { key: 'explored', kind: 'juego', owner: 'party.js', what: 'Lo que se ha explorado alrededor' },
    { key: 'climate', kind: 'juego', owner: 'party.js', what: 'El clima de estos días' },
    { key: 'travelStreak', kind: 'juego', owner: 'party/travel.js', what: 'Peleas seguidas en el camino (para el ritmo de encuentros, S2.4)' },
    { key: 'locationStates', kind: 'juego', owner: 'party/factions.js', what: 'Estados mutables activos de cada localización (S3)' },
    { key: 'worldDraws', kind: 'juego', owner: 'party/world.js', what: 'Sorteo del mundo / cartas Tarokka de esta partida (S6)' },
    { key: 'hunterState', kind: 'juego', owner: 'party/travel.js', what: 'Presión y avistamientos del enemigo cazador (S7)' },
    { key: 'dungeonMemory', kind: 'juego', owner: 'party/board.js', what: 'Memoria persistente por planta de mazmorra (S5)' },
    { key: 'overworldState', kind: 'juego', owner: 'party/world-map.js', what: 'Mapa overworld paso a paso: rejilla de biomas, niebla, puntos de interés descubiertos, posición y actores móviles (SK1)' },
    { key: 'guildOrders', kind: 'juego', owner: 'party/hub.js', what: 'Membresía, rangos, cadenas y encargos radiantes de las 4 Órdenes (SK3)' },
    { key: 'guildProgression', kind: 'juego', owner: 'party/hub.js', what: 'Progresión de rangos F → S, puntos, exámenes sellados de ascenso y encargo activo del tablón (G1)' },
    { key: 'homestead', kind: 'juego', owner: 'party/hub.js', what: 'Hogar propio Hearthfire: propiedad, salas, trofeos, maniquíes, alquimia experimental y runas desencantadas (SK5)' },
    { key: 'skillMastery', kind: 'juego', owner: 'party/survival.js', what: 'Maestría por uso en armas, magia, sigilo, persuasión y cerraduras (SK5.1)' },
    { key: 'weatherToday', kind: 'juego', owner: 'party.js', what: 'El tiempo de hoy' },
    { key: 'narratorRecent', kind: 'juego', owner: 'party.js', what: 'Las últimas frases del narrador del motor, para no repetirlas' },
    { key: 'fieldGains', kind: 'juego', owner: 'party.js', what: 'Lo que ya se sacó hoy con tiradas en cada sitio, y lo que ya se examinó' },
    // J19.10: la guarda `party/magic.js` al lanzar Luz fuera de combate.
    { key: 'fieldLight', kind: 'juego', owner: 'party/magic.js', what: 'La Luz encendida con magia: el día y la parte del día en que se lanzó, y quién' },
    { key: 'torchLit', kind: 'juego', owner: 'party/dungeon.js', what: 'La antorcha que arde: quién la lleva y desde qué parte del día' },
    { key: 'restInterrupted', kind: 'juego', owner: 'party/dungeon.js', what: 'El descanso largo que una emboscada dejó a medias en la mazmorra' },
    { key: 'spokenDead', kind: 'juego', owner: 'party/magic.js', what: 'El día en que se le preguntó a cada muerto con Hablar con los muertos' },
    { key: 'sucesos', kind: 'juego', owner: 'party.js', what: 'Los últimos sucesos con decisión que salieron, y los que volverán días después' },
    // --- Los compañeros por dentro
    { key: 'approval', kind: 'juego', owner: 'party.js', what: 'Lo que les ha parecido a los compañeros lo que hacéis' },
    { key: 'personalAsked', kind: 'juego', owner: 'party.js', what: 'Quién ha pedido ya su encargo personal' },
    { key: 'departWarned', kind: 'juego', owner: 'party.js', what: 'Quién ha avisado de que está harto' },
    { key: 'safety', kind: 'juego', owner: 'party.js', what: 'Las derrotas seguidas, para la red de seguridad' },
    { key: 'levelAdjustSaid', kind: 'juego', owner: 'party.js', what: 'Si ya se dijo que los enemigos se ajustan a vuestro nivel, y hacia dónde' },
    // --- Tiradas y dados

    { key: 'pendingCheck', kind: 'juego', owner: 'party.js', what: 'La tirada hecha que aún no se ha enviado' },
    { key: 'checkRequests', kind: 'juego', owner: 'party.js', what: 'Las tiradas que pidió el narrador' },
    { key: 'stats', kind: 'juego', owner: 'party.js', what: 'La partida en números' },
    { key: 'weekTable', kind: 'juego', owner: 'party.js', what: 'La mesa de la semana: qué semana es y lo que pasó en la anterior' },
    // --- Ajustes: un punto de retorno no te los cambia
    { key: 'narrationLength', kind: 'ajuste', owner: 'party.js', what: 'El largo de la narración' },
    { key: 'narratorFont', kind: 'ajuste', owner: 'party.js', what: 'La letra del narrador' },
    { key: 'sceneTone', kind: 'ajuste', owner: 'party.js', what: 'El tono de la escena' },
    { key: 'safetyNet', kind: 'ajuste', owner: 'party.js', what: 'Si la red de seguridad está puesta' },
    { key: 'companionsLeave', kind: 'ajuste', owner: 'party.js', what: 'Si los hartos se van' },
    { key: 'weekTableAuto', kind: 'ajuste', owner: 'party.js', what: 'Si la mesa se abre sola cada semana' },
    { key: 'rollGuardMode', kind: 'ajuste', owner: 'party.js', what: 'Qué se hace con las tiradas que se inventa el narrador' },
    { key: 'diceSeed', kind: 'ajuste', owner: 'party.js', what: 'La semilla de los dados, si se fijó con /semilla' },
    { key: 'narrator_name', kind: 'ajuste', owner: 'campaigns.js', what: 'El nombre del narrador' },
    { key: 'dynamicContext', kind: 'ajuste', owner: 'dynamic-context-manager.js', what: 'Tus instrucciones para el narrador' },
    // --- Registros de la sesión
    { key: 'diceLog', kind: 'registro', owner: 'party.js', what: 'El historial de dados' },
    { key: 'contradictions', kind: 'registro', owner: 'party.js', what: 'Lo que el narrador contó y no cuadraba' },
    // No vuelve con un punto de retorno: bajar de modo y volver atrás no la hace de hierro otra vez.
    { key: 'modeHistory', kind: 'registro', owner: 'party.js', what: 'Los cambios de modo, y si la partida sigue siendo de hierro' },
    // --- Los puntos de retorno
    { key: 'checkpoints', kind: 'puntos', owner: 'party.js', what: 'Los puntos de retorno' },
    // --- De SillyTavern
    { key: 'world_info', kind: 'sistema', owner: 'world-info.js', what: 'El mundo de esta partida' },
    { key: 'persona', kind: 'sistema', owner: 'SillyTavern', what: 'La persona fijada al chat' },
];

/**
 * Lo que cambia del mundo jugando, y vuelve con un punto de retorno: las partes de los
 * metadatos del lorebook, y de cada persona, su ficha de juego (dónde vive, si vive).
 */
export const WORLD_PARTS = ['locationMaps', 'hiddenLocations', 'factions'];

/** @param {string} key @returns {StateEntry|null} */
export function entryOf(key) {
    return STATE_KEYS.find(entry => entry.key === key) ?? null;
}

/** @returns {string[]} Las claves que vuelven con un punto de retorno. */
export function checkpointKeys() {
    return STATE_KEYS.filter(entry => entry.kind === 'juego').map(entry => entry.key);
}

/**
 * J4.2: las claves de la partida entera: una para el gremio y todas sus campañas.
 *
 * @returns {string[]}
 */
export function gameScopeKeys() {
    return STATE_KEYS.filter(entry => entry.scope === 'partida').map(entry => entry.key);
}

/**
 * Lo que se guarda de la partida en un punto: una copia de cada clave de juego que haya.
 *
 * @param {Record<string, any>} metadata
 * @returns {Record<string, any>}
 */
export function captureKeys(metadata) {
    /** @type {Record<string, any>} */
    const out = {};
    for (const key of checkpointKeys()) {
        if (metadata && Object.prototype.hasOwnProperty.call(metadata, key) && metadata[key] !== undefined) {
            out[key] = structuredClone(metadata[key]);
        }
    }
    return out;
}

/**
 * Devolver la partida a un punto: cada clave de juego vuelve a como estaba, y **la que no
 * existía entonces se borra** (si no, lo que pasó después se quedaría). Ajustes, registros
 * y lo de SillyTavern no se tocan.
 *
 * Un punto de antes del registro (`complete: false`) solo guardaba siete cosas: de esos se
 * devuelve lo que traen y no se borra nada, porque su silencio no quiere decir «no existía».
 *
 * @param {Record<string, any>} metadata Se cambia en el sitio: es el objeto del chat.
 * @param {Record<string, any>} saved
 * @param {boolean} [complete] Si el punto guardó todas las claves de juego.
 * @returns {string[]} Las claves que cambiaron.
 */
export function restoreKeys(metadata, saved, complete = true) {
    const changed = [];
    for (const key of checkpointKeys()) {
        const had = Object.prototype.hasOwnProperty.call(saved ?? {}, key);
        if (!had && !complete) continue;
        const before = JSON.stringify(metadata[key]);
        if (had) metadata[key] = structuredClone(saved[key]);
        else delete metadata[key];
        if (JSON.stringify(metadata[key]) !== before) changed.push(key);
    }
    return changed;
}

/**
 * Lo que cambia del mundo jugando, copiado para un punto.
 *
 * @param {any} worldData El lorebook entero (`loadWorldInfo`).
 * @returns {{metadata: Record<string, any>, people: Record<string, any>}}
 */
export function captureWorld(worldData) {
    /** @type {Record<string, any>} */
    const metadata = {};
    for (const part of WORLD_PARTS) {
        if (worldData?.metadata?.[part] !== undefined) metadata[part] = structuredClone(worldData.metadata[part]);
    }
    /** @type {Record<string, any>} */
    const people = {};
    for (const [uid, entry] of Object.entries(worldData?.entries ?? {})) {
        if (/** @type {any} */ (entry)?.dndData) people[uid] = structuredClone(/** @type {any} */ (entry).dndData);
    }
    return { metadata, people };
}

/**
 * Devolver el mundo a un punto. Las fichas que se añadieron después (alguien del modo
 * director, un sitio propuesto) **se quedan**: no se borra lo escrito, solo se devuelve lo
 * que cambió jugando.
 *
 * @param {any} worldData Se cambia en el sitio.
 * @param {{metadata?: Record<string, any>, people?: Record<string, any>}} saved
 * @returns {number} Cuántas cosas volvieron.
 */
export function restoreWorld(worldData, saved) {
    if (!worldData || !saved) return 0;
    let back = 0;
    worldData.metadata = worldData.metadata ?? {};
    for (const part of WORLD_PARTS) {
        if (saved.metadata && Object.prototype.hasOwnProperty.call(saved.metadata, part)) {
            worldData.metadata[part] = structuredClone(saved.metadata[part]);
            back++;
        }
    }
    for (const [uid, dndData] of Object.entries(saved.people ?? {})) {
        const entry = worldData.entries?.[uid];
        if (entry) {
            entry.dndData = structuredClone(dndData);
            back++;
        }
    }
    return back;
}

/**
 * El panel del estado: cada clave con lo que es y cuánto hay, por clases.
 *
 * @param {Record<string, any>} metadata
 * @returns {Array<{kind: StateKind, title: string, rows: Array<{key: string, what: string, size: string}>}>}
 */
export function describeState(metadata) {
    const titles = {
        juego: 'La partida (vuelve con un punto de retorno)',
        ajuste: 'Tus ajustes (un punto no los cambia)',
        registro: 'Lo apuntado de la sesión',
        puntos: 'Los puntos de retorno',
        sistema: 'De SillyTavern',
    };
    /** @param {any} value @returns {string} */
    const sizeOf = (value) => {
        if (value === undefined || value === null) return '—';
        if (Array.isArray(value)) return value.length === 0 ? 'vacío' : `${value.length}`;
        if (typeof value === 'object') {
            const n = Object.keys(value).length;
            return n === 0 ? 'vacío' : `${n} ${n === 1 ? 'dato' : 'datos'}`;
        }
        const text = String(value);
        return text.length > 40 ? `${text.slice(0, 40)}…` : text;
    };
    return /** @type {StateKind[]} */ (['juego', 'ajuste', 'registro', 'puntos', 'sistema']).map(kind => ({
        kind,
        title: titles[kind],
        rows: STATE_KEYS.filter(entry => entry.kind === kind).map(entry => ({ key: entry.key, what: entry.what, size: sizeOf(metadata?.[entry.key]) })),
    }));
}
