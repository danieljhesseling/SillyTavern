import { readFileSync } from 'node:fs';
import { describe, expect, test } from '@jest/globals';
import {
    CLASS_POOLS, poolMax, poolLeft, spendPool, restorePoolUses, describeClassPools,
} from '../public/scripts/game-engine/rules/class-pools.js';
import {
    normalizeAbility, usesLeft, canUseAbility, spendAbilityUse, restoreAbilityUses, describeAbility,
} from '../public/scripts/game-engine/rules/abilities.js';
import { asAbility, validateAbility } from '../public/scripts/game-engine/compendio/skills.js';
import { describeSlots } from '../public/scripts/game-engine/rules/spell-slots.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/compendio/${name}.json`, import.meta.url), 'utf8'));
const classes = read('clases').rows;
const habilidades = read('habilidades').rows;
const row = (id) => habilidades.find(r => r.id === id);
const cls = (id) => classes.find(c => c.id === id);

describe('bolsas compartidas de clase (D&D 2024)', () => {
    test('define ki e imposición y valida pool y poolCost en el compendio', () => {
        expect(Object.keys(CLASS_POOLS)).toEqual(expect.arrayContaining([
            'ki', 'imposicion', 'furia', 'inspiracion', 'canalizar',
            'forma_salvaje', 'superioridad', 'presa', 'recuperacion', 'pacto',
        ]));
        for (const id of ['hab-imposicion-manos', 'hab-rafaga-golpes', 'hab-defensa-paciente', 'hab-paso-viento']) {
            expect(validateAbility(row(id))).toEqual([]);
        }
        expect(validateAbility({ ...row('hab-rafaga-golpes'), pool: 'mana' }).some(e => e.includes('"pool"'))).toBe(true);
        expect(validateAbility({ ...row('hab-rafaga-golpes'), poolCost: 0 }).some(e => e.includes('"poolCost"'))).toBe(true);
    });

    test('ki del monje: nivel desde el 2, compartido entre las tres técnicas y vuelve con descanso corto', () => {
        expect(poolMax({ class: 'Monje', level: 1 }, 'ki')).toBe(0);
        let monk = { class: 'Monja', level: 2, abilityUses: {} };
        expect(poolMax(monk, 'ki')).toBe(2);
        expect(poolLeft(monk, 'ki')).toBe(2);
        expect(describeClassPools(monk)).toBe('Puntos de concentración (ki): 2/2');

        const rafaga = normalizeAbility(asAbility(row('hab-rafaga-golpes')));
        const defensa = normalizeAbility(asAbility(row('hab-defensa-paciente')));
        const paso = normalizeAbility(asAbility(row('hab-paso-viento')));
        expect(describeAbility(rafaga)).toContain('cuesta 1 de ki (descanso corto)');

        monk = { ...monk, abilityUses: spendAbilityUse(monk, rafaga) };
        expect(usesLeft(monk, defensa)).toBe(1);
        expect(usesLeft(monk, paso)).toBe(1);

        monk = { ...monk, abilityUses: spendAbilityUse(monk, defensa) };
        expect(usesLeft(monk, paso)).toBe(0);
        expect(canUseAbility({ member: monk, ability: paso }).ok).toBe(false);
        expect(canUseAbility({ member: monk, ability: paso }).reason).toMatch(/descanso corto/);

        const afterShort = restoreAbilityUses(monk, 'corto', [rafaga, defensa, paso]);
        expect(afterShort).toEqual({});
        expect(poolLeft({ ...monk, abilityUses: afterShort }, 'ki')).toBe(2);
        expect(describeSlots(monk, cls('monje'))).toBe('Puntos de concentración (ki): 0/2');
    });

    test('imposición de manos del paladín: 5 × nivel, cuesta 5, cura 5 y vuelve con descanso largo', () => {
        let paladin = { class: 'Paladín', level: 2, abilityUses: {} };
        expect(poolMax(paladin, 'imposicion')).toBe(10);
        expect(poolLeft(paladin, 'imposicion')).toBe(10);

        const hands = normalizeAbility(asAbility(row('hab-imposicion-manos')));
        expect(hands.healing).toBe('5');
        expect(usesLeft(paladin, hands)).toBe(2);
        expect(describeAbility(hands)).toContain('cuesta 5 de Imposición de manos (descanso largo)');

        paladin = { ...paladin, abilityUses: spendAbilityUse(paladin, hands) };
        expect(poolLeft(paladin, 'imposicion')).toBe(5);
        expect(usesLeft(paladin, hands)).toBe(1);

        paladin = { ...paladin, abilityUses: spendPool(paladin, 'imposicion', 5) };
        expect(usesLeft(paladin, hands)).toBe(0);
        expect(canUseAbility({ member: paladin, ability: hands }).ok).toBe(false);
        expect(canUseAbility({ member: paladin, ability: hands }).reason).toMatch(/descanso largo/);

        // No vuelve con descanso corto; sí con largo.
        const afterShort = restorePoolUses(paladin.abilityUses, 'corto');
        expect(poolLeft({ ...paladin, abilityUses: afterShort }, 'imposicion')).toBe(0);
        const afterLong = restoreAbilityUses(paladin, 'largo', [hands]);
        expect(poolLeft({ ...paladin, abilityUses: afterLong }, 'imposicion')).toBe(10);
        expect(describeSlots(paladin, cls('paladin'))).toBe('Espacios: 1.º 2/2 · Imposición de manos: 0/10');
    });
});
