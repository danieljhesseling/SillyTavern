import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    DUNGEON_THEMES,
    DUNGEON_LORE_NOTES,
    REPOPULATE_DAYS,
    REPOPULATE_OCCUPIERS,
    SKYRIM_PACING,
    normalizeDungeonTheme,
    enrichDungeonFloor,
    readDungeonNote,
    pickDungeonLock,
    activateDungeonMechanism,
    unlockDungeonShortcut,
    evaluatePoiClearState,
    buildDynamicBattleBoard,
} from '../public/scripts/game-engine/world-builder/dungeon-ecology.js';
import {
    DIRECTOR_EVENT_KINDS,
    rollWorldDirectorEvent,
    npcRoutineStatus,
    npcReactiveGreeting,
    regionalEconomyFactor,
} from '../public/scripts/game-engine/campaign/world-director.js';
import { TAG_CATEGORIES } from '../public/scripts/game-engine/campaign/chronicle.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Oleada S2 · SK2 Mazmorras explorables con ritmo y secretos', () => {
    test('SK2.1: DUNGEON_LORE_NOTES cubre los 5 temas con 3 notas cada uno', () => {
        expect(DUNGEON_THEMES).toEqual(['cripta', 'cueva', 'torre', 'ruina', 'campamento']);
        for (const theme of DUNGEON_THEMES) {
            const notes = DUNGEON_LORE_NOTES.filter(n => n.theme === theme);
            expect(notes.length).toBe(3);
            for (const note of notes) {
                expect(note.title.length).toBeGreaterThan(3);
                expect(note.text.length).toBeGreaterThan(15);
                expect(note.hint.length).toBeGreaterThan(10);
            }
        }
    });

    test('SK2.1: normalizeDungeonTheme y enrichDungeonFloor son deterministas con ritmo Skyrim', () => {
        expect(normalizeDungeonTheme('guarida_alfa')).toBe('cueva');
        expect(normalizeDungeonTheme('torre arcana')).toBe('torre');
        expect(normalizeDungeonTheme('santuario')).toBe('ruina');
        expect(normalizeDungeonTheme('campamento bandido')).toBe('campamento');
        expect(normalizeDungeonTheme('desconocido')).toBe('cripta');

        const a = enrichDungeonFloor({ board: { name: 'Osario' }, seed: 'semilla-42', biome: 'cripta', cr: 6, floorIndex: 1 });
        const b = enrichDungeonFloor({ board: { name: 'Osario' }, seed: 'semilla-42', biome: 'cripta', cr: 6, floorIndex: 1 });
        expect(a.ecology).toEqual(b.ecology);
        expect(a.ecology.pacing).toEqual(SKYRIM_PACING);
        expect(a.ecology.loreNotes.length).toBeGreaterThanOrEqual(1);
        expect(a.ecology.loreNotes.length).toBeLessThanOrEqual(2);
        expect(a.ecology.locks[0].lootTier).toBe('raro');
        expect(a.ecology.stealthOpportunity.sleepingGuards).toBe(2);
        expect(a.ecology.shortcutExit.unlocked).toBe(false);
    });

    test('SK2.2: readDungeonNote, pickDungeonLock, activateDungeonMechanism y unlockDungeonShortcut', () => {
        const base = enrichDungeonFloor({ board: { name: 'Cueva Negra' }, seed: 'cueva-1', biome: 'cueva', cr: 3 });

        const noteRes = readDungeonNote(base);
        expect(noteRes.ok).toBe(true);
        expect(noteRes.note?.read).toBe(true);
        expect(base.ecology.loreNotes[0].read).toBe(false);

        const noTools = pickDungeonLock(noteRes.board, '', { rollTotal: 25, hasTools: false });
        expect(noTools.ok).toBe(false);
        expect(noTools.success).toBe(false);

        const dc = noteRes.board.ecology.locks[0].dc;
        const failNormal = pickDungeonLock(noteRes.board, '', { rollTotal: dc - 2, hasTools: true });
        expect(failNormal.ok).toBe(true);
        expect(failNormal.success).toBe(false);
        expect(failNormal.brokenTools).toBe(false);

        const failBreak = pickDungeonLock(noteRes.board, '', { rollTotal: dc - 5, hasTools: true });
        expect(failBreak.ok).toBe(true);
        expect(failBreak.success).toBe(false);
        expect(failBreak.brokenTools).toBe(true);

        const opened = pickDungeonLock(noteRes.board, '', { rollTotal: dc, hasTools: true });
        expect(opened.ok).toBe(true);
        expect(opened.success).toBe(true);
        expect(opened.board.ecology.locks[0].picked).toBe(true);

        const mech = activateDungeonMechanism(opened.board);
        expect(mech.ok).toBe(true);
        expect(mech.board.ecology.mechanism.activated).toBe(true);
        expect(mech.board.ecology.shortcutExit.unlocked).toBe(true);

        const shortcutOnly = unlockDungeonShortcut(base);
        expect(shortcutOnly.ok).toBe(true);
        expect(shortcutOnly.board.ecology.shortcutExit.unlocked).toBe(true);
    });

    test('SK2.4: evaluatePoiClearState distingue active, cleared, repopulated y secured', () => {
        const active = evaluatePoiClearState({ poi: { id: 'p1', name: 'Foso', cleared: false }, currentDay: 20 });
        expect(active.status).toBe('active');
        expect(active.repopulated).toBe(false);

        const cleared = evaluatePoiClearState({
            poi: { id: 'p2', name: 'Cripta', cleared: true, clearedDay: 10 },
            currentDay: 10 + REPOPULATE_DAYS - 1,
        });
        expect(cleared.status).toBe('cleared');
        expect(cleared.line).toMatch(/Limpio ✓/);

        const repop = evaluatePoiClearState({
            poi: { id: 'p3', name: 'Cueva', cleared: true, clearedDay: 5 },
            currentDay: 5 + REPOPULATE_DAYS,
            random: () => 0.3,
        });
        expect(repop.status).toBe('repopulated');
        expect(repop.repopulated).toBe(true);
        expect(REPOPULATE_OCCUPIERS).toContain(repop.occupier);
        expect(repop.poi.cleared).toBe(false);

        const secured = evaluatePoiClearState({
            poi: { id: 'p4', name: 'Atalaya', cleared: true, clearedDay: 1, securedAsOutpost: true },
            currentDay: 99,
        });
        expect(secured.status).toBe('secured');
        expect(secured.repopulated).toBe(false);
    });
});

describe('Oleada S2 · SK4 Director de Mundo Vivo', () => {
    test('SK4.1: rollWorldDirectorEvent genera mensajeros, discusiones, represalias y hazañas sin repetir', () => {
        expect(DIRECTOR_EVENT_KINDS).toEqual(['mensajero', 'discusion_taberna', 'represalia', 'comentario_hazana']);

        const rep = rollWorldDirectorEvent({
            place: 'Puerto Alba',
            slot: 'afternoon',
            day: 3,
            wanted: 2,
            nemeses: [{ name: 'Varkos' }],
            random: () => 0.01,
        });
        expect(rep).not.toBeNull();
        expect(rep?.kind).toBe('represalia');
        expect(rep?.hostile).toBe(true);
        expect(rep?.line).toMatch(/Varkos/);
        expect(TAG_CATEGORIES[rep?.tag ?? '']).toBeDefined();

        const msg = rollWorldDirectorEvent({
            place: 'Valdebruma',
            slot: 'morning',
            day: 4,
            rumors: [{ id: 'r1', text: 'La cripta norte oculta un cáliz.' }],
            random: () => 0.01,
        });
        expect(msg?.kind).toBe('mensajero');
        expect(msg?.line).toMatch(/cáliz/);
        expect(TAG_CATEGORIES[msg?.tag ?? '']).toBeDefined();

        const noRepeat = rollWorldDirectorEvent({
            place: 'Valdebruma',
            slot: 'morning',
            day: 4,
            rumors: [{ id: 'r1', text: 'La cripta norte oculta un cáliz.' }],
            seenIds: [String(msg?.id), 'discusion-valdebruma-morning-4'],
            random: () => 0.01,
        });
        expect(noRepeat).toBeNull();

        const disc = rollWorldDirectorEvent({
            place: 'Bruma',
            slot: 'night',
            day: 5,
            seenIds: ['mensajero-bruma-5'],
            random: () => 0.1,
        });
        expect(disc?.kind).toBe('discusion_taberna');
        expect(TAG_CATEGORIES[disc?.tag ?? '']).toBeDefined();

        const fame = rollWorldDirectorEvent({
            place: 'Puerto Alba',
            slot: 'afternoon',
            day: 6,
            deeds: ['derrotasteis al wyvern de la cima'],
            seenIds: ['mensajero-puerto alba-6', 'discusion-puerto alba-afternoon-6'],
            random: () => 0.1,
        });
        expect(fame?.kind).toBe('comentario_hazana');
        expect(fame?.line).toMatch(/wyvern/);
        expect(TAG_CATEGORIES[fame?.tag ?? '']).toBeDefined();
    });

    test('SK4.2: npcRoutineStatus y npcReactiveGreeting reflejan horario, fiesta, descanso y estado del héroe', () => {
        const smithDay = npcRoutineStatus({ npc: { name: 'Gerd', service: 'herreria' }, slot: 'morning', day: 2 });
        expect(smithDay.open).toBe(true);
        expect(smithDay.where).toBe('herreria');

        const smithNight = npcRoutineStatus({ npc: { name: 'Gerd', service: 'herreria' }, slot: 'night', day: 2, innHere: true });
        expect(smithNight.open).toBe(false);
        expect(smithNight.where).toBe('posada');
        expect(smithNight.reason).toBe('noche');

        const shopRestDay = npcRoutineStatus({ npc: { name: 'Nella', service: 'tienda' }, slot: 'morning', day: 7, innHere: true });
        expect(shopRestDay.open).toBe(false);
        expect(shopRestDay.reason).toBe('descanso');

        const shopFestival = npcRoutineStatus({ npc: { name: 'Nella', service: 'tienda' }, slot: 'morning', day: 3, festival: 'Solsticio', innHere: false });
        expect(shopFestival.open).toBe(false);
        expect(shopFestival.where).toBe('casa');
        expect(shopFestival.reason).toBe('fiesta');

        expect(npcRoutineStatus({ npc: { name: 'Bram', role: 'guardia' }, slot: 'morning' }).where).toBe('puertas');
        expect(npcRoutineStatus({ npc: { name: 'Bram', role: 'guardia' }, slot: 'afternoon' }).where).toBe('plaza');
        expect(npcRoutineStatus({ npc: { name: 'Bram', role: 'guardia' }, slot: 'night' }).where).toBe('ronda nocturna');

        expect(npcReactiveGreeting({ npcName: 'Mira', wanted: 1 })).toMatch(/guardia/i);
        expect(npcReactiveGreeting({ npcName: 'Mira', legendaryEquipped: true })).toMatch(/reliquia legendaria/i);
        expect(npcReactiveGreeting({ npcName: 'Mira', latestDeed: 'liberasteis el valle' })).toMatch(/liberasteis el valle/);
        expect(npcReactiveGreeting({ npcName: 'Mira', reputation: 3 })).toMatch(/respeto/i);
        expect(npcReactiveGreeting({ npcName: 'Mira', reputation: -3 })).toMatch(/frialdad/i);
    });

    test('SK4.3: regionalEconomyFactor reacciona a POIs limpiados, hostiles, asedio e invierno dentro de [0.75, 1.5]', () => {
        const safe = regionalEconomyFactor({ clearedPoisCount: 3 });
        expect(safe.factor).toBe(0.9);
        expect(safe.reasons.some(r => r.includes('-10%'))).toBe(true);

        const oneCleared = regionalEconomyFactor({ clearedPoisCount: 1 });
        expect(oneCleared.factor).toBe(0.95);

        const danger = regionalEconomyFactor({ hostileActorsCount: 3, underSiege: true, season: 'invierno' });
        expect(danger.factor).toBeCloseTo(1.45, 2);
        expect(danger.reasons.length).toBe(3);

        const minClamp = regionalEconomyFactor({ clearedPoisCount: 10 });
        expect(minClamp.factor).toBeGreaterThanOrEqual(0.75);
        expect(danger.factor).toBeLessThanOrEqual(1.5);
    });
});

describe('Oleada S2 · Conexión real en party/', () => {
    test('world-map.js, board.js, town.js y travel.js conectan SK2 y SK4', () => {
        const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const worldMap = read('public/scripts/party/world-map.js');
        const board = read('public/scripts/party/board.js');
        const town = read('public/scripts/party/town.js');
        const travel = read('public/scripts/party/travel.js');

        expect(worldMap).toMatch(/dungeon-ecology\.js/);
        expect(worldMap).toMatch(/enrichDungeonFloor/);
        expect(worldMap).toMatch(/evaluatePoiClearState/);
        expect(worldMap).toMatch(/securedAsOutpost/);

        expect(board).toMatch(/dungeon-ecology\.js/);
        expect(board).toMatch(/export function ensureBoardEcology/);
        expect(board).toMatch(/export function readCurrentBoardNote/);
        expect(board).toMatch(/export function pickCurrentBoardLock/);
        expect(board).toMatch(/export function unlockCurrentBoardShortcut/);

        expect(town).toMatch(/world-director\.js/);
        expect(town).toMatch(/regionalEconomyFactor/);
        expect(town).toMatch(/export function townNpcRoutine/);
        expect(town).toMatch(/export function townAmbientReaction/);

        expect(travel).toMatch(/world-director\.js/);
        expect(travel).toMatch(/rollWorldDirectorEvent/);
        expect(travel).toMatch(/sessionDirectorSeen/);
    });

    test('buildDynamicBattleBoard genera una arena 14x10 pasable con enemigos visibles y cableada en combate', () => {
        const arena = buildDynamicBattleBoard({
            name: 'Bandidos de la frontera',
            biome: 'bosque',
            seed: 'bandidos-test',
            partySize: 2,
            enemyCount: 3,
            cr: 2,
        });
        expect(arena.dynamic).toBe(true);
        expect(arena.gridWidth).toBe(14);
        expect(arena.gridHeight).toBe(10);
        expect(arena.biome).toBe('exterior');
        expect(arena.partyStart.length).toBe(2);
        expect(arena.enemySpawns.length).toBe(3);
        expect(arena.ecology).toBeDefined();
        expect(Object.keys(arena.terrain.cells || {}).length).toBeGreaterThan(20);

        const partyKeys = new Set(arena.partyStart.map(p => `${p.x},${p.y}`));
        for (const e of arena.enemySpawns) {
            expect(partyKeys.has(`${e.x},${e.y}`)).toBe(false);
        }

        const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
        expect(read('public/scripts/party/combat-flow.js')).toMatch(/buildDynamicBattleBoard/);
        expect(read('public/scripts/party/combat-flow.js')).toMatch(/dynamicCombatBoard/);
        expect(read('public/scripts/party/board-view.js')).toMatch(/dynamicCombatBoard/);
        expect(read('public/scripts/party/board-view.js')).toMatch(/buildDynamicBattleBoard/);
        expect(read('public/scripts/party/board-view.js')).toMatch(/isPassable\(/);
        expect(read('public/scripts/party/board-view.js')).toMatch(/biome:\s*String\(selectedBoard\.biome/);
        expect(read('public/scripts/party/world-map.js')).toMatch(/enemyNameForActor/);
        expect(read('public/scripts/party/world-map.js')).toMatch(/'Bandido'/);
        expect(read('public/scripts/party/board.js')).toMatch(/dynamicCombatBoard/);
    });
});
