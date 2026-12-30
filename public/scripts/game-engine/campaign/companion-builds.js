/**
 * Builds configurables y arquetipos tácticos de compañeros (Oleada 3, M7.1).
 * Puro: configura subclase, dote, estilo y rol de IA sin mutar la ficha original.
 */

/** @type {Record<string, {id: string, label: string, describe: string, stance: string}>} */
export const COMPANION_AI_ARCHETYPES = {
    vanguardia: { id: 'vanguardia', label: 'Vanguardia', describe: 'Protege la primera línea y prioriza enemigos que amenazan aliados.', stance: 'carga' },
    tirador: { id: 'tirador', label: 'Tirador', describe: 'Busca altura y distancia, rematando blancos debilitados.', stance: 'atras' },
    apoyo: { id: 'apoyo', label: 'Apoyo', describe: 'Mantiene al grupo vivo con curaciones, bendiciones y salvaciones.', stance: 'cerca' },
    controlador: { id: 'controlador', label: 'Controlador', describe: 'Aplica superficies, derribos y control de masas sobre grupos.', stance: 'atras' },
};

/**
 * Configura la build de un compañero.
 * @param {any} member
 * @param {{subclassId?: string, featId?: string, aiArchetype?: string, fightingStyle?: string}} opts
 * @returns {{ok: boolean, patch: Record<string, any>, line: string}}
 */
export function configureCompanionBuild(member, { subclassId = '', featId = '', aiArchetype = '', fightingStyle = '' } = {}) {
    /** @type {Record<string, any>} */
    const patch = {};
    if (subclassId) patch.subclass = String(subclassId);
    if (fightingStyle) patch.fightingStyle = String(fightingStyle);
    if (featId) {
        const had = Array.isArray(member?.featIds) ? member.featIds.map(String) : [];
        patch.featIds = [...new Set([...had, String(featId)])];
    }
    if (aiArchetype && COMPANION_AI_ARCHETYPES[aiArchetype]) {
        patch.aiArchetype = aiArchetype;
        patch.stance = COMPANION_AI_ARCHETYPES[aiArchetype].stance;
    }
    return {
        ok: Object.keys(patch).length > 0,
        patch,
        line: `${String(member?.name ?? 'El compañero')} ajusta su estilo (${aiArchetype || member?.aiArchetype || 'equilibrado'}).`,
    };
}

/**
 * Recomienda un arquetipo y subclase coherentes con la clase del compañero.
 * @param {any} member
 * @param {any[]} [subclassCatalog]
 * @param {any[]} [featCatalog]
 */
export function recommendCompanionBuild(member, subclassCatalog = [], featCatalog = []) {
    const cls = String(member?.class ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    let aiArchetype = 'vanguardia';
    if (/explor|picar/.test(cls)) aiArchetype = 'tirador';
    else if (/clerig|bard|palad/.test(cls)) aiArchetype = 'apoyo';
    else if (/mag|hechicer|bruj|druid|erudit/.test(cls)) aiArchetype = 'controlador';
    const subs = (Array.isArray(subclassCatalog) ? subclassCatalog : []).filter(s => cls.startsWith(String(s?.classId ?? '').slice(0, 4)));
    const preferredSub = subs[0]?.id ?? '';
    const featPool = Array.isArray(featCatalog) ? featCatalog : [];
    const preferredFeat = aiArchetype === 'controlador' ? (featPool.find(f => f.id === 'dote-lanzador-guerra')?.id ?? '')
        : aiArchetype === 'tirador' ? (featPool.find(f => f.id === 'dote-tirador-elite')?.id ?? '')
            : aiArchetype === 'apoyo' ? (featPool.find(f => f.id === 'dote-sanador-campo')?.id ?? '')
                : (featPool.find(f => f.id === 'dote-centinela')?.id ?? '');
    return { aiArchetype, subclassId: preferredSub, featId: preferredFeat };
}

/** @param {any} member @returns {string} */
export function describeCompanionBuild(member) {
    const arch = COMPANION_AI_ARCHETYPES[String(member?.aiArchetype ?? '')];
    return arch ? `Rol táctico: ${arch.label} — ${arch.describe}` : '';
}
