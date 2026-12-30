/**
 * La conversación en su ventana (J8.4 de wiki/ROADMAP_SIN_CONEXION.md): una charla con ramas
 * (`campaign/dialogues.js`) jugada como una escena de novela visual.
 *
 * Quien habla sale grande, con la cara que toca (`alegre`, `enfadado`, `triste`); su nombre en
 * la placa; lo que dice en la caja de abajo, y lo que puedes contestar como fichas numeradas.
 * Lo que depende de quién eres lleva su etiqueta delante («[Enano] …»); lo que todavía no se
 * puede decir sale apagado, con el porqué debajo; una tirada dice cuál y contra cuánto. Detrás,
 * el sitio donde estáis, apagado.
 *
 * El mismo marco que la quedada (`meetup-scene.js`, las clases `qd-*` de quedadas.css), para
 * que hablar con Brunilda y quedar con Bran se vean igual; lo propio va en dialogos.css.
 *
 * Se abre sola, sin `party.js`: es un `<dialog>` modal encima de lo que haya. Juega la charla
 * con el motor (`startDialogue`, `choose`) y lo que eso cambia lo aplica quien la abrió, con
 * `applyEffects`: la ventana solo dice lo que ha pasado. Teclas: del 1 al 9 eligen, Intro
 * cierra al final y Escape se despide.
 */

import {
    startDialogue, choose, dialogueView, rememberDialogue, describeDialogueEffect,
} from '../campaign/dialogues.js';
import { describeAttitude } from '../campaign/attitudes.js';
import { loadPixelManifest } from './pixel-art.js';
import { portraitFor, backdropFor } from './meetup-scene.js';
import { noReturnBadge, noReturnGuard } from './decision-warning.js';
import { findOption } from '../campaign/companion-opinions.js';
import { hearLine, introFor, knowsName, meetPerson, shownName, shownText } from './shown-names.js';
import { humanNote } from '../campaign/human-lines.js';
import { asideBox, fillAside, splitLines } from './vn-aside.js';

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * @typedef {Object} OpinionTag J7.5: lo que opina el grupo de una opción, a la vista antes de elegir.
 * @property {1|-1} mood
 * @property {string} text «A Gerd le gusta esto».
 * @property {string} [title] El porqué, para quien pase el ratón.
 */

/**
 * J7.5: las etiquetas de lo que opinan tus compañeros, debajo de lo que se dice: «A Gerd le
 * gusta esto», «A Nella no le gusta esto». Nada si nadie opina.
 *
 * @param {OpinionTag[]} tags
 * @returns {HTMLElement|null}
 */
export function opinionRow(tags) {
    const list = (Array.isArray(tags) ? tags : []).filter(tag => text(tag?.text));
    if (list.length === 0) return null;
    const row = el('span', 'dw-opinions');
    for (const tag of list) {
        const one = el('span', `dw-opinion ${tag.mood > 0 ? 'dw-opinion-good' : 'dw-opinion-bad'}`);
        one.dataset.mood = tag.mood > 0 ? 'bien' : 'mal';
        if (text(tag.title)) one.title = text(tag.title);
        const mark = el('i', `fa-solid ${tag.mood > 0 ? 'fa-thumbs-up' : 'fa-thumbs-down'}`);
        mark.setAttribute('aria-hidden', 'true');
        one.append(mark, document.createTextNode(` ${text(tag.text)}`));
        row.appendChild(one);
    }
    return row;
}

/**
 * Lo que devuelve quien apunta una elección, como líneas para la ventana.
 *
 * @param {any} value
 * @returns {string[]}
 */
export function choiceLines(value) {
    return Array.isArray(value) ? value.map(text).filter(Boolean) : [];
}

/**
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [content]
 * @returns {HTMLElement}
 */
function el(tag, className = '', content = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
}

/**
 * @typedef {Object} OptionChip
 * @property {string} id
 * @property {string} key La tecla: del 1 al 9, o vacío.
 * @property {string} tag «[Enano]», o vacío.
 * @property {string} label Lo que se dice.
 * @property {string} check «Persuasión · CD 13», o vacío.
 * @property {string} locked Por qué no se puede, o vacío.
 * @property {boolean} ends Si acaba la charla.
 * @property {string} warn J11.1: «Esto no tiene vuelta atrás», o vacío. Se decide pulsando dos veces.
 */

/**
 * Oleada U5: Muestra un dado d20 animado al resolver una tirada en conversación (estilo BG3).
 * Seguro en Node (sin DOM).
 */
function flashDialogueD20(container, roll, outcome) {
    if (!container || !roll || typeof document === 'undefined') return;
    container.querySelectorAll('.dw-d20-stage').forEach(el => el.remove());
    const stage = el('div', 'dw-d20-stage');
    const nat = Number(roll.natural ?? roll.die ?? roll.raw ?? 0);
    const mod = Number(roll.modifier ?? roll.bonus ?? 0);
    const total = Number(roll.total ?? (nat + mod));
    const dc = Number(roll.dc ?? 0);
    const tone = nat === 20 ? 'is-crit' : nat === 1 ? 'is-fumble' : outcome === 'bien' ? 'is-ok' : outcome === 'medias' ? 'is-mid' : 'is-fail';
    stage.classList.add(tone);
    const die = el('span', 'dw-d20-die');
    die.appendChild(el('i', 'fa-solid fa-dice-d20'));
    die.appendChild(el('strong', '', nat > 0 ? String(nat) : String(total)));
    const info = el('span', 'dw-d20-info', `${mod >= 0 ? '+' : ''}${mod} = ${total}${dc > 0 ? ` vs CD ${dc}` : ''}`);
    stage.append(die, info);
    container.appendChild(stage);
    setTimeout(() => stage.remove(), 2800);
}

/**
 * Las fichas de las opciones, como se ven: la tecla, la etiqueta, lo que se dice, la tirada y,
 * si está cerrada, por qué. Las que se pueden elegir se numeran primero.
 *
 * @param {import('../campaign/dialogues.js').DialogueView} view
 * @returns {OptionChip[]}
 */
export function optionChips(view) {
    let key = 0;
    return (view?.options ?? []).map(option => ({
        id: option.id,
        key: !option.locked && key < 9 ? String(++key) : '',
        tag: option.tag ? `[${option.tag}]` : '',
        label: option.text,
        check: option.check ? `${option.check.label} · CD ${option.check.dc}` : '',
        locked: option.locked,
        ends: option.ends,
        warn: option.locked ? '' : text(option.warn),
    }));
}

/**
 * Las líneas de la caja de un paso: lo que dijiste, la tirada, lo que te contesta y lo que ha
 * pasado (los efectos, en llano).
 *
 * @param {import('../campaign/dialogues.js').DialogueState} state
 * @param {number} from Desde qué línea del registro son de este paso.
 * @param {string[]} [notes]
 * @returns {Array<{kind: 'you'|'roll'|'say'|'note', text: string}>}
 */
export function stepLines(state, from, notes = []) {
    /** @type {Array<{kind: 'you'|'roll'|'say'|'note', text: string}>} */
    const lines = [];
    for (const entry of state.log.slice(Math.max(0, from))) {
        if (entry.kind === 'hero') lines.push({ kind: 'you', text: entry.text });
        else if (entry.kind === 'roll') lines.push({ kind: 'roll', text: entry.text });
        else if (entry.kind === 'npc') lines.push({ kind: 'say', text: entry.text });
    }
    for (const note of notes) if (text(note)) lines.push({ kind: 'note', text: text(note) });
    return lines;
}

/**
 * @typedef {Object} DialogueWindowResult
 * @property {boolean} ended Si la charla acabó (y no se dejó a medias).
 * @property {import('../campaign/dialogues.js').DialogueState} state
 * @property {any} memory Lo recordado de todas las charlas, con esta dentro.
 * @property {string} [extra] El id de la ficha de fuera de la charla que se pulsó («convencer»).
 */

/**
 * Jugar una charla con ramas en pantalla.
 *
 * @param {Object} input
 * @param {import('../campaign/dialogues.js').Dialogue} input.dialogue Ya leída (`readDialogue`).
 * @param {any} input.hero Quien habla: su ficha tira y su género concuerda.
 * @param {() => import('../campaign/dialogues.js').DialogueWorld} [input.getWorld] Cómo está la
 *   partida ahora: se pide en cada paso, porque lo que se aplica (cómo os mira, el oro) cambia
 *   lo que se puede decir después.
 * @param {any} [input.memory] Lo recordado de las charlas (`readDialogueMemory`).
 * @param {() => number} [input.rollD20]
 * @param {(effects: import('../campaign/dialogues.js').DialogueEffect[], context: {dialogue: any, state: any, roll: any}) => (string[]|void|Promise<string[]|void>)} [input.applyEffects]
 *   Lo aplica quien abre la ventana, y devuelve cómo decirlo; sin nada, se dice en llano. Con
 *   `roll`, la tirada de ese paso (la de `rollCheck`), para su registro de dados.
 * @param {(memory: any) => void} [input.onMemory] Para guardar lo recordado en cada paso.
 * @param {(optionId: string, outcome: 'bien'|'medias'|'mal'|null, option: any) => (string[]|void|Promise<string[]|void>)} [input.onChoice] J11.2:
 *   cada opción elegida, con cómo salió su tirada y la opción tal como está escrita, para apuntar lo
 *   que volverá días después (`later`). J7.5: lo que devuelva (a quién le ha gustado) se dice en la ventana.
 * @param {(option: any) => OpinionTag[]} [input.opinionsFor] J7.5: lo que opina el grupo de cada
 *   opción (la escrita, `findOption`), para verlo antes de elegir.
 * @param {Array<{id: string, label: string, icon?: string, title?: string}>} [input.extras] Fichas de
 *   fuera de la charla (sonsacar, convencer…): cierran la ventana y dicen cuál se pulsó.
 * @param {string} [input.pack] El paquete, para el retrato y el escenario.
 * @param {string} [input.place] El sitio del pueblo (`posada`…), para el fondo.
 * @param {string} [input.town] La localización, si el sitio no tiene dibujo.
 * @param {boolean} [input.night]
 * @param {HTMLElement|null} [input.mount]
 * @param {boolean} [input.introduce] J13.7: si quien habla aún no se ha presentado, empieza diciendo
 *   su nombre («Soy Ramiro, el herrero.»). Para cuando se va a hablar con alguien, no para una escena.
 * @returns {Promise<DialogueWindowResult>}
 */
export async function openDialogueWindow({
    dialogue, hero, getWorld = () => ({}), memory = null, rollD20 = () => 1 + Math.floor(Math.random() * 20),
    applyEffects = () => [], onMemory = () => {}, onChoice = () => {}, opinionsFor = () => [], extras = [], pack = '', place = '', town = '', night = false, mount = null,
    introduce = false,
}) {
    await loadPixelManifest();
    const speaker = text(dialogue?.speaker) || 'Alguien';
    const dialog = /** @type {HTMLDialogElement} */ (el('dialog', 'qd-dialog dw-dialog'));
    dialog.setAttribute('aria-label', `Conversación con ${shownName(speaker, 'el')}`);
    (mount ?? document.querySelector('.gs-root') ?? document.body).appendChild(dialog);
    dialog.showModal();

    const root = el('div', 'qd-root dw-root');
    root.dataset.dialogue = text(dialogue?.id);
    const backdrop = el('div', 'qd-backdrop');
    const art = backdropFor({ place, town, pack, night });
    // Entera: una URL relativa dentro de una variable se lee desde la hoja que la usa (css/).
    if (art) backdrop.style.setProperty('--qd-backdrop', `url("${new URL(art, document.baseURI).href}")`);
    backdrop.hidden = !art;
    const portrait = el('div', 'qd-portrait dw-portrait');
    const box = el('div', 'qd-box dw-box');
    // J13.7: «Posadero» hasta que se presente; se pone en cada paso.
    const plate = el('div', 'qd-nameplate', shownName(speaker));
    const head = el('div', 'qd-head');
    const title = el('span', 'qd-title', text(dialogue?.title));
    const mood = el('span', 'dw-attitude');
    head.append(title, mood);
    const lines = el('div', 'qd-text dw-text');
    lines.setAttribute('aria-live', 'polite');
    const chips = el('div', 'qd-chips dw-options');
    const foot = el('div', 'qd-foot dw-foot');
    box.append(plate, head, lines, chips, foot);
    // D-J60: lo que ha cambiado, la tirada y el porqué de lo que no se puede, fuera de la caja.
    const aside = asideBox();
    root.append(backdrop, portrait, aside, box);
    dialog.appendChild(root);
    /** Lo último que se ha enseñado, para añadirle un «no se puede» sin borrar lo dicho. @type {Array<{kind: string, text: string}>} */
    let shownLines = [];

    let state = startDialogue(dialogue, { memory, hero, world: getWorld() });
    let remembered = rememberDialogue(memory, state);
    let busy = false;
    // J13.8: cuántas notas se han dicho en esta charla, para que no salga dos veces la misma.
    let noteTurn = 0;
    // J11.1: lo que no tiene vuelta atrás se decide a la segunda pulsación.
    const guard = noReturnGuard(chips);

    return new Promise(resolve => {
        const close = (/** @type {boolean} */ ended, /** @type {string} */ extra = '') => {
            // J13.7: después de una charla de verdad (la que se acaba), ya sabes cómo se llama.
            if (ended && state.chosen.length > 0 && !knowsName(speaker)) meetPerson(speaker, 'charla');
            dialog.close();
            dialog.remove();
            resolve({ ended, state, memory: remembered, ...(extra ? { extra } : {}) });
        };

        /** Lo aplica quien abrió la ventana; lo que devuelve (o, si nada, lo de siempre) se dice. */
        const apply = async (/** @type {any[]} */ effects, /** @type {any} */ roll = null) => {
            // Con tirada se llama aunque no haya efectos: quien abrió la ventana la apunta en el registro de dados.
            if (effects.length === 0 && !roll) return [];
            // J13.8: «Brunilda os mira mejor» se dice como lo diría quien mira. El registro, llano.
            const human = (/** @type {string[]} */ lines) => lines.map(line => humanNote(line, { seed: dialogue.id, turn: noteTurn++ }));
            try {
                const said = await applyEffects(effects, { dialogue, state, roll });
                if (Array.isArray(said)) return human(said.map(text).filter(Boolean));
            } catch (error) {
                console.error('[charla] no se pudo aplicar', error);
            }
            return human(effects.map(describeDialogueEffect).filter(Boolean));
        };

        const drawPortrait = (/** @type {string} */ face) => {
            const url = portraitFor({ name: speaker, pack, mood: face === 'neutral' ? '' : face });
            // El gesto, aunque no haya cara dibujada para él (se ve el retrato de siempre).
            portrait.dataset.mood = face;
            if (portrait.dataset.src === url && portrait.firstChild) return;
            portrait.dataset.src = url;
            portrait.textContent = '';
            const silhouette = () => portrait.appendChild(el('i', 'fa-solid fa-user qd-silhouette'));
            if (!url) {
                silhouette();
                return;
            }
            const image = /** @type {HTMLImageElement} */ (el('img', 'pixel-art qd-pixel'));
            image.src = url;
            image.alt = shownName(speaker);
            image.addEventListener('error', () => {
                image.remove();
                silhouette();
            });
            portrait.appendChild(image);
        };

        const chip = (/** @type {string} */ className, /** @type {() => void} */ onClick) => {
            const button = /** @type {HTMLButtonElement} */ (el('button', className));
            button.type = 'button';
            button.addEventListener('click', onClick);
            return button;
        };

        /** La opción tal como está escrita, en el nudo de ahora. */
        const writtenOption = (/** @type {string} */ id) => findOption(state.dialogue, id, state.node);
        /** J7.5: lo que opina el grupo; si falla, nada (la charla sigue). */
        const safeOpinions = (/** @type {string} */ id) => {
            try {
                const option = writtenOption(id);
                return option ? opinionsFor(option) : [];
            } catch (error) {
                console.error('[charla] no se pudo ver qué opina el grupo', error);
                return [];
            }
        };

        const draw = (/** @type {Array<{kind: string, text: string}>} */ said) => {
            const world = getWorld();
            const view = dialogueView(state, hero, world);
            // J13.7: lo que dice enseña su nombre (si lo dice); la placa, después.
            const node = state.dialogue.nodes.find(n => n.id === state.node);
            for (const line of said) {
                if (line.kind === 'say') hearLine({ who: speaker, text: line.text, presenta: /** @type {any} */ (node)?.presenta });
            }
            plate.textContent = shownName(speaker);
            drawPortrait(view.mood);
            const attitude = Number(world.attitude);
            mood.textContent = Number.isFinite(attitude) && world.attitude !== undefined ? `Os mira de forma ${describeAttitude(attitude)}` : '';
            lines.textContent = '';
            shownLines = said;
            // D-J60: en la caja, lo que dice quien está en la placa y lo que dices tú; la tirada y lo
            // que ha cambiado, en el aviso de fuera.
            const split = splitLines(said);
            for (const line of split.box) {
                if (line.kind === 'you') continue;
                const p = el('p', `qd-line qd-say dw-${line.kind}`);
                p.appendChild(document.createTextNode(shownText(line.text)));
                lines.appendChild(p);
            }
            fillAside(aside, split.aside);
            lines.scrollTop = lines.scrollHeight;
            chips.textContent = '';
            foot.textContent = '';

            if (state.ended || view.final || view.options.length === 0) {
                root.classList.add('dw-ended');
                const finish = chip('qd-chip qd-chip-finish dw-finish', () => close(true));
                finish.append(el('span', 'qd-key', '↵'), el('span', 'qd-label', state.ended || view.final ? 'Terminar' : 'Despedirse'));
                chips.appendChild(finish);
                finish.focus();
                return;
            }
            root.classList.remove('dw-ended');
            guard.reset();
            for (const option of optionChips(view)) {
                const button = chip(`qd-chip dw-option${option.locked ? ' dw-locked' : ''}${option.check ? ' dw-has-check' : ''}${option.warn ? ' nr-weighty' : ''}`, () => {
                    if (!option.locked && guard.request(option.id, option.warn)) void pick(option.id);
                });
                button.dataset.option = option.id;
                if (option.locked) {
                    button.setAttribute('aria-disabled', 'true');
                    button.title = option.locked;
                }
                button.appendChild(el('span', 'qd-key', option.locked ? '' : option.key));
                const body = el('span', 'dw-body');
                const saying = el('span', 'dw-said');
                if (option.tag) saying.appendChild(el('span', 'dw-tag', option.tag));
                // J13.7: lo que dices no nombra a quien aún no se ha presentado.
                saying.appendChild(document.createTextNode(shownText(option.label, { mask: true })));
                body.appendChild(saying);
                if (option.locked) {
                    const why = el('span', 'dw-why');
                    why.appendChild(el('i', 'fa-solid fa-lock'));
                    why.appendChild(document.createTextNode(` ${option.locked}`));
                    body.appendChild(why);
                }
                if (option.warn) body.appendChild(noReturnBadge(option.warn));
                // J7.5: lo que opinan tus compañeros, antes de elegir.
                if (!option.locked) {
                    const opinions = opinionRow(safeOpinions(option.id));
                    if (opinions) body.appendChild(opinions);
                }
                button.appendChild(body);
                if (option.check) {
                    const check = el('span', 'dw-check');
                    check.appendChild(el('i', 'fa-solid fa-dice-d20'));
                    check.appendChild(document.createTextNode(` ${option.check}`));
                    button.appendChild(check);
                }
                if (option.ends) button.appendChild(el('i', 'fa-solid fa-door-open dw-ends'));
                chips.appendChild(button);
            }
            for (const extra of Array.isArray(extras) ? extras : []) {
                const button = chip('dw-extra', () => close(false, extra.id));
                button.dataset.extra = extra.id;
                if (extra.title) button.title = extra.title;
                if (extra.icon) button.appendChild(el('i', `fa-solid ${extra.icon}`));
                button.appendChild(document.createTextNode(` ${extra.label}`));
                foot.appendChild(button);
            }
            const histBtn = chip('qd-leave dw-history-btn', () => {
                let drawer = root.querySelector('.dw-history-drawer');
                if (drawer) {
                    drawer.remove();
                    return;
                }
                drawer = el('div', 'dw-history-drawer');
                for (const entry of state.log.slice(-14)) {
                    const row = el('div', `dw-hist-row dw-hist-${entry.kind}`);
                    row.textContent = `${entry.kind === 'hero' ? 'Tú: ' : ''}${shownText(entry.text)}`;
                    drawer.appendChild(row);
                }
                box.appendChild(drawer);
            });
            histBtn.innerHTML = '<i class="fa-solid fa-clock-rotate-left"></i> Historial';
            foot.appendChild(histBtn);
            const leave = chip('qd-leave dw-leave', () => close(false));
            leave.textContent = 'Despedirse';
            foot.appendChild(leave);
            /** @type {HTMLElement|null} */ (chips.querySelector('.dw-option:not(.dw-locked)'))?.focus();
        };

        const pick = async (/** @type {string} */ id) => {
            if (busy) return;
            busy = true;
            try {
                const from = state.log.length;
                // La escrita, antes de elegir: después la charla ya está en otro nudo.
                const written = writtenOption(id);
                const result = choose(state, id, { hero, world: getWorld(), rollD20, memory: remembered });
                if (!result.ok) {
                    draw([...shownLines.filter(line => line.kind !== 'refused'), { kind: 'refused', text: result.reason }]);
                    return;
                }
                state = result.state;
                if (result.roll) flashDialogueD20(root, result.roll, result.outcome ?? null);
                const notes = await apply(result.effects, result.roll);
                remembered = rememberDialogue(remembered, state);
                onMemory(remembered);
                // J7.5: a quién le ha gustado, dicho en la ventana, detrás de lo que ha pasado.
                /** @type {string[]} */
                let said = [];
                try {
                    said = choiceLines(await onChoice(id, result.outcome ?? null, written));
                } catch (error) {
                    console.error('[charla] no se pudo apuntar la elección', error);
                }
                // Despedirse sin más («Te dejo con el agua»), sin respuesta ni nada que decir: se cierra.
                // Antes quedaba la caja vacía con un «Terminar» que no terminaba nada.
                const answered = state.log.slice(from).some(line => line.kind === 'npc');
                if (state.ended && !answered && !result.roll && notes.length === 0 && said.length === 0) {
                    close(true);
                    return;
                }
                draw(stepLines(state, from, [...notes, ...said]));
            } finally {
                busy = false;
            }
        };

        dialog.addEventListener('cancel', (event) => {
            event.preventDefault();
            close(state.ended);
        });
        dialog.addEventListener('keydown', (event) => {
            // Lo que se pulsa aquí es de la charla, no del Modo Juego que hay detrás.
            event.stopPropagation();
            if (/^[1-9]$/.test(event.key)) {
                const option = optionChips(dialogueView(state, hero, getWorld())).find(o => o.key === event.key);
                if (option) {
                    event.preventDefault();
                    if (guard.request(option.id, option.warn)) void pick(option.id);
                }
            } else if ((event.key === 'Enter' || event.key === ' ') && root.classList.contains('dw-ended') && !(event.target instanceof HTMLButtonElement)) {
                event.preventDefault();
                close(true);
            }
        });

        // Lo que hace el nudo de inicio (la primera vez), y a pintar.
        void (async () => {
            busy = true;
            try {
                const notes = await apply(state.pending);
                onMemory(remembered);
                // J13.7: si se va a hablar con alguien que aún no se ha presentado, lo primero que
                // dice es su nombre (a no ser que lo diga ya su primera línea).
                const first = stepLines(state, 0, notes);
                const startNode = state.dialogue.nodes.find(n => n.id === state.node);
                for (const line of first) {
                    if (line.kind === 'say') hearLine({ who: speaker, text: line.text, presenta: /** @type {any} */ (startNode)?.presenta });
                }
                const hello = introduce ? introFor(speaker) : '';
                if (hello) {
                    hearLine({ who: speaker, text: hello });
                    first.unshift({ kind: 'say', text: hello });
                }
                draw(first);
            } finally {
                busy = false;
            }
        })();
    });
}
