import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDialogues, startDialogue, dialogueView, choose } from '../public/scripts/game-engine/campaign/dialogues.js';
import { filterInterestingAsides } from '../public/scripts/game-engine/ui/vn-aside.js';
import { tameCreature, tamedBonuses, buildOutpost, rollBiomeAilment, cureBiomeAilment, OUTPOST_COST } from '../public/scripts/game-engine/campaign/survival-advanced.js';
import { cookRecipe, eatMeal } from '../public/scripts/game-engine/campaign/survival-crafting.js';
import { bossPhase, createTelegraph, resolveTelegraphs, pickLairAction, spendLegendaryResistance } from '../public/scripts/game-engine/combat/boss-phases.js';
import { inspectCreature } from '../public/scripts/game-engine/compendio/bestiary.js';
import { relicTierOf } from '../public/scripts/game-engine/rules/evolving-relics.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gremio = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/mundos/gremio.pack.json'), 'utf8'));

describe('Integración punta a punta · Cohesión del juego desde minuto 0 hasta jefe', () => {
    test('1. Prólogo de Puerto Alba: cadena coherente y diálogo de Brunilda bloqueado hasta abrir la-prueba', () => {
        const milestones = gremio.plot.milestones;
        expect(milestones.map((/** @type {any} */ m) => m.id)).toEqual([
            'el-muelle', 'la-charla', 'el-gremio', 'la-prueba', 'el-tablon',
        ]);

        const brunilda = /** @type {any} */ (readDialogues(gremio.dialogues).find(d => d.id === 'brunilda-la-casa'));
        const dwarf = { name: 'Thorin', race: 'Enano', class: 'Guerrero', level: 1, strength: 14, dexterity: 10, constitution: 14, intelligence: 10, wisdom: 10, charisma: 10 };

        const beforeWorld = { open: ['el-gremio'], done: ['el-muelle', 'la-charla'] };
        const beforeState = startDialogue(brunilda, { hero: dwarf, world: beforeWorld });
        const beforeOpts = dialogueView(beforeState, dwarf, beforeWorld).options.map(o => o.id);
        expect(beforeOpts).toContain('quiero-entrar');
        expect(beforeOpts).not.toContain('enano');
        expect(beforeOpts).not.toContain('bajar');

        const entered = choose(beforeState, 'quiero-entrar', { hero: dwarf, world: beforeWorld });
        expect(entered.effects).toEqual([{ kind: 'milestone', id: 'el-gremio' }]);

        const afterWorld = { open: ['la-prueba'], done: ['el-muelle', 'la-charla', 'el-gremio'] };
        const afterOpts = dialogueView(startDialogue(brunilda, { hero: dwarf, world: afterWorld }), dwarf, afterWorld).options.map(o => o.id);
        expect(afterOpts).toEqual(expect.arrayContaining(['bajar', 'bodega', 'enano']));
    });

    test('2. Post-victoria limpia ruido táctico en novela visual y conserva logros', () => {
        const filtered = filterInterestingAsides([
            { kind: 'info', text: 'Thorin puede moverse 30 pies y tiene a su alcance a Rata de bodega 2.' },
            { kind: 'info', text: 'Rata de bodega está a 10 pies.' },
            { kind: 'info', text: 'Cumplido: acabar con las ratas.' },
        ], 2);
        expect(filtered.map(l => l.text)).toEqual(['Cumplido: acabar con las ratas.']);
    });

    test('3. Viaje + Supervivencia unificada: montura domada, puesto avanzado, cocina y dolencias', () => {
        let state = {
            resources: { ...OUTPOST_COST, fibra: 12, bayas: 5, agua_pura: 4, carne_cruda: 2, madera: 20, hierbas: 3 },
            stations: ['hoguera'],
            meals: {},
            vitals: { h1: { hunger: 40, thirst: 40, sleep: 50, warmth: 16, thermalBand: 'templado', buffs: [] } },
            tamed: [],
            outposts: [],
            ailments: {},
        };

        const tamed = tameCreature(state, 'caballo_guerra');
        expect(tamed.ok).toBe(true);
        expect(tamedBonuses(tamed.state).travelBonus).toBeGreaterThanOrEqual(0.25);

        const cooked = cookRecipe(tamed.state, 'carne_brasa');
        expect(cooked.ok).toBe(true);
        const eaten = eatMeal(cooked.state, 'carne_brasa', 'h1');
        expect(eaten.ok).toBe(true);
        expect(eaten.state.vitals.h1.hunger).toBeGreaterThan(40);

        const op = buildOutpost(eaten.state, { locationName: 'Paso Boreal', regionId: 'norte', day: 5 });
        expect(op.ok).toBe(true);
        expect(rollBiomeAilment({ biome: 'nieve', tempBand: 'helado', protectedByOutpost: true, random: () => 0.01 })).toBeNull();

        const ailment = rollBiomeAilment({ biome: 'nieve', tempBand: 'helado', protectedByOutpost: false, random: () => 0.05 });
        expect(ailment?.id).toBe('congelacion_profunda');
        const cured = cureBiomeAilment({ ...op.state, ailments: { h1: [ailment.id] } }, 'h1', ailment.id);
        expect(cured.ok).toBe(true);
        expect(cured.state.ailments.h1).toBeUndefined();
    });

    test('4. Combate de jefe completo: fases, telegrafiados, guarida, LR, inspector y reliquia evolutiva', () => {
        const boss = {
            instanceId: 'boss-1',
            name: 'Señor de la Cripta',
            cr: 12,
            boss: true,
            legendary: true,
            maxHp: 200,
            currentHp: 90,
            armorClass: 18,
            weakness: 'Radiante',
            vulnerabilities: ['radiante'],
            legendaryResistances: 2,
        };
        const phase = bossPhase({ enemy: boss, band: ['Esqueleto', 'Señor de la Cripta'] });
        expect(phase).toBeTruthy();

        const tg = createTelegraph({ bossId: boss.instanceId, name: 'Embiste de fase', cells: [{ x: 3, y: 4 }], damageDice: '3d6', resolvesOnRound: 3 });
        expect(resolveTelegraphs({ telegraphs: [tg], round: 3, combatants: [{ name: 'Thorin', gridX: 3, gridY: 4 }] }).hits).toHaveLength(1);

        const lair = pickLairAction({ biome: 'cripta', round: 2, targets: [{ name: 'Thorin' }], random: () => 0.2 });
        expect(lair.initiative).toBe(20);

        expect(spendLegendaryResistance(boss).left).toBe(1);
        expect(inspectCreature({ creature: boss, checkTotal: 20, studied: true }).lines.join(' ')).toMatch(/Radiante/);

        const relic = {
            name: 'Hacha del Alba',
            evolution: [
                { tier: 1, title: 'Latente', deed: 'bosses', threshold: 0, bonus: {} },
                { tier: 2, title: 'Despierta', deed: 'bosses', threshold: 1, bonus: { attack: 1 } },
            ],
        };
        expect(relicTierOf(relic, { bosses: 1 }).tier).toBe(2);
    });
});
