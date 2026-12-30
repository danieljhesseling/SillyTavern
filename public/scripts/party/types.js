/**
 * Shared domain types for the party subsystem.
 *
 * Kept in its own module so the submodules split out of party.js can all refer to the
 * same contract without importing each other. Types only: this file emits no runtime code.
 *
 * See wiki/ROADMAP.md, Bateria 2.
 */

/**
 * @typedef {Object} PartyMember
 * @property {number} id
 * @property {string|null} personaId
 * @property {number|null} [wiUid]
 * @property {string|null} [worldName]
 * @property {string} name
 * @property {string} avatar
 * @property {string} [group]
 * @property {number} level
 * @property {string} class
 * @property {string} [subclass] Oleada 1 (M1.1): id de subclase elegida en nv. 3+.
 * @property {Record<string, number>} [multiclass] Oleada 1 (M1.4): reparto de niveles por clase (`{ guerrero: 5, mago: 3 }`).
 * @property {string[]} [featIds] Oleada 1 (M2.1): ids de dotes elegidas (`compendio/dotes.json`).
 * @property {string} [originFeat] Oleada 1 (M1.5): id de la dote de origen concedida por el trasfondo.
 * @property {string} [fightingStyle] Oleada 1 (M2.3): estilo de combate elegido.
 * @property {string} [combatStance] Oleada 1 (M2.3): postura táctica activa en combate.
 * @property {string} race
 * @property {string} [background] El trasfondo (idea 49): da competencias en las tiradas.
 * @property {string} [gender] Cómo se presenta (J1.4): decide si el texto dice «cansado» o «cansada».
 * @property {import('../game-engine/campaign/face-choice.js').FaceChoice} [face] D-J52: su cara sin arte, si la eligió.
 * @property {string} [nickname] El apodo ganado (idea 44).
 * @property {{week: number, raceLabel: string, trait: {id: string, label: string, says: string}, pitch: string}} [recruit] E8.4: un mercenario de paso, hecho por el juego (`weekly-mercenaries.js`).
 * @property {string[]} [scars] Las cicatrices de heridas ya curadas (idea 56).
 * @property {any} [feats] Las hazañas que lleva: tumbados, criticos, caidas, rescates.
 * @property {string} [prefer] A quien va primero en combate (idea 35).
 * @property {{for: string, until: number}} [mourning] Por quien guarda duelo, y hasta cuando (idea 43).
 * @property {string[]} factions
 * @property {number} hp
 * @property {number} maxHp
 * @property {number} xp
 * @property {number} xpNext
 * @property {string[]} [abilities] Los ids del catalogo que este personaje se sabe.
 * @property {Record<string, number>} [spellCharges] R4: las cargas gastadas de cada círculo.
 * @property {Record<string, number>} [slotsUsed] J19: los espacios de conjuro gastados de cada nivel.
 * @property {boolean} [mayPrepare] J19: si puede cambiar lo que tiene preparado (tras un descanso largo).
 * @property {any} [concentration] J19: el conjuro que mantiene (`rules/concentration.js`), o null.
 * @property {number} [concentrationHp] J19: los PG que tenía en la última tirada de concentración, para ver si le han dado desde entonces.
 * @property {any} [spellAc] J19: la CA que le da un conjuro (escudo de fe, armadura de mago).
 * @property {any} [spellWeapon] E3.3: su arma imbuida (Arma elemental): `rules/elemental-weapon.js`.
 * @property {{bonus: number, spellId: string, name: string}} [spellHp] J19: los PG de más que le da un conjuro.
 * @property {Array<{casterId: string, spellId: string, condition: string}>} [spellMarks] J19: los estados que le ha puesto un conjuro con concentración.
 * @property {Record<string, number>} [abilityUses] Cuantas veces ha usado cada una desde el ultimo descanso.
 * @property {{successes: number, failures: number, stable: boolean, dead: boolean}} [deathSaves]
 * @property {boolean} [dead] Se acabo: la campana lo permitia y fallo la tercera.
 * @property {{kind: string, contractId: string}} [guest] Idea 131: va con el grupo por un encargo (escoltado o mercenario).
 * @property {boolean} [isBodyguard] E10: guardaespaldas del estratega.
 * @property {string} [commander] E10: nombre o id del estratega al que protege.
 * @property {'coin'|'bond'} [motive] Por que te sigue. Sin decir nada, por vinculo.
 * @property {any[]} [injuries] Lo que arrastra de combates anteriores.
 * @property {Record<string, number>} [baseStats] Sus numeros antes de la primera herida.
 * @property {number} [unpaidWeeks] Semanas que lleva sin cobrar.
 * @property {string} [stance] Como pelea cuando se lleva solo: `cerca`, `carga` o `atras`.
 * @property {string} [role] Si se ha retirado a un puesto en el gremio, cual.
 * @property {any} [needs] Horas sin comer, beber, dormir y a la intemperie.
 * @property {any} [needs] Horas sin comer, beber, dormir y a la intemperie.
 *   Como va la cuenta mientras esta a 0 PG.
 * @property {number} gold
 * @property {number} silver
 * @property {number} copper
 * @property {string} inventory
 * @property {string} conditions
 * @property {{temper?: number, ration?: string}|null} [guildPrep] - E5.1: lo que la forja y la cocina del gremio le prepararon para la salida.
 * @property {number} [outings] - E5.2: salidas seguidas sin parar en casa.
 * @property {number} [homeDays] - E5.2: días seguidos en casa desde la última salida.
 * @property {number} [hitDiceSpent] - Dados de golpe gastados. Un descanso corto los gasta y uno largo devuelve la mitad.
 * @property {string} [hitDie] - Dado de golpe propio, si no vale el de su clase.
 * @property {string} alignment
 * @property {string} personality
 * @property {string[]} activeConditions
 * @property {string} [size] - D&D creature size. Decides how many cells the token covers; Medium when absent.
 * @property {number} strength
 * @property {number} dexterity
 * @property {number} constitution
 * @property {number} intelligence
 * @property {number} wisdom
 * @property {number} charisma
 * @property {number} armorClass
 * @property {number} speed
 * @property {string} [classPresetSource]
 * @property {boolean} [classPresetDirty]
 * @property {import('../dnd-system.js').DndItem[]} items
 * @property {Object<string, string|null>} equippedItems
 * @property {import('../dnd-system.js').DndRelationship[]} relationships
 * @property {import('../dnd-system.js').DndMemory[]} memories
 * @property {import('../dnd-system.js').MapPosition} mapPosition
 */

/**
 * Lo que un mundo ofrece para hacer una ficha: razas, clases, facciones, sitios y las
 * plantillas de cada clase. Lo arma `loadDndCatalog`.
 *
 * @typedef {Object} DndCatalog
 * @property {string[]} races
 * @property {string[]} classes
 * @property {string[]} factions
 * @property {string[]} locations
 * @property {Map<string, Partial<PartyMember>>} classPresets
 */

export {};
