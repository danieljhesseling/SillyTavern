/**
 * Lo que alguien sabe hacer, sacado del compendio.
 *
 * Elegir «Picara» en la pantalla de personaje era escribir una palabra en la cabecera: la
 * clase no traia nada consigo. Una bateria de habilidades con su clase escrita es lo que
 * hace que esa eleccion signifique algo **desde el nivel 1**.
 *
 * Y hay un motivo para que esto tenga validacion propia y no solo la del compendio: los
 * cuatro campos que mandan son **vocabularios cerrados**, y escribir otro valor no da
 * error. Degrada en silencio. `resource: 'per_long_rest'` se convierte en `at_will`, y una
 * habilidad de una vez al dia pasa a poder usarse cada turno sin que nadie se entere hasta
 * mitad de una campana.
 *
 * Puro: recibe el compendio y el azar, y devuelve fichas de habilidad.
 *
 * Ver wiki/ALGORITMOS_GENERACION.md (#70, #79) y wiki/ROADMAP_COMPENDIO.md, B5.
 */

import {
    ABILITY_COSTS, ABILITY_RESOURCES, ABILITY_TARGETS, ABILITY_RESOLUTIONS,
    describeAbility,
} from '../rules/abilities.js';
import { magicInData } from '../rules/grimoire.js';
import { CLASS_POOL_IDS } from '../rules/class-pools.js';

/** Los cuatro vocabularios, juntos, para poder comprobarlos de una pasada. */
export const CLOSED_FIELDS = {
    cost: ABILITY_COSTS,
    resource: ABILITY_RESOURCES,
    target: ABILITY_TARGETS,
    resolution: ABILITY_RESOLUTIONS,
};

/**
 * @param {any} value
 * @returns {string}
 */
function text(value) {
    return String(value ?? '').trim();
}

/**
 * @param {any} value
 * @param {number} fallback
 * @returns {number}
 */
function number(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Lo que impide usar una fila de habilidad.
 *
 * Esto **no** lo puede hacer el validador del compendio: alli las reglas son las de toda
 * fila —id, nombre, peso— y esto son las de este dominio. Un valor fuera de vocabulario
 * pasa esa validacion y luego no hace lo que dice.
 *
 * @param {any} row
 * @returns {string[]}
 */
export function validateAbility(row) {
    /** @type {string[]} */
    const errors = [];
    const name = text(row?.name) || text(row?.id) || '(sin nombre)';

    for (const [field, allowed] of Object.entries(CLOSED_FIELDS)) {
        const value = text(row?.[field]);
        if (!value) {
            errors.push(`${name}: falta "${field}".`);
        } else if (!allowed.includes(value)) {
            errors.push(
                `${name}: "${field}" dice "${value}", que no existe. Vale: ${allowed.join(', ')}.`,
            );
        }
    }

    // Usos por descanso en algo que no se descansa es un numero que nadie mira.
    if (text(row?.resource) === 'at_will' && row?.usesPerRest !== undefined) {
        errors.push(`${name}: "usesPerRest" no pinta nada en algo a voluntad.`);
    }
    if (text(row?.resource) !== 'at_will' && text(row?.resource) && !(number(row?.usesPerRest, 0) > 0)) {
        errors.push(`${name}: lo que se gasta tiene que decir cuántas veces ("usesPerRest").`);
    }

    if (row?.sorceryCost !== undefined && !(Number.isInteger(Number(row.sorceryCost)) && Number(row.sorceryCost) > 0)) {
        errors.push(`${name}: "sorceryCost" son los puntos de hechicería que cuesta: un número entero.`);
    }
    if (row?.pool !== undefined && !CLASS_POOL_IDS.includes(text(row.pool))) {
        errors.push(`${name}: "pool" dice "${text(row.pool)}", que no existe. Vale: ${CLASS_POOL_IDS.join(', ')}.`);
    }
    if (row?.poolCost !== undefined && !(Number.isInteger(Number(row.poolCost)) && Number(row.poolCost) > 0)) {
        errors.push(`${name}: "poolCost" son los puntos de la bolsa que cuesta: un número entero.`);
    }

    // Una salvacion sin CD es una salvacion contra que: el panel escribe «CD undefined».
    if (text(row?.resolution) === 'save' && !(number(row?.saveDc, 0) > 0)) {
        errors.push(`${name}: se salva contra algo, y no dice contra qué CD ("saveDc").`);
    }
    if (text(row?.resolution) !== 'save' && row?.saveDc !== undefined) {
        errors.push(`${name}: trae una CD y no pide salvación.`);
    }
    // R3: sobre uno mismo con un radio es «a tu alrededor»: salvan y reciben los de al lado.
    const around = text(row?.target) === 'self' && text(row?.area?.shape) === 'radius';
    // Salva el objetivo, no quien la usa: sobre uno mismo no hay nadie al otro lado.
    if (text(row?.resolution) === 'save' && text(row?.target) === 'self' && !around) {
        errors.push(`${name}: pide salvación y apunta a uno mismo; no salva nadie.`);
    }
    // Un área tiene que ser de una forma que el motor sepa dibujar.
    if (row?.area !== undefined && !['single', 'radius', 'line', 'cone'].includes(text(row?.area?.shape))) {
        errors.push(`${name}: el área dice "${text(row?.area?.shape)}", que no existe. Vale: single, radius, line, cone.`);
    }
    // Una salvacion que no hace dano, no cura y no deja condicion es un dado que se tira
    // para nada: el motor la resuelve y no cambia nada en el tablero.
    if (text(row?.resolution) === 'save'
        && !text(row?.damage) && !text(row?.healing) && !text(row?.condition)) {
        errors.push(`${name}: se salva de nada — ni daño, ni cura, ni condición.`);
    }

    // R4 (DR3): la magia solo existe en el grimorio del código.
    const magic = magicInData(row);
    if (magic) errors.push(magic);

    // Curar a un enemigo o hacer dano a uno mismo es casi siempre una fila mal copiada.
    if (text(row?.healing) && text(row?.target) === 'enemy') {
        errors.push(`${name}: cura, y apunta a un enemigo.`);
    }
    if (text(row?.damage) && text(row?.target) === 'self' && !around) {
        errors.push(`${name}: hace daño, y apunta a uno mismo.`);
    }

    return errors;
}

/**
 * Todas las de la bateria que no se pueden usar.
 *
 * @param {any} compendium
 * @returns {string[]}
 */
export function validateAbilities(compendium) {
    if (!compendium?.has?.('habilidades')) return [];
    return compendium.find('habilidades', {})
        .flatMap((/** @type {any} */ row) => validateAbility(row));
}

/**
 * Una fila del compendio con la forma que el catalogo del motor espera.
 *
 * @param {any} row
 * @returns {any}
 */
export function asAbility(row) {
    /** @type {any} */
    const ability = {
        id: text(row?.id),
        name: text(row?.name),
        description: text(row?.note),
        cost: text(row?.cost),
        resource: text(row?.resource),
        target: text(row?.target),
        resolution: text(row?.resolution),
    };

    if (number(row?.usesPerRest, 0) > 0) ability.usesPerRest = number(row.usesPerRest, 1);
    // La Metamagia del hechicero: lo que cuesta en puntos de hechicería (rules/sorcery.js).
    if (number(row?.sorceryCost, 0) > 0) ability.sorceryCost = number(row.sorceryCost, 1);
    if (CLASS_POOL_IDS.includes(text(row?.pool)) && number(row?.poolCost, 0) > 0) {
        ability.pool = text(row.pool);
        ability.poolCost = number(row.poolCost, 1);
    }
    // El alcance va siempre, aunque sea cuerpo a cuerpo: `describeAbility` lo escribe, y
    // sin el sale «undefined ft» en la lista de todo el que no sea sobre si mismo.
    ability.rangeFeet = Math.max(0, number(row?.rangeFeet, 5));
    if (number(row?.saveDc, 0) > 0) ability.saveDc = number(row.saveDc, 10);
    if (text(row?.damage)) ability.damage = text(row.damage);
    if (text(row?.damageType)) ability.damageType = text(row.damageType);
    if (text(row?.healing)) ability.healing = text(row.healing);
    // `party.js` saca el modificador de salvacion de aqui: sin esto todo salvaba por
    // destreza, y una zarza que te agarra las piernas se esquivaba igual que un rayo.
    if (text(row?.saveAbility)) ability.saveAbility = text(row.saveAbility);
    // Y sin la condicion, «Sueño pesado» tiraba la salvacion y no pasaba nada.
    if (text(row?.condition)) {
        ability.condition = text(row.condition);
        ability.conditionRounds = Math.max(1, number(row?.conditionRounds, 1));
    }
    // R3: el área, el elemento y lo que deja en el suelo.
    if (row?.area && typeof row.area === 'object') ability.area = { shape: text(row.area.shape), size: number(row.area.size, 0) };
    if (text(row?.element)) ability.element = text(row.element);
    if (text(row?.leaves)) ability.leaves = text(row.leaves);

    return ability;
}

/**
 * Lo que sabe hacer alguien de esa clase a ese nivel.
 *
 * Lo comun —vendar, cubrirse, dar la voz— sale con cualquier clase: son cosas que sabe
 * cualquiera que haya salido dos veces de casa, y dejarlas fuera obligaria a repetirlas en
 * cada clase del archivo.
 *
 * @param {Object} input
 * @param {any} input.compendium
 * @param {string} [input.className]
 * @param {number} [input.level]
 * @param {string} [input.race] Su raza: las que da la sangre (el aliento del dracónido) solo
 *   salen con ella (`when.race`). Sin raza, ninguna de esas.
 * @returns {any[]}
 */
export function abilitiesFor({ compendium, className = '', level = 1, race = '' }) {
    if (!compendium?.has?.('habilidades')) return [];

    const at = Math.max(1, Math.round(number(level, 1)));
    // Sin tildes ni género: «Pícara» aprende lo del «picaro»; «Paladín», lo del «paladin».
    // Antes, con tilde, una pícara o un bárbaro empezaban sin las habilidades de su clase.
    const stem = (/** @type {any} */ name) => text(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[aoe]$/, '');
    const wanted = stem(className);
    const blood = plainWord(race);

    return compendium.find('habilidades', { kind: 'habilidad' })
        .filter((/** @type {any} */ row) => {
            // R3: las que solo da el árbol de la clase (idea 48) no se aprenden subiendo.
            if (row.when?.tree === true) return false;
            // Lo de los bichos (el aliento de un dragón) no lo aprende nadie del grupo.
            if (row.when?.monster === true) return false;
            if (!racialMatch(row, blood)) return false;
            if (number(row.level, 1) > at) return false;
            const classes = (row.when?.class ?? []).map(text).map(c => (c === '*' ? c : stem(c)));
            if (classes.length === 0 || classes.includes('*')) return true;
            return wanted ? classes.includes(wanted) : false;
        })
        .map(asAbility);
}

/**
 * @param {any} value
 * @returns {string} Sin tildes y en minúsculas: «Dracónido rojo» → «draconido rojo».
 */
function plainWord(value) {
    return text(value).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Si una fila que pide raza (`when.race`) vale para esta. Las que no piden raza valen
 * siempre. La raza se compara por su id sin «raza-» o por su nombre: «draconido-rojo» y
 * «Dracónido rojo» son la misma.
 *
 * @param {any} row
 * @param {string} blood La raza de quien aprende, ya sin tildes.
 * @returns {boolean}
 */
function racialMatch(row, blood) {
    const races = (Array.isArray(row?.when?.race) ? row.when.race : []).map(plainWord).filter(Boolean);
    if (races.length === 0) return true;
    if (!blood) return false;
    const said = blood.replace(/^raza-/, '').replace(/-/g, ' ');
    return races.some((/** @type {string} */ r) => r.replace(/-/g, ' ') === said);
}

/**
 * Si una habilidad no la aprende nadie con un maestro: la de una raza o la de un bicho.
 *
 * @param {any} row
 * @returns {boolean}
 */
export function bornWith(row) {
    return row?.when?.monster === true || (Array.isArray(row?.when?.race) && row.when.race.length > 0);
}

/**
 * Las clases que la bateria conoce, para poder ofrecerlas.
 *
 * @param {any} compendium
 * @returns {string[]}
 */
export function classesOf(compendium) {
    if (!compendium?.has?.('habilidades')) return [];

    const found = compendium.find('habilidades', { kind: 'habilidad' })
        .flatMap((/** @type {any} */ row) => (row.when?.class ?? []).map(text))
        .filter((/** @type {string} */ name) => name && name !== '*');

    return [...new Set(found)].sort();
}

/**
 * La habilidad con su nombre delante, para una lista.
 *
 * Lo de detras lo cuenta `describeAbility` del motor, que ya sabia hacerlo y ademas
 * mejor: conoce las etiquetas, la CD de salvacion y las condiciones. Escribir aqui una
 * segunda version era tener dos sitios donde arreglar lo mismo.
 *
 * @param {any} ability
 * @returns {string}
 */
export function nameAndAbility(ability) {
    if (!ability) return '';
    return `${text(ability.name)} · ${describeAbility(ability)}`;
}
