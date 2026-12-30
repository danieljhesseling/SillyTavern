/**
 * Subir de nivel, con lo que da cada nivel escrito antes de pulsar, y rehacerse en el templo.
 *
 * Salió de `party.js` en J15.1 (wiki/ROADMAP_SIN_CONEXION.md). La fachada `party.js` sigue
 * exportando lo de siempre; lo que escriben varios módulos vive en `state.js`, y las claves
 * de lo guardado, en `keys.js`.
 */

import { POPUP_TYPE, POPUP_RESULT, Popup } from '../popup.js';
import { chat_metadata } from '../../script.js';
import { METADATA_KEY } from '../world-info.js';
import { createSeededRandom } from '../game-engine/combat/seeded-random.js';
import { derive } from '../game-engine/campaign/seed.js';
import { spellById, spellsForClass } from '../game-engine/rules/grimoire.js';
import { perkChoices, takePerk, PERKS, perksOf } from '../game-engine/rules/level-perks.js';
import { pendingBoons } from '../game-engine/rules/epic-boons.js';
import { respecCost, redoPerks } from '../game-engine/rules/respec.js';
import { getActiveRuleset } from '../game-engine/rules/ruleset.js';
import { INJURABLE_STATS } from '../game-engine/rules/injuries.js';
import {
    planLevelUp, buildLevelUpPatch, describeLevelUp, validateAbilityPicks, ABILITIES, levelForXp,
} from '../game-engine/rules/level-up.js';
import { isShellOpen, refreshGameShell } from '../game-engine/ui/shell/game-shell.js';
import { firstArt, loadPixelManifest } from '../game-engine/ui/pixel-art.js';
import { buildSpellPicker, buildSpellSwap } from '../game-engine/ui/spell-picker.js';
import { choicesBetween, applySpellPicks } from '../game-engine/rules/spell-picks.js';
import { casterOf } from '../game-engine/rules/spell-slots.js';
import {
    roleOf, recommendAbilityPicks, recommendPerk, recommendSpells, describeAdvice,
} from '../game-engine/rules/level-advice.js';
import { getPartyFormation } from './companions.js';
import { partyMembers } from './state.js';
import { classRowOf, spellRows, spellFor, ensureSpellsOf } from './magic.js';
import { renderLocationMapsPreview } from './board-view.js';
import { campaign } from './time.js';
import { postCombatNarration } from './narration.js';
import { lastCompendium } from './world.js';
import { abilitiesFor } from '../game-engine/compendio/skills.js';
import { classLevelPatch } from '../game-engine/rules/class-features.js';
import {
    needsSubclassChoice, subclassesForClass, applySubclass, subclassLevelPatch,
} from '../game-engine/rules/subclasses.js';
import { availableFeats, takeFeat } from '../game-engine/rules/feats.js';
import { canPickFightingStyle, FIGHTING_STYLES, applyFightingStyle } from '../game-engine/rules/combat-stances.js';
import { availableMulticlasses, applyMulticlassLevel, CLASS_DISPLAY } from '../game-engine/rules/multiclass.js';
import {
    availableNodesForMember, unlockSkillTreeNode, skillTreePoints,
} from '../game-engine/rules/skill-tree.js';
import { recommendCompanionBuild, configureCompanionBuild } from '../game-engine/campaign/companion-builds.js';
import { savePartyState, renderPartyMembers, payFromParty } from './roster.js';

/**
 * Idea 58: rehacerse en el templo. Se deshacen las mejoras y se eligen otras tantas, las que
 * se quieran de la lista entera. Se paga al confirmar.
 *
 * @param {string} memberId
 * @returns {Promise<void>}
 */
export async function respecMember(memberId) {
    const member = partyMembers.find(m => String(m.id) === String(memberId));
    if (!member) return;
    const cost = respecCost(member);
    const had = perksOf(member).map(p => p.id);
    const body = $('<div class="rs-root"></div>');
    body.append($('<h3></h3>').text(`Rehacer a ${member.name}`));
    body.append($('<p></p>').text(`Elige ${had.length}, las que quieras. Cuesta ${cost} de oro.`));
    const list = $('<div class="rs-perks"></div>');
    for (const perk of PERKS) {
        const box = $('<input type="checkbox" class="rs-perk">').attr('value', perk.id).prop('checked', had.includes(perk.id));
        list.append($('<label class="rs-perk-row"></label>').append(box).append($('<span></span>').text(` ${perk.label}: ${perk.describe}`)));
    }
    body.append(list);
    const ok = await new Popup(body[0], POPUP_TYPE.CONFIRM, '', { okButton: 'Rehacer', cancelButton: 'Dejarlo' }).show();
    if (!ok) return;
    const chosen = body.find('.rs-perk:checked').map((_, el) => String($(el).val())).get();
    const redone = redoPerks(member, chosen);
    if (!redone.ok || !redone.patch) {
        toastr.warning(redone.reason, 'Rehacerse');
        return;
    }
    if (!payFromParty(cost)) {
        toastr.warning(`No llega el oro: cuesta ${cost}.`);
        return;
    }
    Object.assign(member, redone.patch);
    savePartyState();
    renderPartyMembers();
    const line = `${member.name} se rehace en el templo: ${perksOf(member).map(p => p.label).join(', ')}.`;
    postCombatNarration(`🕯️ [TEMPLO] ${line}`);
    toastr.success(line, 'Rehacerse');
}

/** Los umbrales de nivel del paquete de reglas activo. */
export function getXpTable() {
    return getActiveRuleset()?.progression?.xpThresholds;
}

/** Los niveles que dan mejora de caracteristica, del mismo paquete. */
export function getAbilityLevels() {
    return getActiveRuleset()?.progression?.abilityLevels;
}

/** @param {any} member */
export function canLevelUp(member) {
    return levelForXp(member?.xp, getXpTable()) > Math.max(1, Math.floor(Number(member?.level) || 1))
        // E8.2: en el nivel 20, cada 30.000 PX de más dan un don épico; se coge como una subida.
        || pendingBoons(member, getXpTable()) > 0;
}

/** El icono de cada mejora, por lo que mejora: se reconoce antes que la frase. */
const PERK_ICONS = {
    maxHp: 'fa-heart', initiative: 'fa-bolt', speed: 'fa-shoe-prints', attack: 'fa-crosshairs', armorClass: 'fa-shield-halved',
    perception: 'fa-eye', persuasion: 'fa-comments', stealth: 'fa-user-ninja', intimidation: 'fa-face-angry',
    insight: 'fa-magnifying-glass', athletics: 'fa-dumbbell', sleight: 'fa-hand-sparkles',
};

/**
 * El icono de una mejora de `level-perks.js`.
 *
 * @param {{effect?: Record<string, any>}} perk
 * @returns {string}
 */
function perkIcon(perk) {
    const effect = perk?.effect ?? {};
    const key = effect.skill ? String(effect.skill) : Object.keys(effect)[0] ?? '';
    return /** @type {Record<string, string>} */ (PERK_ICONS)[key] ?? 'fa-star';
}

/**
 * J19.2: los conjuros que se eligen al pasar de un nivel a otro, en una sección de tarjeta:
 * las frases de lo que trae, los trucos y conjuros nuevos (con su dibujo) y el cambio. Vacía
 * (`empty`) si su clase no hace magia de 5e o no trae nada que elegir.
 *
 * @param {Object} input
 * @param {any} input.member
 * @param {any} input.classRow
 * @param {number} input.from
 * @param {number} input.to
 * @param {() => void} input.onChange
 * @param {keyof typeof import('../game-engine/rules/level-advice.js').ROLES|''} [input.role] E7.4: si se
 *   dice, los de su papel salen ya marcados (`suggested`, sus nombres).
 * @returns {{root: JQuery, empty: boolean, ready: () => boolean, pick: () => ReturnType<typeof applySpellPicks>, suggested: string[]}}
 */
function spellChoiceSection({ member, classRow, from, to, onChange, role = '' }) {
    const catalogue = spellRows();
    const card = choicesBetween({ classRow, from, to, catalogue, member });
    const root = $('<div class="lu-spells"></div>');
    const empty = !casterOf(classRow) || (card.lines.length === 0 && card.newCantrips === 0 && card.newSpells === 0 && !card.canSwap);
    const none = { root, empty: true, ready: () => true, pick: () => applySpellPicks({ member, classRow, catalogue, card }), suggested: [] };
    if (empty) return none;
    const cantripIds = role ? recommendSpells(card.cantripOptions, card.newCantrips, role) : [];
    const spellIds = role ? recommendSpells(card.spellOptions, card.newSpells, role) : [];
    const suggested = [...cantripIds, ...spellIds].map(id => [...card.cantripOptions, ...card.spellOptions].find(s => s.id === id)?.name ?? id);
    root.append($('<div class="lu-subtitle"></div>').text('Conjuros'));
    for (const line of card.lines) root.append($('<div class="lu-spell-line"></div>').text(line));
    const cantrips = card.newCantrips > 0
        ? buildSpellPicker({ name: 'trucos', title: 'Trucos nuevos', options: card.cantripOptions, count: card.newCantrips, chosen: cantripIds, onChange })
        : null;
    const spells = card.newSpells > 0
        ? buildSpellPicker({
            name: 'conjuros',
            title: card.mode === 'spellbook' ? 'Al libro' : 'Conjuros nuevos',
            options: card.spellOptions,
            count: card.newSpells,
            chosen: spellIds,
            hint: card.mode === 'spellbook' ? 'Lo que copies entra en tu libro; cada mañana preparas de ahí.' : '',
            onChange,
        })
        : null;
    const swap = card.canSwap && card.swapOut.length > 0 ? buildSpellSwap({ known: card.swapOut, options: card.spellOptions, onChange }) : null;
    if (cantrips) root.append(cantrips.root);
    if (spells) root.append(spells.root);
    if (swap) root.append(swap.root);
    return {
        root,
        empty: false,
        ready: () => (!cantrips || cantrips.full()) && (!spells || spells.full()),
        pick: () => applySpellPicks({
            member, classRow, catalogue, card,
            cantrips: cantrips?.value() ?? [], spells: spells?.value() ?? [], swap: swap?.value() ?? null,
        }),
        suggested,
    };
}

/**
 * J19.2: elegir conjuros sin subir de nivel (los de empezar, que el juego eligió por ti), con
 * la misma sección que la tarjeta de nivel.
 *
 * @param {Object} input
 * @param {any} input.member Con lo que ya sabe (vacío, para elegir desde cero).
 * @param {any} input.classRow
 * @param {number} input.from
 * @param {number} input.to
 * @param {string} input.title
 * @returns {Promise<Record<string, string[]>|null>} El parche, o null si se deja.
 */
export async function openSpellChoiceCard({ member, classRow, from, to, title }) {
    await loadPixelManifest();
    const root = $('<div class="lu-card lu-spell-card"></div>');
    const art = firstArt('class', { name: String(member.class ?? '') });
    const head = $('<div class="lu-title"></div>');
    if (art) head.append($('<img alt="" class="lu-class-art pixel-art">').attr('src', art));
    head.append($('<span></span>').text(title));
    root.append(head);
    const confirm = $('<button class="menu_button lu-btn lu-confirm" type="button"></button>').text('Quedarme con estos');
    const section = spellChoiceSection({ member, classRow, from, to, onChange: () => confirm.prop('disabled', !section.ready()) });
    if (section.empty) {
        toastr.info('No hay nada que elegir.', String(member.name ?? ''));
        return null;
    }
    root.append(section.root, $('<div class="lu-actions"></div>').append(confirm));
    confirm.prop('disabled', !section.ready());
    /** @type {Record<string, string[]>|null} */
    let patch = null;
    const popup = new Popup(root, POPUP_TYPE.TEXT, null, { okButton: 'Ahora no', wide: true, allowVerticalScrolling: true });
    confirm.on('click', () => {
        const picked = section.pick();
        if (!picked.ok) {
            toastr.warning(picked.errors.join(' '), 'Conjuros');
            return;
        }
        patch = picked.patch;
        void popup.complete(POPUP_RESULT.AFFIRMATIVE);
    });
    await popup.show();
    return patch;
}

/**
 * Lo que sube al subir de nivel (la vida máxima, una característica, la CA de una mejora),
 * sumado también a `baseStats`, que guarda los números de antes de la primera herida. Las
 * heridas se vuelven a aplicar desde ahí (`rules/injuries.js`): sin esto, subir de nivel
 * herido se deshacía al curarse.
 *
 * @param {any} member
 * @param {Record<string, number>} before Los números de antes de subir.
 */
function keepGainsUnderInjuries(member, before) {
    if (!member?.baseStats || typeof member.baseStats !== 'object') return;
    const base = { ...member.baseStats };
    for (const stat of INJURABLE_STATS) {
        const gained = (Number(member[stat]) || 0) - (Number(before[stat]) || 0);
        if (gained !== 0 && stat in base) base[stat] = (Number(base[stat]) || 0) + gained;
    }
    member.baseStats = base;
}

/** Como se llaman las seis en la ficha. */
const ABILITY_LABELS = {
    strength: 'Fuerza',
    dexterity: 'Destreza',
    constitution: 'Constitucion',
    intelligence: 'Inteligencia',
    wisdom: 'Sabiduria',
    charisma: 'Carisma',
};

/**
 * Escribir en la ficha una subida ya decidida: los números, la mejora, los conjuros y lo que se
 * aprende con la capa ligera. Lo usan la tarjeta y la subida sola de los compañeros (E7.4).
 *
 * @param {Object} input
 * @param {any} input.member
 * @param {import('../game-engine/rules/level-up.js').LevelPlan} input.plan
 * @param {Record<string, number>} input.picks
 * @param {string} input.perkId
 * @param {string} input.perkLabel
 * @param {ReturnType<typeof applySpellPicks>|null} input.spellPick
 * @param {any} input.classRow
 * @param {string} [input.subclassId]
 * @param {string} [input.fightingStyleId]
 * @param {string} [input.featId]
 * @param {string} [input.multiclassId]
 * @param {string} [input.skillNodeId]
 */
function writeLevelUp({
    member, plan, picks, perkId, perkLabel, spellPick, classRow,
    subclassId = '', fightingStyleId = '', featId = '', multiclassId = '', skillNodeId = '',
}) {
    const beforeStats = Object.fromEntries(INJURABLE_STATS.map(stat => [stat, Number(member[stat]) || 0]));
    const fromLevel = Number(member.level) || 1;
    Object.assign(member, buildLevelUpPatch(member, plan, picks));
    // Idea 46: lo elegido, que se nota jugando.
    const perkPatch = perkId ? takePerk(member, perkId) : null;
    if (perkPatch) Object.assign(member, perkPatch);
    // Lo que da la clase sola al subir: el Movimiento sin armadura del monje (`class-features.js`).
    Object.assign(member, classLevelPatch(member, fromLevel, Number(member.level) || 1));
    // Oleada 1 (M1.1): subclase elegida en nv. 3+ o hitos nuevos al subir.
    if (subclassId) {
        const subRes = applySubclass(member, subclassId);
        if (subRes.ok && subRes.patch) {
            Object.assign(member, subRes.patch);
            postCombatNarration(`🏛️ [SUBCLASE] ${subRes.line}`);
        }
    } else if (member.subclass) {
        const subLvl = subclassLevelPatch(member, fromLevel, Number(member.level) || 1);
        if (Object.keys(subLvl).length > 0) Object.assign(member, subLvl);
    }
    // Oleada 1 (M2.3): estilo de combate.
    if (fightingStyleId) {
        const styleRes = applyFightingStyle(member, fightingStyleId);
        if (styleRes.ok && styleRes.patch) {
            Object.assign(member, styleRes.patch);
            postCombatNarration(`⚔️ [ESTILO] ${styleRes.line}`);
        }
    }
    // Oleada 1 (M2.1): dote elegida en lugar de +2 atributos.
    if (featId) {
        const featRes = takeFeat(member, featId);
        if (featRes.ok && featRes.patch) {
            Object.assign(member, featRes.patch);
            postCombatNarration(`🏅 [DOTE] ${featRes.line}`);
        }
    }
    // Oleada 1 (M1.4): multiclase opcional.
    if (multiclassId) {
        const mcRes = applyMulticlassLevel(member, multiclassId);
        if (mcRes.ok && mcRes.patch) {
            Object.assign(member, mcRes.patch);
            postCombatNarration(`🔀 [MULTICLASE] ${member.name} añade un nivel en ${CLASS_DISPLAY[multiclassId] ?? multiclassId}.`);
        }
    }
    // Con una herida encima, lo ganado va también a sus números de antes de la herida:
    // si no, al curarse (o al pasar el día) volvería el máximo de vida del nivel anterior.
    keepGainsUnderInjuries(member, beforeStats);
    if (spellPick) {
        Object.assign(member, spellPick.patch);
        if (spellPick.learned.length > 0) {
            postCombatNarration(`📖 [NIVEL] ${member.name} aprende: ${spellPick.learned.map(id => spellFor(id)?.name ?? id).join(', ')}.`);
        }
    }
    // R4: quien hace magia con la capa ligera aprende los conjuros de su clase del círculo
    // que se le abre. Quien lanza con espacios ya los ha elegido arriba.
    const before = new Set((Array.isArray(member.abilities) ? member.abilities : []).map(String));
    const learned = casterOf(classRow) ? [] : spellsForClass({ className: String(member.class ?? ''), level: Number(member.level) || 1 }).filter(id => !before.has(id));
    if (learned.length > 0) {
        member.abilities = [...before, ...learned];
        postCombatNarration(`📖 [NIVEL] ${member.name} aprende: ${learned.map(id => spellById(id)?.name ?? id).join(', ')}.`);
    }
    // Y lo que su clase aprende a este nivel (habilidades.json): la Ráfaga de golpes del monje,
    // el Castigo del paladín… Antes solo se aprendía pagando a un maestro.
    const had = new Set((Array.isArray(member.abilities) ? member.abilities : []).map(String));
    const taught = lastCompendium?.has?.('habilidades')
        ? abilitiesFor({ compendium: lastCompendium, className: String(member.class ?? ''), level: Number(member.level) || 1, race: String(member.race ?? '') })
            .filter((/** @type {any} */ a) => !had.has(String(a.id)))
        : [];
    if (taught.length > 0) {
        member.abilities = [...had, ...taught.map((/** @type {any} */ a) => String(a.id))];
        postCombatNarration(`📖 [NIVEL] ${member.name} aprende: ${taught.map((/** @type {any} */ a) => String(a.name)).join(', ')}.`);
    }
    if (skillNodeId) {
        const treeRes = unlockSkillTreeNode(member, skillNodeId, Number(member.level) || 1);
        if (treeRes.ok && treeRes.patch) {
            Object.assign(member, treeRes.patch);
            postCombatNarration(`🌳 [NIVEL] ${treeRes.line}`);
        }
    }
    savePartyState();
    renderPartyMembers();
    const perkNote = perkId ? ` Mejora: ${perkLabel || perkId}.` : '';
    const ptsLeft = skillTreePoints(member, Number(member.level) || 1).available;
    const treeNote = !skillNodeId && ptsLeft > 0 ? ` (${ptsLeft} pt de Árbol disponible en su ficha.)` : '';
    postCombatNarration(`⭐ [NIVEL] ${describeLevelUp(member, plan)}${perkNote}${treeNote}`);
}

/**
 * Las tres mejoras que se ofrecen a alguien al subir a un nivel: con la semilla de quién sube y a
 * qué nivel (la tarjeta y la subida sola ofrecen lo mismo).
 *
 * @param {any} member
 * @param {number} to
 */
function offeredPerks(member, to) {
    return perkChoices({
        member,
        random: createSeededRandom(derive(String(chat_metadata?.[METADATA_KEY] || ''), 'mejora', String(member.id), String(to))),
    });
}

/**
 * E7.4 (G5.4): subir de nivel solo, con lo recomendado para su papel. Para los compañeros que
 * lleva el juego: no preguntan.
 *
 * @param {any} member
 * @returns {Promise<string>} Lo que ha subido, en una frase («Grimm sube a nivel 3: …»), o vacío.
 */
export async function levelUpByRole(member) {
    if (!member || member.dead || !canLevelUp(member)) return '';
    const hitDieByClass = await campaign.getHitDiceByClass();
    const plan = planLevelUp({ member, table: getXpTable(), abilityLevels: getAbilityLevels(), hitDieByClass });
    if (!plan.canLevel) return '';
    const role = roleOf(member, getPartyFormation());
    const picks = recommendAbilityPicks(member, plan.pointsToSpend);
    const offered = offeredPerks(member, plan.to);
    const perkId = recommendPerk(offered, role);
    const classRow = classRowOf(member);
    if (ensureSpellsOf(member)) savePartyState();
    /** @type {ReturnType<typeof applySpellPicks>|null} */
    let spellPick = null;
    if (casterOf(classRow)) {
        const catalogue = spellRows();
        const card = choicesBetween({ classRow, from: plan.from, to: plan.to, catalogue, member });
        const tried = applySpellPicks({
            member, classRow, catalogue, card,
            cantrips: recommendSpells(card.cantripOptions, card.newCantrips, role),
            spells: recommendSpells(card.spellOptions, card.newSpells, role),
        });
        spellPick = tried.ok ? tried : null;
    }
    const perkLabel = offered.find(o => o.id === perkId)?.label ?? '';
    writeLevelUp({ member, plan, picks, perkId, perkLabel, spellPick, classRow });
    const spells = (spellPick?.learned ?? []).map(id => spellFor(id)?.name ?? id);
    return `${member.name} sube a nivel ${plan.to} por su cuenta. ${describeAdvice({ role, picks, perk: perkLabel, spells }).replace('Lo recomendado: ', 'Elige: ')}`;
}

/**
 * Subir de nivel, con lo que da escrito antes de pulsar.
 *
 * Sube todos los niveles que la experiencia de de una vez, y para cuando hay que repartir
 * puntos de caracteristica se para a preguntar: es la unica eleccion de verdad que trae
 * subir de nivel, y decidirla por ti la convertiria en un numero mas.
 *
 * @param {any} member
 */
export async function openLevelUpCard(member) {
    if (!member) return;
    // E8.2: después del nivel 20, en vez de un nivel, un don épico (`party/long-life.js`).
    if (pendingBoons(member, getXpTable()) > 0) {
        const { openBoonCard } = await import('./long-life.js');
        await openBoonCard(member);
        return;
    }

    // El dado de golpe sale de la clase, que vive en el Lorebook: por eso esto espera.
    const hitDieByClass = await campaign.getHitDiceByClass();
    const plan = planLevelUp({
        member,
        table: getXpTable(),
        abilityLevels: getAbilityLevels(),
        hitDieByClass,
    });

    if (!plan.canLevel) {
        toastr.info(plan.reason, member.name);
        return;
    }

    await loadPixelManifest();
    const root = $('<div class="lu-card"></div>');
    // El icono de su clase, que dice de un vistazo quién sube.
    const classArt = firstArt('class', { name: String(member.class ?? '') });
    const title = $('<div class="lu-title"></div>');
    if (classArt) title.append($('<img alt="" class="lu-class-art pixel-art">').attr('src', classArt));
    title.append($('<span></span>').text(`${member.name}: nivel ${plan.from} → ${plan.to}`));
    root.append(title);
    root.append($('<div class="lu-gains"></div>').text(
        `+${plan.hpGained} PG · +${plan.hitDiceGained} dado(s) de golpe`));
    // E7.4: lo recomendado para su papel, dicho, y a un toque (`lu-recommend`, abajo).
    const role = roleOf(member, getPartyFormation());
    const advice = $('<div class="lu-advice"></div>');
    root.append(advice);

    /** @type {Record<string, number>} */
    const picks = {};
    /** @type {Array<() => void>} */
    const painters = [];
    const remaining = $('<div class="lu-remaining"></div>');

    if (plan.pointsToSpend > 0) {
        root.append($('<div class="lu-subtitle"></div>').text('Mejora de caracteristica'));
        root.append(remaining);

        const grid = $('<div class="lu-abilities"></div>');
        for (const ability of ABILITIES) {
            const row = $('<div class="lu-ability"></div>');
            row.append($('<span class="lu-ability-name"></span>').text(ABILITY_LABELS[ability]));

            const value = $('<span class="lu-ability-value"></span>');
            const minus = $('<button class="menu_button lu-step" type="button">−</button>');
            const plus = $('<button class="menu_button lu-step" type="button">+</button>');

            const paint = () => {
                const added = picks[ability] || 0;
                const base = Number(member[ability]) || 10;
                value.text(added > 0 ? `${base} → ${base + added}` : String(base));
                row.toggleClass('changed', added > 0);
            };

            minus.on('click', () => {
                picks[ability] = Math.max(0, (picks[ability] || 0) - 1);
                if (picks[ability] === 0) delete picks[ability];
                paint();
                refresh();
            });
            plus.on('click', () => {
                picks[ability] = (picks[ability] || 0) + 1;
                paint();
                refresh();
            });

            row.append(minus, value, plus);
            grid.append(row);
            painters.push(paint);
            paint();
        }
        root.append(grid);
    }

    // Oleada 1 (M1.1, M2.1, M2.3, M1.4): Subclase, Estilo de combate, Dote opcional y Multiclase.
    const subOptions = needsSubclassChoice(member, plan.to) ? subclassesForClass(member.class) : [];
    let chosenSubclass = '';
    if (subOptions.length > 0) {
        root.append($('<div class="lu-subtitle"></div>').text('Elige tu subclase'));
        const subBox = $('<div class="lu-perks lu-subclasses"></div>');
        for (const sub of subOptions) {
            const btn = $('<button type="button" class="menu_button lu-perk lu-subclass-btn"></button>').attr('data-subclass', sub.id);
            btn.append($('<span class="lu-perk-name"></span>').text(sub.name));
            btn.append($('<span class="lu-perk-desc"></span>').text(sub.note || sub.milestones[0]?.describe || ''));
            btn.on('click', () => {
                chosenSubclass = sub.id;
                subBox.find('.lu-subclass-btn').removeClass('chosen');
                btn.addClass('chosen');
                refresh();
            });
            subBox.append(btn);
        }
        root.append(subBox);
    }

    const styleNeeded = canPickFightingStyle(member) || (['guerrero', 'soldado'].includes(String(member.class ?? '').toLowerCase()) && !member.fightingStyle);
    let chosenStyle = '';
    if (styleNeeded && canPickFightingStyle({ ...member, level: plan.to })) {
        root.append($('<div class="lu-subtitle"></div>').text('Estilo de combate'));
        const styleSelect = $('<select class="text_pole lu-style-select"></select>');
        styleSelect.append($('<option value="">— Elige un estilo —</option>'));
        for (const st of Object.values(FIGHTING_STYLES)) {
            styleSelect.append($('<option></option>').attr('value', st.id).text(`${st.label}: ${st.describe}`));
        }
        styleSelect.on('change', () => {
            chosenStyle = String(styleSelect.val() ?? '');
            refresh();
        });
        root.append(styleSelect);
    }

    let chosenFeat = '';
    const featPool = plan.pointsToSpend > 0 ? availableFeats({ ...member, level: plan.to }) : [];
    if (featPool.length > 0) {
        root.append($('<div class="lu-subtitle"></div>').text('O elige una Dote (en lugar de +2 atributos)'));
        const featSelect = $('<select class="text_pole lu-feat-select"></select>');
        featSelect.append($('<option value="">— Usar mejora de atributos (+2) —</option>'));
        for (const f of featPool) {
            featSelect.append($('<option></option>').attr('value', f.id).text(`${f.name} [${f.category}]: ${f.note}`));
        }
        featSelect.on('change', () => {
            chosenFeat = String(featSelect.val() ?? '');
            if (chosenFeat) {
                for (const key of Object.keys(picks)) delete picks[key];
                for (const paint of painters) paint();
            }
            refresh();
        });
        root.append(featSelect);
    }

    let chosenMulticlass = '';
    const mcOptions = availableMulticlasses(member);
    if (mcOptions.length > 0) {
        root.append($('<div class="lu-subtitle"></div>').text('Multiclase (opcional)'));
        const mcSelect = $('<select class="text_pole lu-mc-select"></select>');
        mcSelect.append($('<option value="">— Seguir en mi clase principal —</option>'));
        for (const cid of mcOptions) {
            mcSelect.append($('<option></option>').attr('value', cid).text(`Añadir nivel de ${CLASS_DISPLAY[cid] ?? cid}`));
        }
        mcSelect.on('change', () => {
            chosenMulticlass = String(mcSelect.val() ?? '');
        });
        root.append(mcSelect);
    }

    // Idea 46: una mejora a elegir entre tres. Con la semilla de quién sube y a qué nivel.
    const offered = offeredPerks(member, plan.to);
    let chosenPerk = '';
    if (offered.length > 0) {
        root.append($('<div class="lu-subtitle"></div>').text('Una mejora a elegir'));
        const perksBox = $('<div class="lu-perks"></div>');
        for (const perk of offered) {
            const button = $('<button type="button" class="menu_button lu-perk"></button>').attr('data-perk', perk.id);
            button.append($('<i class="fa-solid lu-perk-icon"></i>').addClass(perkIcon(perk)));
            button.append($('<span class="lu-perk-name"></span>').text(perk.label));
            button.append($('<span class="lu-perk-desc"></span>').text(perk.describe));
            button.on('click', () => {
                chosenPerk = perk.id;
                perksBox.find('.lu-perk').removeClass('chosen');
                button.addClass('chosen');
                refresh();
            });
            perksBox.append(button);
        }
        root.append(perksBox);
    }

    // Árbol de habilidades: +1 punto por nivel (opcional elegir aquí o luego en la ficha).
    let chosenSkillNode = '';
    const treePts = skillTreePoints(member, plan.to);
    const treeChoices = treePts.available > 0 ? availableNodesForMember(member, plan.to) : [];
    if (treeChoices.length > 0) {
        root.append($('<div class="lu-subtitle"></div>').text(`Árbol de habilidades (${treePts.available} punto(s) disponible(s) · opcional)`));
        const treeBox = $('<div class="lu-tree-grid"></div>');
        for (const node of treeChoices) {
            const btn = $('<button type="button" class="menu_button lu-tree-node"></button>').attr('data-tree-node', node.id);
            btn.append($('<span class="lu-tree-branch"></span>').text(`${node.branchName} · T${node.tier}`));
            btn.append($('<strong></strong>').append(`<i class="fa-solid ${node.icon}"></i> `).append(document.createTextNode(node.name)));
            btn.append($('<span class="lu-perk-desc"></span>').text(node.desc));
            btn.on('click', () => {
                if (chosenSkillNode === node.id) {
                    chosenSkillNode = '';
                    btn.removeClass('chosen');
                } else {
                    chosenSkillNode = node.id;
                    treeBox.find('.lu-tree-node').removeClass('chosen');
                    btn.addClass('chosen');
                }
            });
            treeBox.append(btn);
        }
        root.append(treeBox);
    }

    // J19.2: quien lanza con espacios elige aquí sus trucos y conjuros nuevos.
    const classRow = classRowOf(member);
    if (ensureSpellsOf(member)) savePartyState();
    // E7.4: con los conjuros de su papel ya marcados (se pueden cambiar).
    const spellSection = spellChoiceSection({ member, classRow, from: plan.from, to: plan.to, onChange: () => refresh(), role });
    if (!spellSection.empty) root.append(spellSection.root);

    // E7.4: lo recomendado, en una frase y a un toque.
    const suggested = recommendAbilityPicks(member, plan.pointsToSpend);
    const suggestedPerk = recommendPerk(offered, role);
    advice.text(describeAdvice({ role, picks: suggested, perk: offered.find(o => o.id === suggestedPerk)?.label ?? '', spells: spellSection.suggested }));

    const actions = $('<div class="lu-actions"></div>');
    const recommend = $('<button class="menu_button lu-btn lu-recommend" type="button"></button>')
        .append('<i class="fa-solid fa-wand-magic-sparkles"></i>')
        .append($('<span></span>').text(' Lo recomendado'))
        .attr('title', 'Elige por ti lo mejor para su papel. Puedes cambiarlo antes de subir.');
    recommend.on('click', () => {
        for (const key of Object.keys(picks)) delete picks[key];
        Object.assign(picks, suggested);
        for (const paint of painters) paint();
        if (suggestedPerk) root.find(`.lu-perk[data-perk="${suggestedPerk}"]`).trigger('click');
        refresh();
    });
    const confirm = $('<button class="menu_button lu-btn lu-confirm" type="button"></button>').text('Subir de nivel');

    function refresh() {
        const picked = chosenFeat ? { ok: true, error: '' } : validateAbilityPicks(picks, plan, member);
        const verdict = picked.ok && subOptions.length > 0 && !chosenSubclass
            ? { ok: false, error: 'Falta elegir una subclase.' }
            : picked.ok && offered.length > 0 && !chosenPerk
                ? { ok: false, error: 'Falta elegir una mejora.' }
                : picked.ok && !spellSection.ready()
                    ? { ok: false, error: 'Faltan conjuros por elegir.' }
                    : picked;
        confirm.prop('disabled', !verdict.ok);
        confirm.attr('title', verdict.ok ? 'Escribe el nivel en la ficha' : verdict.error);
        const spent = Object.values(picks).reduce((total, value) => total + value, 0);
        remaining.text(chosenFeat ? 'Dote seleccionada: no se reparten puntos de atributo.' : `Quedan ${Math.max(0, plan.pointsToSpend - spent)} de ${plan.pointsToSpend} punto(s)`);
        remaining.toggleClass('over', !chosenFeat && spent > plan.pointsToSpend);
    }

    actions.append(recommend, confirm);
    root.append(actions);
    refresh();

    // Un popup y no una capa propia: esto se abre desde dentro de la ficha del personaje,
    // que es un `<dialog>` nativo, y un `<dialog>` pinta por encima de cualquier z-index.
    // La tarjeta quedaba detras de la ficha y no se podia pulsar — lo cazó el recorrido.
    const popup = new Popup(root, POPUP_TYPE.TEXT, null, { okButton: 'Ahora no', wide: !spellSection.empty, allowVerticalScrolling: true });

    confirm.on('click', () => {
        if (!chosenFeat && !validateAbilityPicks(picks, plan, member).ok) return;
        if (subOptions.length > 0 && !chosenSubclass) return;
        if (offered.length > 0 && !chosenPerk) return;
        // J19.2: los conjuros, comprobados antes de tocar la ficha.
        const spellPick = spellSection.empty ? null : spellSection.pick();
        if (spellPick && !spellPick.ok) {
            toastr.warning(spellPick.errors.join(' '), 'Conjuros');
            return;
        }
        writeLevelUp({
            member, plan, picks: chosenFeat ? {} : picks, perkId: chosenPerk,
            perkLabel: offered.find(o => o.id === chosenPerk)?.label ?? chosenPerk,
            spellPick, classRow,
            subclassId: chosenSubclass, fightingStyleId: chosenStyle,
            featId: chosenFeat, multiclassId: chosenMulticlass, skillNodeId: chosenSkillNode,
        });
        void popup.complete(POPUP_RESULT.AFFIRMATIVE);
        renderLocationMapsPreview();
        if (isShellOpen()) refreshGameShell();
    });

    await popup.show();
}
