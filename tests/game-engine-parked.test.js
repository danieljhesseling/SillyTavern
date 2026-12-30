import { describe, test, expect, afterEach } from '@jest/globals';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    CAMPAIGN_FOCUS, SYSTEMS, commanderOf, focusedCampaigns, systemOn, withoutParkedChips,
} from '../public/scripts/game-engine/campaign/parked.js';
import { HALL_CHIPS } from '../public/scripts/game-engine/campaign/guild-hall.js';
import { hubCampaignCards } from '../public/scripts/game-engine/campaign/hub.js';
import { serviceActions } from '../public/scripts/game-engine/campaign/services.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (/** @type {string} */ rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const was = Object.fromEntries(Object.entries(SYSTEMS).map(([id, s]) => [id, s.on]));

afterEach(() => {
    for (const [id, on] of Object.entries(was)) SYSTEMS[/** @type {keyof typeof SYSTEMS} */ (id)].on = on;
    CAMPAIGN_FOCUS.on = true;
});

describe('Lo aparcado (D-J65)', () => {
    test('todo lo aparcado está apagado y contado en wiki/LO_OCULTO.md', () => {
        const doc = read('wiki/LO_OCULTO.md');
        for (const id of Object.keys(SYSTEMS)) {
            expect(systemOn(/** @type {any} */ (id))).toBe(false);
            expect(doc).toContain(`\`SYSTEMS.${id}\``);
        }
        expect(doc).toContain('`CAMPAIGN_FOCUS`');
    });

    test('la sala del gremio esconde el rango, el Abismo y las órdenes; encendidos, vuelven', () => {
        const ids = () => withoutParkedChips(HALL_CHIPS).map(c => c.id);
        for (const id of ['hub-notice-board', 'hub-endgame', 'hub-orders-home']) expect(ids()).not.toContain(id);
        expect(ids()).toEqual(expect.arrayContaining(['hub-errands', 'hub-chest', 'hub-train', 'hub-house']));
        SYSTEMS.orders.on = true;
        expect(ids()).toContain('hub-orders-home');
    });

    test('una partida fundada con un Estratega vuelve a ser la del personaje', () => {
        const metadata = { commander: { name: 'Gareth', background: 'veterano' } };
        expect(commanderOf(metadata)).toBeNull();
        SYSTEMS.strategist.on = true;
        expect(commanderOf(metadata)?.name).toBe('Gareth');
        expect(commanderOf({})).toBeNull();
    });

    test('la posada no vende recursos de una supervivencia que no corre', () => {
        const ids = () => serviceActions({ location: { type: 'village' }, partySize: 1, purse: 100 })
            .flatMap(card => card.actions.map(a => a.id));
        expect(ids()).toEqual(expect.arrayContaining(['inn-room', 'inn-meal']));
        expect(ids()).not.toContain('inn-provisions');
        SYSTEMS.survival.on = true;
        expect(ids()).toContain('inn-provisions');
    });
});

describe('El foco en una campaña', () => {
    const { worlds } = JSON.parse(read('public/mundos/mundos.json'));

    test('de las del juego solo se ofrece empezar La costa que no duerme', () => {
        const cards = focusedCampaigns(hubCampaignCards({ worlds }));
        expect(cards.map(c => c.id)).toEqual(['costa']);
        CAMPAIGN_FOCUS.on = false;
        expect(focusedCampaigns(hubCampaignCards({ worlds })).length).toBeGreaterThan(1);
    });

    test('las empezadas, las terminadas y las que añadiste tú siguen saliendo', () => {
        const hub = { campaigns: { strahd: { worldName: 'Strahd (1)', chat: 'x' }, ocaso: { worldName: 'Ocaso (1)', chat: 'y', finished: true } } };
        const cards = hubCampaignCards({ worlds, hub });
        const mine = { ...cards[0], id: 'mia', state: 'nueva', imported: true };
        const shown = focusedCampaigns([...cards, mine]).map(c => c.id);
        expect(shown).toEqual(expect.arrayContaining(['costa', 'strahd', 'ocaso', 'mia']));
        expect(shown).not.toContain('1387');
    });
});

describe('La sed ya no mata sola', () => {
    const survival = read('public/scripts/party/survival.js');

    test('el tick de supervivencia no corre aparcado ni donde la campaña no pide hambre y sed', () => {
        const tick = survival.slice(survival.indexOf('export function tickPartySurvival'));
        expect(tick.slice(0, 260)).toContain("if (!systemOn('survival') || !currentSurvival()?.needs) return;");
    });

    test('nadie muere desde aquí: quien llega a cero cae por la puerta de siempre', () => {
        expect(survival).not.toMatch(/\.dead = true/);
        expect(survival).toContain('applyFall(member');
    });
});
