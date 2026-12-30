/**
 * Pruebas de encuentros estilo Bannerlord y recolección territorial finita con respawn
 * en el Overworld (`overworld-encounters.js`, `overworld-actors.js`, `overworld-resources.js`).
 */

import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildOverworldEncounter, resolveOverworldEncounter } from '../public/scripts/game-engine/world/overworld-encounters.js';
import { stepOverworldActors } from '../public/scripts/game-engine/world/overworld-actors.js';
import { tileResourceStatus, consumeTileHarvest } from '../public/scripts/game-engine/world/overworld-resources.js';

describe('encuentros estilo Bannerlord en el Overworld', () => {
    test('bandidos exigen peaje y permiten pagar, intimidar, pelear o huir', () => {
        const actor = { id: 'b1', kind: 'bandidos', name: 'Partida de bandidos', cr: 3, disposition: 'hostile' };
        const enc = buildOverworldEncounter({ actor, partyGold: 10 });
        expect(enc.goldDemand).toBe(24);
        const payOpt = enc.options.find(o => o.id === 'pay');
        expect(payOpt?.disabled).toBe(true);
        expect(enc.options.map(o => o.id)).toEqual(['pay', 'intimidate', 'fight', 'flee']);

        const richEnc = buildOverworldEncounter({ actor, partyGold: 50 });
        expect(resolveOverworldEncounter({ encounter: richEnc, optionId: 'pay', actor, partyGold: 50 })).toMatchObject({
            ok: true,
            outcome: 'paid',
            goldDelta: -24,
        });
        expect(resolveOverworldEncounter({ encounter: richEnc, optionId: 'intimidate', actor, rollD20: () => 15, bonus: 2 }).outcome).toBe('escaped');
        expect(resolveOverworldEncounter({ encounter: richEnc, optionId: 'intimidate', actor, rollD20: () => 2, bonus: 0 }).outcome).toBe('combat');
    });

    test('alfa/bestias no piden oro y reducen CD al ahuyentar con antorcha', () => {
        const actor = { id: 'a1', kind: 'alfa', name: 'Lobo alfa', cr: 4, disposition: 'hostile' };
        const noTorch = buildOverworldEncounter({ actor, partyGold: 200, hasTorch: false });
        const withTorch = buildOverworldEncounter({ actor, partyGold: 200, hasTorch: true });
        expect(noTorch.options.find(o => o.id === 'pay')).toBeUndefined();
        expect(withTorch.options.find(o => o.id === 'scare')?.dc).toBeLessThan(noTorch.options.find(o => o.id === 'scare')?.dc ?? 99);
    });

    test('cazador ofrece soborno o engaño; caravana vende provisiones; patrulla reacciona a bounty', () => {
        const hunter = { id: 'h1', kind: 'cazador', name: 'Cazador Gris', cr: 5, disposition: 'hostile' };
        const hEnc = buildOverworldEncounter({ actor: hunter, partyGold: 100, bounty: 40 });
        expect(hEnc.goldDemand).toBe(40);
        expect(resolveOverworldEncounter({ encounter: hEnc, optionId: 'pay', actor: hunter, partyGold: 100 }).clearBounty).toBe(true);

        const caravan = { id: 'c1', kind: 'caravana', name: 'Caravana mercante', cr: 1, disposition: 'friendly' };
        const cEnc = buildOverworldEncounter({ actor: caravan, partyGold: 20 });
        const bought = resolveOverworldEncounter({ encounter: cEnc, optionId: 'buy_supplies', actor: caravan, partyGold: 20 });
        expect(bought.outcome).toBe('bought');
        expect(bought.goldDelta).toBe(-12);
        expect(bought.resourcesDelta.bayas).toBeGreaterThan(0);

        const patrol = { id: 'p1', kind: 'patrulla', name: 'Patrulla local', cr: 2, disposition: 'neutral' };
        expect(buildOverworldEncounter({ actor: patrol, bounty: 0 }).options.map(o => o.id)).toEqual(['rumors', 'leave']);
        expect(buildOverworldEncounter({ actor: patrol, bounty: 30 }).options.map(o => o.id)).toEqual(['pay', 'bluff', 'fight']);
    });

    test('stepOverworldActors devuelve caught cuando un actor hostil alcanza la casilla del grupo', () => {
        const state = {
            width: 5,
            height: 5,
            partyPos: { x: 2, y: 2 },
            tiles: Array.from({ length: 5 }, () => Array(5).fill('llanura')),
        };
        const actors = [{ id: 'b1', kind: 'bandidos', name: 'Bandidos', disposition: 'hostile', x: 2, y: 1 }];
        const res = stepOverworldActors({ state, actors, random: () => 0.5 });
        expect(res.caught.length).toBe(1);
        expect(res.caught[0].x).toBe(2);
        expect(res.caught[0].y).toBe(2);
    });
});

describe('recolección finita por terreno y respawn', () => {
    const baseState = () => ({
        tiles: [
            ['bosque', 'montana', 'camino'],
            ['llanura', 'agua', 'llanura'],
        ],
        pois: [{ id: 'town', kind: 'pueblo', x: 2, y: 1, name: 'Puerto Alba' }],
        tileNodes: {},
    });

    test('cada terreno ofrece solo sus recursos y bloquea camino/agua/pueblo', () => {
        const state = baseState();
        const forest = tileResourceStatus({ state, x: 0, y: 0, day: 1 });
        expect(forest.canGather).toBe(true);
        expect(forest.nodes.map(n => n.id)).toEqual(['talar_pino', 'arbustos_bosque', 'caza_bosque']);
        expect(forest.nodes.some(n => /veta|plata|roca/.test(n.id))).toBe(false);

        const mountain = tileResourceStatus({ state, x: 1, y: 0, day: 1 });
        expect(mountain.nodes.map(n => n.id)).toEqual(['veta_montana', 'veta_plata']);
        expect(mountain.nodes.some(n => /talar|madera|bayas/.test(n.id))).toBe(false);

        expect(tileResourceStatus({ state, x: 2, y: 0, day: 1 }).canGather).toBe(false);
        expect(tileResourceStatus({ state, x: 1, y: 1, day: 1 }).canGather).toBe(false);
        expect(tileResourceStatus({ state, x: 2, y: 1, day: 1 }).canGather).toBe(false);
    });

    test('al agotarse exige esperar respawnDays días para regenerar', () => {
        let state = baseState();
        state = consumeTileHarvest({ state, x: 1, y: 0, day: 10 });
        expect(tileResourceStatus({ state, x: 1, y: 0, day: 10 }).usesLeft).toBe(1);

        state = consumeTileHarvest({ state, x: 1, y: 0, day: 10 });
        const depleted = tileResourceStatus({ state, x: 1, y: 0, day: 10 });
        expect(depleted.canGather).toBe(false);
        expect(depleted.usesLeft).toBe(0);
        expect(depleted.daysUntilRespawn).toBe(5);

        const waiting = tileResourceStatus({ state, x: 1, y: 0, day: 13 });
        expect(waiting.canGather).toBe(false);
        expect(waiting.daysUntilRespawn).toBe(2);

        const respawned = tileResourceStatus({ state, x: 1, y: 0, day: 15 });
        expect(respawned.canGather).toBe(true);
        expect(respawned.usesLeft).toBe(respawned.maxUses);
    });

    test('overworld-view.js y world-map.js están cableados con Recursos aquí y encounterActor', () => {
        const view = readFileSync(resolve('../public/scripts/game-engine/ui/overworld-view.js'), 'utf8');
        const map = readFileSync(resolve('../public/scripts/party/world-map.js'), 'utf8');
        expect(view).toContain('Recursos aquí');
        expect(view).toContain('res?.encounterActor');
        expect(map).toContain('buildOverworldEncounter');
        expect(map).toContain('consumeTileHarvest');
    });
});
