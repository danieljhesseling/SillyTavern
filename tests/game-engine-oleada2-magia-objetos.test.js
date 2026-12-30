import { readFileSync } from 'node:fs';
import { describe, expect, test } from '@jest/globals';
import { DOMAINS, validateBattery } from '../public/scripts/game-engine/compendio/compendio.js';
import { validateSpells } from '../public/scripts/game-engine/rules/spell-catalogue.js';
import {
    METAMAGICS, TWINNED, EXTENDED, withMetamagic, afterMetamagic,
    slotToSorceryPoints, sorceryPointsToSlot, sorceryLeft,
} from '../public/scripts/game-engine/rules/sorcery.js';
import { REACTION_EFFECTS, resolveReaction } from '../public/scripts/game-engine/rules/spell-reactions.js';
import { RITUAL_EFFECTS, castShelterRitual, castSpeakDeadRitual } from '../public/scripts/game-engine/rules/rituals.js';
import { concentrationStatusBadge, concentrationHasAdvantage } from '../public/scripts/game-engine/rules/concentration.js';
import { TERRAIN_REACTIONS, reactTerrain } from '../public/scripts/game-engine/rules/tags.js';
import {
    SURFACE_KINDS, placeSurface, reactSurface, tickSurfaces, surfaceEffectAt,
} from '../public/scripts/game-engine/board/surfaces.js';
import {
    ITEM_SETS, activeItemSets, itemSetBonus, describeItemSets, compareEquipment,
} from '../public/scripts/game-engine/rules/item-set-bonuses.js';
import {
    RUNE_CATALOG, maxSocketsFor, socketRune, unsocketRune, socketBonus, socketElementalDice, describeSockets,
} from '../public/scripts/game-engine/rules/item-sockets.js';
import {
    RARITY_META, setLegendaryCatalog, relicTierOf, relicBonus, describeRelic,
} from '../public/scripts/game-engine/rules/evolving-relics.js';
import { THROWABLES, BLADE_COATINGS, applyBladeCoating } from '../public/scripts/game-engine/combat/throwables.js';
import { MAGIC_ITEMS, TACTICAL_POTIONS, drinkTacticalPotion } from '../public/scripts/game-engine/rules/magic-items.js';
import { perkBonus } from '../public/scripts/game-engine/rules/level-perks.js';
import { setFeatCatalog } from '../public/scripts/game-engine/rules/feats.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/compendio/${name}.json`, import.meta.url), 'utf8'));
const conjuros = read('conjuros');
const clases = read('clases').rows;
const bestiario = read('bestiario').rows;
const legendarios = read('objetos-legendarios');
const dotes = read('dotes').rows;

describe('Oleada 2 · M3 (Magia 4–9, Metamagia y Superficies) y M4 (Sets, Runas, Legendarios, Consumibles)', () => {
    test('M3.1: 170+ conjuros cubriendo círculos 0–9 sin errores de validación', () => {
        expect(conjuros.rows.length).toBeGreaterThanOrEqual(170);
        const errs = validateSpells(conjuros.rows, {
            classIds: clases.map(c => c.id),
            creatureIds: bestiario.map(b => b.id),
        });
        expect(errs).toEqual([]);
        for (let lv = 0; lv <= 9; lv++) {
            expect(conjuros.rows.some(s => s.level === lv)).toBe(true);
        }
    });

    test('M3.2: 8 metamagias y Fuente de Magia', () => {
        expect(METAMAGICS.length).toBe(8);
        const caster = { class: 'Hechicero', level: 6, abilityUses: { 'puntos-hechiceria': 3 }, slotsUsed: { '2': 1 }, activeConditions: [TWINNED, EXTENDED] };
        const boosted = withMetamagic({ spellLevel: 2, targets: 1, durationRounds: 10 }, caster);
        expect(boosted.targets).toBe(2);
        expect(boosted.durationRounds).toBe(20);
        expect(afterMetamagic(caster, boosted)).toEqual([]);

        const gain = slotToSorceryPoints(caster, 2);
        expect(gain.ok).toBe(true);
        expect(sorceryLeft({ ...caster, abilityUses: gain.abilityUses })).toBe(5);
        const create = sorceryPointsToSlot({ ...caster, abilityUses: gain.abilityUses }, 2);
        expect(create.ok).toBe(true);
        expect(create.cost).toBe(3);
    });

    test('M3.3: veneno en terreno y superficies persistentes Divinity OS2', () => {
        expect(TERRAIN_REACTIONS.veneno.water?.to).toBe('poison');
        const tr = reactTerrain({ element: 'veneno', cells: [{ x: 1, y: 1 }], terrain: { cells: { '1,1': { type: 'water' } } } });
        expect(tr.changed.length).toBe(1);

        expect(Object.keys(SURFACE_KINDS).length).toBe(9);
        let s = placeSurface([], { x: 2, y: 2, kind: 'agua' });
        const elec = reactSurface(s, { x: 2, y: 2, element: 'trueno' });
        expect(elec.reacted).toBe(true);
        expect(elec.to).toBe('agua_electrificada');
        expect(surfaceEffectAt(elec.surfaces, 2, 2)?.damageType).toBe('Lightning');

        const oil = placeSurface([], { x: 1, y: 1, kind: 'aceite' });
        const boom = reactSurface(oil, { x: 1, y: 1, element: 'fuego' });
        expect(boom.bonusDice).toBe('2d6');

        const poison = placeSurface([], { x: 3, y: 3, kind: 'veneno' });
        expect(reactSurface(poison, { x: 3, y: 3, element: 'fuego' }).reacted).toBe(true);

        const steam = reactSurface(s, { x: 2, y: 2, element: 'fuego' });
        expect(steam.to).toBe('vapor');
        expect(tickSurfaces([{ x: 0, y: 0, kind: 'fuego', rounds: 1 }])).toEqual([]);
    });

    test('M3.4: reacciones absorb/retaliate, rituales shelter/speak_dead y concentración visible', () => {
        expect(REACTION_EFFECTS).toEqual(expect.arrayContaining(['absorb', 'retaliate']));
        expect(resolveReaction({ spell: { name: 'Absorber elementos', reaction: { effect: 'absorb' } }, slotLevel: 1, context: { damage: 20, element: 'fuego' } }).lines[1]).toContain('10');
        expect(resolveReaction({ spell: { name: 'Reprensión infernal', damage: '2d10', reaction: { effect: 'retaliate' } }, slotLevel: 1, context: {}, roll: () => ({ total: 14 }) }).lines[1]).toContain('14');

        expect(RITUAL_EFFECTS['conj-refugio-diminuto']).toBe('shelter');
        expect(RITUAL_EFFECTS['mag-hablar-muertos']).toBe('speak_dead');
        expect(castShelterRitual({ caster: 'Lyra' }).protected).toBe(true);
        expect(castSpeakDeadRitual({ caster: 'Lyra' }).revealed).toBe(true);

        setFeatCatalog(dotes);
        const wiz = { concentration: { spellId: 'conj-muro-fuego', name: 'Muro de fuego', since: 1, until: 10 }, featIds: ['dote-lanzador-guerra'] };
        expect(concentrationStatusBadge(wiz).active).toBe(true);
        expect(concentrationHasAdvantage(wiz)).toBe(true);
    });

    test('M4.1, M4.2 y M4.3: 12 sets 2/4, 12 runas, 26 legendarios y reliquias evolutivas', () => {
        expect(DOMAINS).toContain('objetos-legendarios');
        expect(validateBattery('objetos-legendarios', legendarios)).toEqual([]);
        expect(legendarios.rows.length).toBeGreaterThanOrEqual(25);
        setLegendaryCatalog(legendarios.rows);
        expect(Object.keys(ITEM_SETS).length).toBe(12);
        expect(Object.keys(RUNE_CATALOG).length).toBe(12);
        expect(Object.keys(RARITY_META).length).toBe(6);

        const sword = {
            ...legendarios.rows[0],
            id: 'item-1',
            equipped: true,
            sockets: [],
        };
        expect(maxSocketsFor(sword)).toBe(2);
        const sock1 = socketRune(sword, 'runa-brasa');
        expect(sock1.ok).toBe(true);
        const sock2 = socketRune(sock1.item, 'runa-plata');
        expect(sock2.ok).toBe(true);
        expect(socketRune(sock2.item, 'runa-eter').ok).toBe(false);
        expect(socketElementalDice(sock2.item).length).toBe(2);
        expect(describeSockets(sock2.item)).toContain('Runa de Brasa');
        expect(unsocketRune(sock2.item, 0).ok).toBe(true);

        const helm = { id: 'item-2', name: 'Diadema del Sol', setId: 'set-centinela-alba', equipped: true };
        const hero = {
            name: 'Paladín',
            feats: { bosses: 3 },
            items: [sock2.item, helm],
            equippedItems: { weapon: 'item-1', head: 'item-2' },
        };
        expect(activeItemSets(hero)[0].tiers).toEqual([2]);
        expect(itemSetBonus(hero, 'attack')).toBe(1);
        expect(socketBonus(hero, 'attack')).toBe(1);
        expect(relicTierOf(sock2.item, hero.feats).tier).toBe(3);
        expect(relicBonus(hero, 'attack')).toBe(2);
        expect(describeRelic(sock2.item, hero.feats)).toContain('Fase 3');
        expect(describeItemSets(hero)[0]).toContain('Centinela del Alba');
        expect(perkBonus(hero, 'attack')).toBe(4);

        const cmp = compareEquipment(hero, { name: 'Espada +3', effects: { attack: 3 }, setId: 'set-cazador-barovia' }, { name: 'Espada +1', effects: { attack: 1 }, setId: 'set-centinela-alba' });
        expect(cmp.attackDelta).toBe(2);
        expect(cmp.setChange).toContain('Cazador de Barovia');
    });

    test('M4.4: consumibles tácticos, aceites de hoja y pergaminos 4–7', () => {
        expect(Object.keys(THROWABLES).length).toBe(12);
        expect(Object.keys(BLADE_COATINGS).length).toBe(4);
        expect(applyBladeCoating({ name: 'Eva' }, 'aceite_plateado').ok).toBe(true);
        expect(Object.keys(TACTICAL_POTIONS).length).toBe(4);
        expect(drinkTacticalPotion({ name: 'Eva' }, 'pocion-velocidad').condition).toBe('Acelerado');
        expect(MAGIC_ITEMS['Pergamino de Desintegrar']?.spell).toBe('conj-desintegrar');
    });
});
