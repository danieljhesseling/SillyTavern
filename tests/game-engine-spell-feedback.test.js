import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { planAbilityUse, normalizeAbilities } from '../public/scripts/game-engine/rules/abilities.js';
import { rollDiceDetailed } from '../public/scripts/party/combat-rules.js';

describe('Feedback visual y tiradas de conjuros en combate', () => {
    test('rollDiceDetailed tolera espacios alrededor de + y - en fórmulas de daño', () => {
        const res = rollDiceDetailed('1d4 + 1', 8);
        expect(res.rolls).toHaveLength(1);
        expect(res.modifier).toBe(1);
        expect(res.total).toBe(res.rolls[0] + 1);
    });

    test('planAbilityUse expone rollInfo en ataque (acierto, crítico y fallo), salvación y auto', () => {
        const [bolt] = normalizeAbilities([{
            id: 'saeta',
            name: 'Saeta de fuego',
            resolution: 'attack',
            target: 'enemy',
            damage: '1d10',
            damageType: 'fire',
        }]);
        const miss = planAbilityUse({
            actor: { name: 'Lyra' },
            target: { name: 'Goblin' },
            ability: bolt,
            attackModifier: 4,
            targetAc: 15,
            roll: () => ({ total: 5, natural: 5 }),
        });
        expect(miss.hit).toBe(false);
        expect(miss.rollInfo).toMatchObject({ kind: 'attack', natural: 5, modifier: 4, total: 9, dc: 15, against: 'CA' });

        const crit = planAbilityUse({
            actor: { name: 'Lyra' },
            target: { name: 'Goblin' },
            ability: bolt,
            attackModifier: 4,
            targetAc: 15,
            roll: (f) => (f === '1d20' ? { total: 20, natural: 20 } : { total: 6 }),
        });
        expect(crit.hit).toBe(true);
        expect(crit.crit).toBe(true);
        expect(crit.damage).toBe(12);
        expect(crit.rollInfo).toMatchObject({ kind: 'attack', natural: 20, total: 24, dc: 15 });

        const [sacred] = normalizeAbilities([{
            id: 'llama',
            name: 'Llama sagrada',
            spellLevel: 0,
            resolution: 'save',
            saveAbility: 'dexterity',
            saveDc: 13,
            onSave: 'none',
            target: 'enemy',
            damage: '1d8',
            damageType: 'radiant',
        }]);
        const saved = planAbilityUse({
            actor: { name: 'Lyra' },
            target: { name: 'Bandido' },
            ability: sacred,
            saveModifier: 2,
            roll: () => ({ total: 14, natural: 14 }),
        });
        expect(saved.saved).toBe(true);
        expect(saved.damage).toBe(0);
        expect(saved.rollInfo).toMatchObject({ kind: 'save', natural: 14, modifier: 2, total: 16, dc: 13, against: 'CD' });

        const [heal] = normalizeAbilities([{
            id: 'cura',
            name: 'Curar heridas',
            resolution: 'auto',
            target: 'ally',
            healing: '1d8+2',
        }]);
        const auto = planAbilityUse({
            actor: { name: 'Lyra' },
            target: { name: 'Jalra' },
            ability: heal,
            roll: () => ({ total: 7 }),
        });
        expect(auto.rollInfo.kind).toBe('auto');
        expect(auto.healing).toBe(7);
    });

    test('magic.js y combat-bar.js cablean tiradas visibles, flotantes y evitan proyectil duplicado', () => {
        const magic = readFileSync(resolve('../public/scripts/party/magic.js'), 'utf8');
        const bar = readFileSync(resolve('../public/scripts/party/combat-bar.js'), 'utf8');
        expect(magic).toContain('showCombatDiceRoll');
        expect(magic).toContain("floatOnToken(targetTokenId, 'Falla', 'bark')");
        expect(magic).toContain("floatOnToken(targetTokenId, 'Salva', 'bark')");
        expect(magic).toContain('floatOnToken(targetTokenId, `+${plan.healing}`, \'heal\')');
        expect(magic).toContain('evaluateTacticalSynergy');
        expect(bar).toContain('fxMark() === mark');
    });
});
