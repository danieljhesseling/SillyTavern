/**
 * Agencia libre con cualquier PNJ sin IA (G1.1 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Convierte cualquier encuentro con un habitante del mundo (escrito o generado) en un
 * menú real de verbos de rol —pedir trabajo, sobornar, carterismo, jugar a los dados—
 * con costes, CD, consecuencias y huellas deterministas (actitud, buscado, secreto).
 *
 * Puro: calcula opciones, CD y resultados. Quien llama cobra, tira el dado y guarda.
 */

import { stealDC, readWanted } from './crime.js';

/** Catálogo de verbos libres disponibles en una conversación. */
export const AGENCY_VERBS = {
    pedir_trabajo: { label: 'Pedir encargo', icon: 'fa-scroll' },
    sobornar: { label: 'Sobornar', icon: 'fa-coins' },
    robar: { label: 'Carterismo', icon: 'fa-hand-sparkles' },
    retar_dados: { label: 'Jugar a los dados', icon: 'fa-dice' },
};

/** Oficios con más escrúpulos o autoridad: sobornar cuesta más y puede ofender. */
const HONORABLE_TRADE = /guardia|alguacil|capitan|capitana|cura|padre|hermana|monje|sacerdote|cl[eé]rigo|palad[ií]n|juez|burgomaestre|lord|dama/i;

/** Baratijas posibles al acertar carterismo. */
const POCKET_TRINKETS = [
    'una llave de latón sin marca',
    'un dado cargado de hueso',
    'un anillo de cobre empañado',
    'una nota doblada con un número',
    'un dedal de plata',
    'una moneda extranjera gastada',
];

/** Plantillas de micro-encargo según el oficio del PNJ. */
const CONTRACT_TEMPLATES = [
    { match: /posader|taberner|cociner/i, kind: 'recover', rank: 'D', title: 'Recuperar la barrica robada en {place}', reward: 28 },
    { match: /herrer|forjador|armer/i, kind: 'cull', rank: 'D', title: 'Despejar el sendero de hierro en {place}', reward: 32 },
    { match: /mercad|comerci|tender/i, kind: 'escort', rank: 'C', title: 'Asegurar el paso de la carga por {place}', reward: 55 },
    { match: /cazad|guardabosq|pastor|le[ñn]ad/i, kind: 'hunt', rank: 'C', title: 'Abatir la presa que ronda {place}', reward: 50 },
    { match: /cura|monje|sanador|herbolar|botic/i, kind: 'recover', rank: 'D', title: 'Recoger hierbas y reliquias en {place}', reward: 30 },
    { match: /guardia|alguacil|soldad|capitan/i, kind: 'cull', rank: 'C', title: 'Limpiar a los intrusos de {place}', reward: 60 },
];

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {number} */
const whole = (value) => Math.max(0, Math.floor(Number(value) || 0));

/** @param {string} value @returns {string} */
const slug = (value) => text(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * Si el oficio o nombre del PNJ corresponde a una autoridad u oficio religioso.
 *
 * @param {any} npc
 * @returns {boolean}
 */
function isHonorable(npc) {
    return HONORABLE_TRADE.test(`${text(npc?.trade)} ${text(npc?.name)}`);
}

/**
 * Calcula cuánto cuesta sobornar a este PNJ y si el grupo se lo puede permitir.
 *
 * @param {Object} input
 * @param {any} input.npc
 * @param {number} [input.attitude] De −3 a 3.
 * @param {number} [input.purse] Oro disponible del grupo.
 * @returns {{cost: number, ok: boolean, reason: string, risky: boolean}}
 */
export function bribeOffer({ npc, attitude = 0, purse = 0 }) {
    const mood = Math.max(-3, Math.min(3, Math.round(Number(attitude) || 0)));
    const honorable = isHonorable(npc);
    const base = honorable ? 35 : 15;
    const moodExtra = mood < 0 ? Math.abs(mood) * 10 : mood > 0 ? -Math.min(5, mood * 2) : 0;
    const cost = Math.max(10, base + moodExtra);
    const have = whole(purse);
    if (have < cost) {
        return { cost, ok: false, reason: `No llega el oro: harían falta ${cost}.`, risky: honorable };
    }
    return { cost, ok: true, reason: '', risky: honorable };
}

/**
 * Resuelve un intento de soborno. Determinista con `random`.
 *
 * @param {Object} input
 * @param {any} input.npc
 * @param {number} input.amount Oro entregado.
 * @param {number} [input.attitude]
 * @param {() => number} [input.random]
 * @returns {{ok: boolean, accepted: boolean, attitudeDelta: number, revealsKnows: boolean, unlocksSecret: boolean, offended: boolean, line: string}}
 */
export function resolveBribe({ npc, amount, attitude = 0, random = Math.random }) {
    const name = text(npc?.name) || 'Esa persona';
    const expected = bribeOffer({ npc, attitude, purse: Infinity }).cost;
    const paid = whole(amount);
    const honorable = isHonorable(npc);
    const roll = typeof random === 'function' ? random() : 0.5;

    if (paid < expected) {
        return {
            ok: false,
            accepted: false,
            attitudeDelta: -1,
            revealsKnows: false,
            unlocksSecret: false,
            offended: true,
            line: `${name} aparta las monedas con desprecio: «¿Por tan poco me tomas?»`,
        };
    }

    if (honorable && roll < 0.45) {
        return {
            ok: false,
            accepted: false,
            attitudeDelta: -1,
            revealsKnows: false,
            unlocksSecret: false,
            offended: true,
            line: `${name} rechaza el soborno en seco y os mira peor.`,
        };
    }

    const hasKnows = Boolean(text(npc?.knows));
    const hasSecret = Boolean(text(npc?.secret));
    const generous = paid >= Math.round(expected * 1.5);
    const unlocksSecret = hasSecret && (generous || roll >= 0.65);

    return {
        ok: true,
        accepted: true,
        attitudeDelta: 1,
        revealsKnows: hasKnows,
        unlocksSecret,
        offended: false,
        line: unlocksSecret
            ? `${name} se guarda el oro y baja la voz: además de contar lo que sabe, se le escapa un secreto.`
            : hasKnows
                ? `${name} acepta el oro sin hacer preguntas y os cuenta lo que sabe.`
                : `${name} se guarda el oro con una media sonrisa y se muestra más dispuesto a ayudar.`,
    };
}

/**
 * CD para intentar carterismo sobre un PNJ según la vigilancia del sitio y su actitud.
 *
 * @param {Object} input
 * @param {any} input.npc
 * @param {string} [input.locationType]
 * @param {number} [input.attitude]
 * @returns {number}
 */
export function pickpocketDC({ npc, locationType = 'village', attitude = 0 }) {
    const base = stealDC(locationType);
    const mood = Math.max(-3, Math.min(3, Math.round(Number(attitude) || 0)));
    const guardBonus = isHonorable(npc) ? 2 : 0;
    const moodBonus = mood < 0 ? 1 : mood >= 2 ? -1 : 0;
    return Math.max(10, Math.min(20, base + guardBonus + moodBonus));
}

/**
 * Resultado de un intento de carterismo. Si falla, reutiliza la lógica de `wanted` de `crime.js`.
 *
 * @param {Object} input
 * @param {boolean} input.success
 * @param {any} input.npc
 * @param {string} input.place
 * @param {any} input.wanted
 * @param {() => number} [input.random]
 * @returns {{ok: boolean, gold: number, trinket: string, fine: number, wanted: Record<string, number>, attitudeDelta: number, line: string}}
 */
export function pickpocketOutcome({ success, npc, place, wanted, random = Math.random }) {
    const name = text(npc?.name) || 'esa persona';
    const where = text(place) || 'aquí';
    const list = readWanted(wanted);
    const roll = typeof random === 'function' ? random() : 0.5;

    if (success) {
        const gold = 4 + Math.floor(roll * 14);
        const trinket = roll > 0.65 ? POCKET_TRINKETS[Math.floor(roll * POCKET_TRINKETS.length) % POCKET_TRINKETS.length] : '';
        return {
            ok: true,
            gold,
            trinket,
            fine: 0,
            wanted: list,
            attitudeDelta: 0,
            line: trinket
                ? `Manos rápidas: sacáis ${gold} de oro y ${trinket} sin que ${name} se entere.`
                : `Manos rápidas: sacáis ${gold} de oro de la bolsa de ${name} sin que se entere.`,
        };
    }

    const nextWanted = { ...list, [where]: (list[where] ?? 0) + 1 };
    const fine = 15 + (nextWanted[where] - 1) * 5;
    return {
        ok: false,
        gold: 0,
        trinket: '',
        fine,
        wanted: nextWanted,
        attitudeDelta: -2,
        line: `${name} os agarra la muñeca: ¡os han pillado! Multa de ${fine} de oro y os apuntan en ${where} (buscados: ${nextWanted[where]}).`,
    };
}

/**
 * Genera un micro-encargo determinista adaptado al oficio y sitio del PNJ.
 *
 * @param {Object} input
 * @param {any} input.npc
 * @param {string} input.place
 * @param {string[]} [input.places] Otros sitios del mapa.
 * @param {string[]} [input.bestiary] Nombres reales de bichos, si los hay.
 * @param {number} [input.day]
 * @param {number} [input.level]
 * @param {() => number} [input.random]
 * @returns {any} Contrato compatible con `contracts.js`.
 */
export function microContractFromNpc({ npc, place, places = [], bestiary = [], day = 1, level = 1, random = Math.random }) {
    const rng = typeof random === 'function' ? random : () => 0.5;
    const patron = text(npc?.name) || 'un vecino';
    const trade = text(npc?.trade);
    const today = Math.max(1, whole(day) || 1);
    const partyLevel = Math.max(1, whole(level) || 1);

    const others = (Array.isArray(places) ? places : [])
        .map(text)
        .filter(p => p && p.toLowerCase() !== text(place).toLowerCase());
    const targetPlace = others.length > 0
        ? others[Math.floor(rng() * others.length) % others.length]
        : (text(place) || 'las afueras');

    const tpl = CONTRACT_TEMPLATES.find(t => t.match.test(trade))
        ?? { kind: 'recover', rank: partyLevel >= 4 ? 'C' : 'D', title: 'Resolver un asunto para ' + patron + ' en {place}', reward: 35 };

    let kind = tpl.kind;
    if (kind === 'hunt' && (!Array.isArray(bestiary) || bestiary.length === 0)) kind = 'cull';

    const rank = partyLevel >= 6 ? 'B' : partyLevel >= 3 && tpl.rank === 'D' ? 'C' : tpl.rank;
    const scale = rank === 'B' ? 2.4 : rank === 'C' ? 1.5 : 1;
    const reward = Math.max(15, Math.round((tpl.reward + Math.floor(rng() * 15)) * scale));
    const difficulty = rank === 'B' ? 3 : rank === 'C' ? 1 : 0.25;
    const beast = kind === 'hunt' && bestiary.length > 0
        ? text(bestiary[Math.floor(rng() * bestiary.length) % bestiary.length])
        : '';

    const title = beast
        ? `Cazar ${beast} cerca de ${targetPlace}`
        : tpl.title.replace('{place}', targetPlace);

    return {
        id: `npc_${slug(patron) || 'vecino'}_${today}_${Math.floor(rng() * 10000)}`,
        rank,
        kind,
        title,
        locationName: targetPlace,
        reward,
        days: today + 7 + Math.floor(rng() * 6),
        difficulty,
        patron,
        source: 'npc',
    };
}

/**
 * Devuelve las acciones libres que deben aparecer en `openTalk()` para este PNJ.
 *
 * @param {Object} input
 * @param {any} input.npc
 * @param {string} [input.locationType]
 * @param {string[]} [input.services]
 * @param {number} [input.attitude]
 * @param {boolean} [input.confronting]
 * @param {number} [input.purse]
 * @param {boolean} [input.hasActiveContract]
 * @param {boolean} [input.hasMicroToday]
 * @param {boolean} [input.freeMode]
 * @returns {Array<{id: string, label: string, icon: string, detail: string, enabled: boolean, cost: number, dc?: number, risky?: boolean}>}
 */
export function agencyActionsFor({
    npc,
    locationType = 'village',
    services = [],
    attitude = 0,
    confronting = false,
    purse = 0,
    hasActiveContract = false,
    hasMicroToday = false,
    freeMode = false,
}) {
    if (!npc || confronting) return [];
    const actions = [];
    const hasInn = Array.isArray(services) && services.includes('posada');
    const bribe = bribeOffer({ npc, attitude, purse });
    const ppDc = pickpocketDC({ npc, locationType, attitude });

    if (freeMode || !hasActiveContract) {
        actions.push({
            id: 'pedir_trabajo',
            label: AGENCY_VERBS.pedir_trabajo.label,
            icon: AGENCY_VERBS.pedir_trabajo.icon,
            detail: hasMicroToday
                ? 'Hoy ya te ha dado un encargo.'
                : hasActiveContract
                    ? 'Lo apuntará en el tablón para cuando acabes el actual.'
                    : 'Pide un trabajo acorde a su oficio y a los alrededores.',
            enabled: !hasMicroToday,
            cost: 0,
        });
    }

    actions.push({
        id: 'sobornar',
        label: `${AGENCY_VERBS.sobornar.label} (${bribe.cost} oro)`,
        icon: AGENCY_VERBS.sobornar.icon,
        detail: bribe.ok
            ? (bribe.risky
                ? 'Arriesgado: es de oficio recto y podría ofenderse.'
                : 'Mejora su disposición y puede soltar lo que sabe o un secreto.')
            : bribe.reason,
        enabled: bribe.ok,
        cost: bribe.cost,
        risky: bribe.risky,
    });

    actions.push({
        id: 'robar',
        label: `${AGENCY_VERBS.robar.label} (CD ${ppDc})`,
        icon: AGENCY_VERBS.robar.icon,
        detail: 'Juego de manos: si sale, oro o una baratija; si fallas, multa y «buscado».',
        enabled: true,
        cost: 0,
        dc: ppDc,
        risky: true,
    });

    if (hasInn) {
        actions.push({
            id: 'retar_dados',
            label: AGENCY_VERBS.retar_dados.label,
            icon: AGENCY_VERBS.retar_dados.icon,
            detail: 'Echa una partida de dados en la posada.',
            enabled: true,
            cost: 0,
        });
    }

    return actions;
}
