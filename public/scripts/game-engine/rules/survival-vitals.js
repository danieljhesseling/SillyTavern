/**
 * Vitales y termorregulación estilo Ark / Palworld (`survival-vitals.js`).
 *
 * Extiende `rules/needs.js` sin modificarlo: añade barras claras 0–100 (Saciedad, Hidratación,
 * Descanso), temperatura efectiva en °C (bioma + estación + franja + clima + equipo +
 * estaciones de campamento + buffos de comida) y alertas visuales.
 *
 * Puro: sin DOM ni guardado.
 */

import { readNeeds } from './needs.js';

/** Bandas térmicas con su efecto sobre hambre, sed y daño por exposición. */
export const THERMAL_BANDS = [
    { id: 'hipotermia', max: -0.01, label: 'Hipotermia', icon: 'fa-snowflake', color: '#60a5fa', hungerRate: 1.9, thirstRate: 0.9, damagePerSlot: 3, hint: 'Enciende una hoguera, refúgiate o viste abrigo de pieles.' },
    { id: 'frio', max: 8, label: 'Frío', icon: 'fa-temperature-low', color: '#93c5fd', hungerRate: 1.4, thirstRate: 1.0, damagePerSlot: 0, hint: 'El frío gasta más comida. Un guiso caliente o una capa ayudan.' },
    { id: 'templado', max: 28, label: 'Templado', icon: 'fa-temperature-half', color: '#86efac', hungerRate: 1.0, thirstRate: 1.0, damagePerSlot: 0, hint: 'Clima agradable para viajar y trabajar.' },
    { id: 'calor', max: 36, label: 'Calor', icon: 'fa-temperature-high', color: '#fbbf24', hungerRate: 0.95, thirstRate: 1.5, damagePerSlot: 0, hint: 'El calor gasta más agua. Bebe infusiones o usa lino fresco.' },
    { id: 'insolacion', max: 999, label: 'Insolación', icon: 'fa-sun', color: '#f87171', hungerRate: 0.9, thirstRate: 2.1, damagePerSlot: 3, hint: 'Busca sombra, agua o ropa fresca antes de caer.' },
];

/** Temperatura base en °C por bioma. */
export const BIOME_BASE_TEMP = {
    nieve: -8,
    hielo: -12,
    tundra: -6,
    montana: 4,
    cueva: 10,
    mazmorra: 11,
    pantano: 16,
    bosque: 17,
    costa: 19,
    rio: 18,
    exterior: 18,
    pradera: 19,
    ciudad: 19,
    aldea: 18,
    desierto: 34,
    volcan: 38,
};

/** Variación térmica por estación del año. */
export const SEASON_TEMP_DELTA = {
    invierno: -12,
    otono: -3,
    primavera: 0,
    verano: 8,
};

/** Variación térmica por franja del día. */
export const SLOT_TEMP_DELTA = {
    manana: -2,
    tarde: 3,
    noche: -10,
};

/** Variación térmica por clima actual. */
export const WEATHER_TEMP_DELTA = {
    ventisca: -12,
    nieve: -9,
    tormenta: -5,
    lluvia: -4,
    niebla: -3,
    nublado: -1,
    despejado: 1,
    calor: 8,
    ola: 12,
};

/** @param {any} value @returns {string} */
const norm = (value) => String(value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** @param {number} value @param {number} min @param {number} max */
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * @typedef {Object} SurvivalBuff
 * @property {string} id
 * @property {string} label
 * @property {number} slotsLeft
 * @property {number} [coldResist]
 * @property {number} [heatResist]
 * @property {number} [saveBonus]
 * @property {number} [speedBonus]
 * @property {number} [survivalBonus]
 */

/**
 * @typedef {Object} MemberVitals
 * @property {number} hunger 0–100 (100 saciado, 0 famélico).
 * @property {number} thirst 0–100 (100 hidratado, 0 deshidratado).
 * @property {number} sleep 0–100 (100 descansado, 0 agotado).
 * @property {number} warmth Temperatura efectiva en °C.
 * @property {'hipotermia'|'frio'|'templado'|'calor'|'insolacion'} thermalBand
 * @property {SurvivalBuff[]} buffs
 */

/**
 * Devuelve la banda térmica correspondiente a una temperatura en °C.
 *
 * @param {number} tempC
 */
export function thermalBandFor(tempC) {
    const t = Number(tempC) || 0;
    return THERMAL_BANDS.find(b => t <= b.max) ?? THERMAL_BANDS[THERMAL_BANDS.length - 1];
}

/**
 * Crea o normaliza los vitales de un miembro, coherentes con `member.needs` si no existían.
 *
 * @param {any} member
 * @param {any} [raw]
 * @returns {MemberVitals}
 */
export function defaultMemberVitals(member = null, raw = null) {
    if (raw && typeof raw === 'object') {
        const warmth = Number.isFinite(Number(raw.warmth)) ? Number(raw.warmth) : 18;
        const band = thermalBandFor(warmth);
        return {
            hunger: clamp(Number.isFinite(Number(raw.hunger)) ? Number(raw.hunger) : 100, 0, 100),
            thirst: clamp(Number.isFinite(Number(raw.thirst)) ? Number(raw.thirst) : 100, 0, 100),
            sleep: clamp(Number.isFinite(Number(raw.sleep)) ? Number(raw.sleep) : 100, 0, 100),
            warmth,
            thermalBand: /** @type {MemberVitals['thermalBand']} */ (band.id),
            buffs: Array.isArray(raw.buffs)
                ? raw.buffs.filter((/** @type {any} */ b) => b && b.id && Number(b.slotsLeft) > 0).map((/** @type {any} */ b) => ({ ...b }))
                : [],
        };
    }
    const needs = readNeeds(member);
    const hunger = clamp(Math.round(100 - (needs.hunger / 72) * 80), 5, 100);
    const thirst = clamp(Math.round(100 - (needs.thirst / 24) * 80), 5, 100);
    const sleep = clamp(Math.round(100 - (needs.rest / 24) * 80), 5, 100);
    return {
        hunger,
        thirst,
        sleep,
        warmth: 18,
        thermalBand: 'templado',
        buffs: [],
    };
}

/**
 * Calcula la resistencia térmica y bono de sueño aportados por el equipo del miembro.
 *
 * @param {any} member
 * @returns {{coldResist: number, heatResist: number, sleepBonus: number, labels: string[]}}
 */
export function gearThermalBonus(member) {
    let coldResist = 0;
    let heatResist = 0;
    let sleepBonus = 0;
    /** @type {string[]} */
    const labels = [];
    const items = Array.isArray(member?.items) ? member.items : [];
    for (const item of items) {
        const name = norm(item?.name);
        if (!name) continue;
        if (/capa termica maestra/.test(name)) { coldResist += 18; heatResist += 8; labels.push(String(item.name)); }
        else if (/abrigo de pieles gruesas/.test(name)) { coldResist += 14; labels.push(String(item.name)); }
        else if (/capa de pieles|pelliza/.test(name)) { coldResist += 8; labels.push(String(item.name)); }
        else if (/tunica fresca de lino|ropa ligera/.test(name)) { heatResist += 10; labels.push(String(item.name)); }
        else if (/lampara de aceite|antorcha/.test(name)) { coldResist += 4; labels.push(String(item.name)); }
        else if (/saco de dormir|manta/.test(name)) { coldResist += 4; sleepBonus += 20; labels.push(String(item.name)); }
    }
    return { coldResist, heatResist, sleepBonus, labels: [...new Set(labels)] };
}

/**
 * Calcula la temperatura ambiente y la temperatura efectiva para un miembro.
 *
 * @param {Object} [input]
 * @param {string} [input.biome]
 * @param {string} [input.season]
 * @param {string} [input.slot]
 * @param {string} [input.weather]
 * @param {boolean} [input.sheltered]
 * @param {string[]} [input.campStations]
 * @param {any} [input.member]
 * @param {SurvivalBuff[]} [input.buffs]
 */
export function computeTemperature({
    biome = 'exterior', season = 'primavera', slot = 'manana', weather = 'despejado',
    sheltered = false, campStations = [], member = null, buffs = [],
} = {}) {
    const bKey = Object.keys(BIOME_BASE_TEMP).find(k => norm(biome).includes(k)) ?? 'exterior';
    const sKey = Object.keys(SEASON_TEMP_DELTA).find(k => norm(season).includes(k)) ?? 'primavera';
    const slKey = norm(slot).includes('noche') ? 'noche' : norm(slot).includes('tarde') ? 'tarde' : 'manana';
    const wKey = Object.keys(WEATHER_TEMP_DELTA).find(k => norm(weather).includes(k)) ?? 'despejado';

    const base = BIOME_BASE_TEMP[/** @type {keyof typeof BIOME_BASE_TEMP} */ (bKey)];
    const sDelta = SEASON_TEMP_DELTA[/** @type {keyof typeof SEASON_TEMP_DELTA} */ (sKey)];
    const slDelta = SLOT_TEMP_DELTA[/** @type {keyof typeof SLOT_TEMP_DELTA} */ (slKey)];
    const wDelta = WEATHER_TEMP_DELTA[/** @type {keyof typeof WEATHER_TEMP_DELTA} */ (wKey)];

    let ambientC = base + sDelta + slDelta + wDelta;
    /** @type {string[]} */
    const parts = [`${bKey} ${base}°`, `${sKey} ${sDelta >= 0 ? '+' : ''}${sDelta}°`, `${slKey} ${slDelta >= 0 ? '+' : ''}${slDelta}°`, `${wKey} ${wDelta >= 0 ? '+' : ''}${wDelta}°`];

    const stations = Array.isArray(campStations) ? campStations : [];
    let campBonus = 0;
    if (stations.includes('hoguera') && ambientC < 22) campBonus += 12;
    if (stations.includes('refugio')) campBonus += ambientC < 16 ? 10 : ambientC > 28 ? -6 : 0;
    if (stations.includes('forja') && ambientC < 22) campBonus += 6;
    if (sheltered && ambientC < 16) campBonus += 8;
    if (sheltered && ambientC > 28) campBonus -= 8;

    const gear = gearThermalBonus(member);
    let buffCold = 0;
    let buffHeat = 0;
    for (const buff of Array.isArray(buffs) ? buffs : []) {
        buffCold += Number(buff?.coldResist) || 0;
        buffHeat += Number(buff?.heatResist) || 0;
    }

    ambientC = clamp(Math.round(ambientC), -25, 50);
    let effectiveC = ambientC + campBonus;
    if (effectiveC < 14) {
        effectiveC = Math.min(18, effectiveC + gear.coldResist + buffCold);
    } else if (effectiveC > 26) {
        effectiveC = Math.max(20, effectiveC - gear.heatResist - buffHeat);
    }
    effectiveC = clamp(Math.round(effectiveC), -25, 50);
    const band = thermalBandFor(effectiveC);

    if (campBonus !== 0) parts.push(`campamento/refugio ${campBonus >= 0 ? '+' : ''}${campBonus}°`);
    if (gear.coldResist && ambientC < 14) parts.push(`equipo +${gear.coldResist}°`);
    if (gear.heatResist && ambientC > 26) parts.push(`equipo -${gear.heatResist}°`);
    if (buffCold && ambientC < 14) parts.push(`comida +${buffCold}°`);
    if (buffHeat && ambientC > 26) parts.push(`comida -${buffHeat}°`);

    return { ambientC, effectiveC, band, detail: parts.join(' · ') };
}

/**
 * Avanza los vitales unas horas (gasto de hambre, sed, sueño y exposición térmica).
 *
 * @param {Object} input
 * @param {any} input.vitals
 * @param {number} input.hours
 * @param {string} [input.biome]
 * @param {string} [input.season]
 * @param {string} [input.slot]
 * @param {string} [input.weather]
 * @param {boolean} [input.sheltered]
 * @param {string[]} [input.campStations]
 * @param {any} [input.member]
 */
export function tickVitals({
    vitals, hours = 8, biome = 'exterior', season = 'primavera', slot = 'manana', weather = 'despejado',
    sheltered = false, campStations = [], member = null,
}) {
    const cur = defaultMemberVitals(member, vitals);
    const h = Math.max(0, Number(hours) || 0);
    const slots = Math.max(1, Math.round(h / 8) || 1);
    const temp = computeTemperature({ biome, season, slot, weather, sheltered, campStations, member, buffs: cur.buffs });

    const hungerLoss = (h * 1.45) * temp.band.hungerRate;
    const thirstLoss = (h * 2.35) * temp.band.thirstRate;
    const sleepLoss = (h * 2.15) * (sheltered ? 0.75 : 1.0);

    const nextBuffs = cur.buffs
        .map(b => ({ ...b, slotsLeft: Math.max(0, (Number(b.slotsLeft) || 1) - slots) }))
        .filter(b => b.slotsLeft > 0);

    /** @type {MemberVitals} */
    const next = {
        hunger: clamp(Math.round(cur.hunger - hungerLoss), 0, 100),
        thirst: clamp(Math.round(cur.thirst - thirstLoss), 0, 100),
        sleep: clamp(Math.round(cur.sleep - sleepLoss), 0, 100),
        warmth: temp.effectiveC,
        thermalBand: /** @type {MemberVitals['thermalBand']} */ (temp.band.id),
        buffs: nextBuffs,
    };

    const name = String(member?.name || 'Alguien');
    /** @type {string[]} */
    const alerts = [];
    /** @type {string[]} */
    const damageCauses = [];

    const thermalDamage = (sheltered && (campStations.includes('refugio') || sheltered))
        ? 0
        : (temp.band.damagePerSlot * Math.max(1, Math.round(h / 6)));
    if (thermalDamage > 0) {
        damageCauses.push(temp.band.id === 'hipotermia' ? 'hipotermia' : 'golpe de calor');
    }

    const starvationDamage = next.hunger <= 0 ? 2 * Math.max(1, Math.round(h / 4)) : 0;
    if (starvationDamage > 0) {
        damageCauses.push('inanición');
        alerts.push(`${name} sufre inanición (-${starvationDamage} PG).`);
    }

    const dehydrationDamage = next.thirst <= 0 ? 3 * Math.max(1, Math.round(h / 4)) : 0;
    if (dehydrationDamage > 0) {
        damageCauses.push('deshidratación');
        alerts.push(`${name} sufre deshidratación severa (-${dehydrationDamage} PG).`);
    }

    const damage = thermalDamage + starvationDamage + dehydrationDamage;

    if (temp.band.id === 'hipotermia') alerts.push(`${name} sufre hipotermia (${temp.effectiveC} °C).`);
    if (temp.band.id === 'insolacion') alerts.push(`${name} sufre insolación (${temp.effectiveC} °C).`);
    if (next.thirst > 0 && next.thirst <= 20) alerts.push(`${name} está deshidratado (${next.thirst}%).`);
    if (next.hunger > 0 && next.hunger <= 20) alerts.push(`${name} pasa hambre (${next.hunger}%).`);
    if (next.sleep <= 20) alerts.push(`${name} se cae de sueño (${next.sleep}%).`);

    return {
        vitals: next,
        damage,
        damageCauses,
        alerts,
        temperature: temp,
        needsPatch: {
            hunger: Math.round((100 - next.hunger) * 0.9),
            thirst: Math.round((100 - next.thirst) * 0.4),
            rest: Math.round((100 - next.sleep) * 0.4),
        },
    };
}

/**
 * Aplica una comida, bebida o tónico a los vitales del personaje.
 *
 * @param {{vitals: any, meal: any, member?: any}} input
 */
export function applyConsumableVitals({ vitals, meal, member = null }) {
    const cur = defaultMemberVitals(member, vitals);
    const next = {
        ...cur,
        hunger: clamp(cur.hunger + (Number(meal?.hunger) || 0), 0, 100),
        thirst: clamp(cur.thirst + (Number(meal?.thirst) || 0), 0, 100),
        sleep: clamp(cur.sleep + (Number(meal?.sleep) || 0), 0, 100),
        buffs: [...cur.buffs],
    };
    if (meal?.buff && meal.buff.id) {
        next.buffs = next.buffs.filter(b => b.id !== meal.buff.id);
        next.buffs.push({ ...meal.buff });
    }
    const hpGain = Math.max(0, Math.floor(Number(meal?.heal) || 0));
    const tempHpGain = Math.max(0, Math.floor(Number(meal?.tempHp) || 0));
    /** @type {string[]} */
    const lines = [];
    if (meal?.hunger) lines.push(`+${meal.hunger} saciedad`);
    if (meal?.thirst) lines.push(`+${meal.thirst} hidratación`);
    if (meal?.sleep) lines.push(`+${meal.sleep} descanso`);
    if (hpGain) lines.push(`+${hpGain} PG`);
    if (tempHpGain) lines.push(`+${tempHpGain} PG temp`);
    if (meal?.buff?.label) lines.push(`Efecto: ${meal.buff.label}`);
    return { vitals: next, hpGain, tempHpGain, lines };
}

/**
 * Recupera sueño y fatiga al dormir.
 *
 * @param {{vitals: any, hours?: number, sheltered?: boolean, campStations?: string[], member?: any}} input
 */
export function applySleepRecovery({ vitals, hours = 8, sheltered = false, campStations = [], member = null }) {
    const cur = defaultMemberVitals(member, vitals);
    const gear = gearThermalBonus(member);
    const mult = 1 + (sheltered ? 0.2 : 0) + (campStations.includes('refugio') ? 0.25 : 0) + (gear.sleepBonus / 100);
    const gain = Math.round(Math.max(1, hours) * 9.5 * mult);
    const next = { ...cur, sleep: clamp(cur.sleep + gain, 0, 100) };
    const recovered = next.sleep - cur.sleep;
    return {
        vitals: next,
        recovered,
        line: `Descanso recuperado: +${recovered}% (${next.sleep}%).`,
    };
}

/**
 * Resume el nivel de alerta de supervivencia del grupo para mostrarlo en la barra superior.
 *
 * @param {Record<string, MemberVitals>} vitalsMap
 * @returns {{level: 'critico'|'aviso'|'ok', label: string, tempC: number, band: string}}
 */
export function survivalAlertLevel(vitalsMap) {
    const list = Object.values(vitalsMap ?? {}).filter(Boolean);
    if (list.length === 0) return { level: 'ok', label: 'Estable', tempC: 18, band: 'templado' };
    const tempC = Math.round(list[0].warmth ?? 18);
    const band = String(list[0].thermalBand || 'templado');

    const critical = list.some(v => v.hunger <= 20 || v.thirst <= 20 || v.sleep <= 15 || v.thermalBand === 'hipotermia' || v.thermalBand === 'insolacion');
    if (critical) return { level: 'critico', label: 'Alerta de supervivencia', tempC, band };
    const warning = list.some(v => v.hunger <= 45 || v.thirst <= 45 || v.sleep <= 35 || v.thermalBand === 'frio' || v.thermalBand === 'calor');
    if (warning) return { level: 'aviso', label: 'Conviene comer, beber o abrigarse', tempC, band };
    return { level: 'ok', label: 'Estable', tempC, band };
}
