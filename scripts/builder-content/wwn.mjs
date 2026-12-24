/**
 * Worlds Without Number: what the Character Builder needs that the compendium did not
 * have. `add-builder-content.mjs` writes it into src/packs; see
 * builder-content.data.mjs for the format. Free edition only.
 *
 * The tables are the book's (p. 11-17 and 29); every summary and note is our own words.
 */

// The d20 order of the book's background table.
const BACKGROUNDS = [
  {
    name: "Artisan", page: 12,
    summary: "A maker of goods, from village smith or carpenter to guild craftsman.",
    free: "Craft", quick: ["Trade", "Connect"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Connect", "Convince", "Craft", "Craft", "Exert", "Know", "Notice", "Trade"],
  },
  {
    name: "Barbarian", page: 12,
    summary: "Someone raised among a rough, isolated people who knows how to live without comforts.",
    free: "Survive", quick: ["Any Combat", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Any Combat", "Connect", "Exert", "Lead", "Notice", "Punch", "Sneak", "Survive"],
  },
  {
    name: "Carter", page: 13,
    summary: "A hauler of goods or messages along dangerous overland routes.",
    free: "Ride", quick: ["Connect", "Any Combat"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Any Combat", "Connect", "Craft", "Exert", "Notice", "Ride", "Survive", "Trade"],
  },
  {
    name: "Courtesan", page: 13,
    summary: "A professional companion, whether a street worker or a refined entertainer of the wealthy.",
    free: "Perform", quick: ["Notice", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Physical", "Connect", "Any Skill"],
    learning: ["Any Combat", "Connect", "Convince", "Exert", "Notice", "Perform", "Survive", "Trade"],
  },
  {
    name: "Criminal", page: 13,
    summary: "A career lawbreaker such as a thief, swindler or burglar.",
    free: "Sneak", quick: ["Connect", "Convince"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Any Combat", "Connect", "Convince", "Exert", "Notice", "Sneak", "Trade"],
  },
  {
    name: "Hunter", page: 13,
    summary: "A tracker, trapper, poacher or gamekeeper who lives by taking game.",
    free: "Shoot", quick: ["Survive", "Sneak"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Any Combat", "Exert", "Heal", "Notice", "Ride", "Shoot", "Sneak", "Survive"],
  },
  {
    name: "Laborer", page: 14,
    summary: "An urban day-worker doing hard, poorly paid manual jobs.",
    free: "Work", quick: ["Connect", "Exert"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+1 Any Stat", "+1 Any Stat", "Exert", "Any Skill"],
    learning: ["Administer", "Any Skill", "Connect", "Convince", "Craft", "Exert", "Ride", "Work"],
  },
  {
    name: "Merchant", page: 14,
    summary: "A trader, anywhere from a travelling peddler to a wealthy dealer.",
    free: "Trade", quick: ["Convince", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Any Combat", "Connect", "Convince", "Craft", "Know", "Notice", "Trade"],
  },
  {
    name: "Noble", page: 14,
    summary: "A member of the ruling class who has lost or left their place but kept the upbringing.",
    free: "Lead", quick: ["Connect", "Administer"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Any Combat", "Connect", "Convince", "Know", "Lead", "Notice", "Ride"],
  },
  {
    name: "Nomad", page: 14,
    summary: "One of a wandering people who travel constantly with their herds or wagons.",
    free: "Ride", quick: ["Survive", "Any Combat"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Any Combat", "Connect", "Exert", "Lead", "Notice", "Ride", "Survive", "Trade"],
  },
  {
    name: "Peasant", page: 15,
    summary: "A rural farmhand used to toil, scarcity and making do.",
    free: "Exert", quick: ["Sneak", "Survive"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Exert", "Any Skill"],
    learning: ["Connect", "Exert", "Craft", "Notice", "Sneak", "Survive", "Trade", "Work"],
  },
  {
    name: "Performer", page: 15,
    summary: "An entertainer such as a singer, dancer, actor or poet who lives by pleasing an audience.",
    free: "Perform", quick: ["Convince", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Physical", "Connect", "Any Skill"],
    learning: ["Any Combat", "Connect", "Exert", "Notice", "Perform", "Perform", "Sneak", "Convince"],
  },
  {
    name: "Physician", page: 16,
    summary: "A healer, whether a schooled town doctor or a village herbalist.",
    free: "Heal", quick: ["Know", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Connect", "Craft", "Heal", "Know", "Notice", "Convince", "Trade"],
  },
  {
    name: "Priest", page: 16,
    summary: "A cleric, monk or nun who serves a faith as teacher or ritualist.",
    free: "Pray", quick: ["Convince", "Know"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Connect", "Know", "Lead", "Heal", "Convince", "Pray", "Pray"],
  },
  {
    name: "Sailor", page: 16,
    summary: "A crew member of a sea or river vessel, from deckhand to captain.",
    free: "Sail", quick: ["Exert", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Any Combat", "Connect", "Craft", "Exert", "Heal", "Notice", "Perform", "Sail"],
  },
  {
    name: "Scholar", page: 16,
    summary: "A person of learning who has spent their life in study.",
    free: "Know", quick: ["Heal", "Administer"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Heal", "Craft", "Know", "Notice", "Perform", "Pray", "Convince"],
  },
  {
    name: "Slave", page: 17,
    summary: "Someone held in bondage, or who escaped it, in a household, mine or workshop.",
    free: "Sneak", quick: ["Survive", "Exert"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Administer", "Any Combat", "Any Skill", "Convince", "Exert", "Sneak", "Survive", "Work"],
  },
  {
    name: "Soldier", page: 17,
    summary: "A professional fighter such as a mercenary, militiaman, guard or raider.",
    free: "Any Combat", quick: ["Exert", "Survive"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Exert", "Any Skill"],
    learning: ["Any Combat", "Any Combat", "Exert", "Lead", "Notice", "Ride", "Sneak", "Survive"],
  },
  {
    name: "Thug", page: 17,
    summary: "A freelance tough such as a street ruffian, bandit or local enforcer.",
    free: "Any Combat", quick: ["Convince", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Physical", "Connect", "Any Skill"],
    learning: ["Any Combat", "Any Combat", "Connect", "Convince", "Exert", "Notice", "Sneak", "Survive"],
  },
  {
    name: "Wanderer", page: 17,
    summary: "A homeless traveller or exile who roams for reasons of their own.",
    free: "Survive", quick: ["Sneak", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Any Combat", "Connect", "Notice", "Perform", "Ride", "Sneak", "Survive", "Work"],
  },
];

// The pack had no skills of its own.
const SKILLS = [
  { name: "Administer", summary: "Running organisations, handling paperwork and logistics, and spotting bad staff." },
  { name: "Connect", summary: "Knowing or finding the right people and calling on contacts and groups for help." },
  { name: "Convince", summary: "Getting a listener to believe that what you tell them is true." },
  { name: "Craft", summary: "Making and repairing goods suited to the character's trade and society." },
  { name: "Exert", summary: "Athletics: running, climbing, swimming, jumping, throwing and long physical labour." },
  { name: "Heal", summary: "Medicine: treating injury, illness and poison and stabilising the dying." },
  { name: "Know", summary: "Academic learning such as history, geography and the natural sciences." },
  { name: "Lead", summary: "Inspiring and managing followers and keeping them loyal under pressure." },
  { name: "Magic", summary: "Casting and analysing magic and knowing occult lore; purely scholarly for non-casters." },
  { name: "Notice", summary: "Spotting hidden things, small details, ambushes and other people's moods." },
  { name: "Perform", summary: "Entertaining an audience and composing music, plays or other works." },
  { name: "Pray", summary: "Conducting religious rites and knowing faiths, their symbols and their hierarchies." },
  { name: "Punch", summary: "Fighting unarmed or with natural weapons." },
  { name: "Ride", summary: "Riding animals, driving carts and looking after mounts and land vehicles." },
  { name: "Sail", summary: "Crewing, navigating and repairing ships and boats." },
  { name: "Shoot", summary: "Using bows, crossbows and other ranged weapons, and thrown weapons." },
  { name: "Sneak", summary: "Stealth, disguise, pickpocketing, lockpicking and defeating traps and security." },
  { name: "Stab", summary: "Fighting with melee weapons, and thrown weapons." },
  { name: "Survive", summary: "Living in the wild: hunting, finding the way, shelter and avoiding natural hazards." },
  { name: "Trade", summary: "Buying and selling for profit, valuing goods and dealing with merchants and black markets." },
  { name: "Work", summary: "A catch-all for an ordinary profession with no skill of its own, such as farmer or lawyer." },
];

// [item in the pack, quantity, name for the copy, location]. `plain` is a
// piece of gear the pack has no item for.
const PACKAGES = [
  {
    name: "Adventuring Peasant", page: 29, credits: 0,
    items: [
      ["War Shirt"],
      ["Shield, Large"],
      ["Spear, Light"],
      ["Dagger"],
      ["Backpack"],
      ["Rations, 1 week"],
      { plain: "Mule" },
      ["Cart, 1-horse"],
      ["Tinder Box"],
      ["Torch", 3],
    ],
  },
  {
    name: "Ranger or Archer", page: 29, credits: 20,
    items: [
      ["Buff Coat"],
      ["Bow, Large"],
      ["Arrows"],
      ["Dagger"],
      ["Axe, Hand"],
      ["Backpack"],
      ["Cooking Utensils"],
      ["Rations, 1 week"],
      ["Waterskin, 1 gallon"],
      ["Tinder Box"],
      ["Torch", 3],
    ],
  },
  {
    name: "Armored Warrior", page: 29, credits: 0,
    items: [
      ["Pieced Armor"],
      ["Shield, Large"],
      ["Sword, Short"],
      ["Dagger"],
      ["Backpack"],
      ["Tinder Box"],
      ["Torch", 3],
    ],
  },
  {
    name: "Roguish Wanderer", page: 29, credits: 0,
    items: [
      ["Buff Coat"],
      ["Shield, Small"],
      ["Sword, Short"],
      ["Throwing Blade", 5],
      ["Backpack"],
      ["Rations, 1 week"],
      ["Waterskin, 1 gallon"],
      ["Tinder Box"],
      ["Torch", 3],
      ["Grappling Hook"],
      ["Rope, 50'"],
    ],
  },
  {
    name: "Gentry Wayfarer", page: 29, credits: 20,
    items: [
      ["Buff Coat"],
      ["Shield, Small"],
      ["Sword, Short"],
      ["Backpack"],
      ["Rations, 1 week"],
      ["Waterskin, 1 gallon"],
      ["Clothes, fine"],
      ["Writing Kit"],
      ["Paper, sheet", 20],
    ],
  },
  {
    name: "Mage, Healer, or Scholar", page: 29, credits: 80,
    items: [
      ["Dagger", 2],
      ["Staff"],
      ["Backpack"],
      ["Lantern"],
      ["Tinder Box"],
      ["Oil, one pint", 2],
      ["Writing Kit"],
      ["Paper, sheet", 20],
      ["Rations, 1 week"],
      ["Waterskin, 1 gallon"],
      ["Healer's Pouch"],
    ],
  },
];

const COMBAT = "a combat Focus";
const NONCOMBAT = "a non-combat Focus";
// Classes from the deluxe edition and the Atlas of the Latter Earth: offered
// only with "beyond the free rules" ticked. All are partial classes.
const BEYOND = { free: false, partial: true };

const FLAGS = {
  "Class: Full Warrior": { foci: [COMBAT] },
  "Class: Partial Warrior": { partial: true, foci: [COMBAT] },
  "Class: Full Expert": { foci: [NONCOMBAT] },
  "Class: Partial Expert": { partial: true, foci: [NONCOMBAT] },
  "Class: Full High Mage": {
    skills: ["Magic"],
    powers: ["Four first-level spells from the High Magic list.", "Two High Mage arts."],
  },
  "Class: Partial High Mage": {
    partial: true,
    skills: ["Magic"],
    powers: ["Two first-level spells from the High Magic list.", "One High Mage art."],
  },
  "Class: Full Elementalist": {
    skills: ["Magic"],
    powers: [
      "Four first-level spells from the High Magic or Elementalist lists.",
      "Elemental Resilience and Elemental Sparks, and one more Elementalist art.",
    ],
  },
  "Class: Partial Elementalist": {
    partial: true,
    skills: ["Magic"],
    powers: [
      "Two first-level spells from the High Magic or Elementalist lists.",
      "Elemental Resilience and Elemental Sparks, and one more Elementalist art.",
    ],
  },
  "Class: Full Necromancer": {
    skills: ["Magic"],
    powers: ["Four first-level spells from the High Magic or Necromancer lists.", "One Necromancer art."],
  },
  "Class: Partial Necromancer": {
    partial: true,
    skills: ["Magic"],
    powers: ["Two first-level spells from the High Magic or Necromancer lists.", "One Necromancer art."],
  },
  "Class: Healer": { partial: true, skills: ["Heal"], powers: ["Healing Touch, and one more Healer art."] },
  "Class: Vowed": {
    partial: true,
    skills: ["Any Non-Combat"],
    powers: ["Martial Style, Unarmed Might and Unarmored Defense, and one more Vowed art."],
    note: "The bonus skill should suit the order (Exert, Know, Pray or Magic are usual); it also sets the Vowed's Effort.",
  },
  "Class: Accursed": BEYOND,
  "Class: Bard": BEYOND,
  "Class: Beastmaster": BEYOND,
  "Class: Blood Priest": BEYOND,
  "Class: Duelist": BEYOND,
  "Class: Mageslayer": BEYOND,
  "Class: Skinshifter": BEYOND,
  "Class: Thought Noble": BEYOND,
  "Class: Wise": BEYOND,
  "Class: Full Invoker": { free: false },
  "Class: Partial Invoker": BEYOND,
  // Class abilities and a ready-made variant, filed with the Foci.
  "Class Ability: Arcane Tradition": { exclude: true },
  "Class Ability: Killing Blow": { exclude: true },
  "Class Ability: Masterful Expertise": { exclude: true },
  "Class Ability: Quick Learner": { exclude: true },
  "Class Ability: Veteran's Luck": { exclude: true },
  "Developed Attribute (Strength)": { exclude: true },
  // Foci whose bonus skill the description does not name in the usual words.
  Polymath: { skills: ["Any Skill"] },
  Specialist: { skills: ["Any Non-Combat"] },
};

const FOLDER_FLAGS = {
  // Effort and spell slot pools filed as features, not Foci to pick.
  "Class Resources": { exclude: true },
  // Spells of another game, kept in this pack for those who mix them.
  "OSE Spells": { free: false },
};

export default {
  game: "wwn",
  book: "Worlds Without Number",
  items: "wwn-items",
  tables: "wwn-roll-tables",
  skillFolder: "Skills",
  skillSource: "WWN",
  backgrounds: BACKGROUNDS,
  skills: SKILLS,
  packages: PACKAGES,
  flags: FLAGS,
  folderFlags: FOLDER_FLAGS,
};
