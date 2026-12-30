import {
    OVERWORLD_TERRAINS, POI_KINDS,
    generateOverworld, revealAround, stepCostHours, movePartyOnOverworld,
    compassMarkers, fastTravelToPoi,
} from '../public/scripts/game-engine/world/overworld-grid.js';
import {
    ACTOR_KINDS, spawnOverworldActors, stepOverworldActors,
} from '../public/scripts/game-engine/world/overworld-actors.js';
import { openOverworldView } from '../public/scripts/game-engine/ui/overworld-view.js';

describe('Oleada S1 · SK1 Overworld explorable paso a paso', () => {
    const locations = [
        { name: 'Vallaki', biome: 'bosque', recommendedLevel: 3, map: { x: 25, y: 40 } },
        { name: 'Krezk', biome: 'montana', recommendedLevel: 5, map: { x: 75, y: 60 } },
    ];

    test('generateOverworld es determinista, coloca pueblos, caminos, niebla y POIs ocultos', () => {
        expect(Object.keys(OVERWORLD_TERRAINS)).toHaveLength(9);
        expect(Object.keys(POI_KINDS)).toHaveLength(8);
        const a = generateOverworld({ seed: 'barovia-1', locations, here: 'Vallaki' });
        const b = generateOverworld({ seed: 'barovia-1', locations, here: 'Vallaki' });
        expect(a.tiles).toEqual(b.tiles);
        expect(a.pois).toEqual(b.pois);
        expect(a.pois.some(p => p.locationName === 'Vallaki' && p.discovered)).toBe(true);
        expect(a.pois.some(p => !p.locationName && !p.discovered)).toBe(true);
        expect(a.seen.length).toBeGreaterThanOrEqual(9);
    });

    test('movePartyOnOverworld camina paso a paso, revela niebla y bloquea saltos lejanos', () => {
        const ow = generateOverworld({ seed: 'walk-test', locations, here: 'Vallaki' });
        const bad = movePartyOnOverworld(ow, { toX: ow.partyPos.x + 3, toY: ow.partyPos.y });
        expect(bad.ok).toBe(false);

        const nextX = ow.partyPos.x + 1;
        const nextY = ow.partyPos.y;
        ow.tiles[nextY][nextX] = 'camino';
        const moved = movePartyOnOverworld(ow, { toX: nextX, toY: nextY, tamedTravelBonus: 0.3 });
        expect(moved.ok).toBe(true);
        expect(moved.state.partyPos).toEqual({ x: nextX, y: nextY });
        expect(moved.hours).toBeGreaterThanOrEqual(1);
    });

    test('revealAround descubre POIs cercanos y compassMarkers los ordena con rumbos', () => {
        const ow = generateOverworld({ seed: 'compass', width: 12, height: 10, locations, here: 'Vallaki' });
        ow.pois.push({
            id: 'poi-secret', name: 'Cripta Secreta', kind: 'cueva',
            x: ow.partyPos.x + 1, y: ow.partyPos.y, biome: 'bosque', cr: 3, hook: 'Frío.',
            discovered: false, cleared: false,
        });
        const markersBefore = compassMarkers(ow, { maxRange: 6 });
        expect(markersBefore.some(m => m.id === 'poi-secret' && !m.discovered && m.name === '???')).toBe(true);

        const rev = revealAround(ow, { x: ow.partyPos.x, y: ow.partyPos.y, radius: 2 });
        expect(rev.newlyDiscovered.some(p => p.id === 'poi-secret')).toBe(true);
        const markersAfter = compassMarkers(rev.state, { maxRange: 6 });
        expect(markersAfter.some(m => m.id === 'poi-secret' && m.discovered && m.name === 'Cripta Secreta')).toBe(true);
    });

    test('stepCostHours y fastTravelToPoi respetan monturas, clima y descubrimiento', () => {
        const base = stepCostHours({ tile: 'montana', weather: 'tormenta', season: 'invierno' });
        const fast = stepCostHours({ tile: 'montana', weather: 'tormenta', season: 'invierno', mounted: true, tamedTravelBonus: 0.4 });
        expect(fast).toBeLessThan(base);

        const ow = generateOverworld({ seed: 'ft-test', locations, here: 'Vallaki' });
        const hidden = ow.pois.find(p => !p.discovered);
        expect(fastTravelToPoi(ow, { targetX: hidden.x, targetY: hidden.y }).ok).toBe(false);

        const krezk = ow.pois.find(p => p.locationName === 'Krezk');
        krezk.discovered = true;
        const ok = fastTravelToPoi(ow, { targetX: krezk.x, targetY: krezk.y, tamedTravelBonus: 0.3 });
        expect(ok.ok).toBe(true);
        expect(ok.state.partyPos).toEqual({ x: krezk.x, y: krezk.y });
    });

    test('actores móviles se siembran (incl. Cazador) y se desplazan detectando cercanía', () => {
        expect(Object.keys(ACTOR_KINDS)).toHaveLength(5);
        const ow = generateOverworld({ seed: 'act-test', locations, here: 'Vallaki' });
        const actors = spawnOverworldActors({ state: ow, seed: 'act-test', hunter: { name: 'Strahd', cr: 10 }, count: 6 });
        expect(actors.some(a => a.kind === 'cazador' && a.name === 'Strahd')).toBe(true);

        const nearHostile = { id: 'h', kind: 'bandidos', name: 'Bandidos', disposition: 'hostile', icon: 'fa-skull', color: '#fca5a5', x: ow.partyPos.x + 2, y: ow.partyPos.y, cr: 3 };
        ow.tiles[ow.partyPos.y][ow.partyPos.x + 1] = 'llanura';
        const stepped = stepOverworldActors({ state: ow, actors: [nearHostile], random: () => 0.1 });
        expect(stepped.nearby).toHaveLength(1);
    });

    test('openOverworldView se importa correctamente', () => {
        expect(typeof openOverworldView).toBe('function');
    });
});
