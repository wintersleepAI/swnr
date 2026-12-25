/**
 * Icons for the compendium items. `npm run pack-icons` writes them into the
 * pack sources and copies any new icon into assets/icons/game-icons.net/library.
 *
 * A row is [game, type, name, icon]:
 *   game  "swn", "wwn", "cwn", "awn", or "*" for every game
 *   type  the item type, or "*" for any
 *   name  the item's name, as it is in the pack
 *   icon  a game-icons.net icon name, without ".svg"
 * A row covers the item in the items pack and every copy an NPC carries. Where
 * two rows fit an item, the one that names the game, then the type, wins.
 *
 * Most items are in neither table: they keep the icon their file has. The
 * tables hold the icons chosen since, so that a choice can be changed here and
 * applied again.
 */

/** Games whose faction assets show their category's image (wealth, force, cunning). */
export const CATEGORY_ASSET_GAMES = ["swn"];

/**
 * Names game-icons.net has from two artists. Its download calls the files
 * `<name>-<artist>.svg`; this says which one a bare name means.
 */
export const TWO_ARTISTS = {
  "book-cover": "book-cover-lorc",
  "bowie-knife": "bowie-knife-lorc",
  castle: "castle-lorc",
  cauldron: "cauldron-lorc",
  clover: "clover-lorc",
  distraction: "distraction-lorc",
  drill: "drill-lorc",
  "gas-mask": "gas-mask-lorc",
  "hang-glider": "hang-glider-delapouite",
  headshot: "headshot-lorc",
  jeep: "jeep-delapouite",
  molecule: "molecule-lorc",
  ram: "ram-lorc",
  revolt: "revolt-darkzaitzev",
  rock: "rock-lorc",
  smartphone: "smartphone-delapouite",
  stopwatch: "stopwatch-lorc",
  syringe: "syringe-lorc",
  tombstone: "tombstone-lorc",
};

/** Icons changed from the ones the items first came with. */
export const SWAPS = [
  ["cwn", "item", "Boneshaker", "syringe"],
  ["swn", "item", "Instapanel", "metal-plate"],
  ["cwn", "feature", "Sniper's Eye", "dead-eye"],
  ["awn", "feature", "Ghost", "hooded-figure"],
  ["cwn", "weapon", "Heavy Pistol", "desert-eagle"],
  ["cwn", "*", "Body Blades I", "wolverine-claws"],
  ["cwn", "*", "Body Blades II", "wolverine-claws"],
  ["cwn", "weapon", "Body Weaponry", "wolverine-claws"],
  ["swn", "weapon", "D4 Weapon", "d4"],
  ["swn", "weapon", "D6 Weapon", "dice-six-faces-six"],
  ["swn", "weapon", "D8 Weapon", "dice-eight-faces-eight"],
  ["swn", "weapon", "D10 Weapon", "d10"],
  ["swn", "weapon", "D12 Weapon", "d12"],
];

/** Icons for items that had only their type's default. */
export const PICKS = [];
