/**
 * Asistente modal «Mundo abierto nuevo» (G4 de wiki/MASTERPLAN_MUNDO_ABIERTO.md).
 *
 * Permite lanzar una campaña sandbox completa en 0 tokens eligiendo nombre, arquetipo
 * temático, tamaño, trasfondo del héroe (G2.3) y semilla opcional.
 */

import { uniqueWorldName } from '../campaign/campaign-worlds.js';
import { WORLD_ARCHETYPES } from '../world-builder/procedural-world.js';
import { OPEN_WORLD_SIZES, ARCHETYPE_HUNTERS } from '../world-builder/open-world-generator.js';

const HERO_BACKGROUNDS = [
    ['', 'Sin especificar'],
    ['soldado', 'Soldado'],
    ['erudito', 'Erudito'],
    ['picaro', 'Pícaro'],
    ['acolito', 'Acólito'],
    ['forastero', 'Forastero'],
    ['noble', 'Noble'],
];

const ARCHETYPE_ICONS = {
    frontera: 'fa-tree',
    terror: 'fa-moon',
    intriga: 'fa-scale-balanced',
    guerra: 'fa-shield-halved',
    misterio: 'fa-wand-sparkles',
};

/**
 * Abre el creador de Mundo Abierto y devuelve las opciones elegidas, o `null` si se cancela.
 *
 * @param {Object} deps
 * @param {any} deps.Popup
 * @param {any} deps.POPUP_TYPE
 * @param {string[]} [deps.existingWorldNames]
 * @returns {Promise<{name: string, archetype: string, size: string, seed: string, heroBackground: string}|null>}
 */
export async function openOpenWorldCreator({ Popup, POPUP_TYPE, existingWorldNames = [] }) {
    const root = $('<div class="owc-root gs-panel"></div>');
    root.append(
        $('<div class="owc-head"></div>').append(
            $('<div class="owc-title"></div>').append('<i class="fa-solid fa-compass"></i> ').append($('<span></span>').text('Mundo abierto nuevo')),
            $('<div class="owc-sub"></div>').text('Regiones escalonadas, facciones vivas, cazador temático, arcos personales y romances — todo sin tokens.'),
        ),
    );

    let selectedArchetype = 'frontera';
    let selectedSize = 'mediano';
    let nameTouched = false;

    const nameInput = $('<input type="text" class="text_pole owc-input" maxlength="60" />')
        .val(uniqueWorldName('Valle de la Frontera', existingWorldNames));
    nameInput.on('input', () => { nameTouched = true; });

    const nameWrap = $('<label class="owc-field"></label>')
        .append($('<span class="owc-label"></span>').text('Nombre del mundo'))
        .append(nameInput);
    root.append(nameWrap);

    // Arquetipos
    root.append($('<div class="owc-label"></div>').text('Arquetipo y tono'));
    const archGrid = $('<div class="owc-arch-grid"></div>');
    const archEntries = Object.entries(WORLD_ARCHETYPES);
    for (const [key, spec] of archEntries) {
        const hunter = ARCHETYPE_HUNTERS[/** @type {keyof typeof ARCHETYPE_HUNTERS} */ (key)];
        const icon = ARCHETYPE_ICONS[/** @type {keyof typeof ARCHETYPE_ICONS} */ (key)] ?? 'fa-compass';
        const card = $('<button type="button" class="owc-arch-card"></button>')
            .attr('data-arch', key)
            .toggleClass('selected', key === selectedArchetype)
            .append($('<div class="owc-arch-title"></div>').append(`<i class="fa-solid ${icon}"></i> `).append($('<span></span>').text(spec.label)))
            .append($('<div class="owc-arch-desc"></div>').text(hunter ? `Cazador: ${hunter.name}` : spec.label));
        card.on('click', () => {
            selectedArchetype = key;
            archGrid.find('.owc-arch-card').removeClass('selected');
            card.addClass('selected');
            if (!nameTouched) {
                nameInput.val(uniqueWorldName(`Crónicas de ${spec.label}`, existingWorldNames));
            }
        });
        archGrid.append(card);
    }
    root.append(archGrid);

    // Tamaños
    root.append($('<div class="owc-label"></div>').text('Tamaño del mundo'));
    const sizeGrid = $('<div class="owc-size-grid"></div>');
    for (const spec of Object.values(OPEN_WORLD_SIZES)) {
        const btn = $('<button type="button" class="owc-size-card"></button>')
            .attr('data-size', spec.id)
            .toggleClass('selected', spec.id === selectedSize)
            .append($('<div class="owc-size-title"></div>').text(spec.label))
            .append($('<div class="owc-size-desc"></div>').text(spec.desc));
        btn.on('click', () => {
            selectedSize = spec.id;
            sizeGrid.find('.owc-size-card').removeClass('selected');
            btn.addClass('selected');
        });
        sizeGrid.append(btn);
    }
    root.append(sizeGrid);

    // Trasfondo del héroe (G2.3) y semilla opcional
    const extras = $('<div class="owc-extras"></div>');
    const bgSelect = $('<select class="text_pole owc-input"></select>');
    for (const [val, label] of HERO_BACKGROUNDS) {
        bgSelect.append($('<option></option>').attr('value', val).text(label));
    }
    extras.append(
        $('<label class="owc-field"></label>')
            .append($('<span class="owc-label"></span>').text('Trasfondo del héroe (gancho inicial)'))
            .append(bgSelect),
    );
    const seedInput = $('<input type="text" class="text_pole owc-input" maxlength="60" placeholder="Opcional (ej. niebla-cuervo-siete)" />');
    extras.append(
        $('<label class="owc-field"></label>')
            .append($('<span class="owc-label"></span>').text('Semilla'))
            .append(seedInput),
    );
    root.append(extras);

    const popup = new Popup(root[0], POPUP_TYPE.CONFIRM, '', {
        okButton: 'Crear mundo abierto',
        cancelButton: 'Cancelar',
        wide: true,
        allowVerticalScrolling: true,
    });
    const ok = await popup.show();
    if (!ok) return null;

    return {
        name: String(nameInput.val() ?? '').trim() || uniqueWorldName('Mundo abierto', existingWorldNames),
        archetype: selectedArchetype,
        size: selectedSize,
        seed: String(seedInput.val() ?? '').trim(),
        heroBackground: String(bgSelect.val() ?? '').trim(),
    };
}
