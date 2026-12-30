/**
 * Ranuras de Runas, Gemas y Encantamiento (Oleada 2, M4.2).
 *
 * Conecta directamente los recursos de Supervivencia (`cristal_escarcha`, `resina_ignea`,
 * `plata`, `hierro`, `esencia`, `piedra`, `cuero`) con la personalización del equipo.
 * Puro: gestiona engarces y suma bonos.
 */

/** @type {Record<string, {id: string, name: string, material: string, dice?: string, damageType?: string, effect: Record<string, any>, describe: string}>} */
export const RUNE_CATALOG = {
    'runa-brasa': { id: 'runa-brasa', name: 'Runa de Brasa', material: 'resina_ignea', dice: '1d4', damageType: 'Fire', effect: { damageBonus: 1 }, describe: '+1d4 daño de fuego en arma.' },
    'runa-escarcha': { id: 'runa-escarcha', name: 'Runa de Escarcha', material: 'cristal_escarcha', dice: '1d4', damageType: 'Cold', effect: { damageBonus: 1 }, describe: '+1d4 daño de frío en arma.' },
    'runa-plata': { id: 'runa-plata', name: 'Runa de Plata', material: 'plata', dice: '1d4', damageType: 'Radiant', effect: { attack: 1 }, describe: '+1 al ataque y brillo anti-horrores.' },
    'runa-tormenta': { id: 'runa-tormenta', name: 'Runa de Tormenta', material: 'cristal_escarcha', dice: '1d4', damageType: 'Lightning', effect: { initiative: 1 }, describe: '+1d4 rayo y +1 Iniciativa.' },
    'runa-baluarte': { id: 'runa-baluarte', name: 'Runa de Baluarte', material: 'hierro', effect: { armorClass: 1 }, describe: '+1 a la CA en armadura o escudo.' },
    'runa-vitalidad': { id: 'runa-vitalidad', name: 'Runa de Vitalidad', material: 'esencia', effect: { maxHp: 6 }, describe: '+6 PG máximos.' },
    'runa-eter': { id: 'runa-eter', name: 'Runa del Éter', material: 'esencia', effect: { spellDc: 1 }, describe: '+1 a la CD de conjuros.' },
    'runa-sombra': { id: 'runa-sombra', name: 'Runa de Sombra', material: 'cuero', effect: { skill: 'stealth', amount: 2 }, describe: '+2 a Sigilo.' },
    'runa-precision': { id: 'runa-precision', name: 'Runa de Precisión', material: 'plata', effect: { critRange: 1 }, describe: 'Amplía el rango de crítico en 1.' },
    'runa-roca': { id: 'runa-roca', name: 'Runa de Roca', material: 'piedra', effect: { armorClass: 1, maxHp: 4 }, describe: '+1 CA y +4 PG máximos.' },
    'runa-caza': { id: 'runa-caza', name: 'Runa del Cazador', material: 'cuero', effect: { skill: 'survival', amount: 2, damageBonus: 1 }, describe: '+2 Supervivencia y +1 al daño.' },
    'runa-viento': { id: 'runa-viento', name: 'Runa del Viento', material: 'cristal_escarcha', effect: { speed: 5, initiative: 1 }, describe: '+5 pies de velocidad y +1 Iniciativa.' },
};

/**
 * Ranuras máximas según rareza del objeto.
 * @param {any} item
 * @returns {number}
 */
export function maxSocketsFor(item) {
    const rarity = String(item?.rarity ?? '').toLowerCase();
    if (/artefact|legend/.test(rarity)) return 2;
    if (/muy_rar|raro|rare/.test(rarity)) return 2;
    if (/poco_comun|uncommon/.test(rarity)) return 1;
    return Number(item?.maxSockets) || 0;
}

/** @param {any} item @returns {string[]} */
export function socketsOf(item) {
    return Array.isArray(item?.sockets) ? item.sockets.map(String).filter(id => Boolean(RUNE_CATALOG[id])) : [];
}

/**
 * Engarza una runa en un objeto si tiene espacio.
 * @param {any} item
 * @param {string} runeId
 * @returns {{ok: boolean, reason: string, item: any}}
 */
export function socketRune(item, runeId) {
    const rune = RUNE_CATALOG[String(runeId)];
    if (!rune) return { ok: false, reason: 'Runa desconocida.', item };
    const max = Math.max(1, maxSocketsFor(item));
    const current = socketsOf(item);
    if (current.length >= max) {
        return { ok: false, reason: `Este objeto ya tiene sus ${max} engarce(s) ocupados.`, item };
    }
    return {
        ok: true,
        reason: '',
        item: { ...item, sockets: [...current, rune.id] },
    };
}

/**
 * Retira una runa por índice.
 * @param {any} item
 * @param {number} index
 * @returns {{ok: boolean, removed: string, item: any}}
 */
export function unsocketRune(item, index) {
    const current = socketsOf(item);
    if (index < 0 || index >= current.length) return { ok: false, removed: '', item };
    const next = [...current];
    const [removed] = next.splice(index, 1);
    return { ok: true, removed, item: { ...item, sockets: next } };
}

/**
 * Bonos acumulados de todas las runas engarzadas en equipo puesto.
 * @param {any} member
 * @param {'initiative'|'attack'|'armorClass'|'damageBonus'|'spellDc'|'critRange'|'maxHp'|'speed'|'skill'} kind
 * @param {string} [skill]
 * @returns {number}
 */
export function socketBonus(member, kind, skill = '') {
    const items = Array.isArray(member?.items) ? member.items : [];
    const wornIds = new Set(Object.values(member?.equippedItems && typeof member.equippedItems === 'object' ? member.equippedItems : {}).filter(Boolean).map(String));
    let sum = 0;
    for (const item of items) {
        if (!item || (!item.equipped && !wornIds.has(String(item.id)))) continue;
        for (const id of socketsOf(item)) {
            const eff = RUNE_CATALOG[id]?.effect ?? {};
            if (kind === 'skill') sum += eff.skill === skill ? (Number(eff.amount) || 0) : 0;
            else sum += Number(eff[kind]) || 0;
        }
    }
    return sum;
}

/** Dados elementales aportados por runas en un arma. @param {any} weapon */
export function socketElementalDice(weapon) {
    return socketsOf(weapon)
        .map(id => RUNE_CATALOG[id])
        .filter(r => r?.dice && r?.damageType)
        .map(r => ({ dice: r.dice, damageType: r.damageType, name: r.name }));
}

/** @param {any} item @returns {string} */
export function describeSockets(item) {
    const ids = socketsOf(item);
    if (ids.length === 0) return '';
    return `Runas: ${ids.map(id => RUNE_CATALOG[id].name).join(', ')}`;
}
