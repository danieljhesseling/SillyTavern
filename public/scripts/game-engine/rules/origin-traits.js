/**
 * Dotes de origen por trasfondo (2024) y rasgos de linaje escalables (Oleada 1, M1.5).
 *
 * Puro: mapea los 10 trasfondos de `campaign/backgrounds.js` a su dote de origen de
 * `compendio/dotes.json`, y calcula bonos escalables de especie/linaje por nivel.
 */

/** @param {any} value @returns {string} */
const plain = (value) => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Mapa de trasfondo → dote de origen de nivel 1. @type {Record<string, string>} */
export const BACKGROUND_ORIGIN_FEATS = {
    soldado: 'dote-duro',
    criminal: 'dote-alerta',
    erudito: 'dote-iniciado-magia',
    acolito: 'dote-sanador-campo',
    forastero: 'dote-explorador-nato',
    artesano: 'dote-forjador',
    noble: 'dote-lider-inspirador',
    marinero: 'dote-atleta',
    charlatan: 'dote-actor',
    ermitano: 'dote-boticario',
};

/**
 * Devuelve el id de la dote de origen correspondiente a un trasfondo.
 * @param {any} backgroundId
 * @returns {string}
 */
export function originFeatForBackground(backgroundId) {
    const key = plain(backgroundId);
    return BACKGROUND_ORIGIN_FEATS[key] ?? '';
}

/**
 * Calcula rasgos escalables por especie/linaje según nivel.
 * @param {any} member
 * @returns {{maxHpBonus: number, breathDice: string, skillBonus: Record<string, number>, traits: string[]}}
 */
export function lineageScalingBonus(member) {
    const race = plain(member?.race);
    const lv = Math.max(1, Math.floor(Number(member?.level) || 1));
    /** @type {{maxHpBonus: number, breathDice: string, skillBonus: Record<string, number>, traits: string[]}} */
    const out = { maxHpBonus: 0, breathDice: '', skillBonus: {}, traits: [] };

    if (/dracon/.test(race)) {
        out.breathDice = lv >= 17 ? '4d10' : lv >= 11 ? '3d10' : lv >= 5 ? '2d10' : '1d10';
        out.traits.push(`Aliento dracónico escalable (${out.breathDice}).`);
    }
    if (/enan/.test(race)) {
        out.maxHpBonus = lv;
        out.traits.push(`Temple enano: +${lv} PG máximos (+1/nivel).`);
    }
    if (/elf/.test(race)) {
        out.skillBonus.perception = 1;
        out.traits.push('Trance élfico: descanso más eficiente y +1 a Percepción.');
    }
    if (/median|halfl/.test(race)) {
        out.skillBonus.stealth = 1;
        out.traits.push('Suerte mediana: repite pifias naturales y +1 a Sigilo.');
    }
    if (/orco|semiorc/.test(race)) {
        out.maxHpBonus = Math.max(2, Math.floor(lv / 2));
        out.traits.push('Aguante implacable: permanece en 1 PG una vez por descanso largo.');
    }
    if (/tifl|tiefl/.test(race)) {
        out.traits.push('Legado infernal: resistencia natural al fuego y conjuros de sangre.');
    }
    if (/gnom/.test(race)) {
        out.skillBonus.investigation = 1;
        out.traits.push('Astucia gnoma: +1 a Investigación y ventaja contra ilusiones.');
    }
    if (/aasimar/.test(race)) {
        out.traits.push('Luz celestial: resistencia necrótica/radiante y manos sanadoras.');
    }
    if (/goliat/.test(race)) {
        out.maxHpBonus = lv >= 5 ? 6 : 3;
        out.traits.push('Linaje de gigantes: aguante superior frente a daño físico.');
    }
    if (/human/.test(race)) {
        out.traits.push('Versatilidad humana: inspiración heroica diaria.');
    }
    return out;
}

/**
 * Líneas descriptivas del linaje y dote de origen para crear personaje o la ficha.
 * @param {any} member
 * @returns {string[]}
 */
export function describeLineage(member) {
    const out = [...lineageScalingBonus(member).traits];
    const originFeat = String(member?.originFeat || originFeatForBackground(member?.background) || '').trim();
    if (originFeat) out.push(`Dote de origen: ${originFeat.replace(/^dote-/, '').replace(/-/g, ' ')}.`);
    return out;
}
