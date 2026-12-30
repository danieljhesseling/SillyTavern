/**
 * Objetos legendarios, rarezas cromáticas y reliquias evolutivas (Oleada 2, M4.3).
 *
 * Puro: gestiona el catálogo cargado desde `public/compendio/objetos-legendarios.json` y
 * calcula qué fase evolutiva (I, II o III) ha despertado una reliquia según las hazañas.
 */

/** @type {Record<string, {label: string, color: string, order: number}>} */
export const RARITY_META = {
    comun: { label: 'Común', color: '#b5b8c2', order: 1 },
    poco_comun: { label: 'Poco común', color: '#4ade80', order: 2 },
    raro: { label: 'Raro', color: '#60a5fa', order: 3 },
    muy_raro: { label: 'Muy raro', color: '#c084fc', order: 4 },
    legendario: { label: 'Legendario', color: '#f59e0b', order: 5 },
    artefacto: { label: 'Artefacto', color: '#ef4444', order: 6 },
};

/** @type {any[]} */
let loadedLegendaries = [];

/** @param {any[]} rows */
export function setLegendaryCatalog(rows) {
    loadedLegendaries = Array.isArray(rows) ? rows.filter(r => r && r.id) : [];
}

/** @returns {any[]} */
export function getLegendaryCatalog() {
    return loadedLegendaries;
}

/** @param {any} rarity */
export function rarityMeta(rarity) {
    const key = String(rarity ?? 'comun').toLowerCase().trim();
    return RARITY_META[key] ?? RARITY_META.comun;
}

/**
 * Fase actual desbloqueada de una reliquia evolutiva (1, 2 o 3).
 * @param {any} item
 * @param {Record<string, number>} [feats]
 * @returns {{tier: number, title: string, bonus: Record<string, number>}}
 */
export function relicTierOf(item, feats = {}) {
    const evo = Array.isArray(item?.evolution) ? [...item.evolution].sort((a, b) => (Number(a.tier) || 0) - (Number(b.tier) || 0)) : [];
    if (evo.length === 0) return { tier: 1, title: '', bonus: {} };
    let current = { tier: 1, title: String(evo[0]?.title ?? ''), bonus: { ...(evo[0]?.bonus ?? {}) } };
    for (const step of evo) {
        const deed = String(step?.deed ?? '');
        const need = Math.max(0, Number(step?.threshold) || 0);
        const have = Number(feats?.[deed]) || 0;
        if (have >= need) {
            current = {
                tier: Number(step.tier) || 1,
                title: String(step.title ?? ''),
                bonus: { ...(step.bonus ?? {}) },
            };
        }
    }
    return current;
}

/**
 * Suma de bonos de fases evolutivas despertadas en el equipo puesto.
 * @param {any} member
 * @param {'initiative'|'attack'|'armorClass'|'damageBonus'|'spellDc'|'critRange'|'maxHp'|'skill'} kind
 * @param {string} [skill]
 * @returns {number}
 */
export function relicBonus(member, kind, skill = '') {
    const items = Array.isArray(member?.items) ? member.items : [];
    const wornIds = new Set(Object.values(member?.equippedItems && typeof member.equippedItems === 'object' ? member.equippedItems : {}).filter(Boolean).map(String));
    const feats = member?.feats && typeof member.feats === 'object' ? member.feats : {};
    let sum = 0;
    for (const item of items) {
        if (!item || (!item.equipped && !wornIds.has(String(item.id)))) continue;
        if (!Array.isArray(item.evolution) || item.evolution.length === 0) continue;
        const { bonus } = relicTierOf(item, feats);
        if (kind === 'skill') sum += /** @type {any} */ (bonus).skill === skill ? (Number(/** @type {any} */ (bonus).amount) || 0) : 0;
        else sum += Number(bonus[kind]) || 0;
    }
    return sum;
}

/**
 * Descripción legible de la evolución de una reliquia.
 * @param {any} item
 * @param {Record<string, number>} [feats]
 * @returns {string}
 */
export function describeRelic(item, feats = {}) {
    if (!Array.isArray(item?.evolution) || item.evolution.length === 0) return '';
    const state = relicTierOf(item, feats);
    return `Reliquia Fase ${state.tier}${state.title ? ` (${state.title})` : ''}`;
}
