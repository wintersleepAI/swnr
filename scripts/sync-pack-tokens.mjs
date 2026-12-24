/**
 * Keep the prototype tokens of the actors in the system's compendium packs
 * (src/packs) in step with the actors they belong to.
 *
 *   npm run sync-pack-tokens              apply
 *   npm run sync-pack-tokens -- --dry-run say what would change
 *   npm run sync-pack-tokens -- --check   the same, and exit 1 if anything would
 *
 * The rules, all applied by this script:
 *   - A prototype token has its actor's name. An actor made in Foundry by
 *     duplicating another and renaming it keeps the first one's token name, and
 *     a token dropped from it is labelled as the wrong creature.
 *   - An NPC's token is Secret, the same as a new NPC's in a world
 *     (CONFIG.SWN.defaultDispositions), unless the stat block comes with a
 *     reaction: then it has the disposition that reaction gives
 *     (CONFIG.SWN.reactionDispositions). Other actor types are left alone.
 *
 * Lines are edited in place, so the unpacker's formatting is kept. Safe to run
 * again: a second run changes nothing.
 */
import { promises as fs } from "fs";
import path from "path";
import yaml from "js-yaml";

const SRC = "src/packs";
const CHECK = process.argv.includes("--check");
const DRY_RUN = CHECK || process.argv.includes("--dry-run");

/** CONST.TOKEN_DISPOSITIONS, which a script outside Foundry cannot read. */
const DISPOSITIONS = { SECRET: -2, HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 };
const DISPOSITION_NAMES = Object.fromEntries(Object.entries(DISPOSITIONS).map(([k, v]) => [v, k]));

/** Mirrors CONFIG.SWN.reactionDispositions (module/helpers/config.mjs). */
const REACTION_DISPOSITIONS = {
  hostile: DISPOSITIONS.HOSTILE,
  negative: DISPOSITIONS.NEUTRAL,
  neutral: DISPOSITIONS.NEUTRAL,
  positive: DISPOSITIONS.NEUTRAL,
  friendly: DISPOSITIONS.FRIENDLY,
};

const scalar = (value) => yaml.dump(value, { lineWidth: -1, quotingType: "'" }).trimEnd();

/** The disposition an actor's prototype token should have, or undefined for "as it is". */
function wantedDisposition(doc) {
  if (doc.type !== "npc") return undefined;
  return REACTION_DISPOSITIONS[doc.system?.reaction] ?? DISPOSITIONS.SECRET;
}

/**
 * Replace a top-level key of the prototypeToken block, in the text.
 * @returns {string|null} The new text, or null when the line was not found.
 */
function setTokenLine(text, key, value) {
  const lines = text.split("\n");
  const start = lines.indexOf("prototypeToken:");
  if (start === -1) return null;
  for (let i = start + 1; i < lines.length && /^(\s|$)/.test(lines[i]); i++) {
    if (!lines[i].startsWith(`  ${key}:`)) continue;
    // A value that runs over several lines is not something this script wrote
    // or expects; leave the file for a person to look at.
    if (/^\s{3,}\S/.test(lines[i + 1] ?? "") || /^  \w+: *[>|]/.test(lines[i])) return null;
    lines[i] = `  ${key}: ${scalar(value)}`;
    return lines.join("\n");
  }
  return null;
}

let changed = 0;
let failed = 0;
for (const pack of (await fs.readdir(SRC, { withFileTypes: true })).filter((d) => d.isDirectory())) {
  const dir = path.join(SRC, pack.name);
  for (const file of (await fs.readdir(dir)).filter((f) => f.endsWith(".yml")).sort()) {
    const filePath = path.join(dir, file);
    const original = await fs.readFile(filePath, "utf8");
    const doc = yaml.load(original);
    if (!doc?._key?.startsWith("!actors!") || !doc.prototypeToken) continue;

    const token = doc.prototypeToken;
    const fixes = [];
    if (token.name !== doc.name) fixes.push(["name", token.name, doc.name]);
    const disposition = wantedDisposition(doc);
    if (disposition !== undefined && token.disposition !== disposition) {
      fixes.push(["disposition", token.disposition, disposition]);
    }
    if (!fixes.length) continue;

    let text = original;
    for (const [key, , value] of fixes) text = text && setTokenLine(text, key, value);
    const result = text && yaml.load(text);
    const ok = result
      && fixes.every(([key, , value]) => result.prototypeToken[key] === value)
      // Nothing but the token lines may differ.
      && JSON.stringify({ ...result, prototypeToken: null }) === JSON.stringify({ ...doc, prototypeToken: null });
    if (!ok) {
      failed++;
      console.error(`! ${filePath}: could not rewrite the prototype token, fix it by hand`);
      continue;
    }

    changed++;
    const what = fixes.map(([key, from, to]) => (key === "disposition"
      ? `disposition ${DISPOSITION_NAMES[from] ?? from} -> ${DISPOSITION_NAMES[to]}`
      : `name ${JSON.stringify(from)} -> ${JSON.stringify(to)}`));
    console.log(`${pack.name}: ${doc.name}: ${what.join("; ")}`);
    if (!DRY_RUN) await fs.writeFile(filePath, text);
  }
}

console.log(`${changed} prototype token(s) ${DRY_RUN ? "would change" : "changed"}.`);
if (failed || (CHECK && changed)) process.exit(1);
