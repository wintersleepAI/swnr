/**
 * Per-level advancement read from a character's feature items (foci, edges,
 * class features), and the log of what changed.
 *
 * A feature may set any of `system.advancement.{ab, hitDie, saves, saveBonus}`;
 * blank means it says nothing about that value. Which features a character has is the GM's
 * choice, so the progression is customised by choosing items:
 *   ab      Attack bonus. A formula of @level ("@level", "floor(@level/2)",
 *           "floor(@level/2) + 1 + (@level >= 5)") or a per-level list starting
 *           at level 1 ("1, 2, 2, 3, 4"); past the end, the last entry holds.
 *   hitDie  Hit points gained per level: one formula for every level ("1d6+2"),
 *           or a schedule of entries separated by ";" where "N: formula" applies
 *           from level N on ("1d8; 10: 2" rolls 1d8 to level 9, then adds a
 *           flat 2). CON is added to each entry that rolls dice; a fixed number
 *           is taken as is. Write @con in an entry to place CON yourself.
 *   saves   Base saving throw, before attribute modifiers. Formula or list, as
 *           for ab, e.g. "16 - @level".
 *   saveBonus.{physical, evasion, mental, luck}
 *           Bonus to one save; positive is better (lowers the target). Formula
 *           or list, as for ab, e.g. "(@level >= 5)" for +1 from level 5.
 *   arts, spellLevel
 *           Arts known in total, and the highest spell level castable. Formula
 *           or list, as for ab. Reported, not applied: on a level up the user
 *           is told of new arts to pick and a higher spell level (levelGains),
 *           and the log records them; when the feature is added, of the arts
 *           to pick and spell level at the current level (notifyFeatureGains).
 *           Each feature reports its own.
 * When several features set the same value the best one counts: the highest
 * attack bonus, the lowest base save, the hit die giving the most hit points
 * on average at the character's level. Save bonuses add up.
 *
 * With no feature setting a value the character keeps what it has: attack bonus
 * and hit die are the values stored on the sheet, and the base save is the
 * usual 16 - level.
 *
 * Where this is applied:
 *   - level change (SWNActor#_preUpdate via applyLevelProgression): attack bonus
 *     and hit die are rewritten from the features at the new level.
 *   - a feature with advancement is added (SWNActor#_onCreateDescendantDocuments
 *     via offerFeatureAdvancement): the character is brought in line, after a
 *     confirmation if its values are not the defaults.
 *   - the base save and save bonuses are derived
 *     (SWNCharacter#prepareDerivedData), so they always follow the current
 *     features and level.
 *   - hit points are rolled from the character's hit die, which holds the whole
 *     schedule (SWNCharacter#rollHitDice via hitPointFormula).
 */
import { effectChanges } from '../documents/active-effect.mjs';

export const ADVANCEMENT_KEYS = ["ab", "hitDie", "saves", "saveBonus"];
export const SAVE_TYPES = ["physical", "evasion", "mental", "luck"];

/** Whether a feature sets one advancement value (saveBonus: any of its saves). */
function setsKey(item, key) {
  const adv = item.system.advancement ?? {};
  if (key === "saveBonus") return SAVE_TYPES.some((t) => String(adv.saveBonus?.[t] ?? "").trim() !== "");
  return String(adv[key] ?? "").trim() !== "";
}

/**
 * Whether a pending update changes a value, as opposed to merely carrying it. A
 * sheet submits every field on its form, and _preUpdate sees that undiffed
 * (v13 and v14), so "the update sets X" must mean "sets X to something new".
 * @param {Document} doc
 * @param {object} changes  Expanded.
 * @param {string} path
 */
export function changesValue(doc, changes, path) {
  if (!foundry.utils.hasProperty(changes, path)) return false;
  return foundry.utils.getProperty(changes, path) != foundry.utils.getProperty(doc._source, path);
}

/** Usual base save when no feature sets one (SWN/CWN/AWN/WWN). */
export const DEFAULT_SAVE_BASE = (level) => 16 - level;

/** A per-level list: two or more integers separated by commas and/or spaces. */
const LEVEL_LIST = /^\s*-?\d+(?:\s*[,\s]\s*-?\d+)+\s*$/;

/**
 * Evaluate an ab/saves progression at a level.
 * @param {string} text
 * @param {number} level
 * @returns {number|null}  null when blank or not a valid formula.
 */
export function evaluateProgression(text, level) {
  const source = String(text ?? "").trim();
  if (!source) return null;
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  if (LEVEL_LIST.test(source)) {
    const table = source.split(/[\s,]+/).filter(Boolean).map(Number);
    return table[Math.min(lvl, table.length) - 1];
  }
  try {
    // Math functions are in scope bare (floor, ceil, max); accept "Math.floor" too.
    const expr = source.replace(/Math\./g, "").replace(/@(level|lvl)\b/g, String(lvl));
    // Number(): a bare comparison such as "(@level >= 5)" gives a boolean.
    const value = Number(Roll.safeEval(expr));
    return Number.isFinite(value) ? Math.floor(value) : null;
  } catch (err) {
    console.warn(`swnr | advancement formula "${source}" could not be evaluated`, err);
    return null;
  }
}

/* -------------------------------------------- */
/*  Hit die schedule                            */
/* -------------------------------------------- */

const SCHEDULE_ENTRY = /^\s*(?:(\d+)\s*\+?\s*:)?\s*(.*?)\s*$/;

/**
 * Parse a hit die schedule: "1d6+2", or "1d8; 10: 2".
 * @param {string} text
 * @returns {{from:number, formula:string}[]}  Sorted by level.
 */
export function parseHitDieSchedule(text) {
  const entries = [];
  for (const part of String(text ?? "").split(";")) {
    const [, from, formula] = part.match(SCHEDULE_ENTRY) ?? [];
    if (formula) entries.push({ from: Math.max(1, Number(from) || 1), formula });
  }
  return entries.sort((a, b) => a.from - b.from);
}

/** The formula a schedule gives for one level, or null if none applies yet. */
export function hitDieAt(text, level) {
  let formula = null;
  for (const entry of parseHitDieSchedule(text)) if (entry.from <= level) formula = entry.formula;
  return formula;
}

function rollsDice(formula) {
  try {
    return new Roll(formula.replace(/@con\b/g, "0")).dice.length > 0;
  } catch {
    return false;
  }
}

/**
 * One level's hit points as a roll term. Dice get CON added and never give
 * less than 1; a fixed number is taken as is; @con places CON explicitly.
 */
function hitPointTerm(formula, conMod) {
  const con = `(${Number(conMod) || 0})`;
  if (/@con\b/.test(formula)) {
    const term = formula.replace(/@con\b/g, con);
    return rollsDice(formula) ? `max(${term}, 1)` : `(${term})`;
  }
  return rollsDice(formula) ? `max(${formula} + ${con}, 1)` : `(${formula})`;
}

/**
 * The hit points formula for levels 1 to `level`, one term per level, as the
 * rules reroll all levels' hit dice at each level-up.
 * @param {string} text   Hit die schedule.
 * @param {number} level
 * @param {number} conMod
 * @param {object} [options]
 * @param {boolean} [options.oddLevelsOnly=false]  Fragile PCs (AWN p. 48): a hit
 *   die only at odd levels, with CON on those alone.
 * @returns {string}  "" when the schedule gives nothing.
 */
export function hitPointFormula(text, level, conMod = 0, { oddLevelsOnly = false } = {}) {
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const terms = [];
  for (let l = 1; l <= lvl; l++) {
    if (oddLevelsOnly && l % 2 === 0) continue;
    const formula = hitDieAt(text, l);
    if (formula) terms.push(hitPointTerm(formula, conMod));
  }
  return terms.join(" + ");
}

/** Whether every entry of a hit die schedule is a valid roll formula. */
export function isValidHitDie(text) {
  const entries = parseHitDieSchedule(text);
  return entries.length > 0 && entries.every((e) => Roll.validate(e.formula.replace(/@con\b/g, "0")));
}

/**
 * Average hit points a schedule gives at a level (CON aside), to choose
 * between two features that both set one.
 * @returns {number}  -Infinity for an invalid schedule.
 */
function hitDieAverage(text, level) {
  try {
    if (!isValidHitDie(text)) return -Infinity;
    const formula = hitPointFormula(text, level);
    if (!formula) return -Infinity;
    const min = new Roll(formula).evaluateSync({ minimize: true }).total;
    const max = new Roll(formula).evaluateSync({ maximize: true }).total;
    return (min + max) / 2;
  } catch {
    return -Infinity;
  }
}

/**
 * What the character's features set at a level. ab, hitDie and saves are null
 * when no feature sets them, otherwise `{ value, source }` with `source` the
 * feature's name. saveBonus is the sum per save, 0 where nothing sets it.
 * @param {Iterable<Item>} items
 * @param {number} level
 * @param {object} [options]
 * @param {boolean} [options.hitDie=true]  Choose a hit die (rolls averages; skip
 *   it in data preparation).
 * @returns {{ab: ?{value:number, source:string}, hitDie: ?{value:string, source:string},
 *   saves: ?{value:number, source:string}, saveBonus: Record<string, number>}}
 */
export function advancementFromItems(items, level, { hitDie: chooseHitDie = true } = {}) {
  const result = {
    ab: null, hitDie: null, saves: null,
    saveBonus: Object.fromEntries(SAVE_TYPES.map((t) => [t, 0])),
  };
  let bestHitDieAverage = -Infinity;
  for (const item of items ?? []) {
    if (item.type !== "feature") continue;
    const adv = item.system.advancement ?? {};

    const ab = evaluateProgression(adv.ab, level);
    if (ab !== null && (result.ab === null || ab > result.ab.value)) {
      result.ab = { value: ab, source: item.name };
    }

    const saves = evaluateProgression(adv.saves, level);
    if (saves !== null && (result.saves === null || saves < result.saves.value)) {
      result.saves = { value: saves, source: item.name };
    }

    for (const type of SAVE_TYPES) {
      const bonus = evaluateProgression(adv.saveBonus?.[type], level);
      if (bonus !== null) result.saveBonus[type] += bonus;
    }

    const hitDie = String(adv.hitDie ?? "").trim();
    if (chooseHitDie && hitDie) {
      const average = hitDieAverage(hitDie, level);
      if (average > bestHitDieAverage) {
        bestHitDieAverage = average;
        result.hitDie = { value: hitDie, source: item.name };
      }
    }
  }
  return result;
}

/**
 * What each feature gives between two levels that the character must choose
 * for themselves: new arts to pick and a higher spell level. These are only
 * reported, never applied, and are per feature, since each class's arts and
 * spells are its own.
 * @param {Iterable<Item>} items
 * @param {number} from
 * @param {number} to
 * @returns {{feature: string, arts: ?{from:number, to:number}, spellLevel: ?{from:number, to:number}}[]}
 *   Only the features where something changed.
 */
export function levelGains(items, from, to) {
  const gains = [];
  for (const item of items ?? []) {
    if (item.type !== "feature") continue;
    const adv = item.system.advancement ?? {};
    const entry = { feature: item.name, arts: null, spellLevel: null };
    for (const key of ["arts", "spellLevel"]) {
      const before = evaluateProgression(adv[key], from);
      const after = evaluateProgression(adv[key], to);
      if (before !== null && after !== null && before !== after) entry[key] = { from: before, to: after };
    }
    if (entry.arts || entry.spellLevel) gains.push(entry);
  }
  return gains;
}

/**
 * The levels at which a character picks another Edge or Focus level, from the
 * world's Edges Gained at Levels and Focus Levels Gained at Levels settings:
 * free text such as "2, 5, 7, 10". Reported, not applied, like arts: the pick
 * is the player's to make.
 * @param {"edgeLevels"|"focusLevels"} setting
 * @returns {number[]}  Sorted, each once, from level 2 up. Empty when blank.
 */
export function pickLevels(setting) {
  let text = "";
  try {
    text = game.settings.get("swnr", setting);
  } catch {
    // Not registered: a unit test, or a very early call.
  }
  const levels = String(text ?? "").split(/[^0-9]+/).filter(Boolean).map(Number).filter((n) => n >= 2);
  return [...new Set(levels)].sort((a, b) => a - b);
}

/**
 * Edges and Focus levels a character gains between two levels. Edges count only
 * for a character built from them: one with no Edge has a class in their place.
 * @param {Actor} actor
 * @param {number} from
 * @param {number} to
 * @returns {{edges: number, foci: number}}
 */
export function pickGains(actor, from, to) {
  const between = (setting) => pickLevels(setting).filter((level) => level > Number(from) && level <= Number(to)).length;
  const hasEdges = actor.items.some((i) => i.type === "feature" && i.system.type === "edge");
  return { edges: hasEdges ? between("edgeLevels") : 0, foci: between("focusLevels") };
}

/**
 * Tell the user who levelled a character up what they now have to pick: new
 * arts and spell levels from the character's features, and the Edges and Focus
 * levels the world's settings give at the new level.
 * @param {Actor} actor  After the update.
 * @param {number} from
 * @param {number} to
 */
export function notifyLevelGains(actor, from, to) {
  if (!(Number(to) > Number(from))) return;
  const lines = [];
  const picks = pickGains(actor, from, to);
  if (picks.edges) lines.push(game.i18n.format(`swnr.advancement.gains.${picks.edges === 1 ? "edgeOne" : "edgeMany"}`, { count: picks.edges }));
  if (picks.foci) lines.push(game.i18n.format(`swnr.advancement.gains.${picks.foci === 1 ? "focusOne" : "focusMany"}`, { count: picks.foci }));
  for (const gain of levelGains(actor.items, from, to)) {
    const feature = gain.feature;
    const newArts = gain.arts ? gain.arts.to - gain.arts.from : 0;
    if (newArts > 0) {
      lines.push(game.i18n.format(`swnr.advancement.gains.${newArts === 1 ? "artsOne" : "artsMany"}`,
        { feature, count: newArts, total: gain.arts.to }));
    }
    if (gain.spellLevel && gain.spellLevel.to > gain.spellLevel.from) {
      lines.push(game.i18n.format("swnr.advancement.gains.spellLevel", { feature, level: gain.spellLevel.to }));
    }
  }
  if (!lines.length) return;
  ui.notifications.info(game.i18n.format("swnr.advancement.gains.notice", {
    actor: actor.name, level: to, gains: lines.join(" "),
  }), { permanent: true });
}

/**
 * Tell the user who added features to a character what those features give at
 * the character's current level: how many arts to pick and the highest spell
 * level. The level-up notice (notifyLevelGains) covers later levels.
 * @param {Actor} actor
 * @param {Item[]} added  The new embedded items.
 */
export function notifyFeatureGains(actor, added) {
  if (actor.type !== "character") return;
  const level = Number(actor.system.level.value);
  const lines = [];
  for (const item of added ?? []) {
    if (item.type !== "feature") continue;
    const adv = item.system.advancement ?? {};
    const parts = [];
    const arts = evaluateProgression(adv.arts, level);
    if (arts > 0) {
      parts.push(game.i18n.format(`swnr.advancement.gains.${arts === 1 ? "artsStartOne" : "artsStartMany"}`,
        { count: arts, level }));
    }
    const spellLevel = evaluateProgression(adv.spellLevel, level);
    if (spellLevel > 0) {
      parts.push(game.i18n.format("swnr.advancement.gains.spellLevelStart", { level: spellLevel }));
    }
    if (!parts.length) continue;
    const joined = parts.length === 2
      ? game.i18n.format("swnr.advancement.gains.and", { a: parts[0], b: parts[1] })
      : parts[0];
    lines.push(game.i18n.format("swnr.advancement.gains.featureLine", { feature: item.name, parts: joined }));
  }
  if (!lines.length) return;
  ui.notifications.info(game.i18n.format("swnr.advancement.gains.addedNotice", {
    actor: actor.name, gains: lines.join(" "),
  }), { permanent: true });
}

/**
 * Which power types on the Powers tab a feature calls for: spells if it sets
 * a spell level, arts if it sets arts, psychic powers if it grants psychic
 * Effort or psychic skill points.
 * @param {Item} item
 * @returns {Set<"spell"|"art"|"psychic">}
 */
export function powerTypesOf(item) {
  const types = new Set();
  if (item?.type !== "feature") return types;
  const adv = item.system.advancement ?? {};
  if (String(adv.spellLevel ?? "").trim()) types.add("spell");
  if (String(adv.arts ?? "").trim()) types.add("art");
  const psychicPool = (item.system.poolsGranted ?? []).some((p) =>
    p.resourceName === "Effort" && String(p.subResource ?? "").trim().toLowerCase() === "psychic");
  const psychicPoints = item.effects.some((e) => !e.disabled && effectChanges(e).some((c) =>
    c.key === "system.psySkillPointsPerLevel" && Number(c.value) > 0));
  if (psychicPool || psychicPoints) types.add("psychic");
  return types;
}

/** The character tweak that shows each power type on the Powers tab. */
const POWER_TYPE_TWEAKS = { spell: "showSpells", art: "showArts", psychic: "showPsychic" };

/**
 * After features were added to a character, show the Powers tab sections they
 * call for (see powerTypesOf). Only turns sections on, never off.
 * @param {Actor} actor
 * @param {Item[]} added  The new embedded items.
 */
export async function revealPowerTypes(actor, added) {
  if (actor.type !== "character") return;
  const changes = {};
  for (const item of added ?? []) {
    for (const type of powerTypesOf(item)) {
      const tweak = POWER_TYPE_TWEAKS[type];
      if (!actor.system.tweak?.[tweak]) changes[`system.tweak.${tweak}`] = true;
    }
  }
  if (!foundry.utils.isEmpty(changes)) await actor.update(changes);
}

/** Whether a feature sets any advancement value. */
export function hasAdvancement(item) {
  if (item?.type !== "feature") return false;
  return ADVANCEMENT_KEYS.some((key) => setsKey(item, key));
}

/**
 * Base save at a level: the best a feature sets, or 16 - level.
 * @param {Iterable<Item>} items
 * @param {number} level
 * @returns {number}
 */
export function saveBaseAt(items, level) {
  return advancementFromItems(items, level, { hitDie: false }).saves?.value ?? DEFAULT_SAVE_BASE(level);
}

/**
 * Base save and per-save bonuses at a level, for data preparation.
 * @param {Iterable<Item>} items
 * @param {number} level
 * @returns {{base: number, bonus: Record<string, number>}}
 */
export function savesAt(items, level) {
  const adv = advancementFromItems(items, level, { hitDie: false });
  return { base: adv.saves?.value ?? DEFAULT_SAVE_BASE(level), bonus: adv.saveBonus };
}

/**
 * Log parts for the derived saves going from one state to another.
 * @param {{base:number, bonus:Record<string,number>}} before
 * @param {{base:number, bonus:Record<string,number>}} after
 * @returns {string[]}
 */
function describeSaves(before, after) {
  const parts = [];
  if (before.base !== after.base) {
    parts.push(`${game.i18n.localize("swnr.advancement.log.saves")} ${before.base} → ${after.base}`);
  }
  for (const type of SAVE_TYPES) {
    if (before.bonus[type] === after.bonus[type]) continue;
    const label = game.i18n.format("swnr.advancement.log.saveBonus", {
      save: game.i18n.localize(`swnr.sheet.saves.${type}`),
    });
    parts.push(`${label} ${signed(before.bonus[type])} → ${signed(after.bonus[type])}`);
  }
  return parts;
}

/* -------------------------------------------- */
/*  Log                                         */
/* -------------------------------------------- */

const signed = (n) => (Number(n) >= 0 ? `+${Number(n)}` : `${Number(n)}`);

/**
 * One log line. Parts are pre-formatted "Label a → b" strings.
 * @param {string[]} parts
 * @param {string} [note]  Why, e.g. "Added On Target".
 * @returns {string}
 */
export function formatLogLine(parts, note) {
  const date = new Date().toISOString().slice(0, 10);
  return `[${date}] ${parts.join(" · ")}${note ? ` (${note})` : ""}`;
}

/** The log with a line added at the end. */
export function appendLog(log, line) {
  const text = String(log ?? "").trimEnd();
  return text ? `${text}\n${line}` : line;
}

/**
 * Describe what a pending update changes among the logged values.
 * @param {Actor} actor     Before the update.
 * @param {object} changes  The pending update, expanded.
 * @param {object} [options]  The update's options; `swnrHpRoll` marks a hit
 *   point roll, which is logged even if max HP comes out the same.
 * @returns {string[]}
 */
export function describeChanges(actor, changes, options = {}) {
  const system = actor.system;
  const get = (path) => foundry.utils.getProperty(changes, path);
  const has = (path) => foundry.utils.hasProperty(changes, path);
  const L = (key) => game.i18n.localize(`swnr.advancement.log.${key}`);
  const parts = [];

  const fromLevel = Number(system.level.value);
  const toLevel = has("system.level.value") ? Number(get("system.level.value")) : fromLevel;
  if (toLevel !== fromLevel) parts.push(`${L("level")} ${fromLevel} → ${toLevel}`);

  if (has("system.level.expToLevel")) {
    const before = Number(system.level.expToLevel);
    const after = Number(get("system.level.expToLevel"));
    if (before !== after) parts.push(`${L("expToLevel")} ${before} → ${after}`);
  }
  if (has("system.ab")) {
    const before = Number(system.ab);
    const after = Number(get("system.ab"));
    if (before !== after) parts.push(`${L("ab")} ${signed(before)} → ${signed(after)}`);
  }
  if (has("system.hitDie")) {
    const before = String(system.hitDie);
    const after = String(get("system.hitDie"));
    if (before !== after) parts.push(`${L("hitDie")} ${before} → ${after}`);
  }
  if (toLevel !== fromLevel) {
    parts.push(...describeSaves(savesAt(actor.items, fromLevel), savesAt(actor.items, toLevel)));
    // Unspent skill points only with a level change: editing them by hand is
    // not advancement.
    for (const [path, key] of [["system.unspentSkillPoints", "skillPoints"], ["system.unspentPsySkillPoints", "psySkillPoints"]]) {
      if (!has(path)) continue;
      const before = Number(foundry.utils.getProperty(actor, path));
      const after = Number(get(path));
      if (before !== after) parts.push(`${L(key)} ${before} → ${after}`);
    }
    if (toLevel > fromLevel) {
      const picks = pickGains(actor, fromLevel, toLevel);
      if (picks.edges) parts.push(`${L("edges")} +${picks.edges}`);
      if (picks.foci) parts.push(`${L("foci")} +${picks.foci}`);
    }
    for (const gain of levelGains(actor.items, fromLevel, toLevel)) {
      for (const key of ["arts", "spellLevel"]) {
        if (!gain[key]) continue;
        const label = game.i18n.format(`swnr.advancement.log.${key}`, { feature: gain.feature });
        parts.push(`${label} ${gain[key].from} → ${gain[key].to}`);
      }
    }
  }
  if (options.swnrHpRoll && has("system.health.max")) {
    parts.push(`${L("hp")} ${Number(system.health.max)} → ${Number(get("system.health.max"))}`);
  }
  // Rolled attributes applied from a stat roll card (chat.mjs).
  if (options.swnrStatRoll) {
    for (const key of ["str", "dex", "con", "int", "wis", "cha"]) {
      const path = `system.stats.${key}.base`;
      if (!has(path)) continue;
      const before = Number(foundry.utils.getProperty(actor._source, path));
      const after = Number(get(path));
      if (before !== after) parts.push(`${game.i18n.localize(`swnr.stat.short.${key}`)} ${before} → ${after}`);
    }
  }
  return parts;
}

/**
 * Add a log line for a pending update to the update itself. Called from
 * SWNActor#_preUpdate after everything else has written into `changes`.
 * @param {Actor} actor
 * @param {object} changes
 * @param {object} options   `options.swnrAdvancementNote` explains the change;
 *   `options.swnrHpRoll` ({ total, hitDie, level }) marks a hit point roll;
 *   `options.swnrStatRoll` ({ formula }) rolled attributes.
 */
export function logChanges(actor, changes, options) {
  if (actor.type !== "character") return;
  // The GM editing the log by hand: leave that edit alone.
  if (changesValue(actor, changes, "system.advancementLog")) return;
  const parts = describeChanges(actor, changes, options ?? {});
  if (!parts.length) return;
  const hpRoll = options?.swnrHpRoll;
  const statRoll = options?.swnrStatRoll;
  let note = options?.swnrAdvancementNote;
  if (!note && hpRoll) {
    note = game.i18n.format("swnr.advancement.noteHpRoll", { total: hpRoll.total, hitDie: hpRoll.hitDie, level: hpRoll.level });
  } else if (!note && statRoll) {
    note = statRoll.formula
      ? game.i18n.format("swnr.advancement.noteStatRoll", { formula: statRoll.formula })
      : game.i18n.localize("swnr.advancement.noteStatRollPlain");
  }
  const line = formatLogLine(parts, note);
  foundry.utils.setProperty(changes, "system.advancementLog", appendLog(actor.system.advancementLog, line));
}

/* -------------------------------------------- */
/*  Level change and new features               */
/* -------------------------------------------- */

/**
 * Attack bonus and hit die from the character's features at a level, written
 * into a pending update where the update does not set them itself.
 * @param {Actor} actor
 * @param {object} changes
 * @param {number} level
 */
export function applyFeatureAdvancement(actor, changes, level) {
  const adv = advancementFromItems(actor.items, level);
  if (adv.ab && !changesValue(actor, changes, "system.ab")) {
    foundry.utils.setProperty(changes, "system.ab", adv.ab.value);
  }
  if (adv.hitDie && !changesValue(actor, changes, "system.hitDie")) {
    foundry.utils.setProperty(changes, "system.hitDie", adv.hitDie.value);
  }
}

/**
 * Skill points for the levels gained, added to the unspent points in a pending
 * update. The per-level amounts are the character's prepared values, so active
 * effects count (Expert or Educated +1; a psychic class -1 general and +1
 * psychic). Nothing is taken back on a level down; a value the update sets
 * itself is left alone.
 * @param {Actor} actor
 * @param {object} changes
 * @param {number} from
 * @param {number} to
 */
export function applySkillPointsPerLevel(actor, changes, from, to) {
  const gained = Math.floor(Number(to)) - Math.floor(Number(from));
  if (!(gained > 0)) return;
  const pools = [
    ["system.unspentSkillPoints", actor.system.skillPointsPerLevel],
    ["system.unspentPsySkillPoints", actor.system.psySkillPointsPerLevel],
  ];
  for (const [path, perLevel] of pools) {
    const points = Math.max(0, Math.floor(Number(perLevel) || 0)) * gained;
    if (!points || changesValue(actor, changes, path)) continue;
    const current = Number(foundry.utils.getProperty(actor._source, path)) || 0;
    foundry.utils.setProperty(changes, path, current + points);
  }
}

/** Schema initial of a character field, to tell a default from a GM's value. */
function initialOf(actor, path) {
  const field = actor.system.schema.getField(path);
  const initial = field?.initial;
  return typeof initial === "function" ? initial() : initial;
}

/**
 * After features with advancement were added to a character, bring its attack
 * bonus and hit die in line with them. Values still at their defaults are
 * changed directly; if any value to change was set to something else, the user
 * is asked first. Saves are derived and need no update, but their changes go
 * in the log.
 * @param {Actor} actor
 * @param {Item[]} added  The new embedded items.
 */
export async function offerFeatureAdvancement(actor, added) {
  if (actor.type !== "character") return;
  const features = added.filter(hasAdvancement);
  if (!features.length) return;

  // Only the values the new features set: a feature that sets saves alone says
  // nothing about the attack bonus, even if another feature would change it.
  const keys = new Set(ADVANCEMENT_KEYS.filter((key) => features.some((f) => setsKey(f, key))));
  const level = Number(actor.system.level.value);
  const addedIds = new Set(added.map((i) => i.id));
  const now = advancementFromItems(actor.items, level);
  const L = (key) => game.i18n.localize(`swnr.advancement.log.${key}`);

  const changes = {};
  const parts = [];
  let customised = false;

  if (keys.has("ab") && now.ab && now.ab.value !== Number(actor.system.ab)) {
    changes["system.ab"] = now.ab.value;
    parts.push(`${L("ab")} ${signed(actor.system.ab)} → ${signed(now.ab.value)}`);
    customised ||= Number(actor.system.ab) !== Number(initialOf(actor, "ab"));
  }
  if (keys.has("hitDie") && now.hitDie && now.hitDie.value !== String(actor.system.hitDie)) {
    changes["system.hitDie"] = now.hitDie.value;
    parts.push(`${L("hitDie")} ${actor.system.hitDie} → ${now.hitDie.value}`);
    customised ||= String(actor.system.hitDie) !== String(initialOf(actor, "hitDie"));
  }
  // Derived: these change whatever the user answers below.
  const savesBefore = savesAt(actor.items.filter((i) => !addedIds.has(i.id)), level);
  const savesAfter = { base: now.saves?.value ?? DEFAULT_SAVE_BASE(level), bonus: now.saveBonus };
  const saveParts = describeSaves(savesBefore, savesAfter);
  parts.push(...saveParts);
  if (!parts.length) return;

  const names = features.map((f) => f.name).join(", ");
  if (customised && !foundry.utils.isEmpty(changes)) {
    const list = parts.map((p) => `<li>${foundry.utils.escapeHTML(p)}</li>`).join("");
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("swnr.advancement.confirmTitle") },
      content: `<p>${game.i18n.format("swnr.advancement.confirmBody", {
        actor: foundry.utils.escapeHTML(actor.name),
        features: foundry.utils.escapeHTML(names),
      })}</p><ul>${list}</ul>`,
      rejectClose: false,
    });
    if (!confirmed) {
      // The derived saves have changed regardless; record that much.
      if (saveParts.length) {
        const line = formatLogLine(saveParts,
          game.i18n.format("swnr.advancement.noteAdded", { features: names }));
        await actor.update({ "system.advancementLog": appendLog(actor.system.advancementLog, line) });
      }
      return;
    }
  }

  const line = formatLogLine(parts, game.i18n.format("swnr.advancement.noteAdded", { features: names }));
  changes["system.advancementLog"] = appendLog(actor.system.advancementLog, line);
  await actor.update(changes);
  if (Object.keys(changes).length > 1) {
    ui.notifications.info(game.i18n.format("swnr.advancement.applied", {
      actor: actor.name,
      changes: parts.join(", "),
    }));
  }
}
