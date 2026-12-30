/**
 * Habilidades de Supervivencia, Puntos de Plano (Engramas) y Tareas de Campamento estilo Ark/Palworld.
 *
 * Cada acción (talar, minar, cazar, cocinar, craftear, construir) suma XP en su habilidad,
 * desbloquea niveles 1–10 y otorga Puntos de Plano para aprender recetas de Tiers 2–4.
 *
 * Puro: sin DOM ni guardado.
 */

export const SURVIVAL_SKILLS = {
    recoleccion: { id: 'recoleccion', label: 'Recolección y Tala', icon: 'fa-seedling', desc: 'Madera, fibra, bayas, hierbas y agua.' },
    mineria: { id: 'mineria', label: 'Minería y Cantería', icon: 'fa-gem', desc: 'Piedra, sílex, carbón, hierro y plata.' },
    caza: { id: 'caza', label: 'Caza y Despiece', icon: 'fa-paw', desc: 'Carne, pesca, pieles, hueso y tendones.' },
    cocina: { id: 'cocina', label: 'Cocina y Alquimia', icon: 'fa-fire-burner', desc: 'Guisos, raciones, infusiones y bálsamos.' },
    artesania: { id: 'artesania', label: 'Artesanía y Forja', icon: 'fa-hammer', desc: 'Herramientas, abrigos, armas y equipo.' },
    construccion: { id: 'construccion', label: 'Construcción y Refugio', icon: 'fa-campground', desc: 'Hogueras, refugios, banco, forja y empalizada.' },
};

/** XP acumulada necesaria para alcanzar cada nivel (índice = nivel 0..10). */
export const XP_PER_LEVEL = [0, 0, 35, 85, 155, 250, 370, 520, 700, 920, 1200];

/** Puntos de Plano otorgados por cada subida de nivel. */
export const BLUEPRINT_POINTS_PER_LEVEL = 2;

/** Tareas de campamento asignables a compañeros estilo Palworld. */
export const CAMP_TASKS = {
    ninguna: { id: 'ninguna', label: 'Libre', icon: 'fa-mug-hot', skill: '', desc: 'Descansa en el campamento.' },
    talar: { id: 'talar', label: 'Talar', icon: 'fa-tree', skill: 'recoleccion', desc: 'Consigue madera y fibra cada jornada.' },
    minar: { id: 'minar', label: 'Minar', icon: 'fa-gem', skill: 'mineria', desc: 'Extrae piedra, sílex y mineral.' },
    cazar: { id: 'cazar', label: 'Cazar', icon: 'fa-paw', skill: 'caza', desc: 'Trae carne cruda, pieles y huesos.' },
    recolectar: { id: 'recolectar', label: 'Recolectar', icon: 'fa-leaf', skill: 'recoleccion', desc: 'Busca bayas, hierbas, setas y agua.' },
    cocinar: { id: 'cocinar', label: 'Cocinar', icon: 'fa-fire-burner', skill: 'cocina', desc: 'Asa carne o hierve bayas si hay hoguera.' },
    vigilar: { id: 'vigilar', label: 'Vigilar', icon: 'fa-eye', skill: 'caza', desc: '+3 a guardias nocturnas y reduce emboscadas.' },
};

/** @returns {{skills: Record<string, {level: number, xp: number}>, blueprintPoints: number, unlockedBlueprints: string[]}} */
export function defaultSkillState() {
    /** @type {Record<string, {level: number, xp: number}>} */
    const skills = {};
    for (const id of Object.keys(SURVIVAL_SKILLS)) {
        skills[id] = { level: 1, xp: 0 };
    }
    return {
        skills,
        blueprintPoints: 3,
        unlockedBlueprints: [],
    };
}

/**
 * Lee con tolerancia el estado de habilidades y planos.
 *
 * @param {any} raw
 */
export function normalizeSkillState(raw) {
    const base = defaultSkillState();
    if (!raw || typeof raw !== 'object') return base;
    for (const id of Object.keys(SURVIVAL_SKILLS)) {
        const src = raw.skills?.[id];
        if (!src || typeof src !== 'object') continue;
        base.skills[id] = {
            level: Math.max(1, Math.min(10, Math.floor(Number(src.level) || 1))),
            xp: Math.max(0, Math.floor(Number(src.xp) || 0)),
        };
    }
    base.blueprintPoints = Number.isFinite(Number(raw.blueprintPoints)) ? Math.max(0, Math.floor(Number(raw.blueprintPoints))) : 3;
    base.unlockedBlueprints = Array.isArray(raw.unlockedBlueprints)
        ? [...new Set(raw.unlockedBlueprints.map((/** @type {any} */ v) => String(v ?? '').trim()).filter(Boolean))]
        : [];
    return base;
}

/**
 * XP necesaria para el siguiente nivel (o 0 si ya es nivel 10).
 *
 * @param {number} level
 * @returns {number}
 */
export function nextLevelXp(level) {
    const lv = Math.max(1, Math.min(10, Math.floor(Number(level) || 1)));
    return lv >= 10 ? 0 : XP_PER_LEVEL[lv + 1];
}

/**
 * Suma XP en una habilidad de supervivencia y calcula subidas de nivel + Puntos de Plano.
 *
 * @param {any} rawState
 * @param {string} skillId
 * @param {number} amount
 */
export function gainSurvivalXp(rawState, skillId, amount) {
    const state = normalizeSkillState(rawState);
    if (!(skillId in SURVIVAL_SKILLS)) {
        return { state, leveledUp: false, newLevel: 1, pointsGained: 0, line: '' };
    }
    const entry = { ...state.skills[skillId] };
    entry.xp += Math.max(0, Math.floor(Number(amount) || 0));
    let leveledUp = false;
    let pointsGained = 0;
    while (entry.level < 10 && entry.xp >= XP_PER_LEVEL[entry.level + 1]) {
        entry.level += 1;
        leveledUp = true;
        pointsGained += BLUEPRINT_POINTS_PER_LEVEL;
    }
    state.skills[skillId] = entry;
    state.blueprintPoints += pointsGained;
    const label = SURVIVAL_SKILLS[/** @type {keyof typeof SURVIVAL_SKILLS} */ (skillId)].label;
    return {
        state,
        leveledUp,
        newLevel: entry.level,
        pointsGained,
        line: leveledUp
            ? `¡${label} sube a nivel ${entry.level}! (+${pointsGained} puntos de plano)`
            : '',
    };
}

/**
 * Bono numérico y multiplicador de rendimiento de una habilidad.
 *
 * @param {any} rawState
 * @param {string} skillId
 * @returns {{level: number, rollBonus: number, yieldBonus: number}}
 */
export function skillBonus(rawState, skillId) {
    const state = normalizeSkillState(rawState);
    const level = state.skills[skillId]?.level ?? 1;
    return {
        level,
        rollBonus: Math.floor(level / 2),
        yieldBonus: level >= 8 ? 2 : level >= 4 ? 1 : 0,
    };
}

/**
 * Desbloquea un plano (Engrama) gastando puntos de plano.
 *
 * @param {any} rawState
 * @param {string} blueprintId
 * @param {number} cost
 */
export function unlockBlueprint(rawState, blueprintId, cost) {
    const state = normalizeSkillState(rawState);
    const id = String(blueprintId ?? '').trim();
    const price = Math.max(0, Math.floor(Number(cost) || 0));
    if (!id) return { ok: false, state, reason: 'Plano no válido.' };
    if (state.unlockedBlueprints.includes(id)) return { ok: true, state, reason: 'Ya lo conoces.' };
    if (state.blueprintPoints < price) {
        return { ok: false, state, reason: `Necesitas ${price} punto(s) de plano (tienes ${state.blueprintPoints}).` };
    }
    state.blueprintPoints -= price;
    state.unlockedBlueprints = [...state.unlockedBlueprints, id];
    return { ok: true, state, reason: 'Plano desbloqueado.' };
}

/**
 * Sugiere la tarea de campamento natural según la clase/raza del compañero (estilo Palworld).
 *
 * @param {any} member
 * @returns {string}
 */
export function bestTaskForCompanion(member) {
    const cls = String(member?.charClass || member?.className || '').toLowerCase();
    const race = String(member?.race || '').toLowerCase();
    if (/explorador|picaro|pícaro|bárbaro|barbaro/.test(cls)) return 'cazar';
    if (/guerrero|palad|enano/.test(`${cls} ${race}`)) return 'minar';
    if (/druida|clerigo|clérigo|monje/.test(cls)) return 'recolectar';
    if (/bardo|mago|hechic|brujo/.test(cls)) return 'cocinar';
    return 'talar';
}
