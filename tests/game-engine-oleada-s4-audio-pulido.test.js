import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    SCENE_PROFILES,
    WEATHER_LAYERS,
    UI_SFX_CUES,
    resolveAudioScene,
    playUiSfx,
    createAudioDirector,
} from '../public/scripts/game-engine/ui/audio-director.js';
import { openSkyrimHubPanel } from '../public/scripts/game-engine/ui/skyrim-hub-panel.js';
import { HALL_CHIPS, HALL_SECTIONS, hallDetail } from '../public/scripts/game-engine/campaign/guild-hall.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Oleada S4 · SK6.1 Director de Audio Multicapa', () => {
    test('define 9 escenas, 6 capas de clima y 8 SFX táctiles', () => {
        expect(Object.keys(SCENE_PROFILES).length).toBe(9);
        expect(Object.keys(WEATHER_LAYERS).length).toBe(6);
        expect(Object.keys(UI_SFX_CUES).length).toBe(8);
    });

    test('resolveAudioScene respeta prioridad de escenas y detección de clima', () => {
        expect(resolveAudioScene({ isBoss: true, inCombat: true, inDungeon: true }).scene.id).toBe('jefe');
        expect(resolveAudioScene({ inCombat: true, inDungeon: true }).scene.id).toBe('combate');
        expect(resolveAudioScene({ inDungeon: true, inTavern: true }).scene.id).toBe('mazmorra');
        expect(resolveAudioScene({ inTavern: true }).scene.id).toBe('taberna');
        expect(resolveAudioScene({ inHomestead: true }).scene.id).toBe('hogar');
        expect(resolveAudioScene({ inOverworld: true, slot: 'Mañana' }).scene.id).toBe('overworld_dia');
        expect(resolveAudioScene({ inOverworld: true, slot: 'Noche' }).scene.id).toBe('overworld_noche');
        expect(resolveAudioScene({ slot: 'Noche' }).scene.id).toBe('pueblo_noche');
        expect(resolveAudioScene({ slot: 'Mañana' }).scene.id).toBe('pueblo_dia');

        expect(resolveAudioScene({ weather: 'Tormenta eléctrica' }).weather.id).toBe('tormenta');
        expect(resolveAudioScene({ weather: 'Lluvia fina' }).weather.id).toBe('lluvia');
        expect(resolveAudioScene({ weather: 'Ventisca de nieve' }).weather.id).toBe('nieve');
        expect(resolveAudioScene({ weather: 'Viento fuerte' }).weather.id).toBe('viento');
        expect(resolveAudioScene({ nearCampfire: true }).weather.id).toBe('hoguera');
        expect(resolveAudioScene({}).weather.id).toBe('despejado');
    });

    test('createAudioDirector y playUiSfx son seguros en Node y gestionan transiciones', () => {
        expect(playUiSfx('pergamino')).toBe(false);
        expect(playUiSfx('monedas')).toBe(false);

        const director = createAudioDirector({ music: 0.5, sfx: 0.8, ambient: 0.4 });
        const t1 = director.transitionTo({ inOverworld: true, slot: 'Mañana', weather: 'lluvia' });
        expect(t1.changed).toBe(true);
        expect(t1.scene.id).toBe('overworld_dia');
        expect(t1.weather.id).toBe('lluvia');

        const tSame = director.transitionTo({ inOverworld: true, slot: 'Mañana', weather: 'lluvia' });
        expect(tSame.changed).toBe(false);

        const t2 = director.transitionTo({ isBoss: true, inCombat: true, weather: 'tormenta' });
        expect(t2.changed).toBe(true);
        expect(t2.state.transitions).toBe(2);

        expect(director.setMix({ music: 0.7 }).music).toBe(0.7);
        expect(director.playUi('exito')).toBe(false);
        expect(director.stop().active).toBe(false);
    });
});

describe('Oleada S4 · SK6.2 Pipeline de Pixel Art y SK6.3 Panel AAA Skyrim', () => {
    test('tools/pixelize-art.mjs existe y soporta CLI --dry-run', () => {
        const script = fs.readFileSync(path.join(ROOT, 'tools/pixelize-art.mjs'), 'utf8');
        expect(script).toMatch(/nearest/);
        expect(script).toMatch(/--dry-run/);
        expect(script).toMatch(/sharp/);
    });

    test('openSkyrimHubPanel, hub-orders-home, CSS .sk-* y wiring en party/ están listos', () => {
        expect(typeof openSkyrimHubPanel).toBe('function');
        expect(HALL_CHIPS.some(c => c.id === 'hub-orders-home')).toBe(true);
        expect(HALL_SECTIONS.some(s => s.chips.includes('hub-orders-home'))).toBe(true);
        expect(hallDetail('hub-orders-home', {})).toMatch(/Órdenes/i);

        const css = fs.readFileSync(path.join(ROOT, 'public/css/mundo-vivo.css'), 'utf8');
        expect(css).toMatch(/\.sk-root/);
        expect(css).toMatch(/\.sk-tab/);
        expect(css).toMatch(/@media \(max-width: 640px\)/);

        const narration = fs.readFileSync(path.join(ROOT, 'public/scripts/party/narration.js'), 'utf8');
        const hub = fs.readFileSync(path.join(ROOT, 'public/scripts/party/hub.js'), 'utf8');
        const shell = fs.readFileSync(path.join(ROOT, 'public/scripts/party/shell.js'), 'utf8');

        expect(narration).toMatch(/export function syncSceneAudio/);
        expect(narration).toMatch(/export function playUiCue/);
        expect(hub).toMatch(/export async function openGuildSkyrimPanel/);
        expect(shell).toMatch(/hub-orders-home/);
        expect(shell).toMatch(/openGuildSkyrimPanel/);
        expect(shell).toMatch(/syncSceneAudio\(/);
        const worldMap = fs.readFileSync(path.join(ROOT, 'public/scripts/party/world-map.js'), 'utf8');
        expect(worldMap).toMatch(/syncSceneAudio\(/);
        expect(hub).toMatch(/syncSceneAudio\(/);
    });
});
