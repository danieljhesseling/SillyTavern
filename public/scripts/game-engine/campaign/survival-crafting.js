/**
 * Estaciones de Campamento, Cocina, Crafteo (Tiers 1–4) y Producción Pasiva (`survival-crafting.js`).
 *
 * Inspirado en Ark / Palworld: construyes estaciones reales en tu campamento, cocinas platos
 * con buffos térmicos y de combate, desbloqueas planos (engramas) con tus puntos de nivel y
 * asignas compañeros + mascota para recolectar/cocinar/vigilar automáticamente cada jornada.
 *
 * Puro: sin DOM ni guardado.
 */

import { applyConsumableVitals, defaultMemberVitals } from '../rules/survival-vitals.js';
import {
    defaultSkillState, normalizeSkillState, gainSurvivalXp, unlockBlueprint, CAMP_TASKS,
} from '../rules/survival-skills.js';
import {
    normalizeResources, addResources, hasResources, spendResources, RESOURCES,
} from './survival-resources.js';

/** 7 estaciones de campamento construibles. */
export const CAMP_STATIONS = {
    hoguera: {
        id: 'hoguera', label: 'Hoguera', icon: 'fa-fire', tier: 1,
        cost: { madera: 3, piedra: 2, silex: 1 },
        desc: '+12 °C de calor. Abre la cocina básica.',
    },
    refugio: {
        id: 'refugio', label: 'Refugio', icon: 'fa-tent', tier: 1,
        cost: { madera: 5, fibra: 4, piel_cruda: 2 },
        desc: '+10 °C, +25 % recuperación de sueño y protege de intemperie.',
    },
    banco: {
        id: 'banco', label: 'Banco de trabajo', icon: 'fa-toolbox', tier: 1,
        cost: { madera: 6, piedra: 3, fibra: 2 },
        desc: 'Desbloquea crafteo de Tier 2 (hierro y ropa térmica).',
    },
    caldero: {
        id: 'caldero', label: 'Caldero de hierro', icon: 'fa-kitchen-set', tier: 2,
        cost: { hierro: 2, piedra: 4, madera: 3 },
        desc: 'Desbloquea cocina avanzada (estofados, raciones ahumadas, tónicos).',
    },
    forja: {
        id: 'forja', label: 'Forja de campaña', icon: 'fa-fire-flame-curved', tier: 2,
        cost: { piedra: 8, hierro: 4, carbon: 4 },
        desc: '+6 °C de calor. Desbloquea crafteo de Tier 3 y Tier 4.',
    },
    trampas: {
        id: 'trampas', label: 'Red de trampas', icon: 'fa-spider', tier: 2,
        cost: { madera: 4, tendon: 2, silex: 2 },
        desc: 'Caza pasivamente carne y piel cada jornada.',
    },
    empalizada: {
        id: 'empalizada', label: 'Empalizada', icon: 'fa-shield-halved', tier: 3,
        cost: { madera: 10, piedra: 6, fibra: 4 },
        desc: 'Reduce riesgo de emboscadas nocturnas y refuerza guardias (+2).',
    },
};

/** 9 recetas de cocina y alquimia de campamento. */
export const COOKING_RECIPES = {
    carne_brasa: {
        id: 'carne_brasa', label: 'Carne a la brasa', icon: 'fa-drumstick-bite', station: 'hoguera',
        cost: { carne_cruda: 1, madera: 1 }, yields: 1,
        meal: { id: 'carne_brasa', label: 'Carne a la brasa', hunger: 45, thirst: 0, sleep: 0, heal: 4, tempHp: 0, buff: null },
        desc: '+45 saciedad · +4 PG.',
    },
    pincho_pescado: {
        id: 'pincho_pescado', label: 'Pincho de pescado', icon: 'fa-fish', station: 'hoguera',
        cost: { pescado: 1, madera: 1 }, yields: 1,
        meal: { id: 'pincho_pescado', label: 'Pincho de pescado', hunger: 40, thirst: 12, sleep: 0, heal: 2, tempHp: 0, buff: null },
        desc: '+40 saciedad · +12 hidratación · +2 PG.',
    },
    sopa_bayas: {
        id: 'sopa_bayas', label: 'Sopa tibia de bayas', icon: 'fa-bowl-food', station: 'hoguera',
        cost: { bayas: 2, agua_pura: 1 }, yields: 1,
        meal: { id: 'sopa_bayas', label: 'Sopa tibia de bayas', hunger: 25, thirst: 38, sleep: 5, heal: 2, tempHp: 0, buff: null },
        desc: '+25 saciedad · +38 hidratación · +5 descanso.',
    },
    racion_ahumada: {
        id: 'racion_ahumada', label: 'Ración ahumada (x2)', icon: 'fa-box', station: 'caldero',
        cost: { carne_cruda: 2, carbon: 1 }, yields: 2,
        meal: { id: 'racion_ahumada', label: 'Ración ahumada', hunger: 45, thirst: 5, sleep: 0, heal: 0, tempHp: 0, buff: null },
        desc: 'Crea 2 raciones portátiles (+45 saciedad c/u).',
    },
    estofado_caza: {
        id: 'estofado_caza', label: 'Estofado de caza', icon: 'fa-utensils', station: 'caldero',
        cost: { carne_cruda: 2, setas: 1, agua_pura: 1 }, yields: 1,
        meal: {
            id: 'estofado_caza', label: 'Estofado de caza', hunger: 70, thirst: 20, sleep: 0, heal: 6, tempHp: 6,
            buff: { id: 'calor_caza', label: 'Calor de caza (+8 °C frío)', slotsLeft: 3, coldResist: 8 },
        },
        desc: '+70 saciedad · +20 hidratación · +6 PG temp · +8 °C contra frío (3 franjas).',
    },
    caldo_setas: {
        id: 'caldo_setas', label: 'Caldo de setas', icon: 'fa-mug-hot', station: 'caldero',
        cost: { setas: 2, hierbas: 1, agua_pura: 1 }, yields: 1,
        meal: {
            id: 'caldo_setas', label: 'Caldo de setas', hunger: 45, thirst: 30, sleep: 10, heal: 4, tempHp: 0,
            buff: { id: 'mente_clara', label: 'Mente clara (+1 salvación)', slotsLeft: 3, saveBonus: 1, survivalBonus: 2 },
        },
        desc: '+45 saciedad · +30 hidratación · +1 salvaciones (3 franjas).',
    },
    infusion_helada: {
        id: 'infusion_helada', label: 'Infusión fresca', icon: 'fa-glass-water', station: 'hoguera',
        cost: { hierbas: 2, agua_pura: 1 }, yields: 1,
        meal: {
            id: 'infusion_helada', label: 'Infusión fresca', hunger: 5, thirst: 58, sleep: 10, heal: 0, tempHp: 0,
            buff: { id: 'frescor', label: 'Frescor (-10 °C calor)', slotsLeft: 3, heatResist: 10, speedBonus: 10 },
        },
        desc: '+58 hidratación · -10 °C contra calor y +10 pies (3 franjas).',
    },
    balsamo_hierbas: {
        id: 'balsamo_hierbas', label: 'Bálsamo de hierbas', icon: 'fa-kit-medical', station: 'hoguera',
        cost: { hierbas: 2, grasa: 1 }, yields: 1,
        meal: { id: 'balsamo_hierbas', label: 'Bálsamo de hierbas', hunger: 0, thirst: 0, sleep: 5, heal: 10, tempHp: 4, buff: null },
        desc: 'Cura 10 PG y da +4 PG temporales.',
    },
    tonico_miel: {
        id: 'tonico_miel', label: 'Tónico de miel', icon: 'fa-jar-wheat', station: 'caldero',
        cost: { miel: 1, bayas: 2, agua_pura: 1 }, yields: 1,
        meal: { id: 'tonico_miel', label: 'Tónico de miel', hunger: 15, thirst: 35, sleep: 40, heal: 6, tempHp: 0, buff: null },
        desc: '+35 hidratación · +40 descanso · +6 PG.',
    },
};

/** 17 recetas de crafteo en Tiers 1–4 que producen objetos D&D reales. */
export const CRAFT_RECIPES = {
    // Tier 1 (desbloqueadas de serie, sin estación obligatoria)
    antorcha_duradera: {
        id: 'antorcha_duradera', label: 'Antorcha duradera', icon: 'fa-fire', tier: 1, station: '', bpCost: 0,
        cost: { madera: 2, fibra: 1, grasa: 1 },
        item: { name: 'Antorcha duradera', type: 'gear', category: 'gear', weight: 1, value: 4, description: 'Da luz estable y +4 °C contra el frío.' },
        desc: 'Luz portátil y +4 °C contra el frío.',
    },
    hacha_piedra: {
        id: 'hacha_piedra', label: 'Hacha de sílex', icon: 'fa-tree', tier: 1, station: '', bpCost: 0,
        cost: { madera: 2, piedra: 1, silex: 1, fibra: 1 },
        item: { name: 'Hacha de piedra y sílex', type: 'gear', category: 'gear', toolKind: 'hacha', toolTier: 1, weight: 2, value: 6, description: 'Herramienta T1: mejora tala y desbloquea resina ígnea.' },
        desc: 'Herramienta T1 para talar más madera y fibra.',
    },
    pico_piedra: {
        id: 'pico_piedra', label: 'Pico de sílex', icon: 'fa-gem', tier: 1, station: '', bpCost: 0,
        cost: { madera: 2, piedra: 2, silex: 1, fibra: 1 },
        item: { name: 'Pico de piedra y sílex', type: 'gear', category: 'gear', toolKind: 'pico', toolTier: 1, weight: 3, value: 6, description: 'Herramienta T1: permite picar mineral de hierro y cristales.' },
        desc: 'Herramienta T1 para extraer hierro y cristal.',
    },
    cuchillo_hueso: {
        id: 'cuchillo_hueso', label: 'Cuchillo de hueso', icon: 'fa-utensils', tier: 1, station: '', bpCost: 0,
        cost: { hueso: 2, tendon: 1, madera: 1 },
        item: { name: 'Cuchillo de hueso', type: 'gear', category: 'gear', toolKind: 'cuchillo', toolTier: 1, weight: 0.5, value: 5, description: 'Herramienta T1: mejora el despiece de bestias (grasa y tendón).' },
        desc: 'Herramienta T1 para despiece y caza.',
    },
    saco_dormir: {
        id: 'saco_dormir', label: 'Saco de dormir', icon: 'fa-bed', tier: 1, station: '', bpCost: 0,
        cost: { piel_cruda: 2, fibra: 3 },
        item: { name: 'Saco de dormir', type: 'gear', category: 'gear', weight: 3, value: 12, description: '+4 °C al dormir y +20 % recuperación de sueño.' },
        desc: '+4 °C y +20 % recuperación de descanso.',
    },
    cantimplora_piel: {
        id: 'cantimplora_piel', label: 'Cantimplora de piel', icon: 'fa-bottle-water', tier: 1, station: '', bpCost: 0,
        cost: { piel_cruda: 1, tendon: 1, agua_pura: 1 },
        item: { name: 'Cantimplora de piel', type: 'gear', category: 'gear', weight: 1, value: 8, description: 'Reserva de agua limpia para travesías largas.' },
        desc: 'Equipo de viaje para conservar agua pura.',
    },
    flechas_caza: {
        id: 'flechas_caza', label: 'Flechas de caza (x10)', icon: 'fa-bullseye', tier: 1, station: '', bpCost: 0,
        cost: { madera: 2, silex: 1, fibra: 1 },
        item: { name: 'Carcaj de 10 flechas de caza', type: 'gear', category: 'gear', weight: 1, value: 5, description: 'Diez flechas equilibradas con punta de sílex.' },
        desc: 'Munición de caza artesanal.',
    },
    vendaje_fibra: {
        id: 'vendaje_fibra', label: 'Vendaje de fibra y hierba', icon: 'fa-bandage', tier: 1, station: '', bpCost: 0,
        cost: { fibra: 2, hierbas: 1 },
        item: { name: 'Vendaje de fibra y hierba', type: 'gear', category: 'gear', weight: 0.3, value: 6, description: 'Ayuda a estabilizar y curar heridas leves.' },
        desc: 'Suministro básico de curación.',
    },
    // Tier 2 (requiere banco de trabajo + 1 Punto de Plano)
    hacha_hierro: {
        id: 'hacha_hierro', label: 'Hacha de hierro', icon: 'fa-tree', tier: 2, station: 'banco', bpCost: 1,
        cost: { hierro: 2, madera: 2, piel_cruda: 1 },
        item: { name: 'Hacha de hierro', type: 'gear', category: 'gear', toolKind: 'hacha', toolTier: 2, weight: 3, value: 22, description: 'Herramienta T2: alto rendimiento en tala y extracción de resina.' },
        desc: 'Herramienta T2: +1 recurso extra al talar.',
    },
    pico_hierro: {
        id: 'pico_hierro', label: 'Pico de hierro', icon: 'fa-gem', tier: 2, station: 'banco', bpCost: 1,
        cost: { hierro: 3, madera: 2, piel_cruda: 1 },
        item: { name: 'Pico de hierro', type: 'gear', category: 'gear', toolKind: 'pico', toolTier: 2, weight: 4, value: 26, description: 'Herramienta T2: desbloquea vetas de plata y +1 mineral.' },
        desc: 'Herramienta T2: abre vetas profundas de plata.',
    },
    cuchillo_desuello: {
        id: 'cuchillo_desuello', label: 'Cuchillo de desuello', icon: 'fa-utensils', tier: 2, station: 'banco', bpCost: 1,
        cost: { hierro: 1, hueso: 1, tendon: 1 },
        item: { name: 'Cuchillo de desuello', type: 'gear', category: 'gear', toolKind: 'cuchillo', toolTier: 2, weight: 0.8, value: 18, description: 'Herramienta T2: +1 material extra al cazar.' },
        desc: 'Herramienta T2 para caza y despiece.',
    },
    abrigo_pieles: {
        id: 'abrigo_pieles', label: 'Abrigo de pieles gruesas', icon: 'fa-mitten', tier: 2, station: 'banco', bpCost: 1,
        cost: { piel_cruda: 4, fibra: 2, tendon: 2 },
        item: { name: 'Abrigo de pieles gruesas', type: 'gear', category: 'gear', weight: 4, value: 45, description: '+14 °C contra el frío y la hipotermia.' },
        desc: 'Protección térmica fuerte contra nieve y ventisca (+14 °C).',
    },
    tunica_lino: {
        id: 'tunica_lino', label: 'Túnica fresca de lino', icon: 'fa-shirt', tier: 2, station: 'banco', bpCost: 1,
        cost: { fibra: 6, agua_pura: 1 },
        item: { name: 'Túnica fresca de lino', type: 'gear', category: 'gear', weight: 1.5, value: 30, description: '-10 °C contra el calor extremo y la insolación.' },
        desc: 'Ropa transpirable para desiertos y verano (-10 °C calor).',
    },
    // Tier 3 (requiere forja + 2 Puntos de Plano)
    arma_templada: {
        id: 'arma_templada', label: 'Hoja templada (+1)', icon: 'fa-khanda', tier: 3, station: 'forja', bpCost: 2,
        cost: { hierro: 4, carbon: 3, madera: 2, tendon: 1 },
        item: { name: 'Espada larga templada +1', type: 'weapon', category: 'weapon', damageDice: '1d8', damageType: 'slashing', magicalBonus: 1, weight: 3, value: 120, description: 'Forjada en campaña: +1 al ataque y al daño.' },
        desc: 'Arma marcial +1 forjada en tu propia forja.',
    },
    lampara_aceite: {
        id: 'lampara_aceite', label: 'Lámpara de aceite eterna', icon: 'fa-lightbulb', tier: 3, station: 'forja', bpCost: 2,
        cost: { hierro: 2, grasa: 2, resina_ignea: 1 },
        item: { name: 'Lámpara de aceite eterna', type: 'gear', category: 'gear', weight: 1.5, value: 65, description: 'Luz constante en mazmorras y +4 °C contra el frío.' },
        desc: 'Luz estable +4 °C térmico.',
    },
    aceite_elemental: {
        id: 'aceite_elemental', label: 'Aceite elemental', icon: 'fa-flask-vial', tier: 3, station: 'forja', bpCost: 2,
        cost: { resina_ignea: 1, cristal_escarcha: 1, grasa: 1 },
        item: { name: 'Aceite elemental', type: 'gear', category: 'gear', weight: 0.5, value: 55, description: 'Recubre un arma durante un combate (+1d4 daño elemental).' },
        desc: 'Mejora táctica elemental para combates difíciles.',
    },
    // Tier 4 (requiere forja + 3 Puntos de Plano)
    capa_termica_maestra: {
        id: 'capa_termica_maestra', label: 'Capa térmica maestra', icon: 'fa-shield-cat', tier: 4, station: 'forja', bpCost: 3,
        cost: { piel_cruda: 5, plata: 2, cristal_escarcha: 1, resina_ignea: 1 },
        item: { name: 'Capa térmica maestra', type: 'gear', category: 'gear', weight: 3, value: 240, bonus: { ac: 1 }, description: '+18 °C contra frío, -8 °C contra calor y +1 CA.' },
        desc: 'Obra maestra de supervivencia (+18 °C frío, -8 °C calor, +1 CA).',
    },
};

/** Crea un estado vacío de supervivencia y crafteo. */
export function createEmptySurvivalState() {
    return {
        resources: /** @type {Record<string, number>} */ ({}),
        meals: /** @type {Record<string, number>} */ ({}),
        stations: /** @type {string[]} */ ([]),
        skills: defaultSkillState(),
        vitals: /** @type {Record<string, any>} */ ({}),
        assignments: /** @type {Record<string, string>} */ ({}),
        lastTickDay: 0,
    };
}

/**
 * Lee con tolerancia el estado de supervivencia guardado en `chat_metadata.survivalState`.
 *
 * @param {any} raw
 */
export function normalizeSurvivalState(raw) {
    const base = createEmptySurvivalState();
    if (!raw || typeof raw !== 'object') return base;
    base.resources = normalizeResources(raw.resources);
    if (raw.meals && typeof raw.meals === 'object' && !Array.isArray(raw.meals)) {
        for (const [id, val] of Object.entries(raw.meals)) {
            const count = Math.floor(Number(val) || 0);
            if (count > 0 && id in COOKING_RECIPES) base.meals[id] = count;
        }
    }
    base.stations = Array.isArray(raw.stations)
        ? [...new Set(raw.stations.map((/** @type {any} */ s) => String(s ?? '').trim()).filter((/** @type {string} */ s) => s in CAMP_STATIONS))]
        : [];
    base.skills = normalizeSkillState(raw.skills);
    if (raw.vitals && typeof raw.vitals === 'object' && !Array.isArray(raw.vitals)) {
        for (const [memberId, v] of Object.entries(raw.vitals)) {
            if (memberId) base.vitals[memberId] = defaultMemberVitals(null, v);
        }
    }
    if (raw.assignments && typeof raw.assignments === 'object' && !Array.isArray(raw.assignments)) {
        for (const [memberId, task] of Object.entries(raw.assignments)) {
            const t = String(task ?? '').trim();
            if (memberId && t in CAMP_TASKS) base.assignments[memberId] = t;
        }
    }
    base.lastTickDay = Math.max(0, Math.floor(Number(raw.lastTickDay) || 0));
    return base;
}

/** @param {any} state @param {string} stationId */
export function canBuildStation(state, stationId) {
    const st = normalizeSurvivalState(state);
    const spec = CAMP_STATIONS[/** @type {keyof typeof CAMP_STATIONS} */ (stationId)];
    if (!spec) return { ok: false, reason: 'Estación desconocida.' };
    if (st.stations.includes(stationId)) return { ok: false, reason: 'Ya está construida.' };
    if (!hasResources(st.resources, spec.cost)) {
        return { ok: false, reason: 'Faltan materiales para construirla.' };
    }
    return { ok: true, reason: '' };
}

/** @param {any} state @param {string} stationId */
export function buildStation(state, stationId) {
    const st = normalizeSurvivalState(state);
    const check = canBuildStation(st, stationId);
    if (!check.ok) return { ok: false, state: st, xpLine: '', line: check.reason };
    const spec = CAMP_STATIONS[/** @type {keyof typeof CAMP_STATIONS} */ (stationId)];
    st.resources = spendResources(st.resources, spec.cost);
    st.stations = [...st.stations, stationId];
    const xp = gainSurvivalXp(st.skills, 'construccion', 25 + spec.tier * 10);
    st.skills = xp.state;
    return {
        ok: true,
        state: st,
        xpLine: xp.line,
        line: `Construida la estación «${spec.label}».${xp.line ? ` ${xp.line}` : ''}`,
    };
}

/** @param {any} state @param {string} recipeId */
export function canCookRecipe(state, recipeId) {
    const st = normalizeSurvivalState(state);
    const spec = COOKING_RECIPES[/** @type {keyof typeof COOKING_RECIPES} */ (recipeId)];
    if (!spec) return { ok: false, reason: 'Receta desconocida.' };
    if (spec.station && !st.stations.includes(spec.station)) {
        const label = CAMP_STATIONS[/** @type {keyof typeof CAMP_STATIONS} */ (spec.station)]?.label ?? spec.station;
        return { ok: false, reason: `Requiere construir: ${label}.` };
    }
    if (!hasResources(st.resources, spec.cost)) {
        return { ok: false, reason: 'Faltan ingredientes.' };
    }
    return { ok: true, reason: '' };
}

/** @param {any} state @param {string} recipeId */
export function cookRecipe(state, recipeId) {
    const st = normalizeSurvivalState(state);
    const check = canCookRecipe(st, recipeId);
    if (!check.ok) return { ok: false, state: st, xpLine: '', line: check.reason };
    const spec = COOKING_RECIPES[/** @type {keyof typeof COOKING_RECIPES} */ (recipeId)];
    st.resources = spendResources(st.resources, spec.cost);
    st.meals = { ...st.meals, [recipeId]: (st.meals[recipeId] ?? 0) + spec.yields };
    const xp = gainSurvivalXp(st.skills, 'cocina', 18 + (spec.station === 'caldero' ? 8 : 0));
    st.skills = xp.state;
    return {
        ok: true,
        state: st,
        xpLine: xp.line,
        line: `Preparado: ${spec.yields > 1 ? `${spec.yields}× ` : ''}${spec.label}.${xp.line ? ` ${xp.line}` : ''}`,
    };
}

/**
 * Consume un plato guardado en la despensa para un miembro concreto.
 *
 * @param {any} state
 * @param {string} mealId
 * @param {string} memberId
 * @param {any} [member]
 */
export function eatMeal(state, mealId, memberId, member = null) {
    const st = normalizeSurvivalState(state);
    const spec = COOKING_RECIPES[/** @type {keyof typeof COOKING_RECIPES} */ (mealId)];
    if (!spec || (st.meals[mealId] ?? 0) <= 0) {
        return { ok: false, state: st, hpGain: 0, tempHpGain: 0, line: 'No queda ese plato en la despensa.' };
    }
    const nextQty = st.meals[mealId] - 1;
    st.meals = { ...st.meals };
    if (nextQty > 0) st.meals[mealId] = nextQty;
    else delete st.meals[mealId];

    const applied = applyConsumableVitals({ vitals: st.vitals[memberId], meal: spec.meal, member });
    st.vitals = { ...st.vitals, [memberId]: applied.vitals };
    return {
        ok: true,
        state: st,
        hpGain: applied.hpGain,
        tempHpGain: applied.tempHpGain,
        line: `${spec.label}: ${applied.lines.join(' · ')}.`,
    };
}

/** @param {any} state @param {string} recipeId */
export function isCraftUnlocked(state, recipeId) {
    const st = normalizeSurvivalState(state);
    const spec = CRAFT_RECIPES[/** @type {keyof typeof CRAFT_RECIPES} */ (recipeId)];
    if (!spec) return false;
    return spec.bpCost <= 0 || st.skills.unlockedBlueprints.includes(recipeId);
}

/** @param {any} state @param {string} recipeId */
export function unlockCraftBlueprint(state, recipeId) {
    const st = normalizeSurvivalState(state);
    const spec = CRAFT_RECIPES[/** @type {keyof typeof CRAFT_RECIPES} */ (recipeId)];
    if (!spec) return { ok: false, state: st, line: 'Receta desconocida.' };
    const result = unlockBlueprint(st.skills, recipeId, spec.bpCost);
    st.skills = result.state;
    return {
        ok: result.ok,
        state: st,
        line: result.ok ? `Plano desbloqueado: ${spec.label}.` : result.reason,
    };
}

/** @param {any} state @param {string} recipeId */
export function canCraftRecipe(state, recipeId) {
    const st = normalizeSurvivalState(state);
    const spec = CRAFT_RECIPES[/** @type {keyof typeof CRAFT_RECIPES} */ (recipeId)];
    if (!spec) return { ok: false, reason: 'Receta desconocida.' };
    if (!isCraftUnlocked(st, recipeId)) {
        return { ok: false, reason: `Desbloquea el plano primero (${spec.bpCost} pt).` };
    }
    if (spec.station && !st.stations.includes(spec.station)) {
        const label = CAMP_STATIONS[/** @type {keyof typeof CAMP_STATIONS} */ (spec.station)]?.label ?? spec.station;
        return { ok: false, reason: `Requiere construir: ${label}.` };
    }
    if (!hasResources(st.resources, spec.cost)) {
        return { ok: false, reason: 'Faltan materiales.' };
    }
    return { ok: true, reason: '' };
}

/** @param {any} state @param {string} recipeId */
export function craftRecipe(state, recipeId) {
    const st = normalizeSurvivalState(state);
    const check = canCraftRecipe(st, recipeId);
    if (!check.ok) return { ok: false, state: st, item: null, xpLine: '', line: check.reason };
    const spec = CRAFT_RECIPES[/** @type {keyof typeof CRAFT_RECIPES} */ (recipeId)];
    st.resources = spendResources(st.resources, spec.cost);
    const xp = gainSurvivalXp(st.skills, 'artesania', 16 + spec.tier * 10);
    st.skills = xp.state;
    return {
        ok: true,
        state: st,
        item: structuredClone(spec.item),
        xpLine: xp.line,
        line: `Fabricado: ${spec.label}.${xp.line ? ` ${xp.line}` : ''}`,
    };
}

/** @param {any} state @param {string} memberId @param {string} taskId */
export function assignCompanionTask(state, memberId, taskId) {
    const st = normalizeSurvivalState(state);
    if (!memberId || !(taskId in CAMP_TASKS)) return st;
    st.assignments = { ...st.assignments, [memberId]: taskId };
    return st;
}

/**
 * Ejecuta la producción pasiva del campamento (tareas estilo Palworld + mascota + red de trampas).
 *
 * @param {Object} input
 * @param {any} input.state
 * @param {any[]} input.party
 * @param {string} [input.biome]
 * @param {any} [input.pet]
 * @param {() => number} [input.random]
 */
export function runCampProduction({ state, party = [], pet = null, random = Math.random }) {
    const st = normalizeSurvivalState(state);
    const rng = typeof random === 'function' ? random : () => 0.5;
    /** @type {Record<string, number>} */
    const produced = {};
    /** @type {Record<string, number>} */
    const mealsMade = {};
    /** @type {string[]} */
    const lines = [];
    let watchBonus = st.stations.includes('empalizada') ? 2 : 0;

    const add = (/** @type {string} */ id, /** @type {number} */ qty) => {
        if (qty <= 0 || !(id in RESOURCES)) return;
        produced[id] = (produced[id] ?? 0) + qty;
    };

    for (const member of Array.isArray(party) ? party : []) {
        if (!member || member.dead || (Number(member.hp) || 0) <= 0) continue;
        const task = st.assignments[String(member.id)] || 'ninguna';
        if (task === 'ninguna') continue;
        const name = String(member.name || 'Compañero');
        if (task === 'talar') {
            add('madera', 2);
            add('fibra', 1 + (rng() < 0.5 ? 1 : 0));
            lines.push(`${name} trajo madera y fibra.`);
        } else if (task === 'minar') {
            add('piedra', 2);
            add('silex', 1);
            if (rng() < 0.45) add('hierro', 1);
            lines.push(`${name} picó piedra y mineral.`);
        } else if (task === 'cazar') {
            add('carne_cruda', 1 + (rng() < 0.5 ? 1 : 0));
            if (rng() < 0.65) add('piel_cruda', 1);
            if (rng() < 0.4) add('hueso', 1);
            lines.push(`${name} volvió de cazar.`);
        } else if (task === 'recolectar') {
            add('bayas', 2);
            add('hierbas', 1);
            add('agua_pura', 1);
            lines.push(`${name} recolectó bayas, hierbas y agua.`);
        } else if (task === 'cocinar') {
            if (st.stations.includes('hoguera') && (st.resources.carne_cruda ?? 0) + (produced.carne_cruda ?? 0) >= 1 && (st.resources.madera ?? 0) + (produced.madera ?? 0) >= 1) {
                produced.carne_cruda = (produced.carne_cruda ?? 0) - 1;
                produced.madera = (produced.madera ?? 0) - 1;
                mealsMade.carne_brasa = (mealsMade.carne_brasa ?? 0) + 1;
                lines.push(`${name} dejó carne a la brasa lista.`);
            }
        } else if (task === 'vigilar') {
            watchBonus += 3;
        }
    }

    if (pet) {
        add('bayas', 1);
        if (rng() < 0.5) add('carne_cruda', 1);
        watchBonus += 1;
        lines.push('Vuestra mascota ayudó en el campamento.');
    }

    if (st.stations.includes('trampas')) {
        add('carne_cruda', 1 + (rng() < 0.5 ? 1 : 0));
        add('piel_cruda', 1);
        lines.push('La red de trampas atrapó una pieza.');
    }

    st.resources = addResources(st.resources, produced);
    for (const [mId, qty] of Object.entries(mealsMade)) {
        st.meals[mId] = (st.meals[mId] ?? 0) + qty;
    }

    return { state: st, produced, mealsMade, watchBonus, lines };
}
