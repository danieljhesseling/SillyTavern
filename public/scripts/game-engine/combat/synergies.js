/**
 * Oleada C5 (wiki/ROADMAP_TABLEROS_COMBATE.md) — Sinergias elementales, línea de tiro táctica
 * y preferencias de reacción del jugador (estilo BG3 / Solasta).
 *
 * Puro: sin DOM ni efectos secundarios.
 */

import { getCell, getCoverBonus } from '../board/terrain.js';
import { hasLineOfSight, getCoverAlongLine } from '../board/line-of-sight.js';
import { isHigh } from '../board/heights.js';
import { surfaceAt } from '../board/surfaces.js';

/** Políticas soportadas para disparar reacciones del jugador. */
export const REACTION_POLICIES = ['auto', 'ask', 'off'];

/** Tipos de reacción configurables por el jugador. */
export const REACTION_KINDS = ['shield', 'counterspell', 'opportunity', 'intercept'];

/** Catálogo legible de sinergias elementales/tácticas. */
export const ELEMENTAL_SYNERGIES = {
    wet_conduct: { id: 'wet_conduct', label: 'Mojado ×1.5', multiplier: 1.5, description: 'Rayo, trueno o frío sobre un objetivo mojado.' },
    oil_ignite: { id: 'oil_ignite', label: 'Aceitado ×1.5', multiplier: 1.5, description: 'Fuego sobre un objetivo cubierto de aceite.' },
    frozen_shatter: { id: 'frozen_shatter', label: 'Quebrado ×1.25', multiplier: 1.25, description: 'Daño contundente o trueno sobre hielo.' },
};

/** @param {any} conds */
const hasCond = (conds, pattern) =>
    (Array.isArray(conds) ? conds : []).some(c => pattern.test(String(c ?? '').toLowerCase()));

/**
 * Evalúa sinergias elementales y de estado entre atacante, objetivo, terreno y clima.
 *
 * @param {Object} [input]
 * @param {any} [input.attacker]
 * @param {any} [input.target]
 * @param {string} [input.damageType]
 * @param {number} [input.distanceFeet]
 * @param {any[]} [input.surfaces]
 * @param {any} [input.terrain]
 * @param {string} [input.weather]
 * @returns {{multiplier: number, bonusEdge: 'advantage'|'disadvantage'|'', tags: string[], summary: string}}
 */
export function evaluateTacticalSynergy({
    attacker = null,
    target = null,
    damageType = '',
    distanceFeet = 5,
    surfaces = [],
    terrain = null,
    weather = '',
} = {}) {
    void attacker;
    const tx = Math.trunc(Number(target?.gridX ?? target?.mapPosition?.gridX) || 0);
    const ty = Math.trunc(Number(target?.gridY ?? target?.mapPosition?.gridY) || 0);
    const dt = String(damageType ?? '').trim().toLowerCase();
    const conds = target?.activeConditions ?? [];
    const surf = surfaceAt(surfaces, tx, ty);
    const cell = terrain ? getCell(terrain, tx, ty) : { type: 'floor' };
    const wetWeather = /lluvia|tormenta|aguacero|rain|storm/.test(String(weather ?? '').toLowerCase());

    const isWet = surf?.kind === 'agua'
        || surf?.kind === 'agua_electrificada'
        || cell.type === 'water'
        || wetWeather
        || hasCond(conds, /mojad|wet|empapad/);
    const isOiled = surf?.kind === 'aceite' || hasCond(conds, /aceit|oil/);
    const isIced = surf?.kind === 'hielo' || cell.type === 'ice' || hasCond(conds, /congel|frozen|helad/);
    const isProne = hasCond(conds, /prone|derribad|tumbad/);

    let multiplier = 1;
    /** @type {string[]} */
    const tags = [];
    /** @type {'advantage'|'disadvantage'|''} */
    let bonusEdge = '';

    if (isWet && /rayo|lightning|trueno|thunder|frio|frío|cold/.test(dt)) {
        multiplier = Math.max(multiplier, ELEMENTAL_SYNERGIES.wet_conduct.multiplier);
        tags.push(ELEMENTAL_SYNERGIES.wet_conduct.label);
    }
    if (isOiled && /fuego|fire/.test(dt)) {
        multiplier = Math.max(multiplier, ELEMENTAL_SYNERGIES.oil_ignite.multiplier);
        tags.push(ELEMENTAL_SYNERGIES.oil_ignite.label);
    }
    if (isIced && /contundent|bludgeon|trueno|thunder/.test(dt)) {
        multiplier = Math.max(multiplier, ELEMENTAL_SYNERGIES.frozen_shatter.multiplier);
        tags.push(ELEMENTAL_SYNERGIES.frozen_shatter.label);
    }

    if (isProne) {
        if (Number(distanceFeet) <= 5) {
            bonusEdge = 'advantage';
            tags.push('Derribado (ventaja)');
        } else {
            bonusEdge = 'disadvantage';
            tags.push('Derribado (desventaja)');
        }
    }

    return {
        multiplier,
        bonusEdge,
        tags,
        summary: tags.join(' · '),
    };
}

/**
 * Evalúa la línea de tiro táctica entre dos casillas: visibilidad, cobertura, altura y distancia.
 *
 * @param {{from: {x: number, y: number}, to: {x: number, y: number}, terrain: any, elevation?: any}} input
 */
export function evaluateLineOfFire({ from, to, terrain, elevation = null }) {
    void elevation;
    const fx = Math.trunc(Number(from?.x) || 0);
    const fy = Math.trunc(Number(from?.y) || 0);
    const tx = Math.trunc(Number(to?.x) || 0);
    const ty = Math.trunc(Number(to?.y) || 0);
    const distanceFeet = Math.max(Math.abs(fx - tx), Math.abs(fy - ty)) * 5;
    const clear = terrain ? hasLineOfSight(terrain, fx, fy, tx, ty) : true;
    const lineCover = terrain ? getCoverAlongLine(terrain, fx, fy, tx, ty, getCoverBonus) : 0;
    const tileCover = terrain ? getCoverBonus(terrain, tx, ty) : 0;
    const coverBonus = Math.max(lineCover, tileCover);
    const highGround = Boolean(terrain && isHigh(terrain, fx, fy) && !isHigh(terrain, tx, ty));
    const coverLabel = coverBonus >= 5 ? '¾ cobertura (+5 CA)' : coverBonus >= 2 ? '½ cobertura (+2 CA)' : '';

    const parts = [`${distanceFeet} pies`];
    if (!clear) parts.push('Sin línea de visión');
    if (coverLabel) parts.push(coverLabel);
    if (highGround) parts.push('+Altura');

    return {
        clear,
        coverBonus,
        coverLabel,
        highGround,
        distanceFeet,
        summary: parts.join(' · '),
    };
}

/**
 * Normaliza las preferencias de reacción del jugador.
 * @param {any} raw
 * @returns {{policy: 'auto'|'ask'|'off', enabled: Record<string, boolean>}}
 */
export function normalizeReactionPrefs(raw) {
    const policy = REACTION_POLICIES.includes(String(raw?.policy))
        ? /** @type {'auto'|'ask'|'off'} */ (raw.policy)
        : 'auto';
    /** @type {Record<string, boolean>} */
    const enabled = {};
    for (const kind of REACTION_KINDS) {
        enabled[kind] = raw?.enabled?.[kind] === undefined ? true : Boolean(raw.enabled[kind]);
    }
    return { policy, enabled };
}

/**
 * Decide si una reacción debe dispararse según las preferencias configuradas por el jugador.
 * @param {any} prefs
 * @param {string} kind
 * @returns {boolean}
 */
export function shouldTriggerReaction(prefs, kind) {
    const norm = normalizeReactionPrefs(prefs);
    if (norm.policy === 'off') return false;
    if (norm.enabled[kind] === false) return false;
    return true;
}
