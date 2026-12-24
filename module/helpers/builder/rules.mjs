/**
 * The rules of character creation the Character Builder works with, as plain
 * functions of a draft: no Foundry documents, windows or settings. The window
 * (apps/character-builder.mjs) keeps a draft, the steps (steps.mjs) change it,
 * and everything shown or written to the character is worked out from it here.
 * See docs/character-builder.md.
 *
 * A draft holds only what the player chose or rolled:
 *   game, path ("class" | "edge"), sources (pack ids), beyondFree
 *   kinds       { [source id]: [kind, ...] } for a source that gives only some
 *               kinds of option (its Edges and nothing else); absent for all
 *   attributes  { method, rolled: number[6]|null, swap, array: {str: 14, ...}, manual }
 *   background  { uuid, mode: "quick"|"pick"|"roll", picks: [index, ...], rolls: [{table, index}] }
 *   classes     { mode: "full"|"partial", full: uuid, partial: [uuid, uuid] }
 *   edges       [uuid, ...]
 *   foci        { [uuid]: level }
 *   choices     { [slot id]: skill name | [stat key, ...] }
 *   powers      [uuid, ...]
 *   extras      { [extra id]: [{ text, uuid, name }] }
 *   equipment   { mode: "package"|"money"|"none", package: uuid, money: number|null,
 *                 chooseMode: "pick"|"roll", picks: [index, ...], rolls: [index, ...] }
 *   details     { first, last, firstTable, lastTable }: the two halves of the
 *               name, and the table each was last rolled on
 *   options     { rollHp, replace }
 *
 * The words of a Growth or Learning table are the builder's vocabulary for what
 * anything gives a new character (parseEntry): a background's tables, and the
 * `skills` a class, Edge or Focus lists in `flags.swnr.builder`.
 */
import { calcMod } from '../utils.mjs';

export const STAT_KEYS = ["str", "dex", "con", "int", "wis", "cha"];
export const STAT_GROUPS = {
  any: STAT_KEYS,
  physical: ["str", "dex", "con"],
  mental: ["int", "wis", "cha"],
};

/** No attribute is raised past this at creation. */
export const MAX_SCORE = 18;

/** Counted gains of a skill before it is full: level-0, then level-1. */
export const MAX_GAINS = 2;

/* -------------------------------------------- */
/*  Entries                                     */
/* -------------------------------------------- */

const clean = (text) => String(text ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/**
 * Read one entry of a Growth or Learning table, or of a list of bonus skills.
 *
 *   "+1 Any Stat"            one point on any attribute
 *   "+2 Physical"            two points among Strength, Dexterity, Constitution
 *   "+2 Mental"              two points among Intelligence, Wisdom, Charisma
 *   "Any Skill"              any skill that is not psychic
 *   "Any Combat"             one of the game's combat skills
 *   "Any Psychic"            one of the psychic skills
 *   "Any Non-Combat"         any skill that is neither psychic nor a combat skill
 *   "Stab or Punch"          one of those named
 *   "Notice"                 that skill
 *
 * @param {string} text
 * @returns {{kind: "stat", amount: number, group: string, text: string}
 *   | {kind: "skill", pick: "any"|"combat"|"noncombat"|"psychic"|"list"|"fixed", skills?: string[], skill?: string, text: string}
 *   | null}  null for a blank entry.
 */
export function parseEntry(text) {
  const source = clean(text);
  if (!source) {return null;}
  const stat = source.match(/^\+?\s*(\d+)\s+(any\s+stat|any\s+attribute|physical|mental)\b/i);
  if (stat) {
    const word = stat[2].toLowerCase();
    const group = word.startsWith("any") ? "any" : word;
    return { kind: "stat", amount: Math.max(1, Number(stat[1])), group, text: source };
  }
  if (/^any\s+combat(\s+skill)?$/i.test(source)) {return { kind: "skill", pick: "combat", text: source };}
  if (/^any\s+psychic(\s+skill)?$/i.test(source)) {return { kind: "skill", pick: "psychic", text: source };}
  if (/^any\s+non-?combat(\s+skill)?$/i.test(source)) {return { kind: "skill", pick: "noncombat", text: source };}
  if (/^any(\s+other)?(\s+non-?psychic)?\s+skill$/i.test(source)) {return { kind: "skill", pick: "any", text: source };}
  const names = source.split(/\s+or\s+|\s*\/\s*/i).map((s) => s.trim()).filter(Boolean);
  if (names.length > 1) {return { kind: "skill", pick: "list", skills: names, text: source };}
  return { kind: "skill", pick: "fixed", skill: source, text: source };
}

/**
 * The bonus skills a Focus or Edge gives at its first level, read from its
 * description, for items that do not list them in `flags.swnr.builder.skills`.
 * The books word it one way: "Gain Notice as a bonus skill", "Gain any combat
 * skill as a bonus skill", "Gain Fix and Heal as bonus skills". Only the first
 * such sentence counts: a later one belongs to a higher level.
 *
 * @param {string} description  HTML or text.
 * @returns {string[]}  Entries parseEntry reads.
 */
export function parseBonusSkills(description) {
  const text = clean(description);
  const match = text.match(/\bGain\s+(.{1,60}?)\s+as\s+(?:a\s+)?bonus\s+skills?\b/);
  if (!match) {return [];}
  const what = match[1].trim();
  if (/^(any|a)\s+combat\s+skill$/i.test(what)) {return ["Any Combat"];}
  if (/^(any|a)\s+non-?combat\s+skill$/i.test(what)) {return ["Any Non-Combat"];}
  if (/^any(\s+one)?\s+skill$/i.test(what)) {return ["Any Skill"];}
  if (/^any\s+psychic\s+skill$/i.test(what)) {return ["Any Psychic"];}
  // Skill names are capitalised; anything else is prose this cannot read.
  const name = "[A-Z][A-Za-z-]*";
  const both = what.match(new RegExp(`^(${name})\\s+and\\s+(${name})$`));
  if (both) {return [both[1], both[2]];}
  const either = what.match(new RegExp(`^(${name})\\s+or\\s+(${name})$`));
  if (either) {return [`${either[1]} or ${either[2]}`];}
  return new RegExp(`^${name}$`).test(what) ? [what] : [];
}

/* -------------------------------------------- */
/*  Drafts                                      */
/* -------------------------------------------- */

/**
 * A draft with nothing chosen.
 * @param {object} game  A game definition (games.mjs).
 * @returns {object}
 */
export function newDraft(game) {
  return {
    version: 1,
    game: game.id,
    path: game.path ?? "class",
    sources: [...(game.sources ?? [])],
    kinds: {},
    beyondFree: false,
    attributes: {
      method: game.attributes?.methods?.[0] ?? "roll",
      rolled: null,
      swap: "",
      array: {},
      manual: {},
    },
    background: { uuid: "", mode: "quick", picks: [], rolls: [] },
    classes: { mode: "full", full: "", partial: ["", ""] },
    edges: [],
    foci: {},
    choices: {},
    powers: [],
    extras: {},
    equipment: { mode: "package", package: "", money: null, chooseMode: "pick", picks: [], rolls: [] },
    details: { first: "", last: "", firstTable: "", lastTable: "" },
    options: { rollHp: true, replace: false },
  };
}

/**
 * Fill in whatever a stored draft lacks, so an older or hand-made draft never
 * breaks a step.
 * @param {object} draft
 * @param {object} game
 * @returns {object}
 */
export function normalizeDraft(draft, game) {
  const blank = newDraft(game);
  const out = { ...blank, ...(draft ?? {}) };
  for (const key of ["attributes", "background", "classes", "equipment", "details", "options"]) {
    out[key] = { ...blank[key], ...(draft?.[key] ?? {}) };
  }
  for (const key of ["foci", "choices", "extras", "kinds"]) {
    out[key] = { ...(draft?.[key] ?? {}) };
  }
  for (const key of ["edges", "powers", "sources"]) {
    out[key] = Array.isArray(draft?.[key]) ? [...draft[key]] : [...blank[key]];
  }
  out.equipment.picks = [...(out.equipment.picks ?? [])];
  out.equipment.rolls = [...(out.equipment.rolls ?? [])];
  out.background.picks = [...(out.background.picks ?? [])];
  out.background.rolls = [...(out.background.rolls ?? [])];
  out.classes.partial = [out.classes.partial?.[0] ?? "", out.classes.partial?.[1] ?? ""];
  out.game = game.id;
  return out;
}

/**
 * The name the draft gives the character: first and last together. Blank when
 * neither is set, which leaves the character the name it has.
 * @param {object} draft
 * @returns {string}
 */
export function draftName(draft) {
  const details = draft.details ?? {};
  // A draft from before the name had two halves kept it whole.
  const first = String(details.first ?? details.name ?? "").trim();
  return [first, String(details.last ?? "").trim()].filter(Boolean).join(" ");
}

/* -------------------------------------------- */
/*  Attributes                                  */
/* -------------------------------------------- */

/**
 * The scores the chosen method gives, before a background raises any.
 * @param {object} draft
 * @param {object} game
 * @returns {{scores: Record<string, number>|null, problems: string[]}}
 *   `scores` is null until the method is finished; `problems` are keys of
 *   `swnr.builder.warn`.
 */
export function baseScores(draft, game) {
  const attr = draft.attributes ?? {};
  const problems = [];
  const scores = {};
  if (attr.method === "roll") {
    if (!Array.isArray(attr.rolled) || attr.rolled.length !== STAT_KEYS.length) {
      return { scores: null, problems: ["attributesNotRolled"] };
    }
    STAT_KEYS.forEach((key, i) => { scores[key] = Number(attr.rolled[i]) || 0; });
    const swapTo = Number(game.attributes?.swap) || 0;
    if (swapTo && STAT_KEYS.includes(attr.swap)) {scores[attr.swap] = swapTo;}
    return { scores, problems };
  }
  if (attr.method === "array") {
    const pool = [...(game.attributes?.array ?? [])];
    for (const key of STAT_KEYS) {
      const value = Number(attr.array?.[key]);
      const at = pool.indexOf(value);
      if (!attr.array?.[key] || at < 0) {
        if (attr.array?.[key] && !problems.includes("arrayReused")) {problems.push("arrayReused");}
        continue;
      }
      pool.splice(at, 1);
      scores[key] = value;
    }
    if (Object.keys(scores).length !== STAT_KEYS.length) {
      if (!problems.length) {problems.push("arrayIncomplete");}
      return { scores: null, problems };
    }
    return { scores, problems };
  }
  // Entered by hand: whatever method the table agreed on.
  for (const key of STAT_KEYS) {
    const value = Math.floor(Number(attr.manual?.[key]));
    if (!Number.isFinite(value) || value < 3 || value > MAX_SCORE) {
      return { scores: null, problems: ["manualIncomplete"] };
    }
    scores[key] = value;
  }
  return { scores, problems };
}

/** The attribute modifier the sheet will show for a score. */
export function modifier(score) {
  return calcMod(Number(score) || 0);
}

/* -------------------------------------------- */
/*  Slots                                       */
/* -------------------------------------------- */

/** A short, stable key for an option in a slot id: the end of its UUID. */
export function shortKey(uuid) {
  return String(uuid ?? "").split(".").pop() || "none";
}

/**
 * Every gain the draft's choices give, in the order the book hands them out:
 * the background's, then the class's or Edges', the Foci's, and the free skill
 * last. Each is a slot the player may have to settle.
 *
 * @param {object} draft
 * @param {object} game
 * @param {object} content  What the sources hold (content.mjs): `byUuid` maps
 *   a UUID to an option with `name`, `builder.skills`, and for a background
 *   `background.{freeSkill, quickSkills, growth, learning}`.
 * @returns {Array<{id: string, group: string, source: string, entry: object}>}
 */
export function collectSlots(draft, game, content) {
  const slots = [];
  const get = (uuid) => (uuid ? content.byUuid?.get(uuid) : null);
  const add = (id, group, source, text) => {
    const entry = parseEntry(text);
    if (entry) {slots.push({ id, group, source, entry });}
  };

  const background = get(draft.background?.uuid);
  if (background?.background) {
    const data = background.background;
    const key = shortKey(background.uuid);
    add(`bg.${key}.free`, "background", background.name, data.freeSkill);
    if (draft.background.mode === "quick") {
      (data.quickSkills ?? []).forEach((skill, i) => add(`bg.${key}.quick.${i}`, "background", background.name, skill));
    } else if (draft.background.mode === "pick") {
      const count = Number(game.background?.picks) || 0;
      for (let i = 0; i < count; i++) {
        const index = draft.background.picks?.[i];
        const text = Number.isInteger(index) ? data.learning?.[index] : null;
        if (text) {add(`bg.${key}.pick.${i}`, "background", background.name, text);}
      }
    } else if (draft.background.mode === "roll") {
      (draft.background.rolls ?? []).forEach((roll, i) => {
        const text = data[roll.table]?.[roll.index];
        if (text) {add(`bg.${key}.roll.${i}`, "background", background.name, text);}
      });
    }
  }

  for (const option of chosenClasses(draft, content)) {
    (option.builder?.skills ?? []).forEach((skill, i) => add(`class.${shortKey(option.uuid)}.${i}`, "class", option.name, skill));
  }
  if (draft.path === "edge") {
    for (const uuid of draft.edges ?? []) {
      const option = get(uuid);
      (option?.builder?.skills ?? []).forEach((skill, i) => add(`edge.${shortKey(uuid)}.${i}`, "edge", option.name, skill));
    }
  }
  for (const [uuid, level] of Object.entries(draft.foci ?? {})) {
    const option = get(uuid);
    if (!option || !(Number(level) > 0)) {continue;}
    (option.builder?.skills ?? []).forEach((skill, i) => add(`focus.${shortKey(uuid)}.${i}`, "focus", option.name, skill));
  }

  const free = Number(game.skills?.free) || 0;
  for (let i = 0; i < free; i++) {slots.push({ id: `free.${i}`, group: "free", source: "", entry: { kind: "skill", pick: "any", text: "Any Skill" } });}
  return slots;
}

/**
 * The class options the draft has chosen: one full class, or the partial
 * classes of an Adventurer. None when the character is built from Edges.
 * @returns {object[]}
 */
export function chosenClasses(draft, content) {
  if (draft.path !== "class") {return [];}
  const uuids = draft.classes?.mode === "partial" ? (draft.classes.partial ?? []) : [draft.classes?.full];
  return uuids.map((uuid) => (uuid ? content.byUuid?.get(uuid) : null)).filter(Boolean);
}

/** The Edge options the draft has chosen. */
export function chosenEdges(draft, content) {
  if (draft.path !== "edge") {return [];}
  return (draft.edges ?? []).map((uuid) => content.byUuid?.get(uuid)).filter(Boolean);
}

/* -------------------------------------------- */
/*  Skills                                      */
/* -------------------------------------------- */

const sameName = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/**
 * Settle the skill slots in order. A skill gained once is level-0 and twice
 * level-1; a gain past that becomes any other skill of the player's choice.
 *
 * @param {object[]} slots    From collectSlots.
 * @param {object} choices    draft.choices.
 * @param {Array<{name: string, psychic?: boolean, combat?: boolean}>} skills  The game's skill list.
 * @returns {{
 *   slots: Array<object>,          The skill slots, each with `fixed`, `overflow`, `options`, `value`, `problem`.
 *   ranks: Record<string, number>, Skill name to rank (0 or 1) for every skill gained.
 *   open: number                   Slots still to settle.
 * }}
 */
export function tallySkills(slots, choices, skills) {
  const find = (name) => skills.find((s) => sameName(s.name, name));
  const gains = new Map();
  const out = [];
  let open = 0;

  for (const slot of slots) {
    if (slot.entry.kind !== "skill") {continue;}
    const entry = slot.entry;
    const row = { ...slot, fixed: false, overflow: false, options: [], value: "", problem: "" };
    // A named skill the list does not have is kept as written: the character
    // gets it by that name (a module's or a house skill).
    const canonical = (name) => find(name)?.name ?? name;
    const full = (name) => (gains.get(canonical(name)) ?? 0) >= MAX_GAINS;

    let pool;
    if (entry.pick === "fixed") {
      if (!full(entry.skill)) {
        row.fixed = true;
        row.value = canonical(entry.skill);
      } else {
        row.overflow = true;
        pool = skills.filter((s) => !s.psychic);
      }
    } else if (entry.pick === "list") {
      const named = entry.skills.map((name) => ({ name: canonical(name) }));
      if (named.some((s) => !full(s.name))) {pool = named;}
      else {
        row.overflow = true;
        pool = skills.filter((s) => !s.psychic);
      }
    } else if (entry.pick === "combat") {
      pool = skills.filter((s) => s.combat);
      if (pool.length && pool.every((s) => full(s.name))) {
        row.overflow = true;
        pool = skills.filter((s) => !s.psychic);
      }
    } else if (entry.pick === "psychic") {
      pool = skills.filter((s) => s.psychic);
    } else if (entry.pick === "noncombat") {
      pool = skills.filter((s) => !s.psychic && !s.combat);
    } else {
      pool = skills.filter((s) => !s.psychic);
    }

    if (!row.fixed) {
      row.options = pool.map((s) => ({ name: s.name, full: full(s.name) }));
      const chosen = choices?.[slot.id];
      const match = typeof chosen === "string" ? row.options.find((o) => sameName(o.name, chosen)) : null;
      if (!match) {
        open++;
        out.push(row);
        continue;
      }
      row.value = match.name;
      if (match.full) {
        // Chosen before something earlier filled the skill.
        row.problem = "skillFull";
        open++;
        out.push(row);
        continue;
      }
    }
    gains.set(row.value, (gains.get(row.value) ?? 0) + 1);
    out.push(row);
  }

  const ranks = {};
  for (const [name, count] of gains) {ranks[name] = Math.min(count, MAX_GAINS) - 1;}
  return { slots: out, ranks, open };
}

/* -------------------------------------------- */
/*  Attribute gains                             */
/* -------------------------------------------- */

/**
 * Settle the attribute slots (a background's Growth rolls) on top of the base
 * scores. Each point is its own choice, so "+2 Physical" may go on one
 * attribute or two.
 *
 * @param {object[]} slots
 * @param {object} choices
 * @param {Record<string, number>|null} base
 * @returns {{slots: object[], scores: Record<string, number>|null, open: number}}
 */
export function tallyStats(slots, choices, base) {
  const scores = base ? { ...base } : null;
  const out = [];
  let open = 0;
  for (const slot of slots) {
    if (slot.entry.kind !== "stat") {continue;}
    const keys = STAT_GROUPS[slot.entry.group] ?? STAT_KEYS;
    const chosen = Array.isArray(choices?.[slot.id]) ? choices[slot.id] : [];
    const points = [];
    for (let i = 0; i < slot.entry.amount; i++) {
      const key = keys.includes(chosen[i]) ? chosen[i] : "";
      let problem = "";
      if (!key) {open++;}
      else if (scores) {
        if (scores[key] >= MAX_SCORE) {
          problem = "statCapped";
          open++;
        } else {scores[key] += 1;}
      }
      points.push({ index: i, value: key, problem });
    }
    out.push({ ...slot, keys, points });
  }
  return { slots: out, scores, open };
}

/* -------------------------------------------- */
/*  Foci                                        */
/* -------------------------------------------- */

/**
 * The Focus levels a new character may take, and the ones taken.
 * @returns {{allowed: number, taken: number, hints: Array<{source: string, label: string}>}}
 *   A hint with a blank source is the game's own allowance.
 */
export function focusBudget(draft, game, content) {
  const hints = [];
  const base = Number(game.foci?.count) || 0;
  for (let i = 0; i < base; i++) {hints.push({ source: "", label: "" });}
  for (const option of [...chosenClasses(draft, content), ...chosenEdges(draft, content)]) {
    for (const label of option.builder?.foci ?? []) {hints.push({ source: option.name, label });}
  }
  const taken = Object.values(draft.foci ?? {}).reduce((sum, level) => sum + (Number(level) > 0 ? Number(level) : 0), 0);
  return { allowed: hints.length, taken, hints };
}

/* -------------------------------------------- */
/*  Edges                                       */
/* -------------------------------------------- */

/**
 * The Edges a new character may take. With the game's Underdog Rule, a
 * character whose attribute modifiers total -1 or less takes one more. An Edge
 * may change the number itself (`flags.swnr.builder.edges`): AWN's Forged By
 * Fire takes the place of both starting Edges, so it gives -1.
 * @param {object} draft
 * @param {object} game
 * @param {Record<string, number>|null} scores  Final scores, if known.
 * @param {object} [content]
 * @returns {{allowed: number, taken: number, underdog: boolean}}
 */
export function edgeBudget(draft, game, scores, content) {
  let allowed = Number(game.edges?.count) || 0;
  for (const option of content ? chosenEdges(draft, content) : []) {allowed += Number(option.builder?.edges) || 0;}
  allowed = Math.max(0, allowed);
  let underdog = false;
  if (game.edges?.underdog && scores) {
    const total = STAT_KEYS.reduce((sum, key) => sum + modifier(scores[key]), 0);
    underdog = total <= -1;
    if (underdog) {allowed += 1;}
  }
  return { allowed, taken: (draft.edges ?? []).length, underdog };
}

/* -------------------------------------------- */
/*  Everything at once                          */
/* -------------------------------------------- */

/**
 * Work out the character a draft describes.
 * @param {object} draft
 * @param {object} game
 * @param {object} content
 * @returns {object}  base (scores and problems), stats, skills, foci, edges, slots.
 */
export function resolveDraft(draft, game, content) {
  const slots = collectSlots(draft, game, content);
  const base = baseScores(draft, game);
  const stats = tallyStats(slots, draft.choices, base.scores);
  const skills = tallySkills(slots, draft.choices, content.skills ?? []);
  const foci = focusBudget(draft, game, content);
  const edges = edgeBudget(draft, game, stats.scores, content);
  return { slots, base, stats, skills, foci, edges };
}

/**
 * Drop the choices that belong to slots the draft no longer has, so a change
 * of background or class does not leave an old answer behind.
 * @param {object} draft
 * @param {object[]} slots  From collectSlots, after the change.
 */
export function pruneChoices(draft, slots) {
  const live = new Set(slots.map((slot) => slot.id));
  for (const id of Object.keys(draft.choices ?? {})) {
    if (!live.has(id)) {delete draft.choices[id];}
  }
}
