/**
 * Hilos paralelos y sugerencia de compañero si el grupo se pierde (S4 + G6.3 de
 * wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Agrupa los hitos del hilo por `m.thread` (por defecto `'principal'`), señala los hitos
 * ancla (`m.anchor === true`, que no caducan) y permite que un compañero vivo sugiera
 * de forma natural por dónde seguir.
 *
 * Puro: sin DOM ni estado compartido.
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {string} */
const labelOf = (value) => {
    const clean = text(value);
    if (!clean || clean === 'principal') return 'Hilo principal';
    return clean.charAt(0).toLocaleUpperCase('es') + clean.slice(1).replace(/[-_]+/g, ' ');
};

/**
 * Agrupa todos los hitos de un `plot` por su `thread`.
 *
 * @param {any} plot
 * @returns {Array<{id: string, label: string, milestones: any[], anchors: string[]}>}
 */
export function readThreads(plot) {
    const milestones = Array.isArray(plot?.milestones) ? plot.milestones : [];
    /** @type {Map<string, any[]>} */
    const grouped = new Map();
    for (const m of milestones) {
        if (!m) continue;
        const id = text(m.thread) || 'principal';
        if (!grouped.has(id)) grouped.set(id, []);
        grouped.get(id)?.push(m);
    }
    return [...grouped.entries()].map(([id, list]) => ({
        id,
        label: labelOf(id),
        milestones: list,
        anchors: list.filter(m => m.anchor === true).map(m => text(m.id)).filter(Boolean),
    }));
}

/**
 * Devuelve todos los hilos que tienen hitos abiertos simultáneamente.
 *
 * @param {any} plot
 * @param {any} state
 * @returns {Array<{id: string, label: string, milestones: any[], hasAnchor: boolean, urgent: boolean}>}
 */
export function openThreads(plot, state) {
    const openIds = new Set((Array.isArray(state?.open) ? state.open : []).map(String));
    const milestones = (Array.isArray(plot?.milestones) ? plot.milestones : [])
        .filter((/** @type {any} */ m) => m && openIds.has(String(m.id)) && !m.hidden);
    /** @type {Map<string, any[]>} */
    const byThread = new Map();
    for (const m of milestones) {
        const id = text(m.thread) || 'principal';
        if (!byThread.has(id)) byThread.set(id, []);
        byThread.get(id)?.push(m);
    }
    return [...byThread.entries()].map(([id, list]) => ({
        id,
        label: labelOf(id),
        milestones: list,
        hasAnchor: list.some(m => m.anchor === true),
        urgent: list.some(m => Math.floor(Number(m.within) || 0) > 0),
    }));
}

/**
 * G6.3: sugerencia natural de un compañero vivo cuando hay varios hilos abiertos o el grupo
 * lleva días sin avanzar.
 *
 * @param {Object} input
 * @param {any} input.plot
 * @param {any} input.state
 * @param {string} [input.here]
 * @param {Array<{name?: string, dead?: boolean}>} [input.companions]
 * @param {number} [input.day]
 * @param {number} [input.lastAdvanceDay]
 * @returns {{speaker: string, threadId: string, place: string, milestoneId: string, line: string}|null}
 */
export function companionSuggestion({
    plot, state, here = '', companions = [], day = 1, lastAdvanceDay = 1,
}) {
    const threads = openThreads(plot, state);
    if (threads.length === 0) return null;
    const stalled = (Math.floor(Number(day) || 1) - Math.floor(Number(lastAdvanceDay) || 1)) >= 2;
    if (!stalled && threads.length < 2) return null;

    const living = (Array.isArray(companions) ? companions : []).filter(c => c && !c.dead && text(c.name));
    const speaker = text(living[0]?.name) || 'Tu grupo';
    const pickedThread = threads.find(t => t.hasAnchor) ?? threads.find(t => t.urgent) ?? threads[0];
    const target = pickedThread.milestones.find(m => m.anchor === true)
        ?? pickedThread.milestones.find(m => text(m?.asks?.place) && text(m.asks.place).toLowerCase() !== text(here).toLowerCase())
        ?? pickedThread.milestones[0];
    if (!target) return null;

    const place = text(target?.asks?.place);
    const hint = text(target.hint) || text(target.title);
    const line = place
        ? `${speaker}: «Si no sabéis por dónde tirar, deberíamos acercarnos a ${place}: ${hint.replace(/\.$/, '')}.»`
        : `${speaker}: «Podríamos retomar esto: ${hint.replace(/\.$/, '')}.»`;

    return {
        speaker,
        threadId: pickedThread.id,
        place,
        milestoneId: text(target.id),
        line,
    };
}
