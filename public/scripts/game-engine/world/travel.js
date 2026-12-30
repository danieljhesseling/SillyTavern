/**
 * Viajar: el mundo es una **lista**, no un tablero.
 *
 * Un mapa de mundo en cuadricula obliga a inventarse coordenadas para sitios que solo
 * existen como nombres, y a dibujar el vacio que hay entre ellos. Una lista de sitios con
 * **rutas declaradas** dice lo unico que el juego necesita saber: a donde se puede ir
 * desde aqui y cuantos dias cuesta.
 *
 * Y la distancia cuenta de verdad, porque los dias pasan por el mismo reloj que cura, da
 * de comer y cobra la semana. Un viaje de cinco dias **se paga en comida**, y por eso
 * elegir la ruta corta o la segura es una decision y no un boton.
 *
 * Tres reglas que sostienen el resto:
 *
 * 1. **Las rutas son datos, no geometria.** `{ to: 'El Molino', days: 3 }`. Escribirlas es
 *    escribir una fila; cambiarlas no obliga a redibujar nada.
 * 2. **Un sitio sin rutas es un sitio al que se va directo.** Asi un mundo a medio
 *    escribir —o uno de antes de que esto existiera— sigue siendo jugable.
 * 3. **Cuando no se puede llegar, se dice por que.** Un boton apagado sin motivo parece
 *    roto; uno que explica que el paso esta cerrado es una meta.
 *
 * Puro: recibe la lista y el azar, y devuelve un plan. No mueve a nadie ni toca el reloj.
 *
 * Ver wiki/ALGORITMOS_GENERACION.md (#43-#66) y wiki/ROADMAP_MAESTRO.md.
 */

import { matches, pickWeighted } from '../compendio/compendio.js';
import { openInSeason, describeSeasons } from './seasons.js';

/** Lo que cuesta un viaje cuando el mundo no dice nada. */
export const DEFAULT_DAYS = 2;

/**
 * Lo que puede pasar por el camino cuando todavia no hay bateria que lo diga.
 *
 * Diez filas, y ninguna es un combate: una pelea en mitad de un viaje habria que jugarla,
 * y eso es una decision distinta de «viajar cuesta dias». Lo que hay aqui **cuesta
 * tiempo, cuesta algo o da algo**, que es lo que el reloj ya sabe cobrar.
 *
 * Cuando exista `mundo.json` (B11) esta tabla se queda de reserva: la del compendio manda.
 */
export const DEFAULT_TRAVEL_EVENTS = [
    {
        id: 'tormenta', name: 'Una tormenta', days: 1,
        note: 'Cayó agua toda la tarde y hubo que esperar bajo unas rocas. Se pierde un día.',
    },
    {
        id: 'camino-cortado', name: 'El camino cortado', days: 1,
        note: 'Un desprendimiento obliga a rodear por el monte. Un día más de lo previsto.',
    },
    {
        id: 'rueda', name: 'Una rueda partida', days: 1,
        note: 'Se parte algo del equipo y arreglarlo lleva toda una mañana y media tarde.',
    },
    {
        id: 'ermitano', name: 'Un ermitaño', days: 0,
        note: 'Un viejo que vive solo comparte agua y avisa de lo que hay más adelante.',
    },
    {
        id: 'carreta', name: 'Una carreta', days: 0,
        note: 'Una carreta que va en la misma dirección deja subir a quien quiera descansar.',
    },
    {
        id: 'humo', name: 'Humo a lo lejos', days: 0,
        note: 'Se ve humo hacia el norte. Nadie sabe de qué, y nadie quiere acercarse.',
    },
    {
        id: 'rastro', name: 'Un rastro', days: 0,
        note: 'Huellas frescas cruzan el camino y siguen hacia donde vosotros vais.',
    },
    {
        id: 'mojon', name: 'Un mojón caído', days: 0,
        note: 'Una piedra con letras gastadas, tirada en la cuneta. Alguien la tiró a propósito.',
    },
    {
        id: 'frio', name: 'Una noche mala', days: 0,
        note: 'La noche fue más fría de lo que nadie esperaba y se durmió poco.',
    },
    {
        id: 'peaje', name: 'Un peaje', days: 0,
        note: 'Dos hombres cobran por pasar el vado. Discutirlo cuesta más que pagarlo.',
    },
];

/** Ni un viaje instantaneo ni uno eterno: un dia es lo minimo que se nota. */
export const MIN_DAYS = 1;
export const MAX_DAYS = 60;

/** S1.2: tipos de ruta y sus etiquetas legibles. */
export const ROUTE_KINDS = /** @type {const} */ (['camino', 'sendero', 'rio', 'paso', 'campo_traviesa']);
export const ROUTE_KIND_LABELS = /** @type {Record<string, string>} */ ({
    camino: 'Camino',
    sendero: 'Sendero',
    rio: 'Río',
    paso: 'Paso de montaña',
    campo_traviesa: 'A campo traviesa',
});

const SLOT_ORDER = ['morning', 'afternoon', 'night'];

/**
 * Peso numérico de un tramo para elegir el camino más corto: 1 franja = 1/3 de día.
 *
 * @param {{days: number, franjas?: number}} edge
 * @returns {number}
 */
function edgeWeight(edge) {
    return edge.franjas && edge.franjas > 0 ? edge.franjas / 3 : edge.days;
}

/**
 * En qué franja se llega tras recorrer un viaje en franjas o en días.
 *
 * @param {{slot?: string, franjas?: number, days?: number}} input
 * @returns {{slot: string, arrivesAtNight: boolean, crossesDay: boolean}}
 */
export function arrivalSlot({ slot = 'morning', franjas = 0, days: d = 0 } = {}) {
    const f = Math.max(0, Math.floor(Number(franjas) || 0));
    if (f > 0) {
        const idx = Math.max(0, SLOT_ORDER.indexOf(String(slot || 'morning').toLowerCase()));
        const total = idx + f;
        const nextSlot = SLOT_ORDER[total % SLOT_ORDER.length];
        return { slot: nextSlot, arrivesAtNight: nextSlot === 'night', crossesDay: total >= SLOT_ORDER.length };
    }
    return { slot: 'morning', arrivesAtNight: false, crossesDay: Math.max(0, Math.floor(Number(d) || 0)) > 0 };
}

/**
 * Cómo se dice la duración de una ruta en franjas o en días.
 *
 * @param {{days?: number, franjas?: number}} input
 * @returns {string}
 */
export function routeTimeLabel({ days: d = 1, franjas = 0 } = {}) {
    const f = Math.max(0, Math.floor(Number(franjas) || 0));
    if (f > 0) return `${f} ${f === 1 ? 'franja' : 'franjas'}`;
    const n = Math.max(1, Math.round(Number(d) || 1));
    return `${n} ${n === 1 ? 'día' : 'días'}`;
}

/**
 * @param {any} value
 * @returns {string}
 */
function text(value) {
    return String(value ?? '').trim();
}

/**
 * @param {any} value
 * @param {number} fallback
 * @returns {number}
 */
function number(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Los dias de una ruta, con los topes puestos.
 *
 * @param {any} value
 * @returns {number}
 */
function days(value) {
    return Math.max(MIN_DAYS, Math.min(MAX_DAYS, Math.round(number(value, DEFAULT_DAYS))));
}

/**
 * Las rutas que salen de un sitio, normalizadas.
 *
 * @param {any} location
 * @param {string[]} [friendly] Nombres de facciones que te dejarian pasar.
 * @param {string} [season] La estación de hoy (idea 74). Sin ella, ninguna ruta se cierra
 *   por la estación.
 * @returns {Array<{to: string, days: number, note: string, closed: boolean, oneWay: boolean}>}
 */
/**
 * @param {any} location
 * @param {string[]} [friendly]
 * @param {string} [season]
 * @param {string[]} [done] U7 del pegamento: los hitos ya cumplidos. Un camino con
 *   `closedUntil` sigue cerrado hasta que su hito esté aquí (`cerrado_hasta` en el guion).
 */
export function routesOf(location, friendly = [], season = '', done = []) {
    // Un paso cerrado por alguien que te debe una se abre para ti. Lo cierran las
    // facciones al tomar un sitio, y la nota dice quien: sin eso, ganarse a alguien no se
    // notaria en lo unico que de verdad se nota, que es donde puedes ir.
    const friends = (Array.isArray(friendly) ? friendly : []).map(text).filter(Boolean);
    const opensForYou = (/** @type {any} */ route) => friends.length > 0
        && friends.some(name => text(route?.note).includes(name));
    // Idea 74: el lago helado solo se cruza en invierno. Lo que no dice estaciones vale siempre.
    const outOfSeason = (/** @type {any} */ route) => Boolean(text(season)) && !openInSeason(route?.seasons, season);
    // U7: lo que la historia tiene que abrir. No se dice qué hito: sería destriparlo.
    const finished = new Set((Array.isArray(done) ? done : []).map(text));
    const waiting = (/** @type {any} */ route) => Boolean(text(route?.closedUntil)) && !finished.has(text(route.closedUntil));

    return (Array.isArray(location?.routes) ? location.routes : [])
        .map((/** @type {any} */ route) => {
            const franjas = Number(route?.franjas) > 0 ? Math.max(1, Math.min(3, Math.round(Number(route.franjas)))) : 0;
            const kind = ROUTE_KINDS.includes(/** @type {any} */ (text(route?.kind).toLowerCase())) ? text(route.kind).toLowerCase() : '';
            const danger = route?.danger !== undefined && route?.danger !== null && Number.isFinite(Number(route.danger))
                ? Math.max(0, Math.min(3, Math.round(Number(route.danger))))
                : null;
            return {
                to: text(route?.to),
                days: days(route?.days),
                note: outOfSeason(route)
                    ? [text(route?.note), `Cerrado: ${describeSeasons(route?.seasons)}`].filter(Boolean).join('. ')
                    : waiting(route)
                        ? [text(route?.note), 'Cerrado por ahora: se abrirá más adelante en la historia'].filter(Boolean).join('. ')
                        : text(route?.note),
                // Un paso cerrado sigue en la lista: se ve que existe y que ahora no se puede. Uno
                // cerrado por su puerta (J10.1, `route-gates.js`) no lo abre caerle bien a quien lo
                // nombre la nota: se abre con lo que pide la puerta.
                closed: (Boolean(route?.closed) && (Boolean(route?.gated) || !opensForYou(route))) || outOfSeason(route) || waiting(route),
                // Y una ruta vale para ir y volver salvo que diga lo contrario. Sin esto el
                // campo existia en el archivo y no hacia nada, que es peor que no existir.
                oneWay: Boolean(route?.oneWay),
                // S1.2: solo si la ruta los declara (para no alterar el formato de las rutas clásicas).
                ...(franjas > 0 ? { franjas } : {}),
                ...(kind ? { kind } : {}),
                ...(danger !== null ? { danger } : {}),
            };
        })
        .filter((/** @type {any} */ route) => route.to);
}

/**
 * El grafo de rutas del mundo, en las dos direcciones.
 *
 * Una ruta vale para ir y para volver salvo que diga lo contrario: un camino que solo se
 * puede andar en un sentido es raro, y obligar a escribirlo dos veces es la mejor forma
 * de que alguien escriba solo la mitad.
 *
 * @param {any[]} locations
 * @param {string[]} [friendly] Facciones que te abren lo que cerraron.
 * @param {string} [season] La estación de hoy (idea 74).
 * @returns {Map<string, Array<{to: string, days: number, note: string, franjas?: number, kind?: string, danger?: number|null}>>}
 */
export function buildRouteMap(locations, friendly = [], season = '', done = []) {
    /** @type {Map<string, Array<{to: string, days: number, note: string, franjas?: number, kind?: string, danger?: number|null}>>} */
    const graph = new Map();

    /** @param {string} from @param {{to: string, days: number, note: string, franjas?: number, kind?: string, danger?: number|null}} edge */
    const add = (from, edge) => {
        if (!graph.has(from)) graph.set(from, []);
        const already = graph.get(from) ?? [];
        // Si hay dos rutas al mismo sitio manda la corta: alguien escribio un atajo.
        const existing = already.find(e => e.to === edge.to);
        if (!existing) already.push(edge);
        else if (edgeWeight(edge) < edgeWeight(existing)) Object.assign(existing, edge);
    };

    for (const location of (Array.isArray(locations) ? locations : [])) {
        const from = text(location?.name);
        if (!from) continue;
        if (!graph.has(from)) graph.set(from, []);

        for (const route of routesOf(location, friendly, season, done)) {
            if (route.closed) continue;
            const edge = {
                to: route.to,
                days: route.days,
                note: route.note,
                ...(route.franjas ? { franjas: route.franjas } : {}),
                ...(route.kind ? { kind: route.kind } : {}),
                ...(route.danger !== undefined ? { danger: route.danger } : {}),
            };
            add(from, edge);
            if (!route.oneWay) add(route.to, { ...edge, to: from });
        }
    }

    return graph;
}

/**
 * Como se va de un sitio a otro, y lo que cuesta.
 *
 * Devuelve **el motivo** cuando no se puede, no un false: un boton apagado sin explicacion
 * parece roto, y uno que dice que el paso esta cerrado es una meta.
 *
 * @param {Object} input
 * @param {string} input.from
 * @param {string} input.to
 * @param {any[]} input.locations La lista del mundo. Es una lista, no un tablero.
 * @param {string[]} [input.friendly] Facciones que te abren lo que cerraron.
 * @param {string} [input.season] La estación de hoy (idea 74).
 * @param {string[]} [input.done] Los hitos cumplidos (U7: `cerrado_hasta`).
 * @param {boolean} [input.directOnly] Solo por un camino directo: de un sitio a su vecino. Si
 *   hay que pasar por otro, no se puede, y se dice por dónde (`via`).
 * @returns {{ok: boolean, days: number, legs: string[], reason: string, via?: string, franjas?: number, kind?: string, danger?: number|null}}
 */
export function planTravel({ from, to, locations, friendly = [], season = '', done = [], directOnly = false }) {
    const start = text(from);
    const end = text(to);

    if (!end) return { ok: false, days: 0, legs: [], reason: 'No has dicho a dónde.' };
    if (start && start === end) {
        return { ok: false, days: 0, legs: [], reason: 'Ya estás aquí.' };
    }

    const known = new Set((Array.isArray(locations) ? locations : [])
        .map((/** @type {any} */ l) => text(l?.name)).filter(Boolean));
    if (!known.has(end)) {
        return { ok: false, days: 0, legs: [], reason: `"${end}" no está en el mapa.` };
    }

    // Un camino a un sitio que el mapa todavía no enseña (uno que la historia revela más
    // tarde) no se pisa: se pasaría por un sitio que no existe para quien juega.
    const graph = new Map([...buildRouteMap(locations, friendly, season, done)]
        .filter(([place]) => known.has(place) || place === start)
        .map(([place, edges]) => [place, edges.filter((/** @type {{to: string}} */ edge) => known.has(edge.to))]));
    const fromHere = graph.get(start) ?? [];

    // Un sitio sin rutas es un sitio al que se va directo: un mundo a medio escribir
    // —o uno de antes de que esto existiera— tiene que seguir siendo jugable. Pero uno con
    // rutas escritas y todas cerradas no: antes se colaba por aquí, y cerrar el único paso
    // de un sitio dejaba ir a cualquier parte.
    const all = Array.isArray(locations) ? locations : [];
    const written = [...all.filter((/** @type {any} */ l) => text(l?.name) === start).flatMap((/** @type {any} */ l) => routesOf(l)),
        ...all.flatMap((/** @type {any} */ l) => routesOf(l).filter(r => r.to === start && !r.oneWay))];
    if (!start || (fromHere.length === 0 && written.length === 0)) {
        return { ok: true, days: DEFAULT_DAYS, legs: [end], reason: '' };
    }

    // Se va de vecino en vecino: de la posada al pueblo y del pueblo al santuario, no de
    // la posada a la otra punta del mapa de un salto.
    const direct = fromHere.filter(edge => edge.to === end);
    if (directOnly && direct.length > 0) {
        const bestDirect = direct.reduce((best, edge) => (edgeWeight(edge) < edgeWeight(best) ? edge : best));
        return {
            ok: true,
            days: bestDirect.franjas && bestDirect.franjas > 0 ? 1 : days(bestDirect.days),
            legs: [end],
            reason: '',
            ...(bestDirect.franjas ? { franjas: bestDirect.franjas } : {}),
            ...(bestDirect.kind ? { kind: bestDirect.kind } : {}),
            ...(bestDirect.danger !== undefined && bestDirect.danger !== null ? { danger: bestDirect.danger } : {}),
        };
    }

    // Dijkstra sobre una lista de rutas: son cuatro sitios, no cuatro mil, y lo que se
    // saca de aqui no es solo el coste sino **por donde se pasa**, que es la mitad de lo
    // que hace interesante un viaje.
    /** @type {Map<string, number>} */
    const cost = new Map([[start, 0]]);
    /** @type {Map<string, string>} */
    const cameFrom = new Map();
    /** @type {Map<string, {to: string, days: number, note: string, franjas?: number, kind?: string, danger?: number|null}>} */
    const edgeUsed = new Map();
    /** @type {Set<string>} */
    const settled = new Set();

    while (settled.size < graph.size) {
        let here = '';
        let best = Infinity;
        for (const [place, spent] of cost) {
            if (!settled.has(place) && spent < best) {
                best = spent;
                here = place;
            }
        }
        if (!here) break;
        settled.add(here);
        if (here === end) break;

        for (const edge of graph.get(here) ?? []) {
            const total = best + edgeWeight(edge);
            if (total < (cost.get(edge.to) ?? Infinity)) {
                cost.set(edge.to, total);
                cameFrom.set(edge.to, here);
                edgeUsed.set(edge.to, edge);
            }
        }
    }

    if (!cost.has(end)) {
        // Si el paso directo está cerrado, se dice por qué: «solo en invierno» es una meta.
        const shut = all.filter((/** @type {any} */ l) => text(l?.name) === start)
            .flatMap((/** @type {any} */ l) => routesOf(l, friendly, season, done))
            .find(r => r.to === end && r.closed);
        return {
            ok: false,
            days: 0,
            legs: [],
            reason: shut?.note
                ? `El paso de "${start}" a "${end}" está cerrado. ${shut.note}.`.replace(/\.\.$/, '.')
                : `No hay camino abierto desde "${start}" hasta "${end}".`,
        };
    }

    /** @type {string[]} */
    const legs = [];
    /** @type {Array<{to: string, days: number, note: string, franjas?: number, kind?: string, danger?: number|null}>} */
    const hopEdges = [];
    for (let at = end; at && at !== start; at = cameFrom.get(at) ?? '') {
        legs.unshift(at);
        const hop = edgeUsed.get(at);
        if (hop) hopEdges.unshift(hop);
    }
    const allFranjas = hopEdges.length > 0 && hopEdges.every(e => (e.franjas ?? 0) > 0);
    const totalFranjas = allFranjas ? hopEdges.reduce((sum, e) => sum + (e.franjas ?? 0), 0) : 0;
    const totalDays = totalFranjas > 0 ? Math.max(1, Math.ceil(totalFranjas / 3)) : days(Math.ceil((cost.get(end) ?? 0) - 1e-9));
    const maxDanger = hopEdges.reduce((top, e) => (e.danger !== undefined && e.danger !== null && (top === null || e.danger > top) ? e.danger : top), /** @type {number|null} */ (null));
    const firstKind = hopEdges[0]?.kind ?? '';

    if (directOnly && legs.length > 1) {
        return {
            ok: false,
            days: totalDays,
            legs,
            reason: `No hay camino directo de "${start}" a "${end}": se llega por ${legs.slice(0, -1).join(' y ')}.`,
            via: legs[0],
            ...(totalFranjas > 0 && totalFranjas <= 3 ? { franjas: totalFranjas } : {}),
            ...(firstKind ? { kind: firstKind } : {}),
            ...(maxDanger !== null ? { danger: maxDanger } : {}),
        };
    }

    return {
        ok: true,
        days: totalDays,
        legs,
        reason: '',
        ...(totalFranjas > 0 && totalFranjas <= 3 ? { franjas: totalFranjas } : {}),
        ...(firstKind ? { kind: firstKind } : {}),
        ...(maxDanger !== null ? { danger: maxDanger } : {}),
    };
}

/**
 * @typedef {Object} Reach
 * @property {'near'|'shut'|'far'|'none'} reach `near`: hay camino directo; `shut`: lo hay, pero
 *   está cerrado; `far`: hay que pasar por otro sitio; `none`: no se llega.
 * @property {number} days Lo que cuesta: el camino directo, o el viaje entero si es lejos.
 * @property {string} via Por dónde se empieza, si es lejos.
 * @property {string} reason Por qué no se puede, si no se puede.
 * @property {number} [franjas]
 * @property {string} [kind]
 * @property {number|null} [danger]
 */

/**
 * Desde aquí, cómo se llega a cada sitio: los vecinos, los que tienen el paso cerrado y los
 * que quedan más lejos, con el primer sitio por el que hay que pasar.
 *
 * Es lo que enseña la pantalla de Exploración: se viaja a los vecinos; lo demás se ve, con
 * lo que cuesta y por dónde, para que sea una meta y no un botón.
 *
 * @param {Object} input
 * @param {string} input.from
 * @param {any[]} input.locations
 * @param {string[]} [input.friendly]
 * @param {string} [input.season]
 * @param {string[]} [input.done]
 * @returns {Record<string, Reach>}
 */
export function reachFrom({ from, locations, friendly = [], season = '', done = [] }) {
    const start = text(from);
    const all = Array.isArray(locations) ? locations : [];
    /** @type {Record<string, Reach>} */
    const out = {};
    for (const name of all.map((/** @type {any} */ l) => text(l?.name)).filter(Boolean)) {
        if (name === start || out[name]) continue;
        const plan = planTravel({ from: start, to: name, locations: all, friendly, season, done, directOnly: true });
        if (plan.ok) out[name] = {
            reach: 'near',
            days: plan.days,
            via: '',
            reason: '',
            franjas: plan.franjas ?? 0,
            kind: plan.kind ?? '',
            danger: plan.danger ?? null,
        };
        else if (plan.via) {
            // J10.1: si hay rodeo pero el paso directo está cerrado por su puerta, también se
            // dice por qué y qué lo abre: ese es el atajo que se gana.
            const gated = all.filter((/** @type {any} */ l) => text(l?.name) === start)
                .flatMap((/** @type {any} */ l) => routesOf(l, friendly, season, done)).find(r => r.to === name && r.closed && r.note);
            out[name] = { reach: 'far', days: plan.days, via: plan.via, reason: gated ? `${plan.reason} El paso directo está cerrado: ${gated.note.replace(/\.$/, '')}.` : plan.reason };
        } else {
            // Un paso directo cerrado es un vecino con la puerta echada; si no, no se llega.
            const shut = [...all.filter((/** @type {any} */ l) => text(l?.name) === start)
                .flatMap((/** @type {any} */ l) => routesOf(l, friendly, season, done)).filter(r => r.to === name),
            ...all.filter((/** @type {any} */ l) => text(l?.name) === name)
                .flatMap((/** @type {any} */ l) => routesOf(l, friendly, season, done)).filter(r => r.to === start && !r.oneWay)]
                .find(r => r.closed);
            out[name] = shut
                ? { reach: 'shut', days: shut.days, via: '', reason: shut.note || 'El paso está cerrado.' }
                : { reach: 'none', days: 0, via: '', reason: plan.reason };
        }
    }
    return out;
}

/**
 * Que tiempo hace cada dia del viaje.
 *
 * Cadena de Markov: **el tiempo de manana depende del de hoy**. Una tirada suelta por dia
 * da sol-tormenta-sol, que no lo cree nadie; una matriz de transiciones da rachas, que es
 * como se comporta el tiempo de verdad y ademas se puede ver venir.
 *
 * El primer dia sale de los climas que el bioma admite: en una cueva no nieva.
 *
 * @param {Object} input
 * @param {number} input.days
 * @param {any[]} [input.table]      Las filas `kind: 'clima'` del compendio.
 * @param {string[]} [input.climates] Los que admite el bioma. Vacio: todos.
 * @param {() => number} [input.random]
 * @returns {string[]} Uno por dia.
 */
export function rollWeather({ days: total, table = [], climates = [], random = Math.random }) {
    const rows = (Array.isArray(table) ? table : []).filter(row => text(row?.climate));
    if (rows.length === 0) return [];

    const byName = new Map(rows.map(row => [text(row.climate), row]));
    const allowed = climates.length > 0
        ? rows.filter(row => climates.map(text).includes(text(row.climate)))
        : rows;
    if (allowed.length === 0) return [];

    /** @type {string[]} */
    const out = [];
    let current = text(pickWeighted(allowed.map(row => ({ ...row, weight: number(row.weight, 1) })), random)?.climate);

    for (let day = 0; day < Math.max(0, Math.round(total)); day++) {
        out.push(current);

        // A donde puede ir manana. Una transicion a un clima que el bioma no admite se
        // ignora: el archivo describe el tiempo en general, y el sitio manda.
        const transitions = Object.entries(byName.get(current)?.transitions ?? {})
            .map(([to, weight]) => ({ id: to, weight: number(weight, 0) }))
            .filter(edge => byName.has(edge.id)
                && (climates.length === 0 || climates.map(text).includes(edge.id)));

        const next = pickWeighted(transitions, random);
        current = next ? text(next.id) : current;
    }

    return out;
}

/**
 * Lo que pasa por el camino.
 *
 * Un viaje que solo gasta dias es una pantalla de carga. Una tirada por dia contra una
 * tabla —y la tabla puede venir del compendio— convierte el camino en algo que se cuenta.
 *
 * Lo que devuelve son **hechos ya decididos**, con sus dias de retraso ya contados: el
 * motor decide y el narrador lo cuenta, que es la regla de toda la casa.
 *
 * @param {Object} input
 * @param {number} input.days      Los del viaje.
 * @param {any[]} [input.table]    Filas con `{id, name, note, days?, when?}`.
 * @param {() => number} [input.random]
 * @param {number} [input.chance]  Probabilidad por dia cuando la fila no diga la suya.
 * @param {string} [input.biome]   Por donde se pasa.
 * @param {string[]} [input.weather] Que tiempo hizo cada dia.
 * @returns {Array<{day: number, id: string, name: string, note: string, days: number, climate: string}>}
 */
export function travelEvents({
    days: total, table = [], random = Math.random, chance = 0.35, biome = '', weather = [],
}) {
    const rows = (Array.isArray(table) ? table : []).filter(Boolean);
    if (rows.length === 0) return [];

    /** @type {Array<{day: number, id: string, name: string, note: string, days: number, climate: string}>} */
    const out = [];
    // Lo mismo dos veces en el mismo viaje se lee como un error, no como mala suerte.
    const already = new Set();

    for (let day = 1; day <= Math.max(0, Math.round(total)); day++) {
        if (random() >= chance) continue;

        // Solo lo que pega con donde se esta y con el tiempo que hace: una tormenta no
        // cae con el cielo despejado, y eso lo dice la fila, no este codigo.
        const climate = text(weather[day - 1]);
        const fit = rows.filter(row => matches(row, { biome: text(biome), climate })
            && !already.has(text(row.id)));
        if (fit.length === 0) continue;

        const row = pickWeighted(fit.map(r => ({ ...r, weight: number(r.weight, 1) })), random);
        if (!row) continue;

        already.add(text(row.id));
        out.push({
            day,
            id: text(row.id),
            name: text(row.name),
            note: text(row.note),
            climate,
            // Dias de mas o de menos: el reloj ya sabe lo que cuesta un dia, y un atajo
            // que no pudiera restarlos seria un atajo que no existe.
            days: Math.round(number(row.days, 0)),
        });
    }

    return out;
}

/**
 * El viaje en una linea, para el boton que lo confirma.
 *
 * @param {{ok: boolean, days: number, legs: string[], reason: string}} plan
 * @returns {string}
 */
export function describeTravel(plan) {
    if (!plan?.ok) return text(plan?.reason);

    const jornadas = plan.days === 1 ? '1 día' : `${plan.days} días`;
    if (plan.legs.length <= 1) return jornadas;
    return `${jornadas}, pasando por ${plan.legs.slice(0, -1).join(', ')}`;
}
