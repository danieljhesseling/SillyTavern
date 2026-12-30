/**
 * Catálogo de Recursos, Nodos por Bioma, Herramientas y Despiece de Bestias (`survival-resources.js`).
 *
 * 20 recursos en 3 categorías (`basicos`, `minerales`, `biologicos`), nodos específicos por
 * bioma con requisitos de herramienta/nivel para vetas raras y despiece automático de monstruos.
 *
 * Puro: sin DOM ni guardado.
 */

import { skillBonus } from '../rules/survival-skills.js';

export const RESOURCES = {
    // Básicos
    madera: { id: 'madera', label: 'Madera', icon: 'fa-tree', cat: 'basicos' },
    piedra: { id: 'piedra', label: 'Piedra', icon: 'fa-cube', cat: 'basicos' },
    silex: { id: 'silex', label: 'Sílex', icon: 'fa-diamond', cat: 'basicos' },
    fibra: { id: 'fibra', label: 'Fibra vegetal', icon: 'fa-wheat-awn', cat: 'basicos' },
    carbon: { id: 'carbon', label: 'Carbón', icon: 'fa-fire', cat: 'basicos' },
    agua_pura: { id: 'agua_pura', label: 'Agua pura', icon: 'fa-droplet', cat: 'basicos' },
    // Minerales
    hierro: { id: 'hierro', label: 'Mineral de hierro', icon: 'fa-gem', cat: 'minerales' },
    plata: { id: 'plata', label: 'Mineral de plata', icon: 'fa-ring', cat: 'minerales' },
    cristal_escarcha: { id: 'cristal_escarcha', label: 'Cristal de escarcha', icon: 'fa-snowflake', cat: 'minerales' },
    resina_ignea: { id: 'resina_ignea', label: 'Resina ígnea', icon: 'fa-fire-flame-curved', cat: 'minerales' },
    // Biológicos
    carne_cruda: { id: 'carne_cruda', label: 'Carne cruda', icon: 'fa-drumstick-bite', cat: 'biologicos' },
    pescado: { id: 'pescado', label: 'Pescado fresco', icon: 'fa-fish', cat: 'biologicos' },
    bayas: { id: 'bayas', label: 'Bayas silvestres', icon: 'fa-apple-whole', cat: 'biologicos' },
    hierbas: { id: 'hierbas', label: 'Hierbas medicinales', icon: 'fa-leaf', cat: 'biologicos' },
    setas: { id: 'setas', label: 'Setas del monte', icon: 'fa-seedling', cat: 'biologicos' },
    piel_cruda: { id: 'piel_cruda', label: 'Piel cruda', icon: 'fa-scroll', cat: 'biologicos' },
    hueso: { id: 'hueso', label: 'Hueso', icon: 'fa-bone', cat: 'biologicos' },
    grasa: { id: 'grasa', label: 'Grasa animal', icon: 'fa-jar', cat: 'biologicos' },
    tendon: { id: 'tendon', label: 'Tendón', icon: 'fa-link', cat: 'biologicos' },
    miel: { id: 'miel', label: 'Miel silvestre', icon: 'fa-jar-wheat', cat: 'biologicos' },
};

/** Nodos recolectables por bioma. */
export const BIOME_NODES = {
    bosque: [
        { id: 'talar_pino', label: 'Talar árboles', icon: 'fa-tree', skill: 'recoleccion', toolKind: 'hacha', dc: 10, yields: [{ id: 'madera', min: 2, max: 4 }, { id: 'fibra', min: 1, max: 3 }], rareYield: { id: 'resina_ignea', minLevel: 2, toolTier: 1 } },
        { id: 'arbustos_bosque', label: 'Bayas, hierbas y miel', icon: 'fa-leaf', skill: 'recoleccion', toolKind: '', dc: 9, yields: [{ id: 'bayas', min: 2, max: 4 }, { id: 'hierbas', min: 1, max: 2 }, { id: 'setas', min: 0, max: 2 }], rareYield: { id: 'miel', minLevel: 2, toolTier: 0 } },
        { id: 'roca_bosque', label: 'Rocas del claro', icon: 'fa-cube', skill: 'mineria', toolKind: 'pico', dc: 11, yields: [{ id: 'piedra', min: 2, max: 3 }, { id: 'silex', min: 1, max: 2 }], rareYield: { id: 'hierro', minLevel: 2, toolTier: 1 } },
        { id: 'caza_bosque', label: 'Rastrear caza y agua', icon: 'fa-paw', skill: 'caza', toolKind: 'cuchillo', dc: 11, yields: [{ id: 'carne_cruda', min: 1, max: 3 }, { id: 'piel_cruda', min: 1, max: 2 }, { id: 'agua_pura', min: 1, max: 2 }], rareYield: { id: 'grasa', minLevel: 1, toolTier: 1 } },
    ],
    montana: [
        { id: 'veta_montana', label: 'Picar veta de roca', icon: 'fa-gem', skill: 'mineria', toolKind: 'pico', dc: 11, yields: [{ id: 'piedra', min: 2, max: 4 }, { id: 'silex', min: 1, max: 3 }, { id: 'carbon', min: 1, max: 2 }], rareYield: { id: 'hierro', minLevel: 1, toolTier: 1 } },
        { id: 'veta_plata', label: 'Veta profunda de plata', icon: 'fa-ring', skill: 'mineria', toolKind: 'pico', dc: 14, yields: [{ id: 'hierro', min: 1, max: 3 }, { id: 'carbon', min: 1, max: 2 }], rareYield: { id: 'plata', minLevel: 2, toolTier: 2 } },
        { id: 'pinos_altos', label: 'Leña de alta montaña', icon: 'fa-tree', skill: 'recoleccion', toolKind: 'hacha', dc: 11, yields: [{ id: 'madera', min: 1, max: 3 }, { id: 'fibra', min: 1, max: 2 }] },
        { id: 'caza_montana', label: 'Cazar cabra montés', icon: 'fa-paw', skill: 'caza', toolKind: 'cuchillo', dc: 12, yields: [{ id: 'carne_cruda', min: 2, max: 3 }, { id: 'piel_cruda', min: 1, max: 2 }, { id: 'hueso', min: 1, max: 2 }], rareYield: { id: 'tendon', minLevel: 1, toolTier: 1 } },
    ],
    nieve: [
        { id: 'hielo_cristal', label: 'Extraer hielo y cristal', icon: 'fa-snowflake', skill: 'mineria', toolKind: 'pico', dc: 12, yields: [{ id: 'agua_pura', min: 2, max: 3 }, { id: 'piedra', min: 1, max: 3 }], rareYield: { id: 'cristal_escarcha', minLevel: 1, toolTier: 1 } },
        { id: 'madera_helada', label: 'Abetos helados', icon: 'fa-tree', skill: 'recoleccion', toolKind: 'hacha', dc: 11, yields: [{ id: 'madera', min: 2, max: 3 }, { id: 'resina_ignea', min: 0, max: 1 }] },
        { id: 'caza_nieve', label: 'Cazar bestias de nieve', icon: 'fa-paw', skill: 'caza', toolKind: 'cuchillo', dc: 13, yields: [{ id: 'carne_cruda', min: 1, max: 3 }, { id: 'piel_cruda', min: 2, max: 3 }, { id: 'grasa', min: 1, max: 2 }], rareYield: { id: 'tendon', minLevel: 1, toolTier: 1 } },
    ],
    pantano: [
        { id: 'hierbas_pantano', label: 'Setas y hierbas raras', icon: 'fa-leaf', skill: 'recoleccion', toolKind: '', dc: 10, yields: [{ id: 'setas', min: 2, max: 4 }, { id: 'hierbas', min: 2, max: 3 }, { id: 'fibra', min: 1, max: 2 }] },
        { id: 'pesca_pantano', label: 'Pescar en la charca', icon: 'fa-fish', skill: 'caza', toolKind: '', dc: 11, yields: [{ id: 'pescado', min: 1, max: 3 }, { id: 'agua_pura', min: 1, max: 2 }] },
        { id: 'turba_pantano', label: 'Recoger turba y madera', icon: 'fa-fire', skill: 'mineria', toolKind: 'hacha', dc: 11, yields: [{ id: 'madera', min: 1, max: 3 }, { id: 'carbon', min: 1, max: 3 }] },
    ],
    costa: [
        { id: 'pesca_costa', label: 'Pescar en la orilla', icon: 'fa-fish', skill: 'caza', toolKind: '', dc: 9, yields: [{ id: 'pescado', min: 2, max: 4 }, { id: 'agua_pura', min: 1, max: 2 }] },
        { id: 'madera_deriva', label: 'Madera de deriva y fibra', icon: 'fa-wheat-awn', skill: 'recoleccion', toolKind: 'hacha', dc: 9, yields: [{ id: 'madera', min: 2, max: 3 }, { id: 'fibra', min: 2, max: 4 }] },
        { id: 'roca_acantilado', label: 'Cantera del acantilado', icon: 'fa-cube', skill: 'mineria', toolKind: 'pico', dc: 11, yields: [{ id: 'piedra', min: 2, max: 4 }, { id: 'silex', min: 1, max: 2 }], rareYield: { id: 'hierro', minLevel: 2, toolTier: 1 } },
    ],
    cueva: [
        { id: 'veta_cueva', label: 'Mineral de galería', icon: 'fa-gem', skill: 'mineria', toolKind: 'pico', dc: 11, yields: [{ id: 'piedra', min: 2, max: 4 }, { id: 'carbon', min: 2, max: 3 }, { id: 'hierro', min: 1, max: 2 }], rareYield: { id: 'plata', minLevel: 2, toolTier: 2 } },
        { id: 'setas_cueva', label: 'Setas luminosas y agua', icon: 'fa-seedling', skill: 'recoleccion', toolKind: '', dc: 10, yields: [{ id: 'setas', min: 2, max: 4 }, { id: 'agua_pura', min: 1, max: 3 }] },
        { id: 'huesos_cueva', label: 'Restos antiguos', icon: 'fa-bone', skill: 'caza', toolKind: 'cuchillo', dc: 11, yields: [{ id: 'hueso', min: 1, max: 3 }, { id: 'silex', min: 1, max: 2 }], rareYield: { id: 'cristal_escarcha', minLevel: 2, toolTier: 1 } },
    ],
    desierto: [
        { id: 'oasis_desierto', label: 'Buscar oasis y dátiles', icon: 'fa-droplet', skill: 'recoleccion', toolKind: '', dc: 13, yields: [{ id: 'agua_pura', min: 2, max: 4 }, { id: 'bayas', min: 1, max: 3 }, { id: 'fibra', min: 1, max: 2 }] },
        { id: 'dunas_roca', label: 'Cantera arenisca', icon: 'fa-cube', skill: 'mineria', toolKind: 'pico', dc: 11, yields: [{ id: 'piedra', min: 2, max: 3 }, { id: 'silex', min: 2, max: 3 }], rareYield: { id: 'resina_ignea', minLevel: 1, toolTier: 1 } },
        { id: 'caza_desierto', label: 'Cazar reptiles de duna', icon: 'fa-paw', skill: 'caza', toolKind: 'cuchillo', dc: 12, yields: [{ id: 'carne_cruda', min: 1, max: 2 }, { id: 'piel_cruda', min: 1, max: 2 }, { id: 'hueso', min: 1, max: 2 }] },
    ],
    exterior: [
        { id: 'lena_camino', label: 'Recoger leña y fibra', icon: 'fa-tree', skill: 'recoleccion', toolKind: 'hacha', dc: 10, yields: [{ id: 'madera', min: 2, max: 3 }, { id: 'fibra', min: 1, max: 3 }] },
        { id: 'piedra_camino', label: 'Recoger piedra y sílex', icon: 'fa-cube', skill: 'mineria', toolKind: 'pico', dc: 10, yields: [{ id: 'piedra', min: 2, max: 3 }, { id: 'silex', min: 1, max: 2 }], rareYield: { id: 'hierro', minLevel: 2, toolTier: 1 } },
        { id: 'bayas_camino', label: 'Bayas, hierbas y agua', icon: 'fa-apple-whole', skill: 'recoleccion', toolKind: '', dc: 9, yields: [{ id: 'bayas', min: 1, max: 3 }, { id: 'hierbas', min: 1, max: 2 }, { id: 'agua_pura', min: 1, max: 2 }] },
        { id: 'caza_camino', label: 'Cazar pieza menor', icon: 'fa-paw', skill: 'caza', toolKind: 'cuchillo', dc: 11, yields: [{ id: 'carne_cruda', min: 1, max: 2 }, { id: 'piel_cruda', min: 1, max: 2 }, { id: 'hueso', min: 0, max: 1 }] },
    ],
};

/** @param {any} value @returns {string} */
const norm = (value) => String(value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** @param {string} biome */
export function resolveBiomeKey(biome) {
    const key = norm(biome);
    if (/nieve|hielo|tundra|helad/.test(key)) return 'nieve';
    if (/monta|cumbre|alto|paso/.test(key)) return 'montana';
    if (/cueva|mazmorra|cripta|sotano|subterran/.test(key)) return 'cueva';
    if (/pantano|cienag|marisma/.test(key)) return 'pantano';
    if (/desierto|duna|arena|yermo/.test(key)) return 'desierto';
    if (/costa|playa|puerto|mar|isla|muelle/.test(key)) return 'costa';
    if (/bosque|pinar|selva|arboled/.test(key)) return 'bosque';
    return 'exterior';
}

/** @param {string} biome */
export function nodesForBiome(biome) {
    const key = resolveBiomeKey(biome);
    return BIOME_NODES[/** @type {keyof typeof BIOME_NODES} */ (key)] ?? BIOME_NODES.exterior;
}

/** @param {any} raw @returns {Record<string, number>} */
export function normalizeResources(raw) {
    /** @type {Record<string, number>} */
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [id, val] of Object.entries(raw)) {
        const count = Math.floor(Number(val) || 0);
        if (count > 0 && id in RESOURCES) out[id] = count;
    }
    return out;
}

/**
 * @param {Record<string, number>} bag
 * @param {Record<string, number>} delta
 * @returns {Record<string, number>}
 */
export function addResources(bag, delta) {
    const out = normalizeResources(bag);
    for (const [id, val] of Object.entries(delta ?? {})) {
        if (!(id in RESOURCES)) continue;
        const next = (out[id] ?? 0) + Math.floor(Number(val) || 0);
        if (next > 0) out[id] = next;
        else delete out[id];
    }
    return out;
}

/**
 * @param {Record<string, number>} bag
 * @param {Record<string, number>} cost
 * @returns {boolean}
 */
export function hasResources(bag, cost) {
    const cur = normalizeResources(bag);
    for (const [id, needed] of Object.entries(cost ?? {})) {
        if ((cur[id] ?? 0) < (Number(needed) || 0)) return false;
    }
    return true;
}

/**
 * @param {Record<string, number>} bag
 * @param {Record<string, number>} cost
 * @returns {Record<string, number>}
 */
export function spendResources(bag, cost) {
    const out = normalizeResources(bag);
    for (const [id, needed] of Object.entries(cost ?? {})) {
        const next = (out[id] ?? 0) - Math.max(0, Math.floor(Number(needed) || 0));
        if (next > 0) out[id] = next;
        else delete out[id];
    }
    return out;
}

/**
 * Devuelve el mejor Tier (0..3) de herramienta de un tipo presente en el grupo.
 *
 * @param {any[]} party
 * @param {string} toolKind `'hacha' | 'pico' | 'cuchillo' | ''`
 * @returns {number}
 */
export function toolTierFor(party, toolKind) {
    if (!toolKind) return 0;
    let best = 0;
    for (const member of Array.isArray(party) ? party : []) {
        if (member?.dead) continue;
        for (const item of Array.isArray(member?.items) ? member.items : []) {
            if (item?.toolKind === toolKind && Number(item?.toolTier) > best) {
                best = Math.max(best, Math.floor(Number(item.toolTier)));
                continue;
            }
            const name = norm(item?.name);
            if (toolKind === 'hacha' && /\bhacha\b/.test(name)) {
                best = Math.max(best, /hierro|templad|plata/.test(name) ? 2 : /piedra|silex/.test(name) ? 1 : 1);
            } else if (toolKind === 'pico' && /\bpico\b/.test(name)) {
                best = Math.max(best, /hierro|templad|plata/.test(name) ? 2 : 1);
            } else if (toolKind === 'cuchillo' && /cuchillo|daga|desuello/.test(name)) {
                best = Math.max(best, /desuello|hierro|templad/.test(name) ? 2 : 1);
            }
        }
    }
    return Math.min(3, best);
}

/**
 * Ejecuta una acción de recolección en un nodo del bioma actual.
 *
 * @param {Object} input
 * @param {string} input.nodeId
 * @param {string} input.biome
 * @param {any} input.skillState
 * @param {any[]} [input.party]
 * @param {() => number} [input.random]
 * @param {() => number} [input.rollD20]
 */
export function gatherFromNode({
    nodeId, biome = 'exterior', skillState = null, party = [], random = Math.random, rollD20 = null,
}) {
    const nodes = nodesForBiome(biome);
    const node = nodes.find(n => n.id === nodeId);
    if (!node) {
        return { ok: false, gained: /** @type {Record<string, number>} */ ({}), xp: 0, roll: 0, success: false, toolTier: 0, skillId: '', line: 'No hay nada así aquí.' };
    }
    const rng = typeof random === 'function' ? random : () => 0.5;
    const bonus = skillBonus(skillState, node.skill);
    const toolTier = toolTierFor(party, node.toolKind);
    const natural = typeof rollD20 === 'function' ? rollD20() : (1 + Math.floor(rng() * 20));
    const total = natural + bonus.rollBonus + toolTier;
    const crit = natural === 20;
    const success = crit || total >= node.dc;

    /** @type {Record<string, number>} */
    const gained = {};
    for (const y of node.yields) {
        let qty = y.min + Math.floor(rng() * (y.max - y.min + 1));
        if (success) qty += bonus.yieldBonus + (toolTier >= 2 ? 1 : 0);
        else qty = Math.max(1, Math.floor(qty * 0.6));
        if (crit) qty = Math.ceil(qty * 1.5);
        if (qty > 0) gained[y.id] = (gained[y.id] ?? 0) + qty;
    }

    if (node.rareYield && success) {
        const meetsLevel = bonus.level >= (node.rareYield.minLevel || 1);
        const meetsTool = toolTier >= (node.rareYield.toolTier || 0);
        if (meetsLevel && meetsTool && (crit || rng() < 0.65)) {
            gained[node.rareYield.id] = (gained[node.rareYield.id] ?? 0) + (crit ? 2 : 1);
        }
    }

    const summary = Object.entries(gained)
        .map(([id, n]) => `${n} ${RESOURCES[/** @type {keyof typeof RESOURCES} */ (id)]?.label ?? id}`)
        .join(', ');
    const xp = success ? (crit ? 24 : 15) : 7;
    return {
        ok: true,
        gained,
        xp,
        roll: total,
        success,
        toolTier,
        skillId: node.skill,
        line: `${node.label} (${total} vs CD ${node.dc}${toolTier > 0 ? ` · herr. T${toolTier}` : ''}): ${summary || 'poco provecho'}.`,
    };
}

/**
 * Despiece automático al derrotar bestias o monstruos en combate.
 *
 * @param {any} enemy
 * @param {() => number} [random]
 * @returns {Record<string, number>}
 */
export function harvestEnemyResources(enemy, random = Math.random) {
    const rng = typeof random === 'function' ? random : () => 0.5;
    const name = norm(enemy?.name);
    /** @type {Record<string, number>} */
    const out = {};
    if (/lobo|huargo|perro|mastin|chacal/.test(name)) {
        out.carne_cruda = 1 + (rng() < 0.5 ? 1 : 0);
        out.piel_cruda = 1;
        if (rng() < 0.65) out.hueso = 1;
    } else if (/oso|osa|jabali|ciervo|venado|alce|cabra|bestia/.test(name)) {
        out.carne_cruda = 2 + (rng() < 0.5 ? 1 : 0);
        out.piel_cruda = 1 + (rng() < 0.4 ? 1 : 0);
        out.grasa = 1;
        if (rng() < 0.55) out.tendon = 1;
    } else if (/arana|insecto|escorpion/.test(name)) {
        out.fibra = 2;
        if (rng() < 0.5) out.tendon = 1;
    } else if (/dragon|draco|guiverno|wyrm/.test(name)) {
        out.carne_cruda = 3;
        out.hueso = 2;
        out.resina_ignea = 2;
    } else if (/troll|ogro|gigante/.test(name)) {
        out.hueso = 2;
        out.grasa = 1;
        out.piel_cruda = 1;
    } else if (/bandido|guardia|soldado|maton|cazador|cultista|esqueleto/.test(name)) {
        if (/esqueleto|osario|hues/.test(name)) out.hueso = 1;
        else if (rng() < 0.35) out.agua_pura = 1;
    }
    return out;
}
