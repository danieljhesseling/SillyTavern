import {
    computeTemperature, tickVitals, applyConsumableVitals, applySleepRecovery, survivalAlertLevel,
} from '../public/scripts/game-engine/rules/survival-vitals.js';
import {
    defaultSkillState, gainSurvivalXp, unlockBlueprint, skillBonus, bestTaskForCompanion,
} from '../public/scripts/game-engine/rules/survival-skills.js';
import {
    nodesForBiome, toolTierFor, gatherFromNode, harvestEnemyResources, addResources,
} from '../public/scripts/game-engine/campaign/survival-resources.js';
import {
    createEmptySurvivalState, buildStation, cookRecipe, eatMeal, unlockCraftBlueprint, craftRecipe,
    assignCompanionTask, runCampProduction,
} from '../public/scripts/game-engine/campaign/survival-crafting.js';
import { createSeededRandom } from '../public/scripts/game-engine/combat/seeded-random.js';

describe('Supervivencia · Vitales y termorregulación', () => {
    test('nieve de noche produce hipotermia y equipo/hoguera la neutralizan', () => {
        const bare = computeTemperature({ biome: 'nieve', season: 'invierno', slot: 'noche', weather: 'nieve' });
        expect(bare.band.id).toBe('hipotermia');
        expect(bare.effectiveC).toBeLessThan(0);

        const warmed = computeTemperature({
            biome: 'nieve', season: 'invierno', slot: 'noche', weather: 'nieve',
            campStations: ['hoguera', 'refugio'],
            member: { items: [{ name: 'Abrigo de pieles gruesas' }] },
        });
        expect(warmed.effectiveC).toBeGreaterThan(bare.effectiveC);
        expect(['templado', 'frio']).toContain(warmed.band.id);
    });

    test('desierto de tarde en verano genera calor extremo y túnica fresca mitiga', () => {
        const hot = computeTemperature({ biome: 'desierto', season: 'verano', slot: 'tarde', weather: 'calor' });
        expect(['calor', 'insolacion']).toContain(hot.band.id);

        const cooled = computeTemperature({
            biome: 'desierto', season: 'verano', slot: 'tarde', weather: 'calor',
            member: { items: [{ name: 'Túnica fresca de lino' }] },
        });
        expect(cooled.effectiveC).toBeLessThan(hot.effectiveC);
    });

    test('tickVitals gasta más hambre en frío y más sed en calor', () => {
        const cold = tickVitals({
            vitals: { hunger: 100, thirst: 100, sleep: 100 },
            hours: 8, biome: 'nieve', season: 'invierno', slot: 'noche', weather: 'ventisca',
        });
        const hot = tickVitals({
            vitals: { hunger: 100, thirst: 100, sleep: 100 },
            hours: 8, biome: 'desierto', season: 'verano', slot: 'tarde', weather: 'calor',
        });
        expect(cold.vitals.hunger).toBeLessThan(hot.vitals.hunger);
        expect(hot.vitals.thirst).toBeLessThan(cold.vitals.thirst);
        expect(cold.damage).toBeGreaterThan(0);
    });

    test('comidas con buffos y recuperación de sueño funcionan correctamente', () => {
        const mealRes = applyConsumableVitals({
            vitals: { hunger: 30, thirst: 40, sleep: 50, buffs: [] },
            meal: { hunger: 50, thirst: 20, heal: 5, tempHp: 6, buff: { id: 'calor_caza', label: 'Calor', slotsLeft: 3, coldResist: 8 } },
        });
        expect(mealRes.vitals.hunger).toBe(80);
        expect(mealRes.vitals.buffs).toHaveLength(1);
        expect(mealRes.hpGain).toBe(5);
        expect(mealRes.tempHpGain).toBe(6);

        const sleepRes = applySleepRecovery({
            vitals: { hunger: 80, thirst: 80, sleep: 20 },
            hours: 8, sheltered: true, campStations: ['refugio'],
            member: { items: [{ name: 'Saco de dormir' }] },
        });
        expect(sleepRes.vitals.sleep).toBe(100);
        expect(survivalAlertLevel({ a: { hunger: 15, thirst: 80, sleep: 80, warmth: 18, thermalBand: 'templado', buffs: [] } }).level).toBe('critico');
    });
});

describe('Supervivencia · Habilidades y Puntos de Plano (Engramas)', () => {
    test('subir nivel otorga +2 puntos de plano y mejora bonificador', () => {
        let sk = defaultSkillState();
        expect(sk.blueprintPoints).toBe(3);
        const res = gainSurvivalXp(sk, 'mineria', 90);
        expect(res.leveledUp).toBe(true);
        expect(res.newLevel).toBeGreaterThanOrEqual(3);
        expect(res.pointsGained).toBe((res.newLevel - 1) * 2);
        expect(skillBonus(res.state, 'mineria').rollBonus).toBeGreaterThanOrEqual(1);

        const unl = unlockBlueprint(res.state, 'pico_hierro', 1);
        expect(unl.ok).toBe(true);
        expect(unl.state.unlockedBlueprints).toContain('pico_hierro');
        expect(unl.state.blueprintPoints).toBe(res.state.blueprintPoints - 1);
    });

    test('bestTaskForCompanion recomienda tareas acordes a clase/raza', () => {
        expect(bestTaskForCompanion({ charClass: 'Explorador' })).toBe('cazar');
        expect(bestTaskForCompanion({ charClass: 'Guerrero', race: 'Enano' })).toBe('minar');
        expect(bestTaskForCompanion({ charClass: 'Druida' })).toBe('recolectar');
    });
});

describe('Supervivencia · Recursos, Biomas, Herramientas y Despiece', () => {
    test('nodos distintos por bioma y herramientas mejoran rendimiento y vetas raras', () => {
        expect(nodesForBiome('bosque').some(n => n.id === 'talar_pino')).toBe(true);
        expect(nodesForBiome('nieve').some(n => n.id === 'hielo_cristal')).toBe(true);
        expect(nodesForBiome('costa').some(n => n.id === 'pesca_costa')).toBe(true);

        const partyIron = [{ items: [{ name: 'Pico de hierro', toolKind: 'pico', toolTier: 2 }] }];
        expect(toolTierFor(partyIron, 'pico')).toBe(2);

        const sk = gainSurvivalXp(defaultSkillState(), 'mineria', 100).state;
        const gathered = gatherFromNode({
            nodeId: 'veta_plata', biome: 'montaña', skillState: sk, party: partyIron,
            random: createSeededRandom('mina-1'), rollD20: () => 20,
        });
        expect(gathered.ok).toBe(true);
        expect(gathered.success).toBe(true);
        expect(gathered.gained.plata).toBeGreaterThan(0);
    });

    test('despiece de bestias devuelve materiales coherentes', () => {
        const wolf = harvestEnemyResources({ name: 'Lobo terrible' }, () => 0.2);
        expect(wolf.carne_cruda).toBeGreaterThan(0);
        expect(wolf.piel_cruda).toBeGreaterThan(0);

        const spider = harvestEnemyResources({ name: 'Araña gigante' }, () => 0.2);
        expect(spider.fibra).toBeGreaterThan(0);
    });
});

describe('Supervivencia · Estaciones, Cocina, Crafteo Tiers 1–4 y Tareas Palworld', () => {
    test('construir estaciones, cocinar y consumir platos con buffos', () => {
        let st = createEmptySurvivalState();
        st.resources = addResources(st.resources, {
            madera: 20, piedra: 20, silex: 6, fibra: 15, piel_cruda: 10, hierro: 10, carbon: 10,
            carne_cruda: 6, setas: 4, agua_pura: 6,
        });

        expect(cookRecipe(st, 'carne_brasa').ok).toBe(false); // sin hoguera
        const builtFire = buildStation(st, 'hoguera');
        expect(builtFire.ok).toBe(true);
        st = builtFire.state;

        const cooked = cookRecipe(st, 'carne_brasa');
        expect(cooked.ok).toBe(true);
        st = cooked.state;
        expect(st.meals.carne_brasa).toBe(1);

        expect(cookRecipe(st, 'estofado_caza').ok).toBe(false); // requiere caldero
        const builtCauldron = buildStation(st, 'caldero');
        expect(builtCauldron.ok).toBe(true);
        st = cookRecipe(builtCauldron.state, 'estofado_caza').state;

        const eaten = eatMeal(st, 'estofado_caza', 'h1');
        expect(eaten.ok).toBe(true);
        expect(eaten.tempHpGain).toBe(6);
        expect(eaten.state.vitals.h1.buffs[0].id).toBe('calor_caza');
    });

    test('crafteo exige banco/forja y planos desbloqueados (Tiers 1–4)', () => {
        let st = createEmptySurvivalState();
        st.resources = addResources(st.resources, {
            madera: 25, piedra: 25, silex: 5, fibra: 15, piel_cruda: 12, tendon: 5,
            hierro: 12, carbon: 8, plata: 3, cristal_escarcha: 2, resina_ignea: 2,
        });
        st.skills.blueprintPoints = 10;

        // Tier 1 gratis sin estación
        const axeT1 = craftRecipe(st, 'hacha_piedra');
        expect(axeT1.ok).toBe(true);
        expect(axeT1.item.toolKind).toBe('hacha');
        st = axeT1.state;

        // Tier 2 bloqueado sin plano ni banco
        expect(craftRecipe(st, 'abrigo_pieles').ok).toBe(false);
        st = unlockCraftBlueprint(st, 'abrigo_pieles').state;
        expect(craftRecipe(st, 'abrigo_pieles').ok).toBe(false); // falta banco
        st = buildStation(st, 'banco').state;
        const coat = craftRecipe(st, 'abrigo_pieles');
        expect(coat.ok).toBe(true);
        expect(coat.item.name).toBe('Abrigo de pieles gruesas');
        st = coat.state;

        // Tier 4 exige forja y plano
        st = buildStation(st, 'forja').state;
        st = unlockCraftBlueprint(st, 'capa_termica_maestra').state;
        const master = craftRecipe(st, 'capa_termica_maestra');
        expect(master.ok).toBe(true);
        expect(master.item.bonus.ac).toBe(1);
    });

    test('producción pasiva del campamento (compañeros + mascota + red de trampas)', () => {
        let st = createEmptySurvivalState();
        st.resources = addResources(st.resources, { madera: 10, tendon: 5, silex: 5, carne_cruda: 2 });
        st = buildStation(st, 'hoguera').state;
        st = buildStation(st, 'trampas').state;
        st = assignCompanionTask(st, 'm1', 'talar');
        st = assignCompanionTask(st, 'm2', 'minar');
        st = assignCompanionTask(st, 'm3', 'vigilar');

        const party = [
            { id: 'm1', name: 'Gerd', hp: 20 },
            { id: 'm2', name: 'Bram', hp: 20 },
            { id: 'm3', name: 'Lía', hp: 20 },
        ];
        const prod = runCampProduction({ state: st, party, pet: { name: 'Bruma' }, random: () => 0.2 });
        expect(prod.produced.madera).toBeGreaterThan(0);
        expect(prod.produced.piedra).toBeGreaterThan(0);
        expect(prod.produced.carne_cruda).toBeGreaterThan(0);
        expect(prod.watchBonus).toBeGreaterThanOrEqual(4); // vigilar (+3) + mascota (+1)
        expect(prod.lines.length).toBeGreaterThanOrEqual(3);
    });
});
