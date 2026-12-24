/**
 * Active effects carried by compendium items, as data. `add-pack-effects.mjs`
 * writes them into the YAML sources under src/packs/. See docs/active-effects.md.
 *
 * PACK_EFFECTS[pack][item name] is the list of effects that item should carry.
 * An effect:
 *   name         shown on the item's Effects tab
 *   changes      [key, mode, value] triples; value may be a formula of @lvl,
 *                @<stat>.base, @<stat>.boost and @skills.<name>.rank
 *   description  what it does, and any limit of the rules it does not enforce
 *   disabled     ships switched off: an option the player picks, or a toggle
 *   minLevel     applies once the feature's level reaches this (focus level 2)
 *   whenReadied  applies only while the gear is readied
 *   whileCommitted  applies only while the power has Effort committed (the power
 *                needs a pool cost with a commit, scene or day cadence)
 *   untilSceneEnd switched off at the end of the scene (and by a night's rest)
 *   onUse        switched on when the power is used and its cost paid; pair it
 *                with untilSceneEnd, and keep it to powers that only target the user
 *
 * Effects written by hand before this table existed (Trauma Target, skill
 * points per level) are left alone by the script and are not listed here.
 */

export const ADD = 2;
export const UPGRADE = 4;
export const OVERRIDE = 5;

const STAT = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
const ABBR = { str: "Str", dex: "Dex", con: "Con", int: "Int", wis: "Wis", cha: "Cha" };
const ALL = Object.keys(STAT);
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);

const CAP = "The rules cap a modifier (at +2 or +3, or -2); the cap is not enforced.";
const HALF_UP = "ceil(@lvl / 2)";
const HALF_DOWN = "floor(@lvl / 2)";

/** A fixed set of attribute modifier changes, e.g. mods({ str: 1, dex: -1 }). */
function mods(values, extra = {}) {
  const parts = Object.entries(values).map(([stat, n]) => `${ABBR[stat]} ${signed(n)}`);
  return {
    name: `Attribute modifiers: ${parts.join(", ")}`,
    changes: Object.entries(values).map(([stat, n]) => [`system.stats.${stat}.bonus`, ADD, n]),
    description: `<p>${parts.join(", ")} to the attribute modifier. ${CAP}</p>`,
    ...extra,
  };
}

/** One switched-off effect per attribute the player may pick. */
function options(stats, n, extra = {}) {
  return stats.map((stat) => ({
    name: `Option: ${STAT[stat]} modifier ${signed(n)}`,
    changes: [[`system.stats.${stat}.bonus`, ADD, n]],
    description: `<p>Switch this on if ${STAT[stat]} is the attribute you picked. ${CAP}</p>`,
    disabled: true,
    ...extra,
  }));
}

/** "A score of 14, or +2 if already 14 or more", to at most 18. */
function scoreTo14(stat) {
  const s = `(@${stat}.base + @${stat}.boost)`;
  return {
    name: `${STAT[stat]} 14, or +2`,
    changes: [[
      `system.stats.${stat}.boost`, ADD,
      `min(max(14 - ${s}, 0) + 2 * floor(min(${s}, 14) / 14), max(18 - ${s}, 0))`,
    ]],
    description: `<p>Raises ${STAT[stat]} to 14, or by 2 if it is already 14 or more, to at most 18. Added to the attribute's boost.</p>`,
  };
}

/** "A score of 18". */
function scoreTo18(stat, extra = {}) {
  return {
    name: `${STAT[stat]} 18`,
    changes: [[`system.stats.${stat}.boost`, ADD, `max(0, 18 - @${stat}.base - @${stat}.boost)`]],
    description: `<p>Raises ${STAT[stat]} to 18. Added to the attribute's boost.</p>`,
    ...extra,
  };
}

/** An innate Armor Class: armor that is better still wins. */
function baseAc(value, text, extra = {}) {
  return {
    name: `Innate Armor Class ${text ?? value}`,
    changes: [["system.baseAc", UPGRADE, value]],
    description: `<p>Base Armor Class of ${text ?? value}. Readied armor replaces it when better; Dexterity and shields add as usual.</p>`,
    ...extra,
  };
}

const move = (n) => ({
  name: `Move ${signed(n)} m`,
  changes: [["system.speed", ADD, n]],
  description: `<p>Base Move rate ${signed(n)} meters.</p>`,
});

const strain = (n, extra = {}) => ({
  name: `Maximum System Strain ${signed(n)}`,
  // Permanent strain is taken off the maximum, so a negative value raises it.
  changes: [["system.systemStrain.permanent", ADD, -n]],
  description: `<p>Maximum System Strain ${signed(n)}, by changing Permanent Strain by ${signed(-n)}. The rules' upper and lower limits are not enforced.</p>`,
  ...extra,
});

const mentalSave = (n) => ({
  name: `Mental saves ${signed(n)}`,
  changes: [["system.tweak.modifiers.mentalSave", ADD, n]],
  description: `<p>${signed(n)} on Mental saving throws.</p>`,
});

const alert = {
  name: "Initiative: roll twice",
  changes: [["system.tweak.advInit", OVERRIDE, "true"]],
  description: "<p>Rolls initiative twice and keeps the better result. With side initiative it does the same for the side's roll.</p>",
};

const killingBlow = {
  name: "Damage + half level",
  changes: [
    ["system.bonus.damage.melee", ADD, HALF_UP],
    ["system.bonus.damage.ranged", ADD, HALF_UP],
    ["system.bonus.shock", ADD, HALF_UP],
  ],
  description: "<p>Adds half the character's level, rounded up, to weapon damage and Shock. Damage from powers and other sources is not rolled with this bonus; add it by hand.</p>",
};

const SKILL_DAMAGE_NOTE = "If a weapon has Skill Boosts Damage ticked, untick it, or the skill is counted twice.";

const shootDamage = {
  name: "Shoot skill to ranged damage",
  changes: [["system.bonus.damage.ranged", ADD, "max(0, @skills.shoot.rank)"]],
  description: `<p>Adds the Shoot skill level to damage with ranged weapons, thrown weapons included. ${SKILL_DAMAGE_NOTE}</p>`,
};

const stabDamage = {
  name: "Stab skill to melee damage and Shock",
  changes: [
    ["system.bonus.damage.melee", ADD, "max(0, @skills.stab.rank)"],
    ["system.bonus.shock", ADD, "max(0, @skills.stab.rank)"],
  ],
  description: `<p>Adds the Stab skill level to damage and Shock with melee weapons. It also reaches unarmed attacks, which the Focus excludes, and not thrown weapons, which count as ranged. ${SKILL_DAMAGE_NOTE}</p>`,
};

const shockingAssault = {
  name: "Level 2: Shock +2",
  changes: [["system.bonus.shock", ADD, 2]],
  description: "<p>+2 to the Shock of melee weapons and unarmed attacks. Applies once this Focus is level 2.</p>",
  minLevel: 2,
};

// How Shock lands, read by the attack card for each target (docs/active-effects.md).
const SHOCK_CARD = "It shows in the result an attack card gives for each target.";

const SAVES = ["physicalSave", "evasionSave", "mentalSave", "luckSave"];

/**
 * A bonus to weapon attacks: hit and damage with melee and ranged weapons, and
 * optionally Shock and every saving throw. `n` may be a formula.
 */
function combatBonus(n, { shock = false, saves = false } = {}) {
  return [
    ["system.bonus.hit.melee", ADD, n],
    ["system.bonus.hit.ranged", ADD, n],
    ["system.bonus.damage.melee", ADD, n],
    ["system.bonus.damage.ranged", ADD, n],
    ...(shock ? [["system.bonus.shock", ADD, n]] : []),
    ...(saves ? SAVES.map((save) => [`system.tweak.modifiers.${save}`, ADD, n]) : []),
  ];
}

/** +1, rising by one at each of the two levels given (Battle Cry: 4 and 9). */
const risingBonus = (a, b) => `1 + min(1, floor(@lvl / ${a})) + min(1, floor(@lvl / ${b}))`;

const ALLY_NOTE = "On another character it does nothing; the effect only reaches the power's owner.";

const shockAc10 = {
  name: "Shock treats AC as 10",
  changes: [["system.bonus.shockAsAc10", OVERRIDE, "true"]],
  description: `<p>The Shock of this character's attacks lands on a miss whatever the target's Armor Class. A shield, an immunity to Shock or Total Defense still stops it. ${SHOCK_CARD}</p>`,
};

const shockAc10Level2 = {
  ...shockAc10,
  name: "Level 2: Shock treats AC as 10",
  description: `<p>The Shock of this character's attacks lands on a miss whatever the target's Armor Class. A shield, an immunity to Shock or Total Defense still stops it. Applies once this Focus is level 2. ${SHOCK_CARD}</p>`,
  minLevel: 2,
};

const shockImmune = {
  name: "Immune to Shock",
  changes: [["system.bonus.shockImmune", OVERRIDE, "true"]],
  description: `<p>A missed attack does no Shock to this character. The Shock of a Swarm Attack still lands. ${SHOCK_CARD}</p>`,
};

const shockNegateFirst = {
  name: "Negates the first Shock each round",
  changes: [["system.bonus.shockNegateFirst", OVERRIDE, "true"]],
  description: `<p>The first Shock this character would take each round does no damage, as with a readied shield. The Shock of a Swarm Attack still lands. ${SHOCK_CARD}</p>`,
};

const closeCombatant = [shockImmune, shockAc10Level2];

const meleeHit = {
  name: "Level 2: +1 to hit in melee",
  changes: [["system.bonus.hit.melee", ADD, 1]],
  description: "<p>+1 to hit with melee weapons. Thrown weapons count as ranged and do not get it. Applies once this Focus is level 2.</p>",
  minLevel: 2,
};

const dieHard = {
  name: "2 hit points per level",
  changes: [["system.bonus.hpPerLevel", ADD, 2]],
  description: "<p>Maximum hit points +2 per character level, counted at every level. If these points were already added to the character's maximum by hand, take them off the rolled figure.</p>",
};

/** "The score becomes 18 and grants +3": one switched-off effect per attribute. */
const prodigy = ["str", "dex", "int", "wis", "cha"].map((stat) => scoreTo18(stat, {
  name: `Option: ${STAT[stat]} 18, modifier +3`,
  changes: [
    [`system.stats.${stat}.boost`, ADD, `max(0, 18 - @${stat}.base - @${stat}.boost)`],
    [`system.stats.${stat}.bonus`, ADD, 1],
  ],
  description: `<p>Switch this on if ${STAT[stat]} is the attribute you picked: the score becomes 18 and its modifier +3.</p>`,
  disabled: true,
}));

const dermal = (ac) => baseAc(ac, undefined, { name: `Dermal armor: Armor Class ${ac}` });

export const PACK_EFFECTS = {
  /* ------------------------------------------------------------------ */
  "swn-items": {
    "Alert": [alert],
    "Armsman": [stabDamage],
    "Gunslinger": [shootDamage],
    "Die Hard": [dieHard],
    "Ironhide": [baseAc(`15 + ${HALF_UP}`, "15 + half level, rounded up")],
    "Shocking Assault": [shockAc10, shockingAssault],
    "Close Combatant": closeCombatant,
    "Psychic Training": [{
      name: "Level 2: bonus psychic skill point",
      changes: [["system.psySkillPointsPerLevel", ADD, 1]],
      description: "<p>One more psychic skill point each time the character gains a level. Applies once this Focus is level 2.</p>",
      minLevel: 2,
    }],
    "Dermal Armor": [dermal(16), {
      ...shockImmune,
      name: "Active: immune to Shock (primitive weapons)",
      description: `<p>Switch this on while the foes use primitive melee weapons: their missed attacks do no Shock. Advanced melee weapons still do. ${SHOCK_CARD}</p>`,
      disabled: true,
    }],
    "Adrenal Suppression Pump": [{
      name: "Active: initiative +2",
      changes: [["system.initiative.mod", ADD, 2]],
      description: "<p>Switch this on while the pump is engaged: +2 on initiative rolls.</p>",
      disabled: true,
    }],
    "Stutterjump": [{
      name: "Committed: Armor Class 20",
      changes: [["system.baseAc", UPGRADE, 20]],
      description: "<p>Applies while Effort is committed to this power: base Armor Class 20. By the rules this AC ignores armor, shields and Dexterity; the sheet still adds Dexterity and shields.</p>",
      whileCommitted: true,
    }],
    "Telekinetic Armory": [{
      name: "Committed: telekinetic armor",
      changes: [["system.baseAc", UPGRADE, "15 + max(0, @skills.telekinesis.rank)"]],
      description: "<p>Applies while Effort is committed to this power: base Armor Class of 15 plus the Telekinesis skill level. Better readied armor replaces it. The armor is optional; switch this off if the psychic made only weapons.</p>",
      whileCommitted: true,
    }],
    "Metamorph": [{
      name: "Committed: innate armor AC 13",
      changes: [["system.baseAc", UPGRADE, 13]],
      description: `<p>Switch this on when the biopsion shapes their own body with innate armor; it then applies while Effort is committed to this power. Base Armor Class 13; better readied armor replaces it. ${ALLY_NOTE}</p>`,
      whileCommitted: true,
      disabled: true,
    }],
    "Holistic Optimization Patterning": [{
      name: "Scene: +2 hit and damage, 20 hit points",
      changes: [...combatBonus(2), ["system.bonus.hp", ADD, 20]],
      description: `<p>Switch this on when the biopsion boosts themselves; it switches off at the end of the scene. +2 to hit and damage, and 20 extra hit points as a bonus to maximum HP (add them to current HP by hand). The rules make them temporary hit points lost first and give the bonus only to Strength and Dexterity checks; neither is enforced. ${ALLY_NOTE}</p>`,
      untilSceneEnd: true,
      disabled: true,
    }],
  },

  /* ------------------------------------------------------------------ */
  "cwn-items": {
    "Alert": [alert],
    "Deadeye": [shootDamage],
    "Shocking Assault": [shockAc10, shockingAssault],
    "Close Combatant": closeCombatant,
    "Killing Blow": [killingBlow],
    "Prodigy": prodigy,
    "All Natural": options(ALL, 1, {
      description: `<p>Switch this on for the attribute you picked. For the further picks at levels 3, 5, 7 and 10, switch on another option or raise this one's value. ${CAP}</p>`,
    }),
    "Coordination Augment I": [scoreTo14("dex")],
    "Coordination Augment II": [scoreTo18("dex"), move(10)],
    "Muscle Fiber Replacement I": [scoreTo14("str")],
    "Muscle Fiber Replacement II": [scoreTo18("str")],
    "Aesthetic Augmentation Suite": [scoreTo14("cha")],
    "Dermal Armor I": [dermal(16)],
    "Dermal Armor II": [dermal(18), shockNegateFirst],
    "Dermal Armor III": [dermal(20), shockNegateFirst],
    "Reaction Booster I": [{
      name: "Initiative +2",
      changes: [["system.initiative.mod", ADD, 2]],
      description: "<p>+2 on initiative rolls.</p>",
    }],
    "Reaction Booster II": [{
      name: "Initiative +2",
      changes: [["system.initiative.mod", ADD, 2]],
      description: "<p>+2 on initiative rolls, as Reaction Booster I. Winning initiative automatically is not handled; settle it at the table.</p>",
    }],
  },

  /* ------------------------------------------------------------------ */
  "awn-items": {
    // Edges
    "Beacon of Hope": [mods({ cha: 1 })],
    "Systemic Immunity": [mods({ con: 1 })],
    "They're Here": [mods({ wis: 1 })],
    "Hardened Genetics": options(ALL, 1),
    "Mutant": options(ALL, -1),
    "Prodigy": prodigy,
    "Killing Blow": [killingBlow],

    // Foci
    "Alert": [alert],
    "Armsmaster": [stabDamage, meleeHit, shockAc10Level2],
    "Deadeye": [shootDamage],
    "Shocking Assault": [shockAc10, shockingAssault],
    "Close Combatant": closeCombatant,
    "Slippery": [mods({ dex: 1 }, { name: "Level 2: Dex +1", minLevel: 2 })],
    "Survivalist": [mods({ con: 1 }, { name: "Level 2: Con +1", minLevel: 2 })],
    "Unnumbered Friends": [mods({ cha: 1 }, { name: "Level 2: Cha +1", minLevel: 2 })],
    "Strong Back": [
      {
        name: "Strength 18 for Encumbrance",
        changes: [
          ["system.tweak.modifiers.readied", ADD, "max(0, 9 - floor((@str.base + @str.boost) / 2))"],
          ["system.tweak.modifiers.stowed", ADD, "max(0, 18 - @str.base - @str.boost)"],
        ],
        description: "<p>Readied and Stowed limits as if Strength were 18.</p>",
      },
      mods({ str: 1 }, { name: "Level 2: Str +1", minLevel: 2 }),
    ],
    "Iron Stomach": [strain(2, { name: "Level 2: Maximum System Strain +2", minLevel: 2 })],
    "Natural Immunity": [
      strain(2),
      strain(2, { name: "Level 2: Maximum System Strain +2 more", minLevel: 2 }),
    ],

    // Origin foci
    "Bronco Origin Focus": [
      scoreTo18("str"),
      { name: "Move 20 m", changes: [["system.speed", UPGRADE, 20]], description: "<p>Base Move rate of 20 meters.</p>" },
      baseAc(14),
    ],
    "Bullfolk Origin Focus": [...options(["str", "con"], 1), ...options(["dex", "int"], -1)],
    "Goatfolk Origin Focus": [...options(["dex", "cha"], 1), ...options(["wis", "str"], -1)],
    "Jackfolk Origin Focus": [...options(["dex", "wis"], 1), ...options(["str", "con"], -1)],
    "Mustang Origin Focus": [move(5), mods({ con: -1 }), ...options(["str", "dex"], 1)],
    "Ratfolk Origin Focus": [mods({ dex: 1 }), ...options(["str", "int"], -1)],
    "Wolfman Origin Focus": [mods({ int: -1 }), ...options(["str", "dex"], 1)],
    "Turtlekin Origin Focus": [baseAc(`16 + ${HALF_DOWN}`, "16 + half level, rounded down")],

    // Mutations
    "Animalistic Mentality": [mods({ cha: -1 })],
    "Anosmia": [mods({ wis: -1 })],
    "Feeble Joints": [mods({ str: -1 })],
    "Feral Mind": [mods({ int: -1 })],
    "Glowbug": [mods({ con: -1 })],
    "Intuitive Leap": [mods({ wis: 1 })],
    "Loose Limbs": [mods({ dex: -1 })],
    "Memory Damage": [mods({ int: -1 })],
    "Musclebound": [mods({ dex: -1 })],
    "Narrow Focus": [mods({ wis: -1 })],
    "Omniglot": [mods({ cha: 1 })],
    "Spindly": [mods({ str: -1 })],
    "Vexation Field": [mods({ cha: -1 })],
    "Weak Heart": [mods({ con: -1 })],
    "Augmented Muscle": [
      mods({ str: 1 }),
      {
        name: "Strength +4 for Encumbrance",
        changes: [["system.tweak.modifiers.readied", ADD, 2], ["system.tweak.modifiers.stowed", ADD, 4]],
        description: "<p>Readied limit +2 and Stowed limit +4, as four more points of Strength.</p>",
      },
    ],
    "Improved Joints": [mods({ dex: 1 }), move(5)],
    "Digitigrade Legs": [move(5)],
    "Centauroid": [move(10)],
    "Augmented Cognition": options(["int", "wis", "cha"], 1),
    "Predictive Analysis": options(["int", "wis"], 1),
    "Deficient Polycephaly": options(["int", "wis"], -1),
    "Attribute Deficiency": options(ALL, -1),
    "Thick Hide": [baseAc(`15 + ${HALF_DOWN}`, "15 + half level, rounded down")],
    "Reinforced Tissues": [{
      name: "Armor Class +2",
      changes: [["system.bonus.ac", ADD, 2]],
      description: "<p>+2 Armor Class that stacks with armor and other AC benefits. Constitution 18 for hit point rolls is not handled.</p>",
    }],
    "Photon Manipulation": [{
      name: "Active: shrouded, Armor Class +2",
      changes: [["system.bonus.ac", ADD, 2]],
      description: "<p>Switch this on while shrouded in darkness: +2 Armor Class.</p>",
      disabled: true,
    }],
    "Fragile System": [strain(-2)],
    "Overtaxed Physique": [strain(-3)],
    "Eidetic Memory": [{
      name: "Bonus skill point",
      changes: [["system.skillPointsPerLevel", ADD, 1]],
      description: "<p>One more skill point each time the character gains a level.</p>",
    }],
    "Primitive Cognition": [{
      name: "One fewer skill point",
      changes: [["system.skillPointsPerLevel", ADD, -1]],
      description: "<p>One fewer skill point each time the character gains a level.</p>",
    }],
    "Insensate Flesh": [{
      name: "-1 hit point per level",
      changes: [["system.bonus.hpPerLevel", ADD, -1]],
      description: "<p>Maximum hit points -1 per character level. The rules' minimum of 1 point gained each level is not enforced.</p>",
    }],

    // Gear
    "Tailored Rig": [{
      name: "Encumbrance +1 Readied, +2 Stowed",
      changes: [["system.tweak.modifiers.readied", ADD, 1], ["system.tweak.modifiers.stowed", ADD, 2]],
      description: "<p>Readied limit +1 and Stowed limit +2 while the rig is readied.</p>",
      whenReadied: true,
    }],
  },

  /* ------------------------------------------------------------------ */
  "wwn-items": {
    "Alert": [alert],
    "Armsmaster": [stabDamage, meleeHit, shockAc10Level2],
    "Deadeye": [shootDamage],
    "Shocking Assault": [shockAc10, shockingAssault],
    "Close Combatant": closeCombatant,
    "Die Hard": [dieHard],
    "Class Ability: Killing Blow": [killingBlow],
    "Impervious Defense": [baseAc(`15 + ${HALF_UP}`, "15 + half level, rounded up")],
    "Developed Attribute (Strength)": [mods({ str: 1 })],
    "Developed Attribute": options(ALL, 1),
    "Xenoblooded": [
      { ...mods({ str: 1, dex: -1 }), name: "Option: heavy gravity, Str +1, Dex -1", disabled: true },
      { ...mods({ dex: 1, str: -1 }), name: "Option: light gravity, Dex +1, Str -1", disabled: true },
    ],

    // Origin foci
    "Origin Focus: Anak, Great": [mods({ str: 1, con: 1, dex: -1, cha: -1 })],
    "Origin Focus: Anak, Lesser": [mods({ dex: 1, con: -1 })],
    "Origin Focus: Automaton": options(ALL, -1),
    "Origin Focus: Chattel Blighted": [
      {
        name: "-2 to hit",
        changes: [["system.bonus.hit.melee", ADD, -2], ["system.bonus.hit.ranged", ADD, -2]],
        description: "<p>-2 on all attack rolls.</p>",
      },
      ...options(["con", "cha"], 1),
    ],
    "Origin Focus: Drudge": [mods({ str: 1, con: 1, int: -1, cha: -1 }), mentalSave(-2)],
    "Origin Focus: Dwarf": [mods({ con: 1 }), ...options(["dex", "cha"], -1)],
    "Origin Focus: Dwarf, Gyre": [{
      name: "1 hit point per level",
      changes: [["system.bonus.hpPerLevel", ADD, 1]],
      description: "<p>Maximum hit points +1 per character level. The +2 on saves against hostile magic is not handled.</p>",
    }],
    "Origin Focus: Elf, Civilized": [mods({ con: -1 }), ...options(["dex", "int"], 1)],
    "Origin Focus: Elf, Forest": [mods({ dex: 1, con: -1 })],
    "Origin Focus: Elf, Gyre": options(["int", "wis", "cha"], 1, { minLevel: 2 }).map((e) => ({
      ...e,
      name: e.name.replace("Option:", "Level 2 option:"),
    })),
    "Origin Focus: Elf, Half-Elf": [
      { ...mods({ dex: 1, con: -1 }), name: "Option: elven parent, Dex +1, Con -1", disabled: true },
    ],
    "Origin Focus: Functionary Blighted": options(ALL, -1),
    "Origin Focus: Gnome": [mods({ dex: 1 }), ...options(["str", "wis"], -1)],
    "Origin Focus: Goblin, Savage": [mods({ dex: 1, int: -1 })],
    "Origin Focus: Goblin, Tinker": [mods({ wis: -1 }), ...options(["dex", "int"], 1)],
    "Origin Focus: Halfling": options(["con", "dex"], 1),
    "Origin Focus: Halfman": [mods({ con: 1 }), mentalSave(-2)],
    "Origin Focus: Houri": [mods({ cha: 1 }), mentalSave(-2)],
    "Origin Focus: Laborer Blighted": [mods({ str: 1, con: 1, int: -1, wis: -1, cha: -1 })],
    "Origin Focus: Lizardman": [
      baseAc(13, undefined, {
        description: "<p>Unarmored Armor Class 13. The +1 to the AC of better armor is not handled; add it to the AC Bonus by hand while armored.</p>",
      }),
      ...options(["str", "cha"], 1),
      ...options(["dex", "cha"], -1),
    ],
    "Origin Focus: Orc": [mods({ int: -1 }), ...options(["str", "con"], 1)],
    "Origin Focus: Penal Blighted": [
      {
        name: "All saves +2",
        changes: ["physicalSave", "evasionSave", "mentalSave", "luckSave"]
          .map((save) => [`system.tweak.modifiers.${save}`, ADD, 2]),
        description: "<p>+2 on all saving throws.</p>",
      },
      ...options(ALL, -2),
    ],
    "Origin Focus: Undead": [...options(ALL, -1), {
      ...shockImmune,
      name: "Option: immune to Shock (level 2)",
      description: `<p>Switch this on if immunity to Shock is the level 2 trait you picked. ${SHOCK_CARD}</p>`,
      disabled: true,
      minLevel: 2,
    }],
    "Origin Focus: Warlike Blighted": [
      {
        name: "+1 to hit",
        changes: [["system.bonus.hit.melee", ADD, 1], ["system.bonus.hit.ranged", ADD, 1]],
        description: "<p>+1 on all hit rolls.</p>",
      },
      ...options(["int", "wis", "cha"], -1, {
        description: `<p>Switch this on for each of the two attributes you picked. ${CAP}</p>`,
      }),
      ...options(["str", "dex", "con"], 1),
    ],

    // Arts
    "Unarmored Defense": [baseAc(`13 + ${HALF_DOWN}`, "13 + half level, rounded down", {
      description: "<p>Base Armor Class of 13 plus half level, rounded down. The rules allow it only without armor or a shield; the sheet still adds a readied shield.</p>",
    })],
    "Cold Flesh": [baseAc(`12 + ${HALF_DOWN}`, "12 + half level, rounded down")],
    "Feral Toughness": [baseAc(`13 + ${HALF_UP}`, "13 + half level, rounded up", {
      description: "<p>Base Armor Class of 13 plus half level, rounded up. For the companion's hit dice, enter them as the Max HP Modifier on the Features tab.</p>",
    })],
    "Whirling Evasion": [baseAc(`13 + ${HALF_UP}`, "13 + half level, rounded up")],
    "Sanctified Ward": [{
      name: "Committed: immune to Shock, +4 Armor Class and saves",
      changes: [
        ["system.bonus.shockImmune", OVERRIDE, "true"],
        ["system.bonus.ac", ADD, 4],
        ["system.tweak.modifiers.physicalSave", ADD, 4],
        ["system.tweak.modifiers.evasionSave", ADD, 4],
        ["system.tweak.modifiers.mentalSave", ADD, 4],
        ["system.tweak.modifiers.luckSave", ADD, 4],
      ],
      description: "<p>Applies while Effort is committed to this art: immune to Shock, +4 Armor Class and +4 on every saving throw. The art ends when you take a hostile action; release the Effort then, or switch this off.</p>",
      whileCommitted: true,
    }],
    "Mob Justice": [{
      ...shockImmune,
      name: "Active: immune to Shock",
      description: `<p>Switch this on while in melee with at least two foes after Committing Effort: their missed attacks do no Shock. It switches off at the end of the scene. The art also bars Swarm Attacks against you, which the card does not know; leave Swarm Attack unset when attacking this character. ${SHOCK_CARD}</p>`,
      untilSceneEnd: true,
      disabled: true,
    }],
    "Piercing Strike": [{
      ...shockAc10,
      name: "Active: Shock treats AC as 10",
      description: `<p>Switch this on when attacking the chosen target with your favored weapon, and off for other targets and weapons: your Shock lands on a miss whatever its Armor Class. It switches off at the end of the scene. ${SHOCK_CARD}</p>`,
      untilSceneEnd: true,
      disabled: true,
    }],
    "Armor of God": [{
      name: "Committed: Armor Class 15 + half level",
      changes: [["system.baseAc", UPGRADE, `15 + ${HALF_DOWN}`]],
      description: "<p>Applies while Effort is committed to this art: natural Armor Class of 15 plus half level, rounded down. The rules let shields and Dexterity modify it but not worn armor; better readied armor still replaces it on the sheet.</p>",
      whileCommitted: true,
    }],
    "Pavis of Elements": [{
      name: "Committed: Armor Class +4",
      changes: [["system.bonus.ac", ADD, 4]],
      description: "<p>Applies while Effort is committed to this art: +4 Armor Class. The rule that it cannot raise AC above 18 is not enforced.</p>",
      whileCommitted: true,
    }],
    "Code Duello": [{
      name: "Scene: Armor Class +4",
      changes: [["system.bonus.ac", ADD, 4]],
      description: "<p>Switches on when the art is used and off at the end of the scene: +4 Armor Class. Switch it off when the duel is disrupted (anyone else attacks you or your foe, or you attack anyone else). Rolling hit rolls twice is not handled.</p>",
      untilSceneEnd: true,
      onUse: true,
      disabled: true,
    }],
    "Battle Cry": [{
      name: "Scene: +1 hit, damage, Shock and saves",
      changes: combatBonus(risingBonus(4, 9), { shock: true, saves: true }),
      description: `<p>Switch this on when you are among the allies bolstered: +1 to hit, damage, Shock and saving throws, +2 from level 4 and +3 from level 9. The rules give it one round per level; it switches off at the end of the scene, so switch it off sooner by hand. ${ALLY_NOTE}</p>`,
      untilSceneEnd: true,
      disabled: true,
    }],
    "God Wills It": [{
      name: "Scene: +1 hit, damage and Shock",
      changes: combatBonus(risingBonus(5, 10), { shock: true }),
      description: `<p>Switch this on when you are among the allies blessed: +1 to hit, damage and Shock, +2 from level 5 and +3 from level 10. It switches off at the end of the scene. Morale 12 is not handled. ${ALLY_NOTE}</p>`,
      untilSceneEnd: true,
      disabled: true,
    }],
    "Warform": [{
      name: "Active: melee hit +2",
      changes: [["system.bonus.hit.melee", ADD, 2]],
      description: "<p>Switch this on while in the shape with this trait: +2 to hit with melee attacks. The form's own hit bonus is not handled.</p>",
      disabled: true,
    }],
    "Feral Prowess": options(["str", "dex", "con"], 1, {
      description: `<p>Switch on the attribute this form improves, while in the form. ${CAP}</p>`,
    }),
    "Sculptor’s Beauty": [mods({ cha: 1 }, {
      name: "Active: Cha +1",
      description: `<p>Switch this on while in the shape with this trait: Charisma modifier +1. ${CAP}</p>`,
      disabled: true,
    })],
    "Magebane": [{
      name: "Active: damage + half level against casters",
      changes: [
        ["system.bonus.damage.melee", ADD, HALF_UP],
        ["system.bonus.damage.ranged", ADD, HALF_UP],
        ["system.bonus.shock", ADD, HALF_UP],
      ],
      description: "<p>Switch this on when attacking a caster, and off for other targets: damage and Shock + half level, rounded up. It does not stack with Killing Blow, and damage from other sources is not rolled with it.</p>",
      disabled: true,
    }],

    // Spells
    "Shield": [{
      name: "Scene: Armor Class 15",
      changes: [["system.baseAc", UPGRADE, 15]],
      description: "<p>Switches on when the spell is cast and off at the end of the scene: base Armor Class 15. The 17 against missiles and the 2-turn duration are not handled.</p>",
      untilSceneEnd: true,
      onUse: true,
      disabled: true,
    }],
    "Bless": [{
      name: "Scene: +1 hit and damage",
      changes: combatBonus(1),
      description: `<p>Switch this on when the caster is among the allies blessed: +1 to hit and damage. It switches off at the end of the scene; the rules give it 6 turns. Morale and the reversed Blight are not handled. ${ALLY_NOTE}</p>`,
      untilSceneEnd: true,
      disabled: true,
    }],
    "Augment Mortal Vitality": [{
      name: "Scene: Physical saves + Magic skill",
      changes: [["system.tweak.modifiers.physicalSave", ADD, "max(0, @skills.magic.rank)"]],
      description: `<p>Switch this on when the necromancer targets themselves: Physical saving throws + the Magic skill. It switches off at the end of the scene. Automatic stabilizing and the once-per-scene healing are not handled. ${ALLY_NOTE}</p>`,
      untilSceneEnd: true,
      disabled: true,
    }],
    "Intrinsic Armor": [{
      name: "Active: Armor Class 14 + half level",
      changes: [["system.baseAc", UPGRADE, `14 + ${HALF_DOWN}`]],
      description: "<p>Switch this on while in a shape with this trait: base Armor Class of 14 plus half level, rounded down.</p>",
      disabled: true,
    }],
  },

  /* ------------------------------------------------------------------ */
  // Examples for effect authors (see the Formulas and References journal).
  "swnr-examples": {
    // AC 14 + Stab skill; the sheet adds Dexterity. An untrained Stab (-1) counts 0.
    "Example: Blade Guard": [baseAc("14 + max(0, @skills.stab.rank)", "14 + Stab skill")],
  },
};
