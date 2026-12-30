/**
 * Jefes con fases: al bajar de la mitad, un jefe cambia (la P22, R6 del roadmap de
 * profundidad).
 *
 * Un jefe que pelea igual con cien puntos de vida que con diez es un saco de puntos. Con
 * esto, al bajar de la mitad, cambia **una vez**, según cómo pelea:
 *
 * - **El que manda llama a los suyos**: llegan dos más, de lo más flojo de su banda.
 * - **El que aguanta se acorrala**: +2 a la CA, y ya no se mueve de ahí.
 * - **El que ataca se enfurece**: +2 al ataque hasta que caiga.
 *
 * Y se dice, que es lo que lo convierte en un momento y no en un número que cambia.
 *
 * Puro: decide la fase. Aplicarla es de quien llama.
 *
 * Ver wiki/ROADMAP_PROFUNDIDAD.md, R6.
 */

/** Por debajo de cuánto cambia. */
export const PHASE_AT = 0.5;

/**
 * @typedef {Object} BossPhase
 * @property {'refuerzos'|'acorralado'|'furia'} kind
 * @property {string} line
 * @property {Record<string, any>} patch Lo que cambia en su ficha.
 * @property {string[]} summon A quién llama (por nombre), si llama.
 */

/**
 * La fase de un jefe, si le toca ahora. Una vez por combate.
 *
 * @param {Object} input
 * @param {any} input.enemy
 * @param {string[]} [input.band] Los nombres de su banda, del más flojo al más fuerte.
 * @returns {BossPhase|null}
 */
export function bossPhase({ enemy, band = [] }) {
    const boss = Boolean(enemy?.boss) || enemy?.role === 'lider';
    const hp = Number(enemy?.currentHp) || 0;
    const max = Number(enemy?.maxHp) || 0;
    if (!boss || hp <= 0 || max <= 0) return null;
    const name = String(enemy?.name ?? 'El jefe');
    if (Array.isArray(enemy?.phases) && enemy.phases.length > 0) {
        const triggered = new Set(Array.isArray(enemy.phasesTriggered) ? enemy.phasesTriggered.map(String) : []);
        const ordered = [...enemy.phases].sort((a, b) => (Number(b.at) || 0.5) - (Number(a.at) || 0.5));
        for (const p of ordered) {
            const pid = String(p?.id ?? `fase-${p?.at ?? 50}`);
            const threshold = Math.max(0.05, Math.min(0.95, Number(p?.at) || 0.5));
            if (!triggered.has(pid) && hp / max <= threshold) {
                return {
                    kind: p.kind ?? 'furia',
                    line: String(p.line || `${name} cambia de fase: ${p.title || pid}.`),
                    patch: { ...(p.patch ?? {}), phasesTriggered: [...triggered, pid], phased: true },
                    summon: Array.isArray(p.summon) ? p.summon : [],
                };
            }
        }
        return null;
    }
    if (enemy?.phased || hp / max > PHASE_AT) return null;
    const minions = (Array.isArray(band) ? band : []).filter(n => n && n !== name.replace(/\s+\d+$/, ''));
    if (enemy?.role === 'lider' && minions.length > 0) {
        const weakest = minions[0];
        return {
            kind: 'refuerzos',
            line: `${name}, malherido, da una voz: llegan dos de los suyos.`,
            patch: { phased: true },
            summon: [weakest, weakest],
        };
    }
    if (enemy?.profile === 'guardian' || enemy?.role === 'tanque') {
        return {
            kind: 'acorralado',
            line: `${name} se acorrala: +2 a la CA, y ya no se mueve de ahí.`,
            patch: { phased: true, armorClass: (Number(enemy?.armorClass) || 10) + 2, speed: 0 },
            summon: [],
        };
    }
    return {
        kind: 'furia',
        line: `${name} se enfurece al verse herido: +2 al ataque hasta que caiga.`,
        patch: { phased: true, rage: 2 },
        summon: [],
    };
}

// ---------------------------------------------------------------- Oleada 3 (M5.1) + C4: Resistencias, Guarida y Telegrafiados

/** Formas tácticas soportadas para ataques telegrafiados de jefe (Oleada C4). */
export const TELEGRAPH_SHAPES = ['line', 'cone', 'burst', 'ring', 'cross'];

/**
 * Construye las casillas afectadas por un ataque telegrafiado en forma táctica.
 * @param {Object} [input]
 * @param {'line'|'cone'|'burst'|'ring'|'cross'} [input.shape]
 * @param {{x: number, y: number}} [input.origin]
 * @param {{x: number, y: number}} [input.target]
 * @param {number} [input.radius]
 * @param {number} [input.length]
 * @param {number} [input.gridWidth]
 * @param {number} [input.gridHeight]
 * @returns {Array<{x: number, y: number}>}
 */
export function buildTelegraphShape({
    shape = 'burst',
    origin = { x: 0, y: 0 },
    target = { x: 0, y: 0 },
    radius = 1,
    length = 4,
    gridWidth = 14,
    gridHeight = 10,
} = {}) {
    const ox = Math.trunc(Number(origin?.x) || 0);
    const oy = Math.trunc(Number(origin?.y) || 0);
    const tx = Math.trunc(Number(target?.x) || 0);
    const ty = Math.trunc(Number(target?.y) || 0);
    const w = Math.max(1, Math.trunc(Number(gridWidth) || 14));
    const h = Math.max(1, Math.trunc(Number(gridHeight) || 10));
    const rad = Math.max(1, Math.min(4, Math.trunc(Number(radius) || 1)));
    const len = Math.max(2, Math.min(8, Math.trunc(Number(length) || 4)));

    const seen = new Set();
    /** @type {Array<{x: number, y: number}>} */
    const out = [];
    const push = (/** @type {number} */ x, /** @type {number} */ y) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const k = `${x},${y}`;
        if (seen.has(k)) return;
        seen.add(k);
        out.push({ x, y });
    };

    const dxRaw = tx - ox;
    const dyRaw = ty - oy;
    const stepX = dxRaw === 0 ? 0 : (dxRaw > 0 ? 1 : -1);
    const stepY = dyRaw === 0 ? 0 : (dyRaw > 0 ? 1 : -1);

    if (shape === 'line') {
        const useX = stepX === 0 && stepY === 0 ? 1 : stepX;
        const useY = stepY;
        for (let i = 1; i <= len; i++) push(ox + useX * i, oy + useY * i);
        return out.length > 0 ? out : [{ x: Math.max(0, Math.min(w - 1, tx)), y: Math.max(0, Math.min(h - 1, ty)) }];
    }

    if (shape === 'cone') {
        const horiz = Math.abs(dxRaw) >= Math.abs(dyRaw);
        const dirX = horiz ? (dxRaw >= 0 ? 1 : -1) : 0;
        const dirY = horiz ? 0 : (dyRaw >= 0 ? 1 : -1);
        for (let dist = 1; dist <= len; dist++) {
            const spread = Math.min(2, dist - 1);
            for (let s = -spread; s <= spread; s++) {
                push(ox + dirX * dist + (horiz ? 0 : s), oy + dirY * dist + (horiz ? s : 0));
            }
        }
        return out;
    }

    if (shape === 'ring') {
        for (let y = oy - rad; y <= oy + rad; y++) {
            for (let x = ox - rad; x <= ox + rad; x++) {
                const dist = Math.max(Math.abs(x - ox), Math.abs(y - oy));
                if (dist === rad) push(x, y);
            }
        }
        return out;
    }

    if (shape === 'cross') {
        push(tx, ty);
        for (let i = 1; i <= Math.max(2, rad + 1); i++) {
            push(tx + i, ty);
            push(tx - i, ty);
            push(tx, ty + i);
            push(tx, ty - i);
        }
        return out;
    }

    // burst (por defecto 3×3 centrado en target)
    for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
            push(tx + dx, ty + dy);
        }
    }
    return out;
}

/** Resistencias legendarias por defecto para jefes épicos. */
export const LEGENDARY_RESISTANCES_DEFAULT = 3;

/** @param {any} enemy @returns {number} */
export function initLegendaryResistances(enemy) {
    if (!enemy || (!enemy.boss && !enemy.legendary)) return 0;
    return Math.max(0, Math.floor(Number(enemy.legendaryResistances ?? LEGENDARY_RESISTANCES_DEFAULT)));
}

/**
 * Consume una Resistencia Legendaria para convertir una salvación fallida en éxito.
 * @param {any} enemy
 * @returns {{used: boolean, left: number, line: string}}
 */
export function spendLegendaryResistance(enemy) {
    const current = Number(enemy?.legendaryResistancesLeft ?? initLegendaryResistances(enemy));
    if (!enemy || current <= 0) return { used: false, left: 0, line: '' };
    const left = current - 1;
    enemy.legendaryResistancesLeft = left;
    return {
        used: true,
        left,
        line: `🛡️ ${String(enemy.name ?? 'El jefe')} usa Resistencia legendaria y evita el efecto (${left} restante${left === 1 ? '' : 's'}).`,
    };
}

/** Acciones de guarida por bioma (se resuelven en iniciativa 20). */
export const LAIR_ACTIONS = {
    cripta: [
        { id: 'cripta-niebla', name: 'Miasma sepulcral', line: 'Una niebla gélida brota de las tumbas y debilita el pulso.', damageDice: '2d6', damageType: 'Necrotic' },
        { id: 'cripta-manos', name: 'Brazos de hueso', line: 'Manos esqueléticas emergen del suelo tratando de aferrar tobillos.', condition: 'Restrained' },
    ],
    volcan: [
        { id: 'volcan-erupcion', name: 'Fisura de magma', line: 'El suelo se abre en un chorro de lava incandescente.', damageDice: '3d6', damageType: 'Fire' },
        { id: 'volcan-humo', name: 'Ceniza asfixiante', line: 'Un torbellino de ceniza nubla la vista en la caverna.', condition: 'Blinded' },
    ],
    bosque: [
        { id: 'bosque-raices', name: 'Raíces estranguladoras', line: 'Las raíces del bosque se retuercen atrapando a los intrusos.', condition: 'Restrained' },
        { id: 'bosque-esporas', name: 'Viento de esporas', line: 'Una ráfaga tóxica barre el claro.', damageDice: '2d6', damageType: 'Poison' },
    ],
    torre: [
        { id: 'torre-rayo', name: 'Descarga de aguja', line: 'Un arco eléctrico salta entre los pararrayos arcanos.', damageDice: '2d8', damageType: 'Lightning' },
        { id: 'torre-gravedad', name: 'Pulso de gravedad', line: 'Una onda pesa sobre el aire intentando derribar al grupo.', condition: 'Prone' },
    ],
    pantano: [
        { id: 'pantano-gas', name: 'Emanación pútrida', line: 'Burbujas fétidas revientan intoxicando el aire.', damageDice: '2d6', damageType: 'Poison' },
        { id: 'pantano-fango', name: 'Ciénaga viva', line: 'El lodo se hunde bajo los pies y frena cada paso.', condition: 'Ralentizado' },
    ],
    castillo: [
        { id: 'castillo-campana', name: 'Taumaturgia fúnebre', line: 'Las campanas del torreón doblan sembrando pavor.', condition: 'Frightened' },
        { id: 'castillo-sombras', name: 'Garras de penumbra', line: 'Las sombras de los retratos cobran vida y atacan.', damageDice: '2d6', damageType: 'Necrotic' },
    ],
};

/**
 * Elige una acción de guarida en iniciativa 20.
 * @param {{biome?: string, round?: number, targets?: any[], random?: () => number}} input
 */
export function pickLairAction({ biome = 'cripta', round = 1, targets = [], random = Math.random }) {
    const key = String(biome ?? 'cripta').toLowerCase();
    const list = /** @type {Record<string, any[]>} */ (LAIR_ACTIONS)[key] ?? LAIR_ACTIONS.cripta;
    const action = list[Math.floor(random() * list.length) % list.length];
    const target = Array.isArray(targets) && targets.length > 0 ? targets[round % targets.length] : null;
    return { action, target, initiative: 20, line: `🏰 Guarida (Init 20) · ${action.name}: ${action.line}` };
}

/**
 * Crea un ataque telegrafiado que impactará en una ronda futura.
 * @param {{bossId: string, name: string, cells: Array<{x: number, y: number}>, damageDice: string, damageType?: string, saveAbility?: string, saveDc?: number, resolvesOnRound: number}} spec
 */
export function createTelegraph(spec) {
    return {
        id: `tg-${spec.bossId}-${spec.resolvesOnRound}-${spec.name}`,
        bossId: String(spec.bossId),
        name: String(spec.name),
        cells: Array.isArray(spec.cells) ? spec.cells : [],
        damageDice: String(spec.damageDice || '3d6'),
        damageType: String(spec.damageType || 'Fire'),
        saveAbility: String(spec.saveAbility || 'dexterity'),
        saveDc: Math.max(10, Number(spec.saveDc) || 14),
        resolvesOnRound: Math.max(1, Number(spec.resolvesOnRound) || 1),
    };
}

/**
 * Resuelve los ataques telegrafiados que alcanzan la ronda actual con salvaciones 5e reales.
 * @param {{telegraphs: any[], round: number, combatants?: any[], saveBonusFor?: ((target: any, ability: string) => number)|null, random?: () => number}} input
 */
export function resolveTelegraphs({ telegraphs = [], round = 1, combatants = [], saveBonusFor = null, random = Math.random }) {
    const pending = [];
    const firing = [];
    for (const tg of Array.isArray(telegraphs) ? telegraphs : []) {
        if (Number(tg?.resolvesOnRound) <= round) firing.push(tg);
        else pending.push(tg);
    }
    const hits = [];
    for (const tg of firing) {
        const cellSet = new Set((tg.cells ?? []).map((/** @type {any} */ c) => `${c.x},${c.y}`));
        const caught = (Array.isArray(combatants) ? combatants : []).filter(u => cellSet.has(`${Number(u.gridX ?? u.x ?? u.mapPosition?.gridX)},${Number(u.gridY ?? u.y ?? u.mapPosition?.gridY)}`));
        const dc = Math.max(8, Number(tg.saveDc) || 14);
        const ability = String(tg.saveAbility || 'dexterity').toLowerCase();
        const outcomes = caught.map(target => {
            const rawBonus = typeof saveBonusFor === 'function'
                ? Number(saveBonusFor(target, ability)) || 0
                : Math.floor(((Number(target?.[ability]) || 10) - 10) / 2);
            const d20 = 1 + Math.floor(Math.max(0, Math.min(0.9999, random())) * 20);
            const rollTotal = d20 + rawBonus;
            const saved = d20 === 20 || (d20 !== 1 && rollTotal >= dc);
            return { target, saved, rollTotal, dc, halfDamage: saved };
        });
        hits.push({ telegraph: tg, caught, outcomes, line: `💥 ¡${tg.name} estalla! Alcance: ${caught.map(c => c.name).join(', ') || 'ninguno'}.` });
    }
    return { pending, hits };
}
