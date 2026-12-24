/**
 * Ashes Without Number: what the Character Builder needs that the compendium did not
 * have. `add-builder-content.mjs` writes it into src/packs; see
 * builder-content.data.mjs for the format. Free edition only.
 *
 * The tables are the book's (p. 7-13 and 34-35); every summary and note is our own words.
 */

// The d20 order of the book's background table.
const BACKGROUNDS = [
  {
    name: "Courtesan", page: 8,
    summary: "Someone who made a living from companionship and reading people.",
    free: "Talk", quick: ["Perform", "Connect"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Physical", "+2 Mental", "Talk", "Any Skill"],
    learning: ["Talk", "Perform", "Connect", "Trade", "Sneak", "Notice", "Heal", "Any Skill"],
  },
  {
    name: "Crafter", page: 8,
    summary: "A maker or technician who builds and repairs things from whatever is on hand.",
    free: "Fix", quick: ["Trade", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Physical", "Fix", "Any Skill"],
    learning: ["Fix", "Trade", "Connect", "Notice", "Sneak", "Know", "Program", "Any Skill"],
  },
  {
    name: "Diplomat", page: 9,
    summary: "A negotiator or envoy who gets by on persuasion rather than force.",
    free: "Talk", quick: ["Lead", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Talk", "Any Skill"],
    learning: ["Lead", "Talk", "Connect", "Perform", "Know", "Sneak", "Notice", "Any Skill"],
  },
  {
    name: "Entertainer", page: 9,
    summary: "A performer whose acts, stories or shows keep spirits up.",
    free: "Perform", quick: ["Lead", "Connect"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Mental", "+2 Physical", "Perform", "Any Skill"],
    learning: ["Perform", "Lead", "Connect", "Talk", "Trade", "Sneak", "Any Combat", "Any Skill"],
  },
  {
    name: "Farmer", page: 9,
    summary: "A grower or herder who knows how to feed people with hand tools and hard work.",
    free: "Work", quick: ["Survive", "Exert"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Any Skill", "Any Skill"],
    learning: ["Any Combat", "Survive", "Work", "Notice", "Exert", "Heal", "Fix", "Any Skill"],
  },
  {
    name: "Healer", page: 9,
    summary: "A medic, nurse or folk healer who tends the sick and wounded.",
    free: "Heal", quick: ["Notice", "Know"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Mental", "+2 Mental", "Heal", "Any Skill"],
    learning: ["Heal", "Notice", "Know", "Talk", "Administer", "Connect", "Drive", "Any Skill"],
  },
  {
    name: "Hunter", page: 10,
    summary: "A tracker and game-taker at home in the wild.",
    free: "Survive", quick: ["Shoot", "Sneak"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Survive", "Any Skill"],
    learning: ["Shoot", "Survive", "Sneak", "Notice", "Drive", "Heal", "Any Combat", "Any Skill"],
  },
  {
    name: "Noble", page: 10,
    summary: "A member of the ruling or privileged class, raised to lead.",
    free: "Lead", quick: ["Notice", "Connect"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Mental", "+2 Mental", "Lead", "Any Skill"],
    learning: ["Lead", "Connect", "Notice", "Any Combat", "Trade", "Administer", "Talk", "Any Skill"],
  },
  {
    name: "Outcast", page: 10,
    summary: "Someone from the margins of society who learned to get by unseen.",
    free: "Survive", quick: ["Sneak", "Any Combat"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Physical", "+2 Mental", "Survive", "Any Skill"],
    learning: ["Any Combat", "Survive", "Sneak", "Connect", "Heal", "Exert", "Talk", "Any Skill"],
  },
  {
    name: "Priest", page: 10,
    summary: "A cleric, shaman or preacher who guides a community of believers.",
    free: "Lead", quick: ["Talk", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Lead", "Talk", "Connect", "Perform", "Know", "Heal", "Notice", "Any Skill"],
  },
  {
    name: "Raider", page: 11,
    summary: "A bandit or marauder who lived by taking from others.",
    free: "Any Combat", quick: ["Survive", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Any Combat", "Any Skill"],
    learning: ["Survive", "Notice", "Fix", "Lead", "Sneak", "Connect", "Any Combat", "Any Skill"],
  },
  {
    name: "Rider", page: 11,
    summary: "A driver, sailor, pilot or mounted traveller who moves people and cargo.",
    free: "Drive", quick: ["Any Combat", "Survive"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Drive", "Any Skill"],
    learning: ["Drive", "Any Combat", "Survive", "Notice", "Trade", "Exert", "Connect", "Any Skill"],
  },
  {
    name: "Savage", page: 12,
    summary: "A tribal or feral survivor living far from any civilisation.",
    free: "Survive", quick: ["Any Combat", "Sneak"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Survive", "Any Skill"],
    learning: ["Any Combat", "Sneak", "Survive", "Exert", "Notice", "Heal", "Survive", "Any Skill"],
  },
  {
    name: "Scavenger", page: 12,
    summary: "A salvager who finds and repurposes what others left behind.",
    free: "Notice", quick: ["Fix", "Survive"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Physical", "Notice", "Any Skill"],
    learning: ["Survive", "Drive", "Fix", "Trade", "Sneak", "Notice", "Any Combat", "Any Skill"],
  },
  {
    name: "Scholar", page: 12,
    summary: "A teacher, researcher or keeper of knowledge.",
    free: "Know", quick: ["Talk", "Administer"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Know", "Any Skill"],
    learning: ["Know", "Talk", "Administer", "Connect", "Heal", "Fix", "Program", "Any Skill"],
  },
  {
    name: "Scout", page: 12,
    summary: "A recon specialist who slips through dangerous ground and reports back.",
    free: "Sneak", quick: ["Notice", "Survive"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Physical", "Sneak", "Any Skill"],
    learning: ["Any Combat", "Sneak", "Notice", "Survive", "Connect", "Exert", "Drive", "Any Skill"],
  },
  {
    name: "Slave", page: 13,
    summary: "A forced or indebted labourer who endured and got away.",
    free: "Exert", quick: ["Sneak", "Survive"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Mental", "+2 Physical", "Exert", "Any Skill"],
    learning: ["Exert", "Sneak", "Survive", "Talk", "Heal", "Perform", "Any Combat", "Any Skill"],
  },
  {
    name: "Trader", page: 13,
    summary: "A merchant or dealer with an eye for a bargain.",
    free: "Trade", quick: ["Notice", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Physical", "Trade", "Any Skill"],
    learning: ["Trade", "Notice", "Connect", "Fix", "Talk", "Administer", "Any Combat", "Any Skill"],
  },
  {
    name: "Wanderer", page: 13,
    summary: "A drifter or lone refugee who survived the road.",
    free: "Survive", quick: ["Sneak", "Any Combat"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Physical", "+2 Mental", "Survive", "Any Skill"],
    learning: ["Any Combat", "Survive", "Sneak", "Talk", "Connect", "Notice", "Exert", "Any Skill"],
  },
  {
    name: "Warrior", page: 13,
    summary: "A professional fighter, whatever the uniform or lack of one.",
    free: "Any Combat", quick: ["Exert", "Lead"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Any Combat", "Any Skill"],
    learning: ["Any Combat", "Exert", "Lead", "Notice", "Survive", "Heal", "Drive", "Any Skill"],
  },
];

// The pack already has the nineteen skills.
const SKILLS = [];

const MAGAZINES = ["Ammo, empty magazine", 2];

// The book's two d20 tables of extra gear for a Wasteland Warrior, which a
// campaign uses one of. Each entry is { label, items }; an item is
// [item in the pack, quantity, name for the copy, location], `plain` for gear
// the pack has no item for, or `table` for a roll on one of the loot tables.
const NEAR_FUTURE = [
  { label: "A light pistol and two loaded magazines", items: [["Light Pistol"], MAGAZINES, ["Ammo, 5 rounds", 6]] },
  { label: "A camping kit with cooking tools", items: [["Camping kit"]] },
  { label: "A hand tool such as an axe or saw", items: [["Hand tool"]] },
  { label: "A plate carrier", items: [["Plate Carrier"]] },
  { label: "A crowbar", items: [["Crowbar"]] },
  { label: "A lockpicking kit", items: [["Lockpick kit"]] },
  { label: "A pair of binoculars", items: [["Binoculars"]] },
  { label: "A flashlight", items: [["Flashlight"]] },
  { label: "A rifle and two loaded magazines", items: [["Rifle"], MAGAZINES, ["Ammo, 5 rounds", 3]] },
  { label: "A pair of walkie-talkies and batteries", items: [["Radio, walkie-talkie", 2], ["Batteries, modern-day"]] },
  { label: "1d4 frag grenades", items: [["Grenade, Frag", "1d4"]] },
  { label: "A once-valuable piece of jewelry", items: [{ plain: "Jewelry, once valuable" }] },
  { label: "Protective sporting gear", items: [["Protective Sport Gear"]] },
  { label: "1d4 days of preserved rations", items: [{ plain: "Preserved rations, 1 day", quantity: "1d4" }] },
  { label: "A first aid kit", items: [["First aid kit"]] },
  { label: "A toolbox with basic hand tools", items: [["Toolkit"]] },
  { label: "A semi-auto shotgun and two magazines", items: [["Semi-Auto Shotgun"], MAGAZINES, ["Ammo, 5 rounds", 3]] },
  { label: "A spare set of batteries", items: [["Batteries, modern-day"]] },
  { label: "20 meters of nylon rope", items: [["Rope, 20m"]] },
  { label: "An item from your old profession", items: [{ plain: "Item from your old profession" }] },
];

const WANDERER = [
  { label: "A primitive bow and 20 arrows", items: [["Primitive Bow"], ["Ammo, 5 rounds", 4, "Arrows, 5"]] },
  { label: "Leather clothing", items: [["Leathers or Animal Hides"]] },
  { label: "20 rounds of ammunition", items: [["Ammo, 5 rounds", 4]] },
  { label: "A first aid kit", items: [["First aid kit"]] },
  { label: "1d6+4 units of TL2 scrap", items: [["Scrap, TL2", "1d6+4"]] },
  { label: "A camping kit with cooking tools", items: [["Camping kit"]] },
  { label: "A charged Type A energy cell", items: [["Energy cell, Type A"]] },
  { label: "An exceptionally fine set of clothing", items: [{ plain: "Clothes, exceptionally fine" }] },
  { label: "A lantern and two flasks of oil", items: [["Lantern"], ["Oil flask", 2]] },
  { label: "A suit of scrap mail", items: [["Scrap Mail"]] },
  { label: "A TL2 melee weapon of your choice", items: [{ plain: "Melee weapon of your choice (TL2)" }] },
  { label: "A sentimental token of the past", items: [{ plain: "Sentimental token" }] },
  { label: "A perpetual lighter", items: [{ plain: "Perpetual lighter (TL4)" }] },
  { label: "A toolbox with basic hand tools", items: [["Toolkit"]] },
  { label: "A random high-tech household item", items: [{ table: "High-Tech Household Goods" }] },
  { label: "A random high-tech tool or piece of hardware", items: [{ table: "High-Tech Tools & Hardware" }] },
  { label: "A random high-tech art object or personal effect", items: [{ table: "High-Tech Art & Personal Effects" }] },
  { label: "1d4+2 days of fresh rations", items: [{ plain: "Fresh rations, 1 day", quantity: "1d4+2" }] },
  { label: "20 meters of fiber rope", items: [["Rope, 20m"]] },
  { label: "A shotgun and one shell", items: [["Shotgun"], { plain: "Shotgun shell" }] },
];

// What every Wasteland Warrior carries besides.
const WARRIOR_KIT = [
  { plain: "Primitive melee weapon, or a primitive bow and 20 arrows (your choice)" },
  ["Knife"],
  ["Backpack"],
  ["Sleeping bag"],
  { plain: "Tinderbox" },
  ["Torches, 3"],
  ["Clothes, basic"],
  { plain: "Food and water, 1 day", quantity: "1d4" },
];

// The GM picks one of the book's three options for the whole campaign (p. 34).
const PACKAGES = [
  {
    name: "Hapless Innocents",
    page: 34,
    credits: 0,
    summary: "Ordinary people caught by the end of the world: each character has what its player has in their own pockets and car right now. Add those by hand.",
    items: [],
  },
  {
    name: "You Saw It Coming",
    page: 34,
    credits: 0,
    summary: "People who prepared. On top of what the Hapless Innocents have, pick four things from the list.",
    items: [],
    choose: {
      pick: 4,
      options: [
        { label: "A light pistol and two loaded magazines, if owning one is legal", items: [["Light Pistol"], MAGAZINES, ["Ammo, 5 rounds", 6]] },
        { label: "A rifle and two loaded magazines, if owning one is legal", items: [["Rifle"], MAGAZINES, ["Ammo, 5 rounds", 3]] },
        { label: "A non-military firearm of your choice and two loaded magazines, for a criminal", items: [{ plain: "Firearm of your choice (non-military)" }, MAGAZINES] },
        { label: "A knife for work or fighting", items: [["Knife"]] },
        { label: "A fully charged smartphone", items: [{ plain: "Smartphone" }] },
        { label: "Seven days of packed preserved food", items: [{ plain: "Preserved food, 1 day", quantity: 7 }] },
        { label: "A kit with cooking utensils and a small stove", items: [["Camping kit"]] },
        { label: "A well-stocked first aid kit", items: [["First aid kit"]] },
        { label: "A two-person tent", items: [["Tent"]] },
        { label: "A toolbox of hand tools", items: [["Toolkit"]] },
        { label: "A flashlight", items: [["Flashlight"]] },
        { label: "Cold weather clothing and footwear", items: [["Clothes, cold weather"]] },
        { label: "A sleeping bag", items: [["Sleeping bag"]] },
        { label: "$1,000 in small bills", items: [{ plain: "Cash, $1,000 in small bills" }] },
        { label: "A fully charged laptop computer", items: [{ plain: "Laptop computer" }] },
        { label: "A pair of walkie-talkies and batteries", items: [["Radio, walkie-talkie", 2], ["Batteries, modern-day"]] },
        { label: "A solar charger and a set of rechargeable batteries", items: [{ plain: "Solar charger and rechargeable batteries" }] },
        { label: "A portable ham radio rig and batteries", items: [["Radio, long-distance"], ["Batteries, modern-day"]] },
        { label: "A lockpicking kit", items: [["Lockpick kit"]] },
        { label: "A case of 20 disposable lighters", items: [{ plain: "Disposable lighter", quantity: 20 }] },
        { label: "A bottle of 100 water purification tablets", items: [{ plain: "Water purification tablets, bottle of 100" }] },
        { label: "One item or tool of your background", items: [{ plain: "Item or tool of your background" }] },
        { label: "An unremarkable backpack", items: [["Backpack"]] },
        { label: "A pair of binoculars", items: [["Binoculars"]] },
        { label: "A water purification device", items: [{ plain: "Water purification device" }] },
      ],
    },
  },
  {
    name: "Wasteland Warrior (Near-Future Survivor)",
    page: 35,
    credits: 0,
    summary: "A survivor in a world that fell within living memory: a basic kit, and either one pick from the table or three rolls on it.",
    items: WARRIOR_KIT,
    choose: { pick: 1, roll: 3, table: "Starting Gear: Near-Future Survivor", options: NEAR_FUTURE },
  },
  {
    name: "Wasteland Warrior (Wasteland Wanderer)",
    page: 35,
    credits: 0,
    summary: "A wanderer in a world long fallen: a basic kit, and either one pick from the table or three rolls on it.",
    items: WARRIOR_KIT,
    choose: { pick: 1, roll: 3, table: "Starting Gear: Wasteland Wanderer", options: WANDERER },
  },
];

const MUTATIONS = "Mutations are bought with mutation points on the Rolls step, or picked here for three points each.";

const FLAGS = {
  Educated: { skills: ["Any Skill"] },
  Focused: { foci: [""] },
  "Systemic Immunity": { foci: ["Natural Immunity", "Natural Immunity"] },
  Faceless: { foci: ["Gray Man", "Gray Man"] },
  Mutant: {
    powers: [MUTATIONS],
    note: "Once the mutation points are spent, one attribute with a modifier of -1 or better takes -1 to it: switch on that one of the Edge's effects.",
  },
  "Mutation Acceleration": { powers: ["Two more mutation points."] },
  // It is the character's only starting Edge (an Underdog still takes one more).
  "Forged By Fire": {
    edges: -1,
    note: "Takes the place of both starting Edges: the others come one each at levels 2, 3 and 4, and the usual one at level 5.",
  },
  Prodigy: { note: "Choose the attribute it sets to 18 (not Constitution): switch on that one of its effects." },
  "Hardened Genetics": { note: "Choose the attribute whose modifier rises by 1: switch on that one of its effects." },
  // Foci whose bonus skill the description does not name in the usual words.
  Specialist: { skills: ["Any Non-Combat"] },
  "Ratfolk Origin Focus": { skills: ["Sneak"] },
  "Unstable Mutant": { powers: ["One random positive mutation: roll Positive Mutations on the Rolls step."] },
};

const FOLDER_FLAGS = {};

export default {
  game: "awn",
  book: "Ashes Without Number",
  items: "awn-items",
  tables: "awn-roll-tables",
  skillFolder: "Skills",
  skillSource: "AWN",
  backgrounds: BACKGROUNDS,
  skills: SKILLS,
  packages: PACKAGES,
  flags: FLAGS,
  folderFlags: FOLDER_FLAGS,
};
