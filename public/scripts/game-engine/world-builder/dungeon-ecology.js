/**
 * SK2 de wiki/ROADMAP_SKYRIM_2D.md — Mazmorras explorables con ritmo y secretos.
 *
 * Estructura cada planta generada o explorada con ritmo estilo Skyrim:
 *   vestíbulo → trampas → nota de lore → mecanismo/palanca → jefe → atajo de vuelta.
 *
 * Además gestiona cerraduras forzables (sobre `LOCK_DC` de `board/lock-picking.js`),
 * oportunidades de sigilo/guardias dormidos (`HEAR_CELLS` de `board/sleepers.js`), y el
 * estado persistente «Limpio ✓» con repoblación orgánica si un lugar queda sin vigilancia.
 *
 * Puro: determinista mediante semilla/RNG inyectado. No guarda ni llama a ningún servicio.
 */

import { createSeededRandom } from '../combat/seeded-random.js';
import { LOCK_DC, BREAK_MARGIN } from '../board/lock-picking.js';
import { HEAR_CELLS } from '../board/sleepers.js';
import { generateBoard } from './dungeon-generator.js';
import { buildTacticalArena } from './arena-templates.js';
import { terrainFromAsciiMap, isPassable } from '../board/terrain.js';

/** Temas de mazmorra soportados por la ecología ambiental. */
export const DUNGEON_THEMES = ['cripta', 'cueva', 'torre', 'ruina', 'campamento'];

/** Días tras los que una mazmorra despejada sin puesto puede repoblarse. */
export const REPOPULATE_DAYS = 14;

/** Facciones o peligros que reclaman mazmorras abandonadas. */
export const REPOPULATE_OCCUPIERS = ['bandidos', 'cultistas', 'bestias', 'saqueadores'];

/** Orden estructural estilo Skyrim para una planta con ritmo. */
export const SKYRIM_PACING = ['vestibulo', 'trampas', 'nota_lore', 'mecanismo', 'jefe', 'atajo'];

/**
 * @typedef {Object} LoreNoteTemplate
 * @property {string} id
 * @property {'cripta'|'cueva'|'torre'|'ruina'|'campamento'} theme
 * @property {string} title
 * @property {string} text
 * @property {string} hint
 */

/**
 * @typedef {LoreNoteTemplate & {roomIndex: number, read: boolean}} DungeonLoreNote
 */

/**
 * @typedef {Object} DungeonLock
 * @property {string} id
 * @property {string} label
 * @property {'cofre'|'puerta'} kind
 * @property {number} dc
 * @property {'comun'|'raro'} lootTier
 * @property {boolean} picked
 */

/**
 * @typedef {Object} DungeonEcology
 * @property {'cripta'|'cueva'|'torre'|'ruina'|'campamento'} theme
 * @property {number} floorIndex
 * @property {string[]} pacing
 * @property {DungeonLoreNote[]} loreNotes
 * @property {DungeonLock[]} locks
 * @property {{id: string, kind: 'palanca', label: string, activated: boolean, unlocks: string}} mechanism
 * @property {{sleepingGuards: number, hearCells: number, torchTradeoff: string}} stealthOpportunity
 * @property {{unlocked: boolean, label: string}} shortcutExit
 */

/** @type {LoreNoteTemplate[]} */
export const DUNGEON_LORE_NOTES = [
    // Cripta
    {
        id: 'cripta-nota-1',
        theme: 'cripta',
        title: 'Última anotación del sepulturero',
        text: '«Los sellos del osario zumban cada noche. Dejamos la palanca del atajo detrás del sarcófago del sur por si toca huir deprisa.»',
        hint: 'Busca la palanca oculta junto al muro sur para abrir el atajo de vuelta.',
    },
    {
        id: 'cripta-nota-2',
        theme: 'cripta',
        title: 'Carta arrugada de un saqueador',
        text: '«El cofre de la cámara lateral resiste incluso con buena maña. Mi compañero pisó una losa floja antes de sacar las ganzúas.»',
        hint: 'Avanza con cautela: hay una trampa cerca de la cerradura principal.',
    },
    {
        id: 'cripta-nota-3',
        theme: 'cripta',
        title: 'Salmo del guardián de ceniza',
        text: '«Quien duerme no alza espada, pero una antorcha brillante despierta incluso a los huesos cansados.»',
        hint: 'Apagar la luz facilita acercarse en sigilo a los centinelas dormidos.',
    },
    // Cueva
    {
        id: 'cueva-nota-1',
        theme: 'cueva',
        title: 'Diario manchado de hollín',
        text: '«El humo escapa por una grieta alta al fondo de la guarida. Si logras desatascar la salida, no tendrás que volver por el nido.»',
        hint: 'Tras derrotar al jefe se puede abrir un atajo hacia la boca de la cueva.',
    },
    {
        id: 'cueva-nota-2',
        theme: 'cueva',
        title: 'Marca de rastreadores',
        text: '«Las bestias duermen profundas cuando cae la tarde. Tres pasos de distancia y apenas huelen la pólvora, pero la luz las alerta.»',
        hint: 'En oscuridad o sigilo puedes esquivar o sorprender a los guardias dormidos.',
    },
    {
        id: 'cueva-nota-3',
        theme: 'cueva',
        title: 'Mochila abandonada de un minero',
        text: '«Escondimos las gemas bajo un candado viejo en el nicho del recodo. Traed ganzúas de repuesto: el óxido parte las puntas.»',
        hint: 'El cofre lateral guarda botín valioso, pero fallar por mucho rompe las ganzúas.',
    },
    // Torre
    {
        id: 'torre-nota-1',
        theme: 'torre',
        title: 'Registro del aprendiz arcano',
        text: '«El maestro cambió el contrapeso de la reja de servicio. Basta tirar de la palanca tras la biblioteca para bajar al patio.»',
        hint: 'La palanca interior abre el descenso rápido hacia la entrada.',
    },
    {
        id: 'torre-nota-2',
        theme: 'torre',
        title: 'Advertencia en tiza',
        text: '«El segundo descanso cruje como hielo fino. Los autómatas solo reaccionan si alguien golpea la puerta a la fuerza.»',
        hint: 'Forzar cerraduras en silencio evita alertar a la cámara contigua.',
    },
    {
        id: 'torre-nota-3',
        theme: 'torre',
        title: 'Pliego sellado con lacre azul',
        text: '«La cerradura del despacho contiene las notas del experimento. Quien conserve herramientas finas abrirá el arcón sin ruido.»',
        hint: 'Un personaje con ganzúas y buena destreza puede reclamar el botín raro.',
    },
    // Ruina
    {
        id: 'ruina-nota-1',
        theme: 'ruina',
        title: 'Tablilla partida del santuario',
        text: '«Al caer la guardia del altar, la losa oriental cede ante la mano fiel y devuelve al viajero bajo el cielo abierto.»',
        hint: 'El atajo del altar evita desandar las galerías llenas de trampas.',
    },
    {
        id: 'ruina-nota-2',
        theme: 'ruina',
        title: 'Crónica de un erudito herido',
        text: '«Medí las baldosas con una pértiga: dos de cada cinco tienen agujas. Quien camine con prisa sin antorcha no verá los hilos.»',
        hint: 'Llevar luz ayuda a detectar trampas antes de pisarlas.',
    },
    {
        id: 'ruina-nota-3',
        theme: 'ruina',
        title: 'Ofrenda con nota votiva',
        text: '«Guardamos la reliquia menor tras la verja lateral. La cerradura antigua cede más rápido que los muros de granito.»',
        hint: 'Prueba con ganzúas antes de echar la puerta abajo con ruido.',
    },
    // Campamento
    {
        id: 'campamento-nota-1',
        theme: 'campamento',
        title: 'Órdenes del capitán bandido',
        text: '«Vigilad el sendero norte. El cofre del botín queda en la tienda trasera; si cae la alarma, tirad la cadena de la empalizada.»',
        hint: 'La cadena de la empalizada abre una salida directa fuera del campamento.',
    },
    {
        id: 'campamento-nota-2',
        theme: 'campamento',
        title: 'Lista de deudas y raciones',
        text: '«Dos turnos se quedaron dormidos tras beber aguamiel agrio. Como se acerque alguien sin hacer ruido, ni se enteran.»',
        hint: 'Aprovecha la oscuridad y el sigilo para neutralizar a los guardias dormidos.',
    },
    {
        id: 'campamento-nota-3',
        theme: 'campamento',
        title: 'Nota clavada con una daga',
        text: '«Si vuelven los nuestros dentro de dos semanas y esto sigue vacío, retomaremos el puesto y cobraremos el doble en el camino.»',
        hint: 'Asegura el lugar como puesto avanzado o podría repoblarse con el tiempo.',
    },
];

/**
 * @param {any} value
 * @returns {string}
 */
const text = (value) => String(value ?? '').trim().toLowerCase();

/**
 * Normaliza un bioma o tipo de POI a uno de los 5 temas de ecología.
 *
 * @param {string} [biome]
 * @returns {'cripta'|'cueva'|'torre'|'ruina'|'campamento'}
 */
export function normalizeDungeonTheme(biome = '') {
    const raw = text(biome);
    if (/cueva|guarida|gruta|caverna|mina|alfa/.test(raw)) return 'cueva';
    if (/torre|atalaya|faro|spire|castillo/.test(raw)) return 'torre';
    if (/ruina|santuario|templo|altar|obelisk/.test(raw)) return 'ruina';
    if (/campamento|bandido|fuerte|empalizada|puesto/.test(raw)) return 'campamento';
    return 'cripta';
}

/**
 * Enriquece una planta de mazmorra con ritmo Skyrim, notas ambientales, cerraduras,
 * palanca/mecanismo, oportunidad de sigilo y atajo de vuelta.
 *
 * @param {Object} [input]
 * @param {Record<string, any>} [input.board]
 * @param {string} [input.seed]
 * @param {string} [input.biome]
 * @param {number} [input.cr]
 * @param {number} [input.floorIndex]
 * @returns {Record<string, any> & {ecology: DungeonEcology}}
 */
export function enrichDungeonFloor({
    board = {},
    seed = 'mazmorra',
    biome = 'cripta',
    cr = 2,
    floorIndex = 0,
} = {}) {
    const safeCr = Math.max(1, Math.floor(Number(cr) || 2));
    const safeFloor = Math.max(0, Math.floor(Number(floorIndex) || 0));
    const theme = normalizeDungeonTheme(biome || String(board?.biome || ''));
    const rng = createSeededRandom(`${String(seed || 'mazmorra')}:eco:${safeFloor}`);

    const pool = DUNGEON_LORE_NOTES.filter(n => n.theme === theme);
    const noteCount = pool.length >= 2 && rng() < 0.55 ? 2 : 1;
    const shuffledNotes = [...pool].sort(() => rng() - 0.5);
    /** @type {DungeonLoreNote[]} */
    const loreNotes = shuffledNotes.slice(0, noteCount).map((tpl, idx) => ({
        ...tpl,
        roomIndex: idx + 1,
        read: false,
    }));

    const baseDc = Math.min(20, LOCK_DC.pick + Math.floor(safeCr / 3));
    const lootTier = safeCr >= 6 ? 'raro' : 'comun';
    /** @type {DungeonLock[]} */
    const locks = [
        {
            id: `lock-${safeFloor}-cofre`,
            label: safeCr >= 6 ? 'Cofre reforzado con runas' : 'Cofre cerrado con candado',
            kind: 'cofre',
            dc: baseDc,
            lootTier,
            picked: false,
        },
    ];
    if (rng() < 0.65) {
        locks.push({
            id: `lock-${safeFloor}-puerta`,
            label: 'Puerta lateral atrancada con cerrojo',
            kind: 'puerta',
            dc: Math.max(10, baseDc - 1),
            lootTier: 'comun',
            picked: false,
        });
    }

    /** @type {DungeonEcology} */
    const ecology = {
        theme,
        floorIndex: safeFloor,
        pacing: [...SKYRIM_PACING],
        loreNotes,
        locks,
        mechanism: {
            id: `mec-${safeFloor}`,
            kind: 'palanca',
            label: 'Palanca antigua tras el muro',
            activated: false,
            unlocks: 'atajo',
        },
        stealthOpportunity: {
            sleepingGuards: safeCr >= 3 ? 2 : 1,
            hearCells: HEAR_CELLS,
            torchTradeoff: 'Con antorcha ves trampas pero pierdes sigilo; a oscuras puedes sorprender a los guardias dormidos.',
        },
        shortcutExit: {
            unlocked: false,
            label: 'Atajo sellado de vuelta a la entrada',
        },
    };

    return {
        ...(board && typeof board === 'object' ? board : {}),
        ecology,
    };
}

/**
 * Lee una nota ambiental del tablero sin mutar el estado original.
 *
 * @param {any} board
 * @param {string} [noteId] Si se omite, lee la primera nota pendiente.
 * @returns {{ok: boolean, board: any, note: DungeonLoreNote|null, line: string}}
 */
export function readDungeonNote(board, noteId = '') {
    /** @type {DungeonEcology|undefined} */
    const eco = board?.ecology;
    const notes = Array.isArray(eco?.loreNotes) ? eco.loreNotes : [];
    const target = noteId
        ? notes.find(n => n.id === noteId)
        : (notes.find(n => !n.read) ?? notes[0]);
    if (!eco || !target) {
        return { ok: false, board, note: null, line: 'No hay notas legibles en esta estancia.' };
    }
    const updatedNote = { ...target, read: true };
    const nextNotes = notes.map(n => (n.id === target.id ? updatedNote : n));
    const nextBoard = { ...board, ecology: { ...eco, loreNotes: nextNotes } };
    const line = `«${updatedNote.title}» — ${updatedNote.text} (${updatedNote.hint})`;
    return { ok: true, board: nextBoard, note: updatedNote, line };
}

/**
 * Intenta forzar una cerradura física de la ecología de mazmorra.
 *
 * @param {any} board
 * @param {string} [lockId] Si se omite, selecciona la primera cerradura sin abrir.
 * @param {{rollTotal?: number, hasTools?: boolean}} [options]
 * @returns {{ok: boolean, success: boolean, brokenTools: boolean, board: any, lock: DungeonLock|null, line: string}}
 */
export function pickDungeonLock(board, lockId = '', { rollTotal = 0, hasTools = true } = {}) {
    /** @type {DungeonEcology|undefined} */
    const eco = board?.ecology;
    const locks = Array.isArray(eco?.locks) ? eco.locks : [];
    const target = lockId
        ? locks.find(l => l.id === lockId)
        : (locks.find(l => !l.picked) ?? locks[0]);
    if (!eco || !target) {
        return { ok: false, success: false, brokenTools: false, board, lock: null, line: 'No hay ninguna cerradura que forzar aquí.' };
    }
    if (target.picked) {
        return { ok: true, success: true, brokenTools: false, board, lock: target, line: `${target.label} ya está abierto.` };
    }
    if (!hasTools) {
        return { ok: false, success: false, brokenTools: false, board, lock: target, line: `Necesitas ganzúas o herramientas de ladrón para forzar ${target.label.toLowerCase()}.` };
    }
    const total = Math.trunc(Number(rollTotal) || 0);
    const success = total >= target.dc;
    const brokenTools = !success && (target.dc - total) >= BREAK_MARGIN;
    if (!success) {
        const line = brokenTools
            ? `La cerradura se resiste (${total} vs CD ${target.dc}) y las ganzúas se rompen con un chasquido metálico.`
            : `No logras abrir ${target.label.toLowerCase()} (${total} vs CD ${target.dc}). El ruido resuena en la estancia.`;
        return { ok: true, success: false, brokenTools, board, lock: target, line };
    }
    const updatedLock = { ...target, picked: true };
    const nextLocks = locks.map(l => (l.id === target.id ? updatedLock : l));
    const nextBoard = { ...board, ecology: { ...eco, locks: nextLocks } };
    const line = `¡Cerradura abierta! (${total} vs CD ${target.dc}) ${updatedLock.label} cede con un clic limpio (botín ${updatedLock.lootTier}).`;
    return { ok: true, success: true, brokenTools: false, board: nextBoard, lock: updatedLock, line };
}

/**
 * Activa el mecanismo/palanca del piso y desbloquea el atajo de vuelta a la entrada.
 *
 * @param {any} board
 * @returns {{ok: boolean, board: any, line: string}}
 */
export function activateDungeonMechanism(board) {
    /** @type {DungeonEcology|undefined} */
    const eco = board?.ecology;
    if (!eco?.mechanism) {
        return { ok: false, board, line: 'No hay ningún mecanismo que accionar aquí.' };
    }
    const nextBoard = {
        ...board,
        ecology: {
            ...eco,
            mechanism: { ...eco.mechanism, activated: true },
            shortcutExit: { ...eco.shortcutExit, unlocked: true },
        },
    };
    return {
        ok: true,
        board: nextBoard,
        line: `Accionas «${eco.mechanism.label}»: un contrapeso cede y se abre el atajo directo hacia la entrada.`,
    };
}

/**
 * Desbloquea directamente el atajo de salida (por ejemplo, al derrotar al jefe de la planta).
 *
 * @param {any} board
 * @returns {{ok: boolean, board: any, line: string}}
 */
export function unlockDungeonShortcut(board) {
    /** @type {DungeonEcology|undefined} */
    const eco = board?.ecology;
    if (!eco?.shortcutExit) {
        return { ok: false, board, line: 'Esta estancia no tiene un atajo oculto.' };
    }
    if (eco.shortcutExit.unlocked) {
        return { ok: true, board, line: 'El atajo hacia la entrada ya está abierto.' };
    }
    const nextBoard = {
        ...board,
        ecology: {
            ...eco,
            shortcutExit: { ...eco.shortcutExit, unlocked: true },
        },
    };
    return {
        ok: true,
        board: nextBoard,
        line: 'Se desbloquea el atajo oculto de vuelta a la entrada de la mazmorra.',
    };
}

/**
 * Evalúa si un POI despejado permanece «Limpio ✓», protegido como puesto o se repuebla
 * orgánicamente tras `repopulateDays` días sin vigilancia.
 *
 * @param {Object} input
 * @param {any} input.poi
 * @param {number} input.currentDay
 * @param {number} [input.repopulateDays]
 * @param {() => number} [input.random]
 * @returns {{status: 'active'|'cleared'|'repopulated'|'secured', poi: any, repopulated: boolean, occupier: string, line: string}}
 */
export function evaluatePoiClearState({
    poi,
    currentDay,
    repopulateDays = REPOPULATE_DAYS,
    random = Math.random,
}) {
    if (!poi?.cleared) {
        return { status: 'active', poi, repopulated: false, occupier: '', line: '' };
    }
    if (poi.securedAsOutpost) {
        return { status: 'secured', poi, repopulated: false, occupier: '', line: '' };
    }
    const dayNow = Math.max(0, Math.floor(Number(currentDay) || 0));
    const clearedDay = Math.max(0, Math.floor(Number(poi.clearedDay) || 0));
    const span = Math.max(1, Math.floor(Number(repopulateDays) || REPOPULATE_DAYS));
    if (poi.clearedDay !== undefined && (dayNow - clearedDay) >= span) {
        const idx = Math.floor(Math.max(0, Math.min(0.9999, random())) * REPOPULATE_OCCUPIERS.length);
        const occupier = REPOPULATE_OCCUPIERS[idx];
        const nextPoi = {
            ...poi,
            cleared: false,
            repopulatedBy: occupier,
            repopulatedDay: dayNow,
        };
        return {
            status: 'repopulated',
            poi: nextPoi,
            repopulated: true,
            occupier,
            line: `«${poi.name}» volvió a ser ocupado por ${occupier} tras ${span} días sin vigilancia.`,
        };
    }
    return {
        status: 'cleared',
        poi,
        repopulated: false,
        occupier: '',
        line: `«${poi.name}» sigue despejado (Limpio ✓).`,
    };
}

/**
 * Mapea un bioma o tipo de POI del Overworld / Endgame a un bioma pixel-art y forma de tablero.
 *
 * @param {string} [biome]
 * @returns {{boardBiome: string, shape: 'rooms'|'cave'|'camp'|'temple', namePrefix: string}}
 */
function resolveArenaBiome(biome = '') {
    const raw = text(biome);
    if (/cueva|guarida|gruta|caverna|mina|alfa|monta/.test(raw)) {
        return { boardBiome: 'cueva', shape: 'cave', namePrefix: 'Cueva' };
    }
    if (/cripta|ruina|torre|abismo|osario|tumba|catacumb/.test(raw)) {
        return { boardBiome: 'cripta', shape: 'rooms', namePrefix: 'Cripta' };
    }
    if (/nieve|glaciar|ventisc|hielo|escarch/.test(raw)) {
        return { boardBiome: 'nieve', shape: 'camp', namePrefix: 'Paso helado' };
    }
    if (/pantano|cienag|ciénag|marism|charc|lodaz/.test(raw)) {
        return { boardBiome: 'pantano', shape: 'cave', namePrefix: 'Pantano' };
    }
    if (/costa|playa|desiert|duna|arenal|cala/.test(raw)) {
        return { boardBiome: 'playa', shape: 'camp', namePrefix: 'Playa' };
    }
    return { boardBiome: 'exterior', shape: 'camp', namePrefix: 'Camino del bosque' };
}

/**
 * Construye una arena táctica real efímera (14×10, 16×11 o 18×12) usando los 7 arquetipos
 * por bioma de `arena-templates.js` (Oleada C1) para combates fuera de un tablero escrito.
 *
 * @param {Object} [input]
 * @param {string} [input.name]
 * @param {string} [input.biome]
 * @param {string} [input.seed]
 * @param {number} [input.partySize]
 * @param {number} [input.enemyCount]
 * @param {string[]} [input.enemyRoles]
 * @param {number} [input.cr]
 * @param {boolean} [input.boss]
 * @param {''|'skirmish'|'standard'|'boss'} [input.size]
 */
export function buildDynamicBattleBoard({
    name = 'Encuentro',
    biome = 'exterior',
    seed = 'encuentro',
    partySize = 1,
    enemyCount = 2,
    enemyRoles = [],
    cr = 2,
    boss = false,
    size = '',
} = {}) {
    const { boardBiome, namePrefix } = resolveArenaBiome(biome);
    const cleanName = String(name || 'Encuentro').trim() || 'Encuentro';
    const hasBiomeWord = /cueva|cripta|nieve|pantano|playa|bosque|camino|muelle|calle|taberna|ruina|torre|campamento/i.test(cleanName);
    const boardName = hasBiomeWord ? cleanName : `${namePrefix} · ${cleanName}`;
    const safeParty = Math.max(1, Math.floor(Number(partySize) || 1));
    const safeEnemies = Math.max(1, Math.floor(Number(enemyCount) || 1));

    const arena = buildTacticalArena({
        biome: String(biome || boardBiome || 'exterior'),
        seed: `${String(seed || 'encuentro')}:arena`,
        size,
        partySize: safeParty,
        enemyCount: safeEnemies,
        enemyRoles,
        cr,
        boss,
    });

    const ecology = enrichDungeonFloor({
        board: { name: boardName, biome: boardBiome },
        seed,
        biome,
        cr,
    }).ecology;

    return {
        name: boardName,
        dynamic: true,
        biome: boardBiome,
        archetype: arena.archetype,
        sizeKey: arena.sizeKey,
        gridWidth: arena.gridWidth,
        gridHeight: arena.gridHeight,
        terrain: arena.terrain,
        fogEnabled: false,
        partyStart: arena.partyStart,
        enemySpawns: arena.enemySpawns,
        initialSurfaces: arena.initialSurfaces,
        ecology,
    };
}

/**
 * Oleada C2 — Genera una mazmorra procedural coherente de 1 a 3 plantas con bucles,
 * salas tipificadas, ecología materializada sobre el grid (cofres, palancas, columnas,
 * trampas y escaleras/atajo) y dificultad progresiva.
 *
 * @param {Object} [input]
 * @param {string} [input.seed]
 * @param {string} [input.biome]
 * @param {number} [input.floors]
 * @param {number} [input.cr]
 * @param {number} [input.partySize]
 * @param {string[]} [input.bestiary]
 */
export function generateMultiFloorDungeon({
    seed = 'mazmorra',
    biome = 'cripta',
    floors = 2,
    cr = 2,
    partySize = 2,
    bestiary = [],
} = {}) {
    const theme = normalizeDungeonTheme(biome);
    const totalFloors = Math.max(1, Math.min(3, Math.floor(Number(floors) || 2)));
    const baseCr = Math.max(1, Math.floor(Number(cr) || 2));
    const safeParty = Math.max(1, Math.floor(Number(partySize) || 2));
    const boardBiome = theme === 'cueva' ? 'cueva' : theme === 'campamento' ? 'exterior' : 'cripta';

    /** @type {Array<Record<string, any>>} */
    const generatedFloors = [];
    for (let floorIndex = 0; floorIndex < totalFloors; floorIndex++) {
        const floorCr = baseCr + floorIndex;
        const floorSeed = `${String(seed || 'mazmorra')}:p${floorIndex}`;
        const rng = createSeededRandom(floorSeed);
        const ecoSeed = enrichDungeonFloor({
            board: { biome: boardBiome },
            seed: floorSeed,
            biome: theme,
            cr: floorCr,
            floorIndex,
        }).ecology;
        const gen = generateBoard({
            size: floorIndex === totalFloors - 1 ? 'medium' : 'small',
            shape: 'rooms',
            random: rng,
            partySize: safeParty,
            bestiary,
            withEcology: true,
            ecology: ecoSeed,
            floorIndex,
            totalFloors,
        });
        const terrain = terrainFromAsciiMap(gen.map);
        const passable = [];
        for (let y = 1; y < gen.gridHeight - 1; y++) {
            for (let x = 1; x < gen.gridWidth - 1; x++) {
                if (isPassable(terrain, x, y, gen.gridWidth, gen.gridHeight)) passable.push({ x, y });
            }
        }
        const partyStart = (Array.isArray(gen.partyStart) && gen.partyStart.length > 0)
            ? gen.partyStart.filter(c => isPassable(terrain, c.x, c.y, gen.gridWidth, gen.gridHeight))
            : passable.slice(0, safeParty);
        generatedFloors.push({
            floorIndex,
            name: `Planta ${floorIndex + 1} · ${theme}`,
            biome: boardBiome,
            gridWidth: gen.gridWidth,
            gridHeight: gen.gridHeight,
            map: gen.map,
            terrain,
            rooms: gen.rooms,
            roomRoles: /** @type {any} */ (gen).roomRoles ?? [],
            doors: gen.doors,
            partyStart: partyStart.length > 0 ? partyStart : (passable.slice(0, 1)),
            enemies: gen.enemies,
            hazards: /** @type {any} */ (gen).hazards ?? [],
            stairs: /** @type {any} */ (gen).stairs ?? null,
            shortcut: /** @type {any} */ (gen).shortcut ?? null,
            ecology: ecoSeed,
            cr: floorCr,
        });
    }

    return {
        seed: String(seed || 'mazmorra'),
        theme,
        totalFloors,
        floors: generatedFloors,
    };
}
