import {
    TACTICAL_OBJECTIVES, combatSpeedMultiplier, composeEncounterSquad,
    selectEncounterObjective, evaluateObjectiveProgress, buildPostCombatReport,
} from '../public/scripts/game-engine/combat/encounter-director.js';

describe('Oleada C6 — Director de encuentros, objetivos y resumen táctico', () => {
    test('composeEncounterSquad mezcla roles por presupuesto CR', () => {
        const bestiary = [
            { name: 'Guardia bandido', cr: 1, role: 'tanque' },
            { name: 'Arquero bandido', cr: 1, role: 'tirador' },
            { name: 'Acólito oscuro', cr: 1, role: 'lanzador' },
            { name: 'Ratero ágil', cr: 0.5, role: 'escaramuzador' },
        ];
        const squad = composeEncounterSquad({ bestiary, partyLevel: 2, partySize: 3, difficulty: 'normal', seed: 'sq1' });
        expect(squad.members.length).toBeGreaterThanOrEqual(2);
        const roles = new Set(squad.members.map(m => m.role));
        expect(roles.size).toBeGreaterThanOrEqual(2);
        expect(squad.budgetCr).toBeGreaterThan(0);
    });

    test('selectEncounterObjective y evaluateObjectiveProgress cubren objetivos clave', () => {
        expect(Object.keys(TACTICAL_OBJECTIVES)).toHaveLength(6);
        expect(selectEncounterObjective({ isBoss: true }).id).toBe('caza_jefe');

        const ritual = evaluateObjectiveProgress({
            objective: TACTICAL_OBJECTIVES.romper_ritual,
            round: 2,
            enemies: [{ profile: 'object', currentHp: 10 }, { profile: 'aggressive', currentHp: 10 }],
            party: [{ id: 'p1', hp: 20 }],
        });
        expect(ritual.status).toBe('ongoing');
        expect(ritual.detail).toContain('1');

        const ritualWon = evaluateObjectiveProgress({
            objective: TACTICAL_OBJECTIVES.romper_ritual,
            round: 2,
            enemies: [{ profile: 'aggressive', currentHp: 10 }],
            party: [{ id: 'p1', hp: 20 }],
        });
        expect(ritualWon.status).toBe('victory');
    });

    test('combatSpeedMultiplier y buildPostCombatReport producen MVP y combos', () => {
        expect(combatSpeedMultiplier('fast')).toBe(2);
        expect(combatSpeedMultiplier(1)).toBe(1);
        const report = buildPostCombatReport({
            tally: { p1: { dealt: 42, crits: 2, kills: 1 }, p2: { dealt: 18, crits: 0, kills: 0 } },
            party: [{ id: 'p1', name: 'Jalra' }, { id: 'p2', name: 'Nella' }],
            rounds: 3,
            objective: TACTICAL_OBJECTIVES.caza_jefe,
            combosTriggered: 2,
        });
        expect(report.mvpName).toBe('Jalra');
        expect(report.totalDamage).toBe(60);
        expect(report.summaryLine).toContain('MVP: Jalra');
        expect(report.summaryLine).toContain('Combos elementales: 2');
    });
});
