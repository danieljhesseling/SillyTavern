/**
 * Dotes reales (Oleada 1, M2.1).
 *
 * Lee las filas de `public/compendio/dotes.json` mediante `setFeatCatalog(rows)` (o se le
 * puede pasar un catálogo explícito en pruebas). Las dotes de categoría `origen` pueden
 * concederse desde nivel 1 por trasfondo; el resto se eligen al subir de nivel.
 *
 * Puro: calcula y devuelve parches y bonos.
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * @typedef {{maxHp?: number, maxHpPerLevel?: number, speed?: number, initiative?: number, attack?: number, armorClass?: number, damageBonus?: number, spellDc?: number, critRange?: number, concentrationAdvantage?: boolean, extraReaction?: number, skill?: string, amount?: number}} FeatEffect
 * @typedef {{id: string, name: string, category: string, minLevel: number, note: string, tags: string[], effect: FeatEffect}} FeatRow
 */

/** Catálogo cargado en memoria desde `public/compendio/dotes.json`. @type {FeatRow[]} */
let loadedFeats = [];

/**
 * @param {any} row
 * @returns {FeatRow|null}
 */
export function normalizeFeat(row) {
    if (!row || typeof row !== 'object') return null;
    const id = text(row.id);
    const name = text(row.name);
    if (!id || !name) return null;
    return {
        id,
        name,
        category: text(row.category) || 'combate',
        minLevel: Math.max(1, Math.floor(Number(row.minLevel) || 1)),
        note: text(row.note),
        tags: Array.isArray(row.tags) ? row.tags.map(text) : [],
        effect: (row.effect && typeof row.effect === 'object') ? { ...row.effect } : {},
    };
}

/** @param {any[]} rows */
export function setFeatCatalog(rows) {
    loadedFeats = (Array.isArray(rows) ? rows : [])
        .map(normalizeFeat)
        .filter((/** @type {FeatRow|null} */ r) => Boolean(r));
}

/** @returns {FeatRow[]} */
export function getFeatCatalog() {
    return loadedFeats;
}

/**
 * @param {any} id
 * @param {any[]} [catalog]
 * @returns {FeatRow|null}
 */
export function featById(id, catalog = loadedFeats) {
    const key = text(id);
    if (!key) return null;
    const list = (Array.isArray(catalog) ? catalog : loadedFeats)
        .map(r => (r && r.effect ? /** @type {FeatRow} */ (r) : normalizeFeat(r)))
        .filter((/** @type {FeatRow|null} */ r) => r !== null);
    return list.find(r => r.id === key) ?? null;
}

/**
 * Dotes que posee un personaje (incluye `originFeat` si viene del trasfondo).
 * @param {any} member
 * @param {any[]} [catalog]
 * @returns {FeatRow[]}
 */
export function featsOf(member, catalog = loadedFeats) {
    const ids = new Set([
        ...(Array.isArray(member?.featIds) ? member.featIds.map(String) : []),
        ...(text(member?.originFeat) ? [text(member.originFeat)] : []),
    ]);
    if (ids.size === 0) return [];
    const list = (Array.isArray(catalog) ? catalog : loadedFeats)
        .map(r => (r && r.effect ? /** @type {FeatRow} */ (r) : normalizeFeat(r)))
        .filter((/** @type {FeatRow|null} */ r) => r !== null);
    return list.filter(f => ids.has(f.id));
}

/**
 * @param {any} member
 * @param {string} featId
 * @returns {boolean}
 */
export function hasFeat(member, featId) {
    const id = text(featId);
    if (!id) return false;
    if (text(member?.originFeat) === id) return true;
    return Array.isArray(member?.featIds) && member.featIds.map(String).includes(id);
}

/**
 * @param {any} member
 * @param {string} featId
 * @param {any[]} [catalog]
 * @returns {{ok: boolean, reason: string}}
 */
export function canTakeFeat(member, featId, catalog = loadedFeats) {
    const feat = featById(featId, catalog);
    if (!feat) return { ok: false, reason: 'Dote no encontrada.' };
    if (hasFeat(member, feat.id)) return { ok: false, reason: 'Ya tienes esta dote.' };
    const lv = Math.max(1, Math.floor(Number(member?.level) || 1));
    if (lv < feat.minLevel) return { ok: false, reason: `Requiere nivel ${feat.minLevel}.` };
    return { ok: true, reason: '' };
}

/**
 * Dotes disponibles para elegir ahora.
 * @param {any} member
 * @param {{category?: string, catalog?: any[]}} [options]
 * @returns {FeatRow[]}
 */
export function availableFeats(member, { category = '', catalog = loadedFeats } = {}) {
    const lv = Math.max(1, Math.floor(Number(member?.level) || 1));
    const list = (Array.isArray(catalog) ? catalog : loadedFeats)
        .map(r => (r && r.effect ? /** @type {FeatRow} */ (r) : normalizeFeat(r)))
        .filter((/** @type {FeatRow|null} */ r) => r !== null);
    return list.filter(f => {
        if (hasFeat(member, f.id)) return false;
        if (lv < f.minLevel) return false;
        if (category && f.category !== category) return false;
        return true;
    });
}

/**
 * Aplica una dote al personaje y devuelve su parche.
 * @param {any} member
 * @param {string} featId
 * @param {any[]} [catalog]
 * @returns {{ok: boolean, reason: string, patch: Record<string, any>|null, line: string}}
 */
export function takeFeat(member, featId, catalog = loadedFeats) {
    const check = canTakeFeat(member, featId, catalog);
    if (!check.ok) return { ok: false, reason: check.reason, patch: null, line: '' };
    const feat = /** @type {FeatRow} */ (featById(featId, catalog));
    const nextIds = [...new Set([...(Array.isArray(member?.featIds) ? member.featIds.map(String) : []), feat.id])];
    /** @type {Record<string, any>} */
    const patch = { featIds: nextIds };
    const hpGain = (Number(feat.effect.maxHp) || 0)
        + (Number(feat.effect.maxHpPerLevel) || 0) * Math.max(1, Math.floor(Number(member?.level) || 1));
    if (hpGain > 0) {
        patch.maxHp = Math.max(1, (Number(member?.maxHp) || 0) + hpGain);
        patch.hp = Math.max(0, (Number(member?.hp) || 0) + hpGain);
    }
    if (feat.effect.speed) {
        patch.speed = Math.max(0, (Number(member?.speed) || 30) + Number(feat.effect.speed));
    }
    return {
        ok: true,
        reason: '',
        patch,
        line: `${text(member?.name) || 'El héroe'} adquiere la dote ${feat.name}.`,
    };
}

/**
 * Bono total de las dotes del personaje para un atributo derivado o habilidad.
 * @param {any} member
 * @param {'initiative'|'attack'|'armorClass'|'damageBonus'|'spellDc'|'critRange'|'skill'} kind
 * @param {string} [skill]
 * @param {any[]} [catalog]
 * @returns {number}
 */
export function featBonus(member, kind, skill = '', catalog = loadedFeats) {
    const owned = featsOf(member, catalog);
    if (owned.length === 0) return 0;
    return owned.reduce((sum, f) => {
        if (kind === 'skill') return sum + (f.effect.skill === skill ? Number(f.effect.amount) || 0 : 0);
        return sum + (Number(/** @type {any} */ (f.effect)[kind]) || 0);
    }, 0);
}

/**
 * Si alguna dote otorga ventaja en tiradas de concentración.
 * @param {any} member
 * @param {any[]} [catalog]
 * @returns {boolean}
 */
export function hasConcentrationAdvantage(member, catalog = loadedFeats) {
    return featsOf(member, catalog).some(f => f.effect.concentrationAdvantage === true);
}

/**
 * Resumen en una línea por dote para la ficha.
 * @param {any} member
 * @param {any[]} [catalog]
 * @returns {string[]}
 */
export function describeFeats(member, catalog = loadedFeats) {
    return featsOf(member, catalog).map(f => `${f.name} (${f.category}): ${f.note}`);
}
