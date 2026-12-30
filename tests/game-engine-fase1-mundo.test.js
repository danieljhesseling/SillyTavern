import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from '@jest/globals';
import {
    dangerLabel, normalizeRegion, readRegions, regionById, regionOf, levelWarning, describeRegion,
} from '../public/scripts/game-engine/world/regions.js';
import {
    routesOf, planTravel, reachFrom, arrivalSlot, routeTimeLabel,
} from '../public/scripts/game-engine/world/travel.js';
import { bothWays } from '../public/scripts/game-engine/campaign/campaign-import.js';
import { describeRoute } from '../public/scripts/game-engine/campaign/text-map.js';
import { mapModel, describeReach } from '../public/scripts/game-engine/world/map-layout.js';
import {
    MAX_FIGHT_STREAK, NIGHT_MULTIPLIER, normalizeSlot, encounterChance, isTrivialEncounter,
    rollRegionEncounter, buildEncounterBoard,
} from '../public/scripts/game-engine/world/encounters.js';
import { sucesoWorld, passesTriggers } from '../public/scripts/game-engine/campaign/suceso-triggers.js';
import { daysUntilRestDay, dayAgenda } from '../public/scripts/game-engine/campaign/schedule-pressure.js';
import { createSeededRandom } from '../public/scripts/game-engine/combat/seeded-random.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

describe('Fase 1 · S1.1 Regiones reales', () => {
    test('normaliza, deduce desde localizaciones y avisa del nivel', () => {
        expect(dangerLabel(0)).toBe('Tranquilo');
        expect(dangerLabel(3)).toBe('Mortal');
        const reg = normalizeRegion({ name: 'Bosque Alto', biome: 'bosque', danger: 2, levels: [4, 6] });
        expect(reg).toMatchObject({ id: 'bosque-alto', name: 'Bosque Alto', danger: 2, levels: [4, 6] });

        const list = readRegions([reg], [
            { name: 'Claro', region: 'Bosque Alto' },
            { name: 'Puerto', region: 'La Costa', biome: 'costa' },
        ]);
        expect(list).toHaveLength(2);
        expect(regionById('bosque-alto', list)?.name).toBe('Bosque Alto');
        expect(regionOf({ region: 'La Costa' }, list)?.biome).toBe('costa');
        expect(levelWarning(2, reg)).toMatch(/nivel 4–6/);
        expect(levelWarning(4, reg)).toBe('');
        expect(describeRegion(reg)).toBe('Bosque Alto · nivel 4–6 · Peligroso');
    });
});

describe('Fase 1 · S1.2 Caminos con franjas y tipos', () => {
    const locations = bothWays([
        {
            name: 'Aldea',
            routes: [
                { to: 'Torre', franjas: 1, kind: 'sendero', danger: 2 },
                { to: 'Fuerte', days: 2, kind: 'camino', danger: 1 },
            ],
        },
        { name: 'Torre', routes: [{ to: 'Fuerte', franjas: 1, kind: 'paso', danger: 3 }] },
        { name: 'Fuerte', routes: [] },
    ]);

    test('bothWays propaga franjas, kind y danger; Dijkstra prefiere 2 franjas sobre 2 días', () => {
        const back = routesOf(locations.find(l => l.name === 'Torre'));
        expect(back.find(r => r.to === 'Aldea')).toMatchObject({ franjas: 1, kind: 'sendero', danger: 2 });

        const plan = planTravel({ from: 'Aldea', to: 'Fuerte', locations });
        expect(plan.ok).toBe(true);
        expect(plan.legs).toEqual(['Torre', 'Fuerte']);
        expect(plan.franjas).toBe(2);
        expect(plan.danger).toBe(3);

        const reach = reachFrom({ from: 'Aldea', locations });
        expect(reach.Torre).toMatchObject({ reach: 'near', franjas: 1, kind: 'sendero', danger: 2 });
        expect(describeRoute({ to: 'Torre', days: 1, franjas: 1, known: true, closed: false, note: '' })).toBe('→ Torre, 1 franja');
    });

    test('calcula franja de llegada y etiquetas', () => {
        expect(arrivalSlot({ slot: 'morning', franjas: 2 })).toEqual({ slot: 'night', arrivesAtNight: true, crossesDay: false });
        expect(arrivalSlot({ slot: 'afternoon', franjas: 2 })).toEqual({ slot: 'morning', arrivesAtNight: false, crossesDay: true });
        expect(arrivalSlot({ slot: 'afternoon', days: 2 })).toEqual({ slot: 'morning', arrivesAtNight: false, crossesDay: true });
        expect(routeTimeLabel({ franjas: 2 })).toBe('2 franjas');
        expect(routeTimeLabel({ days: 3 })).toBe('3 días');
    });
});

describe('Fase 1 · S1.4 Mapa con imagen y regiones', () => {
    test('mapModel expone mapImage, regionLabels y describeReach en franjas', () => {
        const model = mapModel({
            locations: [
                { name: 'Aldea', region: 'Valle', map: { x: 20, y: 30 }, routes: [{ to: 'Ermita', franjas: 2, kind: 'sendero' }] },
                { name: 'Ermita', region: 'Valle', map: { x: 40, y: 30 }, routes: [{ to: 'Aldea', franjas: 2, kind: 'sendero' }] },
            ],
            here: 'Aldea',
            visited: ['Aldea'],
            regions: [{ id: 'valle', name: 'Valle', danger: 2, levels: [1, 3] }],
            mapImage: 'mundos/prueba/mapa.webp',
        });
        expect(model.mapImage).toBe('mundos/prueba/mapa.webp');
        expect(model.regionLabels).toHaveLength(1);
        expect(model.regionLabels?.[0]).toMatchObject({ name: 'Valle', x: 30, levels: [1, 3], danger: 2 });
        const ermita = model.places.find(p => p.name === 'Ermita');
        expect(ermita && describeReach(ermita)).toBe('A 2 franjas de camino.');
    });
});

describe('Fase 1 · S2.1 / S2.4 Encuentros y ritmo', () => {
    const region = {
        name: 'Bosque',
        biome: 'bosque',
        danger: 2,
        encounters: [
            { id: 'lobos', weight: 3, franjas: ['manana', 'tarde'], enemies: ['Lobo gris'] },
            { id: 'lobo_noche', weight: 3, franjas: ['noche'], enemies: ['Lobo Terrible'] },
            { id: 'suceso', weight: 2, suceso: 's1', label: 'Una fogata' },
        ],
    };

    test('la noche multiplica el riesgo y el sorteo es determinista', () => {
        expect(normalizeSlot('mañana')).toBe('morning');
        expect(normalizeSlot('NIGHT')).toBe('night');
        const day = encounterChance({ danger: 2, slot: 'morning', routeKind: 'camino' });
        const night = encounterChance({ danger: 2, slot: 'night', routeKind: 'camino' });
        expect(night).toBeCloseTo(day * NIGHT_MULTIPLIER, 3);

        const a = rollRegionEncounter({ region, slot: 'night', random: createSeededRandom(42) });
        const b = rollRegionEncounter({ region, slot: 'night', random: createSeededRandom(42) });
        expect(a).toEqual(b);
    });

    test('20 viajes seguidos nunca encadenan 3 peleas consecutivas (MAX_FIGHT_STREAK)', () => {
        const always = () => 0.01;
        let streak = 0;
        let maxSeen = 0;
        for (let i = 0; i < 20; i++) {
            const res = rollRegionEncounter({ region, slot: 'morning', streak, random: always });
            streak = res.streak;
            if (streak > maxSeen) maxSeen = streak;
        }
        expect(maxSeen).toBeLessThanOrEqual(MAX_FIGHT_STREAK);
    });

    test('detecta encuentros triviales y genera tablero con salida', () => {
        const bestiary = [{ name: 'Lobo gris', cr: 0.25 }, { name: 'Lobo Terrible', cr: 1 }];
        expect(isTrivialEncounter({ enemies: ['Lobo gris'], bestiary, partyLevel: 4 })).toBe(true);
        expect(isTrivialEncounter({ enemies: ['Lobo Terrible'], bestiary, partyLevel: 2 })).toBe(false);

        const board = buildEncounterBoard({ enemies: ['Lobo gris'], biome: 'bosque', random: createSeededRandom(7) });
        expect(board.map.some(row => row.includes('x'))).toBe(true);
    });
});

describe('Fase 1 · S2.2 y E9.1 Sucesos por región/franja y agenda orgánica', () => {
    test('passesTriggers respeta when.region y when.franja en español e inglés', () => {
        const world = sucesoWorld({ here: 'Vallaki', region: 'El Valle Central', slot: 'night' });
        expect(passesTriggers({ when: { region: 'el valle central', franja: 'noche' } }, world)).toBe(true);
        expect(passesTriggers({ when: { region: 'El Valle Central', franja: 'morning' } }, world)).toBe(false);
        expect(passesTriggers({ when: { region: 'Río Luna' } }, world)).toBe(false);
    });

    test('daysUntilRestDay y dayAgenda avisan con concisión', () => {
        expect(daysUntilRestDay(7)).toBe(0);
        expect(daysUntilRestDay(6)).toBe(1);
        const agenda = dayAgenda({
            calendar: { day: 6, slotIndex: 1, slots: [{ id: 'morning', label: 'Mañana', advancesDay: false }, { id: 'afternoon', label: 'Tarde', advancesDay: false }, { id: 'night', label: 'Noche', advancesDay: true }] },
            place: 'Vallaki',
            services: ['tienda', 'herreria'],
            festival: { day: 7, name: 'Festival del Sol' },
            billDue: 7,
            bill: 50,
            purse: 20,
        });
        expect(agenda.urgent).toBe(true);
        expect(agenda.lines.some(l => l.includes('noche'))).toBe(true);
        expect(agenda.lines.some(l => l.includes('descanso'))).toBe(true);
        expect(agenda.lines.some(l => l.includes('Festival del Sol'))).toBe(true);
        expect(agenda.lines.some(l => l.includes('os falta oro'))).toBe(true);
    });
});

describe('Fase 1 · S1.6 / S2.6 Barovia en strahd.pack.json', () => {
    test('tiene 7 regiones con encuentros de día y noche, 14 coordenadas y enemigos válidos', () => {
        const pack = JSON.parse(readFileSync(join(ROOT, 'public', 'mundos', 'strahd.pack.json'), 'utf8'));
        expect(pack.world.regions).toHaveLength(7);
        const bestiary = new Set(pack.bestiary.map(b => String(b.name).toLowerCase()));
        for (const loc of pack.locations) {
            expect(Number.isFinite(loc.map?.x)).toBe(true);
            expect(Number.isFinite(loc.map?.y)).toBe(true);
        }
        for (const reg of pack.world.regions) {
            const hasDay = reg.encounters.some(e => e.franjas?.includes('manana') || e.franjas?.includes('tarde'));
            const hasNight = reg.encounters.some(e => e.franjas?.includes('noche'));
            expect(hasDay).toBe(true);
            expect(hasNight).toBe(true);
            for (const enc of reg.encounters) {
                for (const enemy of enc.enemies ?? []) {
                    expect(bestiary.has(String(enemy).toLowerCase())).toBe(true);
                }
            }
        }
    });
});
