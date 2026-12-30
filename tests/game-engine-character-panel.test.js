import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openCharacterPanel } from '../public/scripts/game-engine/ui/character-panel.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Hoja de personaje rediseñada (4 pestañas + Supervivencia)', () => {
    const panelSrc = fs.readFileSync(path.join(ROOT, 'public/scripts/game-engine/ui/character-panel.js'), 'utf8');
    const sheetSrc = fs.readFileSync(path.join(ROOT, 'public/scripts/party/sheet.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(ROOT, 'public/css/combat-cues.css'), 'utf8');

    test('exporta openCharacterPanel con las 4 pestañas, vitales y sin iconos Pro rotos', () => {
        expect(typeof openCharacterPanel).toBe('function');
        expect(panelSrc).toContain('Resumen');
        expect(panelSrc).toContain('Equipo y Mochila');
        expect(panelSrc).toContain('Magia y Habilidades');
        expect(panelSrc).toContain('Historia y Vínculos');
        expect(panelSrc).toContain('Saciedad');
        expect(panelSrc).toContain('Hidratación');
        expect(panelSrc).toContain('Descanso');
        expect(panelSrc).toContain('Engarzar runa');
        expect(panelSrc).toContain('safeSlotIcon');
        expect(panelSrc).toContain('fa-khanda');
        expect(sheetSrc).toContain("survival: systemOn('survival') ? { vitals, temperature, ailments } : null");
        expect(sheetSrc).toContain('onOpenSurvival:');
        expect(cssSrc).toContain('.ch-banner');
        expect(cssSrc).toContain('.ch-vitals-strip');
        expect(cssSrc).toContain('.ch-tabs');
        expect(cssSrc).toContain('.ch-equip-layout');
    });
});
