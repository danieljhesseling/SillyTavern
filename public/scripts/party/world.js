/**
 * El mundo abierto, leído: sus datos (facciones, gente, rumores, tablón) guardados una vez por
 * mundo, sus tableros, su compendio y sus reglas, la estación y el tiempo de hoy, y dónde está
 * el grupo.
 *
 * Salió de `party.js` en J15.1 (wiki/ROADMAP_SIN_CONEXION.md). La fachada `party.js` sigue
 * exportando lo de siempre; lo que escriben varios módulos vive en `state.js`, y las claves
 * de lo guardado, en `keys.js`.
 */

import { chat_metadata, saveMetadata } from '../../script.js';
import {
    getCurrentWorldLocationMaps, getCurrentWorldBoards, getCurrentWorldEnemies, loadWorldInfo, METADATA_KEY,
} from '../world-info.js';
import { createSeededRandom } from '../game-engine/combat/seeded-random.js';
import { getCompendium } from '../game-engine/compendio/browser.js';
import { derive } from '../game-engine/campaign/seed.js';
import { rollWeather } from '../game-engine/world/travel.js';
import { causesOf } from '../game-engine/compendio/ailments.js';
import { createCompendium, onlyPicked } from '../game-engine/compendio/compendio.js';
import { mergeWorldRows } from '../game-engine/campaign/world-rows.js';
import { readFactions } from '../game-engine/campaign/factions.js';
import { levelPlanOf } from '../game-engine/combat/level-adjust.js';
import { seasonOf, seasonClimates, openInSeason, readSeason } from '../game-engine/world/seasons.js';
import { readHub, isHubWorld, hubHomeOf, hubDay, HUB_CAMPAIGN_KEY, HUB_LEVELS_KEY } from '../game-engine/campaign/hub.js';
import { markVisited } from '../game-engine/campaign/text-map.js';
import { readWrittenContracts } from '../game-engine/campaign/written-contracts.js';
import { readRumors } from '../game-engine/campaign/rumors.js';
import { readDialogues } from '../game-engine/campaign/dialogues.js';
import {
    GUILD_MEMORY_KEY, guildGreeting, guildRumors, readGuildMemory, visitorRows,
} from '../game-engine/campaign/guild-memory.js';
import {
    WORLD_MARKS_KEY, addMark, jailFor, jailRisk, markRumors, reactionsAt, refusal, rememberedGreeting, rememberedPrice,
} from '../game-engine/campaign/world-marks.js';
import { packOfWorld } from '../game-engine/ui/pixel-art.js';
import {
    addWorldKey, describeOpened, gateRoutes, gateStatus, keyringOf, newlyOpened,
} from '../game-engine/world/route-gates.js';
import { readCampaignSucesos } from '../game-engine/campaign/suceso-triggers.js';
import { readCompanionStories, STORIES_KEY } from '../game-engine/campaign/companion-stories.js';
import {
    planRulesetChange, readRememberedRuleset, rememberRuleset, setActiveRuleset, needsReload,
} from '../game-engine/rules/ruleset.js';
import { FAME_KEY, GATES_OPEN_KEY, VISITED_KEY, WEATHER_TODAY_KEY, WORLD_KEYS_KEY } from './keys.js';
import {
    currentBoardName, currentLocationName, currentWorldFactions, partyMembers, setCurrentBoardName, setCurrentLocationName,
    setCurrentWorldFactions, setWorldItemCatalogue,
} from './state.js';
import { campaignDay } from './time.js';
import { postCombatNarration } from './narration.js';
import { humanHello } from './greetings.js';
import { setPhraseBank } from '../game-engine/campaign/human-lines.js';
import { setSubclassCatalog } from '../game-engine/rules/subclasses.js';
import { setFeatCatalog } from '../game-engine/rules/feats.js';
import { setLegendaryCatalog } from '../game-engine/rules/evolving-relics.js';
import { readWorldMode, setActiveWorldMode } from '../game-engine/campaign/world-mode.js';
import { readRegions } from '../game-engine/world/regions.js';
import { applyLocationState } from '../game-engine/world/location-states.js';
import { normalizeDraws, rollWorldDraws, readWorldDraws } from '../game-engine/world/world-draws.js';
import { normalizeHunter } from '../game-engine/world/hunter.js';
import { LOCATION_STATES_KEY, WORLD_DRAWS_KEY } from './keys.js';

export function saveCurrentLocation() {
    if (chat_metadata) {
        chat_metadata['currentLocation'] = currentLocationName;
        // Idea 69: el mapa sabe dónde habéis estado.
        if (currentLocationName) chat_metadata[VISITED_KEY] = markVisited(chat_metadata[VISITED_KEY], currentLocationName);
        saveMetadata();
        // J10.1: lo ganado por el camino (fama, lo que os dieron) puede haber abierto un paso.
        announceOpenedRoads();
    }
}

export function saveCurrentBoard() {
    if (chat_metadata) {
        chat_metadata['currentBoard'] = currentBoardName;
        saveMetadata();
    }
}

export function loadCurrentLocation() {
    setCurrentLocationName((chat_metadata && chat_metadata['currentLocation']) || '');
    setCurrentBoardName((chat_metadata && chat_metadata['currentBoard']) || '');
    // Y quien se mueve ahi fuera, que el panel de campana dibuja sin poder esperar.
    void reloadWorldFactions();
}

/** De que mundo son los datos leidos. */
export let loadedWorldName = '';

/**
 * Releer los datos del mundo si el abierto ya no es el que se leyo.
 *
 * Al crear una campana, el chat cambia **antes** de saber cual es su mundo: la lectura de
 * ese momento no encuentra nada, y nadie volvia a leer. Sin esto, un mundo escrito entero
 * se jugaba sin sus encargos, sin sus rumores y sin sus facciones hasta recargar.
 *
 * @returns {Promise<void>}
 */
export async function ensureWorldData() {
    const worldName = String(chat_metadata?.[METADATA_KEY] || '');
    if (worldName && worldName !== loadedWorldName) await reloadWorldFactions();
}

/** Idea 74: la estación en la que empezó el mundo; vacía es la de siempre (otoño). */
export let lastWorldSeason = '';

/** R5: el género del mundo, para ofrecer la mascota que le pega. */
export let lastWorldGenre = '';

/** S0.2: el modo efectivo de la campaña abierta (`guiado`, `semiabierto` o `abierto`). */
export let lastWorldMode = 'guiado';

/** S1.1: las regiones de la campaña abierta (con nivel, peligro y encuentros). */
export let lastWorldRegions = [];

/** S1.4: ruta de la imagen de fondo del mapa del mundo, si la campaña tiene una. */
export let lastWorldMapImage = '';

/** S6: lecturas de sorteo del mundo (`world.draws[]`). */
export let lastWorldDraws = [];

/** S7: enemigo cazador de la campaña (`world.hunter`). */
export let lastWorldHunter = null;

/**
 * J4 de ROADMAP_SIN_CONEXION: si este mundo es un gremio, lo guardado de él; si es una campaña
 * empezada desde uno, de cuál. Las dos cosas hacen que la partida sea sin conexión.
 *
 * @type {import('../game-engine/campaign/hub.js').Hub|null}
 */
export let lastHub = null;

/** @type {string} */
export let lastHubHome = '';

/** Si el mundo actual está marcado como modo sin IA (offlineOnly), aunque no salga del gremio. @type {boolean} */
export let lastWorldOffline = false;

/**
 * J4.6: para qué nivel es la campaña del tablón y en qué acto va cada tablero. Nulo fuera
 * de una campaña del tablón, o si su fila no dice para qué nivel es.
 *
 * @type {import('../game-engine/combat/level-adjust.js').LevelPlan|null}
 */
export let lastLevelPlan = null;

/**
 * J4.6: las filas del tablón (`mundos.json`), leídas una vez por sesión. De ahí sale el
 * tramo de niveles de cada campaña: escrito en un solo sitio, el mismo que lee su tarjeta.
 *
 * @type {Promise<any[]>|null}
 */
let boardCampaignRows = null;

/**
 * @param {string} id La campaña, de `mundos.json`.
 * @returns {Promise<any>} Su tramo de niveles, tal cual; nada si no lo dice.
 */
async function campaignLevelsOf(id) {
    if (!id) return null;
    boardCampaignRows = boardCampaignRows ?? fetch('/mundos/mundos.json')
        .then(response => response.json())
        .then(json => (Array.isArray(json?.worlds) ? json.worlds : []))
        .catch(() => {
            // Sin tablón no se ajusta nada; la próxima vez se vuelve a probar.
            boardCampaignRows = null;
            return [];
        });
    return (await boardCampaignRows).find(w => String(w?.id) === id)?.levels ?? null;
}

/**
 * Idea 74: la estación de hoy.
 *
 * @returns {string}
 */
export function currentSeason() {
    return seasonOf(Math.max(1, campaignDay()), lastWorldSeason || undefined);
}

/**
 * Idea 97: los bichos del mundo que andan por aquí en esta estación.
 *
 * @returns {any[]}
 */
export function enemiesInSeason() {
    const season = currentSeason();
    return getCurrentWorldEnemies().filter((/** @type {any} */ e) => openInSeason(e?.seasons, season));
}

/** @returns {Promise<any[]>} */
export async function reloadWorldFactions() {
    const worldName = String(chat_metadata?.[METADATA_KEY] || '');
    if (!worldName) {
        setCurrentWorldFactions([]);
        lastHub = null;
        lastHubHome = '';
        lastWorldOffline = false;
        lastGuildMemory = null;
        lastLevelPlan = null;
        lastDialogues = [];
        lastCampaignSucesos = [];
        lastPack = '';
        lastWorldMode = 'guiado';
        setActiveWorldMode('guiado');
        lastWorldRegions = [];
        lastWorldMapImage = '';
        lastWorldDraws = [];
        lastWorldHunter = null;
        lastCompanionStories = readCompanionStories(null);
        return currentWorldFactions;
    }
    try {
        const data = await loadWorldInfo(worldName);
        loadedWorldName = worldName;
        // J4: el gremio y sus campañas.
        lastHub = isHubWorld(data?.metadata) ? readHub(data.metadata.hub) : null;
        lastHubHome = hubHomeOf(data?.metadata);
        lastWorldOffline = Boolean(data?.metadata?.offlineOnly);
        // J11.4: y lo que el gremio recuerda, para cómo os recibe.
        lastGuildMemory = lastHub ? (data?.metadata?.[GUILD_MEMORY_KEY] ?? null) : null;
        setCurrentWorldFactions(readFactions(data?.metadata?.factions));
        // Y los mandos del tablon, que se leen en el mismo sitio y para lo mismo.
        lastBoardRules = data?.metadata?.boardRules ?? null;
        lastWrittenQuests = Array.isArray(data?.metadata?.writtenQuests)
            ? data.metadata.writtenQuests : [];
        // Lo que trae un mundo escrito entero: sus encargos, sus rumores y su mezcla.
        lastWrittenContracts = readWrittenContracts(data?.metadata?.writtenContracts);
        lastRumors = readRumors(data?.metadata?.rumors);
        // J8 y J9.2: las charlas con ramas que trae el paquete, y de qué paquete es (para las caras).
        lastDialogues = readDialogues(data?.metadata?.dialogues);
        // J10.3 y D-J42: los sucesos propios de la campaña, que se sortean con los del compendio.
        lastCampaignSucesos = readCampaignSucesos(data?.metadata?.sucesos);
        lastPack = packOfWorld(data?.metadata);
        lastCompanionStories = readCompanionStories(data?.metadata?.[STORIES_KEY]);
        lastWorldSeason = readSeason(data?.metadata?.season);
        lastWorldGenre = String(data?.metadata?.genre ?? '');
        lastWorldMode = readWorldMode(data?.metadata);
        setActiveWorldMode(lastWorldMode);
        lastWorldRegions = readRegions(data?.metadata?.regions, data?.metadata?.locationMaps);
        lastWorldMapImage = String(data?.metadata?.worldMapImage ?? '');
        lastWorldDraws = normalizeDraws(data?.metadata?.worldDraws);
        lastWorldHunter = normalizeHunter(data?.metadata?.hunter);
        if (lastWorldDraws.length > 0 && chat_metadata && !readWorldDraws(chat_metadata[WORLD_DRAWS_KEY])) {
            chat_metadata[WORLD_DRAWS_KEY] = rollWorldDraws({ draws: lastWorldDraws, seed: seedOfWorld(data?.metadata) });
        }
        lastWorldNpcs = Object.values(data?.entries ?? {})
            .filter((/** @type {any} */ e) => e?.dndData?.entityType === 'npc')
            .map((/** @type {any} */ e) => ({
                name: String(e.dndData?.name || e.comment || ''),
                where: String(e.dndData?.mapPosition?.locationName || ''),
                service: String(e.dndData?.service || ''),
                // Z2 de ROADMAP_SIN_TOKENS: de qué se puede hablar con él sin modelo.
                trade: String(e.dndData?.trade || e.dndData?.title || ''),
                wants: String(e.dndData?.wants || ''),
                knows: String(e.dndData?.knows || ''),
                voice: String(e.dndData?.voice || ''),
                // Idea 110: lo que esconde. No va al narrador hasta que se sonsaca.
                secret: String(e.dndData?.secret || ''),
                // Idea 59: la lengua que habla; vacío es la común.
                language: String(e.dndData?.language || ''),
                // Idea 87: quien ha muerto sigue en el mundo, pero ya no atiende.
                dead: Boolean(e.dndData?.dead),
                // J13.7: cómo se le llama hasta que se presenta (party/known-people.js).
                id: String(e.dndData?.id || ''),
                gender: String(e.dndData?.gender || ''),
                stranger: String(e.dndData?.stranger || ''),
                famous: e.dndData?.famous === true,
            }));
        lastMix = data?.metadata?.mix ?? null;
        // Los confidentes, para reclutarlos en la posada (idea 26).
        lastConfidantEntries = Object.fromEntries(Object.entries(data?.entries ?? {})
            .filter(([, e]) => /** @type {any} */ (e)?.dndData?.confidant));
        // Y lo que este mundo dejo entrar de cada bateria.
        lastPicks = (data?.metadata?.picks && typeof data.metadata.picks === 'object')
            ? data.metadata.picks : null;
        // Y lo que escribio o retoco en el taller: su raza, su arma, su bicho.
        lastWorldRows = (data?.metadata?.worldRows && typeof data.metadata.worldRows === 'object')
            ? data.metadata.worldRows : null;
        // J4.6: para qué nivel es, si es una campaña del tablón. Lo último, porque espera a
        // leer el tablón: lo de arriba ya está puesto.
        // D-J22: una añadida por ti lo lleva apuntado en su mundo (J5.4); las del juego, en el tablón.
        lastLevelPlan = levelPlanOf(data?.metadata, data?.metadata?.[HUB_LEVELS_KEY]
            ?? await campaignLevelsOf(String(data?.metadata?.[HUB_CAMPAIGN_KEY] ?? '')));
    } catch (error) {
        console.error('[party] no se pudieron leer las facciones', error);
        setCurrentWorldFactions([]);
        lastLevelPlan = null;
        lastWorldMode = 'guiado';
        setActiveWorldMode('guiado');
        lastWorldRegions = [];
        lastWorldMapImage = '';
        lastWorldDraws = [];
        lastWorldHunter = null;
    }
    return currentWorldFactions;
}

/**
 * Helper: resolve boards for a location, including legacy boardName fallback.
 * @param {any} loc
 */
export function getLocationBoards(loc) {
    if (!loc) return [];
    if (Array.isArray(loc.boards) && loc.boards.length) {
        return loc.boards;
    }
    if (loc.boardName) {
        const globalBoards = getCurrentWorldBoards();
        const found = globalBoards.filter(b => b.name === loc.boardName);
        if (found.length) {
            console.log('[party] getLocationBoards fallback to loc.boardName', { locName: loc.name, boardName: loc.boardName, found });
            return found;
        }
    }
    return [];
}

/**
 * Installs the rule pack the open campaign asks for.
 *
 * `dnd-system.js` binds its tables the moment it loads, so a pack that arrives later
 * cannot take effect until the page reloads. Rather than pretend otherwise, the pack is
 * remembered now — `ruleset.js` reads it back on the next load, before dnd-system runs —
 * and the player is told once, with the button that does it. Saying nothing would leave
 * someone editing weapons that the game is quietly ignoring.
 *
 * @param {string} worldName
 */
export async function applyCampaignRuleset(worldName) {
    if (!worldName) return;

    let worldPack = null;
    try {
        const data = await loadWorldInfo(worldName);
        worldPack = data?.metadata?.rulesetPack ?? null;
        setWorldItemCatalogue(Array.isArray(data?.metadata?.itemCatalogue) ? data.metadata.itemCatalogue : []);
        if (chat_metadata && data?.metadata?.commander) {
            chat_metadata.commander = data.metadata.commander;
            chat_metadata.companyName = data.metadata.companyName;
            saveMetadata();
        }
    } catch (error) {
        console.error('[party] could not read the campaign rule pack', error);
        return;
    }

    const plan = planRulesetChange(worldPack, readRememberedRuleset());
    if (plan.action === 'none') return;

    if (plan.action === 'reject') {
        console.warn('[party] invalid campaign rule pack', plan.errors);
        toastr.error(plan.reason, 'Reglas de campaña', { timeOut: 12000 });
        return;
    }

    if (!rememberRuleset(plan.action === 'install' ? worldPack : null)) {
        toastr.warning(
            'No se pudieron guardar las reglas de esta campaña: el navegador bloquea el almacenamiento local.',
            'Reglas de campaña',
        );
        return;
    }

    // Applied now so anything reading the ruleset directly is already correct; the reload
    // is for the tables dnd-system froze at load.
    setActiveRuleset(plan.action === 'install' ? worldPack : null);
    // Si lo que cambia se lee al usarse (las habilidades de una campaña), no hay nada que
    // recargar: ir y volver del gremio no puede pedir recargar cada vez.
    if (!needsReload(plan.action === 'install' ? worldPack : null)) return;

    const toast = toastr.info(
        `${plan.reason} Recarga la página para aplicarlas.`,
        'Reglas de campaña',
        { timeOut: 0, extendedTimeOut: 0, closeButton: true, tapToDismiss: false },
    );
    $(toast).find('.toast-message').append(
        $('<button class="menu_button" style="margin-top:6px;"></button>')
            .text('Recargar ahora')
            .on('click', () => window.location.reload()),
    );
}

/**
 * La biblioteca de **esta** campana.
 *
 * La misma de siempre, menos lo que el mundo dejo fuera. Un mundo sin nada elegido la
 * recibe entera, que es como estaba antes de que el taller existiera.
 *
 * @returns {Promise<any>}
 */
export async function campaignCompendium() {
    const { compendium, batteries } = await getCompendium();
    if ((!lastPicks && !lastWorldRows) || !batteries) return compendium;
    const own = mergeWorldRows(batteries, lastWorldRows);
    return createCompendium(lastPicks ? onlyPicked(own, lastPicks) : own);
}

/** @type {any} */
export let lastBoardRules = null;
/** Lo que este mundo dejo entrar de cada bateria, o null si no eligio. */
/** @type {any} */
let lastPicks = null;
/** Las filas que este mundo escribio o retoco en el taller, por dominio, o null. */
/** @type {Record<string, any[]>|null} */
export let lastWorldRows = null;
/** @type {any[]} */
export let lastWrittenQuests = [];
/** @type {import('../game-engine/campaign/written-contracts.js').WrittenContract[]} */
export let lastWrittenContracts = [];
/** @type {import('../game-engine/campaign/rumors.js').Rumor[]} */
export let lastRumors = [];
/** J8: las charlas con ramas del mundo abierto, ya leídas (`readDialogues`). */
/** @type {import('../game-engine/campaign/dialogues.js').Dialogue[]} */
export let lastDialogues = [];
/** J10.3 y D-J42: los sucesos propios de la campaña abierta, ya leídos (`readCampaignSucesos`). */
/** @type {any[]} */
export let lastCampaignSucesos = [];
/** El paquete del mundo abierto (`gremio`, `1387`…), para los retratos y los escenarios; vacío si no es de ninguno. */
export let lastPack = '';
/**
 * Los Gems al día: los romances y las misiones personales de los compañeros de la campaña abierta,
 * con la forma del compendio (`companion-stories.js`). Se juntan con los de `compendio/` al leerlos.
 *
 * @type {import('../game-engine/campaign/companion-stories.js').StoryRows}
 */
export let lastCompanionStories = { companeros: [], romances: [], personales: [], quedadas: [] };
/** @type {any} */
export let lastMix = null;
/** J11.4: lo que el gremio recuerda de las campañas terminadas, si el mundo abierto es un gremio. */
/** @type {any} */
export let lastGuildMemory = null;
/** La gente del mundo: quien es, donde vive y que servicio atiende. */
/** @type {Array<{name: string, where: string, service: string, secret?: string, language?: string, dead?: boolean}>} */
export let lastWorldNpcs = [];
/** Las fichas de los confidentes del mundo, por uid. */
/** @type {Record<string, any>} */
export let lastConfidantEntries = {};

/** @returns {any|null} La localidad donde esta el grupo. */
export function hereLocation() {
    const raw = getCurrentWorldLocationMaps().find((/** @type {any} */ l) => l?.name === currentLocationName) ?? null;
    return raw ? applyLocationState(raw, chat_metadata?.[LOCATION_STATES_KEY]) : null;
}

// ---------------------------------------------------------------------------------------
// J10.1: los caminos que se abren por reputación y por llaves (`world/route-gates.js`).

/**
 * Lo que miran las puertas de los caminos: dónde estáis (de ahí siempre se puede salir), lo
 * que piensa cada facción, la fama por sitio y lo que tenéis (lo que lleva cada uno, quién va
 * en el grupo y lo que os dieron sin ser un objeto: una barca, un guía).
 *
 * @returns {import('../game-engine/world/route-gates.js').GateContext}
 */
export function gateContext() {
    return {
        here: currentLocationName,
        factions: currentWorldFactions,
        fame: chat_metadata?.[FAME_KEY] ?? {},
        keys: keyringOf({ party: partyMembers, worldKeys: chat_metadata?.[WORLD_KEYS_KEY] ?? [] }),
    };
}

/**
 * Los sitios del mundo con sus caminos pasados por sus puertas: los que piden algo que no
 * tenéis, cerrados y con su motivo («Se abre si…»). Es lo que leen el viaje, la columna
 * «Viajar» y el mapa; lo guardado no cambia.
 *
 * @returns {any[]}
 */
export function travelLocations() {
    const stated = getCurrentWorldLocationMaps().map((/** @type {any} */ l) => applyLocationState(l, chat_metadata?.[LOCATION_STATES_KEY]));
    return gateRoutes(stated, gateContext());
}

/**
 * Todas las puertas del mundo que se ve, abiertas o no, con lo que piden: para el mapa.
 *
 * @returns {import('../game-engine/world/route-gates.js').GateInfo[]}
 */
export function worldGates() {
    return gateStatus(getCurrentWorldLocationMaps(), gateContext());
}

/**
 * Apuntar algo que abre caminos sin ser un objeto (`llave:` y `guia:` de un suceso): una barca,
 * un guía que se ofrece. Una vez; y si con eso se abre un paso, se dice.
 *
 * @param {string} name
 * @returns {boolean} Si era nuevo.
 */
export function giveWorldKey(name) {
    const clean = String(name ?? '').trim();
    if (!chat_metadata || !clean) return false;
    const before = Array.isArray(chat_metadata[WORLD_KEYS_KEY]) ? chat_metadata[WORLD_KEYS_KEY] : [];
    const after = addWorldKey(before, clean);
    if (after.length === before.length) return false;
    chat_metadata[WORLD_KEYS_KEY] = after;
    saveMetadata();
    announceOpenedRoads();
    return true;
}

/**
 * Decir, una vez, los caminos con puerta que se acaban de abrir (por la reputación, la fama,
 * una llave o un guía). La primera vez que se mira en una partida solo se apunta lo que ya
 * estaba abierto: eso no es una novedad.
 *
 * @returns {import('../game-engine/world/route-gates.js').GateInfo[]} Los que se abrieron.
 */
export function announceOpenedRoads() {
    if (!chat_metadata?.[METADATA_KEY]) return [];
    const status = worldGates();
    const previous = chat_metadata[GATES_OPEN_KEY];
    if (status.length === 0 && !Array.isArray(previous)) return [];
    const { opened, open } = newlyOpened(previous, status);
    const same = Array.isArray(previous) && previous.length === open.length && open.every(key => previous.includes(key));
    if (!same) {
        chat_metadata[GATES_OPEN_KEY] = open;
        saveMetadata();
    }
    for (const info of opened) {
        const line = describeOpened(info);
        postCombatNarration(`🗝️ [CAMINO] ${line}`);
        toastr.success(line, 'Un camino se abre', { timeOut: 9000 });
    }
    return opened;
}

/**
 * Ideas 73 y 90: el tiempo de hoy aquí. Si se ha llegado hoy de viaje, el del último día del
 * camino; si no, el que toca con la semilla del mundo, del sitio y del día.
 *
 * @returns {string}
 */
export function weatherHere() {
    const today = Math.max(1, campaignDay());
    const known = chat_metadata?.[WEATHER_TODAY_KEY];
    if (known && Number(known.day) === today && String(known.place) === String(currentLocationName)) return String(known.weather || '');
    if (!lastCompendium?.has?.('mundo')) return '';
    const biome = String(hereLocation()?.biome || '');
    const climates = seasonClimates(lastCompendium.find('mundo', { kind: 'bioma', biome })[0]?.climates ?? [], currentSeason());
    const random = createSeededRandom(derive(String(chat_metadata?.[METADATA_KEY] || ''), 'tiempo', String(currentLocationName), String(today)));
    return String(rollWeather({ days: 1, table: lastCompendium.find('mundo', { kind: 'clima' }), climates, random })[0] ?? '');
}

/**
 * La gente del mundo por su nombre.
 *
 * @param {string} name
 * @returns {any|null}
 */
export function worldNpc(name) {
    const who = String(name ?? '').trim().toLowerCase();
    return lastWorldNpcs.find(n => n.name.toLowerCase() === who) ?? null;
}

/**
 * El compendio ya cargado, para lo que no puede esperar a una promesa.
 *
 * `applyFall` se llama desde dentro de una tirada de combate y no puede ser `async`: lo
 * que hay aqui es lo que ya se cargo antes, y si todavia no hay nada se usa la tabla del
 * motor. Aditivo, como todo lo demas.
 *
 * @type {any}
 */
export let lastCompendium = { has: () => false, find: () => [] };

// Se rellena en cuanto alguien pide el compendio por primera vez.
void getCompendium().then(({ compendium }) => {
    lastCompendium = compendium;
    // J13.8: las frases de la gente (seguir una charla, cómo te mira, el saludo), para el motor.
    if (compendium?.has?.('frases')) setPhraseBank(compendium.find('frases', {}));
    // Oleada 1 (M1.1 y M2.1): subclases y dotes reales.
    if (compendium?.has?.('subclases')) setSubclassCatalog(compendium.find('subclases', {}));
    if (compendium?.has?.('dotes')) setFeatCatalog(compendium.find('dotes', {}));
    if (compendium?.has?.('objetos-legendarios')) setLegendaryCatalog(compendium.find('objetos-legendarios', {}));
    const causes = causesOf(compendium);
    if (causes.length > 0) console.log(`[compendio] heridas por causa: ${causes.join(', ')}`);
});

/**
 * La semilla del mundo abierto, o cadena vacia si es de antes de que existieran.
 *
 * @param {any} metadata
 * @returns {string}
 */
export function seedOfWorld(metadata) {
    return String(metadata?.seed || '');
}

/**
 * El bioma del sitio donde esta el grupo.
 *
 * Es lo que hace que el pantano no de lobos de nieve. Estaba leyendose de
 * `metadata.biome`, que no existe: el bioma es de **cada localidad**, porque un mundo
 * tiene pantano y montana a la vez.
 *
 * @param {any} metadata
 * @returns {string}
 */
export function biomeHere(metadata) {
    const here = (metadata?.locationMaps ?? [])
        .find((/** @type {any} */ l) => String(l?.name || '') === currentLocationName);
    return String(here?.biome || '');
}

// ---------------------------------------------------------------------------------------
// J11.3 y J11.4: el mundo se acuerda de lo que hicisteis, y el gremio de cómo acabó cada campaña.

/**
 * J11.3: cómo reacciona la gente de un pueblo a lo que hicisteis allí (`compendio/ecos.json`).
 *
 * @returns {any[]}
 */
export function echoRows() {
    return lastCompendium?.has?.('ecos') ? lastCompendium.find('ecos', {}) : [];
}

/**
 * J11.3: dejar huella de algo que se ha hecho aquí (robar, huir de la guardia…). Se olvida con
 * el tiempo, como dice su fila de `ecos.json`.
 *
 * @param {string} deed Uno de `DEEDS` (`world-marks.js`).
 * @param {{place?: string, who?: string, town?: string}} [where] El sitio de dentro (`tienda`…), quién
 *   lo vio y el pueblo, si no es este (los guardias os paran al llegar; un caso es de su sitio).
 * @returns {void}
 */
export function leaveMark(deed, { place = '', who = '', town = '' } = {}) {
    const where = String(town || currentLocationName || '').trim();
    if (!chat_metadata || !where) return;
    chat_metadata[WORLD_MARKS_KEY] = addMark(chat_metadata[WORLD_MARKS_KEY], {
        deed, town: where, place, who, day: Math.max(1, campaignDay()),
    });
    saveMetadata();
}

/**
 * J11.3: lo que cambia el precio aquí por lo que se recuerda de vosotros (para `priceToday`).
 *
 * @param {string} place El sitio de dentro: `tienda`, `posada`…
 * @returns {{factor: number, label: string}}
 */
export function markedPrice(place) {
    return rememberedPrice({ marks: chat_metadata?.[WORLD_MARKS_KEY], rows: echoRows(), town: currentLocationName, place, today: Math.max(1, campaignDay()) });
}

/**
 * D-J47: si lo que se acaba de apuntar aquí (`leaveMark`) os lleva al calabozo: a la segunda vez
 * que os pillan robando en la tienda, mientras se acuerdan de la primera. Los días; 0 si no.
 *
 * @param {string} deed
 * @param {string} place El sitio de dentro (`tienda`).
 * @returns {number}
 */
export function jailHere(deed, place) {
    const mark = { deed, town: String(currentLocationName || ''), place, day: Math.max(1, campaignDay()) };
    return jailFor({ marks: chat_metadata?.[WORLD_MARKS_KEY], rows: echoRows(), mark })?.days ?? 0;
}

/**
 * D-J47: si os pillaran ahora haciendo esto aquí, los días de calabozo (0 si no): para avisarlo
 * antes de intentarlo.
 *
 * @param {string} deed
 * @param {string} place
 * @returns {number}
 */
export function jailRiskHere(deed, place) {
    const mark = { deed, town: String(currentLocationName || ''), place, day: Math.max(1, campaignDay()) };
    return jailRisk({ marks: chat_metadata?.[WORLD_MARKS_KEY], rows: echoRows(), mark });
}

/**
 * J11.3: si quien lleva un servicio de aquí no os atiende por lo que hicisteis (en la capilla,
 * a quien levanta muertos), lo que dice; vacío si os atiende. Robar ya no cierra la tienda:
 * a la segunda, la guardia os lleva al calabozo (D-J47, `jailHere`).
 *
 * @param {string} service El servicio (`tienda`, `templo`…).
 * @param {any} [hero] Quien juega, para el género.
 * @returns {string}
 */
export function refusedHere(service, hero = null) {
    const keeper = lastWorldNpcs.find(n => !n.dead && n.where.toLowerCase() === String(currentLocationName).toLowerCase() && n.service === service)?.name ?? '';
    return refusal({
        place: { kind: service, keeper: keeper ? { name: keeper } : null }, town: currentLocationName, marks: chat_metadata?.[WORLD_MARKS_KEY], rows: echoRows(), today: Math.max(1, campaignDay()), hero,
    });
}

/**
 * J11.4: lo que se cuenta en el pueblo del gremio de cómo acabó cada campaña (su `rumor`). Fuera
 * del gremio, nada. Lo ya oído lo quita quien los cuenta, por su id.
 *
 * @returns {Array<{id: string, text: string}>}
 */
export function guildMemoryRumors() {
    return lastHub && lastGuildMemory ? guildRumors(lastGuildMemory) : [];
}

/**
 * J11.4: quienes vienen a buscaros por lo que hicisteis en una campaña (su `visitor`), como
 * tarjetas de suceso que vuelven: solo en el gremio.
 *
 * @returns {any[]}
 */
export function guildVisitorRows() {
    return lastHub && lastGuildMemory ? visitorRows(lastGuildMemory) : [];
}

/**
 * J11.3: lo que se cuenta aquí de lo que hicisteis, como rumores (sin los ya oídos).
 *
 * @param {string[]} [told] Los rumores ya oídos, por id.
 * @returns {Array<{id: string, text: string}>}
 */
export function markedRumors(told = []) {
    return markRumors({ marks: chat_metadata?.[WORLD_MARKS_KEY], rows: echoRows(), town: currentLocationName, today: Math.max(1, campaignDay()), told });
}

/**
 * J11.3 y J11.4: el saludo de quien atiende un sitio del pueblo cuando recuerda algo: en el
 * gremio, cómo acabó la última campaña (las semanas después de volver); en los demás, lo que
 * hicisteis allí. Con la cara que pone (J13: `alegre`, `enfadado`), para su retrato. Si no
 * recuerda nada, J13.8: el saludo de quien ya te conoce o aún no, a esta hora y según te mire
 * (`humanHello`, con `remembered: false`). Vacío si tampoco hay: entonces vale el de siempre.
 *
 * @param {any} place El sitio (`TownPlace`), con su clase (`kind`) y quien lo atiende (`keeper`).
 * @param {{slot?: string, hero?: any}} [facts]
 * @returns {{text: string, mood: string, remembered?: boolean}}
 */
export function rememberedHello(place, { slot = '', hero = null } = {}) {
    const today = Math.max(1, campaignDay());
    // D-J12: en el gremio cuenta su día, con lo vivido en cada campaña.
    const guild = lastGuildMemory && lastHub
        ? guildGreeting({ memory: lastGuildMemory, place, today: hubDay({ hub: lastHub, day: today }), slot, hero }) : '';
    if (guild) {
        const tone = [...readGuildMemory(lastGuildMemory).campaigns].reverse().find(c => c.legacy?.greeting)?.legacy?.tone ?? 'gris';
        return { text: guild, mood: tone === 'luz' ? 'alegre' : tone === 'sombra' ? 'enfadado' : '' };
    }
    const marks = chat_metadata?.[WORLD_MARKS_KEY];
    const text = rememberedGreeting({ place, town: currentLocationName, marks, rows: echoRows(), today, slot, hero });
    if (!text) return humanHello(place, { slot, hero, dialogues: lastDialogues });
    // La misma reacción que da el saludo: si os cobra más o no os atiende, enfadado; si menos, alegre.
    const echo = reactionsAt({ marks, rows: echoRows(), town: currentLocationName, place: place?.kind, today })
        .find(r => r.echo.greetings.length > 0 || r.echo.refuse)?.echo;
    const mood = !echo ? '' : echo.refuse || echo.price > 1 || echo.attitude < 0 ? 'enfadado' : echo.price < 1 || echo.attitude > 0 ? 'alegre' : '';
    return { text, mood };
}
