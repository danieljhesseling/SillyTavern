/**
 * Oleada G4 (`wiki/ROADMAP_GREMIO_RANGOS.md`): exámenes sellados jugables con combate real,
 * ceremonia visual de insignia, chapa metálica en la hoja de personaje y saludos reactivos
 * según el rango del gremio.
 */

import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
    RANK_EXAMS,
    normalizeGuildProgression,
    awardGuildPoints,
    startRankExam,
    markRankExamCleared,
    completeRankExam,
    examEncounterSpec,
} from '../public/scripts/game-engine/campaign/guild-progression.js';
import { npcReactiveGreeting } from '../public/scripts/game-engine/campaign/world-director.js';

describe('Oleada G4 · Exámenes sellados jugables y prestigio del rango', () => {
    test('examEncounterSpec genera combates escalados para los 6 exámenes (E → S)', () => {
        const specs = RANK_EXAMS.map(exam => examEncounterSpec(exam));
        expect(specs).toHaveLength(6);
        for (let i = 1; i < specs.length; i++) {
            expect(specs[i].template.cr).toBeGreaterThan(specs[i - 1].template.cr);
        }
        expect(specs[2].template.boss).toBe(true);       // exam-C
        expect(specs[3].template.boss).toBe(true);       // exam-B
        expect(specs[4].template.legendary).toBe(true);  // exam-A
        expect(specs[5].template.legendary).toBe(true);  // exam-S
        expect(specs.every(s => s.arenaName.startsWith('Examen:'))).toBe(true);
    });

    test('ciclo completo de combate de examen: start → markRankExamCleared → completeRankExam', () => {
        let state = normalizeGuildProgression({ rank: 'F', points: 0 });
        state = awardGuildPoints(state, { contractRank: 'F', basePoints: 120, title: 'Preparación' }).state;

        const started = startRankExam(state);
        expect(started.ok).toBe(true);
        expect(started.state.activeExam).toBe('exam-E');
        expect(started.state.activeExamCleared).toBe(false);

        // Un combate cualquiera no marca el examen como superado.
        const wrongFight = markRankExamCleared(started.state, { arenaName: 'Emboscada de bandidos' });
        expect(wrongFight.cleared).toBe(false);

        const cleared = markRankExamCleared(started.state, { arenaName: examEncounterSpec(started.exam).arenaName });
        expect(cleared.cleared).toBe(true);
        expect(cleared.state.activeExamCleared).toBe(true);

        const promo = completeRankExam(cleared.state);
        expect(promo.ok).toBe(true);
        expect(promo.promotedTo).toBe('E');
        expect(promo.state.activeExam).toBeNull();
        expect(promo.state.activeExamCleared).toBe(false);
    });

    test('npcReactiveGreeting reacciona al rango del gremio sin romper el comportamiento base', () => {
        expect(npcReactiveGreeting({ npcName: 'Tomás', guildRank: 'F' })).toMatch(/Chapas nuevas/i);
        expect(npcReactiveGreeting({ npcName: 'Tomás', guildRank: 'C' })).toMatch(/rango C/i);
        expect(npcReactiveGreeting({ npcName: 'Tomás', guildRank: 'S' })).toMatch(/Oro/i);
        expect(npcReactiveGreeting({ npcName: 'Tomás', guildRank: 'A' })).toMatch(/Plata/i);
        expect(npcReactiveGreeting({ npcName: 'Tomás' })).toMatch(/Buen día/i);
    });

    test('cableado G4 y ceremonia visual presentes sin iconos FA Pro', () => {
        const panel = readFileSync(resolve('../public/scripts/game-engine/ui/notice-board-panel.js'), 'utf8');
        const charPanel = readFileSync(resolve('../public/scripts/game-engine/ui/character-panel.js'), 'utf8');
        const sheet = readFileSync(resolve('../public/scripts/party/sheet.js'), 'utf8');
        const cf = readFileSync(resolve('../public/scripts/party/combat-flow.js'), 'utf8');
        const css = readFileSync(resolve('../public/css/mundo-vivo.css'), 'utf8');

        expect(panel).toContain('showRankCeremonyOverlay');
        expect(panel).toContain('Celebrar ascenso y recibir chapa');
        expect(charPanel).toContain('ch-rank-pill');
        expect(sheet).toContain('guildRank:');
        expect(cf).toContain('markRankExamCleared');
        expect(css).toContain('.nb-ceremony-overlay');
        expect(panel).not.toContain('fa-sword');
        expect(panel).not.toContain('fa-treasure-chest');
    });
});
