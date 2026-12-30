/**
 * Bolsas compartidas de clase de D&D 2024 + Oleada 1 (`M1.2`):
 *
 * - **Concentración (ki)** del monje: nivel desde el 2 (`short_rest`).
 * - **Imposición de manos** del paladín: 5 × nivel (`long_rest`).
 * - **Furia** del bárbaro: 2/3/4/5/6 según nivel (`long_rest`).
 * - **Inspiración bárdica** del bardo: máx(1, mod CAR) o escala con nivel (`short_rest`).
 * - **Canalizar divinidad** del clérigo (nv.2+) y paladín (nv.3+, para respetar el nivel 2 base) (`short_rest`).
 * - **Forma salvaje** del druida: 2/3/4 según nivel (`short_rest`).
 * - **Dados de superioridad** del guerrero/soldado (nv.3+): 4/5/6 (`short_rest`).
 * - **Presa del explorador**: escala con nivel (`long_rest`).
 * - **Recuperación arcana** del mago/erudito (nv.2+): 1/2 (`long_rest`).
 * - **Cargas de pacto** del brujo (nv.2+): 2/3/4 (`short_rest`).
 *
 * Se guardan en `abilityUses` (como `sorcery.js` con `puntos-hechiceria`), así que el descanso
 * largo las borra gratis sin tocar el resto del estado.
 *
 * Puro: cuenta y dice. Quien llama guarda la ficha.
 */

/** @param {any} value @returns {string} */
const plain = (value) => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** @param {any} member @returns {string} */
const classOf = (member) => plain(member?.class ?? member?.charClass ?? member?.className);

/** @param {any} member @returns {number} */
const levelOf = (member) => Math.max(1, Math.floor(Number(member?.level) || 1));

/** @param {any} score @returns {number} */
const modOf = (score) => Math.floor(((Number(score) || 10) - 10) / 2);

/** @param {any} member @returns {boolean} */
export function isMonk(member) {
    return /^(monj|monk)/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isPaladin(member) {
    return /^paladin/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isBarbarian(member) {
    return /^(barbar)/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isBard(member) {
    return /^(bard)/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isCleric(member) {
    return /^(cleri|sacerd)/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isDruid(member) {
    return /^(druid)/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isFighterOrSoldier(member) {
    return /^(guerr|fight|soldad)/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isRanger(member) {
    return /^(explor|rang|montaraz|cazad)/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isWizardOrScholar(member) {
    return /^(mag|wiz|erudit)/.test(classOf(member));
}

/** @param {any} member @returns {boolean} */
export function isWarlock(member) {
    return /^(bruj|warlock)/.test(classOf(member));
}

/**
 * @typedef {Object} ClassPoolSpec
 * @property {string} id
 * @property {string} key Clave dentro de `abilityUses`.
 * @property {string} label Etiqueta larga para la ficha.
 * @property {string} shortLabel Etiqueta corta para `describeAbility`.
 * @property {'short_rest'|'long_rest'} rest Cuándo se recupera.
 * @property {(member: any) => number} max Capacidad máxima de la bolsa.
 */

/** @type {Record<string, ClassPoolSpec>} */
export const CLASS_POOLS = {
    ki: {
        id: 'ki',
        key: 'puntos-ki',
        label: 'Puntos de concentración (ki)',
        shortLabel: 'ki',
        rest: 'short_rest',
        max: (member) => (isMonk(member) && levelOf(member) >= 2 ? levelOf(member) : 0),
    },
    imposicion: {
        id: 'imposicion',
        key: 'puntos-imposicion',
        label: 'Imposición de manos',
        shortLabel: 'Imposición de manos',
        rest: 'long_rest',
        max: (member) => (isPaladin(member) ? levelOf(member) * 5 : 0),
    },
    furia: {
        id: 'furia',
        key: 'puntos-furia',
        label: 'Furia',
        shortLabel: 'Furia',
        rest: 'long_rest',
        max: (member) => {
            if (!isBarbarian(member)) return 0;
            const lv = levelOf(member);
            if (lv >= 17) return 6;
            if (lv >= 12) return 5;
            if (lv >= 6) return 4;
            if (lv >= 3) return 3;
            return 2;
        },
    },
    inspiracion: {
        id: 'inspiracion',
        key: 'puntos-inspiracion',
        label: 'Inspiración bárdica',
        shortLabel: 'Inspiración',
        rest: 'short_rest',
        max: (member) => {
            if (!isBard(member)) return 0;
            return Math.max(2, modOf(member?.charisma));
        },
    },
    canalizar: {
        id: 'canalizar',
        key: 'puntos-canalizar',
        label: 'Canalizar divinidad',
        shortLabel: 'Canalizar',
        rest: 'short_rest',
        max: (member) => {
            const lv = levelOf(member);
            if (isCleric(member) && lv >= 2) return lv >= 18 ? 4 : lv >= 6 ? 3 : 2;
            // El paladín recibe Canalizar divinidad desde el nivel 3 (juramento).
            if (isPaladin(member) && lv >= 3) return lv >= 11 ? 3 : 2;
            return 0;
        },
    },
    forma_salvaje: {
        id: 'forma_salvaje',
        key: 'puntos-forma-salvaje',
        label: 'Forma salvaje',
        shortLabel: 'Forma salvaje',
        rest: 'short_rest',
        max: (member) => {
            if (!isDruid(member)) return 0;
            const lv = levelOf(member);
            if (lv < 2) return 0;
            return lv >= 17 ? 4 : lv >= 6 ? 3 : 2;
        },
    },
    superioridad: {
        id: 'superioridad',
        key: 'puntos-superioridad',
        label: 'Dados de superioridad',
        shortLabel: 'Superioridad',
        rest: 'short_rest',
        max: (member) => {
            if (!isFighterOrSoldier(member)) return 0;
            const lv = levelOf(member);
            if (lv < 3) return 0;
            return lv >= 15 ? 6 : lv >= 7 ? 5 : 4;
        },
    },
    presa: {
        id: 'presa',
        key: 'puntos-presa',
        label: 'Presa del explorador',
        shortLabel: 'Presa',
        rest: 'long_rest',
        max: (member) => {
            if (!isRanger(member)) return 0;
            return Math.max(2, Math.floor((levelOf(member) - 1) / 4) + 2);
        },
    },
    recuperacion: {
        id: 'recuperacion',
        key: 'puntos-recuperacion',
        label: 'Recuperación arcana',
        shortLabel: 'Recuperación',
        rest: 'long_rest',
        max: (member) => {
            if (!isWizardOrScholar(member)) return 0;
            const lv = levelOf(member);
            if (lv < 2) return 0;
            return lv >= 10 ? 2 : 1;
        },
    },
    pacto: {
        id: 'pacto',
        key: 'puntos-pacto',
        label: 'Favores del pacto',
        shortLabel: 'Pacto',
        rest: 'short_rest',
        max: (member) => {
            if (!isWarlock(member)) return 0;
            const lv = levelOf(member);
            if (lv < 2) return 0;
            return lv >= 12 ? 4 : lv >= 6 ? 3 : 2;
        },
    },
};

/** Ids válidos de bolsa compartida. */
export const CLASS_POOL_IDS = Object.keys(CLASS_POOLS);

/**
 * La definición de una bolsa por su id.
 *
 * @param {any} poolId
 * @returns {ClassPoolSpec|null}
 */
export function poolSpec(poolId) {
    return CLASS_POOLS[plain(poolId)] ?? null;
}

/**
 * Capacidad máxima de una bolsa para este personaje.
 *
 * @param {any} member
 * @param {any} poolId
 * @returns {number}
 */
export function poolMax(member, poolId) {
    const spec = poolSpec(poolId);
    return spec ? spec.max(member) : 0;
}

/**
 * Puntos que le quedan en la bolsa.
 *
 * @param {any} member
 * @param {any} poolId
 * @returns {number}
 */
export function poolLeft(member, poolId) {
    const spec = poolSpec(poolId);
    if (!spec) return 0;
    const spent = Math.max(0, Math.floor(Number(member?.abilityUses?.[spec.key]) || 0));
    return Math.max(0, spec.max(member) - spent);
}

/**
 * Gastar puntos de una bolsa, como parche de `abilityUses`.
 *
 * @param {any} member
 * @param {any} poolId
 * @param {number} cost
 * @returns {Record<string, number>}
 */
export function spendPool(member, poolId, cost) {
    const uses = { ...(member?.abilityUses ?? {}) };
    const spec = poolSpec(poolId);
    if (!spec) return uses;
    const spent = Math.max(0, Math.floor(Number(uses[spec.key]) || 0));
    uses[spec.key] = Math.min(spec.max(member), spent + Math.max(0, Math.floor(Number(cost) || 0)));
    return uses;
}

/**
 * Lo que devuelve un descanso sobre las bolsas compartidas guardadas en `abilityUses`.
 *
 * @param {Record<string, number>} uses
 * @param {'corto'|'largo'} kind
 * @returns {Record<string, number>}
 */
export function restorePoolUses(uses, kind) {
    if (kind === 'largo') return {};
    const next = { ...(uses ?? {}) };
    for (const spec of Object.values(CLASS_POOLS)) {
        if (spec.rest === 'short_rest') delete next[spec.key];
    }
    return next;
}

/**
 * Las bolsas que tiene este personaje en una línea, para la ficha. Vacío si no tiene.
 *
 * @param {any} member
 * @returns {string}
 */
export function describeClassPools(member) {
    return Object.values(CLASS_POOLS)
        .map((spec) => {
            const max = spec.max(member);
            return max > 0 ? `${spec.label}: ${poolLeft(member, spec.id)}/${max}` : '';
        })
        .filter(Boolean)
        .join(' · ');
}
