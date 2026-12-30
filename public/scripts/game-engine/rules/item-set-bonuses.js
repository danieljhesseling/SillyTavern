/**
 * Conjuntos de equipo con bonos de 2 y 4 piezas + Comparador de equipo (Oleada 2, M4.1 & M4.5).
 *
 * Distinto de `rules/equipment-sets.js` (que guarda loadouts rápidos de cambio de ropa).
 * Puro: calcula sets activos, bonos y diferencias al comparar dos piezas.
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @type {Record<string, {id: string, name: string, bonus2: {describe: string, effect: Record<string, any>}, bonus4: {describe: string, effect: Record<string, any>}}>} */
export const ITEM_SETS = {
    'set-cazador-barovia': {
        id: 'set-cazador-barovia', name: 'Cazador de Barovia',
        bonus2: { describe: '+1 al ataque y +2 a Percepción.', effect: { attack: 1, skill: 'perception', amount: 2 } },
        bonus4: { describe: '+2 al daño y +1 a la CA contra horrores nocturnos.', effect: { damageBonus: 2, armorClass: 1 } },
    },
    'set-guardia-hierro': {
        id: 'set-guardia-hierro', name: 'Guardia de Hierro',
        bonus2: { describe: '+1 a la CA.', effect: { armorClass: 1 } },
        bonus4: { describe: '+1 a la CA y +12 PG máximos.', effect: { armorClass: 1, maxHp: 12 } },
    },
    'set-tejedor-bruma': {
        id: 'set-tejedor-bruma', name: 'Tejedor de Bruma',
        bonus2: { describe: '+2 a Iniciativa y +2 a Sigilo.', effect: { initiative: 2, skill: 'stealth', amount: 2 } },
        bonus4: { describe: '+1 al rango de crítico y +1 al ataque.', effect: { critRange: 1, attack: 1 } },
    },
    'set-centinela-alba': {
        id: 'set-centinela-alba', name: 'Centinela del Alba',
        bonus2: { describe: '+1 al ataque y +1 a la CA.', effect: { attack: 1, armorClass: 1 } },
        bonus4: { describe: '+2 al daño radiante y +1 a la CD de conjuros.', effect: { damageBonus: 2, spellDc: 1 } },
    },
    'set-forjador-escarcha': {
        id: 'set-forjador-escarcha', name: 'Forjador de Escarcha',
        bonus2: { describe: '+2 al daño elemental.', effect: { damageBonus: 2 } },
        bonus4: { describe: '+1 a la CA y +1 a la CD de conjuros.', effect: { armorClass: 1, spellDc: 1 } },
    },
    'set-sombra-gremio': {
        id: 'set-sombra-gremio', name: 'Sombra del Gremio',
        bonus2: { describe: '+3 a Sigilo.', effect: { skill: 'stealth', amount: 3 } },
        bonus4: { describe: '+2 al ataque y +2 a Iniciativa.', effect: { attack: 2, initiative: 2 } },
    },
    'set-archimago-velo': {
        id: 'set-archimago-velo', name: 'Archimago del Velo',
        bonus2: { describe: '+1 a la CD de conjuros.', effect: { spellDc: 1 } },
        bonus4: { describe: '+2 a la CD de conjuros y +1 a la CA.', effect: { spellDc: 2, armorClass: 1 } },
    },
    'set-piel-alfa': {
        id: 'set-piel-alfa', name: 'Piel de Alfa',
        bonus2: { describe: '+2 a Supervivencia y +1 al ataque.', effect: { skill: 'survival', amount: 2, attack: 1 } },
        bonus4: { describe: '+3 al daño y +1 a la CA.', effect: { damageBonus: 3, armorClass: 1 } },
    },
    'set-juramento-ceniza': {
        id: 'set-juramento-ceniza', name: 'Juramento de Ceniza',
        bonus2: { describe: '+2 al daño.', effect: { damageBonus: 2 } },
        bonus4: { describe: '+1 al ataque, +1 al crítico y +10 PG máximos.', effect: { attack: 1, critRange: 1, maxHp: 10 } },
    },
    'set-corsario-costa': {
        id: 'set-corsario-costa', name: 'Corsario de la Costa',
        bonus2: { describe: '+2 a Iniciativa.', effect: { initiative: 2 } },
        bonus4: { describe: '+1 al ataque y +2 a Acrobacias.', effect: { attack: 1, skill: 'acrobatics', amount: 2 } },
    },
    'set-botanico-raiz': {
        id: 'set-botanico-raiz', name: 'Botánico de la Raíz',
        bonus2: { describe: '+2 a Naturaleza.', effect: { skill: 'nature', amount: 2 } },
        bonus4: { describe: '+1 a la CD de conjuros y +10 PG máximos.', effect: { spellDc: 1, maxHp: 10 } },
    },
    'set-martir-templo': {
        id: 'set-martir-templo', name: 'Mártir del Templo',
        bonus2: { describe: '+1 a la CA.', effect: { armorClass: 1 } },
        bonus4: { describe: '+2 a la CA y +15 PG máximos.', effect: { armorClass: 2, maxHp: 15 } },
    },
};

/**
 * Piezas equipadas de un personaje agrupadas por `setId`.
 * @param {any} member
 * @returns {Array<{id: string, name: string, count: number, tiers: number[], lines: string[], effects: Record<string, any>[]}>}
 */
export function activeItemSets(member) {
    const items = Array.isArray(member?.items) ? member.items : [];
    const wornIds = new Set(Object.values(member?.equippedItems && typeof member.equippedItems === 'object' ? member.equippedItems : {}).filter(Boolean).map(String));
    /** @type {Map<string, number>} */
    const counts = new Map();
    for (const item of items) {
        if (!item || (!item.equipped && !wornIds.has(String(item.id)))) continue;
        const sid = text(item.setId);
        if (!sid || !ITEM_SETS[sid]) continue;
        counts.set(sid, (counts.get(sid) ?? 0) + 1);
    }
    const out = [];
    for (const [sid, count] of counts.entries()) {
        const def = ITEM_SETS[sid];
        const tiers = [];
        const lines = [];
        const effects = [];
        if (count >= 2) {
            tiers.push(2);
            lines.push(`(2/2) ${def.bonus2.describe}`);
            effects.push(def.bonus2.effect);
        }
        if (count >= 4) {
            tiers.push(4);
            lines.push(`(4/4) ${def.bonus4.describe}`);
            effects.push(def.bonus4.effect);
        }
        out.push({ id: sid, name: def.name, count, tiers, lines, effects });
    }
    return out;
}

/**
 * Suma de bonos de conjuntos activos para un atributo derivado o habilidad.
 * @param {any} member
 * @param {'initiative'|'attack'|'armorClass'|'damageBonus'|'spellDc'|'critRange'|'maxHp'|'skill'} kind
 * @param {string} [skill]
 * @returns {number}
 */
export function itemSetBonus(member, kind, skill = '') {
    const sets = activeItemSets(member);
    if (sets.length === 0) return 0;
    let sum = 0;
    for (const s of sets) {
        for (const eff of s.effects) {
            if (kind === 'skill') sum += eff.skill === skill ? (Number(eff.amount) || 0) : 0;
            else sum += Number(eff[kind]) || 0;
        }
    }
    return sum;
}

/** @param {any} member @returns {string[]} */
export function describeItemSets(member) {
    return activeItemSets(member).map(s => {
        const status = s.lines.length > 0 ? s.lines.join(' ') : `${s.count}/2 piezas`;
        return `${s.name} [${s.count}]: ${status}`;
    });
}

/**
 * Comparador de equipo lado a lado (M4.5).
 * @param {any} member
 * @param {any} candidate
 * @param {any} current
 * @returns {{acDelta: number, attackDelta: number, damageDelta: number, socketsDelta: number, setChange: string, summary: string}}
 */
export function compareEquipment(member, candidate, current = null) {
    const num = (/** @type {any} */ o, /** @type {string} */ k) => Number(o?.effects?.[k] ?? o?.[k]) || 0;
    const acDelta = num(candidate, 'armorClass') - num(current, 'armorClass');
    const attackDelta = num(candidate, 'attack') - num(current, 'attack');
    const damageDelta = num(candidate, 'damageBonus') - num(current, 'damageBonus');
    const socketsDelta = (Array.isArray(candidate?.sockets) ? candidate.sockets.length : 0)
        - (Array.isArray(current?.sockets) ? current.sockets.length : 0);
    const candSet = text(candidate?.setId);
    const currSet = text(current?.setId);
    let setChange = '';
    if (candSet && candSet !== currSet && ITEM_SETS[candSet]) setChange = `+1 pieza de ${ITEM_SETS[candSet].name}`;
    else if (currSet && currSet !== candSet && ITEM_SETS[currSet]) setChange = `Rompe pieza de ${ITEM_SETS[currSet].name}`;
    const fmt = (/** @type {number} */ v, /** @type {string} */ l) => (v === 0 ? '' : `${l} ${v > 0 ? '+' : ''}${v}`);
    const parts = [fmt(acDelta, 'CA'), fmt(attackDelta, 'ATQ'), fmt(damageDelta, 'DAÑO'), fmt(socketsDelta, 'Runas'), setChange].filter(Boolean);
    return {
        acDelta, attackDelta, damageDelta, socketsDelta, setChange,
        summary: parts.length > 0 ? parts.join(' · ') : (member ? 'Sin cambios numéricos' : 'Igual'),
    };
}
