/**
 * Write the granted items in pack-grants.data.mjs into the compendium sources:
 * create the items of PACK_ITEMS, and set `flags.swnr.grants` on each granting
 * item. Run `npm run pack-compendium` afterwards. See docs/granted-items.md.
 *
 * Usage:
 *   node scripts/add-pack-grants.mjs [--dry-run | --check]
 *
 *   --dry-run  Report what would change; write nothing.
 *   --check    Like --dry-run, but exit with an error if anything would change.
 *              The release build runs it.
 *
 * The script owns `flags.swnr.grants` on the features, cyberware and powers of
 * the packs it lists: an item taken out of the table loses its grants. Items it
 * created have ids starting "swnrGI"; one taken out of PACK_ITEMS is deleted.
 * Only the `flags:` block of a granting item's file is rewritten.
 */

import { promises as fs } from "fs";
import { createHash } from "crypto";
import path from "path";
import yaml from "js-yaml";
import { PACK_GRANTS, PACK_ITEMS } from "./pack-grants.data.mjs";

const ROOT = process.cwd();
const SRC = "src/packs";
const ID_PREFIX = "swnrGI";
const GRANTERS = ["feature", "cyberware", "power"];

function stableId(pack, name) {
  const hash = createHash("sha1").update(`${pack}:${name}`).digest("base64").replace(/[^A-Za-z0-9]/g, "");
  return (ID_PREFIX + hash).slice(0, 16);
}

async function filesIn(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {out.push(...(await filesIn(full)));}
    else if (entry.name.endsWith(".yml")) {out.push(full);}
  }
  return out;
}

async function readPack(pack) {
  const docs = [];
  for (const file of await filesIn(path.join(ROOT, SRC, pack))) {
    const text = await fs.readFile(file, "utf8");
    const doc = yaml.load(text);
    if (!doc || String(doc._key ?? "").startsWith("!folders")) {continue;}
    docs.push({ file, text, doc });
  }
  return docs;
}

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
function merge(base, over) {
  const out = structuredClone(base ?? {});
  for (const [k, v] of Object.entries(over ?? {})) {out[k] = isObject(v) && isObject(out[k]) ? merge(out[k], v) : v;}
  return out;
}
const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
function sortKeys(v) {
  if (Array.isArray(v)) {return v.map(sortKeys);}
  if (!isObject(v)) {return v;}
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
}

/** The source of an item to create, from its template. */
function createdItem(pack, spec, template) {
  const id = stableId(pack, spec.name);
  const doc = structuredClone(template);
  doc.name = spec.name;
  doc._id = id;
  doc._key = `!items!${id}`;
  doc.system = merge(template.system, spec.system);
  doc.system.description = spec.description ?? "";
  doc.effects = [];
  doc.flags = {};
  doc.sort = 0;
  if (doc._stats) {Object.assign(doc._stats, { createdTime: null, modifiedTime: null, lastModifiedBy: null, compendiumSource: null, duplicateSource: null });}
  return doc;
}

/** The file text with its top-level `flags:` block replaced. */
function withFlags(text, flags) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^flags:/.test(l));
  const block = yaml.dump({ flags }, { lineWidth: -1 }).trimEnd().split("\n");
  if (start < 0) {return text.replace(/\n*$/, "\n") + block.join("\n") + "\n";}
  let end = start + 1;
  while (end < lines.length && (lines[end] === "" || /^\s/.test(lines[end]))) {end++;}
  // Keep a blank line that separated the block from what follows.
  while (end > start + 1 && lines[end - 1] === "") {end--;}
  lines.splice(start, end - start, ...block);
  return lines.join("\n");
}

async function main() {
  const check = process.argv.includes("--check");
  const dryRun = check || process.argv.includes("--dry-run");
  const packs = [...new Set([...Object.keys(PACK_GRANTS), ...Object.keys(PACK_ITEMS)])];
  const problems = [];
  let changed = 0;
  let grantsCount = 0;
  const DONE = { create: "created", update: "updated", delete: "deleted" };
  const say = (verb, file, note = "") => {
    changed++;
    console.log(`${dryRun ? `would ${verb}` : DONE[verb]}  ${path.relative(ROOT, file)}${note ? `  (${note})` : ""}`);
  };

  for (const pack of packs) {
    const docs = await readPack(pack);

    // 1. Items to create.
    const wanted = new Set();
    for (const spec of PACK_ITEMS[pack] ?? []) {
      const templates = docs.filter((d) => d.doc.name === spec.template && !String(d.doc._id).startsWith(ID_PREFIX));
      if (templates.length !== 1) { problems.push(`${pack}: template "${spec.template}" for "${spec.name}" matches ${templates.length} items`); continue; }
      const next = createdItem(pack, spec, templates[0].doc);
      wanted.add(next._id);
      const existing = docs.find((d) => d.doc._id === next._id);
      if (existing && same(existing.doc, next)) {continue;}
      const file = existing?.file ?? path.join(path.dirname(templates[0].file), `${spec.name.replace(/[^A-Za-z0-9]/g, "_")}_${next._id}.yml`);
      say(existing ? "update" : "create", file, spec.name);
      if (!dryRun) {await fs.writeFile(file, yaml.dump(next, { lineWidth: 100 }), "utf8");}
      if (existing) {existing.doc = next;}
      else {docs.push({ file, text: "", doc: next });}
    }
    for (const d of docs) {
      if (!String(d.doc._id).startsWith(ID_PREFIX) || wanted.has(d.doc._id)) {continue;}
      say("delete", d.file, "no longer in PACK_ITEMS");
      if (!dryRun) {await fs.unlink(d.file);}
    }

    // 2. Grants on the granting items.
    const table = PACK_GRANTS[pack] ?? {};
    const granters = docs.filter((d) => GRANTERS.includes(d.doc.type));
    for (const name of Object.keys(table)) {
      const n = granters.filter((d) => d.doc.name === name).length;
      if (n !== 1) {problems.push(`${pack}: granting item "${name}" matches ${n} features, cyberware or powers`);}
    }
    for (const d of granters) {
      const entries = table[d.doc.name] ?? [];
      const grants = [];
      for (const g of entries) {
        const targets = docs.filter((t) => t.doc.name === g.item && t !== d && (!g.type || t.doc.type === g.type));
        if (targets.length !== 1) { problems.push(`${pack}: "${d.doc.name}" grants "${g.item}"${g.type ? ` (${g.type})` : ""}, which matches ${targets.length} items`); continue; }
        const grant = { uuid: `Compendium.swnr.${pack}.Item.${targets[0].doc._id}`, when: g.when ?? "always" };
        if (g.minLevel) {grant.minLevel = g.minLevel;}
        if (g.maxLevel) {grant.maxLevel = g.maxLevel;}
        grants.push(grant);
      }
      grantsCount += grants.length;
      const flags = structuredClone(d.doc.flags ?? {});
      const swnr = { ...(flags.swnr ?? {}) };
      if (grants.length) {swnr.grants = grants;} else {delete swnr.grants;}
      if (Object.keys(swnr).length) {flags.swnr = swnr;} else {delete flags.swnr;}
      if (same(flags, d.doc.flags ?? {})) {continue;}
      say("update", d.file, grants.length ? `${grants.length} grant${grants.length === 1 ? "" : "s"}` : "grants removed");
      const next = withFlags(d.text, flags);
      const parsed = yaml.load(next);
      if (!same(parsed.flags ?? {}, flags) || parsed.name !== d.doc.name || parsed._id !== d.doc._id) {
        problems.push(`${pack}: rewriting the flags of "${d.doc.name}" would damage its file`);
        continue;
      }
      if (!dryRun) {await fs.writeFile(d.file, next, "utf8");}
    }
  }

  console.log(`\n${changed} file(s) ${dryRun ? "to change" : "changed"}, ${grantsCount} grant(s) in the table.`);
  if (problems.length) {
    console.error(`\n${problems.length} problem(s):\n  ` + problems.join("\n  "));
    process.exitCode = 1;
  }
  if (check && changed) {
    console.error("\nThe pack sources do not match scripts/pack-grants.data.mjs. Run `npm run add-pack-grants` and commit the result.");
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
