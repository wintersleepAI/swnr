/**
 * Write the active effects in pack-effects.data.mjs into the compendium sources.
 *
 * Each item named in the table gets its effects as embedded documents in its
 * YAML file under src/packs/. Run `npm run pack-compendium` afterwards to build
 * the packs. See docs/active-effects.md.
 *
 * Usage:
 *   node scripts/add-pack-effects.mjs [--dry-run] [--pack <name>] [--list]
 *
 *   --dry-run      Report what would change; write nothing.
 *   --check        Like --dry-run, but exit with an error if anything would
 *                  change. The release build runs this, so a table edited
 *                  without running the script fails the build.
 *   --pack <name>  Only this pack (e.g. awn-items).
 *   --list         Print the table as Markdown, for docs/active-effects.md.
 *
 * How it edits a file:
 *  - As text. Only the `effects:` block changes; the rest of the file, its
 *    wrapping and its line endings stay as they are, so the diff is the effects.
 *  - Effects this script wrote have ids starting with "swnrAE". On each run they
 *    are replaced by what the table says now, so re-running is a no-op and a
 *    changed table entry updates the file. An item taken out of the table loses
 *    the effects this script gave it. Effects with any other id (made by hand,
 *    or in Foundry) are kept untouched.
 *  - Effects are written in the v13 form (`changes` with a numeric `mode`),
 *    which v14 converts on load. v13 cannot read the v14 form.
 */

import { promises as fs } from "fs";
import { createHash } from "crypto";
import path from "path";
import yaml from "js-yaml";
import { PACK_EFFECTS } from "./pack-effects.data.mjs";

const ROOT = process.cwd();
const SRC = "src/packs";
const ID_PREFIX = "swnrAE";
const SYSTEM_VERSION = "2.4.1";
const MODES = { 2: "add", 4: "upgrade", 5: "override" };

/** A stable 16-character document id for one effect of one item. */
function effectId(itemId, name) {
  const hash = createHash("sha1").update(`${itemId}:${name}`).digest("base64").replace(/[^A-Za-z0-9]/g, "");
  return (ID_PREFIX + hash).slice(0, 16);
}

/** The embedded ActiveEffect source for a table entry. */
function effectSource(item, entry) {
  const id = effectId(item._id, entry.name);
  const swnr = {};
  if (entry.minLevel) swnr.minLevel = entry.minLevel;
  if (entry.whenReadied) swnr.whenReadied = true;
  if (entry.whileCommitted) swnr.whileCommitted = true;
  if (entry.untilSceneEnd) swnr.untilSceneEnd = true;
  if (entry.onUse) swnr.onUse = true;
  return {
    _id: id,
    name: entry.name,
    img: item.img ?? "icons/svg/aura.svg",
    type: "base",
    changes: entry.changes.map(([key, mode, value]) => ({ key, mode, value: String(value), priority: null })),
    disabled: Boolean(entry.disabled),
    duration: {
      startTime: null, seconds: null, combat: null, rounds: null, turns: null, startRound: null, startTurn: null,
    },
    description: entry.description ?? "",
    origin: null,
    tint: "#ffffff",
    transfer: true,
    statuses: [],
    sort: 0,
    flags: Object.keys(swnr).length ? { swnr } : {},
    _stats: {
      compendiumSource: null,
      duplicateSource: null,
      exportSource: null,
      coreVersion: "13.348",
      systemId: "swnr",
      systemVersion: SYSTEM_VERSION,
      createdTime: null,
      modifiedTime: null,
      lastModifiedBy: null,
    },
    _key: `!items.effects!${item._id}.${id}`,
  };
}

/** One effect as the lines of a YAML list item, indented under `effects:`. */
function effectLines(source) {
  const dumped = yaml.dump(source, { lineWidth: -1, quotingType: "'", noRefs: true }).trimEnd().split("\n");
  return dumped.map((line, i) => (i === 0 ? `  - ${line}` : `    ${line}`));
}

/**
 * Split a file's lines into what is before the top-level `effects` key, the
 * list items under it, and what follows.
 * @returns {{before: string[], items: string[][], after: string[]}}
 */
function splitEffects(lines) {
  const start = lines.findIndex((line) => /^effects:/.test(line));
  if (start === -1) {
    // No key at all: put the block before the document's own _key, the last line.
    let at = lines.length;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (/^_key:/.test(lines[i])) { at = i; break; }
    }
    return { before: lines.slice(0, at), items: [], after: lines.slice(at) };
  }
  let end = start + 1;
  while (end < lines.length && (lines[end] === "" || /^\s/.test(lines[end]))) end++;
  // Blank lines at the end of the block belong to what follows.
  while (end > start + 1 && lines[end - 1] === "") end--;
  const items = [];
  for (const line of lines.slice(start + 1, end)) {
    if (/^  - /.test(line)) items.push([line]);
    else if (items.length) items[items.length - 1].push(line);
  }
  return { before: lines.slice(0, start), items, after: lines.slice(end) };
}

/** Rewrite one item file. @returns {string|null} The new text, or null if unchanged. */
function applyToText(text, item, entries) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(eol);
  const { before, items, after } = splitEffects(lines);
  const kept = items.filter((item_) => !new RegExp(`^  - _id: '?${ID_PREFIX}`).test(item_[0]));
  const added = entries.map((entry) => effectLines(effectSource(item, entry)));
  const all = [...kept, ...added];
  const block = all.length ? ["effects:", ...all.flat()] : ["effects: []"];
  const next = [...before, ...block, ...after].join(eol);
  return next === text ? null : next;
}

/** Every item source in a pack, by name. */
async function readPack(pack) {
  const dir = path.join(ROOT, SRC, pack);
  const byName = new Map();
  for (const file of await fs.readdir(dir)) {
    if (!file.endsWith(".yml")) continue;
    const full = path.join(dir, file);
    const text = await fs.readFile(full, "utf8");
    const doc = yaml.load(text);
    if (!doc?._id || !doc.name) continue;
    if (!byName.has(doc.name)) byName.set(doc.name, []);
    byName.get(doc.name).push({ file: full, text, doc });
  }
  return byName;
}

function printList(packs) {
  for (const pack of packs) {
    console.log(`\n### ${pack}\n`);
    console.log("| Item | Effect | Changes | Notes |");
    console.log("|---|---|---|---|");
    for (const [name, entries] of Object.entries(PACK_EFFECTS[pack])) {
      for (const entry of entries) {
        const changes = entry.changes
          .map(([key, mode, value]) => `\`${key.replace(/^system\./, "")}\` ${MODES[mode]} \`${value}\``)
          .join("<br>");
        const notes = [
          entry.disabled ? "off until switched on" : "",
          entry.minLevel ? `needs level ${entry.minLevel}` : "",
          entry.whenReadied ? "while readied" : "",
          entry.whileCommitted ? "while Effort is committed" : "",
          entry.onUse ? "on when used" : "",
          entry.untilSceneEnd ? "off at scene end" : "",
        ].filter(Boolean).join("; ");
        console.log(`| ${name} | ${entry.name} | ${changes} | ${notes} |`);
      }
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const dryRun = check || args.includes("--dry-run");
  const packArg = args.includes("--pack") ? args[args.indexOf("--pack") + 1] : null;
  const packs = Object.keys(PACK_EFFECTS).filter((pack) => !packArg || pack === packArg);
  if (packArg && !packs.length) throw new Error(`No effects are listed for pack "${packArg}".`);
  if (args.includes("--list")) return printList(packs);

  let changed = 0;
  let unchanged = 0;
  let effects = 0;
  const problems = [];
  for (const pack of packs) {
    const byName = await readPack(pack);
    for (const [name, entries] of Object.entries(PACK_EFFECTS[pack])) {
      const matches = byName.get(name) ?? [];
      if (matches.length !== 1) {
        problems.push(`${pack}: "${name}" matches ${matches.length} items (need exactly 1)`);
        continue;
      }
      const names = entries.map((entry) => entry.name);
      if (new Set(names).size !== names.length) {
        problems.push(`${pack}: "${name}" lists two effects with the same name`);
        continue;
      }
      const { file, text, doc } = matches[0];
      const next = applyToText(text, doc, entries);
      effects += entries.length;
      if (next === null) { unchanged++; continue; }
      // The result has to parse, and carry exactly the effects asked for.
      const check = yaml.load(next);
      const written = (check.effects ?? []).filter((e) => String(e._id).startsWith(ID_PREFIX));
      if (written.length !== entries.length) {
        problems.push(`${pack}: "${name}" would end up with ${written.length} generated effects, expected ${entries.length}`);
        continue;
      }
      changed++;
      console.log(`${dryRun ? "would update" : "updated"}  ${path.relative(ROOT, file)}  (${entries.length} effect${entries.length === 1 ? "" : "s"})`);
      if (!dryRun) await fs.writeFile(file, next, "utf8");
    }

    // Items no longer in the table: take away the effects this script gave them.
    for (const [name, matches] of byName) {
      if (name in PACK_EFFECTS[pack]) continue;
      for (const { file, text, doc } of matches) {
        if (!(doc.effects ?? []).some((e) => String(e._id).startsWith(ID_PREFIX))) continue;
        const next = applyToText(text, doc, []);
        if (next === null) continue;
        changed++;
        console.log(`${dryRun ? "would clear" : "cleared"}  ${path.relative(ROOT, file)}  (not in the table)`);
        if (!dryRun) await fs.writeFile(file, next, "utf8");
      }
    }
  }
  console.log(`\n${changed} file(s) ${dryRun ? "to update" : "updated"}, ${unchanged} already current, ${effects} effect(s) in the table.`);
  if (problems.length) {
    console.error(`\n${problems.length} problem(s):\n  ` + problems.join("\n  "));
    process.exitCode = 1;
  }
  if (check && changed) {
    console.error("\nThe pack sources do not match scripts/pack-effects.data.mjs. Run `npm run add-pack-effects` and commit the result.");
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
