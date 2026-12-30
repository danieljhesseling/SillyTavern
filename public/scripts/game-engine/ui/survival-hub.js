/**
 * Panel interactivo de Supervivencia, Cocina, Crafteo y Campamento (`survival-hub.js`).
 *
 * Cinco pestañas claras estilo Ark / Palworld, todo en vivo (no se cierra tras cada acción):
 * 1. Estado y Clima (temperatura efectiva, vitales del grupo, despensa y dormir).
 * 2. Recolectar (nodos del bioma actual + herramientas activas).
 * 3. Cocina (9 recetas con hoguera/caldero y buffos).
 * 4. Crafteo y Planos (Tiers 1–4, puntos de plano y desbloqueo).
 * 5. Campamento y Habilidades (7 estaciones, tareas de compañeros estilo Palworld y 6 barras de XP).
 */

import { computeTemperature, defaultMemberVitals } from '../rules/survival-vitals.js';
import { SURVIVAL_SKILLS, CAMP_TASKS, nextLevelXp, bestTaskForCompanion } from '../rules/survival-skills.js';
import { RESOURCES, nodesForBiome, resolveBiomeKey, toolTierFor } from '../campaign/survival-resources.js';
import {
    CAMP_STATIONS, COOKING_RECIPES, CRAFT_RECIPES,
    canBuildStation, canCookRecipe, canCraftRecipe, isCraftUnlocked,
} from '../campaign/survival-crafting.js';
import {
    TAMEABLE_CREATURES, OUTPOST_COST, BIOME_AILMENTS,
    tamedBonuses, outpostAt, fastTravelOutposts,
} from '../campaign/survival-advanced.js';

/** @param {Record<string, number>} cost @param {Record<string, number>} have */
function costPills(cost, have) {
    const wrap = $('<div class="sv-costs"></div>');
    for (const [id, needed] of Object.entries(cost ?? {})) {
        const res = RESOURCES[/** @type {keyof typeof RESOURCES} */ (id)];
        const qty = have[id] ?? 0;
        const ok = qty >= Number(needed);
        wrap.append(
            $('<span class="sv-cost"></span>')
                .toggleClass('sv-cost-ok', ok)
                .toggleClass('sv-cost-miss', !ok)
                .append(`<i class="fa-solid ${res?.icon ?? 'fa-cube'}"></i> `)
                .append($('<span></span>').text(`${res?.label ?? id} ${qty}/${needed}`)),
        );
    }
    return wrap;
}

/** @param {string} label @param {number} value @param {string} cls @param {string} icon */
function vitalBar(label, value, cls, icon) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    return $('<div class="sv-vbar"></div>')
        .append(
            $('<div class="sv-vbar-head"></div>')
                .append($('<span></span>').append(`<i class="fa-solid ${icon}"></i> ${label}`))
                .append($('<span></span>').text(`${pct}%`)),
        )
        .append(
            $('<div class="sv-vbar-track"></div>')
                .append($(`<div class="sv-vbar-fill ${cls}"></div>`).css('width', `${pct}%`)),
        );
}

/**
 * Abre el panel de Supervivencia y Crafteo.
 *
 * @param {Object} input
 * @param {() => any} input.getState
 * @param {any[]} input.party
 * @param {any} input.location
 * @param {string} input.weather
 * @param {string} input.season
 * @param {string} input.slot
 * @param {boolean} input.sheltered
 * @param {any} [input.pet]
 * @param {string} [input.initialTab]
 * @param {(nodeId: string) => any} input.onGather
 * @param {(recipeId: string) => any} input.onCook
 * @param {(mealId: string, memberId: string) => any} input.onEat
 * @param {() => any} input.onSleep
 * @param {(recipeId: string, memberId: string) => any} input.onCraft
 * @param {(recipeId: string) => any} input.onUnlock
 * @param {(stationId: string) => any} input.onBuild
 * @param {(memberId: string, taskId: string) => any} input.onAssign
 * @param {() => any} input.onCollectCamp
 * @param {(creatureId: string) => any} [input.onTame]
 * @param {() => any} [input.onBuildOutpost]
 * @param {(memberId: string, ailmentId: string) => any} [input.onCureAilment]
 * @param {any} input.Popup
 * @param {any} input.POPUP_TYPE
 */
export async function openSurvivalHub({
    getState, party, location, weather, season, slot, sheltered, pet = null, initialTab = 'estado',
    onGather, onCook, onEat, onSleep, onCraft, onUnlock, onBuild, onAssign, onCollectCamp,
    onTame = null, onBuildOutpost = null, onCureAilment = null,
    Popup, POPUP_TYPE,
}) {
    const alive = (Array.isArray(party) ? party : []).filter(m => m && !m.dead);
    const biome = String(location?.biome || location?.locationType || location?.type || 'exterior');
    const biomeKey = resolveBiomeKey(biome);

    const root = $('<div class="sv-root gs-panel"></div>');
    const header = $('<div class="sv-header"></div>');
    const tabs = $('<div class="sv-tabs"></div>');
    const feedback = $('<div class="sv-feedback"></div>').hide();
    const body = $('<div class="sv-body"></div>');
    root.append(header, tabs, feedback, body);

    let tab = ['estado', 'recolectar', 'cocina', 'crafteo', 'campamento'].includes(initialTab) ? initialTab : 'estado';
    let craftTier = 0; // 0 = todos
    let recipientId = String(alive[0]?.id ?? '');

    const say = (/** @type {string} */ msg, /** @type {'ok'|'warn'} */ kind = 'ok') => {
        if (!msg) return;
        feedback.attr('data-kind', kind).text(msg).show();
    };

    const drawHeader = (/** @type {any} */ state) => {
        header.empty();
        const lead = alive[0] ?? null;
        const leadVitals = lead ? defaultMemberVitals(lead, state.vitals?.[String(lead.id)]) : null;
        const temp = computeTemperature({
            biome, season, slot, weather, sheltered,
            campStations: state.stations,
            member: lead,
            buffs: leadVitals?.buffs ?? [],
        });
        const titleBox = $('<div class="sv-title-box"></div>')
            .append($('<h3 class="sv-title"></h3>').append('<i class="fa-solid fa-fire-burner"></i> Supervivencia y Crafteo'))
            .append($('<div class="sv-sub"></div>').text(`${location?.name || 'En camino'} · Bioma: ${biomeKey} · ${season} · ${weather}`));
        const thermo = $('<div class="sv-thermo"></div>')
            .css('--sv-band-color', temp.band.color)
            .append(`<i class="fa-solid ${temp.band.icon}"></i>`)
            .append($('<div class="sv-thermo-text"></div>')
                .append($('<strong></strong>').text(`${temp.effectiveC} °C · ${temp.band.label}`))
                .append($('<span></span>').text(temp.detail)));
        const bpBadge = $('<div class="sv-bp-badge"></div>')
            .append('<i class="fa-solid fa-scroll"></i> ')
            .append($('<span></span>').text(`${state.skills.blueprintPoints} pts plano`));
        header.append(titleBox, thermo, bpBadge);
    };

    const drawTabs = () => {
        tabs.empty();
        const list = [
            ['estado', 'fa-heart-pulse', 'Estado y Clima'],
            ['recolectar', 'fa-tree', 'Recolectar'],
            ['cocina', 'fa-utensils', 'Cocina'],
            ['crafteo', 'fa-hammer', 'Crafteo y Planos'],
            ['campamento', 'fa-campground', 'Campamento'],
        ];
        for (const [id, icon, label] of list) {
            tabs.append(
                $('<button type="button" class="sv-tab"></button>')
                    .toggleClass('active', tab === id)
                    .append(`<i class="fa-solid ${icon}"></i> `)
                    .append($('<span></span>').text(label))
                    .on('click', () => { tab = id; render(); }),
            );
        }
    };

    const drawEstado = (/** @type {any} */ state) => {
        // Vitales de cada miembro del grupo
        const vitGrid = $('<div class="sv-card-grid"></div>');
        for (const member of alive) {
            const mId = String(member.id);
            const v = defaultMemberVitals(member, state.vitals?.[mId]);
            const temp = computeTemperature({
                biome, season, slot, weather, sheltered,
                campStations: state.stations,
                member,
                buffs: v.buffs,
            });
            const card = $('<div class="sv-card"></div>');
            card.append(
                $('<div class="sv-card-head"></div>')
                    .append($('<strong></strong>').text(String(member.name)))
                    .append($('<span class="sv-pill"></span>').css('border-color', temp.band.color).text(`${temp.effectiveC} °C · ${temp.band.label}`)),
            );
            card.append(
                vitalBar('Saciedad', v.hunger, 'sv-fill-hunger', 'fa-drumstick-bite'),
                vitalBar('Hidratación', v.thirst, 'sv-fill-thirst', 'fa-droplet'),
                vitalBar('Descanso', v.sleep, 'sv-fill-sleep', 'fa-bed'),
            );
            if (v.buffs.length > 0) {
                const buffs = $('<div class="sv-buffs"></div>');
                for (const b of v.buffs) {
                    buffs.append($('<span class="sv-buff"></span>').text(`${b.label} (${b.slotsLeft}f)`));
                }
                card.append(buffs);
            }
            vitGrid.append(card);
        }
        body.append(vitGrid);

        // Acción rápida dormir
        const sleepBar = $('<div class="sv-inline-bar"></div>')
            .append($('<span class="sv-note"></span>').text(sheltered ? 'Estáis bajo techo: dormir recupera mejor.' : state.stations.includes('refugio') ? 'Refugio listo: +25 % recuperación al dormir.' : 'Al raso: un refugio o saco de dormir mejoran el descanso.'))
            .append(
                $('<button type="button" class="menu_button sv-btn-accent"></button>')
                    .append('<i class="fa-solid fa-moon"></i> Descansar / Dormir')
                    .on('click', () => {
                        const res = onSleep();
                        if (res?.line) say(res.line, res.ok === false ? 'warn' : 'ok');
                        render();
                    }),
            );
        body.append(sleepBar);

        // M6.1 · Resumen de fauna domada si hay criaturas
        const tamedInfo = tamedBonuses(state);
        if (tamedInfo.count > 0) {
            body.append(
                $('<div class="sv-inline-bar"></div>').append(
                    $('<span class="sv-note"></span>')
                        .append('<i class="fa-solid fa-paw"></i> ')
                        .append(document.createTextNode(`Fauna domada (${tamedInfo.count}): +${tamedInfo.carryBonus} carga · +${Math.round(tamedInfo.travelBonus * 100)} % viaje`)),
                ),
            );
        }

        // M6.3 · Dolencias de bioma activas
        const ailmentEntries = Object.entries(state.ailments ?? {})
            .flatMap(([mId, ids]) => (Array.isArray(ids) ? ids : []).map(aId => ({ mId, aId: String(aId) })))
            .filter(entry => entry.aId in BIOME_AILMENTS);
        if (ailmentEntries.length > 0) {
            body.append($('<h4 class="sv-sec-title"></h4>').text('Dolencias de bioma'));
            const aGrid = $('<div class="sv-card-grid"></div>');
            for (const { mId, aId } of ailmentEntries) {
                const spec = BIOME_AILMENTS[/** @type {keyof typeof BIOME_AILMENTS} */ (aId)];
                const who = alive.find(m => String(m.id) === String(mId));
                const card = $('<div class="sv-card"></div>');
                card.append(
                    $('<div class="sv-card-head"></div>')
                        .append($('<strong></strong>').append(`<i class="fa-solid fa-virus"></i> ${spec.label}`))
                        .append($('<span class="sv-pill"></span>').text(String(who?.name || mId))),
                );
                card.append($('<div class="sv-desc"></div>').text(spec.desc));
                card.append(costPills(spec.cureCost, state.resources));
                if (typeof onCureAilment === 'function') {
                    card.append(
                        $('<button type="button" class="menu_button sv-btn-accent"></button>')
                            .text('Curar dolencia')
                            .on('click', () => {
                                const res = onCureAilment(mId, aId);
                                if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                                render();
                            }),
                    );
                }
                aGrid.append(card);
            }
            body.append(aGrid);
        }

        // Despensa de platos cocinados
        body.append($('<h4 class="sv-sec-title"></h4>').text('Despensa de platos y brebajes'));
        const mealEntries = Object.entries(state.meals ?? {}).filter(([, q]) => Number(q) > 0);
        if (mealEntries.length === 0) {
            body.append($('<div class="sv-empty"></div>').text('No tienes platos preparados. Construye una Hoguera y cocina algo en la pestaña Cocina.'));
        } else {
            const mGrid = $('<div class="sv-card-grid"></div>');
            for (const [mealId, qty] of mealEntries) {
                const spec = COOKING_RECIPES[/** @type {keyof typeof COOKING_RECIPES} */ (mealId)];
                if (!spec) continue;
                const card = $('<div class="sv-card"></div>');
                card.append(
                    $('<div class="sv-card-head"></div>')
                        .append($('<strong></strong>').append(`<i class="fa-solid ${spec.icon}"></i> ${spec.label}`))
                        .append($('<span class="sv-pill"></span>').text(`×${qty}`)),
                );
                card.append($('<div class="sv-desc"></div>').text(spec.desc));
                const eatRow = $('<div class="sv-eat-row"></div>');
                for (const m of alive.slice(0, 4)) {
                    eatRow.append(
                        $('<button type="button" class="menu_button sv-btn-sm"></button>')
                            .text(`Comer: ${String(m.name).split(' ')[0]}`)
                            .on('click', () => {
                                const res = onEat(mealId, String(m.id));
                                if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                                render();
                            }),
                    );
                }
                card.append(eatRow);
                mGrid.append(card);
            }
            body.append(mGrid);
        }

        // Mochila de recursos
        body.append($('<h4 class="sv-sec-title"></h4>').text('Recursos recolectados'));
        const resEntries = Object.entries(state.resources ?? {}).filter(([, q]) => Number(q) > 0);
        if (resEntries.length === 0) {
            body.append($('<div class="sv-empty"></div>').text('Aún no llevas materiales. Ve a «Recolectar» o vence bestias para conseguirlos.'));
        } else {
            const bag = $('<div class="sv-bag"></div>');
            for (const [id, qty] of resEntries) {
                const spec = RESOURCES[/** @type {keyof typeof RESOURCES} */ (id)];
                bag.append(
                    $('<span class="sv-bag-item"></span>')
                        .append(`<i class="fa-solid ${spec?.icon ?? 'fa-cube'}"></i> `)
                        .append($('<span></span>').text(`${spec?.label ?? id}: `))
                        .append($('<strong></strong>').text(String(qty))),
                );
            }
            body.append(bag);
        }
    };

    const drawRecolectar = (/** @type {any} */ state) => {
        const axe = toolTierFor(alive, 'hacha');
        const pick = toolTierFor(alive, 'pico');
        const knife = toolTierFor(alive, 'cuchillo');
        body.append(
            $('<div class="sv-inline-bar"></div>')
                .append($('<span></span>').text(`Herramientas activas — Hacha: T${axe} · Pico: T${pick} · Cuchillo: T${knife}`))
                .append($('<span class="sv-note"></span>').text('Herramientas de mayor Tier mejoran rendimiento y vetas raras.')),
        );
        const grid = $('<div class="sv-card-grid"></div>');
        for (const node of nodesForBiome(biome)) {
            const sk = state.skills.skills[node.skill] ?? { level: 1, xp: 0 };
            const card = $('<div class="sv-card"></div>');
            card.append(
                $('<div class="sv-card-head"></div>')
                    .append($('<strong></strong>').append(`<i class="fa-solid ${node.icon}"></i> ${node.label}`))
                    .append($('<span class="sv-pill"></span>').text(`CD ${node.dc}`)),
            );
            const yieldsText = node.yields.map(y => RESOURCES[/** @type {keyof typeof RESOURCES} */ (y.id)]?.label ?? y.id).join(', ');
            card.append($('<div class="sv-desc"></div>').text(`Da: ${yieldsText}${node.rareYield ? ` · Raro: ${RESOURCES[/** @type {keyof typeof RESOURCES} */ (node.rareYield.id)]?.label ?? node.rareYield.id} (nv.${node.rareYield.minLevel}${node.rareYield.toolTier ? `, T${node.rareYield.toolTier}` : ''})` : ''}`));
            card.append($('<div class="sv-meta"></div>').text(`Habilidad: ${SURVIVAL_SKILLS[/** @type {keyof typeof SURVIVAL_SKILLS} */ (node.skill)]?.label ?? node.skill} (nv. ${sk.level})`));
            card.append(
                $('<button type="button" class="menu_button sv-btn-accent"></button>')
                    .append(`<i class="fa-solid ${node.icon}"></i> Recolectar`)
                    .on('click', () => {
                        const res = onGather(node.id);
                        if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                        render();
                    }),
            );
            grid.append(card);
        }
        body.append(grid);
    };

    const drawCocina = (/** @type {any} */ state) => {
        const hasFire = state.stations.includes('hoguera');
        const hasCauldron = state.stations.includes('caldero');
        body.append(
            $('<div class="sv-inline-bar"></div>')
                .append($('<span></span>').text(`Estaciones de cocina: ${hasFire ? 'Hoguera ✓' : 'Hoguera ✗'} · ${hasCauldron ? 'Caldero ✓' : 'Caldero ✗'}`)),
        );
        const grid = $('<div class="sv-card-grid"></div>');
        for (const spec of Object.values(COOKING_RECIPES)) {
            const check = canCookRecipe(state, spec.id);
            const card = $('<div class="sv-card"></div>').toggleClass('sv-card-locked', !check.ok);
            card.append(
                $('<div class="sv-card-head"></div>')
                    .append($('<strong></strong>').append(`<i class="fa-solid ${spec.icon}"></i> ${spec.label}`))
                    .append($('<span class="sv-pill"></span>').text(CAMP_STATIONS[/** @type {keyof typeof CAMP_STATIONS} */ (spec.station)]?.label ?? spec.station)),
            );
            card.append($('<div class="sv-desc"></div>').text(spec.desc));
            card.append(costPills(spec.cost, state.resources));
            card.append(
                $('<button type="button" class="menu_button sv-btn-accent"></button>')
                    .prop('disabled', !check.ok)
                    .attr('title', check.reason)
                    .text(check.ok ? 'Cocinar' : check.reason)
                    .on('click', () => {
                        const res = onCook(spec.id);
                        if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                        render();
                    }),
            );
            grid.append(card);
        }
        body.append(grid);
    };

    const drawCrafteo = (/** @type {any} */ state) => {
        const controls = $('<div class="sv-inline-bar"></div>');
        const filterRow = $('<div class="sv-tier-filters"></div>');
        for (const [t, label] of [[0, 'Todos'], [1, 'T1'], [2, 'T2'], [3, 'T3'], [4, 'T4']]) {
            filterRow.append(
                $('<button type="button" class="sv-tier-pill"></button>')
                    .toggleClass('active', craftTier === t)
                    .text(String(label))
                    .on('click', () => { craftTier = Number(t); render(); }),
            );
        }
        const recSel = $('<select class="text_pole sv-select"></select>');
        for (const m of alive) {
            recSel.append($('<option></option>').attr('value', String(m.id)).text(String(m.name)));
        }
        recSel.val(recipientId);
        recSel.on('change', () => { recipientId = String(recSel.val() ?? ''); });
        controls.append(filterRow, $('<label class="sv-rec-label"></label>').text('Entregar a: ').append(recSel));
        body.append(controls);

        const grid = $('<div class="sv-card-grid"></div>');
        for (const spec of Object.values(CRAFT_RECIPES)) {
            if (craftTier > 0 && spec.tier !== craftTier) continue;
            const unlocked = isCraftUnlocked(state, spec.id);
            const check = canCraftRecipe(state, spec.id);
            const card = $('<div class="sv-card"></div>').toggleClass('sv-card-locked', !check.ok && unlocked);
            card.append(
                $('<div class="sv-card-head"></div>')
                    .append($('<strong></strong>').append(`<i class="fa-solid ${spec.icon}"></i> ${spec.label}`))
                    .append($('<span class="sv-pill"></span>').text(`T${spec.tier}`)),
            );
            card.append($('<div class="sv-desc"></div>').text(spec.desc));
            if (spec.station) {
                const stName = CAMP_STATIONS[/** @type {keyof typeof CAMP_STATIONS} */ (spec.station)]?.label ?? spec.station;
                card.append($('<div class="sv-meta"></div>').text(`Estación: ${stName} ${state.stations.includes(spec.station) ? '✓' : '✗'}`));
            }
            card.append(costPills(spec.cost, state.resources));

            if (!unlocked) {
                const canBuy = state.skills.blueprintPoints >= spec.bpCost;
                card.append(
                    $('<button type="button" class="menu_button sv-btn-unlock"></button>')
                        .prop('disabled', !canBuy)
                        .append(`<i class="fa-solid fa-lock-open"></i> Desbloquear plano (${spec.bpCost} pt)`)
                        .on('click', () => {
                            const res = onUnlock(spec.id);
                            if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                            render();
                        }),
                );
            } else {
                card.append(
                    $('<button type="button" class="menu_button sv-btn-accent"></button>')
                        .prop('disabled', !check.ok)
                        .attr('title', check.reason)
                        .text(check.ok ? 'Fabricar' : check.reason)
                        .on('click', () => {
                            const res = onCraft(spec.id, recipientId);
                            if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                            render();
                        }),
                );
            }
            grid.append(card);
        }
        body.append(grid);
    };

    const drawCampamento = (/** @type {any} */ state) => {
        body.append($('<h4 class="sv-sec-title"></h4>').text('Estaciones del campamento'));
        const stGrid = $('<div class="sv-card-grid"></div>');
        for (const spec of Object.values(CAMP_STATIONS)) {
            const built = state.stations.includes(spec.id);
            const check = canBuildStation(state, spec.id);
            const card = $('<div class="sv-card"></div>').toggleClass('sv-card-built', built);
            card.append(
                $('<div class="sv-card-head"></div>')
                    .append($('<strong></strong>').append(`<i class="fa-solid ${spec.icon}"></i> ${spec.label}`))
                    .append($('<span class="sv-pill"></span>').text(built ? 'Construida ✓' : `T${spec.tier}`)),
            );
            card.append($('<div class="sv-desc"></div>').text(spec.desc));
            if (!built) {
                card.append(costPills(spec.cost, state.resources));
                card.append(
                    $('<button type="button" class="menu_button sv-btn-accent"></button>')
                        .prop('disabled', !check.ok)
                        .text(check.ok ? 'Construir' : check.reason)
                        .on('click', () => {
                            const res = onBuild(spec.id);
                            if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                            render();
                        }),
                );
            }
            stGrid.append(card);
        }
        body.append(stGrid);

        // Tareas de compañeros (Palworld)
        body.append(
            $('<div class="sv-inline-bar"></div>')
                .append($('<h4 class="sv-sec-title sv-no-margin"></h4>').text('Tareas del campamento (automatización)'))
                .append(
                    $('<button type="button" class="menu_button sv-btn-accent"></button>')
                        .append('<i class="fa-solid fa-boxes-packing"></i> Recoger producción ahora')
                        .on('click', () => {
                            const res = onCollectCamp();
                            if (res?.line) say(res.line, 'ok');
                            render();
                        }),
                ),
        );
        const taskList = $('<div class="sv-tasks"></div>');
        for (const m of alive) {
            const mId = String(m.id);
            const current = state.assignments?.[mId] || 'ninguna';
            const suggested = bestTaskForCompanion(m);
            const row = $('<div class="sv-task-row"></div>');
            row.append(
                $('<div class="sv-task-who"></div>')
                    .append($('<strong></strong>').text(String(m.name)))
                    .append($('<span class="sv-note"></span>').text(`Sugerido: ${CAMP_TASKS[/** @type {keyof typeof CAMP_TASKS} */ (suggested)]?.label ?? suggested}`)),
            );
            const sel = $('<select class="text_pole sv-select"></select>');
            for (const t of Object.values(CAMP_TASKS)) {
                sel.append($('<option></option>').attr('value', t.id).text(`${t.label} — ${t.desc}`));
            }
            sel.val(current);
            sel.on('change', () => {
                onAssign(mId, String(sel.val() ?? 'ninguna'));
                say(`${m.name} ahora se encarga de: ${CAMP_TASKS[/** @type {keyof typeof CAMP_TASKS} */ (String(sel.val()))]?.label ?? ''}.`, 'ok');
                render();
            });
            row.append(sel);
            taskList.append(row);
        }
        if (pet) {
            taskList.append(
                $('<div class="sv-task-row sv-task-pet"></div>')
                    .append($('<strong></strong>').append('<i class="fa-solid fa-paw"></i> Mascota del grupo'))
                    .append($('<span class="sv-note"></span>').text('Ayuda automáticamente con bayas, caza menor y vigilancia (+1).')),
            );
        }
        body.append(taskList);

        // M6.2 · Puestos avanzados en el mapa
        const hereName = String(location?.name || '').trim();
        const hereOutpost = hereName ? outpostAt(state, hereName) : null;
        const outposts = fastTravelOutposts(state);
        body.append($('<h4 class="sv-sec-title"></h4>').text('Puestos avanzados (viaje rápido y refugio)'));
        const opCard = $('<div class="sv-card"></div>').toggleClass('sv-card-built', Boolean(hereOutpost));
        opCard.append(
            $('<div class="sv-card-head"></div>')
                .append($('<strong></strong>').append('<i class="fa-solid fa-campground"></i> Puesto en esta ubicación'))
                .append($('<span class="sv-pill"></span>').text(hereOutpost ? 'Establecido ✓' : 'Sin puesto')),
        );
        if (hereOutpost) {
            opCard.append($('<div class="sv-desc"></div>').text(`${hereName} cuenta con refugio seguro y punto de viaje rápido.`));
        } else {
            opCard.append($('<div class="sv-desc"></div>').text(`Levanta un puesto avanzado en ${hereName || 'este lugar'} para dormir a salvo y viajar rápido.`));
            opCard.append(costPills(OUTPOST_COST, state.resources));
            if (typeof onBuildOutpost === 'function') {
                opCard.append(
                    $('<button type="button" class="menu_button sv-btn-accent"></button>')
                        .text('Fundar puesto avanzado aquí')
                        .on('click', () => {
                            const res = onBuildOutpost();
                            if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                            render();
                        }),
                );
            }
        }
        if (outposts.length > 0) {
            opCard.append(
                $('<div class="sv-meta"></div>').text(`Red activa (${outposts.length}): ${outposts.map(o => o.locationName).join(', ')}`),
            );
        }
        body.append(opCard);

        // M6.1 · Fauna domable y monturas
        const tamedIds = new Set((Array.isArray(state.tamed) ? state.tamed : []).map((/** @type {any} */ t) => typeof t === 'string' ? t : String(t?.id || '')));
        body.append($('<h4 class="sv-sec-title"></h4>').text('Fauna domable y monturas'));
        const fGrid = $('<div class="sv-card-grid"></div>');
        for (const creature of Object.values(TAMEABLE_CREATURES)) {
            const isTamed = tamedIds.has(creature.id);
            const card = $('<div class="sv-card"></div>').toggleClass('sv-card-built', isTamed);
            card.append(
                $('<div class="sv-card-head"></div>')
                    .append($('<strong></strong>').append(`<i class="fa-solid fa-paw"></i> ${creature.label}`))
                    .append($('<span class="sv-pill"></span>').text(isTamed ? 'Domada ✓' : creature.biome)),
            );
            card.append($('<div class="sv-desc"></div>').text(creature.desc));
            if (!isTamed) {
                card.append(costPills(creature.cost, state.resources));
                if (typeof onTame === 'function') {
                    card.append(
                        $('<button type="button" class="menu_button sv-btn-accent"></button>')
                            .text('Domar')
                            .on('click', () => {
                                const res = onTame(creature.id);
                                if (res?.line) say(res.line, res.ok ? 'ok' : 'warn');
                                render();
                            }),
                    );
                }
            }
            fGrid.append(card);
        }
        body.append(fGrid);

        // Habilidades de supervivencia
        body.append($('<h4 class="sv-sec-title"></h4>').text('Habilidades de supervivencia'));
        const skGrid = $('<div class="sv-skill-grid"></div>');
        for (const spec of Object.values(SURVIVAL_SKILLS)) {
            const entry = state.skills.skills[spec.id] ?? { level: 1, xp: 0 };
            const next = nextLevelXp(entry.level);
            const pct = next > 0 ? Math.min(100, Math.round((entry.xp / next) * 100)) : 100;
            skGrid.append(
                $('<div class="sv-skill-card"></div>')
                    .append(
                        $('<div class="sv-card-head"></div>')
                            .append($('<strong></strong>').append(`<i class="fa-solid ${spec.icon}"></i> ${spec.label}`))
                            .append($('<span class="sv-pill"></span>').text(`Nv. ${entry.level}`)),
                    )
                    .append($('<div class="sv-vbar-track"></div>').append($('<div class="sv-vbar-fill sv-fill-xp"></div>').css('width', `${pct}%`)))
                    .append($('<div class="sv-meta"></div>').text(next > 0 ? `XP ${entry.xp} / ${next} · bono +${Math.floor(entry.level / 2)}` : `Nivel máximo · bono +${Math.floor(entry.level / 2)}`)),
            );
        }
        body.append(skGrid);
    };

    const render = () => {
        const state = getState();
        drawHeader(state);
        drawTabs();
        body.empty();
        if (tab === 'estado') drawEstado(state);
        else if (tab === 'recolectar') drawRecolectar(state);
        else if (tab === 'cocina') drawCocina(state);
        else if (tab === 'crafteo') drawCrafteo(state);
        else drawCampamento(state);
    };

    render();

    const popup = new Popup(root[0], POPUP_TYPE.TEXT, '', {
        okButton: 'Cerrar',
        wide: true,
        large: true,
        allowVerticalScrolling: true,
    });
    await popup.show();
}
