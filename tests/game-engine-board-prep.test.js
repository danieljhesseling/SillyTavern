import { describe, test, expect } from '@jest/globals';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    MAX_TALK_BONUS, easeAvoid, easeParley, fallenChoice, outcomeChoice, prepFor, wardHere,
} from '../public/scripts/game-engine/campaign/board-prep.js';
import { avoidFor } from '../public/scripts/game-engine/combat/avoid-fight.js';
import { readParley } from '../public/scripts/game-engine/combat/parley.js';
import { buildImportPlan } from '../public/scripts/game-engine/campaign/campaign-importer.js';
import { readSceneBeats } from '../public/scripts/game-engine/campaign/plot-scenes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const costa = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/mundos/costa.pack.json'), 'utf8'));
const vela = costa.boards.find((/** @type {any} */ b) => b.name === 'La Vela');

describe('Lo hablado pesa en la pelea (D-J66)', () => {
    test('sin haber elegido nada, el tablero es el de siempre', () => {
        const prep = prepFor(vela, []);
        expect(prep).toEqual({ talk: 0, talkWhy: '', ready: false, readyWhy: '' });
        const options = avoidFor(vela, []);
        expect(easeAvoid(options, prep)).toBe(options);
        expect(wardHere(vela, [])).toBeNull();
    });

    test('cada preparación de La Vela cambia algo distinto', () => {
        expect(prepFor(vela, ['vela-hablar']).talk).toBe(3);
        expect(prepFor(vela, ['vela-farol'])).toMatchObject({ talk: 0, ready: true });
        expect(prepFor(vela, ['vela-quienes']).talk).toBe(1);
        expect(prepFor(vela, ['vela-hablar', 'vela-con-begona']).talk).toBe(MAX_TALK_BONUS);
    });

    test('baja la dificultad de hablar, antes y en mitad de la pelea, y no la de lo demás', () => {
        const prep = prepFor(vela, ['vela-hablar']);
        expect(easeAvoid(avoidFor(vela, []), prep).find(o => o.kind === 'hablar')?.dc).toBe(10);
        expect(easeParley(readParley(vela.parley), prep).ways.convencer.dc).toBe(10);
        const run = [{ kind: 'huir', dc: 12 }];
        expect(easeAvoid(run, prep)).toEqual(run);
    });

    test('Begoña solo está si la dejaste venir', () => {
        expect(wardHere(vela, ['vela-con-begona'])?.name).toBe('Begoña Larrea');
        expect(wardHere(vela, ['vela-sin-begona'])).toBeNull();
        expect(wardHere({ ward: { name: 'Ireena' } }, [])?.name).toBe('Ireena');
    });

    test('llega del paquete al mundo', () => {
        const boards = buildImportPlan(costa).metadata.locationMaps.flatMap((/** @type {any} */ l) => l.boards);
        const board = boards.find((/** @type {any} */ b) => b.name === 'La Vela');
        expect(board.prep).toEqual(vela.prep);
        expect(board.ward.if).toEqual({ chose: 'vela-con-begona' });
    });

    test('la escena siguiente se acuerda de cómo fue la noche', () => {
        const next = costa.plot.milestones.find((/** @type {any} */ m) => m.id === 'la-tumba-de-mateo');
        const said = (/** @type {string[]} */ chose) => readSceneBeats(next.beats, { chose }).map(b => b.text).join('\n');
        expect(said([outcomeChoice('La Vela', 'hablado')])).toContain('Hablaste hasta el gallo');
        expect(said([outcomeChoice('La Vela', 'peleado')])).toContain('a golpes');
        expect(said(['vela-con-begona', fallenChoice('Begoña Larrea')])).toContain('Me agarró de la muñeca');
        expect(said(['vela-con-begona'])).toContain('Gracias por dejarme bajar');
        expect(said(['vela-sin-begona'])).toContain('Me quedé en casa');
    });
});
