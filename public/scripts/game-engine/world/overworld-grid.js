/**
 * Overworld Explorable Paso a Paso (Pilar SK1 · `overworld-grid.js`).
 *
 * Convierte el mapa de nodos en una rejilla 2D explorable con:
 * - 9 terrenos con coste de movimiento y bioma real conectado a Supervivencia.
 * - Niebla de guerra real (`seen[]`) y descubrimiento automático de POIs ocultos.
 * - Brújula estilo Skyrim (`compassMarkers`) con 8 rumbos (`N/NE/E/SE/S/SO/O/NO`).
 * - Viaje rápido únicamente a localizaciones/POIs descubiertos o puestos avanzados.
 *
 * Puro y determinista: sin DOM ni guardado.
 */

import { createSeededRandom } from '../combat/seeded-random.js';

/** 9 tipos de terreno del overworld. */
export const OVERWORLD_TERRAINS = Object.freeze({
    camino: { id: 'camino', label: 'Camino real', biome: 'llanura', color: '#6b5c46', moveCostHours: 1, passable: true, icon: 'fa-road' },
    llanura: { id: 'llanura', label: 'Pradera', biome: 'llanura', color: '#455936', moveCostHours: 1.5, passable: true, icon: 'fa-seedling' },
    bosque: { id: 'bosque', label: 'Bosque denso', biome: 'bosque', color: '#2b4730', moveCostHours: 2, passable: true, icon: 'fa-tree' },
    montana: { id: 'montana', label: 'Sierra rocosa', biome: 'montana', color: '#58555c', moveCostHours: 3, passable: true, icon: 'fa-mountain' },
    pantano: { id: 'pantano', label: 'Ciénaga', biome: 'pantano', color: '#39463b', moveCostHours: 2.5, passable: true, icon: 'fa-water' },
    nieve: { id: 'nieve', label: 'Tundra helada', biome: 'nieve', color: '#6e7f8d', moveCostHours: 2.5, passable: true, icon: 'fa-snowflake' },
    desierto: { id: 'desierto', label: 'Dunas áridas', biome: 'desierto', color: '#8a6d43', moveCostHours: 2.5, passable: true, icon: 'fa-sun' },
    costa: { id: 'costa', label: 'Costa pedregosa', biome: 'costa', color: '#4c6163', moveCostHours: 1.5, passable: true, icon: 'fa-anchor' },
    agua: { id: 'agua', label: 'Aguas profundas', biome: 'costa', color: '#1f394f', moveCostHours: 99, passable: false, icon: 'fa-wave-square' },
});

/** 8 tipos de puntos de interés (POIs). */
export const POI_KINDS = Object.freeze({
    pueblo: { id: 'pueblo', label: 'Asentamiento', icon: 'fa-house-chimney', danger: 0 },
    ruina: { id: 'ruina', label: 'Ruinas antiguas', icon: 'fa-archway', danger: 2 },
    cueva: { id: 'cueva', label: 'Cueva oculta', icon: 'fa-dungeon', danger: 2 },
    torre: { id: 'torre', label: 'Torre olvidada', icon: 'fa-chess-rook', danger: 3 },
    santuario: { id: 'santuario', label: 'Santuario', icon: 'fa-place-of-worship', danger: 1 },
    campamento: { id: 'campamento', label: 'Campamento bandido', icon: 'fa-campground', danger: 2 },
    puesto: { id: 'puesto', label: 'Puesto avanzado', icon: 'fa-flag', danger: 0 },
    guarida_alfa: { id: 'guarida_alfa', label: 'Guarida de Alfa', icon: 'fa-skull-crossbones', danger: 4 },
});

const POI_POOL = /** @type {Array<{kind: keyof typeof POI_KINDS, name: string, hook: string}>} */ ([
    { kind: 'ruina', name: 'Arcos Quebrados', hook: 'Piedras con runas borradas entre la maleza.' },
    { kind: 'cueva', name: 'Gruta del Eco', hook: 'Un rastro reciente se pierde en la oscuridad.' },
    { kind: 'torre', name: 'Atalaya del Cuervo', hook: 'Una silueta vigila desde lo alto de la loma.' },
    { kind: 'santuario', name: 'Altar de los Antiguos', hook: 'Una luz tenue aún arde sobre la piedra.' },
    { kind: 'campamento', name: 'Fuego de Forajidos', hook: 'El humo delata a un grupo armado.' },
    { kind: 'guarida_alfa', name: 'Hondonada del Alfa', hook: 'Huesos enormes rodean la entrada.' },
    { kind: 'ruina', name: 'Cripta del Vigía', hook: 'Una losa entreabierta deja salir aire frío.' },
    { kind: 'cueva', name: 'Mina Abandonada', hook: 'Vagonetas oxidadas y ecos profundos.' },
    { kind: 'santuario', name: 'Fuente Plateada', hook: 'Dicen que sus aguas alivian el cansancio.' },
    { kind: 'torre', name: 'Torreón de Ceniza', hook: 'Ceniza fresca cubre el patio exterior.' },
    { kind: 'campamento', name: 'Refugio de Contrabandistas', hook: 'Cajas selladas bajo lonas húmedas.' },
    { kind: 'guarida_alfa', name: 'Nido del Depredador', hook: 'Garras marcadas en cada tronco cercano.' },
]);

const DIRS_8 = ['E', 'SE', 'S', 'SO', 'O', 'NO', 'N', 'NE'];

/** @param {number} x @param {number} y */
const keyXY = (x, y) => `${x},${y}`;

/** @param {string} raw @returns {keyof typeof OVERWORLD_TERRAINS} */
function biomeToTerrain(raw) {
    const s = String(raw || '').toLowerCase();
    if (/nieve|hielo|tundra|snow|glacial/.test(s)) return 'nieve';
    if (/desierto|arena|duna|desert|arido/.test(s)) return 'desierto';
    if (/pantano|cienaga|swamp/.test(s)) return 'pantano';
    if (/monta[nñ]a|sierra|pico|mountain/.test(s)) return 'montana';
    if (/costa|puerto|port|mar/.test(s)) return 'costa';
    if (/bosque|forest|selva/.test(s)) return 'bosque';
    return 'llanura';
}

/** @param {number} a @param {number} b @param {number} min @param {number} max */
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

/**
 * Traza un camino Manhattan entre dos puntos.
 * @param {string[][]} tiles
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 */
function carveRoad(tiles, from, to) {
    let x = from.x;
    let y = from.y;
    while (x !== to.x) {
        tiles[y][x] = 'camino';
        x += x < to.x ? 1 : -1;
    }
    while (y !== to.y) {
        tiles[y][x] = 'camino';
        y += y < to.y ? 1 : -1;
    }
    tiles[to.y][to.x] = 'camino';
}

/**
 * Calcula rumbo cardinal en 8 direcciones.
 * @param {number} dx
 * @param {number} dy
 * @returns {string}
 */
function dirLabel(dx, dy) {
    if (dx === 0 && dy === 0) return '•';
    const angle = Math.atan2(dy, dx);
    const idx = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
    return DIRS_8[idx];
}

/**
 * Genera el mapa overworld determinista para una campaña.
 *
 * @param {{seed?: string, width?: number, height?: number, locations?: any[], regions?: any[], here?: string}} [input]
 */
export function generateOverworld({ seed = 'mundo', width = 18, height = 12, locations = [], regions = [], here = '' } = {}) {
    const w = Math.max(10, Math.min(28, Math.floor(Number(width) || 18)));
    const h = Math.max(8, Math.min(20, Math.floor(Number(height) || 12)));
    const rng = createSeededRandom(`overworld-${seed}`);

    const defaultTerrain = regions?.[0]?.biome ? biomeToTerrain(regions[0].biome) : 'llanura';
    /** @type {string[][]} */
    const tiles = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return rng() < 0.35 ? 'agua' : 'montana';
        const roll = rng();
        if (roll < 0.14) return 'bosque';
        if (roll < 0.22) return 'montana';
        if (roll < 0.28) return 'pantano';
        if (roll < 0.33 && y <= 2) return 'nieve';
        if (roll < 0.36 && y >= h - 3) return 'costa';
        if (roll < 0.40) return 'llanura';
        return defaultTerrain;
    }));

    /** @type {Array<{id: string, name: string, kind: string, x: number, y: number, locationName?: string, biome: string, cr: number, hook: string, discovered: boolean, cleared: boolean}>} */
    const pois = [];
    const used = new Set();

    const locList = Array.isArray(locations) ? locations.filter(l => l && String(l.name || '').trim()) : [];
    const locCoords = [];
    for (let i = 0; i < locList.length; i++) {
        const loc = locList[i];
        let tx = Number.isFinite(Number(loc?.map?.x))
            ? clamp(Math.round((Number(loc.map.x) / 100) * (w - 3)) + 1, 1, w - 2)
            : 2 + Math.floor(rng() * (w - 4));
        let ty = Number.isFinite(Number(loc?.map?.y))
            ? clamp(Math.round((Number(loc.map.y) / 100) * (h - 3)) + 1, 1, h - 2)
            : 2 + Math.floor(rng() * (h - 4));
        let tries = 0;
        while (used.has(keyXY(tx, ty)) && tries < 40) {
            tx = 1 + Math.floor(rng() * (w - 2));
            ty = 1 + Math.floor(rng() * (h - 2));
            tries++;
        }
        used.add(keyXY(tx, ty));
        const tId = biomeToTerrain(loc.biome || loc.locationType || loc.type);
        tiles[ty][tx] = tId === 'agua' ? 'costa' : tId;
        const isHere = Boolean(here && String(loc.name).toLowerCase() === String(here).toLowerCase());
        pois.push({
            id: `loc-${i}`,
            name: String(loc.name).trim(),
            kind: 'pueblo',
            x: tx,
            y: ty,
            locationName: String(loc.name).trim(),
            biome: String(OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (tiles[ty][tx])]?.biome || 'llanura'),
            cr: Math.max(1, Number(loc.recommendedLevel) || 1),
            hook: String(loc.description || '').slice(0, 120),
            discovered: isHere || i === 0,
            cleared: false,
        });
        locCoords.push({ x: tx, y: ty, name: String(loc.name).trim() });
    }

    // Trazar caminos entre localizaciones consecutivas para dar estructura legible.
    for (let i = 1; i < locCoords.length; i++) {
        carveRoad(tiles, locCoords[i - 1], locCoords[i]);
    }

    // Sembrar 8–10 puntos de interés ocultos fuera de los pueblos.
    const extraCount = 8 + Math.floor(rng() * 3);
    for (let i = 0; i < extraCount && i < POI_POOL.length; i++) {
        let px = 1 + Math.floor(rng() * (w - 2));
        let py = 1 + Math.floor(rng() * (h - 2));
        let tries = 0;
        while ((used.has(keyXY(px, py)) || !OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (tiles[py][px])]?.passable) && tries < 50) {
            px = 1 + Math.floor(rng() * (w - 2));
            py = 1 + Math.floor(rng() * (h - 2));
            tries++;
        }
        if (used.has(keyXY(px, py))) continue;
        used.add(keyXY(px, py));
        const spec = POI_POOL[i];
        const t = OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (tiles[py][px])] ?? OVERWORLD_TERRAINS.llanura;
        pois.push({
            id: `poi-${i}`,
            name: spec.name,
            kind: spec.kind,
            x: px,
            y: py,
            biome: t.biome,
            cr: Math.max(1, Math.min(16, (POI_KINDS[spec.kind]?.danger || 1) + Math.floor(i / 2))),
            hook: spec.hook,
            discovered: false,
            cleared: false,
        });
    }

    const startLoc = locCoords.find(l => here && l.name.toLowerCase() === String(here).toLowerCase())
        ?? locCoords[0]
        ?? { x: Math.floor(w / 2), y: Math.floor(h / 2) };
    if (!OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (tiles[startLoc.y][startLoc.x])]?.passable) {
        tiles[startLoc.y][startLoc.x] = 'llanura';
    }

    const base = {
        seed: String(seed),
        width: w,
        height: h,
        tiles,
        pois,
        seen: /** @type {string[]} */ ([]),
        partyPos: { x: startLoc.x, y: startLoc.y },
        hoursBank: 0,
        actors: /** @type {any[]} */ ([]),
    };
    return revealAround(base, { x: startLoc.x, y: startLoc.y, radius: 2 }).state;
}

/**
 * Revela niebla alrededor de `(x, y)` y descubre POIs a distancia ≤ 1.
 *
 * @param {any} state
 * @param {{x: number, y: number, radius?: number}} input
 */
export function revealAround(state, { x, y, radius = 2 }) {
    const seen = new Set(Array.isArray(state?.seen) ? state.seen.map(String) : []);
    const r = Math.max(1, Math.floor(Number(radius) || 2));
    for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < state.width && ny < state.height) {
                seen.add(keyXY(nx, ny));
            }
        }
    }
    /** @type {any[]} */
    const newlyDiscovered = [];
    const pois = (Array.isArray(state?.pois) ? state.pois : []).map((/** @type {any} */ p) => {
        if (p.discovered) return p;
        const dist = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
        if (dist <= 1) {
            const next = { ...p, discovered: true };
            newlyDiscovered.push(next);
            return next;
        }
        return p;
    });
    return {
        state: { ...state, seen: [...seen], pois },
        newlyDiscovered,
    };
}

/**
 * Coste en horas de caminar una casilla según terreno, clima, estación y monturas.
 *
 * @param {{tile: any, weather?: string, season?: string, tamedTravelBonus?: number, mounted?: boolean}} input
 * @returns {number}
 */
export function stepCostHours({ tile, weather = 'despejado', season = 'primavera', tamedTravelBonus = 0, mounted = false }) {
    const spec = typeof tile === 'string'
        ? OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (tile)]
        : tile;
    let hours = Number(spec?.moveCostHours) || 1.5;
    if (/tormenta|ventisca|niebla/i.test(String(weather))) hours *= 1.25;
    if (/invierno/i.test(String(season))) hours *= 1.15;
    const speedDiscount = Math.min(0.55, (mounted ? 0.25 : 0) + Math.max(0, Number(tamedTravelBonus) || 0) * 0.5);
    hours *= (1 - speedDiscount);
    return Math.max(1, Math.min(4, Math.round(hours * 2) / 2));
}

/**
 * Mueve al grupo 1 casilla adyacente si es transitable.
 *
 * @param {any} state
 * @param {{toX: number, toY: number, weather?: string, season?: string, tamedTravelBonus?: number, mounted?: boolean}} input
 */
export function movePartyOnOverworld(state, { toX, toY, weather = 'despejado', season = 'primavera', tamedTravelBonus = 0, mounted = false }) {
    if (!state || !state.tiles) return { ok: false, state, line: 'Mapa no inicializado.' };
    const x = Math.floor(Number(toX));
    const y = Math.floor(Number(toY));
    if (x < 0 || y < 0 || x >= state.width || y >= state.height) {
        return { ok: false, state, line: 'Fuera del mapa.' };
    }
    const dx = Math.abs(x - state.partyPos.x);
    const dy = Math.abs(y - state.partyPos.y);
    if (Math.max(dx, dy) !== 1) {
        return { ok: false, state, line: 'Solo puedes moverte a una casilla adyacente.' };
    }
    const tileId = state.tiles[y][x];
    const tile = OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (tileId)];
    if (!tile || !tile.passable) {
        return { ok: false, state, line: `No puedes cruzar ${tile?.label ?? 'ese terreno'}.` };
    }
    const hours = stepCostHours({ tile, weather, season, tamedTravelBonus, mounted });
    const moved = { ...state, partyPos: { x, y }, hoursBank: (Number(state.hoursBank) || 0) + hours };
    const rev = revealAround(moved, { x, y, radius: 2 });
    const arrivedLocation = rev.state.pois.find((/** @type {any} */ p) => p.x === x && p.y === y && p.locationName) ?? null;
    return {
        ok: true,
        state: rev.state,
        hours,
        tile,
        newlyDiscovered: rev.newlyDiscovered,
        arrivedLocation,
        line: `Avanzáis por ${tile.label} (${hours} h).${rev.newlyDiscovered.length > 0 ? ` Descubierto: ${rev.newlyDiscovered.map(p => p.name).join(', ')}.` : ''}`,
    };
}

/**
 * Marcadores cercanos para la brújula superior estilo Skyrim.
 *
 * @param {any} state
 * @param {{maxRange?: number}} [options]
 */
export function compassMarkers(state, { maxRange = 6 } = {}) {
    if (!state?.partyPos || !Array.isArray(state?.pois)) return [];
    const { x, y } = state.partyPos;
    return state.pois
        .map((/** @type {any} */ p) => {
            const dx = p.x - x;
            const dy = p.y - y;
            const dist = Math.max(Math.abs(dx), Math.abs(dy));
            const kind = POI_KINDS[/** @type {keyof typeof POI_KINDS} */ (p.kind)] ?? POI_KINDS.ruina;
            return {
                id: p.id,
                name: p.discovered ? p.name : '???',
                kind: p.kind,
                icon: p.discovered ? kind.icon : 'fa-question',
                dir: dirLabel(dx, dy),
                dist,
                discovered: Boolean(p.discovered),
                cleared: Boolean(p.cleared),
                x: p.x,
                y: p.y,
            };
        })
        .filter((/** @type {any} */ m) => m.dist > 0 && m.dist <= maxRange)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 6);
}

/**
 * Viaje rápido solo hacia localizaciones/POIs ya descubiertos.
 *
 * @param {any} state
 * @param {{targetX: number, targetY: number, tamedTravelBonus?: number}} input
 */
export function fastTravelToPoi(state, { targetX, targetY, tamedTravelBonus = 0 }) {
    const poi = (Array.isArray(state?.pois) ? state.pois : []).find((/** @type {any} */ p) => p.x === targetX && p.y === targetY);
    if (!poi) return { ok: false, state, hours: 0, line: 'No hay ningún destino en esa casilla.' };
    if (!poi.discovered) return { ok: false, state, hours: 0, line: 'Solo puedes viajar rápido a lugares descubiertos.' };
    const dist = Math.max(1, Math.max(Math.abs(targetX - state.partyPos.x), Math.abs(targetY - state.partyPos.y)));
    const discount = Math.min(0.45, Math.max(0, Number(tamedTravelBonus) || 0) * 0.5);
    const hours = Math.max(1, Math.round(dist * 1.5 * (1 - discount)));
    const moved = { ...state, partyPos: { x: targetX, y: targetY }, hoursBank: (Number(state.hoursBank) || 0) + hours };
    const rev = revealAround(moved, { x: targetX, y: targetY, radius: 2 });
    return {
        ok: true,
        state: rev.state,
        hours,
        poi,
        line: `Viaje rápido a ${poi.name} (${hours} h).`,
    };
}
