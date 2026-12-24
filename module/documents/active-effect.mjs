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
   *   minLevel        the effect applies once its feature's `system.level` reaches this
   *   whenReadied     the effect applies only while its gear's location is "readied"
   *   whileCommitted  the effect applies only while its power has Effort (or any
   *                   pool) committed on the actor, as `effortCommitments` records it
   *   untilSceneEnd   the effect is switched off when the scene ends (endSceneEffects)
   *   onUse           the effect is switched on when its power is used and its cost
   *                   paid (activateOnUseEffects)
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
    return this._itemHold() !== null;
  }

  /**
   * Why the effect is held back, for the sheets' Waiting section, or "" when
   * nothing holds it back. Independent of the effect's own on/off switch.
   * @returns {string}
   */
  get suppressionReason() {
    const hold = this._itemHold();
    if (hold) return game.i18n.format(`swnr.effects.waiting.${hold.key}`, hold.data ?? {});
    return super.isSuppressed ? game.i18n.localize("swnr.effects.waiting.other") : "";
  }

  /**
   * The state of the item that holds this effect back, if any. Not a private
   * method: core can read isSuppressed while the document is being built.
   * @returns {{key: string, data?: object}|null}
   */
  _itemHold() {
    const item = this.parent;
    if (item?.documentName !== "Item") return null;
    const system = item.system ?? {};
    if (item.type === "cyberware" && system.disabled) return { key: "cyberware" };
    const flags = this.flags?.swnr ?? {};
    const minLevel = Number(flags.minLevel) || 0;
    if (minLevel > 0 && (Number(system.level) || 0) < minLevel) {
      return { key: "level", data: { level: minLevel } };
    }
    if (flags.whenReadied && system.location !== "readied") return { key: "readied" };
    if (flags.whileCommitted && !hasCommitment(item.actor, item.id)) return { key: "committed" };
    return null;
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
 * Does the actor have anything committed for this power? A commitment is made
 * when a power's pool cost with a commit, scene or day cadence is paid, and is
 * gone once it is released by hand or by the refresh of its cadence.
 * @param {Actor|null} actor
 * @param {string} powerId
 * @returns {boolean}
 */
function hasCommitment(actor, powerId) {
  const commitments = actor?.system?.effortCommitments;
  if (!commitments || typeof commitments !== "object") return false;
  return Object.values(commitments).some((list) =>
    Array.isArray(list) && list.some((c) => c?.powerId === powerId));
}

/**
 * The effects on an actor's items (and the actor itself) that carry a flag and
 * whose disabled state is not yet `disabled`, grouped by the document that holds them.
 * @param {Actor} actor
 * @param {string} flag      a key under `flags.swnr`
 * @param {boolean} disabled the state wanted
 * @param {Item[]} [items]   only these items (default: all the actor's items, and the actor)
 * @returns {Map<foundry.abstract.Document, object[]>}
 */
function effectUpdates(actor, flag, disabled, items = null) {
  const parents = items ?? [actor, ...actor.items];
  const byParent = new Map();
  for (const parent of parents) {
    const updates = parent.effects
      .filter((e) => e.flags?.swnr?.[flag] && e.disabled !== disabled)
      .map((e) => ({ _id: e.id, disabled }));
    if (updates.length) byParent.set(parent, updates);
  }
  return byParent;
}

async function applyEffectUpdates(byParent) {
  let count = 0;
  for (const [parent, updates] of byParent) {
    await parent.updateEmbeddedDocuments("ActiveEffect", updates);
    count += updates.length;
  }
  return count;
}

/**
 * Switch off every effect flagged `untilSceneEnd` on the actor and its items.
 * refreshActor calls it for a scene's end and a night's rest.
 * @param {Actor} actor
 * @returns {Promise<string[]>} the names of the effects switched off
 */
export async function endSceneEffects(actor) {
  const byParent = effectUpdates(actor, "untilSceneEnd", true);
  const names = [...byParent].flatMap(([parent, updates]) =>
    updates.map((u) => parent.effects.get(u._id)?.name).filter(Boolean));
  await applyEffectUpdates(byParent);
  return names;
}

/**
 * Switch on the effects of a power flagged `onUse`. The power calls it once its
 * cost is paid (or when it is used, if it has no cost to pay by button).
 * @param {Item} power
 * @returns {Promise<number>} how many were switched on
 */
export async function activateOnUseEffects(power) {
  if (!power?.actor || !power.isOwner) return 0;
  return applyEffectUpdates(effectUpdates(power.actor, "onUse", false, [power]));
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
