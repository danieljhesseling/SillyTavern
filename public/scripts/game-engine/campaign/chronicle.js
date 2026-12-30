/**
 * Una sola crónica: lo que pasó, con categoría, sacado de lo que el juego ya cuenta (U4 del
 * pegamento).
 *
 * El juego avisa en el chat con más de cuarenta etiquetas —`[GREMIO]`, `[POSADA]`,
 * `[RIVALES]`, `[HILO]`…—, cada sistema con la suya, y además apunta lo que pasó en diez
 * registros distintos. El diario, la memoria del narrador y el resumen por acto leían cada
 * uno de un sitio, y el chat, con tanto aviso, se volvía ruido.
 *
 * Aquí las etiquetas se quedan en unas pocas categorías, y cada línea del chat que lleva una
 * se lee como un suceso: categoría, texto y si es de las menores (las que se pliegan en el
 * chat). No hace falta tocar los ciento y pico sitios que avisan: su etiqueta ya dice qué son.
 *
 * Puro: de texto a sucesos, y cómo plegarlos. Quien llama dibuja.
 *
 * Ver wiki/ROADMAP_PEGAMENTO.md, U4.
 */

import { splitModelNote } from './model-note.js';

/** Las categorías, en el orden en que salen en el diario. */
export const CATEGORIES = {
    hilo: 'El hilo',
    grupo: 'El grupo',
    mundo: 'El mundo',
    gremio: 'El gremio',
    combate: 'Combate',
    comercio: 'Pueblo y comercio',
    viaje: 'Viaje',
    campamento: 'Campamento',
    dados: 'Los dados',
    partida: 'La partida',
    otros: 'Otras',
};

/** @typedef {keyof typeof CATEGORIES} Category */

/**
 * Cada etiqueta, en su categoría. Lo que no está aquí va a «otros», y el comprobador de la
 * crónica (las pruebas) avisa si una etiqueta del código se queda sin sitio.
 *
 * @type {Record<string, Category>}
 */
export const TAG_CATEGORIES = {
    'HILO': 'hilo', 'PISTA': 'hilo', 'PRESAGIO': 'hilo', 'SECRETO': 'hilo', 'INTERROGATORIO': 'hilo', 'VILLANO': 'hilo', 'RESUMEN': 'hilo', 'CASO': 'hilo',
    'GRUPO': 'grupo', 'VINCULO': 'grupo', 'ROCE': 'grupo', 'SE VA': 'grupo', 'HARTO': 'grupo', 'MUERTE': 'grupo', 'NIVEL': 'grupo',
    'RELIQUIA': 'grupo', 'APRENDIZAJE': 'grupo', 'ENCARGO PERSONAL': 'grupo', 'MASCOTA': 'grupo',
    // J19: lo que se prepara al despertar y la sintonía con un objeto.
    'MAGIA': 'grupo',
    // J14: lo que deja quedar con alguien (y el aviso de que quiere quedar), con su tilde.
    'VÍNCULO': 'grupo',
    'MUNDO': 'mundo', 'EL MUNDO CAMBIA': 'mundo', 'RIVALES': 'mundo', 'NOTICIAS': 'mundo', 'RUMOR': 'mundo', 'GENTE': 'mundo',
    'FIESTA': 'mundo', 'CARTA': 'mundo', 'SUCESO': 'mundo', 'GUARDIAS': 'mundo', 'DIRECTOR': 'mundo', 'DUELO': 'mundo', 'NEMESIS': 'mundo',
    // J10.1: un camino que se abre por la reputación, la fama, una llave o un guía.
    'CAMINO': 'mundo',
    // Fases 2 y 3: ley y crimen, inversiones de compañía, cazador y acciones legendarias.
    'CAZADOR': 'mundo', 'LEY': 'mundo', 'COMPAÑÍA': 'gremio', 'LEGENDARIA': 'combate',
    // Oleadas 1–4: progresión de clase, guaridas, Torre del Abismo y caza élite.
    'SUBCLASE': 'grupo', 'MULTICLASE': 'grupo', 'DOTE': 'grupo', 'ESTILO': 'grupo',
    'GUARIDA': 'combate', 'ABISMO': 'combate', 'CAZA ÉLITE': 'combate',
    'GREMIO': 'gremio', 'ENCARGO': 'gremio', 'TABLÓN': 'gremio', 'EXAMEN': 'gremio',
    'COMBAT': 'combate', 'BOARD': 'combate', 'TABLERO': 'combate', 'SUPERFICIE': 'combate',
    'TIENDA': 'comercio', 'POSADA': 'comercio', 'TABERNA': 'comercio', 'TEMPLO': 'comercio', 'HERRERÍA': 'comercio', 'ROBO': 'comercio', 'CRAFTEO': 'comercio',
    'CAMPAÑA': 'viaje', 'VIAJE': 'viaje', 'EXPLORAR': 'viaje', 'ATAJO': 'viaje', 'CAMPO': 'viaje', 'SUPERVIVENCIA': 'viaje', 'COCINA': 'viaje', 'OVERWORLD': 'viaje',
    // J10.2: lo que se ve al examinar algo del sitio.
    'MIRAR': 'viaje',
    'CAMPAMENTO': 'campamento', 'CHARLA': 'campamento', 'DESCANSO': 'campamento',
    // J14.7, J13.5 y J14.9: la noche con los compañeros, lo que dicen por el camino y sus misiones.
    'NOCHE': 'campamento', 'FRASE': 'grupo', 'MISIÓN': 'grupo',
    // Una tirada suelta no es historia: se pliega, y no entra en el resumen del acto.
    'TIRADA': 'dados',
    'PARTIDA': 'partida', 'CAMPANA': 'partida', 'MODO': 'partida',
    // Z3: lo que la caja no entiende, y lo que se puede escribir en su lugar.
    'CAJA': 'partida',
};

/**
 * Las categorías menores: en el chat se pliegan cuando van varias seguidas. Lo que mueve la
 * historia (el hilo, el grupo, el mundo, el gremio, la partida) no se pliega nunca.
 */
export const MINOR = new Set(['combate', 'comercio', 'viaje', 'campamento', 'dados']);

/**
 * @typedef {Object} ChronicleEntry
 * @property {number} index Dónde está en el chat.
 * @property {string} tag
 * @property {Category} category
 * @property {string} text El texto sin el emoji ni la etiqueta.
 * @property {boolean} minor
 */

/**
 * Leer una línea del juego: `🩹 [CAMPAÑA] Bran: costilla rota, curado.`
 *
 * @param {string} said
 * @returns {{tag: string, category: Category, text: string, minor: boolean}|null} Nada si no lleva etiqueta.
 */
export function readTaggedLine(said) {
    const match = /^\s*(?:[^\s[\]]{1,4}\s+)?\[([A-ZÁÉÍÓÚÑ ]{3,22})\]\s*([\s\S]*)$/u.exec(String(said ?? ''));
    if (!match) return null;
    const tag = match[1].trim();
    const category = TAG_CATEGORIES[tag] ?? 'otros';
    return { tag, category, text: match[2].trim(), minor: MINOR.has(category) };
}

/**
 * La crónica de un chat: cada mensaje del juego con etiqueta, como suceso.
 *
 * @param {Array<{mes?: string, is_user?: boolean, extra?: {display_text?: string, told?: string}}>} chat
 * @returns {ChronicleEntry[]}
 */
export function chronicleOf(chat) {
    /** @type {ChronicleEntry[]} */
    const out = [];
    (Array.isArray(chat) ? chat : []).forEach((message, index) => {
        if (!message || message.is_user) return;
        // Lo que pasó, no la orden al narrador: sin esto la crónica del Diario y el resumen
        // del acto enseñaban «Dilo tal cual, sin explicarlo…» (ROADMAP_SIN_TOKENS, Z0).
        // D-J54: una nota que dice alguien («Son nueve monedas.») guarda aparte lo que pasó
        // (`extra.told`): eso es lo que va al Diario.
        const line = readTaggedLine(splitModelNote(String(message.extra?.told ?? message.extra?.display_text ?? message.mes ?? '')).said);
        if (line) out.push({ index, ...line });
    });
    return out;
}

/**
 * La crónica en secciones para el diario: por categoría, lo último arriba.
 *
 * @param {ChronicleEntry[]} entries
 * @param {Object} [options]
 * @param {Category|''} [options.only] Solo una categoría.
 * @param {number} [options.limit] Cuántas líneas por categoría.
 * @returns {Array<{category: Category, title: string, items: string[]}>}
 */
export function chronicleSections(entries, { only = '', limit = 12 } = {}) {
    return /** @type {Category[]} */ (Object.keys(CATEGORIES))
        .filter(category => !only || category === only)
        .map(category => ({
            category,
            title: CATEGORIES[category],
            items: entries.filter(e => e.category === category).slice(-limit).reverse().map(e => e.text.split('\n')[0]),
        }))
        .filter(section => section.items.length > 0);
}

/**
 * Cómo plegar el chat: cada tanda de sucesos menores seguidos (dos o más) se queda en el
 * último, con un «y N más» para abrir el resto. Un mensaje sin etiqueta o uno importante
 * corta la tanda.
 *
 * @param {Array<{index: number, minor: boolean}|null>} lines Una por mensaje del chat, en orden;
 *   nada para los que no son del juego.
 * @returns {Array<{hide: number[], show: number, categories: string[]}>}
 */
export function foldPlan(lines) {
    /** @type {Array<{hide: number[], show: number, categories: string[]}>} */
    const plan = [];
    /** @type {Array<any>} */
    let run = [];
    const close = () => {
        if (run.length >= 2) {
            plan.push({
                hide: run.slice(0, -1).map(line => line.index),
                show: run[run.length - 1].index,
                categories: [...new Set(run.slice(0, -1).map(line => line.category).filter(Boolean))],
            });
        }
        run = [];
    };
    for (const line of Array.isArray(lines) ? lines : []) {
        if (line && line.minor) run.push(line);
        else close();
    }
    close();
    return plan;
}

/**
 * T8: crónica unificada que reúne en una sola línea temporal deduplicada lo relevante del chat,
 * los hechos (`deeds`), secretos sonsacados, estados de localización, cartas sorteadas y
 * avistamientos del cazador.
 *
 * @param {Object} [input]
 * @param {any[]} [input.chat]
 * @param {any[]} [input.deeds]
 * @param {any} [input.secrets]
 * @param {any} [input.locationStates]
 * @param {any} [input.worldDraws]
 * @param {any} [input.hunterState]
 * @param {Category|''} [input.category]
 * @param {number} [input.limit]
 * @returns {Array<{source: string, category: Category, title: string, text: string, day: number}>}
 */
export function unifiedChronicle({
    chat = [],
    deeds = [],
    secrets = null,
    locationStates = null,
    worldDraws = null,
    hunterState = null,
    category = '',
    limit = 40,
} = {}) {
    /** @type {Array<{source: string, category: Category, title: string, text: string, day: number}>} */
    const items = [];
    const seen = new Set();
    const push = (/** @type {{source: string, category: Category, title: string, text: string, day: number}} */ row) => {
        const clean = String(row.text ?? '').trim();
        if (!clean) return;
        if (category && row.category !== category) return;
        const key = clean.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        items.push({ ...row, text: clean });
    };

    for (const entry of chronicleOf(chat)) {
        if (!category && entry.minor) continue;
        push({ source: 'chat', category: entry.category, title: entry.tag, text: entry.text.split('\n')[0], day: 0 });
    }
    for (const d of Array.isArray(deeds) ? deeds : []) {
        if (!d) continue;
        push({ source: 'deed', category: 'mundo', title: 'Hecho', text: String(d.text ?? d), day: Math.max(0, Math.floor(Number(d.day) || 0)) });
    }
    for (const [who, val] of Object.entries(secrets?.known && typeof secrets.known === 'object' ? secrets.known : {})) {
        const secret = String(/** @type {any} */ (val)?.secret ?? '').trim();
        if (secret) push({ source: 'secret', category: 'hilo', title: 'Secreto', text: `${who}: ${secret}`, day: Math.max(0, Math.floor(Number(/** @type {any} */ (val)?.day) || 0)) });
    }
    for (const [place, val] of Object.entries(locationStates && typeof locationStates === 'object' ? locationStates : {})) {
        const id = String(/** @type {any} */ (val)?.id ?? '').trim();
        const reason = String(/** @type {any} */ (val)?.reason ?? '').trim();
        if (id) push({ source: 'state', category: 'mundo', title: 'Cambio', text: `${place}: ${reason || id}`, day: Math.max(0, Math.floor(Number(/** @type {any} */ (val)?.day) || 0)) });
    }
    for (const reading of Array.isArray(worldDraws?.reading) ? worldDraws.reading : []) {
        push({ source: 'draw', category: 'hilo', title: 'Destino', text: String(reading), day: 1 });
    }
    if (hunterState && Number(hunterState.sightings) > 0 && !hunterState.defeated) {
        push({
            source: 'hunter',
            category: 'mundo',
            title: 'Cazador',
            text: `Avistamientos del cazador: ${hunterState.sightings}${hunterState.lastPlace ? ` (último cerca de ${hunterState.lastPlace})` : ''}.`,
            day: Math.max(0, Math.floor(Number(hunterState.lastSeenDay) || 0)),
        });
    }

    const cap = Math.max(1, Math.floor(Number(limit) || 40));
    return items.slice(-cap);
}

/**
 * Lo que dice el botón de una tanda plegada: «y 6 más: combate, pueblo y comercio».
 *
 * @param {{hide: number[], categories: string[]}} fold
 * @returns {string}
 */
export function describeFold(fold) {
    const names = fold.categories.map(c => (CATEGORIES[/** @type {Category} */ (c)] ?? c).toLowerCase());
    return `y ${fold.hide.length} más${names.length > 0 ? `: ${names.join(', ')}` : ''}`;
}
