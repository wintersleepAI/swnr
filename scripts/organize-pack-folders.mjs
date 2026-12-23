/**
 * Arrange the folders inside the system's compendium packs (src/packs) the same
 * way in every game, and colour them from one palette.
 *
 *   npm run organize-packs              apply
 *   npm run organize-packs -- --dry-run say what would change
 *
 * The rules, all applied by this script:
 *   - Packs are nested like the WWN ones: Character Options (with Classes
 *     inside it), Equipment and so on at the top, with Cyberware, Programs,
 *     Vehicle Items, Mutations and Assets beside them where a game has them. LAYOUT below lists each pack's
 *     top of the tree; folders it does not list keep their place.
 *   - A folder inside a pack is never named for its game: the pack (AWN Items)
 *     and the game's pack folder already say which game it is. "AWN Armor" is
 *     "Armor", "Psychic Skills (SWN)" is "Psychic Skills".
 *   - A top-level folder takes its colour from what it holds (CATEGORY_COLORS),
 *     the same in every pack. Folders below the top have no colour of their own.
 *   - A folder with nothing in it is removed, unless KEEP_EMPTY lists it.
 *
 * Only folder documents are rewritten, plus the documents LAYOUT moves into a
 * folder. Lines are edited in place, so the unpacker's formatting is kept.
 * Files are matched by `_id`, never by `_stats`. Safe to run again: a second
 * run changes nothing.
 */
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import yaml from "js-yaml";

const SRC = "src/packs";
const DRY_RUN = process.argv.includes("--dry-run");

/** One colour per kind of content. Dark enough for light folder text (4.5:1). */
const CATEGORY_COLORS = {
  characterOptions: "#4a1a3a",
  equipment: "#3b3535",
  cyberware: "#1a2a5c",
  programs: "#1a4a4a",
  vehicleItems: "#4a3a0d",
  mutations: "#2a4a1a",
  assets: "#2f1371",
  magicItems: "#54300d",
  bestiary: "#3a2a1a",
  tags: "#1a3a4a",
  rollTables: "#2e3b4e",
};

/** Top-level folder names and the kind of content they hold. */
const NAME_CATEGORIES = {
  "character options": "characterOptions",
  equipment: "equipment",
  cyberware: "cyberware",
  programs: "programs",
  "vehicle items": "vehicleItems",
  vehicles: "vehicleItems",
  ships: "vehicleItems",
  drones: "vehicleItems",
  mutations: "mutations",
  assets: "assets",
  "magic items": "magicItems",
  bestiary: "bestiary",
  "ose bestiary": "bestiary",
  npcs: "bestiary",
};

/** What a top-level folder holds when its name does not say, by pack type. */
const TYPE_CATEGORIES = { RollTable: "rollTables", JournalEntry: "tags", Actor: "bestiary" };

/**
 * The top of each pack's tree. A node is an existing folder (`id`, optionally
 * renamed with `name`) or a new one (`name` only, given a stable id). `children`
 * are placed inside it; `docs` are document ids to file in it.
 */
const LAYOUT = {
  "swn-items": [
    { name: "Character Options", children: [
      { id: "XgOiko9RPjasD8h4" }, // Classes
      { id: "kSVqyjnjk070Af3I" }, // Features
      { id: "sPYHUjJb2geTuLHp" }, // Foci
      { id: "kwpVu6q9SLVqat1K" }, // Skills
      { id: "v8EdBOKMW9FHqvOO", name: "Psychic Powers", children: [
        { id: "VXwfMckwPSKXC4gD", name: "Biopsionics" },
        { id: "b1y9xejewpVMRdey", name: "Metapsionics" },
        { id: "J1fmkA6JJxYOdJVY", name: "Precognition" },
        { id: "mOJTfIBCxT4AY88p", name: "Telekinesis" },
        { id: "T7VK7FTps9Ubc5gw", name: "Telepathy" },
        { id: "B7XvnONYELdrJlLA", name: "Teleportation" },
      ] },
    ] },
    { name: "Equipment", children: [
      { id: "rvD6mRxUC48bljtg", name: "Ammo and Power" },
      { id: "3Dm85i0tKhFQJtw7" }, // Armor
      { id: "FEOkY4ELHNgzg4w2" }, // Communications
      { id: "A92luWXXOnWWWMUA" }, // Computing Gear
      { id: "H7LaO0abkbAji23w" }, // Field Equipment
      { id: "3qDhXaAAiQyoDWAW" }, // Pharmaceuticals
      { id: "byrj73aeo8TgSYac", name: "Tools and Medical" },
      { name: "Weapons", children: [
        { id: "wyMNmbl7yA6k0fK4" }, // Heavy
        { id: "OweUZxSfzsY4xsDh" }, // Melee
        { id: "IuHCQEm5J46mKh45" }, // Ranged
      ] },
    ] },
    { id: "7ZDHgPOCyrCRwTEX" }, // Cyberware
    { id: "DkqMiiSXiJxth1F0" }, // Vehicle Items
    { id: "b3Lxgyjj3TLLY04C" }, // Assets
  ],
  "cwn-items": [
    { name: "Character Options", children: [
      { id: "bmlxot0Gn0smSX1W" }, // Edges
      { id: "rLKHK9Ka1PgqNDEq" }, // Foci
    ] },
    { name: "Equipment", children: [
      { id: "1DNEpa4TDnK1PqoS" }, // Armor
      { id: "HG41JQWj742oQIK1" }, // Common Operator Gear
      { id: "hr4MNY8tsuBKFcr9" }, // Pharmaceuticals
      { id: "q99GFSK4LQ7hwTHy" }, // Weapons
    ] },
    { id: "Xv7hL2qR9pTZ3dAy" }, // Cyberware
    { id: "eITtPkgHvSmNYatM", name: "Programs" },
    { name: "Vehicle Items", children: [
      { id: "4ctWevVXyy54aHh0" }, // Drone Fittings
      { id: "aPPngDkp3e5tzGZ9" }, // Vehicle Fittings
      { id: "8DIMaIn7MuHyezDm" }, // Vehicle Weapons
    ] },
  ],
  "awn-items": [
    { name: "Character Options", children: [
      { id: "aSk96kWPce8B1PSE" }, // Edges
      { id: "xHzLUIafYxVoFYbk" }, // Foci
      { id: "caLidO2PdDBGlXEM" }, // Skills
    ] },
    { name: "Equipment", children: [
      { id: "or1QsGSEiDm7DWLg" }, // Armor
      { id: "i0i0YiYXXcbyfnCH" }, // Gear Mods
      { id: "Xi2zbVEv7StBQoT2" }, // High-Tech Devices
      { id: "pj1aHcnQ69ovRxPD" }, // Pharmaceuticals
      { id: "46CoCbby4mAAsP2Y" }, // Survival Gear
      { name: "Weapons", children: [
        { id: "a4prYLFd3o7qezKt" }, // Melee & Thrown Weapons
        { id: "CMNCG1MBuWy4IJK1" }, // Ranged Weapons
        { id: "sTryhJSVVl84qLEf" }, // Heavy Weaponry
        { id: "IpYCowdEEYki0c21" }, // High-Tech Weapons
      ] },
    ] },
    { id: "BClE1ClDqSzQiD0a" }, // Mutations
    { id: "ym7IotXvYyxBP9vG", name: "Vehicle Items" },
  ],
  "wwn-items": [
    { id: "wDNMYiHPBeEQDbdW", children: [ // Character Options
      { id: "ZWo7sCX1KB8x1SC8" }, // Classes
      { id: "TjHGVPKLz7sFUD6A" }, // Features
      { id: "XpfSdfJBDfjFSauP" }, // Foci
      { id: "qxBl7uHLaKwQr1Ih" }, // Spells
      { id: "1QSf6od5nEmDkbXu" }, // Arts
      { id: "Oa54k573WAw15y2A" }, // OSE Spells
    ] },
    { id: "DHFDWQ2jajwSwlOS" }, // Equipment
    { id: "U6Ba9ZBZzYyRWuru" }, // Magic Items
    { id: "S49e8FcOEsIjDzK3" }, // Assets
  ],
  "awn-actors": [
    { name: "Bestiary", children: [
      { id: "aXyT5lWRQ32I7FvH" }, // Animals
      { id: "mGtKDEaZMdwkNIKr" }, // Beastfolk
      { id: "5lR9SPVdXfMdppvQ" }, // Cyborgs
      { id: "POMobXZu8qAn9k1I" }, // Humans
      { id: "aZT47KvtCR0ei0rp" }, // Mutant Animals
      { id: "2VjnYTYBokSJyj6U" }, // Mutant Humanoids
      { id: "lUeJ7tuwDhSnk7q6" }, // Robots
      { id: "PHynPhjg62GPyC0c" }, // Zombies
    ] },
    { id: "5C8hQFVu9q5IFmHe" }, // Vehicles
  ],
  "cwn-actors": [
    { id: "1MnMOlCpFjrZIhXu", name: "NPCs" },
    { id: "xYnsd7k6HMrMYdEk", name: "Drones" },
  ],
  "cwn-roll-tables": [
    { id: "Kaj67bsHMHUR6kI2", name: "Roll Tables" },
    { name: "Injuries", docs: ["CwnMajorInjury01"] },
  ],
  "awn-roll-tables": [
    { name: "Injuries", docs: ["AwnMajorInjury01"] },
  ],
};

/** Packs whose folders are left alone: documentation is flat on purpose. */
const SKIP = new Set(["swnr-documentation", "swnr-examples"]);

/**
 * Empty folders kept on purpose. The WWN book's Blighted, Demihuman and
 * Imperator creatures and its elixir items are not in the WWN system's packs to
 * import from (elixirs are rolled on the Enchanted Elixirs tables), so these
 * wait for content entered by hand.
 */
const KEEP_EMPTY = new Set([
  "gR1DY79p6VaO4j8P", // wwn-actors: Blighted
  "WfRSMS0FjPbuYgnd", // wwn-actors: Demihumans
  "jxJnAIvDJIe7tx9R", // wwn-actors: Imperators
  "PObv95qGHkFTxnVt", // wwn-items: Elixirs
]);

/** A folder name without its game: "AWN Armor" → "Armor". */
function stripGame(name) {
  return name
    .replace(/^(awn|cwn|swn|wwn)\s+/i, "")
    .replace(/\s*\((awn|cwn|swn|wwn)\)$/i, "")
    .trim();
}

/** A stable 16-character id for a new folder. */
function stableId(pack, pathName) {
  const hash = crypto.createHash("sha256").update(`swnr-folder:${pack}:${pathName}`).digest();
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from(hash.subarray(0, 16), (b) => chars[b % chars.length]).join("");
}

/** A YAML scalar as the unpacker writes it. */
const scalar = (value) => yaml.dump(value, { lineWidth: -1, quotingType: "'" }).trimEnd();

/** Set a top-level key in YAML text, adding it at the end if it is missing. */
function setKey(text, key, value) {
  const line = `${key}: ${scalar(value)}`;
  const re = new RegExp(`^${key}:.*$`, "m");
  if (re.test(text)) return text.replace(re, line);
  return `${text.trimEnd()}\n${line}\n`;
}

async function walk(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else if (entry.name.endsWith(".yml")) out.push(full);
  }
  return out;
}

async function organizePack(pack, changes) {
  const dir = path.join(SRC, pack);
  const folders = new Map();
  const docs = new Map();
  for (const file of await walk(dir)) {
    const text = await fs.readFile(file, "utf8");
    const data = yaml.load(text);
    if (!data?._id) continue;
    const entry = { file, text, data, dirty: false };
    if (String(data._key ?? "").startsWith("!folders!")) folders.set(data._id, entry);
    else docs.set(data._id, entry);
  }
  if (!folders.size && !LAYOUT[pack]) return;

  const folderFiles = [...folders.values()].map((f) => path.basename(f.file));
  const prefix = folderFiles.some((n) => n.startsWith("folders_")) ? "folders_" : "";
  const types = new Set([...folders.values()].map((f) => f.data.type));
  const type = types.size === 1 ? [...types][0] : { "-items": "Item", "-actors": "Actor" }[pack.slice(pack.lastIndexOf("-"))] ?? [...types][0];

  const want = new Map(); // id -> { name, folder, sort }
  const set = (id, props) => want.set(id, { ...(want.get(id) ?? {}), ...props });

  // Every folder: its own name without the game.
  for (const [id, f] of folders) set(id, { name: stripGame(f.data.name) });

  // The layout: parents, new folders, renames, documents filed.
  const place = (nodes, parent, trail) => {
    nodes.forEach((node, index) => {
      let id = node.id;
      if (id && !folders.has(id)) throw new Error(`${pack}: folder ${id} not found`);
      const name = node.name ?? stripGame(folders.get(id).data.name);
      if (!id) {
        id = stableId(pack, [...trail, name].join("/"));
        if (!folders.has(id)) {
          const text = yaml.dump({
            name, type, folder: null, color: null, sorting: "a", _id: id, description: "", sort: 0, flags: {},
            _stats: {
              compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: "13.351",
              systemId: "swnr", systemVersion: "2.5.0", createdTime: null, modifiedTime: null, lastModifiedBy: null,
            },
            _key: `!folders!${id}`,
          }, { lineWidth: -1, quotingType: "'" });
          folders.set(id, { file: null, text, data: yaml.load(text), dirty: true, created: true });
          changes.push(`${pack}: + folder "${[...trail, name].join(" / ")}" [${id}]`);
        }
      }
      set(id, { name, folder: parent, sort: (index + 1) * 100000 });
      for (const docId of node.docs ?? []) {
        const doc = docs.get(docId);
        if (!doc) throw new Error(`${pack}: document ${docId} not found`);
        if ((doc.data.folder ?? null) !== id) {
          doc.text = setKey(doc.text, "folder", id);
          doc.data.folder = id;
          doc.dirty = true;
          changes.push(`${pack}: file "${doc.data.name}" in "${name}"`);
        }
      }
      if (node.children) place(node.children, id, [...trail, name]);
    });
  };
  place(LAYOUT[pack] ?? [], null, []);

  // Resolve parents (layout first, else as stored) and drop empty folders.
  const parentOf = (id) => (want.get(id)?.folder !== undefined ? want.get(id).folder : folders.get(id).data.folder ?? null);
  const holds = new Map();
  for (const doc of docs.values()) {
    for (let id = doc.data.folder ?? null; id; id = parentOf(id)) holds.set(id, true);
  }
  for (const id of KEEP_EMPTY) {
    if (!folders.has(id)) continue;
    for (let f = id; f; f = parentOf(f)) holds.set(f, true);
  }
  for (const [id, f] of folders) {
    if (holds.get(id)) continue;
    f.removed = true;
    changes.push(`${pack}: - empty folder "${f.data.name}" [${id}]`);
  }

  // Colours: top-level folders by what they hold, the rest none.
  for (const [id, f] of folders) {
    if (f.removed) continue;
    const w = want.get(id);
    const parent = parentOf(id);
    let color = null;
    if (!parent) {
      const category = NAME_CATEGORIES[w.name.toLowerCase()]
        ?? (/tags$/i.test(w.name) ? "tags" : TYPE_CATEGORIES[f.data.type]);
      if (!category) throw new Error(`${pack}: no colour for top-level folder "${w.name}"; add it to NAME_CATEGORIES`);
      color = CATEGORY_COLORS[category];
    }
    const next = { name: w.name, folder: parent, color, sort: w.sort ?? f.data.sort ?? 0 };
    for (const [key, value] of Object.entries(next)) {
      if ((f.data[key] ?? null) === value && new RegExp(`^${key}:`, "m").test(f.text)) continue;
      if (key === "sort" && w.sort === undefined) continue;
      if (!f.created) changes.push(`${pack}: "${f.data.name}" ${key} ${JSON.stringify(f.data[key] ?? null)} → ${JSON.stringify(value)}`);
      f.text = setKey(f.text, key, value);
      f.data[key] = value;
      f.dirty = true;
    }
  }

  if (DRY_RUN) return;
  for (const [id, f] of folders) {
    if (f.removed) {
      if (f.file) await fs.unlink(f.file);
      continue;
    }
    const fileName = `${prefix}${f.data.name.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")}_${id}.yml`;
    const target = path.join(f.file ? path.dirname(f.file) : dir, fileName);
    // Written in place, then renamed: on a case-insensitive disk (macOS) a
    // name that differs only in case is the same file, and writing the new
    // name and unlinking the old would delete it.
    if (f.dirty) await fs.writeFile(f.file ?? target, f.text);
    if (f.file && f.file !== target) await fs.rename(f.file, target);
  }
  for (const doc of docs.values()) if (doc.dirty) await fs.writeFile(doc.file, doc.text);
}

const changes = [];
for (const pack of (await fs.readdir(SRC, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
  if (SKIP.has(pack)) continue;
  await organizePack(pack, changes);
}
for (const line of changes) console.log(line);
console.log(`${changes.length} change(s)${DRY_RUN ? " (dry run: nothing written)" : ""}.`);
