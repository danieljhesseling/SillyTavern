import { backgroundOf } from './game-engine/campaign/backgrounds.js';
import {
    world_names, loadWorldInfo, saveWorldInfo, createNewWorldInfo, createWorldInfoEntry,
    deleteWorldInfo, METADATA_KEY,
} from './world-info.js';
import {
    characters, getRequestHeaders, openCharacterChat, chat_metadata, saveMetadata, selectCharacterById,
    doNewChat, this_chid, generateRaw, online_status, deleteCharacterChatByName, closeCurrentChat,
    getCharacters, getCurrentChatId, setUserName,
} from '../script.js';
import { Popup, POPUP_TYPE, POPUP_RESULT } from './popup.js';
import { buildNewCampaignCta, createCampaign } from './game-engine/ui/campaign-wizard.js';
import { openCampaignBuilder, loadDndCatalog, setPartyFromWorldEntries, beginCampaignPlot, adoptVeteranGear, giveStartingGear, applyCampaignRuleset, applyModeExtras, adoptPet, partySnapshot, adoptCarriedParty, giveStartingPurse, giveStartingRations, plotEndingTitle, postJourney, postHomecoming, recordFinishedCampaign, seatPartyHero, recruitPartyHero, memberFromEntry, getCombatEncounter, campaignChronicle, scheduleGuildVisitor, settleCampaignCompanions, welcomeGuildCompanions, sayHomecomings, passGuildDays } from './party.js';
import { isCampaignWorld, getStartingPoint, uniqueWorldName } from './game-engine/campaign/campaign-worlds.js';
import { syncGameState, holdGameSync } from './party/game-state.js';
import {
    HUB_KEY, HUB_HOME_KEY, HUB_CAMPAIGN_KEY, HUB_PACK, HUB_WORLD_NAME, HUB_START_GOLD, HUB_NEXT_HERO_GOLD, HUB_NARRATOR,
    readHub, isHubWorld, hubHomeOf, withHubChat, withHubCampaign, answersForWorld, hubCampaignWorldName, journeyLine,
    carryEntry, entryFromMember, hubPartyLine, hubCampaignCards, HUB_LEVELS_KEY, hubDay, HUB_BOARD_NAME_KEY, homecomingDays, journeyDays,
    HUB_IMPORTED_DIR, HUB_IMPORTED_LIST, readImportedList, importedListFile, withImportedRow, withoutImportedRow,
    importedForHub, withoutHubImported,
} from './game-engine/campaign/hub.js';
import { commanderOf, systemOn } from './game-engine/campaign/parked.js';
import { readCampaignFile, importedCampaignId, importedPackFileName, importedCampaignRow } from './game-engine/campaign/campaign-import.js';
import {
    HUB_HEROES_KEY, activeHero, hubHeroCards, readRestingHeroes, withResting, wakeFromRest, takenHeroNames,
} from './game-engine/campaign/hub-heroes.js';
import { normalizeCalendar } from './game-engine/campaign/calendar.js';
import { validatePack } from './game-engine/campaign/campaign-pack.js';
import { homecomingScene } from './game-engine/campaign/campaign-end.js';
import { GUILD_MEMORY_KEY, endingLegacy, rememberCampaign, homecomingLegacyLine } from './game-engine/campaign/guild-memory.js';
import { HUB_CHRONICLES_KEY, withChronicle } from './game-engine/campaign/story-book.js';
import { resolveGender, whoOfParty } from './game-engine/campaign/grammar.js';
import { buildHeroEntry, describeHero, classIcon, rollStatBonus } from './game-engine/campaign/hero.js';
import { planCampaignDeletion, planGuildDeletion, describeDeletion } from './game-engine/campaign/campaign-delete.js';
import {
    buildNarratorCard, describeNarrator, VERBOSITY, DEFAULT_VERBOSITY,
} from './game-engine/campaign/narrator.js';
import { generateWorld } from './game-engine/world-builder/world-schema.js';
import { escapeHtml, saveBase64AsFile, convertTextToBase64 } from './utils.js';
import { journeyWithStable, stableMounts } from './game-engine/campaign/guild-buildings.js';
import { readMounts } from './game-engine/world/mounts.js';
import { freshCompendium } from './game-engine/compendio/browser.js';
import { makeName } from './game-engine/compendio/names.js';
import { createSeededRandom } from './game-engine/combat/seeded-random.js';
import { seedOf, derive } from './game-engine/campaign/seed.js';
import { abilitiesFor } from './game-engine/compendio/skills.js';
import { racesOf, kindsOf, describeKin } from './game-engine/compendio/kin.js';
import { startingGear, kitSlots, describeKit } from './game-engine/campaign/starting-kit.js';
import { armourClassOf } from './game-engine/rules/equipment.js';
import { readPlot, plotFromFaction, startPlot } from './game-engine/campaign/plot.js';
import { saveSummary, describeSave, describeSaveParty } from './game-engine/campaign/save-card.js';
import { listSavedGames, gameCard } from './game-engine/campaign/saved-games.js';
import { listVeterans, veteranHero } from './game-engine/campaign/veterans.js';
import { readPremadeHeroes, premadeLine, premadeAnswers } from './game-engine/campaign/premade-heroes.js';
import { spellsForClass, spellById } from './game-engine/rules/grimoire.js';
import { startingSpells } from './game-engine/rules/spell-picks.js';
import { casterOf } from './game-engine/rules/spell-slots.js';
import { normalizeSpell, findSpell } from './game-engine/rules/spell-catalogue.js';
// H10 de las vueltas: sin portada a medio pasar del gremio a una campaña.
import { beginChatSwitch, endChatSwitch } from './game-engine/ui/shell/chat-switch.js';

/**
 * Fetches recent chats with metadata from the cross-character API.
 * @param {number} [max=50]
 * @returns {Promise<Array>}
 */
async function fetchRecentChatsWithMetadata(max = 50) {
    const response = await fetch('/api/chats/recent', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({ max, metadata: true }),
        cache: 'no-cache',
    });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data : [];
}

/**
 * Renders campaign cards (world-bound chats) into the given container.
 * Used on the welcome panel.
 * @param {HTMLElement} container
 */
export async function renderCampaignCards(container) {
    container.innerHTML = '<div class="campaigns-loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading campaigns...</div>';

    const allChats = await fetchRecentChatsWithMetadata(100);

    // Group chats by world
    /** @type {Map<string, Array>} */
    const chatsByWorld = new Map();
    for (const chat of allChats) {
        const worldName = chat.chat_metadata?.world_info;
        if (worldName) {
            if (!chatsByWorld.has(worldName)) chatsByWorld.set(worldName, []);
            chatsByWorld.get(worldName).push(chat);
        }
    }

    // Build world data for worlds that have chats
    /** @type {Array<{name: string, displayName: string, coverImage: string, genre: string, chats: any[], unstarted?: boolean, hub?: boolean, fromHub?: boolean, home?: string}>} */
    let worlds = [];
    for (const [worldName, chats] of chatsByWorld) {
        let meta = {};
        try {
            const data = await loadWorldInfo(worldName);
            meta = data?.metadata ?? {};
        } catch { /* world may have been deleted */ }
        worlds.push({
            name: worldName,
            displayName: meta.displayName || worldName,
            coverImage: meta.coverImage || '',
            genre: meta.genre || '',
            chats: chats.sort((a, b) => (b.last_mes || 0) - (a.last_mes || 0)),
            // J4: los gremios van arriba, en «Jugar sin conexión»; sus campañas se siguen desde
            // su tablón, no desde aquí.
            hub: isHubWorld(meta),
            fromHub: Boolean(hubHomeOf(meta)),
            home: hubHomeOf(meta),
        });
    }

    // Worlds built to be played that no chat points at yet. World Info lists every world and
    // this list only knew about the ones with a chat, so a world could exist in one place and
    // be invisible in the other, with no way to start it. They sort last, having no activity.
    const startedNames = new Set(worlds.map(w => w.name));
    const unstarted = await Promise.all(
        (Array.isArray(world_names) ? world_names : [])
            .filter(name => !startedNames.has(name))
            .map(async (name) => {
                try {
                    const data = await loadWorldInfo(name);
                    const meta = data?.metadata ?? {};
                    return isCampaignWorld(meta) && !isHubWorld(meta) && !hubHomeOf(meta) ? { name, meta } : null;
                } catch {
                    return null; // deleted or unreadable: nothing to offer
                }
            }),
    );
    for (const item of unstarted) {
        if (!item) continue;
        worlds.push({
            name: item.name,
            displayName: item.meta.displayName || item.name,
            coverImage: item.meta.coverImage || '',
            genre: item.meta.genre || '',
            chats: [],
            unstarted: true,
        });
    }

    // Sort by most-recent chat activity
    worlds.sort((a, b) => {
        const aTime = a.chats[0]?.last_mes || 0;
        const bTime = b.chats[0]?.last_mes || 0;
        return bTime - aTime;
    });

    // J0.6: las partidas del menú de título (un gremio con sus campañas, o una campaña
    // suelta), de los mismos chats, en el orden del servidor: el último tocado primero.
    savedGames = listSavedGames({
        chats: allChats,
        worlds: Object.fromEntries(worlds.map(w => [w.name, { name: w.name, displayName: w.displayName, hub: w.hub, home: w.home }])),
        unstarted: worlds.filter(w => w.unstarted),
    });

    // J4: jugar sin conexión, lo primero.
    const offline = buildOfflineBlock(worlds.filter(w => w.hub && w.chats.length > 0));
    worlds = worlds.filter(w => !w.hub && !w.fromHub);

    if (worlds.length === 0) {
        // The old empty state was an instruction disguised as a placeholder: it told you to
        // "start a new chat and pick a world", which silently did nothing when no world
        // existed yet. Now it offers the thing it was describing.
        container.innerHTML = offline + buildNewCampaignCta(false);
        refreshTitleMenu();
        return;
    }

    let html = offline + buildNewCampaignCta(true);
    for (const world of worlds) {
        const coverStyle = world.coverImage
            ? `background-image: url('${world.coverImage.replace(/'/g, '\\\'')}'); background-size: cover; background-position: center;`
            : '';
        const genreBadge = world.genre
            ? `<span class="campaign-genre">${escapeHtml(world.genre)}</span>`
            : '';

        if (world.unstarted) {
            html += `
        <div class="campaign-card campaign-card-unstarted" data-world="${escapeHtml(world.name)}">
            <div class="campaign-cover" style="${coverStyle}">
                ${!world.coverImage ? '<i class="fa-solid fa-map fa-3x campaign-cover-placeholder"></i>' : ''}
                ${genreBadge}
            </div>
            <div class="campaign-info">
                <div class="campaign-title">${escapeHtml(world.displayName)}</div>
                <div class="campaign-meta"><span class="campaign-sessions">Sin sesiones todavía</span></div>
            </div>
            <div class="campaign-actions">
                <button class="campaign-start menu_button" data-world="${escapeHtml(world.name)}">
                    <i class="fa-solid fa-play"></i> Iniciar
                </button>
                <button class="campaign-delete menu_button" title="Borrar esta campaña" data-world="${escapeHtml(world.name)}">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        </div>`;
            continue;
        }

        const chatCount = world.chats.length;
        const chatLabel = chatCount === 1 ? '1 session' : `${chatCount} sessions`;
        const lastChat = world.chats[0];
        const charName = lastChat?.char_name || '';
        const lastChatName = (lastChat?.file_name || '').replace('.jsonl', '');
        // Idea 160: el día, el sitio, lo que hay entre manos y quién va, sin abrirla.
        const save = saveSummary(lastChat?.chat_metadata ?? {});
        const saveLine = describeSave(save);
        const saveParty = describeSaveParty(save);
        const faces = save.party.filter(m => m.avatar).slice(0, 4)
            .map(m => `<img class="campaign-face${m.fallen ? ' fallen' : ''}" src="${escapeHtml(m.avatar)}" alt="" title="${escapeHtml(m.name)}">`).join('');

        html += `
        <div class="campaign-card" data-world="${escapeHtml(world.name)}">
            <div class="campaign-cover" style="${coverStyle}">
                ${!world.coverImage ? '<i class="fa-solid fa-map fa-3x campaign-cover-placeholder"></i>' : ''}
                ${genreBadge}
            </div>
            <div class="campaign-info">
                <div class="campaign-title">${escapeHtml(world.displayName)}</div>
                <div class="campaign-meta">
                    <span class="campaign-sessions">${chatLabel}</span>
                    ${charName ? `<span class="campaign-char">${escapeHtml(charName)}</span>` : ''}
                </div>
                <div class="campaign-save-line">${escapeHtml(saveLine)}</div>
                ${saveParty ? `<div class="campaign-save-party">${faces}<span>${escapeHtml(saveParty)}</span></div>` : ''}
                <div class="campaign-session-name" title="${escapeHtml(lastChatName)}">${escapeHtml(lastChatName)}</div>
            </div>
            <div class="campaign-actions">
                <button class="campaign-continue menu_button" data-avatar="${escapeHtml(lastChat?.avatar || '')}" data-chat="${escapeHtml(lastChat?.file_name || '')}">
                    <i class="fa-solid fa-play"></i> Continue
                </button>
                <button class="campaign-view-all menu_button" data-world="${escapeHtml(world.name)}">
                    <i class="fa-solid fa-list"></i> Sessions
                </button>
                <button class="campaign-delete menu_button" title="Borrar esta campaña" data-world="${escapeHtml(world.name)}">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        </div>`;
    }

    container.innerHTML = html;
    refreshTitleMenu();
}

/**
 * J4: el menú de título lee de esta lista si hay gremios que seguir; como la lista llega
 * después, se le avisa al acabar.
 */
function refreshTitleMenu() {
    void import('./game-engine/ui/shell/game-shell.js')
        .then(shell => { if (shell.isShellOpen()) shell.refreshGameShell(); })
        .catch(() => { /* sin Modo Juego no hay menú que avisar */ });
}

/**
 * J0.6: las partidas guardadas, de la última lectura de la portada; null hasta la primera.
 * @type {import('./game-engine/campaign/saved-games.js').SavedGame[]|null}
 */
let savedGames = null;

/** J0.5: si ya se está abriendo una partida. */
let resumingGame = false;

/**
 * J0.6: las tarjetas de «Cargar partida», la última jugada primero.
 *
 * @returns {import('./game-engine/campaign/saved-games.js').GameCard[]|null} null mientras no
 *   se ha leído la lista.
 */
export function savedGameCards() {
    if (!savedGames) return null;
    const now = Date.now();
    return savedGames.map(game => gameCard(game, now));
}

/**
 * J0.5 y J0.6: seguir una partida donde se quedó. Un gremio se sigue en su último chat,
 * sea el del gremio o el de la campaña en la que estabais; una sin empezar, se empieza.
 *
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function continueSavedGame(id) {
    const game = savedGames?.find(g => g.id === id);
    // Un doble clic no abre dos veces, ni pregunta dos veces con quién se entra.
    if (!game || resumingGame) return;
    resumingGame = true;
    try {
        if (game.unstarted) {
            await startUnstartedWorld(game.id);
            return;
        }
        const file = String(game.chat?.file_name || '').replace('.jsonl', '');
        if (!file) return;
        const index = characters.findIndex((/** @type {any} */ c) => c?.avatar === game.chat?.avatar);
        if (index >= 0) await selectCharacterById(index);
        await openCharacterChat(file);
        // Como «Seguir» en la portada: al entrar en el gremio, con quién.
        if (game.kind === 'gremio' && game.chatWorld === game.id) await enterHub();
    } finally {
        resumingGame = false;
    }
}

/**
 * J0.6: borrar una partida desde «Cargar partida». Pregunta antes, como la papelera de la
 * portada; un gremio (D-J23) se borra entero, con sus campañas.
 *
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteSavedGame(id) {
    const game = savedGames?.find(g => g.id === id);
    if (!game) return;
    if (game.kind === 'gremio') await deleteGuild(game.id);
    else await deleteCampaign(game.id);
}

// ---- Category constants for world preview ----
const PREVIEW_CATEGORIES = [
    'Characters', 'Locations', 'Monsters', 'Items',
    'Spells', 'Races', 'Classes', 'Factions', 'Boards',
];

const PREVIEW_CATEGORY_ICONS = {
    'Characters': 'fa-user', 'Locations': 'fa-location-dot', 'Monsters': 'fa-dragon',
    'Items': 'fa-gem', 'Spells': 'fa-wand-sparkles', 'Races': 'fa-people-group',
    'Classes': 'fa-shield-halved', 'Factions': 'fa-flag', 'Boards': 'fa-chess-board',
};

/**
 * Categorize an entry by its group field.
 * @param {any} entry
 * @returns {string}
 */
function categorizeEntry(entry) {
    const group = (entry.group || '').trim().toLowerCase();
    if (!group) return '';
    for (const cat of PREVIEW_CATEGORIES) {
        const catLower = cat.toLowerCase();
        const singular = catLower.endsWith('es') ? catLower.slice(0, -2) : catLower.endsWith('s') ? catLower.slice(0, -1) : catLower;
        if (group === catLower || group === singular || group.includes(catLower) || group.includes(singular)) {
            return cat;
        }
    }
    return '';
}

/**
 * Shows a world preview popup with tabbed content.
 * @param {string} worldName
 * @param {object} worldMeta - Pre-loaded metadata {displayName, coverImage, genre}
 * @returns {Promise<boolean>} true if user confirms "Start Campaign"
 */
async function showWorldPreviewPopup(worldName, worldMeta) {
    const data = await loadWorldInfo(worldName);
    const fullMeta = data?.metadata || {};
    const meta = { ...fullMeta, ...(worldMeta || {}) };
    const displayName = meta.displayName || worldName;
    const coverImage = meta.coverImage || '';
    const genre = meta.genre || '';
    // D-J17: la sinopsis de un paquete trae `{forma|forma}`; nunca se ve una llave.
    const worldDescription = resolveGender(meta.description || '', whoOfParty(chat_metadata?.party));
    const locationMaps = Array.isArray(meta.locationMaps) ? meta.locationMaps : [];
    // Collect boards from locations (per-location model), fallback to top-level meta.boards
    const locBoards = [];
    for (const loc of locationMaps) {
        for (const b of (loc.boards || [])) {
            if (!locBoards.some(x => x.name === b.name)) locBoards.push(b);
        }
    }
    const boards = locBoards.length ? locBoards : (Array.isArray(meta.boards) ? meta.boards : []);
    const worldMapUrl = meta.worldMapUrl || meta.mapUrl || '';

    // Group entries by category
    /** @type {Map<string, Array<{title: string, image: string, desc: string}>>} */
    const categorized = new Map();
    if (data?.entries) {
        for (const uid of Object.keys(data.entries)) {
            const entry = data.entries[uid];
            const cat = categorizeEntry(entry);
            if (!cat) continue;
            if (!categorized.has(cat)) categorized.set(cat, []);
            const title = entry.comment || (Array.isArray(entry.key) ? entry.key.join(', ') : entry.key || `Entry ${entry.uid}`);
            const image = entry.dndData?.image || '';
            categorized.get(cat).push({ title, image, desc: '' });
        }
    }

    // Only keep categories with entries
    const activeCats = PREVIEW_CATEGORIES.filter(c => categorized.has(c) && categorized.get(c).length > 0);

    // Build header (title + genre only, no description)
    const coverStyle = coverImage
        ? `background-image: url('${coverImage.replace(/'/g, '\\\'')}'); background-size: cover; background-position: center;`
        : '';
    const headerHtml = `
    <div class="wp-header" style="${coverStyle}">
        <div class="wp-header-overlay">
            <div class="wp-header-title">${escapeHtml(displayName)}</div>
            ${genre ? `<span class="wp-header-genre">${escapeHtml(genre)}</span>` : ''}
        </div>
    </div>`;

    // ---- Build Lore panel content ----
    let loreSections = '';

    // Description
    if (worldDescription) {
        loreSections += `
        <div class="wp-lore-section">
            <div class="wp-lore-section-title"><i class="fa-solid fa-scroll"></i> Description</div>
            <div class="wp-lore-desc">${escapeHtml(worldDescription)}</div>
        </div>`;
    }

    // World Map
    if (worldMapUrl) {
        loreSections += `
        <div class="wp-lore-section">
            <div class="wp-lore-section-title"><i class="fa-solid fa-map"></i> World Map</div>
            <div class="wp-lore-map"><img src="${escapeHtml(worldMapUrl)}" alt="World Map" /></div>
        </div>`;
    }

    // Locations from metadata
    if (locationMaps.length > 0) {
        let locCards = '';
        for (const loc of locationMaps) {
            const imgHtml = loc.url
                ? `<img src="${escapeHtml(loc.url)}" alt="" />`
                : '<i class="fa-solid fa-location-dot fa-2x"></i>';
            locCards += `
            <div class="wp-entry-card">
                <div class="wp-entry-img">${imgHtml}</div>
                <div class="wp-entry-name">${escapeHtml(loc.name || 'Unnamed')}</div>
                ${loc.description ? `<div class="wp-entry-desc">${escapeHtml(loc.description)}</div>` : ''}
            </div>`;
        }
        loreSections += `
        <div class="wp-lore-section">
            <div class="wp-lore-section-title"><i class="fa-solid fa-location-dot"></i> Locations</div>
            <div class="wp-entry-grid">${locCards}</div>
        </div>`;
    }

    // Boards from metadata
    if (boards.length > 0) {
        let boardCards = '';
        for (const board of boards) {
            const imgHtml = board.url
                ? `<img src="${escapeHtml(board.url)}" alt="" />`
                : '<i class="fa-solid fa-chess-board fa-2x"></i>';
            boardCards += `
            <div class="wp-entry-card">
                <div class="wp-entry-img">${imgHtml}</div>
                <div class="wp-entry-name">${escapeHtml(board.name || 'Unnamed')}</div>
            </div>`;
        }
        loreSections += `
        <div class="wp-lore-section">
            <div class="wp-lore-section-title"><i class="fa-solid fa-chess-board"></i> Boards</div>
            <div class="wp-entry-grid">${boardCards}</div>
        </div>`;
    }

    // Empty lore state
    if (!loreSections) {
        loreSections = '<div class="wp-lore-empty"><i class="fa-solid fa-book-open fa-3x"></i><p>No lore content available yet.</p></div>';
    }

    const lorePanelHtml = `<div class="wp-panel active" data-panel="Lore">${loreSections}</div>`;

    // ---- Build tabs: Lore first, then categories ----
    let tabsHtml = '<div class="wp-tabs">';
    tabsHtml += `<div class="wp-tab active" data-tab="Lore">
        <i class="fa-solid fa-book-open"></i>
        <span class="wp-tab-label">Lore</span>
    </div>`;
    for (const cat of activeCats) {
        const icon = PREVIEW_CATEGORY_ICONS[cat] || 'fa-folder';
        const count = categorized.get(cat)?.length || 0;
        tabsHtml += `<div class="wp-tab" data-tab="${escapeHtml(cat)}">
            <i class="fa-solid ${icon}"></i>
            <span class="wp-tab-label">${cat}</span>
            <span class="wp-tab-count">${count}</span>
        </div>`;
    }
    tabsHtml += '</div>';

    // ---- Build category panels (all inactive) ----
    let panelsHtml = lorePanelHtml;
    for (const cat of activeCats) {
        const entries = categorized.get(cat) || [];
        let gridHtml = '';
        for (const e of entries) {
            const imgHtml = e.image
                ? `<img src="${escapeHtml(e.image)}" alt="" />`
                : `<i class="fa-solid ${PREVIEW_CATEGORY_ICONS[cat] || 'fa-folder'} fa-2x"></i>`;
            gridHtml += `
            <div class="wp-entry-card">
                <div class="wp-entry-img">${imgHtml}</div>
                <div class="wp-entry-name">${escapeHtml(e.title)}</div>
            </div>`;
        }
        panelsHtml += `<div class="wp-panel" data-panel="${escapeHtml(cat)}">
            <div class="wp-entry-grid">${gridHtml}</div>
        </div>`;
    }

    const fullHtml = `<div class="wp-container">${headerHtml}${tabsHtml}<div class="wp-panels">${panelsHtml}</div></div>`;

    const content = $(fullHtml);

    const popup = new Popup(content, POPUP_TYPE.CONFIRM, null, {
        wider: true,
        okButton: 'Start Campaign',
        cancelButton: 'Back',
        allowVerticalScrolling: true,
        onOpen: () => {
            content.on('click', '.wp-tab', function () {
                const cat = $(this).data('tab');
                content.find('.wp-tab').removeClass('active');
                $(this).addClass('active');
                content.find('.wp-panel').removeClass('active');
                content.find(`.wp-panel[data-panel="${cat}"]`).addClass('active');
            });
        },
    });

    const result = await popup.show();
    return result === POPUP_RESULT.AFFIRMATIVE;
}

/**
 * Shows a party picker popup for a given world.
 * Lets the user multi-select characters that belong to this world.
 * @param {string} worldName
 * @returns {Promise<{names: string[], entries: Array}>} Selected character names and entries
 */
async function showPartyPicker(worldName) {
    const data = await loadWorldInfo(worldName);
    if (!data?.entries) return { names: [], entries: [] };

    // Gather all Character entries
    const charEntries = [];
    for (const uid of Object.keys(data.entries)) {
        const entry = data.entries[uid];
        if (categorizeEntry(entry) === 'Characters') {
            charEntries.push(entry);
        }
    }
    if (charEntries.length === 0) return { names: [], entries: [] };

    // Build character card grid
    const selectedNames = new Set();
    const selectedUids = [];
    let gridHtml = '<div class="party-picker-grid">';
    for (const entry of charEntries) {
        const uid = String(entry.uid);
        const name = entry.comment || (Array.isArray(entry.key) ? entry.key.join(', ') : entry.key || 'Unknown');
        const image = entry.dndData?.image || '';
        const race = entry.dndData?.race || '';
        const charClass = entry.dndData?.charClass || '';
        const level = entry.dndData?.level ? `Lv ${entry.dndData.level}` : '';
        const subtitle = [race, charClass, level].filter(Boolean).join(' · ');

        const imgHtml = image
            ? `<img src="${escapeHtml(image)}" alt="" />`
            : '<i class="fa-solid fa-user fa-2x"></i>';

        gridHtml += `
        <div class="party-card" data-uid="${escapeHtml(uid)}" data-name="${escapeHtml(name)}">
            <div class="party-card-order"></div>
            <div class="party-card-img">${imgHtml}</div>
            <div class="party-card-info">
                <div class="party-card-name">${escapeHtml(name)}</div>
                ${subtitle ? `<div class="party-card-subtitle">${escapeHtml(subtitle)}</div>` : ''}
            </div>
            <div class="party-card-check"><i class="fa-solid fa-check"></i></div>
        </div>`;
    }
    gridHtml += '</div>';

    const headerHtml = `<h3 style="margin:0 0 6px"><i class="fa-solid fa-users"></i> Choose Your Party</h3>
        <p style="margin:0 0 10px;font-size:0.85rem;color:var(--SmartThemeQuoteColor,#999)">Select the characters that will join this campaign. You can pick multiple.</p>`;

    const content = $(`<div class="party-picker-container">${headerHtml}${gridHtml}</div>`);

    const popup = new Popup(content, POPUP_TYPE.CONFIRM, null, {
        wider: true,
        okButton: 'Confirm Party',
        cancelButton: 'Skip',
        allowVerticalScrolling: true,
        onOpen: () => {
            content.on('click', '.party-card', function () {
                const $card = $(this);
                const uid = String($card.data('uid'));
                const charName = $card.data('name');
                $card.toggleClass('selected');
                if ($card.hasClass('selected')) {
                    selectedNames.add(String(charName));
                    selectedUids.push(uid);
                } else {
                    selectedNames.delete(String(charName));
                    const index = selectedUids.indexOf(uid);
                    if (index >= 0) selectedUids.splice(index, 1);
                }
                content.find('.party-card').each(function () {
                    const $item = $(this);
                    const orderIndex = selectedUids.indexOf(String($item.data('uid')));
                    if (orderIndex >= 0) {
                        $item.find('.party-card-order').text(orderIndex === 0 ? 'P1' : `P${orderIndex + 1}`).show();
                    } else {
                        $item.find('.party-card-order').hide();
                    }
                });
            });
        },
    });

    const result = await popup.show();
    const selectedEntries = selectedUids
        .map(uid => charEntries.find(e => String(e.uid) === uid))
        .filter(Boolean);
    console.log('showPartyPicker result', { result, selectedUids, selectedNames: [...selectedNames], selectedEntries });
    if (result === POPUP_RESULT.AFFIRMATIVE && selectedUids.length > 0) {
        return { names: [...selectedNames], entries: selectedEntries };
    }
    return { names: [], entries: [] };
}

/**
 * Shows a world picker popup for new-chat flow.
 * Returns the chosen world + party, or null if cancelled / no world.
 * @returns {Promise<{worldName: string, party: string[], partyEntries: Array}|null>}
 */
export async function showWorldPickerForNewChat() {
    // A choice made ahead of time (the campaign wizard) answers instead of the picker.
    if (pendingWorldChoice) {
        const choice = pendingWorldChoice;
        pendingWorldChoice = null;
        return choice;
    }

    if (!world_names || world_names.length === 0) return null;

    // Load metadata for all worlds
    const worldData = [];
    for (const name of world_names) {
        let meta = {};
        try {
            const data = await loadWorldInfo(name);
            meta = data?.metadata ?? {};
        } catch { /* skip */ }
        worldData.push({
            name,
            displayName: meta.displayName || name,
            coverImage: meta.coverImage || '',
            genre: meta.genre || '',
        });
    }

    // Loop: picker → preview → party picker → return
    while (true) {
        const pickedWorld = await showPickerGrid(worldData);
        if (!pickedWorld) return null; // cancelled / "No World"

        const wMeta = worldData.find(w => w.name === pickedWorld);
        const confirmed = await showWorldPreviewPopup(pickedWorld, wMeta);
        if (!confirmed) continue; // user clicked "Back" → loop again

        // Party picker step
        const { names: partyNames, entries: partyEntries } = await showPartyPicker(pickedWorld);
        console.log('showWorldPickerForNewChat party selection', { pickedWorld, partyNames, partyEntries });
        return { worldName: pickedWorld, party: partyNames, partyEntries };
    }
}

/**
 * Shows the world picker grid popup.
 * @param {Array<{name: string, displayName: string, coverImage: string, genre: string}>} worldData
 * @returns {Promise<string|null>} world name or null
 */
async function showPickerGrid(worldData) {
    let selectedWorld = null;

    const content = $('<div class="world-picker-container"></div>');
    let gridHtml = '<div class="world-picker-grid">';
    for (const w of worldData) {
        const coverStyle = w.coverImage
            ? `background-image: url('${w.coverImage.replace(/'/g, '\\\'')}'); background-size: cover; background-position: center;`
            : '';
        const genreBadge = w.genre ? `<span class="campaign-genre">${escapeHtml(w.genre)}</span>` : '';
        gridHtml += `
        <div class="world-picker-card" data-world="${escapeHtml(w.name)}">
            <div class="campaign-cover" style="${coverStyle}">
                ${!w.coverImage ? '<i class="fa-solid fa-globe fa-3x campaign-cover-placeholder"></i>' : ''}
                ${genreBadge}
            </div>
            <div class="campaign-info">
                <div class="campaign-title">${escapeHtml(w.displayName)}</div>
            </div>
        </div>`;
    }
    gridHtml += '</div>';
    content.append(gridHtml);

    const popup = new Popup(content, POPUP_TYPE.CONFIRM, null, {
        wider: true,
        okButton: 'Select World',
        cancelButton: 'No World',
        allowVerticalScrolling: true,
        onOpen: () => {
            content.on('click', '.world-picker-card', function () {
                content.find('.world-picker-card').removeClass('selected');
                $(this).addClass('selected');
                selectedWorld = $(this).data('world');
            });
        },
    });

    const result = await popup.show();
    if (result === POPUP_RESULT.AFFIRMATIVE && selectedWorld) {
        return String(selectedWorld);
    }
    return null;
}

/**
 * Binds a world to the current chat via metadata.
 * @param {string} worldName
 */
export async function bindWorldToChat(worldName) {
    if (!worldName) return;
    console.log('bindWorldToChat', { worldName });
    chat_metadata[METADATA_KEY] = worldName;
    await saveMetadata();
}

/**
 * Binds a party (array of character names) to the current chat via metadata.
 * @param {string[]} party
 */
export async function bindPartyToChat(party) {
    if (!Array.isArray(party) || party.length === 0) {
        console.log('bindPartyToChat called with empty party', { party });
        return;
    }
    console.log('bindPartyToChat', { party });
    chat_metadata.party = party;
    await saveMetadata();
}

/**
 * A world choice made ahead of time, handed to showWorldPickerForNewChat so the normal
 * new-chat path (doNewChat) can run with the answers already in hand instead of asking.
 *
 * Reusing that path is the point. It creates the chat file, and only then binds the world
 * and builds the party, because getChat() resets the chat metadata. Doing those steps by
 * hand against whatever chat happened to be open is what left the first version of the
 * wizard with a Lorebook and no campaign.
 *
 * @type {{worldName: string, party: string[], partyEntries: any[]}|null}
 */
let pendingWorldChoice = null;

/** Guards against a second click starting a second wizard while the first is working. */
let wizardRunning = false;

/**
 * Una cara guardada, como archivo para adjuntar.
 *
 * @param {string} url La miniatura de un personaje (`/thumbnail?type=avatar&file=…`) o una
 *   imagen subida.
 * @returns {Promise<File|null>}
 */
async function faceAsFile(url) {
    try {
        const thumb = url.match(/[?&]type=avatar&file=([^&]+)/);
        const source = thumb ? `/characters/${thumb[1]}` : url;
        const response = await fetch(source, { cache: 'no-cache' });
        if (!response.ok) return null;
        const blob = await response.blob();
        if (!blob.size) return null;
        const name = decodeURIComponent(source.split('/').pop()?.split('?')[0] || 'narrador.png');
        return new File([blob], name, { type: blob.type || 'image/png' });
    } catch (error) {
        console.warn('[campaigns] no se pudo copiar la cara del narrador', error);
        return null;
    }
}

/**
 * Crea la ficha de personaje del narrador de una campaña.
 *
 * Es una ficha normal de SillyTavern, no una cosa aparte: se edita, se exporta y se borra
 * como cualquier otra, y su descripcion y su personalidad entran en el prompt por la
 * puerta de siempre. Lo unico que pone el juego es **que sepa que narra**, que es lo que
 * separa a un narrador de un personaje con voz grave.
 *
 * @param {any} answers Lo que el asistente recogio en el paso 4.
 * @param {{worldName: string, genre: string, synopsis: string, heroGender?: string}} world
 *   `heroGender`: con quién concuerda la sinopsis (D-J17).
 * @returns {Promise<{avatar: string, card: any}|null>} El avatar creado, o null si no pudo.
 */
async function createNarratorCharacter(answers, world) {
    const card = buildNarratorCard(answers, world);

    const form = new FormData();
    for (const [field, value] of Object.entries(card)) form.append(field, String(value));

    // La cara es opcional: sin ella el servidor pone la de por defecto, que es justo lo
    // que queremos en vez de fallar por una imagen.
    if (answers?.image instanceof File && answers.image.size > 0) {
        form.append('avatar', answers.image, answers.image.name || 'narrador.png');
    } else if (typeof answers?.image === 'string' && answers.image.trim()) {
        // Una cara que ya existe: la de un narrador que ya tienes, o la que se acaba de
        // subir. Llegaba como direccion y solo se adjuntaba un archivo, asi que la copia
        // salia con la interrogacion. Se descarga y se adjunta; de un narrador que ya
        // existe, a tamano completo y no la miniatura.
        const face = await faceAsFile(answers.image.trim());
        if (face) form.append('avatar', face, face.name);
    }

    try {
        const response = await fetch('/api/characters/create', {
            method: 'POST',
            headers: getRequestHeaders({ omitContentType: true }),
            body: form,
            cache: 'no-cache',
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const avatar = String(await response.text()).trim();
        await getCharacters();
        return avatar ? { avatar, card } : null;
    } catch (error) {
        console.error('[campaigns] could not create the narrator', error);
        return null;
    }
}

/**
 * The character a campaign chat belongs to: the campaign's own narrator when it has one,
 * else the welcome-screen assistant, else whatever is selected, else the first character.
 *
 * @param {string} [narratorAvatar] El narrador que el mundo dice tener.
 * @returns {Promise<number>} A character index, or -1 when there are no characters at all.
 */
async function pickCampaignCharacterId(narratorAvatar = '') {
    // Su propio narrador manda: es lo que el jugador escribio para esta campana.
    if (narratorAvatar) {
        const own = characters.findIndex((/** @type {any} */ c) => c?.avatar === narratorAvatar);
        if (own !== -1) return own;
        console.warn('[campaigns] the narrator this world names no longer exists', narratorAvatar);
    }

    // Dynamic: welcome-screen.js imports this file, so a static import would be circular.
    const { getPermanentAssistantAvatar, openPermanentAssistantChat } = await import('./welcome-screen.js');
    const findAssistant = () => characters.findIndex(c => c.avatar === getPermanentAssistantAvatar());

    let assistantId = findAssistant();
    if (assistantId === -1) {
        // A truly empty install has no characters at all, and that is exactly who this
        // wizard is for. The welcome screen already knows how to create the assistant when
        // it is missing, so a new user is not stopped here.
        await openPermanentAssistantChat();
        assistantId = findAssistant();
    }
    if (assistantId !== -1) return assistantId;
    if (this_chid !== undefined && characters[Number(this_chid)]) return Number(this_chid);
    return characters.length > 0 ? 0 : -1;
}

/**
 * Opens a chat for a world that already exists and puts the player on its first board.
 *
 * Shared by everything that starts a campaign — the wizard for a world it just built, and
 * the Start button on a world that was never played — so the two cannot drift apart. It
 * runs the same doNewChat path the world picker has always used (see pendingWorldChoice for
 * why that matters), and treats the chat metadata, not the absence of an error, as the
 * test for having worked: that metadata is what the campaign list is built from.
 *
 * @param {Object} input
 * @param {string} input.worldName
 * @param {string[]} input.party
 * @param {any[]} input.partyEntries
 * @param {string} input.locationName  Empty when the world has no location yet.
 * @param {string} input.boardName     Empty when the location has no board yet.
 * @param {string} input.verb          'creada' or 'iniciada', for the toast title.
 * @param {string} [input.narratorAvatar] El narrador de esta campaña, si tiene uno propio.
 * @returns {Promise<boolean>} Whether the campaign is now open and bound to the world.
 */
async function openCampaignChat({ worldName, party, partyEntries, locationName, boardName, verb, narratorAvatar = '' }) {
    // Quien narra sale del propio mundo: asi una campana retomada meses despues se abre
    // con la misma voz con la que se escribio, y no con el ayudante de turno.
    let narrator = narratorAvatar;
    if (!narrator) {
        try {
            const data = await loadWorldInfo(worldName);
            narrator = String(data?.metadata?.narratorAvatar || '');
        } catch { /* el mundo manda, pero si no se lee se sigue con el ayudante */ }
    }

    const characterId = await pickCampaignCharacterId(narrator);
    if (characterId === -1) {
        toastr.warning(
            'El mundo está listo, pero no hay ningún personaje con el que abrir el chat. '
            + 'Crea o importa uno y usa "Start new chat" para elegir este mundo.',
            `Mundo "${worldName}"`,
        );
        return false;
    }

    pendingWorldChoice = { worldName, party, partyEntries };

    try {
        await selectCharacterById(characterId);
        await doNewChat({ deleteCurrentChat: false });
    } finally {
        // Cleared whether or not doNewChat asked for it, so a stale choice can never
        // answer some later, unrelated "Start new chat".
        pendingWorldChoice = null;
    }

    if (chat_metadata?.[METADATA_KEY] !== worldName) {
        console.warn('[campaigns] the new chat did not end up bound to the world', { chat_metadata });
        toastr.warning(
            'El mundo está listo, pero el chat no quedó vinculado a él. '
            + 'Usa "Start new chat" y elígelo en el selector.',
            `Mundo "${worldName}"`,
        );
        return false;
    }

    let message = 'Este mundo aún no tiene ningún tablero: añádelo desde World Info.';
    if (locationName && boardName) {
        const { enterStartingBoard } = await import('./party.js');
        message = enterStartingBoard(locationName, boardName)
            ? `Estás en "${boardName}", en "${locationName}".`
            : 'Usa /go y /enter para llegar al primer tablero.';
    } else if (locationName) {
        // J5.3: una campaña que empieza en una localización sin tablero (la aldea de una campaña
        // corta de tu Gem): el grupo llega a ella, sin tablero, como al pueblo del gremio.
        const { enterStartingLocation } = await import('./party.js');
        if (enterStartingLocation(locationName)) message = `Estás en "${locationName}".`;
    }

    toastr.success(message, `Campaña "${worldName}" ${verb}`);
    return true;
}

/**
 * Las notas de una ficha, miren donde miren.
 *
 * Una ficha v2 las guarda en `data.creator_notes`; una vieja, en `creatorcomment`. Buscar
 * solo en una de las dos es como no buscar: la lista de personajes mira las dos.
 *
 * @param {any} card
 * @returns {string}
 */
function notesOf(card) {
    return String(card?.data?.creator_notes ?? card?.creatorcomment ?? card?.creator_notes ?? '');
}

/**
 * El lapicito: que el modelo escriba una frase donde tiene sentido.
 *
 * Una llamada corta y sin historia: lo que sale entra en un campo de texto que la persona
 * puede borrar, no en las reglas del juego. Sin proveedor conectado, quien llama no pasa
 * esta funcion y el boton no aparece — uno que solo puede fallar es peor que ninguno.
 *
 * @param {string} key Que campo se esta escribiendo.
 * @param {any} state El taller, para saber de que mundo va.
 * @returns {Promise<string>}
 */
/**
 * El lapicito del taller: una frase escrita por el modelo para un campo.
 *
 * @param {string} key El campo.
 * @param {any} state El taller.
 * @param {any} [subject] Lo que está abierto en la ficha (el sitio, la facción, la persona,
 *   la misión), para que sepa de qué escribe.
 * @returns {Promise<string>}
 */
async function writeWithModel(key, state, subject = null) {
    const s = subject ?? {};
    const name = String(s.name ?? s.title ?? '').trim();
    const world = [
        state?.fields?.worldName ? `El mundo se llama "${state.fields.worldName}".` : '',
        state?.fields?.genre ? `Es de genero ${state.fields.genre}.` : '',
        state?.fields?.description ? `Lo que hay escrito: ${state.fields.description}` : '',
    ].filter(Boolean).join(' ');

    /** @type {Record<string, string>} */
    const WHAT = {
        description: 'Escribe la sinopsis de este mundo en dos o tres frases: que sitio es '
            + 'antes de que llegue nadie. Sin listas.',
        nPersonality: 'Describe en dos frases el tono de quien narra esta partida: como habla '
            + 'y que mira. No describas su aspecto ni su historia.',
        nDescription: 'Escribe en dos frases que sabe y de donde viene quien narra esta partida.',
        nGreeting: 'Escribe la primera frase con la que quien narra abre esta campana. Una sola '
            + 'frase, dicha al grupo.',
        // Estos cinco salían en la ficha y no escribían nada: no estaban en la lista
        // (ROADMAP_SIN_TOKENS, Z0).
        lNote: `Escribe en una frase qué es el sitio ${name ? `«${name}»` : 'que se describe'}${s.biome ? `, en ${s.biome}` : ''}: cómo es y qué se va a buscar allí. Sin listas.`,
        fNote: `Escribe en una o dos frases por qué ${name ? `la facción «${name}»` : 'esta facción'} quiere lo que quiere${s.seat ? `, desde ${s.seat}` : ''}.`,
        pStory: `Escribe en dos o tres frases quién es ${name || 'esta persona'}${s.title ? `, ${s.title}` : ''}${s.locationName ? `, que vive en ${s.locationName}` : ''}: de dónde viene y qué le pasó.`,
        pMood: `Describe en dos frases cómo es ${name || 'esta persona'}: su carácter y cómo habla. No cuentes su historia.`,
        qNote: `Escribe en una o dos frases de qué va la misión ${name ? `«${name}»` : ''}${s.where ? `, en ${s.where}` : ''}: qué hay que hacer y por qué importa.`,
    };
    const what = WHAT[key];
    if (!what) return '';

    try {
        const said = await generateRaw({
            prompt: `${what}${world ? ` ${world}` : ''} Responde solo con el texto, sin comillas.`,
        });
        return String(said ?? '').trim().replace(/^["\u00ab]|["\u00bb]$/g, '').trim();
    } catch (error) {
        console.error('[campaigns] el lapicito no pudo escribir', error);
        toastr.warning('No se pudo escribir ahora mismo.', 'El modelo no contestó');
        return '';
    }
}

/**
 * Los narradores guardados de otras campañas, sin repetir: cada campaña guarda su narrador
 * como una ficha, así que jugar diez veces con el mismo dejaba diez copias iguales. Se
 * juntan los idénticos (nombre, tono, lo que sabe y con qué abre); si difieren en algo,
 * son dos.
 *
 * @param {any[]} cards
 * @returns {any[]}
 */
function savedNarrators(cards) {
    const seen = new Set();
    return cards.filter(card => {
        const key = [card.name, card.personality, card.description, card.first_mes].map(v => String(v ?? '').trim().toLowerCase()).join('|');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/**
 * Las primeras palabras de un texto, sin cortar ninguna a medias.
 *
 * @param {string} value
 * @param {number} max
 * @returns {string}
 */
function firstWords(value, max) {
    const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
    if (clean.length <= max) return clean;
    return `${clean.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

/**
 * Runs the campaign wizard end to end and leaves the player standing on the first board.
 */
async function startCampaignWizard() {
    if (wizardRunning) return;
    wizardRunning = true;

    try {
        // El taller (wiki/archivo/ROADMAP_CREACION.md). Devuelve lo mismo que devolvia el
        // asistente de siempre, asi que todo lo de abajo sigue igual.
        const { askTaller } = await import('./game-engine/ui/taller/taller.js');

        const answers = await askTaller({
            Popup,
            POPUP_TYPE,
            existingWorldNames: Array.isArray(world_names) ? world_names : [],
            // El lapicito: escribir una frase con el modelo, donde tiene sentido.
            write: online_status !== 'no_connection' ? writeWithModel : null,
            // Los narradores que ya tienes escritos de otras campanas: volver a
            // escribirlos seria escribirlos dos veces.
            narrators: savedNarrators(/** @type {any[]} */ (characters ?? [])
                // Una ficha cargada guarda las notas en `data.creator_notes` o en
                // `creatorcomment`, **nunca** en `creator_notes` a secas: es lo mismo que
                // lee la lista de personajes de SillyTavern.
                .filter(card => /Narrador de la campa/i.test(notesOf(card))))
                .map(card => ({
                    id: `mio-${String(card.avatar ?? card.name)}`,
                    name: String(card.name ?? ''),
                    // Lo que se lee al elegir: cómo narra, no la nota interna.
                    note: firstWords(String(card.personality ?? '') || String(card.description ?? ''), 90),
                    personality: String(card.personality ?? ''),
                    description: String(card.description ?? ''),
                    greeting: String(card.first_mes ?? ''),
                    image: String(card.avatar ? `/thumbnail?type=avatar&file=${encodeURIComponent(card.avatar)}` : ''),
                    verbosity: DEFAULT_VERBOSITY,
                })),
            // La cara de quien narra, buscada en el disco como la del personaje.
            uploadFace: (file) => uploadHeroFace(file, 'campaigns'),
            // Y que escriba el mundo entero, si hay proveedor. `generateRaw` va por el que
            // este configurado, asi que esto no se ata a ningun fabricante.
            makeWorld: online_status !== 'no_connection'
                ? (idea, partySize) => generateWorld({
                    idea,
                    partySize,
                    generate: params => generateRaw(params),
                })
                : null,
        });
        if (!answers) return;

        /** @type {import('./game-engine/ui/campaign-wizard.js').WizardResult} */
        let created;
        try {
            created = await createCampaign({
                answers,
                createWorld: (name) => createNewWorldInfo(name, { interactive: false }),
                loadWorld: loadWorldInfo,
                saveWorld: (name, data) => saveWorldInfo(name, data, true),
                createEntry: createWorldInfoEntry,
            });
        } catch (error) {
            console.error('[campaigns] wizard failed creating the world', error);
            toastr.error(String(error?.message || error), 'No se pudo crear la campaña');
            return;
        }

        // Un libro importado trae mas de lo que cabe en el aviso de siempre, y puede
        // traer nombres que no se resolvieron: eso hay que decirlo, no esconderlo.
        if (created.imported) {
            const c = created.imported.counts;
            toastr.success(
                `${c.boards} tableros, ${c.quests} misiones, ${c.entries} entradas.`,
                'Libro importado', { timeOut: 8000 },
            );
            if (created.imported.unresolved.length > 0) {
                toastr.warning(
                    created.imported.unresolved.slice(0, 5).join('; '),
                    `${created.imported.unresolved.length} nombres sin resolver`,
                    { timeOut: 15000 },
                );
            }
        }

        // Lo que el mundo deja entrar de cada bateria: las razas, las clases, los bichos. Se
        // elegia en el taller y no se guardaba en ningun sitio, asi que ni el creador de
        // personaje ni los generadores lo podian respetar.
        // Y las filas que el mundo escribio o retoco en el taller: una raza suya, un arma
        // cambiada. Van con el mundo, no con las baterias de todos.
        const worldRows = (answers.worldRows && typeof answers.worldRows === 'object'
            && Object.keys(answers.worldRows).length > 0) ? answers.worldRows : null;
        if ((answers.picks && typeof answers.picks === 'object') || worldRows) {
            try {
                const data = await loadWorldInfo(created.worldName);
                if (data) {
                    /** @type {Record<string, string[]>} */
                    const picks = {};
                    for (const [domain, ids] of Object.entries(answers.picks ?? {})) {
                        if (Array.isArray(ids) && ids.length > 0) picks[domain] = ids.map(String);
                    }
                    data.metadata = Object.assign(data.metadata ?? {}, { picks }, worldRows ? { worldRows } : {});
                    await saveWorldInfo(created.worldName, data, true);
                }
            } catch (error) {
                console.error('[campaigns] could not store the picks', error);
            }
        }

        // R1: los héroes hechos del mundo precreado, para elegir uno al entrar.
        if (Array.isArray(answers.heroes) && answers.heroes.length > 0) {
            try {
                const data = await loadWorldInfo(created.worldName);
                if (data) {
                    data.metadata = Object.assign(data.metadata ?? {}, { heroes: answers.heroes });
                    await saveWorldInfo(created.worldName, data, true);
                }
            } catch (error) {
                console.error('[campaigns] could not store the premade heroes', error);
            }
        }

        // El filo de la campana: se eligio en el paso 5 y vive en su paquete de reglas,
        // que es donde ya viven las armas y las condiciones. Asi se cambia luego en
        // `/rules` y viaja con la campana al exportarla.
        if (answers.survival) {
            try {
                const data = await loadWorldInfo(created.worldName);
                if (data) {
                    const pack = data.metadata?.rulesetPack ?? { id: 'campaign', name: created.worldName };
                    pack.survival = answers.survival;
                    data.metadata = Object.assign(data.metadata ?? {}, { rulesetPack: pack });
                    await saveWorldInfo(created.worldName, data, true);
                }
            } catch (error) {
                console.error('[campaigns] could not store the survival rules', error);
            }
        }

        // El narrador, si lo pediste. Se crea **antes** de abrir el chat, porque el chat se
        // abre con el: hacerlo despues dejaria la primera sesion narrada por el ayudante y
        // la voz que escribiste empezando en la segunda.
        let narratorAvatar = '';
        if (answers.narrator) {
            const made = await createNarratorCharacter(answers.narrator, {
                worldName: created.worldName,
                genre: answers.genre,
                synopsis: answers.description,
            });

            if (made) {
                narratorAvatar = made.avatar;
                // Queda escrito en el mundo: asi una campana retomada mucho despues se
                // abre con la misma voz, y no con el ayudante de turno.
                try {
                    const data = await loadWorldInfo(created.worldName);
                    if (data) {
                        data.metadata = Object.assign(data.metadata ?? {}, { narratorAvatar });
                        await saveWorldInfo(created.worldName, data, true);
                    }
                } catch (error) {
                    console.error('[campaigns] narrator created but not remembered', error);
                }
                toastr.success(describeNarrator(made.card), 'Narrador creado');
            } else {
                toastr.warning(
                    'No se pudo crear el narrador; la campaña se abre con el de siempre.',
                    'Narrador',
                );
            }
        }

        await openCampaignChat({ ...created, verb: 'creada', narratorAvatar });
        // Las reglas del mundo (el modo, la supervivencia) se aplican al cambiar de chat, pero
        // en ese momento el chat nuevo aún no sabe de qué mundo es: se aplican aquí, ya abierto.
        await applyCampaignRuleset(created.worldName).catch(error => console.error('[campaigns] could not apply the campaign rules', error));
        // R1: y lo que el modo pone en la pausa (la red, los hartos).
        applyModeExtras();

        // Y ahora sí, quién eres. Después de abrir la partida: el personaje entra en un
        // mundo que ya existe, que es el orden en que se piensa.
        const hero = await createStartingHero(created.worldName);
        // T5: un héroe hecho puede llegar con su mascota; si no, se ofrece (R5).
        const pet = startingPet;
        startingPet = null;
        if (!(pet && adoptPet(pet)) && hero) toastr.info('Una mascota puede acompañarte: no ocupa plaza ni cobra. Se elige en la pausa o con /mascota.', '🐾 La mascota', { timeOut: 9000 });

        // La mecha: la primera escena de la partida es un problema, no una descripcion. Y
        // se cuenta con quien eres delante, para que no contradiga lo que escribiste.
        await beginCampaignPlot(hero || '');

        // "Crear y escribir el mundo": la partida ya esta abierta detras, asi que cerrar
        // el editor deja a quien lo abrio jugando, no en una pantalla muerta.
        if (answers.writeWorld) await openCampaignBuilder();
    } catch (error) {
        console.error('[campaigns] wizard failed', error);
        toastr.error(String(error?.message || error), 'No se pudo abrir la campaña');
    } finally {
        wizardRunning = false;
    }
}

/**
 * J4 de ROADMAP_SIN_CONEXION: un JSON de `/mundos`.
 *
 * @param {string} url
 * @returns {Promise<any>}
 */
async function readMundo(url) {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`No se pudo leer ${url} (HTTP ${response.status}).`);
    return await response.json();
}

/**
 * J4: crea el narrador de una partida del gremio con una voz de `narradores.json`.
 *
 * @param {string} voiceId
 * @param {{worldName: string, genre: string, synopsis: string, heroGender?: string}} world
 * @returns {Promise<string>} Su avatar, o vacío si no se pudo (se abre con el de siempre).
 */
async function hubNarrator(voiceId, world) {
    const voices = await readMundo('/mundos/narradores.json').then(json => json?.narrators ?? []).catch(() => []);
    const voice = voices.find((/** @type {any} */ v) => String(v?.id) === String(voiceId));
    if (!voice) return '';
    const made = await createNarratorCharacter({
        name: String(voice.name ?? ''),
        personality: String(voice.personality ?? ''),
        description: String(voice.description ?? ''),
        greeting: String(voice.greeting ?? ''),
        verbosity: String(voice.verbosity ?? '') || DEFAULT_VERBOSITY,
        image: String(voice.image ?? ''),
    }, world);
    return made?.avatar ?? '';
}

/**
 * J4: cambiar los metadatos de un mundo y guardarlo.
 *
 * @param {string} worldName
 * @param {(metadata: any) => void} change
 * @returns {Promise<void>}
 */
async function updateWorld(worldName, change) {
    const data = await loadWorldInfo(worldName);
    if (!data) throw new Error(`No se pudo cargar el mundo "${worldName}".`);
    data.metadata = data.metadata ?? {};
    change(data.metadata);
    await saveWorldInfo(worldName, data, true);
}

/** J4: el chat abierto, para volver a él. @returns {{file: string, avatar: string}} */
function openChat() {
    return { file: String(getCurrentChatId() ?? ''), avatar: String(characters[Number(this_chid)]?.avatar ?? '') };
}

/**
 * J4: abrir el chat de una partida del gremio y comprobar que es del mundo que toca.
 *
 * @param {{file: string, avatar: string}} chat
 * @param {string} worldName
 * @returns {Promise<boolean>}
 */
async function openHubChat(chat, worldName) {
    const index = characters.findIndex((/** @type {any} */ c) => c?.avatar === chat.avatar);
    if (index === -1) return false;
    try {
        await selectCharacterById(index);
        await openCharacterChat(chat.file);
    } catch (error) {
        console.warn('[gremio] no se pudo abrir el chat', chat, error);
        return false;
    }
    // H13 (tanda 22): con la máquina cargada, el chat recién abierto se queda un momento sin su
    // mundo («» y luego «El Gremio»); mirarlo en seguida daba «Volver al gremio» por fallido. Se
    // espera a que lo tenga, unos segundos como mucho.
    const until = Date.now() + 10000;
    for (;;) {
        if (String(chat_metadata?.[METADATA_KEY] || '') === worldName) return true;
        if (Date.now() > until) {
            console.warn('[gremio] el chat abierto no es del mundo que toca', { chat, worldName, found: String(chat_metadata?.[METADATA_KEY] || '') });
            return false;
        }
        await new Promise(resolve => setTimeout(resolve, 200));
    }
}

/**
 * J4: las fichas de quien viaja, sacadas del mundo de donde sale. Los invitados no tienen.
 *
 * @param {any} data El mundo de salida.
 * @param {any[]} carried
 * @returns {Array<{name: string, entry: any}>}
 */
function carriedEntries(data, carried) {
    return carried
        .filter(member => !member.guest && member.wiUid != null)
        .map(member => {
            const entry = data?.entries?.[member.wiUid];
            return { name: String(member.name), entry: entry ? carryEntry(entry, member) : entryFromMember(member) };
        });
}

/**
 * J4: que cada uno de los que llegan tenga su ficha en el mundo de llegada. Si ya la tenía
 * (vuelve a una campaña), se pone al día; si no, se copia.
 *
 * @param {string} worldName
 * @param {Array<{name: string, entry: any}>} carried
 * @returns {Promise<{uids: Record<string, number>, entries: any[]}>}
 */
async function ensureHubEntries(worldName, carried) {
    const data = await loadWorldInfo(worldName);
    if (!data) throw new Error(`No se pudo cargar el mundo "${worldName}".`);
    /** @type {Record<string, number>} */
    const uids = {};
    const entries = [];
    for (const { name, entry } of carried) {
        const found = Object.values(data.entries ?? {})
            .find((/** @type {any} */ e) => String(e?.dndData?.entityType) === 'character'
                && String(e?.comment ?? '').trim().toLowerCase() === name.trim().toLowerCase());
        const target = /** @type {any} */ (found ?? createWorldInfoEntry(worldName, data));
        if (!target) continue;
        Object.assign(target, entry);
        uids[name.trim().toLowerCase()] = Number(target.uid);
        entries.push(target);
    }
    await saveWorldInfo(worldName, data, true);
    return { uids, entries };
}

/**
 * J4.9: la entrada del tablón de una campaña, de `mundos.json`. J5.4: o, si la añadiste tú
 * desde un archivo, la de tu lista (D-J35) o la que guardaba su gremio.
 *
 * @param {string} id
 * @param {any} [hub] Lo guardado del gremio (`hub` en sus metadatos).
 * @returns {Promise<any>} La entrada, o null.
 */
async function boardWorld(id, hub = null) {
    const worlds = await readMundo('/mundos/mundos.json').then(json => json?.worlds ?? []).catch(() => []);
    return worlds.find((/** @type {any} */ w) => String(w?.id) === String(id))
        ?? importedForHub(await readImportedCampaigns(), hub).find(w => w.id === String(id))
        ?? null;
}

/** D-J35: dónde está tu lista de campañas añadidas: entre tus archivos, al lado de sus paquetes. */
const IMPORTED_LIST_URL = `${HUB_IMPORTED_DIR}${HUB_IMPORTED_LIST}`;

/**
 * D-J35: tu lista de campañas añadidas. Sin archivo (no has añadido ninguna), vacía.
 *
 * @param {boolean} [strict] Para escribir encima: si no se puede leer, falla en vez de dar la
 *   lista vacía, que al guardarse borraría las que hay.
 * @returns {Promise<any[]>}
 */
async function readImportedCampaigns(strict = false) {
    try {
        const response = await fetch(IMPORTED_LIST_URL, { cache: 'no-cache' });
        if (response.status === 404) return [];
        if (!response.ok) throw new Error(`el servidor no la da (${response.status})`);
        return readImportedList(await response.json());
    } catch (error) {
        if (strict) throw new Error(`No se pudo leer tu lista de campañas: ${String(error?.message || error)}`);
        console.error('[gremio] no se pudo leer tu lista de campañas', error);
        return [];
    }
}

/**
 * D-J35: guardar tu lista de campañas añadidas, con la subida de siempre.
 *
 * @param {any[]} rows
 * @returns {Promise<void>}
 */
async function writeImportedCampaigns(rows) {
    const response = await fetch('/api/files/upload', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({ name: HUB_IMPORTED_LIST, data: convertTextToBase64(JSON.stringify(importedListFile(rows), null, 1)) }),
    });
    if (!response.ok) throw new Error(`el servidor no ha guardado tu lista (${response.status}: ${await response.text()})`);
}

/**
 * D-J35: las campañas añadidas por ti que ve el tablón de un gremio. Las que ese gremio
 * guardaba antes de D-J35 pasan a tu lista la primera vez, para que salgan en todos.
 *
 * @param {string} [worldName] El mundo del gremio.
 * @returns {Promise<any[]>}
 */
export async function loadImportedCampaigns(worldName = '') {
    const rows = await readImportedCampaigns();
    const data = worldName ? await loadWorldInfo(worldName).catch(() => null) : null;
    if (!(readHub(data?.metadata?.[HUB_KEY]).imported ?? []).length) return rows;
    try {
        const merged = importedForHub(await readImportedCampaigns(true), data.metadata[HUB_KEY]);
        await writeImportedCampaigns(merged);
        await updateWorld(worldName, meta => { meta[HUB_KEY] = withoutHubImported(meta[HUB_KEY]); });
        return merged;
    } catch (error) {
        console.error('[gremio] no se pudieron pasar las campañas del gremio a tu lista', error);
        return importedForHub(rows, data.metadata[HUB_KEY]);
    }
}

/**
 * D-J35: quitar del tablón una campaña que añadiste. Sale de tu lista (de todos tus gremios) y
 * se borra su archivo. Las partidas empezadas con ella no se tocan: su mundo ya la lleva dentro,
 * y su tarjeta se queda en el tablón del gremio donde se empezó, para volver a ella.
 *
 * @param {string} id
 * @returns {Promise<{ok: true, name: string}|{ok: false, headline: string}>}
 */
export async function removeHubCampaign(id) {
    try {
        const homeWorld = String(chat_metadata?.[METADATA_KEY] || '');
        const home = homeWorld ? await loadWorldInfo(homeWorld).catch(() => null) : null;
        const list = importedForHub(await readImportedCampaigns(true), home?.metadata?.[HUB_KEY]);
        const row = list.find(r => r.id === String(id));
        if (!row) return { ok: false, headline: 'Esa campaña ya no está en el tablón.' };
        await writeImportedCampaigns(withoutImportedRow(list, row.id));
        const was = readHub(home?.metadata?.[HUB_KEY]);
        // Empezada aquí, su tarjeta se queda en este tablón (`hubCampaignCards`): con su nombre.
        const keepName = Boolean(was.campaigns[row.id]) && !was.campaigns[row.id].name;
        if ((was.imported ?? []).length > 0 || keepName) {
            await updateWorld(homeWorld, meta => {
                meta[HUB_KEY] = withoutHubImported(meta[HUB_KEY]);
                if (keepName) meta[HUB_KEY] = withHubCampaign(meta[HUB_KEY], row.id, { name: row.name });
            });
        }
        // Su archivo: sin fila que lo nombre ya no lo abre nadie. Si ya no estaba, da igual.
        await fetch('/api/files/delete', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ path: row.pack }),
        }).catch(error => console.warn('[gremio] no se pudo borrar el archivo de la campaña', error));
        return { ok: true, name: row.name };
    } catch (error) {
        console.error('[gremio] no se pudo quitar la campaña', error);
        return { ok: false, headline: `No se pudo quitar la campaña: ${String(error?.message || error)}.` };
    }
}

/**
 * J5.4: añadir una campaña al tablón desde un archivo JSON: el paquete del juego o lo que te
 * da tu Gem.
 *
 * Se comprueba entera antes de guardar nada. El paquete va a tus archivos con la subida de
 * siempre (`/api/files/upload`, en `data/<tú>/user/files/`): pesa como Strahd, cien mil
 * letras, y el mundo del gremio se reescribe entero cada vez que algo cambia en él. Su fila,
 * pequeña, va a tu lista (D-J35), que también está entre tus archivos: así sale en el tablón de
 * todos tus gremios. Añadir otra vez la misma campaña la pone al día.
 *
 * @param {string} content El texto del archivo, o el pegado (D-J35).
 * J5.6: con el informe de la campaña comprobada (`check`), haya entrado o no.
 *
 * @returns {Promise<{ok: true, card: any, name: string, replaced: boolean, notes: string[], check?: any}
 *   |{ok: false, headline: string, problems: Array<{path: string, message: string}>, more: number, notes?: string[], check?: any}>}
 */
export async function importHubCampaign(content) {
    try {
        const homeWorld = String(chat_metadata?.[METADATA_KEY] || '');
        const home = homeWorld ? await loadWorldInfo(homeWorld) : null;
        if (!isHubWorld(home?.metadata)) {
            return { ok: false, headline: 'Las campañas se añaden desde el tablón del gremio.', problems: [], more: 0 };
        }
        // J5.3: lo que falta lo pone el motor con el compendio del juego (los bichos del bestiario
        // y las frases del narrador); uno recién abierto, para que la misma campaña dé siempre lo mismo.
        const compendium = await freshCompendium().catch(() => null);
        // J12.5: un tablero que trae su dibujo (`image`) y no su mapa se lee del dibujo, como en
        // el editor de tableros.
        const loadPixels = async (/** @type {string} */ src) => (await (await import('./game-engine/ui/map-image-editor.js')).loadPicture(src)).pixels;
        const read = await readCampaignFile(content, { compendium, loadPixels });
        // J5.6: la campaña, comprobada, haya entrado o no: el tablón enseña el informe.
        if (!read.ok) return { ok: false, headline: read.headline, problems: read.problems, more: read.more, notes: read.notes, check: read.check };

        const id = importedCampaignId(read.pack.world?.name);
        // Antes de guardar nada: si tu lista no se puede leer, guardar encima la borraría.
        const list = importedForHub(await readImportedCampaigns(true), home.metadata[HUB_KEY]);
        const response = await fetch('/api/files/upload', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ name: importedPackFileName(id), data: convertTextToBase64(JSON.stringify(read.pack)) }),
        });
        if (!response.ok) throw new Error(`el servidor no la ha guardado (${response.status}: ${await response.text()})`);
        const saved = await response.json();
        const row = importedCampaignRow(read.pack, { id, packUrl: `/${String(saved?.path ?? '').replace(/^\/+/, '')}` });

        const replaced = list.some(r => r.id === id);
        const rows = withImportedRow(list, row);
        await writeImportedCampaigns(rows);
        // Las que guardaba el gremio ya van en tu lista: fuera de él, para que no haya dos.
        if ((readHub(home.metadata[HUB_KEY]).imported ?? []).length > 0) {
            await updateWorld(homeWorld, meta => { meta[HUB_KEY] = withoutHubImported(meta[HUB_KEY]); });
        }
        const level = Number(partySnapshot().find(m => !m.guest)?.level) || 1;
        const card = hubCampaignCards({ worlds: [], hub: withoutHubImported(home.metadata[HUB_KEY]), imported: rows, level }).find(c => c.id === id);
        if (!card) throw new Error('la campaña se ha guardado, pero el tablón no la lee');
        return { ok: true, card, name: row.name, replaced, notes: read.notes, check: read.check };
    } catch (error) {
        console.error('[gremio] no se pudo añadir la campaña', error);
        return { ok: false, headline: `No se pudo guardar la campaña: ${String(error?.message || error)}.`, problems: [], more: 0 };
    }
}

/**
 * J4.9: cómo se llama el pueblo del gremio (su primera localización). Los gremios de antes
 * de Puerto Alba se llaman como se llamaban.
 *
 * @param {any} data El mundo del gremio.
 * @returns {string}
 */
function hubTownName(data) {
    return String((data?.metadata?.locationMaps ?? [])[0]?.name ?? '').trim() || 'el gremio';
}

/**
 * J4: jugar sin conexión, una partida nueva. Se crea el gremio, se abre su chat, se hace el
 * personaje y empieza el hilo: la prueba de la bodega.
 *
 * @returns {Promise<void>}
 */
export async function startHubGame() {
    if (wizardRunning) return;
    wizardRunning = true;

    try {
        const pack = await readMundo(HUB_PACK);
        const created = await createCampaign({
            answers: {
                templateId: 'imported', importedPack: pack, party: [], board: null,
                worldName: uniqueWorldName(HUB_WORLD_NAME, Array.isArray(world_names) ? world_names : []),
                genre: String(pack.world?.genre ?? ''), description: String(pack.world?.synopsis ?? ''),
            },
            createWorld: (name) => createNewWorldInfo(name, { interactive: false }),
            loadWorld: loadWorldInfo,
            saveWorld: (name, data) => saveWorldInfo(name, data, true),
            createEntry: createWorldInfoEntry,
        });

        const narratorAvatar = await hubNarrator(HUB_NARRATOR, {
            worldName: created.worldName, genre: String(pack.world?.genre ?? ''), synopsis: String(pack.world?.synopsis ?? ''),
        });
        await updateWorld(created.worldName, meta => {
            meta[HUB_KEY] = readHub(null);
            if (narratorAvatar) meta.narratorAvatar = narratorAvatar;
        });

        const opened = await openCampaignChat({ ...created, verb: 'creada', narratorAvatar });
        if (!opened) return;
        await applyCampaignRuleset(created.worldName).catch(error => console.error('[gremio] reglas', error));
        // Dónde vive el gremio: para volver a él desde una campaña.
        await updateWorld(created.worldName, meta => { meta[HUB_KEY] = withHubChat(meta[HUB_KEY], openChat()); });

        const hero = await createStartingHero(created.worldName);
        if (hero) giveStartingPurse(HUB_START_GOLD);
        await beginCampaignPlot(hero || '');
    } catch (error) {
        console.error('[gremio] no se pudo crear la partida', error);
        toastr.error(String(error?.message || error), 'No se pudo crear la partida');
    } finally {
        wizardRunning = false;
        // J4.2: el almacén de la partida nace con el gremio (al abrir su chat aún no sabía de qué mundo era).
        void syncGameState();
    }
}

/**
 * J18.1: al entrar al gremio desde la portada, con quién. Con alguien tuyo en el gremio, sus
 * tarjetas y «Nuevo personaje»; sin nadie (se cerró la creación con «Ahora no»), la creación.
 *
 * @returns {Promise<void>}
 */
async function enterHub() {
    const worldName = String(chat_metadata?.[METADATA_KEY] || '');
    const data = worldName ? await loadWorldInfo(worldName).catch(() => null) : null;
    if (!isHubWorld(data?.metadata)) return;
    const party = partySnapshot();
    const heroes = hubHeroCards({ party, resting: data.metadata[HUB_HEROES_KEY] });
    if (heroes.length === 0) {
        if (party.length > 0) return;
        const hero = await createStartingHero(worldName);
        if (!hero) return;
        giveStartingPurse(HUB_START_GOLD);
        await beginCampaignPlot(hero);
        return;
    }
    // A mitad de una pelea se entra con quien peleaba: cambiarle rompería la pelea.
    if (getCombatEncounter()?.active) return;
    const { openHeroChooser } = await import('./game-engine/ui/hub-panel.js');
    const choice = await openHeroChooser({ Popup, POPUP_TYPE, heroes });
    if (choice) await changeHubHero(choice);
}

/**
 * J1.6: guardar en el gremio al que se queda, y sacar de la lista al que sale de él.
 *
 * Su ficha del Lorebook se pone al día con sus números de ahora: si subió de nivel en una
 * campaña, que la ficha del gremio no vaya por detrás.
 *
 * @param {string} worldName
 * @param {{add?: any, remove?: string, day?: number}} change `day` (D-J12): el del gremio, para
 *   saber cuánto ha descansado el que se queda cuando vuelva.
 * @returns {Promise<void>}
 */
async function keepInHub(worldName, { add = null, remove = '', day = NaN }) {
    const data = await loadWorldInfo(worldName);
    if (!data) throw new Error(`No se pudo cargar el mundo "${worldName}".`);
    data.metadata = data.metadata ?? {};
    data.metadata[HUB_HEROES_KEY] = withResting(data.metadata[HUB_HEROES_KEY], { add, remove, day });
    const entry = add?.wiUid != null ? data.entries?.[add.wiUid] : null;
    if (entry) Object.assign(entry, carryEntry(entry, add));
    await saveWorldInfo(worldName, data, true);
}

/**
 * J1.6: cambiar quién de los tuyos va con el grupo del gremio, o hacer uno más. El que va
 * ahora se queda en el gremio con lo suyo: su nivel, su experiencia, su equipo y su oro.
 *
 * @param {{hero: string}|{create: true}} choice
 * @returns {Promise<boolean>} Si cambió.
 */
export async function changeHubHero(choice) {
    if (wizardRunning) return false;
    wizardRunning = true;

    try {
        const worldName = String(chat_metadata?.[METADATA_KEY] || '');
        const data = worldName ? await loadWorldInfo(worldName) : null;
        if (!isHubWorld(data?.metadata)) {
            toastr.info('Tus personajes esperan en el gremio.', 'Tus personajes');
            return false;
        }
        if (getCombatEncounter()?.active) {
            toastr.warning('No mientras peleáis.');
            return false;
        }
        const partyNow = partySnapshot();
        const before = partyNow.length >= 4 ? activeHero(partyNow) : null;
        // D-J12: el día del gremio, con lo vivido en sus campañas: quien descansa en él se cura con él.
        const today = hubDay({ hub: data.metadata[HUB_KEY], day: normalizeCalendar(chat_metadata?.calendar).day });

        if ('create' in choice) {
            const hero = await createStartingHero(worldName, { another: true });
            if (!hero) return false;
            // D-J11: el primero llega con cien de oro, para la posada y un mercenario; los
            // siguientes, con lo justo para la posada.
            giveStartingPurse(HUB_NEXT_HERO_GOLD);
            if (before) await keepInHub(worldName, { add: before, day: today });
            await beginCampaignPlot(hero);
            // E8.3: con maestros en el gremio, el nuevo llega con ventaja y aprende de ellos.
            const { welcomeNewHero } = await import('./party/long-life.js');
            await welcomeNewHero().catch(error => console.error('[gremio] los maestros', error));
            return true;
        }

        const resting = readRestingHeroes(data.metadata[HUB_HEROES_KEY]).find(h => String(h.id) === String(choice.hero));
        if (!resting) return false;
        const { hero: incoming, line: rested } = wakeFromRest(resting, { day: today });
        const { outgoing, line } = seatPartyHero(incoming);
        await keepInHub(worldName, { add: outgoing, remove: String(incoming.id), day: today });
        toastr.success([line, rested].filter(Boolean).join(' '), 'Tus personajes');
        return true;
    } catch (error) {
        console.error('[gremio] no se pudo cambiar de personaje', error);
        toastr.error(String(error?.message || error), 'No se pudo cambiar de personaje');
        return false;
    } finally {
        wizardRunning = false;
    }
}

/**
 * J3.6: las monturas del establo del gremio, en el chat de la campaña: dentro de ella se va
 * montado. Volver a la campaña no las suma otra vez: son las mismas.
 *
 * @param {any} guild El del gremio, leído antes de salir de su chat.
 * @param {number} riders
 * @returns {Promise<void>}
 */
async function rideFromStable(guild, riders) {
    const ride = stableMounts(guild, riders);
    if (!chat_metadata || Object.keys(ride).length === 0) return;
    const now = readMounts(chat_metadata.mounts);
    for (const [id, count] of Object.entries(ride)) now[id] = Math.max(now[id] ?? 0, count);
    chat_metadata.mounts = now;
    await saveMetadata();
}

/**
 * J4: empezar una campaña del tablón, o seguirla si ya se empezó. El grupo va entero.
 *
 * @param {string} id La campaña, de `mundos.json`.
 * @returns {Promise<void>}
 */
export async function playHubCampaign(id) {
    if (wizardRunning) return;
    wizardRunning = true;
    // J4.2: el gremio de la partida lo pone al día el viaje, en su orden: al salir y al llegar.
    holdGameSync(true);
    beginChatSwitch();

    try {
        const homeWorld = String(chat_metadata?.[METADATA_KEY] || '');
        const home = homeWorld ? await loadWorldInfo(homeWorld) : null;
        if (!isHubWorld(home?.metadata)) {
            toastr.info('Las campañas se empiezan desde el gremio.', 'Campañas');
            return;
        }
        const carried = partySnapshot();
        if (carried.length === 0) {
            toastr.warning('Sin personaje no se sale del gremio.', 'Campañas');
            return;
        }
        // J3.6: el establo del gremio: se sale montado y se llega antes. Se mira ahora, con el
        // chat del gremio abierto: en el de la campaña ya no está.
        const guildNow = chat_metadata?.guild ?? null;
        const road = (/** @type {any} */ row) => journeyWithStable(row, guildNow, carried.length);
        const entries = carriedEntries(home, carried);
        // J4.2: lo que ha cambiado del gremio aquí, al almacén de la partida antes de salir.
        await syncGameState({ force: true });
        await saveMetadata();
        // El gremio sabe siempre dónde está su chat: es por donde se vuelve.
        await updateWorld(homeWorld, meta => { meta[HUB_KEY] = withHubChat(meta[HUB_KEY], openChat()); });

        // Ya empezada: se vuelve a su chat, donde se dejó.
        const record = readHub(home.metadata[HUB_KEY]).campaigns[id];
        if (record?.chat) {
            if (await openHubChat(record.chat, record.worldName)) {
                // J4.2: al llegar, el gremio de la partida: el mismo que se ha dejado en casa.
                await syncGameState({ force: true });
                const { uids } = await ensureHubEntries(record.worldName, entries);
                adoptCarriedParty(carried, { worldName: record.worldName, uids });
                const board = await boardWorld(id, home.metadata[HUB_KEY]);
                // D-J19: su nombre del tablón, también en las empezadas antes de apuntarlo.
                if (board?.name) {
                    chat_metadata[HUB_BOARD_NAME_KEY] = String(board.name);
                    await saveMetadata();
                }
                await rideFromStable(guildNow, carried.length);
                await postJourney(journeyLine({ world: road(board), home: hubTownName(home) }));
                // J7.2: quien es del gremio y salió de aquí, vuelve a su tierra.
                sayHomecomings(id);
                toastr.success('Seguís donde lo dejasteis, con lo que traéis del gremio.', 'De vuelta a la campaña');
                return;
            }
            toastr.warning('No encuentro la partida de esa campaña: se empieza de nuevo.', 'Campañas');
        }

        const world = await boardWorld(id, home.metadata[HUB_KEY]);
        // J10.7: una de semilla no trae paquete: se hace con su semilla.
        const { isSeedWorld, campaignPackWithStory } = await import('./party/seed-campaign.js');
        if (!world?.pack && !isSeedWorld(world)) throw new Error('Esa campaña no está en el tablón.');
        const written = !world.pack ? null : await readMundo(String(world.pack)).catch(error => {
            // J5.4: el archivo de una campaña añadida vive entre los tuyos, y se puede borrar.
            if (world.imported) throw new Error('No encuentro el archivo de esa campaña. Vuelve a añadirla desde el tablón, con «Añadir una campaña»');
            throw error;
        });
        // J10.7: y sin hilo escrito, el juego le pone una historia en tres actos.
        const pack = await campaignPackWithStory(world, written);
        const found = validatePack(pack);
        if (!found.ok) throw new Error(`La campaña está rota: ${found.errors?.[0]?.message ?? 'no se puede leer'}.`);

        const hero = carried.find(m => !m.guest) ?? carried[0];
        const worldName = hubCampaignWorldName(String(world.name ?? id), String(hero?.name ?? ''), Array.isArray(world_names) ? world_names : []);
        const created = await createCampaign({
            answers: answersForWorld({ world, pack, worldName }),
            createWorld: (name) => createNewWorldInfo(name, { interactive: false }),
            loadWorld: loadWorldInfo,
            saveWorld: (name, data) => saveWorldInfo(name, data, true),
            createEntry: createWorldInfoEntry,
        });
        // D-J17: la sinopsis que lee el narrador («Eres {un mercenario|una mercenaria}»), con quien va.
        const narratorAvatar = await hubNarrator(String(world.narrator ?? ''), {
            worldName: created.worldName, genre: String(world.genre ?? ''), synopsis: String(world.synopsis ?? ''),
            heroGender: String(hero?.gender ?? ''),
        });
        await updateWorld(created.worldName, meta => {
            meta[HUB_HOME_KEY] = homeWorld;
            meta[HUB_CAMPAIGN_KEY] = id;
            // J5.4: una añadida dice aquí para qué nivel es; las del juego, en `mundos.json`.
            if (world.imported && Array.isArray(world.levels)) meta[HUB_LEVELS_KEY] = world.levels;
            if (narratorAvatar) meta.narratorAvatar = narratorAvatar;
            // Cuánto duele perder, como la escribió el mundo.
            if (world.survival) {
                const rules = meta.rulesetPack ?? { id: 'campaign', name: created.worldName };
                rules.survival = world.survival;
                meta.rulesetPack = rules;
            }
        });
        const { uids, entries: partyEntries } = await ensureHubEntries(created.worldName, entries);

        const opened = await openCampaignChat({
            worldName: created.worldName,
            party: partyEntries.map(e => String(e.comment)),
            partyEntries,
            locationName: created.locationName,
            boardName: created.boardName,
            verb: 'empezada',
            narratorAvatar,
        });
        if (!opened) return;
        // J4.2: una campaña nueva no trae gremio propio: tiene el de la partida.
        await syncGameState({ force: true });
        // D-J19: cómo se llama en el tablón. Es el nombre con el que entra en el salón de la fama.
        chat_metadata[HUB_BOARD_NAME_KEY] = String(world.name || id);
        await saveMetadata();
        await applyCampaignRuleset(created.worldName).catch(error => console.error('[gremio] reglas', error));
        adoptCarriedParty(carried, { worldName: created.worldName, uids, atStart: true });
        await updateWorld(homeWorld, meta => {
            // D-J35: con su nombre del tablón, por si la quitas de él: su tarjeta se queda aquí.
            meta[HUB_KEY] = withHubCampaign(meta[HUB_KEY], id, { worldName: created.worldName, chat: openChat(), name: String(world.name || id) });
        });
        // J4.9: el camino hasta allí, antes de la primera escena.
        await rideFromStable(guildNow, carried.length);
        await postJourney(journeyLine({ world: road(world), home: hubTownName(home) }));
        sayHomecomings(id);
        await beginCampaignPlot('');
    } catch (error) {
        console.error('[gremio] no se pudo abrir la campaña', error);
        toastr.error(String(error?.message || error), 'No se pudo abrir la campaña');
    } finally {
        wizardRunning = false;
        holdGameSync(false);
        endChatSwitch();
        // J4.2: y lo que haya cambiado al llegar, al almacén.
        void syncGameState();
    }
}

/**
 * J4: volver al gremio desde una campaña, con todo lo ganado. La campaña queda donde se deja.
 *
 * @returns {Promise<void>}
 */
export async function returnToHub() {
    if (wizardRunning) return;
    wizardRunning = true;
    // J4.2: el gremio de la partida lo pone al día el viaje, en su orden: al salir y al llegar.
    holdGameSync(true);
    beginChatSwitch();

    try {
        const worldName = String(chat_metadata?.[METADATA_KEY] || '');
        const data = worldName ? await loadWorldInfo(worldName) : null;
        const homeWorld = hubHomeOf(data?.metadata);
        if (!homeWorld) {
            toastr.info('Esta campaña no sale de ningún gremio.', 'El gremio');
            return;
        }
        const id = String(data?.metadata?.[HUB_CAMPAIGN_KEY] ?? '');
        // J7.2: con la campaña terminada, cada compañero de esta tierra decide si se viene al gremio.
        const stays = plotEndingTitle() ? await settleCampaignCompanions({ campaign: id }) : null;
        // E8.6: los mercenarios que vuelven vivos suman una salida (a la tercera, veteranos).
        const { countMercenaryTrips, promoteVeterans } = await import('./party/long-life.js');
        countMercenaryTrips(String(data?.metadata?.[HUB_BOARD_NAME_KEY] || chat_metadata?.[HUB_BOARD_NAME_KEY] || worldName));
        const carried = partySnapshot();
        const entries = carriedEntries(data, carried);
        const home = await loadWorldInfo(homeWorld);
        const hub = readHub(home?.metadata?.[HUB_KEY]);
        const board = await boardWorld(id, hub);
        // D-J19: el salón la apunta con su nombre del tablón; una empezada antes no lo tenía apuntado.
        if (board?.name) chat_metadata[HUB_BOARD_NAME_KEY] = String(board.name);
        const ending = plotEndingTitle();
        // J3.9: una campaña que acabó antes de que existiera el salón entra ahora; si ya está, no se repite.
        const record = ending ? recordFinishedCampaign() : null;
        // D-J12: el día al que se llegó aquí. Lo vivido en la campaña también pasa en el gremio.
        const day = normalizeCalendar(chat_metadata?.calendar).day;
        // H16: y pasa de verdad en el reloj del gremio, al llegar (con el viaje, más abajo).
        const away = homecomingDays({ hub: home?.metadata?.[HUB_KEY], id, day });
        const here = openChat();
        // J4.2: lo que ha cambiado del gremio en esta campaña, al almacén de la partida antes de salir.
        await syncGameState({ force: true });
        await saveMetadata();

        if (!hub.chat) throw new Error('No encuentro la partida del gremio.');
        // J4.5: la vuelta tras el final se cuenta una vez; volver otra vez de pasear por ella, no.
        const firstHomecoming = Boolean(ending) && !hub.campaigns[id]?.finished;
        // J9.3 y J11.5: por qué capítulo ibais y el libro de la campaña, para leerlo desde el tablón.
        const chronicle = campaignChronicle();
        // J11.4: cómo os llaman desde este final, para decirlo en la vuelta.
        const endingLegacyNow = ending ? endingLegacy(chat_metadata?.plot, String(chat_metadata?.plotEnding || ending))?.legacy ?? null : null;
        const legacyLine = endingLegacyNow ? homecomingLegacyLine({
            legacy: endingLegacyNow,
            home: hubTownName(home),
            hero: carried.find(m => !m.guest) ?? carried[0] ?? null,
        }) : '';
        await updateWorld(homeWorld, meta => {
            const was = readHub(meta[HUB_KEY]).campaigns[id];
            meta[HUB_KEY] = withHubCampaign(meta[HUB_KEY], id, {
                worldName, chat: here,
                finished: Boolean(ending) || Boolean(was?.finished),
                ending: ending || was?.ending || '',
                day: Math.max(day, was?.day ?? 0),
                // H16: lo vivido allí que ya pasa en el reloj del gremio (`hubDay` no lo suma otra vez).
                synced: away.synced,
                // D-J35: su nombre del tablón, también en las empezadas antes de apuntarlo.
                ...(board?.name ? { name: String(board.name) } : {}),
                chapter: chronicle.chapter,
            });
            if (chronicle.book && !chronicle.book.empty) meta[HUB_CHRONICLES_KEY] = withChronicle(meta[HUB_CHRONICLES_KEY], id, chronicle.book);
            // J11.4: lo que el gremio recuerda de este final (su legado, si el paquete lo escribe).
            // Si ya estaba apuntada, `rememberCampaign` la deja como la primera vez.
            if (ending) {
                const legacy = endingLegacy(chat_metadata?.plot, String(chat_metadata?.plotEnding || ending));
                meta[GUILD_MEMORY_KEY] = rememberCampaign(meta[GUILD_MEMORY_KEY], {
                    id,
                    name: String(board?.name || id),
                    ending: legacy?.ending ?? '',
                    endingTitle: legacy?.endingTitle || ending,
                    legacy: legacy?.legacy ?? null,
                    day,
                });
            }
        });

        if (!await openHubChat(hub.chat, homeWorld)) throw new Error('No se pudo abrir la partida del gremio.');
        // J4.2: en casa, el gremio con lo ganado fuera (el renombre, el almacén, el banquillo).
        await syncGameState({ force: true });
        const { uids } = await ensureHubEntries(homeWorld, entries);
        adoptCarriedParty(carried, { worldName: homeWorld, uids });
        // J7.2: quien se vino y no cabe en el grupo espera en casa; y se dice quién es ya del gremio.
        welcomeGuildCompanions(stays);
        const road = journeyWithStable(board, chat_metadata?.guild ?? null, carried.length);
        // H16: en el gremio pasan los días de fuera: lo vivido allí y el viaje de ida y vuelta.
        const back = journeyDays(road);
        passGuildDays(away.lived + 2 * back, { back });
        // E5.2: lo de la forja y la cocina se acaba; los que fueron suman una salida (y si
        // encadenan, vuelven cansados), y quien esperaba en casa descansa.
        const { guildHomecoming } = await import('./party/guild-pay.js');
        guildHomecoming({ days: away.lived + 2 * back });
        await postJourney(journeyLine({ world: road, home: hubTownName(home), back: true }));
        if (firstHomecoming) {
            await postHomecoming([homecomingScene({
                campaign: String(board?.name || ''),
                ending,
                home: hubTownName(home),
                fallen: record?.fallen ?? [],
            }), legacyLine].filter(Boolean).join(' '));
            // J11.4: y quien vendrá a buscaros por ello, días después.
            if (endingLegacyNow) scheduleGuildVisitor(endingLegacyNow, id);
        }
        toastr.success(ending
            ? `Volvéis al gremio. La campaña acabó: ${ending}.`
            : 'Volvéis al gremio con todo lo ganado. La campaña queda donde la dejáis.', 'El gremio');
        // E8.6: ya en casa, quien se ha ganado ser veterano lo cuenta (sin esperar: la vuelta acaba).
        setTimeout(() => { void promoteVeterans().catch(error => console.error('[gremio] veteranos', error)); }, 0);
    } catch (error) {
        console.error('[gremio] no se pudo volver', error);
        toastr.error(String(error?.message || error), 'No se pudo volver al gremio');
    } finally {
        wizardRunning = false;
        holdGameSync(false);
        endChatSwitch();
        // J4.2: y lo que haya cambiado al llegar (quien se quedó en casa), al almacén.
        void syncGameState();
    }
}

/**
 * J4: el bloque de la portada para jugar sin conexión: seguir en cada gremio, o una partida
 * nueva.
 *
 * @param {Array<{displayName: string, chats: any[]}>} hubs
 * @returns {string}
 */
function buildOfflineBlock(hubs) {
    const buttons = hubs.slice(0, 3).map(hub => {
        const last = hub.chats[0];
        const line = hubPartyLine(last?.chat_metadata?.party ?? []) || hub.displayName;
        return `<button class="campaign-continue menu_button hub-continue" data-line="${escapeHtml(line)}" data-avatar="${escapeHtml(last?.avatar || '')}" data-chat="${escapeHtml(last?.file_name || '')}">`
            + `<i class="fa-solid fa-play"></i><span>Seguir: ${escapeHtml(line)}</span></button>`;
    }).join('');
    return `
        <div class="hub-offline">
            <div class="hub-offline-text">
                <div class="hub-offline-title"><i class="fa-solid fa-shield-halved"></i>Jugar en el Gremio</div>
                <p class="hub-offline-sub">Tu personaje, un gremio y campañas escritas. Sin IA: lo cuenta el juego.</p>
            </div>
            <div class="hub-offline-actions">
                ${buttons}
                <button id="hub-new-game" class="menu_button hub-new"><i class="fa-solid fa-plus"></i> Nueva partida</button>
            </div>
        </div>`;
}

/**
 * Starts a campaign in a world that exists but has never been played: no chat points at it,
 * so it was visible in World Info and nowhere in the campaign list.
 *
 * The party comes from the same picker the "Start new chat" flow uses. Its Skip button
 * means "no party", as it always has, rather than "abort".
 *
 * @param {string} worldName
 */
async function startUnstartedWorld(worldName) {
    if (wizardRunning) return;
    wizardRunning = true;

    try {
        const data = await loadWorldInfo(worldName);
        if (!data) {
            toastr.error(`No se pudo cargar el mundo "${worldName}".`, 'No se pudo iniciar la campaña');
            return;
        }

        const { locationName, boardName } = getStartingPoint(data.metadata);
        const { names, entries } = await showPartyPicker(worldName);

        await openCampaignChat({
            worldName, party: names, partyEntries: entries, locationName, boardName, verb: 'iniciada',
        });
        // Como al crear: las reglas del mundo, con el chat ya abierto.
        await applyCampaignRuleset(worldName).catch(error => console.error('[campaigns] could not apply the campaign rules', error));

        // Un mundo que nadie ha jugado puede no tener a nadie dentro —los que genera la IA
        // no traen grupo— y entonces el selector no tenia nada que enseñar y no aparecia:
        // entrabas sin personaje. Empezar una partida es empezar con alguien.
        await createStartingHero(worldName);
    } catch (error) {
        console.error('[campaigns] could not start the world', error);
        toastr.error(String(error?.message || error), 'No se pudo iniciar la campaña');
    } finally {
        wizardRunning = false;
    }
}

/**
 * G4: Asistente «Mundo abierto nuevo» — genera una campaña sandbox completa (0 tokens)
 * y la importa por la misma puerta única que los paquetes de campaña.
 */
export async function startOpenWorldCreator() {
    if (wizardRunning) return;
    wizardRunning = true;
    try {
        const [{ openOpenWorldCreator }, { generateOpenWorld }] = await Promise.all([
            import('./game-engine/ui/open-world-creator.js'),
            import('./game-engine/world-builder/open-world-generator.js'),
        ]);
        const choice = await openOpenWorldCreator({
            Popup,
            POPUP_TYPE,
            existingWorldNames: Array.isArray(world_names) ? world_names : [],
        });
        if (!choice) return;

        const compendium = await freshCompendium().catch(() => null);
        const { pack, summary } = generateOpenWorld({
            name: choice.name,
            archetype: choice.archetype,
            size: choice.size,
            seed: choice.seed,
            hero: choice.heroBackground ? { name: 'Viajero', background: choice.heroBackground } : null,
            compendium,
        });

        const created = await createCampaign({
            answers: {
                templateId: 'imported',
                worldName: pack.world.name,
                genre: pack.world.genre,
                description: pack.world.synopsis,
                seed: summary.seed,
                party: [],
                importedPack: pack,
            },
            createWorld: (name) => createNewWorldInfo(name, { interactive: false }),
            loadWorld: loadWorldInfo,
            saveWorld: (name, data) => saveWorldInfo(name, data, true),
            createEntry: createWorldInfoEntry,
        });

        const narratorAvatar = await hubNarrator(HUB_NARRATOR, {
            worldName: created.worldName,
            genre: String(pack.world?.genre ?? ''),
            synopsis: String(pack.world?.synopsis ?? ''),
        });
        await updateWorld(created.worldName, meta => {
            meta.offlineOnly = true;
            if (narratorAvatar) meta.narratorAvatar = narratorAvatar;
        });

        toastr.success(
            `${summary.locations} sitios · ${summary.regions} regiones · Cazador: ${summary.hunter}`,
            `Mundo abierto «${summary.name}» creado`,
            { timeOut: 7000 },
        );
        const opened = await openCampaignChat({ ...created, verb: 'creado', narratorAvatar });
        if (!opened) return;
        await applyCampaignRuleset(created.worldName).catch(error => console.error('[mundo-abierto] reglas', error));
        const hero = await createStartingHero(created.worldName);
        if (hero) giveStartingPurse(HUB_START_GOLD);
        await beginCampaignPlot(hero || '');
    } catch (error) {
        console.error('[campaigns] open world creator failed', error);
        toastr.error(String(error?.message || error), 'No se pudo crear el mundo abierto');
    } finally {
        wizardRunning = false;
    }
}

/**
 * Initializes campaign delegated event handlers.
 */
export function initCampaigns() {
    $(document).on('click', '#cw-new-campaign', async function (e) {
        e.stopPropagation();
        await startCampaignWizard();
    });

    $(document).on('click', '#cw-new-open-world', async function (e) {
        e.stopPropagation();
        await startOpenWorldCreator();
    });

    // J4: jugar sin conexión, una partida nueva.
    $(document).on('click', '#hub-new-game', async function (e) {
        e.stopPropagation();
        await startHubGame();
    });

    // Continue most recent chat for a world (welcome panel)
    $(document).on('click', '.campaign-continue', async function (e) {
        e.stopPropagation();
        const chatFile = $(this).data('chat');
        const avatar = $(this).data('avatar');
        if (!chatFile) return;

        // Find the character index by avatar
        if (avatar) {
            const charIdx = characters.findIndex(c => c.avatar === avatar);
            if (charIdx >= 0) {
                await selectCharacterById(charIdx);
            }
        }
        const fileName = String(chatFile).replace('.jsonl', '');
        await openCharacterChat(fileName);
        // J4: un gremio sin nadie (se cerró la creación con «Ahora no») pide el personaje
        // al volver; si no, se quedaba en una partida sin nadie con quien jugarla.
        // J18.1: y con alguien guardado, se elige con quién se entra.
        if ($(this).hasClass('hub-continue')) await enterHub();
    });

    // Borrar va antes que abrir: la papelera vive dentro de una tarjeta que, pulsada,
    // arranca la partida. Sin esto, borrar abriria lo que ibas a borrar.
    $(document).on('click', '.campaign-delete', async function (e) {
        e.stopPropagation();
        e.preventDefault();
        const worldName = String($(this).data('world') || '');
        if (worldName) await deleteCampaign(worldName);
    });

    // A world that was never played: the whole card starts it. It has no sessions to list.
    $(document).on('click', '.campaign-card-unstarted', async function (e) {
        if ($(e.target).closest('.campaign-delete').length) return;
        e.stopPropagation();
        const worldName = $(this).data('world');
        if (worldName) await startUnstartedWorld(String(worldName));
    });

    // View all sessions / card click → open sessions popup
    $(document).on('click', '.campaign-view-all, .campaign-card', async function (e) {
        if ($(this).hasClass('campaign-card-unstarted')) return;
        if ($(e.target).closest('.campaign-continue').length) return;
        if ($(e.target).closest('.campaign-delete').length) return;
        if ($(e.target).closest('.campaign-view-all').length && !$(this).hasClass('campaign-view-all')) return;
        e.stopPropagation();
        const worldName = $(this).data('world') || $(this).closest('.campaign-card').data('world');
        if (worldName) {
            await showSessionsPopup(String(worldName));
        }
    });
}

/**
 * Guarda la cara elegida donde el juego pueda pintarla.
 *
 * El campo era una ruta escrita a mano, que es pedirle a alguien que sepa donde vive el
 * servidor. Ahora se elige del disco y se sube: lo que se guarda en la ficha es la ruta
 * que devuelve el servidor, no el archivo, asi que el Lorebook no engorda.
 *
 * @param {File} file
 * @param {string} worldName
 * @returns {Promise<string>}
 */
async function uploadHeroFace(file, worldName) {
    const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.readAsDataURL(file);
    });

    // El servidor solo acepta una lista corta de formatos, asi que la extension sale del
    // tipo del archivo y el nombre solo decide cuando el tipo no dice nada. Un archivo sin
    // punto en el nombre mandaba el nombre entero como formato, y volvia un 400.
    const fromType = String(file.type || '').split('/')[1] || '';
    const fromName = String(file.name || '').includes('.')
        ? String(file.name).split('.').pop()
        : '';
    const extension = (fromType || fromName || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
    const name = `hero_${Date.now()}`;
    return await saveBase64AsFile(String(base64).split(',')[1] ?? '', worldName || 'campaigns', name, extension);
}

/**
 * Te hace un personaje al entrar, si la campaña todavía no tiene a nadie.
 *
 * Antes esto era una caja de texto en el asistente con un nombre por línea, y de cada
 * línea salía una ficha genérica. Hacerse un personaje es lo primero que uno espera de un
 * juego de rol: ahora tiene su propia pantalla y llega cuando tiene sentido, al empezar a
 * jugar y no al rellenar el formulario del mundo.
 *
 * Lo que escribe es **la misma ficha de Lorebook** que escribía el asistente, así que todo
 * lo que cuelga de ella —el grupo, las heridas, el hambre, la cuenta— sigue valiendo igual.
 *
 * @param {string} worldName
 * @returns {Promise<string>} Quién es, en una línea para el narrador; vacío si no se creó nadie.
 */
/**
 * Quién entra: uno de los héroes hechos del mundo (R1), uno nuevo, o un veterano de otra
 * partida (idea 179). Null si se prefiere uno nuevo.
 *
 * @param {string} worldName
 * @param {import('./game-engine/campaign/premade-heroes.js').PremadeHero[]} [premade]
 * @returns {Promise<{veteran?: any, premade?: import('./game-engine/campaign/premade-heroes.js').PremadeHero}|null>}
 */
async function pickVeteran(worldName, premade = []) {
    const chats = await fetchRecentChatsWithMetadata(100).catch(() => []);
    const veterans = listVeterans(chats.map((/** @type {any} */ c) => ({ world: String(c?.chat_metadata?.world_info || ''), meta: c?.chat_metadata ?? {} })), worldName).slice(0, 4);
    if (veterans.length === 0 && premade.length === 0) return null;

    // Tarjetas que se pulsan (Gem director de UX, 2026-09-27): antes cada héroe se contaba
    // dos veces, en un texto arriba y en un botón abajo, y lo que se pulsaba era el botón,
    // lejos de lo que decía quién era.
    const body = $('<div class="vt-root"></div>');
    body.append($('<div class="vt-head"></div>')
        .append($('<h3 class="vt-title"></h3>').text('¿Quién entra?'))
        .append($('<p class="vt-sub"></p>').text(premade.length > 0
            ? 'Este mundo trae tres ya hechos, pensados para él. O haces uno tú.'
            : 'Uno nuevo, o uno de otra partida.')));

    /** @type {Popup|null} */
    let popup = null;
    /**
     * Una tarjeta. Lo que dice entero va en su etiqueta, para quien no la ve.
     *
     * @param {string} kind
     * @param {number} result
     * @param {string} label
     * @param {string} icon
     * @returns {JQuery}
     */
    const card = (kind, result, label, icon) => $('<button type="button" class="vt-card"></button>')
        .addClass(kind).attr('aria-label', label)
        .append($('<div class="vt-face"></div>').append(`<i class="fa-solid ${icon}"></i>`))
        .on('click', () => { void popup?.complete(result); });

    const grid = $('<div class="vt-grid"></div>');
    premade.forEach((hero, i) => {
        const one = card('vt-premade', 70 + i, premadeLine(hero), classIcon(hero.className));
        one.append($('<div class="vt-name"></div>').text(hero.name));
        const what = [hero.race, hero.className].filter(Boolean).join(' · ');
        if (what) one.append($('<div class="vt-what"></div>').text(what));
        if (hero.pitch) one.append($('<div class="vt-pitch"></div>').text(hero.pitch));
        if (hero.about) one.append($('<div class="vt-about"></div>').text(hero.about));
        if (hero.pet?.name) one.append($('<div class="vt-pet"></div>').text(`🐾 Llega con ${hero.pet.name}, ${hero.pet.species}`));
        one.append($('<div class="vt-go"></div>').append('<i class="fa-solid fa-play"></i>')
            .append($('<span></span>').text(`Jugar con ${hero.name}`)));
        grid.append(one);
    });
    grid.append(card('vt-new', 90, 'Uno nuevo', 'fa-user-plus')
        .append($('<div class="vt-name"></div>').text('Uno nuevo'))
        .append($('<div class="vt-about"></div>').text('Lo haces tú: raza, oficio, cara y quién es.'))
        .append($('<div class="vt-go"></div>').append('<i class="fa-solid fa-pen"></i>')
            .append($('<span></span>').text('Crearlo'))));
    body.append(grid);

    if (veterans.length > 0) {
        body.append($('<div class="vt-section"></div>').text('De otras partidas'));
        body.append($('<p class="vt-note"></p>').text('Llegan con su oficio, sus números y lo que llevan puesto, como mucho a nivel 5.'));
        const old = $('<div class="vt-grid vt-small"></div>');
        veterans.forEach((v, i) => {
            const hero = v.hero ?? {};
            const cls = String(hero.class ?? hero.charClass ?? '').trim();
            old.append(card('vt-veteran', 91 + i, `Traer a ${v.line}`, 'fa-clock-rotate-left')
                .append($('<div class="vt-name"></div>').text(String(hero.name ?? '')))
                .append($('<div class="vt-what"></div>').text(`${cls ? `${cls} ` : ''}de nivel ${Math.max(1, Number(hero.level) || 1)}`))
                .append($('<div class="vt-about"></div>').text(`De ${v.world}`)));
        });
        body.append(old);
    }

    popup = new Popup(body[0], POPUP_TYPE.TEXT, '', { okButton: false, cancelButton: false, wide: true });
    const picked = await popup.show();
    const chosen = Number(picked);
    if (chosen >= 70 && chosen < 70 + premade.length) return { premade: premade[chosen - 70] };
    const index = chosen - 91;
    return index >= 0 && veterans[index] ? { veteran: veterans[index].hero } : null;
}


/**
 * Idea 179: escribir al veterano en este mundo, con lo suyo.
 *
 * @param {string} worldName
 * @param {any} data
 * @param {any} hero
 * @returns {Promise<string>}
 */
async function adoptVeteran(worldName, data, hero) {
    const vet = veteranHero(hero, Date.now());
    const place = (data.metadata?.locationMaps ?? [])[0];
    const cell = (place?.boards ?? [])[0]?.partyStart?.[0] ?? { x: 1, y: 1 };
    const spec = buildHeroEntry({
        name: vet.name, race: vet.race, className: String(vet.class ?? vet.charClass ?? ''), gender: vet.gender,
        background: vet.background, about: String(vet.description ?? vet.about ?? ''), image: vet.avatar,
        // D-J52: con la cara sin arte que eligió.
        face: vet.face,
    }, { raceRow: null, classRow: null, locationName: String(place?.name || ''), cell, preset: null });
    const entry = /** @type {any} */ (createWorldInfoEntry(worldName, data));
    if (!entry) return '';
    entry.comment = spec.title;
    entry.key = spec.keys;
    entry.content = spec.content;
    entry.group = spec.group;
    entry.dndData = {
        ...spec.dndData, level: vet.level,
        str: vet.strength, dex: vet.dexterity, con: vet.constitution, int: vet.intelligence, wis: vet.wisdom, cha: vet.charisma,
        maxHp: vet.maxHp, ac: vet.armorClass, speed: vet.speed, abilities: Array.isArray(vet.abilities) ? vet.abilities : [],
    };
    const commander = commanderOf(data.metadata);
    if (commander) {
        entry.dndData.isBodyguard = true;
        entry.dndData.commander = commander.name;
    }
    await saveWorldInfo(worldName, data, true);
    setPartyFromWorldEntries([entry], worldName);
    adoptVeteranGear({ items: vet.items, equippedItems: vet.equippedItems, perks: Array.isArray(vet.perks) ? vet.perks : [] });
    if (commander?.name) {
        setUserName(commander.name, { toastPersonaNameChange: false });
        if (chat_metadata) {
            chat_metadata.commander = commander;
            chat_metadata.companyName = data.metadata.companyName;
            saveMetadata();
        }
    }
    toastr.success(`${vet.name} vuelve, a nivel ${vet.level}.`, 'Un veterano');
    const heroDesc = `${vet.name}, que viene de otra historia. ${String(vet.description ?? '')}`.trim();
    if (commander) {
        return `Compañía "${commander.companyName}", fundada por ${commander.name} (${commander.backgroundLabel || 'Estratega'}). Guardaespaldas en vanguardia: ${heroDesc}`;
    }
    return heroDesc;
}

/** T5: la mascota con la que llega el héroe hecho que se acaba de elegir. */
/** @type {{name: string, species: string, character: string}|null} */
let startingPet = null;

/**
 * Quitar estos avisos en cuanto se abra una ventana: dentro de una ventana, SillyTavern los
 * pone encima, y tapaban los botones de la pregunta que sale justo después de crear.
 *
 * @param {Array<JQuery|undefined>} toasts
 * @param {number} [ms] Cuánto se vigila; para entonces ya se han ido solos.
 */
function clearOnNextPopup(toasts, ms = 10000) {
    const shown = toasts.filter(Boolean);
    if (shown.length === 0) return;
    const watcher = new MutationObserver(records => {
        const opened = records.some(r => [...r.addedNodes].some(n => n instanceof HTMLElement && n.matches('dialog.popup')));
        if (!opened) return;
        for (const toast of shown) toastr.clear(toast, { force: true });
        watcher.disconnect();
    });
    watcher.observe(document.body, { childList: true });
    setTimeout(() => watcher.disconnect(), ms);
}

/**
 * @param {string} worldName
 * @param {{another?: boolean}} [options] `another` (J1.6): uno más en un gremio que ya tiene
 *   a los suyos. Va derecho a la creación, sin héroes hechos ni veteranos (el veterano de
 *   este mismo gremio sería él otra vez), y ocupa el sitio del que iba con el grupo.
 * @returns {Promise<string>}
 */
export async function createStartingHero(worldName, { another = false } = {}) {
    const data = await loadWorldInfo(worldName);
    if (!data) return '';

    // Solo si no hay nadie: una campaña retomada ya tiene su gente.
    const existing = Object.values(data.entries ?? {})
        .filter((/** @type {any} */ e) => String(e?.dndData?.entityType) === 'character');
    if (existing.length > 0 && !another) return '';

    const catalogue = await loadDndCatalog(worldName).catch(() => null);
    const { openHeroCreator } = await import('./game-engine/ui/hero-creator.js');

    // El compendio, si lo hay. Sin batería de nombres no hay dado y el campo se queda
    // como estaba: aditivo, como todo lo demás del compendio.
    // Recién abierta: «el mismo mundo propone los mismos nombres en el mismo orden» solo es
    // verdad si lo generado antes en la pestaña no cuenta.
    const compendium = await freshCompendium(data.metadata?.worldRows);
    // La del mundo. Si este mundo es viejo y no tiene, se tira con su nombre: sale
    // algo, pero no es reproducible, y `ensureSeed` le pondra una la primera vez que
    // alguien abra su editor.
    const seed = seedOf(data.metadata) || worldName;
    let rolls = 0;
    let statRolls = 0;
    const rollName = compendium.has('nombres')
        // Con la semilla de la campaña y el número de tirada: el mismo mundo propone los
        // mismos nombres en el mismo orden, y cada pulsación da uno distinto.
        ? () => makeName({
            compendium,
            kind: 'person',
            culture: String(data.metadata?.culture || ''),
            region: String(data.metadata?.region || ''),
            random: createSeededRandom(derive(seed, 'nombre', rolls++)),
        })
        : null;

    // Las razas y clases escritas, con lo que dan y lo que quitan detras del nombre. Antes
    // esta lista salia de los personajes que ya existian, asi que en un mundo nuevo estaba
    // vacia y escribir «enano» no hacia nada.
    //
    // Y solo las que el mundo deja entrar: ofrecer un elfo en un mundo de humanos y sangre
    // alta es ofrecer algo que el mundo dice que no existe.
    const picks = data.metadata?.picks ?? {};
    const allowed = (/** @type {any[]} */ rows, /** @type {string} */ domain) => {
        const ids = Array.isArray(picks[domain]) ? picks[domain].map(String) : [];
        return ids.length > 0 ? rows.filter(row => ids.includes(String(row.id))) : rows;
    };
    const razas = allowed(racesOf(compendium), 'razas');
    const clases = allowed(kindsOf(compendium), 'clases');
    const limited = Array.isArray(picks.razas) || Array.isArray(picks.clases);

    // J1.3: con qué empieza cada clase, sacado de las formas del compendio.
    const forms = ['armas', 'armaduras', 'trastos']
        .filter(domain => compendium.has?.(domain))
        .flatMap(domain => compendium.find(domain, { kind: 'forma' }));
    // E2 (Daniel, 2026-10-03): y las antorchas, y las ganzúas del trasfondo que las da.
    const kitOf = (/** @type {any} */ classRow, background = '') => startingGear({ classRow, forms, background });
    // Cada opción de las tarjetas, con lo que da y, si es una clase, con qué empieza.
    const optionOf = (/** @type {any} */ row) => ({
        name: String(row.name),
        what: describeKin(row),
        note: String(row.note ?? ''),
        kit: Array.isArray(row.kit) ? describeKit(kitOf(row)) : '',
        // Para su dibujo en pixel: los archivos se llaman como la fila.
        rowId: String(row.id ?? ''),
    });
    // Lo elegido puede venir con su renglon de efectos detras: se busca por como empieza.
    const pickedBy = (/** @type {any[]} */ rows, /** @type {string} */ said) =>
        rows.find(row => String(said || '').startsWith(String(row.name))) ?? null;

    // Como empieza la partida, para que el pasado que se escriba pueda llegar ahi.
    const opening = (() => {
        const plot = readPlot(data.metadata?.plot) ?? plotFromFaction({ factions: data.metadata?.factions ?? [] });
        const scene = plot ? startPlot(plot).opened.map(m => m.scene).find(Boolean) : '';
        const said = String(scene || data.metadata?.description || '').trim();
        return said.length > 320 ? `${said.slice(0, 317).replace(/\s+\S*$/, '')}…` : said;
    })();

    // Paso 1 de 2: Si es una nueva compañía y no hay estratega definido aún, creamos al Estratega / Propietario
    let strategist = commanderOf(data.metadata);
    if (systemOn('strategist') && !another && existing.length === 0 && !strategist) {
        const { openStrategistCreator } = await import('./game-engine/ui/strategist-creator.js');
        strategist = await openStrategistCreator({
            worldName,
            uploadFace: (file) => uploadHeroFace(file, worldName),
            Popup,
            POPUP_TYPE,
        });
        if (!strategist) return '';
        data.metadata = data.metadata ?? {};
        data.metadata.commander = strategist;
        data.metadata.companyName = strategist.companyName;
        await saveWorldInfo(worldName, data, true);
    }

    // Antes de hacer uno nuevo: los héroes hechos del mundo (R1) y los veteranos de otras
    // partidas (idea 179). Solo los de razas y clases que el mundo deja entrar.
    const premade = readPremadeHeroes(data.metadata?.heroes, {
        races: razas.map((/** @type {any} */ row) => String(row.name)),
        classes: clases.map((/** @type {any} */ row) => String(row.name)),
    }).heroes;
    const start = another ? null : await pickVeteran(worldName, premade);
    if (start?.veteran) return await adoptVeteran(worldName, data, start.veteran);

    // T5: la mascota del héroe hecho, para cuando la partida ya esté abierta.
    startingPet = start?.premade?.pet ?? null;
    const answers = start?.premade ? premadeAnswers(start.premade) : await openHeroCreator({
        worldName,
        races: [...razas.map(optionOf), ...(limited ? [] : (catalogue?.races ?? []))],
        classes: [...clases.map(optionOf), ...(limited ? [] : (catalogue?.classes ?? []))],
        // Los números que saldrían: los atributos con la especie y la clase sumadas, la vida
        // y la armadura con el equipo de la clase puesto.
        preview: (/** @type {any} */ picked) => {
            const classRow = pickedBy(clases, picked.className);
            const spec = buildHeroEntry(picked, {
                raceRow: pickedBy(razas, picked.race),
                classRow,
                preset: catalogue?.classPresets?.get?.(picked.className) ?? null,
            }).dndData;
            const pieces = kitOf(classRow, String(picked.background ?? ''));
            const items = pieces.map((piece, i) => ({ ...piece, id: `k${i}` }));
            const equippedItems = Object.fromEntries(Object.entries(kitSlots(pieces)).map(([slot, i]) => [slot, `k${i}`]));
            // Con su clase y sus números: la Defensa sin armadura del monje sale de su Sabiduría.
            const worn = armourClassOf({
                member: { items, equippedItems, class: spec.charClass, wisdom: spec.wis, constitution: spec.con },
                dexModifier: Math.floor((Number(spec.dex) - 10) / 2),
            });
            return {
                stats: { strength: spec.str, dexterity: spec.dex, constitution: spec.con, intelligence: spec.int, wisdom: spec.wis, charisma: spec.cha },
                maxHp: spec.maxHp,
                armorClass: worn.worn ? worn.armorClass : spec.ac,
                kit: describeKit(pieces),
            };
        },
        genre: String(data.metadata?.genre || ''),
        premise: opening,
        // Sin proveedor conectado no hay varita, y el boton lo dice en vez de fallar.
        generate: online_status !== 'no_connection' ? (params) => generateRaw(params) : null,
        uploadFace: (file) => uploadHeroFace(file, worldName),
        rollName,
        // J1.2: tirar los atributos con la semilla de la partida; cada tirada, otra.
        rollStats: () => rollStatBonus(createSeededRandom(derive(seed, 'atributos', statRolls++))),
        // D-J14: en un gremio no hay dos personajes con el mismo nombre.
        takenNames: takenHeroNames({ entries: existing, party: another ? partySnapshot() : [], resting: data.metadata?.[HUB_HEROES_KEY] }),
        title: another ? 'Registrar nuevo aventurero' : (strategist ? 'Crear Guardaespaldas' : 'Crear personaje'),
        kicker: another
            ? 'Gremio de Aventureros · Reclutamiento'
            : (strategist ? `${strategist.companyName || 'Compañía'} · Paso 2 de 2` : ''),
        enterLabel: another
            ? 'Reclutar para el grupo'
            : (strategist ? 'Fundar Compañía y Comenzar' : 'Entrar al mundo'),
        Popup,
        POPUP_TYPE,
    });
    if (!answers) return '';

    // Donde empieza: la primera casilla del primer tablero, que es donde el asistente
    // ponia al grupo. Sin tablero, una casilla que no es un muro.
    const place = (data.metadata?.locationMaps ?? [])[0];
    const board = (place?.boards ?? [])[0];
    const cell = board?.partyStart?.[0] ?? { x: 1, y: 1 };

    // Lo que sabe hacer por ser de su clase. Sin bateria de habilidades no sabe nada
    // de serie, igual que hasta ahora.
    // Y lo que le da su sangre: el aliento del dracónido, las manos del aasimar.
    const known = abilitiesFor({ compendium, className: answers.className, level: 1, race: String(pickedBy(razas, answers.race)?.name ?? answers.race ?? '') });
    // R4: y los conjuros de su clase, del grimorio: la magia no está en el compendio.
    const spells = spellsForClass({ className: answers.className, level: 1 });

    const raceRow = pickedBy(razas, answers.race);
    const classRow = pickedBy(clases, answers.className);

    // Y en la ficha se guarda el nombre limpio, no el renglon con los numeros.
    if (raceRow) answers.race = String(raceRow.name);
    if (classRow) answers.className = String(classRow.name);

    const spec = buildHeroEntry(answers, {
        raceRow,
        classRow,
        locationName: String(place?.name || ''),
        cell,
        preset: catalogue?.classPresets?.get?.(answers.className) ?? null,
    });

    const entry = /** @type {any} */ (createWorldInfoEntry(worldName, data));
    if (!entry) return '';

    entry.comment = spec.title;
    entry.key = spec.keys;
    entry.content = spec.content;
    entry.group = spec.group;
    entry.dndData = spec.dndData;
    if (known.length > 0 || spells.length > 0) {
        // En la ficha, con la forma que el panel de habilidades ya lee; los conjuros, por su id.
        entry.dndData.abilities = [...known, ...spells];
    }
    if (strategist) {
        entry.dndData.isBodyguard = true;
        entry.dndData.commander = strategist.name;
    }

    await saveWorldInfo(worldName, data, true);

    // Y a la tira del grupo, sin recargar. J1.6: si es uno más, se une a la escuadra activa (hasta 4)
    // o releva si ya está llena; al que sale lo guarda el gremio (`changeHubHero`).
    if (another) recruitPartyHero(memberFromEntry(entry, worldName));
    else setPartyFromWorldEntries([entry], worldName);
    // J1.3: con el equipo de su clase puesto.
    const kit = kitOf(classRow, String(answers.background ?? ''));
    if (kit.length > 0) giveStartingGear(kit, kitSlots(kit));
    // J0.2: tu nombre en el chat es el del Estratega si lo hay, o el de tu personaje si no.
    if (strategist?.name) {
        setUserName(strategist.name, { toastPersonaNameChange: false });
        if (chat_metadata) {
            chat_metadata.commander = strategist;
            chat_metadata.companyName = strategist.companyName;
            saveMetadata();
        }
    } else {
        setUserName(answers.name, { toastPersonaNameChange: false });
    }

    // Ventajas de mando iniciales del Estratega
    if (strategist && !another) {
        if (strategist.background === 'mercader') {
            giveStartingPurse(50);
            toastr.info('Patente mercantil: +50 táleros de oro en las arcas iniciales.', 'Ventaja de Mando');
        } else if (strategist.background === 'campesino') {
            giveStartingRations(5);
            toastr.info('Despensa familiar: +5 raciones de viaje para el camino.', 'Ventaja de Mando');
        } else if (strategist.background === 'veterano') {
            toastr.info('Disciplina marcial: +1 a la iniciativa de toda la escuadra.', 'Ventaja de Mando');
        } else if (strategist.background === 'escriba') {
            toastr.info('Contabilidad rigurosa: -20% en costes de mantenimiento del gremio.', 'Ventaja de Mando');
        }
    }

    // Cortos: los números y el equipo ya se vieron al crearlo, y lo que sabe hacer, con su
    // explicación, está en su ficha. Antes eran dos párrafos que seguían tapando los botones
    // de la pregunta que se abría justo después.
    const said = [toastr.success(`${describeHero(answers)}.`, 'Tu personaje', { timeOut: 5000 })];
    // J19: quien lanza con espacios (su clase trae `casting`) no usa los conjuros del grimorio
    // ligero: empieza con los de 5e que el juego le da (los mismos que `ensureSpellsOf`, de
    // `party/magic.js`, con lo que ya sabía primero). Se dicen esos, que son los que tendrá.
    const fifth = casterOf(classRow) && compendium.has?.('conjuros') ? startingSpells({
        member: {
            level: 1,
            abilities: entry.dndData.abilities?.map((/** @type {any} */ a) => String(typeof a === 'string' ? a : a?.id ?? '')) ?? [],
            strength: Number(spec.dndData.str), dexterity: Number(spec.dndData.dex), constitution: Number(spec.dndData.con),
            intelligence: Number(spec.dndData.int), wisdom: Number(spec.dndData.wis), charisma: Number(spec.dndData.cha),
        },
        classRow,
        catalogue: compendium.find('conjuros'),
    }) : null;
    if (known.length > 0 || spells.length > 0) {
        const spellRows = fifth ? compendium.find('conjuros').map(normalizeSpell) : [];
        const fifthNames = fifth ? [...fifth.cantrips, ...(fifth.spellsKnown ?? fifth.prepared ?? [])].map(id => findSpell(spellRows, id)?.name ?? id) : [];
        const names = [
            ...known.map((/** @type {any} */ ability) => String(ability?.name || '')),
            ...(fifth ? [] : spells.map(id => spellById(id)?.name ?? id)),
        ].filter(Boolean);
        const told = fifth ? `${names.join(', ')}${names.length > 0 ? '. ' : ''}Conjuros: ${fifthNames.join(', ')}.` : `${names.join(', ')}.`;
        said.push(toastr.info(told, 'Lo que sabes hacer', { timeOut: 6000 }));
    }
    clearOnNextPopup(said);
    const who = [answers.race, answers.className, backgroundOf(answers.background)?.label].filter(Boolean).join(', ');
    const heroDesc = [`${answers.name}${who ? ` (${who})` : ''}`, answers.about, backgroundOf(answers.background)?.contact].filter(Boolean).join('. ');
    if (strategist && !another) {
        return `Compañía "${strategist.companyName}", fundada por ${strategist.name} (${strategist.backgroundLabel || 'Estratega'}). Guardaespaldas en vanguardia: ${heroDesc}`;
    }
    return heroDesc;
}

/**
 * Cambia cómo narra la campaña abierta, sin volver a crearla.
 *
 * El narrador se elegía al crear y ahí se quedaba: para que dejara de soltar cinco
 * párrafos había que editar su ficha a mano. Esto reescribe **su descripción** — que es lo
 * que de verdad llega al prompt en cada turno — conservando el nombre, la cara y lo que el
 * jugador escribiera de él.
 *
 * @returns {Promise<string>}
 */
export async function changeNarratorPace() {
    const worldName = String(chat_metadata?.[METADATA_KEY] || '');
    if (!worldName) {
        toastr.warning('Abre una campaña antes de cambiarle el narrador.');
        return '';
    }

    const data = await loadWorldInfo(worldName);
    const avatar = String(data?.metadata?.narratorAvatar || '');
    const index = characters.findIndex((/** @type {any} */ c) => String(c?.avatar || '') === avatar);
    const narrator = index >= 0 ? characters[index] : null;

    if (!narrator) {
        toastr.warning(
            'Esta campaña no tiene narrador propio: lo cuenta el ayudante de siempre. '
            + 'Créale uno al empezar una campaña nueva.',
            'Sin narrador',
        );
        return '';
    }

    const root = $('<div class="nv-root"></div>');
    root.append($('<div class="nv-intro"></div>').text(
        `Cómo cuenta ${narrator.name}. Esto se escribe en su ficha y llega al modelo en cada turno.`,
    ));

    const current = String(data?.metadata?.narratorVerbosity || DEFAULT_VERBOSITY);
    let chosen = current;

    for (const [id, pace] of Object.entries(VERBOSITY)) {
        const option = $('<label class="nv-option"></label>');
        const radio = $('<input type="radio" name="nv-pace" />')
            .attr('value', id)
            .prop('checked', id === current);
        radio.on('change', () => { chosen = id; });

        option.append(radio);
        option.append($('<span class="nv-label"></span>').text(pace.label));
        option.append($('<span class="nv-what"></span>').text(pace.describe));
        root.append(option);
    }

    const confirmed = await Popup.show.confirm(
        escapeHtml(`Cómo narra ${narrator.name}`),
        root.prop('outerHTML'),
        { okButton: 'Guardar', cancelButton: 'Cancelar' },
    );
    // El popup dibuja una copia del HTML, asi que lo elegido se lee de ella y no del
    // objeto que se quedo fuera del arbol.
    const picked = String($('input[name="nv-pace"]:checked').val() || chosen || current);
    if (!confirmed) return '';

    // Se reescribe la descripcion completa: el ritmo va dentro del oficio, no pegado al
    // final, y ahi no se puede parchear una linea sin rehacer el bloque.
    const card = buildNarratorCard({
        name: narrator.name,
        personality: narrator.personality,
        description: String(data?.metadata?.narratorAbout || ''),
        greeting: narrator.first_mes,
        verbosity: picked,
    }, {
        worldName,
        genre: String(data?.metadata?.genre || ''),
        synopsis: String(data?.metadata?.description || ''),
        // D-J17: la sinopsis, con quien juega en esta partida.
        heroGender: String(whoOfParty(chat_metadata?.party).heroe ?? ''),
    });

    // `/edit` **reconstruye la ficha entera** con lo que se le manda: lo que no viaje en
    // este formulario se borra. Asi que se reenvia todo lo que ya tenia y solo se pisa lo
    // que cambia — si no, cambiar el ritmo le quitaria de paso las etiquetas y el
    // `talkativeness`, y nadie lo notaria hasta mucho despues.
    const form = new FormData();
    form.append('avatar_url', avatar);
    form.append('ch_name', narrator.name);
    form.append('description', card.description);
    form.append('personality', card.personality);
    form.append('scenario', card.scenario);
    form.append('first_mes', card.first_mes);
    form.append('mes_example', String(narrator.mes_example ?? ''));
    form.append('creator_notes', String(narrator.creatorcomment ?? narrator.data?.creator_notes ?? ''));
    form.append('tags', (Array.isArray(narrator.tags) ? narrator.tags : []).join(','));
    form.append('talkativeness', String(narrator.talkativeness ?? 0.5));
    form.append('fav', String(Boolean(narrator.fav)));
    form.append('chat', String(narrator.chat ?? ''));
    form.append('create_date', String(narrator.create_date ?? ''));

    try {
        const response = await fetch('/api/characters/edit', {
            method: 'POST',
            headers: getRequestHeaders({ omitContentType: true }),
            body: form,
            cache: 'no-cache',
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        await getCharacters();
    } catch (error) {
        console.error('[campaigns] could not change how the narrator tells it', error);
        toastr.error('No se pudo guardar el cambio en la ficha del narrador.');
        return '';
    }

    if (data) {
        data.metadata = Object.assign(data.metadata ?? {}, { narratorVerbosity: picked });
        await saveWorldInfo(worldName, data, true);
    }

    const said = `${narrator.name}: ${VERBOSITY[picked].label} — ${VERBOSITY[picked].describe}`;
    toastr.success(said, 'Cambiado');
    return said;
}

/**
 * Borra una campaña entera: su mundo y todas sus sesiones.
 *
 * Las dos mitades o ninguna. Borrar solo el mundo deja sesiones que abren una partida que
 * ya no sabe donde ocurre; borrar solo las sesiones devuelve el mundo a la lista como si
 * estuviera «sin empezar». Lo que se pierde se dice **antes**, porque es lo unico del
 * juego que no tiene vuelta atras.
 *
 * @param {string} worldName
 * @returns {Promise<void>}
 */
async function deleteCampaign(worldName) {
    const allChats = await fetchRecentChatsWithMetadata(200);
    const chats = allChats.filter(c => c.chat_metadata?.world_info === worldName);

    let meta = {};
    try {
        const data = await loadWorldInfo(worldName);
        meta = data?.metadata ?? {};
    } catch { /* el mundo ya no se puede leer: se borra igual lo que quede */ }

    const plan = planCampaignDeletion(
        { name: worldName, displayName: meta.displayName || worldName, chats },
        {
            openWorldName: String(chat_metadata?.[METADATA_KEY] || ''),
            knownAvatars: characters.map((/** @type {any} */ c) => String(c?.avatar || '')),
        },
    );

    // El titulo se interpola como HTML y el nombre del mundo lo escribe el jugador.
    const confirmed = await Popup.show.confirm(
        escapeHtml(plan.title),
        plan.lines.map(line => escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')).join('<br>'),
        { okButton: 'Borrar', cancelButton: 'Cancelar' },
    );
    if (!confirmed) return;

    // Cerrar antes de borrar: si no, quedaria una partida cargada apuntando a un mundo
    // que ya no existe, con su grupo y su tablero colgando de la nada.
    if (plan.closesOpenCampaign) await closeCurrentChat();

    let removed = 0;
    let failed = plan.orphans.length;
    for (const session of plan.chats) {
        const index = characters.findIndex((/** @type {any} */ c) => String(c?.avatar || '') === session.avatar);
        if (index < 0) {
            failed++;
            continue;
        }
        try {
            await deleteCharacterChatByName(String(index), session.file);
            removed++;
        } catch (error) {
            console.error('[campaigns] could not delete session', session.file, error);
            failed++;
        }
    }

    let worldGone = false;
    try {
        worldGone = await deleteWorldInfo(worldName);
    } catch (error) {
        console.error('[campaigns] could not delete world', worldName, error);
    }

    const said = describeDeletion({ world: worldGone, chats: removed, failed });
    if (worldGone && failed === 0) toastr.success(said, `"${plan.displayName}" borrada`);
    else toastr.warning(said, `"${plan.displayName}"`);

    const grid = document.querySelector('#welcomeCampaignsGrid');
    if (grid instanceof HTMLElement) await renderCampaignCards(grid);
}

/**
 * D-J23: borra un gremio entero: su mundo, el de cada campaña que salió de su tablón y todas
 * las sesiones de todos ellos.
 *
 * Como una campaña, en grande: dejar una campaña del gremio viva la sacaría a la lista como
 * partida suelta, con un «volver al gremio» que ya no lleva a ninguna parte. Así que se va
 * todo, y el aviso lo nombra parte por parte antes de tocar nada.
 *
 * @param {string} guildWorldName
 * @returns {Promise<void>}
 */
async function deleteGuild(guildWorldName) {
    const allChats = await fetchRecentChatsWithMetadata(500);
    const chatsOf = (/** @type {string} */ name) => allChats.filter(c => c.chat_metadata?.world_info === name);

    /** @param {string} name @returns {Promise<any>} */
    const metaOf = async (name) => {
        try {
            const data = await loadWorldInfo(name);
            return data?.metadata ?? {};
        } catch {
            return {}; // borrado o ilegible
        }
    };
    const guildMeta = await metaOf(guildWorldName);

    // Sus campañas: los mundos que dicen salir de él, estén en la lista de mundos o solo en
    // algún chat. Y las que el gremio apunta en su tablón cuyo mundo ya no existe: sus
    // sesiones son del gremio igual. Un mundo que existe y no dice ser suyo no se toca.
    const listedWorlds = Array.isArray(world_names) ? world_names : [];
    const recorded = new Set(Object.values(readHub(guildMeta[HUB_KEY]).campaigns).map(c => c.worldName));
    const candidates = [...new Set([
        ...listedWorlds,
        ...allChats.map(c => String(c.chat_metadata?.world_info || '')),
        ...recorded,
    ])].filter(name => name && name !== guildWorldName);
    const found = await Promise.all(candidates.map(async (name) => {
        const meta = await metaOf(name);
        const ours = hubHomeOf(meta) === guildWorldName || (recorded.has(name) && !listedWorlds.includes(name));
        return ours ? { name, displayName: String(meta.displayName || name), chats: chatsOf(name) } : null;
    }));
    // La última jugada primero, como en «Cargar partida»; las que no tienen sesiones, al final.
    const played = (/** @type {string} */ name) => {
        const at = allChats.findIndex(c => c.chat_metadata?.world_info === name);
        return at < 0 ? Number.MAX_SAFE_INTEGER : at;
    };
    const campaigns = found.filter(c => c !== null).sort((a, b) => played(a.name) - played(b.name));

    const plan = planGuildDeletion(
        { name: guildWorldName, displayName: guildMeta.displayName || guildWorldName, chats: chatsOf(guildWorldName) },
        campaigns,
        {
            openWorldName: String(chat_metadata?.[METADATA_KEY] || ''),
            knownAvatars: characters.map((/** @type {any} */ c) => String(c?.avatar || '')),
        },
    );

    // J15.2: con el gremio se van sus ranuras de guardar; también se dice.
    const { gameSlotsLine } = await import('./guardar-partida.js');
    const slots = gameSlotsLine(guildWorldName);
    const lines = slots ? [...plan.lines, /^1 /.test(slots) ? 'También se borra su ranura guardada.' : `También se borran sus ${slots}.`] : plan.lines;
    // El titulo se interpola como HTML y los nombres los escribe el jugador.
    const confirmed = await Popup.show.confirm(
        escapeHtml(plan.title),
        lines.map(line => escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')).join('<br>'),
        { okButton: 'Borrar', cancelButton: 'Cancelar' },
    );
    if (!confirmed) return;

    // Cerrar antes de borrar, como con una campaña. Si no se deja cerrar (el narrador está
    // escribiendo), no se borra nada: mejor nada que un gremio abierto sin mundo debajo.
    if (plan.closesOpenCampaign && !(await closeCurrentChat())) return;

    let removed = 0;
    let failed = plan.orphans.length;
    for (const session of plan.chats) {
        const index = characters.findIndex((/** @type {any} */ c) => String(c?.avatar || '') === session.avatar);
        if (index < 0) {
            failed++;
            continue;
        }
        try {
            await deleteCharacterChatByName(String(index), session.file);
            removed++;
        } catch (error) {
            console.error('[campaigns] could not delete session', session.file, error);
            failed++;
        }
    }

    let worldsGone = 0;
    let worldsLeft = 0;
    for (const name of plan.worlds) {
        // Uno que ya no está en la lista no hay que borrarlo: ya no está.
        if (!(Array.isArray(world_names) && world_names.includes(name))) continue;
        try {
            if (await deleteWorldInfo(name)) worldsGone++;
            else worldsLeft++;
        } catch (error) {
            console.error('[campaigns] could not delete world', name, error);
            worldsLeft++;
        }
    }

    const said = describeDeletion({ worlds: worldsGone, worldsFailed: worldsLeft, chats: removed, failed });
    if (worldsLeft === 0 && failed === 0) toastr.success(said, `Gremio "${plan.displayName}" borrado`);
    else toastr.warning(said, `Gremio "${plan.displayName}"`);

    // «Cargar partida» lee la lista que deja la portada: sin portada a la vista, se lee igual.
    const grid = document.querySelector('#welcomeCampaignsGrid');
    await renderCampaignCards(grid instanceof HTMLElement ? grid : document.createElement('div'));
}

/**
 * Shows a popup with all sessions for a given world.
 * @param {string} worldName
 */
async function showSessionsPopup(worldName) {
    const allChats = await fetchRecentChatsWithMetadata(200);
    const worldChats = allChats
        .filter(c => c.chat_metadata?.world_info === worldName)
        .sort((a, b) => (b.last_mes || 0) - (a.last_mes || 0));

    let meta = {};
    try {
        const data = await loadWorldInfo(worldName);
        meta = data?.metadata ?? {};
    } catch { /* skip */ }
    const displayName = meta.displayName || worldName;

    let html = '<div class="sessions-list">';
    if (worldChats.length === 0) {
        html += '<div class="sessions-empty">No sessions yet for this world.</div>';
    }
    for (const chat of worldChats) {
        const fileName = chat.file_name || '';
        const displayFileName = fileName.replace('.jsonl', '');
        const charName = chat.char_name || '';
        const itemCount = chat.chat_items || 0;
        const dateStr = chat.last_mes ? new Date(chat.last_mes).toLocaleDateString() : '';
        const preview = (chat.mes || '').substring(0, 120);

        html += `
        <div class="session-item" data-chat="${escapeHtml(fileName)}" data-avatar="${escapeHtml(chat.avatar || '')}">
            <div class="session-meta">
                <span class="session-name">${escapeHtml(charName)} &ndash; ${escapeHtml(displayFileName)}</span>
                <span class="session-date">${dateStr}</span>
            </div>
            ${preview ? `<div class="session-preview">${escapeHtml(preview)}</div>` : ''}
            <div class="session-footer">
                <span class="session-msg-count">${itemCount} messages</span>
                <button class="session-open menu_button" data-chat="${escapeHtml(fileName)}" data-avatar="${escapeHtml(chat.avatar || '')}">
                    <i class="fa-solid fa-play"></i> Open
                </button>
            </div>
        </div>`;
    }
    html += '</div>';

    const content = $(`<div><h3 style="margin:0 0 10px">${escapeHtml(displayName)} — Sessions</h3>${html}</div>`);

    // Delegate session open clicks
    content.on('click', '.session-open, .session-item', async function (e) {
        e.stopPropagation();
        const el = $(this).hasClass('session-open') ? $(this) : $(this).find('.session-open');
        const chatFile = el.data('chat') || $(this).data('chat');
        const avatar = el.data('avatar') || $(this).data('avatar');
        if (!chatFile) return;
        if (avatar) {
            const charIdx = characters.findIndex(c => c.avatar === avatar);
            if (charIdx >= 0) await selectCharacterById(charIdx);
        }
        await openCharacterChat(String(chatFile).replace('.jsonl', ''));
    });

    const popup = new Popup(content, POPUP_TYPE.TEXT, null, {
        wider: true,
        allowVerticalScrolling: true,
    });
    await popup.show();
}

// Initialize on document ready
jQuery(() => initCampaigns());
