/**
 * Acciones legendarias para jefes épicos (S7 + mejora de combate de Fase 3).
 *
 * Al final del turno de cada héroe, un jefe legendario vivo con puntos restantes puede
 * ejecutar una acción rápida (golpe rápido, paso sombrío u onda de terror) para que el
 * combate final no se reduzca a rodearle y golpear.
 *
 * Puro: decide qué acción sale y actualiza el contador. Quien llama resuelve y anima.
 */

/** Puntos legendarios por ronda por defecto. */
export const LEGENDARY_ACTIONS_DEFAULT = 3;

/**
 * @typedef {Object} LegendaryAction
 * @property {string} id
 * @property {string} name
 * @property {number} cost
 * @property {'attack'|'step'|'fear'} kind
 * @property {string} line
 */

/** Catálogo base de acciones legendarias para jefes épicos. @type {LegendaryAction[]} */
export const DEFAULT_LEGENDARY_ACTIONS = [
    {
        id: 'golpe_rapido',
        name: 'Golpe súbito',
        cost: 1,
        kind: 'attack',
        line: 'aprovecha un resquicio y lanza un golpe fulminante.',
    },
    {
        id: 'paso_sombrio',
        name: 'Paso sombrío',
        cost: 1,
        kind: 'step',
        line: 'se desvanece entre sombras y reaparece mejor situado.',
    },
    {
        id: 'onda_terror',
        name: 'Presencia aterradora',
        cost: 2,
        kind: 'fear',
        line: 'desata una oleada de pavor que hiela la sangre del grupo.',
    },
];

/**
 * Si un enemigo cuenta como jefe legendario.
 *
 * @param {any} enemy
 * @returns {boolean}
 */
export function isLegendaryBoss(enemy) {
    if (!enemy || typeof enemy !== 'object') return false;
    if (enemy.legendary === true) return true;
    if (Array.isArray(enemy.legendaryActions) && enemy.legendaryActions.length > 0) return true;
    return Boolean(enemy.boss) && (Number(enemy.cr) || 0) >= 5;
}

/**
 * Inicializa la reserva de acciones legendarias de un jefe.
 *
 * @param {any} enemy
 * @returns {{max: number, left: number, actions: LegendaryAction[]}|null}
 */
export function initLegendaryPool(enemy) {
    if (!isLegendaryBoss(enemy)) return null;
    const max = Math.max(1, Math.floor(Number(enemy.legendaryCount) || LEGENDARY_ACTIONS_DEFAULT));
    const custom = Array.isArray(enemy.legendaryActions) && enemy.legendaryActions.length > 0
        ? enemy.legendaryActions.filter((/** @type {any} */ a) => a && a.name)
        : DEFAULT_LEGENDARY_ACTIONS;
    return { max, left: max, actions: custom };
}

/**
 * Recarga la reserva al comenzar el turno del jefe.
 *
 * @param {{max: number, left: number, actions: LegendaryAction[]}|null} pool
 * @returns {{max: number, left: number, actions: LegendaryAction[]}|null}
 */
export function rechargeLegendary(pool) {
    if (!pool) return null;
    return { ...pool, left: pool.max };
}

/**
 * Elige una acción legendaria asequible al terminar el turno de un jugador.
 *
 * @param {Object} input
 * @param {any} input.boss
 * @param {{max: number, left: number, actions: LegendaryAction[]}|null} input.pool
 * @param {any[]} [input.targets] Héroes vivos.
 * @param {() => number} [input.random]
 * @returns {{action: LegendaryAction, target: any|null, nextPool: {max: number, left: number, actions: LegendaryAction[]}, line: string}|null}
 */
export function pickLegendaryAction({ boss, pool, targets = [], random = Math.random }) {
    if (!boss || (Number(boss.currentHp) || 0) <= 0 || !pool || pool.left <= 0) return null;
    const affordable = pool.actions.filter(a => Math.max(1, Number(a.cost) || 1) <= pool.left);
    if (affordable.length === 0) return null;

    const rng = typeof random === 'function' ? random : () => 0.5;
    const action = affordable[Math.floor(rng() * affordable.length) % affordable.length];
    const alive = (Array.isArray(targets) ? targets : []).filter(t => t && !t.dead && (Number(t.hp) || 0) > 0);
    const target = action.kind === 'step' || alive.length === 0
        ? null
        : alive[Math.floor(rng() * alive.length) % alive.length];

    const cost = Math.max(1, Number(action.cost) || 1);
    const nextPool = { ...pool, left: Math.max(0, pool.left - cost) };
    const name = String(boss.name ?? 'El jefe');
    return {
        action,
        target,
        nextPool,
        line: `${name} usa ${action.name}: ${action.line}`,
    };
}
