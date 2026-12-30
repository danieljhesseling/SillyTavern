/**
 * Pruebas unitarias de Fase 3: estados mutables de localización (`location-states.js`),
 * relojes medidos y noticias habladas (`factions.js`), hilos paralelos y sugerencia
 * (`parallel-threads.js` + `plot.js`), sorteo Tarokka (`world-draws.js`), enemigo cazador
 * (`hunter.js`), nuevos conjuros/habilidades (`compendio/`), combos elementales (`tags.js`),
 * acciones legendarias (`legendary-actions.js`) y VFX de combate (`fx.js`).
 */

import fs from 'node:fs';
import { describe, test, expect } from '@jest/globals';
import {
    normalizeLocationStates, setLocationState, applyLocationState, stateBackdropFor, matchStateForFactionOutcome,
} from '../public/scripts/game-engine/world/location-states.js';
import { activeFactionClocks, spokenFactionNews, MAX_ACTIVE_CLOCKS } from '../public/scripts/game-engine/campaign/factions.js';
import { readThreads, openThreads, companionSuggestion } from '../public/scripts/game-engine/campaign/parallel-threads.js';
import { readPlot, hasDeadline, STORY_DEADLINES } from '../public/scripts/game-engine/campaign/plot.js';
import { normalizeDraws, rollWorldDraws, drawCardFor } from '../public/scripts/game-engine/world/world-draws.js';
import { normalizeHunter, advanceHunter, markHunterDefeated } from '../public/scripts/game-engine/world/hunter.js';
import { comboFor } from '../public/scripts/game-engine/rules/tags.js';
import {
    isLegendaryBoss, initLegendaryPool, rechargeLegendary, pickLegendaryAction, LEGENDARY_ACTIONS_DEFAULT,
} from '../public/scripts/game-engine/combat/legendary-actions.js';
import { validateBattery } from '../public/scripts/game-engine/compendio/compendio.js';
import { validateSpells } from '../public/scripts/game-engine/rules/spell-catalogue.js';
import { pushFx, fxBusy } from '../public/scripts/game-engine/ui/combat-vtt/fx.js';

const read = (/** @type {string} */ p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));

describe('Fase 3 · Estados mutables de localización (S3, MG1)', () => {
    const baseLoc = {
        name: 'Ciudad de Vallaki',
        description: 'Un pueblo tenso con festivales obligatorios.',
        services: ['posada', 'tienda', 'herreria'],
        danger: 1,
        states: [
            {
                id: 'tomada-strahd',
                label: 'Bajo control del conde',
                description: 'Las puertas cierran al ocaso y patrullan engendros.',
                art: 'sitios/vallaki-noche.png',
                servicesAdd: ['templo'],
                servicesRemove: ['tienda'],
                dangerDelta: 2,
                when: { faction: 'la-corte-de-strahd', goalKind: 'controlar' },
            },
        ],
    };

    test('aplica descripción, servicios, peligro y variante gráfica sin mutar el original', () => {
        expect(normalizeLocationStates(baseLoc.states)).toHaveLength(1);
        const stateMap = setLocationState({}, 'Ciudad de Vallaki', 'tomada-strahd', 12, 'reloj lleno');
        const effective = applyLocationState(baseLoc, stateMap);
        expect(effective.activeState).toEqual({ id: 'tomada-strahd', label: 'Bajo control del conde' });
        expect(effective.services).toEqual(['posada', 'herreria', 'templo']);
        expect(effective.danger).toBe(3);
        expect(stateBackdropFor(baseLoc, stateMap)).toBe('sitios/vallaki-noche.png');
        // Inmutable
        expect(baseLoc.services).toEqual(['posada', 'tienda', 'herreria']);
        expect(baseLoc.danger).toBe(1);
        // Empareja resultado de facción
        expect(matchStateForFactionOutcome({ location: baseLoc, factionId: 'la-corte-de-strahd', goalKind: 'controlar' })?.id)
            .toBe('tomada-strahd');
    });
});

describe('Fase 3 · Facciones medidas (G3.1)', () => {
    test('activeFactionClocks limita a 3 relojes activos ordenados por progreso y excluye terminados', () => {
        const factions = [
            { id: 'a', name: 'A', goal: { kind: 'controlar', target: 'X', at: 1, of: 6 } },
            { id: 'b', name: 'B', goal: { kind: 'conquistar', target: 'Y', at: 5, of: 6 } },
            { id: 'c', name: 'C', goal: { kind: 'destruir', target: 'Z', at: 3, of: 6 } },
            { id: 'd', name: 'D', goal: { kind: 'recuperar', target: 'W', at: 4, of: 6 } },
            { id: 'e', name: 'E', goal: { kind: 'encontrar', target: 'K', at: 6, of: 6, done: true } },
        ];
        const top = activeFactionClocks(factions);
        expect(top).toHaveLength(MAX_ACTIVE_CLOCKS);
        expect(top.map(f => f.id)).toEqual(['b', 'd', 'c']);
    });

    test('spokenFactionNews convierte un suceso en voz directa', () => {
        const line = spokenFactionNews({ kind: 'cumple', note: 'La guardia cerró el puente' }, 'Giles');
        expect(line).toMatch(/Giles/);
        expect(line).toMatch(/La guardia cerró el puente/);
    });
});

describe('Fase 3 · Hilos paralelos, hitos ancla y sugerencia (S4, G6.3)', () => {
    const plot = readPlot({
        title: 'Valle de sombras',
        milestones: [
            { id: 'm1', act: 1, title: 'Ir a Vallaki', hint: 'Busca al barón', thread: 'principal', anchor: true, within: 5, opens: { kind: 'start' }, asks: { kind: 'arrive', place: 'Vallaki' } },
            { id: 'm2', act: 1, title: 'La bodega', hint: 'Ayuda a los Martikov', thread: 'bodega', opens: { kind: 'start' }, asks: { kind: 'arrive', place: 'Bodega' } },
        ],
    });

    test('agrupa hilos paralelos y protege hitos anchor de caducar', () => {
        expect(readThreads(plot).map(t => t.id)).toEqual(['principal', 'bodega']);
        const open = openThreads(plot, { open: ['m1', 'm2'] });
        expect(open).toHaveLength(2);
        const prev = STORY_DEADLINES.on;
        STORY_DEADLINES.on = true;
        try {
            expect(hasDeadline(plot?.milestones[0])).toBe(false);
        } finally {
            STORY_DEADLINES.on = prev;
        }
    });

    test('companionSuggestion sugiere retomar el hito ancla si hay ramas paralelas o estancamiento', () => {
        const lead = companionSuggestion({
            plot,
            state: { open: ['m1', 'm2'] },
            here: 'Barovia',
            companions: [{ name: 'Nerea', dead: false }],
            day: 5,
            lastAdvanceDay: 1,
        });
        expect(lead?.speaker).toBe('Nerea');
        expect(lead?.place).toBe('Vallaki');
        expect(lead?.line).toMatch(/Vallaki/);
    });
});

describe('Fase 3 · Sorteo Tarokka (S6) y Cazador (S7) + Strahd', () => {
    const strahd = read('../public/mundos/strahd.pack.json');

    test('rollWorldDraws es determinista y evita repetir lugares en Strahd', () => {
        const specs = normalizeDraws(strahd.world.draws);
        expect(specs.length).toBe(3);
        const a = rollWorldDraws({ draws: specs, seed: 'tarokka-1' });
        const b = rollWorldDraws({ draws: specs, seed: 'tarokka-1' });
        expect(a).toEqual(b);
        const places = Object.values(a.picks).map(p => p.place).filter(Boolean);
        expect(new Set(places).size).toBe(places.length);
        expect(drawCardFor(a, 'espada-del-sol')?.item).toBe('Espada del Sol');
    });

    test('advanceHunter acumula presión (doble de noche), da presagio, embosca y respeta defeated', () => {
        const hunter = normalizeHunter(strahd.world.hunter);
        expect(hunter?.name).toBe('Strahd von Zarovich');
        expect(strahd.bestiary.some((/** @type {any} */ b) => b.name === hunter?.enemyName)).toBe(true);

        let st = { pressure: 0, lastSeenDay: 0, sightings: 0, defeated: false, lastPlace: '' };
        // Día 3 de noche en El Valle Central -> +2 presión
        const r1 = advanceHunter({ hunter, state: st, day: 3, place: 'Vallaki', region: 'El Valle Central', slot: 'night', random: () => 0 });
        expect(r1.pressure).toBe(2);
        const r2 = advanceHunter({ hunter, state: r1.state, day: 4, place: 'Vallaki', region: 'El Valle Central', slot: 'night', random: () => 0 });
        expect(r2.kind).toBe('omen');
        expect(r2.line).toBeTruthy();
        const r3 = advanceHunter({ hunter, state: r2.state, day: 5, place: 'Vallaki', region: 'El Valle Central', slot: 'night', random: () => 0 });
        expect(r3.kind).toBe('ambush');
        expect(r3.enemyName).toBe('Strahd von Zarovich');
        const dead = markHunterDefeated(r3.state, 6);
        expect(advanceHunter({ hunter, state: dead, day: 7, place: 'Vallaki', region: 'El Valle Central', slot: 'night' }).kind).toBe('none');
    });
});

describe('Fase 3 · Mejora de combate: conjuros, habilidades, combos, legendarias y VFX', () => {
    test('conjuros.json y habilidades.json pasan validación y traen las novedades', () => {
        const conjuros = read('../public/compendio/conjuros.json');
        const habilidades = read('../public/compendio/habilidades.json');
        const classes = read('../public/compendio/clases.json').rows;
        const bestiary = read('../public/compendio/bestiario.json').rows;
        expect(validateBattery('conjuros', conjuros)).toEqual([]);
        expect(validateSpells(conjuros.rows, {
            classIds: classes.map((/** @type {any} */ c) => c.id),
            creatureIds: bestiary.map((/** @type {any} */ b) => b.id),
        })).toEqual([]);
        expect(conjuros.rows.some((/** @type {any} */ s) => s.id === 'conj-cono-frio')).toBe(true);
        expect(conjuros.rows.some((/** @type {any} */ s) => s.id === 'conj-golpe-flamigero')).toBe(true);

        expect(validateBattery('habilidades', habilidades)).toEqual([]);
        expect(habilidades.rows.some((/** @type {any} */ h) => h.id === 'hab-zarpazo-salvaje')).toBe(true);
        expect(habilidades.rows.some((/** @type {any} */ h) => h.id === 'hab-destello-solar')).toBe(true);
    });

    test('los 5 nuevos combos elementales disparan daño extra y título', () => {
        expect(comboFor({ element: 'trueno', standingOn: 'water' })?.title).toBe('¡Electrocución!');
        expect(comboFor({ element: 'fuego', conditions: ['Poisoned'] })?.bonusDamage).toBe('2d6');
        expect(comboFor({ element: 'frio', conditions: ['Bleeding'] })?.title).toBe('¡Fractura helada!');
        expect(comboFor({ element: 'luz', conditions: ['Frightened'] })?.title).toBe('¡Purificación!');
        expect(comboFor({ element: 'fuego', standingOn: 'brush' })?.title).toBe('¡Llamarada!');
    });

    test('acciones legendarias para jefes épicos (CR >= 5 o legendary)', () => {
        expect(isLegendaryBoss({ name: 'Goblin', boss: false, cr: 1 })).toBe(false);
        const boss = { name: 'Strahd', boss: true, cr: 6, currentHp: 80 };
        expect(isLegendaryBoss(boss)).toBe(true);
        const pool = initLegendaryPool(boss);
        expect(pool?.max).toBe(LEGENDARY_ACTIONS_DEFAULT);
        const picked = pickLegendaryAction({ boss, pool, targets: [{ name: 'Kael', hp: 30 }], random: () => 0 });
        expect(picked?.action.id).toBe('golpe_rapido');
        expect(picked?.nextPool.left).toBe(LEGENDARY_ACTIONS_DEFAULT - 1);
        expect(rechargeLegendary(picked?.nextPool ?? null)?.left).toBe(LEGENDARY_ACTIONS_DEFAULT);
    });

    test('fx.js acepta pasos aoe, combo y legendary sin fallar sin DOM', () => {
        expect(() => {
            pushFx({ kind: 'aoe', cells: [{ x: 1, y: 1 }, { x: 2, y: 1 }], element: 'fuego' });
            pushFx({ kind: 'combo', tokenId: -1, title: '¡Deflagración!', element: 'fuego' });
            pushFx({ kind: 'legendary', tokenId: -1, actionName: 'Golpe súbito' });
        }).not.toThrow();
        expect(typeof fxBusy()).toBe('boolean');
    });
});
