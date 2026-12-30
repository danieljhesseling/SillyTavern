/**
 * Panel interactivo de Endgame (Pilar M8 · `endgame-panel.js`).
 *
 * Tres pestañas integradas en el Gremio:
 * 1. Torre del Abismo: vista previa de pisos procedurales y registro de récord.
 * 2. Caza Élite (Witcher): 6 contratos de alfa en 4 fases con preparación táctica.
 * 3. New Game+ y Crónica: selector de dificultad, resumen de herencia y crónica exportable.
 */

import {
    ELITE_HUNTS, DIFFICULTY_MODES,
    generateAbyssFloor, startEliteHunt, advanceEliteHunt,
    createNewGamePlusCarryover, exportLegacyChronicle,
} from '../campaign/endgame-master.js';

/**
 * Abre el panel de Abismo, Caza Élite y Legado.
 *
 * @param {Object} input
 * @param {any[]} input.party
 * @param {any[]} input.chest
 * @param {any} input.hall
 * @param {string} [input.seed]
 * @param {(floor: number) => any} [input.onRecordAbyssFloor]
 * @param {(preview: any) => void} [input.onEnterAbyssFloor]
 * @param {(hunt: any) => void} [input.onFightEliteHunt]
 * @param {any} input.Popup
 * @param {any} input.POPUP_TYPE
 */
export async function openEndgamePanel({
    party = [], chest = [], hall = {}, seed = 'abismo',
    onRecordAbyssFloor = null, onEnterAbyssFloor = null, onFightEliteHunt = null, Popup, POPUP_TYPE,
}) {
    const root = $('<div class="sv-root gs-panel"></div>');
    const header = $('<div class="sv-header"></div>');
    const tabs = $('<div class="sv-tabs"></div>');
    const feedback = $('<div class="sv-feedback"></div>').hide();
    const body = $('<div class="sv-body"></div>');
    root.append(header, tabs, feedback, body);

    /** @type {'abismo'|'caza'|'ngplus'} */
    let tab = 'abismo';
    let currentHall = hall && typeof hall === 'object' ? { ...hall } : {};
    let selectedFloor = Math.max(1, (Number(currentHall.abyssBestFloor) || 0) + 1);
    /** @type {any} */
    let activeHunt = null;
    let prep = { oil: false, trap: false, meal: false };
    let difficulty = 'veterano';

    const say = (/** @type {string} */ msg, /** @type {'ok'|'warn'} */ kind = 'ok') => {
        if (!msg) return;
        feedback.attr('data-kind', kind).text(msg).show();
    };

    const drawHeader = () => {
        header.empty().append(
            $('<div class="sv-title-box"></div>')
                .append($('<h3 class="sv-title"></h3>').append('<i class="fa-solid fa-dragon"></i> Abismo, Caza y Legado'))
                .append($('<div class="sv-sub"></div>').text(`Récord Torre del Abismo: Piso ${Number(currentHall.abyssBestFloor) || 0}`)),
        );
    };

    const drawTabs = () => {
        tabs.empty();
        /** @type {Array<['abismo'|'caza'|'ngplus', string, string]>} */
        const list = [
            ['abismo', 'fa-chess-rook', 'Torre del Abismo'],
            ['caza', 'fa-crosshairs', 'Caza Élite (Witcher)'],
            ['ngplus', 'fa-rotate', 'New Game+ y Crónica'],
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

    const drawAbismo = () => {
        const preview = generateAbyssFloor({ floor: selectedFloor, seed });
        const controls = $('<div class="sv-inline-bar"></div>');
        const input = $('<input type="number" class="text_pole" min="1" max="50" style="width:90px" />').val(String(selectedFloor));
        input.on('change', () => {
            selectedFloor = Math.max(1, Math.min(50, Math.floor(Number(input.val()) || 1)));
            render();
        });
        controls
            .append($('<label class="sv-note"></label>').text('Piso (1–50): '))
            .append(input)
            .append(
                $('<button type="button" class="menu_button sv-btn-accent"></button>')
                    .append('<i class="fa-solid fa-trophy"></i> Registrar piso superado')
                    .on('click', () => {
                        if (typeof onRecordAbyssFloor === 'function') {
                            const updated = onRecordAbyssFloor(selectedFloor);
                            if (updated && typeof updated === 'object') currentHall = { ...currentHall, ...updated };
                        } else {
                            currentHall.abyssBestFloor = Math.max(Number(currentHall.abyssBestFloor) || 0, selectedFloor);
                        }
                        say(`Piso ${selectedFloor} registrado en el Salón del Abismo.`, 'ok');
                        render();
                    }),
            );
        body.append(controls);

        const card = $('<div class="sv-card"></div>');
        card.append(
            $('<div class="sv-card-head"></div>')
                .append($('<strong></strong>').text(`Piso ${preview.floor}${preview.isBossFloor ? ' · ¡JEFE DE PISO!' : ''}`))
                .append($('<span class="sv-pill"></span>').text(`CR ${preview.cr} · Botín ${preview.lootRarity}`)),
        );
        card.append($('<div class="sv-desc"></div>').text(`Enemigos: ${preview.enemyCount} · Recompensa estimada: ${preview.goldReward} oro`));
        const mods = $('<div class="sv-buffs"></div>');
        for (const m of preview.modifiers) {
            mods.append($('<span class="sv-buff"></span>').text(`${m.label}: ${m.effect}`));
        }
        card.append(mods);
        if (typeof onEnterAbyssFloor === 'function') {
            card.append(
                $('<button type="button" class="menu_button sv-btn-accent"></button>')
                    .append('<i class="fa-solid fa-khanda"></i> ')
                    .append(document.createTextNode(`Entrar al piso ${preview.floor} (combate)`))
                    .on('click', () => {
                        popup?.completeAffirmative?.();
                        onEnterAbyssFloor(preview);
                    }),
            );
        }
        body.append(card);
    };

    const drawCaza = () => {
        if (activeHunt) {
            const box = $('<div class="sv-card sv-card-built"></div>');
            box.append(
                $('<div class="sv-card-head"></div>')
                    .append($('<strong></strong>').text(`Contrato activo: ${activeHunt.label}`))
                    .append($('<span class="sv-pill"></span>').text(`Fase: ${activeHunt.phase}`)),
            );
            box.append($('<div class="sv-desc"></div>').text(`Debilidad: ${activeHunt.weakness} · Aceite: ${activeHunt.oil} · Trampa: ${activeHunt.trap} · Comida: ${activeHunt.meal}`));
            box.append($('<div class="sv-meta"></div>').text(`Bonificación actual: +${activeHunt.attackBonus} ataque / +${activeHunt.damageBonus} daño · Trofeo: ${activeHunt.trophy}`));

            const checks = $('<div class="sv-eat-row"></div>');
            const makeChk = (/** @type {'oil'|'trap'|'meal'} */ key, /** @type {string} */ label) => {
                const checked = Boolean(activeHunt.prepared?.[key] || prep[key]);
                return $('<label class="sv-note" style="display:flex;align-items:center;gap:4px;"></label>')
                    .append($('<input type="checkbox" />').prop('checked', checked).on('change', function () {
                        prep[key] = Boolean(/** @type {HTMLInputElement} */ (this).checked);
                    }))
                    .append(document.createTextNode(label));
            };
            checks.append(makeChk('oil', 'Aceite preparado'), makeChk('trap', 'Trampa preparada'), makeChk('meal', 'Comida preparada'));
            box.append(checks);

            const actions = $('<div class="sv-eat-row"></div>');
            actions.append(
                $('<button type="button" class="menu_button sv-btn-accent"></button>')
                    .text(activeHunt.phase === 'completada' ? 'Contrato completado' : 'Avanzar fase')
                    .prop('disabled', activeHunt.phase === 'completada')
                    .on('click', () => {
                        const res = advanceEliteHunt(activeHunt, {
                            preparedOil: prep.oil,
                            preparedTrap: prep.trap,
                            preparedMeal: prep.meal,
                        });
                        if (res.ok) activeHunt = res.hunt;
                        say(res.line, res.ok ? 'ok' : 'warn');
                        render();
                    }),
            );
            if (activeHunt.phase === 'guarida' && typeof onFightEliteHunt === 'function') {
                actions.append(
                    $('<button type="button" class="menu_button sv-btn-accent"></button>')
                        .append('<i class="fa-solid fa-skull-crossbones"></i> Enfrentar al Alfa en su guarida')
                        .on('click', () => {
                            popup?.completeAffirmative?.();
                            onFightEliteHunt(activeHunt);
                        }),
                );
            }
            actions.append(
                $('<button type="button" class="menu_button sv-btn-sm"></button>')
                    .text('Volver al tablón de cazas')
                    .on('click', () => { activeHunt = null; prep = { oil: false, trap: false, meal: false }; render(); }),
            );
            box.append(actions);
            body.append(box);
            return;
        }

        const grid = $('<div class="sv-card-grid"></div>');
        for (const hunt of Object.values(ELITE_HUNTS)) {
            const card = $('<div class="sv-card"></div>');
            card.append(
                $('<div class="sv-card-head"></div>')
                    .append($('<strong></strong>').text(hunt.label))
                    .append($('<span class="sv-pill"></span>').text(`CR ${hunt.cr} · ${hunt.biome}`)),
            );
            card.append($('<div class="sv-desc"></div>').text(`Debilidad: ${hunt.weakness} · Set: ${hunt.setId}`));
            card.append($('<div class="sv-meta"></div>').text(`Trofeo: ${hunt.trophy}`));
            card.append(
                $('<button type="button" class="menu_button sv-btn-accent"></button>')
                    .text('Aceptar contrato')
                    .on('click', () => {
                        const res = startEliteHunt(hunt.id);
                        if (res.ok) {
                            activeHunt = res.hunt;
                            prep = { oil: false, trap: false, meal: false };
                        }
                        say(res.line, res.ok ? 'ok' : 'warn');
                        render();
                    }),
            );
            grid.append(card);
        }
        body.append(grid);
    };

    const drawNgPlus = () => {
        const selRow = $('<div class="sv-inline-bar"></div>');
        const sel = $('<select class="text_pole sv-select"></select>');
        for (const mode of Object.values(DIFFICULTY_MODES)) {
            sel.append($('<option></option>').attr('value', mode.id).text(`${mode.label} (PG ×${mode.enemyHpMult}, Daño ×${mode.enemyDmgMult}, Botín ×${mode.lootMult})`));
        }
        sel.val(difficulty);
        sel.on('change', () => { difficulty = String(sel.val() ?? 'veterano'); render(); });
        selRow.append($('<label class="sv-note"></label>').text('Dificultad: ')).append(sel);
        body.append(selRow);

        const carry = createNewGamePlusCarryover({ party, chest, hall: currentHall, difficulty });
        const card = $('<div class="sv-card"></div>');
        card.append(
            $('<div class="sv-card-head"></div>')
                .append($('<strong></strong>').text(`Legado · Ciclo +${carry.cycle}`))
                .append($('<span class="sv-pill"></span>').text(carry.difficulty.label)),
        );
        card.append($('<div class="sv-desc"></div>').text(`Oro inicial extra: ${carry.startingGoldBonus} · Reliquias heredables: ${carry.carriedItems.length}${carry.difficulty.ironman ? ' · Ironman' : ''}${carry.difficulty.gearWear ? ' · Desgaste de equipo' : ''}`));
        if (carry.legacyTitles.length > 0) {
            card.append($('<div class="sv-meta"></div>').text(`Títulos: ${carry.legacyTitles.join(', ')}`));
        }
        body.append(card);

        const chronicle = exportLegacyChronicle(currentHall);
        body.append($('<h4 class="sv-sec-title"></h4>').text('Crónica exportable'));
        body.append($('<textarea class="text_pole" readonly rows="8" style="width:100%;font-family:monospace;"></textarea>').val(chronicle));
        body.append(
            $('<button type="button" class="menu_button sv-btn-accent"></button>')
                .append('<i class="fa-solid fa-copy"></i> Copiar crónica')
                .on('click', async () => {
                    try {
                        if (navigator?.clipboard?.writeText) {
                            await navigator.clipboard.writeText(chronicle);
                            say('Crónica copiada al portapapeles.', 'ok');
                        } else {
                            say('Portapapeles no disponible; puedes copiarla del cuadro de texto.', 'warn');
                        }
                    } catch {
                        say('No se pudo copiar automáticamente; selecciona el texto manualmente.', 'warn');
                    }
                }),
        );
    };

    const render = () => {
        drawHeader();
        drawTabs();
        body.empty();
        if (tab === 'abismo') drawAbismo();
        else if (tab === 'caza') drawCaza();
        else drawNgPlus();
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
