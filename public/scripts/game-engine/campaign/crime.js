/**
 * Ley y crimen: robar sube «buscado», y aparecen guardias (idea 96).
 *
 * Solo pasa algo si se roba. En la tienda se puede intentar llevarse algo sin pagar (Juego
 * de manos contra la vigilancia del sitio). Si sale, gratis. Si no, os pillan: se paga una
 * multa del doble, y el sitio os apunta. Cada robo pillado sube lo buscados que estáis
 * allí; con 2 o más, al llegar os paran los guardias: multa o huir (y huir sube más).
 * Se olvida con el tiempo: un punto por semana. La nigromancia que daña o levanta muertos,
 * vista en un sitio con gente, también sube «buscado» (`magicIsCrime`, D-J26).
 *
 * Puro: la tirada que hace falta, lo que cuesta y lo que se apunta.
 */

/** La vigilancia por tipo de sitio: lo que hay que sacar para robar. */
export const WATCH = /** @type {Record<string, number>} */ ({ city: 16, port: 15, village: 13, outpost: 14 });

/** Desde cuánto os paran los guardias al llegar. */
export const WANTED_GUARDS = 2;

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * @param {any} raw
 * @returns {Record<string, number>}
 */
export function readWanted(raw) {
    const out = /** @type {Record<string, number>} */ ({});
    for (const [place, level] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
        const n = Math.max(0, Math.floor(Number(level) || 0));
        if (text(place) && n > 0) out[text(place)] = n;
    }
    return out;
}

/**
 * La CD de robar aquí.
 *
 * @param {string} locationType
 * @returns {number}
 */
export function stealDC(locationType) {
    return WATCH[text(locationType).toLowerCase()] ?? 14;
}

/**
 * Lo que pasa al intentarlo.
 *
 * @param {Object} input
 * @param {boolean} input.success
 * @param {number} input.price Lo que valía.
 * @param {string} input.place
 * @param {any} input.wanted
 * @returns {{free: boolean, fine: number, wanted: Record<string, number>, line: string}}
 */
export function stealOutcome({ success, price, place, wanted }) {
    const list = readWanted(wanted);
    if (success) return { free: true, fine: 0, wanted: list, line: 'Nadie lo ve: sale por la puerta sin pagar.' };
    const fine = Math.max(5, Math.round((Number(price) || 0) * 2));
    const next = { ...list, [text(place)]: (list[text(place)] ?? 0) + 1 };
    return { free: false, fine, wanted: next, line: `Os pillan. Multa de ${fine} de oro, y en ${text(place)} os tienen apuntados (buscados: ${next[text(place)]}).` };
}

/**
 * Si al llegar os paran.
 *
 * @param {any} wanted
 * @param {string} place
 * @returns {{stop: boolean, level: number, fine: number}}
 */
export function guardsAt(wanted, place) {
    const level = readWanted(wanted)[text(place)] ?? 0;
    return { stop: level >= WANTED_GUARDS, level, fine: level * 15 };
}

/**
 * Pagar la multa limpia el sitio; huir lo empeora.
 *
 * @param {any} wanted
 * @param {string} place
 * @param {'pay'|'flee'} what
 * @returns {Record<string, number>}
 */
export function settleGuards(wanted, place, what) {
    const list = readWanted(wanted);
    if (what === 'pay') {
        const rest = { ...list };
        delete rest[text(place)];
        return rest;
    }
    return { ...list, [text(place)]: (list[text(place)] ?? 0) + 1 };
}

/**
 * Una semana más: todo baja un punto.
 *
 * @param {any} wanted
 * @returns {Record<string, number>}
 */
export function coolDown(wanted) {
    return readWanted(Object.fromEntries(Object.entries(readWanted(wanted)).map(([p, n]) => [p, n - 1])));
}

/**
 * D-J26: qué magia es un delito si la ven. No toda la nigromancia: solo la que **daña**
 * (Toque helado, Infligir heridas, Toque vampírico, una maldición sobre alguien) o **levanta
 * muertos** (Animar a los muertos). Revivir, Estabilizar o Hablar con los muertos tocan la
 * muerte, pero no hacen daño a nadie: por salvar a alguien no os buscan los guardias.
 *
 * @param {any} spell Un conjuro o una habilidad: su `school`, y lo que hace (`damage`,
 *   `drain`, `condition` sobre un enemigo, `summon`), arriba o en su `ability`.
 * @returns {boolean}
 */
export function magicIsCrime(spell) {
    const inner = spell?.ability && typeof spell.ability === 'object' ? spell.ability : {};
    const all = { ...inner, ...(spell ?? {}) };
    if (text(all.school).toLowerCase() !== 'nigromancia') return false;
    if (all.summon) return true;
    if (text(all.damage) || all.drain === true) return true;
    return text(all.target) === 'enemy' && Boolean(text(all.condition));
}

/**
 * SK3.3: Agrupa el nivel de búsqueda (`wanted`) por comarca o región.
 *
 * @param {any} wanted
 * @param {any[]} [locations]
 * @returns {Record<string, {region: string, level: number, fine: number, places: string[]}>}
 */
export function bountyByRegion(wanted, locations = []) {
    const list = readWanted(wanted);
    const regionMap = new Map();
    for (const loc of Array.isArray(locations) ? locations : []) {
        const name = text(loc?.name).toLowerCase();
        const region = text(loc?.region || loc?.comarca || loc?.name);
        if (name && region) regionMap.set(name, region);
    }
    /** @type {Record<string, {region: string, level: number, fine: number, places: string[]}>} */
    const out = {};
    for (const [place, level] of Object.entries(list)) {
        const region = regionMap.get(place.toLowerCase()) || place;
        if (!out[region]) out[region] = { region, level: 0, fine: 0, places: [] };
        out[region].level += level;
        out[region].fine += level * 15;
        out[region].places.push(place);
    }
    return out;
}

/**
 * SK3.3: Opciones tácticas al ser interceptado por guardias según recompensa local/regional.
 *
 * @param {Object} input
 * @param {any} input.wanted
 * @param {string} input.place
 * @param {string} [input.region]
 * @param {number} [input.purse]
 * @param {number} [input.persuasionMod]
 */
export function guardEncounterChoices({ wanted, place, region = '', purse = 0, persuasionMod = 0 }) {
    const local = guardsAt(wanted, place);
    const level = local.level;
    const regionLevel = level;
    const fine = Math.max(0, level * 15);
    const bribeCost = Math.max(10, Math.round(fine * 0.6));
    const bribeDc = Math.max(10, 12 + level);
    const safePurse = Math.max(0, Number(purse) || 0);
    const recognized = level >= WANTED_GUARDS;
    const placeLabel = text(region) ? `${text(place)} (${text(region)})` : text(place);
    const line = recognized
        ? `La guardia de ${placeLabel} os reconoce al cruzar la puerta (recompensa ${fine} de oro).`
        : `Nadie os persigue activamente en ${placeLabel}.`;
    return {
        recognized,
        level,
        regionLevel,
        fine,
        bribeCost,
        bribeDc,
        persuasionMod: Number(persuasionMod) || 0,
        line,
        choices: [
            { id: 'pagar', label: `Pagar multa (${fine} de oro)`, enabled: safePurse >= fine },
            { id: 'sobornar', label: `Sobornar (${bribeCost} de oro, Persuasión CD ${bribeDc})`, enabled: safePurse >= bribeCost },
            { id: 'huir', label: 'Huir (sube búsqueda +1)', enabled: true },
            { id: 'calabozo', label: 'Entregarse e ir al calabozo', enabled: true },
        ],
    };
}

/**
 * SK3.3: Resuelve el intento de soborno a un guardia.
 *
 * @param {Object} input
 * @param {number} input.rollTotal
 * @param {number} input.dc
 * @param {number} input.bribeCost
 * @param {number} input.purse
 * @param {any} input.wanted
 * @param {string} input.place
 */
export function resolveBribe({ rollTotal, dc, bribeCost, purse, wanted, place }) {
    const list = readWanted(wanted);
    const safeCost = Math.max(0, Number(bribeCost) || 0);
    const safePurse = Math.max(0, Number(purse) || 0);
    const safePlace = text(place);
    if (safePurse < safeCost) {
        return {
            ok: false,
            success: false,
            paid: 0,
            wanted: list,
            line: `No tenéis suficiente oro para el soborno (${safeCost}).`,
        };
    }
    if ((Number(rollTotal) || 0) >= (Number(dc) || 12)) {
        const nextLevel = Math.max(0, (list[safePlace] ?? 0) - 1);
        const nextWanted = { ...list };
        if (nextLevel > 0) nextWanted[safePlace] = nextLevel;
        else delete nextWanted[safePlace];
        return {
            ok: true,
            success: true,
            paid: safeCost,
            wanted: nextWanted,
            line: `El guardia guarda las ${safeCost} monedas y mira hacia otro lado.`,
        };
    }
    const nextWanted = { ...list, [safePlace]: (list[safePlace] ?? 0) + 1 };
    return {
        ok: true,
        success: false,
        paid: 0,
        wanted: nextWanted,
        line: `¡El guardia rechaza el soborno e incrementa vuestra búsqueda en ${safePlace}!`,
    };
}
