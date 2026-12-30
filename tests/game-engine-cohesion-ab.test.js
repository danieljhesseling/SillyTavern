import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { filterInterestingAsides } from '../public/scripts/game-engine/ui/vn-aside.js';
import { readDialogues, startDialogue, dialogueView } from '../public/scripts/game-engine/campaign/dialogues.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gremio = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/mundos/gremio.pack.json'), 'utf8'));

describe('Cohesión Bloque A · Ruido en novela visual y secuencia del prólogo', () => {
    test('filterInterestingAsides oculta spam táctico residual y conserva hitos cumplidos', () => {
        const lines = [
            { kind: 'info', text: 'test puede moverse 30 pies y tiene a su alcance a Rata de bodega 2.' },
            { kind: 'info', text: 'Rata de bodega está a 15 pies.' },
            { kind: 'info', text: 'Sin enemigos a alcance.' },
            { kind: 'info', text: 'Cumplido: acabar con las ratas.' },
        ];
        const shown = filterInterestingAsides(lines, 3);
        expect(shown).toHaveLength(1);
        expect(shown[0].text).toBe('Cumplido: acabar con las ratas.');
    });

    test('Brunilda no ofrece «Esas ratas no saben con quién se meten» antes de abrirse la-prueba', () => {
        const brunilda = /** @type {any} */ (readDialogues(gremio.dialogues).find(d => d.id === 'brunilda-la-casa'));
        const dwarf = { name: 'Thorin', race: 'Enano', class: 'Guerrero', level: 1, strength: 14, dexterity: 10, constitution: 14, intelligence: 10, wisdom: 10, charisma: 10 };

        const beforeWorld = { open: ['el-gremio'], done: [] };
        const before = dialogueView(startDialogue(brunilda, { hero: dwarf, world: beforeWorld }), dwarf, beforeWorld);
        expect(before?.options.map(o => o.id)).not.toContain('enano');

        const afterWorld = { open: ['el-gremio', 'la-prueba'], done: [] };
        const after = dialogueView(startDialogue(brunilda, { hero: dwarf, world: afterWorld }), dwarf, afterWorld);
        expect(after?.options.map(o => o.id)).toContain('enano');
    });
});

describe('Cohesión Bloque B · Supervivencia integrada en posada, descanso, viaje y UI', () => {
    const read = (/** @type {string} */ rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

    test('posada, descanso y viaje se sincronizan con survival.js y shell oculta Supervivencia en el prólogo', () => {
        expect(read('public/scripts/party/town.js')).toContain('feedPartyFromTavern');
        expect(read('public/scripts/party/time.js')).toContain('recoverPartySleep');
        expect(read('public/scripts/party/survival.js')).toContain('rollBiomeAilment');
        expect(read('public/scripts/party/travel.js')).toContain('tamedTravelBonus');
        expect(read('public/scripts/party/hub.js')).toContain('showSkip');
        expect(read('public/scripts/party/hub.js')).toContain('endgameUnlocked');
        expect(read('public/scripts/party/shell.js')).toContain('showSurvival');
        expect(read('public/scripts/party/shell.js')).toContain('afterFightNow()');
        expect(read('public/scripts/game-engine/ui/shell/game-shell.js')).toContain("id === 'chip:survival-hub'");
    });
});
