/**
 * Items that compendium features, cyberware and powers give their owner, as
 * data. `add-pack-grants.mjs` writes them into the YAML sources under
 * src/packs/ as `flags.swnr.grants`, and creates the items in PACK_ITEMS. See
 * docs/granted-items.md.
 *
 * PACK_GRANTS[pack][granting item's name] is a list of grants:
 *   item      the name of the item to give, in the same pack (a weapon, armor,
 *             gear or power; an item of PACK_ITEMS counts)
 *   type      that item's type, when the name alone matches more than one
 *   when      "always" (default), "scene" or "committed" (helpers/granted-items.mjs)
 *   minLevel, maxLevel  the character levels it applies at
 *
 * PACK_ITEMS[pack] lists items to create, each copied from a template item in
 * the same pack and changed:
 *   name, template (the item copied), system (fields to change),
 *   description (HTML, our own words)
 * Created items go in the template's folder and get a stable id.
 */

/** One grant per step of a weapon that improves at levels 3, 6 and 9. */
function byLevel(names, extra = {}) {
  const steps = [[0, 2], [3, 5], [6, 8], [9, 0]];
  return names.map((item, i) => ({ item, minLevel: steps[i][0], maxLevel: steps[i][1], ...extra }));
}

const NATURAL = "<p>A natural weapon, given to its owner by the mutation of the same name.</p>";

export const PACK_ITEMS = {
  "swn-items": [
    {
      name: "Telekinetic Rifle",
      template: "Rifle",
      system: { stat: "dex", secondStat: "wis", skill: "telekinesis", tl: 4, ammo: { type: "none" } },
      description: "<p>Made by Telekinetic Armory while its Effort stays committed. It has a rifle's numbers and uses Telekinesis as its combat skill. The power lets Wisdom or Constitution modify the attack too: this one takes the better of Dexterity and Wisdom; change its attributes to use Constitution.</p>",
    },
    {
      name: "Telekinetic Blade",
      template: "Medium advanced weapon",
      system: { stat: "dex", secondStat: "wis", skill: "telekinesis", tl: 4 },
      description: "<p>Made by Telekinetic Armory while its Effort stays committed. It has a medium advanced weapon's numbers (pick another advanced weapon by changing them) and uses Telekinesis as its combat skill, with the better of Dexterity and Wisdom; change its attributes to use Constitution.</p>",
    },
  ],
  "awn-items": [
    {
      name: "Crushing Jaws (bite)",
      template: "Unarmed Attack",
      system: {
        damage: "1d12", stat: "str", secondStat: "dex", skill: "punch", skillBoostsDamage: true,
        isNonLethal: false, shock: { dmg: "0", ac: 10 }, trauma: { die: "1d8", rating: 2 },
      },
      description: NATURAL,
    },
    {
      name: "Savage Claws (attack)",
      template: "Unarmed Attack",
      system: {
        damage: "1d6 + @actor.lvl", stat: "str", secondStat: "dex", skill: "punch", skillBoostsDamage: true,
        skillBoostsShock: false, isNonLethal: false,
        shock: { dmg: "ceil(@actor.lvl / 2)", ac: 15 }, trauma: { die: "1d6", rating: 3 },
      },
      description: NATURAL,
    },
    ...[0, 1, 2, 3].map((n) => ({
      name: `Natural Projectiles (L${[1, 3, 6, 9][n]})`,
      template: "Rifle",
      system: { damage: n ? `1d10+${2 + n}` : "1d10+2", ab: String(n), ammo: { type: "none" } },
      description: "<p>A natural projectile or energy weapon, given by the Natural Projectiles mutation: a rifle's numbers, no penalty in melee, and no ammunition to track. The mutation's hit and damage bonus grows at levels 3, 6 and 9, and each step is its own item.</p>",
    })),
  ],
};

export const PACK_GRANTS = {
  "swn-items": {
    "Body Arsenal Array": [{ item: "Medium advanced weapon" }, { item: "Laser Rifle" }],
    "Telekinetic Armory": [
      { item: "Telekinetic Rifle", when: "committed" },
      { item: "Telekinetic Blade", when: "committed" },
    ],
  },
  "cwn-items": {
    "Body Blades I": [{ item: "Body Blades I", type: "weapon" }],
    "Body Blades II": [{ item: "Body Blades II", type: "weapon" }],
    "Viper Sting": [{ item: "Viper Sting", type: "weapon" }],
    "Eye Mod/Flechette Launcher": [{ item: "Eye Mod/Flechette Launcher", type: "weapon" }],
  },
  "awn-items": {
    "Crushing Jaws": [{ item: "Crushing Jaws (bite)" }],
    "Savage Claws": [{ item: "Savage Claws (attack)" }],
    "Awkward Mouth": [{ item: "Crushing Jaws", type: "power" }],
    "Natural Projectiles": byLevel(["Natural Projectiles (L1)", "Natural Projectiles (L3)", "Natural Projectiles (L6)", "Natural Projectiles (L9)"]),
  },
  "wwn-items": {
    "Accursed Blade": [
      { item: "Accursed Blade (1H) Art", when: "committed" },
      { item: "Accursed Blade (2H) Art", when: "committed" },
    ],
    "Accursed Bolt": [{ item: "Accursed Bolt", type: "weapon", when: "committed" }],
    "Elemental Blast": [{ item: "Elemental Blast", type: "weapon", when: "committed" }],
    "Natural Weaponry": byLevel(["Natural Weaponry (L1)", "Natural Weaponry (L3)", "Natural Weaponry (L6)", "Natural Weaponry (L9)"]),
    "Savage Talons": byLevel(["Savage Talons (L1)", "Savage Talons (L3)", "Savage Talons (L6)", "Savage Talons (L9)"]),
  },
};
