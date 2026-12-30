import { generateBoard, assignRoomRoles } from '../public/scripts/game-engine/world-builder/dungeon-generator.js';
import { generateMultiFloorDungeon } from '../public/scripts/game-engine/world-builder/dungeon-ecology.js';
import { createSeededRandom } from '../public/scripts/game-engine/combat/seeded-random.js';

describe('Oleada C2 — Mazmorras multi-sala v2 y ecología física', () => {
    test('assignRoomRoles clasifica vestíbulo, jefe y roles intermedios', () => {
        const rooms = [
            { x: 0, y: 0, width: 6, height: 6 },
            { x: 6, y: 0, width: 6, height: 6 },
            { x: 12, y: 0, width: 6, height: 6 },
            { x: 12, y: 6, width: 6, height: 6 },
        ];
        const roles = assignRoomRoles(rooms);
        expect(roles[0]).toBe('vestibulo');
        expect(roles).toContain('jefe');
        expect(roles.length).toBe(4);
    });

    test('generateBoard con withEcology materializa cofres, palancas, trampas y salida/escalera', () => {
        const board = generateBoard({
            size: 'medium',
            shape: 'rooms',
            random: createSeededRandom('c2-test'),
            withEcology: true,
            floorIndex: 0,
            totalFloors: 2,
            bestiary: ['Esqueleto'],
        });
        const flat = board.map.join('');
        expect(flat.includes('k')).toBe(true);
        expect(flat.includes('P')).toBe(true);
        expect(board.roomRoles?.length).toBe(board.rooms.length);
        expect(Array.isArray(board.hazards)).toBe(true);
        expect(board.stairs).not.toBeNull();
    });

    test('generateMultiFloorDungeon crea plantas coherentes con dificultad progresiva', () => {
        const dungeon = generateMultiFloorDungeon({
            seed: 'cripta-norte',
            biome: 'cripta',
            floors: 2,
            cr: 3,
            partySize: 2,
            bestiary: ['Zombi', 'Espectro'],
        });
        expect(dungeon.totalFloors).toBe(2);
        expect(dungeon.floors).toHaveLength(2);
        expect(dungeon.floors[1].cr).toBe(dungeon.floors[0].cr + 1);
        expect(dungeon.floors[0].stairs).not.toBeNull();
        expect(dungeon.floors[1].shortcut).not.toBeNull();
    });
});
