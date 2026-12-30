import { readFileSync } from 'node:fs';
import { describe, expect, test } from '@jest/globals';
import { validateBattery } from '../public/scripts/game-engine/compendio/compendio.js';
import { readMeetupRows } from '../public/scripts/game-engine/campaign/meetups.js';
import { readQuestRows, questInfo, checkQuest } from '../public/scripts/game-engine/campaign/companion-quests.js';
import {
    bossPhase, initLegendaryResistances, spendLegendaryResistance,
    LAIR_ACTIONS, pickLairAction, createTelegraph, resolveTelegraphs,
} from '../public/scripts/game-engine/combat/boss-phases.js';
import {
    heightAttackBonus, fallDamageDice, INTERACTIVE_PROPS, triggerBoardProp,
} from '../public/scripts/game-engine/board/heights.js';
import { scoreEliteTarget, shouldYieldOrFlee } from '../public/scripts/game-engine/combat/enemy-ai.js';
import { inspectCreature } from '../public/scripts/game-engine/compendio/bestiary.js';
import {
    COMPANION_AI_ARCHETYPES, configureCompanionBuild, recommendCompanionBuild, describeCompanionBuild,
} from '../public/scripts/game-engine/campaign/companion-builds.js';
import {
    BANTER_BANK, pickPartyBanter, MORAL_DEEDS, moralReactionFor,
} from '../public/scripts/game-engine/campaign/party-banter.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/compendio/${name}.json`, import.meta.url), 'utf8'));
const bestiario = read('bestiario');
const quedadas = read('quedadas');
const personales = read('personales');

describe('Oleada 3 · M5 (Combate Maestro y Bestiario 11–20) y M7 (Compañeros, Banter y 13 Arcos)', () => {
    test('M5.1: jefes multifase declarativos, resistencias legendarias, guarida y telegrafiados', () => {
        const boss = {
            id: 'b1', name: 'Liche', boss: true, legendary: true, currentHp: 60, maxHp: 100,
            phases: [
                { at: 0.7, id: 'f1', title: 'Escudo de almas', patch: { armorClass: 19 }, summon: ['Esqueleto'] },
                { at: 0.3, id: 'f2', title: 'Furia necromántica', patch: { rage: 3 } },
            ],
        };
        const p1 = bossPhase({ enemy: boss });
        expect(p1?.patch.armorClass).toBe(19);
        const boss2 = { ...boss, ...p1?.patch, currentHp: 25 };
        expect(bossPhase({ enemy: boss2 })?.patch.rage).toBe(3);

        expect(initLegendaryResistances(boss)).toBe(3);
        const r1 = spendLegendaryResistance(boss);
        expect(r1.used).toBe(true);
        expect(r1.left).toBe(2);

        expect(Object.keys(LAIR_ACTIONS).length).toBe(6);
        expect(pickLairAction({ biome: 'volcan', round: 2, targets: [{ name: 'Eva' }] }).initiative).toBe(20);

        const tg = createTelegraph({ bossId: 'b1', name: 'Lluvia negra', cells: [{ x: 2, y: 2 }], damageDice: '4d6', resolvesOnRound: 3 });
        expect(resolveTelegraphs({ telegraphs: [tg], round: 2 }).pending.length).toBe(1);
        const fired = resolveTelegraphs({ telegraphs: [tg], round: 3, combatants: [{ name: 'Eva', gridX: 2, gridY: 2 }] });
        expect(fired.hits[0].caught.length).toBe(1);
    });

    test('M5.2: bono de altura +2, daño de caída y entorno interactivo', () => {
        expect(heightAttackBonus('above', true)).toBe(2);
        expect(heightAttackBonus('above', false)).toBe(0);
        expect(fallDamageDice(30)).toBe('3d6');
        expect(fallDamageDice(5)).toBe('');
        expect(Object.keys(INTERACTIVE_PROPS).length).toBe(4);
        const prop = triggerBoardProp({ prop: { kind: 'lampara', x: 3, y: 3 }, actors: [{ name: 'Bandido', x: 3, y: 4 }] });
        expect(prop.surface).toBe('fuego');
        expect(prop.affected.length).toBe(1);
    });

    test('M5.3: IA élite, moral, inspector de bestiario y 120+ criaturas (24 CR 11–20)', () => {
        const scoreConc = scoreEliteTarget({ enemy: {}, target: { hp: 20, maxHp: 30, concentration: { spellId: 'x' } } });
        const scoreNorm = scoreEliteTarget({ enemy: {}, target: { hp: 30, maxHp: 30 } });
        expect(scoreConc).toBeGreaterThan(scoreNorm);
        expect(shouldYieldOrFlee({ enemy: { name: 'Goblin', currentHp: 5, maxHp: 20 }, bossDead: true, alliesAlive: 1 }).action).toBe('yield');

        const crit = { name: 'Liche Arcano', cr: 18, resistances: ['Cold'], immunities: ['Poison'], vulnerabilities: ['Radiant'], weakness: 'Filacteria', legendary: true };
        expect(inspectCreature({ creature: crit, checkTotal: 8 }).tier).toBe(0);
        expect(inspectCreature({ creature: crit, checkTotal: 15 }).tier).toBe(2);
        expect(inspectCreature({ creature: crit, checkTotal: 20 }).lines.some(l => l.includes('Filacteria'))).toBe(true);

        expect(validateBattery('bestiario', bestiario)).toEqual([]);
        expect(bestiario.rows.length).toBeGreaterThanOrEqual(120);
        expect(bestiario.rows.filter(r => (r.tags || []).includes('srd')).length).toBe(13);
        expect(bestiario.rows.filter(r => Number(r.cr) >= 11).length).toBe(24);
    });

    test('M7.1 y M7.2: builds de compañeros, banter dinámico y reacciones morales', () => {
        expect(Object.keys(COMPANION_AI_ARCHETYPES).length).toBe(4);
        const rec = recommendCompanionBuild({ class: 'Explorador' });
        expect(rec.aiArchetype).toBe('tirador');
        const cfg = configureCompanionBuild({ name: 'Nella', featIds: [] }, { aiArchetype: 'tirador', subclassId: 'sub-cazador', featId: 'dote-tirador-elite' });
        expect(cfg.ok).toBe(true);
        expect(describeCompanionBuild({ aiArchetype: 'tirador' })).toContain('Tirador');

        expect(BANTER_BANK.length).toBeGreaterThanOrEqual(30);
        const b = pickPartyBanter({ party: [{ name: 'Bran' }, { name: 'Aldara' }], context: 'noche' });
        expect(b?.lines.length).toBe(2);
        expect(Object.keys(MORAL_DEEDS).length).toBe(6);
        const reacts = moralReactionFor({ party: [{ id: '1', name: 'Hero', class: 'Guerrero' }, { id: '2', name: 'Luz', class: 'Paladín' }], deed: 'crimen' });
        expect(reacts[0].delta).toBe(-1);
    });

    test('M7.3: 13 misiones personales válidas en personales.json y quedadas.json', () => {
        expect(validateBattery('quedadas', quedadas)).toEqual([]);
        expect(validateBattery('personales', personales)).toEqual([]);
        expect(personales.rows.length).toBe(13);
        const meet = readMeetupRows(quedadas);
        for (const row of readQuestRows(personales)) {
            expect(checkQuest(row, questInfo(meet, row.quest))).toEqual([]);
        }
    });
});
