/**
 * From a campaign pack to a world you can play.
 *
 * The whole job turns on one ordering problem. The engine judges objectives with ids —
 * the uids of Lorebook entries — and picks enemies for a fight with ids too. A book
 * cannot possibly know those: they do not exist until the entries are created. So the
 * author writes **names**, and the resolution happens **after** the entries exist.
 *
 * That order is not a detail. Getting it wrong already cost this project a working
 * feature once: the campaign wizard wrote every board with an empty encounter list
 * because the monster ids were not created yet, and `/fight` found no enemies in any new
 * campaign. Every test passed. The fix was to write the rules after creating the entries,
 * and this module is built around that shape from the start.
 *
 * Split in two on purpose:
 *
 * - `buildImportPlan` is **pure**: pack in, world metadata and entry specs out, with the
 *   places that need ids marked rather than filled.
 * - `importPack` does the writing, with its dependencies injected, and calls
 *   `resolveNames` once the ids are known.
 *
 * See wiki/archivo/ROADMAP_INGESTA_CAMPANAS_LIBROS.md (G3) · wiki/POR_HACER.md.
 */

import { terrainFromAsciiMap } from '../board/terrain.js';
import { DEFAULT_PROFILE } from '../combat/enemy-ai.js';

/** Lo que mide la vista de una localizacion, igual que en una campana nueva. */
const DEFAULT_LOCATION_GRID = 50;
import { deriveRooms } from './campaign-map.js';
import { nameRoomsFromZones, normalizeZones } from '../board/zones.js';
import { normalizeElevation } from '../board/heights.js';
import { normalizeBoardGrid } from '../board/map-image.js';
import { isLargeBoard } from '../board/board-camera.js';
import { trapsFromPack } from '../board/trap-actions.js';
import { OBJECTIVE_FIELDS } from './campaign-pack-schema.js';
import { normalizePack } from './campaign-pack.js';
import { readPlaces } from './town.js';
import { readSights } from './sights.js';
import { spellById, magicInData } from '../rules/grimoire.js';
import { resolveGender } from './grammar.js';
import { companionStoryRows, hasStories, STORIES_KEY } from './companion-stories.js';
import { traitsOf } from '../combat/monster-traits.js';
import { normalizeWorldMode } from './world-mode.js';
import { readRegions } from '../world/regions.js';
import { normalizeLocationStates } from '../world/location-states.js';
import { normalizeDraws } from '../world/world-draws.js';
import { normalizeHunter } from '../world/hunter.js';
import { normalizeFloors } from '../board/multi-floor.js';
import { normalizeBoardRules } from '../board/board-rules.js';

/**
 * @typedef {Object} EntrySpec
 * @property {string} group Lorebook group: Characters, Monsters, Lore, Factions.
 * @property {string} title
 * @property {string} content
 * @property {string[]} keys
 * @property {any} [dndData]
 */

/**
 * @typedef {Object} ImportPlan
 * @property {any} metadata World metadata, with the boards drawn and the objectives
 *   written in the author's names, waiting to be resolved.
 * @property {EntrySpec[]} entries
 * @property {Record<string, string[]>} enemiesByBoard Board id to the enemy names on it,
 *   in the order they were placed.
 * @property {{locations: number, boards: number, entries: number, quests: number, placements: number}} counts
 */

/**
 * @param {any} value
 * @returns {string}
 */
function text(value) {
    return String(value ?? '').trim();
}

/**
 * R4 del roadmap de profundidad: las habilidades que trae un libro, sin magia inventada. Un
 * conjuro del grimorio, por su id, entra (y ajusta sus números); uno nuevo, no: la magia solo
 * existe en el código. Lo que se queda fuera se dice en la consola.
 *
 * @param {any} pack
 * @returns {any[]}
 */
function worldAbilities(pack) {
    const rows = Array.isArray(pack?.abilities) ? pack.abilities : [];
    const kept = rows.filter((/** @type {any} */ row) => spellById(text(row?.id)) || !magicInData(row));
    for (const row of rows.filter((/** @type {any} */ r) => !kept.includes(r))) {
        console.warn('[importer] magia que no está en el grimorio, fuera:', magicInData(row));
    }
    return kept;
}

/**
 * Which location a board belongs to, for the party's starting position.
 *
 * @param {Map<string, any>} locations
 * @param {any} board
 * @returns {string}
 */
function locationNameOf(locations, board) {
    for (const [name, location] of locations) {
        if (location.boards.includes(board)) return name;
    }
    return '';
}

/**
 * El nombre del tablero donde se juega una mision.
 *
 * El paquete apunta al tablero por `id`, pero el mundo guardado no tiene ids: los
 * tableros viven dentro de su localidad y se llaman por su nombre. Traducirlo aqui es lo
 * que hace que una mision importada siga sabiendo donde se juega.
 *
 * @param {any} pack
 * @param {string} boardId
 * @returns {string}
 */
function boardNameOf(pack, boardId) {
    if (!boardId) return '';
    const board = (Array.isArray(pack?.boards) ? pack.boards : [])
        .find(b => text(b?.id) === boardId);
    return text(board?.name);
}

/**
 * The Lorebook entries a pack implies: its companions, its monsters, its lore and its
 * factions.
 *
 * Returned as descriptions rather than written here, so the caller owns the Lorebook and
 * this stays testable — the same split the starter templates use.
 *
 * @param {any} pack A normalised pack.
 * @returns {EntrySpec[]}
 */
export function buildPackEntries(pack) {
    /** @type {EntrySpec[]} */
    const entries = [];

    for (const person of pack.confidants) {
        const name = text(person.name);
        if (!name) continue;
        entries.push({
            group: 'Characters',
            title: name,
            content: text(person.description) || name,
            keys: [name],
            dndData: {
                entityType: 'npc',
                name,
                arcana: text(person.arcana),
                initialBondPoints: Number(person.initialBondPoints) || 0,
                confidant: true,
                charClass: text(person.className),
                // J13.7: su género y su id, para llamarle por lo que es hasta que se presente.
                ...(text(person.id) ? { id: text(person.id) } : {}),
                ...(text(person.gender) ? { gender: text(person.gender) } : {}),
                // Los Gems al día: cómo es por fuera, para su retrato (`tools/retratos-pendientes.mjs`).
                ...(text(person.aspecto) ? { aspecto: text(person.aspecto) } : {}),
                motive: text(person.motive) === 'coin' ? 'coin' : 'bond',
                // R4/R10: los conjuros que sabe, por su id del grimorio. Lo que no existe no entra.
                ...(Array.isArray(person.spells) ? { abilities: person.spells.map(text).filter((/** @type {string} */ id) => spellById(id)) } : {}),
                // Las escenas de vinculo, por rango: las cuenta el narrador al llegar a
                // cada uno. Escritas, no improvisadas.
                bondScenes: (Array.isArray(person.scenes) ? person.scenes : [])
                    .filter((/** @type {any} */ scene) => text(scene?.scene))
                    .map((/** @type {any} */ scene) => ({
                        rank: Math.max(1, Math.floor(Number(scene.rank) || 1)),
                        title: text(scene.title),
                        scene: text(scene.scene),
                    })),
                // Idea 45: lo que dice al llegar a cada sitio, si el guion lo escribe.
                arrivals: (Array.isArray(person.arrivals) ? person.arrivals : [])
                    .filter((/** @type {any} */ a) => text(a?.place) && text(a?.line))
                    .map((/** @type {any} */ a) => ({ place: text(a.place), line: text(a.line) })),
            },
        });
    }

    // La gente del mundo. Lo que quiere, lo que sabe y como habla va en la entrada, que es
    // lo que el narrador lee cuando se la nombra; el secreto no, porque el narrador lo
    // contaria a la primera. Se queda en la ficha, para quien lo descubra.
    for (const person of pack.npcs ?? []) {
        const name = text(person.name);
        if (!name) continue;
        entries.push({
            group: 'Characters',
            title: name,
            content: [
                text(person.trade) ? `${name}, ${text(person.trade).toLowerCase()}.` : '',
                text(person.wants) ? `Quiere: ${text(person.wants)}` : '',
                text(person.knows) ? `Sabe: ${text(person.knows)}` : '',
                text(person.voice) ? `Cómo habla: ${text(person.voice)}` : '',
            ].filter(Boolean).join(' '),
            keys: [name],
            dndData: {
                entityType: 'npc',
                name,
                title: text(person.trade),
                wants: text(person.wants),
                knows: text(person.knows),
                secret: text(person.secret),
                voice: text(person.voice),
                // Idea 59: la lengua que habla. Vacía es la común.
                ...(text(person.language) ? { language: text(person.language) } : {}),
                // J13.7: para llamarle por lo que es hasta que se presente («la posadera»), y su id
                // para los `{npc:…}` de los textos.
                ...(text(person.id) ? { id: text(person.id) } : {}),
                ...(text(person.gender) ? { gender: text(person.gender) } : {}),
                ...(text(person.stranger) ? { stranger: text(person.stranger) } : {}),
                ...(person.famous === true ? { famous: true } : {}),
                ...(text(person.aspecto) ? { aspecto: text(person.aspecto) } : {}),
                service: text(person.service),
                mapPosition: { locationName: text(person.where), gridX: 0, gridY: 0 },
            },
        });
    }

    for (const enemy of pack.bestiary) {
        const name = text(enemy.name);
        if (!name) continue;
        entries.push({
            group: 'Monsters',
            title: name,
            content: text(enemy.description) || name,
            keys: [name],
            dndData: {
                entityType: 'monster',
                name,
                hp: Number(enemy.hp) || 1,
                maxHp: Number(enemy.hp) || 1,
                armorClass: Number(enemy.armorClass) || 10,
                cr: Number(enemy.cr) || 0,
                speed: Number(enemy.speed) || 30,
                // `brute` no es un perfil del motor — lo era en el diseño, nunca en el
                // código — y enemy-ai lo tomaba por desconocido y lo jugaba como
                // `aggressive` sin decir nada. Ahora se escribe el que de verdad se juega.
                profile: text(enemy.profile) || DEFAULT_PROFILE,
                attackRangeFeet: Number(enemy.attackRangeFeet) || 5,
                // Los ids del catalogo de habilidades que sabe usar: el cultista que tira rayos.
                abilities: Array.isArray(enemy.abilities) ? enemy.abilities.map(text).filter(Boolean) : [],
                // Idea 24: el jefe lo es en el tablero, no solo en el guion. Sin esto no se
                // rendía nunca por serlo, ni contestaba.
                boss: Boolean(enemy.boss),
                // Idea 97: en qué estaciones anda. Sin nada, todo el año.
                ...(Array.isArray(enemy.seasons) && enemy.seasons.length > 0 ? { seasons: enemy.seasons.map(text).filter(Boolean) } : {}),
                // T6: si se doma, y en qué.
                ...(enemy.domable !== undefined ? { domable: text(enemy.domable) } : {}),
                // J19.12: la bruja o el nigromante que lanzan conjuros de 5e, con sus espacios.
                ...(enemy.spellcasting && typeof enemy.spellcasting === 'object' && !Array.isArray(enemy.spellcasting)
                    ? { spellcasting: enemy.spellcasting } : {}),
                // Tanda 12: el arma con la que pega (su maestría de 2024) y las pociones que lleva.
                // Sin `weapon`, el juego la saca de su descripción («empuña una horca»).
                ...(text(enemy.weapon) ? { weapon: text(enemy.weapon) } : {}),
                ...(Number(enemy.potions) > 0 ? { potions: Math.floor(Number(enemy.potions)) } : {}),
                // Lo que resiste, a lo que es inmune, lo que le duele el doble y si se regenera.
                ...traitsOf(enemy),
                // E1.1: lo que oye (su Sabiduría y su Percepción): pasar junto a uno dormido.
                ...(Number(enemy.wisdom) > 0 ? { wisdom: Math.floor(Number(enemy.wisdom)) } : {}),
                ...(Number.isFinite(Number(enemy.perception)) && enemy.perception !== undefined && enemy.perception !== null ? { perception: Math.floor(Number(enemy.perception)) } : {}),
            },
        });
    }

    for (const lore of pack.world.loreEntries) {
        const key = text(lore.key);
        if (!key) continue;
        entries.push({
            group: 'Lore',
            title: key,
            content: text(lore.content),
            keys: [key],
        });
    }

    for (const faction of pack.world.factions) {
        const name = text(faction.name);
        if (!name) continue;
        entries.push({
            group: 'Factions',
            title: name,
            content: text(faction.goals) || name,
            keys: [name],
            dndData: { entityType: 'faction', name, reputation: Number(faction.reputation) || 0 },
        });
    }

    return entries;
}

/**
 * The objectives of a quest, in the engine's shape but still holding the author's names.
 *
 * The fields that need an id are written as `pendingName`, so `resolveNames` knows what
 * to look up and, just as importantly, so an unresolved one is visible instead of being
 * an innocent-looking empty array.
 *
 * @param {any} quest
 * @param {string[]} [wards] E1.1: quienes se protegen en su tablero sin ser de la campaña (`ward`).
 * @returns {any[]}
 */
function buildObjectives(quest, wards = []) {
    return quest.objectives.map((/** @type {any} */ objective, /** @type {number} */ index) => {
        const type = text(objective.type);
        /** @type {any} */
        const built = {
            id: text(objective.id) || `${quest.id}_o${index + 1}`,
            type,
            label: text(objective.label) || type,
            optional: Boolean(objective.optional),
            // E1.1: el plazo («antes de la ronda 5»).
            ...(Number(objective.beforeRound) >= 2 ? { beforeRound: Math.floor(Number(objective.beforeRound)) } : {}),
        };

        for (const field of OBJECTIVE_FIELDS[type] ?? []) {
            const value = objective[field.writes];
            // E1.1: a quien se protege o se escolta se le busca también por su nombre (Ireena en
            // el grupo, o el invitado del tablero). El invitado no está en el mundo: no se busca.
            if (field.engineField === 'allyId' && text(value)) {
                built.allyName = text(value);
                if (wards.some(w => w.toLowerCase() === text(value).toLowerCase())) continue;
            }
            if (field.kind === 'name') {
                built.pendingName = built.pendingName ?? {};
                built.pendingName[field.engineField] = text(value);
            } else {
                built[field.engineField] = value;
            }
        }

        return built;
    });
}

/**
 * E1.1: los refuerzos de un tablero, con la forma que lee la pelea (`arriveWaves`): en qué
 * ronda llegan, quiénes, por dónde, y lo que se oye la ronda antes.
 *
 * @param {any[]} raw
 * @returns {Array<{round: number, names: string[], x: number, y: number, tell: string}>}
 */
export function wavesFromPack(raw) {
    return (Array.isArray(raw) ? raw : [])
        .filter(w => w && Array.isArray(w.names) && w.names.length > 0 && Number(w.round) >= 1)
        .map(w => ({
            round: Math.floor(Number(w.round)),
            names: w.names.map(text).filter(Boolean),
            x: Math.floor(Number(w.x) || 0),
            y: Math.floor(Number(w.y) || 0),
            tell: text(w.tell),
        }));
}

/**
 * E1.1: quien hay que proteger en un tablero sin ser del grupo: entra en la pelea como invitado
 * que no pelea (se cubre), donde dice el tablero.
 *
 * @param {any} raw
 * @returns {{name: string, x: number, y: number, hp?: number, gender?: string, if?: any}}
 */
export function wardFromPack(raw) {
    return {
        name: text(raw?.name),
        x: Math.floor(Number(raw?.x) || 0),
        y: Math.floor(Number(raw?.y) || 0),
        ...(Number(raw?.hp) > 0 ? { hp: Math.floor(Number(raw.hp)) } : {}),
        ...(text(raw?.gender) ? { gender: text(raw.gender) } : {}),
        ...(raw?.if && typeof raw.if === 'object' ? { if: raw.if } : {}),
    };
}

/**
 * Turn a validated pack into the world metadata and the entries it implies.
 *
 * Pure: nothing here touches the Lorebook, and nothing here knows an id.
 *
 * @param {any} raw A pack; it is normalised on the way in.
 * @param {{party?: string[]}} [options] The player's own characters, who are not in the
 *   pack: a book brings the people you meet, not the people you bring.
 * @returns {ImportPlan}
 */
export function buildImportPlan(raw, options = {}) {
    const { pack } = normalizePack(raw);

    /** @type {Record<string, any[]>} */
    const questsByBoard = {};
    for (const quest of pack.quests) {
        const boardId = text(quest.boardId);
        (questsByBoard[boardId] = questsByBoard[boardId] ?? []).push(quest);
    }

    /** @type {Record<string, string[]>} */
    const enemiesByBoard = {};
    /** @type {Map<string, any>} */
    const locations = new Map();
    let placements = 0;
    const hiddenNames = new Set(pack.locations
        .filter((/** @type {any} */ place) => place?.hidden === true)
        .map((/** @type {any} */ place) => text(place.name)));

    // Primero las que el paquete declara, y en su orden. Antes las localidades se
    // deducian **solo** de los tableros, asi que un sitio sin tablero no llegaba a
    // existir: una aldea donde solo se habla y se comercia era inexpresable. Las que solo
    // aparezcan nombradas por un tablero se siguen deduciendo, justo debajo.
    for (const place of pack.locations) {
        const name = text(place.name);
        if (!name || locations.has(name)) continue;
        const inside = readPlaces(place.places, pack.npcs ?? []);
        // J10.2: lo que se puede examinar aquí, escrito para este sitio (`sights.js`).
        const sights = readSights(place.sights, name)
            .map(s => ({ id: s.id, verbo: s.verbo, text: s.text, skill: s.skill, ...(s.found ? { found: s.found } : {}), ...(s.place ? { place: s.place } : {}) }));
        locations.set(name, {
            name,
            // D-J17: la sinopsis puede traer `{forma|forma}`; de relleno, sin llaves.
            description: text(place.description) || resolveGender(text(pack.world.synopsis)),
            url: '',
            // A cero: si la localidad acaba teniendo tableros, la vista crece con el mas
            // grande, como siempre. Las que se queden sin ninguno toman el tamano de una
            // campana nueva, mas abajo.
            gridWidth: 0,
            gridHeight: 0,
            region: text(place.region),
            locationType: text(place.type),
            controllingFaction: text(place.factionName),
            biome: text(place.biome),
            services: (Array.isArray(place.services) ? place.services : []).map(text).filter(Boolean),
            // J3.11: los sitios de dentro del pueblo, si el paquete los escribe. Quien atiende
            // cada uno va por nombre: el mundo no guarda los ids de la gente.
            ...(inside.length > 0 ? { places: inside } : {}),
            ...(sights.length > 0 ? { sights } : {}),
            ...(Array.isArray(place.states) && place.states.length > 0
                ? { states: normalizeLocationStates(place.states) } : {}),
            // Los caminos, con lo que cuesta andarlos. Es lo que lee el viaje.
            routes: (Array.isArray(place.routes) ? place.routes : [])
                .filter((/** @type {any} */ route) => text(route?.to))
                .map((/** @type {any} */ route) => ({
                    to: text(route.to),
                    days: Math.max(1, Math.floor(Number(route.days) || 1)),
                    // Idea 74: en qué estaciones se pasa. Sin nada, todo el año.
                    ...(Array.isArray(route.seasons) && route.seasons.length > 0 ? { seasons: route.seasons.map(text).filter(Boolean) } : {}),
                    // Idea 130: por mar.
                    ...(route.sea ? { sea: true } : {}),
                    // U7 del pegamento: se abre al cumplirse ese hito (`cerrado_hasta`).
                    ...(text(route.closedUntil) ? { closedUntil: text(route.closedUntil) } : {}),
                    // J10.1: se abre por reputación, fama o llaves (`route-gates.js`), y por qué no.
                    ...(Array.isArray(route.opensWith) && route.opensWith.length > 0 ? { opensWith: route.opensWith } : {}),
                    ...(text(route.gateNote) ? { gateNote: text(route.gateNote) } : {}),
                    // S1.2: tramos en franjas, tipo de camino y peligro propio.
                    ...(Number(route.franjas) > 0 ? { franjas: Math.min(3, Math.max(1, Math.floor(Number(route.franjas)))) } : {}),
                    ...(text(route.kind) ? { kind: text(route.kind) } : {}),
                    ...(route.danger !== undefined && route.danger !== null && Number.isFinite(Number(route.danger))
                        ? { danger: Math.max(0, Math.min(3, Math.floor(Number(route.danger)))) } : {}),
                })),
            // J10.5: dónde se dibuja en el mapa de la campaña (de 0 a 100), si el paquete lo dice.
            ...(Number.isFinite(Number(place.map?.x)) && Number.isFinite(Number(place.map?.y))
                ? { map: { x: Number(place.map.x), y: Number(place.map.y) } } : {}),
            boards: [],
        });
    }

    for (const board of pack.boards) {
        const locationName = text(board.locationName) || text(pack.world.name);
        const height = board.map.length;
        const width = height > 0 ? board.map[0].length : 0;
        const quests = questsByBoard[board.id] ?? [];

        enemiesByBoard[board.id] = board.enemies.map((/** @type {any} */ e) => text(e.name)).filter(Boolean);
        placements += board.enemies.length;

        if (!locations.has(locationName)) {
            locations.set(locationName, {
                name: locationName,
                description: resolveGender(text(pack.world.synopsis)),
                url: '',
                gridWidth: width,
                gridHeight: height,
                boards: [],
            });
        }

        const location = locations.get(locationName);
        location.gridWidth = Math.max(location.gridWidth, width);
        location.gridHeight = Math.max(location.gridHeight, height);

        const terrain = terrainFromAsciiMap(board.map);
        const partyStart = board.partyStart.map((/** @type {any} */ c) => ({ x: Number(c.x) || 0, y: Number(c.y) || 0 }));
        // J12.12: el tablero dibujado. La imagen es la del tablero (la que la vista pone
        // debajo), y la cuadrícula, las salas con nombre y las cotas viajan con él.
        const grid = normalizeBoardGrid(board.grid);
        const zones = normalizeZones(board.zones);
        const elevation = normalizeElevation(board.elevation);

        location.boards.push({
            name: board.name,
            description: quests.map((/** @type {any} */ q) => text(q.description)).filter(Boolean).join(' '),
            url: text(board.image),
            ...(grid ? { grid } : {}),
            ...(zones.length > 0 ? { zones } : {}),
            ...(Object.keys(elevation).length > 0 ? { elevation } : {}),
            gridWidth: width,
            gridHeight: height,
            isCombat: board.enemies.length > 0,
            // One board holds the objectives of every quest played on it. A book that
            // splits a room into two missions is describing two goals in one place.
            objectives: quests.flatMap(quest => buildObjectives(quest, board.ward?.name ? [text(board.ward.name)] : [])),
            terrain,
            // Las salas salen del propio mapa: el libro las dibuja, no las describe. Lo
            // que hay detras de una puerta cerrada no se sabe hasta abrirla, que es como
            // se marca el ritmo de una mazmorra.
            // Con zonas (J12.11), cada sala se llama como la zona que la cubre: «B3».
            rooms: nameRoomsFromZones(deriveRooms(terrain, width, height, { revealFrom: partyStart }), zones),
            // J12.13: un mapa grande se juega por partes, con niebla; los demás, a la vista.
            fogEnabled: isLargeBoard(width, height),
            // J12.3: las trampas del tablero, sin ver y armadas, con su aviso.
            ...(Array.isArray(board.traps) && board.traps.length > 0 ? { hazards: trapsFromPack(board.traps) } : {}),
            npcPlacements: [],
            encounterRules: [],
            // Where the pack says each creature stands. Kept as written so the fight can
            // set them down where the book drew them.
            enemyPlacements: board.enemies.map((/** @type {any} */ e) => ({
                name: text(e.name), x: Number(e.x) || 0, y: Number(e.y) || 0,
                // E1.1: los que duermen (los guardias de un robo): no empiezan la pelea al veros.
                ...(e.asleep === true ? { asleep: true } : {}),
            })),
            partyStart,
            packBoardId: board.id,
            // E1.1: los refuerzos que llegan en su ronda (`arriveWaves`), y quien hay que proteger
            // en este tablero sin ser del grupo (un invitado mientras dura la pelea).
            ...(Array.isArray(board.waves) && board.waves.length > 0 ? { waves: wavesFromPack(board.waves) } : {}),
            ...(board.ward && text(board.ward.name) ? { ward: wardFromPack(board.ward) } : {}),
            // E2.1: la luz de la sala, si el paquete la dice (`luz`, `penumbra`, `oscuro`); la lee `party/dungeon.js`.
            ...(['luz', 'penumbra', 'oscuro'].includes(text(board.light).toLowerCase()) ? { light: text(board.light).toLowerCase() } : {}),
            // J12.2 y J8.5: las otras salidas de su pelea, tal cual; las lee `combat/avoid-fight.js`.
            ...(Array.isArray(board.avoid) && board.avoid.length > 0 ? { avoid: board.avoid } : {}),
            ...(board.parley && typeof board.parley === 'object' ? { parley: board.parley } : {}),
            // D-J66: lo que cambia aquí por lo que se eligió antes; lo lee `campaign/board-prep.js`.
            ...(Array.isArray(board.prep) && board.prep.length > 0 ? { prep: board.prep } : {}),
            // J5.2: lo que guarda cada cofre (el tesoro de una sala o de un sitio); lo abre `party/loot.js`.
            ...(Array.isArray(board.chests) && board.chests.length > 0 ? { chests: board.chests } : {}),
            // S5 y B6: plantas de mazmorra multipiso y reglas declarativas de tablero.
            ...(Array.isArray(board.floors) && board.floors.length > 0
                ? { floors: normalizeFloors({ boards: board.floors }) } : {}),
            ...(Array.isArray(board.rules) && board.rules.length > 0
                ? { rules: normalizeBoardRules(board.rules) } : {}),
        });
    }

    // Un sitio sin tableros no tiene de donde sacar su tamano: se le da el de una
    // campana nueva, que es lo que espera la vista de localizacion.
    for (const location of locations.values()) {
        if (!location.gridWidth) location.gridWidth = DEFAULT_LOCATION_GRID;
        if (!location.gridHeight) location.gridHeight = DEFAULT_LOCATION_GRID;
    }

    // The party stands on the first board's starting cells, the same way a template
    // campaign does. Without this an imported world opens with nobody on it. They go
    // first, in the order they were named.
    const first = [...locations.values()][0]?.boards?.[0] ?? null;
    const names = (Array.isArray(options.party) ? options.party : [])
        .map(name => text(name)).filter(Boolean);

    /** @type {EntrySpec[]} */
    const partySpecs = [];
    names.forEach((name, index) => {
        const start = first?.partyStart?.[index] ?? first?.partyStart?.[0] ?? { x: 1, y: 1 };
        partySpecs.push({
            group: 'Characters',
            title: name,
            content: `${name} forma parte del grupo.`,
            keys: [name],
            dndData: {
                entityType: 'character',
                name,
                // J5.3: sin tablero en el primer sitio, el grupo empieza en él igual (sin casilla).
                mapPosition: { locationName: first ? locationNameOf(locations, first) : text([...locations.values()][0]?.name), gridX: start.x, gridY: start.y },
            },
        });
    });

    const entries = [...partySpecs, ...buildPackEntries(pack)];

    return {
        metadata: {
            displayName: text(pack.world.name),
            genre: text(pack.world.genre),
            description: text(pack.world.synopsis),
            // Idea 74: la estación en la que empieza. Sin nada, otoño.
            ...(text(pack.world.season) ? { season: text(pack.world.season) } : {}),
            // S0.2: modo de la campaña (`guiado`, `semiabierto` o `abierto`).
            ...(text(pack.world.mode) ? { worldMode: normalizeWorldMode(pack.world.mode) } : {}),
            // S1.1 / S1.4: imagen del mapa del mundo y regiones con nivel, peligro y encuentros.
            ...(text(pack.world.map?.image) ? { worldMapImage: text(pack.world.map.image) } : {}),
            ...(Array.isArray(pack.world.regions) && pack.world.regions.length > 0
                ? { regions: readRegions(pack.world.regions, [...locations.values()]) } : {}),
            // S6 / S7: sorteo del mundo (Tarokka) y enemigo cazador.
            ...(Array.isArray(pack.world.draws) && pack.world.draws.length > 0
                ? { worldDraws: normalizeDraws(pack.world.draws) } : {}),
            ...(pack.world.hunter ? { hunter: normalizeHunter(pack.world.hunter) } : {}),
            worldMapUrl: '',
            // Las escondidas no estan en el mapa hasta que un hito del hilo las revela: asi
            // nada que liste sitios tiene que saber que existen.
            locationMaps: [...locations.values()].filter(place => !hiddenNames.has(place.name)),
            hiddenLocations: [...locations.values()].filter(place => hiddenNames.has(place.name)),
            plot: pack.plot ?? null,
            // Las facciones vivas: con sede, enemigos y un reloj. Las que solo traen nombre
            // y metas siguen siendo entradas del Lorebook y nada mas, como antes.
            factions: (pack.world.factions ?? [])
                .filter((/** @type {any} */ f) => text(f?.id) && (text(f?.seat) || f?.goal))
                .map((/** @type {any} */ f) => ({
                    id: text(f.id),
                    name: text(f.name) || text(f.id),
                    seat: text(f.seat),
                    holds: (Array.isArray(f.holds) ? f.holds : []).map(text).filter(Boolean),
                    enemies: (Array.isArray(f.enemies) ? f.enemies : []).map(text).filter(Boolean),
                    note: text(f.onSuccess) || text(f.goals),
                    reputation: Math.round(Number(f.reputation) || 0),
                    // T4: cómo ve la magia.
                    ...(text(f.magia) ? { magia: text(f.magia) } : {}),
                    goal: {
                        kind: text(f.goal?.kind),
                        target: text(f.goal?.target),
                        pace: Math.max(1, Math.floor(Number(f.goal?.pace) || 7)),
                    },
                })),
            rumors: (pack.rumors ?? []).filter((/** @type {any} */ r) => text(r?.text)).map((/** @type {any} */ r) => ({
                id: text(r.id), by: text(r.by), where: text(r.where), text: text(r.text),
                truth: text(r.truth), leadsTo: text(r.leadsTo),
            })),
            // J8.1: las charlas con ramas, tal cual: se leen al jugarlas (`readDialogues`).
            ...(pack.dialogues.length > 0 ? { dialogues: pack.dialogues } : {}),
            // J10.3 y D-J42: los sucesos propios de la campaña, con sus disparadores de facción
            // y de reputación. Se juntan con los del compendio al sortear (`suceso-triggers.js`).
            ...(Array.isArray(pack.sucesos) && pack.sucesos.length > 0 ? { sucesos: pack.sucesos } : {}),
            // Los Gems al día: los romances y las misiones personales de sus compañeros, con la forma
            // del compendio. Se juntan con los de `compendio/` al leerlos (`companion-stories.js`).
            ...(hasStories(companionStoryRows(pack)) ? { [STORIES_KEY]: companionStoryRows(pack) } : {}),
            // Los encargos del tablon que trae el mundo. El tablero de cada uno se guarda
            // por nombre, que es como lo encuentra el juego.
            writtenContracts: (pack.contracts ?? []).filter((/** @type {any} */ c) => text(c?.id) && text(c?.title))
                .map((/** @type {any} */ c) => ({ ...c, boardName: c.boardId ? boardNameOf(pack, text(c.boardId)) : '' })),
            // Las habilidades que el mundo trae de mas: van al paquete de reglas, que es de
            // donde lee el catalogo el combate.
            // R1/R10: los héroes hechos del libro, para entrar sin crear a nadie.
            ...(Array.isArray(pack.heroes) && pack.heroes.length > 0 ? { heroes: pack.heroes.slice(0, 3) } : {}),
            // R4: un conjuro del grimorio (por su id) ajusta sus números; uno inventado no entra.
            ...(worldAbilities(pack).length > 0 ? { rulesetPack: { id: 'campaign', name: text(pack.world.name), abilities: worldAbilities(pack) } } : {}),
            boards: [],
            packVersion: pack.version,
            // El catalogo del mundo: los objetos que existen antes de que nadie los lleve
            // encima. De aqui sale el botin, asi que entra con el mundo y no en fichas.
            itemCatalogue: (Array.isArray(pack.items) ? pack.items : [])
                .filter(item => text(item?.name))
                .map(item => ({
                    name: text(item.name),
                    type: ['weapon', 'armor', 'gear'].includes(text(item.type)) ? text(item.type) : 'gear',
                    rarity: text(item.rarity) || 'Common',
                    weight: Number(item.weight) || 0,
                    damageDice: text(item.damageDice),
                    damageType: text(item.damageType),
                    slot: text(item.slot),
                    description: text(item.description),
                    // Idea 132: una reliquia llega con su hito o su encargo, no como botín.
                    ...(item.boundTo && typeof item.boundTo === 'object' && text(item.boundTo.id)
                        ? { boundTo: { kind: item.boundTo.kind === 'contract' ? 'contract' : 'milestone', id: text(item.boundTo.id) } }
                        : {}),
                })),
            // Las misiones, como cosa propia y no como el nombre de un tablero. El motor
            // ya las sabe encadenar; hasta ahora nadie podia escribirlas.
            quests: pack.quests
                .filter((/** @type {any} */ quest) => text(quest?.name))
                .map((/** @type {any} */ quest) => ({
                    id: text(quest.id),
                    name: text(quest.name),
                    description: text(quest.description),
                    act: Math.max(1, Math.floor(Number(quest.act) || 1)),
                    boardName: boardNameOf(pack, text(quest.boardId)),
                    // D-J56: el nivel del propio tablero, si lo dice (la cripta de Strahd, 6 a 7).
                    ...(Array.isArray(quest.levels) && Math.floor(Number(quest.levels[0]) || 0) >= 1
                        ? { levels: quest.levels.slice(0, 2).map((/** @type {any} */ n) => Math.floor(Number(n) || 0)) }
                        : {}),
                })),
        },
        entries,
        enemiesByBoard,
        counts: {
            locations: locations.size,
            boards: pack.boards.length,
            entries: entries.length,
            quests: pack.quests.length,
            placements,
        },
    };
}

/**
 * Fill in every id, now that the entries exist.
 *
 * This is the step the whole module is shaped around, and the one that has to run
 * **after** the Lorebook write. It reports what it could not resolve instead of leaving
 * an empty field behind: an objective quietly pointing at nobody is a mission that can
 * never be completed and never explains itself.
 *
 * @param {ImportPlan} plan
 * @param {Record<string, string>} idsByName Entry title to uid.
 * @returns {{metadata: any, unresolved: string[]}}
 */
export function resolveNames(plan, idsByName) {
    const ids = new Map(Object.entries(idsByName ?? {}).map(([name, id]) => [name.toLowerCase(), String(id)]));
    /** @type {string[]} */
    const unresolved = [];
    const idOf = (/** @type {string} */ name) => ids.get(String(name).toLowerCase()) ?? '';

    // Tambien los de los sitios escondidos: se revelan despues, pero sus bichos y sus
    // objetivos tienen que estar resueltos desde ya.
    for (const location of [...plan.metadata.locationMaps, ...(plan.metadata.hiddenLocations ?? [])]) {
        for (const board of location.boards) {
            const names = plan.enemiesByBoard[board.packBoardId] ?? [];

            // One rule per distinct creature, with the count the book drew. A board with
            // three crows should field three crows, not "between one and two".
            /** @type {Map<string, number>} */
            const counts = new Map();
            for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);

            board.encounterRules = [...counts.entries()].map(([name, count]) => {
                const enemyId = idOf(name);
                if (!enemyId) unresolved.push(`enemigo "${name}" del tablero "${board.name}"`);
                return enemyId ? { enemyId, minCount: count, maxCount: count } : null;
            }).filter(Boolean);

            for (const objective of board.objectives) {
                if (!objective.pendingName) continue;
                for (const [engineField, name] of Object.entries(objective.pendingName)) {
                    const id = idOf(/** @type {string} */ (name));
                    if (!id) {
                        unresolved.push(`"${name}" del objetivo "${objective.label}"`);
                        continue;
                    }
                    // `targetIds` is a list because an objective can name several; the
                    // contract lets a book name one, which is the common case.
                    objective[engineField] = engineField.endsWith('Ids') ? [id] : id;
                }
                delete objective.pendingName;
            }
        }
    }

    return { metadata: plan.metadata, unresolved };
}

/**
 * Import a pack into a new world.
 *
 * Every dependency is injected, so the order of operations — create the world, write the
 * entries, **then** resolve the names — is what gets tested, not the Lorebook.
 *
 * @param {Object} input
 * @param {any} input.pack
 * @param {string} input.worldName
 * @param {string[]} [input.party] The player's own characters.
 * @param {(name: string) => Promise<any>} input.createWorld
 * @param {(name: string) => Promise<any>} input.loadWorld
 * @param {(name: string, data: any) => Promise<any>} input.saveWorld
 * @param {(name: string, data: any) => any} input.createEntry
 * @returns {Promise<{worldName: string, party: string[], partyEntries: any[], locationName: string, boardName: string, counts: any, unresolved: string[]}>}
 */
export async function importPack({ pack, worldName, party = [], createWorld, loadWorld, saveWorld, createEntry }) {
    const plan = buildImportPlan(pack, { party });

    const created = await createWorld(worldName);
    if (created === false) {
        throw new Error(`No se pudo crear el mundo "${worldName}". Puede que ya exista uno con un nombre casi idéntico.`);
    }

    const data = await loadWorld(worldName);
    if (!data) throw new Error(`No se pudo cargar el mundo "${worldName}".`);

    /** @type {Record<string, string>} */
    const idsByName = {};
    /** @type {any[]} */
    const partyEntries = [];
    for (const spec of plan.entries) {
        const entry = createEntry(worldName, data);
        if (!entry) continue;
        entry.comment = spec.title;
        entry.key = spec.keys;
        entry.content = spec.content;
        entry.group = spec.group;
        if (spec.dndData) entry.dndData = spec.dndData;
        if (spec.dndData?.entityType === 'character') partyEntries.push(entry);
        idsByName[spec.title] = String(entry.uid);
    }

    // Only now are the ids known. Doing this any earlier is the bug this module exists
    // to avoid.
    const { metadata, unresolved } = resolveNames(plan, idsByName);
    data.metadata = Object.assign(data.metadata ?? {}, metadata);

    await saveWorld(worldName, data);

    const location = metadata.locationMaps[0];
    return {
        worldName,
        party: partyEntries.map(entry => entry.comment),
        partyEntries,
        locationName: location?.name ?? '',
        boardName: location?.boards?.[0]?.name ?? '',
        counts: plan.counts,
        unresolved,
    };
}
