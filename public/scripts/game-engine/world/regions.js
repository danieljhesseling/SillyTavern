/**
 * Regiones del mundo (S1.1 de wiki/ROADMAP_MUNDO_SEMIABIERTO_STRAHD.md y Fase 1 del Masterplan).
 *
 * Hasta ahora `location.region` era un texto decorativo. Aquí las regiones pasan a ser datos
 * reales con bioma, peligro (0 a 3), tramo de nivel recomendado, descripción y tabla propia de
 * encuentros (`encounters`). Si una campaña no declara `world.regions`, se deducen regiones
 * básicas a partir de los nombres de `location.region` para mantener 100 % de compatibilidad.
 *
 * Puro: sin DOM ni estado compartido.
 */

/** Etiquetas legibles para el nivel de peligro de una región (0–3). */
export const DANGER_LABELS = /** @type {const} */ (['Tranquilo', 'Vigilado', 'Peligroso', 'Mortal']);

/**
 * @typedef {Object} Region
 * @property {string} id
 * @property {string} name
 * @property {string} biome
 * @property {number} danger Entero de 0 a 3.
 * @property {[number, number]|null} levels Tramo recomendado `[min, max]` o `null`.
 * @property {string} description
 * @property {any[]} encounters Tabla de encuentros de la región (`world/encounters.js`).
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string} */
const plain = (value) => text(value).toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');

/** @param {any} value @returns {string} */
const slug = (value) => plain(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * Etiqueta legible del peligro de una región o camino.
 *
 * @param {any} danger
 * @returns {string}
 */
export function dangerLabel(danger) {
    const n = Math.max(0, Math.min(3, Math.round(Number(danger) || 0)));
    return DANGER_LABELS[n];
}

/**
 * Normaliza un rango de nivel `[min, max]`, o devuelve `null` si no viene o no es válido.
 *
 * @param {any} raw
 * @returns {[number, number]|null}
 */
function normalizeLevels(raw) {
    if (!Array.isArray(raw) || raw.length < 2) return null;
    const min = Math.floor(Number(raw[0]));
    const max = Math.floor(Number(raw[1]));
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    const a = Math.max(1, Math.min(20, min));
    const b = Math.max(a, Math.min(20, max));
    return [a, b];
}

/**
 * Normaliza una región declarada en `world.regions`.
 *
 * @param {any} raw
 * @param {number} [index]
 * @returns {Region}
 */
export function normalizeRegion(raw, index = 0) {
    const name = text(raw?.name) || text(raw?.id) || `Región ${index + 1}`;
    const id = text(raw?.id) || slug(name) || `region_${index + 1}`;
    const dangerRaw = raw?.danger;
    const danger = dangerRaw !== undefined && dangerRaw !== null && Number.isFinite(Number(dangerRaw))
        ? Math.max(0, Math.min(3, Math.round(Number(dangerRaw))))
        : 1;
    return {
        id,
        name,
        biome: text(raw?.biome),
        danger,
        levels: normalizeLevels(raw?.levels),
        description: text(raw?.description),
        encounters: Array.isArray(raw?.encounters) ? raw.encounters.filter(Boolean) : [],
    };
}

/**
 * Lee las regiones declaradas y añade regiones básicas deducidas de `location.region` para los
 * nombres que no estén aún declarados.
 *
 * @param {any} rawRegions
 * @param {any[]} [locations]
 * @returns {Region[]}
 */
export function readRegions(rawRegions, locations = []) {
    /** @type {Region[]} */
    const out = [];
    /** @type {Set<string>} */
    const seenIds = new Set();
    /** @type {Set<string>} */
    const seenNames = new Set();

    const push = (/** @type {Region} */ reg) => {
        const idKey = plain(reg.id);
        const nameKey = plain(reg.name);
        if (!idKey || seenIds.has(idKey) || seenNames.has(nameKey)) return;
        seenIds.add(idKey);
        seenNames.add(nameKey);
        out.push(reg);
    };

    if (Array.isArray(rawRegions)) {
        rawRegions.filter(Boolean).forEach((entry, index) => push(normalizeRegion(entry, index)));
    }

    for (const loc of Array.isArray(locations) ? locations : []) {
        const name = text(loc?.region);
        if (!name) continue;
        const key = plain(name);
        if (seenNames.has(key) || seenIds.has(slug(name))) continue;
        push({
            id: slug(name) || `region_${out.length + 1}`,
            name,
            biome: text(loc?.biome),
            danger: 1,
            levels: null,
            description: '',
            encounters: [],
        });
    }

    return out;
}

/**
 * Busca una región por su `id` o por su nombre (sin tildes ni mayúsculas).
 *
 * @param {any} idOrName
 * @param {Region[]} [regions]
 * @returns {Region|null}
 */
export function regionById(idOrName, regions = []) {
    const target = plain(idOrName);
    if (!target) return null;
    const targetSlug = slug(idOrName);
    return (Array.isArray(regions) ? regions : [])
        .find(r => plain(r?.id) === target || plain(r?.name) === target || (targetSlug && slug(r?.id) === targetSlug)) ?? null;
}

/**
 * Devuelve la región de una localización, o `null` si no pertenece a ninguna.
 *
 * @param {any} location
 * @param {Region[]} [regions]
 * @returns {Region|null}
 */
export function regionOf(location, regions = []) {
    return regionById(location?.region, regions);
}

/**
 * Aviso claro si el grupo entra en una región cuyo nivel mínimo supera el suyo.
 *
 * @param {number} partyLevel
 * @param {Region|null|undefined} region
 * @returns {string}
 */
export function levelWarning(partyLevel, region) {
    if (!region?.levels) return '';
    const lvl = Math.max(1, Math.floor(Number(partyLevel) || 1));
    if (lvl >= region.levels[0]) return '';
    return `En ${region.name} van grupos de nivel ${region.levels[0]}–${region.levels[1]}; vosotros sois de nivel ${lvl}.`;
}

/**
 * Descripción corta de una región para paneles y avisos.
 *
 * @param {Region|null|undefined} region
 * @returns {string}
 */
export function describeRegion(region) {
    if (!region) return '';
    const parts = [region.name];
    if (region.levels) parts.push(`nivel ${region.levels[0]}–${region.levels[1]}`);
    parts.push(dangerLabel(region.danger));
    return parts.join(' · ');
}
