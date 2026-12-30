/**
 * SK5.2 y SK5.3 de wiki/ROADMAP_SKYRIM_2D.md — Hogar propio (Hearthfire),
 * Sala de Trofeos, Armería/Maniquíes, Alquimia experimental y Desencantamiento.
 *
 * Puro: sin DOM ni guardado directo.
 */

/** Niveles de propiedad personalizable. */
export const HOMESTEAD_TIERS = Object.freeze({
    cabana: { id: 'cabana', label: 'Cabaña de madera', cost: 120, maxRooms: 2, restHpBonus: 4 },
    casa: { id: 'casa', label: 'Casa solariega', cost: 280, maxRooms: 3, restHpBonus: 8 },
    torre: { id: 'torre', label: 'Torre del erudito', cost: 520, maxRooms: 4, restHpBonus: 12 },
    bastion: { id: 'bastion', label: 'Bastión del campeón', cost: 900, maxRooms: 5, restHpBonus: 18 },
});

const TIER_ORDER = ['cabana', 'casa', 'torre', 'bastion'];

/** 5 salas construibles estilo Hearthfire. */
export const HOMESTEAD_ROOMS = Object.freeze({
    sala_trofeos: { id: 'sala_trofeos', label: 'Sala de Trofeos', cost: 80, desc: 'Exhibe hasta 6 trofeos de Caza Élite con buffos pasivos.' },
    armeria: { id: 'armeria', label: 'Armería y Maniquíes', cost: 90, desc: 'Guarda e intercambia conjuntos de equipo rápidamente.' },
    laboratorio: { id: 'laboratorio', label: 'Laboratorio Alquímico y Rúnico', cost: 110, desc: 'Permite alquimia experimental y desencantamiento.' },
    establo: { id: 'establo', label: 'Establo y Corral', cost: 75, desc: 'Aloja fauna domada y mejora el viaje en grupo.' },
    alojamiento: { id: 'alojamiento', label: 'Alojamiento de Compañeros', cost: 85, desc: 'Mejora la recuperación del descanso y reúne a tu gente.' },
});

/** 8 ingredientes alineados con `survival-resources.js` y sus 2 propiedades ocultas. */
export const ALCHEMY_INGREDIENTS = Object.freeze({
    hierbas: { id: 'hierbas', label: 'Hierbas medicinales', properties: ['curacion', 'claridad'] },
    setas: { id: 'setas', label: 'Setas del bosque', properties: ['veneno', 'sigilo'] },
    bayas: { id: 'bayas', label: 'Bayas silvestres', properties: ['curacion', 'vigor'] },
    agua_pura: { id: 'agua_pura', label: 'Agua purificada', properties: ['claridad', 'vigor'] },
    hueso: { id: 'hueso', label: 'Hueso molido', properties: ['veneno', 'fuego'] },
    piel_cruda: { id: 'piel_cruda', label: 'Extracto de piel', properties: ['sigilo', 'vigor'] },
    silex: { id: 'silex', label: 'Polvo de sílex', properties: ['fuego', 'claridad'] },
    hierro: { id: 'hierro', label: 'Limaduras de hierro', properties: ['fuego', 'vigor'] },
});

/** Pociones resultantes de combinar dos ingredientes con propiedad compartida. */
export const ALCHEMY_POTIONS = Object.freeze({
    curacion: { name: 'Poción de curación menor', effect: '+12 PG al beberla.', value: 35 },
    vigor: { name: 'Elixir de vigor', effect: '+2 a Atletismo y energía durante 1 día.', value: 30 },
    sigilo: { name: 'Tintura de sombra', effect: 'Ventaja en la próxima prueba de Sigilo.', value: 40 },
    fuego: { name: 'Frasco alquímico ígneo', effect: '2d6 de daño de fuego en área pequeña.', value: 45 },
    veneno: { name: 'Veneno de hoja verde', effect: '+1d6 daño de veneno en el siguiente golpe.', value: 40 },
    claridad: { name: 'Infusión de claridad mental', effect: '+1 a salvaciones de Sabiduría/Inteligencia.', value: 35 },
});

/**
 * @typedef {Object} HomesteadState
 * @property {string} tier
 * @property {string} name
 * @property {string[]} rooms
 * @property {Array<{id: string, label: string, bonus: string}>} trophies
 * @property {Record<string, any[]>} mannequins
 * @property {Record<string, string[]>} discoveredProperties
 * @property {string[]} learnedEnchantments
 * @property {Array<{name: string, effect: string, value: number}>} brewedPotions
 */

/** @returns {HomesteadState} */
export function defaultHomesteadState() {
    return {
        tier: '',
        name: '',
        rooms: [],
        trophies: [],
        mannequins: {},
        discoveredProperties: {},
        learnedEnchantments: [],
        brewedPotions: [],
    };
}

/**
 * Normaliza el estado del hogar.
 *
 * @param {any} raw
 * @returns {HomesteadState}
 */
export function normalizeHomesteadState(raw) {
    const base = defaultHomesteadState();
    if (!raw || typeof raw !== 'object') return base;
    base.tier = raw.tier && raw.tier in HOMESTEAD_TIERS ? String(raw.tier) : '';
    base.name = String(raw.name ?? '').trim();
    base.rooms = Array.isArray(raw.rooms)
        ? [...new Set(raw.rooms.map((/** @type {any} */ r) => String(r ?? '').trim()).filter((/** @type {string} */ r) => r in HOMESTEAD_ROOMS))]
        : [];
    base.trophies = Array.isArray(raw.trophies) ? raw.trophies.slice(0, 6).filter((/** @type {any} */ t) => t?.id) : [];
    base.mannequins = raw.mannequins && typeof raw.mannequins === 'object' ? { ...raw.mannequins } : {};
    base.discoveredProperties = raw.discoveredProperties && typeof raw.discoveredProperties === 'object' ? { ...raw.discoveredProperties } : {};
    base.learnedEnchantments = Array.isArray(raw.learnedEnchantments)
        ? [...new Set(raw.learnedEnchantments.map((/** @type {any} */ e) => String(e ?? '').trim()).filter(Boolean))]
        : [];
    base.brewedPotions = Array.isArray(raw.brewedPotions) ? raw.brewedPotions.slice(-30) : [];
    return base;
}

/**
 * Compra o mejora la propiedad del jugador.
 *
 * @param {any} rawState
 * @param {string} tierId
 * @param {{gold?: number, name?: string}} [options]
 */
export function acquireOrUpgradeHomestead(rawState, tierId, { gold = 0, name = '' } = {}) {
    const state = normalizeHomesteadState(rawState);
    const def = HOMESTEAD_TIERS[/** @type {keyof typeof HOMESTEAD_TIERS} */ (tierId)];
    if (!def) return { ok: false, cost: 0, state, line: 'Ese tipo de propiedad no existe.' };
    const curIdx = state.tier ? TIER_ORDER.indexOf(state.tier) : -1;
    const targetIdx = TIER_ORDER.indexOf(tierId);
    if (targetIdx <= curIdx) {
        return { ok: false, cost: 0, state, line: `Ya poseéis una propiedad igual o superior (${HOMESTEAD_TIERS[/** @type {keyof typeof HOMESTEAD_TIERS} */ (state.tier)].label}).` };
    }
    const prevCost = curIdx >= 0 ? HOMESTEAD_TIERS[/** @type {keyof typeof HOMESTEAD_TIERS} */ (TIER_ORDER[curIdx])].cost : 0;
    const cost = Math.max(0, def.cost - prevCost);
    if ((Number(gold) || 0) < cost) {
        return { ok: false, cost, state, line: `Faltan monedas: ${def.label} cuesta ${cost} de oro.` };
    }
    state.tier = def.id;
    state.name = String(name || state.name || def.label).trim();
    return {
        ok: true,
        cost,
        state,
        line: curIdx < 0
            ? `Adquirís vuestro hogar: ${state.name} (${def.label}, hasta ${def.maxRooms} salas).`
            : `Mejoráis vuestro hogar a ${def.label} («${state.name}», hasta ${def.maxRooms} salas).`,
    };
}

/**
 * Construye una sala dentro del hogar según la capacidad del nivel de propiedad.
 *
 * @param {any} rawState
 * @param {string} roomId
 * @param {{gold?: number}} [options]
 */
export function buildHomesteadRoom(rawState, roomId, { gold = 0 } = {}) {
    const state = normalizeHomesteadState(rawState);
    if (!state.tier) return { ok: false, cost: 0, state, line: 'Primero debéis adquirir un hogar.' };
    const tierDef = HOMESTEAD_TIERS[/** @type {keyof typeof HOMESTEAD_TIERS} */ (state.tier)];
    const roomDef = HOMESTEAD_ROOMS[/** @type {keyof typeof HOMESTEAD_ROOMS} */ (roomId)];
    if (!roomDef) return { ok: false, cost: 0, state, line: 'Esa sala no existe.' };
    if (state.rooms.includes(roomId)) return { ok: false, cost: 0, state, line: `${roomDef.label} ya está construida.` };
    if (state.rooms.length >= tierDef.maxRooms) {
        return { ok: false, cost: 0, state, line: `Vuestra ${tierDef.label} no admite más salas (máximo ${tierDef.maxRooms}).` };
    }
    if ((Number(gold) || 0) < roomDef.cost) {
        return { ok: false, cost: roomDef.cost, state, line: `Necesitáis ${roomDef.cost} de oro para construir ${roomDef.label}.` };
    }
    state.rooms.push(roomId);
    return { ok: true, cost: roomDef.cost, state, line: `Construís ${roomDef.label} en «${state.name}».` };
}

/**
 * Cuelga un trofeo en la Sala de Trofeos (máximo 6, sin duplicados).
 *
 * @param {any} rawState
 * @param {{id: string, label: string, bonus?: string}} trophy
 */
export function mountTrophy(rawState, trophy) {
    const state = normalizeHomesteadState(rawState);
    if (!state.rooms.includes('sala_trofeos')) {
        return { ok: false, state, line: 'Necesitáis construir la Sala de Trofeos primero.' };
    }
    if (!trophy?.id || !trophy?.label) {
        return { ok: false, state, line: 'Trofeo no válido.' };
    }
    if (state.trophies.some(t => t.id === trophy.id)) {
        return { ok: false, state, line: `${trophy.label} ya está expuesto.` };
    }
    if (state.trophies.length >= 6) {
        return { ok: false, state, line: 'La Sala de Trofeos ya tiene 6 trofeos expuestos.' };
    }
    state.trophies.push({ id: String(trophy.id), label: String(trophy.label), bonus: String(trophy.bonus || '+1 moral en campaña') });
    return { ok: true, state, line: `Colgáis el trofeo «${trophy.label}» en la Sala de Trofeos.` };
}

/**
 * Guarda un conjunto de equipo en un maniquí de la Armería.
 *
 * @param {any} rawState
 * @param {string} slotName
 * @param {any[]} items
 */
export function storeMannequinLoadout(rawState, slotName, items) {
    const state = normalizeHomesteadState(rawState);
    if (!state.rooms.includes('armeria')) {
        return { ok: false, state, line: 'Necesitáis construir la Armería y Maniquíes primero.' };
    }
    const key = String(slotName || 'Maniquí 1').trim();
    state.mannequins[key] = Array.isArray(items) ? [...items] : [];
    return { ok: true, state, line: `Conjunto guardado en el maniquí «${key}» (${state.mannequins[key].length} piezas).` };
}

/**
 * Recupera el conjunto guardado en un maniquí de la Armería.
 *
 * @param {any} rawState
 * @param {string} slotName
 */
export function swapMannequinLoadout(rawState, slotName) {
    const state = normalizeHomesteadState(rawState);
    if (!state.rooms.includes('armeria')) {
        return { ok: false, items: [], state, line: 'Necesitáis construir la Armería y Maniquíes primero.' };
    }
    const key = String(slotName || '').trim();
    const items = Array.isArray(state.mannequins[key]) ? [...state.mannequins[key]] : [];
    if (items.length === 0) {
        return { ok: false, items: [], state, line: `El maniquí «${key}» está vacío.` };
    }
    return { ok: true, items, state, line: `Intercambiáis al equipo del maniquí «${key}» (${items.length} piezas).` };
}

/**
 * SK5.3: Combina dos ingredientes para descubrir propiedades compartidas y fabricar una poción.
 *
 * @param {any} rawState
 * @param {string} ingA
 * @param {string} ingB
 */
export function experimentAlchemy(rawState, ingA, ingB) {
    const state = normalizeHomesteadState(rawState);
    const a = ALCHEMY_INGREDIENTS[/** @type {keyof typeof ALCHEMY_INGREDIENTS} */ (ingA)];
    const b = ALCHEMY_INGREDIENTS[/** @type {keyof typeof ALCHEMY_INGREDIENTS} */ (ingB)];
    if (!a || !b || a.id === b.id) {
        return { ok: false, discovered: null, potion: null, state, line: 'Elige dos ingredientes distintos válidos para experimentar.' };
    }
    const shared = a.properties.find(p => b.properties.includes(p)) ?? null;
    if (!shared) {
        return {
            ok: false,
            discovered: null,
            potion: null,
            state,
            line: `Mezcláis ${a.label} y ${b.label}, pero se neutralizan sin efecto.`,
        };
    }
    for (const id of [a.id, b.id]) {
        const known = new Set(Array.isArray(state.discoveredProperties[id]) ? state.discoveredProperties[id] : []);
        known.add(shared);
        state.discoveredProperties[id] = [...known];
    }
    const potion = { ...ALCHEMY_POTIONS[/** @type {keyof typeof ALCHEMY_POTIONS} */ (shared)] };
    state.brewedPotions.push(potion);
    return {
        ok: true,
        discovered: shared,
        potion,
        state,
        line: `¡Descubrís la propiedad «${shared}» en ${a.label} y ${b.label}! Creáis: ${potion.name}.`,
    };
}

/**
 * SK5.3: Desencanta un objeto mágico/raro/legendario/reliquia para aprender su encantamiento.
 *
 * @param {any} rawState
 * @param {any} item
 */
export function disenchantItem(rawState, item) {
    const state = normalizeHomesteadState(rawState);
    const rarity = String(item?.rarity ?? item?.tier ?? '').toLowerCase();
    const isMagic = Boolean(item?.magic || /m[aá]gic|raro|rar[ao]|legendari|reliquia|[eé]pic/.test(rarity));
    if (!item?.name || !isMagic) {
        return { ok: false, enchantment: '', state, line: 'Solo se pueden desencantar objetos mágicos, raros, épicos o reliquias.' };
    }
    const enchantment = String(item.enchantment || item.effect || `Esencia de ${item.name}`).trim();
    if (state.learnedEnchantments.includes(enchantment)) {
        return { ok: false, enchantment, state, line: `Ya conocéis el encantamiento «${enchantment}».` };
    }
    state.learnedEnchantments.push(enchantment);
    return {
        ok: true,
        enchantment,
        state,
        line: `Desencantáis «${item.name}» y aprendéis la runa: ${enchantment}.`,
    };
}

/**
 * Calcula los bonos pasivos acumulados del hogar.
 *
 * @param {any} rawState
 * @param {number} [tamedCount]
 */
export function homesteadPassiveBonuses(rawState, tamedCount = 0) {
    const state = normalizeHomesteadState(rawState);
    const tierDef = state.tier ? HOMESTEAD_TIERS[/** @type {keyof typeof HOMESTEAD_TIERS} */ (state.tier)] : null;
    const hasLodging = state.rooms.includes('alojamiento');
    const hasStable = state.rooms.includes('establo');
    return {
        trophyBonuses: state.trophies.map(t => `${t.label}: ${t.bonus}`),
        restHpBonus: (tierDef?.restHpBonus ?? 0) + (hasLodging ? 6 : 0),
        stableTravelBonus: hasStable ? Math.min(0.25, 0.05 + Math.max(0, Number(tamedCount) || 0) * 0.03) : 0,
        learnedEnchantmentsCount: state.learnedEnchantments.length,
        roomsCount: state.rooms.length,
    };
}
