/**
 * Banco de Audio Táctico (Pilar M9.2 · `sound-bank.js`).
 *
 * Sintetizador ligero basado en WebAudio (cero archivos externos) para dar identidad sonora a
 * escuelas de magia, tipos de armas, críticos, combos, jefes, hoguera, lluvia y subida de nivel.
 * Es completamente seguro en Node (no-op si no existe `AudioContext`).
 */

/** Mezcla de audio por defecto. */
export const DEFAULT_AUDIO_MIX = Object.freeze({
    music: 0.6,
    sfx: 0.85,
    ambient: 0.5,
});

/** Definición de efectos tácticos y ambientales. */
export const SOUND_CUES = Object.freeze({
    // Armas
    espada: { channel: 'sfx', type: 'sawtooth', freq: 320, endFreq: 110, duration: 0.11, gain: 0.16 },
    hacha: { channel: 'sfx', type: 'sawtooth', freq: 180, endFreq: 75, duration: 0.16, gain: 0.2 },
    arco: { channel: 'sfx', type: 'triangle', freq: 620, endFreq: 210, duration: 0.09, gain: 0.12 },
    impacto: { channel: 'sfx', type: 'square', freq: 140, endFreq: 60, duration: 0.1, gain: 0.14 },
    // Escuelas mágicas
    fuego: { channel: 'sfx', type: 'sawtooth', freq: 240, endFreq: 95, duration: 0.24, gain: 0.15 },
    hielo: { channel: 'sfx', type: 'sine', freq: 980, endFreq: 520, duration: 0.22, gain: 0.12 },
    rayo: { channel: 'sfx', type: 'square', freq: 880, endFreq: 180, duration: 0.15, gain: 0.14 },
    sanacion: { channel: 'sfx', type: 'sine', freq: 523, endFreq: 784, duration: 0.3, gain: 0.13 },
    nigromancia: { channel: 'sfx', type: 'triangle', freq: 190, endFreq: 92, duration: 0.28, gain: 0.16 },
    arcano: { channel: 'sfx', type: 'sine', freq: 440, endFreq: 660, duration: 0.18, gain: 0.12 },
    // Momentos clave
    critico: { channel: 'sfx', type: 'triangle', freq: 523, endFreq: 1046, duration: 0.26, gain: 0.22 },
    combo: { channel: 'sfx', type: 'sawtooth', freq: 392, endFreq: 784, duration: 0.22, gain: 0.18 },
    jefe: { channel: 'music', type: 'sawtooth', freq: 110, endFreq: 82, duration: 0.55, gain: 0.2 },
    subida_nivel: { channel: 'sfx', type: 'triangle', freq: 440, endFreq: 880, duration: 0.42, gain: 0.18 },
    // Ambiente
    hoguera: { channel: 'ambient', type: 'triangle', freq: 140, endFreq: 110, duration: 0.35, gain: 0.05 },
    lluvia: { channel: 'ambient', type: 'sine', freq: 320, endFreq: 260, duration: 0.4, gain: 0.04 },
});

/** @param {any} n @param {number} fallback */
function clamp01(n, fallback) {
    const v = Number(n);
    if (!Number.isFinite(v)) return fallback;
    return Math.max(0, Math.min(1, v));
}

/**
 * Normaliza una mezcla `{ music, sfx, ambient }` en `[0, 1]`.
 * @param {any} raw
 * @returns {{music: number, sfx: number, ambient: number}}
 */
export function normalizeAudioMix(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        music: clamp01(src.music, DEFAULT_AUDIO_MIX.music),
        sfx: clamp01(src.sfx, DEFAULT_AUDIO_MIX.sfx),
        ambient: clamp01(src.ambient, DEFAULT_AUDIO_MIX.ambient),
    };
}

/**
 * Resuelve un identificador (o alias en español) a una definición de sonido.
 * @param {string} cueId
 */
export function resolveSoundCue(cueId) {
    const key = String(cueId || '').trim().toLowerCase();
    if (key in SOUND_CUES) return SOUND_CUES[/** @type {keyof typeof SOUND_CUES} */ (key)];
    if (/crit/.test(key)) return SOUND_CUES.critico;
    if (/combo|showtime/.test(key)) return SOUND_CUES.combo;
    if (/boss|jefe/.test(key)) return SOUND_CUES.jefe;
    if (/level|nivel/.test(key)) return SOUND_CUES.subida_nivel;
    if (/fire|fuego|llama/.test(key)) return SOUND_CUES.fuego;
    if (/ice|hielo|frio|frío/.test(key)) return SOUND_CUES.hielo;
    if (/light|rayo|electr|trueno/.test(key)) return SOUND_CUES.rayo;
    if (/heal|cura|sanac/.test(key)) return SOUND_CUES.sanacion;
    if (/necro|sombra|oscur/.test(key)) return SOUND_CUES.nigromancia;
    if (/bow|arco|flech/.test(key)) return SOUND_CUES.arco;
    if (/axe|hacha|maza/.test(key)) return SOUND_CUES.hacha;
    if (/sword|espada|hit|ataq/.test(key)) return SOUND_CUES.espada;
    if (/rain|lluvia|tormenta/.test(key)) return SOUND_CUES.lluvia;
    if (/firecamp|hoguera|camp/.test(key)) return SOUND_CUES.hoguera;
    return null;
}

/**
 * Reproduce una pista sintetizada usando WebAudio. En Node devuelve `false` sin lanzar errores.
 *
 * @param {string} cueId
 * @param {any} [mix]
 * @returns {boolean}
 */
export function playSynthCue(cueId, mix = DEFAULT_AUDIO_MIX) {
    const cue = resolveSoundCue(cueId);
    if (!cue) return false;
    const g = /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : null);
    const Ctx = g?.AudioContext || g?.webkitAudioContext;
    if (!Ctx) return false;
    const normalized = normalizeAudioMix(mix);
    const channelVol = normalized[/** @type {keyof typeof normalized} */ (cue.channel)] ?? normalized.sfx;
    if (channelVol <= 0.001) return false;

    try {
        const ctx = new Ctx();
        const now = ctx.currentTime || 0;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = cue.type;
        osc.frequency.setValueAtTime(cue.freq, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, cue.endFreq), now + cue.duration);
        gain.gain.setValueAtTime(Math.max(0.001, cue.gain * channelVol), now);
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
