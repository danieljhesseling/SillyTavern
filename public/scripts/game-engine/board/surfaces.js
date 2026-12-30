/**
 * Superficies elementales persistentes y reacciones en cadena (Oleada 2 M3.3 + Oleada C3).
 * Inspirado en Divinity: Original Sin 2 y Baldur's Gate 3.
 *
 * Puro: gestiona la lista de superficies de una batalla (`{ x, y, kind, rounds }`),
 * propagación BFS en cadena, detección de peligros para la IA/pathfinding y evaluación
 * de efectos al pisar o permanecer sobre una superficie.
 */

/** @typedef {'agua'|'aceite'|'hielo'|'fuego'|'acido'|'veneno'|'vapor'|'agua_electrificada'|'tierra_consagrada'} SurfaceKind */

/** Superficies consideradas dañinas por la IA y el pathfinding. */
export const DANGEROUS_SURFACES = new Set(['fuego', 'acido', 'veneno', 'agua_electrificada']);

/** @type {Record<SurfaceKind, {label: string, rounds: number, damageDice?: string, damageType?: string, healDice?: string, condition?: string, saveAbility?: string, saveDc?: number, acBonus?: number, obscures?: boolean}>} */
export const SURFACE_KINDS = {
    agua: { label: 'Agua', rounds: 5 },
    aceite: { label: 'Aceite', rounds: 4, condition: 'Ralentizado' },
    hielo: { label: 'Hielo', rounds: 4, condition: 'Prone', saveAbility: 'dexterity', saveDc: 10 },
    fuego: { label: 'Fuego', rounds: 3, damageDice: '1d6', damageType: 'Fire' },
    acido: { label: 'Ácido', rounds: 3, damageDice: '1d6', damageType: 'Acid', acBonus: -1 },
    veneno: { label: 'Veneno', rounds: 4, damageDice: '1d4', damageType: 'Poison', condition: 'Poisoned', saveAbility: 'constitution', saveDc: 11 },
    vapor: { label: 'Nube de vapor', rounds: 2, obscures: true },
    agua_electrificada: { label: 'Agua electrificada', rounds: 2, damageDice: '1d8', damageType: 'Lightning', condition: 'Stunned', saveAbility: 'constitution', saveDc: 12 },
    tierra_consagrada: { label: 'Tierra consagrada', rounds: 4, healDice: '1d4', acBonus: 1 },
};

/** Reacciones de superficie por `(superficieActual + elemento) → nueva superficie`. */
export const SURFACE_REACTIONS = {
    agua: {
        trueno: { to: 'agua_electrificada', bonusDice: '', line: '⚡ ¡El agua se electrifica!' },
        rayo: { to: 'agua_electrificada', bonusDice: '', line: '⚡ ¡El agua se electrifica!' },
        lightning: { to: 'agua_electrificada', bonusDice: '', line: '⚡ ¡El agua se electrifica!' },
        thunder: { to: 'agua_electrificada', bonusDice: '', line: '⚡ ¡El agua se electrifica!' },
        fuego: { to: 'vapor', bonusDice: '', line: '💨 ¡El fuego evapora el agua en una nube densa!' },
        fire: { to: 'vapor', bonusDice: '', line: '💨 ¡El fuego evapora el agua en una nube densa!' },
        frio: { to: 'hielo', bonusDice: '', line: '❄️ ¡El agua se congela en hielo!' },
        cold: { to: 'hielo', bonusDice: '', line: '❄️ ¡El agua se congela en hielo!' },
    },
    aceite: {
        fuego: { to: 'fuego', bonusDice: '2d6', line: '🔥 ¡Explosión de aceite (+2d6 fuego)!' },
        fire: { to: 'fuego', bonusDice: '2d6', line: '🔥 ¡Explosión de aceite (+2d6 fuego)!' },
    },
    veneno: {
        fuego: { to: 'fuego', bonusDice: '2d6', line: '💥 ¡Deflagración tóxica (+2d6 fuego)!' },
        fire: { to: 'fuego', bonusDice: '2d6', line: '💥 ¡Deflagración tóxica (+2d6 fuego)!' },
    },
    hielo: {
        fuego: { to: 'agua', bonusDice: '', line: '💧 ¡El hielo se derrite en un charco!' },
        fire: { to: 'agua', bonusDice: '', line: '💧 ¡El hielo se derrite en un charco!' },
    },
    fuego: {
        frio: { to: 'vapor', bonusDice: '', line: '💨 ¡El frío apaga las llamas levantando vapor!' },
        cold: { to: 'vapor', bonusDice: '', line: '💨 ¡El frío apaga las llamas levantando vapor!' },
    },
};

/** @typedef {{x: number, y: number, kind: SurfaceKind, rounds: number}} SurfaceTile */

/**
 * Mapea un tipo de daño o elemento (ES/EN) a la superficie persistente que genera.
 * @param {string} element
 * @returns {SurfaceKind|''}
 */
export function surfaceFromElement(element) {
    const e = String(element ?? '').trim().toLowerCase();
    if (/fuego|fire/.test(e)) return 'fuego';
    if (/frio|frío|cold|hielo|ice/.test(e)) return 'hielo';
    if (/acido|ácido|acid/.test(e)) return 'acido';
    if (/veneno|poison/.test(e)) return 'veneno';
    if (/agua|water/.test(e)) return 'agua';
    if (/aceite|oil/.test(e)) return 'aceite';
    if (/radiant|radiante|sagrad|holy/.test(e)) return 'tierra_consagrada';
    return '';
}

/**
 * Devuelve un `Set<"x,y">` con todas las casillas ocupadas por superficies dañinas activas.
 * @param {any[]} surfaces
 * @returns {Set<string>}
 */
export function surfaceHazardCells(surfaces) {
    /** @type {Set<string>} */
    const out = new Set();
    for (const s of Array.isArray(surfaces) ? surfaces : []) {
        if (!s || Number(s.rounds) <= 0) continue;
        if (!DANGEROUS_SURFACES.has(String(s.kind))) continue;
        out.add(`${Math.trunc(Number(s.x) || 0)},${Math.trunc(Number(s.y) || 0)}`);
    }
    return out;
}

/** @param {any[]} surfaces @param {number} x @param {number} y @returns {SurfaceTile|null} */
export function surfaceAt(surfaces, x, y) {
    return (Array.isArray(surfaces) ? surfaces : []).find(s => s && Number(s.x) === x && Number(s.y) === y && s.rounds > 0) ?? null;
}

/**
 * Coloca o sustituye una superficie en `(x, y)`.
 * @param {any[]} surfaces
 * @param {{x: number, y: number, kind: SurfaceKind, rounds?: number}} spec
 * @returns {SurfaceTile[]}
 */
export function placeSurface(surfaces, { x, y, kind, rounds = 0 }) {
    const def = SURFACE_KINDS[kind];
    if (!def) return Array.isArray(surfaces) ? [...surfaces] : [];
    const rest = (Array.isArray(surfaces) ? surfaces : []).filter(s => !(s && Number(s.x) === x && Number(s.y) === y));
    return [...rest, { x, y, kind, rounds: rounds > 0 ? rounds : def.rounds }];
}

/**
 * Coloca la misma superficie en varias casillas a la vez.
 * @param {any[]} surfaces
 * @param {Array<{x: number, y: number}>} cells
 * @param {SurfaceKind} kind
 * @param {number} [rounds]
 * @returns {SurfaceTile[]}
 */
export function placeSurfacePatch(surfaces, cells, kind, rounds = 0) {
    let next = Array.isArray(surfaces) ? [...surfaces] : [];
    for (const cell of Array.isArray(cells) ? cells : []) {
        if (!cell) continue;
        next = placeSurface(next, { x: Math.trunc(Number(cell.x) || 0), y: Math.trunc(Number(cell.y) || 0), kind, rounds });
    }
    return next;
}

/**
 * Hace reaccionar una superficie con un elemento (`fuego`, `frio`, `trueno`, `veneno`, etc.).
 * @param {any[]} surfaces
 * @param {{x: number, y: number, element: string}} input
 * @returns {{surfaces: SurfaceTile[], reacted: boolean, to: SurfaceKind|'', bonusDice: string, line: string}}
 */
export function reactSurface(surfaces, { x, y, element }) {
    const current = surfaceAt(surfaces, x, y);
    if (!current) {
        return { surfaces: Array.isArray(surfaces) ? [...surfaces] : [], reacted: false, to: '', bonusDice: '', line: '' };
    }
    const table = /** @type {Record<string, Record<string, {to: SurfaceKind, bonusDice: string, line: string}>>} */ (SURFACE_REACTIONS)[current.kind];
    const reaction = table?.[String(element ?? '').toLowerCase()];
    if (!reaction) {
        return { surfaces: Array.isArray(surfaces) ? [...surfaces] : [], reacted: false, to: '', bonusDice: '', line: '' };
    }
    return {
        surfaces: placeSurface(surfaces, { x, y, kind: reaction.to }),
        reacted: true,
        to: reaction.to,
        bonusDice: reaction.bonusDice,
        line: reaction.line,
    };
}

/**
 * Propagación BFS en cadena: encender una casilla de `aceite` o electrificar `agua`
 * transforma todo el charco contiguo (8 vecinos) hasta `maxCells`.
 *
 * @param {any[]} surfaces
 * @param {{x: number, y: number, element: string, maxCells?: number}} input
 * @returns {{surfaces: SurfaceTile[], reacted: boolean, affectedCells: Array<{x: number, y: number}>, to: SurfaceKind|'', bonusDice: string, line: string}}
 */
export function propagateSurfaceReaction(surfaces, { x, y, element, maxCells = 18 }) {
    const base = Array.isArray(surfaces) ? [...surfaces] : [];
    const origin = surfaceAt(base, x, y);
    if (!origin) {
        return { surfaces: base, reacted: false, affectedCells: [], to: '', bonusDice: '', line: '' };
    }
    const table = /** @type {Record<string, Record<string, {to: SurfaceKind, bonusDice: string, line: string}>>} */ (SURFACE_REACTIONS)[origin.kind];
    const reaction = table?.[String(element ?? '').toLowerCase()];
    if (!reaction) {
        return { surfaces: base, reacted: false, affectedCells: [], to: '', bonusDice: '', line: '' };
    }

    const originKind = origin.kind;
    const cap = Math.max(1, Math.min(64, Math.floor(Number(maxCells) || 18)));
    const visited = new Set([`${x},${y}`]);
    const queue = [{ x, y }];
    /** @type {Array<{x: number, y: number}>} */
    const affectedCells = [];

    while (queue.length > 0 && affectedCells.length < cap) {
        const cur = queue.shift();
        if (!cur) break;
        const tile = surfaceAt(base, cur.x, cur.y);
        if (!tile || tile.kind !== originKind) continue;
        affectedCells.push({ x: cur.x, y: cur.y });
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                const nx = cur.x + dx;
                const ny = cur.y + dy;
                const key = `${nx},${ny}`;
                if (visited.has(key)) continue;
                const nTile = surfaceAt(base, nx, ny);
                if (nTile && nTile.kind === originKind) {
                    visited.add(key);
                    queue.push({ x: nx, y: ny });
                }
            }
        }
    }

    const nextSurfaces = placeSurfacePatch(base, affectedCells, reaction.to);
    const chainNote = affectedCells.length > 1 ? ` (${affectedCells.length} casillas en cadena)` : '';
    return {
        surfaces: nextSurfaces,
        reacted: true,
        affectedCells,
        to: reaction.to,
        bonusDice: reaction.bonusDice,
        line: `${reaction.line}${chainNote}`,
    };
}

/**
 * Avanza una ronda todas las superficies activas y elimina las agotadas.
 * @param {any[]} surfaces
 * @returns {SurfaceTile[]}
 */
export function tickSurfaces(surfaces) {
    return (Array.isArray(surfaces) ? surfaces : [])
        .map(s => ({ ...s, rounds: Math.max(0, (Number(s?.rounds) || 0) - 1) }))
        .filter(s => s.rounds > 0);
}

/**
 * Efecto mecánico de pisar o permanecer sobre una superficie.
 * @param {any[]} surfaces
 * @param {number} x
 * @param {number} y
 */
export function surfaceEffectAt(surfaces, x, y) {
    const tile = surfaceAt(surfaces, x, y);
    if (!tile) return null;
    return { kind: tile.kind, ...SURFACE_KINDS[tile.kind] };
}

/**
 * Evalúa el impacto de una superficie cuando una unidad entra o inicia su turno en `(x, y)`.
 * @param {{surfaces: any[], x: number, y: number, actorName?: string}} input
 */
export function evaluateSurfaceStep({ surfaces, x, y, actorName = '' }) {
    const eff = surfaceEffectAt(surfaces, x, y);
    if (!eff) return null;
    const who = String(actorName || 'La criatura').trim();
    const parts = [];
    if (eff.damageDice) parts.push(`${eff.damageDice} ${eff.damageType || ''}`.trim());
    if (eff.healDice) parts.push(`cura ${eff.healDice}`);
    if (eff.condition && eff.saveAbility) parts.push(`Salv. ${eff.saveAbility.slice(0, 3).toUpperCase()} CD ${eff.saveDc || 10} o ${eff.condition}`);
    else if (eff.condition) parts.push(eff.condition);
    return {
        kind: eff.kind,
        label: eff.label,
        damageDice: eff.damageDice || '',
        damageType: eff.damageType || '',
        healDice: eff.healDice || '',
        condition: eff.condition || '',
        saveAbility: eff.saveAbility || '',
        saveDc: Number(eff.saveDc) || 0,
        acBonus: Number(eff.acBonus) || 0,
        obscures: Boolean(eff.obscures),
        line: parts.length > 0 ? `${who} pisa ${eff.label.toLowerCase()} (${parts.join(' · ')}).` : '',
    };
}
