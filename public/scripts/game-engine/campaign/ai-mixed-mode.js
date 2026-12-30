/**
 * Capa Opcional de IA Mixta (Pilar M10 / Fase 6 · `ai-mixed-mode.js`).
 *
 * Mantiene el motor determinista como autoridad única (**0 tokens** en modo un jugador/offline):
 * - **M10.1 · Tope de gasto visible (`I2`, `I4`):** control de tokens y coste USD por sesión con
 *   aviso al 80 % y repliegue automático al modo `motor` al superar el límite.
 * - **M10.2 · Árbitro determinista de acción libre (`intents.js` + `growth.js`):** detecta la
 *   intención del jugador, resuelve la tirada en local y genera un prompt mínimo acotado.
 * - **M10.3 · Enriquecimiento asistido opcional:** permite pulir solo texto narrativo seguro sin
 *   tocar jamás campos mecánicos (`id`, `hp`, `ac`, `cr`, `level`, `stats`, `items`, `routes`, `flags`).
 *
 * Puro: sin DOM, red ni guardado directo.
 */

import { intentSkills } from './intents.js';
import { rollCheck, DEFAULT_DC } from '../rules/checks.js';
import { roughTokens } from '../cost/prompt-meter.js';

/** M10.1 · Presupuesto por defecto de una sesión en modo Mixto. */
export const DEFAULT_TOKEN_BUDGET = Object.freeze({
    maxTokensPerSession: 20000,
    maxCostUsd: 0.25,
    warnRatio: 0.8,
    usedTokens: 0,
    spentUsd: 0,
    calls: 0,
});

/** Campos exclusivamente narrativos que una sugerencia de IA puede enriquecer. */
const SAFE_FLAVOR_FIELDS = Object.freeze(['description', 'flavor', 'greeting', 'rumor']);

/** Patrón para detectar intención de exploración/descubrimiento de lugares nuevos (`growth.js`). */
const DISCOVERY_WORDS = /\b(exploro|busco un sitio|investigo los alrededores|nuevo lugar|descubrir|explorar|otear el camino)/i;

/** @param {any} n @param {number} fallback */
function nonNeg(n, fallback) {
    const v = Number(n);
    return Number.isFinite(v) && v >= 0 ? v : fallback;
}

/**
 * Normaliza el estado de presupuesto de IA Mixta.
 *
 * @param {any} raw
 */
export function normalizeAiBudget(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const warnRatio = Number(src.warnRatio);
    return {
        maxTokensPerSession: Math.max(100, Math.floor(nonNeg(src.maxTokensPerSession, DEFAULT_TOKEN_BUDGET.maxTokensPerSession))),
        maxCostUsd: Number(nonNeg(src.maxCostUsd, DEFAULT_TOKEN_BUDGET.maxCostUsd).toFixed(4)),
        warnRatio: Number.isFinite(warnRatio) && warnRatio > 0 && warnRatio < 1 ? warnRatio : DEFAULT_TOKEN_BUDGET.warnRatio,
        usedTokens: Math.floor(nonNeg(src.usedTokens, 0)),
        spentUsd: Number(nonNeg(src.spentUsd, 0).toFixed(6)),
        calls: Math.floor(nonNeg(src.calls, 0)),
    };
}

/**
 * Registra el consumo de una llamada de IA y decide si el modo Mixto sigue permitido o repliega a `motor`.
 *
 * @param {any} rawBudget
 * @param {{promptTokens?: number, completionTokens?: number, costPer1kUsd?: number}} [usage]
 */
export function recordAiSpend(rawBudget, { promptTokens = 0, completionTokens = 0, costPer1kUsd = 0.002 } = {}) {
    const base = normalizeAiBudget(rawBudget);
    const addedTokens = Math.floor(nonNeg(promptTokens, 0)) + Math.floor(nonNeg(completionTokens, 0));
    const addedUsd = (addedTokens / 1000) * nonNeg(costPer1kUsd, 0.002);
    const budget = {
        ...base,
        usedTokens: base.usedTokens + addedTokens,
        spentUsd: Number((base.spentUsd + addedUsd).toFixed(6)),
        calls: base.calls + 1,
    };
    const tokenRatio = budget.maxTokensPerSession > 0 ? budget.usedTokens / budget.maxTokensPerSession : 0;
    const costRatio = budget.maxCostUsd > 0 ? budget.spentUsd / budget.maxCostUsd : 0;
    const ratio = Number(Math.max(tokenRatio, costRatio).toFixed(3));
    const exceeded = budget.usedTokens >= budget.maxTokensPerSession || (budget.maxCostUsd > 0 && budget.spentUsd >= budget.maxCostUsd);
    const warning = !exceeded && ratio >= budget.warnRatio;
    const fallbackMode = exceeded ? 'motor' : 'mixto';
    const pct = Math.min(999, Math.round(ratio * 100));
    const summary = exceeded
        ? `Tope alcanzado (${budget.usedTokens}/${budget.maxTokensPerSession} tok · \$${budget.spentUsd.toFixed(4)}): volviendo a modo Motor (0 tokens).`
        : warning
            ? `Aviso de gasto: ${pct}% usado (${budget.usedTokens}/${budget.maxTokensPerSession} tok · \$${budget.spentUsd.toFixed(4)}).`
            : `Modo Mixto: ${budget.usedTokens}/${budget.maxTokensPerSession} tok (${pct}%) · \$${budget.spentUsd.toFixed(4)}.`;
    return {
        budget,
        allowed: !exceeded,
        exceeded,
        warning,
        ratio,
        fallbackMode,
        summary,
    };
}

/**
 * M10.2 · Arbitra de forma determinista una acción libre escrita por el jugador.
 *
 * @param {Object} input
 * @param {string} input.text
 * @param {any} input.actor
 * @param {number} [input.dc]
 * @param {() => number} [input.random]
 */
export function arbitrateFreeAction({ text, actor, dc = DEFAULT_DC, random = Math.random }) {
    const clean = String(text ?? '').trim();
    if (!clean) {
        return {
            ok: false,
            text: '',
            skills: /** @type {string[]} */ ([]),
            primarySkill: '',
            roll: null,
            success: false,
            wantsDiscovery: false,
            mechanicalFact: 'No se indicó ninguna acción.',
        };
    }

    const wantsDiscovery = DISCOVERY_WORDS.test(clean);
    let skills = intentSkills(clean);
    if (skills.length === 0 && wantsDiscovery) {
        skills = ['perception', 'investigation'];
    }
    const primarySkill = skills[0] || '';
    const roll = primarySkill && actor
        ? rollCheck({
            member: actor,
            skill: primarySkill,
            dc,
            rollD20: () => 1 + Math.floor(random() * 20),
        })
        : null;

    const success = roll ? Boolean(roll.success) : true;
    const mechanicalFact = roll
        ? `${roll.said}${wantsDiscovery ? ' · Intención de explorar alrededores.' : ''}`
        : wantsDiscovery
            ? `Acción de exploración libre registrada (${clean.slice(0, 80)}).`
            : `Acción narrativa libre sin tirada requerida (${clean.slice(0, 80)}).`;

    return {
        ok: true,
        text: clean,
        skills,
        primarySkill,
        roll,
        success,
        wantsDiscovery,
        mechanicalFact,
    };
}

/**
 * Construye un prompt mínimo y acotado para que el modelo narre el hecho ya decidido por el motor.
 *
 * @param {{actionResult: any, sceneSummary?: string, maxWords?: number}} input
 */
export function buildConstrainedNarrationPrompt({ actionResult, sceneSummary = '', maxWords = 80 }) {
    const words = Math.max(20, Math.min(200, Math.floor(Number(maxWords) || 80)));
    const fact = String(actionResult?.mechanicalFact || 'Sin cambio mecánico.').trim();
    const scene = String(sceneSummary || '').trim().slice(0, 240);
    const prompt = [
        `Narra en español en máximo ${words} palabras.`,
        scene ? `Escena: ${scene}` : '',
        `Hecho ya resuelto por el motor (no lo alteres ni inventes tiradas, daño ni objetos): ${fact}`,
        actionResult?.text ? `Intento del jugador: ${String(actionResult.text).slice(0, 160)}` : '',
    ].filter(Boolean).join('\n');
    return {
        prompt,
        estimatedTokens: roughTokens(prompt),
        maxWords: words,
    };
}

/**
 * M10.3 · Enriquece únicamente campos narrativos seguros de una entidad sin tocar su estado mecánico.
 *
 * @param {any} entity
 * @param {any} suggestion
 * @param {{offlineOnly?: boolean, maxLen?: number}} [options]
 */
export function mergeAssistedFlavor(entity, suggestion, { offlineOnly = false, maxLen = 400 } = {}) {
    if (!entity || typeof entity !== 'object') return entity;
    if (offlineOnly || !suggestion || typeof suggestion !== 'object') return entity;

    const limit = Math.max(40, Math.min(800, Math.floor(Number(maxLen) || 400)));
    const next = { ...entity };
    for (const key of SAFE_FLAVOR_FIELDS) {
        if (typeof suggestion[key] === 'string' && suggestion[key].trim()) {
            next[key] = suggestion[key].trim().slice(0, limit);
        }
    }
    return next;
}
