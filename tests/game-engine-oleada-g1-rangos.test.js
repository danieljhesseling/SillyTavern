/**
 * Oleada G1 (`wiki/ROADMAP_GREMIO_RANGOS.md`): inicio humilde, escala de rangos F → S,
 * puntuación con rendimientos decrecientes, ventana inteligente del tablón y exámenes sellados.
 */

import { describe, test, expect } from '@jest/globals';
import { HUB_START_GOLD, HUB_NEXT_HERO_GOLD } from '../public/scripts/game-engine/campaign/hub.js';
import {
    ADVENTURER_RANKS,
    RANK_EXAMS,
    allowedNoticeRanksFor,
    calculateContractPoints,
    normalizeGuildProgression,
    rankProgressionView,
    awardGuildPoints,
    startRankExam,
    completeRankExam,
} from '../public/scripts/game-engine/campaign/guild-progression.js';

describe('Oleada G1 · inicio humilde y escala F → S', () => {
    test('el grupo empieza casi sin dinero', () => {
        expect(HUB_START_GOLD).toBe(15);
        expect(HUB_NEXT_HERO_GOLD).toBe(5);
    });

    test('los 7 rangos F → S tienen umbrales, recompensas y descuentos crecientes', () => {
        expect(ADVENTURER_RANKS.map(r => r.id)).toEqual(['F', 'E', 'D', 'C', 'B', 'A', 'S']);
        expect(RANK_EXAMS).toHaveLength(6);
        for (let i = 1; i < ADVENTURER_RANKS.length; i++) {
            expect(ADVENTURER_RANKS[i].minPoints).toBeGreaterThan(ADVENTURER_RANKS[i - 1].minPoints);
            expect(ADVENTURER_RANKS[i].reward[0]).toBeGreaterThan(ADVENTURER_RANKS[i - 1].reward[0]);
            expect(ADVENTURER_RANKS[i].discount).toBeGreaterThanOrEqual(ADVENTURER_RANKS[i - 1].discount);
        }
    });

    test('allowedNoticeRanksFor mantiene una ventana inteligente [rango-1, rango, rango+1]', () => {
        expect(allowedNoticeRanksFor('F')).toEqual(['F', 'E']);
        expect(allowedNoticeRanksFor('E')).toEqual(['F', 'E', 'D']);
        expect(allowedNoticeRanksFor('D')).toEqual(['E', 'D', 'C']);
        expect(allowedNoticeRanksFor('A')).toEqual(['B', 'A', 'S']);
        expect(allowedNoticeRanksFor('S')).toEqual(['A', 'S']);
    });

    test('calculateContractPoints aplica bono arriesgado, bonos tácticos y rendimientos decrecientes', () => {
        expect(calculateContractPoints({ currentRank: 'F', contractRank: 'F', basePoints: 25 })).toBe(25);
        expect(calculateContractPoints({ currentRank: 'F', contractRank: 'E', basePoints: 25 })).toBe(35); // ×1.4
        expect(calculateContractPoints({ currentRank: 'D', contractRank: 'E', basePoints: 40 })).toBe(20); // ×0.5
        expect(calculateContractPoints({ currentRank: 'A', contractRank: 'F', basePoints: 30 })).toBe(3);  // ×0.1
        expect(calculateContractPoints({ currentRank: 'F', contractRank: 'F', basePoints: 20, fastBonus: true, noDowns: true })).toBe(28); // ×1.4
    });

    test('awardGuildPoints bloquea el ascenso hasta completar el Examen Sellado (cadena F → S)', () => {
        let state = normalizeGuildProgression(null);
        expect(state.rank).toBe('F');

        const r1 = awardGuildPoints(state, { contractRank: 'F', basePoints: 60, title: 'Madera del puerto' });
        state = r1.state;
        expect(r1.examReady).toBe(false);
        expect(r1.justUnlockedExam).toBe(false);
        expect(state.rank).toBe('F');

        const r2 = awardGuildPoints(state, { contractRank: 'E', basePoints: 40, title: 'Campamento' });
        state = r2.state;
        // No asciende solo al llegar a 100+ pts
        expect(state.rank).toBe('F');
        expect(r2.examReady).toBe(true);
        expect(r2.justUnlockedExam).toBe(true);
        expect(r2.pendingExam?.toRank).toBe('E');

        const started = startRankExam(state);
        expect(started.ok).toBe(true);
        expect(started.state.activeExam).toBe('exam-E');

        const promo = completeRankExam(started.state);
        expect(promo.ok).toBe(true);
        expect(promo.promotedTo).toBe('E');
        expect(promo.goldReward).toBe(30);
        expect(promo.ceremonyLine).toContain('Obsidiana');
        expect(promo.state.rank).toBe('E');
        expect(promo.state.examsPassed).toContain('E');

        // Escalado completo hasta S
        let chain = promo.state;
        for (const expected of ['D', 'C', 'B', 'A', 'S']) {
            chain = awardGuildPoints(chain, { contractRank: chain.rank, basePoints: 1500, title: `Hazaña ${expected}` }).state;
            expect(rankProgressionView(chain).examReady).toBe(true);
            const next = completeRankExam(chain);
            expect(next.promotedTo).toBe(expected);
            chain = next.state;
        }
        expect(rankProgressionView(chain).examReady).toBe(false);
        expect(rankProgressionView(chain).summaryLine).toContain('Rango máximo alcanzado');
    });
});
