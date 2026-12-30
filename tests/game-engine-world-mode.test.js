import { describe, test, expect, afterEach } from '@jest/globals';
import {
    WORLD_MODES, DEFAULT_WORLD_MODE, SEMIOPEN_PREVIEW,
    normalizeWorldMode, isValidWorldMode, readWorldMode,
    setActiveWorldMode, getActiveWorldMode,
    isFreeWorldMode, isOpenWorldMode,
    modeAllowsGuided, modeAllowsFactions, modeAllowsDeadlines,
} from '../public/scripts/game-engine/campaign/world-mode.js';
import { GUIDED_MODE, guidedOn } from '../public/scripts/game-engine/campaign/guided-mode.js';
import { FACTION_WORLD, factionWorldOn } from '../public/scripts/game-engine/campaign/factions.js';
import { STORY_DEADLINES, hasDeadline } from '../public/scripts/game-engine/campaign/plot.js';
import { validatePack } from '../public/scripts/game-engine/campaign/campaign-pack.js';
import { buildImportPlan } from '../public/scripts/game-engine/campaign/campaign-importer.js';

function basePack(extraWorld = {}) {
    return {
        version: 1,
        world: { name: 'Valle de Prueba', synopsis: 'Un valle para probar modos.', ...extraWorld },
        locations: [{ name: 'Aldea', type: 'village', description: 'Un pueblo pequeño.' }],
        boards: [{
            id: 'b1',
            name: 'Patio',
            locationName: 'Aldea',
            map: [
                '########',
                '#......#',
                '#......#',
                '#......#',
                '#......#',
                '########',
            ],
            partyStart: [{ x: 1, y: 1 }],
            enemies: [],
        }],
    };
}

afterEach(() => {
    setActiveWorldMode(DEFAULT_WORLD_MODE);
    SEMIOPEN_PREVIEW.on = false;
    GUIDED_MODE.on = true;
    FACTION_WORLD.on = false;
    STORY_DEADLINES.on = false;
});

describe('S0.2 / S0.3: modos de campaña', () => {
    test('normaliza los tres modos y el alias sandbox', () => {
        expect(WORLD_MODES).toEqual(['guiado', 'semiabierto', 'abierto']);
        expect(normalizeWorldMode('guiado')).toBe('guiado');
        expect(normalizeWorldMode('SemiAbierto')).toBe('semiabierto');
        expect(normalizeWorldMode('abierto')).toBe('abierto');
        expect(normalizeWorldMode('SANDBOX')).toBe('abierto');
        expect(normalizeWorldMode('')).toBe('guiado');
        expect(normalizeWorldMode('desconocido')).toBe('guiado');
    });

    test('valida modos aceptados sin admitir desconocidos', () => {
        expect(isValidWorldMode('guiado')).toBe(true);
        expect(isValidWorldMode('semiabierto')).toBe(true);
        expect(isValidWorldMode('abierto')).toBe(true);
        expect(isValidWorldMode('sandbox')).toBe(true);
        expect(isValidWorldMode('')).toBe(false);
        expect(isValidWorldMode('raro')).toBe(false);
    });

    test('lee worldMode o mode y soporta SEMIOPEN_PREVIEW', () => {
        expect(readWorldMode(null)).toBe('guiado');
        expect(readWorldMode({ mode: 'semiabierto' })).toBe('semiabierto');
        expect(readWorldMode({ worldMode: 'sandbox' })).toBe('abierto');

        setActiveWorldMode('guiado');
        expect(getActiveWorldMode()).toBe('guiado');
        SEMIOPEN_PREVIEW.on = true;
        expect(getActiveWorldMode()).toBe('semiabierto');

        setActiveWorldMode('abierto');
        expect(getActiveWorldMode()).toBe('abierto');
    });

    test('los helpers de permisos distinguen guiado, semiabierto y abierto', () => {
        expect(isFreeWorldMode('guiado')).toBe(false);
        expect(isFreeWorldMode('semiabierto')).toBe(true);
        expect(isFreeWorldMode('abierto')).toBe(true);
        expect(isOpenWorldMode('guiado')).toBe(false);
        expect(isOpenWorldMode('semiabierto')).toBe(false);
        expect(isOpenWorldMode('abierto')).toBe(true);
        expect(modeAllowsGuided('guiado')).toBe(true);
        expect(modeAllowsGuided('semiabierto')).toBe(false);
        expect(modeAllowsFactions('guiado')).toBe(false);
        expect(modeAllowsFactions('semiabierto')).toBe(true);
        expect(modeAllowsFactions('abierto')).toBe(true);
        expect(modeAllowsDeadlines('guiado')).toBe(false);
        expect(modeAllowsDeadlines('semiabierto')).toBe(true);
        expect(modeAllowsDeadlines('abierto')).toBe(false);
    });

    test('conecta con guidedOn, factionWorldOn y hasDeadline respetando interruptores globales', () => {
        const milestone = { id: 'm1', within: 5 };

        setActiveWorldMode('guiado');
        expect(guidedOn(true)).toBe(true);
        expect(guidedOn(false)).toBe(false);
        expect(factionWorldOn()).toBe(false);
        expect(hasDeadline(milestone)).toBe(false);

        setActiveWorldMode('semiabierto');
        expect(guidedOn(true)).toBe(false);
        expect(factionWorldOn()).toBe(true);
        expect(hasDeadline(milestone)).toBe(true);
        expect(hasDeadline({ id: 'm2', within: 0 })).toBe(false);

        setActiveWorldMode('abierto');
        expect(guidedOn(true)).toBe(false);
        expect(factionWorldOn()).toBe(true);
        expect(hasDeadline(milestone)).toBe(false);

        // Los interruptores globales siguen mandando cuando se fuerzan.
        setActiveWorldMode('guiado');
        FACTION_WORLD.on = true;
        STORY_DEADLINES.on = true;
        expect(factionWorldOn()).toBe(true);
        expect(hasDeadline(milestone)).toBe(true);

        GUIDED_MODE.on = false;
        expect(guidedOn(true, 'guiado')).toBe(false);
    });

    test('validatePack y buildImportPlan aceptan world.mode opcional y rechazan valores inválidos', () => {
        expect(validatePack(basePack()).ok).toBe(true);
        expect(buildImportPlan(basePack()).metadata.worldMode).toBeUndefined();

        const semi = basePack({ mode: 'semiabierto' });
        expect(validatePack(semi).ok).toBe(true);
        expect(buildImportPlan(semi).metadata.worldMode).toBe('semiabierto');

        const open = basePack({ mode: 'sandbox' });
        expect(validatePack(open).ok).toBe(true);
        expect(buildImportPlan(open).metadata.worldMode).toBe('abierto');

        const bad = validatePack(basePack({ mode: 'raro' }));
        expect(bad.ok).toBe(false);
        expect(bad.errors.some(e => e.path === 'world.mode')).toBe(true);
    });
});
