/**
 * Diagnóstico de la curva de niveles 1–10 por regiones (S8 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Comprueba que una campaña con regiones cubra su tramo de nivel sin saltos bruscos (> 2 niveles)
 * y que el desafío (CR) medio de los enemigos de cada región encaje con su rango recomendado.
 *
 * Puro: sin DOM ni estado compartido.
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * Analiza la curva de niveles por regiones de un paquete o metadatos de mundo.
 *
 * @param {any} pack
 * @returns {{ok: boolean, minLevel: number, maxLevel: number, regions: Array<{id: string, name: string, levels: [number, number], danger: number, avgCr: number, enemyCount: number, balanced: boolean}>, gaps: string[], warnings: string[], summary: string}}
 */
export function analyzeRegionCurve(pack) {
    const rawRegions = Array.isArray(pack?.world?.regions)
        ? pack.world.regions
        : Array.isArray(pack?.regions) ? pack.regions : [];
    const bestiary = Array.isArray(pack?.bestiary) ? pack.bestiary : [];
    const crByName = new Map(bestiary.map((/** @type {any} */ b) => [text(b?.name).toLowerCase(), Math.max(0, Number(b?.cr) || 0)]));

    /** @type {Array<{id: string, name: string, levels: [number, number], danger: number, avgCr: number, enemyCount: number, balanced: boolean}>} */
    const regions = rawRegions
        .filter((/** @type {any} */ r) => r && text(r.name))
        .map((/** @type {any} */ r, /** @type {number} */ idx) => {
            const min = Math.max(1, Math.min(20, Math.floor(Number(r.levels?.[0]) || 1)));
            const max = Math.max(min, Math.min(20, Math.floor(Number(r.levels?.[1]) || min)));
            const crList = [];
            for (const enc of Array.isArray(r.encounters) ? r.encounters : []) {
                for (const name of Array.isArray(enc?.enemies) ? enc.enemies : []) {
                    const cr = crByName.get(text(name).toLowerCase());
                    if (cr !== undefined) crList.push(cr);
                }
            }
            const avgCr = crList.length > 0
                ? Math.round((crList.reduce((a, b) => a + b, 0) / crList.length) * 10) / 10
                : 0;
            // En grupos de 4, un encuentro equilibrado suele rondar entre min-1 y max+2 de CR.
            const balanced = crList.length === 0 || (avgCr >= Math.max(0.25, min - 2) && avgCr <= max + 2);
            return {
                id: text(r.id) || `region_${idx + 1}`,
                name: text(r.name),
                levels: /** @type {[number, number]} */ ([min, max]),
                danger: Math.max(0, Math.min(3, Math.round(Number(r.danger) || 0))),
                avgCr,
                enemyCount: crList.length,
                balanced,
            };
        })
        .sort((a, b) => a.levels[0] - b.levels[0] || a.levels[1] - b.levels[1]);

    if (regions.length === 0) {
        return {
            ok: true,
            minLevel: 1,
            maxLevel: 1,
            regions: [],
            gaps: [],
            warnings: ['No hay regiones declaradas para analizar la curva.'],
            summary: 'Sin regiones declaradas.',
        };
    }

    const minLevel = Math.min(...regions.map(r => r.levels[0]));
    const maxLevel = Math.max(...regions.map(r => r.levels[1]));
    /** @type {string[]} */
    const gaps = [];
    /** @type {string[]} */
    const warnings = [];

    let coveredMax = regions[0].levels[1];
    for (let i = 1; i < regions.length; i++) {
        const next = regions[i];
        if (next.levels[0] - coveredMax > 2) {
            gaps.push(`Salto de nivel entre ${coveredMax} y ${next.levels[0]} antes de «${next.name}».`);
        }
        coveredMax = Math.max(coveredMax, next.levels[1]);
    }

    for (const r of regions) {
        if (!r.balanced) {
            warnings.push(`«${r.name}» (nv. ${r.levels[0]}–${r.levels[1]}) tiene CR medio ${r.avgCr}.`);
        }
    }

    const ok = gaps.length === 0 && warnings.length === 0;
    const summary = ok
        ? `Curva equilibrada: ${regions.length} regiones cubren niveles ${minLevel}–${maxLevel}.`
        : `Curva ${minLevel}–${maxLevel}: ${gaps.length} hueco(s), ${warnings.length} aviso(s).`;

    return { ok, minLevel, maxLevel, regions, gaps, warnings, summary };
}
