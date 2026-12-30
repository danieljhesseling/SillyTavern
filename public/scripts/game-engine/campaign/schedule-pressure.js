/**
 * Presión orgánica del tiempo sin plazos rígidos (E9.1 de wiki/gemini/ANALISIS_JUGABILIDAD_CONTENIDO.md).
 *
 * Avisa cuando el reloj importa en lo cotidiano: que al caer la noche cierran la tienda y la
 * herrería, que mañana es el día de descanso, que se acerca una fiesta o que vence la cuenta
 * semanal (y si os falta oro para pagarla).
 *
 * Puro: sin DOM ni estado compartido.
 */

import { normalizeCalendar } from './calendar.js';
import { isRestDay, WEEK_DAYS } from './hours.js';
import { daysUntil } from '../world/festivals.js';

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/**
 * Cuántos días faltan para el próximo día de descanso (el 7, el 14, el 21…). 0 si es hoy.
 *
 * @param {number} day
 * @returns {number}
 */
export function daysUntilRestDay(day) {
    const d = Math.floor(Number(day) || 0);
    if (d <= 0) return WEEK_DAYS;
    const rem = d % WEEK_DAYS;
    return rem === 0 ? 0 : WEEK_DAYS - rem;
}

/**
 * Avisos concisos de la agenda del día para que el jugador note el paso del tiempo.
 *
 * @param {Object} input
 * @param {any} input.calendar
 * @param {string} [input.place]
 * @param {string[]} [input.services]
 * @param {{day: number, name: string}|null} [input.festival]
 * @param {number} [input.billDue]
 * @param {number} [input.bill]
 * @param {number} [input.purse]
 * @returns {{lines: string[], urgent: boolean}}
 */
export function dayAgenda({ calendar, place = '', services = [], festival = null, billDue = 0, bill = 0, purse = 0 }) {
    const cal = normalizeCalendar(calendar);
    const day = Math.max(1, cal.day);
    const slotId = cal.slots[cal.slotIndex]?.id ?? 'morning';
    const hasShops = (Array.isArray(services) ? services : []).some(s => s === 'tienda' || s === 'herreria');
    /** @type {string[]} */
    const lines = [];
    let urgent = false;

    if (hasShops) {
        if (isRestDay(day)) {
            lines.push('Hoy es día de descanso: tienda y herrería cerradas.');
        } else {
            if (slotId === 'afternoon') {
                lines.push('Al caer la noche cerrarán la tienda y la herrería.');
            }
            if (daysUntilRestDay(day) === 1) {
                lines.push('Mañana es día de descanso: la tienda y la herrería cerrarán todo el día.');
            }
        }
    }

    if (festival && text(festival.name)) {
        const left = daysUntil(festival, day);
        const where = text(place) ? ` en ${text(place)}` : '';
        if (left === 0) lines.push(`Hoy se celebra ${text(festival.name)}${where}.`);
        else if (left === 1) lines.push(`Mañana se celebra ${text(festival.name)}${where}.`);
        else if (left === 2) lines.push(`En 2 días se celebra ${text(festival.name)}${where}.`);
    }

    const due = Math.floor(Number(billDue) || 0);
    const amount = Math.max(0, Math.floor(Number(bill) || 0));
    if (due > 0) {
        const left = due - day;
        if (left >= 0 && left <= 2) {
            const when = left === 0 ? 'hoy' : left === 1 ? 'mañana' : `en ${left} días`;
            const gold = amount > 0 ? ` (${amount} de oro)` : '';
            const short = amount > 0 && Math.floor(Number(purse) || 0) < amount;
            if (short) urgent = true;
            lines.push(`La cuenta semanal${gold} vence ${when}${short ? ' y os falta oro' : ''}.`);
        }
    }

    return { lines, urgent };
}
