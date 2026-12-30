/**
 * Progresión de Gremio y Rangos de Aventurero `F → E → D → C → B → A → S` (Oleada G1).
 *
 * Modela la escala clásica de gremios de fantasía (Porcelana → Oro):
 * - Inicio humilde en Rango F (Porcelana) con encargos de tutorial orgánico.
 * - Puntuación por encargos con rendimientos decrecientes si se repiten trabajos muy inferiores
 *   y bono arriesgado (+40 %) en encargos de un rango superior.
 * - Ventana inteligente de rangos `[rango - 1, rango, rango + 1]` para que un Rango A no reciba
 *   encargos de madera junto al puerto.
 * - Bloqueo en el umbral hasta superar el **Examen Sellado de Cambio de Rango**.
 *
 * Puro y determinista: sin DOM ni guardado.
 */

/** Los 7 rangos de aventurero del gremio, de menos a más. */
export const ADVENTURER_RANKS = Object.freeze([
    {
        id: 'F',
        material: 'Porcelana',
        title: 'Recién llegados',
        label: 'Porcelana · Recién llegados',
        minPoints: 0,
        reward: [8, 18],
        points: [20, 35],
        discount: 0,
        color: '#d6cfc2',
        icon: 'fa-seedling',
        tutorial: true,
        privileges: ['Encargos locales básicos junto al puerto'],
    },
    {
        id: 'E',
        material: 'Obsidiana',
        title: 'Iniciados',
        label: 'Obsidiana · Iniciados',
        minPoints: 100,
        reward: [20, 40],
        points: [40, 65],
        discount: 0,
        color: '#94a3b8',
        icon: 'fa-compass',
        tutorial: true,
        privileges: ['Mercenarios básicos', 'Encargos entre aldeas vecinas'],
    },
    {
        id: 'D',
        material: 'Acero',
        title: 'Batidores',
        label: 'Acero · Batidores',
        minPoints: 300,
        reward: [45, 85],
        points: [70, 110],
        discount: 0.05,
        color: '#cbd5e1',
        icon: 'fa-shield-halved',
        tutorial: false,
        privileges: ['−5 % en posadas y establos', 'Encargos de ruinas y cuevas del Overworld'],
    },
    {
        id: 'C',
        material: 'Zafiro',
        title: 'Veteranos',
        label: 'Zafiro · Veteranos',
        minPoints: 650,
        reward: [90, 160],
        points: [120, 180],
        discount: 0.10,
        color: '#60a5fa',
        icon: 'fa-gem',
        tutorial: false,
        privileges: ['−10 % en tienda y forja', 'Contratos de facción y órdenes'],
    },
    {
        id: 'B',
        material: 'Rubí',
        title: 'Campeones',
        label: 'Rubí · Campeones',
        minPoints: 1200,
        reward: [180, 320],
        points: [200, 300],
        discount: 0.10,
        color: '#f87171',
        icon: 'fa-fire',
        tutorial: false,
        privileges: ['Acceso a guaridas de Alfa', 'Mercenarios veteranos'],
    },
    {
        id: 'A',
        material: 'Plata',
        title: 'Maestros',
        label: 'Plata · Maestros',
        minPoints: 2100,
        reward: [350, 550],
        points: [320, 450],
        discount: 0.15,
        color: '#e2e8f0',
        icon: 'fa-crown',
        tutorial: false,
        privileges: ['−15 % en servicios del pueblo', 'Cazas élite multifase y Abismo profundo'],
    },
    {
        id: 'S',
        material: 'Oro',
        title: 'Leyendas',
        label: 'Oro · Leyendas',
        minPoints: 3500,
        reward: [600, 1200],
        points: [500, 800],
        discount: 0.20,
        color: '#fbbf24',
        icon: 'fa-star',
        tutorial: false,
        privileges: ['−20 % en servicios', 'Encargos reales y calamidades legendarias'],
    },
]);

/** Los 6 exámenes sellados de cambio de rango (F→E hasta A→S). */
export const RANK_EXAMS = Object.freeze([
    {
        id: 'exam-E',
        fromRank: 'F',
        toRank: 'E',
        title: 'Prueba de Campo: Chapas de Obsidiana',
        summary: 'Despejad un pequeño foco de alimañas y saqueadores cerca del puerto y entregad la señal de prueba al gremio.',
        objectiveKind: 'hunt',
        cr: 1,
        goldReward: 30,
        supervisor: 'Brunilda',
        badgeQuote: 'Ya no sois simples recaderos: lleváis la chapa de Obsidiana con mérito.',
    },
    {
        id: 'exam-D',
        fromRank: 'E',
        toRank: 'D',
        title: 'La Patrulla Perdida',
        summary: 'Explorad una ruina o cueva cercana en el Overworld, derrotad la amenaza y regresad con el informe sellado.',
        objectiveKind: 'explore',
        cr: 2,
        goldReward: 65,
        supervisor: 'Brunilda',
        badgeQuote: 'El Acero se gana lejos de la muralla. Bienvenidos a los Batidores.',
    },
    {
        id: 'exam-C',
        fromRank: 'D',
        toRank: 'C',
        title: 'Asalto a la Guarida',
        summary: 'Desmantelad un campamento organizado de bandidos con su cabecilla antes de que corte las rutas comerciales.',
        objectiveKind: 'hunt',
        cr: 4,
        goldReward: 140,
        supervisor: 'Brunilda',
        badgeQuote: 'Pocas compañías resisten un golpe así. El Zafiro brilla en vuestras chapas.',
    },
    {
        id: 'exam-B',
        fromRank: 'C',
        toRank: 'B',
        title: 'Caza del Alfa Territorial',
        summary: 'Rastread y abatid al depredador alfa que aterroriza la comarca.',
        objectiveKind: 'boss',
        cr: 6,
        goldReward: 260,
        supervisor: 'Brunilda',
        badgeQuote: 'Las aldeas dormirán tranquilas esta noche. Sois campeones de Rubí.',
    },
    {
        id: 'exam-A',
        fromRank: 'B',
        toRank: 'A',
        title: 'Crisis de la Comarca',
        summary: 'Superad un contrato élite multifase con giro narrativo y proteged el corazón del reino.',
        objectiveKind: 'elite',
        cr: 9,
        goldReward: 480,
        supervisor: 'Brunilda',
        badgeQuote: 'Vuestro nombre ya viaja más deprisa que las cartas. Maestros de Plata.',
    },
    {
        id: 'exam-S',
        fromRank: 'A',
        toRank: 'S',
        title: 'La Prueba de Leyenda',
        summary: 'Derrotad una calamidad legendaria capaz de arrasar una región entera.',
        objectiveKind: 'legendary',
        cr: 13,
        goldReward: 1000,
        supervisor: 'Brunilda',
        badgeQuote: 'El Oro no se compra ni se pide: se forja haciendo historia. Leyendas del Gremio.',
    },
]);

/**
 * Índice numérico de un rango de aventurero (F = 0, S = 6), o -1 si no existe.
 *
 * @param {string} rankId
 * @returns {number}
 */
export function adventurerRankIndex(rankId) {
    const clean = String(rankId ?? '').trim().toUpperCase();
    return ADVENTURER_RANKS.findIndex(r => r.id === clean);
}

/**
 * Especificación de un rango por su id (por defecto F).
 *
 * @param {string} rankId
 */
export function adventurerRankSpec(rankId) {
    const idx = adventurerRankIndex(rankId);
    return ADVENTURER_RANKS[idx >= 0 ? idx : 0];
}

/**
 * Normaliza el estado persistido de progresión del gremio.
 *
 * @param {any} raw
 * @returns {{rank: string, points: number, completedContracts: number, examsPassed: string[], activeExam: string|null, activeExamCleared: boolean, activeNotice: any, history: Array<{title: string, rank: string, points: number}>}}
 */
export function normalizeGuildProgression(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rankIdx = adventurerRankIndex(src.rank);
    const rank = rankIdx >= 0 ? ADVENTURER_RANKS[rankIdx].id : 'F';
    const points = Math.max(0, Math.floor(Number(src.points) || 0));
    const completedContracts = Math.max(0, Math.floor(Number(src.completedContracts) || 0));
    const examsPassed = Array.isArray(src.examsPassed)
        ? [...new Set(src.examsPassed.map((/** @type {any} */ x) => String(x ?? '').trim().toUpperCase()).filter(Boolean))]
        : [];
    const activeExam = src.activeExam ? String(src.activeExam) : null;
    const activeExamCleared = Boolean(activeExam && src.activeExamCleared);
    const activeNotice = src.activeNotice && typeof src.activeNotice === 'object' ? { ...src.activeNotice } : null;
    const history = Array.isArray(src.history)
        ? src.history.filter((/** @type {any} */ h) => h && typeof h === 'object').slice(-20)
        : [];
    return { rank, points, completedContracts, examsPassed, activeExam, activeExamCleared, activeNotice, history };
}

/**
 * Ventana inteligente de rangos que muestra el tablón para evitar encargos absurdos.
 * Ejemplo: F → ['F', 'E'], D → ['E', 'D', 'C'], A → ['B', 'A', 'S'], S → ['A', 'S'].
 *
 * @param {string} rankId
 * @returns {string[]}
 */
export function allowedNoticeRanksFor(rankId) {
    const idx = Math.max(0, adventurerRankIndex(rankId));
    const min = Math.max(0, idx - 1);
    const max = Math.min(ADVENTURER_RANKS.length - 1, idx + 1);
    return ADVENTURER_RANKS.slice(min, max + 1).map(r => r.id);
}

/**
 * Busca el examen sellado correspondiente al ascenso desde `currentRank` al siguiente rango.
 *
 * @param {string} currentRank
 */
export function nextExamForRank(currentRank) {
    const clean = String(currentRank ?? 'F').trim().toUpperCase();
    return RANK_EXAMS.find(exam => exam.fromRank === clean) ?? null;
}

/**
 * Calcula los puntos finales de un encargo con bono arriesgado, bonos tácticos y
 * rendimientos decrecientes si es de rango inferior.
 *
 * @param {Object} input
 * @param {string} input.currentRank
 * @param {string} input.contractRank
 * @param {number} input.basePoints
 * @param {boolean} [input.fastBonus]
 * @param {boolean} [input.noDowns]
 * @param {boolean} [input.optionalDone]
 * @returns {number}
 */
export function calculateContractPoints({
    currentRank, contractRank, basePoints, fastBonus = false, noDowns = false, optionalDone = false,
}) {
    const base = Math.max(0, Math.round(Number(basePoints) || 0));
    if (base === 0) return 0;
    const diff = adventurerRankIndex(contractRank) - adventurerRankIndex(currentRank);
    let mult = 1.0;
    if (diff >= 1) mult = 1.4;
    else if (diff === -1) mult = 0.5;
    else if (diff <= -2) mult = 0.1;

    if (fastBonus || optionalDone) mult += 0.25;
    if (noDowns) mult += 0.15;
    return Math.max(1, Math.round(base * mult));
}

/**
 * Vista resumida lista para la UI del Gremio, HUD o ficha del grupo.
 *
 * @param {any} raw
 */
export function rankProgressionView(raw) {
    const state = normalizeGuildProgression(raw);
    const idx = adventurerRankIndex(state.rank);
    const spec = ADVENTURER_RANKS[idx];
    const nextSpec = ADVENTURER_RANKS[idx + 1] ?? null;
    const pendingExam = nextSpec ? nextExamForRank(state.rank) : null;
    const nextThreshold = nextSpec ? nextSpec.minPoints : spec.minPoints;
    const pointsToNext = nextSpec ? Math.max(0, nextThreshold - state.points) : 0;
    const examReady = Boolean(nextSpec && state.points >= nextThreshold);
    const span = nextSpec ? Math.max(1, nextThreshold - spec.minPoints) : 1;
    const pct = nextSpec
        ? Math.max(0, Math.min(100, Math.round(((state.points - spec.minPoints) / span) * 100)))
        : 100;

    const summaryLine = nextSpec
        ? examReady
            ? `Rango ${spec.id} · ${spec.material} · ${state.points}/${nextThreshold} pts · ¡Examen de Ascenso ${nextSpec.id} disponible!`
            : `Rango ${spec.id} · ${spec.material} · ${state.points}/${nextThreshold} pts (${pointsToNext} pts para Examen ${nextSpec.id})`
        : `Rango ${spec.id} · ${spec.material} · ${state.points} pts · Rango máximo alcanzado`;

    return {
        rank: state.rank,
        spec,
        nextSpec,
        points: state.points,
        nextThreshold,
        pointsToNext,
        pct,
        examReady,
        pendingExam: examReady ? pendingExam : null,
        activeExam: state.activeExam,
        activeExamCleared: Boolean(state.activeExamCleared),
        allowedNoticeRanks: allowedNoticeRanksFor(state.rank),
        discount: spec.discount,
        privileges: [...spec.privileges],
        summaryLine,
    };
}

/**
 * Suma puntos al completar un encargo y detecta si se desbloquea el Examen de Ascenso.
 * Nunca asciende automáticamente: el rango queda bloqueado hasta superar el examen.
 *
 * @param {any} raw
 * @param {Object} input
 * @param {string} input.contractRank
 * @param {number} input.basePoints
 * @param {string} [input.title]
 * @param {boolean} [input.fastBonus]
 * @param {boolean} [input.noDowns]
 * @param {boolean} [input.optionalDone]
 */
export function awardGuildPoints(raw, {
    contractRank, basePoints, title = 'Encargo completado', fastBonus = false, noDowns = false, optionalDone = false,
}) {
    const before = rankProgressionView(raw);
    const state = normalizeGuildProgression(raw);
    const gained = calculateContractPoints({
        currentRank: state.rank,
        contractRank,
        basePoints,
        fastBonus,
        noDowns,
        optionalDone,
    });
    state.points += gained;
    state.completedContracts += 1;
    state.history = [
        ...state.history,
        { title: String(title || 'Encargo').trim(), rank: String(contractRank || state.rank).toUpperCase(), points: gained },
    ].slice(-20);

    const after = rankProgressionView(state);
    const justUnlockedExam = !before.examReady && after.examReady;
    const line = justUnlockedExam && after.pendingExam
        ? `+${gained} pts de gremio (${state.points} total). ¡Ya podéis aceptar el examen «${after.pendingExam.title}» para ascender a Rango ${after.nextSpec?.id}!`
        : `+${gained} pts de gremio (${after.summaryLine}).`;

    return {
        state,
        gained,
        examReady: after.examReady,
        justUnlockedExam,
        pendingExam: after.pendingExam,
        line,
    };
}

/**
 * Marca el Examen Sellado de Ascenso como en curso si el grupo ya cumple el umbral de puntos.
 *
 * @param {any} raw
 */
const EXAM_ENCOUNTERS = /** @type {Record<string, {biome: string, count: number, foeName: string, boss: boolean, legendary: boolean, damage: string}>} */ ({
    'exam-E': { biome: 'bosque', count: 2, foeName: 'Cabecilla de saqueadores', boss: false, legendary: false, damage: '1d6+2' },
    'exam-D': { biome: 'cripta', count: 2, foeName: 'Centinela de las ruinas', boss: false, legendary: false, damage: '1d8+2' },
    'exam-C': { biome: 'bosque', count: 2, foeName: 'Capitán bandido', boss: true, legendary: false, damage: '1d10+3' },
    'exam-B': { biome: 'montana', count: 1, foeName: 'Depredador Alfa Territorial', boss: true, legendary: false, damage: '2d8+4' },
    'exam-A': { biome: 'cripta', count: 1, foeName: 'Cazador Renegado Élite', boss: true, legendary: true, damage: '2d10+5' },
    'exam-S': { biome: 'montana', count: 1, foeName: 'Calamidad de las Tierras Altas', boss: true, legendary: true, damage: '3d8+6' },
});

/**
 * Especificación de combate curada para cada uno de los 6 exámenes sellados (`exam-E`..`exam-S`).
 *
 * @param {any} exam
 */
export function examEncounterSpec(exam) {
    const id = String(exam?.id || 'exam-E');
    const cr = Math.max(1, Number(exam?.cr) || 1);
    const meta = EXAM_ENCOUNTERS[id] ?? EXAM_ENCOUNTERS['exam-E'];
    return {
        arenaName: `Examen: ${String(exam?.title || 'Prueba de Ascenso')}`,
        biome: meta.biome,
        count: meta.count,
        template: {
            id: `guild-${id}`,
            name: meta.foeName,
            cr,
            maxHp: Math.round((meta.boss ? 42 : 18) + cr * (meta.boss ? 12 : 6)),
            armorClass: Math.min(22, 11 + Math.floor(cr / 2)),
            attackBonus: Math.min(14, 3 + Math.floor(cr * 0.65)),
            damage: meta.damage,
            boss: meta.boss,
            legendary: meta.legendary,
        },
    };
}

/**
 * Marca el Examen Sellado en curso como superado tras vencer su combate en arena.
 *
 * @param {any} raw
 * @param {{arenaName?: string}} [context]
 */
export function markRankExamCleared(raw, { arenaName = '' } = {}) {
    const state = normalizeGuildProgression(raw);
    if (!state.activeExam || state.activeExamCleared) {
        return { state, cleared: false, exam: null, line: '' };
    }
    const exam = RANK_EXAMS.find(e => e.id === state.activeExam) ?? null;
    if (!exam) return { state, cleared: false, exam: null, line: '' };
    const arena = String(arenaName || '').trim().toLowerCase();
    if (arena && !arena.includes('examen:') && !arena.includes(exam.title.toLowerCase())) {
        return { state, cleared: false, exam, line: '' };
    }
    state.activeExamCleared = true;
    return {
        state,
        cleared: true,
        exam,
        line: `¡Habéis superado la prueba «${exam.title}»! Regresad al Tablón de anuncios para celebrar vuestro ascenso a Rango ${exam.toRank}.`,
    };
}

export function startRankExam(raw) {
    const state = normalizeGuildProgression(raw);
    const view = rankProgressionView(state);
    if (!view.examReady || !view.pendingExam) {
        return { ok: false, state, exam: null, line: 'Aún no tenéis puntos suficientes para el Examen de Ascenso.' };
    }
    state.activeExam = view.pendingExam.id;
    state.activeExamCleared = false;
    return {
        ok: true,
        state,
        exam: view.pendingExam,
        line: `Aceptáis el examen sellado «${view.pendingExam.title}» para ascender a Rango ${view.pendingExam.toRank}.`,
    };
}

/**
 * Completa el Examen de Ascenso pendiente, otorga la nueva chapa y devuelve la recompensa.
 *
 * @param {any} raw
 */
export function completeRankExam(raw) {
    const state = normalizeGuildProgression(raw);
    const view = rankProgressionView(state);
    if (!view.examReady || !view.pendingExam) {
        return { ok: false, state, promotedTo: null, spec: view.spec, goldReward: 0, ceremonyLine: 'No hay ningún examen de ascenso listo para entregar.' };
    }
    const exam = view.pendingExam;
    const newSpec = adventurerRankSpec(exam.toRank);
    state.rank = exam.toRank;
    state.activeExam = null;
    state.activeExamCleared = false;
    if (!state.examsPassed.includes(exam.toRank)) {
        state.examsPassed = [...state.examsPassed, exam.toRank];
    }
    const ceremonyLine = `¡Ascenso a Rango ${newSpec.id} (${newSpec.material} · ${newSpec.title})! ${exam.supervisor}: «${exam.badgeQuote}» (+${exam.goldReward} de oro)`;
    return {
        ok: true,
        state,
        promotedTo: exam.toRank,
        spec: newSpec,
        goldReward: exam.goldReward,
        ceremonyLine,
    };
}
