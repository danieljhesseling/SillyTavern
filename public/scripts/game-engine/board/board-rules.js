/**
 * Vocabulario declarativo de reglas de tablero (B6 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Permite que cualquier tablero declare `board.rules[]` (auras de sala, peligros por ronda,
 * refuerzos programados o cambios de terreno) sin escribir código ad-hoc para cada combate.
 *
 * Puro: valida y evalúa qué reglas se disparan en cada ronda/evento.
 */

export const BOARD_RULE_KINDS = /** @type {const} */ (['aura', 'hazard_round', 'reinforcement', 'terrain_shift']);
export const BOARD_RULE_TRIGGERS = /** @type {const} */ (['round_start', 'round_end', 'half_hp']);

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * @typedef {Object} BoardRule
 * @property {string} id
 * @property {'aura'|'hazard_round'|'reinforcement'|'terrain_shift'} kind
 * @property {'round_start'|'round_end'|'half_hp'} trigger
 * @property {number} everyRounds
 * @property {boolean} once
 * @property {string} damage
 * @property {string} damageType
 * @property {string} save
 * @property {number} dc
 * @property {string} condition
 * @property {string[]} spawn
 * @property {string} terrain
 * @property {string} line
 */

/**
 * Normaliza `board.rules[]`.
 *
 * @param {any} raw
 * @returns {BoardRule[]}
 */
export function normalizeBoardRules(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter(item => item && typeof item === 'object')
        .map((item, idx) => {
            const rawKind = text(item.kind);
            const rawTrigger = text(item.trigger);
            const kind = BOARD_RULE_KINDS.includes(/** @type {any} */ (rawKind)) ? /** @type {any} */ (rawKind) : 'hazard_round';
            const trigger = BOARD_RULE_TRIGGERS.includes(/** @type {any} */ (rawTrigger)) ? /** @type {any} */ (rawTrigger) : 'round_start';
            return {
                id: text(item.id) || `rule_${idx + 1}`,
                kind,
                trigger,
                everyRounds: Math.max(1, Math.floor(Number(item.everyRounds) || 1)),
                once: Boolean(item.once),
                damage: text(item.damage),
                damageType: text(item.damageType),
                save: text(item.save),
                dc: Math.max(1, Math.floor(Number(item.dc) || 12)),
                condition: text(item.condition),
                spawn: Array.isArray(item.spawn) ? item.spawn.map(text).filter(Boolean) : [],
                terrain: text(item.terrain),
                line: text(item.line),
            };
        });
}

/**
 * Evalúa qué reglas de un tablero se disparan en una ronda y momento dados.
 *
 * @param {Object} input
 * @param {any[]} input.rules
 * @param {number} input.round
 * @param {'round_start'|'round_end'|'half_hp'} [input.trigger]
 * @param {string[]} [input.fired] Ids de reglas `once` ya disparadas.
 * @returns {{effects: BoardRule[], fired: string[]}}
 */
export function evaluateBoardRules({ rules, round, trigger = 'round_start', fired = [] }) {
    const list = normalizeBoardRules(rules);
    const r = Math.max(1, Math.floor(Number(round) || 1));
    const already = new Set((Array.isArray(fired) ? fired : []).map(text));
    /** @type {BoardRule[]} */
    const effects = [];

    for (const rule of list) {
        if (rule.trigger !== trigger) continue;
        if (rule.once && already.has(rule.id)) continue;
        if (trigger !== 'half_hp' && r % rule.everyRounds !== 0) continue;
        effects.push(rule);
        if (rule.once) already.add(rule.id);
    }

    return { effects, fired: [...already] };
}
