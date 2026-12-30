/**
 * Estilos de combate elegibles y posturas tácticas (Oleada 1, M2.3).
 *
 * Puro: calcula bonos y devuelve parches de ficha/combate.
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string} */
const plain = (value) => text(value).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Clases que eligen un Estilo de combate en niveles 1–2. */
export const STYLE_CLASSES = ['guerrero', 'paladin', 'explorador', 'soldado'];

/** @type {Record<string, {id: string, label: string, describe: string, effect: Record<string, number>}>} */
export const FIGHTING_STYLES = {
    defensa: { id: 'defensa', label: 'Defensa', describe: '+1 a la CA con armadura.', effect: { armorClass: 1 } },
    duelo: { id: 'duelo', label: 'Duelo', describe: '+2 al daño cuerpo a cuerpo a una mano.', effect: { damageBonus: 2 } },
    dos_armas: { id: 'dos_armas', label: 'Combate a dos armas', describe: '+1 al ataque y +1 al daño con armas ligeras.', effect: { attack: 1, damageBonus: 1 } },
    dos_manos: { id: 'dos_manos', label: 'Armas a dos manos', describe: '+2 al daño con armas pesadas a dos manos.', effect: { damageBonus: 2 } },
    tiro_arco: { id: 'tiro_arco', label: 'Tiro con arco', describe: '+2 a las tiradas de ataque a distancia.', effect: { attack: 2 } },
    proteccion: { id: 'proteccion', label: 'Protección', describe: '+1 a la CA y +4 PG máximos defendiendo aliados.', effect: { armorClass: 1, maxHp: 4 } },
};

/** @type {Record<string, {id: string, label: string, icon: string, describe: string, effect: Record<string, number>}>} */
export const COMBAT_STANCES = {
    guardia_ferrea: {
        id: 'guardia_ferrea',
        label: 'Guardia férrea',
        icon: 'fa-shield-halved',
        describe: '+2 a la CA y -10 pies de movimiento.',
        effect: { armorClass: 2, speed: -10 },
    },
    ofensiva_temeraria: {
        id: 'ofensiva_temeraria',
        label: 'Ofensiva temeraria',
        icon: 'fa-fire-flame-curved',
        describe: '+2 al ataque y +2 al daño, pero -2 a la CA.',
        effect: { attack: 2, damageBonus: 2, armorClass: -2 },
    },
    vigilancia: {
        id: 'vigilancia',
        label: 'Vigilancia',
        icon: 'fa-eye',
        describe: '+2 a Iniciativa y +1 a la CA atento a contraataques.',
        effect: { initiative: 2, armorClass: 1 },
    },
    paso_fluido: {
        id: 'paso_fluido',
        label: 'Paso fluido',
        icon: 'fa-wind',
        describe: '+10 pies de velocidad y -1 al daño.',
        effect: { speed: 10, damageBonus: -1 },
    },
};

/**
 * Si el personaje puede elegir un Estilo de combate y aún no lo tiene.
 * @param {any} member
 * @returns {boolean}
 */
export function canPickFightingStyle(member) {
    if (text(member?.fightingStyle)) return false;
    const cls = plain(member?.class ?? member?.charClass ?? member?.className);
    const lv = Math.max(1, Math.floor(Number(member?.level) || 1));
    if (/^(guerr|fight|soldad)/.test(cls)) return lv >= 1;
    if (/^(palad|explor|rang)/.test(cls)) return lv >= 2;
    return false;
}

/** @param {any} member */
export function styleOf(member) {
    const key = text(member?.fightingStyle);
    return FIGHTING_STYLES[key] ?? null;
}

/**
 * @param {any} member
 * @param {string} styleId
 * @returns {{ok: boolean, reason: string, patch: Record<string, any>|null, line: string}}
 */
export function applyFightingStyle(member, styleId) {
    const style = FIGHTING_STYLES[text(styleId)];
    if (!style) return { ok: false, reason: 'Estilo de combate no válido.', patch: null, line: '' };
    /** @type {Record<string, any>} */
    const patch = { fightingStyle: style.id };
    if (style.effect.maxHp) {
        patch.maxHp = Math.max(1, (Number(member?.maxHp) || 0) + style.effect.maxHp);
        patch.hp = Math.max(0, (Number(member?.hp) || 0) + style.effect.maxHp);
    }
    return {
        ok: true,
        reason: '',
        patch,
        line: `${text(member?.name) || 'El héroe'} adopta el estilo ${style.label}.`,
    };
}

/**
 * Bono del estilo de combate para un tipo de estadística.
 * @param {any} member
 * @param {string} kind
 * @returns {number}
 */
export function styleBonus(member, kind) {
    const style = styleOf(member);
    if (!style) return 0;
    return Number(style.effect[kind]) || 0;
}

/** @param {any} member */
export function stanceOf(member) {
    const key = text(member?.combatStance);
    return COMBAT_STANCES[key] ?? null;
}

/**
 * Cambia o limpia la postura táctica del personaje.
 * @param {any} member
 * @param {string} stanceId Vacío para quitarla.
 * @returns {{ok: boolean, patch: {combatStance: string}, line: string}}
 */
export function setStance(member, stanceId) {
    const id = text(stanceId);
    if (!id || id === 'ninguna') {
        return { ok: true, patch: { combatStance: '' }, line: `${text(member?.name) || 'El héroe'} vuelve a una postura equilibrada.` };
    }
    const stance = COMBAT_STANCES[id];
    if (!stance) {
        return { ok: false, patch: { combatStance: text(member?.combatStance) }, line: 'Postura desconocida.' };
    }
    return { ok: true, patch: { combatStance: stance.id }, line: `${text(member?.name) || 'El héroe'} adopta la postura ${stance.label}: ${stance.describe}` };
}

/**
 * Bono o penalizador de la postura activa.
 * @param {any} member
 * @param {string} kind
 * @returns {number}
 */
export function stanceBonus(member, kind) {
    const stance = stanceOf(member);
    if (!stance) return 0;
    return Number(stance.effect[kind]) || 0;
}

/** @param {any} member @returns {string} */
export function describeStance(member) {
    const stance = stanceOf(member);
    return stance ? `Postura: ${stance.label} (${stance.describe})` : '';
}
