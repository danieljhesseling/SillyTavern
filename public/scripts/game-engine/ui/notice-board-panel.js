/**
 * Panel Visual del Tablón de Anuncios del Gremio (Oleada G2 · `notice-board-panel.js`).
 *
 * Muestra la chapa de rango (`F → S`), barra de progreso, Examen Sellado de Ascenso (si está
 * disponible), encargo activo con progreso en vivo y pergaminos filtrables por categoría.
 * Solo usa iconos Font Awesome Free.
 */

import { adventurerRankSpec, rankProgressionView } from '../campaign/guild-progression.js';
import { NOTICE_CATEGORIES } from '../campaign/notice-board.js';

/**
 * Muestra una ceremonia visual centrada al recibir una nueva chapa de rango.
 * Seguro en Node (sin DOM).
 */
function showRankCeremonyOverlay({ rank, material, title, color, icon, quote, goldReward }) {
    if (typeof document === 'undefined' || !document.body) return;
    document.querySelectorAll('.nb-ceremony-overlay').forEach(el => el.remove());

    const overlay = document.createElement('div');
    overlay.className = 'nb-ceremony-overlay';
    overlay.setAttribute('role', 'status');

    const card = document.createElement('div');
    card.className = 'nb-ceremony-card';
    card.style.setProperty('--nb-rank-color', String(color || '#fbbf24'));

    const seal = document.createElement('div');
    seal.className = 'nb-ceremony-seal';
    const ic = document.createElement('i');
    ic.className = `fa-solid ${String(icon || 'fa-crown')}`;
    seal.appendChild(ic);

    const h = document.createElement('div');
    h.className = 'nb-ceremony-title';
    h.textContent = `¡Rango ${rank} · ${material}!`;

    const sub = document.createElement('div');
    sub.className = 'nb-ceremony-sub';
    sub.textContent = String(title || '');

    const q = document.createElement('div');
    q.className = 'nb-ceremony-quote';
    q.textContent = String(quote || '');

    const reward = document.createElement('div');
    reward.className = 'nb-ceremony-reward';
    reward.textContent = `+${Math.max(0, Number(goldReward) || 0)} de oro`;

    card.append(seal, h, sub, q, reward);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', close);
    setTimeout(close, 4500);
}

/**
 * Abre el panel del Tablón de Anuncios.
 *
 * @param {Object} input
 * @param {() => any} input.getProgression
 * @param {() => any[]} input.getNotices
 * @param {(notice: any) => {ready: boolean, current: number, target: number, statusLine: string}} input.evaluateNotice
 * @param {(notice: any) => any} input.onAccept
 * @param {() => any} input.onAbandon
 * @param {() => any} input.onComplete
 * @param {() => any} input.onStartExam
 * @param {() => any} input.onCompleteExam
 * @param {() => number} input.getPurse
 * @param {any} input.Popup
 * @param {any} input.POPUP_TYPE
 */
export async function openNoticeBoardPanel({
    getProgression,
    getNotices,
    evaluateNotice,
    onAccept,
    onAbandon,
    onComplete,
    onStartExam,
    onCompleteExam,
    getPurse,
    Popup,
    POPUP_TYPE,
}) {
    const root = $('<div class="nb-root gs-panel"></div>');
    /** @type {any} */
    let popup = null;
    let activeFilter = 'all';
    let feedback = '';

    const draw = () => {
        root.empty();
        const prog = getProgression();
        const view = rankProgressionView(prog);
        const notices = getNotices();
        const purse = Math.max(0, Math.floor(Number(getPurse()) || 0));

        // Cabecera con chapa metálica de rango y bolsa
        const head = $('<div class="nb-head"></div>');
        const badge = $('<div class="nb-rank-badge"></div>')
            .css('--nb-rank-color', view.spec.color)
            .append(`<i class="fa-solid ${view.spec.icon}"></i>`)
            .append($('<span></span>').text(`Rango ${view.rank} · ${view.spec.material}`));
        const headInfo = $('<div class="nb-head-info"></div>')
            .append($('<h3 class="nb-title"></h3>').append('<i class="fa-solid fa-thumbtack"></i> Tablón de Anuncios'))
            .append($('<div class="nb-sub"></div>').text(view.summaryLine));
        const purseEl = $('<div class="nb-purse"></div>')
            .append('<i class="fa-solid fa-coins"></i> ')
            .append($('<span></span>').text(`${purse} oro`));
        head.append(badge, headInfo, purseEl);
        root.append(head);

        // Barra de progreso al siguiente rango
        const progWrap = $('<div class="nb-progress-wrap"></div>');
        progWrap.append(
            $('<div class="nb-progress-bar"></div>')
                .append($('<div class="nb-progress-fill"></div>').css({ width: `${view.pct}%`, background: view.spec.color })),
        );
        if (view.privileges.length > 0) {
            progWrap.append($('<div class="nb-privs"></div>').text(`Privilegios actuales: ${view.privileges.join(' · ')}`));
        }
        root.append(progWrap);

        if (feedback) {
            root.append($('<div class="nb-feedback"></div>').text(feedback));
        }

        // Examen Sellado de Cambio de Rango
        if (view.examReady && view.pendingExam) {
            const ex = view.pendingExam;
            const inProgress = view.activeExam === ex.id;
            const cleared = inProgress && Boolean(view.activeExamCleared);
            const banner = $('<div class="nb-exam-banner"></div>');
            const descText = cleared
                ? `¡Prueba superada! Reclamad vuestra nueva chapa de Rango ${ex.toRank} (+${ex.goldReward} oro).`
                : inProgress
                    ? `Prueba en curso: venced el combate del examen para reclamar la chapa (+${ex.goldReward} oro).`
                    : `${ex.summary} Recompensa: +${ex.goldReward} oro.`;
            banner.append(
                $('<div class="nb-exam-text"></div>')
                    .append($('<div class="nb-exam-kicker"></div>').append('<i class="fa-solid fa-crown"></i> Examen sellado de ascenso'))
                    .append($('<div class="nb-exam-title"></div>').text(`${ex.title} (→ Rango ${ex.toRank})`))
                    .append($('<div class="nb-exam-desc"></div>').text(descText)),
            );
            const exBtn = $('<button type="button" class="menu_button nb-btn nb-btn-gold"></button>')
                .text(cleared ? 'Celebrar ascenso y recibir chapa' : inProgress ? 'Reintentar prueba de ascenso' : 'Iniciar prueba de ascenso (Combate)')
                .on('click', () => {
                    if (cleared) {
                        const res = onCompleteExam();
                        if (res?.ok && res.spec) {
                            showRankCeremonyOverlay({
                                rank: res.promotedTo,
                                material: res.spec.material,
                                title: res.spec.title,
                                color: res.spec.color,
                                icon: res.spec.icon,
                                quote: ex.badgeQuote,
                                goldReward: res.goldReward,
                            });
                        }
                        feedback = String(res?.ceremonyLine || res?.line || '');
                        draw();
                        return;
                    }
                    const res = onStartExam();
                    if (res?.closeBoard) {
                        popup?.completeAffirmative?.();
                        return;
                    }
                    feedback = String(res?.line || '');
                    draw();
                });
            banner.append(exBtn);
            root.append(banner);
        }

        // Encargo activo
        if (prog?.activeNotice) {
            const act = prog.activeNotice;
            const status = evaluateNotice(act);
            const sealSpec = adventurerRankSpec(act.rank);
            const card = $('<div class="nb-active-card"></div>');
            const top = $('<div class="nb-card-top"></div>')
                .append($('<span class="nb-seal"></span>').css('--nb-rank-color', sealSpec.color).text(`Rango ${act.rank}`))
                .append($('<span class="nb-active-tag"></span>').text('Encargo activo'));
            card.append(top);
            card.append($('<div class="nb-card-title"></div>').text(act.title));
            card.append($('<div class="nb-card-summary"></div>').text(act.summary));
            card.append($('<div class="nb-card-status"></div>').toggleClass('is-ready', status.ready).text(status.statusLine));
            const row = $('<div class="nb-card-actions"></div>');
            row.append(
                $('<button type="button" class="menu_button nb-btn nb-btn-gold"></button>')
                    .prop('disabled', !status.ready)
                    .append('<i class="fa-solid fa-check"></i> ')
                    .append($('<span></span>').text(`Entregar y cobrar (+${act.goldReward} oro)`))
                    .on('click', () => {
                        const res = onComplete();
                        feedback = String(res?.line || '');
                        draw();
                    }),
            );
            row.append(
                $('<button type="button" class="menu_button nb-btn"></button>')
                    .append('<i class="fa-solid fa-xmark"></i> ')
                    .append($('<span></span>').text('Abandonar'))
                    .on('click', () => {
                        const res = onAbandon();
                        feedback = String(res?.line || '');
                        draw();
                    }),
            );
            card.append(row);
            root.append(card);
        }

        // Filtros por categoría
        const filters = $('<div class="nb-filters"></div>');
        const allChip = $('<button type="button" class="nb-filter-btn"></button>')
            .toggleClass('is-active', activeFilter === 'all')
            .text('Todos')
            .on('click', () => { activeFilter = 'all'; draw(); });
        filters.append(allChip);
        for (const cat of Object.values(NOTICE_CATEGORIES)) {
            filters.append(
                $('<button type="button" class="nb-filter-btn"></button>')
                    .toggleClass('is-active', activeFilter === cat.id)
                    .append(`<i class="fa-solid ${cat.icon}"></i> `)
                    .append($('<span></span>').text(cat.label))
                    .on('click', () => { activeFilter = cat.id; draw(); }),
            );
        }
        root.append(filters);

        // Pergaminos filtrados
        const shown = notices.filter(n => activeFilter === 'all' || n.category === activeFilter);
        const grid = $('<div class="nb-grid"></div>');
        if (shown.length === 0) {
            grid.append($('<div class="nb-empty"></div>').text('No hay anuncios de esta categoría ahora mismo.'));
        }
        for (const n of shown) {
            const sealSpec = adventurerRankSpec(n.rank);
            const cat = NOTICE_CATEGORIES[/** @type {keyof typeof NOTICE_CATEGORIES} */ (n.category)] ?? NOTICE_CATEGORIES.hunt;
            const isCurrent = prog?.activeNotice?.id === n.id;
            const hasOther = Boolean(prog?.activeNotice && !isCurrent);

            const card = $('<div class="nb-card"></div>').toggleClass('is-risky', Boolean(n.risky));
            const top = $('<div class="nb-card-top"></div>')
                .append($('<span class="nb-seal"></span>').css('--nb-rank-color', sealSpec.color).text(`Rango ${n.rank}`))
                .append($('<span class="nb-cat"></span>').append(`<i class="fa-solid ${cat.icon}"></i> ${cat.label}`));
            if (n.risky) top.append($('<span class="nb-risky"></span>').text('Arriesgado +35 %'));
            card.append(top);
            card.append($('<div class="nb-card-title"></div>').text(n.title));
            card.append($('<div class="nb-card-patron"></div>').text(`Encargo de: ${n.patron} · Plazo: ${n.daysLeft} días`));
            card.append($('<div class="nb-card-summary"></div>').text(n.summary));
            if (n.tutorialHint) card.append($('<div class="nb-hint"></div>').text(n.tutorialHint));

            const foot = $('<div class="nb-card-foot"></div>')
                .append(
                    $('<span class="nb-reward"></span>')
                        .append('<i class="fa-solid fa-coins"></i> ')
                        .append($('<span></span>').text(`+${n.goldReward} oro · +${n.basePoints} pts`)),
                )
                .append(
                    $('<button type="button" class="menu_button nb-btn"></button>')
                        .prop('disabled', isCurrent || hasOther)
                        .text(isCurrent ? 'En curso' : hasOther ? 'Ocupado' : 'Aceptar')
                        .on('click', () => {
                            const res = onAccept(n);
                            feedback = String(res?.line || '');
                            draw();
                        }),
                );
            card.append(foot);
            grid.append(card);
        }
        root.append(grid);
    };

    draw();
    popup = new Popup(root[0], POPUP_TYPE.TEXT, '', {
        okButton: 'Cerrar',
        wide: true,
        large: true,
        allowVerticalScrolling: true,
    });
    await popup.show();
}
