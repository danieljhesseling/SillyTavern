/**
 * Pruebas integrales de las Oleadas U1–U6 (`wiki/ROADMAP_UI_AAA.md`):
 * - U1: tokens globales, rarezas D&D y prefers-reduced-motion en rpg-tokens.css.
 * - U2: tempHp/survivalFlags en party-strip.js + chapa de rango y oro en game-shell.js.
 * - U3: previsión táctica estimateAttackPreview + economía de acciones en combat-vtt.css.
 * - U4: barra de carga, rarezas y comparativa Witcher 3 en character-panel.js.
 * - U5: dado d20 visual e historial plegable en dialogue-window.js + rareza en tienda.
 * - U6: inspector hover, Centrar [C], leyenda colapsable y guía de atajos [?].
 */

import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildPartyStrip } from '../public/scripts/game-engine/ui/shell/party-strip.js';
import { estimateAttackPreview } from '../public/scripts/game-engine/combat/attack-preview.js';

describe('Oleada U1 · Design System Unificado', () => {
    test('rpg-tokens.css está importado en style.css y define tokens, rarezas y reduced-motion', () => {
        const styleCss = readFileSync(resolve('../public/style.css'), 'utf8');
        const tokensCss = readFileSync(resolve('../public/css/rpg-tokens.css'), 'utf8');
        expect(styleCss).toContain('@import url(css/rpg-tokens.css);');
        expect(tokensCss).toContain('--rpg-rarity-legendary');
        expect(tokensCss).toContain('--rpg-action-green');
        expect(tokensCss).toContain('.rpg-kbd');
        expect(tokensCss).toContain('prefers-reduced-motion');
    });
});

describe('Oleada U2 · HUD Principal y Retratos', () => {
    test('buildPartyStrip expone tempHp, tempHpPct y survivalFlags', () => {
        const strip = buildPartyStrip({
            party: [{ id: 'p1', name: 'Jalra', hp: 20, maxHp: 40, tempHp: 8, level: 1, xp: 0 }],
            survivalVitals: { p1: { hunger: 10, thirst: 15, warmth: -5, thermalBand: 'hipotermia' } },
        });
        expect(strip.chips[0].tempHp).toBe(8);
        expect(strip.chips[0].tempHpPct).toBe(20);
        expect(strip.chips[0].survivalFlags.length).toBe(3);
        expect(strip.chips[0].survivalFlags.some(f => f.tone === 'critico')).toBe(true);
    });

    test('game-shell.js y party/shell.js cablean rango, oro, atajos y PG temporales', () => {
        const gs = readFileSync(resolve('../public/scripts/game-engine/ui/shell/game-shell.js'), 'utf8');
        const ps = readFileSync(resolve('../public/scripts/party/shell.js'), 'utf8');
        expect(gs).toContain('gs-rank-chip');
        expect(gs).toContain('gs-purse-chip');
        expect(gs).toContain('gs-party-temp-bar');
        expect(gs).toContain('openShortcutsGuide');
        expect(ps).toContain('getGuildRankBadge');
        expect(ps).toContain('getPurse');
    });
});

describe('Oleada U3 · Previsión táctica de ataque', () => {
    test('estimateAttackPreview calcula probabilidad, ventaja, desventaja, cobertura y daño', () => {
        const normal = estimateAttackPreview({ attackBonus: 5, targetAc: 15, damageFormula: '1d8+3' });
        expect(normal.neededRoll).toBe(10);
        expect(normal.hitPct).toBe(55);
        expect(normal.minDamage).toBe(4);
        expect(normal.maxDamage).toBe(11);
        expect(normal.avgDamage).toBe(7.5);

        const adv = estimateAttackPreview({ attackBonus: 5, targetAc: 15, damageFormula: '1d8+3', advantage: true });
        const dis = estimateAttackPreview({ attackBonus: 5, targetAc: 15, damageFormula: '1d8+3', disadvantage: true });
        expect(adv.hitPct).toBeGreaterThan(normal.hitPct);
        expect(dis.hitPct).toBeLessThan(normal.hitPct);
        expect(adv.critPct).toBeGreaterThan(normal.critPct);

        const covered = estimateAttackPreview({ attackBonus: 5, targetAc: 15, coverBonus: 2, damageFormula: '1d8+3' });
        expect(covered.effectiveAc).toBe(17);
        expect(covered.hitPct).toBeLessThan(normal.hitPct);
    });
});

describe('Oleadas U4–U6 · Hoja, Diálogos, Tienda y Overworld', () => {
    test('cableado visual completo sin iconos FA Pro', () => {
        const charPanel = readFileSync(resolve('../public/scripts/game-engine/ui/character-panel.js'), 'utf8');
        const dialogue = readFileSync(resolve('../public/scripts/game-engine/ui/dialogue-window.js'), 'utf8');
        const town = readFileSync(resolve('../public/scripts/game-engine/ui/shell/town-scene.js'), 'utf8');
        const ow = readFileSync(resolve('../public/scripts/game-engine/ui/overworld-view.js'), 'utf8');
        const vttCss = readFileSync(resolve('../public/css/combat-vtt.css'), 'utf8');

        expect(charPanel).toContain('ch-weight-bar');
        expect(charPanel).toContain('ch-cmp-pill');
        expect(dialogue).toContain('flashDialogueD20');
        expect(dialogue).toContain('dw-history-drawer');
        expect(town).toContain('rpg-rarity-legendary');
        expect(ow).toContain('ow-hover-bar');
        expect(ow).toContain('ow-legend-box');
        expect(ow).toContain("ev.key === 'c'");
        expect(vttCss).toContain('--rpg-action-green');

        for (const src of [charPanel, dialogue, town, ow]) {
            expect(src).not.toContain('fa-treasure-chest');
        }
    });
});
