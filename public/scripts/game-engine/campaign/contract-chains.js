/**
 * Encargos en cadenas de 3–5 pasos (E9.4 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Hasta ahora un encargo del tablón era «ir, pelear y volver». Aquí cada encargo procedural o
 * de PNJ se estructura en 3 pasos (rango D/C) o 4–5 pasos (rango B/A/S):
 *
 * 1. Rastro (`rastro`): seguir pistas o hablar con un testigo.
 * 2. Obstáculo (`obstaculo`): trampa, rodeo o paso forzado antes de llegar.
 * 3. Complicación (`giro`, solo rangos altos): rival, rehén o trato inesperado.
 * 4. Clímax (`climax`): el tablero de combate real, con los bonos ganados antes.
 * 5. Decisión de entrega (`entrega`, rangos A/S): entregar al patrón o aceptar contraoferta.
 *
 * Puro: genera la cadena y avanza su estado. Quien llama tira los dados y guarda.
 */

/**
 * @typedef {Object} ChainOption
 * @property {string} id
 * @property {string} label
 * @property {string} [skill] Clave de `SKILLS` si pide tirada.
 * @property {number} [dc]
 * @property {string} [bonus] Bono que añade si sale bien.
 * @property {string} okLine
 * @property {string} failLine
 */

/**
 * @typedef {Object} ChainStep
 * @property {string} id
 * @property {'choice'|'board'} kind
 * @property {string} title
 * @property {string} text
 * @property {ChainOption[]} options
 */

/**
 * @typedef {Object} ChainState
 * @property {string} contractId
 * @property {string} title
 * @property {ChainStep[]} steps
 * @property {number} index
 * @property {string[]} bonuses
 * @property {string[]} log
 * @property {boolean} done
 */

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {any[]} */
const list = (value) => (Array.isArray(value) ? value : []);

/**
 * Construye una cadena de 3 a 5 pasos para un encargo según su rango.
 *
 * @param {Object} input
 * @param {any} input.contract
 * @param {string[]} [input.places]
 * @param {Array<{name?: string}>} [input.npcs]
 * @param {() => number} [input.random]
 * @returns {{contractId: string, title: string, steps: ChainStep[]}}
 */
export function buildContractChain({ contract, places = [], npcs = [], random = Math.random }) {
    const rng = typeof random === 'function' ? random : () => 0.5;
    const contractId = text(contract?.id) || 'encargo';
    const title = text(contract?.title) || 'Encargo';
    const rank = text(contract?.rank).toUpperCase() || 'D';
    const place = text(contract?.locationName) || text(places[0]) || 'las afueras';
    const patron = text(contract?.patron) || 'quien paga';
    const witness = list(npcs).find(n => text(n?.name) && text(n.name).toLowerCase() !== patron.toLowerCase())?.name
        || 'un testigo local';
    const baseDc = rank === 'S' ? 16 : rank === 'A' ? 15 : rank === 'B' ? 14 : rank === 'C' ? 13 : 12;

    /** @type {ChainStep[]} */
    const steps = [
        {
            id: 'rastro',
            kind: 'choice',
            title: 'Seguir el rastro',
            text: `Antes de entrar en ${place}, toca localizar el rastro real del encargo.`,
            options: [
                {
                    id: 'rastrear',
                    label: `Rastrear la zona (Supervivencia, CD ${baseDc})`,
                    skill: 'survival',
                    dc: baseDc,
                    bonus: 'emboscada',
                    okLine: 'Encontráis huellas frescas y un ángulo de entrada despejado: llegáis con ventaja.',
                    failLine: 'El rastro se confunde entre el barro; perdéis tiempo pero alcanzáis el sitio.',
                },
                {
                    id: 'preguntar',
                    label: `Interrogar a ${witness} (Investigación, CD ${baseDc})`,
                    skill: 'investigation',
                    dc: baseDc,
                    bonus: 'intel',
                    okLine: `${witness} aporta un detalle clave sobre cuántos son y dónde esperan (+15 oro extra en botín).`,
                    failLine: `${witness} apenas recuerda detalles útiles; tendréis que fiaros de vuestros ojos.`,
                },
            ],
        },
        {
            id: 'obstaculo',
            kind: 'choice',
            title: 'Obstáculo en el camino',
            text: `El acceso a ${place} está vigilado o sembrado de trampas.`,
            options: [
                {
                    id: 'desarmar',
                    label: `Sortear la trampa (Juego de manos, CD ${baseDc})`,
                    skill: 'sleight',
                    dc: baseDc,
                    bonus: 'sigilo',
                    okLine: 'Desarmáis el paso sin hacer ruido y conserváis la sorpresa.',
                    failLine: 'Salta una alarma improvisada; adentro sabrán que llegáis.',
                },
                {
                    id: 'rodear',
                    label: 'Dar un rodeo cuidadoso (sin tirada)',
                    bonus: 'rodeo',
                    okLine: 'Entráis por un sendero apartado, a salvo de la trampa.',
                    failLine: '',
                },
            ],
        },
    ];

    // Rangos B, A y S añaden un giro con dilema social.
    if (rank === 'B' || rank === 'A' || rank === 'S') {
        steps.push({
            id: 'giro',
            kind: 'choice',
            title: 'Complicación inesperada',
            text: `A mitad de camino a ${place}, alguien intenta adelantarse o sacar tajada del mismo asunto.`,
            options: [
                {
                    id: 'parlamentar',
                    label: `Negociar una tregua (Persuasión, CD ${baseDc + 1})`,
                    skill: 'persuasion',
                    dc: baseDc + 1,
                    bonus: 'recompensa_extra',
                    okLine: 'Llegáis a un acuerdo y os ceden información y una parte de la paga (+25 oro).',
                    failLine: 'No hay trato: se apartan de mala gana pero no os frenan.',
                },
                {
                    id: 'intimidar',
                    label: `Apartarlos a la fuerza (Intimidación, CD ${baseDc})`,
                    skill: 'intimidation',
                    dc: baseDc,
                    bonus: 'fama',
                    okLine: 'Se retiran en silencio; vuestro nombre sonará más fuerte en la comarca.',
                    failLine: 'Se burlan y os retrasan unos minutos antes de desaparecer.',
                },
            ],
        });
    }

    steps.push({
        id: 'climax',
        kind: 'board',
        title: 'El enfrentamiento',
        text: `Todo está listo en ${place}. Entra en el tablero para resolver «${title}».`,
        options: [],
    });

    // Rangos A y S añaden una decisión moral de entrega (5 pasos en total).
    if (rank === 'A' || rank === 'S' || (rank === 'B' && rng() < 0.35)) {
        steps.push({
            id: 'entrega',
            kind: 'choice',
            title: 'Decisión de entrega',
            text: `Cumplido el trabajo, recibís una contraoferta antes de rendir cuentas a ${patron}.`,
            options: [
                {
                    id: 'patron',
                    label: `Cumplir con ${patron} (reputación y fama)`,
                    bonus: 'fama',
                    okLine: `Cumplís vuestra palabra con ${patron}: la reputación del grupo sube.`,
                    failLine: '',
                },
                {
                    id: 'contraoferta',
                    label: 'Aceptar la contraoferta (+40 oro extra)',
                    bonus: 'botin_extra',
                    okLine: 'Os guardáis una buena suma extra, aunque algunos mirarán con recelo.',
                    failLine: '',
                },
            ],
        });
    }

    return { contractId, title, steps };
}

/**
 * Arranca el estado jugable de una cadena recién creada.
 *
 * @param {{contractId: string, title: string, steps: ChainStep[]}} chain
 * @returns {ChainState}
 */
export function startChain(chain) {
    return {
        contractId: text(chain?.contractId),
        title: text(chain?.title),
        steps: list(chain?.steps),
        index: 0,
        bonuses: [],
        log: [],
        done: list(chain?.steps).length === 0,
    };
}

/**
 * Lee y valida con tolerancia una cadena guardada en metadatos.
 *
 * @param {any} raw
 * @returns {ChainState|null}
 */
export function readChain(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.steps) || raw.steps.length === 0) return null;
    const index = Math.max(0, Math.min(raw.steps.length, Math.floor(Number(raw.index) || 0)));
    return {
        contractId: text(raw.contractId),
        title: text(raw.title),
        steps: raw.steps,
        index,
        bonuses: list(raw.bonuses).map(text).filter(Boolean),
        log: list(raw.log).map(text).filter(Boolean),
        done: Boolean(raw.done) || index >= raw.steps.length,
    };
}

/**
 * Paso actual de la cadena, o `null` si ya terminó.
 *
 * @param {ChainState|null} state
 * @returns {ChainStep|null}
 */
export function currentChainStep(state) {
    if (!state || state.done) return null;
    return state.steps[state.index] ?? null;
}

/**
 * Si la cadena ya ha llegado al tablero de combate (`climax`).
 *
 * @param {ChainState|null} state
 * @returns {boolean}
 */
export function isChainReadyForBoard(state) {
    return currentChainStep(state)?.kind === 'board';
}

/**
 * Resuelve el paso actual y avanza la cadena.
 *
 * @param {ChainState} state
 * @param {{optionId: string, success?: boolean}} input
 * @returns {{state: ChainState, outcome: 'ok'|'fail', line: string, readyForBoard: boolean, finished: boolean}}
 */
export function resolveChainStep(state, { optionId, success = true }) {
    const step = currentChainStep(state);
    if (!step) {
        return { state, outcome: 'ok', line: '', readyForBoard: false, finished: true };
    }
    const option = step.options.find(o => o.id === optionId) ?? step.options[0];
    const ok = !option?.skill || Boolean(success);
    const line = option ? (ok ? option.okLine : (option.failLine || option.okLine)) : '';
    const bonuses = [...state.bonuses];
    if (ok && option?.bonus && !bonuses.includes(option.bonus)) bonuses.push(option.bonus);
    const nextIndex = state.index + 1;
    const finished = nextIndex >= state.steps.length;
    const next = {
        ...state,
        index: nextIndex,
        bonuses,
        log: line ? [...state.log, line] : [...state.log],
        done: finished,
    };
    return {
        state: next,
        outcome: ok ? 'ok' : 'fail',
        line,
        readyForBoard: isChainReadyForBoard(next),
        finished,
    };
}

/**
 * Resumen breve del progreso para la UI (`Paso 2 de 4: Obstáculo en el camino`).
 *
 * @param {ChainState|null} state
 * @returns {string}
 */
export function chainSummary(state) {
    const step = currentChainStep(state);
    if (!state || !step) return '';
    return `Paso ${state.index + 1}/${state.steps.length}: ${step.title}`;
}

/**
 * Calcula los bonos finales acumulados al entregar el encargo.
 *
 * @param {ChainState|null} state
 * @returns {{extraGold: number, extraFame: number}}
 */
export function chainBonusTotals(state) {
    const bonuses = new Set(list(state?.bonuses).map(text));
    let extraGold = 0;
    let extraFame = 0;
    if (bonuses.has('intel')) extraGold += 15;
    if (bonuses.has('recompensa_extra')) extraGold += 25;
    if (bonuses.has('botin_extra')) extraGold += 40;
    if (bonuses.has('fama')) extraFame += 1;
    return { extraGold, extraFame };
}
