/**
 * Subclases reales de las 14 clases (Oleada 1, M1.1 y M1.3).
 *
 * Las filas completas viven en `public/compendio/subclases.json`; aquí se mantiene un
 * respaldo mínimo o se carga dinámicamente vía `setSubclassCatalog(rows)` al iniciar el juego
 * o en pruebas.
 *
 * Reglas puras: no toca DOM ni guarda nada.
 */

import { classKey } from './checks.js';

/** Nivel en el que se elige subclase. */
export const SUBCLASS_LEVEL = 3;

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string} */
const plain = (value) => text(value).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Mapa de `classKey()` (inglés) → `classId` del compendio (castellano).
 * @type {Record<string, string>}
 */
const CLASS_ID_BY_KEY = {
    fighter: 'guerrero',
    barbarian: 'barbaro',
    rogue: 'picaro',
    cleric: 'clerigo',
    druid: 'druida',
    wizard: 'mago',
    bard: 'bardo',
    ranger: 'explorador',
    paladin: 'paladin',
    monk: 'monje',
    warlock: 'brujo',
    sorcerer: 'hechicero',
};

/**
 * @typedef {{maxHp?: number, speed?: number, initiative?: number, attack?: number, armorClass?: number, spellDc?: number, critRange?: number, skill?: string, amount?: number}} SubclassEffect
 * @typedef {{level: number, title: string, describe: string, effect?: SubclassEffect, ability?: string}} SubclassMilestone
 * @typedef {{id: string, name: string, classId: string, note?: string, tags?: string[], casting?: any, milestones: SubclassMilestone[]}} SubclassRow
 */

/** Catálogo en memoria, poblado desde `public/compendio/subclases.json`. @type {SubclassRow[]} */
let loadedCatalog = [];

/**
 * Normaliza una fila del compendio de subclases.
 * @param {any} row
 * @returns {SubclassRow|null}
 */
export function normalizeSubclass(row) {
    if (!row || typeof row !== 'object') return null;
    const id = text(row.id);
    const name = text(row.name);
    const classId = plain(row.classId);
    if (!id || !name || !classId) return null;
    const milestones = (Array.isArray(row.milestones) ? row.milestones : [])
        .filter((/** @type {any} */ m) => m && Number(m.level) >= 1)
        .map((/** @type {any} */ m) => ({
            level: Math.max(1, Math.floor(Number(m.level) || 3)),
            title: text(m.title),
            describe: text(m.describe),
            ...(m.effect && typeof m.effect === 'object' ? { effect: { ...m.effect } } : {}),
            ...(text(m.ability) ? { ability: text(m.ability) } : {}),
        }))
        .sort((a, b) => a.level - b.level);
    return {
        id,
        name,
        classId,
        note: text(row.note),
        tags: Array.isArray(row.tags) ? row.tags.map(text) : [],
        ...(row.casting && typeof row.casting === 'object' ? { casting: row.casting } : {}),
        milestones,
    };
}

/**
 * Reemplaza el catálogo cargado de subclases.
 * @param {any[]} rows
 */
export function setSubclassCatalog(rows) {
    loadedCatalog = (Array.isArray(rows) ? rows : [])
        .map(normalizeSubclass)
        .filter((/** @type {SubclassRow|null} */ r) => Boolean(r));
}

/** @returns {SubclassRow[]} */
export function getSubclassCatalog() {
    return loadedCatalog;
}

/**
 * Normaliza un nombre de clase al `classId` del compendio.
 * @param {any} className
 * @returns {string}
 */
export function classIdOf(className) {
    const raw = plain(className);
    if (!raw) return '';
    if (/^soldad/.test(raw)) return 'soldado';
    if (/^erudit/.test(raw)) return 'erudito';
    if (/^(guerr|barbar|picar|cleri|druid|mag|bard|explor|palad|monj|bruj|hechicer)/.test(raw)) {
        const key = classKey(raw);
        if (CLASS_ID_BY_KEY[key]) return CLASS_ID_BY_KEY[key];
    }
    return CLASS_ID_BY_KEY[classKey(raw)] ?? raw;
}

/**
 * Las subclases disponibles para una clase dada.
 * @param {any} className
 * @param {any[]} [catalog]
 * @returns {SubclassRow[]}
 */
export function subclassesForClass(className, catalog = loadedCatalog) {
    const cid = classIdOf(className);
    if (!cid) return [];
    const list = (Array.isArray(catalog) ? catalog : loadedCatalog)
        .map(r => (r && r.milestones ? /** @type {SubclassRow} */ (r) : normalizeSubclass(r)))
        .filter((/** @type {SubclassRow|null} */ r) => r !== null);
    return list.filter(r => r.classId === cid);
}

/**
 * Busca una subclase por id.
 * @param {any} id
 * @param {any[]} [catalog]
 * @returns {SubclassRow|null}
 */
export function subclassById(id, catalog = loadedCatalog) {
    const key = text(id);
    if (!key) return null;
    const list = (Array.isArray(catalog) ? catalog : loadedCatalog)
        .map(r => (r && r.milestones ? /** @type {SubclassRow} */ (r) : normalizeSubclass(r)))
        .filter((/** @type {SubclassRow|null} */ r) => r !== null);
    return list.find(r => r.id === key) ?? null;
}

/**
 * Subclase activa de un personaje, o null.
 * @param {any} member
 * @param {any[]} [catalog]
 * @returns {SubclassRow|null}
 */
export function subclassOf(member, catalog = loadedCatalog) {
    return subclassById(member?.subclass, catalog);
}

/**
 * Si le toca elegir subclase al subir hasta `toLevel` (nv. 3+ y sin subclase).
 * @param {any} member
 * @param {number} [toLevel]
 * @param {any[]} [catalog]
 * @returns {boolean}
 */
export function needsSubclassChoice(member, toLevel = Number(member?.level) || 1, catalog = loadedCatalog) {
    if (text(member?.subclass)) return false;
    if (Math.floor(Number(toLevel) || 1) < SUBCLASS_LEVEL) return false;
    return subclassesForClass(member?.class ?? member?.charClass ?? member?.className, catalog).length > 0;
}

/**
 * Hitos desbloqueados por el personaje según su nivel actual.
 * @param {any} member
 * @param {any[]} [catalog]
 * @returns {SubclassMilestone[]}
 */
export function unlockedMilestones(member, catalog = loadedCatalog) {
    const sub = subclassOf(member, catalog);
    if (!sub) return [];
    const lv = Math.max(1, Math.floor(Number(member?.level) || 1));
    return sub.milestones.filter(m => m.level <= lv);
}

/**
 * Aplica los cambios puntuales (maxHp, hp, speed, abilities) de una lista de hitos.
 * @param {any} member
 * @param {SubclassMilestone[]} milestones
 * @returns {Record<string, any>}
 */
function patchFromMilestones(member, milestones) {
    /** @type {Record<string, any>} */
    const patch = {};
    let maxHpGain = 0;
    let speedGain = 0;
    const abilities = new Set((Array.isArray(member?.abilities) ? member.abilities : []).map(String));
    let learnedAny = false;
    for (const m of milestones) {
        if (m.effect?.maxHp) maxHpGain += Number(m.effect.maxHp) || 0;
        if (m.effect?.speed) speedGain += Number(m.effect.speed) || 0;
        if (m.ability && !abilities.has(m.ability)) {
            abilities.add(m.ability);
            learnedAny = true;
        }
    }
    if (maxHpGain !== 0) {
        patch.maxHp = Math.max(1, (Number(member?.maxHp) || 0) + maxHpGain);
        patch.hp = Math.max(0, (Number(member?.hp) || 0) + maxHpGain);
    }
    if (speedGain !== 0) {
        patch.speed = Math.max(0, (Number(member?.speed) || 30) + speedGain);
    }
    if (learnedAny) patch.abilities = [...abilities];
    return patch;
}

/**
 * Asigna una subclase al personaje y aplica los hitos que ya le correspondan por su nivel.
 * @param {any} member
 * @param {string} subclassId
 * @param {any[]} [catalog]
 * @returns {{ok: boolean, reason: string, patch: Record<string, any>|null, line: string}}
 */
export function applySubclass(member, subclassId, catalog = loadedCatalog) {
    const sub = subclassById(subclassId, catalog);
    if (!sub) return { ok: false, reason: 'Subclase no encontrada.', patch: null, line: '' };
    const lv = Math.max(1, Math.floor(Number(member?.level) || 1));
    const unlocked = sub.milestones.filter(m => m.level <= lv);
    const patch = { subclass: sub.id, ...patchFromMilestones(member, unlocked) };
    return {
        ok: true,
        reason: '',
        patch,
        line: `${text(member?.name) || 'El héroe'} adopta la subclase ${sub.name}.`,
    };
}

/**
 * Hitos recién desbloqueados al subir de `from` a `to`.
 * @param {any} member
 * @param {number} from
 * @param {number} to
 * @param {any[]} [catalog]
 * @returns {Record<string, any>}
 */
export function subclassLevelPatch(member, from, to, catalog = loadedCatalog) {
    const sub = subclassOf(member, catalog);
    if (!sub) return {};
    const fresh = sub.milestones.filter(m => m.level > from && m.level <= to);
    if (fresh.length === 0) return {};
    return patchFromMilestones(member, fresh);
}

/**
 * Si la subclase otorga magia (p. ej. Caballero Arcano o Embaucador Arcano), devuelve su `casting`.
 * @param {any} member
 * @param {any[]} [catalog]
 * @returns {any|null}
 */
export function subclassCastingOf(member, catalog = loadedCatalog) {
    return subclassOf(member, catalog)?.casting ?? null;
}

/**
 * Suma de los bonos continuos de los hitos desbloqueados de la subclase.
 * @param {any} member
 * @param {'initiative'|'attack'|'armorClass'|'spellDc'|'critRange'|'skill'} kind
 * @param {string} [skill]
 * @param {any[]} [catalog]
 * @returns {number}
 */
export function subclassBonus(member, kind, skill = '', catalog = loadedCatalog) {
    const milestones = unlockedMilestones(member, catalog);
    if (milestones.length === 0) return 0;
    return milestones.reduce((sum, m) => {
        const eff = m.effect ?? {};
        if (kind === 'skill') return sum + (eff.skill === skill ? Number(eff.amount) || 0 : 0);
        return sum + (Number(/** @type {any} */ (eff)[kind]) || 0);
    }, 0);
}

/**
 * Resumen legible de la subclase y sus hitos desbloqueados.
 * @param {any} member
 * @param {any[]} [catalog]
 * @returns {string[]}
 */
export function describeSubclass(member, catalog = loadedCatalog) {
    const sub = subclassOf(member, catalog);
    if (!sub) return [];
    const lines = [`Subclase: ${sub.name}`];
    for (const m of unlockedMilestones(member, catalog)) {
        lines.push(`Nv. ${m.level} · ${m.title}: ${m.describe}`);
    }
    return lines;
}
