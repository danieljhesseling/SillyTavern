/**
 * Campos del contrato de campaña propios del mundo semiabierto y abierto (S0.5, Fase 1).
 *
 * Vive en su propio módulo para que `campaign-pack-schema.js` solo lo importe y distintas fases
 * del Masterplan no pisen el mismo archivo.
 *
 * Puro: solo constantes de esquema.
 */

import { WORLD_MODES } from './world-mode.js';

/** Propiedad opcional `world.mode` del paquete de campaña. */
export const WORLD_MODE_PROPERTY = {
    type: 'string',
    enum: [...WORLD_MODES],
    description: 'Cómo se juega la campaña: "guiado" (por defecto si se omite, va por donde manda la historia), '
        + '"semiabierto" (viaje libre, facciones vivas y plazos opcionales marcados) o '
        + '"abierto" (sandbox sin plazos del hilo, acepta también "sandbox").',
};

/** Propiedad opcional `world.map` para el mapa ilustrado del mundo (S1.4). */
export const WORLD_MAP_PROPERTY = {
    type: 'object',
    description: 'Imagen de fondo del mapa del mundo (desde public/, por ejemplo "mundos/strahd/mapas/barovia.webp").',
    properties: {
        image: { type: 'string', description: 'Ruta relativa dentro de public/.' },
    },
};

/** Propiedad opcional `world.regions` con nivel, peligro y encuentros por región (S1.1, S2.1). */
export const WORLD_REGIONS_PROPERTY = {
    type: 'array',
    description: 'Las regiones del mundo con bioma, peligro (0–3), tramo de nivel recomendado y tabla de encuentros.',
    items: {
        type: 'object',
        required: ['name'],
        properties: {
            id: { type: 'string', description: 'Identificador único de la región (si falta, se deriva del nombre).' },
            name: { type: 'string', description: 'Nombre de la región, tal como se usa en locations[].region.' },
            biome: { type: 'string', description: 'Bioma principal: bosque, exterior, pantano, nieve, cueva…' },
            danger: { type: 'integer', minimum: 0, maximum: 3, description: '0 tranquilo, 1 vigilado, 2 peligroso, 3 mortal.' },
            levels: {
                type: 'array',
                items: { type: 'integer', minimum: 1, maximum: 20 },
                minItems: 2,
                maxItems: 2,
                description: 'Tramo de nivel recomendado `[min, max]`.',
            },
            description: { type: 'string' },
            encounters: {
                type: 'array',
                description: 'Encuentros y sucesos de camino propios de la región.',
                items: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        weight: { type: 'integer', minimum: 1 },
                        franjas: { type: 'array', items: { type: 'string' }, description: 'manana, tarde, noche.' },
                        seasons: { type: 'array', items: { type: 'string' } },
                        enemies: { type: 'array', items: { type: 'string' }, description: 'Nombres exactos del bestiario.' },
                        suceso: { type: 'string', description: 'Id de un suceso en vez de pelea.' },
                        label: { type: 'string' },
                    },
                },
            },
        },
    },
};

/** Propiedades opcionales añadidas a `locations[].routes[]` (S1.2). */
export const ROUTE_EXTRA_PROPERTIES = {
    franjas: { type: 'integer', minimum: 1, maximum: 3, description: 'Tramo corto medido en franjas del día (mañana, tarde, noche) en vez de días enteros.' },
    kind: { type: 'string', enum: ['camino', 'sendero', 'rio', 'paso', 'campo_traviesa'], description: 'Tipo de ruta; afecta al riesgo de encuentro.' },
    danger: { type: 'integer', minimum: 0, maximum: 3, description: 'Peligro específico de esta ruta (si falta, se usa el de la región).' },
};

/** Propiedades opcionales de región y franja para `sucesos[].when` (S2.2). */
export const SUCESO_WORLD_EXTRA_WHEN = {
    region: { type: 'string', description: 'Nombre o id de la región donde puede salir.' },
    franja: { type: 'string', description: 'Franja del día: mañana, tarde o noche.' },
};

/** Propiedad opcional `locations[].states[]` con variantes gráficas y servicios mutables (S3, MG1). */
export const LOCATION_STATES_PROPERTY = {
    type: 'array',
    description: 'Estados mutables del sitio (asediado, quemado, en fiesta…) con variantes de descripción, servicios, peligro y fondo.',
    items: {
        type: 'object',
        required: ['id'],
        properties: {
            id: { type: 'string' },
            label: { type: 'string' },
            description: { type: 'string' },
            art: { type: 'string', description: 'Variante gráfica de fondo (ruta relativa o id de sitios/).' },
            servicesAdd: { type: 'array', items: { type: 'string' } },
            servicesRemove: { type: 'array', items: { type: 'string' } },
            npcsHide: { type: 'array', items: { type: 'string' } },
            npcsShow: { type: 'array', items: { type: 'string' } },
            dangerDelta: { type: 'integer', minimum: -3, maximum: 3 },
            when: {
                type: 'object',
                properties: {
                    faction: { type: 'string' },
                    goalKind: { type: 'string' },
                },
            },
        },
    },
};

/** Propiedad opcional `world.draws[]` para el sorteo del mundo / Tarokka (S6). */
export const WORLD_DRAWS_PROPERTY = {
    type: 'array',
    description: 'Lecturas sorteadas al inicio de la partida con la semilla (como el Tarokka de Strahd).',
    items: {
        type: 'object',
        required: ['name', 'options'],
        properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            deck: { type: 'string' },
            options: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        card: { type: 'string' },
                        label: { type: 'string' },
                        place: { type: 'string' },
                        npc: { type: 'string' },
                        item: { type: 'string' },
                        note: { type: 'string' },
                    },
                },
            },
        },
    },
};

/** Propiedad opcional `world.hunter` para el enemigo cazador que acecha por las regiones (S7). */
export const WORLD_HUNTER_PROPERTY = {
    type: 'object',
    description: 'Enemigo cazador que acumula presión al viajar y embosca al grupo.',
    properties: {
        name: { type: 'string' },
        title: { type: 'string' },
        enemyName: { type: 'string' },
        cadenceDays: { type: 'integer', minimum: 1 },
        startDay: { type: 'integer', minimum: 1 },
        maxPressure: { type: 'integer', minimum: 2 },
        regions: { type: 'array', items: { type: 'string' } },
        omens: { type: 'array', items: { type: 'string' } },
    },
};

/** Propiedad opcional `boards[].floors` para mazmorras multipiso persistentes (S5). */
export const BOARD_FLOORS_PROPERTY = {
    type: 'array',
    description: 'Plantas conectadas de una mazmorra multipiso (escaleras y atajos persistentes entre visitas).',
    items: {
        type: 'object',
        required: ['name'],
        properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            floor: { type: 'integer', minimum: 1 },
            depth: { type: 'integer', minimum: 0 },
            up: { type: 'string' },
            down: { type: 'string' },
            map: { type: 'array', items: { type: 'string' } },
            partyStart: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: { x: { type: 'integer' }, y: { type: 'integer' } },
                },
            },
            enemies: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: { name: { type: 'string' }, x: { type: 'integer' }, y: { type: 'integer' } },
                },
            },
            links: { type: 'array', items: { type: 'object' } },
            shortcuts: { type: 'array', items: { type: 'object' } },
        },
    },
};

/** Propiedad opcional `boards[].rules` para reglas declarativas de tablero (B6). */
export const BOARD_RULES_PROPERTY = {
    type: 'array',
    description: 'Reglas declarativas del tablero (auras, peligros por ronda, refuerzos o cambios de terreno).',
    items: {
        type: 'object',
        required: ['id'],
        properties: {
            id: { type: 'string' },
            kind: { type: 'string', enum: ['aura', 'hazard_round', 'reinforcement', 'terrain_shift'] },
            trigger: { type: 'string', enum: ['round_start', 'round_end', 'half_hp'] },
            everyRounds: { type: 'integer', minimum: 1 },
            once: { type: 'boolean' },
            damage: { type: 'string' },
            damageType: { type: 'string' },
            save: { type: 'string' },
            dc: { type: 'integer', minimum: 1, maximum: 30 },
            condition: { type: 'string' },
            spawn: { type: 'array', items: { type: 'string' } },
            terrain: { type: 'string' },
            line: { type: 'string' },
        },
    },
};

/**
 * Contrato único de mundo semiabierto/abierto compartido por ambos Gems (K9).
 * Cada entrada indica su ruta en el paquete, su descripción breve y un ejemplo compacto.
 */
export const UNIFIED_GEM_CONTRACT = {
    'world.mode': {
        section: 'world',
        path: 'properties.world.properties.mode',
        summary: 'Modo de juego: `"guiado"` (por defecto), `"semiabierto"` o `"abierto"`.',
        example: '"mode": "abierto"',
    },
    'world.map': {
        section: 'world',
        path: 'properties.world.properties.map',
        summary: 'Imagen ilustrativa del mapa del mundo (`{ image: "mundos/.../mapa.webp" }`).',
        example: '"map": { "image": "mundos/mi_mundo/mapas/mapa.webp" }',
    },
    'world.regions': {
        section: 'world',
        path: 'properties.world.properties.regions',
        summary: 'Regiones con `name`, `biome`, `danger` (0–3), `levels: [min, max]` y `encounters[]` por franja/estación.',
        example: '"regions": [{ "name": "Valle Alto", "biome": "bosque", "danger": 1, "levels": [1, 3], "encounters": [] }]',
    },
    'world.draws': {
        section: 'world',
        path: 'properties.world.properties.draws',
        summary: 'Lecturas sorteadas al iniciar la partida con la semilla (como el Tarokka).',
        example: '"draws": [{ "id": "reliquia", "name": "El tomo perdido", "options": [{ "card": "La Estrella", "place": "Torre Alta", "label": "En lo alto de la torre." }] }]',
    },
    'world.hunter': {
        section: 'world',
        path: 'properties.world.properties.hunter',
        summary: 'Enemigo cazador que acumula presión al viajar y embosca usando un enemigo real del bestiario.',
        example: '"hunter": { "name": "El Lobo Cenizo", "enemyName": "Lobo alfa", "cadenceDays": 4, "maxPressure": 6, "regions": ["Valle Alto"] }',
    },
    'locations[].states': {
        section: 'locations',
        path: 'properties.locations.items.properties.states',
        summary: 'Estados mutables del sitio (`id`, `label`, `art`, `servicesAdd/Remove`, `dangerDelta`, `when`).',
        example: '"states": [{ "id": "asediado", "label": "Asediado", "dangerDelta": 1 }]',
    },
    'locations[].routes.franjas': {
        section: 'locations',
        path: 'properties.locations.items.properties.routes.items.properties.franjas',
        summary: 'Tramos cortos medidos en franjas del día (1–3: mañana, tarde, noche).',
        example: '"franjas": 2',
    },
    'locations[].routes.kind': {
        section: 'locations',
        path: 'properties.locations.items.properties.routes.items.properties.kind',
        summary: 'Tipo de ruta (`camino`, `sendero`, `rio`, `paso`, `campo_traviesa`).',
        example: '"kind": "sendero"',
    },
    'locations[].routes.danger': {
        section: 'locations',
        path: 'properties.locations.items.properties.routes.items.properties.danger',
        summary: 'Peligro propio de la ruta (0–3).',
        example: '"danger": 2',
    },
    'sucesos[].when.region': {
        section: 'sucesos',
        path: 'properties.sucesos.items.properties.when.properties.region',
        summary: 'Disparador de suceso por nombre o id de región.',
        example: '"region": "Valle Alto"',
    },
    'sucesos[].when.franja': {
        section: 'sucesos',
        path: 'properties.sucesos.items.properties.when.properties.franja',
        summary: 'Disparador de suceso por franja horaria (`mañana`, `tarde`, `noche`).',
        example: '"franja": "noche"',
    },
    'boards[].floors': {
        section: 'boards',
        path: 'properties.boards.items.properties.floors',
        summary: 'Plantas de una mazmorra multipiso persistente (`name`, `floor`, `up`, `down`, `shortcuts`).',
        example: '"floors": [{ "name": "Nivel 2", "floor": 2, "up": "Nivel 1" }]',
    },
    'boards[].rules': {
        section: 'boards',
        path: 'properties.boards.items.properties.rules',
        summary: 'Reglas declarativas de tablero (`id`, `kind`, `trigger`, `everyRounds`, `once`, `damage`, `line`).',
        example: '"rules": [{ "id": "niebla", "kind": "hazard_round", "trigger": "round_start", "everyRounds": 2, "damage": "1d4", "line": "La bruma cala los huesos." }]',
    },
};

/**
 * Resuelve una ruta con puntos dentro de un esquema JSON.
 *
 * @param {any} root
 * @param {string} dotPath
 * @returns {boolean}
 */
function hasSchemaPath(root, dotPath) {
    let cursor = root;
    for (const part of String(dotPath).split('.')) {
        if (!cursor || typeof cursor !== 'object' || !(part in cursor)) return false;
        cursor = cursor[part];
    }
    return cursor !== undefined && cursor !== null;
}

/**
 * Comprueba que un esquema de paquete expone todas las claves del contrato único de ambos Gems (K9).
 *
 * @param {any} schema Resultado de `buildCampaignPackSchema()`.
 * @returns {{ok: boolean, missing: string[], sections: string[]}}
 */
export function validateUnifiedGemContract(schema) {
    const entries = Object.entries(UNIFIED_GEM_CONTRACT);
    const missing = entries
        .filter(([, meta]) => !hasSchemaPath(schema, meta.path))
        .map(([key]) => key);
    const sections = [...new Set(entries.map(([, meta]) => meta.section))];
    return {
        ok: missing.length === 0,
        missing,
        sections,
    };
}

/**
 * Bloque Markdown único con el contrato de mundo semiabierto/abierto para ambos Gems (K9).
 *
 * @returns {string}
 */
export function gemOpenWorldContractMarkdown() {
    const lines = [
        '## Contrato único de mundo semiabierto y abierto',
        '',
        'Estas claves son compartidas por ambos Gems (compilador y guionista). Todas son opcionales:',
        'una campaña guiada clásica sigue funcionando igual sin ellas.',
        '',
        '| Clave | Sección | Qué controla | Ejemplo |',
        '| :--- | :--- | :--- | :--- |',
    ];
    for (const [key, meta] of Object.entries(UNIFIED_GEM_CONTRACT)) {
        lines.push(`| \`${key}\` | \`${meta.section}\` | ${meta.summary} | \`${meta.example}\` |`);
    }
    lines.push('');
    return lines.join('\n');
}
