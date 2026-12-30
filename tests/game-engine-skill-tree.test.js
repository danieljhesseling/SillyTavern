import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    SKILL_TREES,
    archetypeForClass,
    skillTreeForMember,
    skillTreePoints,
    canUnlockNode,
    availableNodesForMember,
    unlockSkillTreeNode,
    describeSkillTree,
} from '../public/scripts/game-engine/rules/skill-tree.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Árbol de habilidades (subida de nivel y hoja de personaje)', () => {
    test('mapea las 14 clases a los 6 arquetipos y cada árbol tiene 3 ramas × 3 tiers con iconos FA Free', () => {
        expect(Object.keys(SKILL_TREES)).toEqual(['marcial', 'arcano', 'sombra', 'divino', 'naturaleza', 'bardo']);
        expect(archetypeForClass('Guerrero')).toBe('marcial');
        expect(archetypeForClass('Bárbaro')).toBe('marcial');
        expect(archetypeForClass('Monje')).toBe('marcial');
        expect(archetypeForClass('Mago')).toBe('arcano');
        expect(archetypeForClass('Hechicero')).toBe('arcano');
        expect(archetypeForClass('Brujo')).toBe('arcano');
        expect(archetypeForClass('Artífice')).toBe('arcano');
        expect(archetypeForClass('Pícaro')).toBe('sombra');
        expect(archetypeForClass('Clérigo')).toBe('divino');
        expect(archetypeForClass('Paladín')).toBe('divino');
        expect(archetypeForClass('Explorador')).toBe('naturaleza');
        expect(archetypeForClass('Druida')).toBe('naturaleza');
        expect(archetypeForClass('Bardo')).toBe('bardo');

        for (const tree of Object.values(SKILL_TREES)) {
            expect(tree.branches.length).toBe(3);
            for (const branch of tree.branches) {
                expect(branch.nodes.length).toBe(3);
                expect(branch.nodes.map(n => n.tier)).toEqual([1, 2, 3]);
                for (const node of branch.nodes) {
                    expect(node.icon).toMatch(/^fa-/);
                    expect(node.icon).not.toMatch(/^fa-swords?$/);
                }
            }
        }
    });

    test('respeta puntos por nivel, prerrequisitos y aplica parches reales en la ficha', () => {
        const hero = { name: 'Lyra', class: 'Guerrero', level: 1, maxHp: 12, hp: 12, armorClass: 14, speed: 30 };
        expect(skillTreeForMember(hero).archetype).toBe('marcial');
        expect(skillTreePoints(hero)).toEqual({ total: 1, spent: 0, available: 1 });
        expect(availableNodesForMember(hero).length).toBe(3); // solo los tres Tier 1

        // Tier 2 requiere Tier 1
        expect(canUnlockNode(hero, 'mar-van-2').ok).toBe(false);
        expect(canUnlockNode(hero, 'mar-van-2').reason).toMatch(/Piel de Acero/);

        // Desbloquear Tier 1
        const u1 = unlockSkillTreeNode(hero, 'mar-van-1');
        expect(u1.ok).toBe(true);
        expect(u1.patch?.maxHp).toBe(16);
        expect(u1.patch?.hp).toBe(16);
        Object.assign(hero, u1.patch);

        // Sin puntos en nivel 1 no deja desbloquear otro
        expect(skillTreePoints(hero).available).toBe(0);
        expect(canUnlockNode(hero, 'mar-van-1').ok).toBe(false);
        expect(canUnlockNode(hero, 'mar-fil-1').ok).toBe(false);

        // Subir a nivel 3 habilita Tier 2 y Tier 3 secuencialmente
        hero.level = 3;
        expect(skillTreePoints(hero).available).toBe(2);
        const u2 = unlockSkillTreeNode(hero, 'mar-van-2');
        expect(u2.ok).toBe(true);
        expect(u2.patch?.armorClass).toBe(15);
        Object.assign(hero, u2.patch);

        const u3 = unlockSkillTreeNode(hero, 'mar-fil-1');
        expect(u3.ok).toBe(true);
        expect(u3.patch?.skillTreeBonuses?.attack).toBe(1);
        Object.assign(hero, u3.patch);

        const summary = describeSkillTree(hero);
        expect(summary.some(l => l.includes('Piel de Acero'))).toBe(true);
        expect(summary.some(l => l.includes('+1 atq'))).toBe(true);
    });

    test('está cableado en character-panel.js, sheet.js, level-up.js y combat-cues.css', () => {
        const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
        expect(read('public/scripts/game-engine/ui/character-panel.js')).toMatch(/data-tab.*|['"]arbol['"]/);
        expect(read('public/scripts/game-engine/ui/character-panel.js')).toMatch(/onUnlockSkillNode/);
        expect(read('public/scripts/party/sheet.js')).toMatch(/onUnlockSkillNode/);
        expect(read('public/scripts/party/level-up.js')).toMatch(/unlockSkillTreeNode/);
        expect(read('public/scripts/party/level-up.js')).toMatch(/lu-tree-grid/);
        expect(read('public/css/combat-cues.css')).toMatch(/\.ch-tree-grid/);
        expect(read('public/css/combat-cues.css')).toMatch(/\.ch-tree-node\.is-unlocked/);
    });
});
