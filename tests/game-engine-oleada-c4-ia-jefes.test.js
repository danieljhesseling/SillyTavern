import {
    TELEGRAPH_SHAPES, buildTelegraphShape, createTelegraph, resolveTelegraphs,
} from '../public/scripts/game-engine/combat/boss-phases.js';
import { planEnemyTurn, describeEnemyIntent } from '../public/scripts/game-engine/combat/enemy-ai.js';
import { createEmptyTerrain, withOverlay } from '../public/scripts/game-engine/board/terrain.js';

describe('Oleada C4 — Telegrafiados tácticos e IA ambiental', () => {
    test('buildTelegraphShape genera las 5 formas acotadas al tablero', () => {
        expect(TELEGRAPH_SHAPES).toEqual(['line', 'cone', 'burst', 'ring', 'cross']);
        for (const shape of TELEGRAPH_SHAPES) {
            const cells = buildTelegraphShape({
                shape: /** @type {any} */ (shape),
                origin: { x: 4, y: 4 },
                target: { x: 7, y: 4 },
                radius: 1,
                length: 4,
                gridWidth: 14,
                gridHeight: 10,
            });
            expect(cells.length).toBeGreaterThan(0);
            for (const c of cells) {
                expect(c.x).toBeGreaterThanOrEqual(0);
                expect(c.x).toBeLessThan(14);
                expect(c.y).toBeGreaterThanOrEqual(0);
                expect(c.y).toBeLessThan(10);
            }
        }
    });

    test('resolveTelegraphs aplica tiradas de salvación reales 5e', () => {
        const tg = createTelegraph({
            bossId: 'b1',
            name: 'Aliento de fuego',
            cells: [{ x: 3, y: 3 }],
            damageDice: '3d6',
            saveAbility: 'dexterity',
            saveDc: 14,
            resolvesOnRound: 2,
        });
        const res = resolveTelegraphs({
            telegraphs: [tg],
            round: 2,
            combatants: [{ name: 'Jalra', gridX: 3, gridY: 3, dexterity: 16 }],
            random: () => 0.9, // d20 = 19 -> salva siempre
        });
        expect(res.pending).toHaveLength(0);
        expect(res.hits[0].outcomes[0].saved).toBe(true);
        expect(res.hits[0].outcomes[0].halfDamage).toBe(true);
    });

    test('IA evita casillas dañinas y describeEnemyIntent avisa de telegrafiados', () => {
        const terrain = withOverlay(createEmptyTerrain(), { hotCells: new Set(['3,2']) });
        const plan = planEnemyTurn({
            actor: { id: 'e1', gridX: 2, gridY: 2, speedFeet: 30, attackRangeFeet: 5, profile: 'aggressive' },
            targets: [{ id: 'p1', gridX: 4, gridY: 2, currentHp: 20, maxHp: 20 }],
            terrain,
            gridWidth: 10,
            gridHeight: 10,
        });
        expect(`${plan.destination.x},${plan.destination.y}`).not.toBe('3,2');

        const intent = describeEnemyIntent({
            actor: { instanceId: 'b1', name: 'Jefe', gridX: 5, gridY: 5 },
            targets: [{ id: 'p1', name: 'Jalra', gridX: 2, gridY: 5, currentHp: 20, maxHp: 20 }],
            terrain,
            gridWidth: 10,
            gridHeight: 10,
            telegraphs: [{ bossId: 'b1', name: 'Embiste', resolvesOnRound: 3, saveDc: 14 }],
        });
        expect(intent.kind).toBe('telegraph');
        expect(intent.danger).toBe('high');
    });
});
