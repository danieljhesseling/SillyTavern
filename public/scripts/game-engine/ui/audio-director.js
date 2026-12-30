/**
 * SK6.1 de wiki/ROADMAP_SKYRIM_2D.md — Director de Audio Multicapa.
 *
 * Orquesta capas musicales y ambientales por escena y clima con crossfade suave mediante
 * WebAudio (cero archivos externos obligatorios) y 8 SFX táctiles de UI.
 * Totalmente seguro en Node: sin `AudioContext` actualiza el estado puro y devuelve `false`.
 */

import { DEFAULT_AUDIO_MIX, normalizeAudioMix, playSynthCue } from './sound-bank.js';

/** 9 perfiles musicales/ambientales por escena. */
export const SCENE_PROFILES = Object.freeze({
    pueblo_dia: { id: 'pueblo_dia', label: 'Pueblo (día)', baseFreq: 261.63, chordFreqs: [261.63, 329.63, 392.0], wave: 'triangle', gain: 0.045, crossfadeMs: 1100 },
    pueblo_noche: { id: 'pueblo_noche', label: 'Pueblo (noche)', baseFreq: 196.0, chordFreqs: [196.0, 233.08, 293.66], wave: 'sine', gain: 0.035, crossfadeMs: 1400 },
    taberna: { id: 'taberna', label: 'Taberna y posada', baseFreq: 293.66, chordFreqs: [293.66, 369.99, 440.0], wave: 'triangle', gain: 0.05, crossfadeMs: 900 },
    overworld_dia: { id: 'overworld_dia', label: 'Overworld (día)', baseFreq: 220.0, chordFreqs: [220.0, 277.18, 329.63], wave: 'sine', gain: 0.04, crossfadeMs: 1500 },
    overworld_noche: { id: 'overworld_noche', label: 'Overworld (noche)', baseFreq: 164.81, chordFreqs: [164.81, 196.0, 246.94], wave: 'sine', gain: 0.032, crossfadeMs: 1600 },
    mazmorra: { id: 'mazmorra', label: 'Mazmorra y cripta', baseFreq: 130.81, chordFreqs: [130.81, 155.56, 185.0], wave: 'triangle', gain: 0.04, crossfadeMs: 1200 },
    combate: { id: 'combate', label: 'Combate', baseFreq: 146.83, chordFreqs: [146.83, 174.61, 220.0], wave: 'sawtooth', gain: 0.048, crossfadeMs: 550 },
    jefe: { id: 'jefe', label: 'Combate de jefe', baseFreq: 110.0, chordFreqs: [110.0, 130.81, 164.81], wave: 'sawtooth', gain: 0.06, crossfadeMs: 450 },
    hogar: { id: 'hogar', label: 'Hogar y santuario', baseFreq: 246.94, chordFreqs: [246.94, 311.13, 369.99], wave: 'sine', gain: 0.038, crossfadeMs: 1300 },
});

/** 6 capas ambientales de clima / hoguera. */
export const WEATHER_LAYERS = Object.freeze({
    despejado: { id: 'despejado', label: 'Despejado', freq: 0, gain: 0 },
    lluvia: { id: 'lluvia', label: 'Lluvia', freq: 340, gain: 0.025 },
    tormenta: { id: 'tormenta', label: 'Tormenta', freq: 180, gain: 0.04 },
    viento: { id: 'viento', label: 'Viento', freq: 260, gain: 0.022 },
    nieve: { id: 'nieve', label: 'Nieve silenciosa', freq: 420, gain: 0.015 },
    hoguera: { id: 'hoguera', label: 'Hoguera cercana', freq: 145, gain: 0.028 },
});

/** 8 SFX táctiles de interfaz. */
export const UI_SFX_CUES = Object.freeze({
    pergamino: { id: 'pergamino', type: 'triangle', freq: 520, endFreq: 310, duration: 0.08, gain: 0.09 },
    monedas: { id: 'monedas', type: 'sine', freq: 988, endFreq: 1318, duration: 0.12, gain: 0.11 },
    acero: { id: 'acero', type: 'sawtooth', freq: 740, endFreq: 240, duration: 0.1, gain: 0.12 },
    frasco: { id: 'frasco', type: 'sine', freq: 440, endFreq: 698, duration: 0.16, gain: 0.11 },
    subida_nivel: { id: 'subida_nivel', type: 'triangle', freq: 440, endFreq: 880, duration: 0.36, gain: 0.15 },
    puerta: { id: 'puerta', type: 'square', freq: 160, endFreq: 85, duration: 0.14, gain: 0.1 },
    exito: { id: 'exito', type: 'triangle', freq: 523, endFreq: 784, duration: 0.18, gain: 0.11 },
    error: { id: 'error', type: 'sawtooth', freq: 210, endFreq: 120, duration: 0.16, gain: 0.1 },
});

/**
 * @typedef {Object} AudioSceneContext
 * @property {boolean} [inCombat]
 * @property {boolean} [isBoss]
 * @property {boolean} [inDungeon]
 * @property {boolean} [inTavern]
 * @property {boolean} [inOverworld]
 * @property {boolean} [inHomestead]
 * @property {string} [slot]
 * @property {string} [weather]
 * @property {boolean} [nearCampfire]
 */

/**
 * Función pura: decide la capa musical y la capa de clima a partir del estado del juego.
 * Prioridad: jefe > combate > mazmorra > taberna > hogar > overworld_(dia|noche) > pueblo_(dia|noche).
 *
 * @param {AudioSceneContext} [context]
 */
export function resolveAudioScene(context = {}) {
    const isNight = /noche|night|medianoche/i.test(String(context?.slot || ''));
    /** @type {keyof typeof SCENE_PROFILES} */
    let sceneId = isNight ? 'pueblo_noche' : 'pueblo_dia';
    if (context?.isBoss) sceneId = 'jefe';
    else if (context?.inCombat) sceneId = 'combate';
    else if (context?.inDungeon) sceneId = 'mazmorra';
    else if (context?.inTavern) sceneId = 'taberna';
    else if (context?.inHomestead) sceneId = 'hogar';
    else if (context?.inOverworld) sceneId = isNight ? 'overworld_noche' : 'overworld_dia';

    const w = String(context?.weather || '').toLowerCase();
    /** @type {keyof typeof WEATHER_LAYERS} */
    let weatherId = 'despejado';
    if (/torment|tempest|trueno/.test(w)) weatherId = 'tormenta';
    else if (/lluvi|aguacero|chubasc|llovizn/.test(w)) weatherId = 'lluvia';
    else if (/niev|ventisc|helad|escarch/.test(w)) weatherId = 'nieve';
    else if (/vient|vendaval|rafaga|ráfaga/.test(w)) weatherId = 'viento';
    else if (context?.nearCampfire) weatherId = 'hoguera';

    const scene = SCENE_PROFILES[sceneId];
    const weather = WEATHER_LAYERS[weatherId];
    return {
        scene,
        weather,
        crossfadeMs: scene.crossfadeMs,
    };
}

/**
 * Reproduce un SFX táctil de UI (o delega en `playSynthCue` para alias de combate/magia).
 * Seguro en Node: devuelve `false` sin lanzar excepciones si no existe `AudioContext`.
 *
 * @param {string} cueId
 * @param {any} [mix]
 * @returns {boolean}
 */
export function playUiSfx(cueId, mix = DEFAULT_AUDIO_MIX) {
    const key = String(cueId || '').trim().toLowerCase();
    const cue = UI_SFX_CUES[/** @type {keyof typeof UI_SFX_CUES} */ (key)];
    if (!cue) return playSynthCue(key, mix);
    const g = /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : null);
    const Ctx = g?.AudioContext || g?.webkitAudioContext;
    if (!Ctx) return false;
    const norm = normalizeAudioMix(mix);
    if (norm.sfx <= 0.001) return false;
    try {
        const ctx = new Ctx();
        const now = ctx.currentTime || 0;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = cue.type;
        osc.frequency.setValueAtTime(cue.freq, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, cue.endFreq), now + cue.duration);
        gain.gain.setValueAtTime(Math.max(0.001, cue.gain * norm.sfx), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + cue.duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + cue.duration + 0.02);
        return true;
    } catch {
        return false;
    }
}

/**
 * Crea un controlador con estado para gestionar transiciones con crossfade suave.
 *
 * @param {any} [initialMix]
 */
export function createAudioDirector(initialMix = DEFAULT_AUDIO_MIX) {
    let mix = normalizeAudioMix(initialMix);
    let state = {
        sceneId: '',
        weatherId: '',
        crossfadeMs: 0,
        active: false,
        transitions: 0,
    };
    /** @type {any} */
    let activeCtx = null;
    /** @type {any} */
    let activeGain = null;
    /** @type {any[]} */
    let activeNodes = [];

    function fadeOutCurrent(fadeSec = 0.5) {
        if (!activeCtx || !activeGain) {
            activeNodes = [];
            return;
        }
        try {
            const now = activeCtx.currentTime || 0;
            activeGain.gain.cancelScheduledValues?.(now);
            activeGain.gain.setValueAtTime(Math.max(0.0001, activeGain.gain.value || 0.01), now);
            activeGain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.05, fadeSec));
            for (const node of activeNodes) {
                try { node.stop?.(now + Math.max(0.06, fadeSec + 0.02)); } catch { /* ignore */ }
            }
        } catch { /* ignore */ }
        activeNodes = [];
        activeGain = null;
    }

    function startLayers(scene, weather, fadeSec) {
        const g = /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : null);
        const Ctx = g?.AudioContext || g?.webkitAudioContext;
        if (!Ctx) return;
        try {
            if (!activeCtx) activeCtx = new Ctx();
            const now = activeCtx.currentTime || 0;
            const master = activeCtx.createGain();
            master.gain.setValueAtTime(0.0001, now);
            const targetGain = Math.max(0.0001, scene.gain * mix.music);
            master.gain.linearRampToValueAtTime(targetGain, now + Math.max(0.05, fadeSec));
            master.connect(activeCtx.destination);
            activeGain = master;

            /** @type {any[]} */
            const nodes = [];
            const osc = activeCtx.createOscillator();
            osc.type = scene.wave;
            osc.frequency.setValueAtTime(scene.baseFreq, now);
            osc.connect(master);
            osc.start(now);
            nodes.push(osc);

            if (weather.freq > 0 && weather.gain > 0 && mix.ambient > 0.001) {
                const wOsc = activeCtx.createOscillator();
                const wGain = activeCtx.createGain();
                wOsc.type = 'sine';
                wOsc.frequency.setValueAtTime(weather.freq, now);
                wGain.gain.setValueAtTime(weather.gain * mix.ambient, now);
                wOsc.connect(wGain);
                wGain.connect(activeCtx.destination);
                wOsc.start(now);
                nodes.push(wOsc);
            }
            activeNodes = nodes;
        } catch {
            // Audio opcional: nunca romper el flujo del juego si el navegador bloquea autoplay.
        }
    }

    return {
        getState: () => ({ ...state, mix: { ...mix } }),
        /** @param {any} nextMix */
        setMix: (nextMix) => {
            mix = normalizeAudioMix(nextMix);
            return { ...mix };
        },
        /** @param {AudioSceneContext} context */
        transitionTo: (context = {}) => {
            const next = resolveAudioScene(context);
            if (state.active && state.sceneId === next.scene.id && state.weatherId === next.weather.id) {
                return { changed: false, ...next, state: { ...state } };
            }
            const fadeSec = Math.max(0.15, next.crossfadeMs / 1000);
            fadeOutCurrent(fadeSec);
            state = {
                sceneId: next.scene.id,
                weatherId: next.weather.id,
                crossfadeMs: next.crossfadeMs,
                active: true,
                transitions: state.transitions + 1,
            };
            startLayers(next.scene, next.weather, fadeSec);
            return { changed: true, ...next, state: { ...state } };
        },
        /** @param {string} cueId */
        playUi: (cueId) => playUiSfx(cueId, mix),
        stop: () => {
            fadeOutCurrent(0.25);
            state = { ...state, active: false };
            return { ...state };
        },
    };
}
