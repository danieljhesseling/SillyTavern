/**
 * Modelo de creación procedural rico y temático (Fase 2, G1.4/G3.2–G3.4/G2.3).
 *
 * Hasta ahora los mundos de semilla tenían nombres, vecinos y tres actos, pero sus sitios
 * venían sin descripción, sin coordenadas de mapa, sin regiones con tablas de encuentros, y
 * su gente sin secretos ni agenda ni reliquias con historia. Este módulo enriquece cualquier
 * mundo generado (y cada sitio descubierto con `world/growth.js`) a partir de 5 arquetipos
 * temáticos (`frontera`, `terror`, `intriga`, `guerra`, `misterio`).
 *
 * Cero tokens y 100 % determinista con `random`. Puro: no guarda ni toca el DOM.
 */

import { ROUTE_KINDS } from '../world/travel.js';

/** Los 5 arquetipos temáticos de mundo. */
export const WORLD_ARCHETYPES = {
    frontera: {
        label: 'Frontera salvaje',
        match: /frontera|bosque|salvaje|monta|yermo|caza|valle|norte/i,
        atmospheres: [
            'huele a pino húmedo, leña verde y tierra recién removida',
            'el viento trae campanas de rebaño y el eco lejano del río',
            'todo está hecho con prisa, madera sin desbastar y desconfianza hacia los forasteros',
        ],
        tensions: [
            'las manadas se acercan cada vez más a las lindes',
            'un camino viejo se ha vuelto a abrir y nadie se atreve a cruzarlo de noche',
            'dos familias se disputan el último puente que no se ha llevado la crecida',
        ],
        routeKinds: ['camino', 'sendero', 'rio', 'campo_traviesa'],
        regionNames: ['El Valle de la Losa', 'Las Lindes Bravas', 'El Pinar Alto'],
        roomNames: ['Cámara de raíces', 'Galeria del manantial', 'Nido de pieles', 'Paso de las estacas', 'Silo hundido'],
        sights: [
            { verbo: 'Examinar', text: 'marcas frescas de garras en los postes', skill: 'survival', dc: 12, found: 'No son de oso común: hay rastro hacia {vecino} y alguien las tapó con barro.' },
            { verbo: 'Registrar', text: 'un fardo caído junto a la acequia', skill: 'investigation', dc: 13, found: 'Lleva el sello de {faccion} y un plano torcido que señala un atajo hacia {vecino}.' },
            { verbo: 'Escuchar', text: 'el murmullo bajo el puente viejo', skill: 'perception', dc: 12, found: 'Alguien ha movido piedras aquí esta misma noche: hay un escondite con provisiones.' },
        ],
        secrets: [
            'guarda un mapa de senderos que evita el peaje de la frontera',
            'dejó pasar un cargamento sin registro la última luna nueva',
            'sabe dónde se escondió la última patrulla que no volvió',
        ],
        fears: ['que se cierre el paso antes del invierno', 'que las bestias encuentren el camino al corral', 'perder la poca tierra que aún da pan'],
        wants: ['asegurar un guía de fiar para el próximo cruce', 'recuperar unas trampas robadas en las lindes', 'que alguien mire qué ocurre en {vecino}'],
        voices: ['seca, pausada, midiendo el tiempo por la luz del sol', 'franca y áspera, con risa corta', 'baja, siempre mirando de reojo hacia el camino'],
        relicPrefixes: ['Hacha', 'Broche', 'Cuerno', 'Anillo', 'Daga'],
        relicOrigins: ['del Primer Lindero', 'del Oso Cenizo', 'del Paso Quebrado', 'de los Batidores'],
    },
    terror: {
        label: 'Terror gótico',
        match: /terror|g[oó]tic|niebla|vamp|maldit|oscuro|cripta|muerto|sombr|siniestr|strahd|ocaso/i,
        atmospheres: [
            'una neblina fría se pega a los umbrales y apaga las voces antes de llegar al callejón',
            'el hierro de las verjas está manchado de óxido negro y las ventanas cierran antes del ocaso',
            'se oye madera crujir cuando no sopla viento y nadie mira mucho rato al cementerio',
        ],
        tensions: [
            'una casa permanece iluminada toda la noche aunque nadie entra ni sale',
            'las tumbas recientes aparecen removidas desde dentro',
            'el toque de queda se adelanta cada semana sin que nadie lo firme',
        ],
        routeKinds: ['camino', 'sendero', 'paso', 'campo_traviesa'],
        regionNames: ['El Valle Sombrío', 'La Ribera de la Bruma', 'Las Colinas del Osario'],
        roomNames: ['Capilla profanada', 'Osario de cal', 'Salón de los retratos', 'Cripta del coro', 'Pozo de cera'],
        sights: [
            { verbo: 'Observar', text: 'los clavos torcidos de una puerta cerrada', skill: 'perception', dc: 13, found: 'Alguien los clavó por fuera hace menos de dos noches para encerrar algo que venía de {vecino}.' },
            { verbo: 'Revisar', text: 'un exvoto ennegrecido junto al altar', skill: 'investigation', dc: 13, found: 'Bajo la cera hay una nota dirigida a {faccion}: mencionan un refugio y una deuda de sangre.' },
            { verbo: 'Seguir', text: 'las huellas pálidas junto al muro', skill: 'survival', dc: 14, found: 'No regresan al pueblo: se pierden rumbo a {vecino} antes del alba.' },
        ],
        secrets: [
            'abre el postigo de atrás de madrugada cuando llaman tres veces',
            'esconde una reliquia bendita que {faccion} busca quemar',
            'reconoció la voz de alguien que lleva años enterrado',
        ],
        fears: ['oír su propio nombre en la niebla', 'quedarse sin luz antes de llegar a casa', 'que el pasado vuelva a tocar a su puerta'],
        wants: ['que alguien despeje el camino a {vecino} antes del anochecer', 'encontrar a quien dejó la marca en su umbral', 'un frasco de sal bendita sin hacer preguntas'],
        voices: ['queda, quebrada en los susurros, como si temiera despertar a la casa', 'cansada y seria, sin malgastar una sonrisa', 'nerviosa, repitiendo las mismas frases para darse ánimo'],
        relicPrefixes: ['Incensario', 'Estaca', 'Medallón', 'Cáliz', 'Llave'],
        relicOrigins: ['de la Vigilia', 'de Plata Vieja', 'del Alba Roto', 'de las Ánimas'],
    },
    intriga: {
        label: 'Intriga y comercio',
        match: /intriga|costa|comerc|mercader|corte|gremio|ciudad|puerto|noble|sombra|polit/i,
        atmospheres: [
            'el aire huele a sal, especias y tinta fresca de pagarés',
            'todo tiene un precio, una sonrisa de cortesía y alguien que apunta en la trastienda',
            'los rumores viajan más rápido que las barcas y cada bando tiene su propia versión de los hechos',
        ],
        tensions: [
            'un albarán desaparecido amenaza con cerrar la lonja esta semana',
            'dos casas pagan al mismo mensajero sin saberlo',
            'alguien vende permisos falsos para cruzar el muelle de noche',
        ],
        routeKinds: ['camino', 'rio', 'sendero'],
        regionNames: ['La Rada Mercante', 'El Distrito de los Puentes', 'La Costa de Sal'],
        roomNames: ['Archivo sellado', 'Almacén de especias', 'Sala del consejo', 'Bodega del muelle', 'Cámara del tesorero'],
        sights: [
            { verbo: 'Examinar', text: 'los sellos rotos de un cajón de carga', skill: 'investigation', dc: 13, found: 'El sello pertenece a {faccion}, pero la tinta es falsa: alguien desvía mercancía hacia {vecino}.' },
            { verbo: 'Escuchar', text: 'la conversación junto a la celosía', skill: 'perception', dc: 13, found: 'Hablan de un soborno pactado al anochecer y mencionan un nombre importante del lugar.' },
            { verbo: 'Tantear', text: 'los tablones sueltos del embarcadero', skill: 'sleight', dc: 13, found: 'Hay una bolsa impermeable con recibos que prueban una deuda vieja con {vecino}.' },
        ],
        secrets: [
            'guarda una copia del libro mayor con los nombres que pagan bajo cuerda',
            'debe un favor peligroso a {faccion} desde la primavera pasada',
            'filtra las rutas de carga a cambio de silencio sobre su familia',
        ],
        fears: ['perder el favor de los grandes gremios', 'que una carta vieja salga a la luz en el concejo', 'quedarse sin crédito antes de fin de mes'],
        wants: ['recuperar una carta comprometida sin armar escándalo', 'saber quién financia los retrasos en {vecino}', 'una escolta discreta para una entrega nocturna'],
        voices: ['pulida y medida, como quien pesa cada palabra en una balanza', 'cordial en la superficie, afilada en el remate', 'rápida y segura, siempre buscando el trato'],
        relicPrefixes: ['Sello', 'Sortija', 'Estilete', 'Astrolabio', 'Broche'],
        relicOrigins: ['de la Casa Negra', 'del Consejo Menor', 'de la Marea Alta', 'del Pacto Dorado'],
    },
    guerra: {
        label: 'Tierra en guerra',
        match: /guerra|asedio|ej[eé]rcito|hierro|batalla|soldad|rebeli|fuerte|frontera militar|1387/i,
        atmospheres: [
            'el barro está marcado por ruedas de carro y botas ferradas',
            'los tambores suenan lejos al amanecer y cada posada tiene más heridos que camas',
            'las puertas se atrancan pronto y nadie pregunta por los desertores que pasan hacia el monte',
        ],
        tensions: [
            'las requisas han vaciado el granero y la guardia exige más cada semana',
            'una compañía perdida dejó armas escondidas cerca de las afueras',
            'los correos de campaña ya no llegan por el camino principal',
        ],
        routeKinds: ['camino', 'paso', 'sendero', 'campo_traviesa'],
        regionNames: ['La Marca de Hierro', 'El Campo de Levas', 'Los Altos de Vigía'],
        roomNames: ['Cuartel en ruinas', 'Arsenal húmedo', 'Trinchera cubierta', 'Puesto de mando', 'Cisterna del fuerte'],
        sights: [
            { verbo: 'Inspeccionar', text: 'los estandartes rasgados junto al cruce', skill: 'investigation', dc: 12, found: 'No fue una emboscada al azar: hay flechas con pluma de {faccion} apuntando hacia {vecino}.' },
            { verbo: 'Rastrear', text: 'las rodadas profundas en el lodo', skill: 'survival', dc: 13, found: 'Un carro pesado salió de aquí esta mañana rumbo a {vecino}, escoltado por pocos hombres.' },
            { verbo: 'Vigilar', text: 'las señales de humo tras la loma', skill: 'perception', dc: 13, found: 'Tres columnas cortas: el código de una patrulla pidiendo relevo o avisando de peligro.' },
        ],
        secrets: [
            'esconde a un desertor herido en la parte de atrás',
            'vendió munición o hierro de la guarnición a {faccion}',
            'conoce la orden real que la capitanía se niega a hacer pública',
        ],
        fears: ['otra leva forzosa antes de la cosecha', 'que la batalla alcance los tejados del pueblo', 'que descubran a quien oculta bajo el suelo'],
        wants: ['sacar un aviso urgente hasta {vecino}', 'recuperar un estandarte o un cofre de pagas', 'averiguar si una patrulla sigue viva'],
        voices: ['corta y directa, acostumbrada a dar órdenes entre gritos', 'ronca y cansada, sin paciencia para rodeos', 'firme, aunque los ojos delaten las noches sin dormir'],
        relicPrefixes: ['Emblema', 'Espada corta', 'Coraza', 'Lanza', 'Silbato'],
        relicOrigins: ['de la Sexta Compañía', 'del Bastión Gris', 'de la Vigía Rota', 'del Mariscal'],
    },
    misterio: {
        label: 'Ruinas y arcano',
        match: /misteri|ruin|arcan|culto|m[aá]g|antigu|pantalla|profec|sello|torre/i,
        atmospheres: [
            'las piedras antiguas guardan un calor extraño incluso cuando cae la noche',
            'las aves evitan el centro de la plaza y el agua del pozo sabe a metal',
            'cada familia cuenta una leyenda distinta sobre lo que hay enterrado bajo los cimientos',
        ],
        tensions: [
            'los círculos de tiza aparecen pintados de nuevo cada amanecer',
            'algunos sueños se repiten entre vecinos que ni se hablan',
            'una puerta grabada en las afueras ha empezado a vibrar sin que nadie la toque',
        ],
        routeKinds: ['sendero', 'paso', 'camino', 'campo_traviesa'],
        regionNames: ['El Círculo Antiguo', 'Las Terrazas Rotas', 'El Umbral de Piedra'],
        roomNames: ['Sala del astrolabio', 'Galería de glifos', 'Sanctum fracturado', 'Foso de espejos', 'Bóveda del sello'],
        sights: [
            { verbo: 'Estudiar', text: 'los signos tallados en el dintel', skill: 'investigation', dc: 13, found: 'Son marcas de advertencia idénticas a las que estudia {faccion}: apuntan a algo bajo {vecino}.' },
            { verbo: 'Palpar', text: 'las grietas tibias de la muralla', skill: 'perception', dc: 13, found: 'El aire escapa de un túnel oculto con olor a ozono y ceniza vieja.' },
            { verbo: 'Seguir', text: 'el polvo brillante junto al pozo', skill: 'survival', dc: 13, found: 'Alguien cruza aquí de noche cargando velas azules en dirección a {vecino}.' },
        ],
        secrets: [
            'arrancó una página de un códice antiguo antes de entregarlo',
            'sabe pronunciar la palabra que abre el sello, pero teme usarla',
            'recibe notas anónimas bajo la puerta desde que se abrió la grieta en {vecino}',
        ],
        fears: ['que las piedras despierten algo que nadie sepa cerrar', 'perder la razón como el último erudito que bajó', 'que {faccion} complete el rito antes de tiempo'],
        wants: ['contrastar unos signos encontrados cerca de {vecino}', 'recuperar un fragmento perdido del sello', 'encontrar a alguien valiente que baje primero'],
        voices: ['inquieta y precisa, saltando de un detalle a otro', 'solemne, como quien recita algo aprendido de memoria', 'extrañamente calma, como si ya supiera cómo acaba'],
        relicPrefixes: ['Prisma', 'Códice', 'Lente', 'Varita', 'Runa'],
        relicOrigins: ['del Séptimo Sello', 'del Observatorio', 'del Eco Astral', 'de los Primeros'],
    },
};

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {any} value @returns {any[]} */
const list = (value) => (Array.isArray(value) ? value : []);

/** @param {string} value @returns {string} */
const slug = (value) => text(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** @template T @param {T[]} arr @param {() => number} random @returns {T|undefined} */
const pick = (arr, random) => (arr.length === 0 ? undefined : arr[Math.floor(random() * arr.length) % arr.length]);

/** @param {string} tpl @param {Record<string, string>} vars @returns {string} */
const fill = (tpl, vars) => text(tpl).replace(/\{([a-zA-Z0-9]+)\}/g, (_, k) => vars[k] || 'las afueras');

/**
 * Deduce el arquetipo temático del mundo a partir de su género y sinopsis.
 *
 * @param {Object} [input]
 * @param {string} [input.genre]
 * @param {string} [input.synopsis]
 * @param {() => number} [input.random]
 * @returns {keyof typeof WORLD_ARCHETYPES}
 */
export function archetypeFor({ genre = '', synopsis = '', random = Math.random } = {}) {
    const sample = `${text(genre)} ${text(synopsis)}`;
    // Los arquetipos específicos antes que `frontera` (que actúa de comodín rural).
    const order = /** @type {Array<keyof typeof WORLD_ARCHETYPES>} */ (['terror', 'intriga', 'guerra', 'misterio', 'frontera']);
    for (const key of order) {
        if (WORLD_ARCHETYPES[key].match.test(sample)) return key;
    }
    return pick(order, typeof random === 'function' ? random : () => 0) ?? 'frontera';
}

/**
 * Selecciona nombres reales de monstruos del compendio para poblar encuentros de región.
 *
 * @param {any} compendium
 * @param {string} biome
 * @param {number} maxCr
 * @param {() => number} random
 * @returns {string[]}
 */
function pickBestiaryNames(compendium, biome, maxCr, random) {
    if (!compendium?.has?.('bestiario')) return [];
    const all = list(compendium.find('bestiario', { kind: 'arquetipo' })).filter(r => text(r?.name));
    if (all.length === 0) return [];
    const byCr = all.filter(r => (Number(r?.cr) || 0.25) <= Math.max(1, maxCr));
    const pool = byCr.length > 0 ? byCr : all;
    const byBiome = biome
        ? pool.filter(r => list(r?.when?.biome).some(b => text(b).toLowerCase() === biome.toLowerCase()))
        : [];
    const chosen = byBiome.length >= 2 ? byBiome : pool;
    const out = [];
    for (let i = 0; i < Math.min(3, chosen.length); i++) {
        const row = chosen[Math.floor((random() * chosen.length) + i) % chosen.length];
        const name = text(row?.name);
        if (name && !out.includes(name)) out.push(name);
    }
    return out;
}

/**
 * Construye regiones con niveles, peligro y tablas de encuentro, calcula coordenadas de mapa
 * orgánicas (`12..88`) y enriquece las rutas con `kind` y `franjas`.
 *
 * @param {Object} input
 * @param {any[]} input.locations
 * @param {keyof typeof WORLD_ARCHETYPES} input.archetype
 * @param {number[]} [input.levels]
 * @param {any} [input.compendium]
 * @param {() => number} [input.random]
 * @returns {{regions: any[], locations: any[]}}
 */
export function buildProceduralRegions({ locations, archetype, levels = [1, 3], compendium = null, random = Math.random }) {
    const spec = WORLD_ARCHETYPES[archetype] ?? WORLD_ARCHETYPES.frontera;
    const rng = typeof random === 'function' ? random : () => 0.5;
    const locs = list(locations).filter(l => l && text(l.name));
    if (locs.length === 0) return { regions: [], locations: [] };

    const minLv = Math.max(1, Math.floor(Number(levels?.[0]) || 1));
    const maxLv = Math.max(minLv, Math.floor(Number(levels?.[1]) || minLv + 2));
    const midLv = Math.max(minLv, Math.min(maxLv, Math.round((minLv + maxLv) / 2)));

    // 2 regiones con <= 4 sitios; 3 si hay más.
    const regionCount = locs.length <= 2 ? 1 : locs.length <= 4 ? 2 : 3;
    const regions = [];
    for (let i = 0; i < regionCount; i++) {
        const name = spec.regionNames[i % spec.regionNames.length];
        const anchorLoc = locs[Math.min(locs.length - 1, i === 0 ? 0 : Math.floor((i * locs.length) / regionCount))];
        const biome = text(anchorLoc?.biome) || 'bosque';
        const rMin = i === 0 ? minLv : midLv;
        const rMax = i === 0 ? midLv : maxLv;
        const danger = i === 0 ? 1 : Math.min(3, 1 + i);
        const dayNames = pickBestiaryNames(compendium, biome, rMax, rng);
        const nightNames = pickBestiaryNames(compendium, '', rMax + 1, rng);
        /** @type {any[]} */
        const encounters = [];
        if (dayNames.length > 0) {
            encounters.push({
                id: `${slug(name)}-dia-1`,
                weight: 3,
                franjas: ['manana', 'tarde'],
                enemies: [dayNames[0]],
                label: `Riesgo en ${name}`,
            });
            if (dayNames.length > 1) {
                encounters.push({
                    id: `${slug(name)}-dia-2`,
                    weight: 2,
                    franjas: ['manana', 'tarde'],
                    enemies: [dayNames[1]],
                    label: `Patrulla salvaje de ${name}`,
                });
            }
        }
        if (nightNames.length > 0) {
            encounters.push({
                id: `${slug(name)}-noche-1`,
                weight: 3,
                franjas: ['noche'],
                enemies: [nightNames[0]],
                label: `Peligro nocturno en ${name}`,
            });
        }
        regions.push({
            id: slug(name) || `region-${i + 1}`,
            name,
            biome,
            danger,
            levels: /** @type {[number, number]} */ ([rMin, rMax]),
            description: `${spec.label}: ${pick(spec.atmospheres, rng) ?? ''}.`,
            encounters,
        });
    }

    // Coordenadas orgánicas repartidas en 15..85 para el mapa ilustrado.
    const count = locs.length;
    const enrichedLocations = locs.map((loc, idx) => {
        const regionIdx = regionCount === 1 ? 0 : Math.min(regionCount - 1, Math.floor((idx * regionCount) / count));
        const region = regions[regionIdx];
        const map = loc.map && Number.isFinite(Number(loc.map.x)) && Number.isFinite(Number(loc.map.y))
            ? loc.map
            : idx === 0
                ? { x: 24, y: 52 }
                : (() => {
                    const spread = count - 1;
                    const angle = -0.85 + (1.7 * (idx - 1)) / Math.max(1, spread - 1);
                    const radius = 34 + (idx % 2) * 14;
                    return {
                        x: Math.max(14, Math.min(86, Math.round(30 + Math.cos(angle) * radius * 1.15))),
                        y: Math.max(16, Math.min(84, Math.round(50 + Math.sin(angle) * radius))),
                    };
                })();
        const routes = list(loc.routes).map((r, rIdx) => {
            const preferred = spec.routeKinds.filter(k => ROUTE_KINDS.includes(/** @type {any} */ (k)));
            const kind = text(r?.kind) || pick(preferred, rng) || 'camino';
            const days = Math.max(1, Math.floor(Number(r?.days) || 1));
            const franjas = Number(r?.franjas) >= 1 ? Math.min(3, Math.floor(Number(r.franjas)))
                : (days <= 1 ? Math.min(3, 1 + (rIdx % 2)) : undefined);
            return {
                ...r,
                kind,
                ...(franjas ? { franjas } : {}),
            };
        });
        return {
            ...loc,
            region: text(loc.region) || region.name,
            map,
            routes,
        };
    });

    return { regions, locations: enrichedLocations };
}

/**
 * Enriquece un sitio procedural con descripción evocadora, `sights` interactivos, rumor
 * cruzado y nombres de salas si es zona de peligro.
 *
 * @param {Object} input
 * @param {any} input.location
 * @param {keyof typeof WORLD_ARCHETYPES} input.archetype
 * @param {string[]} [input.neighbours]
 * @param {any[]} [input.factions]
 * @param {number} [input.sightCount] Cuántos `sights` procedurales generar (1 en mundos con gramática de actos para que quepa su pista en las 2 opciones diarias).
 * @param {() => number} [input.random]
 * @returns {{location: any, rumor: {id: string, text: string, where: string, by: string}|null}}
 */
export function enrichProceduralLocation({ location, archetype, neighbours = [], factions = [], sightCount = 2, random = Math.random }) {
    const spec = WORLD_ARCHETYPES[archetype] ?? WORLD_ARCHETYPES.frontera;
    const rng = typeof random === 'function' ? random : () => 0.5;
    const placeName = text(location?.name) || 'este lugar';
    const other = text(pick(neighbours.filter(n => text(n) && n !== placeName), rng)) || 'los alrededores';
    const factionName = text(pick(factions, rng)?.name) || 'quienes mandan aquí';
    const vars = { vecino: other, faccion: factionName, sitio: placeName };

    const description = text(location?.description)
        || `${placeName}: ${pick(spec.atmospheres, rng)}. Se comenta que ${pick(spec.tensions, rng)}.`;

    const existingSights = list(location?.sights);
    const chosenSights = [...spec.sights].sort(() => rng() - 0.5).slice(0, Math.max(0, sightCount));
    const procSights = existingSights.length > 0
        ? existingSights
        : chosenSights.map((s, idx) => ({
            id: `proc-${slug(placeName)}-${idx + 1}`,
            verbo: s.verbo,
            text: s.text,
            skill: s.skill,
            dc: s.dc,
            found: fill(s.found, vars),
        }));

    const isDungeonLike = ['dungeon', 'ruins', 'camp', 'outpost'].includes(text(location?.type));
    const roomSample = [...spec.roomNames].sort(() => rng() - 0.5).slice(0, 3);

    const rumor = {
        id: `proc-rumor-${slug(placeName)}`,
        text: `Dicen en ${placeName} que ${pick(spec.tensions, rng)}, y algunos señalan hacia ${other}.`,
        where: placeName,
        by: '',
    };

    return {
        location: {
            ...location,
            description,
            sights: procSights,
            ...(isDungeonLike ? { notes: `Salas conocidas: ${roomSample.join(', ')}.` } : {}),
        },
        rumor,
    };
}

/**
 * Enriquece a un PNJ procedural con deseo, rumor/saber, secreto, miedo, voz y agenda coherentes.
 *
 * @param {Object} input
 * @param {any} input.npc
 * @param {keyof typeof WORLD_ARCHETYPES} input.archetype
 * @param {string} [input.locationName]
 * @param {string[]} [input.neighbours]
 * @param {any[]} [input.factions]
 * @param {() => number} [input.random]
 * @returns {any}
 */
export function enrichProceduralNpc({ npc, archetype, locationName = '', neighbours = [], factions = [], random = Math.random }) {
    const spec = WORLD_ARCHETYPES[archetype] ?? WORLD_ARCHETYPES.frontera;
    const rng = typeof random === 'function' ? random : () => 0.5;
    const here = text(locationName || npc?.where) || 'aquí';
    const other = text(pick(neighbours.filter(n => text(n) && n !== here), rng)) || 'las afueras';
    const factionName = text(pick(factions, rng)?.name) || 'el concejo';
    const vars = { vecino: other, faccion: factionName, sitio: here };

    return {
        ...npc,
        wants: text(npc?.wants) || fill(String(pick(spec.wants, rng) ?? ''), vars),
        knows: text(npc?.knows) || `En ${other} han visto movimiento de ${factionName} en los últimos días.`,
        secret: text(npc?.secret) || fill(String(pick(spec.secrets, rng) ?? ''), vars),
        voice: text(npc?.voice) || String(pick(spec.voices, rng) ?? ''),
        fear: text(npc?.fear) || fill(String(pick(spec.fears, rng) ?? ''), vars),
        agenda: text(npc?.agenda) || (npc?.service ? 'Atiende su negocio de día; se recoge en la posada al caer la noche.' : 'Ronda el lugar de día y evita el camino de noche.'),
    };
}

/**
 * Forja una reliquia procedural con historia breve (G3.4), válida en `items[]`.
 *
 * @param {Object} input
 * @param {keyof typeof WORLD_ARCHETYPES} input.archetype
 * @param {string} [input.locationName]
 * @param {string} [input.factionName]
 * @param {() => number} [input.random]
 * @returns {any}
 */
export function forgeProceduralRelic({ archetype, locationName = '', factionName = '', random = Math.random }) {
    const spec = WORLD_ARCHETYPES[archetype] ?? WORLD_ARCHETYPES.frontera;
    const rng = typeof random === 'function' ? random : () => 0.5;
    const prefix = pick(spec.relicPrefixes, rng) ?? 'Reliquia';
    const origin = pick(spec.relicOrigins, rng) ?? 'del Antiguo Camino';
    const name = `${prefix} ${origin}`;
    const owner = text(factionName) || 'una orden olvidada';
    const where = text(locationName) || 'las ruinas del valle';
    return {
        name,
        type: 'trinket',
        value: 80 + Math.floor(rng() * 70),
        description: `Reliquia forjada para ${owner} y perdida hace años en ${where}. Quien la lleve gana fama entre los entendidos.`,
    };
}

/**
 * Gancho personal conectando el héroe con un PNJ o lugar del mundo (G2.3 base).
 *
 * @param {Object} input
 * @param {any} input.hero
 * @param {any[]} [input.locations]
 * @param {any[]} [input.npcs]
 * @param {keyof typeof WORLD_ARCHETYPES} [input.archetype]
 * @param {() => number} [input.random]
 * @returns {{title: string, hook: string, npc: string, place: string}|null}
 */
export function heroBackgroundHook({ hero, locations = [], npcs = [], archetype = 'frontera', random = Math.random }) {
    if (!hero || !text(hero.name)) return null;
    const rng = typeof random === 'function' ? random : () => 0.5;
    const spec = WORLD_ARCHETYPES[archetype] ?? WORLD_ARCHETYPES.frontera;
    const place = text(pick(list(locations), rng)?.name) || 'la comarca';
    const npc = text(pick(list(npcs), rng)?.name) || 'alguien del pueblo';
    const role = text(hero.class || hero.charClass || hero.background || 'aventurero').toLowerCase();
    return {
        title: `El pasado de ${text(hero.name)}`,
        hook: `Como ${role}, ${text(hero.name)} reconoce el nombre de ${npc} en ${place}: ${pick(spec.tensions, rng)}.`,
        npc,
        place,
    };
}

/**
 * Enriquece un sitio recién descubierto con `world/growth.js` (sin mutar la salida base de
 * `discoverPlace`, para respetar las pruebas existentes).
 *
 * @param {Object} input
 * @param {any} input.place
 * @param {string} [input.here]
 * @param {keyof typeof WORLD_ARCHETYPES} [input.archetype]
 * @param {() => number} [input.random]
 * @returns {any}
 */
export function enrichDiscoveredPlace({ place, here = '', archetype = 'frontera', random = Math.random }) {
    if (!place || typeof place !== 'object') return place;
    const { location } = enrichProceduralLocation({
        location: { ...place, description: text(place.description) },
        archetype,
        neighbours: here ? [here] : [],
        factions: [],
        random,
    });
    return {
        ...place,
        description: [text(place.description), text(location.description)].filter(Boolean).join(' ').slice(0, 360),
        sights: location.sights,
        ...(location.notes ? { notes: location.notes } : {}),
    };
}
