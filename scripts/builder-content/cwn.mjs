/**
 * Cities Without Number: what the Character Builder needs that the compendium did not
 * have. `add-builder-content.mjs` writes it into src/packs; see
 * builder-content.data.mjs for the format. Free edition only.
 *
 * The tables are the book's (p. 7-13 and 25); every summary and note is our own words.
 */

// The d20 order of the book's background table.
const BACKGROUNDS = [
  {
    name: "Bum", page: 8,
    summary: "Someone who lived rough on the street and learned to get by with nothing.",
    free: "Survive", quick: ["Connect", "Sneak"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Survive", "Any Skill"],
    learning: ["Any Combat", "Survive", "Connect", "Sneak", "Notice", "Talk", "Fix", "Trade"],
  },
  {
    name: "Bureaucrat", page: 8,
    summary: "A former functionary of a city government office who knows how the paperwork machine runs.",
    free: "Administer", quick: ["Know", "Talk"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Administer", "Any Skill"],
    learning: ["Administer", "Know", "Talk", "Program", "Lead", "Trade", "Notice", "Any Skill"],
  },
  {
    name: "Clergy", page: 9,
    summary: "A priest or lay minister of one of the era's many faiths, official or otherwise.",
    free: "Lead", quick: ["Talk", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Lead", "Talk", "Connect", "Perform", "Know", "Heal", "Notice", "Any Skill"],
  },
  {
    name: "Coder", page: 9,
    summary: "A working programmer, whether freelance, self-taught or a low-rung corporate hire.",
    free: "Program", quick: ["Administer", "Fix"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Program", "Any Skill"],
    learning: ["Program", "Administer", "Fix", "Talk", "Connect", "Know", "Notice", "Any Skill"],
  },
  {
    name: "Corp Security", page: 9,
    summary: "Ex-corporate guard who knows how security teams think and can never go back.",
    free: "Any Combat", quick: ["Notice", "Exert"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Any Combat", "Any Skill"],
    learning: ["Any Combat", "Administer", "Connect", "Notice", "Exert", "Heal", "Sneak", "Lead"],
  },
  {
    name: "Corper", page: 9,
    summary: "A one-time salaried megacorp employee now cast out of that sheltered world.",
    free: "Work", quick: ["Talk", "Connect"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Physical", "+2 Mental", "Any Skill", "Any Skill"],
    learning: ["Work", "Talk", "Connect", "Any Combat", "Notice", "Sneak", "Fix", "Any Skill"],
  },
  {
    name: "Criminal", page: 10,
    summary: "A career lawbreaker such as a thief, con artist or enforcer.",
    free: "Sneak", quick: ["Notice", "Connect"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Physical", "+2 Mental", "Sneak", "Any Skill"],
    learning: ["Any Combat", "Sneak", "Notice", "Connect", "Talk", "Survive", "Exert", "Lead"],
  },
  {
    name: "Doctor", page: 10,
    summary: "A trained medic, from a hospital, a private clinic or a back-alley practice.",
    free: "Heal", quick: ["Notice", "Know"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Mental", "+2 Mental", "Heal", "Any Skill"],
    learning: ["Heal", "Notice", "Know", "Talk", "Administer", "Connect", "Fix", "Any Skill"],
  },
  {
    name: "Drone Jockey", page: 10,
    summary: "A remote pilot who ran armed or surveillance drones for a corp, gang or local boss.",
    free: "Drive", quick: ["Fix", "Shoot"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Drive", "Any Skill"],
    learning: ["Drive", "Fix", "Shoot", "Notice", "Sneak", "Exert", "Program", "Any Skill"],
  },
  {
    name: "Ganger", page: 10,
    summary: "A former foot soldier of a street gang who has parted ways with the old crew.",
    free: "Any Combat", quick: ["Connect", "Survive"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Any Combat", "Any Skill"],
    learning: ["Any Combat", "Connect", "Survive", "Notice", "Sneak", "Talk", "Fix", "Any Skill"],
  },
  {
    name: "Laborer", page: 11,
    summary: "A manual worker who took whatever day jobs were going.",
    free: "Exert", quick: ["Work", "Fix"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Exert", "Any Skill"],
    learning: ["Exert", "Work", "Sneak", "Trade", "Survive", "Fix", "Any Combat", "Any Skill"],
  },
  {
    name: "Law Enforcement", page: 11,
    summary: "A former city police officer, whether patrol, investigation or desk duty.",
    free: "Administer", quick: ["Any Combat", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Administer", "Any Skill"],
    learning: ["Administer", "Any Combat", "Notice", "Sneak", "Talk", "Connect", "Heal", "Any Skill"],
  },
  {
    name: "Manager", page: 12,
    summary: "A supervisor who kept a team or small organisation running for a corp, subsidiary or co-op.",
    free: "Administer", quick: ["Talk", "Trade"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Administer", "Any Skill"],
    learning: ["Administer", "Talk", "Trade", "Connect", "Notice", "Lead", "Program", "Any Skill"],
  },
  {
    name: "Outlander", page: 12,
    summary: "Someone raised or living in the wastes between cities rather than in a megaplex.",
    free: "Survive", quick: ["Drive", "Any Combat"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Physical", "Survive", "Any Skill"],
    learning: ["Survive", "Drive", "Fix", "Trade", "Sneak", "Connect", "Any Combat", "Any Skill"],
  },
  {
    name: "Performer", page: 12,
    summary: "An entertainer or artist who scraped a living from an audience.",
    free: "Perform", quick: ["Lead", "Connect"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Mental", "+2 Physical", "Perform", "Any Skill"],
    learning: ["Perform", "Lead", "Connect", "Talk", "Trade", "Sneak", "Any Combat", "Any Skill"],
  },
  {
    name: "Soldier", page: 12,
    summary: "A veteran of a national army or a corporate military unit.",
    free: "Any Combat", quick: ["Exert", "Lead"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Physical", "Any Combat", "Any Skill"],
    learning: ["Any Combat", "Exert", "Lead", "Notice", "Survive", "Heal", "Administer", "Any Skill"],
  },
  {
    name: "Spy", page: 13,
    summary: "A mole or covert agent who gathered secrets for a gang, corp or government and was then dropped.",
    free: "Sneak", quick: ["Notice", "Talk"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Mental", "+2 Physical", "Sneak", "Any Skill"],
    learning: ["Sneak", "Notice", "Talk", "Connect", "Program", "Exert", "Any Combat", "Any Skill"],
  },
  {
    name: "Trader", page: 13,
    summary: "A small merchant, stallholder or peddler whose business fell apart.",
    free: "Trade", quick: ["Notice", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Physical", "Trade", "Any Skill"],
    learning: ["Trade", "Notice", "Connect", "Fix", "Talk", "Administer", "Any Combat", "Any Skill"],
  },
  {
    name: "Streetwalker", page: 13,
    summary: "A sex worker or paid companion with a practised hand at reading and persuading people.",
    free: "Talk", quick: ["Perform", "Connect"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+2 Physical", "+2 Mental", "Talk", "Any Skill"],
    learning: ["Talk", "Perform", "Connect", "Trade", "Sneak", "Notice", "Heal", "Any Skill"],
  },
  {
    name: "Technician", page: 13,
    summary: "A repair tech who mends, rebuilds and unlocks hardware for a shop, a subsidiary or for favours.",
    free: "Fix", quick: ["Program", "Exert"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Mental", "+2 Mental", "Fix", "Any Skill"],
    learning: ["Fix", "Program", "Exert", "Trade", "Notice", "Connect", "Drive", "Any Skill"],
  },
];

// The pack had no skills.
const SKILLS = [
  { name: "Administer", summary: "Running an organisation, paperwork, law and dealing with bureaucracies and corporate structures." },
  { name: "Connect", summary: "Finding the right people, knowing where to get things, and familiarity with other cultures and languages." },
  { name: "Drive", summary: "Operating and doing basic upkeep on ground vehicles, boats, aircraft and drones." },
  { name: "Exert", summary: "Trained athletics such as running, climbing, swimming, lifting and throwing." },
  { name: "Fix", summary: "Building, repairing and identifying devices of any kind." },
  { name: "Heal", summary: "Medicine and psychological care, including installing and maintaining cyberware." },
  { name: "Know", summary: "Academic and scientific knowledge, history and obscure facts." },
  { name: "Lead", summary: "Getting others to follow, commanding in a fight and keeping up morale and discipline." },
  { name: "Notice", summary: "Spotting what is out of place, searching, detecting ambushes and reading people's moods." },
  { name: "Perform", summary: "Singing, acting, dancing, oratory and other performance." },
  { name: "Program", summary: "Using, programming and hacking computers and communications gear." },
  { name: "Punch", summary: "Fighting unarmed." },
  { name: "Shoot", summary: "Attacking with ranged weapons, from thrown weapons and bows to guns and artillery." },
  { name: "Sneak", summary: "Stealth, disguise, sleight of hand and physically defeating locks and security." },
  { name: "Stab", summary: "Fighting with melee weapons, and throwing them." },
  { name: "Survive", summary: "Getting by in hard places, either on the streets or out in the wilds." },
  { name: "Talk", summary: "Persuading, charming or deceiving someone in conversation." },
  { name: "Trade", summary: "Buying and selling, finding hard-to-get goods, handling customs and running a business." },
  { name: "Work", summary: "A catch-all for one chosen profession not covered by another skill." },
];

// [item in the pack, quantity, name for the copy, location]. `plain` is a
// piece of gear the pack has no item for.
const PACKAGES = [
  {
    name: "Gunslinger", page: 25, credits: 0,
    items: [
      ["Heavy Pistol"],
      ["Ammunition Magazine", 3],
      ["Ammunition (Round)", 24],
      ["Armored Clothing"],
      ["Knife"],
      ["Smartphone,basic"],
      ["Trauma Patch"],
    ],
  },
  {
    name: "Face", page: 25, credits: 125,
    items: [
      ["Light Pistol"],
      ["Ammunition Magazine", 3],
      ["Ammunition (Round)", 45],
      ["Reinforced Clothing"],
      ["Knife"],
      ["Smartphone,basic"],
      ["Clothing,fashionable"],
    ],
  },
  {
    name: "Badlander", page: 25, credits: 0,
    items: [
      ["Rifle"],
      ["Ammunition Magazine", 3],
      ["Ammunition (Round)", 18],
      ["Clothing,ordinary"],
      ["Knife"],
      ["Trauma Patch"],
      ["Kit,Survival"],
      ["Military ration (1 day)", 3],
    ],
  },
  {
    name: "Medic", page: 25, credits: 50,
    items: [
      ["Light Pistol"],
      ["Ammunition Magazine", 3],
      ["Ammunition (Round)", 45],
      ["Clothing,ordinary"],
      ["Kit,Cyberdoc"],
      ["Trauma Patch", 3],
      ["Lurch", 6],
      ["Smartphone,basic"],
    ],
  },
  {
    name: "Tech", page: 25, credits: 50,
    items: [
      ["Light Pistol"],
      ["Ammunition Magazine", 3],
      ["Ammunition (Round)", 45],
      ["Clothing,ordinary"],
      ["Knife"],
      ["Kit,Basic Tools"],
      ["Lockpicks"],
      ["Smartphone,basic"],
    ],
  },
  {
    name: "Hacker", page: 25, credits: 50,
    items: [
      ["Light Pistol"],
      ["Ammunition Magazine", 3],
      ["Ammunition (Round)", 45],
      ["Clothing,ordinary"],
      // The pack has no cyberdecks (they are actors), so this is a stand-in to replace.
      { plain: "Scrap cyberdeck" },
      ["VR crown,cheap"],
      ["Smartphone,basic"],
    ],
  },
];

const FLAGS = {
  // The deluxe edition's magic Edges.
  Graced: { free: false },
  Spellcaster: { free: false },
  Summoner: { free: false },
  Educated: { skills: ["Any Skill"] },
  Focused: { foci: [""] },
  "Voice of the People": {
    foci: ["Pop Idol", "Pop Idol"],
    note: "Add one more Friend among your Contacts, someone tied to your art.",
  },
  Hacker: {
    note: "Starts with a Cranial Jack installed, a scrap cyberdeck and eight program elements of your choice: add them from the compendium.",
  },
  Wired: {
    note: "Starts with up to $200,000 of cyberware, installed and maintained free for two months: add it from the compendium. Its System Strain cannot be more than your Constitution.",
  },
  Prodigy: { note: "Choose the attribute it sets to 18 (not Constitution): switch on that one of its effects." },
  // Foci whose bonus skill the description does not name in the usual words.
  "Ace Driver": { skills: ["Drive"], note: "Starts with vehicles worth up to $5,000 in all." },
  "Pop Idol": { skills: ["Perform"] },
  Roamer: { skills: ["Survive", "Drive"], note: "Starts with vehicles worth up to $5,000 in all." },
  Specialist: { skills: ["Any Non-Combat"] },
  "Drone Pilot": { note: "Starts with a Remote Control Unit installed and drones worth up to $1,000 in all." },
  Cyberdoc: { note: "Starts with a cyberdoc kit." },
  "Expert Programmer": { note: "Starts with three more program elements of your choice." },
  "All Natural": { note: "Choose the attribute whose modifier rises by 1." },
};

const FOLDER_FLAGS = {};

export default {
  game: "cwn",
  book: "Cities Without Number",
  items: "cwn-items",
  tables: "cwn-roll-tables",
  skillFolder: "Skills",
  skillSource: "CWN",
  backgrounds: BACKGROUNDS,
  skills: SKILLS,
  packages: PACKAGES,
  flags: FLAGS,
  folderFlags: FOLDER_FLAGS,
};
