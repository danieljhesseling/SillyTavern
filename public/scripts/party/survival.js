/**
 * Cableado de Supervivencia, Cocina, Crafteo y Campamento (`party/survival.js`).
 *
 * Une los módulos puros (`rules/survival-vitals.js`, `rules/survival-skills.js`,
 * `campaign/survival-resources.js`, `campaign/survival-crafting.js` y `ui/survival-hub.js`)
 * con `chat_metadata`, el grupo, la crónica y la interfaz principal.
 */

import { POPUP_TYPE, Popup } from '../popup.js';
import { chat_metadata, saveMetadata } from '../../script.js';
import { addItemToInventory, createItem } from '../dnd-system.js';
import { createSeededRandom } from '../game-engine/combat/seeded-random.js';
import { derive } from '../game-engine/campaign/seed.js';
import {
    defaultMemberVitals, tickVitals, applySleepRecovery, survivalAlertLevel,
} from '../game-engine/rules/survival-vitals.js';
import { gainSurvivalXp } from '../game-engine/rules/survival-skills.js';
import {
    normalizeMasteryState, gainMasteryXp, masteryBonus, masterySummary,
} from '../game-engine/rules/skill-mastery.js';
import {
    RESOURCES, addResources, gatherFromNode, harvestEnemyResources,
} from '../game-engine/campaign/survival-resources.js';
import {
    normalizeSurvivalState, buildStation, cookRecipe, eatMeal, craftRecipe,
    unlockCraftBlueprint, assignCompanionTask, runCampProduction,
} from '../game-engine/campaign/survival-crafting.js';
import {
    tameCreature, tamedBonuses, buildOutpost, outpostAt, rollBiomeAilment, cureBiomeAilment,
} from '../game-engine/campaign/survival-advanced.js';
import { openSurvivalHub } from '../game-engine/ui/survival-hub.js';
import { isShellOpen, refreshGameShell } from '../game-engine/ui/shell/game-shell.js';
import { relieve } from '../game-engine/rules/needs.js';
import { SURVIVAL_STATE_KEY, CLIMATE_KEY, SKILL_MASTERY_KEY, GUILD_PROGRESSION_KEY } from './keys.js';
import { recordNoticeProgress } from '../game-engine/campaign/notice-board.js';
import { systemOn } from '../game-engine/campaign/parked.js';
import { combatEncounter, currentBoardName, currentLocationName, partyMembers } from './state.js';
import { currentPet } from './pet.js';
import { hereLocation, currentSeason, weatherHere, seedOfWorld } from './world.js';
import { campaignDay, getCurrentSlotLabel, spendDayPart } from './time.js';
import { postCombatNarration } from './narration.js';
import { currentSurvival } from './modes.js';
import { applyFall } from './combat-flow.js';
import { savePartyState, renderPartyMembers } from './roster.js';
import { rollDiceDetailed } from './combat-rules.js';

/**
 * Lee y normaliza el estado de supervivencia de la partida actual, asegurando vitales para
 * todos los miembros vivos del grupo.
 */
export function readPartySurvival() {
    const state = normalizeSurvivalState(chat_metadata?.[SURVIVAL_STATE_KEY]);
    for (const m of partyMembers) {
        if (!m || m.dead) continue;
        const id = String(m.id);
        if (!state.vitals[id]) state.vitals[id] = defaultMemberVitals(m);
    }
    return state;
}

/**
 * Guarda el estado de supervivencia en `chat_metadata`.
 *
 * @param {any} next
 */
export function savePartySurvival(next) {
    if (!chat_metadata) return;
    chat_metadata[SURVIVAL_STATE_KEY] = normalizeSurvivalState(next);
    saveMetadata();
}

/** @returns {boolean} */
function isShelteredNow() {
    const loc = hereLocation();
    const type = String(loc?.locationType || loc?.type || '').toLowerCase();
    if (!currentBoardName && ['village', 'city', 'ciudad', 'aldea', 'pueblo', 'port'].includes(type)) return true;
    return Boolean(currentLocationName && outpostAt(readPartySurvival(), currentLocationName));
}

/** @returns {string} */
function currentBiome() {
    const loc = hereLocation();
    return String(loc?.biome || loc?.locationType || loc?.type || 'exterior');
}

/**
 * Resumen breve para el indicador de la barra superior.
 */
/**
 * G3: Actualiza progreso automático del encargo activo sin importar `party/hub.js` (evita ciclos).
 *
 * @param {{kind: 'craft'|'gather', recipeId?: string, resources?: Record<string, number>}} event
 */
function syncNoticeFromSurvival(event) {
    if (!chat_metadata) return;
    const res = recordNoticeProgress(chat_metadata[GUILD_PROGRESSION_KEY], event);
    if (res.updated) {
        chat_metadata[GUILD_PROGRESSION_KEY] = res.state;
        saveMetadata();
        if (res.justCompleted) {
            postCombatNarration(`📌 [TABLÓN] ${res.line}`);
            if (typeof toastr !== 'undefined' && toastr?.success) {
                toastr.success(res.line, 'Encargo listo para entregar', { timeOut: 7000 });
            }
        }
    }
}

export function survivalStatusSummary() {
    const state = readPartySurvival();
    return survivalAlertLevel(state.vitals);
}

/**
 * Bonificaciones de las estaciones del campamento y vigilantes para `party/travel.js`.
 */
export function survivalCampProtection() {
    if (!systemOn('survival')) {
        return {
            hasFire: false, hasShelter: false, hasPalisade: false, extraWarmth: 0, riskFactor: 1.0,
            watchBonus: 0, tamedCarryBonus: 0, tamedTravelBonus: 0,
        };
    }
    const state = readPartySurvival();
    const hasFire = state.stations.includes('hoguera');
    const hasShelter = state.stations.includes('refugio');
    const hasPalisade = state.stations.includes('empalizada');
    let watchBonus = hasPalisade ? 2 : 0;
    for (const m of partyMembers) {
        if (!m || m.dead) continue;
        if (state.assignments[String(m.id)] === 'vigilar') watchBonus += 3;
    }
    if (currentPet()) watchBonus += 1;
    const tamed = tamedBonuses(state);
    watchBonus += tamed.taskBonuses.vigilar || 0;
    return {
        hasFire,
        hasShelter,
        hasPalisade,
        extraWarmth: (hasFire ? 12 : 0) + (hasShelter ? 10 : 0) + (state.stations.includes('forja') ? 6 : 0),
        riskFactor: hasPalisade ? 0.65 : 1.0,
        watchBonus,
        tamedCarryBonus: tamed.carryBonus,
        tamedTravelBonus: tamed.travelBonus,
    };
}

/**
 * M6 · Acciones de supervivencia avanzada (doma, puestos avanzados y cura de dolencias).
 */
export function tamePartyCreature(creatureId) {
    const res = tameCreature(readPartySurvival(), creatureId);
    if (res.ok) {
        savePartySurvival(res.state);
        postCombatNarration(`🐺 [SUPERVIVENCIA] ${res.line}`);
        if (isShellOpen()) refreshGameShell();
    }
    return res;
}

export function foundPartyOutpost(locationName = currentLocationName) {
    const loc = hereLocation();
    const res = buildOutpost(readPartySurvival(), {
        locationName: String(locationName || ''),
        regionId: String(loc?.regionId || ''),
        day: campaignDay(),
    });
    if (res.ok) {
        savePartySurvival(res.state);
        postCombatNarration(`🏕️ [SUPERVIVENCIA] ${res.line}`);
        if (isShellOpen()) refreshGameShell();
    }
    return res;
}

export function checkPartyBiomeAilment(tempBand = 'templado') {
    const rng = createSeededRandom(derive(seedOfWorld(), 'ailment', `${campaignDay()}-${getCurrentSlotLabel()}`));
    const protectedByOutpost = Boolean(currentLocationName && outpostAt(readPartySurvival(), currentLocationName));
    return rollBiomeAilment({ biome: currentBiome(), tempBand, protectedByOutpost, random: rng });
}

export function curePartyBiomeAilment(memberId, ailmentId) {
    const res = cureBiomeAilment(readPartySurvival(), memberId, ailmentId);
    if (res.ok) {
        savePartySurvival(res.state);
        postCombatNarration(`🧪 [SUPERVIVENCIA] ${res.line}`);
        if (isShellOpen()) refreshGameShell();
    }
    return res;
}

/**
 * Avanza vitales, temperatura y opcionalmente la producción pasiva del campamento.
 *
 * Aparcado (`parked.js`), nada. Encendido, solo cuenta donde la campaña pide pasar hambre y sed
 * (`survival.needs`), y quien llega a cero **cae** por la misma puerta que en un combate: antes
 * lo mataba aquí mismo, y dormir tres noches seguidas acababa con el grupo entero.
 *
 * @param {number} hours
 * @param {{sheltered?: boolean, runProduction?: boolean}} [options]
 */
export function tickPartySurvival(hours, options = {}) {
    if (!systemOn('survival') || !currentSurvival()?.needs) return;
    if (!chat_metadata || hours <= 0) return;
    let state = readPartySurvival();
    const biome = currentBiome();
    const season = String(currentSeason() || 'primavera');
    const slot = String(getCurrentSlotLabel() || 'manana');
    const weather = String(weatherHere() || chat_metadata?.[CLIMATE_KEY] || 'despejado');
    const sheltered = options.sheltered ?? isShelteredNow();
    /** @type {string[]} */
    const alerts = [];
    let partyChanged = false;

    for (const member of partyMembers) {
        if (!member || member.dead) continue;
        const id = String(member.id);
        const tick = tickVitals({
            vitals: state.vitals[id],
            hours,
            biome,
            season,
            slot,
            weather,
            sheltered,
            campStations: state.stations,
            member,
        });
        state.vitals[id] = tick.vitals;
        if (tick.damage > 0) {
            member.hp = Math.max(0, (Number(member.hp) || 0) - tick.damage);
            partyChanged = true;
            if (member.hp <= 0 && !member.dead) {
                const causeText = tick.damageCauses?.length > 0 ? tick.damageCauses.join(' y ') : 'agotamiento extremo';
                const fallLine = `${member.name} cae por ${causeText}.`;
                postCombatNarration(`💀 [SUPERVIVENCIA] ${fallLine}`);
                if (typeof toastr !== 'undefined' && toastr?.error) {
                    toastr.error(fallLine, 'Sin fuerzas', { timeOut: 9000 });
                }
                applyFall(member, /hipotermia/.test(causeText) ? 'frio' : '');
            }
        }
        alerts.push(...tick.alerts);
    }

    if (options.runProduction) {
        const rng = createSeededRandom(derive(seedOfWorld(), 'camp-prod', String(campaignDay())));
        const prod = runCampProduction({ state, party: partyMembers, pet: currentPet(), random: rng });
        state = prod.state;
        const resLine = Object.entries(prod.produced)
            .map(([id, n]) => `${n} ${RESOURCES[/** @type {keyof typeof RESOURCES} */ (id)]?.label ?? id}`)
            .join(', ');
        if (resLine || prod.lines.length > 0) {
            postCombatNarration(`⛺ [SUPERVIVENCIA] Campamento: ${resLine || prod.lines.join(' ')}`);
        }
    }

    state.lastTickDay = campaignDay();
    if (!sheltered && hours >= 4) {
        const lead = partyMembers.find(m => m && !m.dead);
        if (lead) {
            const leadBand = String(state.vitals[String(lead.id)]?.thermalBand || 'templado');
            const rng = createSeededRandom(derive(seedOfWorld(), 'ailment-tick', `${campaignDay()}-${getCurrentSlotLabel()}`));
            const protectedByOutpost = Boolean(currentLocationName && outpostAt(state, currentLocationName));
            const ailment = rollBiomeAilment({ biome, tempBand: leadBand, protectedByOutpost, random: rng });
            if (ailment) {
                const mId = String(lead.id);
                const ailments = state.ailments && typeof state.ailments === 'object' ? { ...state.ailments } : {};
                const curList = Array.isArray(ailments[mId]) ? [...ailments[mId]] : [];
                if (!curList.includes(ailment.id)) {
                    curList.push(ailment.id);
                    ailments[mId] = curList;
                    state.ailments = ailments;
                    alerts.push(`${lead.name} contrae ${ailment.label}.`);
                }
            }
        }
    }
    savePartySurvival(state);
    if (partyChanged) {
        savePartyState();
        renderPartyMembers();
        if (isShellOpen()) refreshGameShell();
    }
    if (alerts.length > 0) {
        postCombatNarration(`🥶 [SUPERVIVENCIA] ${alerts.slice(0, 2).join(' ')}`);
    }
}

/**
 * Alimenta e hidrata al grupo desde una posada, sincronizando `needs.js` y `survival-vitals.js`.
 *
 * @param {{hunger?: number, thirst?: number}} [options]
 */
export function feedPartyFromTavern({ hunger = 80, thirst = 80 } = {}) {
    if (!chat_metadata) return;
    for (const m of partyMembers) {
        if (!m || m.dead) continue;
        m.needs = relieve(m, 'ate');
        m.needs = relieve(m, 'drank');
    }
    if (!systemOn('survival')) {
        savePartyState();
        return;
    }
    const state = readPartySurvival();
    for (const m of partyMembers) {
        if (!m || m.dead) continue;
        const id = String(m.id);
        const cur = defaultMemberVitals(m, state.vitals[id]);
        state.vitals[id] = {
            ...cur,
            hunger: Math.min(100, Math.max(cur.hunger, hunger)),
            thirst: Math.min(100, Math.max(cur.thirst, thirst)),
        };
    }
    savePartySurvival(state);
    savePartyState();
}

/**
 * Recupera descanso en `survivalState` al dormir.
 *
 * @param {number} [hours]
 * @param {{sheltered?: boolean}} [options]
 */
export function recoverPartySleep(hours = 8, options = {}) {
    // Con el sueño de siempre (`rules/needs.js`) ya se cuenta en `campaign.rest`.
    if (!systemOn('survival')) return;
    const state = readPartySurvival();
    const sheltered = options.sheltered ?? isShelteredNow();
    for (const m of partyMembers) {
        if (!m || m.dead) continue;
        const id = String(m.id);
        const rec = applySleepRecovery({ vitals: state.vitals[id], hours, sheltered, campStations: state.stations, member: m });
        state.vitals[id] = rec.vitals;
        // Una cabezada no es una noche.
        if (hours >= 6) m.needs = relieve(m, 'slept');
    }
    savePartySurvival(state);
    savePartyState();
}

/**
 * Despiece automático al derrotar una bestia o monstruo en combate.
 *
 * @param {any} enemy
 * @param {() => number} random
 * @returns {string}
 */
export function recordBeastHarvest(enemy, random) {
    if (!chat_metadata || !systemOn('survival')) return '';
    const gained = harvestEnemyResources(enemy, random);
    if (Object.keys(gained).length === 0) return '';
    const state = readPartySurvival();
    state.resources = addResources(state.resources, gained);
    const xp = gainSurvivalXp(state.skills, 'caza', 10);
    state.skills = xp.state;
    savePartySurvival(state);
    const text = Object.entries(gained)
        .map(([id, n]) => `${n} ${RESOURCES[/** @type {keyof typeof RESOURCES} */ (id)]?.label ?? id}`)
        .join(', ');
    return `Despiece de ${enemy?.name || 'criatura'}: ${text}.${xp.line ? ` ${xp.line}` : ''}`;
}

/**
 * Añade recursos básicos y XP al usar el botón/comando clásico «Cazar y forrajear».
 *
 * @param {boolean} success
 */
export function rewardForageResources(success) {
    if (!chat_metadata || !systemOn('survival')) return;
    const state = readPartySurvival();
    const delta = success ? { bayas: 2, agua_pura: 2, hierbas: 1 } : { agua_pura: 1 };
    state.resources = addResources(state.resources, delta);
    const xp = gainSurvivalXp(state.skills, 'recoleccion', success ? 12 : 6);
    state.skills = xp.state;
    for (const m of partyMembers) {
        if (!m || m.dead) continue;
        const id = String(m.id);
        const cur = defaultMemberVitals(m, state.vitals[id]);
        state.vitals[id] = {
            ...cur,
            hunger: Math.min(100, cur.hunger + (success ? 35 : 0)),
            thirst: Math.min(100, cur.thirst + 40),
        };
    }
    savePartySurvival(state);
}

/**
 * Abre el panel interactivo de Supervivencia, Cocina, Crafteo y Campamento.
 *
 * @param {string} [initialTab]
 */
export async function openSurvivalHubPanel(initialTab = 'estado') {
    if (!systemOn('survival')) {
        toastr.info('La supervivencia y el crafteo están aparcados por ahora.', 'Supervivencia');
        return;
    }
    if (!chat_metadata) {
        toastr.info('Abre una partida primero.', 'Supervivencia');
        return;
    }
    if (combatEncounter.active) {
        toastr.warning('No puedes gestionar el campamento en plena pelea.', 'Supervivencia');
        return;
    }
    const loc = hereLocation() ?? { name: currentLocationName || 'En camino', biome: 'exterior' };
    const biome = currentBiome();
    const season = String(currentSeason() || 'primavera');
    const slot = String(getCurrentSlotLabel() || 'manana');
    const weather = String(weatherHere() || chat_metadata?.[CLIMATE_KEY] || 'despejado');
    const sheltered = isShelteredNow();

    await openSurvivalHub({
        getState: readPartySurvival,
        party: partyMembers,
        location: loc,
        weather,
        season,
        slot,
        sheltered,
        pet: currentPet(),
        initialTab,
        onGather: (nodeId) => {
            const state = readPartySurvival();
            const rng = createSeededRandom(derive(seedOfWorld(), 'gather', nodeId, String(Date.now())));
            const res = gatherFromNode({
                nodeId,
                biome,
                skillState: state.skills,
                party: partyMembers,
                random: rng,
                rollD20: () => rollDiceDetailed('1d20', 20).total,
            });
            if (res.ok) {
                state.resources = addResources(state.resources, res.gained);
                const xp = gainSurvivalXp(state.skills, res.skillId, res.xp);
                state.skills = xp.state;
                savePartySurvival(state);
                syncNoticeFromSurvival({ kind: 'gather', resources: state.resources });
                const full = `${res.line}${xp.line ? ` ${xp.line}` : ''}`;
                postCombatNarration(`🌿 [SUPERVIVENCIA] ${full}`);
                if (isShellOpen()) refreshGameShell();
                return { ok: true, line: full };
            }
            return { ok: false, line: res.line };
        },
        onCook: (recipeId) => {
            const res = cookRecipe(readPartySurvival(), recipeId);
            if (res.ok) {
                savePartySurvival(res.state);
                syncNoticeFromSurvival({ kind: 'craft', recipeId });
                awardSkillMastery('magia', 8);
                postCombatNarration(`🍲 [COCINA] ${res.line}`);
                if (isShellOpen()) refreshGameShell();
            }
            return res;
        },
        onEat: (mealId, memberId) => {
            const member = partyMembers.find(m => String(m.id) === String(memberId));
            const res = eatMeal(readPartySurvival(), mealId, String(memberId), member);
            if (res.ok) {
                if (member) {
                    if (res.hpGain > 0) member.hp = Math.min(Number(member.maxHp) || member.hp, (Number(member.hp) || 0) + res.hpGain);
                    if (res.tempHpGain > 0) {
                        const m = /** @type {any} */ (member);
                        m.tempHp = Math.max(Number(m.tempHp) || 0, res.tempHpGain);
                    }
                    member.needs = relieve(member, 'ate');
                }
                savePartySurvival(res.state);
                savePartyState();
                postCombatNarration(`🍖 [COCINA] ${member?.name || 'Alguien'} toma ${res.line}`);
                if (isShellOpen()) refreshGameShell();
            }
            return res;
        },
        onSleep: () => {
            recoverPartySleep(8);
            spendDayPart('descanso', { label: 'Descansar en el campamento' });
            postCombatNarration('🌙 [SUPERVIVENCIA] El grupo descansa y recupera fuerzas.');
            if (isShellOpen()) refreshGameShell();
            return { ok: true, line: 'Habéis descansado y recuperado energía.' };
        },
        onUnlock: (recipeId) => {
            const res = unlockCraftBlueprint(readPartySurvival(), recipeId);
            if (res.ok) {
                savePartySurvival(res.state);
                postCombatNarration(`📐 [CRAFTEO] ${res.line}`);
                if (isShellOpen()) refreshGameShell();
            }
            return res;
        },
        onCraft: (recipeId, memberId) => {
            const res = craftRecipe(readPartySurvival(), recipeId);
            if (res.ok && res.item) {
                const recipient = partyMembers.find(m => String(m.id) === String(memberId)) ?? partyMembers[0];
                if (recipient) {
                    addItemToInventory(/** @type {any} */ (recipient), createItem(/** @type {any} */ (res.item)));
                    savePartyState();
                }
                savePartySurvival(res.state);
                syncNoticeFromSurvival({ kind: 'craft', recipeId });
                awardSkillMastery(/arco|ballesta|flech/i.test(String(res.item?.name || '')) ? 'arcos' : 'espadas', 8);
                const line = `${res.line}${recipient ? ` Entregado a ${recipient.name}.` : ''}`;
                postCombatNarration(`⚒️ [CRAFTEO] ${line}`);
                if (isShellOpen()) refreshGameShell();
                return { ok: true, line };
            }
            return res;
        },
        onBuild: (stationId) => {
            const res = buildStation(readPartySurvival(), stationId);
            if (res.ok) {
                savePartySurvival(res.state);
                postCombatNarration(`⛺ [SUPERVIVENCIA] ${res.line}`);
                if (isShellOpen()) refreshGameShell();
            }
            return res;
        },
        onAssign: (memberId, taskId) => {
            const next = assignCompanionTask(readPartySurvival(), memberId, taskId);
            savePartySurvival(next);
            return { ok: true };
        },
        onCollectCamp: () => {
            const rng = createSeededRandom(derive(seedOfWorld(), 'camp-manual', String(Date.now())));
            const prod = runCampProduction({ state: readPartySurvival(), party: partyMembers, pet: currentPet(), random: rng });
            savePartySurvival(prod.state);
            const resLine = Object.entries(prod.produced)
                .map(([id, n]) => `${n} ${RESOURCES[/** @type {keyof typeof RESOURCES} */ (id)]?.label ?? id}`)
                .join(', ');
            const line = resLine || prod.lines.join(' ') || 'Asigna tareas a los compañeros o construye la red de trampas para producir recursos.';
            if (resLine) postCombatNarration(`⛺ [SUPERVIVENCIA] Producción recogida: ${resLine}.`);
            if (isShellOpen()) refreshGameShell();
            return { ok: true, line };
        },
        onTame: (creatureId) => tamePartyCreature(creatureId),
        onBuildOutpost: () => foundPartyOutpost(currentLocationName),
        onCureAilment: (memberId, ailmentId) => curePartyBiomeAilment(memberId, ailmentId),
        Popup,
        POPUP_TYPE,
    });
}

/** SK5.1: Lee el estado normalizado de maestrías por uso. */
export function readSkillMastery() {
    return normalizeMasteryState(chat_metadata?.[SKILL_MASTERY_KEY]);
}

/**
 * SK5.1: Otorga XP pasiva en una disciplina y narra si sube de nivel.
 *
 * @param {string} disciplineId
 * @param {number} [amount]
 */
export function awardSkillMastery(disciplineId, amount = 10) {
    if (!systemOn('survival')) return null;
    const res = gainMasteryXp(readSkillMastery(), disciplineId, amount);
    if (chat_metadata) {
        chat_metadata[SKILL_MASTERY_KEY] = res.state;
        saveMetadata();
    }
    if (res.leveledUp && res.line) {
        postCombatNarration(`✨ [APRENDIZAJE] ${res.line}`);
    }
    return res;
}

/**
 * SK5.1: Devuelve el bono actual de una disciplina.
 *
 * @param {string} disciplineId
 */
export function currentMasteryBonus(disciplineId) {
    return masteryBonus(readSkillMastery(), disciplineId);
}

/** SK5.1: Resumen de las 6 disciplinas de maestría. */
export function partyMasterySummary() {
    return masterySummary(readSkillMastery());
}
