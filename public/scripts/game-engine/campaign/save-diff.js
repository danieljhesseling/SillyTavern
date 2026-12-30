/**
 * Diffs de estado y poda para guardado ligero en móvil y PC (S9 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Objetivo: mantener las partidas muy por debajo de 10 MB recortando historiales voluminosos
 * (dados, hechos antiguos, contradicciones y exceso de checkpoints) sin tocar jamás el estado
 * activo ni el hilo de la campaña.
 *
 * Puro: nunca muta los objetos recibidos.
 */

/** Objetivo máximo de tamaño por partida (10 MB). */
export const MAX_SAVE_BYTES = 10 * 1024 * 1024;

/** @param {any} value @returns {string} */
function stableJson(value) {
    try {
        return JSON.stringify(value) ?? '';
    } catch {
        return '';
    }
}

/**
 * Calcula un diff mínimo de primer nivel entre dos estados de metadatos.
 *
 * @param {Record<string, any>} prev
 * @param {Record<string, any>} next
 * @returns {{set: Record<string, any>, del: string[]}}
 */
export function computeStateDiff(prev, next) {
    const a = prev && typeof prev === 'object' ? prev : {};
    const b = next && typeof next === 'object' ? next : {};
    /** @type {Record<string, any>} */
    const set = {};
    /** @type {string[]} */
    const del = [];

    for (const key of Object.keys(b)) {
        if (!Object.prototype.hasOwnProperty.call(a, key) || stableJson(a[key]) !== stableJson(b[key])) {
            set[key] = b[key];
        }
    }
    for (const key of Object.keys(a)) {
        if (!Object.prototype.hasOwnProperty.call(b, key)) del.push(key);
    }
    return { set, del };
}

/**
 * Aplica un diff `{ set, del }` sobre una copia del objeto base.
 *
 * @param {Record<string, any>} base
 * @param {{set?: Record<string, any>, del?: string[]}} diff
 * @returns {Record<string, any>}
 */
export function applyStateDiff(base, diff) {
    const out = { ...(base && typeof base === 'object' ? base : {}) };
    for (const key of Array.isArray(diff?.del) ? diff.del : []) delete out[key];
    for (const [key, value] of Object.entries(diff?.set ?? {})) out[key] = value;
    return out;
}

/**
 * Poda historiales secundarios para mantener el guardado ligero y rápido en móvil.
 *
 * @param {Record<string, any>} metadata
 * @param {{maxDiceLog?: number, maxDeeds?: number, maxContradictions?: number, maxCheckpoints?: number}} [limits]
 * @returns {Record<string, any>}
 */
export function pruneMetadataForSave(metadata, {
    maxDiceLog = 80,
    maxDeeds = 120,
    maxContradictions = 40,
    maxCheckpoints = 6,
} = {}) {
    if (!metadata || typeof metadata !== 'object') return {};
    const out = { ...metadata };
    if (Array.isArray(out.diceLog) && out.diceLog.length > maxDiceLog) {
        out.diceLog = out.diceLog.slice(-maxDiceLog);
    }
    if (Array.isArray(out.deeds) && out.deeds.length > maxDeeds) {
        out.deeds = out.deeds.slice(-maxDeeds);
    }
    if (Array.isArray(out.contradictions) && out.contradictions.length > maxContradictions) {
        out.contradictions = out.contradictions.slice(-maxContradictions);
    }
    if (Array.isArray(out.checkpoints) && out.checkpoints.length > maxCheckpoints) {
        out.checkpoints = out.checkpoints.slice(-maxCheckpoints);
    }
    return out;
}

/**
 * Estima el tamaño en bytes UTF-8 de un objeto de metadatos serializado.
 *
 * @param {any} metadata
 * @returns {number}
 */
export function estimateSaveSizeBytes(metadata) {
    const json = stableJson(metadata);
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(json).length;
    return json.length;
}
