/**
 * Give the compendium items their icons, from the tables in pack-icons.data.mjs,
 * and keep every icon they use inside the system. Run `npm run pack-compendium`
 * afterwards.
 *
 * Usage:
 *   node scripts/pack-icons.mjs [--dry-run | --check] [--prune] [--source <dir>]
 *
 *   --dry-run  Report what would change; write nothing.
 *   --check    Like --dry-run, but exit with an error if anything would change,
 *              an image in the packs is missing from the system, or an icon in
 *              the library folder is used by nothing. The release build runs it.
 *   --prune    Delete the library icons that nothing uses any more.
 *   --source   A folder of game-icons.net SVGs, white on transparent, to copy
 *              new icons from. Default: ../icons/ffffff/transparent. Only needed
 *              when a table names an icon the system does not hold yet.
 *
 * What it does to an item in the items packs, and to each item an actor in the
 * actors packs carries:
 *   - an item named in SWAPS or PICKS gets that icon;
 *   - a faction asset of a game in CATEGORY_ASSET_GAMES gets its category's image;
 *   - a path into the game-icons-net module is pointed at the system's own copy.
 * Anything else is left as it is. Only the `img:` line of a file is rewritten.
 *
 * An icon is used from the folder that already holds it (weapons-icons, ...);
 * a new one is copied to the library folder, with the width and height that
 * token art needs (see normalize-icon-svgs.mjs).
 */

import { promises as fs, existsSync, readdirSync, readFileSync } from "fs";
import path from "path";
import { pathToFileURL } from "url";
import yaml from "js-yaml";
import { addIntrinsicSize } from "./normalize-icon-svgs.mjs";
import { SWAPS, PICKS, TWO_ARTISTS, CATEGORY_ASSET_GAMES } from "./pack-icons.data.mjs";

const ROOT = process.cwd();
const SRC = "src/packs";
const SYSTEM = "systems/swnr/";
const ICON_ROOT = "assets/icons/game-icons.net";
const LIBRARY = "library";
/** Folders an icon is looked for in, first match wins. */
const FOLDERS = ["item-icons", "weapons-icons", "animal-icons", "creature-icons", "humanoid-icons", LIBRARY];
const MODULE_PATH = /^modules\/game-icons-net\/[^/]+\/(.+)\.svg$/;
const CATEGORY_ICON = (category) => `${SYSTEM}assets/icons/hawkin/${category}.png`;
const DEFAULT_SOURCE = "../icons/ffffff/transparent";
/** The solid square the black-background variants in item-icons start with. */
const BACKGROUND = /M0 0h512v512H0z/;
const IMAGE_PATH = /systems\/swnr\/[^\s"'<>()]+?\.(?:svg|png|webp|jpe?g)/gi;

/* -------------------------------------------- */
/*  Icon names to paths                         */
/* -------------------------------------------- */

let folderIndex = null;

/** Icon name to the folder that holds it. White-on-transparent files only. */
function iconFolders() {
  if (folderIndex) {return folderIndex;}
  folderIndex = new Map();
  for (const folder of FOLDERS) {
    const dir = path.join(ROOT, ICON_ROOT, folder);
    if (!existsSync(dir)) {continue;}
    for (const file of readdirSync(dir).sort()) {
      if (!file.endsWith(".svg")) {continue;}
      const name = file.slice(0, -4);
      if (folderIndex.has(name)) {continue;}
      if (folder !== LIBRARY && BACKGROUND.test(readFileSync(path.join(dir, file), "utf8"))) {continue;}
      folderIndex.set(name, folder);
    }
  }
  return folderIndex;
}

/** The path, from the Foundry data root, of a game-icons.net icon by name. */
export function iconPath(icon) {
  const name = TWO_ARTISTS[icon] ?? icon;
  const folder = iconFolders().get(name) ?? LIBRARY;
  return `${SYSTEM}${ICON_ROOT}/${folder}/${name}.svg`;
}

/* -------------------------------------------- */
/*  The tables                                  */
/* -------------------------------------------- */

const norm = (s) => String(s ?? "").replace(/[\u2018\u2019]/g, "'").trim().toLowerCase();
const rowKey = (game, type, name) => `${game}|${type}|${norm(name)}`;

let rows = null;
function table() {
  if (rows) {return rows;}
  rows = new Map();
  for (const [list, label] of [[PICKS, "PICKS"], [SWAPS, "SWAPS"]]) {
    const seen = new Set();
    for (const row of list) {
      const [game, type, name, icon] = row;
      const key = rowKey(game, type, name);
      if (row.length !== 4 || !icon) {throw new Error(`${label}: a row needs [game, type, name, icon]: ${JSON.stringify(row)}`);}
      if (seen.has(key)) {throw new Error(`${label}: "${name}" (${game}, ${type}) is listed twice`);}
      seen.add(key);
      rows.set(key, { icon, used: false, label, row });
    }
  }
  return rows;
}

/** The table row for an item: the most exact of game and type wins. */
export function findRow(game, type, name) {
  const t = table();
  return t.get(rowKey(game, type, name)) ?? t.get(rowKey("*", type, name))
    ?? t.get(rowKey(game, "*", name)) ?? t.get(rowKey("*", "*", name)) ?? null;
}

/**
 * The image the tables give an item, or null when they name none.
 * add-builder-content.mjs calls this for the items it makes.
 */
export function packIcon(game, type, name) {
  const row = findRow(game, type, name);
  if (!row) {return null;}
  row.used = true;
  return iconPath(row.icon);
}

/** The image an item should have, given the one it has. */
function wantedImage(game, item) {
  if (item.type === "asset" && CATEGORY_ASSET_GAMES.includes(game) && item.system?.category) {
    return CATEGORY_ICON(item.system.category);
  }
  const fromTable = packIcon(game, item.type, item.name);
  if (fromTable) {return fromTable;}
  const moduleIcon = MODULE_PATH.exec(String(item.img ?? ""));
  return moduleIcon ? iconPath(moduleIcon[1]) : item.img;
}

/* -------------------------------------------- */
/*  Reading and rewriting the files             */
/* -------------------------------------------- */

async function ymlFiles(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {out.push(...(await ymlFiles(full)));}
    else if (entry.name.endsWith(".yml")) {out.push(full);}
  }
  return out.sort();
}

/**
 * The line numbers of the `img:` of each item an actor carries, in order.
 * @returns {number[]|null} null when the file's layout is not the expected one.
 */
export function embeddedImageLines(lines, count) {
  const start = lines.indexOf("items:");
  if (start === -1) {return count ? null : [];}
  let indent = null;
  const found = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^[^\s-]/.test(line)) {break;}
    const entry = /^(\s*)- /.exec(line);
    if (entry && indent === null) {indent = entry[1].length;}
    if (entry && entry[1].length === indent) {found.push(-1);}
    else if (found.length && found.at(-1) === -1 && line.startsWith(`${" ".repeat(indent + 2)}img: `)) {found[found.length - 1] = i;}
  }
  return found.length === count && !found.includes(-1) ? found : null;
}

function setImageLine(lines, index, was, next) {
  const match = /^(\s*img: )(.*)$/.exec(lines[index] ?? "");
  if (!match || match[2].trim() !== String(was)) {return false;}
  lines[index] = `${match[1]}${next}`;
  return true;
}

/* -------------------------------------------- */
/*  Main                                        */
/* -------------------------------------------- */

async function main() {
  const argv = process.argv.slice(2);
  const check = argv.includes("--check");
  const dryRun = check || argv.includes("--dry-run");
  const prune = argv.includes("--prune");
  const sourceArg = argv.indexOf("--source");
  const source = path.resolve(ROOT, sourceArg === -1 ? DEFAULT_SOURCE : argv[sourceArg + 1]);

  const problems = [];
  const changes = [];
  const wantedIcons = new Set();

  const packs = (await fs.readdir(path.join(ROOT, SRC), { withFileTypes: true }))
    .filter((e) => e.isDirectory()).map((e) => e.name).sort();

  // 1. The items, and the items the actors carry.
  for (const pack of packs.filter((p) => /-(items|actors)$/.test(p))) {
    const game = pack.split("-")[0];
    for (const file of await ymlFiles(path.join(ROOT, SRC, pack))) {
      const text = await fs.readFile(file, "utf8");
      const doc = yaml.load(text);
      const key = String(doc?._key ?? "");
      const lines = text.split("\n");
      const rel = path.relative(ROOT, file);
      let touched = 0;

      const apply = (item, lineIndex) => {
        const next = wantedImage(game, item);
        if (next?.startsWith(`${SYSTEM}${ICON_ROOT}/`)) {wantedIcons.add(next);}
        if (!next || next === item.img) {return;}
        if (!setImageLine(lines, lineIndex, item.img, next)) {
          problems.push(`${rel}: could not find the img line of "${item.name}"`);
          return;
        }
        touched++;
        changes.push(`${rel}: ${item.name}: ${path.basename(String(item.img))} -> ${path.basename(next)}`);
      };

      if (key.startsWith("!items!")) {
        apply(doc, lines.findIndex((l) => l.startsWith("img: ")));
      } else if (key.startsWith("!actors!")) {
        const items = doc.items ?? [];
        const where = embeddedImageLines(lines, items.length);
        if (!where) {
          if (items.some((it) => wantedImage(game, it) !== it.img)) {problems.push(`${rel}: the items list is not laid out as expected`);}
          continue;
        }
        items.forEach((item, i) => apply(item, where[i]));
      }
      if (touched && !dryRun) {await fs.writeFile(file, lines.join("\n"), "utf8");}
    }
  }

  // 2. Rows that matched nothing are mistakes in the tables.
  for (const row of table().values()) {
    if (!row.used) {problems.push(`${row.label}: ${JSON.stringify(row.row)} matches no item in the packs`);}
  }

  // 3. Copy in the icons that are wanted and not held yet.
  const copied = [];
  for (const wanted of [...wantedIcons].sort()) {
    const target = path.join(ROOT, wanted.slice(SYSTEM.length));
    if (existsSync(target)) {continue;}
    const from = path.join(source, path.basename(target));
    if (!existsSync(from)) {
      problems.push(`no icon "${path.basename(target)}": not in the system and not in ${path.relative(ROOT, source)}`);
      continue;
    }
    copied.push(path.relative(ROOT, target));
    if (dryRun) {continue;}
    const sized = addIntrinsicSize(await fs.readFile(from, "utf8"));
    await fs.mkdir(path.dirname(target), { recursive: true });
    if (sized.status === "patched") {await fs.writeFile(target, sized.source, "utf8");}
    else {await fs.copyFile(from, target);}
  }

  // 4. Every image the packs name is in the system, and none is in the module.
  const used = new Set();
  for (const pack of packs) {
    for (const file of await ymlFiles(path.join(ROOT, SRC, pack))) {
      const text = await fs.readFile(file, "utf8");
      const rel = path.relative(ROOT, file);
      if (!dryRun && text.includes("modules/game-icons-net/")) {problems.push(`${rel}: still names the game-icons-net module`);}
      for (const found of text.match(IMAGE_PATH) ?? []) {
        used.add(found);
        if (dryRun && copied.includes(found.slice(SYSTEM.length))) {continue;}
        if (!existsSync(path.join(ROOT, decodeURI(found.slice(SYSTEM.length))))) {problems.push(`${rel}: ${found} is not in the system`);}
      }
    }
  }

  // 5. Library icons nothing uses.
  const libraryDir = path.join(ROOT, ICON_ROOT, LIBRARY);
  const unused = [];
  if (existsSync(libraryDir)) {
    for (const file of (await fs.readdir(libraryDir)).sort()) {
      if (!file.endsWith(".svg")) {continue;}
      const full = `${SYSTEM}${ICON_ROOT}/${LIBRARY}/${file}`;
      if (used.has(full) || wantedIcons.has(full)) {continue;}
      unused.push(file);
      if (prune && !dryRun) {await fs.unlink(path.join(libraryDir, file));}
    }
  }

  const verb = dryRun ? "would be " : "";
  for (const line of changes.slice(0, check ? 20 : 40)) {console.log(`  ${line}`);}
  if (changes.length > (check ? 20 : 40)) {console.log(`  ... and ${changes.length - (check ? 20 : 40)} more`);}
  console.log(`${changes.length} image${changes.length === 1 ? "" : "s"} ${verb}changed, ${copied.length} icon${copied.length === 1 ? "" : "s"} ${verb}copied to ${ICON_ROOT}/${LIBRARY}.`);
  if (unused.length) {
    console.log(`${unused.length} library icon${unused.length === 1 ? " is" : "s are"} used by nothing${prune && !dryRun ? " and deleted" : " (--prune deletes them)"}: ${unused.slice(0, 12).join(", ")}${unused.length > 12 ? ", ..." : ""}`);
  }
  for (const problem of [...new Set(problems)].slice(0, 60)) {console.error(`PROBLEM ${problem}`);}
  if (problems.length > 60) {console.error(`... and more problems (${new Set(problems).size} in all)`);}

  const stale = changes.length || copied.length || (unused.length && !(prune && !dryRun));
  if (problems.length || (check && stale)) {
    if (check && stale && !problems.length) {console.error("The packs and pack-icons.data.mjs disagree: run `npm run pack-icons`.");}
    process.exit(1);
  }
}

// Run only as a script: add-builder-content.mjs imports packIcon from here.
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
