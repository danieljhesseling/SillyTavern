import { jest } from '@jest/globals';
import {
    OPEN_WORLD_SIZES, ARCHETYPE_HUNTERS, generateProceduralCompanionArcs, generateOpenWorld,
} from '../public/scripts/game-engine/world-builder/open-world-generator.js';
import { WORLD_ARCHETYPES } from '../public/scripts/game-engine/world-builder/procedural-world.js';
import {
    validateUnifiedGemContract, gemOpenWorldContractMarkdown, UNIFIED_GEM_CONTRACT,
} from '../public/scripts/game-engine/campaign/schema-mundo.js';
import { buildCampaignPackSchema } from '../public/scripts/game-engine/campaign/campaign-pack-schema.js';
import { normalizePack, validatePack } from '../public/scripts/game-engine/campaign/campaign-pack.js';
import { importPack } from '../public/scripts/game-engine/campaign/campaign-importer.js';
import { buildEditorModel, applyEditorModel } from '../public/scripts/game-engine/campaign/campaign-editor.js';
import { analyzeRegionCurve } from '../public/scripts/game-engine/campaign/level-curve.js';
import { checkWorldDensity } from '../public/scripts/game-engine/campaign/world-density.js';
import { checkCompanionStories } from '../public/scripts/game-engine/campaign/companion-stories.js';
import { rollWorldDraws } from '../public/scripts/game-engine/world/world-draws.js';
import { advanceHunter } from '../public/scripts/game-engine/world/hunter.js';
import { applyLocationState } from '../public/scripts/game-engine/world/location-states.js';
import { evaluateBoardRules } from '../public/scripts/game-engine/board/board-rules.js';
import { normalizeFloors } from '../public/scripts/game-engine/board/multi-floor.js';
import { createSeededRandom } from '../public/scripts/game-engine/combat/seeded-random.js';

function isConnected(locations) {
    if (locations.length <= 1) return true;
    const adj = new Map(locations.map(l => [l.name, new Set()]));
    for (const loc of locations) {
        for (const r of loc.routes ?? []) {
            if (adj.has(r.to)) {
                adj.get(loc.name).add(r.to);
                adj.get(r.to).add(loc.name);
            }
        }
    }
    const seen = new Set();
    const stack = [locations[0].name];
    while (stack.length) {
        const cur = stack.pop();
        if (seen.has(cur)) continue;
        seen.add(cur);
        for (const next of adj.get(cur) ?? []) {
            if (!seen.has(next)) stack.push(next);
        }
    }
    return seen.size === locations.length;
}

describe('Fase 5 · K9 Contrato único de ambos Gems', () => {
    test('el esquema completo expone todas las claves de UNIFIED_GEM_CONTRACT', () => {
        const schema = buildCampaignPackSchema();
        const report = validateUnifiedGemContract(schema);
        expect(report.ok).toBe(true);
        expect(report.missing).toEqual([]);
        expect(report.sections).toEqual(expect.arrayContaining(['world', 'locations', 'sucesos', 'boards']));
    });

    test('gemOpenWorldContractMarkdown incluye todas las secciones clave', () => {
        const md = gemOpenWorldContractMarkdown();
        for (const key of Object.keys(UNIFIED_GEM_CONTRACT)) {
            expect(md).toContain(key);
        }
    });
});

describe('Fase 5 · G4 Generador de Mundo Abierto', () => {
    test('genera paquetes válidos en los 5 arquetipos y 3 tamaños', () => {
        for (const arch of Object.keys(WORLD_ARCHETYPES)) {
            for (const size of Object.keys(OPEN_WORLD_SIZES)) {
                const { pack, summary } = generateOpenWorld({
                    name: `Test ${arch} ${size}`,
                    archetype: arch,
                    size,
                    seed: `semilla-${arch}-${size}`,
                });
                const { pack: norm } = normalizePack(pack);
                const report = validatePack(norm);
                expect(report.errors).toEqual([]);
                expect(report.ok).toBe(true);
                expect(norm.world.mode).toBe('abierto');
                expect(norm.locations).toHaveLength(OPEN_WORLD_SIZES[size].locations);
                expect(norm.world.regions).toHaveLength(OPEN_WORLD_SIZES[size].regions);
                expect(norm.confidants).toHaveLength(OPEN_WORLD_SIZES[size].confidants);
                expect(norm.world.draws).toHaveLength(3);
                expect(norm.bestiary.some(b => b.name === norm.world.hunter.enemyName)).toBe(true);
                expect(isConnected(norm.locations)).toBe(true);
                expect(summary.hunter).toBe(ARCHETYPE_HUNTERS[arch].name);
            }
        }
    });

    test('es determinista con la misma semilla y varía con semillas distintas', () => {
        const a = generateOpenWorld({ name: 'Mismo', archetype: 'terror', size: 'mediano', seed: 'abc-123' });
        const b = generateOpenWorld({ name: 'Mismo', archetype: 'terror', size: 'mediano', seed: 'abc-123' });
        const c = generateOpenWorld({ name: 'Mismo', archetype: 'terror', size: 'mediano', seed: 'xyz-999' });
        expect(a.pack).toEqual(b.pack);
        expect(a.pack.npcs.map(n => n.name)).not.toEqual(c.pack.npcs.map(n => n.name));
    });

    test('incluye mazmorra multipiso con floors[] y reglas declarativas rules[]', () => {
        const { pack } = generateOpenWorld({ name: 'Sombra Alta', archetype: 'misterio', size: 'mediano', seed: 'mazmorra-1' });
        const dungeonBoard = pack.boards.find(b => Array.isArray(b.floors) && b.floors.length >= 2);
        expect(dungeonBoard).toBeDefined();
        expect(Array.isArray(dungeonBoard.rules) && dungeonBoard.rules.length > 0).toBe(true);
    });
});

describe('Fase 5 · G2 Arcos personales, romances y gancho del héroe', () => {
    test('genera romances completos y misiones personales sin avisos de checkCompanionStories', () => {
        const locs = [{ name: 'Villa Uno' }, { name: 'Ruina Dos' }, { name: 'Cruce Tres' }];
        const confs = [
            { id: 'aria', name: 'Aria Mora', gender: 'Mujer', className: 'Pícaro' },
            { id: 'bram', name: 'Bram Soto', gender: 'Hombre', className: 'Guerrero' },
        ];
        const { confidants, dialogues } = generateProceduralCompanionArcs({
            archetype: 'intriga',
            locations: locs,
            confidants: confs,
            random: createSeededRandom('g2-arcs'),
        });
        expect(confidants).toHaveLength(2);
        expect(dialogues).toHaveLength(2);
        const warnings = checkCompanionStories({ confidants });
        expect(warnings).toEqual([]);
    });

    test('teje el trasfondo del héroe en el hito ancla inicial (G2.3)', () => {
        const { pack } = generateOpenWorld({
            name: 'Tierras de Prueba',
            archetype: 'frontera',
            size: 'pequeno',
            seed: 'hook-1',
            hero: { name: 'Kael', background: 'soldado' },
        });
        const anchor = pack.plot.milestones.find(m => m.anchor);
        expect(anchor).toBeDefined();
        expect(anchor.hint).toMatch(/soldado/i);
        expect(anchor.hint).toContain('Kael');
    });
});

describe('Fase 5 · S10 Pestaña Mundo del editor de campañas', () => {
    test('no contamina mundos guiados antiguos sin worldMode', () => {
        const legacy = { displayName: 'Clásica', genre: 'Fantasía', description: 'Un pueblo.', locationMaps: [] };
        const model = buildEditorModel(legacy, {});
        expect(model.world.mode).toBe('guiado');
        const next = applyEditorModel(legacy, model);
        expect(next.worldMode).toBeUndefined();
    });

    test('edita modo, mapa, regiones, cazador y sorteo preservando encounters y omens', () => {
        const meta = {
            displayName: 'Barovia Libre',
            worldMode: 'semiabierto',
            worldMapImage: 'mundos/strahd/mapas/barovia.webp',
            regions: [{
                id: 'valle',
                name: 'Valle Bajo',
                biome: 'bosque',
                danger: 1,
                levels: [1, 3],
                description: 'Niebla.',
                encounters: [{ id: 'e1', enemies: ['Lobo'] }],
            }],
            hunter: {
                name: 'El Cazador',
                title: 'Sombra',
                enemyName: 'Lobo',
                cadenceDays: 3,
                maxPressure: 5,
                regions: ['Valle Bajo'],
                omens: ['Un aullido lejano.'],
            },
            worldDraws: [{ id: 'd1', name: 'Destino', deck: 'Tarokka', options: [{ card: 'La Torre', label: 'En el alto.' }] }],
        };
        const model = buildEditorModel(meta, {});
        model.world.mode = 'abierto';
        model.world.regions[0].danger = 2;
        model.world.hunter.maxPressure = 7;

        const applied = applyEditorModel(meta, model);
        expect(applied.worldMode).toBe('abierto');
        expect(applied.worldMapImage).toBe('mundos/strahd/mapas/barovia.webp');
        expect(applied.regions[0].danger).toBe(2);
        expect(applied.regions[0].encounters).toEqual([{ id: 'e1', enemies: ['Lobo'] }]);
        expect(applied.hunter.maxPressure).toBe(7);
        expect(applied.hunter.omens).toEqual(['Un aullido lejano.']);
        expect(applied.worldDraws).toHaveLength(1);
    });
});

describe('Fase 5 · S11 Prueba de fuego (segunda campaña grande sin tocar el motor)', () => {
    test('La Marca de Ceniza atraviesa todo el pipeline del motor sin lógica hardcodeada', async () => {
        const { pack } = generateOpenWorld({
            name: 'La Marca de Ceniza',
            archetype: 'guerra',
            size: 'grande',
            seed: 'marca-ceniza-s11',
            hero: { name: 'Vera', background: 'noble' },
        });
        const { pack: norm } = normalizePack(pack);
        const validation = validatePack(norm);
        expect(validation.ok).toBe(true);
        expect(validation.errors).toEqual([]);

        // Curva de niveles y densidad
        const curve = analyzeRegionCurve({ ...norm, regions: norm.world.regions });
        expect(curve.regions.length).toBe(4);
        const density = checkWorldDensity({ ...norm, plot: norm.plot });
        expect(density.counts.length).toBeGreaterThan(0);

        // Sorteo del mundo, cazador, estado mutable, plantas y reglas de tablero
        const draws = rollWorldDraws({ draws: norm.world.draws, seed: 'marca-ceniza-s11' });
        expect(Object.keys(draws)).toHaveLength(3);

        const hunterStep = advanceHunter({
            hunter: norm.world.hunter,
            state: null,
            day: 5,
            region: norm.world.regions[0].name,
            random: () => 0.2,
        });
        expect(hunterStep.state.pressure).toBeGreaterThan(0);

        const settlement = norm.locations.find(l => Array.isArray(l.states) && l.states.length > 0);
        const mutated = applyLocationState(settlement, { [settlement.name]: { id: 'asediado', day: 2 } });
        expect(mutated.activeState.label).toBe('Asediado');

        const dungeonBoard = norm.boards.find(b => Array.isArray(b.floors));
        const floors = normalizeFloors({ boards: dungeonBoard.floors });
        expect(floors).toHaveLength(2);
        const ruleEval = evaluateBoardRules({ rules: dungeonBoard.rules, round: 3, trigger: 'round_end' });
        expect(ruleEval.effects.length).toBeGreaterThan(0);

        // Importación completa con stores en memoria
        const store = new Map();
        const createWorld = jest.fn(async (name) => { store.set(name, { metadata: {}, entries: {} }); return true; });
        const loadWorld = jest.fn(async (name) => store.get(name));
        const saveWorld = jest.fn(async (name, data) => { store.set(name, data); });
        let uidSeq = 1;
        const createEntry = jest.fn((name, data) => {
            const uid = String(uidSeq++);
            const entry = { uid, key: [], comment: '', content: '', group: '', dndData: {} };
            data.entries[uid] = entry;
            return entry;
        });

        const imported = await importPack({
            pack: norm,
            worldName: 'La Marca de Ceniza',
            party: [],
            createWorld,
            loadWorld,
            saveWorld,
            createEntry,
        });
        expect(imported.counts.boards).toBe(2);
        const savedMeta = store.get('La Marca de Ceniza').metadata;
        expect(savedMeta.worldMode).toBe('abierto');
        expect(savedMeta.regions).toHaveLength(4);
        expect(savedMeta.hunter.name).toBe('El Capitán de Hierro');
        expect(savedMeta.worldDraws).toHaveLength(3);
        const importedDungeon = savedMeta.locationMaps.flatMap(l => l.boards).find(b => Array.isArray(b.floors));
        expect(importedDungeon.floors).toHaveLength(2);
        expect(importedDungeon.rules).toHaveLength(1);
    });
});
