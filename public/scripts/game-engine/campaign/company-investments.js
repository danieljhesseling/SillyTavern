/**
 * Inversiones de compañía y sumideros de oro de nivel alto (E9.3 + E10 de
 * wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * A niveles medios y altos el oro deja de tener dónde ir. Este módulo añade 5 inversiones de
 * prestigio que **no** alteran `BUILDINGS` ni `BUILDING_ORDER` de `guild.js`, guardándose en
 * `guild.investments` y pagándose del arca del gremio primero (`payPlan` de `guild-chest.js`).
 *
 * Puro: calcula ofertas, requisitos, compras y bonos acumulados.
 */

import { readGuild } from './guild.js';
import { payPlan } from './guild-chest.js';

/** Catálogo de inversiones de nivel medio-alto (500 a 2500 oro). */
export const COMPANY_INVESTMENTS = [
    {
        id: 'red_exploradores',
        label: 'Red de batidores',
        cost: 500,
        req: { stable: 1 },
        reqLabel: 'Establo nivel 1',
        effect: 'Reduce un 10 % la probabilidad de emboscada en viaje y mejora los avisos de ruta.',
        bonuses: { scoutBonus: 0.1 },
    },
    {
        id: 'carta_real',
        label: 'Carta de compañía',
        cost: 600,
        req: { renown: 8 },
        reqLabel: 'Renombre 8',
        effect: '+1 expedición simultánea y +15 % de paga en encargos entregados.',
        bonuses: { extraDispatch: 1, rewardBonus: 0.15 },
    },
    {
        id: 'taller_maestro',
        label: 'Taller de obra maestra',
        cost: 900,
        req: { forge: 2 },
        reqLabel: 'Forja nivel 2',
        effect: '15 % de descuento en la forja y capacidad para equipo maestro.',
        bonuses: { forgeDiscount: 0.15 },
    },
    {
        id: 'fuerte_gremio',
        label: 'Bastión de la compañía',
        cost: 1500,
        req: { renown: 15 },
        reqLabel: 'Renombre 15',
        effect: 'Alojamiento gratuito en la sede y +5 PG temporales al salir de viaje.',
        bonuses: { sortieTempHp: 5 },
    },
    {
        id: 'titulo_noble',
        label: 'Título y blasón',
        cost: 2500,
        req: { renown: 20 },
        reqLabel: 'Renombre 20',
        effect: '+1 actitud inicial con autoridades y 10 % de descuento en tiendas.',
        bonuses: { authorityAttitude: 1, shopDiscount: 0.1 },
    },
];

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {number} */
const whole = (value) => Math.max(0, Math.floor(Number(value) || 0));

/**
 * Lista de ids de inversiones ya adquiridas en el gremio.
 *
 * @param {any} guild
 * @returns {string[]}
 */
export function readInvestments(guild) {
    const raw = guild?.investments;
    if (!Array.isArray(raw)) return [];
    const known = new Set(COMPANY_INVESTMENTS.map(i => i.id));
    return [...new Set(raw.map(text).filter(id => known.has(id)))];
}

/**
 * Comprueba si se cumplen los requisitos de una inversión.
 *
 * @param {any} spec
 * @param {any} guild
 * @param {number} renown
 * @returns {{ok: boolean, reason: string}}
 */
function meetsRequirements(spec, guild, renown) {
    const read = readGuild(guild);
    const req = spec?.req ?? {};
    if (req.renown && whole(renown) < whole(req.renown)) {
        return { ok: false, reason: `Hace falta ${spec.reqLabel}.` };
    }
    for (const [key, level] of Object.entries(req)) {
        if (key === 'renown') continue;
        if (whole(read.buildings[key]) < whole(level)) {
            return { ok: false, reason: `Hace falta ${spec.reqLabel}.` };
        }
    }
    return { ok: true, reason: '' };
}

/**
 * Ofertas de inversiones para mostrar en «La casa del gremio».
 *
 * @param {Object} input
 * @param {any} input.guild
 * @param {number} input.purse
 * @param {number} [input.renown]
 * @param {boolean} [input.fighting]
 * @returns {Array<{id: string, label: string, cost: number, effect: string, reqLabel: string, owned: boolean, ok: boolean, why: string, pay: string}>}
 */
export function investmentOffers({ guild, purse, renown = undefined, fighting = false }) {
    const read = readGuild(guild);
    const owned = new Set(readInvestments(guild));
    const effRenown = renown !== undefined ? whole(renown) : whole(read.renown);
    return COMPANY_INVESTMENTS.map(spec => {
        if (owned.has(spec.id)) {
            return {
                id: spec.id,
                label: spec.label,
                cost: spec.cost,
                effect: spec.effect,
                reqLabel: spec.reqLabel,
                owned: true,
                ok: false,
                why: 'Ya adquirida.',
                pay: '',
            };
        }
        const req = meetsRequirements(spec, read, effRenown);
        const plan = payPlan({ cost: spec.cost, guild: read, purse });
        const ok = !fighting && req.ok && plan.ok;
        const why = fighting ? 'No mientras peleáis.' : !req.ok ? req.reason : !plan.ok ? plan.line : '';
        return {
            id: spec.id,
            label: spec.label,
            cost: spec.cost,
            effect: spec.effect,
            reqLabel: spec.reqLabel,
            owned: false,
            ok,
            why,
            pay: plan.line,
        };
    });
}

/**
 * Compra una inversión pagando primero del arca del gremio y luego de las bolsas.
 *
 * @param {Object} input
 * @param {any} input.guild
 * @param {string} input.id
 * @param {number} input.purse
 * @param {number} [input.renown]
 * @returns {{ok: boolean, reason: string, guild: any, cost: number, fromChest: number, fromPurse: number, line: string}}
 */
export function buyInvestment({ guild, id, purse, renown = undefined }) {
    const read = readGuild(guild);
    const owned = readInvestments(guild);
    const spec = COMPANY_INVESTMENTS.find(i => i.id === text(id));
    const fail = (/** @type {string} */ reason) => ({
        ok: false, reason, guild: { ...read, ...(owned.length > 0 ? { investments: owned } : {}) }, cost: 0, fromChest: 0, fromPurse: 0, line: '',
    });
    if (!spec) return fail('Esa inversión no existe.');
    if (owned.includes(spec.id)) return fail(`${spec.label}: ya la tenéis.`);
    const effRenown = renown !== undefined ? whole(renown) : whole(read.renown);
    const req = meetsRequirements(spec, read, effRenown);
    if (!req.ok) return fail(req.reason);
    const plan = payPlan({ cost: spec.cost, guild: read, purse });
    if (!plan.ok) return fail(plan.line);

    const left = whole(read.gold) - plan.fromChest;
    /** @type {any} */
    const next = { ...read, investments: [...owned, spec.id] };
    if (left > 0) next.gold = left;
    else delete next.gold;
    return {
        ok: true,
        reason: '',
        guild: next,
        cost: spec.cost,
        fromChest: plan.fromChest,
        fromPurse: plan.fromPurse,
        line: `${spec.label}, adquirida por ${spec.cost} de oro. ${spec.effect}`,
    };
}

/**
 * Suma de todos los bonos activos por inversiones de compañía.
 *
 * @param {any} guild
 * @returns {{scoutBonus: number, extraDispatch: number, rewardBonus: number, forgeDiscount: number, sortieTempHp: number, authorityAttitude: number, shopDiscount: number}}
 */
export function companyBonuses(guild) {
    const owned = new Set(readInvestments(guild));
    const totals = {
        scoutBonus: 0,
        extraDispatch: 0,
        rewardBonus: 0,
        forgeDiscount: 0,
        sortieTempHp: 0,
        authorityAttitude: 0,
        shopDiscount: 0,
    };
    for (const spec of COMPANY_INVESTMENTS) {
        if (!owned.has(spec.id)) continue;
        for (const [k, v] of Object.entries(spec.bonuses)) {
            if (k in totals) totals[/** @type {keyof typeof totals} */ (k)] += Number(v) || 0;
        }
    }
    return totals;
}
