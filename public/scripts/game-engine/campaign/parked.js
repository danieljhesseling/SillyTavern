/**
 * Lo aparcado (D-J65, 30-12-2026): los sistemas que se esconden para centrarse en **una sola
 * campaña** hasta que esté pulida.
 *
 * La regla es la de `wiki/LO_OCULTO.md`: nada de lo que se esconde se borra. El código, los
 * datos guardados y las pruebas siguen; aquí está el interruptor de cada uno, y quien los
 * enseña o los hace correr pregunta antes con `systemOn`.
 *
 * Puro: sin DOM ni guardado.
 */

/** @typedef {'survival'|'overworld'|'orders'|'endgame'|'notices'|'openWorld'|'strategist'} ParkedId */

/**
 * Los interruptores. `on: true` lo devuelve tal como estaba.
 *
 * @type {Record<ParkedId, {on: boolean, what: string}>}
 */
export const SYSTEMS = {
    survival: { on: false, what: 'Supervivencia, cocina, crafteo, campamento y maestrías por uso' },
    overworld: { on: false, what: 'El mapa de casillas para andar por el mundo' },
    orders: { on: false, what: 'Órdenes del gremio, hogar y sus trofeos' },
    endgame: { on: false, what: 'Torre del Abismo, cazas de élite y New Game+' },
    notices: { on: false, what: 'Tablón de anuncios y rango F → S' },
    openWorld: { on: false, what: 'Generar un mundo abierto nuevo' },
    strategist: { on: false, what: 'El Estratega: tú mandas y tu personaje es tu escolta' },
};

/**
 * La campaña que se está puliendo. Con `on`, el tablón del gremio solo ofrece **empezar** las
 * de `ids`; las que ya empezaste, las terminadas y las que añadiste tú siguen saliendo.
 */
export const CAMPAIGN_FOCUS = { on: true, ids: ['costa'] };

/**
 * ¿Está encendido este sistema?
 *
 * @param {ParkedId} id
 * @returns {boolean}
 */
export function systemOn(id) {
    return SYSTEMS[id]?.on === true;
}

/** Las fichas de la sala del gremio que abren algo aparcado. */
const HALL_CHIP_SYSTEM = /** @type {Record<string, ParkedId>} */ ({
    'hub-notice-board': 'notices',
    'hub-endgame': 'endgame',
    'hub-orders-home': 'orders',
});

/**
 * Las fichas del gremio, sin las de lo aparcado.
 *
 * @template {{id: string}} T
 * @param {T[]} chips
 * @returns {T[]}
 */
export function withoutParkedChips(chips) {
    return chips.filter(chip => !HALL_CHIP_SYSTEM[chip.id] || systemOn(HALL_CHIP_SYSTEM[chip.id]));
}

/**
 * El Estratega de esta partida, o `null` si no hay o está aparcado. Con él aparcado, las
 * partidas que se fundaron con uno vuelven a hablar por boca del personaje.
 *
 * @param {any} metadata `chat_metadata` o el `metadata` del mundo.
 * @returns {any}
 */
export function commanderOf(metadata) {
    return systemOn('strategist') ? metadata?.commander ?? null : null;
}

/**
 * Las tarjetas del tablón que se ofrecen con el foco puesto en una campaña.
 *
 * @template {{id: string, state?: string, imported?: boolean}} T
 * @param {T[]} cards
 * @returns {T[]}
 */
export function focusedCampaigns(cards) {
    if (!CAMPAIGN_FOCUS.on) return cards;
    return cards.filter(card => CAMPAIGN_FOCUS.ids.includes(card.id) || card.imported || (card.state && card.state !== 'nueva'));
}
