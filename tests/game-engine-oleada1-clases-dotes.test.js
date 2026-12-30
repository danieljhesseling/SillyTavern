import { readFileSync } from 'node:fs';
import { describe, expect, test } from '@jest/globals';
import { DOMAINS, validateBattery } from '../public/scripts/game-engine/compendio/compendio.js';
import { validateAbility } from '../public/scripts/game-engine/compendio/skills.js';
import {
    CLASS_POOLS, poolMax, poolLeft, spendPool, restorePoolUses, describeClassPools,
} from '../public/scripts/game-engine/rules/class-pools.js';
import {
    rageDamageBonus, bardicInspirationDie, superiorityDie, sneakAttackDice,
    wildShapeForms, auraOfProtectionBonus, extraAttacksOf, describeClassFeatures,
} from '../public/scripts/game-engine/rules/class-features.js';
import {
    SUBCLASS_LEVEL, setSubclassCatalog, subclassesForClass, needsSubclassChoice,
    applySubclass, subclassLevelPatch, subclassCastingOf, subclassBonus, describeSubclass,
} from '../public/scripts/game-engine/rules/subclasses.js';
import {
    MAX_CLASSES, canMulticlassInto, availableMulticlasses, applyMulticlassLevel,
    combinedCasterLevel, multiclassSlots, formatClassLabel,
} from '../public/scripts/game-engine/rules/multiclass.js';
import {
    setFeatCatalog, featsOf, takeFeat, featBonus, hasConcentrationAdvantage, describeFeats,
} from '../public/scripts/game-engine/rules/feats.js';
import {
    BACKGROUND_ORIGIN_FEATS, originFeatForBackground, lineageScalingBonus, describeLineage,
} from '../public/scripts/game-engine/rules/origin-traits.js';
import {
    FIGHTING_STYLES, COMBAT_STANCES, canPickFightingStyle, applyFightingStyle,
    styleBonus, setStance, stanceBonus,
} from '../public/scripts/game-engine/rules/combat-stances.js';
import { masteryChainBonus } from '../public/scripts/game-engine/rules/weapon-mastery.js';
import { perkBonus } from '../public/scripts/game-engine/rules/level-perks.js';
import {
    SHOWTIME_RANK, showtimeCombo, canUseShowtime, showtimeOptions,
} from '../public/scripts/game-engine/rules/pair-moves.js';
import {
    EPIC_BOONS, tryBoonCombatProwess, tryBoonRecovery, boonIgnoresResistance, boonBonus,
} from '../public/scripts/game-engine/rules/epic-boons.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/compendio/${name}.json`, import.meta.url), 'utf8'));
const clases = read('clases').rows;
const subclases = read('subclases');
const dotes = read('dotes');
const habilidades = read('habilidades');

describe('Oleada 1 · M1 y M2 (Obra Maestra de Rol)', () => {
    test('compendios subclases, dotes y habilidades válidos sin errores', () => {
        expect(DOMAINS).toEqual(expect.arrayContaining(['subclases', 'dotes']));
        expect(validateBattery('subclases', subclases)).toEqual([]);
        expect(validateBattery('dotes', dotes)).toEqual([]);
        expect(validateBattery('habilidades', habilidades)).toEqual([]);
        expect(subclases.rows.length).toBeGreaterThanOrEqual(38);
        expect(dotes.rows.length).toBeGreaterThanOrEqual(35);
        expect(habilidades.rows.length).toBeGreaterThanOrEqual(140);

        // Las 14 clases tienen al menos 2 subclases.
        for (const c of clases) {
            const subs = subclases.rows.filter(s => s.classId === c.id);
            expect(subs.length).toBeGreaterThanOrEqual(2);
        }

        // Todas las habilidades cumplen el vocabulario cerrado.
        for (const row of habilidades.rows) {
            expect(validateAbility(row)).toEqual([]);
        }
    });

    test('M1.1 y M1.3: subclases reales, hitos 3/6/10/14, casting tercio y suma en perkBonus', () => {
        setSubclassCatalog(subclases.rows);
        expect(SUBCLASS_LEVEL).toBe(3);
        expect(subclassesForClass('Guerrero').length).toBe(3);
        expect(needsSubclassChoice({ class: 'Guerrero', level: 2 })).toBe(false);
        expect(needsSubclassChoice({ class: 'Guerrero', level: 3 })).toBe(true);

        const hero = { name: 'Valer', class: 'Guerrero', level: 3, maxHp: 30, hp: 30, speed: 30, abilities: [] };
        const applied = applySubclass(hero, 'sub-caballero-arcano');
        expect(applied.ok).toBe(true);
        const knight = { ...hero, ...applied.patch };
        expect(subclassCastingOf(knight)?.progression).toBe('third');
        expect(describeSubclass(knight).length).toBe(2);

        const up6 = subclassLevelPatch(knight, 3, 6);
        const knight6 = { ...knight, level: 6, ...up6 };
        expect(subclassBonus(knight6, 'attack')).toBe(1);
        expect(perkBonus(knight6, 'attack')).toBeGreaterThanOrEqual(1);
    });

    test('M1.2: 10 bolsas de clase y rasgos escalables', () => {
        expect(Object.keys(CLASS_POOLS).length).toBe(10);
        expect(poolMax({ class: 'Bárbaro', level: 6 }, 'furia')).toBe(4);
        expect(poolMax({ class: 'Bardo', level: 3, charisma: 16 }, 'inspiracion')).toBe(3);
        expect(poolMax({ class: 'Clérigo', level: 2 }, 'canalizar')).toBe(2);
        expect(poolMax({ class: 'Paladín', level: 2 }, 'canalizar')).toBe(0);
        expect(poolMax({ class: 'Paladín', level: 3 }, 'canalizar')).toBe(2);
        expect(poolMax({ class: 'Druida', level: 2 }, 'forma_salvaje')).toBe(2);
        expect(poolMax({ class: 'Guerrero', level: 3 }, 'superioridad')).toBe(4);
        expect(poolMax({ class: 'Explorador', level: 5 }, 'presa')).toBe(3);
        expect(poolMax({ class: 'Mago', level: 10 }, 'recuperacion')).toBe(2);
        expect(poolMax({ class: 'Brujo', level: 6 }, 'pacto')).toBe(3);

        const spent = spendPool({ class: 'Bardo', level: 5, charisma: 16, abilityUses: {} }, 'inspiracion', 1);
        expect(poolLeft({ class: 'Bardo', level: 5, charisma: 16, abilityUses: spent }, 'inspiracion')).toBe(2);
        expect(restorePoolUses(spent, 'corto')).toEqual({});
        expect(describeClassPools({ class: 'Guerrero', level: 3 })).toContain('Dados de superioridad: 4/4');

        expect(rageDamageBonus(16)).toBe(4);
        expect(bardicInspirationDie(10)).toBe('1d10');
        expect(superiorityDie(18)).toBe('1d12');
        expect(sneakAttackDice(5)).toBe('3d6');
        expect(wildShapeForms(10, 'sub-luna').some(f => f.id === 'elemental-salvaje')).toBe(true);
        expect(auraOfProtectionBonus({ class: 'Paladín', level: 6, charisma: 16 })).toBe(3);
        expect(extraAttacksOf({ class: 'Guerrero', level: 11 })).toBe(3);
        expect(describeClassFeatures({ class: 'Pícaro', level: 5 }).length).toBeGreaterThanOrEqual(2);
    });

    test('M1.4: multiclase controlada, espacios combinados y etiqueta', () => {
        expect(MAX_CLASSES).toBe(2);
        const wiz = { name: 'Lyra', class: 'Mago', level: 3, intelligence: 16, wisdom: 14, strength: 8 };
        expect(canMulticlassInto(wiz, 'clerigo').ok).toBe(true);
        expect(canMulticlassInto(wiz, 'guerrero').ok).toBe(false);
        expect(availableMulticlasses(wiz)).toContain('clerigo');

        const res = applyMulticlassLevel(wiz, 'clerigo', { bumpTotal: true });
        expect(res.ok).toBe(true);
        const multi = { ...wiz, ...res.patch, multiclass: { mago: 3, clerigo: 2 } };
        expect(combinedCasterLevel(multi, clases)).toBe(5);
        expect(multiclassSlots(multi, clases).slots[3]).toBe(2);
        expect(formatClassLabel(multi)).toBe('Mago 3 / Clérigo 2');

        const warlockMulti = { class: 'Mago', level: 5, multiclass: { mago: 3, brujo: 2 } };
        expect(multiclassSlots(warlockMulti, clases).pact).toEqual({ count: 2, level: 1 });
    });

    test('M1.5 y M2.1: dotes reales, dotes de origen por trasfondo y linaje escalable', () => {
        setFeatCatalog(dotes.rows);
        expect(Object.keys(BACKGROUND_ORIGIN_FEATS).length).toBe(10);
        expect(originFeatForBackground('soldado')).toBe('dote-duro');
        expect(lineageScalingBonus({ race: 'Dracónido rojo', level: 11 }).breathDice).toBe('3d10');
        expect(describeLineage({ race: 'Enano', level: 5, background: 'soldado' }).length).toBeGreaterThanOrEqual(2);

        const hero = { name: 'Aldo', class: 'Mago', level: 4, maxHp: 24, hp: 24, speed: 30, featIds: [] };
        const picked = takeFeat(hero, 'dote-lanzador-guerra');
        expect(picked.ok).toBe(true);
        const caster = { ...hero, ...picked.patch };
        expect(hasConcentrationAdvantage(caster)).toBe(true);
        expect(featBonus(caster, 'spellDc')).toBe(1);
        expect(featsOf(caster).length).toBe(1);
        expect(describeFeats(caster)[0]).toContain('Lanzador de guerra');
    });

    test('M2.3: estilos de combate, posturas y cadenas de maestría', () => {
        expect(Object.keys(FIGHTING_STYLES).length).toBe(6);
        expect(Object.keys(COMBAT_STANCES).length).toBe(4);
        expect(canPickFightingStyle({ class: 'Guerrero', level: 1 })).toBe(true);
        expect(canPickFightingStyle({ class: 'Paladín', level: 1 })).toBe(false);
        expect(canPickFightingStyle({ class: 'Paladín', level: 2 })).toBe(true);

        const s = applyFightingStyle({ name: 'Taro', class: 'Guerrero', level: 1 }, 'tiro_arco');
        const st = setStance({ ...s.patch }, 'ofensiva_temeraria');
        const fighter = { class: 'Guerrero', level: 1, ...s.patch, ...st.patch };
        expect(styleBonus(fighter, 'attack')).toBe(2);
        expect(stanceBonus(fighter, 'damageBonus')).toBe(2);
        expect(perkBonus(fighter, 'attack')).toBe(4);
        expect(perkBonus(fighter, 'armorClass')).toBe(-2);

        expect(masteryChainBonus({ mastery: 'topple', targetConditions: ['Prone'] })?.extraDice).toBe('1d6');
        expect(masteryChainBonus({ mastery: 'push', pushedIntoFire: true })?.damageType).toBe('Fire');
    });

    test('M2.4 y M2.5: Showtimes de Vínculo 5 y 12 Dones Épicos reales', () => {
        expect(SHOWTIME_RANK).toBe(5);
        const hero = { id: 'h1', name: 'Eva', class: 'Pícaro', x: 1, y: 1, hp: 30, rank: 5 };
        const partner = { id: 'c1', name: 'Bran', class: 'Guerrero', x: 2, y: 1, hp: 40, rank: 5 };
        const enemy = { id: 'e1', name: 'Trasgo', x: 1, y: 2, hp: 20 };
        expect(showtimeCombo(hero, partner).name).toBe('Corte en Pinza');
        expect(canUseShowtime({ actor: hero, partner, heroId: 'h1' })).toBe(true);
        expect(showtimeOptions({ actor: hero, fighters: [hero, partner], enemies: [enemy], heroId: 'h1' }).length).toBe(1);

        expect(EPIC_BOONS.length).toBe(12);
        const epic = { name: 'Leyenda', level: 20, maxHp: 200, epicBoons: ['don-proeza', 'don-recuperacion', 'don-ataque-irresistible', 'don-habilidad'] };
        expect(tryBoonCombatProwess({ member: epic, missed: true }).turnedHit).toBe(true);
        expect(tryBoonRecovery({ member: epic, hpAfterDamage: 0 }).newHp).toBe(100);
        expect(boonIgnoresResistance(epic)).toBe(true);
        expect(boonBonus(epic, 'skill', 'persuasion')).toBe(1);
    });
});
