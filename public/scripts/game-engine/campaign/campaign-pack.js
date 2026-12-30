/**
 * The campaign pack: reading one, and saying what is wrong with it.
 *
 * A pack is what a Gem gives you after chewing through a campaign book. The schema in
 * `campaign-pack-schema.js` publishes what the fields are; this says whether a given pack
 * hangs together. The difference matters more than it sounds: **where a generated pack
 * fails is almost never a missing field**. It is a quest pointing at a board that is not
 * there, an enemy placed on a wall, two companions with the same name, a map whose rows
 * are not all the same length. A JSON Schema cannot see any of that.
 *
 * Three kinds of finding, because they call for three different things from the person
 * holding the pack:
 *
 * - **errors** stop the import. Something is missing or contradictory and guessing would
 *   invent content the book never had.
 * - **warnings** do not. The pack imports and plays; something is merely odd, like a
 *   board no quest sends you to.
 * - **repairs** are what `normalizePack` already fixed. They are listed, never silent:
 *   a pack that got quietly rewritten is a pack whose author cannot learn anything.
 *
 * Pure. See wiki/archivo/ROADMAP_INGESTA_CAMPANAS_LIBROS.md (G2) · wiki/POR_HACER.md.
 */

import { CAMPAIGN_PACK_VERSION, OBJECTIVE_FIELDS, LOCATION_TYPES, TRAP_CONDITIONS } from './campaign-pack-schema.js';
import { OBJECTIVE_TYPES } from './scenarios.js';
import { ASCII_TERRAIN } from '../board/terrain.js';
import { getProfileOptions, DEFAULT_PROFILE } from '../combat/enemy-ai.js';
import { terrainFromAsciiMap, parseCellKey } from '../board/terrain.js';
import { findUnreachable, describeReachability } from '../board/reachability.js';
import { normalizeBoardGrid } from '../board/map-image.js';
import { validateZones } from '../board/zones.js';
import { normalizeElevation } from '../board/heights.js';
import { puzzleWarnings } from '../board/mechanisms.js';
import { checkDialogues } from './dialogues.js';
import { checkAvoid } from '../combat/avoid-fight.js';
import { checkParley } from '../combat/parley.js';
import { checkPlotScenes } from './plot-scenes.js';
import { PLACE_KINDS } from './town.js';
import { SKILLS } from '../rules/checks.js';
import { DEFAULT_SIGHT_SKILL } from './sights.js';
import { checkCampaignSucesos } from './suceso-triggers.js';
import { gateWarnings } from '../world/route-gates.js';
import { checkIntroductions } from './known-people.js';
import { checkCompanionStories } from './companion-stories.js';
import { isValidWorldMode, normalizeWorldMode, WORLD_MODES } from './world-mode.js';

/**
 * @typedef {Object} Issue
 * @property {string} path Where it is, in the author's own terms: `quests[1].boardId`.
 * @property {string} message What is wrong, and where to look.
 */

/**
 * @typedef {Object} PackReport
 * @property {boolean} ok Whether the pack can be imported.
 * @property {Issue[]} errors
 * @property {Issue[]} warnings
 * @property {Issue[]} repairs What normalising already put right.
 * @property {{world: string, locations: number, boards: number, enemies: number, confidants: number, items: number, quests: number, objectives: number}} counts
 */

/** Map characters that are not walkable floor. Everything else in the legend is. */
const BLOCKING = new Set(
    Object.entries(ASCII_TERRAIN)
        .filter(([, cell]) => cell.type === 'wall')
        .map(([char]) => char),
);

/** Every character the legend allows, plus the floor. */
const LEGAL_CHARS = new Set(['.', ...Object.keys(ASCII_TERRAIN)]);

/**
 * @param {string} value
 * @returns {string}
 */
function text(value) {
    return String(value ?? '').trim();
}

/**
 * An id from a name, for a pack that left one out.
 *
 * @param {string} name
 * @param {string} fallback
 * @returns {string}
 */
function slug(name, fallback) {
    const base = text(name).toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return base || fallback;
}

/**
 * Read a pack into the shape the importer expects, and say what had to be put right.
 *
 * Normalising is deliberately narrow. It fills in what can be derived without inventing
 * anything — an id from a name, a boolean from a truthy value, a dropped field the
 * contract does not have — and it leaves everything else exactly as written, so the
 * validator below reports it rather than papering over it.
 *
 * @param {any} raw
 * @returns {{pack: any, repairs: Issue[]}}
 */
export function normalizePack(raw) {
    /** @type {Issue[]} */
    const repairs = [];
    const source = (raw && typeof raw === 'object') ? raw : {};
    const list = (/** @type {any} */ value) => (Array.isArray(value) ? value.filter(Boolean) : []);

    const world = (source.world && typeof source.world === 'object') ? source.world : {};

    const boards = list(source.boards).map((board, index) => {
        const name = text(board.name);
        let id = text(board.id);
        if (!id) {
            id = slug(name, `board_${index + 1}`);
            repairs.push({ path: `boards[${index}]`, message: `Sin \`id\`: se ha usado "${id}", derivado del nombre.` });
        }
        return {
            ...board,
            id,
            name: name || id,
            locationName: text(board.locationName) || text(world.name),
            map: list(board.map).map(row => String(row)),
            partyStart: list(board.partyStart),
            enemies: list(board.enemies),
            ...(Array.isArray(board.floors) && board.floors.length > 0 ? { floors: list(board.floors) } : {}),
            ...(Array.isArray(board.rules) && board.rules.length > 0 ? { rules: list(board.rules) } : {}),
        };
    });

    // Las localidades declaradas a mano. Son opcionales: lo que no venga aquí se sigue
    // deduciendo de los tableros, como siempre — un paquete de ayer tiene que entrar hoy.
    const locations = list(source.locations).map((location, index) => {
        const name = text(location.name);
        const type = text(location.type);
        if (type && !LOCATION_TYPES.includes(type)) {
            repairs.push({
                path: `locations[${index}].type`,
                message: `"${type}" no es un tipo de localización; se ha dejado sin tipo.`,
            });
        }
        return {
            ...location,
            name,
            type: LOCATION_TYPES.includes(type) ? type : '',
            description: text(location.description),
            region: text(location.region),
            factionName: text(location.factionName),
        };
    });

    const quests = list(source.quests).map((quest, index) => {
        const name = text(quest.name);
        let id = text(quest.id);
        if (!id) {
            id = slug(name, `quest_${index + 1}`);
            repairs.push({ path: `quests[${index}]`, message: `Sin \`id\`: se ha usado "${id}", derivado del nombre.` });
        }

        const objectives = list(quest.objectives).map((objective, oIndex) => {
            const clean = { ...objective };
            // The contract has `optional`, and says so; `required` is the field authors
            // reach for anyway, and it means the opposite of nothing here.
            if ('required' in clean) {
                delete clean.required;
                repairs.push({
                    path: `quests[${index}].objectives[${oIndex}]`,
                    message: 'Se ha quitado `required`: el contrato solo tiene `optional`.',
                });
            }
            if ('optional' in clean) clean.optional = Boolean(clean.optional);
            return clean;
        });

        return { ...quest, id, name: name || id, objectives };
    });

    return {
        pack: {
            version: Number(source.version) || CAMPAIGN_PACK_VERSION,
            world: {
                ...world,
                name: text(world.name),
                ...(text(world.mode) && isValidWorldMode(world.mode) ? { mode: normalizeWorldMode(world.mode) } : {}),
                factions: list(world.factions),
                loreEntries: list(world.loreEntries),
            },
            confidants: list(source.confidants),
            bestiary: list(source.bestiary),
            items: list(source.items),
            locations,
            boards,
            quests,
            // El hilo del mundo (fase H). Se lee con tolerancia al importarlo; aqui solo
            // se conserva, para que normalizar un paquete no lo tire.
            plot: source.plot && typeof source.plot === 'object' ? source.plot : null,
            // Lo que un mundo escrito entero trae ademas (fase M): la gente con lo que
            // quiere y sabe, los rumores, los encargos del tablon y las habilidades que no
            // estan en el catalogo de serie. Opcionales: un paquete de ayer entra igual.
            npcs: list(source.npcs),
            rumors: list(source.rumors),
            contracts: list(source.contracts),
            abilities: list(source.abilities),
            // J8.1: las charlas con ramas. Se comprueban abajo, con `checkDialogues`.
            dialogues: list(source.dialogues),
            // J10.3 y D-J42: los sucesos propios de la campaña (`suceso-triggers.js`).
            sucesos: list(source.sucesos),
        },
        repairs,
    };
}

/**
 * Check one map: rectangular, walled all the way round, and drawn with legal characters.
 *
 * A map that is not rectangular is the most common thing a generated pack gets wrong, and
 * the one that looks most like nothing at all: a row one character short shifts every
 * wall after it and the board silently stops making sense.
 *
 * Un tablero dibujado (con `image`, J12.12) puede tener suelo en el borde: el mapa sigue
 * fuera del dibujo (el pasillo que sale por arriba), y el borde del tablero ya corta el paso.
 *
 * @param {string[]} map
 * @param {string} path
 * @param {Issue[]} errors
 * @param {{openEdges?: boolean}} [options]
 * @returns {{width: number, height: number}}
 */
function checkMap(map, path, errors, options = {}) {
    const height = map.length;
    if (height < 3) {
        errors.push({ path, message: 'El mapa necesita al menos tres filas para tener borde y suelo.' });
        return { width: 0, height };
    }

    const width = map[0].length;
    for (let y = 0; y < height; y++) {
        if (map[y].length !== width) {
            errors.push({
                path: `${path}[${y}]`,
                message: `Las filas no miden lo mismo: esta tiene ${map[y].length} y la primera ${width}. El mapa tiene que ser rectangular.`,
            });
            return { width: 0, height };
        }
        for (let x = 0; x < width; x++) {
            if (!LEGAL_CHARS.has(map[y][x])) {
                errors.push({ path: `${path}[${y}]`, message: `Carácter "${map[y][x]}" en x=${x}: no está en la leyenda.` });
                return { width: 0, height };
            }
        }
    }

    if (options.openEdges) return { width, height };

    const edge = [];
    for (let x = 0; x < width; x++) {
        if (!BLOCKING.has(map[0][x])) edge.push(`(${x},0)`);
        if (!BLOCKING.has(map[height - 1][x])) edge.push(`(${x},${height - 1})`);
    }
    for (let y = 0; y < height; y++) {
        if (!BLOCKING.has(map[y][0])) edge.push(`(0,${y})`);
        if (!BLOCKING.has(map[y][width - 1])) edge.push(`(${width - 1},${y})`);
    }
    if (edge.length > 0) {
        errors.push({
            path,
            message: `El borde exterior tiene que ser todo muro. Se sale por: ${edge.slice(0, 6).join(' ')}${edge.length > 6 ? '…' : ''}.`,
        });
    }

    return { width, height };
}

/**
 * Whether a cell is inside the map and standable.
 *
 * @param {string[]} map
 * @param {{width: number, height: number}} size
 * @param {any} cell
 * @returns {'ok'|'outside'|'blocked'}
 */
function cellState(map, size, cell) {
    const x = Number(cell?.x);
    const y = Number(cell?.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= size.width || y >= size.height) {
        return 'outside';
    }
    return BLOCKING.has(map[y][x]) ? 'blocked' : 'ok';
}

/**
 * Lo que trae un tablero dibujado (J12.8 a J12.12): el mapa en imagen, su cuadrícula, las
 * salas con nombre y las cotas. Todo opcional; lo que venga tiene que cuadrar con `map`.
 *
 * - `image`: la ruta del dibujo desde `public/` («mundos/strahd/mapas/sotano.png»).
 * - `grid`: `{cell, offsetX, offsetY, cols, rows}`, lo que escribe `tools/mapa-a-tablero.mjs`.
 *   Sus columnas y filas son las del `map`: si no, cada casilla caería sobre otra del dibujo.
 * - `zones`: las salas, `[{name, rect | cells, note}]` (`board/zones.js`).
 * - `elevation`: las cotas en pies, `{"x,y": 30}` (`board/heights.js`).
 *
 * @param {any} board
 * @param {string} path
 * @param {{width: number, height: number}} size
 * @param {Issue[]} errors
 * @param {Issue[]} warnings
 */
function checkDrawnBoard(board, path, size, errors, warnings) {
    // E1.5: los mecanismos que no se pueden resolver o no abren nada.
    for (const message of puzzleWarnings(board.map)) warnings.push({ path: `${path}.map`, message });

    if (board.image !== undefined) {
        const image = typeof board.image === 'string' ? board.image.trim() : '';
        if (!image) {
            errors.push({ path: `${path}.image`, message: '`image` es la ruta del dibujo desde public/, por ejemplo "mundos/strahd/mapas/sotano.png".' });
        } else if (/^[a-z]+:\/\//i.test(image)) {
            warnings.push({ path: `${path}.image`, message: 'Una imagen de internet no se ve sin conexión: mejor copiarla dentro de public/.' });
        }
    }

    if (board.grid !== undefined) {
        const grid = normalizeBoardGrid(board.grid);
        if (!grid) {
            errors.push({ path: `${path}.grid`, message: '`grid` necesita `cell` (el lado de la casilla en píxeles) y, si no empieza en la esquina, `offsetX` y `offsetY`.' });
        } else {
            if (grid.cols !== undefined && grid.cols !== size.width) {
                errors.push({ path: `${path}.grid.cols`, message: `La cuadrícula tiene ${grid.cols} columnas y el mapa ${size.width}: cada casilla caería sobre otra del dibujo.` });
            }
            if (grid.rows !== undefined && grid.rows !== size.height) {
                errors.push({ path: `${path}.grid.rows`, message: `La cuadrícula tiene ${grid.rows} filas y el mapa ${size.height}: cada casilla caería sobre otra del dibujo.` });
            }
            if (board.image === undefined) {
                warnings.push({ path: `${path}.grid`, message: 'Hay cuadrícula pero no `image`: no hay dibujo sobre el que caiga.' });
            }
        }
    }

    if (board.zones !== undefined) {
        const found = validateZones(board.zones, size.width, size.height, {
            path: `${path}.zones`,
            terrain: terrainFromAsciiMap(board.map),
        });
        errors.push(...found.errors);
        warnings.push(...found.warnings);
    }

    if (board.elevation !== undefined) {
        if (!board.elevation || typeof board.elevation !== 'object' || Array.isArray(board.elevation)) {
            errors.push({ path: `${path}.elevation`, message: 'Las cotas van como {"x,y": pies}, por ejemplo {"4,2": 30}.' });
        } else {
            const kept = normalizeElevation(board.elevation);
            const odd = Object.entries(board.elevation)
                .filter(([key, feet]) => !parseCellKey(key) || typeof feet === 'boolean' || !Number.isFinite(Number(feet)));
            if (odd.length > 0) {
                errors.push({ path: `${path}.elevation`, message: `${odd.length} cota(s) no se entienden: la casilla va "x,y" y la altura en pies, con un número.` });
            }
            const outside = Object.keys(kept).filter(key => {
                const [x, y] = key.split(',').map(Number);
                return x < 0 || y < 0 || x >= size.width || y >= size.height;
            });
            if (outside.length > 0) {
                errors.push({ path: `${path}.elevation`, message: `${outside.length} cota(s) caen fuera del mapa, que mide ${size.width}x${size.height}: ${outside.slice(0, 4).join(' ')}.` });
            }
        }
    }
}

/**
 * J5.2: las trampas de un tablero (`traps`), como las lee `trapsFromPack`. Cada una en una
 * casilla de suelo del mapa y fuera de donde empieza el grupo; lo demás son avisos, porque una
 * trampa a medias se juega igual.
 *
 * `pack-fill.js` ya ha puesto en su sitio las que venían sin casilla (o en un tablero sin mapa)
 * y ha pasado a clave el estado escrito en castellano: lo que llega aquí sin casilla es que no
 * había dónde.
 *
 * @param {any} board
 * @param {string} path
 * @param {{width: number, height: number}} size
 * @param {Issue[]} errors
 * @param {Issue[]} warnings
 */
function checkTraps(board, path, size, errors, warnings) {
    if (board.traps === undefined) return;
    if (!Array.isArray(board.traps)) {
        errors.push({ path: `${path}.traps`, message: 'Las trampas van en una lista: [{"name": "Losa hundida", "x": 3, "y": 2, "tell": "…", "damage": "1d6"}].' });
        return;
    }
    const starts = new Set(board.partyStart.map((/** @type {any} */ c) => `${c?.x},${c?.y}`));
    const seen = new Set();
    board.traps.forEach((/** @type {any} */ trap, /** @type {number} */ i) => {
        const tPath = `${path}.traps[${i}]`;
        if (!trap || typeof trap !== 'object') {
            errors.push({ path: tPath, message: 'Cada trampa es un objeto con su nombre, su casilla y su aviso.' });
            return;
        }
        const name = text(trap.name) || 'La trampa';
        const state = cellState(board.map, size, trap);
        if (state === 'outside') {
            errors.push({ path: tPath, message: `«${name}» en (${trap.x},${trap.y}) cae fuera del mapa, que mide ${size.width}x${size.height}.` });
        } else if (state === 'blocked') {
            errors.push({ path: tPath, message: `«${name}» en (${trap.x},${trap.y}) cae sobre un muro: nadie la pisaría.` });
        } else if (starts.has(`${trap.x},${trap.y}`)) {
            errors.push({ path: tPath, message: `«${name}» está donde empieza el grupo: saltaría antes de jugar.` });
        } else if (seen.has(`${trap.x},${trap.y}`)) {
            warnings.push({ path: tPath, message: `«${name}» comparte casilla con otra trampa: solo salta una.` });
        }
        seen.add(`${trap.x},${trap.y}`);
        if (!text(trap.name)) warnings.push({ path: `${tPath}.name`, message: 'Sin nombre: se llamará «Algo».' });
        if (!text(trap.tell)) warnings.push({ path: `${tPath}.tell`, message: `«${name}» no tiene aviso (tell): no se ve nada antes de pisarla, y eso no es culpa de nadie.` });
        const dice = text(trap.damage ?? trap.damageDice);
        if (dice && !/^\d*d\d+([+-]\d+)?$|^\d+$/i.test(dice.replace(/\s+/g, ''))) {
            warnings.push({ path: `${tPath}.damage`, message: `«${dice}» no son dados: se escribe "1d6" o "2d8+1".` });
        }
        const condition = text(trap.condition);
        if (condition && !TRAP_CONDITIONS.includes(condition)) {
            warnings.push({ path: `${tPath}.condition`, message: `«${condition}» no es un estado que el juego conozca: pisarla no dejaría así a nadie. Valen: ${TRAP_CONDITIONS.join(', ')}.` });
        }
        if (!dice && !condition) warnings.push({ path: tPath, message: `«${name}» no hace daño (damage) ni deja a nadie de ninguna forma (condition): pisarla no pasaría de un susto.` });
        for (const key of ['spotDC', 'disarmDC']) {
            if (trap[key] === undefined) continue;
            const dc = Number(trap[key]);
            if (!Number.isInteger(dc) || dc < 5 || dc > 30) warnings.push({ path: `${tPath}.${key}`, message: `«${name}»: ${key === 'spotDC' ? 'lo difícil de verla' : 'lo difícil de desarmarla'} (${key}) va de 5 a 30, y "${trap[key]}" se sale.` });
        }
    });
}

/**
 * D-J18: los finales del hilo y sus epílogos.
 *
 * - Cada final lleva `title` y `scene`: sin escena, el final no cuenta nada.
 * - Un hito que lleva a un final (`changes.ending`, `changes.endingBy`) nombra uno que existe.
 * - `epilogues` (o `epilogos`, como lo escribe un Gem en castellano) es una lista: una línea por
 *   persona o facción, `{who, text}`. `who` es alguien de la gente o una facción del paquete;
 *   si no, se enseña igual, pero casi siempre es una errata.
 *
 * Todo son avisos salvo la forma de `endings`: un final mal escrito no impide jugar el resto.
 *
 * @param {any} pack Normalizado.
 * @param {Issue[]} errors
 * @param {Issue[]} warnings
 */
function checkEndings(pack, errors, warnings) {
    const endings = pack.plot.endings;
    if (!endings || typeof endings !== 'object' || Array.isArray(endings)) {
        errors.push({ path: 'plot.endings', message: 'Los finales van por su id: {"id-del-final": {"title": "…", "scene": "…"}}.' });
        return;
    }
    const known = new Set([
        ...[...pack.npcs, ...pack.confidants].map((/** @type {any} */ p) => text(p?.name)),
        ...pack.world.factions.map((/** @type {any} */ f) => text(f?.name)),
    ].map(name => name.toLowerCase()).filter(Boolean));
    for (const [id, ending] of Object.entries(endings)) {
        const path = `plot.endings.${id}`;
        if (!ending || typeof ending !== 'object' || Array.isArray(ending)) {
            errors.push({ path, message: 'Un final es un objeto con `title` y `scene`.' });
            continue;
        }
        if (!text(ending.title) || !text(ending.scene)) {
            warnings.push({ path, message: 'Un final necesita `title` y `scene`: sin escena, al llegar no se cuenta nada.' });
        }
        const field = ending.epilogues !== undefined ? 'epilogues' : ending.epilogos !== undefined ? 'epilogos' : '';
        if (!field) continue;
        const lines = ending[field];
        if (!Array.isArray(lines)) {
            warnings.push({ path: `${path}.${field}`, message: 'Los epílogos van en una lista: [{"who": "…", "text": "…"}]. Se ignoran.' });
            continue;
        }
        lines.forEach((/** @type {any} */ line, /** @type {number} */ at) => {
            const said = typeof line === 'string' ? line : line?.text ?? line?.texto;
            if (!text(said)) {
                warnings.push({ path: `${path}.${field}[${at}]`, message: 'Un epílogo sin `text` no dice nada: no saldrá.' });
                return;
            }
            const who = typeof line === 'string' ? '' : text(line?.who ?? line?.quien);
            if (who && known.size > 0 && !known.has(who.toLowerCase())) {
                warnings.push({
                    path: `${path}.${field}[${at}].who`,
                    message: `"${who}" no está entre la gente (\`npcs\`, \`confidants\`) ni las facciones del paquete: se enseña igual, pero puede ser una errata.`,
                });
            }
        });
    }
    const ids = new Set(Object.keys(endings));
    (Array.isArray(pack.plot.milestones) ? pack.plot.milestones : []).forEach((/** @type {any} */ milestone, /** @type {number} */ at) => {
        const leads = [text(milestone?.changes?.ending), ...Object.values(milestone?.changes?.endingBy ?? {}).map(text)].filter(Boolean);
        for (const id of new Set(leads)) {
            if (!ids.has(id)) {
                warnings.push({ path: `plot.milestones[${at}].changes`, message: `Lleva al final "${id}", que no está en \`plot.endings\`: la campaña no acabaría.` });
            }
        }
    });
}

/**
 * J5.2: la gente que el paquete nombra fuera de su lista. Son avisos: no impiden jugar.
 *
 * - `pov` de un hito o de un capítulo: alguien de `npcs` o de `confidants`; si no, la escena la
 *   cuenta el narrador, como si no lo dijera.
 * - `where` de una persona de `npcs`: una localización del paquete (declarada o de un tablero).
 *
 * @param {any} pack Normalizado.
 * @returns {Issue[]}
 */
function peopleWarnings(pack) {
    /** @type {Issue[]} */
    const out = [];
    const people = new Set([...pack.npcs, ...pack.confidants].map((/** @type {any} */ p) => text(p?.name).toLowerCase()).filter(Boolean));
    const plot = pack.plot && typeof pack.plot === 'object' ? pack.plot : {};
    /** @param {any} pov @param {string} path */
    const say = (pov, path) => {
        const who = text(pov);
        if (who && !people.has(who.toLowerCase())) {
            out.push({ path, message: `"${who}" cuenta esta parte (\`pov\`), pero no está entre la gente (\`npcs\`, \`confidants\`): la contará el narrador.` });
        }
    };
    (Array.isArray(plot.chapters) ? plot.chapters : []).forEach((/** @type {any} */ c, /** @type {number} */ at) => say(c?.pov, `plot.chapters[${at}].pov`));
    (Array.isArray(plot.milestones) ? plot.milestones : []).forEach((/** @type {any} */ m, /** @type {number} */ at) => say(m?.pov, `plot.milestones[${at}].pov`));
    const places = new Set([...pack.locations.map((/** @type {any} */ l) => text(l?.name)), ...pack.boards.map((/** @type {any} */ b) => text(b?.locationName))]
        .map(name => name.toLowerCase()).filter(Boolean));
    pack.npcs.forEach((/** @type {any} */ person, /** @type {number} */ at) => {
        const where = text(person?.where);
        if (where && places.size > 0 && !places.has(where.toLowerCase())) {
            out.push({ path: `npcs[${at}].where`, message: `"${where}" no es una localización del paquete: ${text(person?.name) || 'esta persona'} no saldrá en ningún sitio.` });
        }
    });
    return out;
}

/**
 * Check a pack from end to end.
 *
 * The order of the checks follows the order a reader would notice them: the world, then
 * the people and the monsters, then the boards they stand on, then the quests that tie
 * the lot together.
 *
 * @param {any} raw A pack, normalised or not.
 * @returns {PackReport}
 */
export function validatePack(raw) {
    const { pack, repairs } = normalizePack(raw);
    /** @type {Issue[]} */
    const errors = [];
    /** @type {Issue[]} */
    const warnings = [];

    if (Number(pack.version) !== CAMPAIGN_PACK_VERSION) {
        warnings.push({
            path: 'version',
            message: `El paquete dice version ${pack.version} y el motor lee la ${CAMPAIGN_PACK_VERSION}. Puede que falten campos nuevos.`,
        });
    }

    if (!pack.world.name) errors.push({ path: 'world.name', message: 'El mundo necesita un nombre.' });
    if (text(pack.world.mode) && !isValidWorldMode(pack.world.mode)) {
        errors.push({
            path: 'world.mode',
            message: `"${text(pack.world.mode)}" no es un modo de campaña válido. Valen: ${WORLD_MODES.join(', ')}.`,
        });
    }
    if (pack.boards.length === 0) errors.push({ path: 'boards', message: 'Un paquete sin tableros no se puede jugar.' });

    // The Lorebook indexes entries by name: a second "Cuervo grande" would overwrite the
    // first, and the pack would import with one monster missing and no complaint.
    const seen = new Map();
    for (const [group, items] of [
        ['bestiary', pack.bestiary], ['confidants', pack.confidants], ['items', pack.items],
    ]) {
        const names = new Set();
        items.forEach((/** @type {any} */ item, /** @type {number} */ index) => {
            const name = text(item.name);
            if (!name) {
                errors.push({ path: `${group}[${index}]`, message: 'Sin nombre: el importador indexa por nombre.' });
                return;
            }
            if (names.has(name.toLowerCase())) {
                errors.push({ path: `${group}[${index}]`, message: `"${name}" está repetido: el segundo borraría al primero.` });
                return;
            }
            names.add(name.toLowerCase());
            seen.set(name.toLowerCase(), group);
        });
    }

    // El perfil táctico decide cómo se mueve un enemigo, y el motor cambia en silencio
    // cualquiera que no conozca por el de por defecto. Un libro que pide un "sniper" y
    // recibe un "aggressive" no se entera — salvo que se le diga aquí.
    const profiles = new Set(getProfileOptions().map(([value]) => String(value)));
    pack.bestiary.forEach((/** @type {any} */ enemy, /** @type {number} */ index) => {
        const profile = text(enemy.profile);
        if (profile && !profiles.has(profile)) {
            warnings.push({
                path: `bestiary[${index}].profile`,
                message: `"${profile}" no es un perfil táctico del motor; se jugará como "${DEFAULT_PROFILE}". `
                    + `Los que hay: ${[...profiles].join(', ')}.`,
            });
        }
    });

    // Las localidades declaradas: un nombre repetido es una que borra a la otra, porque
    // el mundo las indexa por nombre igual que el Lorebook indexa sus fichas.
    /** @type {Set<string>} */
    const declaredPlaces = new Set();
    const factionNames = new Set(pack.world.factions
        .map((/** @type {any} */ f) => text(f?.name).toLowerCase()).filter(Boolean));
    pack.locations.forEach((/** @type {any} */ location, /** @type {number} */ index) => {
        const name = text(location.name);
        if (!name) {
            errors.push({ path: `locations[${index}]`, message: 'Sin nombre: el mundo indexa las localizaciones por nombre.' });
            return;
        }
        if (declaredPlaces.has(name.toLowerCase())) {
            errors.push({ path: `locations[${index}]`, message: `"${name}" está repetida: la segunda borraría a la primera.` });
            return;
        }
        declaredPlaces.add(name.toLowerCase());

        const faction = text(location.factionName);
        if (faction && !factionNames.has(faction.toLowerCase())) {
            warnings.push({
                path: `locations[${index}].factionName`,
                message: `"${faction}" no está entre las facciones del paquete.`,
            });
        }

        // J3.11: los sitios de dentro. Uno de una clase que no existe no sale, y quien lo
        // atiende tiene que ser alguien de la gente del paquete, o no lo atiende nadie.
        if (location.places !== undefined && !Array.isArray(location.places)) {
            warnings.push({ path: `locations[${index}].places`, message: 'Tiene que ser una lista; se ignora.' });
        }
        (Array.isArray(location.places) ? location.places : []).forEach((/** @type {any} */ place, /** @type {number} */ at) => {
            const kind = text(place?.kind);
            if (!(kind in PLACE_KINDS)) {
                warnings.push({
                    path: `locations[${index}].places[${at}].kind`,
                    message: `"${kind}" no es una clase de sitio; no saldrá. Las que hay: ${Object.keys(PLACE_KINDS).join(', ')}.`,
                });
            }
            const keeper = text(place?.keeper);
            if (keeper && !pack.npcs.some((/** @type {any} */ n) => [text(n?.id), text(n?.name)].some(v => v.toLowerCase() === keeper.toLowerCase()))) {
                warnings.push({
                    path: `locations[${index}].places[${at}].keeper`,
                    message: `"${keeper}" no está en la gente del paquete (\`npcs\`): el sitio saldrá sin nadie que lo atienda.`,
                });
            }
        });

        // J10.2: lo que se puede examinar. Una sin nada que mirar no sale; una tirada que no
        // existe se hace con la de examinar.
        if (location.sights !== undefined && !Array.isArray(location.sights)) {
            warnings.push({ path: `locations[${index}].sights`, message: 'Tiene que ser una lista; se ignora.' });
        }
        (Array.isArray(location.sights) ? location.sights : []).forEach((/** @type {any} */ sight, /** @type {number} */ at) => {
            if (typeof sight === 'string' ? !text(sight) : !text(sight?.text)) {
                warnings.push({ path: `locations[${index}].sights[${at}]`, message: 'Sin `text` (sobre qué se mira): no saldrá.' });
                return;
            }
            const skill = typeof sight === 'string' ? '' : text(sight?.skill);
            if (skill && !(skill in SKILLS)) {
                warnings.push({
                    path: `locations[${index}].sights[${at}].skill`,
                    message: `"${skill}" no es una tirada; se hará con "${DEFAULT_SIGHT_SKILL}". Las que hay: ${Object.keys(SKILLS).join(', ')}.`,
                });
            }
        });
    });

    const bestiary = new Set(pack.bestiary.map((/** @type {any} */ e) => text(e.name).toLowerCase()).filter(Boolean));
    const allies = new Set(pack.confidants.map((/** @type {any} */ c) => text(c.name).toLowerCase()).filter(Boolean));
    // E1.1: y quien se protege en su tablero sin ser de la campaña (`ward`).
    for (const board of pack.boards) if (text(board?.ward?.name)) allies.add(text(board.ward.name).toLowerCase());
    const boardIds = new Set();
    /** @type {Map<string, {width: number, height: number, map: string[]}>} */
    const boardSizes = new Map();

    /**
     * Lo que ningun esquema puede ver: si se puede **llegar**. Un mapa con una sala
     * amurallada valida perfectamente, y no se nota hasta estar dentro buscando la puerta
     * que no existe. Las puertas cerradas no cortan la inundacion: se abren.
     *
     * @param {any} board
     * @param {string} path
     */
    const checkReachable = (board, path) => {
        const rows = Array.isArray(board.map) ? board.map.map((/** @type {any} */ r) => String(r)) : [];
        const height = rows.length;
        const width = height > 0 ? rows[0].length : 0;
        if (width === 0 || height === 0 || board.partyStart.length === 0) return;

        const report = findUnreachable({
            terrain: terrainFromAsciiMap(rows),
            gridWidth: width,
            gridHeight: height,
            starts: board.partyStart.map((/** @type {any} */ c) => ({ x: Number(c?.x) || 0, y: Number(c?.y) || 0 })),
            enemies: board.enemies.map((/** @type {any} */ e) => ({
                name: text(e?.name), x: Number(e?.x) || 0, y: Number(e?.y) || 0,
            })),
        });

        for (const enemy of report.enemies) {
            errors.push({
                path: `${path}.enemies`,
                message: `A "${enemy.name}" en (${enemy.x + 1}, ${enemy.y + 1}) no se puede llegar desde donde empieza el grupo.`,
            });
        }

        if (report.orphanCells > 0) {
            warnings.push({
                path: `${path}.map`,
                message: `${report.orphanCells} casilla(s) quedan incomunicadas. ${describeReachability(report)}`,
            });
        }
    };

    pack.boards.forEach((/** @type {any} */ board, /** @type {number} */ index) => {
        const path = `boards[${index}]`;
        const errorsBefore = errors.length;
        if (boardIds.has(board.id)) {
            errors.push({ path: `${path}.id`, message: `El id "${board.id}" está repetido.` });
        }
        boardIds.add(board.id);

        // Un tablero que dice pertenecer a un sitio que el paquete no declara sigue
        // entrando — la localidad se deduce —, pero casi siempre es una errata.
        const place = text(board.locationName);
        if (declaredPlaces.size > 0 && place && !declaredPlaces.has(place.toLowerCase())) {
            warnings.push({
                path: `${path}.locationName`,
                message: `"${place}" no está en \`locations\`; se creará a partir de este tablero.`,
            });
        }

        const size = checkMap(board.map, `${path}.map`, errors, { openEdges: board.image !== undefined });
        boardSizes.set(board.id, { ...size, map: board.map });
        if (size.width === 0) return;
        checkDrawnBoard(board, path, size, errors, warnings);
        checkTraps(board, path, size, errors, warnings);
        // J12.2 y J8.5: las otras salidas de su pelea, si las trae.
        for (const found of [
            checkAvoid(board.avoid, { path: `${path}.avoid`, rumors: new Set(pack.rumors.map((/** @type {any} */ r) => text(r?.id))) }),
            checkParley(board.parley, { path: `${path}.parley` }),
        ]) {
            errors.push(...found.errors);
            warnings.push(...found.warnings);
        }

        if (board.partyStart.length === 0) {
            errors.push({ path: `${path}.partyStart`, message: 'Sin casillas de inicio: el grupo no sabría dónde aparecer.' });
        }
        board.partyStart.forEach((/** @type {any} */ cell, /** @type {number} */ i) => {
            const state = cellState(board.map, size, cell);
            if (state === 'outside') {
                errors.push({ path: `${path}.partyStart[${i}]`, message: `(${cell?.x},${cell?.y}) cae fuera del mapa, que mide ${size.width}x${size.height}.` });
            } else if (state === 'blocked') {
                errors.push({ path: `${path}.partyStart[${i}]`, message: `(${cell.x},${cell.y}) cae sobre un muro: el grupo empezaría dentro de la pared.` });
            }
        });

        board.enemies.forEach((/** @type {any} */ enemy, /** @type {number} */ i) => {
            const name = text(enemy.name);
            if (!bestiary.has(name.toLowerCase())) {
                errors.push({ path: `${path}.enemies[${i}]`, message: `"${name}" no está en el bestiario.` });
            }
            const state = cellState(board.map, size, enemy);
            if (state === 'outside') {
                errors.push({ path: `${path}.enemies[${i}]`, message: `(${enemy?.x},${enemy?.y}) cae fuera del mapa.` });
            } else if (state === 'blocked') {
                errors.push({ path: `${path}.enemies[${i}]`, message: `(${enemy.x},${enemy.y}) cae sobre un muro.` });
            }
        });

        // E1.1: los refuerzos, del bestiario y dentro del mapa; quien se protege, en el suelo.
        (Array.isArray(board.waves) ? board.waves : []).forEach((/** @type {any} */ wave, /** @type {number} */ i) => {
            for (const name of Array.isArray(wave?.names) ? wave.names : []) {
                if (!bestiary.has(text(name).toLowerCase())) errors.push({ path: `${path}.waves[${i}]`, message: `"${text(name)}" no está en el bestiario.` });
            }
            if (!(Number(wave?.round) >= 1)) errors.push({ path: `${path}.waves[${i}].round`, message: '`round` tiene que ser la ronda en la que llegan (1 o más).' });
            if (cellState(board.map, size, wave) === 'outside') errors.push({ path: `${path}.waves[${i}]`, message: `(${wave?.x},${wave?.y}) cae fuera del mapa.` });
        });
        if (board.ward !== undefined && cellState(board.map, size, board.ward) !== 'ok') {
            errors.push({ path: `${path}.ward`, message: `(${board.ward?.x},${board.ward?.y}): quien se protege tiene que estar en una casilla de suelo del mapa.` });
        }

        // Solo si el tablero se sostiene: inundar un mapa con las filas desiguales, o con
        // el grupo empezando dentro de un muro, dice cosas ciertas sobre un fallo que ya
        // se ha contado. Una causa, un mensaje.
        if (errors.length === errorsBefore) checkReachable(board, path);
    });

    const usedBoards = new Set();
    let objectiveCount = 0;

    pack.quests.forEach((/** @type {any} */ quest, /** @type {number} */ index) => {
        const path = `quests[${index}]`;
        const boardId = text(quest.boardId);

        if (!boardId) {
            errors.push({ path: `${path}.boardId`, message: 'La misión no dice en qué tablero se juega.' });
        } else if (!boardIds.has(boardId)) {
            errors.push({ path: `${path}.boardId`, message: `El tablero "${boardId}" no existe entre los tableros del paquete.` });
        } else {
            usedBoards.add(boardId);
        }

        const size = boardSizes.get(boardId);
        if (quest.objectives.length === 0) {
            warnings.push({ path: `${path}.objectives`, message: 'Una misión sin objetivos se gana limpiando el tablero.' });
        }

        quest.objectives.forEach((/** @type {any} */ objective, /** @type {number} */ i) => {
            const oPath = `${path}.objectives[${i}]`;
            objectiveCount++;
            const type = text(objective.type);

            if (!OBJECTIVE_TYPES[type]) {
                errors.push({ path: `${oPath}.type`, message: `"${type}" no es un tipo de objetivo. Los que hay: ${Object.keys(OBJECTIVE_TYPES).join(', ')}.` });
                return;
            }
            // E1.1: escapar pide salidas en el mapa (`x`), y el plazo es una ronda de verdad.
            if (type === 'escape' && size?.map && !size.map.some((/** @type {string} */ row) => row.includes('x'))) {
                errors.push({ path: `${oPath}.type`, message: `Para escapar, el tablero "${boardId}" necesita casillas de salida (\`x\`) en el mapa.` });
            }
            if (objective.beforeRound !== undefined && !(Number(objective.beforeRound) >= 2)) {
                errors.push({ path: `${oPath}.beforeRound`, message: '`beforeRound` es la ronda en la que se pierde: 2 o más.' });
            }

            for (const field of OBJECTIVE_FIELDS[type] ?? []) {
                const value = objective[field.writes];

                if (field.kind === 'name') {
                    const name = text(value);
                    if (!name) {
                        errors.push({ path: `${oPath}.${field.writes}`, message: `Falta \`${field.writes}\`. ${field.help}` });
                        continue;
                    }
                    // `eliminate` points at the bestiary; `escort` and `protect` at the
                    // people you are keeping alive. Looking in the wrong list is the
                    // mistake, so the message says which list was searched.
                    const pool = field.engineField === 'allyId' ? allies : bestiary;
                    const where = field.engineField === 'allyId' ? 'confidants' : 'el bestiario';
                    if (!pool.has(name.toLowerCase())) {
                        const elsewhere = seen.get(name.toLowerCase());
                        errors.push({
                            path: `${oPath}.${field.writes}`,
                            message: elsewhere
                                ? `"${name}" no está en ${where}: está en \`${elsewhere}\`.`
                                : `"${name}" no está en ${where}.`,
                        });
                    }
                } else if (field.kind === 'number') {
                    if (!Number.isFinite(Number(value)) || Number(value) <= 0) {
                        errors.push({ path: `${oPath}.${field.writes}`, message: `\`${field.writes}\` tiene que ser un número mayor que cero.` });
                    }
                } else if (field.kind === 'cell' || field.kind === 'cells') {
                    // E1.1: `cells` es una lista de casillas (las que se defienden).
                    const list = field.kind === 'cells' ? (Array.isArray(value) ? value : []) : [value];
                    if (field.kind === 'cells' && list.length === 0) {
                        errors.push({ path: `${oPath}.${field.writes}`, message: `Falta \`${field.writes}\`. ${field.help}` });
                        continue;
                    }
                    if (!size || size.width === 0) continue;
                    for (const cell of list) {
                        const state = cellState(size.map, size, cell);
                        if (state === 'outside') {
                            errors.push({ path: `${oPath}.${field.writes}`, message: `(${cell?.x},${cell?.y}) cae fuera del tablero "${boardId}".` });
                        } else if (state === 'blocked') {
                            errors.push({ path: `${oPath}.${field.writes}`, message: `(${cell.x},${cell.y}) cae sobre un muro: nadie puede llegar ahí.` });
                        }
                    }
                }
            }
        });
    });

    for (const id of boardIds) {
        if (!usedBoards.has(id)) {
            warnings.push({ path: `boards.${id}`, message: `Ninguna misión lleva a "${id}": se puede entrar, pero nada te manda.` });
        }
    }

    // J8.1: las charlas con ramas. Lo que un esquema no ve: a qué nudo lleva cada opción, a
    // qué nudos no se llega nunca, y si la persona, el hito, el rumor o el objeto existen.
    if (raw && typeof raw === 'object' && raw.dialogues !== undefined) {
        const talks = checkDialogues(raw.dialogues, {
            people: [...pack.npcs, ...pack.confidants].map((/** @type {any} */ p) => text(p?.name)).filter(Boolean),
            milestones: Array.isArray(pack.plot?.milestones) ? pack.plot.milestones.map((/** @type {any} */ m) => text(m?.id)).filter(Boolean) : null,
            rumors: pack.rumors.map((/** @type {any} */ r) => text(r?.id)).filter(Boolean),
            items: pack.items.map((/** @type {any} */ i) => text(i?.name)).filter(Boolean),
        });
        errors.push(...talks.errors);
        warnings.push(...talks.warnings);
    }

    // J9.2: las escenas del hilo. Quién habla, la charla que sigue y, en cada decisión, lo mismo
    // que en una charla: sus efectos, sus condiciones y sus tiradas.
    if (pack.plot && Array.isArray(pack.plot.milestones)) {
        const scenes = checkPlotScenes(pack.plot, {
            // M4: el malo también habla en las escenas (Strahd en su cena y en su cripta), con
            // su retrato o el de su ficha del bestiario.
            people: [...pack.npcs, ...pack.confidants, ...pack.bestiary].map((/** @type {any} */ p) => text(p?.name)).filter(Boolean),
            rumors: pack.rumors.map((/** @type {any} */ r) => text(r?.id)).filter(Boolean),
            items: pack.items.map((/** @type {any} */ i) => text(i?.name)).filter(Boolean),
            dialogues: pack.dialogues.map((/** @type {any} */ d) => text(d?.id)).filter(Boolean),
            places: [...pack.locations.map((/** @type {any} */ l) => text(l?.name)), ...pack.boards.map((/** @type {any} */ b) => text(b?.locationName))].filter(Boolean),
        });
        errors.push(...scenes.errors);
        warnings.push(...scenes.warnings);
    }

    // J13.7: nadie llama a nadie por un nombre que todavía no sabe. No para la importación: lo
    // que se escape sale por su oficio en pantalla, pero se avisa para escribirlo bien.
    if (pack.plot && Array.isArray(pack.plot.milestones)) {
        const names = checkIntroductions(pack);
        warnings.push(...names.errors, ...names.warnings);
    }

    // D-J18: los finales y lo que fue de la gente en cada uno.
    if (pack.plot && pack.plot.endings !== undefined) checkEndings(pack, errors, warnings);
    // J5.2: quién cuenta cada trozo del hilo, y dónde vive cada persona.
    warnings.push(...peopleWarnings(pack));

    // J10.1: los caminos que se abren por reputación, fama o llaves. J10.3: los sucesos propios,
    // con sus disparadores. Lo que está mal no para la importación: ese camino o ese suceso,
    // simplemente, no se abre o no sale.
    warnings.push(...gateWarnings(pack));
    // Los Gems al día: los romances y las misiones personales de los compañeros. Lo que esté a
    // medias no sale, pero la campaña se juega igual.
    warnings.push(...checkCompanionStories(pack));
    if (raw && typeof raw === 'object' && raw.sucesos !== undefined) {
        warnings.push(...checkCampaignSucesos(raw.sucesos, { factions: pack.world.factions, skills: Object.keys(SKILLS) }));
    }

    // Cuantos sitios tendra el mundo: los declarados, mas los que solo existen porque
    // algun tablero los nombra.
    const allPlaces = new Set(declaredPlaces);
    for (const board of pack.boards) {
        const place = text(board.locationName);
        if (place) allPlaces.add(place.toLowerCase());
    }

    return {
        ok: errors.length === 0,
        errors,
        warnings,
        repairs,
        counts: {
            world: pack.world.name,
            locations: allPlaces.size,
            boards: pack.boards.length,
            enemies: pack.bestiary.length,
            confidants: pack.confidants.length,
            items: pack.items.length,
            quests: pack.quests.length,
            objectives: objectiveCount,
        },
    };
}
