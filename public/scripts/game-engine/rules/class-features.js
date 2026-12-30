/**
 * Lo que da la clase sin que sea una habilidad que se pulsa: los rasgos que se notan solos
 * (wiki/gemini/ROADMAP_CONTENIDO_DND.md, Paladín y Monje).
 *
 * - **Defensa sin armadura** (2024): sin armadura de cuerpo, el monje tiene 10 + Destreza +
 *   Sabiduría (y sin escudo); el bárbaro, 10 + Destreza + Constitución (con escudo, si lo lleva).
 * - **Artes marciales**: el dado del golpe sin armas del monje (1d6, 1d8 desde el 5, 1d10 desde
 *   el 11 y 1d12 desde el 17), con la mejor entre Fuerza y Destreza.
 * - **Movimiento sin armadura**: el monje anda 10 pies más desde el nivel 2, y 5 más en los
 *   niveles 6, 10, 14 y 18. Se escribe en la ficha al subir (`classLevelPatch`).
 * - **Estilo de combate** del paladín, desde el nivel 2: Defensa, +1 a la CA (`classBonus`,
 *   que se suma donde ya se suman las mejoras).
 *
 * Las habilidades que se pulsan (Imposición de manos, Ráfaga de golpes…) son filas de
 * `habilidades.json`; el Castigo divino, un conjuro de `conjuros.json`.
 *
 * Puro y sin imports: lo leen `equipment.js`, `unarmed.js` y `level-perks.js`, y `checks.js`
 * ya depende de este último.
 */

/** @param {any} value @returns {string} */
const plain = (value) => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** @param {any} score @returns {number} */
const modOf = (score) => Math.floor(((Number(score) || 10) - 10) / 2);

/** @param {any} value @returns {number} */
const levelOf = (value) => Math.max(1, Math.floor(Number(value) || 1));

/**
 * La clase de alguien, solo para estos rasgos: `monk`, `paladin`, `barbarian` o vacío.
 *
 * @param {any} member
 * @returns {''|'monk'|'paladin'|'barbarian'}
 */
export function featureClassOf(member) {
    const kind = plain(member?.class ?? member?.charClass ?? member?.className);
    if (/^(monk|monj)/.test(kind)) return 'monk';
    if (/^palad/.test(kind)) return 'paladin';
    if (/^(barbarian|barbar)/.test(kind)) return 'barbarian';
    return '';
}

/**
 * La Defensa sin armadura, si le toca: la CA y de dónde sale. Null si no le toca (otra clase,
 * o el monje con escudo).
 *
 * @param {any} member
 * @param {number} dexModifier
 * @param {{shield?: boolean}} [worn] Si lleva escudo.
 * @returns {{armorClass: number, from: string[]}|null}
 */
export function unarmoredDefense(member, dexModifier, { shield = false } = {}) {
    const key = featureClassOf(member);
    const dex = Math.round(Number(dexModifier) || 0);
    const signed = (/** @type {number} */ n) => `${n >= 0 ? '+' : ''}${n}`;
    if (key === 'monk' && !shield) {
        const wis = modOf(member?.wisdom);
        return { armorClass: 10 + dex + wis, from: ['Defensa sin armadura 10', `Destreza ${signed(dex)}`, `Sabiduría ${signed(wis)}`] };
    }
    if (key === 'barbarian') {
        const con = modOf(member?.constitution);
        return { armorClass: 10 + dex + con, from: ['Defensa sin armadura 10', `Destreza ${signed(dex)}`, `Constitución ${signed(con)}`] };
    }
    return null;
}

/**
 * El dado de Artes marciales del monje a ese nivel.
 *
 * @param {any} level
 * @returns {string}
 */
export function martialArtsDie(level) {
    const at = levelOf(level);
    if (at >= 17) return '1d12';
    if (at >= 11) return '1d10';
    if (at >= 5) return '1d8';
    return '1d6';
}

/**
 * Lo que suma el Movimiento sin armadura del monje a ese nivel, en pies.
 *
 * @param {any} level
 * @returns {number}
 */
export function unarmoredMovement(level) {
    const at = levelOf(level);
    if (at < 2) return 0;
    return 10 + 5 * [6, 10, 14, 18].filter(step => at >= step).length;
}

/**
 * Lo que cambia en la ficha al subir de un nivel a otro por la clase: la velocidad del monje.
 *
 * @param {any} member Con su clase y su velocidad de antes.
 * @param {number} from El nivel de antes.
 * @param {number} to El nivel nuevo.
 * @returns {{speed?: number}}
 */
export function classLevelPatch(member, from, to) {
    if (featureClassOf(member) !== 'monk') return {};
    const gain = unarmoredMovement(to) - unarmoredMovement(from);
    if (gain <= 0) return {};
    return { speed: Math.max(0, Number(member?.speed) || 30) + gain };
}

/**
 * Lo que suma la clase a algo que ya suman las mejoras (`perkBonus`): el Estilo de combate
 * del paladín (Defensa, +1 a la CA desde el nivel 2).
 *
 * @param {any} member
 * @param {string} kind `armorClass`, `attack`, `initiative`…
 * @returns {number}
 */
export function classBonus(member, kind) {
    if (kind === 'armorClass' && featureClassOf(member) === 'paladin' && levelOf(member?.level) >= 2) return 1;
    return 0;
}

/**
 * Lo que da la clase a nivel alto o como rasgo automático (Oleada 1, M1.2).
 * Mantiene `featureClassOf`, `unarmoredDefense`, `martialArtsDie`, `unarmoredMovement`,
 * `classLevelPatch` y `classBonus` 100 % compatibles.
 */

/**
 * Daño adicional de la Furia del bárbaro según nivel (D&D 2024).
 *
 * @param {any} level
 * @returns {number}
 */
export function rageDamageBonus(level) {
    const at = levelOf(level);
    if (at >= 16) return 4;
    if (at >= 9) return 3;
    return 2;
}

/**
 * Dado de Inspiración Bárdica según nivel.
 *
 * @param {any} level
 * @returns {string}
 */
export function bardicInspirationDie(level) {
    const at = levelOf(level);
    if (at >= 15) return '1d12';
    if (at >= 10) return '1d10';
    if (at >= 5) return '1d8';
    return '1d6';
}

/**
 * Dado de Superioridad del guerrero/soldado según nivel.
 *
 * @param {any} level
 * @returns {string}
 */
export function superiorityDie(level) {
    const at = levelOf(level);
    if (at >= 18) return '1d12';
    if (at >= 10) return '1d10';
    return '1d8';
}

/**
 * Dados de Ataque Furtivo del pícaro según nivel (`1d6` nv.1, `2d6` nv.3, ...).
 *
 * @param {any} level
 * @returns {string}
 */
export function sneakAttackDice(level) {
    return `${Math.max(1, Math.ceil(levelOf(level) / 2))}d6`;
}

/** Opciones de Golpe Astuto (Cunning Strike 2024) del pícaro. */
export const CUNNING_STRIKES = [
    { id: 'derribar', label: 'Derribar', diceCost: 1, condition: 'Prone', describe: 'Sacrifica 1d6 de furtivo: el objetivo salva DES o cae derribado.' },
    { id: 'envenenar', label: 'Envenenar', diceCost: 1, condition: 'Poisoned', describe: 'Sacrifica 1d6 de furtivo: el objetivo salva CON o queda envenenado.' },
    { id: 'retirada', label: 'Retirada ágil', diceCost: 1, condition: '', describe: 'Sacrifica 1d6 de furtivo: retrocedes sin provocar ataques de oportunidad.' },
];

/**
 * Formas salvajes disponibles para el druida según nivel y subclase.
 *
 * @param {any} level
 * @param {string} [subclassId]
 * @returns {Array<{id: string, name: string, hp: number, ac: number, speed: number, damage: string, minLevel: number}>}
 */
export function wildShapeForms(level, subclassId = '') {
    const at = levelOf(level);
    if (at < 2) return [];
    const moon = plain(subclassId) === 'sub-luna';
    const forms = [
        { id: 'lobo', name: 'Lobo', hp: 14, ac: 13, speed: 40, damage: '2d4+2', minLevel: 2 },
        { id: 'pantera', name: 'Pantera', hp: 18, ac: 13, speed: 50, damage: '1d6+3', minLevel: 2 },
        { id: 'oso-pardo', name: 'Oso pardo', hp: 34, ac: 12, speed: 40, damage: '2d6+4', minLevel: moon ? 3 : 4 },
        { id: 'aguila-gigante', name: 'Águila gigante', hp: 26, ac: 13, speed: 60, damage: '2d6+3', minLevel: 6 },
        { id: 'elemental-salvaje', name: 'Elemental salvaje', hp: 72, ac: 15, speed: 40, damage: '2d8+4', minLevel: moon ? 10 : 14 },
    ];
    return forms.filter(f => at >= f.minLevel);
}

/**
 * Bono del Aura de Protección del paladín (nv. 6+): mín. +1, igual a mod CAR.
 *
 * @param {any} member
 * @returns {number}
 */
export function auraOfProtectionBonus(member) {
    if (featureClassOf(member) !== 'paladin' || levelOf(member?.level) < 6) return 0;
    return Math.max(1, modOf(member?.charisma));
}

/**
 * Número de ataques por acción de Ataque según clase y nivel.
 *
 * @param {any} member
 * @returns {number}
 */
export function extraAttacksOf(member) {
    const kind = plain(member?.class ?? member?.charClass ?? member?.className);
    const at = levelOf(member?.level);
    if (/^(guerr|fight)/.test(kind)) {
        if (at >= 20) return 4;
        if (at >= 11) return 3;
        if (at >= 5) return 2;
        return 1;
    }
    if (/^(barbar|palad|explor|rang|monj|monk|soldad)/.test(kind) && at >= 5) return 2;
    return 1;
}

/**
 * Los rasgos que se notan solos, para enseñarlos en la ficha o al subir.
 *
 * @param {any} member
 * @returns {string[]}
 */
export function describeClassFeatures(member) {
    const key = featureClassOf(member);
    const kind = plain(member?.class ?? member?.charClass ?? member?.className);
    const level = levelOf(member?.level);
    if (key === 'monk') {
        return [
            `Artes marciales: golpe sin armas de ${martialArtsDie(level)} con la mejor entre Fuerza y Destreza.`,
            'Defensa sin armadura: 10 + Destreza + Sabiduría, sin armadura ni escudo.',
            ...(level >= 2 ? [`Movimiento sin armadura: +${unarmoredMovement(level)} pies.`] : []),
        ];
    }
    if (key === 'paladin') {
        const out = level >= 2 ? ['Estilo de combate (Defensa): +1 a la CA.'] : [];
        if (level >= 6) out.push(`Aura de protección: +${auraOfProtectionBonus(member)} a salvaciones cercanas.`);
        return out;
    }
    if (key === 'barbarian') {
        return [
            'Defensa sin armadura: 10 + Destreza + Constitución, sin armadura de cuerpo.',
            `Furia: +${rageDamageBonus(level)} al daño físico y resistencia a golpes físicos.`,
        ];
    }
    if (/^(guerr|fight)/.test(kind)) {
        const out = [`Ataques por turno: ${extraAttacksOf(member)}.`];
        if (level >= 3) out.push(`Dados de superioridad: ${superiorityDie(level)}.`);
        return out;
    }
    if (/^(picar|rogue)/.test(kind)) {
        return [
            `Ataque furtivo: +${sneakAttackDice(level)} con ventaja o aliado cercano.`,
            ...(level >= 5 ? ['Golpe astuto: canjea dados de furtivo por derribo, veneno o retirada.'] : []),
        ];
    }
    if (/^bard/.test(kind)) return [`Inspiración bárdica: dado ${bardicInspirationDie(level)}.`];
    if (/^druid/.test(kind) && level >= 2) {
        return [`Forma salvaje: ${wildShapeForms(level, String(member?.subclass ?? '')).map(f => f.name).join(', ')}.`];
    }
    if (/^(cleri|sacerd)/.test(kind) && level >= 2) return ['Canalizar divinidad: disponible (descanso corto).'];
    if (/^(mag|wiz)/.test(kind) && level >= 2) return ['Recuperación arcana: recupera espacios tras descanso corto.'];
    if (/^(bruj|warlock)/.test(kind)) return ['Magia de pacto: tus espacios vuelven con descanso corto.'];
    if (/^(hechicer|sorcer)/.test(kind) && level >= 2) return ['Fuente de magia y Metamagia activas.'];
    if (/^(explor|rang)/.test(kind)) return ['Presa del explorador: rastreo y marca sobre enemigos clave.'];
    if (/^soldad/.test(kind)) return [`Formación disciplinada: ${extraAttacksOf(member)} ataque(s) por turno.`];
    if (/^erudit/.test(kind)) return ['Ritualista nato: lanza rituales sin gastar espacios de conjuro.'];
    return [];
}
