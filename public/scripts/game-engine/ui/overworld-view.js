/**
 * Visor Interactivo de Overworld 2D (Pilar SK1 · `overworld-view.js`).
 *
 * Incluye:
 * - Brújula superior estilo Skyrim (`compassMarkers`) con rumbos y `?` para sitios sin descubrir.
 * - Rejilla 2D navegable con niebla de guerra (`ow-hidden`, `ow-seen`, `ow-visible`), POIs y actores móviles.
 * - Tinte visual por franja horaria (`day`, `dusk`, `night`).
 * - Panel lateral con acciones *in situ* (Acampar, Recolectar, Supervivencia, Puesto avanzado) y
 *   soporte de teclado (`WASD` / flechas) + clic/toque.
 */

import { OVERWORLD_TERRAINS, POI_KINDS, compassMarkers } from '../world/overworld-grid.js';
import { tileResourceStatus } from '../world/overworld-resources.js';
import { noticeTargetCoords, evaluateNoticeProgress } from '../campaign/notice-board.js';

/** @param {string} slotLabel @returns {'day'|'dusk'|'night'} */
function timeBandFor(slotLabel) {
    const s = String(slotLabel || '').toLowerCase();
    if (/noche/.test(s)) return 'night';
    if (/tarde|ocaso/.test(s)) return 'dusk';
    return 'day';
}

/**
 * Abre el mapa Overworld interactivo paso a paso.
 *
 * @param {Object} input
 * @param {() => any} input.getState
 * @param {(toX: number, toY: number) => any} input.onStep
 * @param {(poi: any) => any} [input.onFastTravel]
 * @param {() => any} [input.onCampHere]
 * @param {() => any} [input.onGatherHere]
 * @param {() => any} [input.onBuildOutpostHere]
 * @param {() => void} [input.onOpenSurvival]
 * @param {(poi: any) => any} [input.onEnterLocation]
 * @param {(poi: any) => any} [input.onExplorePoi]
 * @param {(actor: any) => any} [input.onInteractActor]
 * @param {(nodeId: string) => any} [input.onHarvestNode]
 * @param {() => number} [input.getDay]
 * @param {() => any} [input.getActiveNotice]
 * @param {() => Record<string, number>} [input.getSurvivalResources]
 * @param {() => string} [input.getCurrentLocation]
 * @param {() => void} [input.onOpenNoticeBoard]
 * @param {() => void} [input.onSwitchToNodeMap]
 * @param {string} [input.slotLabel]
 * @param {string} [input.weather]
 * @param {string} [input.season]
 * @param {any} input.Popup
 * @param {any} input.POPUP_TYPE
 */
export async function openOverworldView({
    getState, onStep, onFastTravel = null, onCampHere = null, onGatherHere = null,
    onBuildOutpostHere = null, onOpenSurvival = null, onEnterLocation = null,
    onExplorePoi = null, onInteractActor = null, onHarvestNode = null, getDay = () => 1,
    getActiveNotice = () => null, getSurvivalResources = () => ({}), getCurrentLocation = () => '', onOpenNoticeBoard = null,
    onSwitchToNodeMap = null,
    slotLabel = 'Mañana', weather = 'despejado', season = 'primavera', Popup, POPUP_TYPE,
}) {
    const root = $('<div class="ow-root gs-panel"></div>').attr('data-time', timeBandFor(slotLabel));
    const head = $('<div class="ow-head"></div>');
    const compass = $('<div class="ow-compass" aria-label="Brújula"></div>');
    const body = $('<div class="ow-body"></div>');
    const boardWrap = $('<div class="ow-board-wrap"></div>');
    const grid = $('<div class="ow-grid"></div>');
    const side = $('<aside class="ow-side"></aside>');
    const hoverBar = $('<div class="ow-hover-bar"></div>').text('Pasa el ratón por una casilla explorada para ver terreno, coste y recursos.');
    const legendBox = $('<div class="ow-legend-box"></div>').hide()
        .append('<span><i class="fa-solid fa-person-hiking"></i> Grupo</span>')
        .append('<span><i class="fa-solid fa-house-chimney"></i> Pueblo</span>')
        .append('<span><i class="fa-solid fa-dungeon"></i> Cueva/Ruina</span>')
        .append('<span><i class="fa-solid fa-skull"></i> Hostil</span>')
        .append('<span><i class="fa-solid fa-cart-flatbed"></i> Caravana</span>')
        .append('<span><i class="fa-solid fa-star"></i> Encargo activo</span>');
    const log = $('<div class="ow-log"></div>').text('Pulsa una casilla adyacente o usa WASD / flechas para caminar.');
    boardWrap.append(grid);
    body.append(boardWrap, side);
    root.append(head, compass, body, hoverBar, legendBox, log);

    /** @type {any} */
    let popup = null;
    /** @type {any} */
    let selectedPoi = null;

    const say = (/** @type {string} */ msg) => {
        if (msg) log.text(msg);
    };

    const runActorEncounter = async (/** @type {any} */ actor) => {
        if (typeof onInteractActor !== 'function' || !actor) return;
        const res = await onInteractActor(actor);
        if (res?.stay) {
            if (res.line) say(res.line);
            render();
        } else {
            closePopup();
        }
    };

    const closePopup = () => {
        popup?.completeAffirmative?.();
    };

    const centerOnParty = (smooth = false) => {
        const wrap = boardWrap[0];
        const partyCell = /** @type {HTMLElement|null} */ (grid[0]?.querySelector('.ow-party'));
        if (!wrap || !partyCell || wrap.clientWidth === 0 || wrap.clientHeight === 0) return;
        const wrapRect = wrap.getBoundingClientRect();
        const cellRect = partyCell.getBoundingClientRect();
        const targetLeft = wrap.scrollLeft + (cellRect.left - wrapRect.left) + (cellRect.width / 2) - (wrap.clientWidth / 2);
        const targetTop = wrap.scrollTop + (cellRect.top - wrapRect.top) + (cellRect.height / 2) - (wrap.clientHeight / 2);
        const maxLeft = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
        const maxTop = Math.max(0, wrap.scrollHeight - wrap.clientHeight);
        const left = Math.max(0, Math.min(maxLeft, targetLeft));
        const top = Math.max(0, Math.min(maxTop, targetTop));
        if (typeof wrap.scrollTo === 'function') {
            wrap.scrollTo({ left, top, behavior: smooth ? 'smooth' : 'auto' });
        } else {
            wrap.scrollLeft = left;
            wrap.scrollTop = top;
        }
    };

    const drawHeader = (/** @type {any} */ state) => {
        head.empty();
        const found = (state.pois ?? []).filter((/** @type {any} */ p) => p.discovered).length;
        const total = (state.pois ?? []).length;
        head.append(
            $('<div class="ow-title-box"></div>')
                .append($('<h3 class="ow-title"></h3>').append('<i class="fa-solid fa-compass"></i> Overworld'))
                .append($('<div class="ow-sub"></div>').text(`${slotLabel} · ${season} · ${weather} · Descubiertos: ${found}/${total}`)),
        );
        const headBtns = $('<div class="ow-head-btns"></div>');
        headBtns.append(
            $('<button type="button" class="menu_button ow-switch-btn"></button>')
                .append('<i class="fa-solid fa-crosshairs"></i> Centrar ')
                .append($('<kbd class="rpg-kbd">C</kbd>'))
                .on('click', () => centerOnParty(true)),
        );
        headBtns.append(
            $('<button type="button" class="menu_button ow-switch-btn"></button>')
                .append('<i class="fa-solid fa-circle-info"></i> Leyenda')
                .on('click', () => legendBox.toggle()),
        );
        if (typeof onSwitchToNodeMap === 'function') {
            headBtns.append(
                $('<button type="button" class="menu_button ow-switch-btn"></button>')
                    .append('<i class="fa-solid fa-diagram-project"></i> Mapa de rutas')
                    .on('click', () => { closePopup(); onSwitchToNodeMap(); }),
            );
        }
        head.append(headBtns);
    };

    const drawCompass = (/** @type {any} */ state) => {
        compass.empty();
        const activeNotice = getActiveNotice();
        const questTarget = activeNotice ? noticeTargetCoords({ state, notice: activeNotice }) : null;
        if (questTarget) {
            compass.append(
                $('<button type="button" class="ow-compass-chip ow-compass-quest"></button>')
                    .append($('<span class="ow-dir"></span>').text(questTarget.direction))
                    .append('<i class="fa-solid fa-star"></i>')
                    .append($('<span></span>').text(`${activeNotice.title} (${questTarget.distance})`))
                    .on('click', () => {
                        say(`Encargo activo «${activeNotice.title}»: ${questTarget.label} al ${questTarget.direction} (${questTarget.distance} casillas).`);
                    }),
            );
        }
        const markers = compassMarkers(state, { maxRange: 6 });
        if (markers.length === 0 && !questTarget) {
            compass.append($('<span class="ow-compass-empty"></span>').text('Sin puntos de interés cercanos en la brújula.'));
            return;
        }
        for (const m of markers) {
            const chip = $('<button type="button" class="ow-compass-chip"></button>')
                .toggleClass('is-found', m.discovered)
                .toggleClass('is-cleared', m.cleared)
                .append($('<span class="ow-dir"></span>').text(m.dir))
                .append(`<i class="fa-solid ${m.icon}"></i>`)
                .append($('<span></span>').text(`${m.name} (${m.dist})`))
                .on('click', () => {
                    const poi = (state.pois ?? []).find((/** @type {any} */ p) => p.id === m.id);
                    if (poi && poi.discovered) { selectedPoi = poi; render(); }
                    else say(`Señal desconocida hacia el ${m.dir} (${m.dist} casillas). Acércate para descubrirla.`);
                });
            compass.append(chip);
        }
    };

    const drawGrid = (/** @type {any} */ state) => {
        grid.empty().css('grid-template-columns', `repeat(${state.width}, minmax(26px, 1fr))`);
        const seen = new Set(Array.isArray(state.seen) ? state.seen.map(String) : []);
        const px = state.partyPos.x;
        const py = state.partyPos.y;
        const poiMap = new Map((state.pois ?? []).map((/** @type {any} */ p) => [`${p.x},${p.y}`, p]));
        const actorMap = new Map((state.actors ?? []).map((/** @type {any} */ a) => [`${a.x},${a.y}`, a]));
        const activeNotice = getActiveNotice();
        const questTarget = activeNotice ? noticeTargetCoords({ state, notice: activeNotice }) : null;

        for (let y = 0; y < state.height; y++) {
            for (let x = 0; x < state.width; x++) {
                const k = `${x},${y}`;
                const dist = Math.max(Math.abs(x - px), Math.abs(y - py));
                const visible = dist <= 2;
                const explored = visible || seen.has(k);
                const tile = OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (state.tiles[y][x])] ?? OVERWORLD_TERRAINS.llanura;
                const cell = $('<button type="button" class="ow-cell"></button>')
                    .attr('data-x', String(x))
                    .attr('data-y', String(y))
                    .toggleClass('ow-hidden', !explored)
                    .toggleClass('ow-seen', explored && !visible)
                    .toggleClass('ow-visible', visible)
                    .toggleClass('ow-adj', dist === 1 && tile.passable)
                    .toggleClass('ow-blocked', explored && !tile.passable);

                if (explored) {
                    cell.css('--ow-color', tile.color);
                    cell.attr('title', `${tile.label} (${x},${y})`);
                    cell.on('mouseenter', () => {
                        const rSt = tileResourceStatus({ state, x, y, day: getDay() });
                        const parts = [`${tile.label} (${x},${y})`, `Paso: ${tile.moveCostHours} h`];
                        if (rSt.maxUses > 0) parts.push(rSt.usesLeft > 0 ? `Recursos: ${rSt.usesLeft}/${rSt.maxUses}` : `Agotado (${rSt.daysUntilRespawn} d)`);
                        if (poi && poi.discovered) parts.push(`${poi.name}${poi.cleared ? ' ✓' : ` · CR ${poi.cr}`}`);
                        if (visible && actor) parts.push(`${actor.name}${actor.disposition === 'hostile' ? ` (CR ${actor.cr})` : ''}`);
                        hoverBar.text(parts.join(' · '));
                    });
                } else {
                    cell.attr('title', 'Territorio inexplorado');
                }

                const poi = poiMap.get(k);
                const actor = actorMap.get(k);
                const isQuestCell = Boolean(questTarget && questTarget.x === x && questTarget.y === y);
                if (isQuestCell) cell.addClass('ow-quest-target');
                if (x === px && y === py) {
                    cell.addClass('ow-party').append('<i class="fa-solid fa-person-hiking"></i>');
                } else if (visible && actor) {
                    cell.addClass('ow-actor').css('--ow-actor', actor.color)
                        .append(`<i class="fa-solid ${actor.icon}" title="${actor.name}"></i>`);
                } else if (poi && (poi.discovered || (explored && dist <= 3))) {
                    const kind = POI_KINDS[/** @type {keyof typeof POI_KINDS} */ (poi.kind)] ?? POI_KINDS.ruina;
                    cell.addClass('ow-poi').toggleClass('is-found', Boolean(poi.discovered)).toggleClass('is-cleared', Boolean(poi.cleared));
                    cell.append(`<i class="fa-solid ${poi.discovered ? kind.icon : 'fa-question'}"></i>`);
                    if (poi.cleared) cell.append('<span class="ow-clear-mark">✓</span>');
                } else if (explored) {
                    cell.append(`<i class="fa-solid ${tile.icon} ow-terrain-icon"></i>`);
                }
                if (isQuestCell) cell.append('<span class="ow-quest-pin" title="Objetivo del encargo">★</span>');

                cell.on('click', () => {
                    if (dist === 1) {
                        const res = onStep(x, y);
                        if (res?.line) say(res.line);
                        selectedPoi = null;
                        render();
                        if (res?.encounterActor) void runActorEncounter(res.encounterActor);
                        return;
                    }
                    if (poi && poi.discovered) {
                        selectedPoi = poi;
                        render();
                    }
                });
                grid.append(cell);
            }
        }
    };

    const drawSide = (/** @type {any} */ state) => {
        side.empty();
        const { x, y } = state.partyPos;
        const activeNotice = getActiveNotice();
        if (activeNotice) {
            const prog = evaluateNoticeProgress({
                notice: activeNotice,
                survivalResources: getSurvivalResources(),
                overworld: state,
                currentLocation: getCurrentLocation(),
            });
            const qCard = $('<div class="ow-card ow-card-gold"></div>');
            qCard.append($('<div class="ow-card-title"></div>').append(`<i class="fa-solid fa-star"></i> ${activeNotice.title}`));
            qCard.append($('<div class="ow-meta"></div>').text(prog.statusLine));
            if (typeof onOpenNoticeBoard === 'function') {
                qCard.append(
                    $('<button type="button" class="menu_button ow-btn"></button>')
                        .append('<i class="fa-solid fa-thumbtack"></i> Tablón de anuncios')
                        .on('click', () => { closePopup(); onOpenNoticeBoard(); }),
                );
            }
            side.append(qCard);
        }
        const tile = OVERWORLD_TERRAINS[/** @type {keyof typeof OVERWORLD_TERRAINS} */ (state.tiles[y][x])] ?? OVERWORLD_TERRAINS.llanura;
        side.append(
            $('<div class="ow-card"></div>')
                .append($('<div class="ow-card-title"></div>').append(`<i class="fa-solid ${tile.icon}"></i> ${tile.label}`))
                .append($('<div class="ow-meta"></div>').text(`Bioma: ${tile.biome} · Posición (${x}, ${y}) · Paso base: ${tile.moveCostHours} h`)),
        );

        const herePoi = (state.pois ?? []).find((/** @type {any} */ p) => p.x === x && p.y === y);
        const poiShown = selectedPoi || herePoi;
        if (poiShown) {
            const kind = POI_KINDS[/** @type {keyof typeof POI_KINDS} */ (poiShown.kind)] ?? POI_KINDS.ruina;
            const pCard = $('<div class="ow-card ow-card-gold"></div>');
            pCard.append($('<div class="ow-card-title"></div>').append(`<i class="fa-solid ${kind.icon}"></i> ${poiShown.name}${poiShown.cleared ? ' ✓' : ''}`));
            pCard.append($('<div class="ow-meta"></div>').text(`${kind.label} · CR ${poiShown.cr}${poiShown.hook ? ` · ${poiShown.hook}` : ''}`));
            const isHere = poiShown.x === x && poiShown.y === y;
            if (isHere && poiShown.locationName && typeof onEnterLocation === 'function') {
                pCard.append(
                    $('<button type="button" class="menu_button ow-btn"></button>')
                        .append(`<i class="fa-solid fa-door-open"></i> Entrar en ${poiShown.name}`)
                        .on('click', () => { closePopup(); onEnterLocation(poiShown); }),
                );
            } else if (isHere && !poiShown.locationName && typeof onExplorePoi === 'function') {
                pCard.append(
                    $('<button type="button" class="menu_button ow-btn"></button>')
                        .append(`<i class="fa-solid fa-khanda"></i> ${poiShown.cleared ? 'Revisitar lugar' : 'Explorar lugar'}`)
                        .on('click', () => {
                            const res = onExplorePoi(poiShown);
                            if (res?.stay) {
                                if (res.line) say(res.line);
                                selectedPoi = null;
                                render();
                            } else {
                                closePopup();
                            }
                        }),
                );
            } else if (!isHere && poiShown.discovered && typeof onFastTravel === 'function') {
                pCard.append(
                    $('<button type="button" class="menu_button ow-btn"></button>')
                        .append(`<i class="fa-solid fa-bolt"></i> Viaje rápido`)
                        .on('click', () => {
                            const res = onFastTravel(poiShown);
                            if (res?.line) say(res.line);
                            selectedPoi = null;
                            render();
                        }),
                );
            }
            side.append(pCard);
        }

        const nearbyActors = (state.actors ?? []).filter((/** @type {any} */ a) => Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) <= 1);
        for (const actor of nearbyActors) {
            const aCard = $('<div class="ow-card"></div>');
            aCard.append($('<div class="ow-card-title"></div>').append(`<i class="fa-solid ${actor.icon}"></i> ${actor.name}`));
            aCard.append($('<div class="ow-meta"></div>').text(actor.disposition === 'hostile' ? `Hostil · CR ${actor.cr}` : actor.disposition === 'friendly' ? 'Amigable' : 'Neutral'));
            if (typeof onInteractActor === 'function') {
                aCard.append(
                    $('<button type="button" class="menu_button ow-btn"></button>')
                        .text(actor.disposition === 'hostile' ? 'Afrontar encuentro' : 'Interactuar')
                        .on('click', () => { void runActorEncounter(actor); }),
                );
            }
            side.append(aCard);
        }

        // Recursos locales finitos con respawn por tipo de terreno
        const resStatus = tileResourceStatus({ state, x, y, day: getDay() });
        const rCard = $('<div class="ow-card"></div>');
        rCard.append($('<div class="ow-card-title"></div>').append('<i class="fa-solid fa-leaf"></i> Recursos aquí'));
        if (resStatus.maxUses <= 0) {
            rCard.append($('<div class="ow-meta"></div>').text(resStatus.reason));
        } else if (resStatus.usesLeft <= 0) {
            rCard.append($('<div class="ow-meta"></div>').text(resStatus.reason));
        } else {
            rCard.append($('<div class="ow-meta"></div>').text(`Cargas disponibles: ${resStatus.usesLeft}/${resStatus.maxUses} · Reaparece en ${resStatus.respawnDays} días`));
            const rRow = $('<div class="ow-actions"></div>');
            for (const node of resStatus.nodes) {
                rRow.append(
                    $('<button type="button" class="menu_button ow-btn"></button>')
                        .append(`<i class="fa-solid ${node.icon}"></i> ${node.label}`)
                        .on('click', () => {
                            if (typeof onHarvestNode !== 'function') return;
                            const res = onHarvestNode(node.id);
                            if (res?.line) say(res.line);
                            render();
                        }),
                );
            }
            rCard.append(rRow);
        }
        side.append(rCard);

        // Acciones in situ (Supervivencia y campamento)
        const acts = $('<div class="ow-card"></div>');
        acts.append($('<div class="ow-card-title"></div>').append('<i class="fa-solid fa-campground"></i> Acciones aquí'));
        const row = $('<div class="ow-actions"></div>');
        if (typeof onCampHere === 'function') {
            row.append($('<button type="button" class="menu_button ow-btn"></button>').text('Acampar').on('click', () => { closePopup(); onCampHere(); }));
        }
        if (typeof onOpenSurvival === 'function') {
            row.append($('<button type="button" class="menu_button ow-btn"></button>').text('Supervivencia').on('click', () => { closePopup(); onOpenSurvival(); }));
        }
        if (typeof onBuildOutpostHere === 'function') {
            row.append($('<button type="button" class="menu_button ow-btn"></button>').text('Fundar puesto').on('click', () => {
                const res = onBuildOutpostHere();
                if (res?.line) say(res.line);
                render();
            }));
        }
        acts.append(row);
        side.append(acts);
        void onGatherHere;
    };

    const render = () => {
        const state = getState();
        drawHeader(state);
        drawCompass(state);
        drawGrid(state);
        drawSide(state);
        centerOnParty(true);
    };

    const onKey = (/** @type {KeyboardEvent} */ ev) => {
        if (!document.body.contains(root[0])) return;
        if (ev.key === 'c' || ev.key === 'C') {
            ev.preventDefault();
            centerOnParty(true);
            return;
        }
        const map = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0] };
        const delta = /** @type {Record<string, [number, number]>} */ (map)[ev.key];
        if (!delta) return;
        ev.preventDefault();
        const st = getState();
        const res = onStep(st.partyPos.x + delta[0], st.partyPos.y + delta[1]);
        if (res?.line) say(res.line);
        selectedPoi = null;
        render();
        if (res?.encounterActor) void runActorEncounter(res.encounterActor);
    };

    render();
    window.addEventListener('keydown', onKey);
    try {
        popup = new Popup(root[0], POPUP_TYPE.TEXT, '', {
            okButton: 'Cerrar',
            wide: true,
            large: true,
            allowVerticalScrolling: true,
        });
        requestAnimationFrame(() => centerOnParty(false));
        setTimeout(() => centerOnParty(false), 40);
        await popup.show();
    } finally {
        window.removeEventListener('keydown', onKey);
    }
}
