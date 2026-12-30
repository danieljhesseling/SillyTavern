/**
 * Pruebas de las mejoras de UX en partida:
 * 1) Personalidad y saludo al contratar mercenarios (`guests.js`).
 * 2) Salida de tableros terminados tras victoria (`after-fight.js`).
 * 3) Animación visual y formato de botín al abrir cofres (`combat-cues.css` / `loot.js`).
 */

import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HIRELINGS, hireGreetingFor } from '../public/scripts/game-engine/campaign/guests.js';
import { afterFightStep } from '../public/scripts/game-engine/combat/after-fight.js';
import { canSurrender, breaksMorale } from '../public/scripts/game-engine/combat/crits.js';
import { takePrisoners, prisonerChips } from '../public/scripts/game-engine/campaign/prisoners.js';
import { buildCharacterSheet, formatRaceForGender } from '../public/scripts/game-engine/ui/shell/character-sheet.js';
import { tickVitals } from '../public/scripts/game-engine/rules/survival-vitals.js';
import { INN_PRICES, serviceActions } from '../public/scripts/game-engine/campaign/services.js';
import { SYSTEMS } from '../public/scripts/game-engine/campaign/parked.js';
import { MOUNTS, describeMounts } from '../public/scripts/game-engine/world/mounts.js';
import { SELL_SHARE, PRICE_BY_KIND } from '../public/scripts/game-engine/campaign/shop.js';

describe('contratación con presentación y saludo', () => {
    test('todos los mercenarios fijos tienen pitch y greeting no vacíos', () => {
        expect(HIRELINGS.length).toBeGreaterThanOrEqual(3);
        for (const h of HIRELINGS) {
            expect(typeof h.pitch).toBe('string');
            expect(h.pitch.trim().length).toBeGreaterThan(20);
            expect(typeof h.greeting).toBe('string');
            expect(h.greeting.trim().length).toBeGreaterThan(15);
        }
    });

    test('hireGreetingFor usa el saludo propio si existe y fallback por clase si no', () => {
        expect(hireGreetingFor({ greeting: 'Listo para partir.', className: 'mago' })).toBe('Listo para partir.');
        expect(hireGreetingFor({ className: 'guerrero' })).toMatch(/línea/i);
        expect(hireGreetingFor({ className: 'explorador' })).toMatch(/sombras/i);
        expect(hireGreetingFor({ className: 'mago' })).toMatch(/arder/i);
        expect(hireGreetingFor({ className: 'clérigo' })).toMatch(/nadie caerá/i);
        expect(hireGreetingFor({ className: 'otra cosa' })).toMatch(/Trato cerrado/i);
    });
});

describe('no quedarse en un tablero vacío tras ganar combate', () => {
    test('con board vacío tras cerrar el combate, devuelve place y nunca board', () => {
        const step = afterFightStep({
            story: false,
            inCampaign: true,
            next: null,
            here: { place: 'Puerto Alba', board: '' },
            boardDone: true,
        });
        expect(step.kind).toBe('place');
        expect(step.title).toContain('Puerto Alba');
    });

    test('story y next siguen teniendo prioridad sobre place', () => {
        expect(afterFightStep({
            story: true,
            inCampaign: true,
            next: { title: 'Hablar con Brunilda', place: 'Puerto Alba', board: '' },
            here: { place: 'Puerto Alba', board: '' },
        }).kind).toBe('story');

        expect(afterFightStep({
            story: false,
            inCampaign: true,
            next: { title: 'Ir al faro', place: 'El faro', board: 'Torre del faro' },
            here: { place: 'Puerto Alba', board: '' },
        }).kind).toBe('next');
    });
});

describe('animación visual de cofres y ausencia de iconos FA Pro', () => {
    test('combat-cues.css define overlay y keyframes del cofre', () => {
        const css = readFileSync(resolve('../public/css/combat-cues.css'), 'utf8');
        expect(css).toContain('@keyframes ch-chest-pop');
        expect(css).toContain('@keyframes ch-chest-icon-bounce');
        expect(css).toContain('@keyframes ch-chest-fade-out');
        expect(css).toContain('.ch-chest-overlay');
        expect(css).toContain('.ch-chest-card');
        expect(css).toContain('.ch-chest-pill.is-gold');
        expect(css).toContain('.ch-chest-pill.is-item');
    });

    test('loot.js usa iconos FA Free y expone formatChestLoot y collectRemainingBoardChests', () => {
        const src = readFileSync(resolve('../public/scripts/party/loot.js'), 'utf8');
        expect(src).toContain('export function formatChestLoot');
        expect(src).toContain('export function collectRemainingBoardChests');
        expect(src).toContain('fa-box-open');
        expect(src).toContain('fa-coins');
        expect(src).not.toContain('fa-treasure-chest');
    });
});

describe('rendición y prisioneros: bestias y alimañas nunca se rinden', () => {
    test('canSurrender y breaksMorale rechazan bestias, alimañas, no-muertos y tipos no-sentientes', () => {
        expect(canSurrender({ name: 'Rata de bodega 2' })).toBe(false);
        expect(canSurrender({ name: 'Lobo hambriento' })).toBe(false);
        expect(canSurrender({ name: 'Esqueleto' })).toBe(false);
        expect(canSurrender({ name: 'Criatura rara', type: 'beast' })).toBe(false);
        expect(canSurrender({ name: 'Bandido', boss: true })).toBe(false);
        expect(canSurrender({ name: 'Bandido' })).toBe(true);
        expect(canSurrender({ name: 'Guardia del puerto' })).toBe(true);

        expect(breaksMorale({
            enemy: { name: 'Rata de bodega 2', currentHp: 1, maxHp: 6 },
            started: 4,
            standing: 1,
            random: () => 0,
        })).toBe(false);

        expect(breaksMorale({
            enemy: { name: 'Bandido', currentHp: 3, maxHp: 12 },
            started: 4,
            standing: 1,
            random: () => 0,
        })).toBe(true);
    });

    test('takePrisoners y prisonerChips filtran ratas y muestran bandidos', () => {
        const stored = takePrisoners([], ['Rata de bodega 2', 'Bandido'], { day: 1, place: 'Puerto Alba' });
        expect(stored.map(p => p.name)).toEqual(['Bandido']);

        const legacySave = [
            { id: 'p1', name: 'Rata de bodega 2', day: 1, place: 'Puerto Alba', questioned: false },
            { id: 'p2', name: 'Bandido', day: 1, place: 'Puerto Alba', questioned: false },
        ];
        const chips = prisonerChips(legacySave, { authority: true, fighting: false });
        expect(chips.some(c => /Rata/i.test(c.label))).toBe(false);
        expect(chips.some(c => /Bandido/i.test(c.label))).toBe(true);
    });
});

describe('botón Por el pueblo y limpieza de diálogos', () => {
    test('town-scene.css define .gs-town-extra-btn con fondo oscuro legible', () => {
        const css = readFileSync(resolve('../public/css/town-scene.css'), 'utf8');
        expect(css).toContain('.gs-town-extra-btn');
        expect(css).toContain('rgba(28, 24, 20, 0.92)');
        expect(css).toContain('#f2e8d5');
    });

    test('meetup-scene.js y dialogue-window.js no pintan respuestas TÚ ni acumulan líneas leídas en invitación', () => {
        const meetup = readFileSync(resolve('../public/scripts/game-engine/ui/meetup-scene.js'), 'utf8');
        const dialogue = readFileSync(resolve('../public/scripts/game-engine/ui/dialogue-window.js'), 'utf8');
        expect(meetup).toContain('shown.length = 0;');
        expect(meetup).toContain("if (line.kind === 'you') continue;");
        expect(dialogue).toContain("if (line.kind === 'you') continue;");
    });
});

describe('overworld centrado, avisos oscuros en modales y santuarios sin salir a puerto', () => {
    test('overworld-view.js incluye centerOnParty y respeta res?.stay en POIs y actores', () => {
        const view = readFileSync(resolve('../public/scripts/game-engine/ui/overworld-view.js'), 'utf8');
        expect(view).toContain('const centerOnParty =');
        expect(view).toContain('centerOnParty(true)');
        expect(view).toContain('if (res?.stay)');
    });

    test('game-shell.css aplica estilo oscuro a #toast-container también dentro de Popup', () => {
        const css = readFileSync(resolve('../public/css/game-shell.css'), 'utf8');
        expect(css).toContain('body.game-shell-on:not(.game-shell-paused) #toast-container {');
        expect(css).toContain('body.game-shell-on:not(.game-shell-paused) #toast-container > .toast.toast-warning {');
        expect(css).not.toContain('body.game-shell-on:not(.game-shell-paused) > #toast-container');
    });

    test('world-map.js mantiene el Overworld abierto en santuarios y encuentros no hostiles', () => {
        const map = readFileSync(resolve('../public/scripts/party/world-map.js'), 'utf8');
        expect(map).toContain('return { stay: true, line: healLine };');
        expect(map).toContain('return { stay: true, line: result.line };');
        expect(map).toContain('return { stay: false };');
    });
});

describe('hoja de personaje y muerte por supervivencia', () => {
    test('formatRaceForGender concorda Medio elfo / Media elfa según género', () => {
        expect(formatRaceForGender('Media elfa', 'Hombre')).toBe('Medio elfo');
        expect(formatRaceForGender('Media elfa', '')).toBe('Media elfa');
        expect(formatRaceForGender('Medio elfo', '')).toBe('Medio elfo');
        expect(formatRaceForGender('Medio elfo', 'Mujer')).toBe('Media elfa');
        expect(formatRaceForGender('Medio elfo', 'f')).toBe('Media elfa');
    });

    test('buildCharacterSheet expone max en abilities y character-panel no usa ability.uses roto', () => {
        const sheet = buildCharacterSheet({
            member: { id: '1', name: 'Jalra', race: 'Media elfa', gender: 'Hombre', class: 'Soldado', level: 1, hp: 20, maxHp: 33 },
            known: [
                { id: 'aid', name: 'Primeros auxilios', usesPerRest: 1, cost: 'action' },
                { id: 'cover', name: 'Cubrirse', resource: 'at_will', cost: 'bonus' },
            ],
        });
        expect(sheet.title).toContain('Medio elfo');
        expect(sheet.abilities[0].max).toBe(1);
        expect(sheet.abilities[1].max).toBeNull();
        expect(sheet.abilities[1].left).toBeNull();

        const panelSrc = readFileSync(resolve('../public/scripts/game-engine/ui/character-panel.js'), 'utf8');
        expect(panelSrc).not.toContain('ability.uses === null');
        expect(panelSrc).toContain('A voluntad');
    });

    test('tickVitals aplica daño letal y causas por inanición, deshidratación y frío/calor extremos', () => {
        const healthy = tickVitals({
            vitals: { hunger: 80, thirst: 80, sleep: 80, warmth: 18, thermalBand: 'templado', buffs: [] },
            hours: 4,
            biome: 'exterior',
            season: 'primavera',
            slot: 'manana',
            weather: 'despejado',
            member: { name: 'Jalra' },
        });
        expect(healthy.damage).toBe(0);
        expect(healthy.damageCauses).toEqual([]);

        const starving = tickVitals({
            vitals: { hunger: 0, thirst: 0, sleep: 10, warmth: 18, thermalBand: 'templado', buffs: [] },
            hours: 4,
            biome: 'exterior',
            season: 'primavera',
            slot: 'manana',
            weather: 'despejado',
            member: { name: 'Jalra' },
        });
        expect(starving.damage).toBeGreaterThan(0);
        expect(starving.damageCauses).toContain('inanición');
        expect(starving.damageCauses).toContain('deshidratación');

        const freezing = tickVitals({
            vitals: { hunger: 60, thirst: 60, sleep: 60, warmth: -12, thermalBand: 'hipotermia', buffs: [] },
            hours: 6,
            biome: 'nieve',
            season: 'invierno',
            slot: 'noche',
            weather: 'tormenta',
            sheltered: false,
            member: { name: 'Jalra' },
        });
        expect(freezing.damage).toBeGreaterThan(0);
        expect(freezing.damageCauses).toContain('hipotermia');
    });
});

describe('economía D&D 5e y submenús de taberna sin cortes', () => {
    test('services.js ofrece Suite y Raciones de viaje con precios D&D 5e', () => {
        expect(INN_PRICES.suite).toBe(8);
        expect(INN_PRICES.provisions).toBe(4);
        SYSTEMS.survival.on = true;
        const cards = serviceActions({
            location: { services: ['posada'] },
            purse: 100,
            partySize: 2,
        });
        SYSTEMS.survival.on = false;
        const inn = cards.find(c => c.id === 'posada');
        expect(inn?.actions.find(a => a.id === 'inn-suite')?.cost).toBe(16);
        expect(inn?.actions.find(a => a.id === 'inn-provisions')?.cost).toBe(4);
    });

    test('mounts.js ofrece mula, caballo y caballo de guerra manteniendo describeMounts', () => {
        expect(MOUNTS.mula.price).toBe(25);
        expect(MOUNTS.caballo.price).toBe(75);
        expect(MOUNTS.corcel.price).toBe(240);
        expect(describeMounts({ mula: 1, caballo: 2 })).toBe('Monturas: 1 mula, 2 caballos (10 de oro de pienso a la semana)');
    });

    test('shop.js usa recompra al 50 % y precios base equilibrados', () => {
        expect(SELL_SHARE).toBe(0.5);
        expect(PRICE_BY_KIND.potion).toBe(50);
    });

    test('town-scene.js separa Alojamiento y mesa, Taberna y ocio y Establos sin táleros', () => {
        const src = readFileSync(resolve('../public/scripts/game-engine/ui/shell/town-scene.js'), 'utf8');
        const css = readFileSync(resolve('../public/css/town-scene.css'), 'utf8');
        expect(src).toContain('Alojamiento y mesa');
        expect(src).toContain('Taberna y ocio');
        expect(src).toContain('Establos');
        expect(src).not.toContain('táleros');
        expect(css).toMatch(/\.gs-drawer-col\s*\{[^}]*min-height:\s*0/);
    });
});
