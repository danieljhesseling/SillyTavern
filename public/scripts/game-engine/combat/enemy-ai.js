/**
 * Tactical enemy AI.
 *
 * Deterministic on purpose. A monster that follows legible rules is cheaper than one
 * driven by a language model, and it also makes a better game: in a tactical fight the
 * player is supposed to be able to predict what the enemy will do and plan against it.
 * Gloomhaven is built on exactly that.
 *
 * Every function here returns a *plan* rather than performing anything. The caller applies
 * it. That is what lets the whole AI be tested exhaustively, which is the only reason to
 * trust an opponent nobody is supervising.
 *
 * Two things it fixes from the version inside party.js: movement went in a straight line
 * via Math.sign and walked through walls, and the attack range was hard-coded to five feet
 * no matter what the creature was holding.
 *
 * See wiki/ROADMAP.md, Fase B (B2).
 */

import { cellKey, getCoverBonus } from '../board/terrain.js';
import { isHigh } from '../board/heights.js';
import { findPath, getReachableCells, getPathCost } from '../board/pathfinding.js';

/** Fraction of maximum hit points below which a coward runs. */
export const FLEE_HP_FRACTION = 0.25;

/** Assumed when a creature declares no speed. */
export const DEFAULT_SPEED_FEET = 30;

/** Assumed when a creature declares no reach. */
export const DEFAULT_ATTACK_RANGE_FEET = 5;

/**
 * @typedef {'aggressive'|'skirmisher'|'guardian'|'coward'|'object'} TacticalProfile
 */

/** @type {Record<string, {label: string, description: string}>} */
export const TACTICAL_PROFILES = {
    aggressive: {
        label: 'Agresivo',
        description: 'Va a por el más cercano por el camino más corto, y ataca.',
    },
    skirmisher: {
        label: 'Escaramuzador',
        description: 'Guarda la distancia: se aparta de quien le pega de cerca, y dispara.',
    },
    guardian: {
        label: 'Guardián',
        description: 'Se pone entre la amenaza y el más herido de los suyos.',
    },
    coward: {
        label: 'Cobarde',
        description: 'Pelea mientras está entero; malherido, huye.',
    },
    // E1.1 de wiki/ROADMAP_ENTRETENIDO.md: lo que hay que romper (los cristales del ritual, un
    // ídolo). Tiene CA y vida, como los objetos de 5e, y no tiene turno.
    object: {
        label: 'Objeto',
        description: 'No se mueve ni ataca: está ahí para romperlo (un cristal, un ídolo, un altar).',
    },
};

export const DEFAULT_PROFILE = 'aggressive';

/** E1.1: el perfil de lo que no es una criatura. */
export const OBJECT_PROFILE = 'object';

/**
 * E1.1: si un enemigo del tablero es un objeto que romper.
 *
 * @param {{profile?: string}|null|undefined} enemy
 * @returns {boolean}
 */
export function isObjectFoe(enemy) {
    return String(enemy?.profile ?? '').trim() === OBJECT_PROFILE;
}

/**
 * @typedef {Object} Combatant
 * @property {string} id
 * @property {number} gridX
 * @property {number} gridY
 * @property {number} [currentHp]
 * @property {number} [maxHp]
 * @property {number} [speedFeet]
 * @property {number} [attackRangeFeet]
 * @property {TacticalProfile} [profile]
 * @property {string} [role] R7: tanque, tirador, sanador, líder o bruto.
 * @property {string} [tactic] R7: la táctica de su bando (rodear, linea, proteger).
 */

/**
 * @typedef {Object} TurnPlan
 * @property {string|null} focusId        Whom it decided to go after.
 * @property {Array<{x: number, y: number}>} path   Including the starting cell.
 * @property {{x: number, y: number}} destination
 * @property {number} movementCostFeet
 * @property {'attack'|'none'} action
 * @property {string|null} targetId
 * @property {string} rationale           One line for the combat log.
 */

/** @param {number} cells */
const cellsToFeet = (cells) => cells * 5;

/** @param {number} feet */
const feetToCells = (feet) => Math.max(0, Math.floor((Number(feet) || 0) / 5));

/** @param {Combatant} c */
const speedOf = (c) => (Number.isFinite(Number(c?.speedFeet)) ? Number(c.speedFeet) : DEFAULT_SPEED_FEET);

/** @param {Combatant} c */
const rangeOf = (c) => (Number.isFinite(Number(c?.attackRangeFeet)) ? Number(c.attackRangeFeet) : DEFAULT_ATTACK_RANGE_FEET);

/** @param {number} ax @param {number} ay @param {number} bx @param {number} by */
function chebyshevFeet(ax, ay, bx, by) {
    return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) * 5;
}

/**
 * Final tie-break between cells that are tactically identical.
 *
 * Without it the winner depends on the order the flood fill happened to visit cells, which
 * is stable within a build but not something anyone can reason about. A fixed top-left
 * preference costs nothing and means the same situation always produces the same move —
 * which is the whole promise of a deterministic opponent.
 *
 * @param {{gridX: number, gridY: number}} a
 * @param {{gridX: number, gridY: number}} b
 */
function compareCells(a, b) {
    return a.gridY - b.gridY || a.gridX - b.gridX;
}

/**
 * @param {Combatant} c
 * @returns {number} 0..1
 */
export function healthFraction(c) {
    const max = Number(c?.maxHp) || 0;
    if (max <= 0) return 1;
    return Math.max(0, Math.min(1, (Number(c?.currentHp) || 0) / max));
}

/**
 * Cells a creature may not enter because somebody else is standing there.
 * @param {Combatant[]} combatants
 * @param {string} [exceptId]
 * @returns {Set<string>}
 */
export function buildOccupiedSet(combatants, exceptId) {
    const occupied = new Set();
    for (const c of combatants || []) {
        if (!c || c.id === exceptId) continue;
        occupied.add(cellKey(c.gridX, c.gridY));
    }
    return occupied;
}

/**
 * Picks whom to go after: the one that can actually be reached soonest, breaking ties on
 * the lowest hit points. Path distance rather than straight-line distance, so a target
 * behind a wall stops looking closer than it is.
 *
 * @param {Combatant} actor
 * @param {Combatant[]} targets
 * @param {import('../board/terrain.js').BoardTerrain} terrain
 * @param {number} gridWidth @param {number} gridHeight
 * @param {Set<string>} occupied
 * @returns {{ target: Combatant, distanceFeet: number, reachable: boolean } | null}
 */
export function selectFocus(actor, targets, terrain, gridWidth, gridHeight, occupied) {
    const candidates = (targets || []).filter(t => t && (Number(t.currentHp) || 0) > 0);
    if (candidates.length === 0) return null;

    const scored = candidates.map(target => {
        // The target's own cell is occupied by the target, so path next to it instead.
        const withoutTarget = new Set(occupied);
        withoutTarget.delete(cellKey(target.gridX, target.gridY));

        const path = findPath(
            terrain, actor.gridX, actor.gridY, target.gridX, target.gridY,
            gridWidth, gridHeight, { occupied: withoutTarget },
        );

        return {
            target,
            reachable: path !== null,
            distanceFeet: path
                ? cellsToFeet(getPathCost(terrain, path))
                : chebyshevFeet(actor.gridX, actor.gridY, target.gridX, target.gridY),
        };
    });

    // Reachable targets always beat unreachable ones, then concentration priority if close,
    // then nearest, then most wounded.
    scored.sort((a, b) => {
        if (a.reachable !== b.reachable) return a.reachable ? -1 : 1;
        const aConc = Boolean(/** @type {any} */ (a.target)?.concentrating);
        const bConc = Boolean(/** @type {any} */ (b.target)?.concentrating);
        if (aConc !== bConc && Math.abs(a.distanceFeet - b.distanceFeet) <= 10) {
            return aConc ? -1 : 1;
        }
        return a.distanceFeet - b.distanceFeet
            || healthFraction(a.target) - healthFraction(b.target);
    });

    return scored[0];
}

/**
 * The reachable cell that gets the actor within attack range of the target, as cheaply as
 * possible. Returns null when no such cell is reachable this turn.
 *
 * @param {Combatant} actor
 * @param {Combatant} target
 * @param {number} attackRangeFeet
 * @param {import('../board/terrain.js').BoardTerrain} terrain
 * @param {number} gridWidth @param {number} gridHeight
 * @param {Set<string>} occupied
 * @returns {{ x: number, y: number, cost: number } | null}
 */
function findApproachCell(actor, target, attackRangeFeet, terrain, gridWidth, gridHeight, occupied, allies = [], highOnly = false) {
    const reachable = getReachableCells(
        terrain, actor.gridX, actor.gridY, speedOf(actor), gridWidth, gridHeight, { occupied },
    );

    // R7 del roadmap de profundidad: la táctica del bando elige entre las casillas buenas.
    // Los que rodean buscan la que deja al objetivo entre ellos y un aliado (el flanco); los
    // que forman línea, la que está pegada a uno de los suyos.
    const friends = (allies || []).filter(a => a && a.id !== actor.id && (Number(a.currentHp) || 0) > 0);
    /** @param {{gridX: number, gridY: number}} cell @returns {number} */
    const tacticScore = (cell) => {
        if (actor.tactic === 'rodear') {
            const ox = 2 * target.gridX - cell.gridX;
            const oy = 2 * target.gridY - cell.gridY;
            return friends.some(f => f.gridX === ox && f.gridY === oy) ? 0 : 1;
        }
        if (actor.tactic === 'linea') {
            return friends.some(f => Math.max(Math.abs(f.gridX - cell.gridX), Math.abs(f.gridY - cell.gridY)) === 1) ? 0 : 1;
        }
        return 0;
    };

    // B1 + Oleada C4: evitar superficies dañinas (`hotCells`), buscar altura y cobertura para tiradores/lanzadores.
    const isRanged = attackRangeFeet > 5 || actor.role === 'tirador' || actor.role === 'lanzador';
    /** @param {{gridX: number, gridY: number}} cell @returns {number} */
    const hotScore = (cell) => (terrain?.hotCells?.has(cellKey(cell.gridX, cell.gridY)) ? 1 : 0);
    /** @param {{gridX: number, gridY: number}} cell @returns {number} */
    const heightScore = (cell) => (isRanged && isHigh(terrain, cell.gridX, cell.gridY) ? 0 : 1);
    /** @param {{gridX: number, gridY: number}} cell @returns {number} */
    const coverScore = (cell) => (isRanged && getCoverBonus(terrain, cell.gridX, cell.gridY) > 0 ? 0 : 1);

    const inRange = reachable
        .filter(cell => chebyshevFeet(cell.gridX, cell.gridY, target.gridX, target.gridY) <= attackRangeFeet)
        .filter(cell => !highOnly || isHigh(terrain, cell.gridX, cell.gridY))
        .sort((a, b) => hotScore(a) - hotScore(b)
            || tacticScore(a) - tacticScore(b)
            || heightScore(a) - heightScore(b)
            || coverScore(a) - coverScore(b)
            || a.cost - b.cost
            || chebyshevFeet(a.gridX, a.gridY, target.gridX, target.gridY)
             - chebyshevFeet(b.gridX, b.gridY, target.gridX, target.gridY)
            || compareCells(a, b));

    if (inRange.length === 0) return null;
    return { x: inRange[0].gridX, y: inRange[0].gridY, cost: inRange[0].cost };
}

/**
 * The reachable cell that gets furthest from every threat. Used by fleeing and by
 * skirmishers backing out of melee.
 *
 * @param {Combatant} actor
 * @param {Combatant[]} threats
 * @param {import('../board/terrain.js').BoardTerrain} terrain
 * @param {number} gridWidth @param {number} gridHeight
 * @param {Set<string>} occupied
 * @param {number} [minDistanceFeet] Stop looking once this far away; 0 means as far as possible.
 * @returns {{ x: number, y: number, cost: number } | null}
 */
function findRetreatCell(actor, threats, terrain, gridWidth, gridHeight, occupied, minDistanceFeet = 0) {
    const reachable = getReachableCells(
        terrain, actor.gridX, actor.gridY, speedOf(actor), gridWidth, gridHeight, { occupied },
    );
    if (reachable.length === 0) return null;

    /** @param {number} x @param {number} y */
    const nearestThreatFeet = (x, y) => threats.reduce(
        (min, t) => Math.min(min, chebyshevFeet(x, y, t.gridX, t.gridY)),
        Infinity,
    );

    const scored = reachable
        .map(cell => ({ cell, safety: nearestThreatFeet(cell.gridX, cell.gridY) }))
        .filter(entry => minDistanceFeet <= 0 || entry.safety >= minDistanceFeet)
        // Furthest from danger, and among equals the one that spent least getting there.
        .sort((a, b) => b.safety - a.safety || a.cell.cost - b.cell.cost || compareCells(a.cell, b.cell));

    if (scored.length === 0) return null;
    const best = scored[0];
    return { x: best.cell.gridX, y: best.cell.gridY, cost: best.cell.cost };
}

/**
 * Builds the path the actor actually walks to a chosen destination.
 * @returns {Array<{x: number, y: number}>}
 */
function pathTo(actor, destination, terrain, gridWidth, gridHeight, occupied) {
    if (destination.x === actor.gridX && destination.y === actor.gridY) {
        return [{ x: actor.gridX, y: actor.gridY }];
    }
    return findPath(
        terrain, actor.gridX, actor.gridY, destination.x, destination.y,
        gridWidth, gridHeight, { occupied },
    ) || [{ x: actor.gridX, y: actor.gridY }];
}

/**
 * Only the position is needed, so the parameter is typed to that: it is also called with
 * a bare origin when there is no actor at all.
 * @param {{gridX: number, gridY: number}} actor
 * @param {string} rationale
 * @param {string|null} [focusId]
 * @returns {TurnPlan}
 */
function standStill(actor, rationale, focusId = null) {
    return {
        focusId,
        path: [{ x: actor.gridX, y: actor.gridY }],
        destination: { x: actor.gridX, y: actor.gridY },
        movementCostFeet: 0,
        action: 'none',
        targetId: null,
        rationale,
    };
}

/**
 * Decides what an enemy does on its turn.
 *
 * @param {Object} input
 * @param {Combatant} input.actor
 * @param {Combatant[]} input.targets      The party.
 * @param {Combatant[]} [input.allies]     The actor's own side, for the guardian profile.
 * @param {import('../board/terrain.js').BoardTerrain} input.terrain
 * @param {number} input.gridWidth
 * @param {number} input.gridHeight
 * @returns {TurnPlan}
 */
export function planEnemyTurn({ actor, targets, allies = [], terrain, gridWidth, gridHeight }) {
    if (!actor) return standStill({ gridX: 0, gridY: 0 }, 'No hay nadie a quien mover.');

    const profile = TACTICAL_PROFILES[actor.profile] ? actor.profile : DEFAULT_PROFILE;
    // E1.1: un objeto (el cristal del ritual) no se mueve ni ataca: está ahí para romperlo.
    if (profile === OBJECT_PROFILE) return standStill(actor, 'Es un objeto: no hace nada.');
    const occupied = buildOccupiedSet([...(targets || []), ...(allies || [])], actor.id);
    const living = (targets || []).filter(t => t && (Number(t.currentHp) || 0) > 0);

    if (living.length === 0) {
        return standStill(actor, 'No queda nadie contra quien pelear.');
    }

    // A coward that is badly hurt stops caring about everything else.
    if (profile === 'coward' && healthFraction(actor) < FLEE_HP_FRACTION) {
        const retreat = findRetreatCell(actor, living, terrain, gridWidth, gridHeight, occupied);
        if (!retreat || (retreat.x === actor.gridX && retreat.y === actor.gridY)) {
            return standStill(actor, 'Acorralado, y demasiado herido para pelear bien.');
        }
        return {
            focusId: null,
            path: pathTo(actor, retreat, terrain, gridWidth, gridHeight, occupied),
            destination: { x: retreat.x, y: retreat.y },
            movementCostFeet: cellsToFeet(retreat.cost),
            action: 'none',
            targetId: null,
            rationale: 'Malherido: se retira.',
        };
    }

    const focus = selectFocus(actor, living, terrain, gridWidth, gridHeight, occupied);
    if (!focus) return standStill(actor, 'No llega a nadie.');

    const range = rangeOf(actor);
    // R7: el tirador va a por el más débil que pueda alcanzar este turno, no al más cercano.
    const weakest = actor.role === 'tirador'
        ? [...living]
            .filter(t => chebyshevFeet(actor.gridX, actor.gridY, t.gridX, t.gridY) <= range + speedOf(actor))
            .sort((a, b) => healthFraction(a) - healthFraction(b) || compareCells({ gridX: a.gridX, gridY: a.gridY }, { gridX: b.gridX, gridY: b.gridY }))[0]
        : null;
    const target = weakest ?? focus.target;

    // A skirmisher caught in melee gives ground before shooting.
    if (profile === 'skirmisher' && range > 5) {
        const threatsInMelee = living.filter(
            t => chebyshevFeet(actor.gridX, actor.gridY, t.gridX, t.gridY) <= 5,
        );
        if (threatsInMelee.length > 0) {
            const retreat = findRetreatCell(actor, threatsInMelee, terrain, gridWidth, gridHeight, occupied, 10);
            if (retreat) {
                const stillInRange = chebyshevFeet(retreat.x, retreat.y, target.gridX, target.gridY) <= range;
                return {
                    focusId: target.id,
                    path: pathTo(actor, retreat, terrain, gridWidth, gridHeight, occupied),
                    destination: { x: retreat.x, y: retreat.y },
                    movementCostFeet: cellsToFeet(retreat.cost),
                    action: stillInRange ? 'attack' : 'none',
                    targetId: stillInRange ? target.id : null,
                    rationale: stillInRange
                        ? 'Se aparta del cuerpo a cuerpo y dispara.'
                        : 'Se aparta del cuerpo a cuerpo, y pierde el tiro.',
                };
            }
        }
    }

    // A guardian tries to stand between the threat and whoever on its side is worst off.
    if (profile === 'guardian') {
        const wounded = (allies || [])
            .filter(a => a && a.id !== actor.id && (Number(a.currentHp) || 0) > 0)
            .sort((a, b) => healthFraction(a) - healthFraction(b))[0];

        if (wounded) {
            const midX = Math.round((wounded.gridX + target.gridX) / 2);
            const midY = Math.round((wounded.gridY + target.gridY) / 2);
            const reachable = getReachableCells(
                terrain, actor.gridX, actor.gridY, speedOf(actor), gridWidth, gridHeight, { occupied },
            );
            const interpose = reachable
                .map(cell => ({
                    cell,
                    offset: chebyshevFeet(cell.gridX, cell.gridY, midX, midY),
                }))
                .sort((a, b) => a.offset - b.offset || a.cell.cost - b.cell.cost || compareCells(a.cell, b.cell))[0];

            if (interpose) {
                const destination = { x: interpose.cell.gridX, y: interpose.cell.gridY };
                const inRange = chebyshevFeet(destination.x, destination.y, target.gridX, target.gridY) <= range;
                return {
                    focusId: target.id,
                    path: pathTo(actor, destination, terrain, gridWidth, gridHeight, occupied),
                    destination,
                    movementCostFeet: cellsToFeet(interpose.cell.cost),
                    action: inRange ? 'attack' : 'none',
                    targetId: inRange ? target.id : null,
                    rationale: inRange
                        ? 'Cubre a un aliado y golpea.'
                        : 'Se pone delante de un aliado para cubrirlo.',
                };
            }
        }
    }

    // Everything else, and every profile that found nothing special to do: close and hit.
    const alreadyInRange = chebyshevFeet(actor.gridX, actor.gridY, target.gridX, target.gridY) <= range;
    // B1: quien dispara y no está en alto sube, si puede sin perder el tiro.
    const climb = alreadyInRange && range > 5 && !isHigh(terrain, actor.gridX, actor.gridY)
        ? findApproachCell(actor, target, range, terrain, gridWidth, gridHeight, occupied, allies, true)
        : null;
    if (climb) {
        return {
            focusId: target.id,
            path: pathTo(actor, climb, terrain, gridWidth, gridHeight, occupied),
            destination: { x: climb.x, y: climb.y },
            movementCostFeet: cellsToFeet(climb.cost),
            action: 'attack',
            targetId: target.id,
            rationale: 'Sube a lo alto, y dispara.',
        };
    }
    if (alreadyInRange) {
        return {
            focusId: target.id,
            path: [{ x: actor.gridX, y: actor.gridY }],
            destination: { x: actor.gridX, y: actor.gridY },
            movementCostFeet: 0,
            action: 'attack',
            targetId: target.id,
            rationale: 'Ya lo tiene a tiro: ataca.',
        };
    }

    const approach = findApproachCell(actor, target, range, terrain, gridWidth, gridHeight, occupied, allies);
    if (approach) {
        return {
            focusId: target.id,
            path: pathTo(actor, approach, terrain, gridWidth, gridHeight, occupied),
            destination: { x: approach.x, y: approach.y },
            movementCostFeet: cellsToFeet(approach.cost),
            action: 'attack',
            targetId: target.id,
            rationale: actor.tactic === 'rodear' ? 'Rodea para flanquear, y ataca.'
                : actor.tactic === 'linea' ? 'Forma con los suyos, y ataca.'
                    : 'Acorta la distancia y ataca.',
        };
    }

    // Cannot reach it this turn: get as close as the legs allow.
    const reachable = getReachableCells(
        terrain, actor.gridX, actor.gridY, speedOf(actor), gridWidth, gridHeight, { occupied },
    );
    // M4: lo cerca que queda cada casilla **andando** hasta el objetivo, no en línea recta.
    // Tras una pared, la más cercana en línea recta era quedarse donde estaba: el lobo que se
    // metía en la tienda de Madam Eva se quedaba dentro, «No puede acercarse más», ronda tras
    // ronda. A campo abierto sale lo mismo que antes.
    const fromTarget = new Map(getReachableCells(
        terrain, target.gridX, target.gridY, gridWidth * gridHeight * 10, gridWidth, gridHeight, {},
    ).map(cell => [cellKey(cell.gridX, cell.gridY), cell.cost]));
    const closest = reachable
        .map(cell => ({
            cell,
            walk: fromTarget.get(cellKey(cell.gridX, cell.gridY)) ?? Infinity,
            distance: chebyshevFeet(cell.gridX, cell.gridY, target.gridX, target.gridY),
        }))
        .sort((a, b) => a.walk - b.walk || a.distance - b.distance || a.cell.cost - b.cell.cost || compareCells(a.cell, b.cell))[0];

    if (!closest || (closest.cell.gridX === actor.gridX && closest.cell.gridY === actor.gridY)) {
        return standStill(actor, 'No puede acercarse más.', target.id);
    }

    return {
        focusId: target.id,
        path: pathTo(actor, { x: closest.cell.gridX, y: closest.cell.gridY }, terrain, gridWidth, gridHeight, occupied),
        destination: { x: closest.cell.gridX, y: closest.cell.gridY },
        movementCostFeet: cellsToFeet(closest.cell.cost),
        action: 'none',
        targetId: null,
        rationale: 'Avanza, pero no llega este turno.',
    };
}

/**
 * Lists the profiles for an editor, as [value, label] pairs.
 * @returns {Array<[string, string]>}
 */
export function getProfileOptions() {
    return Object.entries(TACTICAL_PROFILES).map(([value, definition]) => [value, definition.label]);
}

/**
 * Oleada 3 (M5.3): puntuación táctica élite de un objetivo para romper concentración,
 * rematar objetivos vulnerables o evitar superficies dañinas.
 * @param {{enemy: any, target: any, surfaces?: any[]}} input
 * @returns {number}
 */
export function scoreEliteTarget({ enemy, target, surfaces = [] }) {
    if (!target || (Number(target.hp ?? target.currentHp) || 0) <= 0) return -999;
    let score = 0;
    if (target.concentration) score += 40;
    const conds = (Array.isArray(target.activeConditions) ? target.activeConditions : []).map(String);
    if (conds.some(c => /prone|stunned|paralyzed|restrained/i.test(c))) score += 25;
    const hp = Number(target.hp ?? target.currentHp) || 1;
    const max = Math.max(1, Number(target.maxHp) || hp);
    if (hp / max <= 0.35) score += 15;
    if (enemy?.profile === 'skirmisher') {
        const dist = chebyshevFeet(Number(enemy.gridX) || 0, Number(enemy.gridY) || 0, Number(target.gridX ?? target.x) || 0, Number(target.gridY ?? target.y) || 0);
        if (dist >= 15) score += 10;
    }
    const dangerous = (Array.isArray(surfaces) ? surfaces : []).some(s => s
        && Number(s.x) === Number(target.gridX ?? target.x)
        && Number(s.y) === Number(target.gridY ?? target.y)
        && /fuego|acido|agua_electrificada/.test(String(s.kind)));
    if (dangerous) score -= 12;
    return score;
}

/**
 * Evalúa si un enemigo pide tregua o huye tras caer su jefe.
 * @param {{enemy: any, bossDead?: boolean, alliesAlive?: number}} input
 * @returns {{action: 'fight'|'flee'|'yield', line: string}}
 */
export function shouldYieldOrFlee({ enemy, bossDead = false, alliesAlive = 1 }) {
    if (!enemy || enemy.boss || enemy.legendary) return { action: 'fight', line: '' };
    const hp = Number(enemy.currentHp ?? enemy.hp) || 0;
    const max = Math.max(1, Number(enemy.maxHp) || hp);
    if (bossDead && alliesAlive <= 2 && hp / max <= 0.5) {
        return { action: 'yield', line: `${String(enemy.name ?? 'El enemigo')} suelta el arma al ver caer a su líder.` };
    }
    if (alliesAlive <= 0 && hp / max <= 0.3) {
        return { action: 'flee', line: `${String(enemy.name ?? 'El enemigo')} intenta huir al verse solo y malherido.` };
    }
    return { action: 'fight', line: '' };
}

/**
 * Oleada C4 — Devuelve una insignia concisa de la intención táctica de un enemigo (*Into the Breach*).
 * @param {{actor: any, targets: any[], allies?: any[], terrain: any, gridWidth: number, gridHeight: number, telegraphs?: any[]}} input
 */
export function describeEnemyIntent({ actor, targets, allies = [], terrain, gridWidth, gridHeight, telegraphs = [] }) {
    if (!actor) return { kind: 'idle', icon: 'fa-minus', label: 'Sin acción', detail: '', danger: 'low' };
    const id = String(actor.instanceId ?? actor.id ?? actor.name ?? '');
    const pending = (Array.isArray(telegraphs) ? telegraphs : []).find(tg => String(tg?.bossId ?? '') === id);
    if (pending) {
        return {
            kind: 'telegraph',
            icon: 'fa-triangle-exclamation',
            label: `Prepara ${pending.name}`,
            detail: `Impacta en ronda ${pending.resolvesOnRound} (CD ${pending.saveDc})`,
            danger: 'high',
        };
    }
    const plan = planEnemyTurn({ actor, targets, allies, terrain, gridWidth, gridHeight });
    if (plan.action === 'attack') {
        const tgt = (Array.isArray(targets) ? targets : []).find(t => String(t?.id) === String(plan.targetId));
        return {
            kind: 'attack',
            icon: rangeOf(actor) > 5 ? 'fa-crosshairs' : 'fa-khanda',
            label: tgt?.name ? `Ataca a ${tgt.name}` : 'Ataca',
            detail: plan.rationale,
            danger: 'med',
        };
    }
    if (/retira|huye/i.test(plan.rationale)) {
        return { kind: 'retreat', icon: 'fa-person-running', label: 'Se retira', detail: plan.rationale, danger: 'low' };
    }
    if (plan.movementCostFeet > 0) {
        return { kind: 'move', icon: 'fa-shoe-prints', label: 'Se reposiciona', detail: plan.rationale, danger: 'low' };
    }
    return { kind: 'hold', icon: 'fa-shield-halved', label: 'Aguanta posición', detail: plan.rationale, danger: 'low' };
}

export { feetToCells };
