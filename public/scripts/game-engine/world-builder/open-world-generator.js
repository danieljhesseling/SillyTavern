/**
 * Generador completo de Mundo Abierto Infinito (Fase 5: G4, G2, G2.3).
 *
 * Construye un paquete de campaña jugable de principio a fin en modo `abierto`:
 * - Regiones escalonadas con curva de niveles 1–10 y encuentros reales del bestiario.
 * - Localizaciones con coordenadas `map: { x, y }`, rutas conexas en franjas/días, `sights`,
 *   `states[]` mutables y mazmorra multipiso con `floors[]` y `rules[]`.
 * - Facciones vivas con objetivos y reloj.
 * - Enemigo cazador (`world.hunter`) y 3 lecturas de destino (`world.draws`).
 * - Confidentes con misiones personales jugables (`misionPersonal`), romances completos
 *   (`romance`: 3 citas + noche + pareja + epílogo) y charlas iniciales (`G2`).
 * - Gancho inicial vinculado al trasfondo del héroe (`G2.3`).
 *
 * Cero tokens y 100 % determinista con `seed`. Puro: no guarda ni toca el DOM.
 */

import { createSeededRandom } from '../combat/seeded-random.js';
import { derive } from '../campaign/seed.js';
import { CAMPAIGN_PACK_VERSION } from '../campaign/campaign-pack-schema.js';
import {
    WORLD_ARCHETYPES, archetypeFor, enrichProceduralLocation, forgeProceduralRelic, heroBackgroundHook,
} from './procedural-world.js';

/** Tamaños disponibles para un mundo abierto nuevo (G4). */
export const OPEN_WORLD_SIZES = {
    pequeno: { id: 'pequeno', label: 'Pequeño', desc: '5 sitios · 2 regiones · Niveles 1–5', locations: 5, regions: 2, levels: /** @type {[number, number]} */ ([1, 5]), factions: 2, confidants: 3 },
    mediano: { id: 'mediano', label: 'Mediano', desc: '8 sitios · 3 regiones · Niveles 1–8', locations: 8, regions: 3, levels: /** @type {[number, number]} */ ([1, 8]), factions: 3, confidants: 4 },
    grande: { id: 'grande', label: 'Grande', desc: '12 sitios · 4 regiones · Niveles 1–10', locations: 12, regions: 4, levels: /** @type {[number, number]} */ ([1, 10]), factions: 3, confidants: 5 },
};

/** Cazadores temáticos propios de cada arquetipo (S7 + G4). */
export const ARCHETYPE_HUNTERS = {
    frontera: {
        name: 'El Lobo Cenizo',
        title: 'Azote de los senderos',
        enemyName: 'Lobo alfa cenizo',
        cadenceDays: 4,
        startDay: 2,
        maxPressure: 6,
        omens: [
            'Huellas enormes siguen el borde del camino sin acercarse a la fogata.',
            'Los perros del campamento aúllan hacia el pinar antes de callar de golpe.',
            'Un olor a pelo mojado y hierro cruza entre los árboles a favor del viento.',
        ],
    },
    terror: {
        name: 'El Conde de Bruma',
        title: 'Señor de la noche larga',
        enemyName: 'Caballero de bruma',
        cadenceDays: 4,
        startDay: 2,
        maxPressure: 6,
        omens: [
            'La niebla se espesa a vuestra espalda y parece tomar la forma de un carruaje.',
            'Todas las campanas del valle suenan una vez a medianoche, aunque no haya viento.',
            'Encontráis un sobre sellado con cera negra clavado en el poste del cruce.',
        ],
    },
    intriga: {
        name: 'El Recaudador Sin Rostro',
        title: 'La deuda que siempre cobra',
        enemyName: 'Sicario enmascarado',
        cadenceDays: 5,
        startDay: 2,
        maxPressure: 6,
        omens: [
            'Un mendigo os mira un segundo de más y desaparece por un callejón sin salida.',
            'Alguien pagó vuestra cuenta en la última parada sin dejar nombre.',
            'Un sello de lacre roto aparece sobre la alforja al amanecer.',
        ],
    },
    guerra: {
        name: 'El Capitán de Hierro',
        title: 'Cazador de desertores y héroes',
        enemyName: 'Capitán de hierro',
        cadenceDays: 4,
        startDay: 2,
        maxPressure: 6,
        omens: [
            'Un toque lejano de tambor resuena desde la loma al caer la tarde.',
            'Hojas volantes con vuestra descripción cuelgan del poste de la milicia.',
            'El rastro de botas ferradas cruza el vado pocas horas antes de vuestra llegada.',
        ],
    },
    misterio: {
        name: 'El Vigilante del Umbral',
        title: 'Eco de la grieta antigua',
        enemyName: 'Centinela del umbral',
        cadenceDays: 4,
        startDay: 2,
        maxPressure: 6,
        omens: [
            'Las sombras se alargan en dirección contraria al sol durante un instante.',
            'Una runa helada brilla en el polvo del camino antes de deshacerse.',
            'Alguien susurra un número en vuestros sueños: cada noche es más bajo.',
        ],
    },
};

const ARCHETYPE_THEMES = {
    frontera: {
        genre: 'Fantasía de frontera',
        synopsis: 'Un valle indómito donde cada sendero cruza bosques antiguos, puestos olvidados y bestias más astutas que ayer.',
        biomes: ['bosque', 'exterior', 'montaña', 'cueva'],
        regions: ['El Valle de la Losa', 'Las Lindes Bravas', 'El Pinar Alto', 'Las Cumbres Grises'],
        places: ['Vado del Pino', 'Lindelago', 'Casa del Batidor', 'Puente Quebrado', 'Cueva del Oso', 'Torre de Estacas', 'Piedra Ceniza', 'Campamento del Río', 'Peña Alta', 'Ermita del Musgo', 'Hondonada Negra', 'Paso del Alce'],
        factions: ['Los Batidores del Valle', 'El Concejo del Vado', 'La Hermandad del Hierro'],
        bestiary: [
            { name: 'Lobo del sendero', hp: 11, armorClass: 13, cr: 0.25, profile: 'aggressive', description: 'Un lobo flaco y decidido que caza en pareja.' },
            { name: 'Bandido del pinar', hp: 14, armorClass: 12, cr: 0.5, profile: 'opportunist', description: 'Salteador con arco corto y capa manchada de resina.' },
            { name: 'Jabalí colmillo gris', hp: 22, armorClass: 12, cr: 1, profile: 'aggressive', description: 'Una mole nerviosa capaz de tumbar un carro.' },
            { name: 'Cazador furtivo', hp: 28, armorClass: 14, cr: 2, profile: 'skirmisher', description: 'Rastreador veterano que no deja prisioneros.' },
            { name: 'Oso de escarcha', hp: 46, armorClass: 13, cr: 3, profile: 'aggressive', description: 'Un depredador enorme marcado por antiguas cicatrices.' },
            { name: 'Lobo alfa cenizo', hp: 58, armorClass: 15, cr: 4, profile: 'aggressive', description: 'La bestia legendaria que acecha los pasos altos.' },
            { name: 'Guardián de las raíces', hp: 76, armorClass: 15, cr: 5, profile: 'tank', description: 'Un gigante de corteza y piedra que protege la hondura.' },
        ],
    },
    terror: {
        genre: 'Terror gótico',
        synopsis: 'Una comarca envuelta en bruma fría donde las campanas tocan solas y cada pueblo esconde una vieja promesa rota.',
        biomes: ['pantano', 'exterior', 'bosque', 'cripta'],
        regions: ['La Ribera de la Bruma', 'El Bosque Mudo', 'Las Colinas del Osario', 'El Alto de los Cuervos'],
        places: ['Valdebruma', 'Capilla del Sauco', 'Molino Viejo', 'Cruce de los Faroles', 'Cripta del Coro', 'Casa de los Vidrios', 'Cementerio Bajo', 'Vado de Ceniza', 'Torre del Reloj', 'Hospicio del Lago', 'Mausoleo Negro', 'Abadía Quebrada'],
        factions: ['La Vigilia de la Vela', 'Los Enterradores del Valle', 'El Círculo del Velo'],
        bestiary: [
            { name: 'Espectro menor', hp: 13, armorClass: 12, cr: 0.25, profile: 'skirmisher', description: 'Un susurro frío envuelto en mortaja raída.' },
            { name: 'Acólito sombrío', hp: 16, armorClass: 12, cr: 0.5, profile: 'caster', description: 'Reza plegarias invertidas con una vela negra.' },
            { name: 'Perro del osario', hp: 24, armorClass: 13, cr: 1, profile: 'aggressive', description: 'Mastín esquelético de ojos apagados.' },
            { name: 'Saqueador de tumbas', hp: 30, armorClass: 13, cr: 2, profile: 'opportunist', description: 'Armado con pala ferrada y frascos de brea.' },
            { name: 'Aparición del pantano', hp: 44, armorClass: 14, cr: 3, profile: 'skirmisher', description: 'Flota sobre el agua quieta buscando calor.' },
            { name: 'Caballero de bruma', hp: 62, armorClass: 16, cr: 4, profile: 'tank', description: 'Coraza negra cubierta de escarcha y silencio.' },
            { name: 'Señor de la cripta', hp: 82, armorClass: 16, cr: 5, profile: 'caster', description: 'Un noble caído que no acepta que su siglo acabó.' },
        ],
    },
    intriga: {
        genre: 'Intriga y comercio',
        synopsis: 'Un archipiélago de puertos y canales donde la tinta pesa más que el acero y cada favor se cobra dos veces.',
        biomes: ['ciudad', 'exterior', 'rio', 'sotano'],
        regions: ['La Rada Mercante', 'El Distrito de los Puentes', 'La Costa de Sal', 'Los Bajos del Archivo'],
        places: ['Puerto Albares', 'Lonja de Especias', 'Isla de los Escribas', 'Muelle de Cobre', 'Archivo Sellado', 'Puente de la Balsa', 'Almacén Sur', 'Casa de Aduanas', 'Taberna del Ancla', 'Faro Roto', 'Bóveda del Tesorero', 'Torre del Gremio'],
        factions: ['La Liga de Especias', 'Los Escribas del Puerto', 'La Cofradía Nocturna'],
        bestiary: [
            { name: 'Matón del muelle', hp: 12, armorClass: 12, cr: 0.25, profile: 'aggressive', description: 'Cobra peajes a garrotazos tras el anochecer.' },
            { name: 'Espía del callejón', hp: 18, armorClass: 13, cr: 0.5, profile: 'skirmisher', description: 'Ballesta ligera y paso sin ruido.' },
            { name: 'Guardia a sueldo', hp: 25, armorClass: 14, cr: 1, profile: 'tank', description: 'Lleva el blasón de quien mejor pague hoy.' },
            { name: 'Duelista de capa', hp: 32, armorClass: 15, cr: 2, profile: 'skirmisher', description: 'Estoque preciso y sonrisa de cortesía.' },
            { name: 'Contrabandista jefe', hp: 46, armorClass: 14, cr: 3, profile: 'opportunist', description: 'Sabe salir de cualquier almacén con la bolsa llena.' },
            { name: 'Sicario enmascarado', hp: 60, armorClass: 16, cr: 4, profile: 'skirmisher', description: 'Nunca falla dos veces un encargo pagado.' },
            { name: 'Maestro de la red', hp: 78, armorClass: 16, cr: 5, profile: 'caster', description: 'Mueve piezas invisibles desde la sombra del consejo.' },
        ],
    },
    guerra: {
        genre: 'Tierra en guerra',
        synopsis: 'Una marca arrasada por el hierro donde los fuertes cambian de dueño y cada caravana vale más que una corona.',
        biomes: ['exterior', 'montaña', 'bosque', 'ruinas'],
        regions: ['El Campo de Levas', 'La Marca de Hierro', 'Los Altos de Vigía', 'La Garganta Roja'],
        places: ['Villa del Estandarte', 'Vado de la Lanza', 'Fuerte Quemado', 'Granero Real', 'Arsenal Húmedo', 'Cruce del Barro', 'Puesto de Vigía', 'Molino de Leva', 'Trinchera del Norte', 'Puente de Hierro', 'Ciudadela Rota', 'Llano de Ceniza'],
        factions: ['La Vanguardia del Rey', 'Los Libres de la Marca', 'El Gremio de Suministros'],
        bestiary: [
            { name: 'Recluta desesperado', hp: 12, armorClass: 12, cr: 0.25, profile: 'aggressive', description: 'Pica larga y hambre atrasada.' },
            { name: 'Ballestero de leva', hp: 16, armorClass: 12, cr: 0.5, profile: 'ranged', description: 'Dispara desde detrás de una empalizada.' },
            { name: 'Soldado veterano', hp: 26, armorClass: 15, cr: 1, profile: 'tank', description: 'Escudo abollado y pulso firme.' },
            { name: 'Explorador de campaña', hp: 31, armorClass: 14, cr: 2, profile: 'skirmisher', description: 'Conoce cada trinchera del valle.' },
            { name: 'Sargento de asedio', hp: 48, armorClass: 15, cr: 3, profile: 'tank', description: 'Manda la línea a gritos y martillazos.' },
            { name: 'Capitán de hierro', hp: 64, armorClass: 17, cr: 4, profile: 'tank', description: 'Cazador incansable de la guardia pesada.' },
            { name: 'Mariscal de ceniza', hp: 86, armorClass: 17, cr: 5, profile: 'aggressive', description: 'Lucha como si la guerra nunca hubiera terminado.' },
        ],
    },
    misterio: {
        genre: 'Misterio arcano',
        synopsis: 'Una región surcada por obeliscos dormidos y bibliotecas selladas donde las leyes de la magia ya no obedecen igual.',
        biomes: ['exterior', 'ruinas', 'bosque', 'cueva'],
        regions: ['Los Llanos de Vidrio', 'El Jardín de Runas', 'Las Canteras Azules', 'La Aguja Quebrada'],
        places: ['Aldea del Compás', 'Círculo de Piedra', 'Casa de Lentes', 'Pozo de Eco', 'Biblioteca Hundida', 'Observatorio Viejo', 'Cantera Celeste', 'Puente de Cuarzo', 'Santuario del Reloj', 'Torre Inclinada', 'Cámara del Astrolabio', 'Grieta del Este'],
        factions: ['El Colegio del Compás', 'Los Custodios del Eco', 'Los Buscadores de Cuarzo'],
        bestiary: [
            { name: 'Autómata menor', hp: 13, armorClass: 13, cr: 0.25, profile: 'tank', description: 'Latón gastado y un núcleo tenue.' },
            { name: 'Acólito del eco', hp: 17, armorClass: 12, cr: 0.5, profile: 'caster', description: 'Repite frases que aún no se han dicho.' },
            { name: 'Sabueso de cristal', hp: 24, armorClass: 14, cr: 1, profile: 'aggressive', description: 'Sus pasos suenan como campanas rotas.' },
            { name: 'Erudito errante', hp: 30, armorClass: 13, cr: 2, profile: 'caster', description: 'Lleva un báculo que zumba con estática.' },
            { name: 'Gólem de pizarra', hp: 50, armorClass: 15, cr: 3, profile: 'tank', description: 'Trazado con tiza blanca y orden vieja.' },
            { name: 'Centinela del umbral', hp: 62, armorClass: 16, cr: 4, profile: 'caster', description: 'Guarda la frontera entre dos planos.' },
            { name: 'Archivista eterno', hp: 80, armorClass: 16, cr: 5, profile: 'caster', description: 'Recuerda el final de un libro que nadie ha escrito.' },
        ],
    },
};

const NPC_FIRST_NAMES_M = ['Tomas', 'Bram', 'Dario', 'Gael', 'Ramiro', 'Vasco', 'Iker', 'Nuno', 'Orfeo', 'Mateo', 'Lope', 'Saúl'];
const NPC_FIRST_NAMES_F = ['Mireia', 'Elba', 'Sabela', 'Vera', 'Alda', 'Nerea', 'Clara', 'Iria', 'Tessa', 'Jimena', 'Brisa', 'Lena'];
const NPC_SURNAMES = ['Fresno', 'Salina', 'Mora', 'Valdés', 'Quintero', 'Pardo', 'Rivas', 'Castaño', 'Alba', 'Soto', 'Lomas', 'Vega'];
const TRADES = ['posadero', 'herrera', 'botica', 'escriba', 'mercader', 'guía', 'guardia', 'cronista'];
const COMPANION_CLASSES = ['Guerrero', 'Pícaro', 'Clérigo', 'Mago', 'Explorador', 'Paladín'];

const SMALL_BOARD_MAP = [
    '############',
    '#....#.....#',
    '#..c...#...#',
    '#......#...#',
    '#..#.......#',
    '#..#...c...#',
    '#..........#',
    '############',
];

const DUNGEON_BOARD_MAP = [
    '##############',
    '#.....#...>.##',
    '#..c..#..c...#',
    '#.....D......#',
    '####D####..###',
    '#..........c.#',
    '#..c...###...#',
    '#............#',
    '##############',
];

/** @param {any} value @returns {string} */
const text = (value) => String(value ?? '').trim();

/** @param {string} value @returns {string} */
function slug(value) {
    return text(value)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

/** @template T @param {T[]} arr @param {() => number} rng @returns {T} */
function pick(arr, rng) {
    return arr[Math.floor(rng() * arr.length) % arr.length];
}

/** @param {any} archetype @returns {keyof typeof ARCHETYPE_THEMES} */
function normalizeArchetype(archetype) {
    const key = text(archetype).toLowerCase();
    if (key in ARCHETYPE_THEMES) return /** @type {keyof typeof ARCHETYPE_THEMES} */ (key);
    return /** @type {keyof typeof ARCHETYPE_THEMES} */ (archetypeFor({ genre: key }) || 'frontera');
}

/** @param {string} size */
function normalizeSize(size) {
    const key = text(size).toLowerCase();
    if (key === 'pequeno' || key === 'pequeño' || key === 'small') return OPEN_WORLD_SIZES.pequeno;
    if (key === 'grande' || key === 'large') return OPEN_WORLD_SIZES.grande;
    return OPEN_WORLD_SIZES.mediano;
}

/** @param {any} gender @param {() => number} rng */
function makePersonName(gender, rng) {
    const first = gender === 'Mujer' ? pick(NPC_FIRST_NAMES_F, rng) : pick(NPC_FIRST_NAMES_M, rng);
    return `${first} ${pick(NPC_SURNAMES, rng)}`;
}

/**
 * Construye arcos personales (`misionPersonal`), romances (`romance`) y charlas iniciales
 * procedurales para los confidentes generados (G2).
 *
 * @param {Object} input
 * @param {string} input.archetype
 * @param {any[]} input.locations
 * @param {any[]} input.confidants
 * @param {() => number} [input.random]
 * @returns {{confidants: any[], dialogues: any[]}}
 */
export function generateProceduralCompanionArcs({ archetype = 'frontera', locations = [], confidants = [], random = Math.random }) {
    const rng = typeof random === 'function' ? random : () => 0.5;
    const arch = normalizeArchetype(archetype);
    const spec = WORLD_ARCHETYPES[arch] ?? WORLD_ARCHETYPES.frontera;
    const places = locations.map(l => text(l?.name)).filter(Boolean);
    const safePlace = places[Math.min(1, places.length - 1)] || places[0] || 'el cruce del valle';
    const homePlace = places[0] || 'el pueblo';

    /** @type {any[]} */
    const enriched = [];
    /** @type {any[]} */
    const dialogues = [];

    for (let i = 0; i < confidants.length; i++) {
        const c = confidants[i];
        const name = text(c?.name);
        if (!name) continue;
        const short = name.split(' ')[0];
        const id = text(c?.id) || slug(name) || `comp_${i + 1}`;
        const dest = places[(i + 1) % Math.max(1, places.length)] || safePlace;
        const questId = `${id}_asunto`;
        const tension = pick(spec.tensions, rng);

        const romance = {
            with: 'todos',
            no: `Contigo me basta saber que nos cubrimos la espalda en el camino, ${short} no pide más.`,
            escenas: [
                {
                    kind: 'cita',
                    step: 1,
                    title: `Un respiro en ${homePlace}`,
                    where: 'posada',
                    beats: [{
                        say: `Nunca pensé que me detendría a mirar el fuego contigo. En ${homePlace} al menos el ruido queda fuera.`,
                        mood: 'alegre',
                        replies: [
                            { text: 'Te quedas un rato más conversando.', bond: 1, romance: 'avanza', then: 'Me alegro de que no tengas prisa esta noche.', mood: 'alegre' },
                            { text: 'Hablas del próximo viaje.', bond: 0, then: 'Siempre pensando en el mapa. Mañana seguimos.' },
                        ],
                    }],
                },
                {
                    kind: 'cita',
                    step: 2,
                    title: `Lo que pesa en ${dest}`,
                    where: 'plaza',
                    beats: [{
                        say: `Llevo días dándole vueltas a lo que vivimos rumbo a ${dest}. Contigo se me hace menos cuesta arriba.`,
                        mood: 'neutral',
                        replies: [
                            { text: 'Le dices que también te importa.', bond: 1, romance: 'avanza', then: 'Entonces no me soltaré tan fácil.', mood: 'alegre' },
                            { text: 'Bromeas para quitarle hierro.', bond: 0, then: 'Bueno, al menos no perdemos el humor.' },
                        ],
                    }],
                },
                {
                    kind: 'cita',
                    step: 3,
                    title: 'Bajo el mismo cielo',
                    where: 'campamento',
                    beats: [{
                        say: 'Si algún día se acaba el camino y toca elegir un sitio donde quedarse, ¿lo elegirías conmigo?',
                        mood: 'alegre',
                        replies: [
                            { text: 'Le coges la mano y dices que sí.', bond: 1, romance: 'avanza', then: 'Trato hecho. Ya no hay mapa que nos separe.', mood: 'alegre' },
                            { text: 'Le dices que prefieres seguir como amigos.', bond: 0, romance: 'amigos', then: 'Lo entiendo. De los buenos, entonces.', mood: 'triste' },
                        ],
                    }],
                },
                {
                    kind: 'final',
                    title: 'La vela encendida',
                    where: 'posada',
                    beats: [{
                        say: 'No hace falta hablar de misiones ni de facciones. Quédate esta noche.',
                        mood: 'alegre',
                        replies: [
                            { text: 'Te quedas.', bond: 1, romance: 'avanza', then: 'Entonces deja el mapa para mañana.', fade: true },
                            { text: 'Le das las buenas noches.', bond: 0, then: 'Descansa. Nos vemos al alba.' },
                        ],
                    }],
                },
                {
                    kind: 'pareja',
                    lines: [
                        `He guardado un sitio a mi lado para el próximo alto.`,
                        `Pase lo que pase en ${dest}, volvemos {juntos|juntas}.`,
                    ],
                },
                {
                    kind: 'epilogo',
                    home: `${short} sigue viajando a tu lado tras «{ending}», siempre buscando el siguiente camino abierto.`,
                    away: `${short} echa raíces contigo en ${homePlace} después de «{ending}».`,
                    hall: `{heroe} y ${name}, {juntos|juntas} desde el día {day}.`,
                },
            ],
        };

        const misionPersonal = {
            id: questId,
            title: `La deuda de ${short}`,
            where: dest,
            pitch: `${short} busca cerrar una cuenta vieja en ${dest}: ${tension}.`,
            rank: 4,
            endings: [
                { id: 'cerrar', title: 'Paz encontrada', summary: `${short} resuelve lo pendiente en ${dest} sin mirar atrás.` },
                { id: 'guardar', title: 'Promesa rota', summary: `${short} decide enterrar el pasado y seguir adelante con el grupo.` },
            ],
            start: 'camino',
            steps: [
                { id: 'camino', kind: 'viaje', to: dest, days: 1, text: `Un trecho hasta ${dest} para buscar respuestas.`, next: 'encuentro' },
                {
                    id: 'encuentro',
                    kind: 'escena',
                    title: `En ${dest}`,
                    backdrop: 'posada',
                    beats: [
                        { who: name, mood: 'triste', text: `Es aquí. En ${dest} quedó algo mío que nunca terminé de contaros.` },
                        {
                            who: name,
                            mood: 'neutral',
                            text: '¿Cómo quieres que lo resolvamos?',
                            options: [
                                {
                                    id: 'afrontar',
                                    text: 'Afrontarlo de cara y cerrar la herida.',
                                    check: {
                                        skill: 'persuasion',
                                        dc: 12,
                                        success: { reply: { who: name, mood: 'alegre', text: 'Tienes razón. Ya no pesa tanto.' } },
                                        failure: { reply: { who: name, mood: 'enfadado', text: 'No ha sido fácil, pero al menos ya lo sabemos.' } },
                                    },
                                },
                                {
                                    id: 'seguir',
                                    text: 'Dejarlo estar y marcharnos.',
                                    reply: { who: name, mood: 'triste', text: 'Puede que tengas razón. Miremos hacia delante.' },
                                },
                            ],
                        },
                    ],
                    routes: { afrontar: { bien: 'fin_cerrar', mal: 'fin_guardar' }, seguir: 'fin_guardar' },
                    next: 'fin_guardar',
                },
                { id: 'fin_cerrar', kind: 'final', ending: 'cerrar', back: 1, effects: { bonds: 2, flags: [`${id}-cerrado`], memory: `Ayudaste a ${name} a cerrar su asunto en ${dest}.` } },
                { id: 'fin_guardar', kind: 'final', ending: 'guardar', back: 1, effects: { bonds: 1, memory: `Acompañaste a ${name} hasta ${dest} y le ayudaste a seguir adelante.` } },
            ],
        };

        enriched.push({
            ...c,
            id,
            short,
            romance,
            misionPersonal,
        });

        dialogues.push({
            id: `charla_${id}`,
            speaker: name,
            start: 'inicio',
            nodes: [
                {
                    id: 'inicio',
                    mood: 'neutral',
                    line: `¿Qué camino te apetece abrir hoy? Dicen que por ${dest} ${tension}.`,
                    again: ['¿Miramos el mapa o nos ponemos en marcha?', 'Aquí estoy si decides adónde ir.'],
                    more: ['¿Algo más?'],
                    options: [
                        {
                            id: 'rumor',
                            text: `¿Qué sabes de ${dest}?`,
                            next: 'detalle',
                        },
                        {
                            id: 'adios',
                            text: 'Vamos viendo sobre la marcha.',
                            end: true,
                            repeat: true,
                            reply: { text: 'Cuando quieras salimos.', mood: 'alegre' },
                        },
                    ],
                },
                {
                    id: 'detalle',
                    mood: 'neutral',
                    line: `Hay gente que no quiere forasteros cerca de ${dest}, pero si vamos con cuidado encontraremos más de lo que dicen.`,
                    options: [
                        { id: 'volver', text: 'Lo tendré en cuenta.', next: 'inicio', reply: { text: 'Bien. Más vale ir prevenido.' } },
                    ],
                },
            ],
        });
    }

    return { confidants: enriched, dialogues };
}

/**
 * Genera una campaña completa de mundo abierto (`world.mode = "abierto"`, G4 + G2 + G2.3).
 *
 * @param {Object} [input]
 * @param {string} [input.name] Nombre del mundo.
 * @param {string} [input.archetype] Uno de `frontera`, `terror`, `intriga`, `guerra`, `misterio`.
 * @param {string} [input.size] Uno de `pequeno`, `mediano`, `grande`.
 * @param {string} [input.seed] Semilla opcional para reproducir el mundo exacto.
 * @param {any} [input.hero] Héroe opcional (para tejer el gancho de trasfondo G2.3).
 * @param {any} [input.compendium] Compendio opcional.
 * @returns {{pack: any, summary: {name: string, archetype: string, size: string, seed: string, regions: number, locations: number, npcs: number, confidants: number, hunter: string, draws: number}}}
 */
export function generateOpenWorld({ name = '', archetype = 'frontera', size = 'mediano', seed = '', hero = null } = {}) {
    const arch = normalizeArchetype(archetype);
    const sizeSpec = normalizeSize(size);
    const theme = ARCHETYPE_THEMES[arch];
    const spec = WORLD_ARCHETYPES[arch];
    const cleanName = text(name) || `Tierras de ${theme.places[0]}`;
    const cleanSeed = slug(seed) || slug(`${cleanName}_${arch}_${sizeSpec.id}`);
    const rng = createSeededRandom(derive(cleanSeed, 'mundo-abierto', arch, sizeSpec.id));

    // 1. Bestiario escalonado real (incluye siempre la criatura del cazador y un jefe).
    const bestiary = theme.bestiary.map(b => ({ ...b, attackRangeFeet: b.profile === 'ranged' ? 60 : 5 }));
    const hunterTemplate = ARCHETYPE_HUNTERS[arch];
    const bossEnemy = bestiary[bestiary.length - 1];
    const lowEnemies = bestiary.slice(0, 3);

    // 2. Facciones vivas (2–3).
    const factions = theme.factions.slice(0, sizeSpec.factions).map((fName, idx) => ({
        id: slug(fName) || `faccion_${idx + 1}`,
        name: fName,
        goals: pick(spec.tensions, rng),
        reputation: 0,
    }));

    // 3. Regiones con curva de niveles escalonada sin saltos bruscos (S1.1, S8).
    const [minLv, maxLv] = sizeSpec.levels;
    const regionCount = sizeSpec.regions;
    const regions = [];
    for (let i = 0; i < regionCount; i++) {
        const rMin = Math.max(minLv, Math.round(minLv + ((maxLv - minLv) * i) / regionCount));
        const rMax = Math.max(rMin, Math.min(maxLv, Math.round(minLv + ((maxLv - minLv) * (i + 1)) / regionCount)));
        const rName = theme.regions[i % theme.regions.length];
        const biome = theme.biomes[i % theme.biomes.length];
        const dayPool = bestiary.filter(b => b.cr <= Math.max(0.5, rMax * 0.6));
        const nightPool = bestiary.filter(b => b.cr <= Math.max(1, rMax * 0.8));
        regions.push({
            id: slug(rName) || `region_${i + 1}`,
            name: rName,
            biome,
            danger: Math.min(3, i),
            levels: /** @type {[number, number]} */ ([rMin, rMax]),
            description: `${spec.label}: ${pick(spec.atmospheres, rng)}.`,
            encounters: [
                {
                    id: `${slug(rName)}_dia`,
                    weight: 3,
                    franjas: ['manana', 'tarde'],
                    enemies: [pick(dayPool.length ? dayPool : lowEnemies, rng).name],
                    label: `Encuentro en ${rName}`,
                },
                {
                    id: `${slug(rName)}_noche`,
                    weight: 3,
                    franjas: ['noche'],
                    enemies: [pick(nightPool.length ? nightPool : lowEnemies, rng).name],
                    label: `Peligro nocturno en ${rName}`,
                },
            ],
        });
    }

    // 4. Localizaciones con coordenadas orgánicas, tipos variados, estados mutables y grafo conexo.
    const usedPlaceNames = theme.places.slice(0, sizeSpec.locations);
    const baseLocations = usedPlaceNames.map((pName, i) => {
        const region = regions[Math.min(regions.length - 1, Math.floor((i * regions.length) / sizeSpec.locations))];
        const isStart = i === 0;
        const isSettlement = isStart || i % 3 === 0;
        const isDungeon = i === sizeSpec.locations - 1 || (sizeSpec.locations >= 8 && i === Math.floor(sizeSpec.locations / 2));
        const angle = (i / Math.max(1, sizeSpec.locations)) * Math.PI * 2;
        const ring = isStart ? 0 : (16 + (i % 3) * 11);
        const mx = Math.max(10, Math.min(90, Math.round(50 + Math.cos(angle) * (ring + 16))));
        const my = Math.max(14, Math.min(86, Math.round(50 + Math.sin(angle) * (ring + 10))));
        const type = isStart ? 'village' : isDungeon ? 'dungeon' : isSettlement ? 'village' : i % 2 === 0 ? 'ruins' : 'outpost';
        const baseLoc = {
            name: pName,
            type,
            region: region.name,
            biome: region.biome,
            factionName: factions[i % factions.length].name,
            description: `${pName}: ${pick(spec.atmospheres, rng)}.`,
            map: { x: mx, y: my },
            routes: /** @type {any[]} */ ([]),
            ...(isSettlement ? {
                services: isStart ? ['posada', 'mercado', 'herrero', 'templo'] : ['posada', 'mercado'],
                states: [
                    {
                        id: 'asediado',
                        label: 'Asediado',
                        description: `${pName} cierra sus puertas al anochecer y dobla las guardias.`,
                        dangerDelta: 1,
                        when: { faction: factions[i % factions.length].id, goalKind: 'tomar' },
                    },
                    {
                        id: 'prospero',
                        label: 'Próspero',
                        description: `Las caravanas vuelven a llenar la plaza de ${pName}.`,
                        dangerDelta: -1,
                        when: { faction: factions[i % factions.length].id, goalKind: 'proteger' },
                    },
                ],
            } : {}),
        };
        return enrichProceduralLocation({
            location: baseLoc,
            archetype: arch,
            neighbours: i > 0 ? [usedPlaceNames[i - 1]] : [],
            factions: factions.map(f => ({ name: f.name })),
            sightCount: 1,
            random: rng,
        }).location;
    });

    // Conectar en grafo conexo (árbol + atajos en anillo) usando franjas y días.
    for (let i = 0; i < baseLocations.length - 1; i++) {
        const from = baseLocations[i];
        const to = baseLocations[i + 1];
        const sameRegion = from.region === to.region;
        const kind = pick(spec.routeKinds, rng);
        const danger = Math.min(3, Math.max(0, Math.floor(i / Math.max(1, Math.floor(sizeSpec.locations / 3)))));
        from.routes.push(sameRegion
            ? { to: to.name, franjas: 1 + (i % 2), kind, danger }
            : { to: to.name, days: 1, kind, danger: Math.min(3, danger + 1) });
    }
    if (baseLocations.length >= 4) {
        baseLocations[0].routes.push({
            to: baseLocations[2].name,
            franjas: 2,
            kind: 'sendero',
            danger: 1,
        });
    }

    // 5. Objetos y reliquias únicas (usadas también por el sorteo del mundo y tesoros).
    const usedItemNames = new Set();
    /** @type {any[]} */
    const items = [];
    for (let i = 0; i < 3; i++) {
        let relic = forgeProceduralRelic({
            archetype: arch,
            locationName: baseLocations[Math.min(baseLocations.length - 1, i + 1)].name,
            factionName: factions[i % factions.length].name,
            random: rng,
        });
        if (usedItemNames.has(relic.name)) relic = { ...relic, name: `${relic.name} ${i + 2}` };
        usedItemNames.add(relic.name);
        items.push({
            name: relic.name,
            type: 'gear',
            rarity: i === 2 ? 'Rare' : 'Uncommon',
            weight: 1,
            description: relic.description,
        });
    }
    baseLocations[Math.min(1, baseLocations.length - 1)].treasure = [items[0].name];

    // 6. Tableros (1 escaramuza inicial + 1 mazmorra multipiso con floors[] y rules[]).
    const firstSettlement = baseLocations[0];
    const dungeonLoc = baseLocations.find(l => l.type === 'dungeon') ?? baseLocations[baseLocations.length - 1];
    const boardStart = {
        id: slug(`${firstSettlement.name}_sendero`),
        name: `Afueras de ${firstSettlement.name}`,
        locationName: firstSettlement.name,
        map: SMALL_BOARD_MAP,
        partyStart: [{ x: 1, y: 6 }, { x: 2, y: 6 }, { x: 3, y: 6 }, { x: 4, y: 6 }],
        enemies: [
            { name: lowEnemies[0].name, x: 9, y: 2 },
            { name: lowEnemies[0].name, x: 10, y: 5 },
        ],
        avoid: [
            { kind: 'hablar', text: 'Intentar parlamentar antes de sacar las armas' },
            { kind: 'huir', text: 'Rodear el claro por la maleza' },
            { kind: 'esconderse', text: 'Ocultarse hasta que pasen de largo' },
        ],
        rules: [
            {
                id: 'ambiente_ronda',
                kind: 'aura',
                trigger: 'round_start',
                everyRounds: 2,
                once: false,
                line: `El aire en las afueras de ${firstSettlement.name} se vuelve tenso.`,
            },
        ],
    };
    const dungeonUpperId = slug(`${dungeonLoc.name}_planta_1`);
    const dungeonLowerName = `${dungeonLoc.name} · Cámara baja`;
    const boardDungeon = {
        id: dungeonUpperId,
        name: `${dungeonLoc.name} · Entrada`,
        locationName: dungeonLoc.name,
        map: DUNGEON_BOARD_MAP,
        partyStart: [{ x: 1, y: 7 }, { x: 2, y: 7 }, { x: 3, y: 7 }, { x: 4, y: 7 }],
        enemies: [
            { name: lowEnemies[Math.min(1, lowEnemies.length - 1)].name, x: 11, y: 2 },
            { name: bossEnemy.name, x: 12, y: 6 },
        ],
        avoid: [
            { kind: 'huir', text: 'Retroceder hacia la salida antes de que os rodeen' },
            { kind: 'esconderse', text: 'Escabullirse pegados al muro' },
        ],
        floors: [
            { name: `${dungeonLoc.name} · Entrada`, floor: 1, down: dungeonLowerName },
            { name: dungeonLowerName, floor: 2, up: `${dungeonLoc.name} · Entrada` },
        ],
        rules: [
            {
                id: 'peligro_mazmorra',
                kind: 'hazard_round',
                trigger: 'round_end',
                everyRounds: 3,
                once: false,
                damage: '1d4',
                damageType: 'necrotic',
                dc: 12,
                line: `La humedad y el frío de ${dungeonLoc.name} calan los huesos.`,
            },
        ],
    };
    const boards = [boardStart, boardDungeon];

    // 7. PNJ de los asentamientos (2 por asentamiento principal, sin nombres duplicados).
    const usedPeople = new Set();
    /** @type {any[]} */
    const npcs = [];
    const settlements = baseLocations.filter(l => l.type === 'village' || l.type === 'city');
    for (let i = 0; i < settlements.length; i++) {
        const place = settlements[i];
        for (let j = 0; j < 2; j++) {
            const gender = (i + j) % 2 === 0 ? 'Mujer' : 'Hombre';
            let pName = makePersonName(gender, rng);
            let guard = 0;
            while (usedPeople.has(pName) && guard++ < 20) pName = `${makePersonName(gender, rng)} ${j + 1}`;
            usedPeople.add(pName);
            const trade = TRADES[(i * 2 + j) % TRADES.length];
            npcs.push({
                id: slug(pName),
                name: pName,
                trade,
                gender,
                where: place.name,
                aspecto: `${gender} de porte curtido, ropa de ${trade} y un rasgo fácil de recordar en el rostro.`,
                voice: pick(spec.voices, rng),
                wants: pick(spec.wants, rng).replace(/\{vecino\}/g, usedPlaceNames[(i + 1) % usedPlaceNames.length]),
                knows: `Que ${pick(spec.tensions, rng)}.`,
                secret: pick(spec.secrets, rng).replace(/\{faccion\}/g, factions[i % factions.length].name),
                service: trade === 'posadero' ? 'posada' : trade === 'herrera' ? 'herrero' : trade === 'mercader' ? 'mercado' : trade === 'botica' ? 'templo' : '',
            });
        }
    }

    // 8. Confidentes con arcos personales y romances procedurales (G2).
    /** @type {any[]} */
    const rawConfidants = [];
    for (let i = 0; i < sizeSpec.confidants; i++) {
        const gender = i % 2 === 0 ? 'Mujer' : 'Hombre';
        let cName = makePersonName(gender, rng);
        let guard = 0;
        while (usedPeople.has(cName) && guard++ < 20) cName = `${makePersonName(gender, rng)} ${i + 2}`;
        usedPeople.add(cName);
        rawConfidants.push({
            id: slug(cName),
            name: cName,
            gender,
            className: COMPANION_CLASSES[i % COMPANION_CLASSES.length],
            description: `Conoce bien ${regions[i % regions.length].name} y busca un grupo en quien confiar.`,
            aspecto: `${gender} de mirada atenta, equipo de viaje gastado y un broche de ${factions[i % factions.length].name}.`,
        });
    }
    const { confidants, dialogues } = generateProceduralCompanionArcs({
        archetype: arch,
        locations: baseLocations,
        confidants: rawConfidants,
        random: rng,
    });

    // 9. Misiones y encargos de tablón.
    const quests = [
        {
            id: 'primer_rastro',
            name: `El sendero de ${firstSettlement.name}`,
            boardId: boardStart.id,
            description: `Despeja los alrededores de ${firstSettlement.name} o cruza sin hacer ruido.`,
            objectives: [{ type: 'eliminate_all', description: 'Vence a los enemigos o escapa del sendero.' }],
        },
        {
            id: 'corazon_mazmorra',
            name: `Lo que aguarda en ${dungeonLoc.name}`,
            boardId: boardDungeon.id,
            description: `Enfréntate a lo que domina ${dungeonLoc.name}.`,
            objectives: [{ type: 'eliminate', target: bossEnemy.name, description: `Derrota a ${bossEnemy.name}.` }],
        },
    ];
    const contracts = [
        {
            id: 'encargo_inicial',
            title: `Patrulla en ${firstSettlement.name}`,
            patron: npcs[0]?.name || 'El concejo',
            description: `Asegurar el camino hacia ${usedPlaceNames[Math.min(1, usedPlaceNames.length - 1)]}.`,
            reward: 65,
            boardId: boardStart.id,
        },
    ];

    // 10. Rumores cruzados y sucesos por región/franja.
    const rumors = [
        {
            id: 'rumor_1',
            by: npcs[0]?.name || '',
            text: `En ${dungeonLoc.name} se oye algo distinto cuando cae la noche.`,
            leadsTo: dungeonLoc.name,
        },
        ...(npcs[1] ? [{
            id: 'rumor_2',
            by: npcs[1].name,
            text: `${factions[0].name} paga bien por noticias de ${usedPlaceNames[Math.min(2, usedPlaceNames.length - 1)]}.`,
        }] : []),
    ];
    const sucesos = [
        {
            id: 'suceso_region_dia',
            name: `Caravana en ${regions[0].name}`,
            text: `Un carro detenido pide ayuda para ajustar una rueda en ${regions[0].name}.`,
            when: { region: regions[0].name, franja: 'tarde' },
        },
        {
            id: 'suceso_region_noche',
            name: `Luces en ${regions[regions.length - 1].name}`,
            text: `Entre la oscuridad brillan antorchas quietas a lo lejos en ${regions[regions.length - 1].name}.`,
            when: { region: regions[regions.length - 1].name, franja: 'noche' },
        },
    ];

    // 11. Sorteo del mundo (3 lecturas de destino, S6).
    const draws = [
        {
            id: 'reliquia_principal',
            name: `Dónde duerme ${items[0].name}`,
            deck: 'Destino',
            options: baseLocations.slice(1, 4).map((l, idx) => ({
                id: `opt_${idx + 1}`,
                card: ['La Llave', 'La Torre', 'La Brújula'][idx % 3],
                label: `Entre las sombras de ${l.name}.`,
                place: l.name,
                item: items[0].name,
            })),
        },
        {
            id: 'aliado_clave',
            name: 'Quién guarda la verdad',
            deck: 'Destino',
            options: npcs.slice(0, 3).map((n, idx) => ({
                id: `ali_${idx + 1}`,
                card: ['El Escriba', 'La Vela', 'El Camino'][idx % 3],
                label: `${n.name} sabe más de lo que dice en ${n.where}.`,
                npc: n.name,
                place: n.where,
            })),
        },
        {
            id: 'amenaza_final',
            name: 'Dónde golpea primero la sombra',
            deck: 'Destino',
            options: regions.slice(0, 3).map((r, idx) => ({
                id: `ame_${idx + 1}`,
                card: ['La Espada', 'El Cuervo', 'La Corona'][idx % 3],
                label: `En las tierras de ${r.name}.`,
                place: baseLocations.find(l => l.region === r.name)?.name || firstSettlement.name,
            })),
        },
    ];

    // 12. Hilo abierto con 1 ancla sin plazo + 2 hilos paralelos + gancho del héroe (S4 + G2.3).
    const hook = hero ? heroBackgroundHook({ hero, locations: baseLocations, npcs, archetype: arch, random: rng }) : null;
    const plot = {
        milestones: [
            {
                id: 'llegada',
                title: `Llegada a ${firstSettlement.name}`,
                hint: hook ? hook.hook : `Habla con quien quieras en ${firstSettlement.name} o abre el mapa y elige rumbo.`,
                scene: `${npcs[0]?.name || 'La gente del lugar'} os da la bienvenida a ${firstSettlement.name}. Aquí el camino se abre en todas direcciones.`,
                opens: { kind: 'start' },
                asks: { kind: 'none' },
                anchor: true,
                backdrop: 'posada',
                beats: [
                    {
                        who: npcs[0]?.name || confidants[0]?.name,
                        mood: 'neutral',
                        text: `Bienvenidos a ${firstSettlement.name}. ${hook ? hook.hook : 'Los caminos están abiertos: haced lo que mejor os parezca.'}`,
                    },
                ],
            },
            {
                id: 'hilo_sendero',
                title: `Explorar ${firstSettlement.name}`,
                hint: `Echa un vistazo a las afueras de ${firstSettlement.name}.`,
                scene: `Alguien tiene que mirar qué ocurre en los alrededores.`,
                opens: { kind: 'after', milestone: 'llegada' },
                asks: { kind: 'none' },
                thread: 'exploracion',
                quest: 'primer_rastro',
            },
            {
                id: 'hilo_profundo',
                title: `El misterio de ${dungeonLoc.name}`,
                hint: `Cuando os sintáis listos, investigad ${dungeonLoc.name}.`,
                scene: `La sombra más antigua duerme en ${dungeonLoc.name}.`,
                opens: { kind: 'after', milestone: 'llegada' },
                asks: { kind: 'none' },
                thread: 'principal',
                quest: 'corazon_mazmorra',
                ending: 'horizonte_abierto',
            },
        ],
        endings: {
            horizonte_abierto: {
                title: `Leyendas de ${cleanName}`,
                scene: `La amenaza de ${dungeonLoc.name} ha caído, pero los caminos de ${cleanName} siguen abiertos para nuevas aventuras.`,
                epilogues: [
                    { who: factions[0].name, text: `${factions[0].name} recuerda vuestro nombre en cada plaza.` },
                    ...(npcs[0] ? [{ who: npcs[0].name, text: `${npcs[0].name} cuenta vuestras hazañas junto al fuego.` }] : []),
                    ...(confidants[0] ? [{ who: confidants[0].name, text: `${confidants[0].name} sonríe mirando el horizonte de ${cleanName}.` }] : []),
                ],
            },
        },
    };

    const hunter = {
        ...hunterTemplate,
        regions: regions.map(r => r.name),
    };

    const pack = {
        version: CAMPAIGN_PACK_VERSION,
        world: {
            name: cleanName,
            genre: theme.genre,
            synopsis: theme.synopsis,
            mode: 'abierto',
            seed: cleanSeed,
            levels: [minLv, maxLv],
            factions,
            regions,
            draws,
            hunter,
        },
        locations: baseLocations,
        boards,
        bestiary,
        items,
        npcs,
        confidants,
        dialogues,
        quests,
        contracts,
        rumors,
        sucesos,
        plot,
    };

    return {
        pack,
        summary: {
            name: cleanName,
            archetype: arch,
            size: sizeSpec.id,
            seed: cleanSeed,
            regions: regions.length,
            locations: baseLocations.length,
            npcs: npcs.length,
            confidants: confidants.length,
            hunter: hunter.name,
            draws: draws.length,
        },
    };
}
