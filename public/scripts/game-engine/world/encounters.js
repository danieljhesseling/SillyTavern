/**
 * Encuentros por región, franja y estación (S2.1, S2.4 de wiki/ROADMAP_MUNDO_SEMIABIERTO_STRAHD.md).
 *
 * Viajar por un mundo semiabierto o abierto tiene riesgo real: de día se puede, de noche da miedo.
 * El ritmo evita la fatiga (`MAX_FIGHT_STREAK = 2`, G6.1): tras dos peleas seguidas en el camino,
 * lo siguiente es un suceso o un respiro, nunca una tercera emboscada consecutiva.
 *
 * Puro: recibe la región, la ruta, la franja, la estación y una función `random`, y devuelve el
 * encuentro decidido o un tablero generado con salida (`x`).
 */

import { openInSeason } from './seasons.js';
import { generateBoard } from '../world-builder/dungeon-generator.js';

/** Probabilidad base de encuentro por peligro (0 tranquilo, 1 vigilado, 2 peligroso, 3 mortal). */
export const ENCOUNTER_CHANCE = /** @type {readonly [number, number, number, number]} */ ([0.05, 0.2, 0.4, 0.6]);

/** Multiplicador de riesgo al viajar o acampar de noche. */
export const NIGHT_MULTIPLIER = 1.6;

/** Máximo de peleas de camino seguidas sin un suceso o respiro (G6.1 / S2.4). */
export const MAX_FIGHT_STREAK = 2;

/** Alias de franjas horarias (castellano/inglés, sin tildes). */
export const SLOT_ALIASES = /** @type {Record<string, 'morning'|'afternoon'|'night'>} */ ({
    manana: 'morning',
    morning: 'morning',
    tarde: 'afternoon',
    afternoon: 'afternoon',
    noche: 'night',
    night: 'night',
});

const KIND_RISK = /** @type {Record<string, number>} */ ({
    camino: 0.75,
    sendero: 1,
    rio: 0.9,
    paso: 1.2,
    campo_traviesa: 1.35,
});

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string} */
const plain = (value) => text(value).toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Normaliza una franja del día (`mañana`/`morning`, `tarde`/`afternoon`, `noche`/`night`).
 *
 * @param {any} raw
 * @returns {'morning'|'afternoon'|'night'|''}
 */
export function normalizeSlot(raw) {
    return SLOT_ALIASES[plain(raw)] ?? '';
}

/**
 * @typedef {Object} RegionEncounterRow
 * @property {string} id
 * @property {number} weight
 * @property {string[]} franjas
 * @property {string[]} seasons
 * @property {string[]} enemies
 * @property {string} suceso
 * @property {string} label
 */

/**
 * Normaliza una fila de la tabla de encuentros de una región.
 *
 * @param {any} raw
 * @param {number} [index]
 * @returns {RegionEncounterRow}
 */
export function normalizeRegionEncounter(raw, index = 0) {
    return {
        id: text(raw?.id) || `enc_${index + 1}`,
        weight: Math.max(1, Math.floor(Number(raw?.weight) || 1)),
        franjas: (Array.isArray(raw?.franjas) ? raw.franjas : []).map(normalizeSlot).filter(Boolean),
        seasons: (Array.isArray(raw?.seasons) ? raw.seasons : []).map(text).filter(Boolean),
        enemies: (Array.isArray(raw?.enemies) ? raw.enemies : []).map(text).filter(Boolean),
        suceso: text(raw?.suceso),
        label: text(raw?.label),
    };
}

/**
 * Probabilidad efectiva de encuentro según peligro, franja y tipo de camino.
 *
 * @param {{danger?: number|null, slot?: string, routeKind?: string, chancePenalty?: number}} [input]
 * @returns {number}
 */
export function encounterChance({ danger = 1, slot = 'morning', routeKind = '', chancePenalty = 0 } = {}) {
    const level = danger !== null && danger !== undefined && Number.isFinite(Number(danger))
        ? Math.max(0, Math.min(3, Math.round(Number(danger))))
        : 1;
    const base = ENCOUNTER_CHANCE[level];
    const kindMult = KIND_RISK[plain(routeKind)] ?? 1;
    const nightMult = normalizeSlot(slot) === 'night' ? NIGHT_MULTIPLIER : 1;
    const penalty = Math.max(0, Math.min(0.5, Number(chancePenalty) || 0));
    return Math.round(Math.max(0, Math.min(0.9, base * kindMult * nightMult - penalty)) * 1000) / 1000;
}

/**
 * Si un encuentro es claramente trivial para el nivel del grupo (para resolverlo rápido, E7.2).
 *
 * @param {{enemies?: string[], bestiary?: any[], partyLevel?: number}} input
 * @returns {boolean}
 */
export function isTrivialEncounter({ enemies = [], bestiary = [], partyLevel = 1 } = {}) {
    const list = (Array.isArray(enemies) ? enemies : []).map(plain).filter(Boolean);
    if (list.length === 0 || list.length > 3) return false;
    const level = Math.max(1, Math.floor(Number(partyLevel) || 1));
    const maxAllowed = Math.max(0.25, level - 2);
    const byName = new Map((Array.isArray(bestiary) ? bestiary : []).map(b => [plain(b?.name), Number(b?.cr)]));
    let maxCr = 0;
    for (const name of list) {
        const cr = byName.get(name);
        if (cr === undefined || !Number.isFinite(cr)) return false;
        if (cr > maxCr) maxCr = cr;
    }
    return maxCr <= maxAllowed;
}

/**
 * Sortea un encuentro de camino para la región, franja y estación actual.
 *
 * @param {Object} input
 * @param {any} input.region
 * @param {any} [input.route]
 * @param {string} [input.slot]
 * @param {string} [input.season]
 * @param {number} [input.partyLevel]
 * @param {any[]} [input.bestiary]
 * @param {number} [input.streak] Peleas seguidas acumuladas.
 * @param {number} [input.chancePenalty] Reducción por red de batidores (`company-investments.js`).
 * @param {() => number} [input.random]
 * @returns {{kind: 'none'|'suceso'|'fight', streak: number, chance: number, respite: boolean, sucesoId?: string, label?: string, enemies?: string[], biome?: string, trivial?: boolean}}
 */
export function rollRegionEncounter({
    region, route = null, slot = 'morning', season = '', partyLevel = 1, bestiary = [], streak = 0, chancePenalty = 0, random = Math.random,
}) {
    const rows = (Array.isArray(region?.encounters) ? region.encounters : [])
        .filter(Boolean)
        .map((row, idx) => normalizeRegionEncounter(row, idx));
    if (rows.length === 0) return { kind: 'none', streak: 0, chance: 0, respite: false };

    const nowSlot = normalizeSlot(slot);
    const pool = rows.filter(row => {
        if (row.franjas.length > 0 && nowSlot && !row.franjas.includes(nowSlot)) return false;
        if (row.seasons.length > 0 && text(season) && !openInSeason(row.seasons, season)) return false;
        return row.enemies.length > 0 || Boolean(row.suceso);
    });
    if (pool.length === 0) return { kind: 'none', streak: 0, chance: 0, respite: false };

    const danger = route?.danger !== null && route?.danger !== undefined ? route.danger : (region?.danger ?? 1);
    const chance = encounterChance({ danger, slot: nowSlot || 'morning', routeKind: route?.kind ?? '', chancePenalty });
    const needRespite = Math.max(0, Math.floor(Number(streak) || 0)) >= MAX_FIGHT_STREAK;
    const candidates = needRespite ? pool.filter(r => Boolean(r.suceso) && r.enemies.length === 0) : pool;
    if (candidates.length === 0) return { kind: 'none', streak: 0, chance, respite: needRespite };

    if (random() >= chance) return { kind: 'none', streak: 0, chance, respite: false };

    const totalWeight = candidates.reduce((sum, r) => sum + r.weight, 0);
    let pick = random() * totalWeight;
    let chosen = candidates[candidates.length - 1];
    for (const row of candidates) {
        pick -= row.weight;
        if (pick < 0) {
            chosen = row;
            break;
        }
    }

    if (chosen.suceso && (needRespite || chosen.enemies.length === 0)) {
        return { kind: 'suceso', sucesoId: chosen.suceso, label: chosen.label, streak: 0, chance, respite: needRespite };
    }
    return {
        kind: 'fight',
        enemies: [...chosen.enemies],
        label: chosen.label || chosen.enemies.join(', '),
        biome: text(region?.biome) || 'exterior',
        trivial: isTrivialEncounter({ enemies: chosen.enemies, bestiary, partyLevel }),
        streak: Math.max(0, Math.floor(Number(streak) || 0)) + 1,
        chance,
        respite: false,
    };
}

/**
 * Construye un tablero táctico de camino para un encuentro, asegurando al menos una salida (`x`).
 *
 * @param {Object} input
 * @param {string[]} input.enemies
 * @param {string} [input.biome]
 * @param {string} [input.name]
 * @param {() => number} [input.random]
 * @param {number} [input.partySize]
 * @returns {{name: string, biome: string, map: string[], partyStart: Array<{x: number, y: number}>, enemies: Array<{name: string, x: number, y: number}>}}
 */
export function buildEncounterBoard({ enemies = [], biome = 'exterior', name = 'Encuentro en el camino', random = Math.random, partySize = 4 }) {
    const cleanBiome = text(biome) || 'exterior';
    const shape = /bosque|exterior|pantano|wilderness|camp/.test(plain(cleanBiome)) ? 'camp' : 'rooms';
    const generated = generateBoard({
        random,
        size: 'medium',
        shape,
        bestiary: enemies,
        partySize: Math.max(1, partySize),
    });
    const map = generated.map.map(row => String(row));
    if (!map.some(row => row.includes('x')) && map.length > 2) {
        const y = map.length - 2;
        const x = map[y].indexOf('.');
        if (x >= 0) map[y] = `${map[y].slice(0, x)}x${map[y].slice(x + 1)}`;
    }
    return {
        name: text(name) || 'Encuentro en el camino',
        biome: cleanBiome,
        map,
        partyStart: generated.partyStart ?? [],
        enemies: generated.enemies ?? [],
    };
}
