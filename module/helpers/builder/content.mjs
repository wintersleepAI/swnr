/**
 * What the Character Builder offers, read from compendiums and world items.
 *
 * Nothing here is a list of the game's options: an option is an Item that a
 * source holds, recognised by its type.
 *
 *   feature, system.type "background"  a background; its tables are in flags.swnr.background
 *   feature, system.type "class"       a class or partial class
 *   feature, system.type "edge"        an Edge
 *   feature, system.type "focus"       a Focus
 *   skill                              a skill of the game's list
 *   power                              a psychic technique, spell, art or mutation
 *   any gear with flags.swnr.package   an equipment package
 *
 * `flags.swnr.builder` on any of them says what it means for a new character;
 * see readBuilderFlags. docs/character-builder.md has the whole format.
 */
import { parseBonusSkills } from './rules.mjs';

/** Index fields the builder reads, so no document is loaded until it is chosen. */
const INDEX_FIELDS = [
  "system.type", "system.subType", "system.level", "system.source",
  "system.description", "flags.swnr", "folder",
];

/** The source id of the world's own Items directory. */
export const WORLD_SOURCE = "world";

export const OPTION_KINDS = ["background", "class", "edge", "focus", "skill", "package", "power"];

const TextEditor = () => foundry.applications.ux.TextEditor.implementation;

/* -------------------------------------------- */
/*  Reading one item                            */
/* -------------------------------------------- */

/** What kind of option an item (or index entry) is, or null if it is none. */
export function optionKind(item) {
  const swnr = item.flags?.swnr ?? {};
  if (swnr.package) {return "package";}
  switch (item.type) {
    case "feature": {
      const type = item.system?.type;
      return ["background", "class", "edge", "focus"].includes(type) ? type : null;
    }
    case "skill": return "skill";
    case "power": return "power";
    default: return null;
  }
}

/**
 * `flags.swnr.builder` with every field present.
 *
 *   exclude  true: never offered (a class resource filed as a focus, a skill
 *            kept for another game).
 *   free     false: not part of the game's free edition; offered only with
 *            "beyond the free rules" ticked on the first step.
 *   partial  true: a partial class, taken two at a time. Read from the name
 *            ("Partial Warrior") when not given.
 *   skills   Bonus skills gained at creation, in the words of a Learning table:
 *            ["Notice"], ["Any Combat"], ["Stab or Punch"], ["Any Psychic", "Any Psychic"].
 *            Read from the description ("Gain Notice as a bonus skill") when not given.
 *   edges    A number added to the Edges a new character takes. Forged By Fire,
 *            which takes the place of both starting Edges, has -1.
 *   foci     Extra Focus levels: a number, or a list of what each must be
 *            (["combat"], ["non-combat"], [""] for any). The words are shown
 *            to the player, not enforced.
 *   powers   What to pick on the Powers step, as text for the player
 *            (["Two psychic techniques..."]). Having any brings the step up.
 *   note     Anything else the player should settle once the character is made.
 *
 * @param {object} item  An Item or index entry.
 * @returns {object}
 */
export function readBuilderFlags(item) {
  const meta = item.flags?.swnr?.builder ?? {};
  const list = (value) => (Array.isArray(value) ? value : (value ? [value] : [])).map(String);
  let foci = meta.foci ?? [];
  if (typeof foci === "number") {foci = Array.from({ length: Math.max(0, foci) }, () => "");}
  return {
    exclude: meta.exclude === true,
    free: meta.free !== false,
    partial: typeof meta.partial === "boolean" ? meta.partial : /\bpartial\b/i.test(item.name ?? ""),
    skills: Array.isArray(meta.skills) ? meta.skills.map(String) : parseBonusSkills(item.system?.description),
    foci: list(foci),
    edges: Math.trunc(Number(meta.edges) || 0),
    powers: list(meta.powers),
    note: String(meta.note ?? ""),
  };
}

/** "Class: Warrior", "Background: Pilot", "Package: Medic": the packs file them so. */
const KIND_PREFIX = /^(class|background|package|equipment package)\s*:\s*/i;

/**
 * What a folder says of everything filed in it, from its own
 * `flags.swnr.builder` and its parents': `exclude` and `free: false` carry down.
 * @param {Folder|null} folder
 * @returns {{exclude: boolean, free: boolean}}
 */
function folderRule(folder) {
  const rule = { exclude: false, free: true };
  for (let f = folder, depth = 0; f && depth < 10; f = f.folder, depth++) {
    const meta = f.flags?.swnr?.builder;
    if (meta?.exclude === true) {rule.exclude = true;}
    if (meta?.free === false) {rule.free = false;}
  }
  return rule;
}

function toOption(item, source, folder) {
  const kind = optionKind(item);
  if (!kind) {return null;}
  const swnr = item.flags?.swnr ?? {};
  const builder = readBuilderFlags(item);
  const rule = folderRule(folder);
  builder.exclude ||= rule.exclude;
  builder.free &&= rule.free;
  const option = {
    uuid: item.uuid,
    id: item._id ?? item.id,
    // The name shown and written to the sheet's Class and Background lines.
    name: String(item.name ?? "").replace(KIND_PREFIX, ""),
    itemName: item.name,
    img: item.img,
    type: item.type,
    kind,
    source: source.id,
    sourceLabel: source.label,
    group: folder?.name ?? "",
    description: item.system?.description ?? "",
    level: Number(item.system?.level) || 0,
    subType: item.system?.subType ?? "",
    // A skill's source line ("Psionic"), or the tradition a power belongs to.
    skillSource: item.system?.source ?? "",
    builder,
  };
  if (kind === "background") {option.backgroundSource = swnr.background ?? {};}
  if (kind === "package") {option.package = normalizePackage(swnr.package);}
  return option;
}

/**
 * `flags.swnr.package`, with every field present:
 *
 *   credits  Money that comes with the package, in the world's base currency.
 *   items    What it always holds. Each entry is one of:
 *              { uuid, quantity, name, location }  an item; `name` renames the copy
 *              { name, quantity }                  a plain piece of gear by that name
 *              { table, quantity }                 a roll on a RollTable of items
 *            `quantity` is a number or a dice formula ("1d4"). `location` is
 *            "readied" or "stowed"; weapons and armor are readied unless it says.
 *   choose   Further things to take: { pick, roll, table, options }. The player
 *            picks `pick` of the options, or rolls `roll` times among them
 *            (on the RollTable `table`, one result per option, when given).
 *            Each option is { label, items }.
 */
export function normalizePackage(data) {
  const entry = (i) => ({
    uuid: String(i?.uuid ?? ""),
    table: String(i?.table ?? ""),
    name: String(i?.name ?? ""),
    quantity: typeof i?.quantity === "string" && /d/i.test(i.quantity)
      ? i.quantity
      : Math.max(1, Math.floor(Number(i?.quantity) || 1)),
    location: String(i?.location ?? ""),
  });
  const entries = (list) => (Array.isArray(list) ? list : []).map(entry).filter((i) => i.uuid || i.table || i.name);
  const choose = data?.choose;
  const options = (Array.isArray(choose?.options) ? choose.options : []).map((option) => ({
    label: String(option?.label ?? ""),
    items: entries(option?.items),
  }));
  return {
    credits: Math.floor(Number(data?.credits) || 0),
    items: entries(data?.items),
    choose: options.length ? {
      pick: Math.max(0, Math.floor(Number(choose.pick) || 0)),
      roll: Math.max(0, Math.floor(Number(choose.roll) || 0)),
      table: String(choose.table ?? ""),
      options,
    } : null,
  };
}

/* -------------------------------------------- */
/*  Sources                                     */
/* -------------------------------------------- */

/** Every place options can come from: the world's items and each Item compendium. */
export function listSourceIds() {
  const ids = game.packs.filter((pack) => pack.documentName === "Item").map((pack) => pack.collection);
  return [...ids, WORLD_SOURCE];
}

function sourceLabel(id) {
  if (id === WORLD_SOURCE) {return game.i18n.localize("swnr.builder.setup.worldItems");}
  return game.packs.get(id)?.metadata.label ?? id;
}

const indexCache = new Map();

/** Forget what has been read, so the next window sees edited packs. */
export function clearContentCache() {
  indexCache.clear();
}

/**
 * The options one source holds, of every kind.
 * @param {string} id  A compendium id, or "world".
 * @returns {Promise<object[]>}
 */
async function readSource(id) {
  if (indexCache.has(id)) {return indexCache.get(id);}
  const source = { id, label: sourceLabel(id) };
  const options = [];
  if (id === WORLD_SOURCE) {
    for (const item of game.items) {
      if (!item.testUserPermission(game.user, "OBSERVER")) {continue;}
      const option = toOption(item, source, item.folder);
      if (option) {options.push(option);}
    }
  } else {
    const pack = game.packs.get(id);
    if (pack?.documentName === "Item" && pack.testUserPermission(game.user, "OBSERVER")) {
      const index = await pack.getIndex({ fields: INDEX_FIELDS });
      for (const entry of index) {
        const folder = entry.folder ? pack.folders.get(entry.folder) : null;
        const option = toOption(entry, source, folder);
        if (option) {options.push(option);}
      }
    }
  }
  // A power follows the class it belongs to: an art of a class from outside
  // the free rules is outside them too.
  const tradition = (name) => name.replace(/^(full|partial)\s+/i, "").trim().toLowerCase();
  const beyond = new Set(options.filter((o) => o.kind === "class" && !o.builder.free).map((o) => tradition(o.name)));
  const within = new Set(options.filter((o) => o.kind === "class" && o.builder.free).map((o) => tradition(o.name)));
  for (const option of options) {
    if (option.kind !== "power") {continue;}
    const key = tradition(option.skillSource);
    if (beyond.has(key) && !within.has(key)) {option.builder.free = false;}
  }
  options.sort((a, b) => a.group.localeCompare(b.group) || a.level - b.level || a.name.localeCompare(b.name));
  indexCache.set(id, options);
  return options;
}

/**
 * Each source with how much of each kind it holds, for the first step.
 * @param {object} [filter]
 * @param {boolean} [filter.beyondFree]
 * @returns {Promise<Array<{id: string, label: string, counts: Record<string, number>, total: number}>>}
 */
export async function describeSources({ beyondFree = false } = {}) {
  const out = [];
  for (const id of listSourceIds()) {
    const counts = Object.fromEntries(OPTION_KINDS.map((kind) => [kind, 0]));
    for (const option of await readSource(id)) {
      if (option.builder.exclude || (!beyondFree && !option.builder.free)) {continue;}
      counts[option.kind]++;
    }
    // Powers alone do not make a source worth listing: every item pack has them.
    const total = OPTION_KINDS.filter((k) => k !== "power").reduce((sum, kind) => sum + counts[kind], 0);
    if (total || id !== WORLD_SOURCE) {out.push({ id, label: sourceLabel(id), counts, total });}
  }
  return out.filter((source) => source.total > 0);
}

/* -------------------------------------------- */
/*  Content                                     */
/* -------------------------------------------- */

const sameName = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/**
 * Everything the chosen sources offer for a game.
 *
 * @param {string[]} sourceIds  In order: where two sources have a skill of the
 *   same name, the first one's is used.
 * @param {object} gameDef      A game definition.
 * @param {object} [filter]
 * @param {boolean} [filter.beyondFree]  Include options marked `free: false`.
 * @param {Record<string, string[]>} [filter.kinds]  The kinds of option to take
 *   from a source that does not give them all: `{ "swnr.cwn-items": ["edge"] }`.
 * @returns {Promise<object>}  `options[kind]` lists, `byUuid`, `skills` (the
 *   skill list rules.mjs tallies against) and `held` (options left out as not free).
 */
export async function loadContent(sourceIds, gameDef, { beyondFree = false, kinds = {} } = {}) {
  const options = Object.fromEntries(OPTION_KINDS.map((kind) => [kind, []]));
  const byUuid = new Map();
  let held = 0;
  for (const id of sourceIds ?? []) {
    const only = Array.isArray(kinds?.[id]) ? kinds[id] : null;
    for (const option of await readSource(id)) {
      if (option.builder.exclude) {continue;}
      if (only && !only.includes(option.kind)) {continue;}
      if (!beyondFree && !option.builder.free) {
        held++;
        continue;
      }
      if (option.kind === "skill" && options.skill.some((s) => sameName(s.name, option.name))) {continue;}
      options[option.kind].push(option);
      byUuid.set(option.uuid, option);
    }
  }

  // The sheet tells a psychic skill by its source line; so does the builder.
  const psychicLabel = game.i18n.localize("swnr.skills.labels.psionic");
  const combat = gameDef.skills?.combat ?? [];
  let skills = options.skill.map((option) => ({
    name: option.name,
    uuid: option.uuid,
    psychic: sameName(option.skillSource, psychicLabel) || sameName(option.skillSource, "Psionic"),
    combat: combat.some((name) => sameName(name, option.name)),
  }));
  // No skill items in the sources: the list the sheet's Load Skills button uses.
  if (!skills.length && gameDef.skills?.fallbackList) {
    const set = gameDef.skills.fallbackList;
    skills = (CONFIG.SWN.skills[set] ?? []).map((key) => {
      const name = game.i18n.localize(`swnr.skills.${set}.${key}.name`);
      return { name, uuid: null, list: set, key, psychic: false, combat: combat.some((c) => sameName(c, name)) };
    });
  }
  skills.sort((a, b) => a.name.localeCompare(b.name));

  return { options, byUuid, skills, held, names: await loadNameTables(gameDef), enriched: new Map() };
}

/**
 * The RollTables a game rolls names on: those in the game's `names.sources`
 * (RollTable compendiums, or "world" for the world's own) that carry
 * `flags.swnr.builder.names`, "first" or "last".
 * @param {object} gameDef
 * @returns {Promise<{first: Array<{uuid: string, name: string}>, last: Array<{uuid: string, name: string}>}>}
 */
export async function loadNameTables(gameDef) {
  const out = { first: [], last: [] };
  for (const id of gameDef.names?.sources ?? []) {
    const key = `names:${id}`;
    if (!indexCache.has(key)) {
      let entries = [];
      if (id === WORLD_SOURCE) {
        entries = game.tables.filter((t) => t.testUserPermission(game.user, "OBSERVER"))
          .map((t) => ({ uuid: t.uuid, name: t.name, flags: t.flags }));
      } else {
        const pack = game.packs.get(id);
        if (pack?.documentName === "RollTable" && pack.testUserPermission(game.user, "OBSERVER")) {
          entries = [...await pack.getIndex({ fields: ["flags.swnr"] })];
        }
      }
      indexCache.set(key, entries.map((e) => ({ uuid: e.uuid, name: e.name, part: e.flags?.swnr?.builder?.names })));
    }
    for (const entry of indexCache.get(key)) {
      if (entry.part === "first" || entry.part === "last") {out[entry.part].push({ uuid: entry.uuid, name: entry.name });}
    }
  }
  for (const list of Object.values(out)) {list.sort((a, b) => a.name.localeCompare(b.name));}
  return out;
}

/**
 * Read a background's tables, once. `flags.swnr.background` is
 * `{ freeSkill, quickSkills: [], growth, learning }`, where each table is the
 * UUID of a RollTable or a plain list of entries.
 * @param {object} option  A background option of loadContent.
 * @returns {Promise<object>}  `option.background`, filled in.
 */
export async function resolveBackground(option) {
  if (!option || option.kind !== "background") {return null;}
  if (option.background) {return option.background;}
  const source = option.backgroundSource ?? {};
  const data = {
    freeSkill: String(source.freeSkill ?? ""),
    quickSkills: (Array.isArray(source.quickSkills) ? source.quickSkills : []).map(String),
    growth: [],
    learning: [],
    tables: { growth: null, learning: null },
  };
  for (const key of ["growth", "learning"]) {
    const value = source[key];
    if (Array.isArray(value)) {data[key] = value.map(String);}
    else if (typeof value === "string" && value) {
      const table = await fromUuid(value);
      if (table?.documentName === "RollTable") {
        data.tables[key] = table;
        data[key] = tableEntries(table);
      }
    }
  }
  option.background = data;
  return data;
}

/** A table result's words, on v13 and v14 (and a world table made before v13). */
export function resultText(result) {
  const html = result.description || result.name || result.text || "";
  return String(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * A RollTable as one entry per face of its die: a result covering 2-3 is
 * listed twice, so entry N is what a roll of N gives.
 * @param {RollTable} table
 * @returns {string[]}
 */
export function tableEntries(table) {
  const entries = [];
  const results = [...table.results].sort((a, b) => a.range[0] - b.range[0]);
  for (const result of results) {
    const [low, high] = result.range;
    for (let face = low; face <= high; face++) {entries[face - 1] = resultText(result);}
  }
  return Array.from(entries, (entry) => entry ?? "");
}

/**
 * An option's description as HTML ready to show, cached for the window's life.
 * @param {object} content
 * @param {object} option
 * @returns {Promise<string>}
 */
export async function enrichDescription(content, option) {
  if (!option) {return "";}
  if (content.enriched.has(option.uuid)) {return content.enriched.get(option.uuid);}
  const html = await TextEditor().enrichHTML(option.description ?? "", { async: true });
  content.enriched.set(option.uuid, html);
  return html;
}

/**
 * The name and image of an item named by UUID, without loading it.
 * @param {string} uuid
 * @returns {{name: string, img: string, type: string}|null}
 */
export function peekItem(uuid) {
  try {
    const entry = fromUuidSync(uuid);
    return entry ? { name: entry.name, img: entry.img, type: entry.type } : null;
  } catch {
    return null;
  }
}

/**
 * Roll on a RollTable and show the roll in chat, without drawing from it: a
 * compendium table cannot be written to, and a draw without replacement would
 * try to.
 * @param {RollTable} table
 * @returns {Promise<{roll: Roll, results: TableResult[]}>}
 */
export async function rollOnTable(table) {
  const { roll, results } = await table.roll();
  await table.toMessage(results, { roll });
  return { roll, results };
}
