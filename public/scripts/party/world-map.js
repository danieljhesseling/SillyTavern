/**
 * El mapa de la campaña, dibujado (J10.5) y el Overworld explorable paso a paso (SK1).
 *
 * En campañas libres (semiabierto/abierto) abre el Overworld interactivo con niebla, brújula,
 * actores móviles y campamento *in situ* (con botón para cambiar al mapa de rutas clásico).
 * En modo guiado abre el mapa de rutas clásico (y tras el prólogo ofrece explorar el Overworld).
 */

import { chat_metadata, saveMetadata } from '../../script.js';
import { POPUP_TYPE, Popup } from '../popup.js';
import { mapModel } from '../game-engine/world/map-layout.js';
import {
    generateOverworld, movePartyOnOverworld, fastTravelToPoi,
} from '../game-engine/world/overworld-grid.js';
import { spawnOverworldActors, stepOverworldActors } from '../game-engine/world/overworld-actors.js';
import { buildOverworldEncounter, resolveOverworldEncounter } from '../game-engine/world/overworld-encounters.js';
import { tileResourceStatus, consumeTileHarvest } from '../game-engine/world/overworld-resources.js';
import { OVERWORLD_TERRAINS } from '../game-engine/world/overworld-grid.js';
import { gatherFromNode, addResources } from '../game-engine/campaign/survival-resources.js';
import { gainSurvivalXp } from '../game-engine/rules/survival-skills.js';
import { readWanted } from '../game-engine/campaign/crime.js';
import {
    enrichDungeonFloor, readDungeonNote, unlockDungeonShortcut, evaluatePoiClearState, generateMultiFloorDungeon,
} from '../game-engine/world-builder/dungeon-ecology.js';
import { openOverworldView } from '../game-engine/ui/overworld-view.js';
import { isFreeWorldMode } from '../game-engine/campaign/world-mode.js';
import { setNote } from '../game-engine/campaign/text-map.js';
import { readPlotState } from '../game-engine/campaign/plot.js';
import { HUB_BOARD_NAME_KEY, hubTrial } from '../game-engine/campaign/hub.js';
import { createSeededRandom } from '../game-engine/combat/seeded-random.js';
import { derive } from '../game-engine/campaign/seed.js';
import { isShellOpen, refreshGameShell } from '../game-engine/ui/shell/game-shell.js';
import {
    MAP_NOTES_KEY, MOUNTS_KEY, OVERWORLD_STATE_KEY, PLOT_STATE_KEY, VISITED_KEY, WANTED_KEY,
} from './keys.js';
import {
    combatEncounter, currentLocationName, partyMembers, setCurrentBoardName, setCurrentLocationName,
} from './state.js';
import {
    currentSeason, lastPack, lastWorldHunter, lastWorldMapImage, lastWorldRegions, seedOfWorld,
    travelLocations, weatherHere, worldGates,
} from './world.js';
import { friendlyFactions } from './factions.js';
import { campaignDay, getCurrentSlotLabel, spendDayPart } from './time.js';
import { askBeforeTravelling, campHere, travelWithTime } from './travel.js';
import { renderLocationMapsPreview } from './board-view.js';
import { guidedNow, storyStepsNow, travelForStory } from './guided.js';
import {
    foundPartyOutpost, openSurvivalHubPanel, readPartySurvival, savePartySurvival,
    survivalCampProtection, tickPartySurvival,
} from './survival.js';
import { systemOn } from '../game-engine/campaign/parked.js';
import { startCombat } from './combat-flow.js';
import { postCombatNarration, syncSceneAudio } from './narration.js';
import { getPlot } from './plot.js';
import { savePartyState, renderPartyMembers, partyPurse, payFromParty } from './roster.js';
import { readGuildProgression, notifyGuildNoticeProgress, openGuildNoticeBoard } from './hub.js';
import { rollDiceDetailed } from './combat-rules.js';

/**
 * El mapa de ahora, listo para pintar: los sitios del mundo con sus caminos y sus puertas,
 * dónde estáis, lo visitado y vuestras notas.
 *
 * @returns {import('../game-engine/world/map-layout.js').MapModel}
 */
export function worldMapModel() {
    return mapModel({
        locations: travelLocations(),
        here: currentLocationName,
        visited: Array.isArray(chat_metadata?.[VISITED_KEY]) ? chat_metadata[VISITED_KEY] : [],
        notes: chat_metadata?.[MAP_NOTES_KEY] ?? {},
        friendly: friendlyFactions(),
        season: currentSeason(),
        done: readPlotState(chat_metadata?.[PLOT_STATE_KEY]).done,
        gates: worldGates(),
        regions: lastWorldRegions,
        mapImage: lastWorldMapImage,
    });
}

/**
 * Lee (o genera de forma determinista) el estado del Overworld para esta campaña.
 */
export function readOverworldState() {
    const existing = chat_metadata?.[OVERWORLD_STATE_KEY];
    if (existing && Array.isArray(existing.tiles) && existing.partyPos) {
        if (!Array.isArray(existing.actors) || existing.actors.length === 0) {
            existing.actors = spawnOverworldActors({ state: existing, seed: seedOfWorld(), hunter: lastWorldHunter });
        }
        // SK2.4: evaluar si algún POI despejado sin puesto se ha repoblado orgánicamente.
        if (Array.isArray(existing.pois) && existing.pois.length > 0) {
            const today = Math.max(1, Number(campaignDay()) || 1);
            let changed = false;
            /** @type {string[]} */
            const repopLines = [];
            const nextPois = existing.pois.map((/** @type {any} */ p) => {
                if (!p?.cleared || p?.securedAsOutpost) return p;
                const rng = createSeededRandom(derive(seedOfWorld(), 'repop', String(p.id), String(Math.floor(today / 14))));
                const res = evaluatePoiClearState({ poi: p, currentDay: today, random: rng });
                if (res.repopulated) {
                    changed = true;
                    if (res.line) repopLines.push(res.line);
                    return res.poi;
                }
                return p;
            });
            if (changed) {
                existing.pois = nextPois;
                saveOverworldState(existing);
                for (const line of repopLines) {
                    postCombatNarration(`🗺️ [OVERWORLD] ${line}`);
                }
            }
        }
        return existing;
    }
    const generated = generateOverworld({
        seed: seedOfWorld() || 'mundo',
        locations: travelLocations(),
        regions: lastWorldRegions,
        here: currentLocationName,
    });
    generated.actors = spawnOverworldActors({ state: generated, seed: seedOfWorld(), hunter: lastWorldHunter });
    saveOverworldState(generated);
    return generated;
}

/**
 * Guarda el estado del Overworld en `chat_metadata`.
 *
 * @param {any} next
 */
export function saveOverworldState(next) {
    if (!chat_metadata) return;
    chat_metadata[OVERWORLD_STATE_KEY] = next;
    saveMetadata();
}

/**
 * Cómo se llama el mapa: el de la campaña del tablón, si lo es.
 *
 * @returns {string}
 */
function mapTitle() {
    const name = String(chat_metadata?.[HUB_BOARD_NAME_KEY] ?? '').trim();
    return name ? `El mapa de ${name}` : 'El mapa';
}

/**
 * Convierte nombres colectivos de grupos del Overworld en nombres individuales claros para
 * las fichas de combate (evita «Partida 1», «Partida 2»).
 *
 * @param {any} actor
 * @returns {string}
 */
function enemyNameForActor(actor) {
    const raw = String(actor?.name || '').trim();
    const kind = String(actor?.kind || '').toLowerCase();
    if (kind === 'bandidos' || /bandido/i.test(raw)) return 'Bandido';
    if (kind === 'patrulla' || /patrulla|guardia/i.test(raw)) return 'Guardia';
    if (kind === 'alfa') return raw.replace(/^partida de\s+/i, '').trim() || 'Bestia alfa';
    if (kind === 'cazador') return raw || 'Cazador';
    return raw.replace(/^partida de\s+/i, '').trim() || 'Enemigo';
}

/**
 * SK1: abre el Overworld explorable paso a paso con brújula, niebla, actores móviles y
 * acciones de supervivencia *in situ*.
 */
export async function openOverworldMap() {
    if (!chat_metadata) return;
    let state = readOverworldState();
    const hasMounts = () => Array.isArray(chat_metadata?.[MOUNTS_KEY]) && chat_metadata[MOUNTS_KEY].length >= Math.max(1, partyMembers.filter(m => !m.dead).length);
    syncSceneAudio({
        inOverworld: true,
        slot: String(getCurrentSlotLabel() || ''),
        weather: String(weatherHere() || ''),
    });

    await openOverworldView({
        getState: () => state,
        getDay: () => Math.max(1, Number(campaignDay()) || 1),
        getActiveNotice: () => readGuildProgression().activeNotice,
        getSurvivalResources: () => readPartySurvival().resources,
        getCurrentLocation: () => currentLocationName,
        onOpenNoticeBoard: () => { void openGuildNoticeBoard(); },
        slotLabel: String(getCurrentSlotLabel() || 'Mañana'),
        weather: String(weatherHere() || 'despejado'),
        season: String(currentSeason() || 'primavera'),
        onStep: (toX, toY) => {
            const res = movePartyOnOverworld(state, {
                toX,
                toY,
                weather: String(weatherHere() || 'despejado'),
                season: String(currentSeason() || 'primavera'),
                tamedTravelBonus: survivalCampProtection().tamedTravelBonus,
                mounted: hasMounts(),
            });
            if (!res.ok) return res;
            state = res.state;
            syncSceneAudio({
                inOverworld: true,
                slot: String(getCurrentSlotLabel() || ''),
                weather: String(weatherHere() || ''),
            });
            tickPartySurvival(res.hours, { sheltered: false });
            if ((Number(state.hoursBank) || 0) >= 6) {
                state = { ...state, hoursBank: state.hoursBank - 6 };
                spendDayPart('viaje', { label: 'Marcha por el overworld' });
            }
            const rng = createSeededRandom(derive(seedOfWorld(), 'ow-actors', `${campaignDay()}-${toX}-${toY}`));
            const stepped = stepOverworldActors({ state, actors: state.actors ?? [], random: rng });
            state = { ...state, actors: stepped.actors };
            saveOverworldState(state);
            if (res.newlyDiscovered.length > 0) {
                postCombatNarration(`🧭 [OVERWORLD] Descubierto: ${res.newlyDiscovered.map((/** @type {any} */ p) => p.name).join(', ')}.`);
            }
            if (stepped.caught && stepped.caught.length > 0) {
                return {
                    ...res,
                    line: `${res.line} ¡${stepped.caught[0].name} os cierra el paso!`,
                    encounterActor: stepped.caught[0],
                };
            }
            if (stepped.nearby.length > 0) {
                const names = stepped.nearby.map((/** @type {any} */ a) => a.name).join(', ');
                return { ...res, line: `${res.line} Cerca: ${names}.` };
            }
            return res;
        },
        onFastTravel: (poi) => {
            const res = fastTravelToPoi(state, {
                targetX: poi.x,
                targetY: poi.y,
                tamedTravelBonus: survivalCampProtection().tamedTravelBonus,
            });
            if (res.ok) {
                state = res.state;
                tickPartySurvival(res.hours, { sheltered: false });
                saveOverworldState(state);
                postCombatNarration(`🧭 [OVERWORLD] ${res.line}`);
            }
            return res;
        },
        onCampHere: () => { void campHere(); },
        onGatherHere: () => { void openSurvivalHubPanel('recolectar'); },
        onOpenSurvival: () => { void openSurvivalHubPanel('estado'); },
        onBuildOutpostHere: () => {
            const res = foundPartyOutpost(currentLocationName || `Paraje (${state.partyPos.x},${state.partyPos.y})`);
            if (res.ok) {
                const poi = (state.pois ?? []).find((/** @type {any} */ p) =>
                    Math.abs((Number(p.x) || 0) - state.partyPos.x) + Math.abs((Number(p.y) || 0) - state.partyPos.y) <= 1,
                );
                if (!poi) {
                    state = {
                        ...state,
                        pois: [...(state.pois ?? []), {
                            id: `puesto-${Date.now()}`,
                            name: res.outpost?.locationName || 'Puesto avanzado',
                            kind: 'puesto',
                            x: state.partyPos.x,
                            y: state.partyPos.y,
                            biome: 'llanura',
                            cr: 1,
                            hook: 'Refugio propio con viaje rápido.',
                            discovered: true,
                            cleared: true,
                            securedAsOutpost: true,
                        }],
                    };
                } else {
                    state = {
                        ...state,
                        pois: (state.pois ?? []).map((/** @type {any} */ p) => p.id === poi.id ? { ...p, securedAsOutpost: true } : p),
                    };
                }
                saveOverworldState(state);
            }
            return res;
        },
        onEnterLocation: (poi) => {
            if (!poi?.locationName) return;
            setCurrentLocationName(String(poi.locationName));
            setCurrentBoardName('');
            const visited = new Set(Array.isArray(chat_metadata?.[VISITED_KEY]) ? chat_metadata[VISITED_KEY] : []);
            visited.add(String(poi.locationName));
            if (chat_metadata) chat_metadata[VISITED_KEY] = [...visited];
            saveMetadata();
            notifyGuildNoticeProgress({ kind: 'arrive', locationName: String(poi.locationName) });
            renderLocationMapsPreview();
            if (isShellOpen()) refreshGameShell();
        },
        onExplorePoi: (poi) => {
            if (!poi || combatEncounter.active) return;
            const cr = Math.max(1, Number(poi.cr) || 2);
            const isBoss = poi.kind === 'guarida_alfa' || poi.kind === 'torre';
            const today = Math.max(1, Number(campaignDay()) || 1);
            const dungeonPlan = generateMultiFloorDungeon({
                seed: `${seedOfWorld()}:${poi.id}`,
                biome: String(poi.kind || 'cripta'),
                floors: isBoss ? 2 : 1,
                cr,
                partySize: Math.max(1, partyMembers.filter(m => m && !m.dead).length),
                bestiary: [isBoss ? `Guardián de ${poi.name}` : `Acechador de ${poi.name}`],
            });
            const enriched = {
                ...(dungeonPlan.floors[0] ?? {}),
                ...enrichDungeonFloor({
                    board: { name: poi.name },
                    seed: `${seedOfWorld()}:${poi.id}`,
                    biome: String(poi.kind || 'cripta'),
                    cr,
                }),
            };
            const noteRes = readDungeonNote(enriched);
            const nextPois = (state.pois ?? []).map((/** @type {any} */ p) =>
                p.id === poi.id ? { ...p, cleared: true, clearedDay: today, repopulatedBy: '' } : p,
            );
            state = { ...state, pois: nextPois };
            saveOverworldState(state);
            notifyGuildNoticeProgress({ kind: 'poi_cleared', poiId: String(poi.id) });
            if (poi.kind === 'santuario') {
                for (const m of partyMembers.filter(x => x && !x.dead)) {
                    m.hp = Math.min(Number(m.maxHp) || m.hp, (Number(m.hp) || 0) + 12);
                }
                savePartyState();
                renderPartyMembers();
                const healLine = `El santuario «${poi.name}» alivia las heridas del grupo (+12 PG).`;
                postCombatNarration(`✨ [OVERWORLD] ${healLine}`);
                if (noteRes.ok) postCombatNarration(`📜 [EXPLORAR] ${noteRes.line}`);
                toastr.success(`${healLine}${noteRes.ok ? ` ${noteRes.line}` : ''}`, poi.name);
                if (isShellOpen()) refreshGameShell();
                return { stay: true, line: healLine };
            }
            const template = {
                id: `ow-${poi.id}`,
                name: isBoss ? `Guardián de ${poi.name}` : `Acechador de ${poi.name}`,
                cr,
                maxHp: Math.round((isBoss ? 44 : 20) + cr * (isBoss ? 12 : 6)),
                armorClass: Math.min(20, 11 + Math.floor(cr / 2)),
                attackBonus: Math.min(13, 3 + Math.floor(cr * 0.6)),
                damage: isBoss ? '2d8+4' : '1d8+2',
                boss: isBoss,
                legendary: poi.kind === 'guarida_alfa',
            };
            startCombat(/** @type {any} */ (template), isBoss ? 1 : 2, 50, 50, {
                arenaName: String(poi.name || 'Ruinas'),
                biome: String(poi.biome || poi.kind || 'cripta'),
            });
            renderLocationMapsPreview();
            postCombatNarration(`⚔️ [OVERWORLD] Entráis en «${poi.name}» (CR ${cr}).`);
            if (noteRes.ok) {
                postCombatNarration(`📜 [EXPLORAR] ${noteRes.line}`);
            }
            if (isBoss) {
                const shortcutRes = unlockDungeonShortcut(noteRes.board);
                if (shortcutRes.ok) postCombatNarration(`🚪 [ATAJO] ${shortcutRes.line}`);
            } else if (enriched.ecology.locks.length > 0) {
                const lock = enriched.ecology.locks[0];
                postCombatNarration(`🔓 [EXPLORAR] Hay ${lock.label.toLowerCase()} (CD ${lock.dc}) y ${enriched.ecology.stealthOpportunity.sleepingGuards} guardia(s) dormido(s).`);
            }
            if (isShellOpen()) refreshGameShell();
            return { stay: false };
        },
        onHarvestNode: (nodeId) => {
            const today = Math.max(1, Number(campaignDay()) || 1);
            const { x, y } = state.partyPos;
            const status = tileResourceStatus({ state, x, y, day: today });
            if (!status.canGather) {
                return { ok: false, line: status.reason || 'No hay recursos recolectables aquí.' };
            }
            const terrainSpec = OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (status.terrainId)] ?? OVERWORLD_TERRAINS.llanura;
            const survival = readPartySurvival();
            const rng = createSeededRandom(derive(seedOfWorld(), 'ow-gather', `${today}-${x}-${y}-${nodeId}-${status.usesLeft}`));
            const res = gatherFromNode({
                nodeId,
                biome: terrainSpec.biome,
                skillState: survival.skills,
                party: partyMembers,
                random: rng,
                rollD20: () => rollDiceDetailed('1d20', 20).total,
            });
            if (!res.ok) return { ok: false, line: res.line };
            survival.resources = addResources(survival.resources, res.gained);
            const xp = gainSurvivalXp(survival.skills, res.skillId, res.xp);
            survival.skills = xp.state;
            savePartySurvival(survival);
            notifyGuildNoticeProgress({ kind: 'gather', resources: survival.resources });
            state = consumeTileHarvest({ state, x, y, day: today });
            saveOverworldState(state);
            tickPartySurvival(1, { sheltered: false });
            const full = `${res.line}${xp.line ? ` ${xp.line}` : ''}`;
            postCombatNarration(`🌿 [OVERWORLD] ${full}`);
            toastr.success(full, 'Recolección');
            if (isShellOpen()) refreshGameShell();
            return { ok: true, line: full };
        },
        onInteractActor: async (actor) => {
            if (!actor) return { stay: true };
            const wantedHeat = Object.values(readWanted(chat_metadata?.[WANTED_KEY])).reduce((sum, n) => sum + n, 0);
            const bounty = wantedHeat * 15;
            const purse = partyPurse();
            const hasTorch = partyMembers.some(m => !m.dead && Array.isArray(m.items) && m.items.some((/** @type {any} */ it) => /antorcha|torch|farol/i.test(String(it?.name ?? ''))));
            const encounter = buildOverworldEncounter({ actor, partyGold: purse, bounty, hasTorch });

            const box = $('<div class="ow-card ow-card-gold" style="display:flex;flex-direction:column;gap:10px;padding:14px;"></div>');
            box.append($('<div class="ow-card-title" style="font-size:1rem;"></div>').append(`<i class="fa-solid ${encounter.icon}"></i> ${encounter.title}`));
            box.append($('<div class="ow-meta" style="font-size:0.88rem;line-height:1.45;"></div>').text(encounter.greeting));
            const optsRow = $('<div class="ow-actions" style="flex-direction:column;align-items:stretch;"></div>');

            /** @type {any} */
            let encPopup = null;
            /** @type {string|null} */
            let chosenId = null;

            for (const opt of encounter.options) {
                const btn = $('<button type="button" class="menu_button ow-btn"></button>')
                    .css({ display: 'flex', justifyContent: 'flex-start', gap: '8px', padding: '8px 12px' })
                    .prop('disabled', Boolean(opt.disabled))
                    .attr('title', opt.reason || '')
                    .append(`<i class="fa-solid ${opt.icon}"></i>`)
                    .append($('<span></span>').text(opt.label))
                    .on('click', () => {
                        if (opt.disabled) return;
                        chosenId = opt.id;
                        encPopup?.completeAffirmative?.();
                    });
                optsRow.append(btn);
            }
            box.append(optsRow);
            encPopup = new Popup(box[0], POPUP_TYPE.TEXT, '', {
                okButton: 'Cancelar',
                wide: false,
                allowVerticalScrolling: true,
            });
            await encPopup.show();
            if (!chosenId) return { stay: true, line: '' };

            const lead = partyMembers.find(m => !m.dead) ?? partyMembers[0];
            const bonus = Math.max(
                Math.floor(((Number(lead?.charisma) || 10) - 10) / 2),
                Math.floor(((Number(lead?.dexterity) || 10) - 10) / 2),
            );
            const result = resolveOverworldEncounter({
                encounter,
                optionId: chosenId,
                actor,
                rollD20: () => rollDiceDetailed('1d20', 20).total,
                bonus,
                partyGold: partyPurse(),
            });

            if (result.goldDelta < 0) {
                payFromParty(Math.abs(result.goldDelta));
                savePartyState();
                renderPartyMembers();
            }
            if (result.resourcesDelta && Object.keys(result.resourcesDelta).length > 0) {
                const survival = readPartySurvival();
                survival.resources = addResources(survival.resources, result.resourcesDelta);
                savePartySurvival(survival);
            }
            if (result.clearBounty && chat_metadata?.[WANTED_KEY]) {
                chat_metadata[WANTED_KEY] = {};
                saveMetadata();
            }
            postCombatNarration(`🧭 [OVERWORLD] ${result.line}`);

            if (result.outcome !== 'combat') {
                // Tras evadir, pagar o comerciar, alejamos al actor si era hostil para evitar bucle inmediato.
                if (actor.disposition === 'hostile' && (result.outcome === 'escaped' || result.outcome === 'paid')) {
                    const pushed = (state.actors ?? []).map((/** @type {any} */ a) => {
                        if (a.id !== actor.id) return a;
                        const nx = Math.max(0, Math.min(state.width - 1, a.x + (a.x >= state.partyPos.x ? 2 : -2)));
                        const ny = Math.max(0, Math.min(state.height - 1, a.y + (a.y >= state.partyPos.y ? 1 : -1)));
                        return { ...a, x: nx, y: ny };
                    });
                    state = { ...state, actors: pushed };
                    saveOverworldState(state);
                }
                if (result.outcome === 'bought' || result.outcome === 'paid') toastr.success(result.line, encounter.title);
                else toastr.info(result.line, encounter.title);
                if (isShellOpen()) refreshGameShell();
                return { stay: true, line: result.line };
            }

            if (combatEncounter.active) return { stay: true, line: 'Ya estáis en combate.' };
            const cr = Math.max(1, Number(actor.cr) || 3);
            const isBoss = actor.kind === 'alfa' || actor.kind === 'cazador';
            const template = {
                id: `ow-${actor.id}`,
                name: enemyNameForActor(actor),
                cr,
                maxHp: Math.round((isBoss ? 52 : 24) + cr * (isBoss ? 13 : 6)),
                armorClass: Math.min(21, 11 + Math.floor(cr / 2)),
                attackBonus: Math.min(14, 3 + Math.floor(cr * 0.65)),
                damage: isBoss ? '2d10+4' : '1d8+2',
                boss: isBoss,
                legendary: isBoss,
            };
            const tileTerrain = String(state.tiles?.[state.partyPos.y]?.[state.partyPos.x] || 'bosque');
            state = { ...state, actors: (state.actors ?? []).filter((/** @type {any} */ a) => a.id !== actor.id) };
            saveOverworldState(state);
            startCombat(/** @type {any} */ (template), isBoss ? 1 : 2, 50, 50, {
                arenaName: String(actor.name || 'Emboscada'),
                biome: tileTerrain,
            });
            renderLocationMapsPreview();
            if (isShellOpen()) refreshGameShell();
            return { stay: false };
        },
        onSwitchToNodeMap: () => { void openWorldMap({ forceNodeMap: true }); },
        Popup,
        POPUP_TYPE,
    });
}

/**
 * Abrir el mapa dibujado. En mundos semiabiertos/abiertos abre directamente el Overworld
 * explorable (salvo `forceNodeMap: true`).
 *
 * @param {{forceNodeMap?: boolean}} [options]
 * @returns {Promise<void>}
 */
export async function openWorldMap(options = {}) {
    if (!chat_metadata) return;
    if (!options.forceNodeMap && isFreeWorldMode() && systemOn('overworld')) {
        await openOverworldMap();
        return;
    }
    const model = worldMapModel();
    if (model.places.length === 0) {
        toastr.info('Aquí no hay más sitios a los que ir: el mapa sale cuando la campaña tiene localizaciones.', 'El mapa');
        return;
    }
    const { openCampaignMap } = await import('../game-engine/ui/campaign-map.js');
    // D-J62, el modo guiado: el mapa enseña todos los sitios, pero solo se viaja adonde manda la
    // historia o el encargo (como «Ir a…»), y al llegar se entra en su pelea si la hay.
    const guided = guidedNow();
    const inPrologue = Boolean(hubTrial(getPlot(), chat_metadata?.[PLOT_STATE_KEY]));
    const goes = guided ? storyStepsNow().filter(step => step.kind === 'go' && step.enabled && step.place) : [];
    const stepTo = (/** @type {string} */ name) => goes.find(step => String(step.place).toLowerCase() === String(name).toLowerCase()) ?? null;
    const result = await openCampaignMap({
        ...(guided ? { canTravel: (/** @type {string} */ name) => Boolean(stepTo(name)) } : {}),
        ...(!inPrologue && systemOn('overworld') ? { onOpenOverworld: () => {} } : {}),
        model,
        title: mapTitle(),
        pack: lastPack,
        night: /noche/i.test(String(getCurrentSlotLabel() ?? '')),
        onNote: (place, note) => {
            if (!chat_metadata) return;
            chat_metadata[MAP_NOTES_KEY] = setNote(chat_metadata[MAP_NOTES_KEY], place, note);
            saveMetadata();
        },
    });
    if (result.openOverworld) {
        await openOverworldMap();
        return;
    }
    const { travelTo } = result;
    if (!travelTo) return;
    if (guided) {
        await travelForStory(travelTo, stepTo(travelTo)?.board ?? '');
        return;
    }
    const { reason } = await travelWithTime(travelTo, { confirm: askBeforeTravelling });
    // Cancelar no lleva motivo: solo se avisa de lo que impide viajar.
    if (reason) toastr.info(reason, 'No se puede viajar');
    renderLocationMapsPreview();
    if (isShellOpen()) refreshGameShell();
}
