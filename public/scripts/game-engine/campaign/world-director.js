/**
 * SK4 de wiki/ROADMAP_SKYRIM_2D.md — Director de Mundo Vivo.
 *
 * Tres subsistemas puros y 100 % deterministas (0 tokens):
 * - **SK4.1 Encuentros espontáneos (`rollWorldDirectorEvent`):** mensajeros con cartas,
 *   discusiones de taberna con pistas, represalias de matones/némesis y comentarios de hazañas.
 * - **SK4.2 Rutinas horarias y reacciones (`npcRoutineStatus`, `npcReactiveGreeting`):**
 *   dónde está cada PNJ según franja/día de descanso/fiesta (apoyado en `hours.js`) y cómo
 *   saluda según fama, recompensa, equipo legendario y gestas.
 * - **SK4.3 Economía dinámica regional (`regionalEconomyFactor`):** precios sensibles a
 *   campamentos limpiados, bandidos activos, asedio y estación.
 */

import { closedReason } from './hours.js';

/** Tipos de sucesos espontáneos del Director de Mundo Vivo. */
export const DIRECTOR_EVENT_KINDS = ['mensajero', 'discusion_taberna', 'represalia', 'comentario_hazana'];

/**
 * @typedef {Object} WorldDirectorEvent
 * @property {string} id
 * @property {'mensajero'|'discusion_taberna'|'represalia'|'comentario_hazana'} kind
 * @property {'RIVALES'|'CARTA'|'RUMOR'|'MUNDO'} tag
 * @property {string} title
 * @property {string} line
 * @property {boolean} hostile
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * @param {any} raw
 * @returns {'herreria'|'tienda'|'posada'|'templo'|'guardia'|'otro'}
 */
function normalizeRole(raw) {
    const s = text(raw).toLowerCase();
    if (/herrer|forja|armer/.test(s)) return 'herreria';
    if (/tiend|mercad|comerci|tender/.test(s)) return 'tienda';
    if (/posad|tabern|mes[oó]n/.test(s)) return 'posada';
    if (/templ|sacerd|cl[eé]rig|curand|igles/.test(s)) return 'templo';
    if (/guard|vigil|milic|centinel|soldad/.test(s)) return 'guardia';
    return 'otro';
}

/**
 * SK4.1: Evalúa si el Director de Mundo Vivo dispara un suceso espontáneo al llegar a un
 * pueblo, posada o cruce. Usa etiquetas ya registradas en `TAG_CATEGORIES` de `chronicle.js`.
 *
 * @param {Object} [input]
 * @param {string} [input.place]
 * @param {string} [input.slot] `morning`, `afternoon` o `night`.
 * @param {number} [input.day]
 * @param {number} [input.wanted] Recompensa o nivel de busca y captura en la comarca.
 * @param {any[]} [input.nemeses] Rivales o enemigos huidos activos.
 * @param {any[]} [input.deeds] Hazañas recientes (`string` u objeto con `text`).
 * @param {any[]} [input.rumors] Rumores sin oír (`string` u objeto con `text`/`id`).
 * @param {number} [input.fameScore]
 * @param {string[]} [input.seenIds] Ids ya vistos en esta sesión/partida para no repetir.
 * @param {() => number} [input.random]
 * @returns {WorldDirectorEvent|null}
 */
export function rollWorldDirectorEvent({
    place = '',
    slot = 'morning',
    day = 1,
    wanted = 0,
    nemeses = [],
    deeds = [],
    rumors = [],
    fameScore = 0,
    seenIds = [],
    random = Math.random,
} = {}) {
    const safePlace = text(place) || 'la plaza';
    const safeSlot = text(slot).toLowerCase() || 'morning';
    const safeDay = Math.max(1, Math.floor(Number(day) || 1));
    const safeWanted = Math.max(0, Number(wanted) || 0);
    const seen = new Set(Array.isArray(seenIds) ? seenIds : []);
    const activeNemeses = (Array.isArray(nemeses) ? nemeses : []).filter(Boolean);
    const activeDeeds = (Array.isArray(deeds) ? deeds : []).filter(Boolean);
    const activeRumors = (Array.isArray(rumors) ? rumors : []).filter(Boolean);

    /** @type {WorldDirectorEvent[]} */
    const candidates = [];

    if (safeWanted > 0 || activeNemeses.length > 0) {
        const nemesisName = text(activeNemeses[0]?.name || '');
        const repId = `represalia-${safePlace.toLowerCase()}-${nemesisName || 'matones'}-${safeDay}`;
        if (!seen.has(repId)) {
            const line = nemesisName
                ? `Dos matones os cortan el paso en ${safePlace}: «Esto va de parte de ${nemesisName}. No olvidamos.»`
                : `Un grupo de matones a sueldo os reconoce en ${safePlace} por el precio sobre vuestra cabeza y echa mano al acero.`;
            candidates.push({
                id: repId,
                kind: 'represalia',
                tag: 'RIVALES',
                title: 'Ajuste de cuentas',
                line,
                hostile: true,
            });
            // Mayor peso cuando hay deuda de sangre o recompensa.
            candidates.push({
                id: repId,
                kind: 'represalia',
                tag: 'RIVALES',
                title: 'Ajuste de cuentas',
                line,
                hostile: true,
            });
        }
    }

    if (safeDay >= 1 && (activeRumors.length > 0 || random() < 0.45)) {
        const firstRumor = activeRumors[0];
        const rumorText = typeof firstRumor === 'string'
            ? text(firstRumor)
            : text(firstRumor?.text || firstRumor?.title || '');
        const msgId = `mensajero-${safePlace.toLowerCase()}-${safeDay}`;
        if (!seen.has(msgId)) {
            const line = rumorText
                ? `Un mensajero sin aliento os alcanza en ${safePlace} con una carta sellada: «${rumorText}»`
                : `Un mensajero os entrega una misiva urgente sellada en cera negra en ${safePlace}: alguien sigue vuestros pasos y pide ayuda en las afueras.`;
            candidates.push({
                id: msgId,
                kind: 'mensajero',
                tag: 'CARTA',
                title: 'Un mensajero os busca',
                line,
                hostile: false,
            });
        }
    }

    if (['afternoon', 'night', 'morning'].includes(safeSlot)) {
        const discId = `discusion-${safePlace.toLowerCase()}-${safeSlot}-${safeDay}`;
        if (!seen.has(discId)) {
            const isEvening = safeSlot === 'afternoon' || safeSlot === 'night';
            const line = isEvening
                ? `Dos parroquianos discuten a gritos en la taberna de ${safePlace} sobre una ruina recién abierta y un botín sin reclamar.`
                : `Un mercader y un cazador discuten en ${safePlace} acerca de huellas extrañas en un camino cercano y un cofre abandonado.`;
            candidates.push({
                id: discId,
                kind: 'discusion_taberna',
                tag: 'RUMOR',
                title: 'Discusión en la taberna',
                line,
                hostile: false,
            });
        }
    }

    if (activeDeeds.length > 0 || (Number(fameScore) || 0) > 0) {
        const rawDeed = activeDeeds[activeDeeds.length - 1];
        const deedText = typeof rawDeed === 'string'
            ? text(rawDeed)
            : text(rawDeed?.text || rawDeed?.title || '');
        const fameId = `hazana-${safePlace.toLowerCase()}-${safeDay}`;
        if (!seen.has(fameId)) {
            const line = deedText
                ? `Al pasar por ${safePlace}, dos vecinos bajan la voz: «Son quienes ${deedText.replace(/\.$/, '')}.»`
                : `Vuestro renombre os precede en ${safePlace}: varios lugareños os señalan con respeto mientras cruzáis la plaza.`;
            candidates.push({
                id: fameId,
                kind: 'comentario_hazana',
                tag: 'MUNDO',
                title: 'Murmullos en la plaza',
                line,
                hostile: false,
            });
        }
    }

    if (candidates.length === 0) return null;

    // ~65 % de probabilidad de evento cuando hay candidatos para que el mundo respire sin saturar.
    if (random() > 0.65) return null;

    const pickIdx = Math.floor(Math.max(0, Math.min(0.9999, random())) * candidates.length);
    return candidates[pickIdx] ?? null;
}

/**
 * SK4.2: Determina dónde está físicamente un PNJ según la franja, día de descanso o fiesta.
 *
 * @param {Object} [input]
 * @param {any} [input.npc]
 * @param {string} [input.slot] `morning`, `afternoon` o `night`.
 * @param {number} [input.day]
 * @param {string} [input.festival]
 * @param {boolean} [input.innHere]
 * @returns {{where: string, open: boolean, reason: string, activity: string, note: string}}
 */
export function npcRoutineStatus({
    npc = {},
    slot = 'morning',
    day = 1,
    festival = '',
    innHere = true,
} = {}) {
    const safeSlot = text(slot).toLowerCase() || 'morning';
    const role = normalizeRole(npc?.service || npc?.role || npc?.job || '');
    const name = text(npc?.name) || 'El lugareño';

    if (role === 'tienda' || role === 'herreria') {
        const reason = closedReason({ service: role, slot: safeSlot, day, festival });
        if (reason) {
            const where = innHere ? 'posada' : 'casa';
            const activity = innHere ? 'tomando una jarra en la posada' : 'descansando en casa';
            return {
                where,
                open: false,
                reason,
                activity,
                note: `${name} cerró (${reason}) y está ${activity}.`,
            };
        }
        const activity = role === 'herreria' ? 'trabajando junto a la fragua' : 'atendiendo el mostrador';
        return {
            where: role,
            open: true,
            reason: '',
            activity,
            note: `${name} está ${activity}.`,
        };
    }

    if (role === 'guardia') {
        if (safeSlot === 'night') {
            return {
                where: 'ronda nocturna',
                open: true,
                reason: '',
                activity: 'patrullando las calles con farol',
                note: `${name} está de ronda nocturna con un farol.`,
            };
        }
        if (safeSlot === 'afternoon') {
            return {
                where: 'plaza',
                open: true,
                reason: '',
                activity: 'vigilando la plaza del mercado',
                note: `${name} vigila la plaza.`,
            };
        }
        return {
            where: 'puertas',
            open: true,
            reason: '',
            activity: 'controlando las puertas del pueblo',
            note: `${name} monta guardia en las puertas.`,
        };
    }

    if (role === 'posada') {
        return {
            where: 'posada',
            open: true,
            reason: '',
            activity: safeSlot === 'night' ? 'sirviendo cenas y jarras' : 'atendiendo la barra',
            note: `${name} atiende en la posada.`,
        };
    }

    if (role === 'templo') {
        return {
            where: 'templo',
            open: true,
            reason: '',
            activity: safeSlot === 'night' ? 'velando las lámparas del altar' : 'oficiando y atendiendo fieles',
            note: `${name} permanece en el templo.`,
        };
    }

    return {
        where: safeSlot === 'night' && innHere ? 'posada' : 'plaza',
        open: true,
        reason: '',
        activity: safeSlot === 'night' && innHere ? 'charlando en la posada' : 'paseando por la plaza',
        note: `${name} anda por ${safeSlot === 'night' && innHere ? 'la posada' : 'la plaza'}.`,
    };
}

/**
 * SK4.2: Saludo reactivo de un PNJ según crimen, equipo legendario, hazañas y reputación.
 *
 * @param {Object} [input]
 * @param {string} [input.npcName]
 * @param {number} [input.reputation]
 * @param {number} [input.wanted]
 * @param {string} [input.latestDeed]
 * @param {boolean} [input.legendaryEquipped]
 * @param {string} [input.guildRank]
 * @returns {string}
 */
export function npcReactiveGreeting({
    npcName = 'Aldeano',
    reputation = 0,
    wanted = 0,
    latestDeed = '',
    legendaryEquipped = false,
    guildRank = '',
} = {}) {
    const who = text(npcName) || 'Aldeano';
    const safeWanted = Math.max(0, Number(wanted) || 0);
    const safeRep = Number(reputation) || 0;
    const deed = text(latestDeed);
    const gRank = text(guildRank).toUpperCase();

    if (safeWanted > 0) {
        return `${who} os mira con desconfianza: «La guardia pregunta por vosotros… yo que vosotros no me descuidaba.»`;
    }
    if (legendaryEquipped) {
        return `${who} abre los ojos de par en par: «Por los dioses… ¿eso que portáis es una reliquia legendaria?»`;
    }
    if (deed) {
        return `${who} asiente con admiración: «Aquí todos hablan de cómo ${deed.replace(/\.$/, '')}.»`;
    }
    if (gRank === 'S' || gRank === 'A') {
        const metal = gRank === 'S' ? 'Oro' : 'Plata';
        return `${who} se inclina con admiración: «¡Es un honor ver chapas de ${metal} bajo este techo!»`;
    }
    if (safeRep >= 2) {
        return `${who} os saluda con respeto: «¡Que los caminos os sean benignos, amigos de esta tierra!»`;
    }
    if (safeRep <= -2) {
        return `${who} aparta la vista con frialdad: «Decid rápido qué queréis y seguid vuestro camino.»`;
    }
    if (gRank === 'B' || gRank === 'C') {
        return `${who} os saluda con respeto veterano: «Con vuestro rango ${gRank} ya os conocen en todas las posadas de la comarca.»`;
    }
    if (gRank === 'F' || gRank === 'E') {
        return `${who} os sonríe con cercanía: «¿Chapas nuevas del gremio? El tablón de anuncios siempre tiene algo para empezar.»`;
    }
    return `${who} os dirige un saludo cordial: «Buen día para viajar por esta comarca.»`;
}

/**
 * SK4.3: Calcula el modificador regional dinámico de precios según seguridad de rutas,
 * campamentos limpiados, amenazas activas en el Overworld, asedio y estación.
 *
 * @param {Object} [input]
 * @param {number} [input.clearedPoisCount]
 * @param {number} [input.hostileActorsCount]
 * @param {boolean} [input.underSiege]
 * @param {string} [input.season]
 * @returns {{factor: number, reasons: string[]}}
 */
export function regionalEconomyFactor({
    clearedPoisCount = 0,
    hostileActorsCount = 0,
    underSiege = false,
    season = '',
} = {}) {
    let factor = 1;
    /** @type {string[]} */
    const reasons = [];

    const cleared = Math.max(0, Math.floor(Number(clearedPoisCount) || 0));
    const hostiles = Math.max(0, Math.floor(Number(hostileActorsCount) || 0));

    if (cleared >= 2) {
        factor *= 0.9;
        reasons.push('Rutas seguras por campamentos limpiados (-10%)');
    } else if (cleared === 1) {
        factor *= 0.95;
        reasons.push('Caminos más despejados (-5%)');
    }

    if (hostiles >= 2) {
        factor *= 1.15;
        reasons.push('Bandidos y amenazas en los caminos (+15%)');
    }

    if (underSiege) {
        factor *= 1.2;
        reasons.push('Asedio y escasez en la comarca (+20%)');
    }

    if (text(season) === 'invierno') {
        factor *= 1.05;
        reasons.push('Invierno duro en las rutas (+5%)');
    }

    const clamped = Math.max(0.75, Math.min(1.5, Math.round(factor * 100) / 100));
    return { factor: clamped, reasons };
}
