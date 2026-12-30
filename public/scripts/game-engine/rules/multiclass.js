/**
 * Multiclase controlada hasta 2 clases (Oleada 1, M1.4).
 *
 * Respeta requisitos mínimos de característica 5e (13), calcula el nivel de lanzador
 * combinado para espacios de conjuro (completo + 1/2 medio + 1/3 tercio) y mantiene la
 * magia de pacto del brujo aparte.
 *
 * Puro: decide, calcula y devuelve parches.
 */

import { FULL_CASTER_SLOTS, PACT_SLOTS, casterOf } from './spell-slots.js';
import { classIdOf, subclassById } from './subclasses.js';

/** Tope de clases distintas por personaje. */
export const MAX_CLASSES = 2;

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string} */
const plain = (value) => text(value).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Requisitos mínimos de característica para multiclasear en cada clase. @type {Record<string, Array<{stat: string, min: number}>>} */
export const MULTICLASS_PREREQS = {
    guerrero: [{ stat: 'strength', min: 13 }],
    barbaro: [{ stat: 'strength', min: 13 }],
    picaro: [{ stat: 'dexterity', min: 13 }],
    clerigo: [{ stat: 'wisdom', min: 13 }],
    druida: [{ stat: 'wisdom', min: 13 }],
    mago: [{ stat: 'intelligence', min: 13 }],
    bardo: [{ stat: 'charisma', min: 13 }],
    explorador: [{ stat: 'dexterity', min: 13 }, { stat: 'wisdom', min: 13 }],
    paladin: [{ stat: 'strength', min: 13 }, { stat: 'charisma', min: 13 }],
    monje: [{ stat: 'dexterity', min: 13 }, { stat: 'wisdom', min: 13 }],
    soldado: [{ stat: 'constitution', min: 13 }],
    erudito: [{ stat: 'intelligence', min: 13 }],
    brujo: [{ stat: 'charisma', min: 13 }],
    hechicero: [{ stat: 'charisma', min: 13 }],
};

/** Etiquetas bonitas para cada id de clase. @type {Record<string, string>} */
export const CLASS_DISPLAY = {
    guerrero: 'Guerrero', barbaro: 'Bárbaro', picaro: 'Pícaro', clerigo: 'Clérigo',
    druida: 'Druida', mago: 'Mago', bardo: 'Bardo', explorador: 'Explorador',
    paladin: 'Paladín', monje: 'Monje', soldado: 'Soldado', erudito: 'Erudito',
    brujo: 'Brujo', hechicero: 'Hechicero',
};

/**
 * Niveles repartidos por clase (`{ guerrero: 5, mago: 3 }`).
 * Si no tiene `multiclass`, todo su nivel pertenece a su clase principal.
 * @param {any} member
 * @returns {Record<string, number>}
 */
export function classLevelsOf(member) {
    const total = Math.max(1, Math.floor(Number(member?.level) || 1));
    const raw = member?.multiclass;
    if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
        /** @type {Record<string, number>} */
        const out = {};
        for (const [k, v] of Object.entries(raw)) {
            const cid = classIdOf(k);
            const lv = Math.max(0, Math.floor(Number(v) || 0));
            if (cid && lv > 0) out[cid] = lv;
        }
        if (Object.keys(out).length > 0) return out;
    }
    const primary = classIdOf(member?.class ?? member?.charClass ?? member?.className) || 'guerrero';
    return { [primary]: total };
}

/**
 * @param {any} member
 * @param {string} targetClassId
 * @returns {{ok: boolean, reason: string}}
 */
export function canMulticlassInto(member, targetClassId) {
    const cid = classIdOf(targetClassId);
    if (!cid || !MULTICLASS_PREREQS[cid]) return { ok: false, reason: 'Clase no válida.' };
    const levels = classLevelsOf(member);
    if (levels[cid]) return { ok: true, reason: '' };
    if (Object.keys(levels).length >= MAX_CLASSES) {
        return { ok: false, reason: `Máximo ${MAX_CLASSES} clases por personaje.` };
    }
    const reqs = MULTICLASS_PREREQS[cid];
    for (const req of reqs) {
        const val = Number(member?.[req.stat]) || 10;
        if (val < req.min) {
            return { ok: false, reason: `Requiere ${req.stat} ≥ ${req.min} (tienes ${val}).` };
        }
    }
    return { ok: true, reason: '' };
}

/**
 * Clases en las que este personaje puede añadir un nivel ahora.
 * @param {any} member
 * @returns {string[]}
 */
export function availableMulticlasses(member) {
    const levels = classLevelsOf(member);
    const primary = classIdOf(member?.class ?? member?.charClass ?? member?.className);
    return Object.keys(MULTICLASS_PREREQS).filter(cid => {
        if (cid === primary) return false;
        if (!levels[cid] && Object.keys(levels).length >= MAX_CLASSES) return false;
        return canMulticlassInto(member, cid).ok;
    });
}

/**
 * Suma 1 nivel a la clase elegida (sin cambiar `level`, que ya sube con `buildLevelUpPatch`,
 * salvo que se indique `bumpTotal: true`).
 * @param {any} member
 * @param {string} targetClassId
 * @param {{bumpTotal?: boolean}} [options]
 * @returns {{ok: boolean, reason: string, patch: {multiclass: Record<string, number>, level?: number}|null}}
 */
export function applyMulticlassLevel(member, targetClassId, { bumpTotal = false } = {}) {
    const check = canMulticlassInto(member, targetClassId);
    if (!check.ok) return { ok: false, reason: check.reason, patch: null };
    const cid = classIdOf(targetClassId);
    const levels = { ...classLevelsOf(member) };
    levels[cid] = (levels[cid] || 0) + 1;
    /** @type {{multiclass: Record<string, number>, level?: number}} */
    const patch = { multiclass: levels };
    if (bumpTotal) {
        patch.level = Object.values(levels).reduce((s, n) => s + n, 0);
    }
    return { ok: true, reason: '', patch };
}

/**
 * Nivel de lanzador combinado según reglas 5e (excluye pacto).
 * @param {any} member
 * @param {any[]} [classRows]
 * @param {any[]} [subclassCatalog]
 * @returns {number}
 */
export function combinedCasterLevel(member, classRows = [], subclassCatalog = undefined) {
    const levels = classLevelsOf(member);
    const primary = classIdOf(member?.class ?? member?.charClass ?? member?.className);
    let score = 0;
    for (const [cid, lv] of Object.entries(levels)) {
        const row = (Array.isArray(classRows) ? classRows : []).find(r => classIdOf(r?.id ?? r?.name) === cid);
        const c = row ? casterOf(row) : null;
        if (c && !c.ritualsOnly) {
            if (c.progression === 'full') score += lv;
            else if (c.progression === 'half') score += Math.floor(lv / 2);
            else if (c.progression === 'third') score += Math.floor(lv / 3);
            continue;
        }
        if (cid === primary && member?.subclass) {
            const sub = subclassById(member.subclass, subclassCatalog);
            if (sub?.casting?.progression === 'third') score += Math.floor(lv / 3);
        }
    }
    return Math.min(20, Math.max(0, score));
}

/**
 * Espacios de conjuro combinados para multiclase (más pacto si tiene brujo).
 * @param {any} member
 * @param {any[]} [classRows]
 * @param {any[]} [subclassCatalog]
 * @returns {{slots: Record<number, number>, pact: {count: number, level: number}|null, casterLevel: number}}
 */
export function multiclassSlots(member, classRows = [], subclassCatalog = undefined) {
    const casterLevel = combinedCasterLevel(member, classRows, subclassCatalog);
    /** @type {Record<number, number>} */
    const slots = {};
    if (casterLevel >= 1) {
        const row = FULL_CASTER_SLOTS[casterLevel - 1] ?? [];
        row.forEach((count, i) => { if (count > 0) slots[i + 1] = count; });
    }
    const levels = classLevelsOf(member);
    const warlockLv = levels.brujo || 0;
    const pact = warlockLv >= 1 ? (PACT_SLOTS[Math.min(20, warlockLv) - 1] ?? null) : null;
    return { slots, pact, casterLevel };
}

/**
 * Etiqueta legible de clase/subclase/multiclase para la ficha (`Guerrero 5 (Campeón) / Mago 3`).
 * @param {any} member
 * @param {any[]} [subclassCatalog]
 * @returns {string}
 */
export function formatClassLabel(member, subclassCatalog = undefined) {
    const levels = classLevelsOf(member);
    const entries = Object.entries(levels);
    const sub = subclassById(member?.subclass, subclassCatalog);
    const primary = classIdOf(member?.class ?? member?.charClass ?? member?.className);
    if (entries.length <= 1) {
        const baseName = text(member?.class) || CLASS_DISPLAY[primary] || 'Aventurero';
        return sub ? `${baseName} (${sub.name})` : baseName;
    }
    return entries.map(([cid, lv]) => {
        const label = CLASS_DISPLAY[cid] ?? cid;
        const suffix = (cid === primary && sub) ? ` (${sub.name})` : '';
        return `${label} ${lv}${suffix}`;
    }).join(' / ');
}
