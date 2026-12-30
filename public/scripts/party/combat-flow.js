/**
 * Cómo va una pelea de principio a fin: empezarla, la iniciativa, los turnos y las rondas, los
 * que se mueven solos, las salvaciones de muerte, los objetivos del tablero, la tregua, la
 * huida y el final con su pantalla de victoria.
 *
 * Salió de `party.js` en J15.1 (wiki/ROADMAP_SIN_CONEXION.md). La fachada `party.js` sigue
 * exportando lo de siempre; lo que escriben varios módulos vive en `state.js`, y las claves
 * de lo guardado, en `keys.js`.
 */

import { Popup, POPUP_TYPE } from '../popup.js';
import { chat_metadata, saveMetadata, online_status, saveSettingsDebounced } from '../../script.js';
import { extension_settings } from '../extensions.js';
import { getCurrentWorldLocationMaps, getCurrentWorldEnemies, METADATA_KEY } from '../world-info.js';
import {
    getAbilityModifier, addItemToInventory, removeItemFromInventory, createItem, generateEnemyInstanceId,
} from '../dnd-system.js';
import { injuryTableFor } from '../game-engine/compendio/ailments.js';
import {
    rollDiceDetailed, getDistanceInFeet, getAttackRangeFeet, createEmptyCombatEncounter, nextRandom,
} from './combat-rules.js';
import { bestFor, equippedIn } from '../game-engine/rules/equipment.js';
import { isPassable, getCell } from '../game-engine/board/terrain.js';
import { treasureInChest } from '../game-engine/campaign/scenarios.js';
import { patchUpAfterFight } from '../game-engine/rules/field-uses.js';
import {
    ROLES as ENEMY_ROLES, roleOf as bandRoleOf, tacticOf, describeBand,
} from '../game-engine/combat/enemy-roles.js';
import { readNemeses, comeback, nemesisFalls } from '../game-engine/campaign/nemesis.js';
import { isExit, leaveBoard, hasLeft, stillFighting, everyoneOut, leaveLine, exitCells } from '../game-engine/board/exits.js';
import { truceLine } from '../game-engine/combat/morale-options.js';
import { bossPhase, createTelegraph, buildTelegraphShape, spendLegendaryResistance, pickLairAction, resolveTelegraphs } from '../game-engine/combat/boss-phases.js';
import { tickSurfaces, placeSurfacePatch } from '../game-engine/board/surfaces.js';
import { selectEncounterObjective, buildPostCombatReport } from '../game-engine/combat/encounter-director.js';
import { relicTierOf } from '../game-engine/rules/evolving-relics.js';
import { initLegendaryPool, rechargeLegendary, pickLegendaryAction, isLegendaryBoss } from '../game-engine/combat/legendary-actions.js';
import { evaluateBoardRules } from '../game-engine/board/board-rules.js';
import {
    boardBand, partyLevelOf, levelGap, levelAdjustment, adjustEnemy, adjustPlacements, levelNote,
    adjustForSize, adjustmentNotes, WRITTEN_PARTY_SIZE,
} from '../game-engine/combat/level-adjust.js';
import { findPath, getPathCost } from '../game-engine/board/pathfinding.js';
import { planAllyTurn, stanceOf, STANCES, DEFAULT_PREFERENCE } from '../game-engine/combat/ally-ai.js';
import { startTurn as startManeuverTurn, readManeuvers, cannotAct, recordManeuver } from '../game-engine/combat/maneuvers.js';
import { dropReadied } from '../game-engine/combat/readied.js';
import { perkBonus } from '../game-engine/rules/level-perks.js';
import { isIndoors } from '../game-engine/world/visibility.js';
import { spreadFire } from '../game-engine/board/living-terrain.js';
import { noteOutcome, shouldSoften, softenEnemy, SOFTEN_NOTE } from '../game-engine/campaign/safety-net.js';
import { wardLost, guestMember } from '../game-engine/campaign/guests.js';
import { buildVictoryReport } from '../game-engine/combat/tally.js';
import { afterFightStep, whereItAsks } from '../game-engine/combat/after-fight.js';
import { fallenCard, partyHasFallen } from '../game-engine/combat/party-fallen.js';
import { normalizeCheckpoints, CHECKPOINT_KEY } from '../game-engine/campaign/checkpoint.js';
import { boardLeftovers } from '../game-engine/board/leftovers.js';
import { fogOnFor } from '../game-engine/board/board-camera.js';
import { focusOf } from '../game-engine/campaign/plot.js';
import { continueScene } from '../game-engine/ui/shell/scene-director.js';
import { isShellOpen, refreshGameShell } from '../game-engine/ui/shell/game-shell.js';
import { planRetreat } from '../game-engine/combat/retreat.js';
import { advanceTurn } from '../game-engine/combat/turn-machine.js';
import { applyInjury, describeInjuries } from '../game-engine/rules/injuries.js';
import { resolveFall } from '../game-engine/rules/mortality.js';
import { isIronRun, modeOf, modeLabel, hasLetter } from '../game-engine/rules/modes.js';
import { hardDeath, hardModeOn } from '../game-engine/ui/hard-mode-option.js';
import { epitaphFor, heirloomOf, heirOf, addGrave, addToHall } from '../game-engine/campaign/legacy.js';
import { listNames } from '../game-engine/campaign/engine-narrator.js';
import { countedName } from '../game-engine/campaign/narration-notes.js';
import { gendered, groupGender } from '../game-engine/campaign/grammar.js';
import { withJob, whoMourns } from '../game-engine/campaign/company.js';
import { takePrisoners } from '../game-engine/campaign/prisoners.js';
import { boxExamples } from '../game-engine/campaign/read-box.js';
import { readReasons } from '../game-engine/rules/companions.js';
import { planSpawnCells } from '../game-engine/combat/spawn.js';
import { enemiesInRoom, awakePlacements } from '../game-engine/campaign/campaign-map.js';
import { buildBoardState, judgeScenario, hasScenario, leftToDo, objectivesLeftWalking, walkingObjectiveStatus, lastRoundFor, wantsEscape, heldCellsOf } from '../game-engine/combat/scenario-board.js';
// E1.1 de ROADMAP_ENTRETENIDO: los objetos que romper, los que duermen y quien hay que proteger.
import { isObjectFoe } from '../game-engine/combat/enemy-ai.js';
import { sleepersOf, wakeAll, sleeperDC, sleepersNear, sneakPast } from '../game-engine/board/sleepers.js';
import { needsStabilizing, bestTender, tendFallen, stableSaves } from '../game-engine/rules/stabilize.js';
import { skillModifier } from '../game-engine/rules/checks.js';
import { recordBondEvent, getBondProgress } from '../game-engine/campaign/bonds.js';
import { buildEpiloguePrompt } from '../game-engine/ui/combat-log.js';
import { getActiveRuleset } from '../game-engine/rules/ruleset.js';
import { knownAbilities } from '../game-engine/rules/abilities.js';
import { isDying, rollDeathSave, clearDeathSaves } from '../game-engine/rules/death-saves.js';
import {
    GRAVES_KEY, GUILD_PROGRESSION_KEY, LEVEL_SAID_KEY, MODE_HISTORY_KEY, NEMESES_KEY, PLOT_STATE_KEY, PRISONERS_KEY, SAFETY_KEY, SAFETY_ON_KEY, TAKEN_KEY,
    OBJECTIVE_LEFT_KEY,
} from './keys.js';
import { recordNoticeProgress } from '../game-engine/campaign/notice-board.js';
import { commanderOf, systemOn } from '../game-engine/campaign/parked.js';
import { fallenChoice, outcomeChoice, prepFor, wardHere } from '../game-engine/campaign/board-prep.js';
import { noteSceneChoices, sceneChoices } from './greetings.js';
import { markRankExamCleared } from '../game-engine/campaign/guild-progression.js';
import {
    combatEncounter, currentBoardName, currentLocationName, dynamicCombatBoard, partyMembers, setCombatBoardSelection,
    setCombatEncounter, setCombatLogEntries, setCurrentBoardName, setDynamicCombatBoard, setUsedReactions,
} from './state.js';
import { saveCheckpoint, restoreCheckpoint } from './checkpoints.js';
import { currentPet, offerTaming, petLivesIt } from './pet.js';
import { expireTimedConditions, getAbilityCatalogue, allyImbue } from './magic.js';
import { dismissGuests } from './contracts.js';
import {
    actsOnItsOwn, getAliveEnemies, getAttackableEnemiesForMember, getCurrentTurnEntry, getEnemyByInstanceId,
    getLivingPartyMembers, getPartyMemberByTurnEntry, getRemainingMovementFeet, partyCell, resetCombatTurnState,
    saveCombatState,
} from './combat-state.js';
import {
    turnStartMagic, turnEndMagic, roundMagic, endOfFightMagic, livingSummons, canChooseControl, controlOf, setControl,
    CONTROL_LABELS,
} from './spell-turn.js';
import { showCombatDiceRoll, showInitiativeRolls } from './combat-log.js';
import { stageTurn, stageLegendary } from './combat-fx.js';
// J12.21: la pantalla de victoria o de derrota.
import { noteBeforeLoot, planOutcome } from './combat-outcome.js';
import { resolveEnemyAttackOn, resolveEnemyTurnAction } from './enemy-turn.js';
import { allyBeforeTurn2024, allyInstead2024, allyAfterAttack2024, allyRescue2024 } from './ally-turn-2024.js';
import { allyBondPlay } from './bond-play.js';
import { isRogue, isSneakWeapon } from '../game-engine/rules/sneak-attack.js';
import { weaponOf } from '../game-engine/rules/equipment.js';
import {
    handlePlayerCombatMove, performManeuver, handlePlayerCombatAttack, endPlayerCombatTurn,
} from './player-actions.js';
import { collectedHere, awardEncounterLoot, dropBoardKey, openChest, collectRemainingBoardChests } from './loot.js';
import {
    persistBoardTerrain, getActiveBoardContext, explodeBarrels, recordBoardWon, boardVisibility, isBoardWon,
} from './board.js';
import { lastWaiting, renderLocationMapsPreview } from './board-view.js';
import { beginAmbushPlacement } from './fight-entry.js';
import { dungeonFightEnded } from './dungeon.js';
import { buildDynamicBattleBoard } from '../game-engine/world-builder/dungeon-ecology.js';
import { lastLevelPlan, getLocationBoards, hereLocation, lastCompendium, saveCurrentBoard, lastHub, lastHubHome } from './world.js';
import { getCampaignCalendar, getCampaignBonds, saveCampaignState, markLocationComplete } from './time.js';
import { notePlot, getPlot, scenesPending } from './plot.js';
import { noteDeed } from './world-growth.js';
import { currentSurvival, survivalNow } from './modes.js';
import { postCombatNarration, tellMoment, postForModel, showTip } from './narration.js';
import { savePartyState, renderPartyMembers } from './roster.js';
import {
    tellBondScene, rememberTogether, bark, judgeDecision, partyMorale, getPartyFormation, questAfterFight,
} from './companions.js';
import { healerFirst } from '../game-engine/campaign/formation.js';
import { afterFight } from './social.js';
import { raiseFame } from './town.js';
import { countStat } from './menus.js';
import { brawlOf } from '../game-engine/combat/brawl.js';
import { brawlTalk, endBrawl } from './brawl.js';
import { traitsOf } from '../game-engine/combat/monster-traits.js';

/**
 * La iniciativa de alguien: el d20 y lo que suma. H19 (tanda 22): no sale aún; se apunta en
 * `rows` y salen todas juntas en una tarjeta (`showInitiativeRolls`).
 *
 * @param {{id: string, name: string, dexterity: number, enemy: boolean, extra?: number, surprised?: boolean}} who
 *   `extra`: lo que suma además de la Destreza (la moral del grupo, quien vigila, una mejora).
 *   E2.3: `surprised`, con desventaja (2024).
 * @param {import('./combat-log.js').InitiativeRow[]} rows
 * @returns {number}
 */
function rollInitiative({ id, name, dexterity, enemy, extra = 0, surprised = false }, rows) {
    const dexMod = getAbilityModifier(dexterity || 10);
    let roll = rollDiceDetailed(`1d20${dexMod >= 0 ? '+' : ''}${dexMod}`, 20);
    // E2.3 (2024): quien está sorprendido tira la iniciativa con desventaja: dos dados, el peor.
    if (surprised) {
        const again = rollDiceDetailed(`1d20${dexMod >= 0 ? '+' : ''}${dexMod}`, 20);
        if (again.total < roll.total) roll = again;
    }
    const d20 = roll.natural ?? roll.rolls[0] ?? roll.total;
    const total = roll.total + (Number(extra) || 0);
    rows.push({ id: String(id), name: String(name), natural: Number(d20) || 0, modifier: dexMod + (Number(extra) || 0), total, enemy });
    return total;
}

/**
 * H19: la tarjeta de la iniciativa, en el orden de la pelea; al cerrarla, la barra se enciende.
 *
 * @param {import('./combat-log.js').InitiativeRow[]} rows
 * @param {string} [title]
 */
function showInitiativeInOrder(rows, title) {
    const order = (combatEncounter.turnOrder ?? []).map(t => String(t.id));
    const sorted = [...rows].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    showInitiativeRolls(sorted, {
        ...(title ? { title } : {}),
        onDone: () => {
            renderLocationMapsPreview();
            if (isShellOpen()) refreshGameShell();
        },
    });
}

/**
 * @param {'victory'|'defeat'|'manual'|'ended'} reason
 * @param {string} [said] J8.5: el resultado dicho de otra forma («os habéis rendido»).
 * @returns {string}
 */
function buildCombatSummary(reason, said = '') {
    const enemyTotal = combatEncounter.enemies.length;
    const enemyAlive = combatEncounter.enemies.filter(enemy => (enemy.currentHp || 0) > 0).length;
    const enemyDefeated = Math.max(0, enemyTotal - enemyAlive);

    const partyTotal = partyMembers.length;
    const partyAlive = partyMembers.filter(member => (member.hp || 0) > 0).length;

    let outcome = 'Resultado: combate finalizado.';
    if (reason === 'victory') outcome = 'Resultado: victoria del grupo.';
    if (reason === 'defeat') outcome = 'Resultado: derrota del grupo.';
    if (reason === 'manual') outcome = 'Resultado: combate terminado manualmente.';
    if (said) outcome = `Resultado: ${said}`;

    const partyHp = partyMembers.length
        ? partyMembers.map(member => `${member.name} ${member.hp || 0}/${member.maxHp || 0}`).join(' | ')
        : 'Sin miembros de grupo.';
    const enemyHp = combatEncounter.enemies.length
        ? combatEncounter.enemies.map(enemy => `${enemy.name} ${enemy.currentHp || 0}/${enemy.maxHp || 0}`).join(' | ')
        : 'Sin enemigos registrados.';

    return [
        '📋 [COMBAT] Resumen final',
        outcome,
        `Enemigos derrotados: ${enemyDefeated}/${enemyTotal}`,
        `Aliados en pie: ${partyAlive}/${partyTotal}`,
        `HP aliados: ${partyHp}`,
        `HP enemigos: ${enemyHp}`,
    ].join('\n');
}

/**
 * @param {import('../dnd-system.js').TurnEntry|null} entry
 */
function announceTurnInChat(entry) {
    if (!entry) return;
    // Tanda 17: en la secuencia del combate, de quién es el turno en su sitio (tras lo de antes).
    stageTurn(entry, entry.isEnemy ? 'enemy' : actsOnItsOwn(entry) ? 'ally' : 'you');
    const actorType = entry.isEnemy ? 'Enemigo' : 'Jugador';
    const actorIcon = entry.isEnemy ? '⚔️' : '🛡️';
    postCombatNarration(`${actorIcon} [COMBAT] Turno de ${entry.name} (${actorType})`);

    if (!entry.isEnemy) {
        const member = getPartyMemberByTurnEntry(entry);
        if (!member) return;
        const rangeFeet = getAttackRangeFeet(member);
        const remainingFeet = getRemainingMovementFeet(member);
        const targets = getAttackableEnemiesForMember(member);
        const targetSummary = targets.length
            ? targets.map(enemy => enemy.name).join(', ')
            : 'ningun enemigo en rango';
        postCombatNarration(`💬 [COMBAT] ${member.name}, elige accion. Usa /combat-attack <objetivo>, /combat-move <x> <y> y /combat-end. Movimiento restante: ${remainingFeet} ft. Rango actual: ${rangeFeet} ft. Objetivos en rango: ${targetSummary}.`);
        // En la caja, lo que entiende escrito en llano, no los comandos.
        // Con alguien al alcance, ese; si no, cualquiera en pie: el ejemplo lleva un nombre.
        const foes = [...targets, ...getAliveEnemies()].map(enemy => String(enemy.name));
        const tries = boxExamples({ fighting: true, foes }).map(example => `«${example}»`);
        setChatPlaceholder(`Te toca. Escribe, por ejemplo: ${tries.join(', ')}`, true);
    }
}

/** La caja de escribir fuera de la pelea, dicha llana. */
const CHAT_PLACEHOLDER = 'Escribe lo que hace tu personaje…';

/**
 * Lo que dice la caja de escribir. En tu turno, ejemplos de lo que entiende; al acabar la
 * pelea, lo de siempre: antes se quedaba con «/combat-attack … | /combat-end» puesto para
 * el resto de la partida. Con «Al narrador» encendido se cambia lo que vuelve al apagarlo.
 *
 * @param {string} text
 * @param {boolean} fighting Si es el de la pelea, que hay que quitar al acabar.
 */
function setChatPlaceholder(text, fighting) {
    const box = /** @type {HTMLTextAreaElement|null} */ (document.querySelector('#send_textarea'));
    if (!box) return;
    if (box.dataset.placeholderBefore !== undefined) box.dataset.placeholderBefore = text;
    else box.placeholder = text;
    if (fighting) box.dataset.fightPlaceholder = '1';
    else delete box.dataset.fightPlaceholder;
}

/**
 * Sin pelea, la caja dice lo de siempre: en una partida, lo del juego; en un chat que no lo
 * es y que se quedó con lo del juego, lo de SillyTavern.
 */
export function restoreChatPlaceholder() {
    const box = /** @type {HTMLTextAreaElement|null} */ (document.querySelector('#send_textarea'));
    if (!box) return;
    if (chat_metadata?.[METADATA_KEY]) {
        setChatPlaceholder(CHAT_PLACEHOLDER, false);
        box.dataset.gamePlaceholder = '1';
    } else if (box.dataset.gamePlaceholder || box.dataset.fightPlaceholder) {
        setChatPlaceholder(box.getAttribute(online_status === 'no_connection' ? 'no_connection_text' : 'connected_text') || '', false);
        delete box.dataset.gamePlaceholder;
    }
}

/**
 * @param {import('../dnd-system.js').TurnEntry|null} entry
 * @returns {boolean}
 */
function canTurnEntryAct(entry) {
    if (!entry) return false;
    if (entry.isEnemy) {
        const enemy = getEnemyByInstanceId(entry.id);
        // E1.1: un objeto que romper (el cristal del ritual) no tiene turno.
        return Boolean(enemy && enemy.currentHp > 0 && !isObjectFoe(enemy));
    }
    const member = getPartyMemberByTurnEntry(entry);
    // B2: quien salió ya no tiene turno.
    return Boolean(member && member.hp > 0 && !hasLeft(combatEncounter.left, member.id));
}

/**
 * El turno de quien esta en el suelo: una salvacion de muerte.
 *
 * No actua — no puede — pero su turno no es un hueco en blanco: es el momento mas tenso
 * de una mesa de D&D, y hasta ahora no existia. Se tira sola al llegarle el turno, porque
 * no hay nada que decidir.
 *
 * @param {any} member
 * @returns {boolean} Si ha pasado algo que merezca redibujar.
 */
function resolveDeathSave(member) {
    if (!isDying(member)) return false;

    const result = rollDeathSave({
        member,
        roll: () => rollDiceDetailed('1d20', 20),
    });

    member.deathSaves = result.saves;
    if (result.hp != null) member.hp = result.hp;

    if (result.outcome === 'up') {
        member.activeConditions = (Array.isArray(member.activeConditions) ? member.activeConditions : [])
            .filter((/** @type {string} */ c) => c !== 'Unconscious');
    }

    // El tercer fallo dejaba a alguien tirado para siempre y ahi se acababa: ni moria ni
    // se levantaba. Ahora pasa lo que diga la campana — muere quien vino por la paga, y
    // quien vino por ti se levanta roto.
    if (result.outcome === 'dead') applyFall(member);

    showCombatDiceRoll({
        title: `${member.name}: salvación de muerte`,
        subtitle: result.outcome === 'dead' ? 'Tercer fallo' : '',
        formula: '1d20',
        detail: result.line,
        total: result.natural,
        dc: 10,
        natural: result.natural,
        glyph: 'd20',
        // Tanda 17: el dado en la secuencia del combate, tras lo que le tumbó.
        stage: { hit: Number(result.natural) >= 10, against: 'CD', side: 'you' },
    });

    postCombatNarration(`☠️ [COMBAT] ${result.line}`);
    savePartyState();
    saveCombatState();
    return true;
}

/**
 * Ideas 36 y 199: lo que queda de quien muere. Epitafio, tumba donde cayó, lo mejor que
 * llevaba para quien más le quería, y un sitio en el salón de la fama.
 *
 * @param {any} member
 * @param {number} today
 * @param {any} bonds
 */
export function buryMember(member, today, bonds) {
    const place = currentLocationName || '';
    // E8.7: quien puede volver en el templo no deja herencia: la necesitará al volver.
    const comesBack = Boolean(member?.revivable);
    const epitaph = epitaphFor(member, { day: today, place, className: String(member.charClass ?? member.className ?? '') });
    if (chat_metadata) {
        chat_metadata[GRAVES_KEY] = addGrave(chat_metadata[GRAVES_KEY], { name: String(member.name), place, day: today, epitaph });
        saveMetadata();
    }
    // Lo que se hereda: el arma que llevaba, o lo que más valía.
    const heir = heirOf({
        dead: member,
        party: partyMembers,
        bondRanks: Object.fromEntries(partyMembers.map(m => [String(m.id), getBondProgress(bonds, String(m.id)).rank])),
    });
    const heirloom = comesBack ? null : heirloomOf(member);
    let inherited = '';
    if (heir && heirloom) {
        removeItemFromInventory(/** @type {any} */ (member), String(heirloom.id));
        heir.items = heir.items ?? [];
        addItemToInventory(/** @type {any} */ (heir), createItem(/** @type {any} */ ({
            ...heirloom,
            id: undefined,
            heirloom: String(member.name),
            description: [String(heirloom.description ?? ''), `Era de ${member.name}.`].filter(Boolean).join(' '),
        })));
        inherited = `${heir.name} se queda con ${heirloom.name}.`;
    }
    // Idea 199: el salón de la fama no es de ninguna partida.
    const settings = /** @type {any} */ (extension_settings);
    settings.partyHall = addToHall(settings.partyHall, {
        name: String(member.name), world: String(chat_metadata?.[METADATA_KEY] ?? ''), day: today, epitaph,
        when: new Date().toISOString(),
        // R1 (DR2): de hierro solo si lo fue siempre.
        mode: modeLabel(modeOf(survivalNow())),
        iron: isIronRun(survivalNow(), chat_metadata?.[MODE_HISTORY_KEY] ?? null),
    });
    saveSettingsDebounced();
    // Tanda 22 (D-J60): sin conexión, el epitafio no lo dice nadie: se ve en el tablero y queda
    // en el Salón de la fama (y en el registro, para el Diario).
    postCombatNarration(`🪦 [CAMPAÑA] ${epitaph}${inherited ? ` ${inherited}` : ''}`, { moment: 'muerte' });
    void postForModel(`[MUERTE] ${epitaph}${inherited ? ` ${inherited}` : ''} Ya no está: que se note en lo que cuentes, y que nadie le haga hablar.`, {
        show: [tellMoment('muerte', { quien: String(member?.name || ''), epitafio: String(epitaph || '') }), inherited].filter(Boolean).join(' '),
        moment: 'muerte',
    })
        .catch(error => console.error('[party] death note failed', error));
}

/**
 * E8.7 (D-J64): si la muerte es para siempre: la opción «Modo duro» o la letra «De hierro».
 *
 * @returns {boolean}
 */
export function deathIsFinal() {
    let iron = false;
    try {
        iron = hasLetter(survivalNow(), 'e');
    } catch {
        iron = false;
    }
    return hardDeath({ option: hardModeOn(), iron }).hard;
}

/** La partida en la que ya se dijo que había caído todo el grupo: no se repite sola. */
let fallenToldFor = null;

/**
 * J9.1: todo el grupo ha muerto. Se dice claro, con las salidas: volver al último punto
 * guardado en el que alguien seguía vivo o volver al gremio (la campaña se queda donde está).
 * Sin esto la partida seguía con los muertos andando, y la pelea siguiente se quedaba en el
 * turno de los enemigos para siempre.
 *
 * @param {{again?: boolean}} [options] again: decirlo aunque ya se dijera (al intentar pelear).
 * @returns {Promise<void>}
 */
export async function sayPartyFallen({ again = false } = {}) {
    if (!chat_metadata || !partyHasFallen(partyMembers)) return;
    if (fallenToldFor === chat_metadata && !again) return;
    fallenToldFor = chat_metadata;
    const card = fallenCard({
        party: partyMembers,
        place: currentBoardName || currentLocationName,
        checkpoints: normalizeCheckpoints(chat_metadata[CHECKPOINT_KEY]),
        home: Boolean(lastHubHome),
        // H7 de las vueltas: la partida de cada mañana («Nuevo día. Partida guardada»). Con una
        // sola vida no hay vuelta atrás.
        saves: !isIronRun(survivalNow(), chat_metadata?.[MODE_HISTORY_KEY] ?? null),
    });
    const body = $('<div class="st-root end-root gs-panel pf-root"></div>');
    body.append($('<h3 class="gs-popup-title"></h3>').text(card.title));
    body.append($('<p class="end-scene pf-text"></p>').text(card.text));
    if (card.ways) body.append($('<p class="pf-ways"></p>').text(card.ways));
    const BACK = 81;
    const HOME = 82;
    const LOAD = 83;
    /** @type {Array<{text: string, result: number, classes: string[], icon: string}>} */
    const buttons = [];
    if (card.checkpoint) buttons.push({ text: 'Volver al punto guardado', result: BACK, classes: ['pf-back'], icon: 'fa-clock-rotate-left' });
    if (card.saves) buttons.push({ text: 'Cargar partida', result: LOAD, classes: ['pf-load'], icon: 'fa-floppy-disk' });
    if (card.home) buttons.push({ text: 'Volver al gremio', result: HOME, classes: ['pf-home'], icon: 'fa-house-flag' });
    const choice = await new Popup(body[0], POPUP_TYPE.TEXT, '', {
        okButton: 'Cerrar', leftAlign: true, allowVerticalScrolling: true, customButtons: buttons,
    }).show();
    if (choice === BACK && card.checkpoint) {
        await restoreCheckpoint(String(card.checkpoint.id));
        return;
    }
    if (choice === LOAD) {
        const { openSaveGame } = await import('../guardar-partida.js');
        await openSaveGame();
        return;
    }
    if (choice === HOME && !combatEncounter.active) {
        const { returnToHub } = await import('../campaigns.js');
        await returnToHub();
    }
}

export function applyFall(member, cause = '') {
    const fall = resolveFall(member, {
        roll: () => nextRandom(),
        rules: getActiveRuleset()?.survival ?? null,
        // Caer con el golpe todavia encima deja peor recuerdo que desangrarse despacio.
        severity: (Number(member.hp) || 0) < 0 ? 1 : 0,
        // De que viene el golpe elige la rama: una caida rompe huesos, el fuego quema
        // manos y el frio se lleva dedos. Sin bateria de estados, la tabla de siempre.
        table: injuryTableFor(lastCompendium, cause),
        // E8.7: con el modo duro (o de hierro), quien muere no vuelve.
        hard: deathIsFinal(),
    });

    if (fall.outcome === 'dies') {
        member.dead = true;
        // E8.7: el día en que murió (el templo mira cuánto hace) y si se le puede devolver la vida.
        /** @type {any} */ (member).diedOn = Math.max(1, Math.floor(Number(getCampaignCalendar()?.day) || 1));
        /** @type {any} */ (member).revivable = Boolean(fall.revivable);
        countStat('deaths');
        postCombatNarration(`⚰️ [COMBAT] ${fall.reason}`);
        toastr.error(fall.reason, 'Se acabo', { timeOut: 15000 });
        // Idea 43: quien le quería, o quien busca calma, guarda duelo un dia.
        const today = Math.max(1, Math.floor(Number(getCampaignCalendar()?.day) || 1));
        const bonds = getCampaignBonds();
        for (const grief of whoMourns({
            party: partyMembers.filter(m => m !== member).map(m => ({
                id: m.id, name: m.name, hp: m.hp, wants: readReasons(m).wants,
                bondWithDead: getBondProgress(bonds, String(m.id)).rank,
            })),
            dead: String(member.name),
            today,
        })) {
            const mourner = partyMembers.find(m => String(m.id) === grief.id);
            if (mourner) mourner.mourning = grief.mourning;
        }
        buryMember(member, today, bonds);
        rememberTogether(`${member.name} murió en ${currentBoardName || currentLocationName}.`,
            partyMembers.map(m => String(m.name)));
        // J9.1: fuera de una pelea (el hambre, el frío), si era el último, se dice ya. En una
        // pelea lo dice la derrota.
        if (!combatEncounter.active) void sayPartyFallen();
        return;
    }

    // Un mundo puede decidir que las heridas no quedan: se levanta y ya esta.
    if (!currentSurvival().injuries) {
        member.hp = 1;
        member.deathSaves = clearDeathSaves();
        postCombatNarration(`🩸 [COMBAT] ${fall.reason}`);
        return;
    }

    const patch = applyInjury(member, fall.injury);
    member.injuries = patch.injuries;
    member.baseStats = patch.baseStats;
    Object.assign(member, patch.stats);

    // Se levanta, pero no entero: sigue a 1 PG y con lo suyo encima.
    member.hp = 1;
    member.deathSaves = clearDeathSaves();
    member.activeConditions = (Array.isArray(member.activeConditions) ? member.activeConditions : [])
        .filter((/** @type {string} */ c) => c !== 'Unconscious');

    postCombatNarration(`🩸 [COMBAT] ${fall.reason}`);
    postCombatNarration(`🩹 [COMBAT] ${describeInjuries(member).join(' · ')}`);
    toastr.warning(describeInjuries(member).join('\n'), fall.reason, { timeOut: 15000 });
}

/**
 * Idea 23: al empezar cada ronda, el fuego se extiende a lo que arde de al lado (cajas,
 * puertas, maleza), se apaga a las tres rondas, y con lluvia no prende.
 */
function burnRound() {
    const context = getActiveBoardContext();
    const board = context.board;
    if (!board || !Array.isArray(board.hazards) || board.hazards.length === 0) return;
    const step = spreadFire({
        hazards: board.hazards,
        terrain: context.terrain,
        round: Number(combatEncounter.round) || 1,
        random: nextRandom,
        wet: boardVisibility().wet,
        outdoors: !isIndoors(board, hereLocation()),
        width: context.gridWidth,
        height: context.gridHeight,
    });
    if (step.lines.length === 0) return;
    board.hazards = step.hazards;
    board.terrain = step.terrain;
    persistBoardTerrain(board);
    // R6 + Oleada C3: si el fuego llega a un barril, revienta y deja superficie de fuego.
    const burntBarrels = step.burnt.filter(b => /barril/i.test(b.what));
    const blasts = explodeBarrels(burntBarrels);
    if (burntBarrels.length > 0) {
        const encAny = /** @type {any} */ (combatEncounter);
        encAny.surfaces = placeSurfacePatch(
            Array.isArray(encAny.surfaces) ? encAny.surfaces : [],
            burntBarrels.map(b => ({ x: Number(b.x) || 0, y: Number(b.y) || 0 })),
            'fuego',
            3,
        );
    }
    postCombatNarration(`[COMBAT] ${[...step.lines, ...blasts].join('\n')}`);
    renderLocationMapsPreview();
}

/**
 * R6: los jefes con fases (la P22): al bajar de la mitad, cambian una vez, y se dice.
 */
function bossPhases() {
    const band = [...getAliveEnemies()]
        .sort((a, b) => (Number(a.maxHp) || 0) - (Number(b.maxHp) || 0))
        .map(e => String(e.name).replace(/\s+\d+$/, ''));
    for (const enemy of getAliveEnemies()) {
        const phase = bossPhase({ enemy, band });
        if (!phase) continue;
        Object.assign(enemy, phase.patch);
        postCombatNarration(`👑 [COMBAT] ${phase.line}`);
        const livingHero = partyMembers.find(m => m && !m.dead && (Number(m.hp) || 0) > 0);
        if (livingHero) {
            const heroX = Number(livingHero.mapPosition?.gridX) || 0;
            const heroY = Number(livingHero.mapPosition?.gridY) || 0;
            const bossX = Number(enemy.gridX) || 0;
            const bossY = Number(enemy.gridY) || 0;
            const ctx = getActiveBoardContext();
            const shape = (enemy.role === 'lider' || enemy.role === 'bruto') ? 'line' : 'burst';
            const cells = buildTelegraphShape({
                shape,
                origin: { x: bossX, y: bossY },
                target: { x: heroX, y: heroY },
                radius: 1,
                length: 4,
                gridWidth: ctx.gridWidth || 14,
                gridHeight: ctx.gridHeight || 10,
            });
            const tg = createTelegraph({
                bossId: String(enemy.instanceId ?? enemy.name),
                name: shape === 'line' ? 'Embiste de fase' : 'Onda de fase',
                cells,
                damageDice: '3d6',
                damageType: 'Fire',
                saveAbility: 'dexterity',
                saveDc: 14,
                resolvesOnRound: (Number(combatEncounter.round) || 1) + 1,
            });
            const encAny = /** @type {any} */ (combatEncounter);
            encAny.telegraphs = [...(Array.isArray(encAny.telegraphs) ? encAny.telegraphs : []), tg];
            postCombatNarration(`⚠️ [COMBAT] ${enemy.name} telegrafía «${tg.name}» (${cells.length} casillas) para la ronda ${tg.resolvesOnRound}.`);
        }
        if (phase.summon.length > 0) {
            const board = getActiveBoardContext().board;
            if (board) {
                board.waves = [...(Array.isArray(board.waves) ? board.waves : []), {
                    round: Number(combatEncounter.round) || 1, names: phase.summon, x: Number(enemy.gridX) || 0, y: Number(enemy.gridY) || 0, tell: '',
                }];
                arriveWaves();
            }
        }
    }
    saveCombatState();
}

/**
 * M5.1: resuelve ataques telegrafiados y acciones de guarida (iniciativa 20) de jefes vivos.
 */
function runBossLairAndTelegraphs() {
    const encAny = /** @type {any} */ (combatEncounter);
    const round = Number(combatEncounter.round) || 1;
    const living = partyMembers.filter(m => m && !m.dead && (Number(m.hp) || 0) > 0);
    if (Array.isArray(encAny.telegraphs) && encAny.telegraphs.length > 0) {
        const res = resolveTelegraphs({
            telegraphs: encAny.telegraphs,
            round,
            combatants: living,
            random: nextRandom,
        });
        encAny.telegraphs = res.pending;
        for (const hit of res.hits) {
            postCombatNarration(hit.line);
            const fullDmg = Math.max(1, rollDiceDetailed(hit.telegraph.damageDice || '3d6', 6).total);
            for (const outcome of hit.outcomes ?? []) {
                const target = outcome.target;
                const dmg = outcome.saved ? Math.max(1, Math.floor(fullDmg / 2)) : fullDmg;
                target.hp = Math.max(0, (Number(target.hp) || 0) - dmg);
                const saveNote = outcome.saved ? ` (salva ${outcome.rollTotal} vs CD ${outcome.dc}: mitad)` : ` (falla ${outcome.rollTotal} vs CD ${outcome.dc})`;
                postCombatNarration(`💥 [COMBAT] ${target.name} recibe ${dmg} de daño por ${hit.telegraph.name}${saveNote}.`);
            }
        }
    }
    const hasBoss = getAliveEnemies().some(e => e.boss || /** @type {any} */ (e).legendary);
    if (hasBoss && round >= 2 && round % 2 === 0 && living.length > 0) {
        const biome = String(getActiveBoardContext().board?.biome || hereLocation()?.biome || 'cripta');
        const lair = pickLairAction({ biome, round, targets: living, random: () => rollDiceDetailed('1d100', 100).total / 100 });
        postCombatNarration(lair.line);
        if (lair.action?.damageDice && lair.target) {
            const dmg = Math.max(1, rollDiceDetailed(lair.action.damageDice, 6).total);
            lair.target.hp = Math.max(0, (Number(lair.target.hp) || 0) - dmg);
            postCombatNarration(`🏰 [GUARIDA] ${lair.target.name} recibe ${dmg} de daño (${lair.action.name}).`);
        }
    }
}

/**
 * R6: los refuerzos de un tablero (la P21). Una ronda antes se oyen (el aviso); en su ronda
 * llegan, junto a donde dice el tablero, y entran en la iniciativa.
 */
function arriveWaves() {
    const board = getActiveBoardContext().board;
    if (!board || !Array.isArray(board.waves) || board.waves.length === 0 || !combatEncounter.active) return;
    const round = Number(combatEncounter.round) || 1;
    const { terrain, gridWidth, gridHeight } = getActiveBoardContext();
    const busy = new Set([
        ...partyMembers.map(m => `${Number(m.mapPosition?.gridX) || 0},${Number(m.mapPosition?.gridY) || 0}`),
        ...combatEncounter.enemies.filter(e => (e.currentHp || 0) > 0).map(e => `${Number(e.gridX) || 0},${Number(e.gridY) || 0}`),
    ]);
    let changed = false;
    board.waves = board.waves.map((/** @type {any} */ wave) => {
        if (!wave || wave.done) return wave;
        if (Number(wave.round) - 1 === round && wave.tell && !wave.told) {
            postCombatNarration(`👂 [COMBAT] ${wave.tell}`);
            changed = true;
            return { ...wave, told: true };
        }
        if (Number(wave.round) > round) return wave;
        // Las casillas libres más cerca de por donde llegan.
        /** @type {Array<{x: number, y: number}>} */
        const cells = [];
        for (let r = 0; r <= 3 && cells.length < (wave.names?.length ?? 0); r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    const x = Number(wave.x) + dx;
                    const y = Number(wave.y) + dy;
                    if (cells.length >= (wave.names?.length ?? 0) || busy.has(`${x},${y}`) || !isPassable(terrain, x, y, gridWidth, gridHeight)) continue;
                    busy.add(`${x},${y}`);
                    cells.push({ x, y });
                }
            }
        }
        const arrived = instancesFromPlacements((wave.names ?? []).slice(0, cells.length).map((/** @type {string} */ name, /** @type {number} */ i) => ({ name, ...cells[i] })));
        if (arrived.length > 0) {
            combatEncounter.enemies = [...combatEncounter.enemies, ...arrived];
            /** @type {import('./combat-log.js').InitiativeRow[]} */
            const rows = [];
            for (const enemy of arrived) {
                const initiative = rollInitiative({ id: enemy.instanceId, name: enemy.name, dexterity: enemy.dexterity || 10, enemy: true }, rows);
                combatEncounter.turnOrder.push({ id: enemy.instanceId, name: enemy.name, initiative, isEnemy: true });
            }
            showInitiativeInOrder(rows, 'Llegan refuerzos');
            postCombatNarration(`⚠️ [COMBAT] Llegan refuerzos: ${arrived.map(e => e.name).join(', ')}.`);
        }
        changed = true;
        return { ...wave, done: true };
    });
    if (!changed) return;
    persistBoardTerrain(board);
    saveCombatState();
    renderLocationMapsPreview();
}

/**
 * J19: contar lo que ha hecho la magia al cambiar de turno o de ronda (una zona que quema, una
 * concentración que se pierde, una invocación que se va) y mirar si con eso se ha acabado la
 * pelea: una zona también tumba al último enemigo, o al último de los tuyos.
 *
 * @param {string[]} lines
 * @returns {boolean} Si la pelea se ha acabado aquí.
 */
function tellMagic(lines) {
    if (lines.length === 0) return false;
    postCombatNarration(`[COMBAT] ${lines.join('\n')}`);
    savePartyState();
    saveCombatState();
    renderPartyMembers();
    if (!combatEncounter.active || checkScenarioOutcome()) return true;
    if (getAliveEnemies().length === 0 && !judgeCurrentScenario()) {
        postCombatNarration('🏆 [COMBAT] Todos los enemigos han sido derrotados.');
        endCombat('victory');
        return true;
    }
    if (getLivingPartyMembers().length === 0) {
        if (everyoneOut(partyMembers.filter(m => !m.dead), combatEncounter.left)) {
            finishEscape('Los que quedaban dentro han caído; los que salieron, se salvan.');
            return true;
        }
        postCombatNarration('💀 [COMBAT] Todos los miembros del grupo han caido. Fin del combate.');
        endCombat('defeat');
        void sayPartyFallen();
        return true;
    }
    return false;
}

/**
 * @param {number} [depth] Cuántos turnos se han saltado ya porque la zona tumbó a quien empezaba.
 */
function advanceTurnIndex(depth = 0) {
    if (!combatEncounter.active || combatEncounter.turnOrder.length === 0) return null;

    // T2: si acaba el turno de alguien del grupo con una tregua pedida, ya la ha visto: sin
    // respuesta, el siguiente enemigo la da por rechazada.
    const ending = getCurrentTurnEntry();
    if (ending && !ending.isEnemy && /** @type {any} */ (combatEncounter).truce === 'pending') {
        /** @type {any} */ (combatEncounter).truceSeen = true;
    }
    // J19.6: al acabar su turno, lo que le hacen las zonas en las que se queda (la esfera
    // llameante quema al final del turno de quien está dentro).
    if (ending && tellMagic(turnEndMagic(ending))) return null;

    // Fase 3 (S7 + jefes épicos): acción legendaria al terminar el turno de un héroe.
    if (ending && !ending.isEnemy && combatEncounter.active) {
        for (const boss of getAliveEnemies()) {
            if (!isLegendaryBoss(boss)) continue;
            /** @type {any} */ (boss).legendaryPool ??= initLegendaryPool(boss);
            const picked = pickLegendaryAction({
                boss,
                pool: /** @type {any} */ (boss).legendaryPool,
                targets: getLivingPartyMembers(),
                random: nextRandom,
            });
            if (!picked) continue;
            /** @type {any} */ (boss).legendaryPool = picked.nextPool;
            stageLegendary({ boss, actionName: picked.action.name, text: picked.line });
            postCombatNarration(`👑 [LEGENDARIA] ${picked.line}`);
            if (picked.action.kind === 'attack' && picked.target) {
                postCombatNarration(resolveEnemyAttackOn(boss, picked.target));
            } else if (picked.action.kind === 'fear' && picked.target) {
                const saveRoll = rollDiceDetailed('1d20', 20).total + getAbilityModifier(Number(picked.target.wisdom) || 10);
                if (saveRoll < 14) {
                    const conds = Array.isArray(picked.target.activeConditions) ? picked.target.activeConditions : [];
                    if (!conds.includes('Frightened')) picked.target.activeConditions = [...conds, 'Frightened'];
                    postCombatNarration(`😨 ${picked.target.name} falla Sabiduría (${saveRoll} < 14) y queda asustado.`);
                } else {
                    postCombatNarration(`🛡️ ${picked.target.name} resiste el pavor (${saveRoll} ≥ 14).`);
                }
            }
            if (checkScenarioOutcome()) return null;
            break;
        }
    }

    // The machine owns the walk: it skips the fallen, wraps the order and counts the
    // round. This used to be a second implementation of the same thing, right here.
    const roundBefore = Number(combatEncounter.round) || 1;
    const advanced = advanceTurn(combatEncounter, entry => canTurnEntryAct(entry));

    if (advanced === combatEncounter) return null;   // nobody left who can act

    Object.assign(combatEncounter, advanced);
    // Lo que caduca cuando vuelve a tocarle a alguien: su esquivar, su destrabarse, su ayuda.
    const starting = getCurrentTurnEntry();
    if (starting) combatEncounter.maneuvers = startManeuverTurn(combatEncounter.maneuvers, String(starting.id));
    if (starting?.isEnemy) {
        const actingBoss = getEnemyByInstanceId(String(starting.id));
        if (actingBoss && isLegendaryBoss(actingBoss)) {
            /** @type {any} */ (actingBoss).legendaryPool = rechargeLegendary(/** @type {any} */ (actingBoss).legendaryPool ?? initLegendaryPool(actingBoss));
        }
    }
    // Idea 4: lo preparado dura hasta que vuelve a tocarle.
    if (starting) combatEncounter.readied = dropReadied(combatEncounter.readied, String(starting.id));
    saveCombatState();

    // Announced here rather than inside the machine, which stays pure and silent.
    if (combatEncounter.round > roundBefore) {
        postCombatNarration(`⏳ [COMBAT] Ronda ${combatEncounter.round}`);
        // Lo que una habilidad puso con duracion se va aqui, que es el unico sitio donde
        // el combate cuenta rondas.
        for (const line of expireTimedConditions()) postCombatNarration(line);
        // J19: y lo que caduca con la ronda: las zonas, las invocaciones y las concentraciones
        // que han llegado a su fin (y lo que dependía de ellas).
        if (tellMagic(roundMagic())) return null;

        // Y aqui tiran los que estan en el suelo. En 5e se tira "al empezar tu turno",
        // pero la maquina de turnos salta a quien no puede actuar, asi que el turno de un
        // caido no llega nunca: una vez por ronda es lo mismo y no pide reescribirla.
        for (const member of partyMembers) resolveDeathSave(member);

        // Ronda nueva, reacciones nuevas.
        setUsedReactions(new Set());
        // Idea 23 + Oleada C3: el tablero cambia mientras se pelea y las superficies avanzan 1 ronda.
        burnRound();
        const surfEnc = /** @type {any} */ (combatEncounter);
        if (Array.isArray(surfEnc.surfaces) && surfEnc.surfaces.length > 0) {
            surfEnc.surfaces = tickSurfaces(surfEnc.surfaces);
        }
        // R6: los refuerzos del tablero: se oyen una ronda antes, y llegan en la suya.
        arriveWaves();
        // R6: y los jefes que han bajado de la mitad cambian.
        bossPhases();
        runBossLairAndTelegraphs();
        // B6: reglas declarativas del tablero (`board.rules[]`).
        const activeBoard = getActiveBoardContext().board;
        if (Array.isArray(activeBoard?.rules) && activeBoard.rules.length > 0) {
            const evaled = evaluateBoardRules({
                rules: activeBoard.rules,
                round: Number(combatEncounter.round) || 1,
                trigger: 'round_start',
                fired: Array.isArray(/** @type {any} */ (combatEncounter).rulesFired) ? /** @type {any} */ (combatEncounter).rulesFired : [],
            });
            /** @type {any} */ (combatEncounter).rulesFired = evaled.fired;
            for (const eff of evaled.effects) {
                if (eff.line) postCombatNarration(`📜 [TABLERO] ${eff.line}`);
                if (eff.damage) {
                    const dmg = Math.max(1, rollDiceDetailed(eff.damage, 6).total);
                    for (const m of getLivingPartyMembers()) {
                        m.hp = Math.max(0, (Number(m.hp) || 0) - dmg);
                    }
                    postCombatNarration(`⚠️ [TABLERO] ${eff.kind}: el grupo recibe ${dmg} de daño${eff.damageType ? ` (${eff.damageType})` : ''}.`);
                }
            }
        }
        // A scenario won by the clock has no other moment to notice.
        if (checkScenarioOutcome()) return null;
        // E1.1: lo que tiene plazo, avisado una ronda antes.
        warnLastRound();
    }

    // J19.4, J19.6 y J19.7: al empezar su turno se le baja el Escudo, le saltan las zonas en
    // las que está, y quien se concentraba y ha caído, está incapacitado o recibió un golpe
    // (los enemigos) aguanta o lo pierde.
    const startingNow = getCurrentTurnEntry();
    if (startingNow && tellMagic(turnStartMagic(startingNow))) return null;
    // Si la zona le ha tumbado al empezar, su turno pasa al siguiente.
    if (startingNow && !canTurnEntryAct(startingNow) && depth < combatEncounter.turnOrder.length) {
        return advanceTurnIndex(depth + 1);
    }

    return getCurrentTurnEntry();
}

/** R3: cómo se dicen los estados que quitan el turno. */
export const CONDITION_WORDS = /** @type {Record<string, string>} */ ({
    Unconscious: 'dormido', Stunned: 'aturdido', Paralyzed: 'paralizado', Incapacitated: 'fuera de sí',
});

/**
 * La casilla que pide el tablero y que aún no se ha pisado: la de «llegar», o la salida
 * de quien se escolta (solo para él).
 *
 * @param {any} member
 * @returns {{x: number, y: number}|null}
 */
function objectiveCellFor(member) {
    const location = getCurrentWorldLocationMaps().find(l => l.name === currentLocationName);
    const board = getLocationBoards(location).find((/** @type {any} */ b) => b.name === currentBoardName);
    for (const objective of Array.isArray(board?.objectives) ? board.objectives : []) {
        const cell = objective?.cell;
        if (!cell || objective.optional || !Number.isFinite(Number(cell.x))) continue;
        if (objective.type === 'reach_cell' || (objective.type === 'escort' && String(objective.allyId) === String(member.id))) {
            return { x: Number(cell.x), y: Number(cell.y) };
        }
    }
    return null;
}

/**
 * E1.1: la casilla que el tablero pide defender y que nadie del grupo guarda, la más cercana; o
 * nada si ya está en una, si están todas guardadas o si no se llega.
 *
 * @param {any} member
 * @returns {{x: number, y: number}|null}
 */
function guardCellFor(member) {
    const held = heldCellsOf(getActiveBoardContext().board?.objectives);
    if (held.length === 0 || (Number(member?.hp) || 0) <= 0) return null;
    const here = partyCell(member);
    if (held.some(c => c.x === here.x && c.y === here.y)) return null;
    const { terrain, gridWidth, gridHeight } = getActiveBoardContext();
    const busy = new Set([
        ...partyMembers.filter(m => String(m.id) !== String(member.id) && (Number(m.hp) || 0) > 0 && !m.dead)
            .map(m => `${Number(m.mapPosition?.gridX) || 0},${Number(m.mapPosition?.gridY) || 0}`),
        ...getAliveEnemies().map(e => `${Number(e.gridX) || 0},${Number(e.gridY) || 0}`),
    ]);
    /** @type {{x: number, y: number, steps: number}|null} */
    let best = null;
    for (const cell of held) {
        if (busy.has(`${cell.x},${cell.y}`)) continue;
        const path = findPath(terrain, here.x, here.y, cell.x, cell.y, gridWidth, gridHeight, { occupied: busy });
        if (path && (!best || path.length < best.steps)) best = { x: cell.x, y: cell.y, steps: path.length };
    }
    return best ? { x: best.x, y: best.y } : null;
}

/**
 * E1.1: la salida del tablero a la que se llega antes, sin nadie encima (o la suya, si ya está).
 *
 * @param {any} member
 * @returns {{x: number, y: number}|null}
 */
function nearestExit(member) {
    const { terrain, gridWidth, gridHeight } = getActiveBoardContext();
    const from = partyCell(member);
    const taken = new Set([
        ...partyMembers.filter(m => String(m.id) !== String(member.id) && (Number(m.hp) || 0) > 0 && !hasLeft(combatEncounter.left, m.id))
            .map(m => `${Number(m.mapPosition?.gridX) || 0},${Number(m.mapPosition?.gridY) || 0}`),
        ...getAliveEnemies().map(e => `${Number(e.gridX) || 0},${Number(e.gridY) || 0}`),
    ]);
    /** @type {{x: number, y: number, steps: number}|null} */
    let best = null;
    for (const cell of exitCells(terrain)) {
        if (cell.x === from.x && cell.y === from.y) return cell;
        if (taken.has(`${cell.x},${cell.y}`)) continue;
        const path = findPath(terrain, from.x, from.y, cell.x, cell.y, gridWidth, gridHeight, { occupied: taken });
        if (path && (!best || path.length < best.steps)) best = { x: cell.x, y: cell.y, steps: path.length };
    }
    return best ? { x: best.x, y: best.y } : null;
}

/**
 * M4: el cofre que guarda el tesoro que pide el tablero, si aún no se ha sacado: el más
 * cercano, y la casilla libre a su lado por la que se llega antes. `at`: ya está al lado.
 *
 * @param {any} member
 * @returns {{x: number, y: number, at: boolean, beside: {x: number, y: number}|null}|null}
 */
function chestToOpen(member) {
    const { board, terrain, gridWidth, gridHeight } = getActiveBoardContext();
    if (!board || !treasureInChest(board.objectives, collectedHere(board))) return null;
    const from = { x: Number(member.mapPosition?.gridX) || 0, y: Number(member.mapPosition?.gridY) || 0 };
    const taken = new Set(partyMembers.filter(m => Number(m.id) !== Number(member.id) && (Number(m.hp) || 0) > 0)
        .map(m => `${Number(m.mapPosition?.gridX) || 0},${Number(m.mapPosition?.gridY) || 0}`));
    /** @type {{x: number, y: number, at: boolean, beside: {x: number, y: number}|null, steps: number}|null} */
    let best = null;
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            if (getCell(terrain, x, y).type !== 'chest') continue;
            if (Math.max(Math.abs(x - from.x), Math.abs(y - from.y)) <= 1) return { x, y, at: true, beside: null };
            for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
                const nx = x + dx;
                const ny = y + dy;
                if (!isPassable(terrain, nx, ny, gridWidth, gridHeight) || taken.has(`${nx},${ny}`)) continue;
                const path = findPath(terrain, from.x, from.y, nx, ny, gridWidth, gridHeight, { occupied: taken });
                if (path && (!best || path.length < best.steps)) best = { x, y, at: false, beside: { x: nx, y: ny }, steps: path.length };
            }
        }
    }
    return best;
}

/**
 * Andar hacia la casilla del objetivo, por donde se pueda y hasta donde den los pies.
 *
 * @param {any} member
 * @param {{x: number, y: number}} goal
 * @returns {string}
 */
function walkTowardObjective(member, goal) {
    const { terrain, gridWidth, gridHeight } = getActiveBoardContext();
    const from = { x: Number(member.mapPosition?.gridX) || 0, y: Number(member.mapPosition?.gridY) || 0 };
    const said = `[COMBAT] ${member.name}: no queda nadie, así que va a lo que pide el tablero, (${goal.x + 1}, ${goal.y + 1}).`;
    if (from.x === goal.x && from.y === goal.y) return said;
    const occupied = new Set(partyMembers
        .filter(m => Number(m.id) !== Number(member.id) && (Number(m.hp) || 0) > 0 && !hasLeft(combatEncounter.left, m.id))
        .map(m => `${Number(m.mapPosition?.gridX) || 0},${Number(m.mapPosition?.gridY) || 0}`));
    // E1.1: huyendo hacia la salida aún quedan enemigos en pie: tampoco se pasa por encima de ellos.
    for (const enemy of getAliveEnemies()) occupied.add(`${Number(enemy.gridX) || 0},${Number(enemy.gridY) || 0}`);
    const path = findPath(terrain, from.x, from.y, goal.x, goal.y, gridWidth, gridHeight, { occupied });
    if (!path || path.length < 2) return `[COMBAT] ${member.name} no encuentra por dónde llegar a (${goal.x + 1}, ${goal.y + 1}).`;
    const feet = getRemainingMovementFeet(member);
    // Lo más lejos del camino que se alcanza este turno, sin pasarse de pies.
    let stop = null;
    for (let i = 1; i < path.length; i++) {
        if (getPathCost(terrain, path.slice(0, i + 1)) * 5 > feet) break;
        if (getDistanceInFeet(from.x, from.y, path[i].x, path[i].y) > feet) break;
        stop = path[i];
    }
    if (stop) handlePlayerCombatMove(`${stop.x + 1},${stop.y + 1}`);
    return said;
}

/**
 * El turno de un companero que se lleva solo.
 *
 * Decide con **su propia maquina** (`ally-ai.js`), no con la de los enemigos: una IA que
 * vale para un goblin no vale para alguien a quien le tienes carino. Sigue la postura que
 * le has puesto en su ficha, no sale del alcance de nadie andando y se retira malherido.
 * Lo que decide lo aplica **por los mismos caminos que usarias tu**: mover cuesta pies,
 * atacar gasta la accion y tira contra la misma CA.
 *
 * @param {any} entry
 * @returns {string}
 */
export function resolveAllyTurnAction(entry) {
    // J19.5: también la invocación que va sola (o que le has dejado al juego, J7.3).
    const member = getPartyMemberByTurnEntry(entry);
    if (!member) return '';
    const out = cannotAct(member.activeConditions);
    if (out && (Number(member.hp) || 0) > 0) return `💤 [COMBAT] ${member.name} no puede actuar (${CONDITION_WORDS[out] ?? out}): pierde el turno.`;
    // E1.1: quien se protege en el tablero no pelea: se agacha y se cubre (Esquivar, 5e).
    if (/** @type {any} */ (member).boardWard) {
        combatEncounter.maneuvers = recordManeuver(combatEncounter.maneuvers, 'esquivar', String(member.id));
        saveCombatState();
        return `🛡️ [COMBAT] ${member.name} se agacha y se cubre como puede: quien le ataque, con desventaja.`;
    }
    // E1.1: si el tablero se gana saliendo, quien va solo corre a la salida en vez de pelear.
    const escapeTo = wantsEscape(getActiveBoardContext().board?.objectives) ? nearestExit(member) : null;
    if (escapeTo) {
        // Con un tesoro que sacar antes de irse (la gema de la choza), primero el cofre: salir
        // todos sin él es perder el tablero.
        const chest = chestToOpen(member);
        if (chest?.at) {
            openChest(getActiveBoardContext().board, chest.x, chest.y);
            return `[COMBAT] ${member.name} abre el cofre que buscabais.`;
        }
        if (chest?.beside) {
            walkTowardObjective(member, chest.beside);
            return `[COMBAT] ${member.name} va a por el cofre (${chest.x + 1}, ${chest.y + 1}).`;
        }
        const here = partyCell(member);
        if (here.x === escapeTo.x && here.y === escapeTo.y) {
            leaveThroughExit(member);
            return '';
        }
        walkTowardObjective(member, escapeTo);
        return `[COMBAT] ${member.name} corre hacia la salida (${escapeTo.x + 1}, ${escapeTo.y + 1}).`;
    }
    // E1.1: si el tablero pide defender unas casillas (la puerta), quien va solo se pone en la que
    // nadie guarda, y desde ahí pelea como siempre.
    const guard = guardCellFor(member);
    if (guard) walkTowardObjective(member, guard);

    const living = combatEncounter.enemies.filter((/** @type {any} */ e) => (Number(e.currentHp) || 0) > 0);
    if (living.length === 0) {
        // Sin nadie en pie, queda lo que pide el tablero: llegar a una casilla, o llevar a
        // quien se escolta. Antes se quedaba quieto y la pelea no se acababa nunca.
        const goal = objectiveCellFor(member);
        if (goal) return walkTowardObjective(member, goal);
        // M4: y si lo que falta es un tesoro, está en un cofre: ir a su lado y abrirlo.
        const chest = chestToOpen(member);
        if (chest?.at) {
            openChest(getActiveBoardContext().board, chest.x, chest.y);
            return `[COMBAT] ${member.name} abre el cofre que buscabais.`;
        }
        if (chest?.beside) return walkTowardObjective(member, chest.beside);
        return `[COMBAT] ${member.name} baja el arma: no queda nadie.`;
    }

    const { terrain, gridWidth, gridHeight } = getActiveBoardContext();
    const cellOf = (/** @type {any} */ m) => ({
        gridX: Number(m.mapPosition?.gridX) || 0,
        gridY: Number(m.mapPosition?.gridY) || 0,
    });

    // Su postura la eliges tu, en su ficha. Sin elegir, se queda a tu lado: el valor
    // por defecto de antes era cargar, y eso no lo habia decidido nadie.
    const stance = stanceOf(member);
    // Una invocación se queda al lado de quien la llamó; los demás, al tuyo.
    const caster = member.summon ? partyMembers.find(m => String(m.id) === String(member.casterId)) : null;
    const yours = caster ?? partyMembers[0];
    const leader = yours && String(yours.id) !== String(member.id) && (Number(yours.hp) || 0) > 0
        ? cellOf(yours) : null;

    // Tanda 12: malherido y con una poción, se la bebe antes de decidir (acción adicional).
    allyBeforeTurn2024(member);
    // Tanda 16: si uno de los suyos se desangra y es bastante seguro, va a su lado y le atiende.
    if (allyRescue2024(member)) return '';
    // E3.3: si sabe Arma elemental y compensa, imbuye el arma de quien tiene al lado.
    if (allyImbue(member)) return '';

    const plan = planAllyTurn({
        actor: {
            id: String(member.id),
            name: String(member.name),
            ...cellOf(member),
            currentHp: Number(member.hp) || 0,
            maxHp: Number(member.maxHp) || 1,
            // J19: con lo que le han echado encima (Acelerado, Ralentizado…). Tanda 12: lo que le
            // queda, que levantarse del suelo ya le ha costado la mitad; con todo, el paso no le llegaba.
            speedFeet: getRemainingMovementFeet(member),
            // Su arma de verdad: un arquero que se queda atras tiene que poder disparar.
            attackRangeFeet: getAttackRangeFeet(member),
            // E3.1: un pícaro con arma sutil o de lejos busca dónde meter su furtivo.
            sneak: isRogue(member) && isSneakWeapon(weaponOf(member)),
        },
        leader,
        enemies: living.map((/** @type {any} */ e) => ({
            id: String(e.instanceId),
            gridX: Number(e.gridX) || 0,
            gridY: Number(e.gridY) || 0,
            currentHp: Number(e.currentHp) || 0,
            maxHp: Number(e.maxHp) || 1,
            reachFeet: Number(e.attackRangeFeet) || 5,
            boss: Boolean(e.boss),
            // E3.1: lo que le da ventaja contra él: en el suelo, o con la guardia abierta.
            prone: (Array.isArray(e.activeConditions) ? e.activeConditions : []).includes('Prone'),
            helped: readManeuvers(combatEncounter.maneuvers).helped.some(h => h.targetId === String(e.instanceId)),
        })),
        allies: [...partyMembers, ...livingSummons()]
            .filter(m => Number(m.id) !== Number(member.id) && (Number(m.hp) || 0) > 0)
            .map(m => ({ id: String(m.id), ...cellOf(m) })),
        stance,
        // Idea 35: a quien prefiere, de su ficha.
        prefer: String(member.prefer || DEFAULT_PREFERENCE),
        terrain,
        gridWidth,
        gridHeight,
    });

    /** @type {string[]} */
    const lines = [`[COMBAT] ${member.name} (${STANCES[/** @type {keyof typeof STANCES} */ (stance)].label.toLowerCase()}) decide por su cuenta: ${plan.rationale}`];

    // Destrabarse va **antes** de moverse: es lo que le deja irse sin pagar el golpe.
    if (plan.action === 'disengage') performManeuver('destrabarse');

    const here = cellOf(member);
    if (plan.destination && (plan.destination.x !== here.gridX || plan.destination.y !== here.gridY)) {
        // Se mueve por la puerta de siempre: cuenta los pies y paga los ataques de
        // oportunidad igual que si lo arrastraras tu.
        handlePlayerCombatMove(`${plan.destination.x + 1},${plan.destination.y + 1}`);
    }

    if (plan.action === 'dodge') performManeuver('esquivar');

    // Tanda 12: lo de 2024 que le sale mejor que el golpe (dar una poción, empujar al vacío,
    // ayudar, ocultarse), con las funciones de la barra (`ally-turn-2024.js`).
    if (allyInstead2024(member, plan)) return lines.join('\n');

    // Lo que no pega (un familiar), no pega: se queda al lado de quien lo llamó.
    if (plan.action === 'attack' && plan.targetId != null && !(member.summon && member.attacks === false)) {
        const target = living.find((/** @type {any} */ e) => String(e.instanceId) === String(plan.targetId));
        // E3.4: con vínculo, lo suyo (su golpe definitivo o su jugada del rango 7) en vez del golpe.
        const bonded = Boolean(target) && allyBondPlay(member, target);
        if (target && !bonded) handlePlayerCombatAttack(String(target.name));
        // Tanda 12: con un arma ligera en cada mano, también la otra.
        if (target && !bonded) allyAfterAttack2024(member, target);
    }

    return lines.join('\n');
}

/**
 * J7.3 y D-J32: quién mueve a alguien en combate, «Lo muevo yo» o «Que lo lleve el juego».
 * Un compañero, desde el vínculo de amigo (5), en los dos modos de campaña; una invocación, si
 * puedes llevar a quien la llamó. Vale también a mitad de pelea: si le toca ahora y se lo
 * devuelves al juego, juega su turno solo en ese momento.
 *
 * @param {any} member Del grupo, o una invocación.
 * @param {'player'|'engine'} control
 * @returns {boolean} Si ha cambiado.
 */
export function chooseControl(member, control) {
    if (!member || !canChooseControl(member)) return false;
    if (controlOf(member) === control) return false;
    if (!setControl(member, control)) return false;
    savePartyState();
    if (combatEncounter.active) saveCombatState();
    const label = CONTROL_LABELS[control];
    toastr.info(control === 'player' ? `${member.name}: lo mueves tú en combate.` : `${member.name}: lo lleva el juego en combate.`, label);
    const entry = getCurrentTurnEntry();
    if (combatEncounter.active && entry && !entry.isEnemy && String(entry.id) === String(member.id) && control === 'engine') {
        setCombatBoardSelection({ tokenId: null, boardName: '', locationName: '' });
        runCombatTurnLoop(true);
    }
    renderPartyMembers();
    renderLocationMapsPreview();
    return true;
}

/**
 * `chooseControl` por el id de ficha: del grupo o una invocación en pie.
 *
 * @param {string|number} id
 * @param {'player'|'engine'} control
 * @returns {boolean}
 */
export function chooseControlOf(id, control) {
    const member = partyMembers.find(m => String(m.id) === String(id))
        ?? (combatEncounter.active ? livingSummons().find(s => String(s.id) === String(id)) : null);
    return member ? chooseControl(member, control) : false;
}

/**
 * Cambiar el control de toda la escuadra de golpe (Modo Manager o Todo Manual).
 *
 * @param {'player'|'engine'} control
 * @returns {boolean}
 */
export function chooseAllPartyControl(control) {
    if (!['player', 'engine'].includes(control)) return false;
    const living = partyMembers.filter(m => !m.dead);
    let changed = false;
    for (const member of living) {
        if (canChooseControl(member) && controlOf(member) !== control) {
            setControl(member, control);
            changed = true;
        }
    }
    if (combatEncounter.active) {
        const summons = livingSummons();
        for (const summon of summons) {
            if (canChooseControl(summon) && controlOf(summon) !== control) {
                setControl(summon, control);
                changed = true;
            }
        }
    }
    if (!changed) return false;
    savePartyState();
    if (combatEncounter.active) saveCombatState();

    if (control === 'engine') {
        toastr.info('Modo Manager activado: la escuadra combatirá con su IA aliada.', '🛡️ Modo Manager');
    } else {
        toastr.info('Modo Manual activado: controlas los turnos de la escuadra.', '⚔️ Todo Manual');
    }

    const entry = getCurrentTurnEntry();
    if (combatEncounter.active && entry && !entry.isEnemy && control === 'engine') {
        setCombatBoardSelection({ tokenId: null, boardName: '', locationName: '' });
        runCombatTurnLoop(true);
    }
    renderPartyMembers();
    renderLocationMapsPreview();
    return true;
}

/**
 * Quién se puede elegir que lo muevas tú o el juego ahora mismo: cualquier miembro en pie
 * y las invocaciones que se dejan llevar. Con su lado de ahora.
 *
 * @returns {Array<{id: string, name: string, summon: boolean, control: 'player'|'engine'}>}
 */
export function controlChoices() {
    const people = partyMembers.filter(m => !m.dead);
    const summons = combatEncounter.active ? livingSummons() : [];
    return [...people, ...summons]
        .filter(m => canChooseControl(m))
        .map(m => ({ id: String(m.id), name: String(m.name), summon: Boolean(m.summon), control: controlOf(m) }));
}

export function runCombatTurnLoop(includeCurrent = true) {
    if (!combatEncounter.active || combatEncounter.turnOrder.length === 0) return null;
    // J9.1: sin nadie del grupo en pie no hay turno que esperar: se pierde, y no se queda
    // la pelea en el turno de los enemigos para siempre.
    if (getLivingPartyMembers().length === 0) {
        if (everyoneOut(partyMembers.filter(m => !m.dead), combatEncounter.left)) {
            finishEscape('Los que quedaban dentro han caído; los que salieron, se salvan.');
            return null;
        }
        postCombatNarration('💀 [COMBAT] No queda nadie del grupo en pie. Fin del combate.');
        endCombat('defeat');
        void sayPartyFallen();
        return null;
    }

    let entry = includeCurrent ? getCurrentTurnEntry() : advanceTurnIndex();
    if (!entry || !canTurnEntryAct(entry)) {
        entry = advanceTurnIndex();
    }

    let safety = 0;
    while (entry && combatEncounter.active
        && (entry.isEnemy || actsOnItsOwn(entry))
        && safety < combatEncounter.turnOrder.length + 1) {
        announceTurnInChat(entry);
        const actionLog = entry.isEnemy ? resolveEnemyTurnAction(entry) : resolveAllyTurnAction(entry);
        postCombatNarration(actionLog);

        if (!getLivingPartyMembers().length) {
            // B2: si alguien salió antes, los de dentro han caído pero los de fuera se salvan.
            if (everyoneOut(partyMembers.filter(m => !m.dead), combatEncounter.left)) {
                finishEscape('Los que quedaban dentro han caído; los que salieron, se salvan.');
                return null;
            }
            postCombatNarration('💀 [COMBAT] Todos los miembros del grupo han caido. Fin del combate.');
            endCombat('defeat');
            void sayPartyFallen();
            return null;
        }

        entry = advanceTurnIndex();
        safety += 1;
    }

    if (entry && combatEncounter.active) {
        announceTurnInChat(entry);
        teachTurn(entry);
    }

    return entry;
}

/**
 * J2.2: lo que se aprende en tu turno, la primera vez: a andar y, si hay alguien a tu
 * alcance, a atacar. Solo si el turno lo juegas tú: el de un compañero que va solo no enseña.
 *
 * @param {import('../dnd-system.js').TurnEntry|null} entry
 */
function teachTurn(entry) {
    if (!entry || entry.isEnemy || actsOnItsOwn(entry)) return;
    const member = getPartyMemberByTurnEntry(entry);
    if (!member) return;
    showTip('move');
    if (getAttackableEnemiesForMember(member).length > 0) showTip('attack');
}

/**
 * Convierte lo que el libro dibujo en el tablero en enemigos de verdad.
 *
 * Es el ritmo de una mazmorra de Gloomhaven: el siguiente combate llega cuando **tu**
 * abres la puerta, no cuando se carga el mapa. Aparecen donde el libro los dibujo, con
 * los numeros de su plantilla; una colocacion sin plantilla se salta y se avisa.
 *
 * @param {Array<{name: string, x: number, y: number}>} placements
 * @returns {import('../dnd-system.js').EnemyInstance[]}
 */
export function instancesFromPlacements(placements) {
    const templates = getCurrentWorldEnemies();
    // J4.6: un tablero escrito para otro nivel se ajusta al grupo. Al empezar la pelea, con
    // un esbirro de más o de menos; lo que llega después (una sala, un refuerzo), solo con
    // sus números.
    const level = levelAdjustHere();
    const drawn = level && !combatEncounter.active ? levelPlacements(placements, level, templates) : placements;
    /** @type {import('../dnd-system.js').EnemyInstance[]} */
    const instances = [];

    for (const placement of drawn) {
        const template = templates.find(e => String(e.name).toLowerCase() === String(placement.name).toLowerCase());
        if (!template) {
            console.warn('[party] placement with no template', placement);
            continue;
        }
        const already = combatEncounter.enemies.filter(e => e.name.startsWith(template.name)).length
            + instances.filter(e => e.name.startsWith(template.name)).length;
        // R7: la némesis vuelve más fuerte, y lo dice.
        const nemesis = /** @type {any} */ (placement).nemesis ? readNemeses(chat_metadata?.[NEMESES_KEY]).find(n => n.id === /** @type {any} */ (placement).nemesis && !n.gone) : null;
        const back = nemesis ? comeback(nemesis) : null;
        if (back) {
            postCombatNarration(back.line.replace(/^😈 /u, '😈 [NEMESIS] '));
            void postForModel(back.forModel);
        }
        instances.push({
            ...(back ? { nemesis: /** @type {any} */ (nemesis).id } : {}),
            instanceId: generateEnemyInstanceId(),
            templateId: template.id,
            name: already > 0 ? `${template.name} ${already + 1}` : template.name,
            avatar: template.avatar,
            // Idea 24: el jefe que marca el bestiario del paquete (o la casilla del tablero) lo
            // es también aquí; antes solo lo era si se llamaba con `/fight`, y un tablero escrito
            // perdía sus fases de jefe y su contestar una vez por ronda.
            boss: Boolean(/** @type {any} */ (placement).boss || /** @type {any} */ (template).boss),
            currentHp: Math.round(template.maxHp * (back?.hpFactor ?? 1)),
            maxHp: Math.round(template.maxHp * (back?.hpFactor ?? 1)),
            armorClass: template.armorClass,
            strength: template.strength,
            dexterity: template.dexterity,
            constitution: template.constitution,
            intelligence: template.intelligence,
            wisdom: template.wisdom,
            charisma: template.charisma,
            speed: template.speed,
            cr: template.cr,
            // Sin esto, todos peleaban como agresivos de cuerpo a cuerpo: el arquero del
            // mundo bajaba a dar punetazos.
            profile: /** @type {any} */ (template).profile,
            attackRangeFeet: /** @type {any} */ (template).attackRangeFeet,
            abilities: /** @type {any} */ (template).abilities,
            // J19.12: la bruja que lanza conjuros de verdad, con sus espacios (`enemy-spells.js`).
            ...(/** @type {any} */ (template).spellcasting ? { spellcasting: /** @type {any} */ (template).spellcasting } : {}),
            // Lo que resiste y si se regenera (`combat/monster-traits.js`).
            ...traitsOf(template),
            gridX: placement.x,
            gridY: placement.y,
        });
    }

    if (level) for (const enemy of instances) Object.assign(enemy, adjustEnemy(enemy, level.adjustment));
    return instances;
}

/**
 * J4.6: cuánto se aparta el grupo de lo que pide el tablero abierto. Solo en los tableros
 * escritos de una campaña del tablón: los de los encargos ya salen a la medida del grupo
 * (el presupuesto del R6), y ajustarlos otra vez sería contarlo dos veces.
 *
 * @returns {{adjustment: import('../game-engine/combat/level-adjust.js').LevelAdjustment, band: {low: number, high: number}, level: number, size: number}|null}
 */
function levelAdjustHere() {
    const board = getActiveBoardContext().board;
    if (!lastLevelPlan || !board) return null;
    const name = String(board.name ?? '');
    if (!board.packBoardId && !lastLevelPlan.actOf[name.toLowerCase()]) return null;
    const { level, size } = partyLevelOf(partyMembers);
    if (size === 0) return null;
    const band = boardBand(lastLevelPlan, name);
    const adjustment = levelAdjustment(levelGap(level, band));
    // J12.6: también cuando el nivel cuadra pero el grupo no es de los que pide el tablero.
    return adjustment.steps === 0 && size === WRITTEN_PARTY_SIZE ? null : { adjustment, band, level, size };
}

/**
 * J4.6: los que salen al empezar, con un esbirro de más o de menos. Se dice la primera vez
 * (y otra si el grupo pasa al otro lado del tramo), y cada vez que sale uno de más o de menos:
 * si no, el lobo que no estaba en el tablero parecería un error.
 *
 * @param {Array<{name: string, x: number, y: number}>} placements
 * @param {NonNullable<ReturnType<typeof levelAdjustHere>>} level
 * @param {any[]} templates
 * @returns {Array<{name: string, x: number, y: number}>}
 */
function levelPlacements(placements, level, templates) {
    const { terrain, gridWidth, gridHeight, board } = getActiveBoardContext();
    const result = adjustPlacements({
        placements, adjustment: level.adjustment, bestiary: templates,
        partyLevel: level.level, partySize: level.size, band: level.band,
        terrain, gridWidth, gridHeight,
        // Donde está el grupo y donde espera el resto del tablero.
        taken: [
            ...partyMembers.map(m => ({ x: Number(m.mapPosition?.gridX) || 0, y: Number(m.mapPosition?.gridY) || 0 })),
            ...(Array.isArray(board?.enemyPlacements) ? board.enemyPlacements : []),
        ],
    });
    const side = level.adjustment.steps > 0 ? 'up' : 'down';
    if (level.adjustment.steps !== 0 && chat_metadata && chat_metadata[LEVEL_SAID_KEY] !== side) {
        chat_metadata[LEVEL_SAID_KEY] = side;
        const note = levelNote(level);
        postCombatNarration(`⚖️ [COMBAT] ${note}`);
        toastr.info(note, 'El nivel de la campaña', { timeOut: 9000 });
    }
    // J12.6: y por cuántos sois: el tablero está escrito para cuatro, como en D&D (D-J56). Lo de más o de menos se
    // dice una vez, con lo que queda al final (`adjustmentNotes`).
    const sized = adjustForSize({
        placements: result.placements, partySize: level.size, partyLevel: level.level, bestiary: templates,
        terrain, gridWidth, gridHeight,
        taken: [
            ...partyMembers.map(m => ({ x: Number(m.mapPosition?.gridX) || 0, y: Number(m.mapPosition?.gridY) || 0 })),
            ...(Array.isArray(board?.enemyPlacements) ? board.enemyPlacements : []),
        ],
    });
    for (const note of adjustmentNotes({ level: result, size: sized, partySize: level.size })) postCombatNarration(`⚖️ [COMBAT] ${note}`);
    return sized.placements;
}

/**
 * Despierta a lo que duerme en una sala recien revelada.
 *
 * @param {any} board El tablero abierto.
 * @param {any} room La sala que se acaba de revelar.
 * @returns {number} Cuantos han despertado.
 */
export function wakeRoomEnemies(board, room) {
    const inRoom = enemiesInRoom(room, board?.enemyPlacements ?? []);
    if (inRoom.length === 0) return 0;
    // Tanda 22 (H17): sin pelea en marcha, los que ya se veían en el tablero entran con la sala. Al
    // abrir la puerta del fondo de la taberna antes de que saliera la pelea, peleaba solo el zombi
    // de la sala; la bruja, a la vista, no entraba nunca, y la pelea no se acababa.
    const same = (/** @type {any} */ a, /** @type {any} */ b) => a.name === b.name && Number(a.x) === Number(b.x) && Number(a.y) === Number(b.y);
    const inSight = !combatEncounter.active && lastWaiting.board === currentBoardName
        ? lastWaiting.placements.filter(p => !inRoom.some(q => same(p, q)))
        : [];
    const placements = [...inRoom, ...inSight];
    // Tanda 10: sin pelea en marcha es una emboscada: antes de la iniciativa, el grupo se coloca
    // alrededor de donde está (`fight-entry.js`), sin decisión previa.
    if (!combatEncounter.active && beginAmbushPlacement(placements)) return placements.length;

    const woken = instancesFromPlacements(placements);
    if (woken.length === 0) return 0;

    const names = woken.map(e => `${e.name} (${e.gridX + 1}, ${e.gridY + 1})`).join(', ');

    if (!combatEncounter.active) {
        // Nadie peleaba: la sala abre su propio combate.
        postCombatNarration(`[COMBAT] Se despierta lo que dormia en la sala: ${names}.`);
        beginEncounterWith(woken);
        showInitiativeBanner(woken.map(e => e.name));
        return woken.length;
    } else {
        combatEncounter.enemies = [...combatEncounter.enemies, ...woken];
        /** @type {import('./combat-log.js').InitiativeRow[]} */
        const rows = [];
        for (const enemy of woken) {
            const initiative = rollInitiative({ id: enemy.instanceId, name: enemy.name, dexterity: enemy.dexterity || 10, enemy: true }, rows);
            combatEncounter.turnOrder.push({ id: enemy.instanceId, name: enemy.name, initiative, isEnemy: true });
        }
        saveCombatState();
        showInitiativeInOrder(rows, 'Se despierta la sala');
    }

    postCombatNarration(`⚠️ [COMBAT] Se despierta lo que dormia en la sala: ${names}.`);
    showInitiativeBanner(woken.map(e => e.name));
    return woken.length;
}

/**
 * E1.1: quien hay que proteger en este tablero (`ward`), en él y de vuestro lado mientras dura
 * la pelea: un invitado que no pelea (se cubre en su turno) y se va al acabarla.
 *
 * @param {any} board El tablero abierto.
 */
function joinBoardWard(board) {
    // D-J66: con `if`, solo si se eligió que viniera.
    const ward = wardHere(board, sceneChoices());
    const name = String(ward?.name ?? '').trim();
    // Si ya va con el grupo (Ireena, una vez reclutada), se protege a la del grupo.
    if (!name || partyMembers.some(m => /** @type {any} */ (m).boardWard === board.name || (!m.dead && String(m.name).toLowerCase() === name.toLowerCase()))) return;
    const guest = guestMember({
        id: Date.now(), name, kind: 'ward', contractId: `tablero:${board.name}`,
        level: Number(partyMembers[0]?.level) || 1, base: partyMembers[0], stats: { gender: String(ward.gender ?? '') },
    });
    if (Number(ward.hp) > 0) {
        guest.hp = Math.floor(Number(ward.hp));
        guest.maxHp = guest.hp;
    }
    guest.boardWard = String(board.name);
    guest.control = 'engine';
    guest.mapPosition = { locationName: currentLocationName, gridX: Number(ward.x) || 0, gridY: Number(ward.y) || 0 };
    partyMembers.push(guest);
    savePartyState();
    renderPartyMembers();
    postCombatNarration(`🛡️ [COMBAT] ${name} está en medio y no sabe pelear: que no caiga.`);
}

/**
 * E1.1: al acabar la pelea, quien se protegía en el tablero se queda en él y deja el grupo.
 *
 * @param {string} reason Cómo ha acabado la pelea.
 */
function boardWardsLeave(reason) {
    const wards = partyMembers.filter(m => /** @type {any} */ (m).boardWard);
    if (wards.length === 0) return;
    // D-J66: quien cae se recuerda: la escena siguiente lo sabe.
    const fallen = wards.filter(m => m.dead || (Number(m.hp) || 0) <= 0).map(m => fallenChoice(m.name));
    if (fallen.length > 0) noteSceneChoices(fallen);
    for (const contract of new Set(wards.map(m => String(m.guest?.contractId ?? '')))) {
        dismissGuests(contract, reason === 'victory' ? 'cumplido' : 'perdido');
    }
}

/**
 * E1.1: los que dormían en el tablero abierto, despiertos ya (y apuntado, para «sin despertar a
 * nadie»). Lo guarda el tablero.
 *
 * @returns {boolean} Si había alguno dormido.
 */
function wakeBoardSleepers() {
    const board = getActiveBoardContext().board;
    if (!board || sleepersOf(board.enemyPlacements).length === 0) return false;
    board.enemyPlacements = wakeAll(board.enemyPlacements);
    board.awakened = true;
    persistBoardTerrain(board);
    return true;
}

/**
 * E1.1: quien se mueve fuera de combate cerca de los que duermen tira Sigilo contra su
 * Percepción pasiva (−5, dormidos). Una tirada por cada uno que se ha movido, comparada con
 * cada uno de los que oyen. Si alguno se despierta, despiertan todos y empieza la pelea: ellos
 * primero, que os han pillado.
 *
 * @param {any[]} movers Los del grupo que acaban de moverse.
 * @returns {boolean} Si se ha despertado alguien.
 */
export function sneakPastSleepers(movers) {
    if (combatEncounter.active || !currentBoardName || isBoardWon(currentLocationName, currentBoardName)) return false;
    const board = getActiveBoardContext().board;
    const sleeping = sleepersOf(board?.enemyPlacements);
    if (!board || sleeping.length === 0) return false;
    const templates = getCurrentWorldEnemies();
    const listenersOf = (/** @type {any[]} */ list) => list.map(s => ({
        name: String(s.name),
        dc: sleeperDC(templates.find(t => String(t.name).toLowerCase() === String(s.name).toLowerCase())),
    }));
    /** @type {string[]} */
    const lines = [];
    let woke = false;
    for (const member of movers.filter(m => m && !m.dead && (Number(m.hp) || 0) > 0)) {
        const near = sleepersNear(sleeping, partyCell(member));
        if (near.length === 0) continue;
        const armour = equippedIn(member, 'body');
        const result = sneakPast({
            who: String(member.name),
            modifier: skillModifier(member, 'stealth').modifier,
            listeners: listenersOf(near),
            rollD20: () => rollDiceDetailed('1d20', 20).total,
            clumsy: Boolean(armour?.stealthDisadvantage) || String(armour?.dexMode ?? '') === 'none',
        });
        lines.push(result.line);
        if (result.woke.length > 0) {
            woke = true;
            break;
        }
    }
    if (lines.length > 0) postCombatNarration(`[TABLERO] ${lines.join('\n')}`);
    if (!woke) return false;
    toastr.warning('Os han oído: se despiertan y van a por vosotros.', '¡Despiertos!', { timeOut: 9000 });
    wakeBoardSleepers();
    startWaitingFight(sleeping.map(s => ({ name: String(s.name), x: Number(s.x) || 0, y: Number(s.y) || 0 })), {
        enemiesFirst: true, said: '[COMBAT] ¡Os han oído! Los que dormían se levantan y empuñan las armas.',
    });
    renderLocationMapsPreview();
    return true;
}

/**
 * Start a combat encounter on the current board.
 * @param {import('../dnd-system.js').EnemyTemplate} template - Enemy template
 * @param {number} count - Number of enemies to spawn
 * @param {number} [gridWidth=50] - Board grid width for random placement
 * @param {number} [gridHeight=50] - Board grid height for random placement
 * @param {{arenaName?: string, biome?: string}} [options] - Arena táctica efímera si no hay tablero abierto
 * @returns {string} Initiative order summary string
 */
export function startCombat(template, count, gridWidth = 50, gridHeight = 50, options = {}) {
    // A new fight starts with an empty log: the last one's blow-by-blow is already in
    // the chat, and leaving it here would read as if it were still happening.
    setCombatLogEntries([]);

    // Si no hay ningún tablero abierto (combate en el Overworld, Abismo o Caza Élite),
    // generar una arena táctica real con el bioma del encuentro para que nunca salga vacío.
    let spawnBoard = getActiveBoardContext();
    if (!spawnBoard.board) {
        const living = partyMembers.filter(m => m && !m.dead);
        const arena = buildDynamicBattleBoard({
            name: String(options.arenaName || template?.name || 'Encuentro'),
            biome: String(options.biome || hereLocation()?.biome || 'exterior'),
            seed: `${currentLocationName}:${template?.name}:${count}:${Date.now()}`,
            partySize: Math.max(1, living.length),
            enemyCount: Math.max(1, Number(count) || 1),
            enemyRoles: Array.from({ length: Math.max(1, Number(count) || 1) }, () => String(/** @type {any} */ (template)?.role || /** @type {any} */ (template)?.profile || '')),
            cr: Number(template?.cr) || 2,
            boss: Boolean(/** @type {any} */ (template)?.boss || /** @type {any} */ (template)?.role === 'lider'),
        });
        const encAny = /** @type {any} */ (combatEncounter);
        encAny.surfaces = Array.isArray(arena.initialSurfaces) ? [...arena.initialSurfaces] : [];
        encAny.combosTriggered = 0;
        encAny.tacticalObjective = selectEncounterObjective({
            biome: arena.biome,
            cr: Number(template?.cr) || 2,
            isBoss: Boolean(/** @type {any} */ (template)?.boss),
            seed: `${currentLocationName}:${template?.name}:${count}`,
        });
        setDynamicCombatBoard(arena);
        setCurrentBoardName(arena.name);
        living.forEach((member, idx) => {
            const cell = arena.partyStart[idx] ?? arena.partyStart[0];
            member.mapPosition = { locationName: currentLocationName, gridX: cell.x, gridY: cell.y };
        });
        savePartyState();
        spawnBoard = { terrain: arena.terrain, gridWidth: arena.gridWidth, gridHeight: arena.gridHeight, board: arena };
    }

    // Donde los pone el tablero, si los pone. Un libro dibuja a sus monstruos donde
    // quiere — tras la cobertura, al otro lado de la sala — y ese dibujo es la mitad de
    // lo que hace que el encuentro sea el que es. Antes caian en una casilla al azar de
    // la esquina, muros incluidos.
    const spawnCells = spawnBoard.board?.dynamic && Array.isArray(spawnBoard.board.enemySpawns)
        ? spawnBoard.board.enemySpawns
        : planSpawnCells({
            name: template.name,
            count,
            // Solo los que estan en una sala ya revelada: lo que duerme tras una puerta
            // cerrada no aparece porque alguien escriba su nombre.
            placements: awakePlacements(spawnBoard.board?.rooms, spawnBoard.board?.enemyPlacements ?? []),
            terrain: spawnBoard.terrain,
            gridWidth: spawnBoard.gridWidth || gridWidth,
            gridHeight: spawnBoard.gridHeight || gridHeight,
            taken: partyMembers.map(m => ({
                x: Number(m.mapPosition?.gridX) || 0,
                y: Number(m.mapPosition?.gridY) || 0,
            })),
            // Con el dado de la partida, no con Math.random. Cuando no hay nada dibujado que
            // este despierto, la casilla se sortea — y una tirada que se salte la semilla hace
            // que dos partidas con la misma semilla dejen de salir iguales, que es justo lo
            // unico que la semilla promete.
            random: nextRandom,
        });

    /** @type {import('../dnd-system.js').EnemyInstance[]} */
    const newEnemies = [];
    for (let i = 0; i < count; i++) {
        const extra = /** @type {any} */ (template);
        newEnemies.push({
            instanceId: generateEnemyInstanceId(),
            templateId: template.id,
            name: count > 1 ? `${template.name} ${i + 1}` : template.name,
            avatar: template.avatar,
            // Idea 24: el jefe del guion lo es también en el tablero.
            boss: Boolean(extra.boss),
            currentHp: template.maxHp,
            maxHp: template.maxHp,
            armorClass: template.armorClass,
            strength: template.strength ?? 12,
            dexterity: template.dexterity ?? 12,
            constitution: template.constitution ?? 12,
            intelligence: template.intelligence ?? 10,
            wisdom: template.wisdom ?? 10,
            charisma: template.charisma ?? 10,
            speed: template.speed ?? 30,
            cr: template.cr,
            ...(extra.attackBonus !== undefined ? { attackBonus: Number(extra.attackBonus) } : {}),
            ...(extra.damage ? { damage: String(extra.damage) } : {}),
            // Sin esto, todos peleaban como agresivos de cuerpo a cuerpo: el arquero del
            // mundo bajaba a dar punetazos.
            profile: extra.profile,
            attackRangeFeet: extra.attackRangeFeet,
            abilities: extra.abilities,
            // J19.12: sus conjuros, si los lanza.
            ...(extra.spellcasting ? { spellcasting: extra.spellcasting } : {}),
            // Lo que resiste y si se regenera (`combat/monster-traits.js`).
            ...traitsOf(template),
            gridX: spawnCells[i]?.x ?? 0,
            gridY: spawnCells[i]?.y ?? 0,
        });
    }

    return beginEncounterWith(newEnemies);
}

/**
 * Arranca el encuentro con los enemigos dados: tira iniciativas, ordena y empieza.
 *
 * Extraido de `startCombat` porque una sala que se abre tambien empieza un combate, y
 * fingir una plantilla vacia para reutilizar aquella dejaba a los recien despertados sin
 * turno: existian en el encuentro y no actuaban nunca.
 *
 * @param {import('../dnd-system.js').EnemyInstance[]} newEnemies
 * @param {{enemiesFirst?: boolean, brawl?: import('../game-engine/combat/brawl.js').Brawl|null, surprised?: boolean, foesSeen?: boolean}} [options] J12.2: os han
 *   pillado huyendo o escondidos, y empiezan ellos, tire lo que tire cada uno. J12.7: `brawl`, la
 *   bandera de una pelea sin muertes, puesta antes del primer golpe; quien mira un duelo no tira
 *   iniciativa y va como «fuera» (nadie le pega). E2.3: `surprised`, el grupo sorprendido (2024): tira
 *   la iniciativa con desventaja.
 * @returns {string} El orden de iniciativa, ya escrito.
 */
function beginEncounterWith(newEnemies, { enemiesFirst = false, brawl = null, surprised = false, foesSeen = false } = {}) {
    // Idea 200: la pelea se cuenta aquí, por donde pasan todas (el botón y la ficha del
    // tablero, una sala que se abre, `/fight`). Contada solo en `startCombat`, la bodega
    // salía en el final como «0 combates: 1 ganados».
    if (!combatEncounter.active) countStat('fights');
    // E1.1: quien hay que proteger en este tablero entra en la pelea de vuestro lado.
    if (!combatEncounter.active && !brawl) joinBoardWard(getActiveBoardContext().board);
    // Idea 25: tras dos derrotas seguidas, con la red puesta, este baja un escalón.
    if (chat_metadata && shouldSoften(chat_metadata[SAFETY_KEY], Boolean(chat_metadata[SAFETY_ON_KEY])) && !combatEncounter.active) {
        for (const enemy of newEnemies) Object.assign(enemy, softenEnemy(enemy));
        chat_metadata[SAFETY_KEY] = { streak: 0 };
        postCombatNarration(`🪢 [COMBAT] ${SOFTEN_NOTE}`);
    }
    // Antes de una pelea que puede torcer la campana, una red. Solo con los duros: un
    // punto antes de cada rata seria un cajon de sastre y tapa a los que guardas tu.
    const boss = newEnemies.find(e => (Number(e.cr) || 0) >= 2 || (Number(e.maxHp) || 0) >= 40);
    if (boss && !combatEncounter.active && !brawl) {
        saveCheckpoint(`Antes de ${boss.name}`, true);
    }

    /** @type {import('../dnd-system.js').TurnEntry[]} */
    const turnEntries = [];
    /** H19: las tiradas, para la tarjeta de todos. @type {import('./combat-log.js').InitiativeRow[]} */
    const initiativeRows = [];
    // Ideas 39 y 41: la moral del grupo y quien vigila mueven la iniciativa de todos.
    const morale = partyMorale();
    const sentinel = withJob(partyMembers, 'centinela') ? 1 : 0;
    const commanderTactics = commanderOf(chat_metadata)?.background === 'veterano' ? 1 : 0;
    // Quien ha muerto ya no pelea (idea 36): antes seguía tirando iniciativa, y un descanso
    // lo ponía en pie otra vez.
    for (const m of partyMembers.filter(member => !member.dead && !brawl?.watching.includes(String(member.id)))) {
        const init = rollInitiative({ id: String(m.id), name: m.name, dexterity: m.dexterity || 10, enemy: false, extra: morale.value + sentinel + commanderTactics + perkBonus(m, 'initiative'), surprised }, initiativeRows);
        turnEntries.push({ id: String(m.id), name: m.name, initiative: init, isEnemy: false });
    }
    if (commanderTactics > 0) postCombatNarration('🎖️ [COMBAT] Disciplina marcial del Estratega: +1 a la iniciativa de la escuadra.');
    if (morale.value !== 0) postCombatNarration(`🫂 [COMBAT] Moral del grupo: ${morale.label}.`);
    if (surprised) postCombatNarration('😱 [COMBAT] Os han sorprendido: el grupo tira la iniciativa con desventaja.');
    // Ideas 73 y 90: la niebla, la lluvia, el viento o la noche, dichos antes del primer golpe.
    const seen = boardVisibility();
    if (seen.note) postCombatNarration(`🌫️ [COMBAT] ${seen.note}`);
    // R7: cada enemigo con su papel; sin perfil escrito, el que pide su papel. Y la banda,
    // si es banda, se organiza a la vista.
    for (const enemy of newEnemies) {
        const role = bandRoleOf(enemy, knownAbilities(enemy, getAbilityCatalogue()));
        /** @type {any} */ (enemy).role = role;
        if (!enemy.profile) /** @type {any} */ (enemy).profile = ENEMY_ROLES[role].profile;
    }
    const band = newEnemies.length > 1
        ? describeBand(newEnemies.map(e => ({ name: String(e.name), role: String(/** @type {any} */ (e).role ?? '') })), tacticOf(newEnemies[0]))
        : '';
    if (band) postCombatNarration(`🧠 [COMBAT] ${band}`);

    const enemies = [...combatEncounter.enemies, ...newEnemies];
    for (const e of enemies) {
        const init = rollInitiative({ id: e.instanceId, name: e.name, dexterity: e.dexterity || 10, enemy: true, surprised: foesSeen }, initiativeRows);
        turnEntries.push({ id: e.instanceId, name: e.name, initiative: init, isEnemy: true });
    }

    // Sort descending by initiative (ties: non-enemies first)
    turnEntries.sort((a, b) => b.initiative - a.initiative || (a.isEnemy ? 1 : 0) - (b.isEnemy ? 1 : 0));
    // J12.2: si os han pillado, ellos primero; entre ellos y entre los vuestros, por iniciativa.
    if (enemiesFirst) {
        turnEntries.sort((a, b) => (b.isEnemy ? 1 : 0) - (a.isEnemy ? 1 : 0) || b.initiative - a.initiative);
        postCombatNarration('⚠️ [COMBAT] Os han pillado: ellos atacan primero.');
    }

    setCombatEncounter({
        active: true,
        enemies,
        turnOrder: turnEntries,
        currentTurnIndex: 0,
        round: 1,
        turnState: null,
        // J12.7: la pelea sin muertes, sin treguas que pedir; y quien mira un duelo, fuera.
        ...(brawl ? { brawl, left: [...brawl.watching], truce: 'refused' } : {}),
    });

    saveCombatState();
    // H19 (tanda 22): todas las tiradas juntas, en el orden de la pelea; la barra espera a cerrarla.
    showInitiativeInOrder(initiativeRows);

    // Build summary
    const summary = turnEntries.map((t, i) => `${i + 1}. ${t.name} (${t.initiative})${t.isEnemy ? ' ⚔️' : ''}`).join('\n');

    postCombatNarration(`⚔️ [COMBAT] ¡Encuentro iniciado!\n\nOrden de iniciativa:\n${summary}`);
    // J2.2: la primera pelea, con su consejo. Antes que los del turno: es lo primero que pasa.
    showTip('combat');
    const firstTurn = getCurrentTurnEntry();
    resetCombatTurnState(firstTurn);
    // Tanda 17: el tablero ya de pelea (la iniciativa, sus fichas) antes de que jueguen los primeros:
    // si son ellos, la secuencia de sus golpes (combat-fx.js) se ve encima de este dibujo.
    renderLocationMapsPreview();
    runCombatTurnLoop(true);

    return summary;
}

/**
 * J12.7: empezar una pelea sin muertes (`party/brawl.js`): sus rivales, ya hechos, y la bandera
 * en el combate antes del primer golpe.
 *
 * @param {import('../dnd-system.js').EnemyInstance[]} enemies
 * @param {import('../game-engine/combat/brawl.js').Brawl} brawl
 * @returns {string} El orden de iniciativa, ya escrito.
 */
export function startBrawlFight(enemies, brawl) {
    if (combatEncounter.active || enemies.length === 0) return '';
    setCombatLogEntries([]);
    const summary = beginEncounterWith(enemies, { brawl });
    showInitiativeBanner(enemies.map(e => e.name));
    return summary;
}

/**
 * El aviso de que esto ya es un combate.
 *
 * Abrir una puerta y que de pronto tengas turnos es el momento que mas facil se pasa por
 * alto: el registro lo decia en una linea entre otras diez. Un cartel no decide nada y no
 * se puede pulsar — por eso no roba clics —, solo hace imposible no enterarse.
 *
 * @param {string[]} names Los que acaban de entrar.
 */
function showInitiativeBanner(names) {
    $('.ib-banner').remove();

    const root = $('<div class="ib-banner"></div>');
    root.append($('<div class="ib-title"></div>').text('¡INICIATIVA!'));
    if (names.length > 0) {
        root.append($('<div class="ib-names"></div>').text(names.join(', ')));
    }
    $('body').append(root);

    // Se va sola: es un aviso, no algo que haya que cerrar.
    setTimeout(() => root.addClass('ib-out'), 2200);
    setTimeout(() => root.remove(), 3000);
}

/**
 * Lo que espera en el tablero, dicho corto: «Rata de bodega x3».
 *
 * @param {Array<{name: string}>} awake
 * @returns {string}
 */
export function waitingSummary(awake) {
    const counts = new Map();
    for (const placement of awake) {
        const name = String(placement.name);
        counts.set(name, (counts.get(name) || 0) + 1);
    }
    return [...counts.entries()].map(([name, count]) => (count > 1 ? `${name} x${count}` : name)).join(', ');
}

/**
 * Empezar la pelea con los que esperan en el tablero: el botón del tablero y la ficha.
 *
 * @param {Array<{name: string, x: number, y: number}>} awake
 * @param {{enemiesFirst?: boolean, said?: string, surprised?: boolean, nightAmbush?: boolean}} [options] J12.2: si os
 *   pillaron al evitarla, empiezan ellos. Tanda 10: `said`, lo que se cuenta al empezar, si no es lo de siempre.
 *   E2.3: `surprised`, el grupo sorprendido (iniciativa con desventaja); `nightAmbush`, la emboscada de
 *   noche en la mazmorra: ganarla no gana la pelea escrita del tablero.
 */
export function startWaitingFight(awake, { enemiesFirst = false, said = '', surprised = false, nightAmbush = false } = {}) {
    if (combatEncounter.active) return;
    // J9.1: con todo el grupo muerto no se empieza nada: se dice, con sus salidas.
    if (partyHasFallen(partyMembers)) {
        void sayPartyFallen({ again: true });
        return;
    }
    // E1.1: una pelea hace ruido: los que dormían en el tablero se despiertan y entran en ella.
    const sleeping = sleepersOf(getActiveBoardContext().board?.enemyPlacements);
    const same = (/** @type {any} */ a, /** @type {any} */ b) => a.name === b.name && Number(a.x) === Number(b.x) && Number(a.y) === Number(b.y);
    const fighting = [...awake, ...sleeping.filter(s => !awake.some(a => same(a, s)))];
    if (sleeping.length > 0) wakeBoardSleepers();
    const enemies = instancesFromPlacements(fighting);
    if (enemies.length === 0) {
        toastr.warning('Ninguno de los enemigos del tablero existe en el mundo.');
        return;
    }
    setCombatLogEntries([]);
    postCombatNarration(said || `[COMBAT] Empieza el combate del tablero: ${waitingSummary(fighting)}.`);
    const prep = prepFor(getActiveBoardContext().board, sceneChoices());
    beginEncounterWith(enemies, { enemiesFirst, surprised, foesSeen: prep.ready });
    if (prep.ready) postCombatNarration(`🏮 [COMBAT] ${prep.readyWhy || 'Los veis venir'}: ellos tiran la iniciativa con desventaja.`);
    if (nightAmbush) {
        /** @type {any} */ (combatEncounter).nightAmbush = true;
        saveCombatState();
    }
    showInitiativeBanner(enemies.map(e => e.name));
    renderLocationMapsPreview();
}

/**
 * Judges the scenario the current board carries, if it carries one.
 *
 * Most boards do not, and one without objectives has to behave exactly as it always did:
 * clear the enemies and you win. A scenario replaces that rule rather than adding to it —
 * "survive six rounds" is a victory with every enemy still standing.
 *
 * @returns {ReturnType<typeof judgeScenario>|null}
 */
export function judgeCurrentScenario() {
    if (!combatEncounter.active) return null;

    const location = getCurrentWorldLocationMaps().find(l => l.name === currentLocationName);
    const board = getLocationBoards(location).find((/** @type {any} */ b) => b.name === currentBoardName);
    if (!board || !hasScenario(board)) return null;

    return judgeScenario(board.objectives, scenarioStateNow(board));
}

/**
 * Cómo está el tablero de la pelea para su misión: la ronda, quién sigue en pie, los tesoros ya
 * sacados (también antes de la pelea) y, E1.1, quién ha salido por una salida y si se ha
 * despertado alguien de los que dormían.
 *
 * @param {any} board El tablero guardado.
 * @returns {import('../game-engine/campaign/scenarios.js').BoardState}
 */
function scenarioStateNow(board) {
    const live = getActiveBoardContext().board;
    return buildBoardState({
        round: combatEncounter.round,
        enemies: combatEncounter.enemies,
        party: partyMembers,
        collectedTreasures: collectedHere(board),
        left: Array.isArray(combatEncounter.left) ? combatEncounter.left : [],
        awakened: Boolean(board?.awakened || live?.awakened),
    });
}

/**
 * Tanda 16: en la pelea de ahora, lo que falta de la misión del tablero si ya solo se puede
 * hacer andando (sin nadie en pie y sin refuerzos por llegar): sus ids. Vacío si no.
 *
 * @returns {string[]}
 */
function objectiveLeftNow() {
    if (!combatEncounter.active) return [];
    const location = getCurrentWorldLocationMaps().find(l => l.name === currentLocationName);
    const board = getLocationBoards(location).find((/** @type {any} */ b) => b.name === currentBoardName);
    if (!board || !hasScenario(board)) return [];
    const live = getActiveBoardContext().board;
    const wavesLeft = (Array.isArray(live?.waves) ? live.waves : []).some((/** @type {any} */ w) => w && !w.done && !w.help);
    return objectivesLeftWalking(board.objectives, scenarioStateNow(board), { wavesLeft });
}

/**
 * Tanda 16: fuera de combate, si se ha cumplido lo que quedó de la misión del tablero al acabar
 * su pelea (alguien ha llegado a la ventana, se ha sacado el tesoro): entonces se gana el tablero
 * como si se hubiera hecho peleando (la localización superada, el hilo sigue y «Continuar» lleva
 * a lo siguiente). Lo llaman el tablero al andar y el cofre al abrirse.
 *
 * @returns {boolean} Si se ha cumplido ahora.
 */
export function checkObjectiveLeft() {
    const left = chat_metadata?.[OBJECTIVE_LEFT_KEY];
    // E1.1: un tablero que se gana sin pelear (el robo con los guardias dormidos).
    if (!left && !combatEncounter.active) return checkQuietBoard();
    if (!left || combatEncounter.active || left.place !== currentLocationName || left.board !== currentBoardName) return false;
    const location = getCurrentWorldLocationMaps().find(l => l.name === currentLocationName);
    const board = getLocationBoards(location).find((/** @type {any} */ b) => b.name === currentBoardName);
    if (!board) return false;
    const here = partyMembers.filter(m => !m.dead && (!m.mapPosition?.locationName || m.mapPosition.locationName === currentLocationName));
    const now = walkingObjectiveStatus(board.objectives, left.left, buildBoardState({
        round: Number(left.round) || 1, enemies: [], party: here, collectedTreasures: collectedHere(board),
    }));
    if (now.status === 'pending') return false;
    delete chat_metadata[OBJECTIVE_LEFT_KEY];
    saveMetadata();
    if (now.status === 'failed') {
        postCombatNarration(`🏁 [TABLERO] ❌ ${now.labels.join(' · ')}: la misión ha fracasado.`);
        return true;
    }
    postCombatNarration(`🎯 [TABLERO] ✅ ${now.labels.join(' · ')}.\n🏁 [TABLERO] Objetivos cumplidos.`);
    toastr.success(now.labels.join(' · '), 'Objetivo cumplido');
    markLocationComplete(currentLocationName);
    notePlot({ kind: 'win', place: currentLocationName, board: currentBoardName });
    // D-J45: ahora sí, «Continuar» sigue el hilo desde aquí.
    lastWin = { owner: chat_metadata, place: currentLocationName, board: currentBoardName };
    if (isShellOpen()) refreshGameShell();
    return true;
}

/**
 * E1.1: un tablero con gente dormida se puede ganar sin pelear: sacar el cofre y llegar a la
 * salida sin despertar a nadie. Fuera de combate, sin nadie despierto a la vista y con todo lo
 * que pide hecho andando (tesoros, casillas), el tablero se gana como si se hubiera peleado.
 *
 * @returns {boolean} Si se ha ganado ahora.
 */
function checkQuietBoard() {
    if (combatEncounter.active || !currentBoardName || isBoardWon(currentLocationName, currentBoardName)) return false;
    const location = getCurrentWorldLocationMaps().find(l => l.name === currentLocationName);
    const board = getLocationBoards(location).find((/** @type {any} */ b) => b.name === currentBoardName);
    const live = getActiveBoardContext().board;
    if (!board || !hasScenario(board) || sleepersOf(live?.enemyPlacements ?? board.enemyPlacements).length === 0) return false;
    if (lastWaiting.board === currentBoardName && lastWaiting.placements.length > 0) return false;
    const goals = (Array.isArray(board.objectives) ? board.objectives : []).filter((/** @type {any} */ o) => !o?.optional && !['protect', 'unseen'].includes(String(o?.type)));
    if (goals.length === 0 || !goals.every((/** @type {any} */ o) => ['reach_cell', 'loot', 'escort'].includes(String(o?.type)))) return false;
    const here = partyMembers.filter(m => !m.dead && (!m.mapPosition?.locationName || m.mapPosition.locationName === currentLocationName));
    const state = buildBoardState({ round: 1, enemies: [], party: here, collectedTreasures: collectedHere(board), awakened: Boolean(live?.awakened) });
    const now = walkingObjectiveStatus(board.objectives, goals.map((/** @type {any} */ o) => String(o.id)), state);
    if (now.status !== 'done') return false;
    // Ganado así, nadie se ha despertado: «sin despertar a nadie» también está hecho.
    const quiet = board.objectives.filter((/** @type {any} */ o) => o?.type === 'unseen').map((/** @type {any} */ o) => String(o.label || 'Sin despertar a nadie'));
    postCombatNarration(`🎯 [TABLERO] ✅ ${[...now.labels, ...quiet].join(' · ')}.\n🏁 [TABLERO] Objetivos cumplidos sin que nadie se despierte.`);
    toastr.success(now.labels.join(' · '), 'Objetivo cumplido');
    recordBoardWon(currentLocationName, currentBoardName);
    markLocationComplete(currentLocationName);
    notePlot({ kind: 'win', place: currentLocationName, board: currentBoardName });
    // D-J45: «Continuar» sigue el hilo desde aquí.
    lastWin = { owner: chat_metadata, place: currentLocationName, board: currentBoardName };
    renderLocationMapsPreview();
    if (isShellOpen()) refreshGameShell();
    return true;
}

/**
 * Tanda 16: fuera de la pelea (acabada, o tras una trampa), quien está en el suelo desangrándose
 * no se queda ahí: quien mejor sabe de Medicina de los que siguen en pie le atiende, sin prisa,
 * hasta que deja de desangrarse (`tendFallen`). Quien cae solo, sin nadie que le atienda, tira
 * sus salvaciones de muerte hasta que se decide (como en la pelea: estable, en pie con un 20, o
 * lo que digan las reglas de la campaña con el tercer fallo); estable y solo, al rato vuelve en
 * sí con 1 PG (en D&D, de una a cuatro horas después).
 */
function tendTheFallen() {
    const fallen = partyMembers.filter(m => needsStabilizing(m)
        && (!m.mapPosition?.locationName || m.mapPosition.locationName === currentLocationName));
    for (const target of fallen) {
        const helper = bestTender(partyMembers.filter(m => m !== target && !(/** @type {any} */ (m)).summon), m => skillModifier(m, 'medicine').modifier);
        if (helper) {
            const tended = tendFallen({
                helper: String(helper.name), target: String(target.name),
                modifier: skillModifier(helper, 'medicine').modifier,
                rollD20: () => rollDiceDetailed('1d20', 20).total,
            });
            target.deathSaves = stableSaves();
            postCombatNarration(`[COMBAT] ${tended.line}`);
            continue;
        }
        // Solo: sus salvaciones, hasta que se decide (como mucho, cinco tiradas: tres de un lado).
        for (let i = 0; i < 6 && needsStabilizing(target); i++) {
            const result = rollDeathSave({ member: target, roll: () => rollDiceDetailed('1d20', 20) });
            target.deathSaves = result.saves;
            if (result.hp != null) target.hp = result.hp;
            postCombatNarration(`[COMBAT] ${result.line}`);
            if (result.outcome === 'up') {
                target.activeConditions = (Array.isArray(target.activeConditions) ? target.activeConditions : [])
                    .filter((/** @type {string} */ c) => c !== 'Unconscious');
            }
            if (result.outcome === 'dead') applyFall(target);
        }
    }
    // Estable y sin nadie más en pie: al rato vuelve en sí, con 1 PG.
    if (!partyMembers.some(m => !m.dead && !(/** @type {any} */ (m)).summon && (Number(m.hp) || 0) > 0)) {
        for (const member of partyMembers.filter(m => !m.dead && !(/** @type {any} */ (m)).summon && (Number(m.hp) || 0) <= 0 && m.deathSaves?.stable)) {
            member.hp = 1;
            member.deathSaves = clearDeathSaves();
            member.activeConditions = (Array.isArray(member.activeConditions) ? member.activeConditions : [])
                .filter((/** @type {string} */ c) => c !== 'Unconscious');
            postCombatNarration(`🩹 [COMBAT] Pasa un rato. ${member.name} vuelve en sí con 1 PG.`);
        }
    }
}

/**
 * Tanda 16: atender a los caídos fuera de combate (lo llama la trampa que deja a alguien a 0 PG
 * fuera de una pelea; en una pelea, quien cae tira sus salvaciones en su turno).
 */
export function tendFallenOutOfFight() {
    if (combatEncounter.active) return;
    tendTheFallen();
    savePartyState();
}

/**
 * E1.1: lo que vence al empezar la ronda siguiente, dicho una ronda antes: un aviso fuera de la
 * novela (no lo dice nadie) y una línea en el registro de la pelea.
 */
function warnLastRound() {
    const location = getCurrentWorldLocationMaps().find(l => l.name === currentLocationName);
    const board = getLocationBoards(location).find((/** @type {any} */ b) => b.name === currentBoardName);
    if (!board || !hasScenario(board)) return;
    const labels = lastRoundFor(board.objectives, scenarioStateNow(board));
    if (labels.length === 0) return;
    const line = `Última ronda para: ${labels.join(' · ')}.`;
    postCombatNarration(`⏳ [COMBAT] ${line}`);
    toastr.warning(line, '¡Se acaba el tiempo!', { timeOut: 9000 });
}

/**
 * M4: sin nadie en pie y la misión del tablero sin cumplir, decir qué falta (un cofre, una
 * casilla, aguantar unas rondas), una vez por pelea. Antes la pelea seguía sin decir por qué.
 */
function sayWhatIsLeft() {
    const location = getCurrentWorldLocationMaps().find(l => l.name === currentLocationName);
    const board = getLocationBoards(location).find((/** @type {any} */ b) => b.name === currentBoardName);
    const line = board ? leftToDo(board.objectives, scenarioStateNow(board)) : '';
    // Lo mismo con otra ronda no se repite: solo cuando cambia lo que falta.
    const key = line.replace(/\d+/g, '#');
    if (!line || /** @type {any} */ (combatEncounter).leftSaid === key) return;
    /** @type {any} */ (combatEncounter).leftSaid = key;
    postCombatNarration(`🎯 [COMBAT] ${line}`);
    toastr.info(line, 'Lo que falta', { timeOut: 12000 });
}

/**
 * Ends the fight when the scenario says it is over.
 *
 * Called after anything that could change the answer — an attack, a move, a turn passing —
 * because "survive six rounds" is won by the clock and nothing else would notice.
 *
 * @returns {boolean} Whether the fight ended here.
 */
export function checkScenarioOutcome() {
    const verdict = judgeCurrentScenario();
    if (verdict && !verdict.outcome) sayWhatIsLeft();
    // Tanda 16: sin nadie en pie y con lo que falta para hacerse andando (la ventana de la posada
    // de 1387), la pelea se acaba aquí: lo que falta se hace fuera de combate, sin turnos ni
    // salvaciones de muerte, y el grupo puede atender a quien ha caído.
    if (verdict && !verdict.outcome && objectiveLeftNow().length > 0) {
        postCombatNarration('🏆 [COMBAT] Todos los enemigos han sido derrotados.');
        endCombat('victory');
        renderLocationMapsPreview();
        return true;
    }
    if (!verdict || !verdict.outcome) return false;

    postCombatNarration(`🎯 [COMBAT] ${verdict.summary}`);
    postCombatNarration(verdict.outcome === 'victory'
        ? '🏁 [COMBAT] Objetivos cumplidos.'
        : '🏁 [COMBAT] La misión ha fracasado.');

    // Cumplir la mision de un tablero es lo que da la localizacion por superada, y eso
    // es lo que abre las siguientes en el mapa de campana. Ganar deberia ser lo unico
    // que abre puertas.
    if (verdict.outcome === 'victory') markLocationComplete(currentLocationName);

    endCombat(verdict.outcome === 'victory' ? 'victory' : 'defeat');
    renderLocationMapsPreview();
    return true;
}

/**
 * End the current combat encounter.
 *
 * @param {string} [reason]
 * @param {{said?: string, told?: string}} [options] J8.5: cuando se acaba hablando, el resultado
 *   dicho a su manera («os habéis rendido») y lo que se lee en la novela en vez del final de
 *   siempre (que diría «os retiráis a tiempo» a quien se ha entregado).
 */
export function endCombat(reason = 'ended', { said = '', told = '' } = {}) {
    // J12.7: una pelea sin muertes acaba a su manera: sin botín, sin muertos y de vuelta al pueblo.
    if (endBrawl(reason)) return;
    // J12.21: perdida con el grupo en pie, lo que dice la misión (para la pantalla de derrota).
    const lost = reason === 'defeat' ? judgeCurrentScenario() : null;
    const defeatVerdict = lost?.outcome === 'defeat' ? String(lost.summary ?? '') : '';
    // Tanda 16: ganada sin haber cumplido lo que falta de la misión (que se hace andando): la pelea
    // se acaba, pero el tablero no se da por ganado para el hilo hasta que se cumpla.
    const objectiveLeft = reason === 'victory' ? objectiveLeftNow() : [];
    postCombatNarration('🏁 [COMBAT] El combate termina.');
    // J19: lo que dura un minuto no pasa a la escena siguiente: las invocaciones se van, las
    // zonas se deshacen y las concentraciones de la pelea se acaban.
    const magicEnds = endOfFightMagic();
    if (magicEnds.length > 0) postCombatNarration(`[COMBAT] ${magicEnds.join('\n')}`);
    // T2: la ayuda que no llegó a entrar no espera a la pelea siguiente.
    const helpBoard = getActiveBoardContext().board;
    if (helpBoard && Array.isArray(helpBoard.waves) && helpBoard.waves.some((/** @type {any} */ w) => w?.help && !w.done)) {
        helpBoard.waves = helpBoard.waves.filter((/** @type {any} */ w) => !(w?.help && !w.done));
        persistBoardTerrain(helpBoard);
    }
    // Idea 25: la cuenta de derrotas seguidas.
    if (chat_metadata) chat_metadata[SAFETY_KEY] = noteOutcome(chat_metadata[SAFETY_KEY], reason);
    // Idea 105: si cayó a quien se escoltaba, el encargo se pierde.
    const escorted = chat_metadata?.[TAKEN_KEY] ? wardLost(partyMembers, String(chat_metadata[TAKEN_KEY].id)) : null;
    if (escorted && chat_metadata) {
        const lost = chat_metadata[TAKEN_KEY];
        delete chat_metadata[TAKEN_KEY];
        noteDeed(`Se perdió el encargo «${lost.title}»: ${escorted.name} no llegó.`);
        postCombatNarration(`💀 [GREMIO] ${escorted.name} ha caído: el encargo «${lost.title}» se pierde.`);
        dismissGuests(String(lost.id), 'perdido');
    }
    // E1.1: quien se protegía en el tablero se queda en él.
    boardWardsLeave(reason);
    // E2.3: quien peleó sin la armadura que se quitó para dormir, se la pone.
    dungeonFightEnded(reason);
    const encReport = /** @type {any} */ (combatEncounter);
    const postReport = buildPostCombatReport({
        tally: encReport.tally ?? {},
        party: partyMembers,
        enemies: combatEncounter.enemies,
        rounds: Number(combatEncounter.round) || 1,
        objective: encReport.tacticalObjective ?? null,
        combosTriggered: Number(encReport.combosTriggered) || 0,
    });
    postCombatNarration(buildCombatSummary(/** @type {'victory'|'defeat'|'manual'|'ended'} */ (reason === 'fled' ? 'manual' : reason), said));
    if (reason === 'victory') postCombatNarration(`📊 [RESUMEN] ${postReport.summaryLine}`);

    // Winning has to be worth something, or the tactical engine underneath is doing
    // careful work for nothing.
    /** @type {ReturnType<typeof awardEncounterLoot>} */
    let loot = null;
    if (reason === 'fled') countStat('fled');
    if (reason === 'victory') {
        countStat('wins');
        // R5: ganar juntos suma vínculo con la mascota; sin mascota, una bestia vencida se
        // puede domar (un aviso con botón: no para la partida).
        if (currentPet()) petLivesIt();
        else offerTaming(combatEncounter.enemies.filter(e => (e.currentHp || 0) <= 0 && !(/** @type {any} */ (e).fled)));
        // R3: quien sabe primeros auxilios levanta a quien quedó en el suelo. J7.4: primero, quien
        // cura en la formación.
        const medic = patchUpAfterFight(healerFirst(getPartyFormation(), partyMembers));
        for (const fallenMember of medic ? partyMembers.filter(m => !m.dead && (Number(m.hp) || 0) <= 0) : []) {
            const healed = Math.max(1, Number(rollDiceDetailed(String(medic?.formula), 4).total) || 1);
            fallenMember.hp = Math.min(Number(fallenMember.maxHp) || healed, healed);
            fallenMember.deathSaves = clearDeathSaves();
            fallenMember.activeConditions = (Array.isArray(fallenMember.activeConditions) ? fallenMember.activeConditions : [])
                .filter((/** @type {string} */ c) => c !== 'Unconscious');
            postCombatNarration(`🩹 [COMBAT] ${medic?.who} venda a ${fallenMember.name}: se levanta con ${fallenMember.hp} PG.`);
        }
        // Tanda 16: y a quien sigue desangrándose, quien mejor sabe le estabiliza (Medicina contra 10).
        tendTheFallen();
        // J12.21: lo de cada uno antes del botín (los PX y los objetos de esta pelea, en la pantalla).
        noteBeforeLoot();
        loot = awardEncounterLoot(combatEncounter.enemies.filter(e => (e.currentHp || 0) <= 0 && !(/** @type {any} */ (e).fled)));
        // R7: una némesis que cae, se acaba.
        for (const fallen of combatEncounter.enemies.filter(e => /** @type {any} */ (e).nemesis && (e.currentHp || 0) <= 0 && !(/** @type {any} */ (e).fled))) {
            const done = nemesisFalls(chat_metadata?.[NEMESES_KEY], String(fallen.name));
            if (chat_metadata && done.line) {
                chat_metadata[NEMESES_KEY] = done.list;
                saveMetadata();
                postCombatNarration(`😈 [NEMESIS] ${done.line}`);
            }
        }
        if (loot?.gold) countStat('gold', loot.gold);

        // C7: alguien lo celebra.
        const cheering = partyMembers.filter(m => String(m.id) !== String(partyMembers[0]?.id) && (Number(m.hp) || 0) > 0);
        if (cheering.length > 0) bark(cheering[Math.floor(Math.random() * cheering.length)], 'victory');

        // D-J66: cómo se ganó, antes de mover el hilo, para que la escena que se abre ya lo sepa.
        if (currentBoardName && !/** @type {any} */ (combatEncounter).nightAmbush) {
            noteSceneChoices([outcomeChoice(currentBoardName, /** @type {any} */ (combatEncounter).talkedDown ? 'hablado' : 'peleado')]);
        }
        // El hilo: ganar aqui, y a quien se ha derrotado.
        for (const fallen of combatEncounter.enemies.filter(e => (e.currentHp || 0) <= 0)) {
            notePlot({ kind: 'defeat', enemy: String(fallen.name) });
        }
        // Tanda 16: con la misión a medias (falta salir por la ventana), el hilo espera a que se cumpla.
        // E2.3: la emboscada de noche no es la pelea escrita del tablero: ni la gana ni cuenta para el hilo.
        const nightAmbush = Boolean(/** @type {any} */ (combatEncounter).nightAmbush);
        if (objectiveLeft.length === 0 && !nightAmbush) notePlot({ kind: 'win', place: currentLocationName, board: currentBoardName });
        else if (chat_metadata) {
            chat_metadata[OBJECTIVE_LEFT_KEY] = {
                place: currentLocationName, board: currentBoardName, left: objectiveLeft, round: Number(combatEncounter.round) || 1,
            };
            saveMetadata();
        }
        // La pelea escrita del tablero, ganada: sus enemigos no vuelven a dibujarse. Cuenta si
        // en esta pelea estaba alguno de los que el tablero trae (el botón, una sala que se
        // abre o `/fight` con su nombre); una pelea suelta no se los lleva.
        const wonBoard = getActiveBoardContext().board;
        const written = new Set((wonBoard?.enemyPlacements ?? []).map((/** @type {any} */ p) => String(p.name).toLowerCase()));
        const fought = combatEncounter.enemies.some(e => written.has(String(e.name).replace(/\s+\d+$/, '').toLowerCase()));
        if (currentBoardName && fought && !nightAmbush) recordBoardWon(currentLocationName, currentBoardName);
        // Idea 52: el sitio sabe quién le ha quitado ese peso de encima.
        raiseFame(currentLocationName);

        // Surviving a fight together is a recorded fact, which is the whole point of the
        // bond design: the engine decides it happened, the model writes about it later.
        const survivors = partyMembers.filter(m => (m.hp || 0) > 0);
        if (survivors.length > 1) {
            let bonds = getCampaignBonds();
            for (const member of survivors) {
                const together = recordBondEvent(bonds, String(member.id), 'combat_together');
                bonds = together.state;
                if (together.rankedUp) tellBondScene(member, together.rankAfter);
            }
            saveCampaignState(null, bonds);
        }
    }

    // The blow-by-blow above is posted as system messages, which SillyTavern filters out
    // of the prompt (script.js: chat.filter(x => !x.is_system)). So the model never saw
    // the fight at all. This is the one line that tells it what happened — condensed on
    // purpose, because it is also the only part of a combat that costs anything.
    //
    // It goes out through postForModel, not postCombatNarration: sending it as a system
    // message, as this did until 2026-09-21, meant the model never received it either.
    const epilogue = buildEpiloguePrompt([], {
        rounds: Number(combatEncounter.round) || 1,
        victory: reason === 'victory',
        abandoned: reason === 'manual' || reason === 'fled',
        survivors: partyMembers.filter(m => (m.hp || 0) > 0).map(m => m.name),
        defeated: combatEncounter.enemies.filter(e => (e.currentHp || 0) <= 0).map(e => e.name),
    });
    // Z1: si cuenta el motor, el final de la pelea en prosa.
    const woundedMembers = partyMembers.filter(m => (m.hp || 0) > 0 && (m.hp || 0) <= (Number(m.maxHp) || 1) / 2);
    const wounded = woundedMembers.map(m => m.name);
    // J13.1: contados, «dos ratas de bodega», no «Rata de bodega» por las dos.
    /** @type {Record<string, number>} */
    const fallenCount = {};
    for (const foe of combatEncounter.enemies.filter(e => (e.currentHp || 0) <= 0)) {
        const base = String(foe.name).replace(/\s+\d+$/, '');
        fallenCount[base] = (fallenCount[base] ?? 0) + 1;
    }
    const fallenFoes = Object.entries(fallenCount).map(([name, n]) => countedName(name, n));
    const ending = tellMoment('fin-combate', {
        ganado: reason === 'victory' ? 'sí' : (reason === 'manual' || reason === 'fled' ? 'huida' : 'no'),
        caidos: listNames(fallenFoes),
        // J13.3: con el género de quien sale herido; de varios, el del grupo (todas mujeres,
        // «malheridas»).
        heridos: wounded.length === 0 ? '' : `${listNames(wounded)} ${wounded.length === 1
            ? `sale ${gendered(woundedMembers[0], 'malherido', 'malherida')}`
            : `salen ${gendered(groupGender(woundedMembers), 'malheridos', 'malheridas')}`}.`,
        botin: listNames((loot?.items ?? []).map((/** @type {any} */ item) => String(item?.name || '')).filter(Boolean).slice(0, 3)),
    });
    // J13.9: sin conexión, el final de la pelea no lo cuenta nadie (la pantalla de la victoria ya lo dice).
    postForModel(epilogue, { show: told || ending, moment: 'fin-combate' }).catch(error => console.error('[party] could not post the combat epilogue', error));

    // Idea 191: ganar se celebra, con la cuenta delante.
    if (reason === 'victory') {
        const report = buildVictoryReport({
            tally: combatEncounter.tally,
            party: partyMembers,
            rounds: Number(combatEncounter.round) || 1,
            loot,
            defeated: combatEncounter.enemies.filter(e => (e.currentHp || 0) <= 0).length,
        });
        // Idea 63: lo nuevo, frente a lo que ya lleva quien mas lo aprovecha.
        report.upgrades = (loot?.items ?? []).map(item => bestFor(item, partyMembers)).filter(Boolean);
        // J12.21: la pantalla de victoria sale abajo (`planOutcome`), cuando se ha visto el último golpe.
        victoryUpgrades = report.upgrades;
        // Idea 34: lo que se recuerda de este combate.
        const where = currentBoardName || currentLocationName;
        for (const row of report.rows.filter(r => r.downed)) {
            rememberTogether(`${row.name} cayó en ${where} y se levantó.`, [row.name]);
        }
        // Idea 7: quien se rindio se queda con el grupo, hasta que se decida que hacer.
        const surrendered = combatEncounter.enemies.filter(e => e.surrendered).map(e => String(e.name));
        if (surrendered.length > 0 && chat_metadata) {
            chat_metadata[PRISONERS_KEY] = takePrisoners(chat_metadata[PRISONERS_KEY], surrendered, {
                day: Math.max(1, Math.floor(Number(getCampaignCalendar()?.day) || 1)), place: where,
            });
            saveMetadata();
            postCombatNarration(`⛓️ [COMBAT] Prisioneros: ${surrendered.join(', ')}. Se puede interrogarlos, entregarlos o soltarlos.`);
            showTip('prisoners');
        }
        // Idea 77: si el tablero tiene puertas con llave, el que mandaba la llevaba encima.
        dropBoardKey();
        // M4.3: si cayó un jefe o leyenda, registrar hazaña y despertar fases de reliquias evolutivas.
        const defeatedBoss = combatEncounter.enemies.some(e => (e.currentHp || 0) <= 0 && (e.boss || /** @type {any} */ (e).legendary));
        if (defeatedBoss) {
            for (const member of partyMembers.filter(m => m && !m.dead)) {
                member.feats = member.feats && typeof member.feats === 'object' ? { ...member.feats } : {};
                member.feats.bosses = (Number(member.feats.bosses) || 0) + 1;
                if (!Array.isArray(member.items)) continue;
                for (const item of member.items) {
                    const anyItem = /** @type {any} */ (item);
                    if (!anyItem || !Array.isArray(anyItem.evolution) || anyItem.evolution.length === 0) continue;
                    const state = relicTierOf(anyItem, member.feats);
                    const prev = Math.max(1, Number(anyItem._lastRelicTier) || 1);
                    if (state.tier > prev) {
                        anyItem._lastRelicTier = state.tier;
                        postCombatNarration(`✨ [RELIQUIA] ${anyItem.name} despierta Fase ${state.tier}${state.title ? ` (${state.title})` : ''} en manos de ${member.name}.`);
                    }
                }
            }
            savePartyState();
        }
    }

    const endedBoardName = currentBoardName;
    const wasDynamicArena = Boolean(dynamicCombatBoard && currentBoardName === dynamicCombatBoard.name);
    let boardFinishedAfterFight = wasDynamicArena;
    if (reason === 'victory' && !wasDynamicArena) {
        const { board, gridWidth, gridHeight } = getActiveBoardContext();
        if (board) {
            const leftovers = boardLeftovers({
                board,
                won: true,
                fogOn: false,
                gridWidth,
                gridHeight,
                party: [],
            });
            boardFinishedAfterFight = objectiveLeft.length === 0 && leftovers.rooms === 0 && leftovers.clues === 0;
            // Si el tablero termina con esta pelea, recoger los cofres sin abrir antes de planOutcome
            // para que su oro y objetos entren en el botín mostrado en la pantalla de victoria.
            if (boardFinishedAfterFight && leftovers.chests > 0) {
                collectRemainingBoardChests(board, { silent: true });
            }
        }
    }

    if (reason === 'victory' && chat_metadata && systemOn('notices')) {
        const examRes = markRankExamCleared(chat_metadata[GUILD_PROGRESSION_KEY], { arenaName: endedBoardName });
        if (examRes.cleared) {
            chat_metadata[GUILD_PROGRESSION_KEY] = examRes.state;
            saveMetadata();
            postCombatNarration(`🏆 [EXAMEN] ${examRes.line}`);
            if (typeof toastr !== 'undefined' && toastr?.success) {
                toastr.success(examRes.line, '¡Examen superado!', { timeOut: 8500 });
            }
        }
        const maxEnemyCr = Math.max(1, ...combatEncounter.enemies.map(e => Number(e?.cr) || 1));
        const nRes = recordNoticeProgress(chat_metadata[GUILD_PROGRESSION_KEY], {
            kind: 'combat_win',
            cr: maxEnemyCr,
            arenaName: endedBoardName,
        });
        if (nRes.updated) {
            chat_metadata[GUILD_PROGRESSION_KEY] = nRes.state;
            saveMetadata();
            if (nRes.justCompleted) {
                postCombatNarration(`📌 [TABLÓN] ${nRes.line}`);
                if (typeof toastr !== 'undefined' && toastr?.success) {
                    toastr.success(nRes.line, 'Encargo listo para entregar', { timeOut: 7000 });
                }
            }
        }
    }

    // J12.21: la pantalla de victoria o de derrota, cuando se haya visto el último golpe (la
    // secuencia del combate). Sin nadie con vida, ella dice lo de «ha caído todo el grupo» (J9.1).
    if (reason === 'victory' || reason === 'defeat') {
        if (reason === 'defeat' && partyHasFallen(partyMembers)) fallenToldFor = chat_metadata;
        planOutcome({
            kind: reason, round: Number(combatEncounter.round) || 1, tally: combatEncounter.tally, failed: defeatVerdict,
            upgrades: reason === 'victory' ? victoryUpgrades : [],
        });
    }
    victoryUpgrades = [];
    const leaveBoardNow = wasDynamicArena || (reason === 'victory' && boardFinishedAfterFight);
    if (wasDynamicArena) setDynamicCombatBoard(null);
    if (leaveBoardNow) {
        setCurrentBoardName('');
        saveCurrentBoard();
    }
    setCombatEncounter(createEmptyCombatEncounter());
    setCombatBoardSelection({ tokenId: null, boardName: '', locationName: '' });
    saveCombatState();
    restoreChatPlaceholder();
    // D-J45: ganada en un tablero, «Continuar» sigue el hilo desde aquí (`afterFightNow`).
    // Tanda 16: con la misión a medias, todavía no: lo pone `checkObjectiveLeft` al cumplirla.
    lastWin = reason === 'victory' && !wasDynamicArena && endedBoardName && objectiveLeft.length === 0
        ? { owner: chat_metadata, place: currentLocationName, board: boardFinishedAfterFight ? '' : endedBoardName }
        : null;
    if (leaveBoardNow) renderLocationMapsPreview();
    // J14.1 y J14.2: la pelea de tablero se lleva su parte del día, y tras ganarla, a veces
    // alguien del grupo tiene algo que decir.
    afterFight(reason, { board: wasDynamicArena ? '' : endedBoardName });
    // J14.9: si era la pelea de una misión personal, la misión sigue por donde diga el final.
    // Mientras sigue, es lo que toca tras la pelea (D-J45).
    questFollowUps += 1;
    void questAfterFight(reason, wasDynamicArena ? '' : endedBoardName).finally(() => {
        questFollowUps = Math.max(0, questFollowUps - 1);
        if (isShellOpen()) refreshGameShell();
    });
}

/**
 * D-J45: la última pelea ganada en un tablero, mientras no se haya seguido con «Continuar».
 *
 * @type {{owner: any, place: string, board: string}|null}
 */
let lastWin = null;

/** Los pasos de misión personal que siguen solos tras una pelea y aún no han acabado. */
let questFollowUps = 0;

/**
 * Lo que tenéis entre manos en la campaña (el hito de la cabecera), con dónde está.
 *
 * @returns {{title: string, place: string, board: string}|null}
 */
function campaignNextStep() {
    const plot = getPlot();
    if (!plot || !chat_metadata) return null;
    const focus = focusOf(plot, chat_metadata[PLOT_STATE_KEY]);
    if (!focus) return null;
    const milestone = plot.milestones.find((/** @type {any} */ m) => String(m.id) === String(focus.id));
    return { title: String(focus.title || ''), ...whereItAsks(milestone?.asks) };
}

/**
 * D-J45: a dónde lleva «Continuar» ahora, si se acaba de ganar una pelea en este tablero. Nada
 * si no: entonces «Continuar» es el de siempre (J18.8), que vuelve al tablero.
 *
 * @returns {import('../game-engine/combat/after-fight.js').AfterFightStep|null}
 */
export function afterFightNow() {
    if (!lastWin || combatEncounter.active) return null;
    if (lastWin.owner !== chat_metadata || lastWin.board !== currentBoardName || lastWin.place !== currentLocationName) {
        lastWin = null;
        return null;
    }
    // Una escena del hilo en cola, la tarjeta de un suceso o el paso de una misión personal.
    const story = scenesPending > 0 || questFollowUps > 0 || Boolean(document.querySelector('.su-root'));
    // En el gremio no hay «lo siguiente de la campaña»: no es una campaña.
    const inCampaign = !lastHub;
    return afterFightStep({
        story,
        inCampaign,
        next: inCampaign ? campaignNextStep() : null,
        here: { place: currentLocationName, board: currentBoardName },
        boardDone: boardIsDone(),
    });
}

/**
 * Tanda 8: si al tablero abierto ya no le queda nada: ni enemigos escritos por pelear, ni nada
 * por explorar, ni nada que coger (`boardLeftovers`). Entonces «Continuar» sale al sitio.
 *
 * @returns {boolean}
 */
function boardIsDone() {
    const { board, gridWidth, gridHeight } = getActiveBoardContext();
    if (!board) return false;
    return boardLeftovers({
        board,
        won: isBoardWon(currentLocationName, currentBoardName),
        fogOn: fogOnFor(board, gridWidth, gridHeight),
        gridWidth,
        gridHeight,
        party: partyMembers.filter(m => !m.dead && (!m.mapPosition?.locationName || m.mapPosition.locationName === currentLocationName))
            .map(m => ({ x: Number(m.mapPosition?.gridX) || 0, y: Number(m.mapPosition?.gridY) || 0 })),
    }).done;
}

/**
 * D-J45: pulsar «Continuar» tras ganar. Con una escena, solo se aparta el panel de victoria (la
 * escena sale encima de la novela y, al acabar, «Continuar» sigue). Con lo siguiente de la
 * campaña en otro sitio, se sale del tablero al sitio; si no, se vuelve al tablero.
 *
 * Se decide con lo de ahora, no con lo que decía el botón al dibujarse: la escena puede haber
 * acabado entre medias.
 *
 * @param {import('../game-engine/ui/shell/scene-director.js').SceneName} next La escena que decía el botón.
 * @param {import('../game-engine/ui/shell/scene-director.js').GameSituation|null} [situation] La de ahora,
 *   con los sitios del pueblo que contó la pantalla (`townPlaces`): sin ellos, en el gremio no se
 *   podría salir del tablero al pueblo.
 * @returns {import('../game-engine/ui/shell/scene-director.js').SceneName} A dónde va la pantalla.
 */
export function followAfterFight(next, situation = null) {
    const step = afterFightNow();
    if (!step) return next;
    if (step.kind === 'story') return 'dialogue';
    const scene = (situation ? continueScene({ ...situation, afterFight: step }) : null) ?? next;
    lastWin = null;
    if ((step.kind === 'next' || step.kind === 'place') && scene === 'exploration' && currentBoardName) {
        setCurrentBoardName('');
        saveCurrentBoard();
        renderLocationMapsPreview();
        if (step.kind === 'next') toastr.info(step.title.replace(/^Lo siguiente: /, ''), 'Lo siguiente', { timeOut: 6000 });
        // Tanda 8: se sale de un tablero al que ya no le queda nada; se dice por qué.
        else toastr.info(step.title, 'Aquí ya no queda nada', { timeOut: 6000 });
    }
    return scene;
}

/**
 * J12.21: lo nuevo del botín frente a lo que ya lleva quien más lo aprovecha (idea 63), para la
 * pantalla de victoria (combat-outcome.js). La tarjeta de antes (`showVictoryScreen`) ya no está.
 *
 * @type {string[]}
 */
let victoryUpgrades = [];

/**
 * T2: el bando pide tregua. Un aviso con sus dos botones; también `/tregua sí|no`.
 */
export function offerTruce() {
    /** @type {any} */ (combatEncounter).truce = 'pending';
    // Todavía no le ha tocado a nadie del grupo desde que la piden (ver `advanceTurnIndex`).
    /** @type {any} */ (combatEncounter).truceSeen = false;
    saveCombatState();
    postCombatNarration(truceLine(getAliveEnemies().map(e => String(e.name))));
    const toast = toastr.info('Aceptarla gana el tablero, pero los que se van no dejan botín. Los tuyos lo juzgarán, la aceptes o no.', '🏳️ Piden tregua', { timeOut: 20000 });
    const buttons = $('<div style="margin-top:6px; display:flex; gap:6px;"></div>');
    buttons.append($('<button class="menu_button truce-yes"></button>').text('Dejarles ir').on('click', () => { answerTruce(true); }));
    buttons.append($('<button class="menu_button truce-no"></button>').text('Sin cuartel').on('click', () => { answerTruce(false); }));
    $(toast).find('.toast-message').append(buttons);
}

/**
 * T2: la respuesta a la tregua.
 *
 * @param {boolean} accept
 * @returns {string}
 */
export function answerTruce(accept) {
    if (!combatEncounter.active || /** @type {any} */ (combatEncounter).truce !== 'pending') {
        toastr.info('Nadie está pidiendo tregua ahora.', 'La tregua');
        return '';
    }
    if (!accept) {
        /** @type {any} */ (combatEncounter).truce = 'refused';
        saveCombatState();
        postCombatNarration('⚔️ [COMBAT] Sin cuartel: vuelven a levantar las armas.');
        judgeDecision('sin-cuartel');
        return '';
    }
    /** @type {any} */ (combatEncounter).truce = 'accepted';
    const leaving = getAliveEnemies();
    for (const enemy of leaving) {
        enemy.currentHp = 0;
        /** @type {any} */ (enemy).fled = true;
    }
    saveCombatState();
    postCombatNarration(`🤝 [COMBAT] Tregua: ${leaving.map(e => e.name).join(', ')} se van. El tablero es vuestro.`);
    noteDeed(`Dejasteis ir a los que pidieron tregua en ${currentBoardName || currentLocationName || 'un combate'}.`);
    judgeDecision('tregua');
    endCombat('victory');
    renderLocationMapsPreview();
    return '';
}

/**
 * B2: quien está en una salida puede irse de la pelea. Un aviso con su botón.
 *
 * @param {any} member
 * @param {number} x
 * @param {number} y
 */
export function offerExit(member, x, y) {
    if (!combatEncounter.active || (Number(member?.hp) || 0) <= 0) return;
    if (!isExit(getActiveBoardContext().terrain, x, y)) return;
    // E1.1: si el tablero se gana saliendo, pisar la salida es salir, sin preguntar.
    if (wantsEscape(getActiveBoardContext().board?.objectives)) {
        leaveThroughExit(member);
        return;
    }
    const toast = toastr.info(`${member.name} está en una salida. Salir le saca de esta pelea: nadie le ataca y ya no actúa. Cuando salgáis todos, se acaba en huida.`, '🚪 Una salida', { timeOut: 12000 });
    $(toast).find('.toast-message').append($('<button class="menu_button exit-leave" style="margin-top:6px;"></button>').text('Salir por aquí').on('click', () => { leaveThroughExit(member); }));
}

/**
 * B2: salir por una salida. Quien sale deja de estar en la pelea; cuando han salido todos los
 * que siguen en pie, se acaba en huida, sin los golpes de la retirada (el camino ya se pagó).
 *
 * @param {any} member
 * @returns {string}
 */
export function leaveThroughExit(member) {
    if (!combatEncounter.active || !member) return '';
    const cell = partyCell(member);
    if (!isExit(getActiveBoardContext().terrain, cell.x, cell.y)) {
        toastr.info(`${member.name} no está en una salida: primero hay que llegar a ella.`, 'Salir');
        return '';
    }
    if ((Number(member.hp) || 0) <= 0 || hasLeft(combatEncounter.left, member.id)) return '';
    // E1.1: quien va solo (el juego le lleva) sale en su turno, y su turno lo acaba la pelea.
    const wasTurn = String(getPartyMemberByTurnEntry(getCurrentTurnEntry())?.id ?? '') === String(member.id)
        && !actsOnItsOwn(getCurrentTurnEntry());
    combatEncounter.left = leaveBoard(combatEncounter.left, member.id);
    postCombatNarration(leaveLine(member.name, stillFighting(partyMembers, combatEncounter.left).length));
    saveCombatState();
    // E1.1: si lo que pedía el tablero era salir, con el último fuera se ha ganado.
    if (checkScenarioOutcome()) return '';
    if (everyoneOut(partyMembers.filter(m => !m.dead), combatEncounter.left)) {
        finishEscape('Todos fuera.');
        return '';
    }
    renderPartyMembers();
    renderLocationMapsPreview();
    // Si le tocaba a él, su turno se acaba aquí.
    if (wasTurn) endPlayerCombatTurn();
    return '';
}

/**
 * B2: la pelea acaba en huida por las salidas. Se deja el tablero sin ganar, se sabe y se juzga,
 * como la retirada de siempre.
 *
 * @param {string} said
 */
function finishEscape(said) {
    // J12.7: en un duelo, los que miran no han huido: quien peleaba ha caído.
    if (brawlOf(combatEncounter)) {
        endCombat('defeat');
        return;
    }
    postCombatNarration(`🏃 [COMBAT] ${said} Os vais de ${currentBoardName || 'aquí'} sin ganar el tablero.`);
    noteDeed(`Salisteis por pies de ${currentBoardName || currentLocationName || 'un combate'}.`);
    savePartyState();
    renderPartyMembers();
    endCombat('fled');
    leaveAfterFleeing();
    renderLocationMapsPreview();
    judgeDecision('retirada');
}

/**
 * Tanda 22: tras huir, el grupo sale del tablero al sitio. Quedarse dentro, con los mismos
 * esperando, era volver a la pelea de la que se acababa de huir.
 */
function leaveAfterFleeing() {
    if (!currentBoardName || combatEncounter.active) return;
    setCurrentBoardName('');
    setCombatBoardSelection({ tokenId: null, boardName: '', locationName: '' });
    saveCurrentBoard();
    if (isShellOpen()) refreshGameShell();
}

/**
 * Idea 22: huir, con su precio dicho antes.
 *
 * @returns {Promise<void>}
 */
export async function retreatFromCombat() {
    if (!combatEncounter.active) return;
    // J12.7: de una pelea sin muertes no se huye: se rinde uno, o se paga una ronda.
    if (brawlOf(combatEncounter)) {
        await brawlTalk();
        return;
    }
    const cell = (/** @type {any} */ pos) => ({ x: Number(pos?.gridX) || 0, y: Number(pos?.gridY) || 0 });
    const plan = planRetreat({
        party: partyMembers.map(m => ({ id: m.id, name: m.name, ...cell(m.mapPosition), hp: Number(m.hp) || 0 })),
        enemies: getAliveEnemies().map(e => ({ id: e.instanceId, name: e.name, ...cell(e), hp: Number(e.currentHp) || 0 })),
        disengaged: readManeuvers(combatEncounter.maneuvers).disengaged,
        distanceFeet: getDistanceInFeet,
    });
    const go = await Popup.show.confirm('¿Huir del combate?', plan.summary);
    if (!go || !combatEncounter.active) return;

    const lines = ['🏃 [COMBAT] El grupo se retira.'];
    for (const blow of plan.blows) {
        const enemy = getEnemyByInstanceId(blow.enemyId);
        const member = partyMembers.find(m => String(m.id) === blow.memberId);
        if (enemy && member && (Number(enemy.currentHp) || 0) > 0) {
            lines.push(`↩️ ${enemy.name} aprovecha que ${member.name} se da la vuelta.`);
            lines.push(resolveEnemyAttackOn(enemy, member));
        }
    }
    postCombatNarration(lines.filter(Boolean).join('\n'));
    noteDeed(`Huisteis de ${currentBoardName || currentLocationName || 'un combate'}.`);
    savePartyState();
    renderPartyMembers();
    endCombat('fled');
    leaveAfterFleeing();
    renderLocationMapsPreview();
    // Idea 28: huir también se juzga.
    judgeDecision('retirada');
}
