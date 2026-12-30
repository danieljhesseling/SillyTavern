import { readFileSync } from 'node:fs';
import {
    readDialogues, startDialogue, optionsFor, choose,
} from '../public/scripts/game-engine/campaign/dialogues.js';
import { validatePack } from '../public/scripts/game-engine/campaign/campaign-pack.js';

const loadPack = (id) => JSON.parse(readFileSync(new URL(`../public/mundos/${id}.pack.json`, import.meta.url), 'utf8'));
const optionIds = (state, hero, world) => optionsFor(state, hero, world).map(o => o.id);
const findDlg = (packId, dlgId) => readDialogues(loadPack(packId).dialogues).find(d => d.id === dlgId);

const hero = (extra = {}) => ({
    name: 'Test', race: 'Humano', class: 'Guerrero', gender: 'Hombre', background: '', level: 1,
    strength: 12, dexterity: 12, constitution: 12, intelligence: 10, wisdom: 10, charisma: 10, ...extra,
});

describe('Coherencia narrativa de diálogos (motor + 6 campañas)', () => {
    test('los 6 packs validan sin errores ni avisos en sus diálogos', () => {
        for (const id of ['gremio', '1387', 'costa', 'ocaso', 'pantalla', 'strahd']) {
            const report = validatePack(loadPack(id));
            expect(report.errors).toEqual([]);
            expect(report.warnings.filter(w => w.path.startsWith('dialogues'))).toEqual([]);
        }
    });

    test('Brunilda: sin adelanto ni pasado antes de entrar en el gremio; sin repetir pasado tras veterana', () => {
        const brunilda = findDlg('gremio', 'brunilda-la-casa');
        const soldier = hero({ class: 'Soldado', background: 'soldado' });

        // Antes de entrar en el gremio (solo el-gremio abierto)
        const earlyWorld = { open: ['el-gremio'], done: [], attitude: 1 };
        const earlyOpts = optionIds(startDialogue(brunilda, { hero: soldier, world: earlyWorld }), soldier, earlyWorld);
        expect(earlyOpts).not.toContain('adelanto');
        expect(earlyOpts).not.toContain('pasado');
        expect(earlyOpts).toContain('como-funciona');

        // Tras abrir la bodega/terminar la prueba y entrar en el gremio (el-tablon hecho)
        const memberWorld = { open: [], done: ['el-gremio', 'la-prueba', 'el-tablon'], attitude: 1 };
        const memberOpts = optionIds(startDialogue(brunilda, { hero: soldier, world: memberWorld }), soldier, memberWorld);
        expect(memberOpts).toContain('adelanto');
        expect(memberOpts).not.toContain('como-funciona');

        // Bug exacto de la captura: llegar a `pasado` vía `veterana -> veterana-por-que -> pasado -> pasado-siento`
        let st = startDialogue(brunilda, { hero: soldier, world: memberWorld });
        st = choose(st, 'veterana', { hero: soldier, world: memberWorld }).state;
        st = choose(st, 'veterana-por-que', { hero: soldier, world: memberWorld }).state;
        st = choose(st, 'pasado-siento', { hero: soldier, world: memberWorld }).state;
        // Al volver a inicio, NO debe volver a ofrecer `pasado` porque ya se oyó
        expect(optionIds(st, soldier, memberWorld)).not.toContain('pasado');
    });

    test('Puerto Alba: secretos de confianza ocultos cuando attitude === 0', () => {
        const ramiro = findDlg('gremio', 'ramiro-la-fragua');
        const marisa = findDlg('gremio', 'marisa-el-mostrador');
        const elvira = findDlg('gremio', 'elvira-la-capilla');
        const h = hero();

        expect(optionIds(startDialogue(ramiro, { hero: h, world: { attitude: 0 } }), h, { attitude: 0 })).not.toContain('el-mar');
        expect(optionIds(startDialogue(marisa, { hero: h, world: { attitude: 0 } }), h, { attitude: 0 })).not.toContain('que-llevo');
        const tiza = choose(startDialogue(marisa, { hero: h, world: { attitude: 0 } }), 'la-tiza', { hero: h, world: { attitude: 0 } }).state;
        expect(optionIds(tiza, h, { attitude: 0 })).not.toContain('la-mochila');
        expect(optionIds(startDialogue(elvira, { hero: h, world: { attitude: 0 } }), h, { attitude: 0 })).not.toContain('los-pescadores');
    });

    test('1387, costa, ocaso, pantalla y strahd bloquean preguntas adelantadas y spoilers', () => {
        const h = hero({ race: 'Elfo', class: 'Mago', background: 'marinero' });

        // 1387: objetos secretos ocultos si no se llevan
        const giles = findDlg('1387', 'giles-lo-que-vio');
        expect(optionIds(startDialogue(giles, { hero: h, world: { open: ['el-precio-del-escape'], items: [] } }), h, { open: ['el-precio-del-escape'], items: [] })).not.toContain('caliz');

        // costa
        const maite = findDlg('costa', 'maite-la-lista');
        expect(optionIds(startDialogue(maite, { hero: h, world: {} }), h, {})).not.toContain('marinero');
        const jacinto = findDlg('costa', 'jacinto-la-cofradia');
        const jCost = choose(startDialogue(jacinto, { hero: h, world: {} }), 'costumbre', { hero: h, world: {} }).state;
        expect(optionIds(jCost, h, {})).not.toContain('siempre');
        expect(optionIds(jCost, h, { done: ['la-tumba-de-mateo'] })).toContain('siempre');

        const bartolo = findDlg('costa', 'bartolo-mareas');
        expect(optionIds(startDialogue(bartolo, { hero: h, world: {} }), h, {})).not.toContain('cinco');
        expect(optionIds(startDialogue(bartolo, { hero: h, world: {} }), h, {})).not.toContain('bajamar');
        expect(optionIds(startDialogue(bartolo, { hero: h, world: { done: ['el-diario-del-cura'] } }), h, { done: ['el-diario-del-cura'] })).toContain('bajamar');

        // ocaso
        const rufino = findDlg('ocaso', 'rufino-la-carta');
        expect(optionIds(startDialogue(rufino, { hero: h, world: {} }), h, {})).not.toContain('el-sello');
        expect(optionIds(startDialogue(rufino, { hero: h, world: {} }), h, {})).not.toContain('la-catorce');
        expect(optionIds(startDialogue(rufino, { hero: h, world: {} }), h, {})).not.toContain('tiembla');
        const maelis = findDlg('ocaso', 'maelis-sendas');
        expect(optionIds(startDialogue(maelis, { hero: h, world: { attitude: 1 } }), h, { attitude: 1 })).not.toContain('el-mapa');
        expect(optionIds(startDialogue(maelis, { hero: h, world: { attitude: 1, done: ['m-calzada'] } }), h, { attitude: 1, done: ['m-calzada'] })).toContain('el-mapa');

        // pantalla
        const florian = findDlg('pantalla', 'florian-el-de-verdad');
        expect(optionIds(startDialogue(florian, { hero: h, world: {} }), h, {})).not.toContain('de-donde-lobos');
        expect(optionIds(startDialogue(florian, { hero: h, world: { open: ['los-lobos-repetidos'] } }), h, { open: ['los-lobos-repetidos'] })).toContain('de-donde-lobos');
        const sabina = findDlg('pantalla', 'sabina-coplas');
        expect(optionIds(startDialogue(sabina, { hero: h, world: {} }), h, {})).not.toContain('donde-cuarta');

        // strahd
        const ismark = findDlg('strahd', 'ismark-el-menor');
        const iStart = startDialogue(ismark, { hero: h, world: {} });
        expect(optionIds(iStart, h, {})).not.toContain('ireena');
        expect(optionIds(iStart, h, {})).not.toContain('carta');
        expect(optionIds(iStart, h, {})).not.toContain('elfo');
        const iAfterPadre = choose(iStart, 'padre', { hero: h, world: {} }).state;
        const iBack = choose(iAfterPadre, 'padre-siento', { hero: h, world: {} }).state;
        expect(optionIds(iBack, h, {})).toContain('ireena');
        expect(optionIds(iBack, h, {})).toContain('elfo');
    });
});
