/**
 * Banter dinámico entre compañeros y reacciones morales en tiempo real (Oleada 3, M7.2 & M7.3).
 * Puro: selecciona charlas cortas sin repetir y evalúa la reacción de cada miembro a tus actos.
 */

/** @type {Array<{id: string, when: string, lines: [string, string]}>} */
export const BANTER_BANK = [
    { id: 'bn-01', when: 'camino', lines: ['¿Cuántas leguas quedan hasta la próxima posada?', 'Tantas como para que te dé tiempo a afinar esa espada.'] },
    { id: 'bn-02', when: 'camino', lines: ['Me juré no volver a dormir en barro.', 'Y aquí estamos, convirtiendo esa promesa en costumbre.'] },
    { id: 'bn-03', when: 'camino', lines: ['¿Oyes eso detrás de las zarzas?', 'Si fuera un bandido ya habría salido. Es un ciervo… espero.'] },
    { id: 'bn-04', when: 'noche', lines: ['Mantén vivo el fuego esta noche.', 'Mientras no ronques, no se acercarán ni los lobos.'] },
    { id: 'bn-05', when: 'noche', lines: ['Las estrellas aquí brillan distinto que en casa.', 'Más frías, quizá. Pero nos guían igual.'] },
    { id: 'bn-06', when: 'noche', lines: ['¿Nunca sueñas con volver atrás?', 'A menudo. Luego recuerdo a quién dejaría solo aquí.'] },
    { id: 'bn-07', when: 'lluvia', lines: ['Se me ha colado agua hasta en los huesos.', 'Piensa que al menos limpia la sangre de las botas.'] },
    { id: 'bn-08', when: 'lluvia', lines: ['A este ritmo voy a aprender a nadar con cota de malla.', 'Avísame antes, que no quiero ir a sacarte del charco.'] },
    { id: 'bn-09', when: 'nieve', lines: ['No siento los dedos del pie izquierdo.', 'Si no los mueves en la hoguera, te los corto con cariño.'] },
    { id: 'bn-10', when: 'nieve', lines: ['Qué silencio tan limpio trae la nieve.', 'Es bueno hasta que te das cuenta de que borra las huellas.'] },
    { id: 'bn-11', when: 'bosque', lines: ['Este bosque es más viejo que cualquier reino.', 'Y menos amigo de las antorchas. Caminad juntos.'] },
    { id: 'bn-12', when: 'bosque', lines: ['Cada rama parece mirarnos.', 'Deja de mirar las copas y vigila el sendero.'] },
    { id: 'bn-13', when: 'herida', lines: ['Estás pálido. Deberías sentarte.', 'Me he curado cosas peores con un trago fuerte y cabezonería.'] },
    { id: 'bn-14', when: 'herida', lines: ['Esa herida no me gusta nada.', 'Cuando acabe el día te dejo coserla sin protestar.'] },
    { id: 'bn-15', when: 'crimen', lines: ['La guardia no va a olvidar esto pronto.', 'Mientras no recuerden nuestras caras, seguimos respirando.'] },
    { id: 'bn-16', when: 'crimen', lines: ['Podíamos haberlo resuelto hablando.', 'A veces hablar solo le da tiempo al otro para sacar la daga.'] },
    { id: 'bn-17', when: 'romance', lines: ['Hace rato que sonríes mirando al frente.', 'Cállate. Solo me alegra quién camina a mi lado.'] },
    { id: 'bn-18', when: 'romance', lines: ['Cuando todo esto acabe, te debo una cena de verdad.', 'Te tomo la palabra. Y nada de raciones secas.'] },
    { id: 'bn-19', when: 'mazmorra', lines: ['Huele a moho, hierro y decisiones malas.', 'Entonces estamos exactamente en el sitio correcto.'] },
    { id: 'bn-20', when: 'mazmorra', lines: ['Si salimos de aquí enteros, pido vacaciones.', 'Una semana en el gremio y te aburres.'] },
    { id: 'bn-21', when: 'pantano', lines: ['Acabo de perder una bota en el fango.', 'Tira fuerte antes de que el pantano se quede también el pie.'] },
    { id: 'bn-22', when: 'pantano', lines: ['Ni una sola luciérnaga en esta ciénaga.', 'Las buenas luces no viven aquí.'] },
    { id: 'bn-23', when: 'pueblo', lines: ['Aquí la gente cierra los postigos demasiado rápido.', 'Eso significa que hay oro en juego… o un secreto caro.'] },
    { id: 'bn-24', when: 'pueblo', lines: ['Me encantaría un baño caliente.', 'Si queda una tina libre en la posada, me la pido primero.'] },
    { id: 'bn-25', when: 'botin', lines: ['No repartimos tan mal después de todo.', 'Asegúrate de contar también las monedas mordidas.'] },
    { id: 'bn-26', when: 'botin', lines: ['¿De verdad necesitamos cargar con otro escudo?', 'Hasta que se rompa el nuestro, sí.'] },
    { id: 'bn-27', when: 'cocina', lines: ['Huele a estofado de camino.', 'Si lo haces tú, promete que no volverás a olvidar la sal.'] },
    { id: 'bn-28', when: 'cocina', lines: ['La comida caliente levanta hasta un alma cansada.', 'Y evita que nos comamos crudos los unos a los otros.'] },
    { id: 'bn-29', when: 'jefe', lines: ['No vamos a ganar esto por pura fuerza.', 'Entonces tendremos que ser más listos… y un poco más tercos.'] },
    { id: 'bn-30', when: 'jefe', lines: ['Si caigo, no te pares a llorar.', 'No pienso dejarte caer. Fin de la discusión.'] },
    { id: 'bn-31', when: 'victoria', lines: ['Todavía no me creo que sigamos de pie.', 'Coge aire y brinda: mañana será peor.'] },
    { id: 'bn-32', when: 'victoria', lines: ['Esa jugada fue casi elegante.', 'Dilo más alto, que se entere el gremio entero.'] },
];

/**
 * Elige un banter entre dos compañeros vivos, evitando repetir los ya vistos.
 * @param {{party: any[], context?: string, seenIds?: string[], random?: () => number}} input
 */
export function pickPartyBanter({ party = [], context = 'camino', seenIds = [], random = Math.random }) {
    const alive = (Array.isArray(party) ? party : []).filter(m => m && !m.dead && !m.summon);
    if (alive.length < 2) return null;
    const seen = new Set(Array.isArray(seenIds) ? seenIds : []);
    const fresh = BANTER_BANK.filter(b => !seen.has(b.id));
    const matching = fresh.filter(b => b.when === context);
    const pool = matching.length > 0 ? matching : (fresh.length > 0 ? fresh : BANTER_BANK);
    const picked = pool[Math.floor(random() * pool.length) % pool.length];
    return {
        id: picked.id,
        when: picked.when,
        speakers: [String(alive[0].name), String(alive[1].name)],
        lines: [
            { who: String(alive[0].name), text: picked.lines[0] },
            { who: String(alive[1].name), text: picked.lines[1] },
        ],
    };
}

/** Actos morales que provocan reacción inmediata en los compañeros. */
export const MORAL_DEEDS = {
    crimen: { good: -1, pragmatic: 0, shady: 1, label: 'Cometer un crimen' },
    soborno: { good: -1, pragmatic: 1, shady: 1, label: 'Sobornar a un oficial' },
    misericordia: { good: 1, pragmatic: 0, shady: -1, label: 'Mostrar misericordia' },
    traicion: { good: -2, pragmatic: -1, shady: 0, label: 'Romper una promesa' },
    rescate: { good: 2, pragmatic: 1, shady: 0, label: 'Rescatar inocentes' },
    saqueo: { good: -1, pragmatic: 0, shady: 1, label: 'Saquear restos' },
};

/**
 * Calcula cómo reacciona cada compañero del grupo a una decisión moral.
 * @param {{party: any[], deed: keyof typeof MORAL_DEEDS}} input
 */
export function moralReactionFor({ party = [], deed }) {
    const spec = MORAL_DEEDS[deed];
    if (!spec) return [];
    const alive = (Array.isArray(party) ? party : []).filter(m => m && !m.dead && !m.summon);
    return alive.slice(1).map(m => {
        const cls = String(m.class ?? '').toLowerCase();
        const kind = /palad|cl[eé]rig|monj/.test(cls) ? 'good'
            : /p[ií]car|bruj/.test(cls) ? 'shady' : 'pragmatic';
        const delta = spec[kind];
        const line = delta > 0 ? `${m.name} aprueba tu gesto (${spec.label.toLowerCase()}).`
            : delta < 0 ? `${m.name} frunce el ceño ante tu decisión (${spec.label.toLowerCase()}).`
                : `${m.name} guarda silencio y acepta el rumbo.`;
        return { memberId: String(m.id), name: String(m.name), delta, line };
    });
}
