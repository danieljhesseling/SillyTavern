import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    ORDER_RANKS,
    GUILD_ORDERS,
    defaultOrdersState,
    rankForPoints,
    joinGuildOrder,
    generateRadiantJob,
    advanceOrderMission,
    orderBonuses,
} from '../public/scripts/game-engine/campaign/guild-orders.js';
import {
    bountyByRegion,
    guardEncounterChoices,
    resolveBribe,
} from '../public/scripts/game-engine/campaign/crime.js';
import {
    MASTERY_DISCIPLINES,
    bonusForMasteryLevel,
    gainMasteryXp,
    masterySummary,
} from '../public/scripts/game-engine/rules/skill-mastery.js';
import {
    HOMESTEAD_TIERS,
    HOMESTEAD_ROOMS,
    acquireOrUpgradeHomestead,
    buildHomesteadRoom,
    mountTrophy,
    storeMannequinLoadout,
    swapMannequinLoadout,
    experimentAlchemy,
    disenchantItem,
    homesteadPassiveBonuses,
} from '../public/scripts/game-engine/campaign/homestead.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Oleada S3 · SK3 Órdenes ingresables y bounty por comarca', () => {
    test('SK3.1–SK3.2: 4 órdenes, 5 rangos, tensión entre rivales, giro en misión 4, reliquia y radiantes', () => {
        expect(Object.keys(GUILD_ORDERS)).toEqual([
            'orden_alba', 'cofradia_sombra', 'circulo_arcano', 'hermandad_cazadores',
        ]);
        expect(ORDER_RANKS.map(r => r.id)).toEqual(['iniciado', 'agente', 'veterano', 'campeon', 'maestro']);

        let state = defaultOrdersState();
        const joinAlba = joinGuildOrder(state, 'orden_alba', { day: 1 });
        expect(joinAlba.ok).toBe(true);
        state = joinAlba.state;

        // Completar primera misión de Alba (30 pts -> rango Agente)
        const m1 = advanceOrderMission(state, 'orden_alba', { day: 2 });
        expect(m1.ok).toBe(true);
        expect(m1.rankedUp).toBe(true);
        expect(m1.newRank.id).toBe('agente');
        state = m1.state;

        // Al entrar en la orden rival (Cofradía de la Sombra) baja 10 pts en Orden del Alba
        const joinSombra = joinGuildOrder(state, 'cofradia_sombra', { day: 3 });
        expect(joinSombra.ok).toBe(true);
        expect(joinSombra.tensionLine).toMatch(/Tensión/);
        expect(joinSombra.state.orden_alba.points).toBe(20);
        state = joinSombra.state;

        // Avanzar cadena completa de la Sombra (misiones 1..5, giro en 4, reliquia al completar)
        let sawTwist = false;
        let gotRelic = false;
        for (let i = 0; i < 5; i++) {
            const step = advanceOrderMission(state, 'cofradia_sombra', { day: 4 + i });
            expect(step.ok).toBe(true);
            if (step.isTwist) sawTwist = true;
            if (step.relicGranted) gotRelic = true;
            state = step.state;
        }
        expect(sawTwist).toBe(true);
        expect(gotRelic).toBe(true);
        expect(rankForPoints(state.cofradia_sombra.points).id).toBe('maestro');

        // Encargos radiantes infinitos tras terminar la cadena
        const radJob = generateRadiantJob('cofradia_sombra', 'seed-1');
        expect(radJob).not.toBeNull();
        const radDone = advanceOrderMission(state, 'cofradia_sombra', { day: 20, seed: 'seed-1' });
        expect(radDone.state.cofradia_sombra.radiantDone).toBe(1);

        const bonuses = orderBonuses(radDone.state);
        expect(bonuses.activeOrders.length).toBe(2);
        expect(bonuses.relics.length).toBe(1);
        expect(bonuses.totalStipend).toBeGreaterThan(100);
    });

    test('SK3.3: bountyByRegion, guardEncounterChoices y resolveBribe', () => {
        const regions = bountyByRegion(
            { 'Puerto Alba': 2, 'Aldea Norte': 1, 'Bastión Sur': 3 },
            [
                { name: 'Puerto Alba', region: 'Costa' },
                { name: 'Aldea Norte', region: 'Costa' },
                { name: 'Bastión Sur', region: 'Sierra' },
            ],
        );
        expect(regions.Costa.level).toBe(3);
        expect(regions.Costa.fine).toBe(45);
        expect(regions.Sierra.level).toBe(3);

        const encounter = guardEncounterChoices({ wanted: { 'Puerto Alba': 2 }, place: 'Puerto Alba', region: 'Costa', purse: 50 });
        expect(encounter.recognized).toBe(true);
        expect(encounter.choices.map(c => c.id)).toEqual(['pagar', 'sobornar', 'huir', 'calabozo']);

        const noGold = resolveBribe({ rollTotal: 20, dc: 14, bribeCost: 30, purse: 10, wanted: { 'Puerto Alba': 2 }, place: 'Puerto Alba' });
        expect(noGold.ok).toBe(false);

        const okBribe = resolveBribe({ rollTotal: 16, dc: 14, bribeCost: 18, purse: 50, wanted: { 'Puerto Alba': 2 }, place: 'Puerto Alba' });
        expect(okBribe.success).toBe(true);
        expect(okBribe.paid).toBe(18);
        expect(okBribe.wanted['Puerto Alba']).toBe(1);

        const failBribe = resolveBribe({ rollTotal: 8, dc: 14, bribeCost: 18, purse: 50, wanted: { 'Puerto Alba': 2 }, place: 'Puerto Alba' });
        expect(failBribe.success).toBe(false);
        expect(failBribe.wanted['Puerto Alba']).toBe(3);
    });
});

describe('Oleada S3 · SK5 Maestría por uso, Hogar Hearthfire y Alquimia/Encantamiento', () => {
    test('SK5.1: gainMasteryXp sube niveles con micro-bonos acotados [0..3]', () => {
        expect(Object.keys(MASTERY_DISCIPLINES)).toEqual(['espadas', 'arcos', 'magia', 'sigilo', 'persuasion', 'cerraduras']);
        expect(bonusForMasteryLevel(1)).toBe(0);
        expect(bonusForMasteryLevel(3)).toBe(1);
        expect(bonusForMasteryLevel(6)).toBe(2);
        expect(bonusForMasteryLevel(10)).toBe(3);

        const res = gainMasteryXp({}, 'cerraduras', 80);
        expect(res.leveledUp).toBe(true);
        expect(res.newLevel).toBe(3);
        expect(res.bonus).toBe(1);

        const summary = masterySummary(res.state);
        expect(summary.length).toBe(6);
        expect(summary.find(s => s.id === 'cerraduras')?.level).toBe(3);
    });

    test('SK5.2: Hogar Hearthfire — compra, salas, trofeos, maniquíes y bonos pasivos', () => {
        expect(Object.keys(HOMESTEAD_TIERS).length).toBe(4);
        expect(Object.keys(HOMESTEAD_ROOMS).length).toBe(5);

        const bought = acquireOrUpgradeHomestead({}, 'casa', { gold: 500, name: 'Villa del Alba' });
        expect(bought.ok).toBe(true);
        expect(bought.cost).toBe(280);

        const r1 = buildHomesteadRoom(bought.state, 'sala_trofeos', { gold: 300 });
        expect(r1.ok).toBe(true);
        const r2 = buildHomesteadRoom(r1.state, 'armeria', { gold: 300 });
        expect(r2.ok).toBe(true);
        const r3 = buildHomesteadRoom(r2.state, 'establo', { gold: 300 });
        expect(r3.ok).toBe(true);
        // Límite de 3 salas en 'casa'
        const r4 = buildHomesteadRoom(r3.state, 'laboratorio', { gold: 300 });
        expect(r4.ok).toBe(false);

        const trophy = mountTrophy(r3.state, { id: 'alfa-lobo', label: 'Cabeza de Lobo Alfa', bonus: '+1 Supervivencia' });
        expect(trophy.ok).toBe(true);

        const saved = storeMannequinLoadout(trophy.state, 'Set Fuego', [{ name: 'Coraza ígnea' }]);
        expect(saved.ok).toBe(true);
        const swapped = swapMannequinLoadout(saved.state, 'Set Fuego');
        expect(swapped.ok).toBe(true);
        expect(swapped.items.length).toBe(1);

        const bonuses = homesteadPassiveBonuses(swapped.state, 2);
        expect(bonuses.roomsCount).toBe(3);
        expect(bonuses.restHpBonus).toBe(8);
        expect(bonuses.stableTravelBonus).toBeGreaterThan(0);
        expect(bonuses.trophyBonuses.length).toBe(1);
    });

    test('SK5.3: Alquimia experimental y desencantamiento de objetos mágicos', () => {
        const match = experimentAlchemy({}, 'hierbas', 'bayas');
        expect(match.ok).toBe(true);
        expect(match.discovered).toBe('curacion');
        expect(match.potion?.name).toMatch(/curación/i);
        expect(match.state.discoveredProperties.hierbas).toContain('curacion');

        const mismatch = experimentAlchemy(match.state, 'setas', 'agua_pura');
        expect(mismatch.ok).toBe(false);

        const nonMagic = disenchantItem(match.state, { name: 'Daga oxidada', rarity: 'comun' });
        expect(nonMagic.ok).toBe(false);

        const magic = disenchantItem(match.state, { name: 'Espada rúnica', rarity: 'raro', enchantment: 'Filo de Escarcha' });
        expect(magic.ok).toBe(true);
        expect(magic.state.learnedEnchantments).toContain('Filo de Escarcha');

        const dup = disenchantItem(magic.state, { name: 'Hacha rúnica', rarity: 'raro', enchantment: 'Filo de Escarcha' });
        expect(dup.ok).toBe(false);
    });
});

describe('Oleada S3 · Conexión real en party/', () => {
    test('hub.js, survival.js, board.js y travel.js conectan SK3 y SK5', () => {
        const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const hub = read('public/scripts/party/hub.js');
        const survival = read('public/scripts/party/survival.js');
        const board = read('public/scripts/party/board.js');
        const travel = read('public/scripts/party/travel.js');

        expect(hub).toMatch(/guild-orders\.js/);
        expect(hub).toMatch(/homestead\.js/);
        expect(hub).toMatch(/export function enlistInGuildOrder/);
        expect(hub).toMatch(/export function completeGuildOrderStep/);
        expect(hub).toMatch(/export function buyOrUpgradeHomestead/);
        expect(hub).toMatch(/export function runHomesteadAlchemy/);
        expect(hub).toMatch(/export function disenchantAtHomestead/);

        expect(survival).toMatch(/skill-mastery\.js/);
        expect(survival).toMatch(/export function awardSkillMastery/);
        expect(survival).toMatch(/export function partyMasterySummary/);

        expect(board).toMatch(/awardSkillMastery/);
        expect(travel).toMatch(/bountyByRegion/);
        expect(travel).toMatch(/export function tryBribeGuards/);
    });
});
