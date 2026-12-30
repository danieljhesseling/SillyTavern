/**
 * Oleada C6 (wiki/ROADMAP_TABLEROS_COMBATE.md) — Director de encuentros, objetivos variados,
 * velocidad de combate y resumen táctico post-combate.
 *
 * Puro y determinista: no muta estado global ni usa servicios externos.
 */

import { createSeededRandom } from './seeded-random.js';

/** Los 6 objetivos tácticos procedurales (iconos Font Awesome Free). */
export const TACTICAL_OBJECTIVES = {
    exterminio: {
        id: 'exterminio',
        label: 'Exterminio',
        icon: 'fa-khanda',
        maxRounds: 0,
        description: 'Derrota a todos los enemigos del tablero.',
    },
    romper_ritual: {
        id: 'romper_ritual',
        label: 'Romper el ritual',
        icon: 'fa-gem',
        maxRounds: 5,
        description: 'Destruye los focos arcanos antes de que acabe el plazo.',
    },
    defender_oleadas: {
        id: 'defender_oleadas',
        label: 'Defender posición',
        icon: 'fa-shield-halved',
        maxRounds: 4,
        description: 'Aguanta vivo durante 4 rondas frente a las oleadas.',
    },
    emboscada_escape: {
        id: 'emboscada_escape',
        label: 'Emboscada',
        icon: 'fa-person-running',
        maxRounds: 6,
        description: 'Alcanza la salida o elimina al líder enemigo.',
    },
    escolta_rescate: {
        id: 'escolta_rescate',
        label: 'Rescate',
        icon: 'fa-heart-pulse',
        maxRounds: 6,
        description: 'Protege al aliado vulnerable hasta asegurar la zona.',
    },
    caza_jefe: {
        id: 'caza_jefe',
        label: 'Caza de jefe',
        icon: 'fa-crown',
        maxRounds: 0,
        description: 'Abate al jefe de la guarida vigilando sus ataques telegrafiados.',
    },
};

/** Velocidades de ritmo de turno enemigo. */
export const COMBAT_SPEEDS = { normal: 1, fast: 2 };

/**
 * Normaliza el multiplicador de velocidad de combate (`1` o `2`).
 * @param {any} raw
 * @returns {1|2}
 */
export function combatSpeedMultiplier(raw) {
    return Number(raw) >= 2 || String(raw).toLowerCase() === 'fast' ? 2 : 1;
}

const DIFF_MULT = {
    facil: 0.5,
    normal: 0.85,
    dificil: 1.2,
    mortal: 1.6,
};

/**
 * Infiere un rol táctico legible para una plantilla del bestiario.
 * @param {any} tpl
 * @returns {'tanque'|'tirador'|'lanzador'|'lider'|'escaramuzador'}
 */
function inferRole(tpl) {
    if (tpl?.role) return tpl.role;
    if (tpl?.boss) return 'lider';
    const text = `${String(tpl?.name ?? '')} ${String(tpl?.description ?? '')}`.toLowerCase();
    if (/mago|bruj|clérig|clerig|chaman|chamán|hechicer|cultist/.test(text)) return 'lanzador';
    if (/arquer|ballest|tirador|cazador|honda|skirmisher/.test(text) || Number(tpl?.attackRangeFeet) > 10) return 'tirador';
    if (/capitan|capitán|jefe|lider|líder|alfa|señor/.test(text)) return 'lider';
    if (/guardi|caballer|escud|trol|ogro|bruto|tanque/.test(text)) return 'tanque';
    return 'escaramuzador';
}

/**
 * Compone un escuadrón equilibrado por presupuesto de CR combinando distintos roles cuando
 * hay al menos 2 candidatos en el bestiario.
 *
 * @param {Object} [input]
 * @param {any[]} [input.bestiary]
 * @param {number} [input.partyLevel]
 * @param {number} [input.partySize]
 * @param {'facil'|'normal'|'dificil'|'mortal'} [input.difficulty]
 * @param {string} [input.seed]
 * @param {string} [input.biome]
 * @param {string} [input.objective]
 */
export function composeEncounterSquad({
    bestiary = [],
    partyLevel = 1,
    partySize = 2,
    difficulty = 'normal',
    seed = 'squad',
    biome = '',
    objective = 'exterminio',
} = {}) {
    void biome;
    const lvl = Math.max(1, Number(partyLevel) || 1);
    const size = Math.max(1, Number(partySize) || 1);
    const mult = DIFF_MULT[difficulty] ?? DIFF_MULT.normal;
    const budgetCr = Math.max(1, Math.round(lvl * size * mult * 10) / 10);
    const rng = createSeededRandom(`${String(seed || 'squad')}:${objective}:${difficulty}`);

    const pool = (Array.isArray(bestiary) ? bestiary : []).filter(t => t && (t.name || t.id));
    if (pool.length === 0) {
        return { members: [], totalCr: 0, budgetCr, rolesSummary: '', isBoss: objective === 'caza_jefe' };
    }

    const annotated = pool.map(tpl => ({
        tpl,
        cr: Math.max(0.25, Number(tpl.cr) || 1),
        role: inferRole(tpl),
    }));

    /** @type {Array<{tpl: any, cr: number, role: string}>} */
    const picked = [];
    let totalCr = 0;

    if (objective === 'caza_jefe') {
        const bossCandidates = [...annotated].sort((a, b) => b.cr - a.cr);
        const boss = bossCandidates[0];
        picked.push(boss);
        totalCr += boss.cr;
    }

    const desiredRoles = ['tanque', 'tirador', 'lanzador', 'escaramuzador', 'lider'];
    const maxUnits = Math.min(6, Math.max(2, size + 2));

    // Primera pasada: diversidad de roles.
    for (const role of desiredRoles) {
        if (picked.length >= maxUnits || totalCr >= budgetCr) break;
        const matches = annotated.filter(a => a.role === role && a.cr <= Math.max(1, budgetCr - totalCr + 0.5));
        if (matches.length === 0) continue;
        const choice = matches[Math.floor(rng() * matches.length) % matches.length];
        picked.push(choice);
        totalCr = Math.round((totalCr + choice.cr) * 100) / 100;
    }

    // Relleno hasta presupuesto CR (evitando superar demasiado).
    let guard = 0;
    while (picked.length < maxUnits && totalCr < budgetCr && guard < 12) {
        guard++;
        const affordable = annotated.filter(a => totalCr + a.cr <= budgetCr + 0.5);
        const candidates = affordable.length > 0 ? affordable : [...annotated].sort((a, b) => a.cr - b.cr).slice(0, 1);
        const choice = candidates[Math.floor(rng() * candidates.length) % candidates.length];
        picked.push(choice);
        totalCr = Math.round((totalCr + choice.cr) * 100) / 100;
    }

    /** @type {Record<string, number>} */
    const roleCounts = {};
    for (const p of picked) roleCounts[p.role] = (roleCounts[p.role] || 0) + 1;
    const rolesSummary = Object.entries(roleCounts).map(([r, n]) => `${n} ${r}`).join(', ');
    const isBoss = objective === 'caza_jefe' || picked.some(p => p.role === 'lider' || Boolean(p.tpl?.boss));

    return {
        members: picked.map(p => ({ ...p.tpl, role: p.role, cr: p.cr })),
        totalCr,
        budgetCr,
        rolesSummary,
        isBoss,
    };
}

/**
 * Elige un objetivo táctico coherente con el bioma y contexto del encuentro.
 * @param {{biome?: string, cr?: number, isBoss?: boolean, context?: string, seed?: string}} [input]
 */
export function selectEncounterObjective({
    biome = '',
    cr = 2,
    isBoss = false,
    context = 'overworld',
    seed = 'obj',
} = {}) {
    if (isBoss) return { ...TACTICAL_OBJECTIVES.caza_jefe };
    const rng = createSeededRandom(`${String(seed || 'obj')}:${context}:${biome}:${cr}`);
    const raw = String(biome ?? '').toLowerCase();
    const r = rng();
    if (/cripta|ruina|torre|templo/.test(raw) && r < 0.45) return { ...TACTICAL_OBJECTIVES.romper_ritual };
    if (/campamento|camino|bosque/.test(raw) && r < 0.25) return { ...TACTICAL_OBJECTIVES.emboscada_escape };
    if (context === 'tablon' && r < 0.3) return { ...TACTICAL_OBJECTIVES.escolta_rescate };
    if (r < 0.22) return { ...TACTICAL_OBJECTIVES.defender_oleadas };
    return { ...TACTICAL_OBJECTIVES.exterminio };
}

/**
 * Evalúa el progreso actual del objetivo táctico.
 *
 * @param {{objective: any, round?: number, enemies?: any[], party?: any[], escapedIds?: string[], protectedAlive?: boolean}} input
 */
export function evaluateObjectiveProgress({
    objective,
    round = 1,
    enemies = [],
    party = [],
    escapedIds = [],
    protectedAlive = true,
}) {
    const obj = objective && objective.id ? objective : TACTICAL_OBJECTIVES.exterminio;
    const aliveEnemies = (Array.isArray(enemies) ? enemies : []).filter(e => e && (Number(e.currentHp ?? e.hp) || 0) > 0);
    const aliveParty = (Array.isArray(party) ? party : []).filter(m => m && !m.dead && (Number(m.hp) || 0) > 0);
    const maxR = Number(obj.maxRounds) || 0;
    const r = Math.max(1, Math.trunc(Number(round) || 1));

    if (aliveParty.length === 0) {
        return { status: 'defeat', headline: `${obj.label}: derrota`, detail: 'Todo el grupo ha caído.', progressText: `Ronda ${r}` };
    }
    if (obj.id === 'escolta_rescate' && !protectedAlive) {
        return { status: 'defeat', headline: `${obj.label}: derrota`, detail: 'El aliado protegido ha caído.', progressText: `Ronda ${r}` };
    }
    if (obj.id === 'romper_ritual') {
        const crystals = aliveEnemies.filter(e => String(e.profile || '') === 'object');
        if (crystals.length === 0) {
            return { status: 'victory', headline: `${obj.label}: ¡ritual roto!`, detail: 'Todos los focos arcanos fueron destruidos.', progressText: `Ronda ${r}/${maxR}` };
        }
        if (maxR > 0 && r > maxR) {
            return { status: 'defeat', headline: `${obj.label}: fracaso`, detail: 'El ritual se completó antes de tiempo.', progressText: `Ronda ${r}/${maxR}` };
        }
        return { status: 'ongoing', headline: obj.label, detail: `Focos restantes: ${crystals.length}`, progressText: `Ronda ${r}/${maxR}` };
    }
    if (obj.id === 'defender_oleadas') {
        if (aliveEnemies.length === 0 || (maxR > 0 && r > maxR)) {
            return { status: 'victory', headline: `${obj.label}: ¡posición asegurada!`, detail: 'Habéis resistido el asalto.', progressText: `Ronda ${Math.min(r, maxR)}/${maxR}` };
        }
        return { status: 'ongoing', headline: obj.label, detail: `Aguanta hasta la ronda ${maxR}`, progressText: `Ronda ${r}/${maxR}` };
    }
    if (obj.id === 'emboscada_escape') {
        const leaderDown = !aliveEnemies.some(e => e.boss || e.role === 'lider');
        if (aliveEnemies.length === 0 || leaderDown || (Array.isArray(escapedIds) && escapedIds.length >= aliveParty.length)) {
            return { status: 'victory', headline: `${obj.label}: ¡logrado!`, detail: 'Escapasteis o abatisteis al líder.', progressText: `Ronda ${r}${maxR ? `/${maxR}` : ''}` };
        }
        return { status: 'ongoing', headline: obj.label, detail: 'Llega a la salida o abate al líder', progressText: `Ronda ${r}${maxR ? `/${maxR}` : ''}` };
    }
    if (aliveEnemies.length === 0) {
        return { status: 'victory', headline: `${obj.label}: ¡victoria!`, detail: 'Zona despejada.', progressText: `Ronda ${r}` };
    }
    return {
        status: 'ongoing',
        headline: obj.label,
        detail: `Enemigos activos: ${aliveEnemies.length}`,
        progressText: maxR > 0 ? `Ronda ${r}/${maxR}` : `Ronda ${r}`,
    };
}

/**
 * Construye el informe táctico post-combate (MVP, daño total, críticos, combos elementales).
 *
 * @param {Object} [input]
 * @param {Record<string, any>} [input.tally]
 * @param {any[]} [input.party]
 * @param {any[]} [input.enemies]
 * @param {number} [input.rounds]
 * @param {any} [input.objective]
 * @param {number} [input.combosTriggered]
 * @param {string} [input.lootSummary]
 */
export function buildPostCombatReport({
    tally = {},
    party = [],
    enemies = [],
    rounds = 1,
    objective = null,
    combosTriggered = 0,
    lootSummary = '',
} = {}) {
    void enemies;
    const rows = (Array.isArray(party) ? party : []).map(m => {
        const key = String(m?.id ?? m?.name ?? '');
        const rec = tally?.[key] ?? tally?.[String(m?.name ?? '')] ?? {};
        const dealt = Math.max(0, Number(rec.dealt ?? rec.damageDealt ?? 0));
        const crits = Math.max(0, Number(rec.crits ?? 0));
        const kills = Math.max(0, Number(rec.kills ?? 0));
        return { name: String(m?.name ?? 'Héroe'), dealt, crits, kills };
    });
    rows.sort((a, b) => b.dealt - a.dealt || b.kills - a.kills || b.crits - a.crits);

    const totalDamage = rows.reduce((s, r) => s + r.dealt, 0);
    const totalCrits = rows.reduce((s, r) => s + r.crits, 0);
    const mvp = rows[0] ?? { name: '—', dealt: 0 };
    const safeRounds = Math.max(1, Math.trunc(Number(rounds) || 1));
    const safeCombos = Math.max(0, Math.trunc(Number(combosTriggered) || 0));
    const objectiveLabel = String(objective?.label || 'Exterminio');

    const parts = [
        `Objetivo: ${objectiveLabel}`,
        `Rondas: ${safeRounds}`,
        `MVP: ${mvp.name} (${mvp.dealt} daño)`,
    ];
    if (totalCrits > 0) parts.push(`Críticos: ${totalCrits}`);
    if (safeCombos > 0) parts.push(`Combos elementales: ${safeCombos}`);
    if (lootSummary) parts.push(`Botín: ${lootSummary}`);

    return {
        mvpName: mvp.name,
        mvpDamage: mvp.dealt,
        totalDamage,
        totalCrits,
        rounds: safeRounds,
        combosTriggered: safeCombos,
        objectiveLabel,
        rows,
        summaryLine: parts.join(' · '),
    };
}
