import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    spendLegendaryResistance, pickLairAction, createTelegraph, resolveTelegraphs,
} from '../public/scripts/game-engine/combat/boss-phases.js';
import { pickPartyBanter, moralReactionFor } from '../public/scripts/game-engine/campaign/party-banter.js';
import { socketRune } from '../public/scripts/game-engine/rules/item-sockets.js';
import { relicTierOf } from '../public/scripts/game-engine/rules/evolving-relics.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (/** @type {string} */ rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Cohesión Bloque C · Cableado real de sistemas de combate, compañeros, runas y endgame', () => {
    test('boss-phases: Resistencia legendaria, guarida y telegrafiados funcionan', () => {
        const boss = { name: 'Strahd', boss: true, legendary: true, legendaryResistances: 2 };
        const r1 = spendLegendaryResistance(boss);
        expect(r1.used).toBe(true);
        expect(r1.left).toBe(1);
        const r2 = spendLegendaryResistance(boss);
        expect(r2.left).toBe(0);
        expect(spendLegendaryResistance(boss).used).toBe(false);

        const lair = pickLairAction({ biome: 'castillo', round: 2, targets: [{ name: 'Aria' }], random: () => 0.1 });
        expect(lair.initiative).toBe(20);
        expect(lair.line).toContain('Guarida');

        const tg = createTelegraph({ bossId: 'b1', name: 'Embiste', cells: [{ x: 2, y: 3 }], damageDice: '3d6', resolvesOnRound: 3 });
        expect(resolveTelegraphs({ telegraphs: [tg], round: 2, combatants: [{ name: 'Aria', gridX: 2, gridY: 3 }] }).hits).toHaveLength(0);
        const firing = resolveTelegraphs({ telegraphs: [tg], round: 3, combatants: [{ name: 'Aria', gridX: 2, gridY: 3 }] });
        expect(firing.hits).toHaveLength(1);
        expect(firing.hits[0].caught).toHaveLength(1);
    });

    test('banter dinámico y reacciones morales en tiempo real', () => {
        const party = [
            { id: '1', name: 'Aria', class: 'Guerrero' },
            { id: '2', name: 'Lucía', class: 'Paladín' },
            { id: '3', name: 'Sombra', class: 'Pícaro' },
        ];
        const banter = pickPartyBanter({ party, context: 'lluvia', random: () => 0 });
        expect(banter?.lines).toHaveLength(2);
        const reactions = moralReactionFor({ party, deed: 'crimen' });
        expect(reactions.find(r => r.name === 'Lucía')?.delta).toBeLessThan(0);
        expect(reactions.find(r => r.name === 'Sombra')?.delta).toBeGreaterThan(0);
    });

    test('engarce de runas y despertar de reliquias al vencer jefes', () => {
        const blade = { id: 'b1', name: 'Hoja Rúnica', rarity: 'raro', sockets: [] };
        const sock = socketRune(blade, 'runa-brasa');
        expect(sock.ok).toBe(true);
        expect(sock.item.sockets).toEqual(['runa-brasa']);

        const relic = {
            name: 'Espada del Alba',
            evolution: [
                { tier: 1, title: 'Latente', deed: 'bosses', threshold: 0, bonus: {} },
                { tier: 2, title: 'Despierta', deed: 'bosses', threshold: 1, bonus: { attack: 1 } },
            ],
        };
        expect(relicTierOf(relic, { bosses: 0 }).tier).toBe(1);
        expect(relicTierOf(relic, { bosses: 1 }).tier).toBe(2);
    });

    test('los sistemas del Bloque C están realmente invocados en runtime (no solo importados)', () => {
        expect(read('public/scripts/party/combat-flow.js')).toMatch(/runBossLairAndTelegraphs\(\)/);
        expect(read('public/scripts/party/combat-flow.js')).toMatch(/createTelegraph\(/);
        expect(read('public/scripts/party/combat-flow.js')).toMatch(/relicTierOf\(/);
        expect(read('public/scripts/party/magic.js')).toMatch(/spendLegendaryResistance\(/);
        expect(read('public/scripts/party/combat-bar.js')).toMatch(/inspectCreature\(/);
        expect(read('public/scripts/party/travel.js')).toMatch(/pickPartyBanter\(/);
        expect(read('public/scripts/party/town.js')).toMatch(/moralReactionFor\(/);
        expect(read('public/scripts/game-engine/ui/character-panel.js')).toMatch(/Engarzar runa/);
        expect(read('public/scripts/party/sheet.js')).toMatch(/onSocketRune:/);
        expect(read('public/scripts/game-engine/ui/endgame-panel.js')).toMatch(/onEnterAbyssFloor/);
        expect(read('public/scripts/party/hub.js')).toMatch(/onFightEliteHunt:/);
        expect(read('public/scripts/campaigns.js')).toMatch(/export async function createStartingHero/);
    });
});
