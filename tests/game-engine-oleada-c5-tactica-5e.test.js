import {
    evaluateTacticalSynergy, evaluateLineOfFire, normalizeReactionPrefs, shouldTriggerReaction,
} from '../public/scripts/game-engine/combat/synergies.js';
import { estimateAttackPreview } from '../public/scripts/game-engine/combat/attack-preview.js';
import { terrainFromAsciiMap } from '../public/scripts/game-engine/board/terrain.js';

describe('Oleada C5 — Sinergias, línea de tiro y control de reacciones', () => {
    test('detecta sinergias Mojado×rayo, Aceitado×fuego y Derribado', () => {
        const wet = evaluateTacticalSynergy({
            target: { gridX: 2, gridY: 2, activeConditions: ['Prone'] },
            damageType: 'Lightning',
            distanceFeet: 5,
            surfaces: [{ x: 2, y: 2, kind: 'agua', rounds: 3 }],
        });
        expect(wet.multiplier).toBe(1.5);
        expect(wet.bonusEdge).toBe('advantage');
        expect(wet.tags).toContain('Mojado ×1.5');

        const oil = evaluateTacticalSynergy({
            target: { gridX: 3, gridY: 2, activeConditions: [] },
            damageType: 'Fire',
            distanceFeet: 30,
            surfaces: [{ x: 3, y: 2, kind: 'aceite', rounds: 4 }],
        });
        expect(oil.multiplier).toBe(1.5);
        expect(oil.tags).toContain('Aceitado ×1.5');
    });

    test('evaluateLineOfFire y estimateAttackPreview reflejan altura y sinergia', () => {
        const terrain = terrainFromAsciiMap([
            '......',
            '.^..c.',
            '......',
        ]);
        const lof = evaluateLineOfFire({ from: { x: 1, y: 1 }, to: { x: 4, y: 1 }, terrain });
        expect(lof.clear).toBe(true);
        expect(lof.highGround).toBe(true);
        expect(lof.coverBonus).toBeGreaterThanOrEqual(2);

        const prev = estimateAttackPreview({
            attackBonus: 5,
            targetAc: 13,
            damageFormula: '1d8+2',
            coverBonus: lof.coverBonus,
            synergyMultiplier: 1.5,
            synergyTags: ['Mojado ×1.5'],
            highGround: lof.highGround,
        });
        expect(prev.minDamage).toBeGreaterThanOrEqual(4);
        expect(prev.summary).toContain('Mojado ×1.5');
        expect(prev.summary).toContain('+Altura');
    });

    test('control de reacciones respeta política auto/ask/off y toggles individuales', () => {
        const off = normalizeReactionPrefs({ policy: 'off' });
        expect(shouldTriggerReaction(off, 'shield')).toBe(false);
        const partial = normalizeReactionPrefs({ policy: 'auto', enabled: { shield: false, counterspell: true } });
        expect(shouldTriggerReaction(partial, 'shield')).toBe(false);
        expect(shouldTriggerReaction(partial, 'counterspell')).toBe(true);
    });
});
