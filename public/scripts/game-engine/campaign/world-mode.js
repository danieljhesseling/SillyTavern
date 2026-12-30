/**
 * El modo de cada campaña (`guiado` | `semiabierto` | `abierto`).
 *
 * Hasta ahora los interruptores de libertad del juego (`GUIDED_MODE`, `FACTION_WORLD` y
 * `STORY_DEADLINES`) eran globales para toda la aplicación. Este módulo permite que cada campaña
 * declare su modo en `world.mode` (guardado en los metadatos como `worldMode`) sin romper las
 * campañas guiadas existentes: si no dice nada, se juega en `guiado`.
 *
 * - `guiado`: como hoy (1387, prólogo del gremio, experimentales).
 * - `semiabierto`: viaje libre, facciones medidas y plazos opcionales marcados (Strahd y grandes).
 * - `abierto` (alias `sandbox`): libertad total sin plazos del hilo y facciones activas.
 *
 * Puro: sin DOM ni efectos fuera de su propio estado en memoria.
 */

/** @type {readonly ['guiado', 'semiabierto', 'abierto']} */
export const WORLD_MODES = /** @type {const} */ (['guiado', 'semiabierto', 'abierto']);

/** @typedef {'guiado'|'semiabierto'|'abierto'} WorldMode */

/** @type {WorldMode} */
export const DEFAULT_WORLD_MODE = 'guiado';

/**
 * S0.3: interruptor de vista previa para probar campañas guiadas (como Strahd) en modo
 * semiabierto con bots o a mano, sin tocar todavía su paquete publicado.
 */
export const SEMIOPEN_PREVIEW = { on: false };

/** @type {WorldMode} */
let activeWorldMode = DEFAULT_WORLD_MODE;

/**
 * @param {any} value
 * @returns {string}
 */
function fold(value) {
    return String(value ?? '').trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Normaliza un valor de modo a uno de los tres modos válidos (`sandbox` → `abierto`).
 * Cualquier valor vacío o desconocido devuelve `guiado`.
 *
 * @param {any} raw
 * @returns {WorldMode}
 */
export function normalizeWorldMode(raw) {
    const key = fold(raw);
    if (key === 'semiabierto') return 'semiabierto';
    if (key === 'abierto' || key === 'sandbox') return 'abierto';
    return DEFAULT_WORLD_MODE;
}

/**
 * Si el texto recibido representa un modo de campaña válido (incluyendo el alias `sandbox`).
 *
 * @param {any} raw
 * @returns {boolean}
 */
export function isValidWorldMode(raw) {
    const key = fold(raw);
    return key === 'guiado' || key === 'semiabierto' || key === 'abierto' || key === 'sandbox';
}

/**
 * Lee el modo desde los metadatos del mundo (`worldMode`) o desde `world` del paquete (`mode`).
 *
 * @param {any} source
 * @returns {WorldMode}
 */
export function readWorldMode(source) {
    return normalizeWorldMode(source?.worldMode ?? source?.mode);
}

/**
 * Fija el modo activo de la campaña abierta.
 *
 * @param {any} raw
 * @returns {WorldMode}
 */
export function setActiveWorldMode(raw) {
    activeWorldMode = normalizeWorldMode(raw);
    return activeWorldMode;
}

/**
 * Devuelve el modo efectivo de la campaña abierta, teniendo en cuenta `SEMIOPEN_PREVIEW`.
 *
 * @returns {WorldMode}
 */
export function getActiveWorldMode() {
    if (SEMIOPEN_PREVIEW.on === true && activeWorldMode === 'guiado') return 'semiabierto';
    return activeWorldMode;
}

/**
 * Si el modo permite exploración libre (`semiabierto` o `abierto`).
 *
 * @param {any} [mode]
 * @returns {boolean}
 */
export function isFreeWorldMode(mode = getActiveWorldMode()) {
    const m = normalizeWorldMode(mode);
    return m === 'semiabierto' || m === 'abierto';
}

/**
 * Si el modo es mundo abierto / sandbox.
 *
 * @param {any} [mode]
 * @returns {boolean}
 */
export function isOpenWorldMode(mode = getActiveWorldMode()) {
    return normalizeWorldMode(mode) === 'abierto';
}

/**
 * Si el modo aplica el modo guiado (`D-J62`).
 *
 * @param {any} [mode]
 * @returns {boolean}
 */
export function modeAllowsGuided(mode = getActiveWorldMode()) {
    return normalizeWorldMode(mode) === 'guiado';
}

/**
 * Si el modo enciende la simulación de facciones (`FACTION_WORLD`).
 *
 * @param {any} [mode]
 * @returns {boolean}
 */
export function modeAllowsFactions(mode = getActiveWorldMode()) {
    return isFreeWorldMode(mode);
}

/**
 * Si el modo enciende los plazos marcados en los hitos del hilo (`STORY_DEADLINES`).
 * Solo en `semiabierto` (en `abierto` no hay plazos del hilo por defecto).
 *
 * @param {any} [mode]
 * @returns {boolean}
 */
export function modeAllowsDeadlines(mode = getActiveWorldMode()) {
    return normalizeWorldMode(mode) === 'semiabierto';
}
