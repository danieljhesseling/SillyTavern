/**
 * SK6.3 de wiki/ROADMAP_SKYRIM_2D.md — Panel AAA táctil «Órdenes, Hogar y Maestrías».
 *
 * Reúne en una sola ventana oscura/dorada responsiva (PC y Android) las 3 pestañas:
 *   1. Órdenes (`SK3`): membresía, rangos, cadena de 5 misiones, radiantes y reliquias.
 *   2. Hogar y Alquimia (`SK5.2–SK5.3`): compra/mejora, 5 salas, trofeos, alquimia experimental y desencantamiento.
 *   3. Maestrías (`SK5.1`): las 6 disciplinas con barra de progreso XP y micro-bono (+0..+3).
 */

import { GUILD_ORDERS, rankForPoints, orderBonuses } from '../campaign/guild-orders.js';
import {
    HOMESTEAD_TIERS, HOMESTEAD_ROOMS, ALCHEMY_INGREDIENTS, homesteadPassiveBonuses,
} from '../campaign/homestead.js';
import { MASTERY_DISCIPLINES, masterySummary } from '../rules/skill-mastery.js';
import { playUiSfx } from './audio-director.js';

/** @param {any} text */
function esc(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Abre la ventana de 3 pestañas de Órdenes, Hogar y Maestrías.
 *
 * @param {Object} opts
 * @param {'ordenes'|'hogar'|'maestrias'} [opts.initialTab]
 * @param {() => any} opts.getOrders
 * @param {(orderId: string) => any} opts.onJoinOrder
 * @param {(orderId: string) => any} opts.onAdvanceOrder
 * @param {() => any} opts.getHomestead
 * @param {(tierId: string) => any} opts.onBuyHomestead
 * @param {(roomId: string) => any} opts.onBuildRoom
 * @param {(ingA: string, ingB: string) => any} opts.onAlchemy
 * @param {(item: any) => any} opts.onDisenchant
 * @param {() => any} opts.getMastery
 * @param {() => any[]} opts.getParty
 * @param {() => number} opts.getPurse
 * @param {any} opts.Popup
 * @param {any} opts.POPUP_TYPE
 */
export async function openSkyrimHubPanel(opts) {
    const {
        initialTab = 'ordenes',
        getOrders,
        onJoinOrder,
        onAdvanceOrder,
        getHomestead,
        onBuyHomestead,
        onBuildRoom,
        onAlchemy,
        onDisenchant,
        getMastery,
        getParty,
        getPurse,
        Popup,
        POPUP_TYPE,
    } = opts;

    /** @type {'ordenes'|'hogar'|'maestrias'} */
    let activeTab = initialTab;
    let feedback = '';
    const root = document.createElement('div');
    root.className = 'sk-root';

    const renderOrdersTab = () => {
        const orders = getOrders() || {};
        const overview = orderBonuses(orders);
        const cards = Object.values(GUILD_ORDERS).map(def => {
            const st = orders[def.id] || { joined: false, points: 0, step: 0, radiantDone: 0, relicClaimed: false };
            const rank = rankForPoints(st.points);
            const pct = Math.min(100, Math.round((st.step / def.chain.length) * 100));
            return `
                <div class="sk-card">
                    <div class="sk-card-head">
                        <div>
                            <div class="sk-card-title">${esc(def.name)}</div>
                            <div class="sk-card-sub">${esc(def.recruiter)} · ${esc(def.seat)}</div>
                        </div>
                        <span class="sk-badge">${st.joined ? esc(rank.label) : 'No alistado'}</span>
                    </div>
                    <p class="sk-desc">${esc(def.perk)}</p>
                    <div class="sk-meta">Cadena: <strong>${st.step}/${def.chain.length}</strong> · Prestigio: <strong>${st.points}</strong>${st.relicClaimed ? ` · 🏆 ${esc(def.relic.name)}` : ''}</div>
                    <div class="sk-bar"><div class="sk-bar-fill" style="width:${pct}%"></div></div>
                    <div class="sk-actions">
                        ${!st.joined
        ? `<button type="button" class="menu_button sk-btn" data-act="join-order" data-id="${esc(def.id)}"><i class="fa-solid fa-scroll"></i> Alistarse</button>`
        : `<button type="button" class="menu_button sk-btn" data-act="adv-order" data-id="${esc(def.id)}"><i class="fa-solid fa-khanda"></i> ${st.step < def.chain.length ? 'Completar misión' : 'Encargo radiante'}</button>`}
                    </div>
                </div>
            `;
        }).join('');
        return `
            <div class="sk-summary">Salario semanal: <strong>${overview.totalStipend} oro</strong> · Órdenes activas: <strong>${overview.activeOrders.length}/4</strong> · Reliquias: <strong>${overview.relics.length}/4</strong></div>
            <div class="sk-grid">${cards}</div>
        `;
    };

    const renderHomesteadTab = () => {
        const home = getHomestead() || {};
        const purse = Number(getPurse?.()) || 0;
        const bonuses = homesteadPassiveBonuses(home, 0);
        const tierCards = Object.values(HOMESTEAD_TIERS).map(t => {
            const isCurrent = home.tier === t.id;
            return `<button type="button" class="menu_button sk-btn ${isCurrent ? 'sk-btn-active' : ''}" data-act="buy-tier" data-id="${esc(t.id)}" ${isCurrent ? 'disabled' : ''}>
                <i class="fa-solid fa-home"></i> ${esc(t.label)} (${t.cost} oro)
            </button>`;
        }).join('');
        const roomCards = Object.values(HOMESTEAD_ROOMS).map(r => {
            const built = Array.isArray(home.rooms) && home.rooms.includes(r.id);
            return `<div class="sk-card sk-card-compact">
                <div class="sk-card-head">
                    <div class="sk-card-title">${esc(r.label)}</div>
                    <span class="sk-badge">${built ? 'Construida' : `${r.cost} oro`}</span>
                </div>
                <p class="sk-desc">${esc(r.desc)}</p>
                ${!built ? `<button type="button" class="menu_button sk-btn" data-act="build-room" data-id="${esc(r.id)}"><i class="fa-solid fa-hammer"></i> Construir</button>` : ''}
            </div>`;
        }).join('');
        const ingOpts = Object.values(ALCHEMY_INGREDIENTS).map(i => `<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('');
        const magicItems = (getParty?.() || []).flatMap((/** @type {any} */ m) =>
            (Array.isArray(m?.items) ? m.items : [])
                .filter((/** @type {any} */ it) => it?.name && (it?.magic || /m[aá]gic|raro|legendari|reliquia|[eé]pic/i.test(String(it?.rarity ?? it?.tier ?? ''))))
                .map((/** @type {any} */ it) => ({ ...it, owner: m.name })),
        );
        const disenchantHtml = magicItems.length > 0
            ? magicItems.slice(0, 6).map((it, idx) => `<button type="button" class="menu_button sk-btn" data-act="disenchant" data-idx="${idx}"><i class="fa-solid fa-wand-sparkles"></i> Desencantar ${esc(it.name)}</button>`).join('')
            : '<p class="sk-desc">No hay objetos mágicos en el inventario para desencantar.</p>';
        return `
            <div class="sk-summary">Oro disponible: <strong>${purse}</strong> · Hogar: <strong>${esc(home.name || 'Sin propiedad')}</strong> · Descanso +<strong>${bonuses.restHpBonus}</strong> PG · Runas aprendidas: <strong>${bonuses.learnedEnchantmentsCount}</strong></div>
            <div class="sk-section-title">Propiedad</div>
            <div class="sk-row-btns">${tierCards}</div>
            <div class="sk-section-title">Salas Hearthfire</div>
            <div class="sk-grid">${roomCards}</div>
            <div class="sk-section-title"><i class="fa-solid fa-flask"></i> Alquimia Experimental</div>
            <div class="sk-alchemy-row">
                <select class="text_pole sk-ing-a">${ingOpts}</select>
                <select class="text_pole sk-ing-b">${ingOpts}</select>
                <button type="button" class="menu_button sk-btn" data-act="alchemy">Experimentar</button>
            </div>
            <div class="sk-section-title"><i class="fa-solid fa-trophy"></i> Trofeos (${(home.trophies || []).length}/6) y Desencantamiento</div>
            <div class="sk-row-btns">${disenchantHtml}</div>
        `;
    };

    const renderMasteryTab = () => {
        const list = masterySummary(getMastery() || {});
        const cards = list.map(entry => {
            const def = MASTERY_DISCIPLINES[/** @type {keyof typeof MASTERY_DISCIPLINES} */ (entry.id)];
            const pct = entry.nextXp > 0 ? Math.min(100, Math.round((entry.xp / entry.nextXp) * 100)) : 100;
            return `
                <div class="sk-card">
                    <div class="sk-card-head">
                        <div class="sk-card-title"><i class="fa-solid ${esc(def?.icon || 'fa-star')}"></i> ${esc(entry.label)}</div>
                        <span class="sk-badge">Nv ${entry.level} · +${entry.bonus}</span>
                    </div>
                    <p class="sk-desc">${esc(def?.desc || '')}</p>
                    <div class="sk-meta">XP: <strong>${entry.xp}${entry.nextXp > 0 ? ` / ${entry.nextXp}` : ' (MÁX)'}</strong></div>
                    <div class="sk-bar"><div class="sk-bar-fill" style="width:${pct}%"></div></div>
                </div>
            `;
        }).join('');
        return `<div class="sk-grid">${cards}</div>`;
    };

    const render = () => {
        const bodyHtml = activeTab === 'ordenes'
            ? renderOrdersTab()
            : activeTab === 'hogar'
                ? renderHomesteadTab()
                : renderMasteryTab();
        root.innerHTML = `
            <div class="sk-header">
                <h3><i class="fa-solid fa-landmark"></i> Órdenes, Hogar y Maestrías</h3>
                <div class="sk-tabs" role="tablist">
                    <button type="button" class="sk-tab ${activeTab === 'ordenes' ? 'is-active' : ''}" data-tab="ordenes"><i class="fa-solid fa-khanda"></i> Órdenes</button>
                    <button type="button" class="sk-tab ${activeTab === 'hogar' ? 'is-active' : ''}" data-tab="hogar"><i class="fa-solid fa-home"></i> Hogar y Alquimia</button>
                    <button type="button" class="sk-tab ${activeTab === 'maestrias' ? 'is-active' : ''}" data-tab="maestrias"><i class="fa-solid fa-trophy"></i> Maestrías</button>
                </div>
            </div>
            ${feedback ? `<div class="sk-feedback">${esc(feedback)}</div>` : ''}
            <div class="sk-body">${bodyHtml}</div>
        `;

        root.querySelectorAll('[data-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                activeTab = /** @type {any} */ (btn.getAttribute('data-tab') || 'ordenes');
                feedback = '';
                playUiSfx('pergamino');
                render();
            });
        });

        root.querySelectorAll('[data-act]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-act');
                const id = btn.getAttribute('data-id') || '';
                if (act === 'join-order') {
                    const res = onJoinOrder(id);
                    feedback = res?.line || '';
                    playUiSfx(res?.ok ? 'exito' : 'error');
                } else if (act === 'adv-order') {
                    const res = onAdvanceOrder(id);
                    feedback = res?.line || '';
                    playUiSfx(res?.ok ? 'monedas' : 'error');
                } else if (act === 'buy-tier') {
                    const res = onBuyHomestead(id);
                    feedback = res?.line || '';
                    playUiSfx(res?.ok ? 'monedas' : 'error');
                } else if (act === 'build-room') {
                    const res = onBuildRoom(id);
                    feedback = res?.line || '';
                    playUiSfx(res?.ok ? 'acero' : 'error');
                } else if (act === 'alchemy') {
                    const selA = /** @type {HTMLSelectElement|null} */ (root.querySelector('.sk-ing-a'));
                    const selB = /** @type {HTMLSelectElement|null} */ (root.querySelector('.sk-ing-b'));
                    const res = onAlchemy(selA?.value || 'hierbas', selB?.value || 'bayas');
                    feedback = res?.line || '';
                    playUiSfx(res?.ok ? 'frasco' : 'error');
                } else if (act === 'disenchant') {
                    const idx = Number(btn.getAttribute('data-idx') || 0);
                    const magicItems = (getParty?.() || []).flatMap((/** @type {any} */ m) =>
                        (Array.isArray(m?.items) ? m.items : []).filter((/** @type {any} */ it) => it?.name && (it?.magic || /m[aá]gic|raro|legendari|reliquia|[eé]pic/i.test(String(it?.rarity ?? it?.tier ?? '')))),
                    );
                    const item = magicItems[idx];
                    if (item) {
                        const res = onDisenchant(item);
                        feedback = res?.line || '';
                        playUiSfx(res?.ok ? 'frasco' : 'error');
                    }
                }
                render();
            });
        });
    };

    render();
    await new Popup(root, POPUP_TYPE.TEXT, '', { okButton: 'Cerrar', wide: true }).show();
}
