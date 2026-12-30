/**
 * Las ventanas del gremio (J4 de ROADMAP_SIN_CONEXION): el tablón de campañas y los
 * mercenarios. Y tus personajes (J1.6 y J18.1): con quién entras, y en el tablón, quién va.
 *
 * Con la misma forma que «¿Quién entra?»: la cabecera arriba y tarjetas que se pulsan, sin
 * botones al pie. Cada tarjeta es su botón y dice al pie lo que pasa al pulsarla.
 *
 * Dibuja y recoge. Qué campañas hay, cómo van y cuánto cobra cada uno lo decide
 * `campaign/hub.js`; quién de los tuyos va y quién se queda, `campaign/hub-heroes.js`.
 */

import { firstArt, loadPixelManifest } from './pixel-art.js';
import { resolveGender } from '../campaign/grammar.js';
import { HUB_NEXT_HERO_GOLD, HUB_KEPT_NOTE, HUB_SEED_TRAIT } from '../campaign/hub.js';
import { systemOn } from '../campaign/parked.js';
import { recruitLine } from '../campaign/weekly-mercenaries.js';

/** @param {string} value @returns {JQuery} */
const div = (value) => $('<div></div>').addClass(value);

/**
 * La cara de una tarjeta: un dibujo en pixel si lo hay (un retrato o el icono de su clase)
 * y, si no o si no carga, el icono de Font Awesome.
 *
 * @param {string} art   La URL del dibujo, o vacío.
 * @param {string} icon  El icono de Font Awesome.
 * @param {boolean} [bust] Si el dibujo es un retrato (128×160) y no un icono (64×64).
 * @returns {JQuery}
 */
function face(art, icon, bust = false) {
    const box = div('vt-face');
    const fallback = () => box.removeClass('hb-face-bust hb-face-icon').empty().append(`<i class="fa-solid ${icon}"></i>`);
    if (!art) return fallback();
    return box.addClass(bust ? 'hb-face-bust' : 'hb-face-icon')
        .append($('<img alt="" class="pixel-art hb-pixel" />').attr('src', art).on('error', fallback));
}

/**
 * Una tarjeta que se pulsa. Lo que dice entero va en su etiqueta, para quien no la ve.
 *
 * @param {Object} input
 * @param {string} input.icon
 * @param {string} input.label
 * @param {() => void} input.onClick
 * @param {boolean} [input.disabled]
 * @param {string} [input.art] Un retrato en pixel en vez del icono.
 * @returns {JQuery}
 */
function card({ icon, label, onClick, disabled = false, art = '' }) {
    return $('<button type="button" class="vt-card hb-card"></button>')
        .attr('aria-label', label)
        .prop('disabled', disabled)
        .toggleClass('is-off', disabled)
        .append(face(art, icon, true))
        .on('click', () => { if (!disabled) onClick(); });
}

/**
 * J1.6 y J18.1: la tarjeta de uno de tus personajes. Su cara si la tiene; si no, el retrato de
 * relleno de su clase en pixel, o el icono de su clase. Debajo, quién es y lo que lleva.
 *
 * @param {import('../campaign/hub-heroes.js').HeroCard} hero
 * @param {Object} input
 * @param {string} input.go    Lo que pasa al pulsarla.
 * @param {string} input.goIcon
 * @param {(() => void)|null} input.onClick Null: no se pulsa (el que ya va, en el tablón).
 * @returns {JQuery}
 */
function heroTile(hero, { go, goIcon, onClick }) {
    const tile = $('<button type="button" class="vt-card hb-card hb-hero"></button>')
        .attr('data-hero', hero.id)
        .attr('aria-label', `${go}. ${hero.name}, ${hero.what}. ${hero.carry}`)
        .toggleClass('is-active', hero.active)
        .on('click', () => { if (onClick) onClick(); });
    if (!onClick) tile.attr('aria-disabled', 'true');
    if (hero.face) tile.append(div('vt-face').append($('<img alt="">').attr('src', hero.face)));
    else {
        const bust = firstArt('hero', { className: hero.className, gender: hero.gender, name: hero.name, race: hero.race });
        tile.append(bust ? face(bust, hero.icon, true) : face(firstArt('class', { name: hero.className }), hero.icon));
    }
    tile.append(div('vt-name').text(hero.name));
    tile.append(div('vt-what').text(hero.what));
    tile.append(div(`hb-state ${hero.active ? 'hb-en-curso' : 'hb-nueva'}`).text(hero.active ? 'Va con el grupo' : 'En el gremio'));
    tile.append(div('vt-about hb-carry').text(hero.carry));
    tile.append(div('vt-go').append(`<i class="fa-solid ${goIcon}"></i>`).append($('<span></span>').text(go)));
    return tile;
}

/**
 * J1.6: la tarjeta de hacer uno más.
 *
 * @param {() => void} onClick
 * @returns {JQuery}
 */
function newHeroTile(onClick) {
    // D-J11: el primero llega con cien de oro; los siguientes, con lo justo para la posada.
    const purse = `Empieza con ${HUB_NEXT_HERO_GOLD} de oro.`;
    return $('<button type="button" class="vt-card vt-new hb-card hb-hero"></button>')
        .attr('data-hero-new', 'true')
        .attr('aria-label', `Nuevo personaje. Lo haces tú. ${purse} El de ahora se queda en el gremio con lo suyo.`)
        .append(div('vt-face').append('<i class="fa-solid fa-user-plus"></i>'))
        .append(div('vt-name').text('Nuevo personaje'))
        .append(div('vt-about').text(`Lo haces tú. ${purse} El de ahora se queda en el gremio, con lo suyo.`))
        .append(div('vt-go').append('<i class="fa-solid fa-pen"></i>').append($('<span></span>').text('Crearlo')))
        .on('click', onClick);
}

/**
 * J18.1: con quién se entra al gremio. Tus personajes en tarjetas, y «Nuevo personaje».
 *
 * @param {Object} input
 * @param {any} input.Popup
 * @param {any} input.POPUP_TYPE
 * @param {import('../campaign/hub-heroes.js').HeroCard[]} input.heroes
 * @param {string} [input.title] J3.1: desde la sala del gremio («Tus personajes»), no al entrar.
 * @param {string} [input.sub]
 * @returns {Promise<{hero: string}|{create: true}|null>} Null: se sigue con el que iba.
 */
export async function openHeroChooser({ Popup, POPUP_TYPE, heroes, title = '¿Con quién entras?', sub = 'Tus personajes del gremio. El que no entra se queda aquí, con su nivel y su equipo.' }) {
    await loadPixelManifest();
    const body = div('vt-root hb-root');
    body.append(div('vt-head')
        .append($('<h3 class="vt-title"></h3>').text(title))
        .append($('<p class="vt-sub"></p>').text(sub)));

    /** @type {any} */
    let popup = null;
    /** @type {{hero: string}|{create: true}|null} */
    let chosen = null;
    const grid = div('vt-grid hb-grid hb-heroes');
    for (const hero of heroes) {
        grid.append(heroTile(hero, {
            go: hero.active ? `Seguir con ${hero.name}` : `Entrar con ${hero.name}`,
            goIcon: 'fa-play',
            onClick: () => {
                chosen = hero.active ? null : { hero: hero.id };
                void popup?.completeCancelled();
            },
        }));
    }
    grid.append(newHeroTile(() => {
        chosen = { create: true };
        void popup?.completeCancelled();
    }));
    body.append(grid);
    // J3.1: desde la sala se abre para mirar; sin su «Cerrar» solo se salía con Esc (y en el
    // móvil, sin teclado, pulsando al que ya iba). Cerrar es seguir con el de ahora.
    body.append(div('hb-foot').append($('<button type="button" class="menu_button hb-close"></button>')
        .text('Cerrar')
        .on('click', () => { void popup?.completeCancelled(); })));

    popup = new Popup(body[0], POPUP_TYPE.TEXT, '', { okButton: false, cancelButton: false, wide: true, allowVerticalScrolling: true });
    await popup.show();
    return chosen;
}

/** @typedef {ReturnType<typeof import('../campaign/hub.js').hubCampaignCards>[number]} CampaignCard */

/** @typedef {import('../campaign/campaign-check.js').CampaignCheck} CampaignCheck */
/** @typedef {{ok: true, card: CampaignCard, name: string, replaced: boolean, notes: string[], check?: CampaignCheck|null}} ImportDone */
/** @typedef {{ok: false, headline: string, problems: Array<{path: string, message: string}>, more: number, notes?: string[], check?: CampaignCheck|null}} ImportRefused */
/** @typedef {ImportDone|ImportRefused} ImportResult */

/** J5.4: lo más grande que se lee. Strahd, entero, pesa 120 KB. */
const MAX_CAMPAIGN_FILE = 20 * 1024 * 1024;

/**
 * La tarjeta de una campaña del tablón.
 *
 * D-J35: una añadida por ti lleva debajo «Quitar del tablón». Va fuera de la tarjeta (que es un
 * botón, y un botón no puede llevar otro dentro): las dos juntas, en su caja.
 *
 * @param {CampaignCard} one
 * @param {() => void} onClick
 * @param {(() => void)|null} [onRemove] Quitarla del tablón. Sin él, no se ofrece.
 * @param {any} [who] D-J17: quién va, para que la sinopsis le hable como toca («Eres una
 *   mercenaria…»). Sin él, la primera forma.
 * @param {(() => void)|null} [onChronicle] J11.5: leer su crónica (lo que decidisteis y lo que
 *   salió de ello). Sin él, no se ofrece.
 * @returns {JQuery}
 */
function campaignTile(one, onClick, onRemove = null, who = {}, onChronicle = null) {
    const state = { nueva: 'Sin empezar', 'en-curso': 'En curso', terminada: 'Terminada' }[one.state];
    // J3.7: una que el rango del gremio aún no abre se ve, con lo que falta, pero no se empieza.
    const lock = String(/** @type {any} */ (one).lock ?? '').trim();
    const locked = Boolean(/** @type {any} */ (one).locked);
    const tile = card({ icon: one.icon, label: [`${one.action} ${one.name}. ${locked ? 'Cerrada' : state}.`, one.levels ? `${one.levels}.` : ''].filter(Boolean).join(' '), onClick, disabled: locked })
        .attr('data-campaign', one.id)
        .toggleClass('is-locked', locked);
    tile.append(div('vt-name').text(one.name));
    // Lo lejos que queda va con el género: «Horror gótico · A nueve días de camino».
    tile.append(div('vt-what').text([one.genre, one.distance].filter(Boolean).join(' · ')));
    // D-J22: el nivel recomendado, aparte y a la vista: las hay que empiezan en el 10. En
    // naranja si tu grupo no llega.
    if (one.levels) {
        tile.append(div('hb-levels').toggleClass('is-hard', Boolean(one.hard))
            .append(`<i class="fa-solid ${one.hard ? 'fa-triangle-exclamation' : 'fa-signal'}"></i>`).append($('<span></span>').text(one.levels)));
    }
    // E8.1: el tramo de nivel de la campaña; el tuyo, resaltado.
    const tierLabel = String(/** @type {any} */ (one).tierLabel ?? '').trim();
    if (tierLabel) {
        tile.append(div('hb-tier').toggleClass('is-yours', Boolean(/** @type {any} */ (one).yourTier))
            .attr('data-tier', String(/** @type {any} */ (one).tier ?? ''))
            .append('<i class="fa-solid fa-layer-group"></i>').append($('<span></span>').text(tierLabel)));
    }
    // El aviso, justo debajo del nivel: es de lo que habla, y así no se pierde tras la sinopsis.
    if (one.warn) tile.append(div('hb-warn').text(one.warn));
    if (locked) tile.append(div('hb-lock').append('<i class="fa-solid fa-lock"></i>').append($('<span></span>').text(lock)));
    tile.append(div(`hb-state hb-${one.state}`).text(one.ending ? `${state}: ${one.ending}` : state));
    // J9.3: por qué capítulo ibais al volver al gremio.
    if (one.chapter) tile.append(div('hb-chapter').append('<i class="fa-solid fa-bookmark"></i>').append($('<span></span>').text(one.chapter)));
    // J10.7: una sin historia escrita lo dice: la escribe el juego al empezarla (`seed-pack.js`).
    if (one.generated) tile.append(div('hb-generated').append('<i class="fa-solid fa-feather-pointed"></i>').append($('<span></span>').text(HUB_SEED_TRAIT)));
    // J11.4: por qué os la ofrecen a vosotros, por cómo acabó otra (`offeredCampaigns`).
    const because = String(/** @type {any} */ (one).because ?? '').trim();
    if (because) tile.append(div('hb-because').text(because));
    if (one.note) tile.append(div('vt-pitch').text(one.note));
    if (one.synopsis) tile.append(div('vt-about').text(resolveGender(one.synopsis, who)));
    tile.append(div('vt-go').append(`<i class="fa-solid ${one.state === 'nueva' ? 'fa-play' : 'fa-forward'}"></i>`)
        .append($('<span></span>').text(`${one.action}: ${one.name}`)));
    const removable = Boolean(one.imported && onRemove);
    if (!removable && !onChronicle) return tile;
    // Debajo, fuera de la tarjeta: J11.5, leer su crónica; D-J35, quitarla del tablón.
    const actions = div('hb-tile-actions');
    if (onChronicle) {
        actions.append($('<button type="button" class="menu_button hb-chronicle"></button>')
            .attr('data-campaign-chronicle', one.id)
            .attr('aria-label', `La crónica de ${one.name}: lo que decidisteis y lo que salió de ello`)
            .append('<i class="fa-solid fa-book-open"></i>').append($('<span></span>').text('La crónica'))
            .on('click', onChronicle));
    }
    if (removable && onRemove) {
        actions.append($('<button type="button" class="menu_button hb-remove"></button>')
            .attr('data-campaign-remove', one.id)
            .attr('aria-label', `Quitar ${one.name} del tablón`)
            .append('<i class="fa-solid fa-trash-can"></i>').append($('<span></span>').text('Quitar del tablón'))
            .on('click', onRemove));
    }
    return div('hb-tile').attr('data-campaign-tile', one.id).append(tile, actions);
}

/**
 * J5.4: la tarjeta de añadir una campaña desde un archivo.
 *
 * @param {() => void} onClick
 * @returns {JQuery}
 */
function addCampaignTile(onClick) {
    return $('<button type="button" class="vt-card vt-new hb-card hb-add"></button>')
        .attr('data-campaign-add', 'true')
        .attr('aria-label', 'Añadir una campaña desde un archivo JSON: el paquete del juego o lo que te da tu Gem. También se puede pegar el texto, debajo.')
        .append(div('vt-face').append('<i class="fa-solid fa-file-import"></i>'))
        .append(div('vt-name').text('Añadir una campaña'))
        .append(div('vt-about').text('Desde un archivo JSON: el paquete del juego o el que te da tu Gem. Si lo tienes copiado, pégalo debajo. Se comprueba antes de guardarla, y sale en todos tus gremios.'))
        .append(div('vt-go').append('<i class="fa-solid fa-folder-open"></i>').append($('<span></span>').text('Elegir el archivo')))
        .on('click', onClick);
}

/**
 * J5.9: la tarjeta del taller de campañas (`campaign-workshop.js`): el guion de tu Gem
 * guionista, convertido, comprobado y probado aquí, sin consola ni chat.
 *
 * @param {() => void} onClick
 * @returns {JQuery}
 */
function workshopTile(onClick) {
    return $('<button type="button" class="vt-card vt-new hb-card hb-workshop"></button>')
        .attr('data-campaign-workshop', 'true')
        .attr('aria-label', 'Taller de campañas: sube el guion de tu Gem guionista (las rondas en Markdown o el JSON) y el juego lo convierte, lo comprueba, rellena lo que falta y prueba sus peleas.')
        .append(div('vt-face').append('<i class="fa-solid fa-scroll"></i>'))
        .append(div('vt-name').text('Taller de campañas'))
        .append(div('vt-about').text('Sube el guion de tu Gem guionista, las rondas tal cual. El juego lo convierte, te dice lo que falta, rellena los huecos, prueba sus peleas y lo pone en el tablón.'))
        .append(div('vt-go').append('<i class="fa-solid fa-hammer"></i>').append($('<span></span>').text('Abrir el taller')))
        .on('click', onClick);
}

/**
 * G4: la tarjeta para generar un mundo abierto nuevo dentro del propio modo de un jugador
 * (tablón del gremio, 100 % sin IA).
 *
 * @param {() => void} onClick
 * @returns {JQuery}
 */
function openWorldTile(onClick) {
    return $('<button type="button" class="vt-card vt-new hb-card hb-open-world"></button>')
        .attr('data-campaign-open-world', 'true')
        .attr('aria-label', 'Mundo abierto nuevo: genera un mundo sandbox completo sin IA (regiones, facciones, cazador, supervivencia y romances) y lo añade a este tablón para jugarlo con tu grupo.')
        .append(div('vt-face').append('<i class="fa-solid fa-compass"></i>'))
        .append(div('vt-name').text('Mundo abierto nuevo'))
        .append(div('vt-about').text('Genera un mundo abierto o semiabierto con regiones, facciones, cazador, mazmorras y romances. Entra en este tablón para jugarlo con tu grupo, sin IA.'))
        .append(div('vt-go').append('<i class="fa-solid fa-compass"></i>').append($('<span></span>').text('Generar mundo')))
        .on('click', onClick);
}

/** J5.6: cuántas cosas se enseñan de cada parte del informe; las demás, contadas. */
const CHECK_SHOWN = 12;

/** J5.6: el icono de cada veredicto. */
const VERDICT_ICONS = { lista: 'fa-circle-check', huecos: 'fa-triangle-exclamation', rota: 'fa-circle-xmark' };

/**
 * J5.6: la campaña, comprobada antes de jugarla (`campaign-check.js`), dicha en llano: si se
 * puede jugar entera y, por partes, lo que lo impide, lo que se quedaría a medias, lo que ha
 * puesto el juego, las cosas raras y lo que le falta para durar como las del juego. Lo que
 * importa, abierto; lo demás, plegado. Si hay algo que arreglar, se puede copiar la lista para
 * pegársela a tu Gem.
 *
 * @param {CampaignCheck} check
 * @returns {JQuery}
 */
function checkReport(check) {
    const root = div('hb-check').attr('data-verdict', check.verdict);
    root.append(div('hb-check-head')
        .append(`<i class="fa-solid ${VERDICT_ICONS[check.verdict] ?? 'fa-circle-info'}"></i>`)
        .append($('<span></span>').text(`Comprobada: ${check.headline}`)));
    for (const group of check.groups) {
        const part = $('<details class="hb-check-group"></details>').attr('data-group', group.key).prop('open', group.open);
        part.append($('<summary></summary>').text(`${group.title} (${group.items.length})`));
        part.append(div('hb-check-note').text(group.note));
        // Los fallos, como antes: la frase y, en pequeño, dónde está en el archivo.
        const list = $('<ul></ul>').addClass(group.key === 'rota' ? 'hb-import-list' : 'hb-check-list');
        for (const item of group.items.slice(0, CHECK_SHOWN)) {
            const line = $('<li></li>').text(item.text);
            if (item.where) line.append(' ').append($('<code></code>').text(item.where));
            list.append(line);
        }
        const hidden = Math.max(0, group.items.length - CHECK_SHOWN);
        if (hidden > 0) list.append($('<li></li>').text(`… y ${hidden} más.`));
        part.append(list);
        root.append(part);
    }
    if (!check.groups.some(group => group.key === 'rota' || group.key === 'huecos')) return root;
    if (check.verdict === 'rota') {
        root.append(div('hb-import-note').text('Arréglalos en el archivo, o pásale esta lista a tu Gem: te devuelve la campaña corregida entera. Luego vuelve a añadirla.'));
    }
    // Lo que hay que arreglar, listo para pegar en el chat del Gem.
    const copied = $('<textarea class="text_pole hb-check-text" rows="6" readonly></textarea>').hide();
    const copy = $('<button type="button" class="menu_button hb-check-copy"></button>')
        .append('<i class="fa-solid fa-copy"></i>').append($('<span></span>').text('Copiar la lista para tu Gem'))
        .on('click', async () => {
            const { checkText } = await import('../campaign/campaign-check.js');
            const said = checkText(check);
            copied.val(said).show();
            try {
                await navigator.clipboard.writeText(said);
                copy.find('span').text('Copiada: pégasela a tu Gem');
            } catch {
                // Sin portapapeles (un navegador que no deja), el texto queda a la vista para copiarlo a mano.
                copied.trigger('focus').trigger('select');
                copy.find('span').text('Cópiala de aquí debajo');
            }
        });
    return root.append(copy, copied);
}

/**
 * J5.4: lo que ha pasado al añadir. Bien: cuál, y lo que se puso en limpio. Mal: por qué, con
 * lo que dice el validador, fallo a fallo, para arreglarlo o pasárselo al Gem.
 *
 * @param {JQuery} box
 * @param {ImportResult} result
 * @param {string} source De dónde venía, como se dice: «roto.json» o «el texto pegado».
 * @param {string} [locked] J3.7: si el rango del gremio aún no la abre, lo que falta (`lockLine`).
 */
function showImport(box, result, source, locked = '') {
    box.empty().removeClass('is-ok is-bad').addClass(result.ok ? 'is-ok' : 'is-bad').show();
    if (result.ok) {
        const done = /** @type {ImportDone} */ (result);
        box.append(div('hb-import-title').text(done.replaced
            ? `Puesta al día en el tablón: ${done.name}.`
            : `Añadida al tablón: ${done.name}. ${locked || 'Ya se puede empezar.'}`));
        for (const note of done.notes ?? []) box.append(div('hb-import-note').text(note));
        if (done.check) box.append(checkReport(done.check));
        return;
    }
    const refused = /** @type {ImportRefused} */ (result);
    box.append(div('hb-import-title').text(`No se ha podido añadir ${source}.`));
    box.append(div('hb-import-note').text(refused.headline));
    // J5.6: con el informe, los fallos van en él, con lo que se quedaría a medias y lo que puso el juego.
    if (refused.check && refused.check.groups.length > 0) {
        box.append(checkReport(refused.check));
        return;
    }
    if (refused.problems.length === 0) return;
    const list = $('<ul class="hb-import-list"></ul>');
    for (const problem of refused.problems) {
        list.append($('<li></li>').text(problem.message).append(' ').append($('<code></code>').text(problem.path)));
    }
    if (refused.more > 0) list.append($('<li></li>').text(`… y ${refused.more} más.`));
    box.append(list);
    box.append(div('hb-import-note').text('Arréglalos en el archivo, o pásale esta lista a tu Gem: te devuelve la campaña corregida entera. Luego vuelve a añadirla.'));
}

/**
 * J5.4: añadir desde el gremio, lo de siempre: `campaigns.js` guarda el paquete y su fila.
 *
 * @param {string} content
 * @returns {Promise<ImportResult>}
 */
async function importCampaignFile(content) {
    const { importHubCampaign } = await import('../../campaigns.js');
    return /** @type {Promise<ImportResult>} */ (importHubCampaign(content));
}

/** @typedef {{ok: true, name: string}|{ok: false, headline: string}} RemoveResult */

/**
 * D-J35: quitar del tablón, lo de siempre: `campaigns.js` la saca de tu lista y borra su archivo.
 *
 * @param {string} id
 * @returns {Promise<RemoveResult>}
 */
async function removeCampaign(id) {
    const { removeHubCampaign } = await import('../../campaigns.js');
    return /** @type {Promise<RemoveResult>} */ (removeHubCampaign(id));
}

/**
 * Un texto dentro del HTML de una ventana de confirmar, sin que cuente como HTML.
 *
 * @param {string} value
 * @returns {string}
 */
const asHtml = (value) => $('<div></div>').text(value).html();

/**
 * El tablón de campañas. Devuelve la elegida, o null.
 *
 * J1.6: con `heroes`, arriba va «Quién va»: tus personajes, para cambiar con quién se va a
 * la próxima campaña, y hacer uno más. Elegir uno devuelve `{hero}` o `{create}`, no una campaña.
 *
 * J5.4: al final, «Añadir una campaña»: se elige un archivo, se comprueba y, si vale, su
 * tarjeta aparece en el tablón sin cerrarlo. Si no, se dice por qué debajo. D-J35: también
 * pegando el texto, y las añadidas se pueden quitar, con «Quitar del tablón».
 *
 * @param {Object} input
 * @param {any} input.Popup
 * @param {any} input.POPUP_TYPE
 * @param {ReturnType<typeof import('../campaign/hub.js').hubCampaignCards>} input.cards
 * @param {import('../campaign/hub-heroes.js').HeroCard[]} [input.heroes]
 * @param {(content: string) => Promise<ImportResult>} [input.onImport] Guardar una campaña
 *   leída de un archivo o pegada. Sin él, la guarda `campaigns.js` en tu lista.
 * @param {(id: string) => Promise<RemoveResult>} [input.onRemove] Quitar una añadida del
 *   tablón. Sin él, la quita `campaigns.js`.
 * @param {Record<string, import('../campaign/story-book.js').StoryBook>} [input.chronicles] J11.5: la
 *   crónica de cada campaña empezada, por su id (`readChronicles`). La que tiene una lleva debajo
 *   «La crónica», que la abre como un libro encima del tablón.
 * @param {((card: CampaignCard) => CampaignCard)|null} [input.lock] J3.7: cómo queda una recién añadida
 *   con el rango del gremio (cerrada si pide más). Sin él, abierta.
 * @param {string} [input.tierNote] E8.1: de qué tramo de nivel es tu grupo (`tierBoardLine`).
 * @returns {Promise<string|{hero: string}|{create: true}|null>}
 */
export async function openHubBoard({ Popup, POPUP_TYPE, cards, heroes = [], onImport = importCampaignFile, onRemove = removeCampaign, chronicles = {}, lock = null, tierNote = '' }) {
    await loadPixelManifest();
    const body = div('vt-root hb-root');
    body.append(div('vt-head')
        .append($('<h3 class="vt-title"></h3>').text('El tablón de campañas'))
        .append($('<p class="vt-sub"></p>').text('Cada papel es una campaña entera. Tu grupo va entero y vuelve con lo que gane. Puedes volver al gremio cuando quieras y seguir donde lo dejaste.')));

    /** @type {any} */
    let popup = null;
    /** @type {string|{hero: string}|{create: true}|null} */
    let chosen = null;
    if (heroes.length > 0) {
        body.append(div('vt-section hb-section').text('Quién va'));
        body.append($('<p class="vt-note"></p>').text('Elige con quién vas. Los demás se quedan en el gremio, con su nivel y su equipo.'));
        const team = div('vt-grid vt-small hb-heroes');
        for (const hero of heroes) {
            team.append(heroTile(hero, {
                go: hero.active ? 'Va ahora' : `Que vaya ${hero.name}`,
                goIcon: hero.active ? 'fa-check' : 'fa-right-left',
                onClick: hero.active ? null : () => {
                    chosen = { hero: hero.id };
                    void popup?.completeCancelled();
                },
            }));
        }
        team.append(newHeroTile(() => {
            chosen = { create: true };
            void popup?.completeCancelled();
        }));
        body.append(team);
        body.append(div('vt-section hb-section').text('Las campañas'));
    }
    // E8.1: de qué tramo es tu grupo; las de tu tramo van delante.
    if (String(tierNote ?? '').trim()) body.append($('<p class="vt-note hb-tier-note"></p>').text(String(tierNote).trim()));
    const grid = div('vt-grid hb-grid');
    /** @param {CampaignCard} one */
    const pick = (one) => () => {
        chosen = one.id;
        void popup?.completeCancelled();
    };
    // Lo que pasa al añadir o quitar se dice bajo las tarjetas.
    const report = div('hb-import').attr('role', 'status').hide();
    /**
     * D-J35: quitar una añadida del tablón, después de decir qué pasa.
     *
     * @param {CampaignCard} one
     */
    const unpin = (one) => async () => {
        const where = one.state === 'nueva' ? ''
            : ` En este gremio la tienes ${one.state === 'terminada' ? 'terminada' : 'empezada'}: su tarjeta se queda aquí, para volver a ella.`;
        const sure = await Popup.show.confirm(`¿Quitar «${asHtml(one.name)}» del tablón?`,
            asHtml(`Deja de salir en el tablón de todos tus gremios, y se borra su archivo: ya no se podrá empezar. Las partidas que ya empezaste con ella no se borran, y siguen en el tablón del gremio donde las empezaste.${where}`),
            { okButton: 'Quitarla', cancelButton: 'Dejarla' });
        if (!sure) return;
        const result = await onRemove(one.id);
        report.empty().removeClass('is-ok is-bad').addClass(result.ok ? 'is-ok' : 'is-bad').show()
            .append(div('hb-import-title').text(result.ok
                ? `Quitada del tablón: ${/** @type {{name: string}} */ (result).name}.`
                : /** @type {{headline: string}} */ (result).headline));
        if (!result.ok) return;
        const box = grid.find(`[data-campaign-tile="${CSS.escape(one.id)}"]`);
        if (one.state === 'nueva') {
            box.remove();
            return;
        }
        // Empezada aquí: se queda, como la dejará `hubCampaignCards` la próxima vez.
        box.find('.hb-remove').remove();
        const pitch = box.find('.vt-pitch');
        if (pitch.length > 0) pitch.text(HUB_KEPT_NOTE);
        else box.find('.hb-state').after(div('vt-pitch').text(HUB_KEPT_NOTE));
    };
    // D-J17: la sinopsis le habla a quien va ahora.
    const goes = heroes.find(hero => hero.active);
    const who = goes ? { heroe: goes.gender } : {};
    /**
     * J11.5: su crónica, como un libro, encima del tablón; al cerrarla se sigue en el tablón.
     *
     * @param {CampaignCard} one
     */
    const readChronicle = (one) => {
        const book = chronicles?.[one.id];
        if (!book || one.state === 'nueva') return null;
        return async () => {
            const { openStoryBook } = await import('./story-book.js');
            // Por lo decidido, si lo hay: es a lo que se viene; si no, por el capítulo al que se llegó.
            await openStoryBook({ book, pack: one.id, kicker: 'La crónica', view: book.decided.length > 0 ? 'decided' : '', mount: document.body });
        };
    };
    /** @param {CampaignCard} one */
    const tileOf = (one) => campaignTile(one, pick(one), unpin(one), who, readChronicle(one));
    for (const one of cards) grid.append(tileOf(one));
    const empty = cards.length === 0
        ? $('<p class="vt-note"></p>').text('El tablón está vacío: no hay campañas escritas. Puedes añadir la tuya.')
        : $();
    grid.append(empty);

    // J5.4: añadir una campaña desde un archivo; D-J35, o pegando su texto.
    const picker = $('<input type="file" accept=".json,application/json" hidden />');
    const addTile = addCampaignTile(() => { if (!addTile.hasClass('is-busy')) picker.trigger('click'); });
    /**
     * Comprobar y guardar lo leído; si vale, su tarjeta sale en el tablón sin cerrarlo.
     *
     * @param {() => Promise<ImportResult>} read
     * @param {string} source Cómo se dice de dónde viene: «molino.json» o «el texto pegado».
     * @returns {Promise<boolean>} Si se añadió.
     */
    const add = async (read, source) => {
        addTile.addClass('is-busy').find('.vt-go span').text('Comprobando…');
        try {
            const result = await read();
            // J3.7: la recién añadida, abierta o cerrada según el rango del gremio.
            const added = result.ok ? (lock ? lock(result.card) : result.card) : null;
            showImport(report, result, source, /** @type {any} */ (added)?.locked ? String(/** @type {any} */ (added).lock ?? '') : '');
            if (result.ok && added) {
                const tile = tileOf(added);
                tile.find('.vt-card').addBack('.vt-card').addClass('is-new');
                const was = grid.find(`[data-campaign="${CSS.escape(result.card.id)}"]`);
                const box = was.closest('.hb-tile');
                if (was.length > 0) (box.length > 0 ? box : was).replaceWith(tile);
                else tile.insertBefore(addTile);
                empty.remove();
                tile[0].scrollIntoView({ block: 'nearest' });
                // J5.6: y lo comprobado debajo de ella, con su veredicto a la vista.
                report[0].scrollIntoView({ block: 'nearest' });
            } else {
                report[0].scrollIntoView({ block: 'nearest' });
            }
            return result.ok;
        } catch (error) {
            console.error('[gremio] no se pudo leer la campaña', error);
            showImport(report, /** @type {ImportResult} */ ({ ok: false, headline: `No se pudo leer: ${String(/** @type {any} */ (error)?.message || error)}.`, problems: [], more: 0 }), source);
            return false;
        } finally {
            addTile.removeClass('is-busy').find('.vt-go span').text('Elegir el archivo');
        }
    };
    picker.on('change', async () => {
        const file = /** @type {HTMLInputElement} */ (picker[0]).files?.[0];
        // Vaciado, para que el mismo archivo arreglado se pueda elegir otra vez.
        picker.val('');
        if (!file) return;
        await add(async () => (file.size > MAX_CAMPAIGN_FILE
            ? /** @type {ImportResult} */ ({ ok: false, headline: 'Es demasiado grande para ser una campaña: más de 20 MB.', problems: [], more: 0 })
            : onImport(await file.text())), `«${file.name}»`);
    });
    grid.append(addTile);
    // J5.9: el taller, al lado. Lo que añade pasa por lo mismo que «Añadir una campaña»: su
    // tarjeta sale en este tablón y lo comprobado, debajo.
    grid.append(workshopTile(async () => {
        const { openCampaignWorkshop } = await import('./campaign-workshop.js');
        await openCampaignWorkshop({
            Popup, POPUP_TYPE,
            onAdd: async (content, source) => {
                /** @type {ImportResult|null} */
                let result = null;
                await add(async () => (result = await onImport(content)), source);
                return result;
            },
        });
    }));

    // G4: generar un mundo abierto nuevo y añadirlo directamente a este tablón (100 % sin IA).
    if (systemOn('openWorld')) grid.append(openWorldTile(async () => {
        const [{ openOpenWorldCreator }, { generateOpenWorld }, { getCompendium }] = await Promise.all([
            import('./open-world-creator.js'),
            import('../world-builder/open-world-generator.js'),
            import('../compendio/browser.js'),
        ]);
        const choice = await openOpenWorldCreator({
            Popup,
            POPUP_TYPE,
            existingWorldNames: cards.map(c => c.name),
        });
        if (!choice) return;
        const { compendium } = await getCompendium().catch(() => ({ compendium: null }));
        const { pack, summary } = generateOpenWorld({
            name: choice.name,
            archetype: choice.archetype,
            size: choice.size,
            seed: choice.seed,
            hero: choice.heroBackground ? { name: 'Viajero', background: choice.heroBackground } : null,
            compendium,
        });
        await add(() => onImport(JSON.stringify(pack)), `«${summary.name}»`);
    }));

    // D-J35: pegar el texto, para quien lo tiene copiado del chat de su Gem.
    const pasteText = $('<textarea class="text_pole hb-paste-text" rows="7"></textarea>')
        .attr('placeholder', 'Pega aquí la campaña tal cual te la da tu Gem: el JSON entero, desde la primera llave hasta la última.');
    const pasteAdd = $('<button type="button" class="menu_button hb-paste-add"></button>')
        .append('<i class="fa-solid fa-check"></i>').append($('<span></span>').text('Añadir lo pegado'));
    const pasteBox = div('hb-paste-box').append(pasteText, pasteAdd).hide();
    const pasteOpen = $('<button type="button" class="menu_button hb-paste-open"></button>')
        .append('<i class="fa-solid fa-paste"></i>').append($('<span></span>').text('Pegar el texto de una campaña'))
        .on('click', () => {
            pasteOpen.hide();
            pasteBox.show();
            pasteText.trigger('focus');
        });
    pasteAdd.on('click', async () => {
        if (pasteAdd.prop('disabled')) return;
        const content = String(pasteText.val() ?? '');
        if (!content.trim()) {
            showImport(report, /** @type {ImportResult} */ ({ ok: false, headline: 'No has pegado nada todavía.', problems: [], more: 0 }), 'el texto pegado');
            return;
        }
        pasteAdd.prop('disabled', true);
        const done = content.length > MAX_CAMPAIGN_FILE
            ? await add(async () => /** @type {ImportResult} */ ({ ok: false, headline: 'Es demasiado grande para ser una campaña: más de 20 MB.', problems: [], more: 0 }), 'el texto pegado')
            : await add(() => onImport(content), 'el texto pegado');
        pasteAdd.prop('disabled', false);
        if (done) pasteText.val('');
    });
    // J5.6: el informe, pegado a las tarjetas: la recién añadida y lo que se ha comprobado se ven juntas.
    body.append(grid, report, div('hb-paste').append(pasteOpen, pasteBox), picker);
    body.append(div('hb-foot').append($('<button type="button" class="menu_button hb-close"></button>')
        .text('Ahora no')
        .on('click', () => { void popup?.completeCancelled(); })));

    popup = new Popup(body[0], POPUP_TYPE.TEXT, '', { okButton: false, cancelButton: false, wide: true, allowVerticalScrolling: true });
    await popup.show();
    return chosen;
}

/**
 * Los mercenarios del gremio. Devuelve a quién contratar o despedir, o null.
 *
 * @param {Object} input
 * @param {any} input.Popup
 * @param {any} input.POPUP_TYPE
 * @param {ReturnType<typeof import('../campaign/hub.js').hireOffers>} input.offers
 * @param {number} input.purse Lo que lleva el grupo.
 * @returns {Promise<{action: 'hire'|'fire'|'custom', name: string}|null>}
 */
export async function openHirePanel({ Popup, POPUP_TYPE, offers, purse }) {
    await loadPixelManifest();
    const body = div('vt-root hb-root');
    body.append(div('vt-head')
        .append($('<h3 class="vt-title"></h3>').text('Espadas de alquiler'))
        .append($('<p class="vt-sub"></p>').text(`Se paga al contratarles y van contigo, de campaña en campaña, hasta que los despidas o caigan. Lleváis ${purse} de oro.`)));

    /** @type {any} */
    let popup = null;
    /** @type {{action: 'hire'|'fire'|'custom', name: string}|null} */
    let chosen = null;
    const grid = div('vt-grid hb-grid');
    // E10.2: Registrar aventurero personalizado desde la oficina de Brunilda / tablón de reclutas
    const customTile = card({
        icon: 'fa-user-plus',
        label: 'Crear nuevo aventurero personalizado para la compañía',
        onClick: () => {
            chosen = { action: 'custom', name: '' };
            void popup?.completeCancelled();
        },
    }).attr('data-hire-custom', 'true').addClass('hb-custom-hero-card');
    customTile.append(div('vt-name').text('Crear aventurero personalizado'));
    customTile.append(div('vt-what').text('Ficha a medida (D&D 2024)'));
    customTile.append(div('hb-pitch').text('«Registra un nuevo miembro para la compañía eligiendo clase, especie, tirada de atributos, trasfondo y equipo.»'));
    customTile.append(div('hb-state hb-nueva').text('Reclutar a medida'));
    customTile.append(div('vt-go').append('<i class="fa-solid fa-pen-nib"></i>').append($('<span></span>').text('Crear ficha')));
    grid.append(customTile);

    // E8.4: los de paso de esta semana, aparte, debajo de los de siempre.
    const weeklyGrid = div('vt-grid hb-grid hb-weekly-grid');
    for (const offer of offers) {
        const short = !offer.hired && purse < offer.fee;
        const weekly = /** @type {any} */ (offer).weekly === true;
        const tile = card({
            icon: /explor/i.test(offer.className) ? 'fa-crosshairs' : 'fa-shield-halved',
            // Su retrato; si no lo tiene, el de relleno de su clase (con su especie, si la trae).
            art: firstArt('mercenary', { name: offer.name })
                || firstArt('hero', { className: offer.className, gender: /** @type {any} */ (offer).gender, race: /** @type {any} */ (offer).race, name: offer.name }),
            label: offer.hired ? `Despedir a ${offer.name}` : `Contratar a ${offer.name} por ${offer.fee} de oro`,
            disabled: short,
            onClick: () => {
                chosen = { action: offer.hired ? 'fire' : 'hire', name: offer.name };
                void popup?.completeCancelled();
            },
        }).attr('data-hireling', offer.name).toggleClass('is-hired', offer.hired);
        tile.append(div('vt-name').text(offer.name));
        tile.append(div('vt-what').text(weekly
            ? `${recruitLine(/** @type {any} */ (offer))} · Fuerza ${offer.strength} · Destreza ${offer.dexterity}`
            : `${offer.className} · Fuerza ${offer.strength} · Destreza ${offer.dexterity}`));
        // Presentación del candidato (fijo o de paso).
        const said = /** @type {any} */ (offer);
        if (String(said.pitch ?? '').trim()) tile.append(div('hb-pitch').text(`«${String(said.pitch).trim()}»`));
        if (weekly && String(said.trait?.label ?? '').trim()) {
            tile.append(div('hb-trait').append('<i class="fa-solid fa-fw fa-feather"></i>').append($('<span></span>').text(`Rasgo: ${String(said.trait.label).trim()}`)));
        }
        // E8.6: un veterano, con su apodo.
        const nick = String(/** @type {any} */ (offer).nickname ?? '').trim();
        if (nick) tile.append(div('hb-veteran').append('<i class="fa-solid fa-medal"></i>').append($('<span></span>').text(`Veterano: «${nick}»`)));
        // E8.5: por qué llevarle: el riesgo, que siempre está, su oficio y lo que cuesta.
        const reasons = /** @type {any[]} */ (/** @type {any} */ (offer).reasons ?? []);
        if (reasons.length > 0) {
            const why = $('<span class="hb-reasons"></span>');
            for (const reason of reasons) {
                why.append($('<span class="hb-reason"></span>').attr('data-reason', String(reason.kind))
                    .append($('<i></i>').addClass(`fa-solid fa-fw ${String(reason.icon)}`))
                    .append($('<b></b>').text(`${reason.title}: `))
                    .append($('<span></span>').text(String(reason.text))));
            }
            tile.append(why);
        }
        tile.append(div(`hb-state ${offer.hired ? 'hb-en-curso' : 'hb-nueva'}`).text(offer.hired ? 'Va contigo' : `${offer.fee} de oro`));
        if (short) tile.append(div('hb-warn').text(`No llega el oro: cuesta ${offer.fee}.`));
        tile.append(div('vt-go').append(`<i class="fa-solid ${offer.hired ? 'fa-hand' : 'fa-coins'}"></i>`)
            .append($('<span></span>').text(offer.hired ? 'Despedirle' : 'Contratarle')));
        (weekly ? weeklyGrid : grid).append(tile);
    }
    body.append(grid);
    if (weeklyGrid.children().length > 0) {
        body.append($('<h4 class="hb-weekly-title"></h4>').text('De paso esta semana'))
            .append($('<p class="vt-sub hb-weekly-sub"></p>').text('Llegan al gremio buscando trabajo. Cobran menos y no tienen historia escrita: la que tengan, la ganarán con vosotros. La semana que viene habrá otros.'))
            .append(weeklyGrid);
    }
    body.append(div('hb-foot').append($('<button type="button" class="menu_button hb-close"></button>')
        .text('Cerrar')
        .on('click', () => { void popup?.completeCancelled(); })));

    popup = new Popup(body[0], POPUP_TYPE.TEXT, '', { okButton: false, cancelButton: false, wide: true, allowVerticalScrolling: true });
    await popup.show();
    return chosen;
}
