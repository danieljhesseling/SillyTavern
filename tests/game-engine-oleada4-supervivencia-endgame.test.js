import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    TAMEABLE_CREATURES, OUTPOST_COST, BIOME_AILMENTS,
    tameCreature, tamedBonuses, buildOutpost, outpostAt, fastTravelOutposts,
    rollBiomeAilment, cureBiomeAilment, degradeGear, repairGear,
} from '../public/scripts/game-engine/campaign/survival-advanced.js';
import {
    ABYSS_MODIFIERS, ELITE_HUNTS, DIFFICULTY_MODES,
    generateAbyssFloor, recordAbyssFloor, startEliteHunt, advanceEliteHunt,
    createNewGamePlusCarryover, exportLegacyChronicle,
} from '../public/scripts/game-engine/campaign/endgame-master.js';
import {
    DEFAULT_AUDIO_MIX, SOUND_CUES, normalizeAudioMix, resolveSoundCue, playSynthCue,
} from '../public/scripts/game-engine/ui/sound-bank.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Oleada 4 · Corrección scrollbar horizontal al hacer hover', () => {
    const dialogosCss = fs.readFileSync(path.join(ROOT, 'public/css/dialogos.css'), 'utf8');
    const quedadasCss = fs.readFileSync(path.join(ROOT, 'public/css/quedadas.css'), 'utf8');

    test('dialogos.css y quedadas.css evitan el desplazamiento horizontal y ocultan overflow-x', () => {
        expect(dialogosCss).toMatch(/\.dw-dialog\s+\.dw-options\s*\{[^}]*overflow-x:\s*hidden;/s);
        expect(dialogosCss).not.toMatch(/translateX\(\s*3px\s*\)/);

        expect(quedadasCss).toMatch(/\.qd-text\s*\{[^}]*overflow-x:\s*hidden;/s);
        expect(quedadasCss).toMatch(/\.qd-picker\s*\{[^}]*overflow-x:\s*hidden;/s);
        expect(quedadasCss).not.toMatch(/translateX\(\s*3px\s*\)/);
    });
});

describe('Oleada 4 · M6 Supervivencia avanzada', () => {
    test('doma criaturas por bioma y suma sus bonos', () => {
        expect(Object.keys(TAMEABLE_CREATURES)).toHaveLength(8);
        const start = { resources: { carne_cruda: 5, piel_cruda: 2, fibra: 6, bayas: 5, agua_pura: 3 }, tamed: [] };
        const res = tameCreature(start, 'lobo_invernal');
        expect(res.ok).toBe(true);
        expect(res.resources.carne_cruda).toBe(2);

        const dup = tameCreature(res.state, 'lobo_invernal');
        expect(dup.ok).toBe(false);

        const res2 = tameCreature(res.state, 'caballo_guerra');
        expect(res2.ok).toBe(true);
        const bonus = tamedBonuses(res2.state);
        expect(bonus.count).toBe(2);
        expect(bonus.carryBonus).toBe(42);
        expect(bonus.travelBonus).toBeCloseTo(0.45, 2);
        expect(bonus.taskBonuses.cazar).toBe(2);
        expect(bonus.taskBonuses.vigilar).toBe(1);
    });

    test('fundación de puestos avanzados y viaje rápido', () => {
        const state = { resources: { ...OUTPOST_COST }, outposts: [] };
        const built = buildOutpost(state, { locationName: 'Paso de la Niebla', regionId: 'norte', day: 7 });
        expect(built.ok).toBe(true);
        expect(outpostAt(built.state, 'paso de la niebla')).toBeTruthy();
        expect(fastTravelOutposts(built.state)).toEqual([
            { locationName: 'Paso de la Niebla', regionId: 'norte', day: 7 },
        ]);
        const dup = buildOutpost(built.state, { locationName: 'Paso de la Niebla' });
        expect(dup.ok).toBe(false);
    });

    test('dolencias de bioma, cura y desgaste opcional hardcore', () => {
        expect(Object.keys(BIOME_AILMENTS)).toHaveLength(4);
        expect(rollBiomeAilment({ biome: 'nieve', tempBand: 'helado', protectedByOutpost: true, random: () => 0.01 })).toBeNull();
        const frost = rollBiomeAilment({ biome: 'nieve', tempBand: 'helado', random: () => 0.1 });
        expect(frost?.id).toBe('congelacion_profunda');

        const cured = cureBiomeAilment({
            resources: { madera: 3, hierbas: 2 },
            ailments: { h1: ['congelacion_profunda'] },
        }, 'h1', 'congelacion_profunda');
        expect(cured.ok).toBe(true);
        expect(cured.state.ailments.h1).toBeUndefined();

        const sword = { name: 'Espada larga', durability: 6, maxDurability: 100 };
        expect(degradeGear(sword, { hardcore: false }).changed).toBe(false);
        const worn = degradeGear(sword, { hardcore: true, amount: 10 });
        expect(worn.broken).toBe(true);
        expect(worn.item.durability).toBe(0);

        const repaired = repairGear(worn.item, { hierro: 2, fibra: 2 });
        expect(repaired.ok).toBe(true);
        expect(repaired.item.durability).toBe(100);
        expect(repaired.item.broken).toBe(false);
    });
});

describe('Oleada 4 · M8 Endgame infinito, Caza élite y New Game+', () => {
    test('Torre del Abismo escala CR, añade jefe cada 5 pisos y guarda récord', () => {
        expect(ABYSS_MODIFIERS).toHaveLength(6);
        const f1 = generateAbyssFloor({ floor: 1, seed: 'test-seed' });
        const f5 = generateAbyssFloor({ floor: 5, seed: 'test-seed' });
        const f20 = generateAbyssFloor({ floor: 20, seed: 'test-seed' });
        expect(f1.isBossFloor).toBe(false);
        expect(f5.isBossFloor).toBe(true);
        expect(f5.modifiers.length).toBe(2);
        expect(f5.cr).toBeGreaterThan(f1.cr);
        expect(f20.lootRarity).toBe('legendario');

        const hall = recordAbyssFloor({}, { floor: 5, partyNames: ['Aria', 'Bram'], day: 21 });
        expect(hall.abyssBestFloor).toBe(5);
        expect(hall.abyssHistory).toHaveLength(1);
    });

    test('Contratos de caza élite recorren las 4 fases estilo Witcher', () => {
        expect(Object.keys(ELITE_HUNTS)).toHaveLength(6);
        const started = startEliteHunt('leshen_antiguo');
        expect(started.ok).toBe(true);
        expect(started.hunt.phase).toBe('rastreo');

        const s2 = advanceEliteHunt(started.hunt);
        expect(s2.hunt.phase).toBe('estudio');
        const s3 = advanceEliteHunt(s2.hunt, { preparedOil: true, preparedTrap: true });
        expect(s3.hunt.phase).toBe('preparacion');
        expect(s3.hunt.attackBonus).toBe(3);
        const s4 = advanceEliteHunt(s3.hunt, { preparedMeal: true });
        expect(s4.hunt.phase).toBe('guarida');
        expect(s4.hunt.damageBonus).toBe(6);
        const s5 = advanceEliteHunt(s4.hunt);
        expect(s5.hunt.phase).toBe('completada');
    });

    test('New Game+ hereda reliquias, títulos y exporta crónica', () => {
        expect(Object.keys(DIFFICULTY_MODES)).toEqual(['estandar', 'veterano', 'honor', 'leyenda']);
        const ng = createNewGamePlusCarryover({
            party: [{ name: 'Aria' }],
            chest: [
                { name: 'Daga común', rarity: 'comun' },
                { name: 'Hoja del Alba', rarity: 'legendario' },
            ],
            hall: { ngPlusCycle: 1, abyssBestFloor: 15 },
            difficulty: 'honor',
        });
        expect(ng.cycle).toBe(2);
        expect(ng.difficulty.ironman).toBe(true);
        expect(ng.carriedItems).toHaveLength(1);
        expect(ng.legacyTitles).toEqual(['Aria (Legado +2)']);

        const md = exportLegacyChronicle({
            abyssBestFloor: 15,
            entries: [{ campaign: 'Barovia', ending: 'Amanecer', day: 42 }],
        });
        expect(md).toContain('Piso 15');
        expect(md).toContain('Barovia');
    });
});

describe('Oleada 4 · M9.2 Banco de audio táctico', () => {
    test('normaliza mezcla, resuelve alias y no falla en Node', () => {
        expect(Object.keys(SOUND_CUES).length).toBeGreaterThanOrEqual(14);
        expect(normalizeAudioMix({ music: 2, sfx: -1 })).toEqual({
            music: 1,
            sfx: 0,
            ambient: DEFAULT_AUDIO_MIX.ambient,
        });
        expect(resolveSoundCue('crit')).toBe(SOUND_CUES.critico);
        expect(resolveSoundCue('fireball')).toBe(SOUND_CUES.fuego);
        expect(resolveSoundCue('inexistente_xyz')).toBeNull();
        expect(playSynthCue('critico')).toBe(false);
    });
});
