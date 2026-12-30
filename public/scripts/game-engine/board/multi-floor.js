/**
 * Mazmorras multipiso persistentes (S5 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Extiende `board/dungeon-levels.js` con plantas ordenadas (`floor`), conexiones de subida,
 * bajada y atajos (`shortcuts`), soporte de mapas hasta 40×30 y persistencia completa entre
 * visitas (enemigos derrotados, cofres abiertos, puertas abiertas, atajos desbloqueados y niebla).
 *
 * Puro: nunca muta el tablero base ni guarda metadatos por sí mismo.
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string[]} */
const strList = (value) => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);

/**
 * Clave normalizada para una planta dentro de `dungeonMemory`.
 *
 * @param {string} locationName
 * @param {string} boardName
 * @returns {string}
 */
export function floorKey(locationName, boardName) {
    return `${text(locationName).toLowerCase()}::${text(boardName).toLowerCase()}`;
}

/**
 * Normaliza los tableros de una localización-mazmorra en plantas ordenadas.
 *
 * @param {any} location
 * @returns {Array<{name: string, floor: number, up: string, down: string, shortcuts: Array<{id: string, fromCell: {x: number, y: number}, toBoard: string, toCell: {x: number, y: number}|null, label: string, requires: string}>, gridWidth: number, gridHeight: number}>}
 */
export function normalizeFloors(location) {
    const boards = Array.isArray(location?.boards) ? location.boards : [];
    return boards
        .filter((/** @type {any} */ b) => b && text(b.name))
        .map((/** @type {any} */ b, /** @type {number} */ idx) => ({
            name: text(b.name),
            floor: Math.max(1, Math.floor(Number(b.floor) || (idx + 1))),
            up: text(b.up || b.prev),
            down: text(b.down || b.next),
            gridWidth: Math.max(8, Math.min(40, Math.floor(Number(b.gridWidth) || 20))),
            gridHeight: Math.max(6, Math.min(30, Math.floor(Number(b.gridHeight) || 15))),
            shortcuts: (Array.isArray(b.shortcuts) ? b.shortcuts : [])
                .filter((/** @type {any} */ s) => s && text(s.toBoard) && s.fromCell)
                .map((/** @type {any} */ s, /** @type {number} */ sIdx) => ({
                    id: text(s.id) || `atajo_${idx + 1}_${sIdx + 1}`,
                    fromCell: { x: Math.trunc(Number(s.fromCell.x) || 0), y: Math.trunc(Number(s.fromCell.y) || 0) },
                    toBoard: text(s.toBoard),
                    toCell: s.toCell ? { x: Math.trunc(Number(s.toCell.x) || 0), y: Math.trunc(Number(s.toCell.y) || 0) } : null,
                    label: text(s.label) || `Atajo hacia ${text(s.toBoard)}`,
                    requires: text(s.requires),
                })),
        }))
        .sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name));
}

/**
 * Resuelve la transición de planta desde la casilla donde está el grupo (escaleras o atajo).
 *
 * @param {Object} input
 * @param {any} input.board
 * @param {any[]} input.boards
 * @param {{x: number, y: number}} input.cell
 * @param {string[]} [input.unlockedShortcuts]
 * @returns {{toBoard: string, toCell: {x: number, y: number}|null, direction: 'down'|'up'|'shortcut', label: string}|null}
 */
export function floorTransition({ board, boards, cell, unlockedShortcuts = [] }) {
    if (!board || !cell) return null;
    const x = Math.trunc(Number(cell.x) || 0);
    const y = Math.trunc(Number(cell.y) || 0);
    const unlocked = new Set(strList(unlockedShortcuts));
    const floors = normalizeFloors({ boards });
    const current = floors.find(f => f.name.toLowerCase() === text(board.name).toLowerCase());
    if (!current) return null;

    // 1. Atajo en la casilla o adyacente (si no requiere desbloqueo o ya está desbloqueado).
    for (const sc of current.shortcuts) {
        if (Math.max(Math.abs(sc.fromCell.x - x), Math.abs(sc.fromCell.y - y)) <= 1) {
            if (sc.requires && !unlocked.has(sc.id)) return null;
            return { toBoard: sc.toBoard, toCell: sc.toCell, direction: 'shortcut', label: sc.label };
        }
    }

    // 2. Escalera (`stairs`) en la casilla o adyacente.
    const cells = board?.terrain?.cells ?? {};
    const onStairs = Object.entries(cells).some(([key, val]) => {
        if (/** @type {any} */ (val)?.type !== 'stairs') return false;
        const [sx, sy] = key.split(',').map(Number);
        return Math.max(Math.abs(sx - x), Math.abs(sy - y)) <= 1;
    });
    if (!onStairs) return null;

    if (current.down && floors.some(f => f.name === current.down)) {
        return { toBoard: current.down, toCell: null, direction: 'down', label: `Bajar a ${current.down}` };
    }
    if (current.up && floors.some(f => f.name === current.up)) {
        return { toBoard: current.up, toCell: null, direction: 'up', label: `Subir a ${current.up}` };
    }
    return null;
}

/**
 * Lee con tolerancia el mapa persistente `chat_metadata.dungeonMemory`.
 *
 * @param {any} raw
 * @returns {Record<string, {defeated: string[], openedChests: string[], openedDoors: string[], unlockedShortcuts: string[], fog: Record<string, true>, visitedDay: number}>}
 */
export function readDungeonMemory(raw) {
    /** @type {Record<string, any>} */
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [key, entry] of Object.entries(raw)) {
        if (!text(key) || !entry || typeof entry !== 'object') continue;
        const e = /** @type {any} */ (entry);
        out[text(key).toLowerCase()] = {
            defeated: strList(e.defeated),
            openedChests: strList(e.openedChests),
            openedDoors: strList(e.openedDoors),
            unlockedShortcuts: strList(e.unlockedShortcuts),
            fog: e.fog && typeof e.fog === 'object' ? { ...e.fog } : {},
            visitedDay: Math.max(0, Math.floor(Number(e.visitedDay) || 0)),
        };
    }
    return out;
}

/**
 * Actualiza de forma inmutable la fotografía persistente de una planta.
 *
 * @param {Object} input
 * @param {any} input.memory
 * @param {string} input.locationName
 * @param {string} input.boardName
 * @param {string[]} [input.defeated]
 * @param {string[]} [input.openedChests]
 * @param {string[]} [input.openedDoors]
 * @param {string[]} [input.unlockedShortcuts]
 * @param {Record<string, true>} [input.fog]
 * @param {number} [input.day]
 */
export function snapshotFloorState({
    memory, locationName, boardName, defeated = [], openedChests = [], openedDoors = [], unlockedShortcuts = [], fog = {}, day = 1,
}) {
    const out = readDungeonMemory(memory);
    const key = floorKey(locationName, boardName);
    const prev = out[key] ?? { defeated: [], openedChests: [], openedDoors: [], unlockedShortcuts: [], fog: {}, visitedDay: 0 };
    out[key] = {
        defeated: [...new Set([...prev.defeated, ...strList(defeated)])],
        openedChests: [...new Set([...prev.openedChests, ...strList(openedChests)])],
        openedDoors: [...new Set([...prev.openedDoors, ...strList(openedDoors)])],
        unlockedShortcuts: [...new Set([...prev.unlockedShortcuts, ...strList(unlockedShortcuts)])],
        fog: { ...prev.fog, ...(fog && typeof fog === 'object' ? fog : {}) },
        visitedDay: Math.max(prev.visitedDay, Math.floor(Number(day) || 0)),
    };
    return out;
}

/**
 * Aplica la memoria persistente sobre una copia del tablero (sin mutar el original).
 *
 * @param {any} board
 * @param {{defeated?: string[], openedChests?: string[], openedDoors?: string[], fog?: Record<string, true>}|null} snapshot
 * @returns {any}
 */
export function applyFloorState(board, snapshot) {
    if (!board || !snapshot) return board;
    const defeated = new Set(strList(snapshot.defeated).map(n => n.toLowerCase()));
    const openedChests = new Set(strList(snapshot.openedChests));
    const openedDoors = new Set(strList(snapshot.openedDoors));

    const enemyPlacements = (Array.isArray(board.enemyPlacements) ? board.enemyPlacements : [])
        .filter((/** @type {any} */ p, /** @type {number} */ idx) => {
            const name = text(p?.name).toLowerCase();
            const key = `${name}@${p?.x},${p?.y}`;
            return !defeated.has(name) && !defeated.has(key) && !defeated.has(String(idx));
        });

    const cells = { ...(board?.terrain?.cells ?? {}) };
    for (const key of openedChests) {
        if (cells[key]?.type === 'chest') cells[key] = { ...cells[key], type: 'floor' };
    }
    for (const key of openedDoors) {
        if (cells[key]?.type === 'door') cells[key] = { ...cells[key], open: true, locked: false };
    }

    const fog = snapshot.fog && Object.keys(snapshot.fog).length > 0
        ? { ...(board.fog ?? {}), explored: { ...(board.fog?.explored ?? {}), ...snapshot.fog } }
        : board.fog;

    return {
        ...board,
        enemyPlacements,
        ...(board.terrain ? { terrain: { ...board.terrain, cells } } : {}),
        ...(fog ? { fog } : {}),
    };
}
