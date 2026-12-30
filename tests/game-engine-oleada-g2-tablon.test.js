/**
 * Oleada G2 (`wiki/ROADMAP_GREMIO_RANGOS.md`): Tablón de Anuncios del Mundo Abierto,
 * tutorial orgánico en rangos bajos, filtro inteligente en rangos altos y UI visual.
 */

import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
    NOTICE_CATEGORIES,
    generateNoticeBoard,
    evaluateNoticeProgress,
    acceptNotice,
    abandonNotice,
    completeActiveNotice,
} from '../public/scripts/game-engine/campaign/notice-board.js';
import { normalizeGuildProgression } from '../public/scripts/game-engine/campaign/guild-progression.js';

describe('Oleada G2 · Tablón de Anuncios del Mundo Abierto', () => {
    const overworld = {
        pois: [
            { id: 'town-1', name: 'Puerto Alba', kind: 'pueblo', cleared: false },
            { id: 'poi-1', name: 'Gruta del Eco', kind: 'cueva', cleared: false },
            { id: 'poi-2', name: 'Arcos Quebrados', kind: 'ruina', cleared: true },
        ],
    };
    const locations = [{ name: 'Puerto Alba' }, { name: 'Aldea del Molino' }, { name: 'Fuerte Norte' }];

    test('en Rango F incluye recolección, producción y caza con pistas de tutorial (solo F/E)', () => {
        const list = generateNoticeBoard({ seed: 's1', week: 1, currentRank: 'F', here: 'Puerto Alba', overworld, locations });
        expect(list.length).toBeGreaterThanOrEqual(5);
        expect(list.every(n => n.rank === 'F' || n.rank === 'E')).toBe(true);
        expect(list.some(n => n.category === 'gather' && n.tutorialHint.length > 0)).toBe(true);
        expect(list.some(n => n.category === 'craft' && n.tutorialHint.length > 0)).toBe(true);
        expect(list.some(n => n.category === 'hunt')).toBe(true);
        expect(list.some(n => n.risky === true)).toBe(true);
    });

    test('en Rango A solo ofrece B/A/S y nunca manda a recoger madera cerca del puerto', () => {
        const list = generateNoticeBoard({ seed: 's1', week: 1, currentRank: 'A', here: 'Puerto Alba', overworld, locations });
        expect(list.every(n => ['B', 'A', 'S'].includes(n.rank))).toBe(true);
        expect(list.some(n => n.category === 'gather')).toBe(false);
    });

    test('determinismo por semilla/semana y variación entre semanas', () => {
        const w1a = generateNoticeBoard({ seed: 'alpha', week: 1, currentRank: 'D', here: 'Puerto Alba', overworld, locations });
        const w1b = generateNoticeBoard({ seed: 'alpha', week: 1, currentRank: 'D', here: 'Puerto Alba', overworld, locations });
        const w2 = generateNoticeBoard({ seed: 'alpha', week: 2, currentRank: 'D', here: 'Puerto Alba', overworld, locations });
        expect(w1a).toEqual(w1b);
        expect(w2.map(n => n.id)).not.toEqual(w1a.map(n => n.id));
    });

    test('evaluateNoticeProgress evalúa gather, craft, explore y delivery correctamente', () => {
        expect(evaluateNoticeProgress({
            notice: { category: 'gather', target: { resourceId: 'madera', resourceLabel: 'Madera', amount: 3 } },
            survivalResources: { madera: 2 },
        }).ready).toBe(false);
        expect(evaluateNoticeProgress({
            notice: { category: 'gather', target: { resourceId: 'madera', resourceLabel: 'Madera', amount: 3 } },
            survivalResources: { madera: 3 },
        }).ready).toBe(true);

        expect(evaluateNoticeProgress({
            notice: { category: 'craft', target: { recipeId: 'carne_brasa', recipeLabel: 'Carne a la brasa', amount: 1 } },
            craftedIds: ['carne_brasa'],
        }).ready).toBe(true);

        expect(evaluateNoticeProgress({
            notice: { category: 'explore', target: { poiId: 'poi-2', poiName: 'Arcos Quebrados', amount: 1 } },
            overworld,
        }).ready).toBe(true);

        expect(evaluateNoticeProgress({
            notice: { category: 'delivery', target: { destination: 'Aldea del Molino', amount: 1 } },
            currentLocation: 'Aldea del Molino',
        }).ready).toBe(true);
    });

    test('ciclo aceptar → abandonar → aceptar → entregar y desbloquear examen', () => {
        let prog = normalizeGuildProgression({ rank: 'F', points: 80 });
        const notice = { id: 'nb-1', rank: 'F', title: 'Leña del puerto', goldReward: 14, basePoints: 25 };

        const acc = acceptNotice(prog, notice);
        expect(acc.ok).toBe(true);
        prog = acc.state;
        expect(acceptNotice(prog, { ...notice, id: 'nb-2' }).ok).toBe(false);

        const ab = abandonNotice(prog);
        expect(ab.ok).toBe(true);
        prog = ab.state;
        expect(prog.activeNotice).toBeNull();

        prog = acceptNotice(prog, notice).state;
        const done = completeActiveNotice(prog, { noDowns: true });
        expect(done.ok).toBe(true);
        expect(done.goldReward).toBe(14);
        expect(done.gainedPoints).toBeGreaterThan(25);
        expect(done.justUnlockedExam).toBe(true);
        expect(done.state.activeNotice).toBeNull();
    });

    test('notice-board-panel.js y CSS existen, usan FA Free y no rompen categorías', () => {
        expect(Object.keys(NOTICE_CATEGORIES)).toEqual(['gather', 'craft', 'hunt', 'explore', 'delivery']);
        const panelSrc = readFileSync(resolve('../public/scripts/game-engine/ui/notice-board-panel.js'), 'utf8');
        const css = readFileSync(resolve('../public/css/mundo-vivo.css'), 'utf8');
        expect(panelSrc).toContain('openNoticeBoardPanel');
        expect(panelSrc).not.toContain('fa-sword');
        expect(panelSrc).not.toContain('fa-treasure-chest');
        expect(css).toContain('.nb-exam-banner');
        expect(css).toContain('.nb-seal');
    });
});
