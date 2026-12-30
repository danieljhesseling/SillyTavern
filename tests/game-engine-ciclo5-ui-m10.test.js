import {
    DEFAULT_TOKEN_BUDGET, normalizeAiBudget, recordAiSpend,
    arbitrateFreeAction, buildConstrainedNarrationPrompt, mergeAssistedFlavor,
} from '../public/scripts/game-engine/campaign/ai-mixed-mode.js';
import { HALL_CHIPS, HALL_SECTIONS, hallDetail } from '../public/scripts/game-engine/campaign/guild-hall.js';
import { openEndgamePanel } from '../public/scripts/game-engine/ui/endgame-panel.js';
import { openSurvivalHub } from '../public/scripts/game-engine/ui/survival-hub.js';

describe('Ciclo 5 · M10 Capa opcional de IA Mixta', () => {
    test('M10.1: presupuesto de tokens avisa al 80 % y repliega a modo motor al exceder el tope', () => {
        const initial = normalizeAiBudget({});
        expect(initial.maxTokensPerSession).toBe(DEFAULT_TOKEN_BUDGET.maxTokensPerSession);

        const warn = recordAiSpend({ maxTokensPerSession: 1000, maxCostUsd: 1, warnRatio: 0.8 }, { promptTokens: 820 });
        expect(warn.allowed).toBe(true);
        expect(warn.warning).toBe(true);
        expect(warn.exceeded).toBe(false);
        expect(warn.fallbackMode).toBe('mixto');

        const over = recordAiSpend(warn.budget, { promptTokens: 200 });
        expect(over.allowed).toBe(false);
        expect(over.exceeded).toBe(true);
        expect(over.fallbackMode).toBe('motor');
        expect(over.summary).toContain('Motor');

        const overUsd = recordAiSpend({ maxTokensPerSession: 100000, maxCostUsd: 0.01 }, { promptTokens: 6000, costPer1kUsd: 0.002 });
        expect(overUsd.allowed).toBe(false);
        expect(overUsd.fallbackMode).toBe('motor');
    });

    test('M10.2: árbitro determinista de acción libre detecta habilidades y exploración', () => {
        const actor = { name: 'Lyra', class: 'Bardo', level: 3, charisma: 16, dexterity: 14, wisdom: 12, intelligence: 10 };

        const persuade = arbitrateFreeAction({
            text: 'Intento convencer al guardia para que nos deje pasar',
            actor,
            dc: 12,
            random: () => 0.75,
        });
        expect(persuade.ok).toBe(true);
        expect(persuade.primarySkill).toBe('persuasion');
        expect(persuade.roll?.total).toBeGreaterThanOrEqual(12);
        expect(persuade.success).toBe(true);

        const stealth = arbitrateFreeAction({
            text: 'Me cuelo en silencio por el patio trasero',
            actor,
            dc: 15,
            random: () => 0.05,
        });
        expect(stealth.primarySkill).toBe('stealth');
        expect(stealth.success).toBe(false);

        const explore = arbitrateFreeAction({
            text: 'Exploro los alrededores buscando un nuevo lugar',
            actor,
            dc: 10,
            random: () => 0.6,
        });
        expect(explore.wantsDiscovery).toBe(true);
        expect(explore.skills).toContain('perception');

        const promptPack = buildConstrainedNarrationPrompt({
            actionResult: persuade,
            sceneSummary: 'Puerta norte de Vallaki',
            maxWords: 60,
        });
        expect(promptPack.prompt).toContain(persuade.mechanicalFact);
        expect(promptPack.estimatedTokens).toBeGreaterThan(0);
    });

    test('M10.3: enriquecimiento asistido respeta offlineOnly y protege campos mecánicos', () => {
        const npc = {
            id: 'npc-1',
            name: 'Varek',
            hp: 45,
            ac: 15,
            cr: 3,
            items: ['espada'],
            description: 'Viejo guardia.',
        };
        const suggestion = {
            id: 'hack',
            hp: 999,
            ac: 99,
            cr: 20,
            items: ['artefacto'],
            description: 'Un guardia curtido con cicatrices de la niebla.',
            greeting: 'Más te vale traer salvoconducto.',
        };

        expect(mergeAssistedFlavor(npc, suggestion, { offlineOnly: true })).toBe(npc);

        const merged = mergeAssistedFlavor(npc, suggestion, { offlineOnly: false });
        expect(merged.id).toBe('npc-1');
        expect(merged.hp).toBe(45);
        expect(merged.ac).toBe(15);
        expect(merged.cr).toBe(3);
        expect(merged.items).toEqual(['espada']);
        expect(merged.description).toBe(suggestion.description);
        expect(merged.greeting).toBe(suggestion.greeting);
    });
});

describe('Ciclo 5 · UI jugable de M6 y M8 en el Gremio', () => {
    test('hub-endgame está registrado en HALL_CHIPS y en la sección tablon', () => {
        const chip = HALL_CHIPS.find(c => c.id === 'hub-endgame');
        expect(chip).toBeTruthy();
        const tablon = HALL_SECTIONS.find(s => s.id === 'tablon');
        expect(tablon?.chips).toContain('hub-endgame');
        expect(hallDetail('hub-endgame', {})).toMatch(/Torre del Abismo/);
    });

    test('openEndgamePanel y openSurvivalHub se importan y son funciones', () => {
        expect(typeof openEndgamePanel).toBe('function');
        expect(typeof openSurvivalHub).toBe('function');
    });
});
