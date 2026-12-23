import { resolveSkillRefs } from '../helpers/utils.mjs';

/**
 * Active effects for the system. See docs/active-effects.md.
 *
 * Core applies an effect's changes after embedded documents are prepared and
 * before the actor's derived data, so a change has to target a stored field
 * that the derived data or a roll reads afterwards (`system.baseAc`, not
 * `system.ac`). This class adds three things on top of core:
 *
 *  - Suppression by the item an effect sits on: a focus's level 2 benefit
 *    below level 2, cyberware that is disabled, gear that is not readied.
 *  - `@skills.<name>.rank` in a change value.
 *  - On v13, formulas in a change value (`15 + ceil(@lvl / 2)`). v14 resolves
 *    them itself; v13 casts the value with Number() and gets NaN.
 */
export class SWNActiveEffect extends ActiveEffect {
  /**
   * @override
   * Flags under `flags.swnr` on the effect, all opt-in:
   *   minLevel     the effect applies once its feature's `system.level` reaches this
   *   whenReadied  the effect applies only while its gear's location is "readied"
   * Disabled cyberware never applies its effects.
   */
  get isSuppressed() {
    return super.isSuppressed || this.suppressedByItem;
  }

  /**
   * @override
   * Core names the source from `origin` alone (the same on v13 and v14), and
   * compendium effects carry no origin, so the sheets' Source column read
   * "None". An effect on an item, or applied from one, is from that item.
   */
  get sourceName() {
    if (this.parent?.documentName === "Item") return this.parent.name;
    if (!this.origin && this.parent?.documentName === "Actor") return this.parent.name;
    return super.sourceName;
  }

  /** @returns {boolean} Is this effect held back by the state of its item? */
  get suppressedByItem() {
    const item = this.parent;
    if (item?.documentName !== "Item") return false;
    const system = item.system ?? {};
    if (item.type === "cyberware" && system.disabled) return true;
    const flags = this.flags?.swnr ?? {};
    const minLevel = Number(flags.minLevel) || 0;
    if (minLevel > 0 && (Number(system.level) || 0) < minLevel) return true;
    if (flags.whenReadied && system.location !== "readied") return true;
    return false;
  }

  /**
   * @override
   * v14 only (v13 has no static applyChange). `change` is the copy core made
   * for this application, so its value can be rewritten in place.
   */
  static applyChange(targetDoc, change, options = {}) {
    if (targetLacksKey(targetDoc, change)) return {};
    if (typeof change?.value === "string") change.value = resolveSkillRefs(change.value, targetDoc);
    zeroNullNumber(targetDoc, change);
    return super.applyChange(targetDoc, change, options);
  }
}

/**
 * v13's ActiveEffect#apply, with formulas resolved first. Installed on the
 * prototype by registerActiveEffect() on v13 only: on v14 the instance method
 * is deprecated and core never calls it.
 * @this {SWNActiveEffect}
 */
function applyV13(actor, change) {
  if (targetLacksKey(actor, change)) return {};
  change.value = resolveChangeValueV13(actor, change);
  zeroNullNumber(actor, change);
  return ActiveEffect.prototype.apply.call(this, actor, change);
}

/**
 * The number field a change's key names on a document, if it names one.
 * @param {Actor} doc
 * @param {string} key
 * @returns {foundry.data.fields.NumberField|null}
 */
function numberFieldFor(doc, key) {
  key = String(key ?? "");
  const field = key.startsWith("system.")
    ? doc.system?.schema?.getField(key.slice(7))
    : doc.schema?.getField(key);
  return field instanceof foundry.data.fields.NumberField ? field : null;
}

/**
 * Does a change name a system property this actor does not have? An NPC has no
 * attributes, so "Dexterity 18" cyberware has nothing to change on one. Core
 * would write the value to a property nothing reads, and on v14 warn about each
 * missing @reference in its formula, every time the actor is prepared.
 * @param {Actor} doc
 * @param {{key: string}} change
 * @returns {boolean}
 */
function targetLacksKey(doc, change) {
  const key = String(change?.key ?? "");
  if (!key.startsWith("system.") || !doc?.system?.schema) return false;
  if (doc.system.schema.getField(key.slice(7))) return false;
  return foundry.utils.getProperty(doc, key) === undefined;
}

/**
 * A nullable number with nothing in it (the initiative modifier, an attribute's
 * Mod Modifier) counts as 0 for a change, where core would fail to add to null.
 * Only the prepared value is touched; the stored one stays null.
 * @param {Actor} doc
 * @param {{key: string}} change
 */
function zeroNullNumber(doc, change) {
  if (!numberFieldFor(doc, change?.key)) return;
  if (foundry.utils.getProperty(doc, change.key) == null) foundry.utils.setProperty(doc, change.key, 0);
}

/**
 * The value v13 should cast for a change: a formula aimed at a number field is
 * evaluated against the actor's roll data; anything else is left alone, so a
 * dice string written to a string field stays a string.
 * @param {Actor} actor
 * @param {{key: string, value: *}} change
 * @returns {*}
 */
function resolveChangeValueV13(actor, change) {
  const value = change.value;
  if (typeof value !== "string" || value.trim() === "" || Number.isFinite(Number(value))) return value;
  const key = String(change.key ?? "");
  if (!numberFieldFor(actor, key)) return value;
  try {
    const formula = resolveSkillRefs(value, actor);
    const expression = Roll.replaceFormulaData(formula, actor.getRollData(), { missing: "0" });
    return String(Roll.safeEval(expression));
  } catch (err) {
    console.warn(`swnr | Could not evaluate the active effect value "${value}" for ${key}`, err);
    return value;
  }
}

/**
 * An effect's changes: `system.changes` on v14, `changes` on v13.
 * @param {ActiveEffect} effect
 * @returns {object[]}
 */
export function effectChanges(effect) {
  const changes = effect?.system?.changes ?? effect?.changes;
  return Array.isArray(changes) ? changes : [];
}

/** Make SWNActiveEffect the effect class. Call from the init hook. */
export function registerActiveEffect() {
  if (game.release.generation < 14) SWNActiveEffect.prototype.apply = applyV13;
  CONFIG.ActiveEffect.documentClass = SWNActiveEffect;
}
