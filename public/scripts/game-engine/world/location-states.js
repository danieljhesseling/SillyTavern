/**
 * Estados mutables de localización con variantes gráficas de fondo (S3 + MG1 de
 * wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Permite que un pueblo o enclave cambie de verdad cuando una facción llena su reloj o
 * ocurre un hito: descripción, servicios añadidos o cerrados, peligro y fondo (`stateArt`).
 *
 * Puro: nunca muta la localización original ni toca el DOM.
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string[]} */
const strList = (value) => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);

/**
 * @typedef {Object} LocationStateDef
 * @property {string} id
 * @property {string} label
 * @property {string} description
 * @property {string} art Variante gráfica de fondo (ruta relativa o id de `sitios/`).
 * @property {string[]} servicesAdd
 * @property {string[]} servicesRemove
 * @property {string[]} npcsHide
 * @property {string[]} npcsShow
 * @property {number} dangerDelta
 * @property {{faction?: string, goalKind?: string}|null} when
 */

/**
 * Normaliza la lista `location.states[]`.
 *
 * @param {any} raw
 * @returns {LocationStateDef[]}
 */
export function normalizeLocationStates(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter(item => item && typeof item === 'object' && (text(item.id) || text(item.label)))
        .map((item, idx) => ({
            id: text(item.id) || `estado_${idx + 1}`,
            label: text(item.label) || text(item.id) || `Estado ${idx + 1}`,
            description: text(item.description),
            art: text(item.art),
            servicesAdd: strList(item.servicesAdd),
            servicesRemove: strList(item.servicesRemove),
            npcsHide: strList(item.npcsHide),
            npcsShow: strList(item.npcsShow),
            dangerDelta: Math.round(Number(item.dangerDelta) || 0),
            when: item.when && typeof item.when === 'object'
                ? {
                    ...(text(item.when.faction) ? { faction: text(item.when.faction) } : {}),
                    ...(text(item.when.goalKind) ? { goalKind: text(item.when.goalKind) } : {}),
                }
                : null,
        }));
}

/**
 * Lee con tolerancia el mapa guardado `{ [placeName]: { id, day, reason } }`.
 *
 * @param {any} raw
 * @returns {Record<string, {id: string, day: number, reason: string}>}
 */
export function readLocationStates(raw) {
    /** @type {Record<string, {id: string, day: number, reason: string}>} */
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [place, entry] of Object.entries(raw)) {
        const key = text(place);
        const id = text(/** @type {any} */ (entry)?.id ?? entry);
        if (!key || !id) continue;
        out[key] = {
            id,
            day: Math.max(0, Math.floor(Number(/** @type {any} */ (entry)?.day) || 0)),
            reason: text(/** @type {any} */ (entry)?.reason),
        };
    }
    return out;
}

/**
 * Fija o limpia (`stateId === ''`) el estado activo de un sitio. Inmutable.
 *
 * @param {any} stateMap
 * @param {string} placeName
 * @param {string} stateId
 * @param {number} [day]
 * @param {string} [reason]
 * @returns {Record<string, {id: string, day: number, reason: string}>}
 */
export function setLocationState(stateMap, placeName, stateId, day = 0, reason = '') {
    const out = readLocationStates(stateMap);
    const place = text(placeName);
    if (!place) return out;
    const id = text(stateId);
    if (!id) {
        delete out[place];
        return out;
    }
    out[place] = { id, day: Math.max(0, Math.floor(Number(day) || 0)), reason: text(reason) };
    return out;
}

/**
 * Devuelve la definición del estado activo para una localización, o `null`.
 *
 * @param {any} location
 * @param {any} stateMap
 * @returns {LocationStateDef|null}
 */
export function activeLocationState(location, stateMap) {
    if (!location) return null;
    const map = readLocationStates(stateMap);
    const name = text(location.name);
    const stored = map[name]
        ?? Object.entries(map).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]
        ?? null;
    if (!stored) return null;
    const defs = normalizeLocationStates(location.states);
    return defs.find(d => d.id === stored.id) ?? null;
}

/**
 * Aplica el estado activo a una copia de la localización sin mutar el original.
 *
 * @param {any} location
 * @param {any} stateMap
 * @returns {any}
 */
export function applyLocationState(location, stateMap) {
    if (!location || typeof location !== 'object') return location;
    const active = activeLocationState(location, stateMap);
    if (!active) return location;

    const baseServices = strList(location.services);
    const removed = new Set(active.servicesRemove.map(s => s.toLowerCase()));
    const services = [...baseServices.filter(s => !removed.has(s.toLowerCase()))];
    for (const add of active.servicesAdd) {
        if (!services.some(s => s.toLowerCase() === add.toLowerCase())) services.push(add);
    }

    const baseDanger = Number.isFinite(Number(location.danger)) ? Number(location.danger) : 1;
    const danger = Math.max(0, Math.min(3, baseDanger + active.dangerDelta));

    return {
        ...location,
        description: active.description || text(location.description),
        services,
        danger,
        activeState: { id: active.id, label: active.label },
        ...(active.art ? { stateArt: active.art } : {}),
    };
}

/**
 * Variante gráfica de fondo del estado activo (MG1), o vacío si no hay.
 *
 * @param {any} location
 * @param {any} stateMap
 * @returns {string}
 */
export function stateBackdropFor(location, stateMap) {
    return activeLocationState(location, stateMap)?.art ?? '';
}

/**
 * Busca si un sitio tiene un estado que deba activarse cuando una facción cumple una meta.
 *
 * @param {Object} input
 * @param {any} input.location
 * @param {string} [input.factionId]
 * @param {string} [input.goalKind]
 * @returns {LocationStateDef|null}
 */
export function matchStateForFactionOutcome({ location, factionId = '', goalKind = '' }) {
    const defs = normalizeLocationStates(location?.states);
    if (defs.length === 0) return null;
    const fac = text(factionId).toLowerCase();
    const kind = text(goalKind).toLowerCase();
    return defs.find(def => {
        if (!def.when) return false;
        const matchFac = !def.when.faction || def.when.faction.toLowerCase() === fac;
        const matchKind = !def.when.goalKind || def.when.goalKind.toLowerCase() === kind;
        return Boolean((def.when.faction || def.when.goalKind) && matchFac && matchKind);
    }) ?? null;
}
