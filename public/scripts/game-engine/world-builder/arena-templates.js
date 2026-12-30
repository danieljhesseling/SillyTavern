/**
 * Oleada C1 (wiki/ROADMAP_TABLEROS_COMBATE.md) — Generador de arenas tácticas por bioma v2.
 *
 * Sustituye las arenas planas de 14×10 por 7 arquetipos tácticos reales con escalado por
 * importancia del encuentro (`skirmish` 14×10, `standard` 16×11, `boss` 18×12), uso del
 * catálogo completo de `terrain.js` (agua profunda + puente, vados, precipicios, altura,
 * columnas derrumbables, barricadas, barriles, cofres, maleza, barro, hielo), conectividad
 * garantizada y despliegue inteligente por rol.
 *
 * Puro y determinista: no muta estado global ni usa servicios externos.
 */

import { createSeededRandom } from '../combat/seeded-random.js';
import { connectRegions, floodRegions } from './shapes.js';
import { terrainFromAsciiMap, isPassable, cellKey } from '../board/terrain.js';

/** Tamaños de arena según importancia del encuentro. */
export const ARENA_SIZES = {
    skirmish: { width: 14, height: 10 },
    standard: { width: 16, height: 11 },
    boss: { width: 18, height: 12 },
};

/** Los 7 arquetipos tácticos por bioma. */
export const ARENA_ARCHETYPES = [
    'rio_puente',
    'claro_bosque',
    'desfiladero',
    'cripta_ruina',
    'pantano_vivo',
    'paso_helado',
    'campamento',
];

/** Celdas que bloquean el paso en la conectividad táctica (conservando muros/abismos/agua honda). */
const BLOCKING_CHARS = new Set(['#', 'W', 'v', 'C', 'k', '=', 'H']);

/**
 * Selecciona el tamaño óptimo de la arena según el encuentro.
 *
 * @param {{enemyCount?: number, cr?: number, boss?: boolean}} [input]
 * @returns {'skirmish'|'standard'|'boss'}
 */
export function selectArenaSize({ enemyCount = 2, cr = 2, boss = false } = {}) {
    const count = Math.max(1, Number(enemyCount) || 1);
    const challenge = Math.max(0, Number(cr) || 0);
    if (boss || count >= 6 || challenge >= 7) return 'boss';
    if (count >= 4 || challenge >= 4) return 'standard';
    return 'skirmish';
}

/**
 * Selecciona un arquetipo táctico coherente con el bioma usando semilla determinista.
 *
 * @param {{biome?: string, seed?: string, boss?: boolean}} [input]
 * @returns {'rio_puente'|'claro_bosque'|'desfiladero'|'cripta_ruina'|'pantano_vivo'|'paso_helado'|'campamento'}
 */
export function selectArenaArchetype({ biome = '', seed = 'arena', boss = false } = {}) {
    const raw = String(biome ?? '').trim().toLowerCase();
    if (/pantano|cienag|ciénag|lodaz|marism|charc/.test(raw)) return 'pantano_vivo';
    if (/nieve|hielo|glaciar|escarch|ventisc/.test(raw)) return 'paso_helado';
    if (/cripta|ruina|torre|abismo|osario|tumba|templo|catacumb/.test(raw)) return 'cripta_ruina';
    if (/monta|cueva|gruta|caverna|mina|desfiladero|acantilado|guarida|alfa/.test(raw)) return 'desfiladero';
    if (/campamento|bandido|fuerte|empalizada|puesto/.test(raw)) return 'campamento';
    if (/costa|playa|rio|río|puente|muelle|cala/.test(raw)) return 'rio_puente';
    const rng = createSeededRandom(`${String(seed || 'arena')}:archetype:${boss ? 'boss' : 'std'}`);
    const roll = rng();
    if (/bosque|selva|camino|sendero/.test(raw)) {
        if (roll < 0.6) return 'claro_bosque';
        if (roll < 0.85) return 'rio_puente';
        return 'campamento';
    }
    if (roll < 0.45) return 'claro_bosque';
    if (roll < 0.75) return 'rio_puente';
    return 'campamento';
}

/**
 * @param {string[][]} grid
 * @param {number} x
 * @param {number} y
 * @param {string} ch
 */
function put(grid, x, y, ch) {
    if (y > 0 && y < grid.length - 1 && x > 0 && x < grid[0].length - 1) {
        grid[y][x] = ch;
    }
}

/**
 * @param {() => number} rng
 * @param {number} min
 * @param {number} max
 */
function pickInt(rng, min, max) {
    if (max <= min) return min;
    return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Calcula los componentes conexos de casillas transitables (no bloqueadas).
 *
 * @param {string[][]} grid
 * @returns {Array<Array<{x: number, y: number}>>}
 */
function passableComponents(grid) {
    const h = grid.length;
    const w = grid[0]?.length ?? 0;
    const seen = new Set();
    /** @type {Array<Array<{x: number, y: number}>>} */
    const components = [];
    for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
            const key = `${x},${y}`;
            if (BLOCKING_CHARS.has(grid[y][x]) || seen.has(key)) continue;
            /** @type {Array<{x: number, y: number}>} */
            const comp = [];
            const queue = [{ x, y }];
            seen.add(key);
            while (queue.length > 0) {
                const cur = queue.pop();
                if (!cur) break;
                comp.push(cur);
                for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const nx = cur.x + dx;
                    const ny = cur.y + dy;
                    if (nx <= 0 || nx >= w - 1 || ny <= 0 || ny >= h - 1) continue;
                    const nk = `${nx},${ny}`;
                    if (BLOCKING_CHARS.has(grid[ny][nx]) || seen.has(nk)) continue;
                    seen.add(nk);
                    queue.push({ x: nx, y: ny });
                }
            }
            components.push(comp);
        }
    }
    return components.sort((a, b) => b.length - a.length);
}

/**
 * Garantiza que todas las casillas transitables de la arena pertenezcan a un único componente.
 *
 * @param {string[][]} grid
 */
function ensureArenaConnectivity(grid) {
    // Asegura primero conectividad respecto a muros '#'.
    if (floodRegions(grid).length > 1) connectRegions(grid);

    for (let guard = 0; guard < 24; guard++) {
        const comps = passableComponents(grid);
        if (comps.length <= 1) break;
        const main = comps[0];
        const iso = comps[1];
        let best = { from: main[0], to: iso[0], dist: Infinity };
        for (const a of main) {
            for (const b of iso) {
                const d = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
                if (d < best.dist) best = { from: a, to: b, dist: d };
            }
        }
        const stepX = best.from.x < best.to.x ? 1 : -1;
        for (let x = best.from.x; x !== best.to.x; x += stepX) {
            if (BLOCKING_CHARS.has(grid[best.from.y][x])) grid[best.from.y][x] = '.';
        }
        const stepY = best.from.y < best.to.y ? 1 : -1;
        for (let y = best.from.y; y !== best.to.y; y += stepY) {
            if (BLOCKING_CHARS.has(grid[y][best.to.x])) grid[y][best.to.x] = '.';
        }
    }
}

/**
 * Estampa un arquetipo táctico sobre la matriz `grid` y devuelve superficies iniciales si aplica.
 *
 * @param {string[][]} grid
 * @param {'rio_puente'|'claro_bosque'|'desfiladero'|'cripta_ruina'|'pantano_vivo'|'paso_helado'|'campamento'} archetype
 * @param {() => number} rng
 * @returns {Array<{x: number, y: number, kind: string, rounds: number}>}
 */
function stampArchetype(grid, archetype, rng) {
    const h = grid.length;
    const w = grid[0].length;
    const midX = Math.floor(w / 2);
    const midY = Math.floor(h / 2);
    /** @type {Array<{x: number, y: number, kind: string, rounds: number}>} */
    const surfaces = [];

    if (archetype === 'rio_puente') {
        const riverX = midX + pickInt(rng, -1, 1);
        for (let y = 1; y < h - 1; y++) {
            put(grid, riverX, y, 'W');
            if (w >= 16 && rng() < 0.35) put(grid, riverX + 1, y, 'W');
        }
        // Puente central de 2 filas (bridgeTiles renderiza las tablas automáticamente sobre suelo entre agua).
        const bridgeY = midY;
        put(grid, riverX, bridgeY, '.');
        put(grid, riverX, Math.max(1, bridgeY - 1), '.');
        if (w >= 16) {
            put(grid, riverX + 1, bridgeY, '.');
            put(grid, riverX + 1, Math.max(1, bridgeY - 1), '.');
        }
        // Vado vadeable al sur o norte para flanqueo.
        const fordY = rng() < 0.5 ? Math.max(2, h - 3) : 2;
        put(grid, riverX, fordY, 'w');
        put(grid, riverX - 1, fordY, 'w');
        put(grid, riverX + 1, fordY, 'w');
        // Coberturas de orilla y 1 barril táctico.
        put(grid, riverX - 3, Math.max(2, midY - 2), 'c');
        put(grid, riverX + 3, Math.min(h - 3, midY + 2), 'c');
        put(grid, riverX - 2, Math.min(h - 3, midY + 2), 'C');
        put(grid, riverX + 2, Math.max(2, midY - 2), 'T');
        return surfaces;
    }

    if (archetype === 'claro_bosque') {
        const clusters = pickInt(rng, 2, 3);
        for (let i = 0; i < clusters; i++) {
            const cx = pickInt(rng, 3, w - 4);
            const cy = pickInt(rng, 2, h - 3);
            put(grid, cx, cy, 'c');
            put(grid, cx + (rng() < 0.5 ? 1 : -1), cy, 'b');
            if (rng() < 0.65) put(grid, cx, cy + (rng() < 0.5 ? 1 : -1), 'b');
        }
        put(grid, midX - 2, Math.max(2, midY - 2), 'C');
        put(grid, midX + 2, Math.min(h - 3, midY + 2), 'C');
        put(grid, midX, midY, 'T');
        if (w >= 16) put(grid, midX + 1, Math.max(2, midY - 2), 'T');
        // Loma elevada para tiradores.
        put(grid, Math.min(w - 3, midX + 4), Math.max(2, midY - 1), '^');
        put(grid, Math.min(w - 3, midX + 4), midY, '^');
        // Cofre de riesgo/recompensa en un flanco.
        put(grid, midX, rng() < 0.5 ? 1 : h - 2, 'k');
        return surfaces;
    }

    if (archetype === 'desfiladero') {
        // Precipicios en bordes interiores con cuello de botella central y terrazas elevadas.
        for (let x = 3; x < w - 3; x++) {
            if (Math.abs(x - midX) <= 1) continue;
            if (rng() < 0.45) put(grid, x, 1, 'v');
            if (rng() < 0.45) put(grid, x, h - 2, 'v');
        }
        // Terrazas elevadas en ambos flancos.
        put(grid, 2, midY - 1, '^');
        put(grid, 2, midY, '^');
        put(grid, w - 3, midY - 1, '^');
        put(grid, w - 3, midY, '^');
        // Rocas de cobertura en el desfiladero.
        put(grid, midX - 1, Math.max(2, midY - 1), 'C');
        put(grid, midX + 1, Math.min(h - 3, midY + 1), 'C');
        put(grid, midX, midY, 'c');
        return surfaces;
    }

    if (archetype === 'cripta_ruina') {
        // Columnas derrumbables simétricas y sarcófagos de cobertura.
        const colLeft = Math.max(3, midX - 3);
        const colRight = Math.min(w - 4, midX + 3);
        put(grid, colLeft, 2, 'H');
        put(grid, colLeft, h - 3, 'H');
        put(grid, colRight, 2, 'H');
        put(grid, colRight, h - 3, 'H');
        put(grid, midX - 1, midY - 1, 'C');
        put(grid, midX + 1, midY + 1, 'C');
        // Altar elevado al fondo este y cofre lateral.
        put(grid, w - 3, midY, '^');
        put(grid, w - 3, Math.max(2, midY - 1), '^');
        put(grid, midX, 1, 'k');
        return surfaces;
    }

    if (archetype === 'pantano_vivo') {
        for (let i = 0; i < Math.floor((w * h) / 14); i++) {
            const x = pickInt(rng, 2, w - 3);
            const y = pickInt(rng, 1, h - 2);
            const r = rng();
            if (r < 0.35) put(grid, x, y, 'w');
            else if (r < 0.65) put(grid, x, y, 'm');
            else put(grid, x, y, 'b');
        }
        put(grid, midX - 2, midY, 'C');
        put(grid, midX + 2, midY - 1, 'c');
        // Superficies vivas iniciales (veneno y agua).
        const px = pickInt(rng, midX - 1, midX + 1);
        const py = pickInt(rng, midY - 1, midY + 1);
        surfaces.push({ x: px, y: py, kind: 'veneno', rounds: 5 });
        surfaces.push({ x: Math.min(w - 2, px + 1), y: py, kind: 'veneno', rounds: 5 });
        surfaces.push({ x: Math.max(1, px - 1), y: Math.min(h - 2, py + 1), kind: 'agua', rounds: 6 });
        return surfaces;
    }

    if (archetype === 'paso_helado') {
        for (let y = 2; y < h - 2; y++) {
            for (let x = 3; x < w - 3; x++) {
                if (rng() < 0.24) put(grid, x, y, 'i');
            }
        }
        // Cresta elevada central-este y rocas contra el viento.
        put(grid, midX + 2, Math.max(2, midY - 1), '^');
        put(grid, midX + 2, midY, '^');
        put(grid, midX - 2, Math.max(2, midY - 2), 'C');
        put(grid, midX + 1, Math.min(h - 3, midY + 2), 'C');
        surfaces.push({ x: midX, y: midY, kind: 'hielo', rounds: 6 });
        surfaces.push({ x: midX - 1, y: midY, kind: 'hielo', rounds: 6 });
        return surfaces;
    }

    // campamento
    for (let y = 2; y < h - 2; y++) {
        if (y === midY || y === midY - 1) continue; // Brecha central.
        if (y === 2 || y === h - 3 || rng() < 0.65) put(grid, midX, y, '=');
    }
    put(grid, midX - 1, Math.max(2, midY - 2), 'T');
    put(grid, midX + 1, Math.min(h - 3, midY + 1), 'T');
    put(grid, w - 3, Math.max(2, midY - 1), '^');
    put(grid, w - 3, midY, '^');
    put(grid, w - 3, Math.min(h - 2, h - 2), 'k');
    return surfaces;
}

/**
 * Construye una arena táctica completa y verificada (conectividad 100 %, despliegue por rol).
 *
 * @param {Object} [input]
 * @param {string} [input.biome]
 * @param {string} [input.seed]
 * @param {''|'skirmish'|'standard'|'boss'} [input.size]
 * @param {number} [input.partySize]
 * @param {number} [input.enemyCount]
 * @param {string[]} [input.enemyRoles]
 * @param {number} [input.cr]
 * @param {boolean} [input.boss]
 */
export function buildTacticalArena({
    biome = 'exterior',
    seed = 'arena',
    size = '',
    partySize = 1,
    enemyCount = 2,
    enemyRoles = [],
    cr = 2,
    boss = false,
} = {}) {
    const sizeKey = (size && size in ARENA_SIZES)
        ? /** @type {'skirmish'|'standard'|'boss'} */ (size)
        : selectArenaSize({ enemyCount, cr, boss });
    const { width, height } = ARENA_SIZES[sizeKey];
    const archetype = selectArenaArchetype({ biome, seed, boss });
    const rng = createSeededRandom(`${String(seed || 'arena')}:${archetype}:${sizeKey}`);

    const grid = Array.from({ length: height }, (_, y) =>
        Array.from({ length: width }, (_, x) =>
            (x === 0 || x === width - 1 || y === 0 || y === height - 1 ? '#' : '.')
        )
    );

    const rawSurfaces = stampArchetype(grid, archetype, rng);
    ensureArenaConnectivity(grid);

    const map = grid.map(row => row.join(''));
    const terrain = terrainFromAsciiMap(map);

    /** @type {Array<{x: number, y: number}>} */
    const passable = [];
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            if (isPassable(terrain, x, y, width, height)) passable.push({ x, y });
        }
    }

    /** @param {number} x @param {number} y */
    const nearCover = (x, y) => {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ch = grid[y + dy]?.[x + dx];
            if (ch === 'c' || ch === 'C' || ch === '=' || ch === 'H') return true;
        }
        return false;
    };

    const safeParty = Math.max(1, Math.floor(Number(partySize) || 1));
    const safeEnemies = Math.max(1, Math.floor(Number(enemyCount) || 1));
    const midY = Math.floor(height / 2);

    const westPool = passable
        .filter(c => c.x <= Math.floor(width * 0.35))
        .sort((a, b) => Math.abs(a.y - midY) - Math.abs(b.y - midY) || a.x - b.x);
    /** @type {Array<{x: number, y: number}>} */
    const partyStart = [];
    const used = new Set();
    for (const c of [...westPool, ...passable]) {
        if (partyStart.length >= safeParty) break;
        const k = cellKey(c.x, c.y);
        if (used.has(k)) continue;
        used.add(k);
        partyStart.push({ x: c.x, y: c.y });
    }
    if (partyStart.length === 0) partyStart.push({ x: 1, y: midY });

    const eastPool = passable
        .filter(c => c.x >= Math.floor(width * 0.55) && !used.has(cellKey(c.x, c.y)));
    const fallbackEast = [...passable].reverse().filter(c => !used.has(cellKey(c.x, c.y)));
    const candidateEnemies = eastPool.length >= safeEnemies ? eastPool : [...eastPool, ...fallbackEast];

    /** @type {Array<{x: number, y: number}>} */
    const enemySpawns = [];
    const roles = Array.isArray(enemyRoles) ? enemyRoles : [];
    for (let i = 0; i < safeEnemies; i++) {
        const role = String(roles[i] ?? '').toLowerCase();
        const isRangedRole = /tirador|lanzador|sanador|arquero|skirmisher|mago/.test(role);
        const sorted = [...candidateEnemies]
            .filter(c => !used.has(cellKey(c.x, c.y)))
            .sort((a, b) => {
                if (isRangedRole) {
                    const ah = grid[a.y][a.x] === '^' ? 0 : 1;
                    const bh = grid[b.y][b.x] === '^' ? 0 : 1;
                    if (ah !== bh) return ah - bh;
                    const ac = nearCover(a.x, a.y) ? 0 : 1;
                    const bc = nearCover(b.x, b.y) ? 0 : 1;
                    if (ac !== bc) return ac - bc;
                    return b.x - a.x || Math.abs(a.y - midY) - Math.abs(b.y - midY);
                }
                // Vanguardia/tanque/bruto: se adelanta hacia el centro.
                return a.x - b.x || Math.abs(a.y - midY) - Math.abs(b.y - midY);
            });
        const pick = sorted[0] ?? passable[passable.length - 1] ?? { x: Math.max(1, width - 2), y: midY };
        used.add(cellKey(pick.x, pick.y));
        enemySpawns.push({ x: pick.x, y: pick.y });
    }

    const initialSurfaces = rawSurfaces.filter(s => isPassable(terrain, s.x, s.y, width, height));

    return {
        map,
        gridWidth: width,
        gridHeight: height,
        terrain,
        archetype,
        sizeKey,
        partyStart,
        enemySpawns,
        initialSurfaces,
    };
}
