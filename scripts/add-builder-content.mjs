/**
 * Write the Character Builder's compendium content (builder-content.data.mjs)
 * into the sources under src/packs/: backgrounds with their Growth and Learning
 * tables, the skills a pack lacks, equipment packages, and `flags.swnr.builder`
 * on the classes, Edges, Foci and folders that need it. Run
 * `npm run organize-packs` and `npm run pack-compendium` afterwards.
 *
 * Usage:
 *   node scripts/add-builder-content.mjs [--dry-run | --check]
 *
 *   --dry-run  Report what would change; write nothing.
 *   --check    Like --dry-run, but exit with an error if anything would change.
 *              The release build runs it.
 *
 * The script owns every document whose id starts "swnrCB": one taken out of
 * the data is deleted. It also owns `flags.swnr.builder` on the features,
 * skills and folders of the packs it lists: an item taken out of the table
 * loses the flag. Only the `flags:` block of an existing file is rewritten.
 */

import { promises as fs } from "fs";
import { createHash } from "crypto";
import path from "path";
import yaml from "js-yaml";
import { GAMES } from "./builder-content.data.mjs";
import { parseEntry } from "../module/helpers/builder/rules.mjs";
import { packIcon } from "./pack-icons.mjs";

const ROOT = process.cwd();
const SRC = "src/packs";
const ID_PREFIX = "swnrCB";
const ICONS = "systems/swnr/assets/icons/game-icons.net/item-icons";
const TABLE_COLOR = "#2e3b4e";

/** `_stats` for a document this script makes. Fixed, so a re-run changes nothing. */
const STATS = {
  compendiumSource: null,
  duplicateSource: null,
  exportSource: null,
  coreVersion: "13.346",
  systemId: "swnr",
  systemVersion: "2.5.0",
  createdTime: null,
  modifiedTime: null,
  lastModifiedBy: null,
};

function stableId(...parts) {
  const hash = createHash("sha1").update(parts.join(":")).digest("base64").replace(/[^A-Za-z0-9]/g, "");
  return (ID_PREFIX + hash).slice(0, 16);
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function readPack(pack) {
  const dir = path.join(ROOT, SRC, pack);
  const docs = [];
  for (const name of await fs.readdir(dir)) {
    if (!name.endsWith(".yml")) {continue;}
    const file = path.join(dir, name);
    const text = await fs.readFile(file, "utf8");
    const doc = yaml.load(text);
    if (doc) {docs.push({ file, text, doc });}
  }
  return docs;
}

const isFolder = (doc) => String(doc._key ?? "").startsWith("!folders");
const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
function sortKeys(v) {
  if (Array.isArray(v)) {return v.map(sortKeys);}
  if (!isObject(v)) {return v;}
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
}
const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));

/** The file text with its top-level `flags:` block replaced. */
function withFlags(text, flags) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^flags:/.test(l));
  const block = yaml.dump({ flags }, { lineWidth: -1 }).trimEnd().split("\n");
  if (start < 0) {return text.replace(/\n*$/, "\n") + block.join("\n") + "\n";}
  let end = start + 1;
  while (end < lines.length && (lines[end] === "" || /^\s/.test(lines[end]))) {end++;}
  while (end > start + 1 && lines[end - 1] === "") {end--;}
  lines.splice(start, end - start, ...block);
  return lines.join("\n");
}

/* -------------------------------------------- */
/*  Documents                                   */
/* -------------------------------------------- */

function folderDoc(id, name, type, parent, color = null) {
  return {
    name, type, color, _id: id, description: "", folder: parent, sorting: "a", sort: 0, flags: {},
    _stats: { ...STATS }, _key: `!folders!${id}`,
  };
}

/** The icon pack-icons.data.mjs gives an item this script makes, or the default for its kind. */
function iconFor(game, type, name, fallback) {
  return packIcon(game.items.split("-")[0], type, name) ?? `${ICONS}/${fallback}`;
}

function itemBase(id, name, type, img, folder, system, flags = {}) {
  return {
    name, type, _id: id, img, folder, system, effects: [], sort: 0, ownership: { default: 0 }, flags,
    _stats: { ...STATS }, _key: `!items!${id}`,
  };
}

function backgroundDoc(game, bg, id, folder, tableIds) {
  const tableUuid = (key) => `Compendium.swnr.${game.tables}.RollTable.${tableIds[key]}`;
  const description = [
    `<p>${esc(bg.summary)}</p>`,
    `<p><strong>Free skill:</strong> ${esc(bg.free)}. <strong>Quick skills:</strong> ${esc(bg.quick.join(", "))}.</p>`,
    `<p>Instead of the quick skills, pick two skills from @UUID[${tableUuid("learning")}]{Learning}, or roll three times split between @UUID[${tableUuid("growth")}]{Growth} and Learning. The Character Builder does this from the tables.</p>`,
    `<p>Source: <em>${esc(game.book)}</em>, p. ${bg.page}.</p>`,
  ].join("");
  const system = {
    description,
    favorite: false,
    level: null,
    type: "background",
    advancement: {
      ab: "", hitDie: "", saves: "", arts: "", spellLevel: "",
      saveBonus: { physical: "", evasion: "", mental: "", luck: "" },
    },
    poolsGranted: [],
  };
  const flags = {
    swnr: {
      background: {
        freeSkill: bg.free,
        quickSkills: bg.quick,
        growth: tableUuid("growth"),
        learning: tableUuid("learning"),
      },
    },
  };
  const name = `Background: ${bg.name}`;
  return itemBase(id, name, "feature", iconFor(game, "feature", name, "book.svg"), folder, system, flags);
}

function skillDoc(game, skill, id, folder) {
  const system = {
    description: `<p>${esc(skill.summary)}</p>`,
    favorite: false,
    rank: -1,
    defaultStat: "ask",
    pool: "ask",
    source: game.skillSource,
    remember: { use: false, modifier: 0 },
    stats: "dex",
  };
  return itemBase(id, skill.name, "skill", iconFor(game, "skill", skill.name, "book-white.svg"), folder, system);
}

function tableResult(tableId, index, data, span = 1) {
  const id = stableId(tableId, "result", index).replace(ID_PREFIX, "swnrCr");
  return {
    type: data.uuid ? "document" : "text",
    weight: span,
    range: [index * span + 1, (index + 1) * span],
    drawn: false,
    _id: id,
    img: "icons/svg/d20-black.svg",
    flags: {},
    _stats: { ...STATS },
    name: data.uuid ? data.text : "",
    description: data.uuid ? "" : data.text,
    ...(data.uuid ? { documentUuid: data.uuid } : {}),
    _key: `!tables.results!${tableId}.${id}`,
  };
}

/** A table with one result per entry, each covering `span` faces of its die. */
function tableDoc(id, name, folder, description, results, { span = 1, flags = {} } = {}) {
  return {
    name,
    img: "icons/svg/d20-grey.svg",
    description,
    results: results.map((r, i) => tableResult(id, i, r, span)),
    formula: `1d${results.length * span}`,
    replacement: true,
    displayRoll: true,
    folder,
    sort: 0,
    ownership: { default: 0 },
    flags,
    _id: id,
    _stats: { ...STATS },
    _key: `!tables!${id}`,
  };
}

/* -------------------------------------------- */
/*  One game                                    */
/* -------------------------------------------- */

async function buildGame(game, report) {
  const { problems } = report;
  const items = await readPack(game.items);
  const tables = await readPack(game.tables);
  const wantItems = new Map();
  const wantTables = new Map();
  const where = (pack, name, id) => path.join(ROOT, SRC, pack, `${name.replace(/[^A-Za-z0-9]/g, "_")}_${id}.yml`);

  const topFolder = (name) => {
    const found = items.filter((d) => isFolder(d.doc) && d.doc.name === name && !d.doc.folder);
    if (found.length !== 1) {problems.push(`${game.items}: expected one top-level folder "${name}", found ${found.length}`);}
    return found[0]?.doc._id ?? null;
  };
  const characterOptions = topFolder("Character Options");
  const equipment = topFolder("Equipment");

  // The skills the game has, for checking what the tables name.
  const excludedFolders = new Set(items.filter((d) => isFolder(d.doc) && game.folderFlags[d.doc.name]?.exclude).map((d) => d.doc._id));
  const skillNames = new Set([
    ...items.filter((d) => d.doc.type === "skill" && !excludedFolders.has(d.doc.folder) && !String(d.doc._id).startsWith(ID_PREFIX)).map((d) => d.doc.name),
    ...game.skills.map((s) => s.name),
  ]);
  const checkEntry = (text, whereFrom) => {
    const entry = parseEntry(text);
    if (!entry) {return problems.push(`${game.game}: ${whereFrom} has a blank entry`);}
    if (entry.kind !== "skill") {return;}
    for (const name of entry.pick === "fixed" ? [entry.skill] : (entry.skills ?? [])) {
      if (!skillNames.has(name)) {problems.push(`${game.game}: ${whereFrom} names "${name}", which is not one of the game's skills`);}
    }
  };

  // 1. Skills.
  if (game.skills.length) {
    let folder = items.find((d) => isFolder(d.doc) && d.doc.name === game.skillFolder && !String(d.doc._id).startsWith(ID_PREFIX))?.doc._id;
    if (!folder) {
      folder = stableId(game.items, "folder", game.skillFolder);
      wantItems.set(folder, folderDoc(folder, game.skillFolder, "Item", characterOptions));
    }
    for (const skill of game.skills) {
      const id = stableId(game.items, "skill", skill.name);
      wantItems.set(id, skillDoc(game, skill, id, folder));
    }
  }

  // 2. Backgrounds and their tables.
  const bgFolder = stableId(game.items, "folder", "Backgrounds");
  wantItems.set(bgFolder, folderDoc(bgFolder, "Backgrounds", "Item", characterOptions));
  const creation = stableId(game.tables, "folder", "Character Creation");
  wantTables.set(creation, folderDoc(creation, "Character Creation", "RollTable", null, TABLE_COLOR));
  const bgTables = stableId(game.tables, "folder", "Background Tables");
  wantTables.set(bgTables, folderDoc(bgTables, "Background Tables", "RollTable", creation));
  const backgroundResults = [];
  for (const bg of game.backgrounds) {
    if (bg.growth.length !== 6 || bg.learning.length !== 8) {problems.push(`${game.game}: background "${bg.name}" needs 6 Growth and 8 Learning entries`);}
    for (const text of [bg.free, ...bg.quick, ...bg.growth, ...bg.learning]) {checkEntry(text, `background "${bg.name}"`);}
    const id = stableId(game.items, "background", bg.name);
    const tableIds = {
      growth: stableId(game.tables, "growth", bg.name),
      learning: stableId(game.tables, "learning", bg.name),
    };
    wantItems.set(id, backgroundDoc(game, bg, id, bgFolder, tableIds));
    const link = `@UUID[Compendium.swnr.${game.items}.Item.${id}]{${bg.name}}`;
    for (const [key, label] of [["growth", "Growth"], ["learning", "Learning"]]) {
      wantTables.set(tableIds[key], tableDoc(
        tableIds[key], `${bg.name} - ${label}`, bgTables,
        `<p>The ${label} table of the ${link} background, <em>${esc(game.book)}</em> p. ${bg.page}. The Character Builder rolls on it.</p>`,
        bg[key].map((text) => ({ text })),
      ));
    }
    backgroundResults.push({ text: bg.name, uuid: `Compendium.swnr.${game.items}.Item.${id}` });
  }
  const bgTableId = `${ID_PREFIX}bgTable${game.game.toUpperCase()}`;
  wantTables.set(bgTableId, tableDoc(
    bgTableId, "Backgrounds", creation,
    `<p>A random background, <em>${esc(game.book)}</em>. The Character Builder's Roll a background button uses this table.</p>`,
    backgroundResults,
  ));

  // 2b. Name tables, for the builder's Name step and for naming anyone else.
  if (game.names?.length) {
    const folder = stableId(game.tables, "folder", "Names");
    wantTables.set(folder, folderDoc(folder, "Names", "RollTable", null, TABLE_COLOR));
    for (const set of game.names) {
      const lists = [["male", "Male Names", "first"], ["female", "Female Names", "first"], ["surnames", "Surnames", "last"]];
      for (const [key, label, part] of lists) {
        if (set[key].length !== 25) {problems.push(`${game.game}: ${set.culture} ${label} needs 25 names, has ${set[key].length}`);}
        const id = stableId(game.tables, "names", set.culture, key);
        wantTables.set(id, tableDoc(
          id, `${set.culture} - ${label}`, folder,
          `<p>${esc(set.culture)} ${label.toLowerCase()}, from the name generators of <em>${esc(game.book)}</em>. The Character Builder's Name step rolls on it.</p>`,
          set[key].map((text) => ({ text })),
          { span: 4, flags: { swnr: { builder: { names: part } } } },
        ));
      }
    }
  }

  // 3. Equipment packages.
  const byName = (name) => items.filter((d) => ["item", "weapon", "armor"].includes(d.doc.type) && d.doc.name === name && !d.doc.flags?.swnr?.package);
  const tableByName = (name) => [...tables.map((d) => d.doc), ...wantTables.values()].filter((d) => !isFolder(d) && d.name === name);
  const packageEntry = (entry, whereFrom) => {
    if (Array.isArray(entry)) {
      const [name, quantity = 1, rename = null, location = null] = entry;
      const found = byName(name);
      if (found.length !== 1) {problems.push(`${game.items}: ${whereFrom} lists "${name}", which matches ${found.length} items`); return null;}
      const out = { uuid: `Compendium.swnr.${game.items}.Item.${found[0].doc._id}`, quantity };
      if (rename) {out.name = rename;}
      if (location) {out.location = location;}
      return { out, label: rename ?? name };
    }
    if (entry.table) {
      const found = tableByName(entry.table);
      if (found.length !== 1) {problems.push(`${game.tables}: ${whereFrom} rolls on "${entry.table}", which matches ${found.length} tables`); return null;}
      return { out: { table: `Compendium.swnr.${game.tables}.RollTable.${found[0]._id}`, quantity: entry.quantity ?? 1 }, label: `a roll on ${entry.table}` };
    }
    return { out: { name: entry.plain, quantity: entry.quantity ?? 1 }, label: entry.plain };
  };
  const line = ({ out, label }) => (out.quantity === 1 ? esc(label) : `${esc(out.quantity)} × ${esc(label)}`);

  if (game.packages.length) {
    const pkgFolder = stableId(game.items, "folder", "Equipment Packages");
    wantItems.set(pkgFolder, folderDoc(pkgFolder, "Equipment Packages", "Item", equipment));
    for (const pkg of game.packages) {
      const id = stableId(game.items, "package", pkg.name);
      const fixed = pkg.items.map((e) => packageEntry(e, `package "${pkg.name}"`)).filter(Boolean);
      const data = { credits: pkg.credits ?? 0, items: fixed.map((e) => e.out) };
      const parts = [`<p>${esc(pkg.summary ?? "A starting equipment package.")}</p>`];
      if (fixed.length) {parts.push(`<ul>${fixed.map((e) => `<li>${line(e)}</li>`).join("")}</ul>`);}
      if (pkg.credits) {parts.push(`<p>It also comes with ${pkg.credits} in the game's money.</p>`);}
      if (pkg.choose) {
        const options = pkg.choose.options.map((option) => ({
          label: option.label,
          items: option.items.map((e) => packageEntry(e, `package "${pkg.name}"`)).filter(Boolean).map((e) => e.out),
        }));
        data.choose = { pick: pkg.choose.pick ?? 0, roll: pkg.choose.roll ?? 0, options };
        const how = [];
        if (pkg.choose.pick) {how.push(`pick ${pkg.choose.pick}`);}
        if (pkg.choose.roll) {how.push(`roll ${pkg.choose.roll} times`);}
        parts.push(`<p>Then ${how.join(", or ")}:</p><ol>${options.map((o) => `<li>${esc(o.label)}</li>`).join("")}</ol>`);
        if (pkg.choose.table) {
          const tableId = stableId(game.tables, "table", pkg.choose.table);
          const gear = stableId(game.tables, "folder", "Starting Gear");
          wantTables.set(gear, folderDoc(gear, "Starting Gear", "RollTable", creation));
          wantTables.set(tableId, tableDoc(
            tableId, pkg.choose.table, gear,
            `<p>Extra starting gear for the @UUID[Compendium.swnr.${game.items}.Item.${id}]{${pkg.name}} equipment package, <em>${esc(game.book)}</em> p. ${pkg.page}. The Character Builder rolls on it and adds the items.</p>`,
            options.map((o) => ({ text: o.label })),
          ));
          data.choose.table = `Compendium.swnr.${game.tables}.RollTable.${tableId}`;
        }
      }
      parts.push("<p>The Character Builder adds the contents to a new character. Dropped on a character sheet, a package unpacks what it always holds.</p>");
      parts.push(`<p>Source: <em>${esc(game.book)}</em>, p. ${pkg.page}.</p>`);
      const system = {
        description: parts.join(""),
        favorite: false,
        quantity: 1,
        bundle: { bundled: false, amount: null },
        encumbrance: 0,
        cost: 0,
        tl: null,
        location: "stowed",
        quality: "stock",
        noEncReadied: false,
        container: { isContainer: false, isOpen: true, capacity: { max: 0, value: 0 } },
        containerId: "",
        roll: { diceNum: null, diceSize: null, diceBonus: null },
        formula: "",
        uses: { max: 1, value: 1, emptyQuantity: 0, consumable: "none", ammo: "none", keepEmpty: true },
      };
      const name = `Package: ${pkg.name}`;
      wantItems.set(id, itemBase(id, name, "item", iconFor(game, "item", name, "wooden-crate.svg"), pkgFolder, system, { swnr: { package: data } }));
    }
  }

  // 4. Write what is wanted, delete what no longer is.
  for (const [pack, docs, wanted] of [[game.items, items, wantItems], [game.tables, tables, wantTables]]) {
    for (const next of wanted.values()) {
      const clash = docs.find((d) => d.doc.name === next.name && d.doc._id !== next._id && !isFolder(d.doc) && !isFolder(next) && d.doc.type === next.type);
      if (clash) {problems.push(`${pack}: "${next.name}" would share its name with an existing ${clash.doc.type ?? "document"}`);}
      const existing = docs.find((d) => d.doc._id === next._id);
      if (existing && same(existing.doc, next)) {continue;}
      const file = existing?.file ?? where(pack, next.name, next._id);
      report.change(existing ? "update" : "create", file);
      if (!report.dryRun) {await fs.writeFile(file, yaml.dump(next, { lineWidth: 100 }), "utf8");}
    }
    for (const d of docs) {
      const id = String(d.doc._id);
      if (!id.startsWith(ID_PREFIX) || wanted.has(id)) {continue;}
      report.change("delete", d.file, "no longer in the data");
      if (!report.dryRun) {await fs.unlink(d.file);}
    }
  }

  // 5. flags.swnr.builder on what was there already.
  const seen = new Set();
  for (const d of items) {
    if (String(d.doc._id).startsWith(ID_PREFIX)) {continue;}
    const folder = isFolder(d.doc);
    if (!folder && !["feature", "skill"].includes(d.doc.type)) {continue;}
    const want = (folder ? game.folderFlags : game.flags)[d.doc.name];
    if (want) {seen.add(`${folder ? "folder" : "item"}:${d.doc.name}`);}
    const flags = structuredClone(d.doc.flags ?? {});
    const swnr = { ...(flags.swnr ?? {}) };
    if (want) {swnr.builder = want;} else {delete swnr.builder;}
    if (Object.keys(swnr).length) {flags.swnr = swnr;} else {delete flags.swnr;}
    if (same(flags, d.doc.flags ?? {})) {continue;}
    report.change("update", d.file, want ? "builder flags" : "builder flags removed");
    const next = withFlags(d.text, flags);
    const parsed = yaml.load(next);
    if (!same(parsed.flags ?? {}, flags) || parsed.name !== d.doc.name || parsed._id !== d.doc._id) {
      problems.push(`${game.items}: rewriting the flags of "${d.doc.name}" would damage its file`);
      continue;
    }
    if (!report.dryRun) {await fs.writeFile(d.file, next, "utf8");}
  }
  for (const name of Object.keys(game.flags)) {
    if (!seen.has(`item:${name}`)) {problems.push(`${game.items}: flags name "${name}", which is no feature or skill in the pack`);}
  }
  for (const name of Object.keys(game.folderFlags)) {
    if (!seen.has(`folder:${name}`)) {problems.push(`${game.items}: folder flags name "${name}", which is no folder in the pack`);}
  }

  report.counts.backgrounds += game.backgrounds.length;
  report.counts.packages += game.packages.length;
  report.counts.skills += game.skills.length;
  report.counts.tables += [...wantTables.values()].filter((d) => !isFolder(d)).length;
}

async function main() {
  const check = process.argv.includes("--check");
  const dryRun = check || process.argv.includes("--dry-run");
  const DONE = { create: "created", update: "updated", delete: "deleted" };
  const report = {
    dryRun,
    problems: [],
    changed: 0,
    counts: { backgrounds: 0, packages: 0, skills: 0, tables: 0 },
    change(verb, file, note = "") {
      this.changed++;
      console.log(`${dryRun ? `would ${verb}` : DONE[verb]}  ${path.relative(ROOT, file)}${note ? `  (${note})` : ""}`);
    },
  };
  for (const game of GAMES) {await buildGame(game, report);}

  const c = report.counts;
  console.log(`\n${report.changed} file(s) ${dryRun ? "to change" : "changed"}: ${c.backgrounds} backgrounds, ${c.tables} tables, ${c.packages} packages and ${c.skills} skills in the data.`);
  if (report.problems.length) {
    console.error(`\n${report.problems.length} problem(s):\n  ` + report.problems.join("\n  "));
    process.exitCode = 1;
  }
  if (check && report.changed) {
    console.error("\nThe pack sources do not match scripts/builder-content.data.mjs. Run `npm run add-builder-content` and commit the result.");
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
