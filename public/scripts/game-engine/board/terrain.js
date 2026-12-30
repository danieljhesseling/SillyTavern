/**
 * Board terrain: walls, cover, difficult ground and doors.
 *
 * This is the foundation the rest of the tactical engine stands on. Line of sight, fog of
 * war and pathfinding all ask this module what a cell is. Before it existed the board was
 * an open plain, which is why A* would have been pointless: with nothing to walk around,
 * the shortest path is always the straight Chebyshev line.
 *
 * Storage is sparse. A 50x50 board is 2500 cells and nearly all of them are plain floor,
 * so only the exceptions are written down. The whole structure lives on the board metadata
 * inside the world info file, so it has to stay small and JSON-friendly.
 *
 * Pure module: no DOM, no imports, no shared state.
 *
 * See wiki/ROADMAP.md, Fase A (A1).
 */

/**
 * @typedef {Object} TerrainDefinition
 * @property {string} label
 * @property {boolean} blocksMovement
 * @property {boolean} blocksSight
 * @property {number} movementCost  Multiplier applied per cell entered; Infinity if impassable.
 * @property {number} coverBonus    AC bonus granted to a target standing behind it.
 * @property {boolean} [stateful]   Whether individual cells carry extra state (doors).
 * @property {boolean} [lethal]     Whoever ends up in it is out of the fight (a chasm).
 */

/**
 * The terrain catalogue.
 *
 * Deliberately a plain data table rather than a switch: Fase C lifts definitions like this
 * one out of the code and into editable rule packs. Keeping the shape data-like now means
 * that move is a relocation, not a rewrite.
 *
 * @type {Record<string, TerrainDefinition>}
 */
export const TERRAIN_TYPES = {
    floor: {
        label: 'Floor',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 1,
        coverBonus: 0,
    },
    wall: {
        label: 'Wall',
        blocksMovement: true,
        blocksSight: true,
        movementCost: Infinity,
        coverBonus: 0,
    },
    difficult: {
        label: 'Difficult terrain',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 2,
        coverBonus: 0,
    },
    cover_half: {
        label: 'Half cover',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 2,
        coverBonus: 2,
    },
    cover_three_quarters: {
        label: 'Three-quarters cover',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 5,
    },
    /**
     * Doors are the one stateful type: closed they are a wall, open they are floor.
     * Per-cell state lives on the cell itself, not here.
     */
    door: {
        label: 'Door',
        blocksMovement: true,
        blocksSight: true,
        movementCost: Infinity,
        coverBonus: 0,
        stateful: true,
    },
    /**
     * Un precipicio: no se anda por el, pero se ve a traves, y a quien empujan dentro se
     * cae. Es lo que hace que empujar sea una forma de ganar un combate y no solo de
     * ganar una casilla.
     */
    chasm: {
        label: 'Chasm',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 0,
        lethal: true,
    },
    /** Idea 75: una escalera al nivel siguiente del mismo sitio. Se pisa como el suelo. */
    stairs: {
        label: 'Stairs',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 1,
        coverBonus: 0,
    },
    /**
     * R3 del roadmap de profundidad (DR7: el terreno vive en el código). Agua poco honda:
     * cuesta el doble cruzarla, y quien está dentro está mojado, que el frío aprovecha.
     */
    water: {
        label: 'Shallow water',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 2,
        coverBonus: 0,
    },
    /**
     * Tanda 10: agua honda (el mar del muelle, un río profundo). No se cruza andando: se ve a
     * través, pero el camino la rodea como a un muro. La poco honda (`water`) sigue siendo
     * terreno difícil.
     */
    deep_water: {
        label: 'Deep water',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 0,
    },
    /**
     * Hielo: el trueno lo quiebra bajo los pies y el fuego lo funde. E1.3: resbala, como el
     * hielo de la Guía del máster de 5e: es terreno difícil, y quien lo pisa en su turno hace una
     * prueba de Acrobacias CD 10 o cae derribado (`falls.js`).
     */
    ice: {
        label: 'Ice',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 2,
        coverBonus: 0,
    },
    /** E1.3: barro. Terreno difícil: cada casilla cuesta el doble. No arde. */
    mud: {
        label: 'Mud',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 2,
        coverBonus: 0,
    },
    /** Maleza: cuesta el doble, y arde, dentro y fuera. */
    brush: {
        label: 'Brush',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 2,
        coverBonus: 0,
    },
    /** R6: un barril. Cubre como unas cajas y, si le llega el fuego, revienta. */
    barrel: {
        label: 'Barrel',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 2,
        coverBonus: 2,
    },
    /** R6: un cofre. No se pisa; estando al lado, se abre pulsándolo. */
    chest: {
        label: 'Chest',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 2,
    },
    /**
     * B1 de wiki/LO_QUE_FALTA.md: en alto (una torre, unos escalones, la empalizada). Subir
     * cuesta el doble; desde arriba se ataca con ventaja (`heights.js`).
     */
    high: {
        label: 'High ground',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 2,
        coverBonus: 0,
    },
    /** B2: una salida (la ventana, la trampilla). Quien la pisa puede irse de la pelea (`exits.js`). */
    exit: {
        label: 'Exit',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 1,
        coverBonus: 0,
    },
    /** T1: una palanca en la pared. No se pisa; estando al lado, abre las puertas con llave (`interactables.js`). */
    lever: {
        label: 'Lever',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 0,
    },
    /**
     * B3: una barricada. Corta el paso pero no la vista, cubre a quien está detrás (cuenta en
     * la línea de tiro) y a golpes se rompe. Su vida vive en la casilla (`hp`).
     */
    barricade: {
        label: 'Barricade',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 5,
    },
    /**
     * E1.4: una columna, un puntal o una estantería que se puede tirar. Corta el paso y cubre
     * como la cobertura de tres cuartos; estando al lado, se empuja y cae sobre las dos casillas
     * de detrás (`mechanisms.js`).
     */
    topple: {
        label: 'Column',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 5,
    },
    /** E1.5: una estatua con las manos abiertas. Se le pone una gema estando al lado. */
    statue: {
        label: 'Statue',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 2,
    },
    /** E1.5: una gema en un pedestal. Estando al lado, se coge. */
    gem: {
        label: 'Gem',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 0,
    },
    /** E1.5: una baldosa con una runa y su número. Se pisan en orden. */
    rune: {
        label: 'Rune',
        blocksMovement: false,
        blocksSight: false,
        movementCost: 1,
        coverBonus: 0,
    },
    /** E1.5: una de dos palancas que hay que bajar a la vez. */
    lever_pair: {
        label: 'Paired lever',
        blocksMovement: true,
        blocksSight: false,
        movementCost: Infinity,
        coverBonus: 0,
    },
};

/**
 * E1.5: lo que guardan las casillas de los mecanismos: el número de la runa, si está encendida
 * (`on`; en la estatua, que ya tiene su gema; en la palanca emparejada, que el mecanismo ya
 * se abrió) y la ronda en que se bajó una palanca emparejada.
 *
 * @param {string} type
 * @param {any} source
 * @returns {{order?: number, on?: boolean, round?: number}}
 */
function mechanismState(type, source) {
    /** @type {{order?: number, on?: boolean, round?: number}} */
    const out = {};
    if (!source || typeof source !== 'object') return out;
    if (type === 'rune' && Number(source.order) > 0) out.order = Math.trunc(Number(source.order));
    if ((type === 'rune' || type === 'statue' || type === 'lever_pair') && source.on) out.on = true;
    if (type === 'lever_pair' && Number(source.round) > 0) out.round = Math.trunc(Number(source.round));
    return out;
}

/** B3: la vida de una barricada entera. */
export const BARRICADE_HP = 15;

/** The type assumed for any cell not present in the sparse map. */
export const DEFAULT_TERRAIN = 'floor';

/** Bumped when the stored shape changes, so migrations have something to branch on. */
export const TERRAIN_SCHEMA_VERSION = 1;

/**
 * @typedef {Object} TerrainCell
 * @property {string} type
 * @property {boolean} [open]  Doors only.
 * @property {boolean} [locked] Doors only: cerrada con llave (idea 77).
 * @property {boolean} [broken] Doors only: rota (idea 23). Se queda abierta para siempre.
 * @property {number} [hp] Barricades only: lo que le queda (B3).
 * @property {number} [order] Runas (E1.5): su número, de 1 a 5.
 * @property {boolean} [on] Runas, estatuas y palancas emparejadas (E1.5): encendida, con su gema, abierta.
 * @property {number} [round] Palancas emparejadas (E1.5): la ronda en que se bajó.
 */

/**
 * @typedef {Object} BoardTerrain
 * @property {number} version
 * @property {Record<string, TerrainCell>} cells  Keyed by "x,y".
 * @property {Record<string, number>} [elevation] Solo en el tablero abierto (`withOverlay`): las cotas (J12.10).
 * @property {Set<string>} [slowCells] Solo en el tablero abierto: casillas que cuestan el doble por una zona (J19.6).
 * @property {Set<string>} [blindCells] Solo en el tablero abierto: casillas que no dejan ver por una zona (J19.6).
 * @property {Set<string>} [hotCells] Solo en el tablero abierto: el fuego a la vista, que el camino rodea si puede (tanda 8, `pathfinding.js`).
 */

/**
 * Lo que va encima del terreno mientras se juega, sin guardarse: las cotas del tablero (J12.10)
 * y las zonas de conjuro que cuestan el doble o no dejan ver (J19.6). Se cuelga del terreno del
 * tablero abierto como propiedades **no enumerables**: quien busca camino, mira o cuenta el
 * precio de una casilla lo ve; quien guarda el terreno (`JSON.stringify`, `normalizeTerrain`,
 * `setCell`) no, así que una telaraña no acaba escrita en el mapa.
 *
 * @param {BoardTerrain} terrain
 * @param {{elevation?: Record<string, number>|null, slowCells?: Iterable<string>|null, blindCells?: Iterable<string>|null, hotCells?: Iterable<string>|null}} overlay
 * @returns {BoardTerrain} El mismo objeto.
 */
export function withOverlay(terrain, { elevation = null, slowCells = null, blindCells = null, hotCells = null } = {}) {
    if (!terrain || typeof terrain !== 'object') return terrain;
    const hide = (/** @type {string} */ name, /** @type {any} */ value) => Object.defineProperty(terrain, name, {
        value, enumerable: false, configurable: true, writable: true,
    });
    if (elevation && Object.keys(elevation).length > 0) hide('elevation', elevation);
    const slow = new Set(slowCells ?? []);
    if (slow.size > 0) hide('slowCells', slow);
    const blind = new Set(blindCells ?? []);
    if (blind.size > 0) hide('blindCells', blind);
    const hot = new Set(hotCells ?? []);
    if (hot.size > 0) hide('hotCells', hot);
    return terrain;
}

/**
 * Builds the sparse-map key for a cell.
 * @param {number} x
 * @param {number} y
 * @returns {string}
 */
export function cellKey(x, y) {
    return `${Math.trunc(Number(x) || 0)},${Math.trunc(Number(y) || 0)}`;
}

/**
 * Parses a sparse-map key back into coordinates.
 * @param {string} key
 * @returns {{ x: number, y: number } | null}
 */
export function parseCellKey(key) {
    const match = /^(-?\d+),(-?\d+)$/.exec(String(key));
    if (!match) return null;
    return { x: Number(match[1]), y: Number(match[2]) };
}

/**
 * @returns {BoardTerrain}
 */
export function createEmptyTerrain() {
    return { version: TERRAIN_SCHEMA_VERSION, cells: {} };
}

/**
 * Repairs terrain read from disk. World info files are hand-edited and AI-generated, so
 * anything can turn up here; unknown types and malformed keys are dropped rather than
 * allowed to blow up mid-combat.
 * @param {any} raw
 * @returns {BoardTerrain}
 */
export function normalizeTerrain(raw) {
    if (!raw || typeof raw !== 'object') return createEmptyTerrain();

    const sourceCells = raw.cells && typeof raw.cells === 'object' ? raw.cells : {};
    /** @type {Record<string, TerrainCell>} */
    const cells = {};

    for (const [key, value] of Object.entries(sourceCells)) {
        if (!parseCellKey(key)) continue;

        const type = String(value && typeof value === 'object' ? value.type : value || '');
        if (!Object.prototype.hasOwnProperty.call(TERRAIN_TYPES, type)) continue;
        // Storing the default explicitly would just bloat the file.
        if (type === DEFAULT_TERRAIN) continue;

        /** @type {TerrainCell} */
        const cell = { type };
        if (TERRAIN_TYPES[type].stateful) {
            cell.open = Boolean(value && typeof value === 'object' && value.open);
            // Una puerta abierta no puede estar cerrada con llave.
            if (!cell.open && value && typeof value === 'object' && value.locked) cell.locked = true;
            // Y una rota solo puede estar abierta (idea 23).
            if (cell.open && value && typeof value === 'object' && value.broken) cell.broken = true;
        }
        // B3: lo que le queda a una barricada golpeada.
        if (type === 'barricade' && value && typeof value === 'object' && Number(value.hp) > 0) cell.hp = Math.trunc(Number(value.hp));
        // E1.5: la runa con su número, la estatua con su gema, la palanca bajada.
        Object.assign(cell, mechanismState(type, value));
        cells[key] = cell;
    }

    return { version: TERRAIN_SCHEMA_VERSION, cells };
}

/**
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @returns {TerrainCell}
 */
export function getCell(terrain, x, y) {
    const cell = terrain?.cells?.[cellKey(x, y)];
    if (!cell || !Object.prototype.hasOwnProperty.call(TERRAIN_TYPES, cell.type)) {
        return { type: DEFAULT_TERRAIN };
    }
    return cell;
}

/**
 * Resolves a cell to its effective definition, applying per-cell state.
 * An open door behaves as floor; a closed one as a wall.
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @returns {TerrainDefinition}
 */
export function getCellDefinition(terrain, x, y) {
    const cell = getCell(terrain, x, y);
    const definition = TERRAIN_TYPES[cell.type];
    if (cell.type === 'door' && cell.open) {
        return TERRAIN_TYPES[DEFAULT_TERRAIN];
    }
    return definition;
}

/**
 * Writes a cell. Setting a cell back to the default removes it, keeping the map sparse.
 * Returns a new object: callers should not rely on mutation.
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @param {string} type
 * @param {{ open?: boolean, locked?: boolean, broken?: boolean, hp?: number, order?: number, on?: boolean, round?: number }} [options]
 * @returns {BoardTerrain}
 */
export function setCell(terrain, x, y, type, options = {}) {
    const base = normalizeTerrain(terrain);
    const key = cellKey(x, y);

    if (!Object.prototype.hasOwnProperty.call(TERRAIN_TYPES, type) || type === DEFAULT_TERRAIN) {
        const cells = { ...base.cells };
        delete cells[key];
        return { version: TERRAIN_SCHEMA_VERSION, cells };
    }

    /** @type {TerrainCell} */
    const cell = { type };
    if (TERRAIN_TYPES[type].stateful) {
        cell.open = Boolean(options.open);
        if (!cell.open && options.locked) cell.locked = true;
        if (cell.open && options.broken) cell.broken = true;
    }
    // B3: la vida de una barricada, si se dice.
    if (type === 'barricade' && Number(options.hp) > 0) cell.hp = Math.trunc(Number(options.hp));
    // E1.5: el estado de los mecanismos.
    Object.assign(cell, mechanismState(type, options));
    return { version: TERRAIN_SCHEMA_VERSION, cells: { ...base.cells, [key]: cell } };
}

/**
 * Opens or closes a door. Any other terrain is left untouched.
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @param {boolean} open
 * @returns {BoardTerrain}
 */
export function setDoorOpen(terrain, x, y, open) {
    const cell = getCell(terrain, x, y);
    // Una puerta rota ya no se cierra (idea 23).
    if (cell.type !== 'door' || cell.broken) return normalizeTerrain(terrain);
    return setCell(terrain, x, y, 'door', { open: Boolean(open) });
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} gridWidth
 * @param {number} gridHeight
 * @returns {boolean}
 */
export function isInsideGrid(x, y, gridWidth, gridHeight) {
    return Number.isFinite(x) && Number.isFinite(y)
        && x >= 0 && y >= 0
        && x < gridWidth && y < gridHeight;
}

/**
 * Whether a creature may stand on this cell. Cells outside the board never can.
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @param {number} gridWidth
 * @param {number} gridHeight
 * @returns {boolean}
 */
export function isPassable(terrain, x, y, gridWidth, gridHeight) {
    if (!isInsideGrid(x, y, gridWidth, gridHeight)) return false;
    return !getCellDefinition(terrain, x, y).blocksMovement;
}

/**
 * Whether this cell stops a line of sight passing through it.
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function blocksSight(terrain, x, y) {
    // J19.6: la niebla o la oscuridad de un conjuro, encima (`withOverlay`).
    if (terrain?.blindCells?.has(cellKey(x, y))) return true;
    return getCellDefinition(terrain, x, y).blocksSight;
}

/**
 * Movement cost of entering this cell, in cells. Infinity when impassable.
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function getMovementCost(terrain, x, y) {
    const cost = getCellDefinition(terrain, x, y).movementCost;
    // J19.6: una telaraña o unas raíces encima cuestan como el terreno difícil. No se suman:
    // lo difícil ya lo era.
    if (Number.isFinite(cost) && terrain?.slowCells?.has(cellKey(x, y))) return Math.max(cost, 2);
    return cost;
}

/**
 * AC bonus granted to a creature standing on this cell.
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function getCoverBonus(terrain, x, y) {
    return getCellDefinition(terrain, x, y).coverBonus;
}

/**
 * Characters accepted by terrainFromAsciiMap, so a layout can be read in the source.
 * Anything not listed is plain floor.
 */
export const ASCII_TERRAIN = {
    '#': { type: 'wall' },
    'D': { type: 'door', open: false },
    // Idea 77: cerrada con llave. Se abre con una llave, con ganzúas (E2.2) o a golpes.
    'L': { type: 'door', open: false, locked: true },
    'o': { type: 'door', open: true },
    '~': { type: 'difficult' },
    'c': { type: 'cover_half' },
    'C': { type: 'cover_three_quarters' },
    'v': { type: 'chasm' },
    // Idea 75: la escalera al nivel siguiente.
    '>': { type: 'stairs' },
    // R3: el agua, el hielo y la maleza.
    'w': { type: 'water' },
    // Tanda 10: el agua honda, que no se cruza andando.
    'W': { type: 'deep_water' },
    'i': { type: 'ice' },
    'b': { type: 'brush' },
    // E1.3: el barro.
    'm': { type: 'mud' },
    // R6: los barriles y los cofres.
    'T': { type: 'barrel' },
    'k': { type: 'chest' },
    // B1 y B2: lo alto y las salidas.
    '^': { type: 'high' },
    'x': { type: 'exit' },
    // T1 y B3: la palanca y la barricada.
    'P': { type: 'lever' },
    '=': { type: 'barricade' },
    // E1.4: la columna o la estantería que se puede tirar.
    'H': { type: 'topple' },
    // E1.5: la estatua, la gema, las runas en orden y las palancas que se bajan a la vez.
    'S': { type: 'statue' },
    'g': { type: 'gem' },
    '1': { type: 'rune', order: 1 },
    '2': { type: 'rune', order: 2 },
    '3': { type: 'rune', order: 3 },
    '4': { type: 'rune', order: 4 },
    '5': { type: 'rune', order: 5 },
    'p': { type: 'lever_pair' },
};

/**
 * Builds terrain from an ASCII map.
 *
 * A layout you can see in the source is a layout you can check against the screen, which
 * is why the starter templates and the sandbox are both written this way.
 *
 * @param {string[]} rows
 * @returns {BoardTerrain}
 */
export function terrainFromAsciiMap(rows) {
    let terrain = createEmptyTerrain();
    if (!Array.isArray(rows)) return terrain;

    rows.forEach((row, y) => {
        [...String(row ?? '')].forEach((char, x) => {
            const cell = ASCII_TERRAIN[char];
            if (cell) {
                terrain = setCell(terrain, x, y, cell.type, { open: /** @type {any} */ (cell).open, locked: /** @type {any} */ (cell).locked, order: /** @type {any} */ (cell).order });
            }
        });
    });

    return terrain;
}

/**
 * Lists the terrain types available to an editor, as [value, label] pairs.
 * @returns {Array<[string, string]>}
 */
export function getTerrainOptions() {
    return Object.entries(TERRAIN_TYPES).map(([value, definition]) => [value, definition.label]);
}

/** Cómo se dice cada terreno a quien juega (idea 164). */
const CELL_WORDS = {
    floor: 'Suelo',
    wall: 'Pared: no se pasa ni se ve a través',
    difficult: 'Terreno difícil: cada casilla cuesta el doble',
    cover_half: 'Media cobertura: +2 a la CA de quien está detrás',
    cover_three_quarters: 'Tres cuartos de cobertura: +5 a la CA',
    chasm: 'Precipicio: no se pasa, y a quien empujan dentro, cae',
    stairs: 'Escalera: baja al nivel siguiente',
    water: 'Agua poco honda: cada casilla cuesta el doble, y quien está dentro se moja (el frío la hiela)',
    deep_water: 'Agua honda: no se cruza andando',
    ice: 'Hielo: cada casilla cuesta el doble, y quien lo pisa en combate puede resbalar y caer (Acrobacias CD 10)',
    mud: 'Barro: cada casilla cuesta el doble',
    brush: 'Maleza: cada casilla cuesta el doble, y arde',
    barrel: 'Barril: cubre, y si le llega el fuego, revienta',
    chest: 'Cofre: estando al lado, se abre pulsándolo',
    high: 'En alto: subir cuesta el doble, y desde aquí se ataca con ventaja',
    exit: 'Salida: quien la pisa puede irse de la pelea',
    lever: 'Palanca: estando al lado, se tira de ella y se abren las puertas con llave',
    topple: 'Columna o estantería: cubre, y estando al lado se puede tirar sobre las dos casillas de detrás',
    gem: 'Una gema en un pedestal: estando al lado, se coge',
    lever_pair: 'Palanca doble: hay que bajarla a la vez que la otra; con las dos, se abren las puertas con llave',
};

/**
 * Lo que es una casilla, dicho para quien juega (idea 164).
 *
 * @param {BoardTerrain|null} terrain
 * @param {number} x
 * @param {number} y
 * @returns {string} `Casilla (3, 5) · Terreno difícil: …`
 */
export function describeCell(terrain, x, y) {
    const cell = getCell(/** @type {BoardTerrain} */ (terrain), x, y);
    const said = cell.type === 'door'
        ? (cell.broken ? 'Puerta rota: ya no se cierra'
            : cell.open ? 'Puerta abierta'
                : cell.locked ? 'Puerta cerrada con llave: con una llave, con ganzúas o a golpes'
                    : 'Puerta cerrada: se abre con una ficha o pulsándola')
        : cell.type === 'barricade'
            ? `Barricada: corta el paso, cubre, y a golpes se rompe (${Number(/** @type {any} */ (cell).hp) > 0 ? Math.trunc(Number(/** @type {any} */ (cell).hp)) : BARRICADE_HP} de vida)`
            // E1.5: la runa dice su número, y la estatua si ya tiene su gema.
            : cell.type === 'rune'
                ? `Runa ${Number(cell.order) || 1}: las runas se pisan en orden, de la 1 en adelante${cell.on ? ' (ya encendida)' : ''}`
                : cell.type === 'statue'
                    ? (cell.on ? 'Estatua: ya tiene su gema' : 'Estatua con las manos vacías: estando al lado, se le pone una gema')
                    : (CELL_WORDS[/** @type {keyof typeof CELL_WORDS} */ (cell.type)] ?? 'Suelo');
    return `Casilla (${Math.trunc(x) + 1}, ${Math.trunc(y) + 1}) · ${said}`;
}

/**
 * Si una puerta está cerrada con llave (idea 77).
 *
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isLocked(terrain, x, y) {
    const cell = getCell(terrain, x, y);
    return cell.type === 'door' && !cell.open && Boolean(cell.locked);
}

/**
 * Quitar la llave a una puerta: sigue cerrada, pero ya se abre como cualquier otra.
 *
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @returns {BoardTerrain}
 */
export function unlockDoor(terrain, x, y) {
    if (!isLocked(terrain, x, y)) return normalizeTerrain(terrain);
    return setCell(terrain, x, y, 'door', { open: false, locked: false });
}

/**
 * Romper una puerta: a golpes o por el fuego (idea 23). Se queda abierta para siempre, y
 * ya no se cierra ni con llave.
 *
 * @param {BoardTerrain} terrain
 * @param {number} x
 * @param {number} y
 * @returns {BoardTerrain}
 */
export function breakDoor(terrain, x, y) {
    if (getCell(terrain, x, y).type !== 'door') return normalizeTerrain(terrain);
    return setCell(terrain, x, y, 'door', { open: true, broken: true });
}

/**
 * Las puertas con llave que quedan en un tablero.
 *
 * @param {BoardTerrain} terrain
 * @returns {Array<{x: number, y: number}>}
 */
export function lockedDoors(terrain) {
    return Object.entries(normalizeTerrain(terrain).cells)
        .filter(([, cell]) => cell.type === 'door' && cell.locked)
        .map(([key]) => /** @type {{x: number, y: number}} */ (parseCellKey(key)));
}
