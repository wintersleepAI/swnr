import { isHeroicDamageEnabled, heroicHitPoints } from '../helpers/heroic.mjs';
import { rememberEncumbrance, noticeEncumbranceChange } from '../helpers/encumbrance.mjs';
import { applyLevelProgression } from '../helpers/level-progression.mjs';
import { logChanges, notifyFeatureGains, notifyLevelGains, offerFeatureAdvancement, revealPowerTypes } from '../helpers/advancement.mjs';
import { skillRefKey } from '../helpers/utils.mjs';
import { actorChangeNeedsSync, itemsNeedSync, syncGrantedItems } from '../helpers/granted-items.mjs';

/**
 * Every skill in the configured skill lists, as [key, name] pairs for roll data.
 *
 * Named from the same localized strings initSkills() builds skill items from, so a seeded
 * key and an owned one always agree. Looking up ~90 names and keying each is most of what
 * building skill roll data costs, and roll data is built often: once per formula-valued
 * active effect change on every actor preparation. So the pairs are worked out once and
 * reused. They are worked out again if the language or the number of configured skills
 * changes (a module adding skills after the first preparation), and not kept while
 * localization has yet to load, when every lookup would come back as its own key.
 * @returns {Array<[string, string]>}
 */
let skillKeyCache = { signature: null, pairs: [] };
function configuredSkillKeys() {
  const lists = Object.entries(CONFIG.SWN.skills ?? {});
  const count = lists.reduce((sum, [, list]) => sum + list.length, 0);
  const signature = `${game.i18n.lang}:${count}`;
  if (skillKeyCache.signature === signature) {
    return skillKeyCache.pairs;
  }
  const pairs = [];
  for (const [set, list] of lists) {
    for (const element of list) {
      const path = `swnr.skills.${set}.${element}.name`;
      const name = game.i18n.localize(path);
      if (name !== path) {
        pairs.push([skillRefKey(name), name]);
      }
    }
  }
  if (pairs.length) {
    skillKeyCache = { signature, pairs };
  }
  return pairs;
}

/**
 * Extend the base Actor document by defining a custom roll data structure which is ideal for the Simple system.
 * @extends {Actor}
 */
export class SWNActor extends Actor {
  /** @override */
  prepareData() {
    // Prepare data for the actor. Calling the super version of this executes
    // the following, in order: data reset (to clear active effects),
    // prepareBaseData(), prepareEmbeddedDocuments() (including active effects),
    // prepareDerivedData().
    super.prepareData();
  }

  /** @override */
  prepareBaseData() {
    // Core prepareBaseData() runs _clearData(), which (as of v13/v14)
    // initializes this.tokenActiveEffectChanges, this.overrides, statuses,
    // and _completedActiveEffectPhases. applyActiveEffects() relies on those,
    // so super MUST be called or effect application throws during _initialize.
    super.prepareBaseData();
    // Data modifications in this step occur before processing embedded
    // documents or derived data.
  }

  /**
   * @override
   * Augment the actor source data with additional dynamic data that isn't
   * handled by the actor's DataModel. Data calculated in this step should be
   * available both inside and outside of character sheets (such as if an actor
   * is queried and has a roll executed directly from it).
   */
  prepareDerivedData() {
    super.prepareDerivedData();
    const actorData = this;
    const flags = actorData.flags.swnr || {};
    rememberEncumbrance(this);
  }

  // Encumbrance can change through the actor (Strength, carried currency) or its
  // items and effects. Core re-prepares the actor before each of these runs.

  /**
   * @override
   * A character changing level picks up what goes with the new level (the XP for
   * the next one, and whatever swnr.preLevelChange listeners add) in the same
   * update. See helpers/level-progression.mjs.
   */
  async _preUpdate(changes, options, user) {
    const allowed = await super._preUpdate(changes, options, user);
    if (allowed === false) return false;
    if (this.type !== "character") return;
    const to = foundry.utils.getProperty(changes, "system.level.value");
    const from = this.system.level?.value;
    if (to !== undefined && to !== null && Number(to) !== Number(from)) {
      options.swnrLevelChange = { from, to: Number(to) };
      if (!applyLevelProgression(this, changes, { from, to: Number(to), userId: user.id })) return false;
    }
    // Last, so it sees what the level change and its hook listeners added.
    logChanges(this, changes, options);
  }

  /** @override */
  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    noticeEncumbranceChange(this, userId);
    // A level window or a commitment a granted item depends on may have changed.
    if (userId === game.user.id && actorChangeNeedsSync(this, changed)) {
      syncGrantedItems(this);
    }
    if (options.swnrLevelChange) {
      Hooks.callAll("swnr.levelChange", this, { ...options.swnrLevelChange, userId });
      // Going up: offer the user who levelled the character a hit point roll.
      // rollHitDice asks first, and skips a level already rolled for.
      const { from, to } = options.swnrLevelChange;
      // New arts and spell levels are the player's to pick: say what they are.
      if (userId === game.user.id) notifyLevelGains(this, from, to);
      if (userId === game.user.id && Number(to) > Number(from) && !options.swnrSkipHpRoll) {
        this.system.rollHitDice?.(false);
      }
    }
  }

  /** @override */
  _onCreateDescendantDocuments(parent, collection, documents, data, options, userId) {
    super._onCreateDescendantDocuments(parent, collection, documents, data, options, userId);
    noticeEncumbranceChange(this, userId);
    // A feature that sets attack bonus, hit die or saves: only the user who added
    // it is asked about applying them.
    // The Character Builder (helpers/builder/apply.mjs) does these itself and
    // waits for them, so the hit point roll that follows sees the new hit die.
    if (collection === "items" && userId === game.user.id && parent === this && !options.swnrBuilder) {
      offerFeatureAdvancement(this, documents);
      // Arts to pick and spell level from a new class, at the current level.
      notifyFeatureGains(this, documents);
      // Show the spells, arts or psychic sections of the Powers tab they use.
      revealPowerTypes(this, documents);
    }
    // Items given by the items just added (helpers/granted-items.mjs).
    if (collection === "items" && userId === game.user.id && parent === this
        && !options.swnrGrantSync && itemsNeedSync(documents)) {
      syncGrantedItems(this);
    }
  }

  /** @override */
  _onUpdateDescendantDocuments(parent, collection, documents, changes, options, userId) {
    super._onUpdateDescendantDocuments(parent, collection, documents, changes, options, userId);
    noticeEncumbranceChange(this, userId);
    // Grants edited, or cyberware switched off or on.
    if (collection === "items" && userId === game.user.id && parent === this && itemsNeedSync(documents, changes)) {
      syncGrantedItems(this);
    }
  }

  /** @override */
  _onDeleteDescendantDocuments(parent, collection, documents, ids, options, userId) {
    super._onDeleteDescendantDocuments(parent, collection, documents, ids, options, userId);
    noticeEncumbranceChange(this, userId);
    // What a deleted item granted goes with it.
    if (collection === "items" && userId === game.user.id && parent === this
        && !options.swnrGrantSync && itemsNeedSync(documents)) {
      syncGrantedItems(this);
    }
  }

  /**
   * @override
   * Under the heroic damage option an NPC brought in from a compendium starts with
   * one hit point per hit die, where the stat block's own figure is a rolled total.
   */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    // A new character starts with the XP its level needs from the world's table,
    // unless the data being created already says (an import, a duplicate).
    if (this.type === "character" && !foundry.utils.hasProperty(data, "system.level.expToLevel")) {
      const changes = {};
      applyLevelProgression(this, changes, { from: null, to: this.system.level.value, userId: user.id });
      if (!foundry.utils.isEmpty(changes)) this.updateSource(changes);
    }
    // Core starts every token Hostile. A copy, an import, or anything else that
    // arrives with a disposition keeps it.
    const disposition = CONFIG.SWN.defaultDispositions[this.type];
    if (disposition !== undefined && !foundry.utils.hasProperty(data, "prototypeToken.disposition")) {
      this.updateSource({ "prototypeToken.disposition": disposition });
    }
    if (options?.fromCompendium && this.type === "npc" && isHeroicDamageEnabled()) {
      const hitPoints = heroicHitPoints(String(this.system.hitDice ?? "").split("+")[0].trim());
      if (hitPoints !== null && hitPoints > 0) {
        this.updateSource({ "system.health": { value: hitPoints, max: hitPoints } });
      }
    }
  }

  /**
   * @override
   * Soak total is the sum of several stored values rather than one of its own, so
   * a change made from the token HUD is handed to the data model to spread over
   * them. Everything else is a plain field and takes the core path.
   */
  async modifyTokenAttribute(attribute, value, isDelta = false, isBar = true) {
    if (attribute === "soakTotal" && typeof this.system.setSoakTotal === "function") {
      const allowed = Hooks.call("modifyTokenAttribute", { attribute, value, isDelta, isBar }, {}, this);
      if (allowed !== false) {
        const current = this.system.soakTotal?.value ?? 0;
        await this.system.setSoakTotal(isDelta ? current + value : value);
      }
      return this;
    }
    return super.modifyTokenAttribute(attribute, value, isDelta, isBar);
  }

  /**
   *
   * @override
   * Augment the actor's default getRollData() method by appending the data object
   * generated by the its DataModel's getRollData(), or null. This polymorphic
   * approach is useful when you have actors & items that share a parent Document,
   * but have slightly different data preparation needs.
   */
  getRollData() {
    const rollData = { ...super.getRollData(), ...(this.system.getRollData?.() ?? null) };
    rollData.skills = this._skillRollData();
    return rollData;
  }

  /**
   * Skills are Items, so they are absent from the system data roll data is built from.
   * Expose them as `@skills.<name>.rank`, keyed by skillRefKey() exactly as pool formulas
   * and active effect values address them (helpers/utils.mjs#resolveSkillRefs), so
   * "Know Magic" is `@skills.know_magic.rank` everywhere.
   *
   * Every skill in the configured skill lists is seeded at the untrained rank first, so a
   * formula naming a standard skill still resolves on an actor who never bought it. An
   * unresolved `@` reference is left in the formula and breaks the roll -- which is why
   * Roll.validate neutralises references before parsing -- so a missing key is not a
   * quiet zero the way it is in the pool formulas. Untrained reads -1 in both.
   * @returns {Record<string, {name?: string, rank?: number, highest?: number}>}
   * @private
   */
  _skillRollData() {
    const skills = {};
    let highestPsychic = 0;
    const psionic = game.i18n
      .localize("swnr.skills.labels.psionic")
      .toLocaleLowerCase();

    // Fresh entries on every call, so no two actors' roll data share an object.
    for (const [key, name] of configuredSkillKeys()) {
      skills[key] = { name, rank: -1 };
    }

    for (const skill of this.itemTypes.skill) {
      skills[skillRefKey(skill.name)] = { name: skill.name, rank: skill.system.rank };
      if (String(skill.system.source ?? "").toLocaleLowerCase() === psionic) {
        highestPsychic = Math.max(highestPsychic, Number(skill.system.rank) || 0);
      }
    }

    // `@skills.psychic.highest` mirrors the pool formulas. Merge rather than assign so a
    // skill genuinely named "Psychic" stays reachable as `@skills.psychic.rank`.
    skills.psychic = Object.assign(skills.psychic ?? {}, { highest: highestPsychic });
    return skills;
  }

  /**
   * What this actor brings to an initiative roll, apart from the die itself.
   * Side initiative (documents/combat.mjs) compares these across a side.
   * @returns {{adv: boolean, mods: number[], total: number, data: object}}
   *   `adv`: roll twice and keep the better; `mods`: the flat modifiers, in the
   *   order they are added; `total`: their sum; `data`: roll data to roll with.
   */
  getInitiativeParts() {
    const num = (value) => Number(value) || 0;
    // Flat initiative modifier, e.g. CWN reflex cyberware. Lives on the base actor
    // (and on ships), so characters, npcs, and ships can all carry one.
    const initMod = (actor) => num(actor.system.initiative?.mod);
    const parts = (adv, mods, actor) => ({
      adv: Boolean(adv),
      mods,
      total: mods.reduce((sum, mod) => sum + mod, 0),
      data: actor.getRollData(),
    });

    // For starship actors, use the pilot's initiative. The ship's own modifier
    // applies either way -- it belongs to the hull, not to whoever is in the chair.
    if (this.type === "ship") {
      const shipMod = initMod(this);
      const pilotId = this.system.roles.bridge;
      const pilot = pilotId ? game.actors?.get(pilotId) : null;
      if (pilot && pilot.type === "character") {
        const statMod = Math.max(num(pilot.system.stats.int.mod), num(pilot.system.stats.dex.mod));
        // Use pilot's advInit flag if set.
        return parts(pilot.system?.tweak?.advInit, [statMod, initMod(pilot), shipMod], pilot);
      }
      // No pilot assigned: the ship rolls on its own, with no stat to draw on.
      return parts(false, [shipMod], this);
    }

    // Everyone else: Dexterity, which an NPC does not have.
    return parts(this.system?.tweak?.advInit, [num(this.system.stats?.dex?.mod), initMod(this)], this);
  }

  /**
   * The initiative roll for this actor, unevaluated.
   *
   * NOTE: this shadows core's Actor#rollInitiative, which rolls for the actor's
   * combatants in the active combat. SWNCombatant#getInitiativeRoll relies on it.
   * @returns {Roll}
   */
  rollInitiative(options = {}) {
    // Render a flat modifier as a formula suffix. A negative becomes ` - n` rather
    // than ` + -n`, which the roll parser rejects; zero or unset contributes
    // nothing, so the formula stays clean when no modifier applies.
    const signed = (n) => {
      if (!n) {
        return '';
      }
      return n < 0 ? ` - ${Math.abs(n)}` : ` + ${n}`;
    };
    const { adv, mods, data } = this.getInitiativeParts();
    const formula = `${adv ? "2d8kh1" : "1d8"}${mods.map(signed).join('')}`;
    return new Roll(formula, data);
  }

  static getDefaultArtwork(itemData) {
    let itemType = itemData.type;
    if (itemType in CONFIG.SWN.defaultImg) {
      return { img: `${CONFIG.SWN.actorIconPath}/${CONFIG.SWN.defaultImg[itemType]}`,
              texture: { src: `${CONFIG.SWN.actorIconPath}/${CONFIG.SWN.defaultImg[itemType]}` }
       };
    } else {
      return { texture: { src: this.DEFAULT_ICON } };
    }
  }
}
