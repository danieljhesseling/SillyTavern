/**
 * SK5.1 de wiki/ROADMAP_SKYRIM_2D.md — Maestría por uso.
 *
 * Usar espadas, arcos, magia, sigilo, persuasión o cerraduras otorga XP pasiva en su
 * disciplina y micro-bonos acotados (+0 a +3) que enriquecen la sensación Skyrim sin
 * romper la curva de D&D 2024.
 *
 * Puro: sin DOM ni guardado directo.
 */

export const MASTERY_DISCIPLINES = Object.freeze({
    espadas: { id: 'espadas', label: 'Armas cuerpo a cuerpo', icon: 'fa-khanda', desc: 'Uso continuo de espadas, hachas y armas marciales.' },
    arcos: { id: 'arcos', label: 'Puntería y arcos', icon: 'fa-bullseye', desc: 'Combate a distancia con arcos, ballestas y arrojadizas.' },
    magia: { id: 'magia', label: 'Artes arcanas', icon: 'fa-wand-sparkles', desc: 'Lanzamiento de conjuros, rituales y alquimia.' },
    sigilo: { id: 'sigilo', label: 'Sigilo y sombra', icon: 'fa-eye-slash', desc: 'Acechar enemigos dormidos y moverse sin ser detectado.' },
    persuasion: { id: 'persuasion', label: 'Elocuencia', icon: 'fa-comments', desc: 'Regateo, duelos de palabras y sobornos.' },
    cerraduras: { id: 'cerraduras', label: 'Cerrajería', icon: 'fa-unlock-keyhole', desc: 'Forzar cofres, puertas y trampas mecánicas.' },
});

/** XP acumulada por nivel (índice = nivel 0..10). */
export const MASTERY_XP_TABLE = Object.freeze([0, 0, 30, 75, 140, 225, 335, 470, 630, 820, 1050]);

/** @returns {Record<string, {level: number, xp: number}>} */
export function defaultMasteryState() {
    /** @type {Record<string, {level: number, xp: number}>} */
    const out = {};
    for (const id of Object.keys(MASTERY_DISCIPLINES)) {
        out[id] = { level: 1, xp: 0 };
    }
    return out;
}

/**
 * Normaliza el estado persistido de maestrías por uso.
 *
 * @param {any} raw
 * @returns {Record<string, {level: number, xp: number}>}
 */
export function normalizeMasteryState(raw) {
    const base = defaultMasteryState();
    if (!raw || typeof raw !== 'object') return base;
    for (const id of Object.keys(MASTERY_DISCIPLINES)) {
        const src = raw[id];
        if (!src || typeof src !== 'object') continue;
        base[id] = {
            level: Math.max(1, Math.min(10, Math.floor(Number(src.level) || 1))),
            xp: Math.max(0, Math.floor(Number(src.xp) || 0)),
        };
    }
    return base;
}

/**
 * Micro-bono acotado [0..3]: +0 (nv 1–2), +1 (nv 3–5), +2 (nv 6–8), +3 (nv 9–10).
 *
 * @param {number} level
 * @returns {number}
 */
export function bonusForMasteryLevel(level) {
    const lv = Math.max(1, Math.min(10, Math.floor(Number(level) || 1)));
    return Math.min(3, Math.floor(lv / 3));
}

/**
 * Suma XP pasiva en una disciplina y comprueba subida de nivel.
 *
 * @param {any} rawState
 * @param {string} disciplineId
 * @param {number} [amount]
 */
export function gainMasteryXp(rawState, disciplineId, amount = 10) {
    const state = normalizeMasteryState(rawState);
    if (!(disciplineId in MASTERY_DISCIPLINES)) {
        return { state, leveledUp: false, newLevel: 1, bonus: 0, line: '' };
    }
    const entry = { ...state[disciplineId] };
    entry.xp += Math.max(0, Math.floor(Number(amount) || 0));
    let leveledUp = false;
    while (entry.level < 10 && entry.xp >= MASTERY_XP_TABLE[entry.level + 1]) {
        entry.level += 1;
        leveledUp = true;
    }
    state[disciplineId] = entry;
    const bonus = bonusForMasteryLevel(entry.level);
    const label = MASTERY_DISCIPLINES[/** @type {keyof typeof MASTERY_DISCIPLINES} */ (disciplineId)].label;
    return {
        state,
        leveledUp,
        newLevel: entry.level,
        bonus,
        line: leveledUp ? `¡Maestría en ${label} sube a nivel ${entry.level}! (bono +${bonus})` : '',
    };
}

/**
 * Consulta nivel, progreso y micro-bono de una disciplina.
 *
 * @param {any} rawState
 * @param {string} disciplineId
 */
export function masteryBonus(rawState, disciplineId) {
    const state = normalizeMasteryState(rawState);
    const def = MASTERY_DISCIPLINES[/** @type {keyof typeof MASTERY_DISCIPLINES} */ (disciplineId)];
    if (!def) return { id: disciplineId, label: disciplineId, level: 1, xp: 0, nextXp: 0, bonus: 0 };
    const entry = state[disciplineId] ?? { level: 1, xp: 0 };
    return {
        id: def.id,
        label: def.label,
        level: entry.level,
        xp: entry.xp,
        nextXp: entry.level >= 10 ? 0 : MASTERY_XP_TABLE[entry.level + 1],
        bonus: bonusForMasteryLevel(entry.level),
    };
}

/**
 * Resumen ordenado de las 6 disciplinas de maestría.
 *
 * @param {any} rawState
 */
export function masterySummary(rawState) {
    return Object.keys(MASTERY_DISCIPLINES).map(id => masteryBonus(rawState, id));
}
