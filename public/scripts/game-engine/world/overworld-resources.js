/**
 * Recursos Territoriales Finitos con Respawn en el Overworld (`overworld-resources.js`).
 *
 * Cada tipo de terreno ofrece únicamente los recursos propios de su bioma (no madera en sierra
 * rocosa ni piedra en llanura abierta). Cada casilla tiene cargas limitadas (`maxUses`) y, al
 * agotarse, necesita `respawnDays` días de juego para regenerarse.
 *
 * Se guarda dentro de `state.tileNodes["x,y"]` en `OVERWORLD_STATE_KEY` (sin claves nuevas).
 * Puro y determinista: sin DOM ni guardado.
 */

import { BIOME_NODES } from '../campaign/survival-resources.js';

/** Especificación de recolección finita por tipo de terreno. */
export const TERRAIN_HARVEST_SPEC = Object.freeze({
    camino: { maxUses: 0, respawnDays: 0, nodeIds: [], reason: 'En un camino transitado no hay recursos silvestres.' },
    agua: { maxUses: 0, respawnDays: 0, nodeIds: [], reason: 'Aguas profundas: no se puede recolectar aquí.' },
    bosque: { maxUses: 3, respawnDays: 4, nodeIds: ['talar_pino', 'arbustos_bosque', 'caza_bosque'], reason: '' },
    montana: { maxUses: 2, respawnDays: 5, nodeIds: ['veta_montana', 'veta_plata'], reason: '' },
    llanura: { maxUses: 2, respawnDays: 3, nodeIds: ['bayas_camino', 'caza_camino'], reason: '' },
    pantano: { maxUses: 2, respawnDays: 3, nodeIds: ['hierbas_pantano', 'pesca_pantano', 'turba_pantano'], reason: '' },
    costa: { maxUses: 2, respawnDays: 3, nodeIds: ['pesca_costa', 'madera_deriva', 'roca_acantilado'], reason: '' },
    nieve: { maxUses: 2, respawnDays: 5, nodeIds: ['hielo_cristal', 'madera_helada', 'caza_nieve'], reason: '' },
    desierto: { maxUses: 2, respawnDays: 4, nodeIds: ['oasis_desierto', 'dunas_roca', 'caza_desierto'], reason: '' },
});

/** @type {Map<string, any>} */
const NODE_INDEX = new Map(
    Object.values(BIOME_NODES)
        .flat()
        .map(node => [node.id, node]),
);

/** @param {number} x @param {number} y */
const cellKey = (x, y) => `${x},${y}`;

/**
 * Consulta qué recursos hay en una casilla del Overworld, cuántas cargas quedan y cuándo reaparecen.
 *
 * @param {Object} input
 * @param {any} input.state
 * @param {number} input.x
 * @param {number} input.y
 * @param {number} [input.day]
 * @returns {{terrainId: string, canGather: boolean, usesLeft: number, maxUses: number, respawnDays: number, daysUntilRespawn: number, nodes: any[], reason: string}}
 */
export function tileResourceStatus({ state, x, y, day = 1 }) {
    const cx = Math.floor(Number(x) || 0);
    const cy = Math.floor(Number(y) || 0);
    const today = Math.max(1, Math.floor(Number(day) || 1));
    const terrainId = String(state?.tiles?.[cy]?.[cx] ?? 'llanura');
    const isTown = (state?.pois ?? []).some((/** @type {any} */ p) => p && p.x === cx && p.y === cy && p.kind === 'pueblo');
    if (isTown) {
        return {
            terrainId,
            canGather: false,
            usesLeft: 0,
            maxUses: 0,
            respawnDays: 0,
            daysUntilRespawn: 0,
            nodes: [],
            reason: 'En un asentamiento no se recolectan recursos silvestres.',
        };
    }

    const spec = TERRAIN_HARVEST_SPEC[/** @type {keyof typeof TERRAIN_HARVEST_SPEC} */ (terrainId)] ?? TERRAIN_HARVEST_SPEC.llanura;
    if (spec.maxUses <= 0) {
        return {
            terrainId,
            canGather: false,
            usesLeft: 0,
            maxUses: 0,
            respawnDays: 0,
            daysUntilRespawn: 0,
            nodes: [],
            reason: spec.reason || 'No hay recursos recolectables en esta casilla.',
        };
    }

    const stored = state?.tileNodes?.[cellKey(cx, cy)] ?? null;
    const depletedDay = Math.max(0, Math.floor(Number(stored?.depletedDay) || 0));
    let usesLeft = stored && Number.isFinite(Number(stored.usesLeft))
        ? Math.max(0, Math.min(spec.maxUses, Math.floor(Number(stored.usesLeft))))
        : spec.maxUses;
    let daysUntilRespawn = 0;

    if (usesLeft <= 0 && depletedDay > 0) {
        const elapsed = today - depletedDay;
        if (elapsed >= spec.respawnDays) {
            usesLeft = spec.maxUses;
        } else {
            daysUntilRespawn = Math.max(1, spec.respawnDays - Math.max(0, elapsed));
        }
    }

    const nodes = spec.nodeIds.map(id => NODE_INDEX.get(id)).filter(Boolean);
    return {
        terrainId,
        canGather: usesLeft > 0 && nodes.length > 0,
        usesLeft,
        maxUses: spec.maxUses,
        respawnDays: spec.respawnDays,
        daysUntilRespawn,
        nodes,
        reason: usesLeft <= 0 ? `Agotado aquí · reaparece en ${daysUntilRespawn} día${daysUntilRespawn === 1 ? '' : 's'}.` : '',
    };
}

/**
 * Descuenta 1 carga de recolección de una casilla y fija `depletedDay` cuando se agota.
 *
 * @param {Object} input
 * @param {any} input.state
 * @param {number} input.x
 * @param {number} input.y
 * @param {number} [input.day]
 * @returns {any}
 */
export function consumeTileHarvest({ state, x, y, day = 1 }) {
    const cx = Math.floor(Number(x) || 0);
    const cy = Math.floor(Number(y) || 0);
    const today = Math.max(1, Math.floor(Number(day) || 1));
    const status = tileResourceStatus({ state, x: cx, y: cy, day: today });
    if (status.maxUses <= 0 || status.usesLeft <= 0) return state;

    const nextUses = Math.max(0, status.usesLeft - 1);
    const tileNodes = { ...(state?.tileNodes ?? {}) };
    tileNodes[cellKey(cx, cy)] = {
        usesLeft: nextUses,
        depletedDay: nextUses <= 0 ? today : 0,
    };
    return { ...state, tileNodes };
}
