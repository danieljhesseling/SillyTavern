/**
 * SK3 de wiki/ROADMAP_SKYRIM_2D.md — 4 Órdenes ingresables, rangos internos, tensiones,
 * cadenas de 5 misiones con giro, encargos radiantes infinitos y reliquias exclusivas.
 *
 * Puro: sin DOM ni guardado directo. Determinista mediante semilla/RNG.
 */

import { createSeededRandom } from '../combat/seeded-random.js';

/** 5 rangos internos para cada orden. */
export const ORDER_RANKS = Object.freeze([
    { id: 'iniciado', label: 'Iniciado', minPoints: 0, stipend: 15 },
    { id: 'agente', label: 'Agente', minPoints: 25, stipend: 30 },
    { id: 'veterano', label: 'Veterano', minPoints: 60, stipend: 55 },
    { id: 'campeon', label: 'Campeón', minPoints: 110, stipend: 90 },
    { id: 'maestro', label: 'Maestro', minPoints: 180, stipend: 140 },
]);

/**
 * @typedef {Object} OrderMissionDef
 * @property {string} id
 * @property {string} title
 * @property {string} objective
 * @property {number} points
 * @property {number} rewardGold
 * @property {boolean} [isTwist]
 */

/**
 * @typedef {Object} GuildOrderDef
 * @property {string} id
 * @property {string} name
 * @property {string} recruiter
 * @property {string} seat
 * @property {string} rival
 * @property {string} perk
 * @property {{name: string, rarity: string, slot: string, bonus: string}} relic
 * @property {OrderMissionDef[]} chain
 * @property {string[]} radiantPool
 */

/** @type {Record<string, GuildOrderDef>} */
export const GUILD_ORDERS = Object.freeze({
    orden_alba: {
        id: 'orden_alba',
        name: 'Orden del Alba',
        recruiter: 'Capitana Valeria',
        seat: 'Bastión del Alba',
        rival: 'cofradia_sombra',
        perk: '+1 a salvaciones contra miedo y descuento en forja militar.',
        relic: { name: 'Aegis del Alba', rarity: 'legendaria', slot: 'escudo', bonus: '+2 CA y aura solar en combate.' },
        chain: [
            { id: 'alba-1', title: 'Juramento de la Guardia', objective: 'Despejar el camino oriental de saqueadores.', points: 30, rewardGold: 45 },
            { id: 'alba-2', title: 'Cenizas en la Cripta', objective: 'Purgar el osario profanado bajo el priorato.', points: 35, rewardGold: 65 },
            { id: 'alba-3', title: 'El Convoy del Trigo', objective: 'Escoltar la caravana de invierno hasta la muralla.', points: 40, rewardGold: 85 },
            { id: 'alba-4', title: 'El Estandarte Quebrado', objective: 'Descubrir que el maestre vendía salvoconductos a la Sombra y exponer la traición.', points: 45, rewardGold: 110, isTwist: true },
            { id: 'alba-5', title: 'Vigilia del Amanecer', objective: 'Repeler el asalto final y alzar de nuevo el estandarte.', points: 50, rewardGold: 160 },
        ],
        radiantPool: [
            'Limpiar una guarida de no-muertos cercana',
            'Defender una aldea fronteriza del ataque de bandidos',
            'Escoltar un carro de suministros de la guardia',
        ],
    },
    cofradia_sombra: {
        id: 'cofradia_sombra',
        name: 'Cofradía de la Sombra',
        recruiter: 'Vesper el Gris',
        seat: 'Cisterna de las Sombras',
        rival: 'orden_alba',
        perk: 'Acceso a peristas y +2 al forzar cerraduras comunes.',
        relic: { name: 'Ganzúas Maestras del Velo', rarity: 'legendaria', slot: 'manos', bonus: 'Ventaja en cerraduras y sigilo nocturno.' },
        chain: [
            { id: 'sombra-1', title: 'Manos Limpias', objective: 'Sustraer el libro de cuentas del cobrador sin ser visto.', points: 30, rewardGold: 55 },
            { id: 'sombra-2', title: 'La Red del Muelle', objective: 'Recuperar el alijo perdido en los almacenes del puerto.', points: 35, rewardGold: 75 },
            { id: 'sombra-3', title: 'Ecos en la Ópera', objective: 'Chantajear al magistrado usando su correspondencia sellada.', points: 40, rewardGold: 95 },
            { id: 'sombra-4', title: 'El Contrato Falso', objective: 'Descubrir que el propio Vesper tendió una trampa para limpiar rivales internos.', points: 45, rewardGold: 120, isTwist: true },
            { id: 'sombra-5', title: 'La Cámara del Silencio', objective: 'Dar el golpe definitivo en la bóveda noble y escapar por la cisterna.', points: 50, rewardGold: 190 },
        ],
        radiantPool: [
            'Sustraer una joya de un comerciante corrupto',
            'Colocar una carta comprometedora en una mansión',
            'Recuperar mercancía incautada en la aduana',
        ],
    },
    circulo_arcano: {
        id: 'circulo_arcano',
        name: 'Círculo Arcano',
        recruiter: 'Archimaga Seraphina',
        seat: 'Torre del Ojo Astral',
        rival: 'hermandad_cazadores',
        perk: '-10 % coste en encantamiento e identificación de reliquias.',
        relic: { name: 'Tomo del Sello Primordial', rarity: 'legendaria', slot: 'accesorio', bonus: '+1 a la CD de conjuros y ranura adicional menor.' },
        chain: [
            { id: 'arcano-1', title: 'Chispas en el Menhir', objective: 'Estabilizar una grieta rúnica en las colinas.', points: 30, rewardGold: 50 },
            { id: 'arcano-2', title: 'Tinta de Obsidiana', objective: 'Recuperar los volúmenes prohibidos de la abadía en ruinas.', points: 35, rewardGold: 70 },
            { id: 'arcano-3', title: 'El Autómata Errante', objective: 'Desactivar el gólem de bronce desbocado sin destruirlo.', points: 40, rewardGold: 90 },
            { id: 'arcano-4', title: 'La Fractura del Círculo', objective: 'Desvelar que el ritual del consejo estaba alimentando una fisura del Abismo.', points: 45, rewardGold: 115, isTwist: true },
            { id: 'arcano-5', title: 'Sello del Firmamento', objective: 'Sellar la anomalía mayor en la cúspide de la torre.', points: 50, rewardGold: 175 },
        ],
        radiantPool: [
            'Recoger polvo de cristal en una anomalía mágica',
            'Entregar un grimorio sellado a un eremita',
            'Neutralizar un foco de energía arcana inestable',
        ],
    },
    hermandad_cazadores: {
        id: 'hermandad_cazadores',
        name: 'Hermandad de Cazadores',
        recruiter: 'Maestre Kaelen',
        seat: 'Pabellón del Colmillo',
        rival: 'circulo_arcano',
        perk: '+2 daño contra bestias/monstruosidades y mejor botín de trofeos.',
        relic: { name: 'Medallón de Plata Rúnica', rarity: 'legendaria', slot: 'amuleto', bonus: 'Detecta alfas cercanos y resiste venenos.' },
        chain: [
            { id: 'caza-1', title: 'Sangre en la Escarcha', objective: 'Rastrear la manada de huargos que asedia la sierra.', points: 30, rewardGold: 50 },
            { id: 'caza-2', title: 'El Veneno del Pantano', objective: 'Cazar a la matriarca de las ciénagas y extraer su glándula.', points: 35, rewardGold: 70 },
            { id: 'caza-3', title: 'Nido en la Atalaya', objective: 'Abatir al grifo que bloquea los pasos de montaña.', points: 40, rewardGold: 95 },
            { id: 'caza-4', title: 'La Marca del Experimento', objective: 'Descubrir que la bestia alfa fue mutada por el Círculo Arcano.', points: 45, rewardGold: 120, isTwist: true },
            { id: 'caza-5', title: 'La Gran Batida', objective: 'Dar caza al depredador ancestral en su propia guarida.', points: 50, rewardGold: 185 },
        ],
        radiantPool: [
            'Abatir una bestia herida que merodea el bosque',
            'Investigar huellas de alfa junto al río',
            'Recuperar trofeos de una partida desaparecida',
        ],
    },
});

/**
 * @typedef {Object} OrderMemberState
 * @property {boolean} joined
 * @property {number} joinedDay
 * @property {number} points
 * @property {number} step Número de misiones de cadena completadas (0..5).
 * @property {number} radiantDone Encargos radiantes completados tras la cadena.
 * @property {boolean} relicClaimed
 */

/**
 * @returns {Record<string, OrderMemberState>}
 */
export function defaultOrdersState() {
    /** @type {Record<string, OrderMemberState>} */
    const out = {};
    for (const id of Object.keys(GUILD_ORDERS)) {
        out[id] = {
            joined: false,
            joinedDay: 0,
            points: 0,
            step: 0,
            radiantDone: 0,
            relicClaimed: false,
        };
    }
    return out;
}

/**
 * Normaliza el estado persistido de las 4 órdenes.
 *
 * @param {any} raw
 * @returns {Record<string, OrderMemberState>}
 */
export function normalizeOrdersState(raw) {
    const base = defaultOrdersState();
    if (!raw || typeof raw !== 'object') return base;
    for (const id of Object.keys(GUILD_ORDERS)) {
        const src = raw[id];
        if (!src || typeof src !== 'object') continue;
        base[id] = {
            joined: Boolean(src.joined),
            joinedDay: Math.max(0, Math.floor(Number(src.joinedDay) || 0)),
            points: Math.max(0, Math.floor(Number(src.points) || 0)),
            step: Math.max(0, Math.min(GUILD_ORDERS[id].chain.length, Math.floor(Number(src.step) || 0))),
            radiantDone: Math.max(0, Math.floor(Number(src.radiantDone) || 0)),
            relicClaimed: Boolean(src.relicClaimed),
        };
    }
    return base;
}

/**
 * Calcula el rango interno correspondiente a una puntuación.
 *
 * @param {number} points
 */
export function rankForPoints(points) {
    const p = Math.max(0, Math.floor(Number(points) || 0));
    let current = ORDER_RANKS[0];
    for (const rank of ORDER_RANKS) {
        if (p >= rank.minPoints) current = rank;
    }
    return current;
}

/**
 * Inscribe al grupo en una orden. Si ya pertenece a la orden rival, aplica tensión (-10 puntos).
 *
 * @param {any} rawState
 * @param {string} orderId
 * @param {{day?: number}} [options]
 */
export function joinGuildOrder(rawState, orderId, { day = 1 } = {}) {
    const state = normalizeOrdersState(rawState);
    const def = GUILD_ORDERS[orderId];
    if (!def) {
        return { ok: false, state, tensionLine: '', line: 'Esa orden no existe.' };
    }
    if (state[orderId].joined) {
        return { ok: true, state, tensionLine: '', line: `Ya pertenecéis a ${def.name}.` };
    }
    state[orderId] = {
        ...state[orderId],
        joined: true,
        joinedDay: Math.max(1, Math.floor(Number(day) || 1)),
    };
    let tensionLine = '';
    const rivalDef = GUILD_ORDERS[def.rival];
    if (rivalDef && state[def.rival]?.joined) {
        const before = state[def.rival].points;
        const after = Math.max(0, before - 10);
        state[def.rival] = { ...state[def.rival], points: after };
        tensionLine = `Tensión: ${rivalDef.name} ve con recelo vuestra alianza con ${def.name} (-10 prestigio).`;
    }
    return {
        ok: true,
        state,
        tensionLine,
        line: `Os alistáis en ${def.name} bajo ${def.recruiter} (${def.seat}).${tensionLine ? ` ${tensionLine}` : ''}`,
    };
}

/**
 * Genera un encargo radiante determinista para una orden.
 *
 * @param {string} orderId
 * @param {string} [seed]
 */
export function generateRadiantJob(orderId, seed = 'radiante') {
    const def = GUILD_ORDERS[orderId];
    if (!def) return null;
    const rng = createSeededRandom(`${orderId}:${seed}`);
    const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * def.radiantPool.length);
    const objective = def.radiantPool[idx];
    const rewardGold = 35 + Math.floor(rng() * 30);
    return {
        id: `rad-${orderId}-${seed}`,
        title: `Encargo de ${def.name}`,
        objective,
        rewardGold,
        points: 20,
    };
}

/**
 * Avanza la cadena de 5 misiones de la orden (o un encargo radiante si ya concluyó).
 *
 * @param {any} rawState
 * @param {string} orderId
 * @param {{day?: number, seed?: string}} [options]
 */
export function advanceOrderMission(rawState, orderId, { day = 1, seed = '' } = {}) {
    const state = normalizeOrdersState(rawState);
    const def = GUILD_ORDERS[orderId];
    if (!def) {
        return { ok: false, state, mission: null, isTwist: false, rankedUp: false, newRank: ORDER_RANKS[0], relicGranted: null, goldReward: 0, line: 'Esa orden no existe.' };
    }
    if (!state[orderId].joined) {
        return { ok: false, state, mission: null, isTwist: false, rankedUp: false, newRank: ORDER_RANKS[0], relicGranted: null, goldReward: 0, line: `Primero debéis alistaros en ${def.name}.` };
    }
    const entry = { ...state[orderId] };
    const prevRank = rankForPoints(entry.points);

    /** @type {OrderMissionDef|{id: string, title: string, objective: string, rewardGold: number, points: number, isTwist?: boolean}} */
    let mission;
    let isTwist = false;
    if (entry.step < def.chain.length) {
        mission = def.chain[entry.step];
        isTwist = Boolean(mission.isTwist);
        entry.step += 1;
    } else {
        const rad = generateRadiantJob(orderId, seed || `d${day}-r${entry.radiantDone + 1}`);
        mission = rad ?? { id: `rad-${orderId}`, title: `Encargo de ${def.name}`, objective: def.radiantPool[0], rewardGold: 40, points: 20 };
        entry.radiantDone += 1;
    }

    entry.points += Number(mission.points) || 20;
    const newRank = rankForPoints(entry.points);
    const rankedUp = newRank.minPoints > prevRank.minPoints;

    let relicGranted = null;
    if (!entry.relicClaimed && (entry.step >= def.chain.length || newRank.id === 'maestro')) {
        entry.relicClaimed = true;
        relicGranted = { ...def.relic, orderId };
    }

    state[orderId] = entry;
    const parts = [`Completado en ${def.name}: «${mission.title}» (+${mission.rewardGold} oro, +${mission.points} prestigio).`];
    if (isTwist) parts.push('¡Giro en la trama de la orden!');
    if (rankedUp) parts.push(`¡Ascendéis a rango ${newRank.label}!`);
    if (relicGranted) parts.push(`¡Reliquia exclusiva obtenida: ${relicGranted.name}!`);

    return {
        ok: true,
        state,
        mission,
        isTwist,
        rankedUp,
        newRank,
        relicGranted,
        goldReward: Number(mission.rewardGold) || 0,
        line: parts.join(' '),
    };
}

/**
 * Resume salario semanal, órdenes activas, reliquias y ventajas pasivas del jugador.
 *
 * @param {any} rawState
 */
export function orderBonuses(rawState) {
    const state = normalizeOrdersState(rawState);
    let totalStipend = 0;
    /** @type {Array<{id: string, name: string, rank: string, points: number, step: number}>} */
    const activeOrders = [];
    /** @type {Array<{orderId: string, name: string, rarity: string, slot: string, bonus: string}>} */
    const relics = [];
    /** @type {string[]} */
    const perks = [];

    for (const [id, def] of Object.entries(GUILD_ORDERS)) {
        const entry = state[id];
        if (!entry?.joined) continue;
        const rank = rankForPoints(entry.points);
        totalStipend += rank.stipend;
        activeOrders.push({ id, name: def.name, rank: rank.label, points: entry.points, step: entry.step });
        perks.push(`${def.name}: ${def.perk}`);
        if (entry.relicClaimed) relics.push({ orderId: id, ...def.relic });
    }

    return { totalStipend, activeOrders, relics, perks };
}
