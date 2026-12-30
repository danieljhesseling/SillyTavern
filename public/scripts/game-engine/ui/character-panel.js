/**
 * La ficha de personaje, rediseñada con cabecera viva y 4 pestañas (`character-panel.js`).
 *
 * Muestra de un vistazo:
 * - Cabecera persistente: retrato enmarcado, clase/especie, barra de vida, barra de XP y
 *   tira compacta de vitales de Supervivencia (Saciedad, Hidratación, Descanso y Temperatura).
 * - Alertas inmediatas: heridas, condiciones, necesidades, dolencias de bioma y buffos.
 * - 4 pestañas claras: Resumen · Equipo y Mochila · Magia y Habilidades · Historia y Vínculos.
 *
 * Dibuja y recoge acciones; la lógica de datos vive en `shell/character-sheet.js` y `party/sheet.js`.
 */

import { buildCharacterSheet, describeSheet } from './shell/character-sheet.js';
import { firstArt, loadPixelManifest } from './pixel-art.js';
import { faceElement } from './hero-face.js';
import { describePrep } from '../campaign/guild-perks.js';
import { BIOME_AILMENTS } from '../campaign/survival-advanced.js';
import { formatClassLabel } from '../rules/multiclass.js';
import { describeSubclass } from '../rules/subclasses.js';
import { describeFeats } from '../rules/feats.js';
import { describeStance, styleOf } from '../rules/combat-stances.js';
import { describeClassPools } from '../rules/class-pools.js';
import { describeLineage } from '../rules/origin-traits.js';
import { describeItemSets, compareEquipment } from '../rules/item-set-bonuses.js';
import { RUNE_CATALOG, maxSocketsFor, socketsOf, describeSockets } from '../rules/item-sockets.js';
import { describeRelic, rarityMeta } from '../rules/evolving-relics.js';
import { concentrationStatusBadge } from '../rules/concentration.js';
import {
    skillTreeForMember, unlockedNodesOf, skillTreePoints, canUnlockNode, describeSkillTree,
} from '../rules/skill-tree.js';
import { playUiSfx } from './audio-director.js';

/**
 * Un icono en pixel, o nada: quien llama pone el suyo de siempre si no hay dibujo.
 *
 * @param {string} url
 * @param {string} className
 * @returns {JQuery|null}
 */
function pixel(url, className) {
    if (!url) return null;
    return $('<img alt="" class="pixel-art">').addClass(className).attr('src', url);
}

/**
 * Sustituye iconos de Font Awesome Pro (`fa-sword`, `fa-swords`) por uno válido en FA Free.
 *
 * @param {string} icon
 * @returns {string}
 */
function safeSlotIcon(icon) {
    const raw = String(icon || '').trim();
    if (!raw || /\bfa-swords?\b/.test(raw)) return 'fa-khanda';
    return raw;
}

/**
 * Un recuadro de atributo en formato medallón RPG (modificador destacado + puntuación base).
 *
 * @param {string} label
 * @param {string|number} primary
 * @param {string} [secondary]
 * @param {string} [extraClass]
 * @returns {JQuery}
 */
function statMedallion(label, primary, secondary = '', extraClass = '') {
    const box = $('<div class="ch-box"></div>').addClass(extraClass);
    box.append($('<div class="ch-box-label"></div>').text(label));
    box.append($('<div class="ch-box-value"></div>').text(String(primary)));
    if (secondary) box.append($('<div class="ch-box-hint"></div>').text(secondary));
    return box;
}

/**
 * @param {number} value
 * @returns {'is-ok'|'is-warn'|'is-crit'}
 */
function vitalTone(value) {
    const n = Number(value) || 0;
    if (n <= 20) return 'is-crit';
    if (n <= 45) return 'is-warn';
    return 'is-ok';
}

/**
 * Micro-tarjeta compacta de vital para el banner superior.
 *
 * @param {string} icon
 * @param {string} label
 * @param {string} text
 * @param {'is-ok'|'is-warn'|'is-crit'|'is-temp'} tone
 * @param {number|null} [pct]
 * @param {string} [color]
 * @returns {JQuery}
 */
function vitalPill(icon, label, text, tone, pct = null, color = '') {
    const pill = $('<div class="ch-vital-pill"></div>').addClass(tone);
    if (color) pill.css('--ch-vital-color', color);
    pill.append(
        $('<div class="ch-vital-head"></div>')
            .append(`<i class="fa-solid ${icon}"></i>`)
            .append($('<span class="ch-vital-label"></span>').text(label))
            .append($('<strong class="ch-vital-val"></strong>').text(text)),
    );
    if (pct !== null) {
        const clamped = Math.max(0, Math.min(100, Math.round(pct)));
        pill.append(
            $('<div class="ch-vital-track"></div>')
                .append($('<div class="ch-vital-fill"></div>').css('width', `${clamped}%`)),
        );
    }
    return pill;
}

/**
 * Barra detallada de vital para la tarjeta de Supervivencia en la pestaña Resumen.
 *
 * @param {string} icon
 * @param {string} label
 * @param {number} value
 * @returns {JQuery}
 */
function vitalRow(icon, label, value) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    const tone = vitalTone(pct);
    return $('<div class="ch-vital-row"></div>').addClass(tone)
        .append(
            $('<div class="ch-vital-row-head"></div>')
                .append($('<span></span>').append(`<i class="fa-solid ${icon}"></i> `).append(document.createTextNode(label)))
                .append($('<strong></strong>').text(`${pct}%`)),
        )
        .append(
            $('<div class="ch-vital-track"></div>')
                .append($('<div class="ch-vital-fill"></div>').css('width', `${pct}%`)),
        );
}

/**
 * Los usos que le quedan a una habilidad, en una frase corta.
 *
 * @param {any} ability
 * @returns {string}
 */
function abilityLeft(ability) {
    if (ability.blocked) return String(ability.blocked);
    if (ability.spellLevel === 0) return 'Truco';
    if (typeof ability.spellLevel === 'number' && ability.spellLevel > 0) return `Nivel ${ability.spellLevel}`;
    if (ability.left === null || ability.left === undefined) return 'A voluntad';
    if (ability.spent || Number(ability.left) <= 0) return 'Gastada';
    const max = Number(ability.max);
    if (Number.isFinite(max) && max > 0) return `${ability.left} / ${max}`;
    const n = Number(ability.left);
    return `${n} ${n === 1 ? 'uso' : 'usos'}`;
}

/**
 * Abre la ficha de personaje por pestañas.
 *
 * @param {Object} input
 * @param {any} input.member
 * @param {any} [input.slotInfo]
 * @param {any[]} [input.abilities]
 * @param {any} [input.xpTable]
 * @param {number} [input.bondRank]
 * @param {import('../combat/bond-moves.js').BondSheetRow[]} [input.bondPerks]
 * @param {(() => void)|null} [input.onEdit]
 * @param {string[]} [input.languages]
 * @param {Array<{name: string}>} [input.sets]
 * @param {Array<{id: string, name: string, avatar?: string, className?: string, gender?: string, race?: string, mercenary?: boolean, face?: any}>} [input.mates]
 * @param {string[]|null} [input.campaigns]
 * @param {((itemId: string, toId: string) => boolean)|null} [input.onGive]
 * @param {((name: string) => boolean)|null} [input.onSaveSet]
 * @param {((name: string) => boolean)|null} [input.onApplySet]
 * @param {any[]|null} [input.known]
 * @param {{lines: string[]}|null} [input.magic]
 * @param {(() => void)|null} [input.onGrimoire]
 * @param {(() => void)|null} [input.onFieldMagic]
 * @param {(() => void)|null} [input.onLevelUp]
 * @param {((itemId: string, on: boolean) => boolean)|null} [input.onAttune]
 * @param {string} [input.attuneNote]
 * @param {(() => void)|null} [input.onFace]
 * @param {(() => boolean)|null} [input.onEquipBest]
 * @param {((itemId: string, runeId: string) => boolean)|null} [input.onSocketRune]
 * @param {((nodeId: string) => boolean)|null} [input.onUnlockSkillNode]
 * @param {{vitals?: any, temperature?: any, ailments?: string[]}|null} [input.survival]
 * @param {(() => void)|null} [input.onOpenSurvival]
 * @param {{rank: string, material: string, color: string, icon: string, examReady?: boolean}|null} [input.guildRank]
 * @param {string} [input.initialTab]
 * @param {((tab: string) => void)|null} [input.onTabChange]
 * @param {any} input.Popup
 * @param {any} input.POPUP_TYPE
 * @returns {Promise<string>} `changed` si se ha tocado algo, para volver a abrirla al día.
 */
export async function openCharacterPanel({
    member, slotInfo = {}, abilities = [], xpTable = null, bondRank = 0, bondPerks = [],
    onEdit = null, languages = [], sets = [], mates = [], campaigns = null, onGive = null, onSaveSet = null, onApplySet = null,
    known = null, magic = null, onGrimoire = null, onFieldMagic = null, onLevelUp = null, onAttune = null, attuneNote = '',
    onFace = null, onEquipBest = null, onSocketRune = null, onUnlockSkillNode = null, survival = null, onOpenSurvival = null,
    guildRank = null, initialTab = 'resumen', onTabChange = null, Popup, POPUP_TYPE,
}) {
    await loadPixelManifest();
    const sheet = buildCharacterSheet({ member, slotInfo, abilities, xpTable, bondRank, known });
    const root = $('<div class="ch-root gs-panel"></div>');
    let changed = '';
    /** @type {any} */
    let popup = null;
    /** @param {boolean} done */
    const after = (done) => {
        if (!done) return;
        changed = 'changed';
        popup?.completeAffirmative();
    };

    // =========================================================================
    // CABECERA PERSISTENTE (identidad + vida + XP + vitales de supervivencia)
    // =========================================================================
    const banner = $('<div class="ch-banner"></div>');
    const head = $('<div class="ch-head"></div>');
    head.append(faceElement({
        name: sheet.name, avatar: sheet.avatar, className: String(member?.class ?? ''),
        gender: String(member?.gender ?? ''), race: String(member?.race ?? ''), mercenary: member?.guest?.kind === 'mercenary',
        face: member?.face ?? null,
    }, { imageClass: 'ch-avatar', badgeClass: 'ch-avatar ch-avatar-initials' }));

    const who = $('<div class="ch-who"></div>');
    who.append($('<div class="ch-name"></div>').text(sheet.name));
    const title = $('<div class="ch-title"></div>');
    const classArt = pixel(firstArt('class', { name: String(member?.class ?? '') }), 'ch-class-art');
    if (classArt) title.append(classArt);
    title.append($('<span></span>').text(sheet.title));
    who.append(title);

    const metaRow = $('<div class="ch-meta-row"></div>');
    if (guildRank?.rank) {
        const rankPill = $('<span class="ch-meta-chip ch-rank-pill"></span>')
            .css({ borderColor: guildRank.color, color: guildRank.color })
            .append(`<i class="fa-solid ${guildRank.icon || 'fa-shield-halved'}"></i> `)
            .append($('<span></span>').text(`Rango ${guildRank.rank} · ${guildRank.material}${guildRank.examReady ? ' ★' : ''}`));
        metaRow.append(rankPill);
    }
    if (languages.length > 0) metaRow.append($('<span class="ch-meta-chip"></span>').text(`Habla: ${languages.join(', ')}`));
    if (sheet.bondRank > 0) metaRow.append($('<span class="ch-meta-chip ch-bond"></span>').text(`Vínculo ${sheet.bondRank}`));
    if (metaRow.children().length > 0) who.append(metaRow);

    if (onFace) {
        const change = $('<button class="menu_button ch-face-change" type="button"></button>')
            .append('<i class="fa-solid fa-palette"></i>')
            .append($('<span></span>').text('Cambiar cara'))
            .attr('title', 'Tus iniciales en un color, un icono o un emoji');
        change.on('click', () => {
            popup?.completeAffirmative();
            onFace();
        });
        who.append(change);
    }
    head.append(who);

    // Columna derecha: Vida, XP y tira de vitales
    const meters = $('<div class="ch-meters"></div>');
    const health = $('<div class="ch-health"></div>')
        .toggleClass('hurt', sheet.health.hurt)
        .toggleClass('down', sheet.health.down);
    health.append($('<div class="ch-health-label"></div>').append('<i class="fa-solid fa-heart"></i> PG'));
    health.append($('<div class="ch-health-bar"></div>').append($('<div class="ch-health-fill"></div>').css('width', `${Math.round(sheet.health.fraction * 100)}%`)));
    health.append($('<div class="ch-health-num"></div>').text(`${sheet.health.hp} / ${sheet.health.maxHp}`));
    meters.append(health);

    const xpPct = sheet.progress.xpNext > 0
        ? Math.max(0, Math.min(100, Math.round((sheet.progress.xp / sheet.progress.xpNext) * 100)))
        : 100;
    const xpRow = $('<div class="ch-xp-row"></div>');
    xpRow.append($('<div class="ch-health-label"></div>').append('<i class="fa-solid fa-star"></i> XP'));
    xpRow.append($('<div class="ch-xp-bar"></div>').append($('<div class="ch-xp-fill"></div>').css('width', `${xpPct}%`)));
    xpRow.append($('<div class="ch-xp-num"></div>').text(
        sheet.progress.xpNext > 0 ? `${sheet.progress.xp} / ${sheet.progress.xpNext}` : `Nv. ${sheet.progress.level}`,
    ));
    if (onLevelUp) {
        const up = $('<button class="menu_button ch-levelup" type="button"></button>')
            .append('<i class="fa-solid fa-arrow-up"></i> ')
            .append($('<span></span>').text('Subir nivel'));
        up.on('click', () => {
            popup?.completeAffirmative();
            onLevelUp();
        });
        xpRow.append(up);
    }
    meters.append(xpRow);

    if (survival?.vitals) {
        const v = survival.vitals;
        const temp = survival.temperature;
        const strip = $('<div class="ch-vitals-strip"></div>');
        strip.append(
            vitalPill('fa-drumstick-bite', 'Saciedad', `${Math.round(Number(v.hunger) || 0)}%`, vitalTone(v.hunger), v.hunger),
            vitalPill('fa-droplet', 'Hidratación', `${Math.round(Number(v.thirst) || 0)}%`, vitalTone(v.thirst), v.thirst),
            vitalPill('fa-moon', 'Descanso', `${Math.round(Number(v.sleep) || 0)}%`, vitalTone(v.sleep), v.sleep),
        );
        if (temp?.band) {
            strip.append(vitalPill(
                temp.band.icon || 'fa-temperature-half',
                'Clima',
                `${temp.effectiveC} °C · ${temp.band.label}`,
                'is-temp',
                null,
                temp.band.color || '#d6b46a',
            ));
        }
        meters.append(strip);
    }

    if (sheet.deathSaves) {
        meters.append($('<div class="ch-dying"></div>').text(
            `Salvaciones de muerte: ${sheet.deathSaves.successes} a favor, ${sheet.deathSaves.failures} en contra.`,
        ));
    }

    banner.append(head, meters);
    root.append(banner);

    // Píldoras de estado (heridas, condiciones, necesidades, dolencias de bioma y buffos)
    const wrong = [
        ...(sheet.needs ? [sheet.needs] : []),
        ...sheet.conditions,
    ];
    const ailments = Array.isArray(survival?.ailments) ? survival.ailments : [];
    const buffs = Array.isArray(survival?.vitals?.buffs) ? survival.vitals.buffs : [];
    if (wrong.length > 0 || sheet.injuryRows.length > 0 || ailments.length > 0 || buffs.length > 0) {
        const list = $('<div class="ch-wrong"></div>');
        for (const injury of sheet.injuryRows) {
            const tag = $('<span class="ch-tag ch-injury"></span>').attr('data-injury', injury.id);
            const art = pixel(firstArt('condition', { id: injury.id, name: injury.label }), 'ch-tag-art');
            if (art) tag.append(art);
            tag.append($('<span></span>').text(injury.text));
            list.append(tag);
        }
        for (const aId of ailments) {
            const spec = BIOME_AILMENTS[/** @type {keyof typeof BIOME_AILMENTS} */ (aId)];
            list.append($('<span class="ch-tag ch-ailment"></span>').append(`<i class="fa-solid fa-virus"></i> ${spec?.label ?? aId}`));
        }
        for (const line of wrong) list.append($('<span class="ch-tag"></span>').text(line));
        for (const b of buffs) {
            list.append($('<span class="ch-tag ch-buff-tag"></span>').append(`<i class="fa-solid fa-sparkles"></i> ${b.label} (${b.slotsLeft}f)`));
        }
        root.append(list);
    }

    // =========================================================================
    // PESTAÑAS
    // =========================================================================
    const validTabs = ['resumen', 'equipo', 'magia', 'arbol', 'historia'];
    let activeTab = validTabs.includes(initialTab) ? initialTab : 'resumen';
    const tabsBar = $('<div class="ch-tabs" role="tablist"></div>');
    const tabBody = $('<div class="ch-tab-body"></div>');
    root.append(tabsBar, tabBody);

    const drawTabs = () => {
        tabsBar.empty();
        const treePts = skillTreePoints(member);
        /** @type {Array<[string, string, string, number|null]>} */
        const specs = [
            ['resumen', 'fa-user-shield', 'Resumen', null],
            ['equipo', 'fa-shield-halved', 'Equipo y Mochila', sheet.inventory.length],
            ['magia', 'fa-wand-sparkles', 'Magia y Habilidades', sheet.abilities.length],
            ['arbol', 'fa-diagram-project', 'Árbol', treePts.available > 0 ? treePts.available : null],
            ['historia', 'fa-book-open', 'Historia y Vínculos', null],
        ];
        for (const [id, icon, label, badge] of specs) {
            const btn = $('<button type="button" class="ch-tab" role="tab"></button>')
                .attr('data-tab', id)
                .attr('aria-selected', String(activeTab === id))
                .toggleClass('active', activeTab === id)
                .append(`<i class="fa-solid ${icon}"></i>`)
                .append($('<span></span>').text(label));
            if (badge !== null && badge > 0) btn.append($('<span class="ch-tab-badge"></span>').text(String(badge)));
            btn.on('click', () => {
                activeTab = id;
                onTabChange?.(id);
                render();
            });
            tabsBar.append(btn);
        }
    };

    // ---- Pestaña 1: Resumen -------------------------------------------------
    const drawResumen = () => {
        const stats = $('<div class="ch-stats"></div>');
        for (const stat of sheet.stats) {
            stats.append(statMedallion(stat.label, `${stat.modifier >= 0 ? '+' : ''}${stat.modifier}`, `Base ${stat.score}`, 'ch-medallion'));
        }
        tabBody.append(stats);

        const defence = $('<div class="ch-stats ch-defence"></div>');
        defence.append(statMedallion('CA', sheet.defence.armorClass, sheet.defence.armourFrom || 'Base', 'ch-pillar'));
        defence.append(statMedallion('Velocidad', `${sheet.defence.speed} pies`, 'Movimiento', 'ch-pillar'));
        defence.append(statMedallion('Iniciativa', `${sheet.defence.initiative >= 0 ? '+' : ''}${sheet.defence.initiative}`, 'Destreza', 'ch-pillar'));
        defence.append(statMedallion('Oro', `${sheet.gold}`, 'Monedas', 'ch-pillar ch-pillar-gold'));
        tabBody.append(defence);

        const twoCol = $('<div class="ch-summary-grid"></div>');

        // Build y Rasgos
        const prepared = describePrep(member);
        const buildLines = [
            ...describeSubclass(member),
            ...(styleOf(member) ? [`Estilo de combate: ${styleOf(member)?.label} (${styleOf(member)?.describe})`] : []),
            ...(describeStance(member) ? [describeStance(member)] : []),
            ...(describeClassPools(member) ? [`Recursos: ${describeClassPools(member)}`] : []),
            ...(concentrationStatusBadge(member).active ? [`Concentración: ${concentrationStatusBadge(member).spellName}`] : []),
            ...describeItemSets(member).map(s => `Set · ${s}`),
            ...(Array.isArray(member?.items) ? member.items.filter((/** @type {any} */ i) => i?.equipped).flatMap((/** @type {any} */ i) => [describeSockets(i), describeRelic(i, member?.feats)].filter(Boolean)) : []),
            ...describeFeats(member).map(f => `Dote · ${f}`),
            ...describeSkillTree(member),
            ...describeLineage(member),
            ...prepared.map(p => `Gremio · ${p}`),
        ];
        const buildCard = $('<div class="ch-card"></div>');
        buildCard.append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-scroll"></i> ').append(document.createTextNode(`Build · ${formatClassLabel(member)}`)));
        if (buildLines.length === 0) {
            buildCard.append($('<div class="ch-empty"></div>').text('Aún sin especializaciones, dotes ni bonos de set activos.'));
        } else {
            for (const line of buildLines) buildCard.append($('<div class="ch-build-line"></div>').text(line));
        }
        twoCol.append(buildCard);

        // Estado de Supervivencia detallado
        if (survival?.vitals) {
            const v = survival.vitals;
            const temp = survival.temperature;
            const survCard = $('<div class="ch-card"></div>');
            survCard.append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-fire-burner"></i> ').append(document.createTextNode('Supervivencia y Clima')));
            survCard.append(
                vitalRow('fa-drumstick-bite', 'Saciedad', v.hunger),
                vitalRow('fa-droplet', 'Hidratación', v.thirst),
                vitalRow('fa-moon', 'Descanso', v.sleep),
            );
            if (temp?.band) {
                survCard.append($('<div class="ch-temp-detail"></div>').text(`Temperatura: ${temp.effectiveC} °C (${temp.band.label}) · ${temp.detail}`));
            }
            if (onOpenSurvival) {
                const openSurv = $('<button type="button" class="menu_button ch-surv-open"></button>')
                    .append('<i class="fa-solid fa-campground"></i> Abrir Supervivencia y Campamento');
                openSurv.on('click', () => {
                    popup?.completeAffirmative();
                    onOpenSurvival();
                });
                survCard.append(openSurv);
            }
            twoCol.append(survCard);
        }

        tabBody.append(twoCol);
    };

    // ---- Pestaña 2: Equipo y Mochila ----------------------------------------
    const drawEquipo = () => {
        const layout = $('<div class="ch-equip-layout"></div>');
        const leftCol = $('<div class="ch-card"></div>');
        leftCol.append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-shield-halved"></i> Equipo puesto'));

        const worn = $('<div class="ch-gear"></div>');
        for (const slot of sheet.equipment) {
            const row = $('<div class="ch-slot"></div>').toggleClass('empty', slot.empty).attr('data-slot', slot.slot);
            row.append(`<i class="fa-solid ${safeSlotIcon(slot.icon)} ch-slot-icon"></i>`);
            row.append($('<span class="ch-slot-label"></span>').text(slot.label));
            const art = slot.empty ? null : pixel(firstArt('item', { name: slot.item }), 'ch-item-art');
            if (art) row.append(art);
            const itemObj = slot.itemId && Array.isArray(member?.items)
                ? member.items.find((/** @type {any} */ i) => String(i?.id) === String(slot.itemId))
                : null;
            const nameEl = $('<span class="ch-slot-item"></span>').text(slot.empty ? 'Vacío' : slot.item);
            if (itemObj?.rarity) nameEl.css('color', rarityMeta(itemObj.rarity).color);
            row.append(nameEl);
            if (itemObj) {
                const sockText = describeSockets(itemObj);
                const relicText = describeRelic(itemObj, member?.feats);
                const sub = [sockText, relicText].filter(Boolean).join(' · ');
                if (sub) row.append($('<span class="ch-slot-badge"></span>').text(sub));
            }
            worn.append(row);
        }
        leftCol.append(worn);

        if (sheet.spellWeapon) leftCol.append($('<div class="ch-imbue"></div>').text(sheet.spellWeapon));
        if (Array.isArray(member?.items) && member.items.length > 0) {
            const firstEquipped = member.items.find((/** @type {any} */ i) => i?.equipped && i?.slot === 'weapon') ?? null;
            if (firstEquipped) {
                const cmp = member.items.find((/** @type {any} */ i) => !i?.equipped && i?.slot === 'weapon');
                if (cmp) {
                    const diff = compareEquipment(member, cmp, firstEquipped);
                    if (diff.summary && diff.summary !== 'Sin cambios numéricos') {
                        leftCol.append($('<div class="ch-imbue"></div>').text(`Comparar ${cmp.name}: ${diff.summary}`));
                    }
                }
            }
        }
        if (onEquipBest) {
            const best = $('<button class="menu_button ch-equip-best" type="button"></button>')
                .append('<i class="fa-solid fa-shirt"></i> ')
                .append($('<span></span>').text('Equipar lo mejor'))
                .attr('title', 'El mejor arma y la mejor armadura que tiene a mano, según su clase y lo que domina.');
            best.on('click', () => after(Boolean(onEquipBest())));
            leftCol.append(best);
        }

        // Engarzar runa
        if (onSocketRune && Array.isArray(member?.items)) {
            const socketable = member.items.filter((/** @type {any} */ i) => i && i.id && i.equipped && maxSocketsFor(i) > socketsOf(i).length);
            if (socketable.length > 0) {
                const box = $('<div class="ch-sets"></div>');
                const itemSel = $('<select class="text_pole ch-socket-item"></select>');
                for (const it of socketable) {
                    itemSel.append($('<option></option>').attr('value', String(it.id)).text(`${it.name} (${socketsOf(it).length}/${maxSocketsFor(it)})`));
                }
                const runeSel = $('<select class="text_pole ch-socket-rune"></select>');
                for (const r of Object.values(RUNE_CATALOG)) {
                    runeSel.append($('<option></option>').attr('value', r.id).text(`${r.name} — ${r.describe}`));
                }
                const btn = $('<button class="menu_button" type="button"></button>')
                    .append('<i class="fa-solid fa-gem"></i> Engarzar');
                btn.on('click', () => after(Boolean(onSocketRune(String(itemSel.val() ?? ''), String(runeSel.val() ?? '')))));
                leftCol.append($('<div class="ch-title-row"></div>').text('Engarzar runa'));
                box.append($('<div class="ch-set-new"></div>').append(itemSel, runeSel, btn));
                leftCol.append(box);
            }
        }

        // Juegos de equipo
        if (onSaveSet || onApplySet) {
            const outfits = $('<div class="ch-sets"></div>');
            for (const set of sets) {
                const wear = $('<button class="menu_button ch-set-apply" type="button"></button>')
                    .attr('data-set', set.name).text(`Ponerse «${set.name}»`);
                wear.on('click', () => after(Boolean(onApplySet?.(set.name))));
                outfits.append(wear);
            }
            const name = $('<input type="text" class="text_pole ch-set-name" placeholder="Sigilo, Combate…" maxlength="24" />');
            const keep = $('<button class="menu_button ch-set-save" type="button"></button>').text('Guardar');
            keep.on('click', () => after(Boolean(onSaveSet?.(String(name.val() ?? '').trim()))));
            outfits.append($('<div class="ch-set-new"></div>').append(name, keep));
            leftCol.append($('<div class="ch-title-row"></div>').text('Juegos de equipo'));
            leftCol.append(outfits);
        }

        // Columna derecha: Mochila
        const rightCol = $('<div class="ch-card"></div>');
        const totalWeight = sheet.inventory.reduce((/** @type {number} */ s, /** @type {any} */ it) => s + (Number(it.weight) || 0), 0);
        const carryCap = Math.max(15, Math.round((Number(member?.strength) || 10) * 15 * 0.453592));
        const carryPct = Math.min(100, Math.round((totalWeight / carryCap) * 100));
        rightCol.append(
            $('<div class="ch-card-title"></div>')
                .append('<i class="fa-solid fa-sack"></i> ')
                .append(document.createTextNode(`Mochila (${sheet.inventory.length})`))
                .append($('<span class="ch-weight-total"></span>').toggleClass('is-heavy', totalWeight > carryCap).text(`${totalWeight.toFixed(1)} / ${carryCap} kg`)),
        );
        rightCol.append(
            $('<div class="ch-weight-bar"></div>')
                .toggleClass('is-heavy', totalWeight > carryCap)
                .append($('<div class="ch-weight-fill"></div>').css('width', `${carryPct}%`)),
        );
        if (onAttune && sheet.inventory.some((/** @type {any} */ item) => item.attunement)) {
            rightCol.append($('<div class="ch-attune-note"></div>').text(attuneNote || 'Sintonía: tres objetos como mucho, fuera de combate.'));
        }
        if (onGive && mates.length > 0 && sheet.inventory.length > 0) {
            const faces = $('<div class="ch-mates"></div>');
            faces.append($('<span class="ch-mates-hint"></span>').text('Arrastra un objeto a un compañero:'));
            for (const mate of mates) {
                const face = $('<div class="ch-mate"></div>').attr('data-member', mate.id).attr('title', mate.name);
                face.append(faceElement(mate, { imageClass: 'ch-mate-face', badgeClass: 'ch-mate-face' }));
                face.append($('<span></span>').text(mate.name));
                face.on('dragover', (event) => { event.preventDefault(); face.addClass('over'); });
                face.on('dragleave', () => face.removeClass('over'));
                face.on('drop', (event) => {
                    event.preventDefault();
                    face.removeClass('over');
                    const id = String(/** @type {DragEvent} */ (event.originalEvent)?.dataTransfer?.getData('text/plain') ?? '');
                    if (id) after(Boolean(onGive(id, mate.id)));
                });
                faces.append(face);
            }
            rightCol.append(faces);
        }

        const bag = $('<div class="ch-bag"></div>');
        if (sheet.inventory.length === 0) {
            bag.append($('<div class="ch-empty"></div>').text('No lleva nada encima.'));
        }
        for (const item of sheet.inventory) {
            const rawItem = Array.isArray(member?.items) ? member.items.find((/** @type {any} */ i) => String(i?.id) === String(item.id)) : null;
            const rarityKey = String(rawItem?.rarity || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
            const rarityClass = /legend/.test(rarityKey) ? 'rpg-rarity-legendary'
                : /very-rare|muy-rara/.test(rarityKey) ? 'rpg-rarity-very-rare'
                    : /rare|rara/.test(rarityKey) ? 'rpg-rarity-rare'
                        : /uncommon|poco-com/.test(rarityKey) ? 'rpg-rarity-uncommon'
                            : 'rpg-rarity-common';
            const row = $(`<div class="ch-item ${rarityClass}"></div>`).attr('data-item', item.id);
            const art = pixel(firstArt('item', { name: item.name }), 'ch-item-art');
            if (art) row.append(art);
            const itemName = $('<span class="ch-item-name"></span>').text(item.name);
            if (rawItem?.rarity) itemName.css('color', rarityMeta(rawItem.rarity).color);
            row.append(itemName);
            // Comparativa Witcher 3 contra el objeto equipado en esa ranura.
            if (rawItem && !item.equipped && rawItem.slot && Array.isArray(member?.items)) {
                const eqId = member?.equippedItems?.[rawItem.slot];
                const worn = eqId ? member.items.find((/** @type {any} */ i) => String(i?.id) === String(eqId)) : null;
                if (worn) {
                    try {
                        const cmp = /** @type {any} */ (compareEquipment(worn, rawItem));
                        if (cmp && Array.isArray(cmp.lines) && cmp.lines.length > 0) {
                            const deltaWrap = $('<span class="ch-cmp-wrap"></span>');
                            for (const dl of cmp.lines.slice(0, 2)) {
                                const textLine = String(dl?.text ?? dl ?? '');
                                if (!textLine) continue;
                                const isPos = /\+/.test(textLine) || cmp.better === true;
                                deltaWrap.append($(`<span class="ch-cmp-pill ${isPos ? 'ch-cmp-up' : 'ch-cmp-down'}"></span>`).text(textLine));
                            }
                            row.append(deltaWrap);
                        }
                    } catch { /* ignorar si compareEquipment no aplica */ }
                }
            }
            if (item.equipped) row.append($('<span class="ch-equipped-dot" title="Equipado"></span>').text('Puesto'));
            if (item.weight > 0) row.append($('<span class="ch-item-weight"></span>').text(`${item.weight} kg`));
            if (onAttune && item.attunement && item.id) {
                const tune = $('<button class="menu_button ch-attune" type="button"></button>')
                    .attr('data-item', item.id)
                    .toggleClass('is-on', item.attuned)
                    .text(item.attuned ? 'Quitar sintonía' : 'Sintonizar');
                tune.on('click', () => after(Boolean(onAttune(item.id, !item.attuned))));
                row.append(tune);
            }
            if (onGive && mates.length > 0 && item.id) {
                row.attr('draggable', 'true');
                row.on('dragstart', (event) => {
                    /** @type {DragEvent} */ (event.originalEvent)?.dataTransfer?.setData('text/plain', item.id);
                });
                const give = $('<select class="ch-give"></select>').append($('<option value=""></option>').text('Dar a…'));
                for (const mate of mates) give.append($('<option></option>').attr('value', mate.id).text(mate.name));
                give.on('change', () => {
                    const to = String(give.val() ?? '');
                    if (to) after(Boolean(onGive(item.id, to)));
                });
                row.append(give);
            }
            bag.append(row);
        }
        rightCol.append(bag);

        layout.append(leftCol, rightCol);
        tabBody.append(layout);
    };

    // ---- Pestaña 3: Magia y Habilidades -------------------------------------
    const drawMagia = () => {
        if (magic || onGrimoire || onFieldMagic) {
            const box = $('<div class="ch-card ch-magic"></div>');
            box.append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-sparkles"></i> Magia y Conjuros'));
            for (const line of magic?.lines ?? []) box.append($('<div class="ch-magic-line"></div>').text(line));
            const btns = $('<div class="ch-action-row"></div>');
            if (onGrimoire) {
                btns.append(
                    $('<button class="menu_button ch-grimoire" type="button"></button>')
                        .append('<i class="fa-solid fa-book-open"></i> Grimorio: preparar y elegir')
                        .on('click', () => { popup?.completeAffirmative(); onGrimoire(); }),
                );
            }
            if (onFieldMagic) {
                btns.append(
                    $('<button class="menu_button ch-field-magic" type="button"></button>')
                        .append('<i class="fa-solid fa-wand-sparkles"></i> Magia fuera de combate')
                        .on('click', () => { popup?.completeAffirmative(); onFieldMagic(); }),
                );
            }
            if (btns.children().length > 0) box.append(btns);
            tabBody.append(box);
        }

        const abCard = $('<div class="ch-card"></div>');
        abCard.append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-bolt"></i> Habilidades y Técnicas'));
        if (sheet.abilities.length === 0) {
            abCard.append($('<div class="ch-empty"></div>').text('No tiene habilidades activas registradas todavía.'));
        } else {
            const list = $('<div class="ch-abilities"></div>');
            for (const ability of sheet.abilities) {
                const row = $('<div class="ch-ability"></div>').toggleClass('spent', ability.spent).attr('data-ability', ability.id);
                if (ability.blocked) row.attr('title', ability.blocked);
                const art = pixel(firstArt('ability', { id: ability.id, name: ability.name }), 'ch-ability-art');
                if (art) row.append(art);
                row.append($('<span class="ch-ability-name"></span>').text(ability.name));
                row.append($('<span class="ch-ability-left"></span>').text(abilityLeft(ability)));
                list.append(row);
            }
            abCard.append(list);
        }
        tabBody.append(abCard);
    };

    // ---- Pestaña 4: Árbol de Habilidades ------------------------------------
    const drawArbol = () => {
        const tree = skillTreeForMember(member);
        const pts = skillTreePoints(member);
        const unlocked = new Set(unlockedNodesOf(member));
        const totalNodes = tree.branches.reduce((acc, b) => acc + b.nodes.length, 0);

        const header = $('<div class="ch-card ch-tree-header"></div>');
        header.append(
            $('<div class="ch-tree-head-row"></div>')
                .append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-diagram-project"></i> ').append(document.createTextNode(`Árbol · ${tree.label}`)))
                .append($('<span class="ch-tree-points"></span>').toggleClass('has-points', pts.available > 0)
                    .text(`${pts.available} punto(s) disponible(s) · ${pts.spent}/${totalNodes}`)),
        );
        const summaryLines = describeSkillTree(member);
        if (summaryLines.length > 0) {
            for (const line of summaryLines) header.append($('<div class="ch-build-line"></div>').text(line));
        } else {
            header.append($('<div class="ch-empty"></div>').text('Elige una especialización desbloqueando nodos de Tier 1 → Tier 2 → Tier 3. Ganas +1 punto cada vez que subes de nivel.'));
        }
        tabBody.append(header);

        const grid = $('<div class="ch-tree-grid"></div>');
        for (const branch of tree.branches) {
            const col = $('<div class="ch-tree-branch"></div>');
            col.append($('<div class="ch-tree-branch-title"></div>').text(branch.name));
            col.append($('<div class="ch-tree-branch-desc"></div>').text(branch.desc));

            branch.nodes.forEach((node, idx) => {
                if (idx > 0) col.append($('<div class="ch-tree-connector"></div>').toggleClass('is-lit', unlocked.has(branch.nodes[idx - 1].id)));
                const isUnlocked = unlocked.has(node.id);
                const check = canUnlockNode(member, node.id);
                const isAvailable = !isUnlocked && check.ok;
                const card = $('<div class="ch-tree-node"></div>')
                    .toggleClass('is-unlocked', isUnlocked)
                    .toggleClass('is-available', isAvailable)
                    .toggleClass('is-locked', !isUnlocked && !isAvailable)
                    .attr('data-node-id', node.id);
                card.append(
                    $('<div class="ch-tree-node-head"></div>')
                        .append(`<i class="fa-solid ${safeSlotIcon(node.icon)}"></i>`)
                        .append($('<strong class="ch-tree-node-name"></strong>').text(node.name))
                        .append($('<span class="ch-tree-tier"></span>').text(`T${node.tier}`)),
                );
                card.append($('<div class="ch-tree-node-desc"></div>').text(node.desc));
                if (isUnlocked) {
                    card.append($('<div class="ch-tree-state is-done"></div>').append('<i class="fa-solid fa-check"></i> Desbloqueado'));
                } else if (isAvailable && onUnlockSkillNode) {
                    const btn = $('<button type="button" class="menu_button ch-tree-unlock"></button>')
                        .append('<i class="fa-solid fa-unlock-keyhole"></i> Desbloquear (1 pt)');
                    btn.on('click', () => {
                        const ok = onUnlockSkillNode(node.id);
                        if (ok) {
                            playUiSfx('subida_nivel');
                            after(true);
                        }
                    });
                    card.append(btn);
                } else if (isAvailable) {
                    card.append($('<div class="ch-tree-state is-ready"></div>').text('Disponible (1 pt)'));
                } else {
                    card.append($('<div class="ch-tree-state is-lock"></div>').text(check.reason || 'Bloqueado'));
                }
                col.append(card);
            });
            grid.append(col);
        }
        tabBody.append(grid);
    };

    // ---- Pestaña 5: Historia y Vínculos -------------------------------------
    const drawHistoria = () => {
        const shownPerks = (Array.isArray(bondPerks) ? bondPerks : []).filter(row => row.unlocked || row.next);
        if (shownPerks.length > 0) {
            const perks = $('<div class="ch-card ch-bond-perks"></div>');
            perks.append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-heart"></i> Vínculo en combate'));
            for (const row of shownPerks) {
                perks.append(
                    $('<div class="ch-bond-perk"></div>')
                        .toggleClass('ch-bond-perk-next', row.next)
                        .attr('data-rank', String(row.rank))
                        .append($('<span class="ch-bond-perk-name"></span>').text(`Con vínculo ${row.rank}: ${row.label}${row.next ? ' (siguiente)' : ''}`))
                        .append($('<span class="ch-bond-perk-what"></span>').text(row.describe)),
                );
            }
            tabBody.append(perks);
        }

        if (Array.isArray(campaigns)) {
            const tales = $('<div class="ch-card ch-campaigns"></div>');
            tales.append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-flag"></i> Campañas vividas'));
            const told = campaigns.map(line => String(line ?? '').trim()).filter(Boolean);
            if (told.length === 0) tales.append($('<div class="ch-empty"></div>').text('Todavía no ha salido a ninguna campaña.'));
            for (const line of told) tales.append($('<div class="ch-campaign"></div>').text(line));
            tabBody.append(tales);
        }

        const noteCard = $('<div class="ch-card"></div>');
        noteCard.append($('<div class="ch-card-title"></div>').append('<i class="fa-solid fa-feather-pointed"></i> Resumen del personaje'));
        noteCard.append($('<div class="ch-note"></div>').text(describeSheet(sheet)));
        if (onEdit) {
            noteCard.append(
                $('<button class="menu_button ch-edit" type="button"></button>')
                    .append('<i class="fa-solid fa-pen-to-square"></i> Editar ficha avanzada')
                    .on('click', () => { popup?.completeAffirmative(); onEdit(); }),
            );
        }
        tabBody.append(noteCard);
    };

    const render = () => {
        drawTabs();
        tabBody.empty();
        if (activeTab === 'resumen') drawResumen();
        else if (activeTab === 'equipo') drawEquipo();
        else if (activeTab === 'magia') drawMagia();
        else if (activeTab === 'arbol') drawArbol();
        else drawHistoria();
    };

    render();

    popup = new Popup(root, POPUP_TYPE.TEXT, '', {
        okButton: 'Cerrar',
        wide: true,
        large: true,
        allowVerticalScrolling: true,
    });

    await popup.show();
    return changed;
}
