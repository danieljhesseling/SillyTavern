/**
 * Oleada G3 (`wiki/ROADMAP_GREMIO_RANGOS.md`): marcadores dorados de encargo activo en
 * Overworld y brújula, progreso automático por eventos reales y tablones locales.
 */

import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { noticeTargetCoords, recordNoticeProgress } from '../public/scripts/game-engine/campaign/notice-board.js';
import { normalizeGuildProgression } from '../public/scripts/game-engine/campaign/guild-progression.js';

describe('Oleada G3 · Marcadores y progreso automático de encargos', () => {
    const overworld = {
        partyPos: { x: 1, y: 1 },
        tiles: [
            ['camino', 'llanura', 'bosque', 'montana'],
            ['llanura', 'llanura', 'llanura', 'montana'],
            ['llanura', 'llanura', 'llanura', 'llanura'],
        ],
        pois: [
            { id: 'town-1', kind: 'pueblo', name: 'Puerto Alba', locationName: 'Puerto Alba', x: 0, y: 0 },
            { id: 'town-2', kind: 'pueblo', name: 'Aldea del Molino', locationName: 'Aldea del Molino', x: 3, y: 2 },
            { id: 'poi-1', kind: 'cueva', name: 'Gruta del Eco', x: 2, y: 2 },
        ],
    };

    test('noticeTargetCoords localiza POIs, entregas y la casilla más cercana del recurso', () => {
        const poiTarget = noticeTargetCoords({
            state: overworld,
            notice: { category: 'explore', title: 'Gruta', target: { poiId: 'poi-1' } },
        });
        expect(poiTarget).toMatchObject({ x: 2, y: 2, label: 'Gruta del Eco', direction: 'SE', distance: 1 });

        const delivTarget = noticeTargetCoords({
            state: overworld,
            notice: { category: 'delivery', title: 'Envío', target: { destination: 'Aldea del Molino' } },
        });
        expect(delivTarget).toMatchObject({ x: 3, y: 2, label: 'Aldea del Molino', distance: 2 });

        const woodTarget = noticeTargetCoords({
            state: overworld,
            notice: { category: 'gather', title: 'Leña', target: { resourceId: 'madera', resourceLabel: 'Madera' } },
        });
        expect(woodTarget).toMatchObject({ x: 2, y: 0, label: 'Madera', distance: 1 });

        const ironTarget = noticeTargetCoords({
            state: overworld,
            notice: { category: 'gather', title: 'Hierro', target: { resourceId: 'hierro', resourceLabel: 'Mineral de hierro' } },
        });
        expect(ironTarget?.x).toBe(3);
    });

    test('recordNoticeProgress actualiza gather, craft, poi_cleared, combat_win y arrive (justCompleted una sola vez)', () => {
        // gather
        let p = normalizeGuildProgression({
            activeNotice: { id: 'g1', category: 'gather', title: 'Madera', target: { resourceId: 'madera', amount: 3 }, progress: 0 },
        });
        const g1 = recordNoticeProgress(p, { kind: 'gather', resources: { madera: 2 } });
        expect(g1.updated).toBe(true);
        expect(g1.ready).toBe(false);
        expect(g1.justCompleted).toBe(false);
        const g2 = recordNoticeProgress(g1.state, { kind: 'gather', resources: { madera: 3 } });
        expect(g2.ready).toBe(true);
        expect(g2.justCompleted).toBe(true);
        const g3 = recordNoticeProgress(g2.state, { kind: 'gather', resources: { madera: 5 } });
        expect(g3.justCompleted).toBe(false);

        // craft
        p = normalizeGuildProgression({
            activeNotice: { id: 'c1', category: 'craft', title: 'Carne', target: { recipeId: 'carne_brasa', amount: 1 }, progress: 0 },
        });
        expect(recordNoticeProgress(p, { kind: 'craft', recipeId: 'sopa_bayas' }).updated).toBe(false);
        expect(recordNoticeProgress(p, { kind: 'craft', recipeId: 'carne_brasa' }).justCompleted).toBe(true);

        // poi_cleared
        p = normalizeGuildProgression({
            activeNotice: { id: 'e1', category: 'explore', title: 'Gruta', target: { poiId: 'poi-1', amount: 1 }, progress: 0 },
        });
        expect(recordNoticeProgress(p, { kind: 'poi_cleared', poiId: 'poi-1' }).justCompleted).toBe(true);

        // combat_win
        p = normalizeGuildProgression({
            activeNotice: { id: 'h1', category: 'hunt', title: 'Bandidos', target: { cr: 2, amount: 1 }, progress: 0 },
        });
        expect(recordNoticeProgress(p, { kind: 'combat_win', cr: 2, arenaName: 'Emboscada' }).justCompleted).toBe(true);

        // arrive
        p = normalizeGuildProgression({
            activeNotice: { id: 'd1', category: 'delivery', title: 'Envío', target: { destination: 'Aldea del Molino', amount: 1 }, progress: 0 },
        });
        expect(recordNoticeProgress(p, { kind: 'arrive', locationName: 'Aldea del Molino' }).justCompleted).toBe(true);
    });

    test('cableado G3 presente en overworld-view, world-map, survival, combat-flow y town', () => {
        const view = readFileSync(resolve('../public/scripts/game-engine/ui/overworld-view.js'), 'utf8');
        const map = readFileSync(resolve('../public/scripts/party/world-map.js'), 'utf8');
        const surv = readFileSync(resolve('../public/scripts/party/survival.js'), 'utf8');
        const cf = readFileSync(resolve('../public/scripts/party/combat-flow.js'), 'utf8');
        const town = readFileSync(resolve('../public/scripts/party/town.js'), 'utf8');

        expect(view).toContain('ow-compass-quest');
        expect(view).toContain('ow-quest-target');
        expect(map).toContain('notifyGuildNoticeProgress');
        expect(surv).toContain('syncNoticeFromSurvival');
        expect(cf).toContain('recordNoticeProgress');
        expect(town).toContain('notice-board');
    });
});
