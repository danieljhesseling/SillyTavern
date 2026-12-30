/**
 * Sorteo del mundo / lectura de cartas Tarokka (S6 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Permite que una campaña declare `world.draws[]` (p. ej., los 3 tesoros y el aliado de
 * Strahd) para que dos partidas nunca repitan el mismo reparto. El sorteo es determinista
 * con la semilla de la partida (`createSeededRandom(derive(seed, 'draws', ...))`).
 *
 * Puro: sin DOM ni estado compartido.
 */

import { createSeededRandom } from '../combat/seeded-random.js';
import { derive, cleanSeed } from '../campaign/seed.js';

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * @typedef {Object} DrawOption
 * @property {string} id
 * @property {string} card
 * @property {string} label
 * @property {string} place
 * @property {string} npc
 * @property {string} item
 * @property {string} note
 */

/**
 * @typedef {Object} DrawSpec
 * @property {string} id
 * @property {string} name
 * @property {string} deck
 * @property {DrawOption[]} options
 */

/**
 * Normaliza la lista `world.draws[]`.
 *
 * @param {any} raw
 * @returns {DrawSpec[]}
 */
export function normalizeDraws(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter(item => item && typeof item === 'object' && Array.isArray(item.options) && item.options.length > 0)
        .map((item, idx) => ({
            id: text(item.id) || `draw_${idx + 1}`,
            name: text(item.name) || `Carta ${idx + 1}`,
            deck: text(item.deck) || 'destino',
            options: item.options
                .filter((/** @type {any} */ opt) => opt && typeof opt === 'object')
                .map((/** @type {any} */ opt, /** @type {number} */ oIdx) => ({
                    id: text(opt.id) || `opt_${oIdx + 1}`,
                    card: text(opt.card) || text(opt.label) || `Carta ${oIdx + 1}`,
                    label: text(opt.label) || text(opt.card),
                    place: text(opt.place),
                    npc: text(opt.npc),
                    item: text(opt.item),
                    note: text(opt.note),
                })),
        }));
}

/**
 * Sortea una carta por cada entrada de `draws`, evitando repetir `place` cuando haya opciones
 * suficientes. 100 % determinista para la misma semilla.
 *
 * @param {{draws: any[], seed?: string}} input
 * @returns {{seed: string, picks: Record<string, DrawOption & {drawName: string}>, reading: string[]}}
 */
export function rollWorldDraws({ draws, seed = 'mundo' }) {
    const specs = normalizeDraws(draws);
    const clean = cleanSeed(seed) || 'mundo';
    /** @type {Record<string, DrawOption & {drawName: string}>} */
    const picks = {};
    /** @type {string[]} */
    const reading = [];
    const usedPlaces = new Set();

    for (const spec of specs) {
        const rng = createSeededRandom(derive(clean, 'draws', spec.id));
        const fresh = spec.options.filter(opt => !opt.place || !usedPlaces.has(opt.place.toLowerCase()));
        const pool = fresh.length > 0 ? fresh : spec.options;
        const chosen = pool[Math.floor(rng() * pool.length) % pool.length];
        if (!chosen) continue;
        if (chosen.place) usedPlaces.add(chosen.place.toLowerCase());
        picks[spec.id] = { ...chosen, drawName: spec.name };
        const where = chosen.place ? ` en ${chosen.place}` : '';
        const who = chosen.npc ? ` junto a ${chosen.npc}` : '';
        reading.push(`${spec.name} — «${chosen.card}»: ${chosen.note || `${chosen.label}${where}${who}.`}`);
    }

    return { seed: clean, picks, reading };
}

/**
 * Lee con tolerancia el sorteo guardado en `chat_metadata.worldDraws`.
 *
 * @param {any} raw
 * @returns {{seed: string, picks: Record<string, DrawOption & {drawName: string}>, reading: string[]}|null}
 */
export function readWorldDraws(raw) {
    if (!raw || typeof raw !== 'object' || !raw.picks || typeof raw.picks !== 'object') return null;
    return {
        seed: text(raw.seed),
        picks: raw.picks,
        reading: Array.isArray(raw.reading) ? raw.reading.map(text).filter(Boolean) : [],
    };
}

/**
 * Devuelve la carta sorteada para un `drawId`, o `null`.
 *
 * @param {any} drawn
 * @param {string} drawId
 * @returns {(DrawOption & {drawName: string})|null}
 */
export function drawCardFor(drawn, drawId) {
    const read = readWorldDraws(drawn);
    return read?.picks?.[text(drawId)] ?? null;
}
