/**
 * Que lo hablado antes pese en la pelea, y que la pelea se recuerde después (D-J66).
 *
 * Un tablero puede decir qué cambia según lo que se eligió en las escenas del hilo:
 *
 *     "prep": [
 *       { "chose": "vela-hablar", "talk": 3, "why": "como te enseñó Ciriaco" },
 *       { "chose": "vela-farol", "ready": true, "why": "Con el farol los ves subir" }
 *     ],
 *     "ward": { "name": "Begoña Larrea", "x": 8, "y": 6, "if": { "chose": "vela-con-begona" } }
 *
 * - `talk`: cuánto baja la dificultad de hablar, antes de pelear y en mitad de la pelea.
 * - `ready`: los veis venir: ellos tiran la iniciativa con desventaja.
 * - `ward.if`: a quien se protege solo está si lo elegisteis.
 *
 * Y al acabar deja apuntado cómo fue (`outcomeChoice`, `fallenChoice`), con la misma lista que
 * leen las escenas: la siguiente lo sabe con un `alt` con `chose`.
 *
 * Puro: ni guarda ni tira dados.
 */

/** Lo más que puede bajar la dificultad de hablar: la charla ayuda, no regala la noche. */
export const MAX_TALK_BONUS = 5;

/** La menor dificultad a la que se llega preparándose. */
const MIN_DC = 5;

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string} */
const slug = (value) => text(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** @param {any} value @returns {string[]} */
const idsOf = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]).map(text).filter(Boolean);

/**
 * @typedef {Object} BoardPrep
 * @property {number} talk Lo que baja la dificultad de hablar.
 * @property {string} talkWhy Por qué, para decirlo junto a la tirada.
 * @property {boolean} ready Si los veis venir.
 * @property {string} readyWhy
 */

/**
 * Lo que cambia en este tablero por lo elegido.
 *
 * @param {any} board
 * @param {string[]} chosen
 * @returns {BoardPrep}
 */
export function prepFor(board, chosen) {
    const had = new Set(idsOf(chosen));
    /** @type {BoardPrep} */
    const out = { talk: 0, talkWhy: '', ready: false, readyWhy: '' };
    /** @type {string[]} */
    const whys = [];
    for (const row of Array.isArray(board?.prep) ? board.prep : []) {
        if (!idsOf(row?.chose).some(id => had.has(id))) continue;
        const talk = Math.max(0, Math.round(Number(row.talk) || 0));
        if (talk > 0) {
            out.talk += talk;
            if (text(row.why)) whys.push(text(row.why));
        }
        if (row.ready === true) {
            out.ready = true;
            out.readyWhy ||= text(row.why);
        }
    }
    out.talk = Math.min(MAX_TALK_BONUS, out.talk);
    out.talkWhy = whys.join(', ');
    return out;
}

/** @param {number} dc @param {number} bonus @returns {number} */
const easier = (dc, bonus) => Math.min(dc, Math.max(MIN_DC, dc - bonus));

/**
 * Las salidas de antes de pelear, con hablar más fácil si os preparasteis.
 *
 * @template {{kind: string, dc: number}} T
 * @param {T[]} options
 * @param {BoardPrep} prep
 * @returns {T[]}
 */
export function easeAvoid(options, prep) {
    if (!prep.talk) return options;
    return options.map(option => (option.kind === 'hablar' ? { ...option, dc: easier(option.dc, prep.talk) } : option));
}

/**
 * Lo mismo, para convencerlos en mitad de la pelea (`readParley`).
 *
 * @template {{ways: Record<string, any>}} T
 * @param {T} parley
 * @param {BoardPrep} prep
 * @returns {T}
 */
export function easeParley(parley, prep) {
    const way = parley?.ways?.convencer;
    if (!prep.talk || !way || way.dc == null) return parley;
    return { ...parley, ways: { ...parley.ways, convencer: { ...way, dc: easier(way.dc, prep.talk) } } };
}

/**
 * A quién hay que proteger en este tablero, si está: con `if.chose`, solo si se eligió.
 *
 * @param {any} board
 * @param {string[]} chosen
 * @returns {any|null}
 */
export function wardHere(board, chosen) {
    const ward = board?.ward;
    if (!text(ward?.name)) return null;
    const wanted = idsOf(ward.if?.chose);
    return wanted.length === 0 || wanted.some(id => idsOf(chosen).includes(id)) ? ward : null;
}

/**
 * Cómo se pasó un tablero, tal como lo leen las escenas: `tablero-la-vela-hablado`.
 *
 * @param {string} board
 * @param {'hablado'|'peleado'} how
 * @returns {string}
 */
export function outcomeChoice(board, how) {
    const name = slug(board);
    return name ? `tablero-${name}-${how}` : '';
}

/**
 * Que cayó alguien a quien había que proteger: `cae-begona-larrea`.
 *
 * @param {string} name
 * @returns {string}
 */
export function fallenChoice(name) {
    const who = slug(name);
    return who ? `cae-${who}` : '';
}
