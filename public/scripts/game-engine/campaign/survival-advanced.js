/**
 * Supervivencia Avanzada (Pilar M6 · `survival-advanced.js`).
 *
 * Amplía el sistema de supervivencia (Ark / Palworld) con tres capas opcionales y puras:
 * - **M6.1 · Fauna domable y monturas:** 8 criaturas de bioma con bonus de carga, viaje y tarea de campamento.
 * - **M6.2 · Puestos avanzados:** asentamientos propios con viaje rápido y refugio garantizado.
 * - **M6.3 · Enfermedades de bioma y desgaste opcional:** dolencias climáticas/biológicas curables y
 *   durabilidad opcional de equipo para el modo hardcore.
 *
 * Puro: sin DOM ni guardado directo.
 */

import { hasResources, spendResources, normalizeResources } from './survival-resources.js';

/** M6.1 · 8 criaturas domables y monturas vinculadas a biomas. */
export const TAMEABLE_CREATURES = Object.freeze({
    lobo_invernal: {
        id: 'lobo_invernal',
        label: 'Lobo invernal',
        biome: 'nieve',
        cost: { carne_cruda: 3, piel_cruda: 1 },
        carryBonus: 12,
        travelBonus: 0.15,
        campTask: 'cazar',
        taskBonus: 2,
        desc: '+12 carga · +15 % velocidad · +2 caza en campamento.',
    },
    jabali_carga: {
        id: 'jabali_carga',
        label: 'Jabalí de carga',
        biome: 'bosque',
        cost: { setas: 3, bayas: 3, fibra: 2 },
        carryBonus: 35,
        travelBonus: 0.05,
        campTask: 'talar',
        taskBonus: 2,
        desc: '+35 carga · +5 % velocidad · +2 tala en campamento.',
    },
    halcon_explorador: {
        id: 'halcon_explorador',
        label: 'Halcón explorador',
        biome: 'montana',
        cost: { carne_cruda: 2, tendon: 1 },
        carryBonus: 2,
        travelBonus: 0.2,
        campTask: 'vigilar',
        taskBonus: 3,
        desc: '+2 carga · +20 % exploración · +3 vigilancia.',
    },
    sabueso_sombrio: {
        id: 'sabueso_sombrio',
        label: 'Sabueso sombrío',
        biome: 'pantano',
        cost: { carne_cruda: 3, hierbas: 2 },
        carryBonus: 10,
        travelBonus: 0.12,
        campTask: 'vigilar',
        taskBonus: 3,
        desc: '+10 carga · +12 % velocidad · +3 vigilancia.',
    },
    oso_bosque: {
        id: 'oso_bosque',
        label: 'Oso pardo de campaña',
        biome: 'bosque',
        cost: { pescado: 4, bayas: 3, carne_cruda: 2 },
        carryBonus: 45,
        travelBonus: 0.08,
        campTask: 'cazar',
        taskBonus: 3,
        desc: '+45 carga · +8 % velocidad · +3 caza.',
    },
    caballo_guerra: {
        id: 'caballo_guerra',
        label: 'Caballo de guerra',
        biome: 'llanura',
        cost: { fibra: 5, bayas: 3, agua_pura: 2 },
        carryBonus: 30,
        travelBonus: 0.3,
        campTask: 'vigilar',
        taskBonus: 1,
        desc: '+30 carga · +30 % viaje · +1 vigilancia.',
    },
    ciervo_albo: {
        id: 'ciervo_albo',
        label: 'Ciervo albo',
        biome: 'bosque',
        cost: { hierbas: 3, bayas: 4, agua_pura: 2 },
        carryBonus: 18,
        travelBonus: 0.25,
        campTask: 'recolectar',
        taskBonus: 2,
        desc: '+18 carga · +25 % viaje · +2 recolección.',
    },
    cuervo_runico: {
        id: 'cuervo_runico',
        label: 'Cuervo rúnico',
        biome: 'ruina',
        cost: { silex: 2, hierbas: 2, pescado: 1 },
        carryBonus: 0,
        travelBonus: 0.1,
        campTask: 'recolectar',
        taskBonus: 3,
        desc: '+10 % exploración · +3 recolección de botín.',
    },
});

/** M6.2 · Coste base de fundación de un puesto avanzado. */
export const OUTPOST_COST = Object.freeze({
    madera: 12,
    piedra: 10,
    fibra: 6,
    hierro: 3,
});

/** M6.3 · Dolencias y enfermedades de bioma. */
export const BIOME_AILMENTS = Object.freeze({
    fiebre_pantano: {
        id: 'fiebre_pantano',
        label: 'Fiebre del pantano',
        biome: 'pantano',
        hpPenalty: 4,
        checkPenalty: -2,
        cureCost: { hierbas: 2, agua_pura: 1 },
        desc: '-4 PG máx. temp. y -2 a pruebas físicas hasta curarse.',
    },
    congelacion_profunda: {
        id: 'congelacion_profunda',
        label: 'Congelación profunda',
        biome: 'nieve',
        hpPenalty: 5,
        checkPenalty: -2,
        cureCost: { madera: 2, hierbas: 1 },
        desc: '-5 PG máx. temp. y -2 a pruebas de Destreza por frío extremo.',
    },
    insolacion_severa: {
        id: 'insolacion_severa',
        label: 'Insolación severa',
        biome: 'desierto',
        hpPenalty: 3,
        checkPenalty: -2,
        cureCost: { agua_pura: 2, bayas: 1 },
        desc: '-3 PG máx. temp. y -2 a pruebas de Sabiduría por calor extremo.',
    },
    toxina_esporas: {
        id: 'toxina_esporas',
        label: 'Toxina de esporas',
        biome: 'mazmorra',
        hpPenalty: 4,
        checkPenalty: -1,
        cureCost: { hierbas: 2, setas: 1 },
        desc: '-4 PG máx. temp. y -1 a salvaciones de Constitución.',
    },
});

/**
 * Normaliza un texto de bioma para emparejarlo con tablas de fauna/dolencias.
 * @param {any} raw
 * @returns {string}
 */
function normalizeBiome(raw) {
    const s = String(raw || '').toLowerCase();
    if (/pantano|cienaga|ciénaga|swamp/.test(s)) return 'pantano';
    if (/nieve|hielo|tundra|glacial|snow|invernal/.test(s)) return 'nieve';
    if (/desierto|duna|arena|desert|arido|árido/.test(s)) return 'desierto';
    if (/mazmorra|cueva|subterr|cripta|dungeon/.test(s)) return 'mazmorra';
    if (/monta[nñ]a|pico|mountain/.test(s)) return 'montana';
    if (/ruina|torre|ruin/.test(s)) return 'ruina';
    if (/llanura|pradera|camino|plain/.test(s)) return 'llanura';
    return 'bosque';
}

/**
 * M6.1 · Doma una criatura si aún no está domada y hay recursos suficientes.
 *
 * @param {any} state
 * @param {string} creatureId
 * @param {Record<string, number>} [resourcesOverride]
 * @returns {{ok: boolean, state: any, creature?: any, resources?: Record<string, number>, line: string}}
 */
export function tameCreature(state, creatureId, resourcesOverride) {
    const base = state && typeof state === 'object' ? state : {};
    const creature = TAMEABLE_CREATURES[/** @type {keyof typeof TAMEABLE_CREATURES} */ (creatureId)];
    if (!creature) {
        return { ok: false, state: base, line: `Criatura desconocida: ${creatureId}.` };
    }
    const tamed = Array.isArray(base.tamed) ? [...base.tamed] : [];
    if (tamed.some(t => (typeof t === 'string' ? t : t?.id) === creatureId)) {
        return { ok: false, state: base, creature, line: `Ya tenéis domado a: ${creature.label}.` };
    }
    const pool = normalizeResources(resourcesOverride ?? base.resources);
    if (!hasResources(pool, creature.cost)) {
        return { ok: false, state: base, creature, resources: pool, line: `Faltan recursos para domar ${creature.label}.` };
    }
    const nextResources = spendResources(pool, creature.cost);
    const nextTamed = [...tamed, { id: creature.id, label: creature.label, biome: creature.biome }];
    return {
        ok: true,
        creature,
        resources: nextResources,
        state: { ...base, resources: nextResources, tamed: nextTamed },
        line: `${creature.label} se une al grupo (${creature.desc}).`,
    };
}

/**
 * Calcula los bonus agregados de toda la fauna domada.
 *
 * @param {any} state
 * @returns {{count: number, carryBonus: number, travelBonus: number, taskBonuses: Record<string, number>, ids: string[]}}
 */
export function tamedBonuses(state) {
    const tamed = Array.isArray(state?.tamed) ? state.tamed : [];
    let carryBonus = 0;
    let travelBonus = 0;
    /** @type {Record<string, number>} */
    const taskBonuses = {};
    /** @type {string[]} */
    const ids = [];
    for (const entry of tamed) {
        const id = typeof entry === 'string' ? entry : String(entry?.id || '');
        const spec = TAMEABLE_CREATURES[/** @type {keyof typeof TAMEABLE_CREATURES} */ (id)];
        if (!spec || ids.includes(id)) continue;
        ids.push(id);
        carryBonus += spec.carryBonus;
        travelBonus += spec.travelBonus;
        taskBonuses[spec.campTask] = (taskBonuses[spec.campTask] || 0) + spec.taskBonus;
    }
    return {
        count: ids.length,
        carryBonus,
        travelBonus: Math.min(0.6, Number(travelBonus.toFixed(2))),
        taskBonuses,
        ids,
    };
}

/**
 * M6.2 · Construye un puesto avanzado en la ubicación indicada.
 *
 * @param {any} state
 * @param {{locationName: string, regionId?: string, day?: number}} input
 * @returns {{ok: boolean, state: any, outpost?: any, line: string}}
 */
export function buildOutpost(state, { locationName, regionId = '', day = 1 }) {
    const base = state && typeof state === 'object' ? state : {};
    const name = String(locationName || '').trim();
    if (!name) return { ok: false, state: base, line: 'Indica un lugar para fundar el puesto.' };
    const outposts = Array.isArray(base.outposts) ? [...base.outposts] : [];
    if (outposts.some(o => String(o?.locationName || '').toLowerCase() === name.toLowerCase())) {
        return { ok: false, state: base, line: `Ya hay un puesto avanzado en ${name}.` };
    }
    const pool = normalizeResources(base.resources);
    if (!hasResources(pool, OUTPOST_COST)) {
        return { ok: false, state: base, line: `Faltan recursos para levantar un puesto avanzado en ${name}.` };
    }
    const nextResources = spendResources(pool, OUTPOST_COST);
    const outpost = {
        locationName: name,
        regionId: String(regionId || ''),
        day: Math.max(1, Math.floor(Number(day) || 1)),
        sheltered: true,
        fastTravel: true,
    };
    return {
        ok: true,
        outpost,
        state: { ...base, resources: nextResources, outposts: [...outposts, outpost] },
        line: `Puesto avanzado fundado en ${name}: refugio seguro y viaje rápido desbloqueado.`,
    };
}

/**
 * Devuelve el puesto avanzado ubicado en `locationName`, si existe.
 *
 * @param {any} state
 * @param {string} locationName
 * @returns {any|null}
 */
export function outpostAt(state, locationName) {
    const target = String(locationName || '').trim().toLowerCase();
    if (!target) return null;
    const outposts = Array.isArray(state?.outposts) ? state.outposts : [];
    return outposts.find(o => String(o?.locationName || '').trim().toLowerCase() === target) ?? null;
}

/**
 * Lista los destinos con viaje rápido habilitado por puestos avanzados.
 *
 * @param {any} state
 * @returns {Array<{locationName: string, regionId: string, day: number}>}
 */
export function fastTravelOutposts(state) {
    const outposts = Array.isArray(state?.outposts) ? state.outposts : [];
    return outposts
        .filter(o => o && o.fastTravel !== false && String(o.locationName || '').trim())
        .map(o => ({
            locationName: String(o.locationName).trim(),
            regionId: String(o.regionId || ''),
            day: Math.max(1, Math.floor(Number(o.day) || 1)),
        }));
}

/**
 * M6.3 · Evalúa si un grupo contrae una dolencia de bioma.
 *
 * @param {{biome?: string, tempBand?: string, protectedByOutpost?: boolean, random?: () => number}} input
 * @returns {any|null}
 */
export function rollBiomeAilment({ biome = 'bosque', tempBand = 'templado', protectedByOutpost = false, random = Math.random } = {}) {
    if (protectedByOutpost) return null;
    const b = normalizeBiome(biome);
    const band = String(tempBand || '').toLowerCase();
    const r = typeof random === 'function' ? random() : Math.random();

    if ((b === 'nieve' || band === 'helado' || band === 'hipotermia') && r < 0.28) {
        return BIOME_AILMENTS.congelacion_profunda;
    }
    if ((b === 'desierto' || band === 'abrasador' || band === 'hipertermia') && r < 0.25) {
        return BIOME_AILMENTS.insolacion_severa;
    }
    if (b === 'pantano' && r < 0.22) {
        return BIOME_AILMENTS.fiebre_pantano;
    }
    if (b === 'mazmorra' && r < 0.16) {
        return BIOME_AILMENTS.toxina_esporas;
    }
    return null;
}

/**
 * Cura una dolencia de bioma de un miembro usando recursos de supervivencia.
 *
 * @param {any} state
 * @param {string|number} memberId
 * @param {string} ailmentId
 * @param {Record<string, number>} [resourcesOverride]
 * @returns {{ok: boolean, state: any, resources?: Record<string, number>, line: string}}
 */
export function cureBiomeAilment(state, memberId, ailmentId, resourcesOverride) {
    const base = state && typeof state === 'object' ? state : {};
    const ailment = BIOME_AILMENTS[/** @type {keyof typeof BIOME_AILMENTS} */ (ailmentId)];
    if (!ailment) return { ok: false, state: base, line: `Dolencia desconocida: ${ailmentId}.` };

    const pool = normalizeResources(resourcesOverride ?? base.resources);
    if (!hasResources(pool, ailment.cureCost)) {
        return { ok: false, state: base, resources: pool, line: `Faltan ingredientes para curar ${ailment.label}.` };
    }
    const id = String(memberId);
    const ailments = base.ailments && typeof base.ailments === 'object' ? { ...base.ailments } : {};
    const list = Array.isArray(ailments[id]) ? ailments[id].filter((/** @type {string} */ a) => a !== ailmentId) : [];
    if (list.length > 0) ailments[id] = list;
    else delete ailments[id];

    const nextResources = spendResources(pool, ailment.cureCost);
    return {
        ok: true,
        resources: nextResources,
        state: { ...base, resources: nextResources, ailments },
        line: `${ailment.label} curada.`,
    };
}

/**
 * Desgaste opcional de equipo (solo activo con `hardcore: true`).
 *
 * @param {any} item
 * @param {{hardcore?: boolean, amount?: number}} [options]
 * @returns {{item: any, broken: boolean, changed: boolean}}
 */
export function degradeGear(item, { hardcore = false, amount = 4 } = {}) {
    if (!item || !hardcore) {
        return { item, broken: false, changed: false };
    }
    const maxDurability = Math.max(10, Math.floor(Number(item.maxDurability) || 100));
    const current = Number.isFinite(Number(item.durability)) ? Number(item.durability) : maxDurability;
    const loss = Math.max(1, Math.floor(Number(amount) || 4));
    const next = Math.max(0, current - loss);
    return {
        item: { ...item, maxDurability, durability: next, broken: next <= 0 },
        broken: next <= 0,
        changed: next !== current,
    };
}

/**
 * Repara un objeto desgastado consumiendo recursos básicos.
 *
 * @param {any} item
 * @param {Record<string, number>} [resources]
 * @returns {{ok: boolean, item: any, resources: Record<string, number>, line: string}}
 */
export function repairGear(item, resources = {}) {
    const pool = normalizeResources(resources);
    if (!item) return { ok: false, item, resources: pool, line: 'No hay objeto para reparar.' };
    const cost = { hierro: 1, fibra: 1 };
    if (!hasResources(pool, cost)) {
        return { ok: false, item, resources: pool, line: 'Se necesita 1 hierro y 1 fibra para reparar.' };
    }
    const maxDurability = Math.max(10, Math.floor(Number(item.maxDurability) || 100));
    const nextResources = spendResources(pool, cost);
    return {
        ok: true,
        item: { ...item, maxDurability, durability: maxDurability, broken: false },
        resources: nextResources,
        line: `${item.name || 'Equipo'} reparado al 100 %.`,
    };
}
