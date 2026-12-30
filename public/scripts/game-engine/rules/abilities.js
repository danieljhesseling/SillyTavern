/**
 * Habilidades: conjuros, técnicas y recursos de clase, con las mismas piezas.
 *
 * La decisión que hay detrás (D5 de wiki/POR_HACER.md) fue **la capa ligera**: en vez de
 * las ranuras de conjuro de 5e — nivel 1 a 9, conjuros preparados, concentración, áreas de
 * efecto — una habilidad es una entrada de datos con cuatro preguntas: qué cuesta, cuántas
 * veces, a quién alcanza y qué hace. Con eso salen la *Furia* de un bárbaro, el *Tomar
 * aliento* de un guerrero y un *Rayo de fuego* sin escribir tres sistemas.
 *
 * Y sobre todo: **el catálogo vive en el paquete de reglas**, así que añadir un conjuro es
 * añadir una fila, no tocar código. Es la misma regla que las armas y las condiciones.
 *
 * Puro y determinista: decide, no aplica. Las tiradas entran como función, así que una
 * prueba puede fijarlas y el registro puede enseñarlas.
 *
 * Si algún día hacen falta las ranuras de verdad, se añaden encima de esto; al revés no.
 *
 * R3 del roadmap de profundidad le añade tres cosas, todas opcionales: un **área** (radio,
 * línea o cono, `rules/area.js`), un **elemento** que le hace cosas al tablero
 * (`rules/tags.js`) y el terreno que **deja** donde cae (unos abrojos, terreno difícil).
 */

import { readArea, describeArea } from './area.js';
import { describeElement } from './tags.js';
import { chargesLeft, canCast, CIRCLE_LABELS } from './grimoire.js';
import { statusMarkers, STATUS_ICONS } from '../combat/initiative-tracker.js';
import { gendered } from '../campaign/grammar.js';
import { hasCondition, INNATE_SORCERY, sorceryLeft, spendSorcery } from './sorcery.js';
import { poolSpec, poolLeft, spendPool, restorePoolUses } from './class-pools.js';

/**
 * Tanda 16: los tipos de daño de 5e en castellano, en una palabra («contundente», «fuego»), como
 * los dicen las etiquetas de los menús. Una palabra, para que la novela los siga leyendo
 * («Daño fuego: …» → «Le hace 7 de daño de fuego», `narration-prose.js`).
 */
const DAMAGE_TYPE_WORDS = {
    acid: 'ácido', bludgeoning: 'contundente', cold: 'frío', fire: 'fuego', force: 'fuerza', lightning: 'rayo',
    necrotic: 'necrótico', piercing: 'perforante', poison: 'veneno', psychic: 'psíquico', radiant: 'radiante',
    slashing: 'cortante', thunder: 'trueno',
};

/**
 * Un tipo de daño, en castellano (el que ya lo está, igual).
 *
 * @param {any} type
 * @returns {string}
 */
export function damageTypeWord(type) {
    const key = String(type ?? '').trim().toLowerCase();
    return /** @type {Record<string, string>} */ (DAMAGE_TYPE_WORDS)[key] ?? key;
}

/**
 * Tanda 16: un estado como se dice detrás de «queda»: «Prone» → «derribado», o «derribada» si
 * quien lo sufre es mujer. Los que no están en la tabla, como vienen.
 *
 * @param {any} condition
 * @param {any} [who] Quien lo sufre (su ficha), para el género.
 * @returns {string}
 */
export function conditionSaid(condition, who = null) {
    const raw = String(condition ?? '').trim();
    const label = /** @type {Record<string, {label: string}>} */ (STATUS_ICONS)[raw.toLowerCase()]?.label ?? raw;
    const word = label.toLowerCase();
    // Solo los participios cambian («derribado/derribada»); «invisible» o «corriendo», no.
    return /(ado|ido)$/.test(word) ? gendered(who, word, word.replace(/o$/, 'a')) : word;
}

/** Qué parte del turno gasta. */
export const ABILITY_COSTS = ['action', 'bonus', 'free'];

/** Cada cuánto se recupera. */
export const ABILITY_RESOURCES = ['at_will', 'short_rest', 'long_rest'];

/** A quién se le puede lanzar. */
export const ABILITY_TARGETS = ['enemy', 'ally', 'self'];

/** Cómo se decide si surte efecto. */
export const ABILITY_RESOLUTIONS = ['auto', 'attack', 'save'];

/** Lo que se lee en la interfaz, para no repetir el diccionario en cada panel. */
export const ABILITY_LABELS = {
    costs: { action: 'Acción', bonus: 'Acción adicional', free: 'Gratis' },
    resources: { at_will: 'A voluntad', short_rest: 'Por descanso corto', long_rest: 'Por descanso largo' },
    targets: { enemy: 'Un enemigo', ally: 'Un aliado', self: 'Uno mismo' },
    resolutions: { auto: 'Siempre surte efecto', attack: 'Tirada de ataque', save: 'Tirada de salvación' },
};

/**
 * @typedef {Object} Ability
 * @property {string} id
 * @property {string} name
 * @property {string} description
 * @property {'action'|'bonus'|'free'} cost
 * @property {'at_will'|'short_rest'|'long_rest'} resource
 * @property {number} usesPerRest Cuántas veces entre descansos. Se ignora si es a voluntad.
 * @property {number} rangeFeet 0 para uno mismo.
 * @property {'enemy'|'ally'|'self'} target
 * @property {'auto'|'attack'|'save'} resolution
 * @property {string} saveAbility La característica que salva, cuando toca salvación.
 * @property {number} saveDc
 * @property {string} damage Fórmula, o vacío.
 * @property {string} damageType
 * @property {string} healing Fórmula, o vacío.
 * @property {string} condition Condición que aplica, o vacío.
 * @property {number} conditionRounds
 * @property {import('./area.js').Area} area R3: a uno, o en radio, línea o cono.
 * @property {string} element R3: fuego, frío, trueno, luz, veneno o naturaleza; o vacío.
 * @property {string} leaves R3: el terreno que deja donde cae, o vacío.
 * @property {number} [circle] R4: si es un conjuro del grimorio, su círculo (0 = truco).
 * @property {string} [school] R4: su escuela.
 * @property {string} [component] R4: lo que se gasta al lanzarlo.
 * @property {boolean} [drain] R4: quien lo lanza se cura la mitad del daño.
 * @property {boolean} [combat] R4: `false` si solo sirve fuera del combate.
 * @property {string[]} [aliases] R4: los ids que tenía cuando era una fila de datos.
 * @property {number} [spellLevel] J19: si es un conjuro de 5e (`spellToAbility`), su nivel (0 = truco).
 * @property {number} [sorceryCost] La Metamagia del hechicero: lo que cuesta en puntos de hechicería.
 * @property {string} [pool] Bolsa compartida de clase (p. ej. `ki`, `imposicion`).
 * @property {number} [poolCost] Coste en puntos de la bolsa compartida.
 * @property {boolean} [quickened] Va con Conjuro rápido: la acción adicional en vez de la acción.
 * @property {number} [slotLevel] J19: el espacio con el que sale.
 * @property {boolean} [concentration] J19: si pide concentración.
 * @property {'half'|'none'} [onSave] J19: lo que hace una salvación superada con el daño.
 * @property {number} [attackBonus] J19: su bono de ataque de conjuro.
 * @property {number} [targets] J19: a cuántos alcanza como mucho.
 * @property {number} [rays] J19: cuántos golpes separados (Proyectil mágico).
 * @property {boolean} [point] J19: se apunta a una casilla, no a alguien.
 * @property {string} [blocked] J19: por qué no se puede lanzar ahora (sin espacios, sin foco…).
 */

/**
 * @param {any} value
 * @returns {string}
 */
function text(value) {
    return String(value ?? '').trim();
}

/**
 * @param {any} value
 * @param {string[]} allowed
 * @param {string} fallback
 * @returns {string}
 */
function oneOf(value, allowed, fallback) {
    const clean = text(value).toLowerCase();
    return allowed.includes(clean) ? clean : fallback;
}

/**
 * Un identificador a partir del nombre, para la fila que no traiga uno.
 *
 * @param {string} name
 * @param {number} index
 * @returns {string}
 */
function slug(name, index) {
    const base = text(name).toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return base || `habilidad_${index + 1}`;
}

/**
 * Deja una habilidad en la forma que el resto del motor espera.
 *
 * Lo que venga mal escrito se corrige a un valor con sentido en vez de romper: el catálogo
 * lo edita una persona, y una fila a medias no debería dejar la partida sin habilidades.
 *
 * @param {any} raw
 * @param {number} [index]
 * @returns {Ability}
 */
export function normalizeAbility(raw, index = 0) {
    const source = (raw && typeof raw === 'object') ? raw : {};
    const name = text(source.name);
    const target = /** @type {any} */ (oneOf(source.target, ABILITY_TARGETS, 'enemy'));
    const resolution = /** @type {any} */ (oneOf(source.resolution, ABILITY_RESOLUTIONS, 'auto'));

    return {
        id: text(source.id) || slug(name, index),
        name: name || text(source.id) || `Habilidad ${index + 1}`,
        description: text(source.description),
        cost: /** @type {any} */ (oneOf(source.cost, ABILITY_COSTS, 'action')),
        resource: /** @type {any} */ (oneOf(source.resource, ABILITY_RESOURCES, 'at_will')),
        usesPerRest: Math.max(1, Math.floor(Number(source.usesPerRest) || 1)),
        // Sobre uno mismo el alcance no significa nada, y dejarlo a 30 solo confunde.
        rangeFeet: target === 'self' ? 0 : Math.max(0, Math.floor(Number(source.rangeFeet) || 5)),
        target,
        resolution,
        saveAbility: text(source.saveAbility) || 'dexterity',
        saveDc: Math.max(1, Math.floor(Number(source.saveDc) || 13)),
        damage: text(source.damage),
        damageType: text(source.damageType),
        healing: text(source.healing),
        condition: text(source.condition),
        conditionRounds: Math.max(1, Math.floor(Number(source.conditionRounds) || 1)),
        area: readArea(source.area),
        element: text(source.element).toLowerCase(),
        leaves: text(source.leaves),
        // R4: lo que hace de una habilidad un conjuro del grimorio. Solo lo trae el grimorio.
        ...(source.circle !== undefined && source.circle !== null && Number.isFinite(Number(source.circle))
            ? { circle: Math.max(0, Math.min(3, Math.floor(Number(source.circle)))) } : {}),
        ...(text(source.school) ? { school: text(source.school) } : {}),
        ...(text(source.component) ? { component: text(source.component) } : {}),
        ...(source.drain ? { drain: true } : {}),
        ...(source.combat === false ? { combat: false } : {}),
        ...(Array.isArray(source.aliases) && source.aliases.length > 0 ? { aliases: source.aliases.map(text).filter(Boolean) } : {}),
        // J19: lo de 5e que trae `spellToAbility`. Antes se perdía aquí, y un Proyectil
        // mágico salía con un solo dardo y un truco salvado hacía la mitad.
        ...(Number.isFinite(Number(source.spellLevel)) && source.spellLevel !== null && source.spellLevel !== '' ? {
            spellLevel: Math.max(0, Math.floor(Number(source.spellLevel))),
            slotLevel: Math.max(0, Math.floor(Number(source.slotLevel) || 0)),
            concentration: Boolean(source.concentration),
            onSave: source.onSave === 'none' ? 'none' : 'half',
            attackBonus: Math.floor(Number(source.attackBonus) || 0),
            targets: Math.max(1, Math.floor(Number(source.targets) || 1)),
            rays: Math.max(0, Math.floor(Number(source.rays) || 0)),
            point: Boolean(source.point),
        } : {}),
        ...(text(source.blocked) ? { blocked: text(source.blocked) } : {}),
        // El hechicero: lo que cuesta en puntos de hechicería, y si va con Conjuro rápido.
        ...(Number(source.sorceryCost) > 0 ? { sorceryCost: Math.floor(Number(source.sorceryCost)) } : {}),
        ...(poolSpec(source.pool) && Number(source.poolCost) > 0 ? { pool: poolSpec(source.pool)?.id, poolCost: Math.floor(Number(source.poolCost)) } : {}),
        ...(source.quickened ? { quickened: true } : {}),
    };
}

/**
 * El catálogo entero, sin identificadores repetidos.
 *
 * @param {any} raw
 * @returns {Ability[]}
 */
export function normalizeAbilities(raw) {
    const list = Array.isArray(raw) ? raw : [];
    /** @type {Map<string, Ability>} */
    const byId = new Map();
    list.forEach((entry, index) => {
        const ability = normalizeAbility(entry, index);
        if (!byId.has(ability.id)) byId.set(ability.id, ability);
    });
    return [...byId.values()];
}

/**
 * Las que un personaje se sabe, en el orden del catálogo.
 *
 * @param {any} member
 * @param {any} catalogue
 * @returns {Ability[]}
 */
export function knownAbilities(member, catalogue) {
    const known = new Set((Array.isArray(member?.abilities) ? member.abilities : []).map(id => text(id)));
    // R4: un conjuro que se sabía con su id viejo de fila de datos se sigue sabiendo.
    return normalizeAbilities(catalogue).filter(ability => known.has(ability.id) || (ability.aliases ?? []).some(alias => known.has(alias)));
}

/**
 * Cuántos usos le quedan. `Infinity` para las que son a voluntad.
 *
 * @param {any} member
 * @param {Ability} ability
 * @returns {number}
 */
export function usesLeft(member, ability) {
    // R4: un conjuro no tiene usos propios: gasta las cargas de su círculo.
    if (typeof ability?.circle === 'number') return chargesLeft(member, ability.circle);
    // La Metamagia gasta puntos de hechicería, no usos suyos.
    if (Number(ability?.sorceryCost) > 0) return Math.floor(sorceryLeft(member) / Number(ability.sorceryCost));
    if (ability?.pool && Number(ability?.poolCost) > 0) return Math.floor(poolLeft(member, ability.pool) / Number(ability.poolCost));
    if (ability.resource === 'at_will') return Infinity;
    const spent = Math.max(0, Math.floor(Number(member?.abilityUses?.[ability.id]) || 0));
    return Math.max(0, ability.usesPerRest - spent);
}

/**
 * Si se puede usar ahora mismo, y si no, por qué.
 *
 * El «por qué» no es cortesía: un botón que no responde y no explica nada es el fallo que
 * este proyecto lleva arrastrando desde el principio.
 *
 * @param {Object} input
 * @param {any} input.member
 * @param {Ability} input.ability
 * @param {number} [input.distanceFeet]
 * @param {boolean} [input.hasAction]
 * @param {boolean} [input.hasBonus]
 * @param {boolean} [input.targetAlive]
 * @param {string[]} [input.carried] R4: lo que lleva encima el grupo, para los componentes.
 * @returns {{ok: boolean, reason: string}}
 */
export function canUseAbility({
    member, ability, distanceFeet = 0, hasAction = true, hasBonus = true, targetAlive = true, carried = [],
}) {
    if (!targetAlive) return { ok: false, reason: 'Ese objetivo ya está fuera de combate.' };

    // R4: un conjuro pide su nivel, una carga de su círculo y lo que gaste. Y los que solo
    // sirven fuera del combate no se lanzan peleando.
    if (ability.combat === false) return { ok: false, reason: 'Esto no se usa peleando.' };
    // J19: lo que ya sabe quien lo arma (sin espacios, sin foco, sin el material).
    if (ability.blocked) return { ok: false, reason: String(ability.blocked) };
    if (typeof ability.circle === 'number') {
        const cast = canCast({ member, spell: ability, carried });
        if (!cast.ok) return cast;
    }

    if (usesLeft(member, ability) <= 0) {
        const when = ability.resource === 'short_rest' ? 'un descanso corto' : 'un descanso largo';
        if (Number(ability.sorceryCost) > 0) return { ok: false, reason: `Le faltan puntos de hechicería (cuesta ${ability.sorceryCost}): vuelven con un descanso largo.` };
        if (ability.pool && Number(ability.poolCost) > 0) {
            const spec = poolSpec(ability.pool);
            const back = spec?.rest === 'short_rest' ? 'un descanso corto' : 'un descanso largo';
            return { ok: false, reason: `Le faltan puntos de ${spec?.label ?? ability.pool} (cuesta ${ability.poolCost}): vuelven con ${back}.` };
        }
        return { ok: false, reason: `Sin usos: vuelve con ${when}.` };
    }

    if (ability.cost === 'action' && !hasAction) {
        return { ok: false, reason: 'La acción de este turno ya está gastada.' };
    }
    if (ability.cost === 'bonus' && !hasBonus) {
        return { ok: false, reason: 'La acción adicional de este turno ya está gastada.' };
    }

    if (ability.target !== 'self' && distanceFeet > ability.rangeFeet) {
        return { ok: false, reason: `Fuera de alcance: ${distanceFeet} pies de ${ability.rangeFeet} pies.` };
    }

    return { ok: true, reason: '' };
}

/**
 * Qué pasa al usarla.
 *
 * Decide y cuenta; no toca a nadie. El daño a la mitad por salvación superada y el crítico
 * que dobla los dados son de 5e, y están aquí porque son aritmética, no interfaz.
 *
 * @param {Object} input
 * @param {any} input.actor
 * @param {any} [input.target]
 * @param {Ability} input.ability
 * @param {(formula: string) => {total: number, natural?: number, rolls?: number[]}} input.roll
 * @param {number} [input.attackModifier]
 * @param {number} [input.targetAc]
 * @param {number} [input.saveModifier]
 * @param {boolean} [input.saveAdvantage] E5.1: la salvación con ventaja (el caldo del gremio).
 * @returns {{
 *   ok: boolean, hit: boolean, saved: boolean, crit: boolean,
 *   damage: number, healing: number, condition: string, conditionRounds: number,
 *   attackTotal: number,
 *   rollInfo: {kind: 'attack'|'save'|'auto', natural: number, rolls: number[], edge: 'advantage'|'normal', modifier: number, total: number, dc: number|null, against: 'CA'|'CD'|''},
 *   lines: string[],
 * }}
 */
export function planAbilityUse({
    actor, target = null, ability, roll, attackModifier = 0, targetAc = 10, saveModifier = 0, saveAdvantage = false,
}) {
    const actorName = text(actor?.name) || 'Alguien';
    const targetName = ability.target === 'self' ? actorName : (text(target?.name) || 'el objetivo');
    const lines = [`✨ ${actorName} usa ${ability.name}${ability.target === 'self' ? '' : ` sobre ${targetName}`}.`];

    let hit = true;
    let saved = false;
    let crit = false;
    // J19.7: lo que ha sacado el ataque, para que Escudo sepa si con él ya no entra.
    let attackTotal = 0;
    /** @type {{kind: 'attack'|'save'|'auto', natural: number, rolls: number[], edge: 'advantage'|'normal', modifier: number, total: number, dc: number|null, against: 'CA'|'CD'|''}} */
    let rollInfo = { kind: 'auto', natural: 0, rolls: [], edge: 'normal', modifier: 0, total: 0, dc: null, against: '' };

    if (ability.resolution === 'attack') {
        // La Magia innata del hechicero: ventaja al atacar con sus conjuros.
        const advantage = typeof ability.spellLevel === 'number' && hasCondition(actor, INNATE_SORCERY);
        const one = roll('1d20');
        const two = advantage ? roll('1d20') : null;
        const attack = two && (Number(two.total) || 0) > (Number(one.total) || 0) ? two : one;
        const total = (Number(attack.total) || 0) + attackModifier;
        attackTotal = total;
        crit = attack.natural === 20;
        // Un 1 en el dado siempre falla, como en el golpe con arma (y en lo que se pronostica).
        hit = crit || (Number(attack.natural ?? attack.total) !== 1 && total >= targetAc);
        rollInfo = {
            kind: 'attack',
            natural: Number(attack.natural ?? attack.total) || 0,
            rolls: two ? [Number(one.total) || 0, Number(two.total) || 0] : [Number(attack.total) || 0],
            edge: two ? 'advantage' : 'normal',
            modifier: attackModifier,
            total,
            dc: targetAc,
            against: 'CA',
        };
        lines.push(`🎲 Ataque: ${two ? `d20 con ventaja(${one.total}, ${two.total})` : `d20(${attack.total})`} ${attackModifier >= 0 ? '+' : ''}${attackModifier} = ${total} vs CA ${targetAc}`);
        if (!hit) {
            lines.push('❌ Falla.');
            return { ok: true, hit, saved, crit, damage: 0, healing: 0, condition: '', conditionRounds: 0, attackTotal, rollInfo, lines };
        }
    } else if (ability.resolution === 'save') {
        const first = roll('1d20');
        // E5.1: con ventaja, dos dados y el mejor.
        const other = saveAdvantage ? roll('1d20') : null;
        const save = other && (Number(other.total) || 0) > (Number(first.total) || 0) ? other : first;
        const total = (Number(save.total) || 0) + saveModifier;
        saved = total >= ability.saveDc;
        rollInfo = {
            kind: 'save',
            natural: Number(save.natural ?? save.total) || 0,
            rolls: other ? [Number(first.total) || 0, Number(other.total) || 0] : [Number(save.total) || 0],
            edge: other ? 'advantage' : 'normal',
            modifier: saveModifier,
            total,
            dc: ability.saveDc,
            against: 'CD',
        };
        const dice = other ? `d20 con ventaja(${first.total}, ${other.total})` : `d20(${save.total})`;
        lines.push(`🎲 Salvación de ${targetName}: ${dice} ${saveModifier >= 0 ? '+' : ''}${saveModifier} = ${total} vs CD ${ability.saveDc}`);
    }

    let damage = 0;
    if (ability.damage) {
        const first = roll(ability.damage);
        const extra = crit ? roll(ability.damage) : null;
        damage = Math.max(0, (Number(first.total) || 0) + (Number(extra?.total) || 0));
        // Una salvación superada no anula el golpe, lo parte por la mitad: es lo que hace
        // que tirar valga la pena aunque el otro acierte. J19: salvo lo que dice que no
        // (`onSave: 'none'`, los trucos de 5e): salvarse es librarse del todo.
        const dodged = saved && ability.onSave === 'none';
        if (saved) damage = dodged ? 0 : Math.floor(damage / 2);
        if (damage > 0) {
            // Tanda 16: el tipo en castellano («Daño contundente», no «Daño bludgeoning»): el
            // resumen del combate lo enseña tal cual.
            const kind = damageTypeWord(ability.damageType);
            lines.push(`💥 Daño${kind ? ` ${kind}` : ''}: `
                + `${ability.damage}${crit ? ' x2 (crítico)' : ''}${saved ? ' a la mitad (salva)' : ''} = ${damage}`);
        } else if (dodged) {
            lines.push(`🛡️ ${targetName} se libra del todo.`);
        }
    }

    let healing = 0;
    if (ability.healing) {
        healing = Math.max(0, Number(roll(ability.healing).total) || 0);
        if (healing > 0) lines.push(`💚 Cura ${healing} PG a ${targetName}.`);
    }

    const applies = ability.condition && !saved;
    if (ability.condition) {
        // Tanda 16: el estado en castellano y con el género de quien lo sufre («Mara queda
        // derribada», no «queda Prone»). La ficha sigue guardando el de las reglas (`condition`).
        const said = conditionSaid(ability.condition, ability.target === 'self' ? actor : target);
        lines.push(applies
            ? `🌀 ${targetName} queda ${said} (${ability.conditionRounds} ronda(s)).`
            : `🌀 ${targetName} aguanta y no queda ${said}.`);
    }

    return {
        ok: true,
        hit,
        saved,
        crit,
        damage,
        healing,
        condition: applies ? ability.condition : '',
        conditionRounds: applies ? ability.conditionRounds : 0,
        attackTotal,
        rollInfo,
        lines,
    };
}

/**
 * El uso gastado, como parche para la ficha.
 *
 * @param {any} member
 * @param {Ability} ability
 * @returns {Record<string, number>}
 */
export function spendAbilityUse(member, ability) {
    if (Number(ability?.sorceryCost) > 0) return spendSorcery(member, Number(ability.sorceryCost));
    if (ability?.pool && Number(ability?.poolCost) > 0) return spendPool(member, ability.pool, Number(ability.poolCost));
    if (ability.resource === 'at_will') return { ...(member?.abilityUses ?? {}) };
    const uses = { ...(member?.abilityUses ?? {}) };
    uses[ability.id] = Math.min(ability.usesPerRest, (Number(uses[ability.id]) || 0) + 1);
    return uses;
}

/**
 * Lo que devuelve un descanso.
 *
 * Uno corto devuelve lo de descanso corto; uno largo, todo. Es la misma regla que los
 * dados de golpe, y por eso se engancha donde ya se descansa.
 *
 * @param {any} member
 * @param {'corto'|'largo'} kind
 * @param {any} catalogue
 * @returns {Record<string, number>}
 */
export function restoreAbilityUses(member, kind, catalogue) {
    if (kind === 'largo') return {};

    const byId = new Map(normalizeAbilities(catalogue).map(a => [a.id, a]));
    const uses = { ...(member?.abilityUses ?? {}) };
    for (const id of Object.keys(uses)) {
        if (byId.get(id)?.resource === 'short_rest') delete uses[id];
    }
    return restorePoolUses(uses, kind);
}

/**
 * La habilidad en una línea, para la lista y para el `title` de su botón.
 *
 * @param {Ability} ability
 * @returns {string}
 */
export function describeAbility(ability) {
    const parts = [ABILITY_LABELS.costs[ability.cost]];

    // R4: un conjuro dice su círculo en vez de sus usos.
    if (typeof ability.circle === 'number') parts.push(ability.circle === 0 ? 'truco, a voluntad' : CIRCLE_LABELS[/** @type {1|2|3} */ (ability.circle)]);
    // J19: un conjuro de 5e dice el espacio que gasta.
    else if (typeof ability.spellLevel === 'number') parts.push(ability.spellLevel === 0 ? 'truco, a voluntad' : `gasta un espacio de ${ability.slotLevel || ability.spellLevel}.º nivel`);
    else if (ability.resource === 'at_will') parts.push('a voluntad');
    else if (ability.pool && Number(ability.poolCost) > 0) {
        const spec = poolSpec(ability.pool);
        parts.push(`cuesta ${ability.poolCost} de ${spec?.shortLabel ?? ability.pool} (descanso ${spec?.rest === 'short_rest' ? 'corto' : 'largo'})`);
    } else parts.push(`${ability.usesPerRest}x por descanso ${ability.resource === 'short_rest' ? 'corto' : 'largo'}`);

    parts.push(ability.target === 'self' && ability.area?.shape !== 'radius' ? 'sobre ti' : ability.target === 'self' ? 'a tu alrededor' : `${ability.rangeFeet} pies`);
    // R3: el área y el elemento, que es lo que decide dónde colocarse.
    const area = describeArea(ability.area);
    if (area) parts.push(area);
    const element = describeElement(ability);
    if (element) parts.push(element);

    if (ability.damage) parts.push(`${(ability.rays ?? 0) > 1 ? `${ability.rays} × ` : ''}${ability.damage} de daño`);
    if (ability.healing) parts.push(`cura ${ability.healing}`);
    if ((ability.targets ?? 1) > 1) parts.push(`hasta ${ability.targets}`);
    if (ability.concentration) parts.push('concentración');
    // La condición con su nombre en castellano («deja derribado»), no la clave de 5e («Prone»).
    if (ability.condition) parts.push(`deja ${(statusMarkers([ability.condition])[0]?.label ?? ability.condition).toLowerCase()}`);
    if (ability.resolution === 'save') parts.push(`salvación CD ${ability.saveDc}`);
    if (ability.component) parts.push(`gasta ${ability.component.toLowerCase()}`);

    return parts.join(' · ');
}
