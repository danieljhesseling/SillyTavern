/**
 * Enemigo cazador que acecha por las regiones del mundo (S7 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Permite declarar un villano errante en `world.hunter` (como Strahd von Zarovich): acumula
 * presión al viajar (doble de noche o dentro de sus regiones), anuncia presagios y culmina en
 * una emboscada cuando alcanza el umbral máximo.
 *
 * Puro: sin DOM ni estado compartido.
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string[]} */
const strList = (value) => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);

/**
 * @typedef {Object} HunterSpec
 * @property {string} name
 * @property {string} title
 * @property {string} enemyName Nombre exacto en el bestiario.
 * @property {number} cadenceDays
 * @property {number} startDay
 * @property {number} maxPressure
 * @property {string[]} regions
 * @property {string[]} omens
 */

/**
 * @typedef {Object} HunterState
 * @property {number} pressure
 * @property {number} lastSeenDay
 * @property {number} sightings
 * @property {boolean} defeated
 * @property {string} lastPlace
 */

/**
 * Normaliza la definición de `world.hunter`, o devuelve `null` si no hay cazador.
 *
 * @param {any} raw
 * @returns {HunterSpec|null}
 */
export function normalizeHunter(raw) {
    if (!raw || typeof raw !== 'object' || !text(raw.name)) return null;
    return {
        name: text(raw.name),
        title: text(raw.title),
        enemyName: text(raw.enemyName) || text(raw.name),
        cadenceDays: Math.max(1, Math.floor(Number(raw.cadenceDays) || 2)),
        startDay: Math.max(1, Math.floor(Number(raw.startDay) || 1)),
        maxPressure: Math.max(2, Math.floor(Number(raw.maxPressure) || 6)),
        regions: strList(raw.regions),
        omens: strList(raw.omens),
    };
}

/**
 * Lee con tolerancia el estado guardado en `chat_metadata.hunterState`.
 *
 * @param {any} raw
 * @returns {HunterState}
 */
export function readHunterState(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        pressure: Math.max(0, Math.floor(Number(src.pressure) || 0)),
        lastSeenDay: Math.max(0, Math.floor(Number(src.lastSeenDay) || 0)),
        sightings: Math.max(0, Math.floor(Number(src.sightings) || 0)),
        defeated: Boolean(src.defeated),
        lastPlace: text(src.lastPlace),
    };
}

/**
 * Avanza la presión del cazador durante un viaje o paso del día.
 *
 * @param {Object} input
 * @param {HunterSpec|null} input.hunter
 * @param {any} input.state
 * @param {number} input.day
 * @param {string} [input.place]
 * @param {string} [input.region]
 * @param {string} [input.slot]
 * @param {() => number} [input.random]
 * @returns {{kind: 'none'|'omen'|'ambush', state: HunterState, pressure: number, line: string, enemyName: string}}
 */
export function advanceHunter({
    hunter, state, day, place = '', region = '', slot = 'morning', random = Math.random,
}) {
    const cur = readHunterState(state);
    if (!hunter || cur.defeated) {
        return { kind: 'none', state: cur, pressure: cur.pressure, line: '', enemyName: '' };
    }
    const today = Math.max(1, Math.floor(Number(day) || 1));
    if (today < hunter.startDay) {
        return { kind: 'none', state: cur, pressure: cur.pressure, line: '', enemyName: '' };
    }

    const inRegion = hunter.regions.length === 0
        || hunter.regions.some(r => r.toLowerCase() === text(region).toLowerCase());
    const night = /noche|night/i.test(text(slot));
    const gain = (inRegion ? 1 : 0) + (night && inRegion ? 1 : 0);
    if (gain === 0) {
        return { kind: 'none', state: cur, pressure: cur.pressure, line: '', enemyName: '' };
    }

    const pressure = cur.pressure + gain;
    const rng = typeof random === 'function' ? random : () => 0.5;
    const omens = hunter.omens.length > 0
        ? hunter.omens
        : [`Una presencia fría os vigila desde lejos: ${hunter.name} sabe por dónde vais.`];

    if (pressure >= hunter.maxPressure) {
        const next = {
            pressure: Math.max(0, Math.floor(hunter.maxPressure / 3)),
            lastSeenDay: today,
            sightings: cur.sightings + 1,
            defeated: false,
            lastPlace: text(place),
        };
        return {
            kind: 'ambush',
            state: next,
            pressure: next.pressure,
            line: `¡${hunter.name}${hunter.title ? `, ${hunter.title},` : ''} os corta el paso en ${place || 'el camino'}!`,
            enemyName: hunter.enemyName,
        };
    }

    const omenAt = Math.ceil(hunter.maxPressure / 2);
    if (cur.pressure < omenAt && pressure >= omenAt) {
        const omen = omens[Math.floor(rng() * omens.length) % omens.length];
        const next = {
            pressure,
            lastSeenDay: today,
            sightings: cur.sightings + 1,
            defeated: false,
            lastPlace: text(place),
        };
        return { kind: 'omen', state: next, pressure, line: omen, enemyName: '' };
    }

    return {
        kind: 'none',
        state: { ...cur, pressure, lastPlace: text(place) || cur.lastPlace },
        pressure,
        line: '',
        enemyName: '',
    };
}

/**
 * Marca al cazador como derrotado para que deje de acechar.
 *
 * @param {any} state
 * @param {number} day
 * @returns {HunterState}
 */
export function markHunterDefeated(state, day) {
    const cur = readHunterState(state);
    return { ...cur, pressure: 0, lastSeenDay: Math.max(1, Math.floor(Number(day) || 1)), defeated: true };
}
