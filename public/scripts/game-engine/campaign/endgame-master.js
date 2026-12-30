/**
 * Endgame Infinito, Caza Élite (Witcher) y New Game+ (Pilar M8 · `endgame-master.js`).
 *
 * Tres sistemas puros de post-campaña y rejugabilidad:
 * - **M8.1 · Torre del Abismo:** pisos procedurales infinitos con modificadores y jefe cada 5 pisos.
 * - **M8.2 · Contratos de caza élite:** 6 alfas con ciclo de 4 fases (`rastreo → estudio → preparacion → guarida`).
 * - **M8.3 · New Game+ y modos de dificultad:** legado de equipo, título y crónica exportable.
 *
 * Puro: sin DOM ni E/S.
 */

import { createSeededRandom } from '../combat/seeded-random.js';

/** M8.1 · 6 modificadores de sala para la Torre del Abismo. */
export const ABYSS_MODIFIERS = Object.freeze([
    { id: 'oscuridad_profunda', label: 'Oscuridad profunda', effect: 'Visión reducida; ataques a distancia con -1.' },
    { id: 'lluvia_ceniza', label: 'Lluvia de ceniza', effect: 'El terreno arde al inicio de cada 2.ª ronda.' },
    { id: 'eco_arcano', label: 'Eco arcano', effect: 'Los conjuros de daño ganan +2 al daño.' },
    { id: 'gravedad_plomo', label: 'Gravedad de plomo', effect: 'El movimiento táctico se reduce en 1 casilla.' },
    { id: 'frenesi_sangre', label: 'Frenesí de sangre', effect: 'Enemigos bajo 50 % PG ganan +2 al ataque.' },
    { id: 'bendicion_alba', label: 'Bendición del alba', effect: 'Las curaciones restauran +3 PG adicionales.' },
]);

/** M8.2 · 6 contratos de caza élite en 4 fases (estilo Witcher). */
export const ELITE_HUNTS = Object.freeze({
    leshen_antiguo: {
        id: 'leshen_antiguo',
        label: 'Leshen de las Raíces Negras',
        biome: 'bosque',
        cr: 9,
        weakness: 'fuego',
        oil: 'aceite_relicto',
        trap: 'trampa_igneo',
        meal: 'estofado_caza',
        trophy: 'Cornamenta del Leshen (+1 Naturaleza y +5 PG máx.)',
        setId: 'cazador_nocturno',
    },
    grifo_carmes: {
        id: 'grifo_carmes',
        label: 'Grifo Carmesí de la Riscos',
        biome: 'montana',
        cr: 10,
        weakness: 'electrico',
        oil: 'aceite_hibrido',
        trap: 'red_lastrada',
        meal: 'caldo_setas',
        trophy: 'Pluma maestra (+10 ft velocidad en primer turno)',
        setId: 'viento_cumbre',
    },
    wyvern_pantano: {
        id: 'wyvern_pantano',
        label: 'Wyvern Pútrido de la Ciénaga',
        biome: 'pantano',
        cr: 11,
        weakness: 'frio',
        oil: 'aceite_draconido',
        trap: 'cebo_veneno',
        meal: 'sopa_bayas',
        trophy: 'Glándula ácida (resistencia a veneno)',
        setId: 'cienaga_eterna',
    },
    behemot_hielo: {
        id: 'behemot_hielo',
        label: 'Behemot del Ventisquero',
        biome: 'nieve',
        cr: 13,
        weakness: 'fuego',
        oil: 'aceite_bestias',
        trap: 'malla_acero',
        meal: 'estofado_caza',
        trophy: 'Colmillo boreal (+8 °C frío)',
        setId: 'escarcha_ancestral',
    },
    espectro_cripta: {
        id: 'espectro_cripta',
        label: 'Dama Pálida de la Cripta',
        biome: 'cripta',
        cr: 12,
        weakness: 'radiante',
        oil: 'aceite_espectros',
        trap: 'circulo_sal',
        meal: 'caldo_setas',
        trophy: 'Linterna espectral (detecta invisibles cerca)',
        setId: 'alba_plateada',
    },
    dragon_ceniza: {
        id: 'dragon_ceniza',
        label: 'Sierpe de Ceniza Antigua',
        biome: 'ruina',
        cr: 16,
        weakness: 'frio',
        oil: 'aceite_draconido',
        trap: 'arpón_runico',
        meal: 'estofado_caza',
        trophy: 'Escama de ceniza (+1 CA y resistencia a fuego)',
        setId: 'legado_dragon',
    },
});

const HUNT_PHASES = ['rastreo', 'estudio', 'preparacion', 'guarida', 'completada'];

/** M8.3 · Modos de dificultad para New Game+ y partidas de reto. */
export const DIFFICULTY_MODES = Object.freeze({
    estandar: { id: 'estandar', label: 'Estándar', enemyHpMult: 1.0, enemyDmgMult: 1.0, lootMult: 1.0, ironman: false, gearWear: false },
    veterano: { id: 'veterano', label: 'Veterano', enemyHpMult: 1.25, enemyDmgMult: 1.15, lootMult: 1.2, ironman: false, gearWear: true },
    honor: { id: 'honor', label: 'Honor', enemyHpMult: 1.4, enemyDmgMult: 1.25, lootMult: 1.35, ironman: true, gearWear: true },
    leyenda: { id: 'leyenda', label: 'Leyenda', enemyHpMult: 1.65, enemyDmgMult: 1.4, lootMult: 1.6, ironman: true, gearWear: true },
});

/**
 * M8.1 · Genera un piso determinista de la Torre del Abismo.
 *
 * @param {{floor: number, seed?: string|number}} input
 */
export function generateAbyssFloor({ floor, seed = 'abismo' }) {
    const num = Math.max(1, Math.floor(Number(floor) || 1));
    const rng = createSeededRandom(`${seed}-floor-${num}`);
    const isBossFloor = num % 5 === 0;
    const cr = Math.min(20, Math.max(1, Math.floor(1 + num * 0.75 + (isBossFloor ? 2 : 0))));
    const modIndex = Math.floor(rng() * ABYSS_MODIFIERS.length);
    const modifier = ABYSS_MODIFIERS[modIndex];
    const secondMod = isBossFloor ? ABYSS_MODIFIERS[(modIndex + 1 + Math.floor(rng() * (ABYSS_MODIFIERS.length - 1))) % ABYSS_MODIFIERS.length] : null;
    const rarity = num >= 20 ? 'legendario' : num >= 12 ? 'muy_raro' : num >= 6 ? 'raro' : 'poco_comun';
    return {
        floor: num,
        cr,
        isBossFloor,
        enemyCount: isBossFloor ? 1 : 2 + Math.floor(rng() * 3),
        modifiers: secondMod ? [modifier, secondMod] : [modifier],
        lootRarity: rarity,
        goldReward: Math.round(60 * num * (isBossFloor ? 2 : 1)),
    };
}

/**
 * Registra un piso superado de la Torre del Abismo en el salón/crónica.
 *
 * @param {any} hall
 * @param {{floor: number, partyNames?: string[], day?: number}} record
 */
export function recordAbyssFloor(hall, { floor, partyNames = [], day = 1 }) {
    const base = hall && typeof hall === 'object' ? { ...hall } : {};
    const num = Math.max(1, Math.floor(Number(floor) || 1));
    const prevBest = Math.max(0, Math.floor(Number(base.abyssBestFloor) || 0));
    const history = Array.isArray(base.abyssHistory) ? [...base.abyssHistory] : [];
    const entry = {
        floor: num,
        partyNames: Array.isArray(partyNames) ? partyNames.map(String).filter(Boolean) : [],
        day: Math.max(1, Math.floor(Number(day) || 1)),
    };
    history.push(entry);
    return {
        ...base,
        abyssBestFloor: Math.max(prevBest, num),
        abyssHistory: history.slice(-50),
    };
}

/**
 * M8.2 · Inicia un contrato de caza élite en fase `rastreo`.
 *
 * @param {string} huntId
 */
export function startEliteHunt(huntId) {
    const hunt = ELITE_HUNTS[/** @type {keyof typeof ELITE_HUNTS} */ (huntId)];
    if (!hunt) return { ok: false, line: `Contrato de caza desconocido: ${huntId}.` };
    return {
        ok: true,
        hunt: {
            ...hunt,
            phase: 'rastreo',
            phaseIndex: 0,
            prepared: { oil: false, trap: false, meal: false },
            attackBonus: 0,
            damageBonus: 0,
        },
        line: `Rastro abierto para ${hunt.label} (CR ${hunt.cr}, ${hunt.biome}).`,
    };
}

/**
 * Avanza un contrato de caza por las fases `rastreo → estudio → preparacion → guarida → completada`.
 *
 * @param {any} huntState
 * @param {{preparedOil?: boolean, preparedTrap?: boolean, preparedMeal?: boolean}} [prep]
 */
export function advanceEliteHunt(huntState, prep = {}) {
    if (!huntState || typeof huntState !== 'object') {
        return { ok: false, hunt: huntState, line: 'No hay contrato activo.' };
    }
    const idx = Math.max(0, HUNT_PHASES.indexOf(String(huntState.phase || 'rastreo')));
    if (idx >= HUNT_PHASES.length - 1) {
        return { ok: true, hunt: huntState, line: `Contrato de ${huntState.label} ya completado.` };
    }
    const prepared = {
        oil: Boolean(huntState.prepared?.oil || prep.preparedOil),
        trap: Boolean(huntState.prepared?.trap || prep.preparedTrap),
        meal: Boolean(huntState.prepared?.meal || prep.preparedMeal),
    };
    const nextPhase = HUNT_PHASES[idx + 1];
    const attackBonus = (prepared.oil ? 2 : 0) + (prepared.trap ? 1 : 0);
    const damageBonus = (prepared.oil ? 4 : 0) + (prepared.meal ? 2 : 0);
    const nextHunt = {
        ...huntState,
        phase: nextPhase,
        phaseIndex: idx + 1,
        prepared,
        attackBonus,
        damageBonus,
    };
    return {
        ok: true,
        hunt: nextHunt,
        line: nextPhase === 'estudio'
            ? `Estudio completado: debilidad a ${huntState.weakness}, aceite recomendado ${huntState.oil}.`
            : nextPhase === 'preparacion'
                ? `Preparación lista (ataque +${attackBonus}, daño +${damageBonus}).`
                : nextPhase === 'guarida'
                    ? `Entras en la guarida de ${huntState.label} con bonificación táctica (+${attackBonus}/+${damageBonus}).`
                    : `Trofeo obtenido: ${huntState.trophy}.`,
    };
}

/**
 * M8.3 · Prepara el paquete de herencia para New Game+.
 *
 * @param {{party?: any[], chest?: any[], hall?: any, difficulty?: string}} input
 */
export function createNewGamePlusCarryover({ party = [], chest = [], hall = {}, difficulty = 'veterano' } = {}) {
    const mode = DIFFICULTY_MODES[/** @type {keyof typeof DIFFICULTY_MODES} */ (difficulty)] ?? DIFFICULTY_MODES.veterano;
    const carriedItems = (Array.isArray(chest) ? chest : [])
        .filter(item => item && (item.rarity === 'raro' || item.rarity === 'muy_raro' || item.rarity === 'legendario' || item.relic))
        .slice(0, 12);
    const cycle = Math.max(1, Math.floor(Number(hall?.ngPlusCycle) || 0) + 1);
    const legacyTitles = (Array.isArray(party) ? party : [])
        .filter(m => m && m.name)
        .map(m => `${m.name} (Legado +${cycle})`);
    return {
        cycle,
        difficulty: mode,
        carriedItems,
        legacyTitles,
        abyssBestFloor: Math.max(0, Math.floor(Number(hall?.abyssBestFloor) || 0)),
        startingGoldBonus: 150 * cycle,
    };
}

/**
 * Exporta una crónica legible en texto/Markdown del Salón de la Fama y el Abismo.
 *
 * @param {any} hall
 * @returns {string}
 */
export function exportLegacyChronicle(hall) {
    const list = Array.isArray(hall)
        ? hall
        : (Array.isArray(hall?.entries) ? hall.entries : []);
    const bestFloor = !Array.isArray(hall) && Number.isFinite(Number(hall?.abyssBestFloor))
        ? Math.max(0, Math.floor(Number(hall.abyssBestFloor)))
        : 0;
    const lines = ['# Crónica del Legado', ''];
    if (bestFloor > 0) {
        lines.push(`- **Récord Torre del Abismo:** Piso ${bestFloor}`);
    }
    if (list.length === 0) {
        lines.push('- Aún no hay campañas terminadas en el Salón de la Fama.');
    } else {
        lines.push('', '## Campañas y Héroes');
        for (const entry of list.slice(0, 25)) {
            const title = entry?.campaign || entry?.name || 'Aventura';
            const ending = entry?.ending ? ` — ${entry.ending}` : '';
            const day = entry?.day ? ` (día ${entry.day})` : '';
            lines.push(`- **${title}**${ending}${day}`);
        }
    }
    return lines.join('\n');
}
