import {
    ARENA_SIZES, ARENA_ARCHETYPES, selectArenaSize, selectArenaArchetype, buildTacticalArena,
} from '../public/scripts/game-engine/world-builder/arena-templates.js';
import { buildDynamicBattleBoard } from '../public/scripts/game-engine/world-builder/dungeon-ecology.js';
import { isPassable } from '../public/scripts/game-engine/board/terrain.js';

describe('Oleada C1 — Arenas tácticas por bioma v2', () => {
    test('escala tamaño correctamente según escaramuza, estándar y jefe', () => {
        expect(selectArenaSize({ enemyCount: 2, cr: 1 })).toBe('skirmish');
        expect(selectArenaSize({ enemyCount: 4, cr: 2 })).toBe('standard');
        expect(selectArenaSize({ enemyCount: 2, cr: 5 })).toBe('standard');
        expect(selectArenaSize({ enemyCount: 6, cr: 2 })).toBe('boss');
        expect(selectArenaSize({ enemyCount: 1, cr: 2, boss: true })).toBe('boss');
        expect(ARENA_SIZES.boss.width).toBe(18);
        expect(ARENA_SIZES.boss.height).toBe(12);
    });

    test('los 7 arquetipos se generan de forma determinista y sin spawns bloqueados', () => {
        expect(ARENA_ARCHETYPES).toHaveLength(7);
        const biomes = ['rio', 'bosque', 'montaña', 'cripta', 'pantano', 'nieve', 'campamento'];
        for (const biome of biomes) {
            const a1 = buildTacticalArena({ biome, seed: `seed-${biome}`, partySize: 3, enemyCount: 4, enemyRoles: ['tanque', 'tirador', 'lanzador', 'escaramuzador'], cr: 4 });
            const a2 = buildTacticalArena({ biome, seed: `seed-${biome}`, partySize: 3, enemyCount: 4, enemyRoles: ['tanque', 'tirador', 'lanzador', 'escaramuzador'], cr: 4 });
            expect(a1.map).toEqual(a2.map);
            expect(a1.archetype).toBe(a2.archetype);
            expect(a1.partyStart).toHaveLength(3);
            expect(a1.enemySpawns).toHaveLength(4);
            for (const c of [...a1.partyStart, ...a1.enemySpawns]) {
                expect(isPassable(a1.terrain, c.x, c.y, a1.gridWidth, a1.gridHeight)).toBe(true);
            }
        }
    });

    test('selectArenaArchetype mapea biomas y buildDynamicBattleBoard integra superficies iniciales', () => {
        expect(selectArenaArchetype({ biome: 'pantano oscuro' })).toBe('pantano_vivo');
        expect(selectArenaArchetype({ biome: 'paso glaciar' })).toBe('paso_helado');
        expect(selectArenaArchetype({ biome: 'cripta antigua' })).toBe('cripta_ruina');
        const board = buildDynamicBattleBoard({ name: 'Ciénaga', biome: 'pantano', seed: 'p1', partySize: 2, enemyCount: 3, boss: true });
        expect(board.gridWidth).toBe(18);
        expect(board.gridHeight).toBe(12);
        expect(board.archetype).toBe('pantano_vivo');
        expect(board.initialSurfaces.length).toBeGreaterThan(0);
    });
});
