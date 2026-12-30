/**
 * Árbol de Habilidades por clase (`skill-tree.js`).
 *
 * Cada héroe obtiene 1 punto de árbol por nivel (empezando con 1 punto en nivel 1).
 * 6 arquetipos temáticos cubren las 14 clases de D&D 2024, cada uno con
 * **3 ramas × 3 tiers (9 nodos)** conectados por prerrequisitos (`requires`).
 *
 * Se guarda directamente en la ficha del personaje (`member.skillTree` y
 * `member.skillTreeBonuses`), sin añadir claves extra a `chat_metadata`.
 *
 * Puro: sin DOM ni guardado directo.
 */

/**
 * @typedef {Object} SkillTreeEffects
 * @property {number} [maxHp]
 * @property {number} [armorClass]
 * @property {number} [speed]
 * @property {number} [attack]
 * @property {number} [damage]
 * @property {number} [initiative]
 * @property {number} [spellDc]
 * @property {number} [critMin]
 */

/**
 * @typedef {Object} SkillTreeNode
 * @property {string} id
 * @property {string} name
 * @property {number} tier 1, 2 o 3.
 * @property {string} icon Clase Font Awesome Free (`fa-...`).
 * @property {string} desc
 * @property {string[]} requires
 * @property {SkillTreeEffects} effects
 */

/**
 * @typedef {Object} SkillTreeBranch
 * @property {string} id
 * @property {string} name
 * @property {string} desc
 * @property {SkillTreeNode[]} nodes
 */

/**
 * @typedef {Object} SkillTreeDef
 * @property {string} archetype
 * @property {string} label
 * @property {SkillTreeBranch[]} branches
 */

/** @type {Record<string, SkillTreeDef>} */
export const SKILL_TREES = Object.freeze({
    marcial: {
        archetype: 'marcial',
        label: 'Senda Marcial',
        branches: [
            {
                id: 'vanguardia',
                name: 'Vanguardia',
                desc: 'Resistencia y defensa en primera línea.',
                nodes: [
                    { id: 'mar-van-1', name: 'Piel de Acero', tier: 1, icon: 'fa-shield-halved', desc: '+4 PG máximos.', requires: [], effects: { maxHp: 4 } },
                    { id: 'mar-van-2', name: 'Muralla Viviente', tier: 2, icon: 'fa-shield-halved', desc: '+1 CA permanente.', requires: ['mar-van-1'], effects: { armorClass: 1 } },
                    { id: 'mar-van-3', name: 'Baluarte Indomable', tier: 3, icon: 'fa-crown', desc: '+10 PG máximos y +1 CA.', requires: ['mar-van-2'], effects: { maxHp: 10, armorClass: 1 } },
                ],
            },
            {
                id: 'filo_letal',
                name: 'Filo Letal',
                desc: 'Precisión e impacto devastador.',
                nodes: [
                    { id: 'mar-fil-1', name: 'Golpe Firme', tier: 1, icon: 'fa-khanda', desc: '+1 al ataque con armas.', requires: [], effects: { attack: 1 } },
                    { id: 'mar-fil-2', name: 'Tajo Brutal', tier: 2, icon: 'fa-fire', desc: '+2 al daño con armas.', requires: ['mar-fil-1'], effects: { damage: 2 } },
                    { id: 'mar-fil-3', name: 'Maestría Crítica', tier: 3, icon: 'fa-star', desc: 'Crítico con 19–20 y +1 al ataque.', requires: ['mar-fil-2'], effects: { critMin: 19, attack: 1 } },
                ],
            },
            {
                id: 'impetu',
                name: 'Ímpetu',
                desc: 'Velocidad y reflejos de duelo.',
                nodes: [
                    { id: 'mar-imp-1', name: 'Paso Ágil', tier: 1, icon: 'fa-shoe-prints', desc: '+5 pies de velocidad.', requires: [], effects: { speed: 5 } },
                    { id: 'mar-imp-2', name: 'Instinto de Guerra', tier: 2, icon: 'fa-bolt', desc: '+2 a iniciativa.', requires: ['mar-imp-1'], effects: { initiative: 2 } },
                    { id: 'mar-imp-3', name: 'Asalto Relámpago', tier: 3, icon: 'fa-bolt', desc: '+5 pies, +1 iniciativa y +2 daño.', requires: ['mar-imp-2'], effects: { speed: 5, initiative: 1, damage: 2 } },
                ],
            },
        ],
    },
    arcano: {
        archetype: 'arcano',
        label: 'Senda Arcana',
        branches: [
            {
                id: 'evocacion',
                name: 'Evocación',
                desc: 'Poder ofensivo de los conjuros.',
                nodes: [
                    { id: 'arc-evo-1', name: 'Chispa Concentrada', tier: 1, icon: 'fa-fire', desc: '+1 al daño mágico.', requires: [], effects: { damage: 1 } },
                    { id: 'arc-evo-2', name: 'Pulso Elemental', tier: 2, icon: 'fa-bolt', desc: '+1 a la CD de conjuros.', requires: ['arc-evo-1'], effects: { spellDc: 1 } },
                    { id: 'arc-evo-3', name: 'Tormenta Arcana', tier: 3, icon: 'fa-wand-sparkles', desc: '+3 al daño mágico y crítico 19–20.', requires: ['arc-evo-2'], effects: { damage: 3, critMin: 19 } },
                ],
            },
            {
                id: 'abjuracion',
                name: 'Abjuración',
                desc: 'Barreras y protección rúnica.',
                nodes: [
                    { id: 'arc-abj-1', name: 'Velo Protector', tier: 1, icon: 'fa-shield-halved', desc: '+1 CA permanente.', requires: [], effects: { armorClass: 1 } },
                    { id: 'arc-abj-2', name: 'Reserva Vital', tier: 2, icon: 'fa-heart', desc: '+6 PG máximos.', requires: ['arc-abj-1'], effects: { maxHp: 6 } },
                    { id: 'arc-abj-3', name: 'Égida Rúnica', tier: 3, icon: 'fa-crown', desc: '+1 CA y +8 PG máximos.', requires: ['arc-abj-2'], effects: { armorClass: 1, maxHp: 8 } },
                ],
            },
            {
                id: 'mente_clara',
                name: 'Mente Clara',
                desc: 'Agilidad mental y reacción rápida.',
                nodes: [
                    { id: 'arc-men-1', name: 'Reflejos de Éter', tier: 1, icon: 'fa-eye', desc: '+2 a iniciativa.', requires: [], effects: { initiative: 2 } },
                    { id: 'arc-men-2', name: 'Enfoque Certero', tier: 2, icon: 'fa-bullseye', desc: '+1 a ataques de conjuro.', requires: ['arc-men-1'], effects: { attack: 1 } },
                    { id: 'arc-men-3', name: 'Archimago Vigía', tier: 3, icon: 'fa-star', desc: '+1 CD de conjuros y +1 ataque.', requires: ['arc-men-2'], effects: { spellDc: 1, attack: 1 } },
                ],
            },
        ],
    },
    sombra: {
        archetype: 'sombra',
        label: 'Senda de la Sombra',
        branches: [
            {
                id: 'asesino',
                name: 'Asesino',
                desc: 'Golpes letales desde las sombras.',
                nodes: [
                    { id: 'som-ase-1', name: 'Hoja Precisa', tier: 1, icon: 'fa-khanda', desc: '+1 al ataque.', requires: [], effects: { attack: 1 } },
                    { id: 'som-ase-2', name: 'Puñal Venenoso', tier: 2, icon: 'fa-fire', desc: '+2 al daño.', requires: ['som-ase-1'], effects: { damage: 2 } },
                    { id: 'som-ase-3', name: 'Ejecución Silenciosa', tier: 3, icon: 'fa-star', desc: 'Crítico con 19–20 y +2 al daño.', requires: ['som-ase-2'], effects: { critMin: 19, damage: 2 } },
                ],
            },
            {
                id: 'acrobacia',
                name: 'Acrobacia',
                desc: 'Evasión y desplazamiento veloz.',
                nodes: [
                    { id: 'som-acr-1', name: 'Pies Ligeros', tier: 1, icon: 'fa-shoe-prints', desc: '+5 pies de velocidad.', requires: [], effects: { speed: 5 } },
                    { id: 'som-acr-2', name: 'Esquiva Felina', tier: 2, icon: 'fa-shield-halved', desc: '+1 CA permanente.', requires: ['som-acr-1'], effects: { armorClass: 1 } },
                    { id: 'som-acr-3', name: 'Sombra Inalcanzable', tier: 3, icon: 'fa-bolt', desc: '+5 pies, +1 CA y +4 PG.', requires: ['som-acr-2'], effects: { speed: 5, armorClass: 1, maxHp: 4 } },
                ],
            },
            {
                id: 'truchiman',
                name: 'Truchimán',
                desc: 'Astucia táctica y golpes de oportunidad.',
                nodes: [
                    { id: 'som-tru-1', name: 'Ojo Clínico', tier: 1, icon: 'fa-eye', desc: '+2 a iniciativa.', requires: [], effects: { initiative: 2 } },
                    { id: 'som-tru-2', name: 'Nervio Templado', tier: 2, icon: 'fa-heart', desc: '+5 PG máximos.', requires: ['som-tru-1'], effects: { maxHp: 5 } },
                    { id: 'som-tru-3', name: 'Maestro del Engaño', tier: 3, icon: 'fa-crown', desc: '+1 ataque, +1 CD y +1 iniciativa.', requires: ['som-tru-2'], effects: { attack: 1, spellDc: 1, initiative: 1 } },
                ],
            },
        ],
    },
    divino: {
        archetype: 'divino',
        label: 'Senda Divina',
        branches: [
            {
                id: 'luz_sanadora',
                name: 'Luz Sanadora',
                desc: 'Vitalidad y bendiciones sagradas.',
                nodes: [
                    { id: 'div-luz-1', name: 'Gracia Vital', tier: 1, icon: 'fa-heart', desc: '+5 PG máximos.', requires: [], effects: { maxHp: 5 } },
                    { id: 'div-luz-2', name: 'Voz Consagrada', tier: 2, icon: 'fa-sun', desc: '+1 a la CD de conjuros.', requires: ['div-luz-1'], effects: { spellDc: 1 } },
                    { id: 'div-luz-3', name: 'Avatar Radiante', tier: 3, icon: 'fa-crown', desc: '+10 PG máximos y +1 CD.', requires: ['div-luz-2'], effects: { maxHp: 10, spellDc: 1 } },
                ],
            },
            {
                id: 'castigo',
                name: 'Castigo Sagrado',
                desc: 'Justicia implacable contra la oscuridad.',
                nodes: [
                    { id: 'div-cas-1', name: 'Fervor Marcial', tier: 1, icon: 'fa-khanda', desc: '+1 al ataque.', requires: [], effects: { attack: 1 } },
                    { id: 'div-cas-2', name: 'Fuego Celestial', tier: 2, icon: 'fa-fire', desc: '+2 al daño.', requires: ['div-cas-1'], effects: { damage: 2 } },
                    { id: 'div-cas-3', name: 'Sentencia Solar', tier: 3, icon: 'fa-star', desc: 'Crítico 19–20 y +1 al ataque.', requires: ['div-cas-2'], effects: { critMin: 19, attack: 1 } },
                ],
            },
            {
                id: 'baluarte',
                name: 'Baluarte',
                desc: 'Fe inquebrantable como armadura.',
                nodes: [
                    { id: 'div-bal-1', name: 'Escudo de Fe', tier: 1, icon: 'fa-shield-halved', desc: '+1 CA permanente.', requires: [], effects: { armorClass: 1 } },
                    { id: 'div-bal-2', name: 'Paso Firme', tier: 2, icon: 'fa-bolt', desc: '+1 iniciativa y +4 PG.', requires: ['div-bal-1'], effects: { initiative: 1, maxHp: 4 } },
                    { id: 'div-bal-3', name: 'Bastión Sagrado', tier: 3, icon: 'fa-shield-halved', desc: '+1 CA y +6 PG máximos.', requires: ['div-bal-2'], effects: { armorClass: 1, maxHp: 6 } },
                ],
            },
        ],
    },
    naturaleza: {
        archetype: 'naturaleza',
        label: 'Senda Salvaje',
        branches: [
            {
                id: 'cazador',
                name: 'Cazador',
                desc: 'Puntería letal contra presas y alfas.',
                nodes: [
                    { id: 'nat-caz-1', name: 'Mira Serena', tier: 1, icon: 'fa-bullseye', desc: '+1 al ataque.', requires: [], effects: { attack: 1 } },
                    { id: 'nat-caz-2', name: 'Flecha de Caza', tier: 2, icon: 'fa-khanda', desc: '+2 al daño.', requires: ['nat-caz-1'], effects: { damage: 2 } },
                    { id: 'nat-caz-3', name: 'Cazador Supremo', tier: 3, icon: 'fa-star', desc: 'Crítico 19–20 y +1 al ataque.', requires: ['nat-caz-2'], effects: { critMin: 19, attack: 1 } },
                ],
            },
            {
                id: 'fiera',
                name: 'Fiera Salvaje',
                desc: 'Vigor primal de las tierras indómitas.',
                nodes: [
                    { id: 'nat-fie-1', name: 'Vigor del Bosque', tier: 1, icon: 'fa-leaf', desc: '+5 PG máximos.', requires: [], effects: { maxHp: 5 } },
                    { id: 'nat-fie-2', name: 'Corteza Natural', tier: 2, icon: 'fa-shield-halved', desc: '+1 CA permanente.', requires: ['nat-fie-1'], effects: { armorClass: 1 } },
                    { id: 'nat-fie-3', name: 'Espíritu Primigenio', tier: 3, icon: 'fa-heart', desc: '+8 PG máximos y +1 CD de conjuros.', requires: ['nat-fie-2'], effects: { maxHp: 8, spellDc: 1 } },
                ],
            },
            {
                id: 'sendas',
                name: 'Sendas Libres',
                desc: 'Velocidad y alerta constante en el terreno.',
                nodes: [
                    { id: 'nat-sen-1', name: 'Zancada Libre', tier: 1, icon: 'fa-shoe-prints', desc: '+5 pies de velocidad.', requires: [], effects: { speed: 5 } },
                    { id: 'nat-sen-2', name: 'Rastreador Nato', tier: 2, icon: 'fa-eye', desc: '+2 a iniciativa.', requires: ['nat-sen-1'], effects: { initiative: 2 } },
                    { id: 'nat-sen-3', name: 'Señor del Camino', tier: 3, icon: 'fa-crown', desc: '+5 pies, +1 iniciativa y +2 daño.', requires: ['nat-sen-2'], effects: { speed: 5, initiative: 1, damage: 2 } },
                ],
            },
        ],
    },
    bardo: {
        archetype: 'bardo',
        label: 'Senda del Bardo',
        branches: [
            {
                id: 'inspiracion',
                name: 'Inspiración',
                desc: 'Presencia y magia de la voz.',
                nodes: [
                    { id: 'bar-ins-1', name: 'Nota Brillante', tier: 1, icon: 'fa-music', desc: '+1 a la CD de conjuros.', requires: [], effects: { spellDc: 1 } },
                    { id: 'bar-ins-2', name: 'Compás Rápido', tier: 2, icon: 'fa-bolt', desc: '+2 a iniciativa.', requires: ['bar-ins-1'], effects: { initiative: 2 } },
                    { id: 'bar-ins-3', name: 'Himno Triunfal', tier: 3, icon: 'fa-crown', desc: '+1 CD y +6 PG máximos.', requires: ['bar-ins-2'], effects: { spellDc: 1, maxHp: 6 } },
                ],
            },
            {
                id: 'esgrima',
                name: 'Esgrima Galante',
                desc: 'Elegancia letal en combate.',
                nodes: [
                    { id: 'bar-esg-1', name: 'Estocada Fina', tier: 1, icon: 'fa-khanda', desc: '+1 al ataque.', requires: [], effects: { attack: 1 } },
                    { id: 'bar-esg-2', name: 'Floreo Veloz', tier: 2, icon: 'fa-shield-halved', desc: '+1 CA permanente.', requires: ['bar-esg-1'], effects: { armorClass: 1 } },
                    { id: 'bar-esg-3', name: 'Duelo de Leyenda', tier: 3, icon: 'fa-star', desc: 'Crítico 19–20 y +2 daño.', requires: ['bar-esg-2'], effects: { critMin: 19, damage: 2 } },
                ],
            },
            {
                id: 'encantamiento',
                name: 'Encantamiento',
                desc: 'Agilidad y resistencia escénica.',
                nodes: [
                    { id: 'bar-enc-1', name: 'Gracia Escénica', tier: 1, icon: 'fa-shoe-prints', desc: '+5 pies de velocidad.', requires: [], effects: { speed: 5 } },
                    { id: 'bar-enc-2', name: 'Corazón Audaz', tier: 2, icon: 'fa-heart', desc: '+5 PG máximos.', requires: ['bar-enc-1'], effects: { maxHp: 5 } },
                    { id: 'bar-enc-3', name: 'Musa Inmortal', tier: 3, icon: 'fa-wand-sparkles', desc: '+1 CA, +1 ataque y +4 PG.', requires: ['bar-enc-2'], effects: { armorClass: 1, attack: 1, maxHp: 4 } },
                ],
            },
        ],
    },
});

/** @param {string} [className] */
export function archetypeForClass(className = '') {
    const raw = String(className || '').trim().toLowerCase();
    if (/p[ií]car|rogue|ladr[oó]n|asesin/.test(raw)) return 'sombra';
    if (/mago|wizard|hechicer|sorcerer|brujo|warlock|art[ií]fic/.test(raw)) return 'arcano';
    if (/cl[eé]rig|cleric|palad[ií]n|sacerd/.test(raw)) return 'divino';
    if (/explorad|ranger|druid|cazador/.test(raw)) return 'naturaleza';
    if (/bard/.test(raw)) return 'bardo';
    return 'marcial';
}

/**
 * Devuelve el árbol de habilidades correspondiente a la clase de un personaje.
 * @param {any} member
 * @returns {SkillTreeDef}
 */
export function skillTreeForMember(member) {
    const arch = archetypeForClass(String(member?.class || member?.className || ''));
    return SKILL_TREES[arch] ?? SKILL_TREES.marcial;
}

/**
 * Lista normalizada de IDs de nodos desbloqueados del personaje.
 * @param {any} member
 * @returns {string[]}
 */
export function unlockedNodesOf(member) {
    const list = Array.isArray(member?.skillTree) ? member.skillTree : [];
    return [...new Set(list.map((/** @type {any} */ id) => String(id ?? '').trim()).filter(Boolean))];
}

/**
 * Busca un nodo en el árbol del personaje por su ID.
 * @param {any} member
 * @param {string} nodeId
 * @returns {SkillTreeNode|null}
 */
export function findSkillNode(member, nodeId) {
    const tree = skillTreeForMember(member);
    for (const branch of tree.branches) {
        const hit = branch.nodes.find(n => n.id === nodeId);
        if (hit) return hit;
    }
    return null;
}

/**
 * Puntos de árbol de habilidades: 1 por nivel (mínimo 1 en nivel 1).
 * @param {any} member
 * @param {number|null} [levelOverride]
 */
export function skillTreePoints(member, levelOverride = null) {
    const total = Math.max(1, Math.floor(Number(levelOverride ?? member?.level) || 1));
    const unlocked = unlockedNodesOf(member);
    const spent = unlocked.length;
    return {
        total,
        spent,
        available: Math.max(0, total - spent),
    };
}

/**
 * Comprueba si un nodo puede desbloquearse ahora.
 * @param {any} member
 * @param {string} nodeId
 * @param {number|null} [levelOverride]
 */
export function canUnlockNode(member, nodeId, levelOverride = null) {
    const node = findSkillNode(member, nodeId);
    if (!node) return { ok: false, reason: 'Nodo no encontrado.', node: null };
    const unlocked = new Set(unlockedNodesOf(member));
    if (unlocked.has(node.id)) return { ok: false, reason: 'Ya desbloqueado.', node };
    const missing = (node.requires || []).filter(req => !unlocked.has(req));
    if (missing.length > 0) {
        const reqNode = findSkillNode(member, missing[0]);
        return { ok: false, reason: `Requiere: ${reqNode?.name ?? missing[0]}.`, node };
    }
    const pts = skillTreePoints(member, levelOverride);
    if (pts.available <= 0) {
        return { ok: false, reason: 'Sube de nivel para ganar puntos.', node };
    }
    return { ok: true, reason: '', node };
}

/**
 * Devuelve todos los nodos disponibles para desbloquear en este momento.
 * @param {any} member
 * @param {number|null} [levelOverride]
 * @returns {Array<SkillTreeNode & {branchName: string}>}
 */
export function availableNodesForMember(member, levelOverride = null) {
    const tree = skillTreeForMember(member);
    /** @type {Array<SkillTreeNode & {branchName: string}>} */
    const out = [];
    for (const branch of tree.branches) {
        for (const node of branch.nodes) {
            if (canUnlockNode(member, node.id, levelOverride).ok) {
                out.push({ ...node, branchName: branch.name });
            }
        }
    }
    return out;
}

/**
 * Recalcula los bonos agregados derivados del árbol de habilidades.
 * @param {any} member
 * @param {string[]} unlockedIds
 */
function aggregateTreeBonuses(member, unlockedIds) {
    const bonuses = { attack: 0, damage: 0, initiative: 0, spellDc: 0, critMin: 20 };
    for (const id of unlockedIds) {
        const node = findSkillNode(member, id);
        if (!node?.effects) continue;
        bonuses.attack += Number(node.effects.attack) || 0;
        bonuses.damage += Number(node.effects.damage) || 0;
        bonuses.initiative += Number(node.effects.initiative) || 0;
        bonuses.spellDc += Number(node.effects.spellDc) || 0;
        if (node.effects.critMin && node.effects.critMin < bonuses.critMin) {
            bonuses.critMin = node.effects.critMin;
        }
    }
    return bonuses;
}

/**
 * Desbloquea un nodo del árbol y devuelve el parche para la ficha del héroe.
 * @param {any} member
 * @param {string} nodeId
 * @param {number|null} [levelOverride]
 */
export function unlockSkillTreeNode(member, nodeId, levelOverride = null) {
    const check = canUnlockNode(member, nodeId, levelOverride);
    if (!check.ok || !check.node) {
        return { ok: false, reason: check.reason, node: check.node, patch: null, line: '' };
    }
    const node = check.node;
    const nextIds = [...unlockedNodesOf(member), node.id];
    /** @type {Record<string, any>} */
    const patch = {
        skillTree: nextIds,
        skillTreeBonuses: aggregateTreeBonuses(member, nextIds),
    };
    const eff = node.effects || {};
    if (eff.maxHp) {
        const maxHp = (Number(member?.maxHp) || 0) + eff.maxHp;
        patch.maxHp = maxHp;
        patch.hp = Math.min(maxHp, (Number(member?.hp) || 0) + eff.maxHp);
    }
    if (eff.armorClass) {
        patch.armorClass = (Number(member?.armorClass) || 10) + eff.armorClass;
    }
    if (eff.speed) {
        patch.speed = (Number(member?.speed) || 30) + eff.speed;
    }
    return {
        ok: true,
        reason: '',
        node,
        patch,
        line: `${member?.name || 'Héroe'} desbloquea «${node.name}» (${node.desc})`,
    };
}

/**
 * Resumen legible de nodos desbloqueados para la pestaña «Resumen» de la hoja de personaje.
 * @param {any} member
 * @returns {string[]}
 */
export function describeSkillTree(member) {
    const ids = unlockedNodesOf(member);
    if (ids.length === 0) return [];
    const names = ids.map(id => findSkillNode(member, id)?.name).filter(Boolean);
    const lines = [`Árbol (${ids.length}): ${names.join(', ')}`];
    const b = member?.skillTreeBonuses;
    if (b && typeof b === 'object') {
        const parts = [];
        if (b.attack) parts.push(`+${b.attack} atq`);
        if (b.damage) parts.push(`+${b.damage} daño`);
        if (b.initiative) parts.push(`+${b.initiative} inic`);
        if (b.spellDc) parts.push(`+${b.spellDc} CD`);
        if (b.critMin && b.critMin < 20) parts.push(`crít ${b.critMin}–20`);
        if (parts.length > 0) lines.push(`Bonos de árbol: ${parts.join(' · ')}`);
    }
    return lines;
}
