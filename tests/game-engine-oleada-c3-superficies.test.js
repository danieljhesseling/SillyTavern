import {
    DANGEROUS_SURFACES, surfaceHazardCells, surfaceFromElement,
    placeSurfacePatch, propagateSurfaceReaction, evaluateSurfaceStep,
} from '../public/scripts/game-engine/board/surfaces.js';

describe('Oleada C3 — Superficies vivas y propagación BFS en cadena', () => {
    test('mapea elementos y detecta casillas dañinas para pathfinding/IA', () => {
        expect(surfaceFromElement('Fire')).toBe('fuego');
        expect(surfaceFromElement('frio')).toBe('hielo');
        expect(surfaceFromElement('acid')).toBe('acido');
        expect(surfaceFromElement('radiant')).toBe('tierra_consagrada');
        expect(DANGEROUS_SURFACES.has('fuego')).toBe(true);
        expect(DANGEROUS_SURFACES.has('tierra_consagrada')).toBe(false);

        const list = placeSurfacePatch([], [{ x: 1, y: 1 }, { x: 2, y: 1 }], 'fuego');
        const hot = surfaceHazardCells(list);
        expect(hot.has('1,1')).toBe(true);
        expect(hot.has('2,1')).toBe(true);
    });

    test('propagateSurfaceReaction enciende un charco contiguo de aceite en cadena sin bucles', () => {
        const oil = placeSurfacePatch([], [
            { x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 8, y: 8 },
        ], 'aceite');
        const res = propagateSurfaceReaction(oil, { x: 2, y: 2, element: 'fuego' });
        expect(res.reacted).toBe(true);
        expect(res.to).toBe('fuego');
        expect(res.bonusDice).toBe('2d6');
        expect(res.affectedCells).toHaveLength(3);
        const isolated = res.surfaces.find(s => s.x === 8 && s.y === 8);
        expect(isolated?.kind).toBe('aceite');
    });

    test('evaluateSurfaceStep devuelve efectos y salvación para hielo y agua electrificada', () => {
        const list = [
            { x: 0, y: 0, kind: 'hielo', rounds: 3 },
            { x: 1, y: 0, kind: 'agua_electrificada', rounds: 2 },
        ];
        const ice = evaluateSurfaceStep({ surfaces: list, x: 0, y: 0, actorName: 'Jalra' });
        expect(ice?.condition).toBe('Prone');
        expect(ice?.saveDc).toBe(10);
        const shock = evaluateSurfaceStep({ surfaces: list, x: 1, y: 0, actorName: 'Gerd' });
        expect(shock?.damageDice).toBe('1d8');
        expect(shock?.condition).toBe('Stunned');
    });
});
