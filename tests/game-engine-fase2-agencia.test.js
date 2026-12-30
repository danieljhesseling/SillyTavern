/**
 * Pruebas unitarias de Fase 2: agencia libre sin IA (`npc-agency.js`), modelo de creación
 * procedural rico (`procedural-world.js` + `seed-pack.js`), retratos sin silueta (`MG2`),
 * trofeos de jefes y forja ampliada (`trophies.js`), cadenas de encargos (`contract-chains.js`),
 * inversiones de compañía (`company-investments.js`) y botones de UI (`action-chips.js`).
 */

import fs from 'node:fs';
import { describe, test, expect } from '@jest/globals';
import { createCompendium } from '../public/scripts/game-engine/compendio/compendio.js';
import { createSeededRandom } from '../public/scripts/game-engine/combat/seeded-random.js';
import {
    agencyActionsFor, bribeOffer, resolveBribe, pickpocketDC, pickpocketOutcome, microContractFromNpc,
} from '../public/scripts/game-engine/campaign/npc-agency.js';
import {
    WORLD_ARCHETYPES, archetypeFor, buildProceduralRegions, enrichDiscoveredPlace, heroBackgroundHook,
} from '../public/scripts/game-engine/world-builder/procedural-world.js';
import { seedCampaignPack } from '../public/scripts/game-engine/campaign/seed-pack.js';
import { validatePack } from '../public/scripts/game-engine/campaign/campaign-pack.js';
import { checkCampaign } from '../public/scripts/game-engine/campaign/campaign-check.js';
import { proceduralPortrait, artFor, setPixelManifest } from '../public/scripts/game-engine/ui/pixel-art.js';
import {
    BOSS_TROPHIES, isBossTrophy, trophiesOf, materialKind, materialsOf, canCraft, craftedItemFor,
} from '../public/scripts/game-engine/campaign/trophies.js';
import {
    buildContractChain, startChain, currentChainStep, resolveChainStep, isChainReadyForBoard, chainSummary, chainBonusTotals,
} from '../public/scripts/game-engine/campaign/contract-chains.js';
import {
    COMPANY_INVESTMENTS, readInvestments, investmentOffers, buyInvestment, companyBonuses,
} from '../public/scripts/game-engine/campaign/company-investments.js';
import { encounterChance } from '../public/scripts/game-engine/world/encounters.js';
import { buildActionChips } from '../public/scripts/game-engine/ui/shell/action-chips.js';

const read = (/** @type {string} */ p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const battery = (/** @type {string} */ name) => read(`../public/compendio/${name}.json`).rows;
const compendium = () => createCompendium(Object.fromEntries(
    ['actos', 'nombres', 'mundo', 'facciones', 'bestiario', 'frases'].map(d => [d, battery(d)]),
));
const manifest = read('../public/img/game-engine/pixel/manifest.json');

describe('Fase 2 · Agencia libre con cualquier PNJ (G1.1)', () => {
    const npc = {
        name: 'Marta la Posadera',
        trade: 'Posadera',
        knows: 'Quién cruzó el puente anoche.',
        secret: 'Esconde un mapa bajo el mostrador.',
    };
    const guard = { name: 'Alguacil Torres', trade: 'Guardia', knows: 'La orden del concejo.' };

    test('agencyActionsFor ofrece verbos en modo libre y se oculta en enfrentamiento', () => {
        expect(agencyActionsFor({ npc, confronting: true, freeMode: true })).toEqual([]);
        const actions = agencyActionsFor({ npc, locationType: 'village', services: ['posada'], purse: 100, freeMode: true });
        expect(actions.map(a => a.id)).toEqual(['pedir_trabajo', 'sobornar', 'robar', 'retar_dados']);
        expect(actions.every(a => a.enabled)).toBe(true);
    });

    test('soborno: calcula coste, puede ofender a una autoridad y desbloquear secretos', () => {
        const cheap = bribeOffer({ npc, attitude: 0, purse: 5 });
        expect(cheap.ok).toBe(false);
        expect(cheap.reason).toMatch(/No llega/);

        const guardOffer = bribeOffer({ npc: guard, attitude: -1, purse: 200 });
        expect(guardOffer.risky).toBe(true);
        expect(guardOffer.cost).toBeGreaterThan(bribeOffer({ npc, attitude: 0, purse: 200 }).cost);

        const offended = resolveBribe({ npc: guard, amount: guardOffer.cost, attitude: -1, random: () => 0.1 });
        expect(offended.accepted).toBe(false);
        expect(offended.offended).toBe(true);
        expect(offended.attitudeDelta).toBe(-1);

        const ok = resolveBribe({ npc, amount: 40, attitude: 0, random: () => 0.9 });
        expect(ok.accepted).toBe(true);
        expect(ok.revealsKnows).toBe(true);
        expect(ok.unlocksSecret).toBe(true);
    });

    test('carterismo: éxito da botín; fallo sube wanted y multa', () => {
        const dcVillage = pickpocketDC({ npc, locationType: 'village', attitude: 0 });
        const dcGuard = pickpocketDC({ npc: guard, locationType: 'city', attitude: -2 });
        expect(dcGuard).toBeGreaterThan(dcVillage);

        const win = pickpocketOutcome({ success: true, npc, place: 'Aldea', wanted: {}, random: () => 0.8 });
        expect(win.ok).toBe(true);
        expect(win.gold).toBeGreaterThan(0);
        expect(win.trinket).toBeTruthy();

        const fail = pickpocketOutcome({ success: false, npc, place: 'Aldea', wanted: { Aldea: 1 }, random: () => 0.2 });
        expect(fail.ok).toBe(false);
        expect(fail.wanted.Aldea).toBe(2);
        expect(fail.fine).toBeGreaterThan(0);
        expect(fail.attitudeDelta).toBe(-2);
    });

    test('microContractFromNpc es determinista y se adapta al oficio y sitio', () => {
        const a = microContractFromNpc({
            npc, place: 'Pueblo', places: ['Pueblo', 'Molino Viejo'], bestiary: ['Lobo'], day: 3, level: 2, random: createSeededRandom('mc1'),
        });
        const b = microContractFromNpc({
            npc, place: 'Pueblo', places: ['Pueblo', 'Molino Viejo'], bestiary: ['Lobo'], day: 3, level: 2, random: createSeededRandom('mc1'),
        });
        expect(a).toEqual(b);
        expect(a.patron).toBe(npc.name);
        expect(a.locationName).toBe('Molino Viejo');
        expect(a.source).toBe('npc');
    });
});

describe('Fase 2 · Modelo de creación procedural rico + MG2 retratos', () => {
    test('archetypeFor detecta los 5 arquetipos temáticos', () => {
        expect(Object.keys(WORLD_ARCHETYPES)).toEqual(['frontera', 'terror', 'intriga', 'guerra', 'misterio']);
        expect(archetypeFor({ genre: 'Horror gótico', synopsis: 'Niebla y vampiros' })).toBe('terror');
        expect(archetypeFor({ genre: 'Intriga en el puerto', synopsis: 'Comercio y gremios' })).toBe('intriga');
        expect(archetypeFor({ genre: 'Asedio', synopsis: 'Guerra de hierro' })).toBe('guerra');
        expect(archetypeFor({ genre: 'Arcano', synopsis: 'Ruinas y culto antiguo' })).toBe('misterio');
        expect(archetypeFor({ genre: 'Frontera salvaje', synopsis: 'Bosque del norte' })).toBe('frontera');
    });

    test('seedCampaignPack genera regiones, coordenadas, sights, rumores, secretos y reliquia válidos', () => {
        const row = {
            id: 'test-semilla',
            name: 'Las Brumas del Norte',
            genre: 'Terror gótico',
            synopsis: 'Una comarca envuelta en niebla fría y secretos.',
            seed: 'brumas-test-42',
            levels: [1, 4],
        };
        const { pack, made } = seedCampaignPack({ row, compendium: compendium() });
        expect(made).toBe(true);
        expect(pack.world.regions.length).toBeGreaterThanOrEqual(2);
        expect(pack.world.regions.some((/** @type {any} */ r) => r.encounters.length > 0)).toBe(true);
        expect(pack.locations.filter((/** @type {any} */ l) => !l.hidden).every((/** @type {any} */ l) => l.map && Number.isFinite(l.map.x) && Number.isFinite(l.map.y))).toBe(true);
        expect(pack.locations.some((/** @type {any} */ l) => Array.isArray(l.sights) && l.sights.length > 0)).toBe(true);
        expect(pack.rumors.length).toBeGreaterThan(0);
        expect(pack.npcs.some((/** @type {any} */ n) => Boolean(n.secret) && Boolean(n.voice) && Boolean(n.wants))).toBe(true);
        expect(pack.items.length).toBeGreaterThanOrEqual(1);
        const found = validatePack(pack);
        expect(found.errors).toEqual([]);
        expect(checkCampaign(pack, { filled: [], validation: found }).verdict).toBe('lista');
    });

    test('enrichDiscoveredPlace y heroBackgroundHook son deterministas', () => {
        const base = { name: 'Pozo Cenizo', type: 'ruins', biome: 'bosque', routes: [{ to: 'Aldea', days: 1 }] };
        const a = enrichDiscoveredPlace({ place: base, here: 'Aldea', archetype: 'terror', random: createSeededRandom('dp1') });
        const b = enrichDiscoveredPlace({ place: base, here: 'Aldea', archetype: 'terror', random: createSeededRandom('dp1') });
        expect(a).toEqual(b);
        expect(a.sights.length).toBeGreaterThan(0);
        expect(a.notes).toMatch(/Salas conocidas/);

        const hook = heroBackgroundHook({
            hero: { name: 'Kael', class: 'Explorador' },
            locations: [{ name: 'Aldea' }],
            npcs: [{ name: 'Ramiro' }],
            archetype: 'frontera',
            random: createSeededRandom('hh1'),
        });
        expect(hook?.npc).toBe('Ramiro');
        expect(hook?.place).toBe('Aldea');
        expect(hook?.hook).toMatch(/Kael/);
    });

    test('buildProceduralRegions crea coordenadas sin solaparse en rango 14..86', () => {
        const built = buildProceduralRegions({
            locations: [
                { name: 'Aldea', biome: 'bosque', routes: [] },
                { name: 'Torre', biome: 'ruina', routes: [{ to: 'Aldea', days: 1 }] },
                { name: 'Cripta', biome: 'cripta', routes: [{ to: 'Torre', days: 2 }] },
            ],
            archetype: 'misterio',
            levels: [1, 5],
            compendium: compendium(),
            random: createSeededRandom('reg1'),
        });
        expect(built.regions.length).toBe(2);
        for (const loc of built.locations) {
            expect(loc.map.x).toBeGreaterThanOrEqual(14);
            expect(loc.map.x).toBeLessThanOrEqual(86);
            expect(loc.map.y).toBeGreaterThanOrEqual(16);
            expect(loc.map.y).toBeLessThanOrEqual(84);
        }
    });

    test('MG2: proceduralPortrait devuelve siempre un archivo real del manifiesto', () => {
        setPixelManifest(manifest);
        const samples = [
            { name: 'Ramiro', trade: 'Herrero' },
            { name: 'Lucía', trade: 'Posadera' },
            { name: 'Fray Tomás', trade: 'Cura' },
            { name: 'Inés', trade: 'Cazadora' },
            { name: 'Desconocido', trade: '' },
        ];
        const fileSet = new Set(manifest.files);
        for (const s of samples) {
            const url = proceduralPortrait(s);
            expect(url).toMatch(/^img\/game-engine\/pixel\/retratos\/heroes\/.+\.png$/);
            expect(fileSet.has(url.replace('img/game-engine/pixel/', ''))).toBe(true);
            // Determinista
            expect(proceduralPortrait(s)).toBe(url);
        }
        // artFor sin fallback sigue vacío para alguien inexistente; con fallback: true devuelve retrato
        expect(artFor('portrait', { name: 'Fulanito Inexistente 999' })).toEqual([]);
        expect(artFor('portrait', { name: 'Fulanito Inexistente 999', trade: 'Herrero', fallback: true }).length).toBe(1);
        setPixelManifest(null);
    });
});

describe('Fase 2 · Trofeos de jefes únicos y forja ampliada (E9.2)', () => {
    test('BOSS_TROPHIES caen para jefes/alfas y materialKind reconoce esencia', () => {
        expect(BOSS_TROPHIES.length).toBeGreaterThanOrEqual(5);
        expect(trophiesOf({ name: 'Lobo alfa', cr: 2 }, () => 0.99)).toEqual(['Piel de lobo alfa']);
        expect(trophiesOf({ name: 'Troll del puente', cr: 5 }, () => 0.99)).toEqual(['Sangre de troll']);
        expect(trophiesOf({ name: 'Engendro vampírico', cr: 5 }, () => 0.99)).toEqual(['Colmillo de engendro']);
        expect(isBossTrophy('Sangre de troll')).toBe(true);
        expect(materialKind('Sangre de troll')).toBe('esencia');
        expect(materialKind('Corazón de piedra')).toBe('esencia');
        expect(materialKind('Ceniza espectral')).toBe('esencia');
    });

    test('las 4 recetas nuevas funcionan con canCraft y craftedItemFor', () => {
        const party = [{
            id: '1',
            items: [
                { id: 'f1', name: 'Seda de araña' },
                { id: 'f2', name: 'Plumas negras' },
                { id: 'e1', name: 'Sangre de troll' },
                { id: 'p1', name: 'Piel de lobo' },
                { id: 'd1', name: 'Colmillo de engendro' },
            ],
        }];
        expect(materialsOf(party).esencia.map(m => m.itemId)).toEqual(['e1']);
        expect(canCraft({ recipe: 'capa_sigilo', party, purse: 100 }).ok).toBe(true);
        expect(canCraft({ recipe: 'amuleto_esencia', party, purse: 100 }).ok).toBe(true);
        expect(canCraft({ recipe: 'brazales_caza', party, purse: 150 }).ok).toBe(true);
        expect(canCraft({ recipe: 'arma_plata', party, purse: 200, weapon: { name: 'Espada larga' } }).ok).toBe(true);
        expect(craftedItemFor('capa_sigilo')?.item?.bonus?.stealth).toBe(1);
        expect(craftedItemFor('amuleto_esencia')?.item?.bonus?.saves).toBe(1);
        expect(craftedItemFor('brazales_caza')?.item?.bonus?.meleeDamage).toBe(1);
        expect(craftedItemFor('arma_plata', { name: 'Espada' })?.weaponPatch?.silvered).toBe(true);
    });
});

describe('Fase 2 · Cadenas de encargos de 3–5 pasos (E9.4)', () => {
    test('rango D crea 3 pasos; rango A crea 5 pasos y acumula bonos hasta el tablero', () => {
        const low = buildContractChain({
            contract: { id: 'c1', rank: 'D', title: 'Limpiar el molino', locationName: 'Molino', patron: 'Giles' },
            npcs: [{ name: 'Marta' }],
            random: () => 0.5,
        });
        expect(low.steps).toHaveLength(3);

        const high = buildContractChain({
            contract: { id: 'c2', rank: 'A', title: 'Asalto al fuerte', locationName: 'Fuerte', patron: 'Concejo' },
            npcs: [{ name: 'Ramiro' }],
            random: () => 0.5,
        });
        expect(high.steps).toHaveLength(5);

        let state = startChain(high);
        expect(chainSummary(state)).toBe('Paso 1/5: Seguir el rastro');
        state = resolveChainStep(state, { optionId: 'preguntar', success: true }).state;
        state = resolveChainStep(state, { optionId: 'desarmar', success: true }).state;
        const afterGiro = resolveChainStep(state, { optionId: 'parlamentar', success: true });
        expect(afterGiro.readyForBoard).toBe(true);
        expect(isChainReadyForBoard(afterGiro.state)).toBe(true);

        const totals = chainBonusTotals(afterGiro.state);
        expect(totals.extraGold).toBe(40);
    });
});

describe('Fase 2 · Inversiones de compañía de nivel alto (E9.3)', () => {
    test('requisitos, compra mixta arca+bolsas, no duplicados y bonos', () => {
        expect(COMPANY_INVESTMENTS.length).toBeGreaterThanOrEqual(5);
        const denied = buyInvestment({ guild: { renown: 0, gold: 1000 }, id: 'carta_real', purse: 1000 });
        expect(denied.ok).toBe(false);
        expect(denied.reason).toMatch(/Renombre 8/);

        const bought = buyInvestment({ guild: { renown: 10, gold: 400 }, id: 'carta_real', purse: 300 });
        expect(bought.ok).toBe(true);
        expect(bought.fromChest).toBe(400);
        expect(bought.fromPurse).toBe(200);
        expect(readInvestments(bought.guild)).toEqual(['carta_real']);
        expect(companyBonuses(bought.guild).rewardBonus).toBeCloseTo(0.15);

        const dup = buyInvestment({ guild: bought.guild, id: 'carta_real', purse: 9999 });
        expect(dup.ok).toBe(false);
        expect(investmentOffers({ guild: bought.guild, purse: 0, renown: 10 }).find(o => o.id === 'carta_real')?.owned).toBe(true);

        // scoutBonus reduce la probabilidad en encounterChance
        expect(encounterChance({ danger: 2, slot: 'morning', chancePenalty: 0.1 }))
            .toBeLessThan(encounterChance({ danger: 2, slot: 'morning' }));
    });
});

describe('Fase 2 · Botones de agencia en action-chips.js', () => {
    test('añade contract-step y case-open solo cuando se piden', () => {
        const plain = buildActionChips({ places: [{ name: 'Aldea' }] });
        expect(plain.some(c => c.id === 'case-open' || c.id === 'contract-step')).toBe(false);

        const rich = buildActionChips({
            contractStep: 'Paso 1/3: Seguir el rastro',
            caseOpen: { active: true, title: 'El robo' },
            limit: 12,
        });
        expect(rich.find(c => c.id === 'contract-step')?.label).toBe('Paso 1/3: Seguir el rastro');
        expect(rich.find(c => c.id === 'case-open')?.label).toBe('Caso: El robo');

        const freshCase = buildActionChips({ caseOpen: { active: false }, limit: 12 });
        expect(freshCase.find(c => c.id === 'case-open')?.label).toBe('Investigar casos');
    });
});
