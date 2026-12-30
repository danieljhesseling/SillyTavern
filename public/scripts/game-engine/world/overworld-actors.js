/**
 * Actores Móviles en el Overworld (Pilar SK1.3 · `overworld-actors.js`).
 *
 * Caravanas mercantes, patrullas de la guardia, bandidos, alfas de caza y el Cazador de la
 * campaña se desplazan por el mapa cada vez que camina el grupo.
 *
 * Puro y determinista: sin DOM ni guardado.
 */

import { createSeededRandom } from '../combat/seeded-random.js';
import { OVERWORLD_TERRAINS } from './overworld-grid.js';

/** Tipos de actores móviles del mapa. */
export const ACTOR_KINDS = Object.freeze({
    caravana: { id: 'caravana', label: 'Caravana mercante', disposition: 'friendly', icon: 'fa-wagon-covered', fallbackIcon: 'fa-cart-flatbed', color: '#86efac' },
    patrulla: { id: 'patrulla', label: 'Patrulla local', disposition: 'neutral', icon: 'fa-shield-halved', fallbackIcon: 'fa-shield-halved', color: '#93c5fd' },
    bandidos: { id: 'bandidos', label: 'Partida de bandidos', disposition: 'hostile', icon: 'fa-skull', fallbackIcon: 'fa-skull', color: '#fca5a5' },
    alfa: { id: 'alfa', label: 'Monstruo alfa', disposition: 'hostile', icon: 'fa-dragon', fallbackIcon: 'fa-dragon', color: '#f59e0b' },
    cazador: { id: 'cazador', label: 'Cazador', disposition: 'hostile', icon: 'fa-eye', fallbackIcon: 'fa-eye', color: '#ef4444' },
});

/**
 * Siembra actores móviles transitables alejados de la posición inicial del grupo.
 *
 * @param {{state: any, seed?: string, hunter?: any, count?: number}} input
 */
export function spawnOverworldActors({ state, seed = 'actores', hunter = null, count = 6 }) {
    if (!state?.tiles) return [];
    const rng = createSeededRandom(`actors-${seed}`);
    const w = state.width;
    const h = state.height;
    const px = state.partyPos?.x ?? 0;
    const py = state.partyPos?.y ?? 0;

    const pool = /** @type {Array<keyof typeof ACTOR_KINDS>} */ (['caravana', 'patrulla', 'bandidos', 'bandidos', 'alfa', 'caravana']);
    /** @type {any[]} */
    const actors = [];

    const pickSpot = (minDist = 3) => {
        for (let t = 0; t < 60; t++) {
            const x = 1 + Math.floor(rng() * (w - 2));
            const y = 1 + Math.floor(rng() * (h - 2));
            const tile = OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (state.tiles[y][x])];
            if (!tile?.passable) continue;
            if (Math.max(Math.abs(x - px), Math.abs(y - py)) < minDist) continue;
            if (actors.some(a => a.x === x && a.y === y)) continue;
            return { x, y };
        }
        return null;
    };

    const total = Math.max(2, Math.min(10, Math.floor(Number(count) || 6)));
    for (let i = 0; i < total; i++) {
        const spot = pickSpot(3);
        if (!spot) break;
        const kindId = pool[i % pool.length];
        const spec = ACTOR_KINDS[kindId];
        actors.push({
            id: `act-${i}`,
            kind: kindId,
            name: spec.label,
            disposition: spec.disposition,
            icon: spec.fallbackIcon,
            color: spec.color,
            x: spot.x,
            y: spot.y,
            cr: kindId === 'alfa' ? 6 : kindId === 'bandidos' ? 3 : 2,
        });
    }

    if (hunter?.name) {
        const spot = pickSpot(4);
        if (spot) {
            actors.push({
                id: 'act-hunter',
                kind: 'cazador',
                name: String(hunter.name),
                disposition: 'hostile',
                icon: 'fa-eye',
                color: '#ef4444',
                x: spot.x,
                y: spot.y,
                cr: Math.max(5, Number(hunter.cr) || 8),
            });
        }
    }

    return actors;
}

/**
 * Avanza cada actor móvil 1 casilla válida y devuelve los que están cerca del grupo (distancia ≤ 1).
 *
 * @param {{state: any, actors: any[], random?: () => number}} input
 */
export function stepOverworldActors({ state, actors, random = Math.random }) {
    if (!state?.tiles || !Array.isArray(actors)) return { actors: [], nearby: [], caught: [] };
    const px = state.partyPos?.x ?? 0;
    const py = state.partyPos?.y ?? 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]];

    const nextActors = actors.map(actor => {
        if (!actor) return actor;
        const options = dirs
            .map(([dx, dy]) => ({ x: actor.x + dx, y: actor.y + dy }))
            .filter(pos => pos.x >= 0 && pos.y >= 0 && pos.x < state.width && pos.y < state.height)
            .filter(pos => OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (state.tiles[pos.y][pos.x])]?.passable);
        if (options.length === 0) return actor;

        const distNow = Math.max(Math.abs(actor.x - px), Math.abs(actor.y - py));
        if (actor.disposition === 'hostile' && distNow >= 1 && distNow <= 3) {
            options.sort((a, b) => Math.max(Math.abs(a.x - px), Math.abs(a.y - py)) - Math.max(Math.abs(b.x - px), Math.abs(b.y - py)));
            return { ...actor, x: options[0].x, y: options[0].y };
        }
        if (actor.disposition !== 'hostile') {
            const roads = options.filter(pos => state.tiles[pos.y][pos.x] === 'camino');
            if (roads.length > 0 && random() < 0.7) {
                const chosen = roads[Math.floor(random() * roads.length) % roads.length];
                return { ...actor, x: chosen.x, y: chosen.y };
            }
        }
        const chosen = options[Math.floor(random() * options.length) % options.length];
        return { ...actor, x: chosen.x, y: chosen.y };
    });

    const nearby = nextActors.filter(a => a && Math.max(Math.abs(a.x - px), Math.abs(a.y - py)) <= 1);
    const caught = nextActors.filter(a => a && a.disposition === 'hostile' && a.x === px && a.y === py);
    return { actors: nextActors, nearby, caught };
}
