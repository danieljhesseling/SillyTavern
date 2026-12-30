/**
 * Encuentros estilo Bannerlord en el Overworld (`overworld-encounters.js`).
 *
 * Cada actor móvil del mapa persigue su propio objetivo al hacer contacto:
 * - **Bandidos**: exigen un peaje en oro; se puede pagar, intimidar, pelear o huir.
 * - **Alfa / bestias**: no negocian, atacan por territorio o presa; pelear, ahuyentar o huir.
 * - **Cazador**: busca cobrar su recompensa; saldar/sobornar, engañar, pelear o huir.
 * - **Caravana**: mercaderes ambulantes; comprar provisiones, escuchar rumores o seguir viaje.
 * - **Patrulla**: si hay recompensa activa, exigen multa; si no, ofrecen informe del camino.
 *
 * Puro y determinista: sin DOM ni guardado.
 */

const SUPPLY_PRICE = 12;

/**
 * @typedef {Object} EncounterOption
 * @property {string} id
 * @property {string} label
 * @property {string} icon
 * @property {number} [dc]
 * @property {number} [goldCost]
 * @property {boolean} [disabled]
 * @property {string} [reason]
 */

/**
 * @typedef {Object} OverworldEncounter
 * @property {string} actorId
 * @property {string} actorName
 * @property {string} kind
 * @property {string} icon
 * @property {string} color
 * @property {string} title
 * @property {string} greeting
 * @property {number} cr
 * @property {number} goldDemand
 * @property {EncounterOption[]} options
 */

/**
 * Construye la escena de encuentro estilo Bannerlord según el tipo de actor.
 *
 * @param {Object} input
 * @param {any} input.actor
 * @param {number} [input.partyGold]
 * @param {number} [input.bounty]
 * @param {boolean} [input.hasTorch]
 * @returns {OverworldEncounter}
 */
export function buildOverworldEncounter({ actor, partyGold = 0, bounty = 0, hasTorch = false }) {
    const kind = String(actor?.kind ?? '').toLowerCase();
    const actorName = String(actor?.name ?? 'Desconocido').trim() || 'Desconocido';
    const cr = Math.max(1, Math.floor(Number(actor?.cr) || 2));
    const gold = Math.max(0, Math.floor(Number(partyGold) || 0));
    const activeBounty = Math.max(0, Math.floor(Number(bounty) || 0));
    const icon = String(actor?.icon ?? 'fa-compass');
    const color = String(actor?.color ?? '#e2c27a');

    if (kind === 'bandidos') {
        const toll = Math.max(10, Math.round(cr * 8));
        const dc = 11 + Math.floor(cr / 2);
        return {
            actorId: String(actor?.id ?? ''),
            actorName,
            kind,
            icon,
            color,
            title: actorName,
            greeting: `Unos forajidos os cierran el paso con las armas en alto: «El camino tiene peaje. ${toll} monedas de oro o dejamos que el acero decida».`,
            cr,
            goldDemand: toll,
            options: [
                {
                    id: 'pay',
                    label: `Pagar peaje (${toll} de oro)`,
                    icon: 'fa-coins',
                    goldCost: toll,
                    disabled: gold < toll,
                    reason: gold < toll ? `No tenéis suficiente oro (${gold}/${toll}).` : '',
                },
                { id: 'intimidate', label: `Intimidar / Negociar (CD ${dc})`, icon: 'fa-comments', dc },
                { id: 'fight', label: '¡A las armas!', icon: 'fa-khanda' },
                { id: 'flee', label: `Romper el cerco y huir (CD ${dc})`, icon: 'fa-person-running', dc },
            ],
        };
    }

    if (kind === 'alfa') {
        const scareDc = (hasTorch ? 9 : 11) + Math.floor(cr / 2);
        const fleeDc = 10 + Math.floor(cr / 2);
        return {
            actorId: String(actor?.id ?? ''),
            actorName,
            kind,
            icon,
            color,
            title: actorName,
            greeting: `${actorName} os bloquea la ruta con un gruñido bajo. No entiende de palabras ni de oro: solo defiende su territorio y busca presa.`,
            cr,
            goldDemand: 0,
            options: [
                { id: 'fight', label: '¡A las armas!', icon: 'fa-khanda' },
                {
                    id: 'scare',
                    label: `Ahuyentar con ${hasTorch ? 'fuego y gritos' : 'ruido y gestos'} (CD ${scareDc})`,
                    icon: 'fa-fire',
                    dc: scareDc,
                },
                { id: 'flee', label: `Escabullirse y huir (CD ${fleeDc})`, icon: 'fa-person-running', dc: fleeDc },
            ],
        };
    }

    if (kind === 'cazador') {
        const bribe = Math.max(25, activeBounty > 0 ? activeBounty : cr * 12);
        const bluffDc = 13 + Math.floor(cr / 2);
        const fleeDc = 12 + Math.floor(cr / 2);
        return {
            actorId: String(actor?.id ?? ''),
            actorName,
            kind,
            icon,
            color,
            title: actorName,
            greeting: `${actorName} os apunta sin pestañear: «Hay quien paga bien por vuestra pista. ${bribe} monedas de oro ahora o resuelvo el encargo por las malas».`,
            cr,
            goldDemand: bribe,
            options: [
                {
                    id: 'pay',
                    label: `Saldar / Sobornar (${bribe} de oro)`,
                    icon: 'fa-coins',
                    goldCost: bribe,
                    disabled: gold < bribe,
                    reason: gold < bribe ? `No tenéis suficiente oro (${gold}/${bribe}).` : '',
                },
                { id: 'bluff', label: `Engañar / Convencer (CD ${bluffDc})`, icon: 'fa-mask', dc: bluffDc },
                { id: 'fight', label: 'Enfrentarle', icon: 'fa-khanda' },
                { id: 'flee', label: `Escapar (CD ${fleeDc})`, icon: 'fa-person-running', dc: fleeDc },
            ],
        };
    }

    if (kind === 'caravana') {
        return {
            actorId: String(actor?.id ?? ''),
            actorName,
            kind,
            icon,
            color,
            title: actorName,
            greeting: 'Una caravana mercante se detiene un momento: «Si buscáis provisiones frescas o noticias del camino, aún nos sobran fardos».',
            cr,
            goldDemand: SUPPLY_PRICE,
            options: [
                {
                    id: 'buy_supplies',
                    label: `Comprar provisiones (${SUPPLY_PRICE} de oro)`,
                    icon: 'fa-basket-shopping',
                    goldCost: SUPPLY_PRICE,
                    disabled: gold < SUPPLY_PRICE,
                    reason: gold < SUPPLY_PRICE ? `No tenéis suficiente oro (${gold}/${SUPPLY_PRICE}).` : '',
                },
                { id: 'rumors', label: 'Noticias del camino', icon: 'fa-comments' },
                { id: 'leave', label: 'Seguir viaje', icon: 'fa-road' },
            ],
        };
    }

    if (kind === 'patrulla') {
        if (activeBounty > 0) {
            const bluffDc = 12 + Math.floor(cr / 2);
            return {
                actorId: String(actor?.id ?? ''),
                actorName,
                kind,
                icon,
                color,
                title: actorName,
                greeting: `La patrulla os reconoce por los carteles de la comarca: «Tenéis una multa pendiente de ${activeBounty} de oro. Pagad o venid por la fuerza».`,
                cr,
                goldDemand: activeBounty,
                options: [
                    {
                        id: 'pay',
                        label: `Pagar multa (${activeBounty} de oro)`,
                        icon: 'fa-scale-balanced',
                        goldCost: activeBounty,
                        disabled: gold < activeBounty,
                        reason: gold < activeBounty ? `No tenéis suficiente oro (${gold}/${activeBounty}).` : '',
                    },
                    { id: 'bluff', label: `Convencer de que es un error (CD ${bluffDc})`, icon: 'fa-comments', dc: bluffDc },
                    { id: 'fight', label: 'Resistirse', icon: 'fa-khanda' },
                ],
            };
        }
        return {
            actorId: String(actor?.id ?? ''),
            actorName,
            kind,
            icon,
            color,
            title: actorName,
            greeting: 'La patrulla local os saluda con prudencia: «Los caminos andan revueltos. ¿Necesitáis un informe de la zona?».',
            cr,
            goldDemand: 0,
            options: [
                { id: 'rumors', label: 'Pedir informe del camino', icon: 'fa-comments' },
                { id: 'leave', label: 'Seguir viaje', icon: 'fa-road' },
            ],
        };
    }

    return {
        actorId: String(actor?.id ?? ''),
        actorName,
        kind,
        icon,
        color,
        title: actorName,
        greeting: `${actorName} os observa desde la ruta.`,
        cr,
        goldDemand: 0,
        options: [
            { id: 'rumors', label: 'Intercambiar noticias', icon: 'fa-comments' },
            { id: 'leave', label: 'Seguir viaje', icon: 'fa-road' },
        ],
    };
}

/**
 * Resuelve la decisión elegida en un encuentro estilo Bannerlord.
 *
 * @param {Object} input
 * @param {OverworldEncounter} input.encounter
 * @param {string} input.optionId
 * @param {any} input.actor
 * @param {() => number} [input.rollD20]
 * @param {number} [input.bonus]
 * @param {number} [input.partyGold]
 * @returns {{ok: boolean, outcome: 'combat'|'escaped'|'paid'|'peaceful'|'bought', goldDelta: number, resourcesDelta: Record<string, number>, removeActor: boolean, line: string, clearBounty?: boolean}}
 */
export function resolveOverworldEncounter({
    encounter, optionId, actor, rollD20 = () => 10, bonus = 0, partyGold = 0,
}) {
    const name = encounter?.actorName || String(actor?.name ?? 'El grupo');
    const option = encounter?.options?.find(o => o.id === optionId);
    const gold = Math.max(0, Math.floor(Number(partyGold) || 0));
    const mod = Math.floor(Number(bonus) || 0);

    if (!option) {
        return { ok: false, outcome: 'peaceful', goldDelta: 0, resourcesDelta: {}, removeActor: false, line: 'Opción no válida.' };
    }

    if (optionId === 'fight') {
        return { ok: true, outcome: 'combat', goldDelta: 0, resourcesDelta: {}, removeActor: true, line: `¡Entráis en combate contra ${name}!` };
    }

    if (optionId === 'leave') {
        return { ok: true, outcome: 'peaceful', goldDelta: 0, resourcesDelta: {}, removeActor: false, line: `Dejáis atrás a ${name} y seguís vuestro camino.` };
    }

    if (optionId === 'rumors') {
        return {
            ok: true,
            outcome: 'peaceful',
            goldDelta: 0,
            resourcesDelta: {},
            removeActor: false,
            line: `${name} comparte noticias sobre senderos seguros y peligros cercanos en la comarca.`,
        };
    }

    if (optionId === 'buy_supplies') {
        const cost = Number(option.goldCost) || SUPPLY_PRICE;
        if (gold < cost) {
            return { ok: false, outcome: 'peaceful', goldDelta: 0, resourcesDelta: {}, removeActor: false, line: `No tenéis suficiente oro (${gold}/${cost}).` };
        }
        return {
            ok: true,
            outcome: 'bought',
            goldDelta: -cost,
            resourcesDelta: { bayas: 3, agua_pura: 3, carne_cruda: 2 },
            removeActor: false,
            line: `Compráis provisiones a ${name} por ${cost} de oro (+3 bayas, +3 agua pura, +2 carne cruda).`,
        };
    }

    if (optionId === 'pay') {
        const cost = Number(option.goldCost) || Number(encounter.goldDemand) || 0;
        if (gold < cost) {
            return { ok: false, outcome: 'peaceful', goldDelta: 0, resourcesDelta: {}, removeActor: false, line: `No tenéis suficiente oro (${gold}/${cost}).` };
        }
        return {
            ok: true,
            outcome: 'paid',
            goldDelta: -cost,
            resourcesDelta: {},
            removeActor: false,
            clearBounty: encounter.kind === 'patrulla' || encounter.kind === 'cazador',
            line: `Entregáis ${cost} de oro a ${name} y os dejan marchar sin derramar sangre.`,
        };
    }

    if (optionId === 'intimidate' || optionId === 'bluff' || optionId === 'scare' || optionId === 'flee') {
        const dc = Math.max(5, Math.floor(Number(option.dc) || 12));
        const d20 = Math.max(1, Math.min(20, Math.floor(Number(rollD20()) || 10)));
        const total = d20 + mod;
        const ok = d20 === 20 || (d20 !== 1 && total >= dc);
        if (ok) {
            const what = optionId === 'scare'
                ? `Lográis ahuyentar a ${name} (tirada ${total} vs CD ${dc}).`
                : optionId === 'flee'
                    ? `Conseguís dejar atrás a ${name} (tirada ${total} vs CD ${dc}).`
                    : `Convencéis a ${name} para que os deje pasar (tirada ${total} vs CD ${dc}).`;
            return { ok: true, outcome: 'escaped', goldDelta: 0, resourcesDelta: {}, removeActor: false, line: what };
        }
        return {
            ok: true,
            outcome: 'combat',
            goldDelta: 0,
            resourcesDelta: {},
            removeActor: true,
            line: `Falla la maniobra (${total} vs CD ${dc}): ¡${name} se lanza al ataque!`,
        };
    }

    return { ok: false, outcome: 'peaceful', goldDelta: 0, resourcesDelta: {}, removeActor: false, line: 'No pasa nada.' };
}
