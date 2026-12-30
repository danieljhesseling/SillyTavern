/**
 * Generador y motor puro del Tablón de Anuncios del Mundo Abierto (Oleada G2).
 *
 * Convive con el Tablón de Campañas (historias escritas) y ofrece encargos deterministas
 * por semana, localidad y rango actual (`[rango - 1, rango, rango + 1]`):
 * - En rangos **F** y **E**, funciona como tutorial orgánico de Overworld, recolección,
 *   producción/cocina y combate inicial.
 * - En rangos **D → S**, escala hacia ruinas, cuevas, entregas lejanas, alfas y amenazas élite;
 *   un Rango A nunca verá recados triviales de madera junto al puerto.
 *
 * Puro y determinista: sin DOM ni guardado.
 */

import { createSeededRandom } from '../combat/seeded-random.js';
import { RESOURCES, BIOME_NODES } from './survival-resources.js';
import { TERRAIN_HARVEST_SPEC } from '../world/overworld-resources.js';
import { COOKING_RECIPES, CRAFT_RECIPES } from './survival-crafting.js';
import {
    adventurerRankIndex,
    adventurerRankSpec,
    allowedNoticeRanksFor,
    awardGuildPoints,
    normalizeGuildProgression,
} from './guild-progression.js';

/** Categorías visibles del tablón de anuncios. */
export const NOTICE_CATEGORIES = Object.freeze({
    gather: { id: 'gather', label: 'Recolección', icon: 'fa-leaf' },
    craft: { id: 'craft', label: 'Producción', icon: 'fa-hammer' },
    hunt: { id: 'hunt', label: 'Caza', icon: 'fa-khanda' },
    explore: { id: 'explore', label: 'Exploración', icon: 'fa-compass' },
    delivery: { id: 'delivery', label: 'Entregas', icon: 'fa-scroll' },
});

const PATRONS = [
    'Brunilda', 'Marisa', 'Tomás', 'Ramiro', 'Madre Elvira',
    'El concejo del puerto', 'Un mercader de paso', 'La guardia local',
];

const GATHER_BY_RANK = /** @type {Record<string, Array<{resourceId: string, amount: number, biomeHint: string, title: string}>>} */ ({
    F: [
        { resourceId: 'madera', amount: 3, biomeHint: 'bosque cercano', title: 'Leña para la cocina del puerto' },
        { resourceId: 'bayas', amount: 3, biomeHint: 'pradera o bosque', title: 'Cesta de bayas silvestres' },
        { resourceId: 'hierbas', amount: 2, biomeHint: 'pradera o pantano', title: 'Hierbas frescas para la capilla' },
        { resourceId: 'piedra', amount: 3, biomeHint: 'sierra o costa rocosa', title: 'Sillares sueltos para el muelle' },
    ],
    E: [
        { resourceId: 'madera', amount: 5, biomeHint: 'bosque denso', title: 'Tablones para reparar la empalizada' },
        { resourceId: 'hierro', amount: 2, biomeHint: 'sierra rocosa', title: 'Veta de hierro para la herrería' },
        { resourceId: 'carne_cruda', amount: 3, biomeHint: 'bosque o llanura', title: 'Suministro de carne fresca' },
        { resourceId: 'pescado', amount: 4, biomeHint: 'costa pedregosa', title: 'Pesca del día para la posada' },
    ],
    D: [
        { resourceId: 'hierro', amount: 4, biomeHint: 'sierra rocosa', title: 'Lote de hierro de montaña' },
        { resourceId: 'carbon', amount: 4, biomeHint: 'sierra o ciénaga', title: 'Carbón para el horno del gremio' },
    ],
    C: [
        { resourceId: 'plata', amount: 2, biomeHint: 'vetas profundas de montaña', title: 'Mineral de plata para encargos sacros' },
        { resourceId: 'cristal_escarcha', amount: 2, biomeHint: 'tundra helada', title: 'Cristales de escarcha para el archivo' },
    ],
    B: [
        { resourceId: 'plata', amount: 3, biomeHint: 'vetas profundas de montaña', title: 'Lingotes de plata pura' },
        { resourceId: 'resina_ignea', amount: 3, biomeHint: 'dunas o bosques viejos', title: 'Resina ígnea de alta pureza' },
    ],
});

const CRAFT_BY_RANK = /** @type {Record<string, Array<{recipeId: string, kind: 'cook'|'craft', amount: number, title: string}>>} */ ({
    F: [
        { recipeId: 'carne_brasa', kind: 'cook', amount: 1, title: 'Primera comida en la hoguera' },
        { recipeId: 'sopa_bayas', kind: 'cook', amount: 1, title: 'Caldo caliente para la guardia' },
        { recipeId: 'antorcha_duradera', kind: 'craft', amount: 1, title: 'Fabricar una antorcha duradera' },
        { recipeId: 'hacha_piedra', kind: 'craft', amount: 1, title: 'Tallar un hacha de sílex' },
        { recipeId: 'vendaje_fibra', kind: 'craft', amount: 1, title: 'Preparar vendaje de fibra' },
    ],
    E: [
        { recipeId: 'racion_ahumada', kind: 'cook', amount: 1, title: 'Raciones ahumadas para patrulla' },
        { recipeId: 'flechas_caza', kind: 'craft', amount: 1, title: 'Lote de flechas de caza' },
        { recipeId: 'saco_dormir', kind: 'craft', amount: 1, title: 'Coser un saco de dormir' },
    ],
    D: [
        { recipeId: 'estofado_caza', kind: 'cook', amount: 1, title: 'Estofado de caza mayor' },
        { recipeId: 'hacha_hierro', kind: 'craft', amount: 1, title: 'Forjar un hacha de hierro' },
    ],
    C: [
        { recipeId: 'abrigo_pieles', kind: 'craft', amount: 1, title: 'Confeccionar abrigo de pieles gruesas' },
        { recipeId: 'pico_hierro', kind: 'craft', amount: 1, title: 'Forjar un pico de hierro reforzado' },
    ],
});

const HUNT_TITLES = /** @type {Record<string, string[]>} */ ({
    F: ['Alimañas en el lindero', 'Ratas en los graneros del puerto', 'Manada nerviosa en el sendero'],
    E: ['Salteadores del camino viejo', 'Perros salvajes tras el rebaño', 'Puesto de ojeadores bandidos'],
    D: ['Patrulla de forajidos en el cruce', 'Lobo huargo junto al molino', 'Banda del vado'],
    C: ['Asalto al refugio de contrabandistas', 'Banda veterana de la sierra', 'Custodios profanados de la cripta'],
    B: ['Caza del Alfa de la hondonada', 'Bestia de la frontera', 'Saqueadores de la torre norte'],
    A: ['Caza élite: Azote de la comarca', 'Guardián anciano de las ruinas', 'Cazador renegado de élite'],
    S: ['Calamidad de las tierras altas', 'Señor del Abismo exterior', 'Amenaza legendaria del reino'],
});

const EXPLORE_TITLES = /** @type {Record<string, string[]>} */ ({
    F: ['Reconocer el sendero cercano', 'Señalizar un claro del bosque'],
    E: ['Inspeccionar unas ruinas próximas', 'Explorar la gruta del eco'],
    D: ['Cartografiar una cueva olvidada', 'Recuperar notas de la atalaya'],
    C: ['Despejar la cripta sellada', 'Sellar el altar profanado'],
    B: ['Registrar la guarida del Alfa', 'Asegurar la torre fronteriza'],
    A: ['Expedición a las ruinas maestras', 'Abrir ruta en el bastión oculto'],
    S: ['Sondear la grieta legendaria', 'Descubrir el santuario perdido'],
});

/** @param {Array<any>} arr @param {() => number} rng */
function pickOne(arr, rng) {
    return arr[Math.floor(rng() * arr.length) % arr.length];
}

/** @param {number} min @param {number} max @param {() => number} rng */
function pickInt(min, max, rng) {
    const lo = Math.floor(min);
    const hi = Math.max(lo, Math.floor(max));
    return lo + Math.floor(rng() * (hi - lo + 1));
}

/** @param {string} recipeId @param {'cook'|'craft'} kind */
function recipeLabel(recipeId, kind) {
    const table = kind === 'cook' ? COOKING_RECIPES : CRAFT_RECIPES;
    return /** @type {Record<string, any>} */ (table)[recipeId]?.label ?? recipeId;
}

/**
 * Construye una oferta concreta de anuncio según rango, categoría y datos del mundo.
 */
function buildNotice({ id, rank, category, currentRank, here, overworld, locations, rng }) {
    const spec = adventurerRankSpec(rank);
    const diff = adventurerRankIndex(rank) - adventurerRankIndex(currentRank);
    const risky = diff >= 1;
    const goldBase = pickInt(spec.reward[0], spec.reward[1], rng);
    const goldReward = risky ? Math.round(goldBase * 1.35) : goldBase;
    const basePoints = pickInt(spec.points[0], spec.points[1], rng);
    const patron = pickOne(PATRONS, rng);
    const cr = Math.max(1, [1, 1, 2, 4, 6, 9, 13][Math.max(0, adventurerRankIndex(rank))] ?? 1);
    const pois = Array.isArray(overworld?.pois) ? overworld.pois : [];
    const wildPois = pois.filter((/** @type {any} */ p) => p && p.kind !== 'pueblo' && !p.cleared);
    const otherPlaces = (Array.isArray(locations) ? locations : [])
        .map((/** @type {any} */ l) => String(l?.name ?? '').trim())
        .filter(n => n && n.toLowerCase() !== String(here || '').toLowerCase());

    if (category === 'gather') {
        const pool = GATHER_BY_RANK[rank] ?? GATHER_BY_RANK.D;
        const entry = pickOne(pool, rng);
        const resLabel = /** @type {Record<string, any>} */ (RESOURCES)[entry.resourceId]?.label ?? entry.resourceId;
        return {
            id,
            rank,
            category: 'gather',
            risky,
            title: entry.title,
            patron,
            summary: `Recolectad ${entry.amount} × ${resLabel} en ${entry.biomeHint} del Overworld y entregadlo en el gremio.`,
            goldReward,
            basePoints,
            daysLeft: pickInt(5, 10, rng),
            tutorialHint: rank === 'F' ? 'Consejo: abre el Mapa (Overworld), pisa un terreno adecuado y usa «Recursos aquí».' : '',
            target: { kind: 'gather', resourceId: entry.resourceId, resourceLabel: resLabel, amount: entry.amount, biomeHint: entry.biomeHint },
            progress: 0,
        };
    }

    if (category === 'craft') {
        const pool = CRAFT_BY_RANK[rank] ?? CRAFT_BY_RANK.D;
        const entry = pickOne(pool, rng);
        const label = recipeLabel(entry.recipeId, entry.kind);
        return {
            id,
            rank,
            category: 'craft',
            risky,
            title: entry.title,
            patron,
            summary: `Preparad ${entry.amount} × «${label}» en el panel de Supervivencia y mostrad el resultado al gremio.`,
            goldReward,
            basePoints,
            daysLeft: pickInt(5, 10, rng),
            tutorialHint: rank === 'F' ? 'Consejo: abre «Supervivencia» en la barra superior para cocinar o fabricar.' : '',
            target: { kind: 'craft', recipeId: entry.recipeId, recipeKind: entry.kind, recipeLabel: label, amount: entry.amount },
            progress: 0,
        };
    }

    if (category === 'delivery' && otherPlaces.length > 0) {
        const destination = pickOne(otherPlaces, rng);
        return {
            id,
            rank,
            category: 'delivery',
            risky,
            title: `Envío sellado a ${destination}`,
            patron,
            summary: `Llevad un fardo sellado desde ${here} hasta ${destination} y confirmad la entrega.`,
            goldReward,
            basePoints,
            daysLeft: pickInt(4, 9, rng),
            tutorialHint: rank === 'F' || rank === 'E' ? 'Consejo: viaja por el Mapa hasta la localidad indicada.' : '',
            target: { kind: 'delivery', origin: here, destination, amount: 1 },
            progress: 0,
        };
    }

    if (category === 'explore') {
        const poi = wildPois.length > 0 ? pickOne(wildPois, rng) : null;
        const titles = EXPLORE_TITLES[rank] ?? EXPLORE_TITLES.D;
        const title = poi ? `Explorar: ${poi.name}` : pickOne(titles, rng);
        return {
            id,
            rank,
            category: 'explore',
            risky,
            title,
            patron,
            summary: poi
                ? `Llegad hasta «${poi.name}» en el Overworld, despejad el lugar e informad al gremio.`
                : `Realizad un reconocimiento en el Overworld (CR ${cr}) y traed noticias al gremio.`,
            goldReward,
            basePoints,
            daysLeft: pickInt(5, 11, rng),
            tutorialHint: rank === 'F' ? 'Consejo: sigue los marcadores de la brújula superior en el Overworld.' : '',
            target: { kind: 'explore', poiId: poi?.id ?? '', poiName: poi?.name ?? '', cr, amount: 1 },
            progress: 0,
        };
    }

    // hunt (default fallback también para delivery si no hay otras localidades)
    const poi = wildPois.length > 0 ? pickOne(wildPois, rng) : null;
    const titles = HUNT_TITLES[rank] ?? HUNT_TITLES.D;
    const title = poi && adventurerRankIndex(rank) >= 2 ? `${pickOne(titles, rng)} (${poi.name})` : pickOne(titles, rng);
    return {
        id,
        rank,
        category: 'hunt',
        risky,
        title,
        patron,
        summary: poi
            ? `Abatid la amenaza de «${poi.name}» (CR ${cr}) y regresad con la prueba al gremio.`
            : `Derrotad un foco hostil de la zona (CR ${cr}) y regresad al gremio para cobrar.`,
        goldReward,
        basePoints,
        daysLeft: pickInt(4, 10, rng),
        tutorialHint: rank === 'F' ? 'Consejo: busca enemigos cerca del puerto o en el Overworld; puedes negociar o pelear.' : '',
        target: { kind: 'hunt', poiId: poi?.id ?? '', poiName: poi?.name ?? '', cr, amount: 1 },
        progress: 0,
    };
}

/**
 * Genera el tablón de anuncios determinista para una semana, localidad y rango.
 *
 * @param {Object} [input]
 * @param {string} [input.seed]
 * @param {number} [input.week]
 * @param {string} [input.currentRank]
 * @param {string} [input.here]
 * @param {any} [input.overworld]
 * @param {any[]} [input.locations]
 * @param {number} [input.count]
 */
export function generateNoticeBoard({
    seed = 'gremio', week = 1, currentRank = 'F', here = 'Puerto Alba', overworld = null, locations = [], count = 6,
} = {}) {
    const cleanRank = adventurerRankSpec(currentRank).id;
    const rankIdx = adventurerRankIndex(cleanRank);
    const allowed = allowedNoticeRanksFor(cleanRank);
    const rng = createSeededRandom(`notice-board:${seed}:${here}:w${Math.max(1, Math.floor(Number(week) || 1))}:${cleanRank}`);
    const total = Math.max(3, Math.min(8, Math.floor(Number(count) || 6)));

    /** @type {Array<'gather'|'craft'|'hunt'|'explore'|'delivery'>} */
    const cats = rankIdx <= 1
        ? ['gather', 'craft', 'hunt', 'explore', 'delivery', 'gather']
        : rankIdx === 2
            ? ['hunt', 'explore', 'delivery', 'gather', 'craft', 'hunt']
            : rankIdx === 3
                ? ['hunt', 'explore', 'delivery', 'hunt', 'gather', 'craft']
                : ['hunt', 'explore', 'delivery', 'hunt', 'explore', 'hunt'];

    /** @type {any[]} */
    const notices = [];
    for (let i = 0; i < total; i++) {
        const category = cats[i % cats.length];
        // En rangos bajos garantizamos el tutorial del propio rango antes de mezclar +1/-1.
        const rank = (rankIdx <= 1 && i < 3)
            ? cleanRank
            : allowed[i % allowed.length];
        notices.push(buildNotice({
            id: `nb-${cleanRank}-w${week}-${i}`,
            rank,
            category,
            currentRank: cleanRank,
            here,
            overworld,
            locations,
            rng,
        }));
    }
    return notices;
}

/**
 * Evalúa si un anuncio activo ya está listo para entregarse y cobrar.
 *
 * @param {Object} input
 * @param {any} input.notice
 * @param {Record<string, number>} [input.survivalResources]
 * @param {string[]} [input.craftedIds]
 * @param {any} [input.overworld]
 * @param {string} [input.currentLocation]
 * @returns {{ready: boolean, current: number, target: number, statusLine: string}}
 */
export function evaluateNoticeProgress({
    notice, survivalResources = {}, craftedIds = [], overworld = null, currentLocation = '',
}) {
    if (!notice || typeof notice !== 'object') {
        return { ready: false, current: 0, target: 1, statusLine: '' };
    }
    const tgt = notice.target ?? {};
    const target = Math.max(1, Math.floor(Number(tgt.amount) || 1));

    if (notice.category === 'gather') {
        const current = Math.max(0, Math.floor(Number(survivalResources?.[tgt.resourceId]) || 0));
        const ready = current >= target;
        return {
            ready,
            current: Math.min(current, target),
            target,
            statusLine: ready
                ? `Listo para entregar (${current}/${target} ${tgt.resourceLabel || tgt.resourceId})`
                : `Recolectado: ${current}/${target} ${tgt.resourceLabel || tgt.resourceId}`,
        };
    }

    if (notice.category === 'craft') {
        const craftedCount = Array.isArray(craftedIds)
            ? craftedIds.filter(id => String(id) === String(tgt.recipeId)).length
            : 0;
        const current = Math.max(Math.floor(Number(notice.progress) || 0), craftedCount);
        const ready = current >= target;
        return {
            ready,
            current: Math.min(current, target),
            target,
            statusLine: ready
                ? `Listo para entregar (${tgt.recipeLabel || tgt.recipeId})`
                : `Pendiente: fabricar ${tgt.recipeLabel || tgt.recipeId} (${current}/${target})`,
        };
    }

    if (notice.category === 'delivery') {
        const arrived = Boolean(tgt.destination && String(currentLocation || '').trim().toLowerCase() === String(tgt.destination).trim().toLowerCase());
        const current = arrived || Number(notice.progress) >= 1 ? 1 : 0;
        return {
            ready: current >= 1,
            current,
            target: 1,
            statusLine: current >= 1
                ? `Entrega alcanzada en ${tgt.destination}. Listo para cobrar.`
                : `Destino: ${tgt.destination}`,
        };
    }

    // explore / hunt
    const poiCleared = Boolean(
        tgt.poiId
        && Array.isArray(overworld?.pois)
        && overworld.pois.some((/** @type {any} */ p) => p && p.id === tgt.poiId && p.cleared),
    );
    const current = poiCleared || Number(notice.progress) >= 1 ? 1 : 0;
    return {
        ready: current >= 1,
        current,
        target: 1,
        statusLine: current >= 1
            ? 'Objetivo cumplido. Listo para entregar en el gremio.'
            : tgt.poiName
                ? `Objetivo: ${tgt.poiName} en el Overworld`
                : `Objetivo activo (CR ${tgt.cr || 1})`,
    };
}

/**
 * Acepta un anuncio y lo guarda en `state.activeNotice`.
 *
 * @param {any} rawProgression
 * @param {any} notice
 */
export function acceptNotice(rawProgression, notice) {
    const state = normalizeGuildProgression(rawProgression);
    if (!notice?.id) return { ok: false, state, line: 'Anuncio no válido.' };
    if (state.activeNotice) {
        return { ok: false, state, line: `Ya tenéis un encargo activo: «${state.activeNotice.title}». Entregadlo o abandonadlo primero.` };
    }
    state.activeNotice = { ...notice };
    return { ok: true, state, line: `Aceptado: «${notice.title}» (${notice.rank}).` };
}

/**
 * Abandona el anuncio activo sin penalizar el rango.
 *
 * @param {any} rawProgression
 */
export function abandonNotice(rawProgression) {
    const state = normalizeGuildProgression(rawProgression);
    if (!state.activeNotice) return { ok: false, state, line: 'No hay ningún encargo activo.' };
    const title = state.activeNotice.title;
    state.activeNotice = null;
    return { ok: true, state, line: `Abandonasteis el encargo «${title}».` };
}

/**
 * Completa el anuncio activo, suma puntos de gremio y limpia `activeNotice`.
 *
 * @param {any} rawProgression
 * @param {{fastBonus?: boolean, noDowns?: boolean, optionalDone?: boolean}} [bonuses]
 */
export function completeActiveNotice(rawProgression, bonuses = {}) {
    const state = normalizeGuildProgression(rawProgression);
    if (!state.activeNotice) {
        return {
            ok: false,
            state,
            goldReward: 0,
            gainedPoints: 0,
            examReady: false,
            justUnlockedExam: false,
            pendingExam: null,
            line: 'No hay ningún encargo activo que entregar.',
        };
    }
    const notice = state.activeNotice;
    const goldReward = Math.max(0, Math.floor(Number(notice.goldReward) || 0));
    state.activeNotice = null;
    const pts = awardGuildPoints(state, {
        contractRank: String(notice.rank || state.rank),
        basePoints: Math.max(1, Number(notice.basePoints) || 20),
        title: String(notice.title || 'Encargo'),
        fastBonus: Boolean(bonuses.fastBonus),
        noDowns: Boolean(bonuses.noDowns),
        optionalDone: Boolean(bonuses.optionalDone),
    });
    return {
        ok: true,
        state: pts.state,
        goldReward,
        gainedPoints: pts.gained,
        examReady: pts.examReady,
        justUnlockedExam: pts.justUnlockedExam,
        pendingExam: pts.pendingExam,
        line: `Entregado «${notice.title}»: +${goldReward} de oro. ${pts.line}`,
    };
}

const DIRS_8 = ['E', 'SE', 'S', 'SO', 'O', 'NO', 'N', 'NE'];

/** @type {Map<string, any>} */
const ALL_BIOME_NODES = new Map(
    Object.values(BIOME_NODES)
        .flat()
        .map(node => [node.id, node]),
);

/**
 * Calcula la dirección en 8 rumbos desde `(px, py)` hasta `(tx, ty)`.
 *
 * @param {number} dx
 * @param {number} dy
 */
function direction8(dx, dy) {
    if (dx === 0 && dy === 0) return 'Aquí';
    const angle = Math.atan2(dy, dx);
    const idx = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
    return DIRS_8[idx];
}

/**
 * Localiza las coordenadas objetivo de un encargo activo en el mapa del Overworld.
 *
 * @param {{state: any, notice: any}} input
 * @returns {{x: number, y: number, label: string, direction: string, distance: number}|null}
 */
export function noticeTargetCoords({ state, notice }) {
    if (!state?.tiles || !notice || typeof notice !== 'object') return null;
    const px = Math.floor(Number(state.partyPos?.x) || 0);
    const py = Math.floor(Number(state.partyPos?.y) || 0);
    const tgt = notice.target ?? {};
    const pois = Array.isArray(state.pois) ? state.pois : [];

    const finish = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ label) => {
        const dx = x - px;
        const dy = y - py;
        return {
            x,
            y,
            label,
            direction: direction8(dx, dy),
            distance: Math.max(Math.abs(dx), Math.abs(dy)),
        };
    };

    if (tgt.poiId) {
        const poi = pois.find((/** @type {any} */ p) => p && p.id === tgt.poiId);
        if (poi) return finish(Math.floor(Number(poi.x) || 0), Math.floor(Number(poi.y) || 0), String(poi.name || notice.title));
    }

    if (notice.category === 'delivery' && tgt.destination) {
        const dest = String(tgt.destination).trim().toLowerCase();
        const town = pois.find((/** @type {any} */ p) => p && (
            String(p.locationName ?? '').trim().toLowerCase() === dest
            || String(p.name ?? '').trim().toLowerCase() === dest
        ));
        if (town) return finish(Math.floor(Number(town.x) || 0), Math.floor(Number(town.y) || 0), String(town.name || tgt.destination));
    }

    if (notice.category === 'gather' && tgt.resourceId) {
        const wantedTerrains = new Set(
            Object.entries(TERRAIN_HARVEST_SPEC)
                .filter(([, spec]) => spec.nodeIds.some(nodeId => {
                    const node = ALL_BIOME_NODES.get(nodeId);
                    if (!node) return false;
                    return (node.yields ?? []).some((/** @type {any} */ y) => y.id === tgt.resourceId)
                        || node.rareYield?.id === tgt.resourceId;
                }))
                .map(([terrainId]) => terrainId),
        );
        if (wantedTerrains.size === 0) return null;

        /** @type {{x: number, y: number, dist: number}|null} */
        let best = null;
        for (let y = 0; y < state.tiles.length; y++) {
            const row = state.tiles[y];
            if (!Array.isArray(row)) continue;
            for (let x = 0; x < row.length; x++) {
                if (!wantedTerrains.has(String(row[x]))) continue;
                const d = Math.max(Math.abs(x - px), Math.abs(y - py));
                if (!best || d < best.dist) best = { x, y, dist: d };
            }
        }
        if (best) return finish(best.x, best.y, String(tgt.resourceLabel || tgt.resourceId));
    }

    return null;
}

/**
 * Registra progreso automático del encargo activo a partir de eventos reales del juego.
 * `justCompleted` solo vale `true` la primera vez que el encargo pasa a estar listo para entregar.
 *
 * @param {any} rawProgression
 * @param {{kind: 'craft'|'gather'|'poi_cleared'|'combat_win'|'arrive', recipeId?: string, resources?: Record<string, number>, poiId?: string, cr?: number, arenaName?: string, locationName?: string}} event
 * @returns {{state: any, updated: boolean, ready: boolean, justCompleted: boolean, line: string}}
 */
export function recordNoticeProgress(rawProgression, event) {
    const state = normalizeGuildProgression(rawProgression);
    const notice = state.activeNotice;
    if (!notice || !event?.kind) {
        return { state, updated: false, ready: false, justCompleted: false, line: '' };
    }

    const tgt = notice.target ?? {};
    const targetAmt = Math.max(1, Math.floor(Number(tgt.amount) || 1));
    const prevProgress = Math.max(0, Math.floor(Number(notice.progress) || 0));
    const wasReady = prevProgress >= targetAmt;
    let nextProgress = prevProgress;

    if (event.kind === 'craft' && notice.category === 'craft' && String(event.recipeId || '') === String(tgt.recipeId || '')) {
        nextProgress = Math.min(targetAmt, prevProgress + 1);
    } else if (event.kind === 'gather' && notice.category === 'gather' && tgt.resourceId) {
        const have = Math.max(0, Math.floor(Number(event.resources?.[tgt.resourceId]) || 0));
        nextProgress = Math.min(targetAmt, have);
    } else if (event.kind === 'poi_cleared' && (notice.category === 'explore' || notice.category === 'hunt')) {
        if (!tgt.poiId || String(event.poiId || '') === String(tgt.poiId)) {
            nextProgress = targetAmt;
        }
    } else if (event.kind === 'combat_win' && notice.category === 'hunt') {
        const matchesName = Boolean(
            tgt.poiName
            && event.arenaName
            && String(event.arenaName).toLowerCase().includes(String(tgt.poiName).toLowerCase()),
        );
        const matchesGeneric = !tgt.poiId && Math.max(1, Number(event.cr) || 1) >= Math.max(1, (Number(tgt.cr) || 1) - 1);
        if (matchesName || matchesGeneric) nextProgress = targetAmt;
    } else if (event.kind === 'arrive' && notice.category === 'delivery' && tgt.destination) {
        if (String(event.locationName || '').trim().toLowerCase() === String(tgt.destination).trim().toLowerCase()) {
            nextProgress = targetAmt;
        }
    }

    if (nextProgress === prevProgress) {
        return { state, updated: false, ready: wasReady, justCompleted: false, line: '' };
    }

    state.activeNotice = { ...notice, progress: nextProgress };
    const ready = nextProgress >= targetAmt;
    const justCompleted = !wasReady && ready;
    const line = justCompleted
        ? `¡Objetivo cumplido! «${notice.title}» está listo para entregarse en el Tablón de anuncios.`
        : `Progreso en «${notice.title}»: ${nextProgress}/${targetAmt}.`;

    return { state, updated: true, ready, justCompleted, line };
}
