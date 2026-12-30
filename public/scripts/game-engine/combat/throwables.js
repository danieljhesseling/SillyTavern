/**
 * Lo que se lanza en combate: un frasco de aceite que arde y una red (idea 122).
 *
 * Hasta ahora, en combate se pegaba, se usaba una habilidad o se hacía una maniobra. Lo que
 * se compra no cambiaba nada del tablero. Estos dos sí:
 *
 * - **El aceite**: si le das, 2d4 de fuego. Y aunque falles, el frasco se rompe a sus pies y
 *   la casilla arde: el primero que la pise, 1d4. Sirve para cerrar un pasillo.
 * - **La red**: si le das, queda sujeto dos rondas. No se mueve, pegarle va con ventaja y él
 *   pega con desventaja (`attackEdge`, con `Restrained`).
 *
 * Gasta la acción y el objeto. Se lanza como un ataque a distancia improvisado: d20 más la
 * Destreza, contra la CA.
 *
 * Y lo que hay en el tablero (idea 8): una caja, un barril o una silla de al lado —la media
 * cobertura— se coge y se tira. Con la Fuerza, 1d6 más la Fuerza si le da, y la caja se
 * rompe al caer: quien se cubría detrás, ya no.
 *
 * Puro: dice qué se puede lanzar, a quién y qué deja en el tablero. Quien llama tira, pega y
 * guarda.
 */

/**
 * @typedef {Object} Throwable
 * @property {string} name     Como se llama en la mochila (y en la tienda).
 * @property {string} label    El botón.
 * @property {string} icon
 * @property {number} rangeFeet
 * @property {string} detail
 * @property {string} [damageDice]
 * @property {string} [condition]
 * @property {number} [rounds]
 */

/** @type {Record<string, Throwable>} */
export const THROWABLES = {
    aceite: {
        name: 'Frasco de aceite',
        label: 'Lanzar aceite',
        icon: 'fa-fire',
        rangeFeet: 20,
        detail: 'Si le das, 2d4 de fuego. Aunque falles, la casilla arde: el primero que la pise, 1d4.',
        damageDice: '2d4',
    },
    red: {
        name: 'Red',
        label: 'Lanzar la red',
        icon: 'fa-table-cells',
        rangeFeet: 15,
        detail: 'Si le das, queda sujeto dos rondas: no se mueve, y pegarle va con ventaja.',
        condition: 'Restrained',
        rounds: 2,
    },
    fuego_alquimico: {
        name: 'Fuego alquímico',
        label: 'Fuego alquímico',
        icon: 'fa-fire-flame-curved',
        rangeFeet: 20,
        detail: 'Estalla en llamas (2d6 fuego) y prende la casilla.',
        damageDice: '2d6',
    },
    frasco_escarcha: {
        name: 'Frasco de escarcha',
        label: 'Frasco de escarcha',
        icon: 'fa-snowflake',
        rangeFeet: 20,
        detail: 'Hiela el impacto (2d4 frío) y ralentiza al objetivo.',
        damageDice: '2d4',
        condition: 'Ralentizado',
        rounds: 2,
    },
    bomba_humo: {
        name: 'Bomba de humo',
        label: 'Bomba de humo',
        icon: 'fa-smog',
        rangeFeet: 20,
        detail: 'Ciega brevemente al rival y dificulta los disparos.',
        condition: 'Blinded',
        rounds: 1,
    },
    frasco_acido: {
        name: 'Frasco de ácido',
        label: 'Frasco de ácido',
        icon: 'fa-flask',
        rangeFeet: 20,
        detail: 'Corroe carne y armadura (2d6 ácido).',
        damageDice: '2d6',
    },
    granada_aturdidora: {
        name: 'Granada aturdidora',
        label: 'Granada aturdidora',
        icon: 'fa-bolt',
        rangeFeet: 20,
        detail: 'Destello ensordecedor que aturde 1 ronda.',
        condition: 'Stunned',
        rounds: 1,
    },
    bola_veneno: {
        name: 'Vial de toxina',
        label: 'Vial de toxina',
        icon: 'fa-skull-crossbones',
        rangeFeet: 20,
        detail: 'Impregna de veneno al objetivo (1d6 veneno y Envenenado).',
        damageDice: '1d6',
        condition: 'Poisoned',
        rounds: 2,
    },
    agua_bendita: {
        name: 'Agua bendita',
        label: 'Agua bendita',
        icon: 'fa-sun',
        rangeFeet: 20,
        detail: '2d6 radiante contra no-muertos y demonios.',
        damageDice: '2d6',
    },
    abrojos: {
        name: 'Bolsa de abrojos',
        label: 'Lanzar abrojos',
        icon: 'fa-thumbtack',
        rangeFeet: 15,
        detail: 'Frena y daña ligeramente a quien cruce la casilla.',
        damageDice: '1d4',
        condition: 'Ralentizado',
        rounds: 2,
    },
    frasco_trueno: {
        name: 'Piedra de trueno',
        label: 'Piedra de trueno',
        icon: 'fa-burst',
        rangeFeet: 20,
        detail: 'Estallido sónico que empuja y derriba (1d8 trueno).',
        damageDice: '1d8',
        condition: 'Prone',
        rounds: 1,
    },
    polvo_ciego: {
        name: 'Polvo cegador',
        label: 'Polvo cegador',
        icon: 'fa-eye-slash',
        rangeFeet: 10,
        detail: 'Ciega al enemigo cercano durante 1 ronda.',
        condition: 'Blinded',
        rounds: 1,
    },
};

/** Aceites y venenos aplicables a la hoja por 3 turnos (Oleada 2, M4.4). */
export const BLADE_COATINGS = {
    veneno_paralizante: { id: 'veneno_paralizante', label: 'Veneno paralizante', dice: '1d6', damageType: 'Poison', turns: 3, condition: 'Poisoned' },
    aceite_plateado: { id: 'aceite_plateado', label: 'Aceite plateado', dice: '1d6', damageType: 'Radiant', turns: 3, condition: '' },
    aceite_igneo: { id: 'aceite_igneo', label: 'Aceite ígneo', dice: '1d6', damageType: 'Fire', turns: 3, condition: '' },
    escarcha_liquida: { id: 'escarcha_liquida', label: 'Escarcha líquida', dice: '1d6', damageType: 'Cold', turns: 3, condition: 'Ralentizado' },
};

/**
 * Aplica un aceite o veneno al arma activa del personaje.
 * @param {any} member
 * @param {string} coatingId
 */
export function applyBladeCoating(member, coatingId) {
    const coating = /** @type {Record<string, any>} */ (BLADE_COATINGS)[String(coatingId)];
    if (!coating) return { ok: false, patch: null, line: 'Recubrimiento desconocido.' };
    return {
        ok: true,
        patch: { bladeCoating: { ...coating, left: coating.turns } },
        line: `${String(member?.name ?? 'El héroe')} impregna su arma con ${coating.label} (${coating.turns} turnos).`,
    };
}

/** Lo que se coge del tablero para tirarlo (idea 8). */
export const SCENERY = {
    label: 'Lanzar lo que hay a mano',
    icon: 'fa-box',
    rangeFeet: 20,
    damageDice: '1d6',
    detail: 'Una caja, un barril o una silla de al lado: con la Fuerza, 1d6 más la Fuerza si le da. Se rompe al caer.',
};

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * Lo que hay a mano: las casillas de al lado con cajas o barriles (la media cobertura).
 *
 * @param {any} terrain
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @returns {Array<{x: number, y: number}>}
 */
export function sceneryNear(terrain, x, y, width, height) {
    /** @type {Array<{x: number, y: number}>} */
    const out = [];
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const cx = Math.floor(Number(x) || 0) + dx;
            const cy = Math.floor(Number(y) || 0) + dy;
            if ((dx === 0 && dy === 0) || cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
            if (terrain?.cells?.[`${cx},${cy}`]?.type === 'cover_half') out.push({ x: cx, y: cy });
        }
    }
    return out;
}

/**
 * El botón de lanzar lo que hay a mano, con la forma de las maniobras; o nada si no hay.
 *
 * @param {Object} input
 * @param {Array<{x: number, y: number}>} input.near
 * @param {boolean} input.hasAction
 * @param {Array<{id: string, name: string, distanceFeet: number}>} input.enemies
 * @returns {{id: string, label: string, icon: string, detail: string, enabled: boolean, needsTarget: boolean, targets: Array<{id: string, name: string}>}|null}
 */
export function judgeSceneryThrow({ near, hasAction, enemies }) {
    if (!Array.isArray(near) || near.length === 0) return null;
    const targets = (enemies || [])
        .filter(e => Number(e.distanceFeet) <= SCENERY.rangeFeet)
        .map(e => ({ id: String(e.id), name: String(e.name) }));
    const reason = !hasAction ? 'La acción de este turno ya está gastada.'
        : targets.length === 0 ? `No hay nadie a menos de ${SCENERY.rangeFeet} pies.`
            : '';
    return {
        id: 'lanzar:objeto',
        label: SCENERY.label,
        icon: SCENERY.icon,
        detail: reason || SCENERY.detail,
        enabled: !reason,
        needsTarget: true,
        targets,
    };
}

/**
 * Qué lleva alguien que se pueda lanzar, y cuántos.
 *
 * @param {any} member
 * @returns {Array<{kind: string, itemId: string, count: number}>}
 */
export function throwablesOf(member) {
    const items = Array.isArray(member?.items) ? member.items : [];
    return Object.entries(THROWABLES).flatMap(([kind, spec]) => {
        const mine = items.filter((/** @type {any} */ item) => text(item?.name).toLowerCase() === spec.name.toLowerCase());
        if (mine.length === 0) return [];
        const count = mine.reduce((/** @type {number} */ sum, /** @type {any} */ item) => sum + Math.max(1, Math.floor(Number(item?.uses ?? item?.quantity) || 1)), 0);
        return [{ kind, itemId: text(mine[0].id), count }];
    });
}

/**
 * Los botones de lanzar, ya juzgados, con la misma forma que las maniobras.
 *
 * @param {Object} input
 * @param {any} input.member
 * @param {boolean} input.hasAction
 * @param {Array<{id: string, name: string, distanceFeet: number}>} input.enemies
 * @returns {Array<{id: string, label: string, icon: string, detail: string, enabled: boolean, needsTarget: boolean, targets: Array<{id: string, name: string}>}>}
 */
export function judgeThrows({ member, hasAction, enemies }) {
    return throwablesOf(member).map(({ kind, count }) => {
        const spec = THROWABLES[kind];
        const targets = (enemies || [])
            .filter(e => Number(e.distanceFeet) <= spec.rangeFeet)
            .map(e => ({ id: String(e.id), name: String(e.name) }));
        const reason = !hasAction ? 'La acción de este turno ya está gastada.'
            : targets.length === 0 ? `No hay nadie a menos de ${spec.rangeFeet} pies.`
                : '';
        return {
            id: `lanzar:${kind}`,
            label: `${spec.label} (${count})`,
            icon: spec.icon,
            detail: reason || spec.detail,
            enabled: !reason,
            needsTarget: true,
            targets,
        };
    });
}

/**
 * El charco que deja el aceite: una casilla que arde para el primero que la pise.
 *
 * Con la forma de `hazards.js`, que ya sabe dispararla, dibujarla y contarla.
 *
 * @param {{x: number, y: number, round: number}} at
 * @returns {any}
 */
export function burningPuddle({ x, y, round }) {
    return {
        id: `aceite-${x}-${y}-${Math.max(1, Math.floor(Number(round) || 1))}`,
        name: 'Aceite ardiendo',
        kind: 'fuego',
        trigger: 'enter',
        x,
        y,
        tell: 'Un charco de aceite en llamas.',
        effect: 'damage',
        damageDice: '1d4',
        cause: 'fuego',
        seen: true,
        armed: true,
        once: true,
    };
}
