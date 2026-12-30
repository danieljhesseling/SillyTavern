/**
 * Pruebas unitarias de Fase 4 + mejora UX de avisos/toasts:
 * - Filtrado inteligente de toasts (`notices.js`) y asides de la novela visual (`vn-aside.js`).
 * - Mazmorras multipiso persistentes (`multi-floor.js`, `S5`).
 * - Curva de niveles 1–10 por regiones (`level-curve.js`, `S8`).
 * - Reglas declarativas de tablero (`board-rules.js`, `B6`).
 * - Crónica unificada (`chronicle.js`, `T8`).
 * - Diffs y poda para guardado ligero (`save-diff.js`, `S9`).
 */

import fs from 'node:fs';
import { describe, test, expect } from '@jest/globals';
import { shouldShowToast } from '../public/scripts/game-engine/ui/shell/notices.js';
import { filterInterestingAsides } from '../public/scripts/game-engine/ui/vn-aside.js';
import {
    normalizeFloors, floorTransition, floorKey, snapshotFloorState, applyFloorState,
} from '../public/scripts/game-engine/board/multi-floor.js';
import { analyzeRegionCurve } from '../public/scripts/game-engine/campaign/level-curve.js';
import { normalizeBoardRules, evaluateBoardRules } from '../public/scripts/game-engine/board/board-rules.js';
import { unifiedChronicle } from '../public/scripts/game-engine/campaign/chronicle.js';
import {
    computeStateDiff, applyStateDiff, pruneMetadataForSave, estimateSaveSizeBytes, MAX_SAVE_BYTES,
} from '../public/scripts/game-engine/campaign/save-diff.js';

const read = (/** @type {string} */ p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));

describe('MG3 · Filtrado inteligente de toasts y asides de novela visual', () => {
    test('shouldShowToast suprime consejos/guardados rutinarios y deja eventos interesantes', () => {
        expect(shouldShowToast({ kind: 'info', title: 'Consejo', message: 'Queda apuntado en el Diario.' })).toBe(false);
        expect(shouldShowToast({ kind: 'info', title: 'Guardado', message: 'Partida guardada.' })).toBe(false);
        expect(shouldShowToast({ kind: 'info', title: 'Aviso', message: 'Sin novedades.' })).toBe(false);
        expect(shouldShowToast({ kind: 'warning', title: 'Peligro', message: 'Noche fría.' })).toBe(true);
        expect(shouldShowToast({ kind: 'error', title: 'Error', message: 'Algo falló.' })).toBe(true);
        expect(shouldShowToast({ kind: 'success', title: 'Encargo', message: 'Cumplido.' })).toBe(true);
        expect(shouldShowToast({ kind: 'info', title: 'Nuevo sitio', message: 'Descubristeis el Molino.' })).toBe(true);
        expect(shouldShowToast({ kind: 'info', title: 'Charla', message: '<button class="gs-talk-listen">Escuchar</button>' })).toBe(true);
    });

    test('filterInterestingAsides elimina logs mecánicos de combate y deduplica hasta 2 líneas', () => {
        const raw = [
            { kind: 'note', text: 'test ataca a Ratero del muelle. Saca un 17 contra una defensa de 11. Acierta. El golpe hace 7 de daño. Ratero del muelle cae derrotado.' },
            { kind: 'note', text: 'Cumplido: parar al ratero antes de la ronda 4.' },
            { kind: 'note', text: 'Objetivos cumplidos.' },
            { kind: 'note', text: 'Se abre un paso hacia los muelles.' },
            { kind: 'note', text: 'Se abre un paso hacia los muelles.' },
        ];
        const kept = filterInterestingAsides(raw, 2);
        expect(kept.map(l => l.text)).toEqual([
            'Cumplido: parar al ratero antes de la ronda 4.',
            'Se abre un paso hacia los muelles.',
        ]);
    });
});

describe('Fase 4 · Mazmorras multipiso persistentes (S5)', () => {
    const floor1 = {
        name: 'Planta 1',
        floor: 1,
        next: 'Planta 2',
        gridWidth: 40,
        gridHeight: 30,
        terrain: { cells: { '5,5': { type: 'stairs' }, '2,2': { type: 'chest' }, '3,2': { type: 'door', open: false, locked: true } } },
        enemyPlacements: [{ name: 'Zombi', x: 4, y: 4 }, { name: 'Vampiro', x: 8, y: 8 }],
        shortcuts: [{ id: 'atajo-cripta', fromCell: { x: 1, y: 1 }, toBoard: 'Planta 2', toCell: { x: 2, y: 2 }, requires: 'llave' }],
    };
    const floor2 = { name: 'Planta 2', floor: 2, up: 'Planta 1', terrain: { cells: { '2,2': { type: 'stairs' } } } };

    test('normalizeFloors y floorTransition gestionan escaleras y atajos', () => {
        const floors = normalizeFloors({ boards: [floor2, floor1] });
        expect(floors.map(f => f.name)).toEqual(['Planta 1', 'Planta 2']);
        expect(floorTransition({ board: floor1, boards: floors, cell: { x: 5, y: 5 } })?.direction).toBe('down');
        expect(floorTransition({ board: floor1, boards: floors, cell: { x: 1, y: 1 }, unlockedShortcuts: [] })).toBeNull();
        expect(floorTransition({ board: floor1, boards: floors, cell: { x: 1, y: 1 }, unlockedShortcuts: ['atajo-cripta'] })?.direction).toBe('shortcut');
        expect(floorTransition({ board: floor2, boards: floors, cell: { x: 2, y: 2 } })?.direction).toBe('up');
    });

    test('snapshotFloorState y applyFloorState persisten derrotados, cofres, puertas y niebla', () => {
        const mem = snapshotFloorState({
            memory: {},
            locationName: 'Ravenloft',
            boardName: 'Planta 1',
            defeated: ['Zombi'],
            openedChests: ['2,2'],
            openedDoors: ['3,2'],
            fog: { '4,4': true },
            day: 5,
        });
        const applied = applyFloorState(floor1, mem[floorKey('Ravenloft', 'Planta 1')]);
        expect(applied.enemyPlacements.map((/** @type {any} */ e) => e.name)).toEqual(['Vampiro']);
        expect(applied.terrain.cells['2,2'].type).toBe('floor');
        expect(applied.terrain.cells['3,2'].open).toBe(true);
        expect(applied.fog.explored['4,4']).toBe(true);
        // Original intacto
        expect(floor1.enemyPlacements).toHaveLength(2);
    });
});

describe('Fase 4 · Curva 1–10 (S8) y Reglas Declarativas (B6)', () => {
    test('analyzeRegionCurve evalúa Strahd y detecta saltos bruscos de nivel', () => {
        const strahd = read('../public/mundos/strahd.pack.json');
        const res = analyzeRegionCurve(strahd);
        expect(res.regions.length).toBeGreaterThanOrEqual(5);
        expect(res.summary).toMatch(/Curva/);

        const gapped = analyzeRegionCurve({
            world: {
                regions: [
                    { name: 'Inicio', levels: [1, 2], danger: 0 },
                    { name: 'Abismo', levels: [7, 10], danger: 3 },
                ],
            },
        });
        expect(gapped.ok).toBe(false);
        expect(gapped.gaps.length).toBe(1);
    });

    test('board-rules dispara por everyRounds y respeta once', () => {
        const rules = normalizeBoardRules([
            { id: 'gas', kind: 'hazard_round', trigger: 'round_start', everyRounds: 2, damage: '1d4', line: 'Sube vapor tóxico.' },
            { id: 'olada', kind: 'reinforcement', trigger: 'round_start', everyRounds: 1, once: true, spawn: ['Zombi'], line: 'Llegan refuerzos.' },
        ]);
        const r1 = evaluateBoardRules({ rules, round: 1, trigger: 'round_start', fired: [] });
        expect(r1.effects.map(e => e.id)).toEqual(['olada']);
        const r2 = evaluateBoardRules({ rules, round: 2, trigger: 'round_start', fired: r1.fired });
        expect(r2.effects.map(e => e.id)).toEqual(['gas']);
    });
});

describe('Fase 4 · Crónica unificada (T8) y guardado ligero (S9)', () => {
    test('unifiedChronicle reúne todas las fuentes y deduplica', () => {
        const list = unifiedChronicle({
            chat: [
                { mes: '🗺️ [HILO] Llegasteis a Vallaki.' },
                { mes: '⚔️ [COMBAT] Test golpea a lobo.' },
            ],
            deeds: [{ day: 2, text: 'Salvasteis al molinero.' }],
            secrets: { known: { Giles: { day: 3, secret: 'Guarda la llave.' } } },
            locationStates: { Vallaki: { id: 'asediada', day: 4, reason: 'Bajo asedio' } },
            worldDraws: { reading: ['La Espada del Sol está en la Torre.'] },
            hunterState: { sightings: 2, lastSeenDay: 5, lastPlace: 'Krezk', defeated: false },
        });
        const sources = new Set(list.map(i => i.source));
        expect(sources).toEqual(new Set(['chat', 'deed', 'secret', 'state', 'draw', 'hunter']));
    });

    test('computeStateDiff/applyStateDiff y pruneMetadataForSave mantienen el guardado ligero', () => {
        const a = { party: [1, 2], day: 1, old: 'x' };
        const b = { party: [1, 2, 3], day: 2 };
        const diff = computeStateDiff(a, b);
        expect(applyStateDiff(a, diff)).toEqual(b);

        const big = {
            diceLog: Array.from({ length: 200 }, (_, i) => i),
            deeds: Array.from({ length: 300 }, (_, i) => `d${i}`),
            contradictions: Array.from({ length: 100 }, (_, i) => `c${i}`),
            checkpoints: Array.from({ length: 12 }, (_, i) => ({ id: i })),
            plot: { title: 'Intacto' },
        };
        const pruned = pruneMetadataForSave(big);
        expect(pruned.diceLog).toHaveLength(80);
        expect(pruned.deeds).toHaveLength(120);
        expect(pruned.contradictions).toHaveLength(40);
        expect(pruned.checkpoints).toHaveLength(6);
        expect(pruned.plot).toEqual({ title: 'Intacto' });
        expect(estimateSaveSizeBytes(pruned)).toBeLessThan(MAX_SAVE_BYTES);
    });
});
