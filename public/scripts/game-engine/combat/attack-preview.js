/**
 * Previsión táctica de ataque estilo BG3 / Solasta / XCOM (Oleada U3 · `attack-preview.js`).
 *
 * Calcula probabilidad de impacto (d20 natural 1 falla, 20 acierta), crítico, rango de daño
 * y media estimada teniendo en cuenta ventaja/desventaja y cobertura.
 *
 * Puro y determinista: sin DOM.
 */

/**
 * Parsea una fórmula de daño simple (`1d8+3`, `2d6-1`, `1d4`, `5`).
 *
 * @param {string} formula
 * @returns {{min: number, max: number, avg: number}}
 */
function parseDamageRange(formula) {
    const clean = String(formula ?? '').trim().toLowerCase().replace(/\s+/g, '');
    if (!clean) return { min: 1, max: 6, avg: 3.5 };
    const diceRe = /([+-]?\d*)d(\d+)/g;
    let min = 0;
    let max = 0;
    let avg = 0;
    let rest = clean;
    let match;
    let foundDice = false;
    while ((match = diceRe.exec(clean)) !== null) {
        foundDice = true;
        const sign = match[1].startsWith('-') ? -1 : 1;
        const countRaw = match[1].replace(/^[+-]/, '');
        const count = Math.max(1, Number(countRaw) || 1);
        const sides = Math.max(2, Number(match[2]) || 6);
        if (sign > 0) {
            min += count;
            max += count * sides;
            avg += count * ((sides + 1) / 2);
        } else {
            min -= count * sides;
            max -= count;
            avg -= count * ((sides + 1) / 2);
        }
        rest = rest.replace(match[0], '');
    }
    const flatMatches = rest.match(/[+-]?\d+/g) ?? [];
    for (const f of flatMatches) {
        const n = Number(f) || 0;
        min += n;
        max += n;
        avg += n;
    }
    if (!foundDice && flatMatches.length === 0) return { min: 1, max: 6, avg: 3.5 };
    return {
        min: Math.max(1, Math.round(min)),
        max: Math.max(1, Math.round(max)),
        avg: Math.max(1, Math.round(avg * 10) / 10),
    };
}

/**
 * Estima la probabilidad de impacto, crítico y rango de daño de un ataque antes de ejecutarlo.
 *
 * @param {Object} [input]
 * @param {number} [input.attackBonus]
 * @param {number} [input.targetAc]
 * @param {string} [input.damageFormula]
 * @param {number} [input.coverBonus]
 * @param {boolean} [input.advantage]
 * @param {boolean} [input.disadvantage]
 * @param {number} [input.synergyMultiplier]
 * @param {string[]} [input.synergyTags]
 * @param {boolean} [input.highGround]
 * @param {boolean} [input.lineBlocked]
 * @returns {{effectiveAc: number, neededRoll: number, hitPct: number, critPct: number, minDamage: number, maxDamage: number, avgDamage: number, mode: 'ventaja'|'desventaja'|'normal', summary: string}}
 */
export function estimateAttackPreview({
    attackBonus = 0,
    targetAc = 10,
    damageFormula = '1d6',
    coverBonus = 0,
    advantage = false,
    disadvantage = false,
    synergyMultiplier = 1,
    synergyTags = [],
    highGround = false,
    lineBlocked = false,
} = {}) {
    const bonus = Math.round(Number(attackBonus) || 0);
    const ac = Math.max(1, Math.round(Number(targetAc) || 10));
    const cover = Math.max(0, Math.round(Number(coverBonus) || 0));
    const effectiveAc = ac + cover;
    const mult = Math.max(0.5, Number(synergyMultiplier) || 1);

    // d20 natural 1 siempre falla, 20 siempre acierta.
    const neededRoll = Math.max(2, Math.min(20, effectiveAc - bonus));
    const baseHit = (21 - neededRoll) / 20;
    const baseCrit = 1 / 20;

    const adv = (Boolean(advantage) || Boolean(highGround)) && !Boolean(disadvantage);
    const dis = Boolean(disadvantage) && !Boolean(advantage) && !Boolean(highGround);
    const mode = adv ? 'ventaja' : dis ? 'desventaja' : 'normal';

    const hitProb = adv ? 1 - ((1 - baseHit) ** 2) : dis ? (baseHit ** 2) : baseHit;
    const critProb = adv ? 1 - ((1 - baseCrit) ** 2) : dis ? (baseCrit ** 2) : baseCrit;
    const hitPct = lineBlocked ? 0 : Math.max(0, Math.min(100, Math.round(hitProb * 100)));
    const critPct = lineBlocked ? 0 : Math.round(critProb * 1000) / 10;

    const dmg = parseDamageRange(damageFormula);
    const minDamage = Math.max(1, Math.round(dmg.min * mult));
    const maxDamage = Math.max(1, Math.round(dmg.max * mult));
    const avgDamage = Math.max(1, Math.round(dmg.avg * mult * 10) / 10);
    const coverTag = cover > 0 ? ` (+${cover} cob.)` : '';
    const extra = [];
    if (highGround) extra.push('+Altura');
    if (lineBlocked) extra.push('Sin línea de visión');
    if (Array.isArray(synergyTags) && synergyTags.length > 0) extra.push(...synergyTags);
    const extraNote = extra.length > 0 ? ` · ${extra.join(' · ')}` : '';
    const summary = `${hitPct} % · ${minDamage}–${maxDamage} daño · CA ${effectiveAc}${coverTag}${extraNote}`;

    return {
        effectiveAc,
        neededRoll,
        hitPct,
        critPct,
        minDamage,
        maxDamage,
        avgDamage,
        mode,
        summary,
    };
}
