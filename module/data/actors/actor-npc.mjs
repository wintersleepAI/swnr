import SWNActorBase from './base-actor.mjs';
import SWNShared from '../shared.mjs';
import { isHeroicDamageEnabled, heroicHitPoints } from '../../helpers/heroic.mjs';
import { chatModeOption, resolveSkillRefs } from '../../helpers/utils.mjs';

export default class SWNNPC extends SWNActorBase {
  static LOCALIZATION_PREFIXES = [
    ...super.LOCALIZATION_PREFIXES,
    'SWN.Actor.NPC',
    'SWN.Actor.base', // Add base actor localization for tweak fields
  ];
  //Regexs for parsing hit dice
  static numberRegex = /^\d+$/;
  static hitDiceD8Regex = /^\d+d$/;
  static hitDiceRegex = /^\d+[Dd]\d+$/;
  static hpRegex = /^\d+\s?[hH][pP]\s?$/;

  // Soak total is derived (base soak plus armor soak), so it has no schema field
  // for core to offer as a token bar. See SWNTokenDocument.
  static derivedTokenBars = ["soakTotal"];

  /** @override */
  get soakArmor() {
    if (!game.settings.get("swnr", "useCWNArmor")) return [];
    return this.parent.items.filter(
      (i) => i.type === "armor" && i.system.soak.max > 0
    );
  }

  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();
    schema.armorType = SWNShared.stringChoices("street", CONFIG.SWN.armorTypes);
    schema.skillBonus = SWNShared.requiredNumber(0);
    schema.attacks = new fields.SchemaField({
      damage: SWNShared.diceString("d6"),
      bonusDamage: SWNShared.requiredNumber(0),
      number: SWNShared.requiredNumber(1),
      name: SWNShared.emptyString(),
      trauma: new fields.SchemaField({
        die: SWNShared.diceString("1d6"),
        rating: SWNShared.nullableNumber(),
      }),
      shock: new fields.SchemaField({
        dmg: SWNShared.diceString("0"),
        ac: SWNShared.requiredString(""),
      }),
    });
    schema.hitDice = SWNShared.requiredString("1d8");
    schema.saves = SWNShared.requiredNumber(0);
    schema.moralScore = SWNShared.requiredNumber(6);
    // XP an NPC in the party has been awarded. A tally only: NPCs have no levels to
    // spend it on, so there is no cap, and it keeps the fractions of a half share.
    schema.xp = SWNShared.requiredNumber(0, 0, false);
    schema.reaction = SWNShared.stringChoices("unknown", CONFIG.SWN.reactionTypes);
    schema.homeworld = SWNShared.emptyString();
    schema.faction = SWNShared.emptyString();
    //TODO contents to HTML?
    schema.notes = new fields.SchemaField({
      left: new fields.SchemaField({
        label: SWNShared.emptyString(),
        contents: SWNShared.emptyString(),
      }),
      right: new fields.SchemaField({
        label: SWNShared.emptyString(),
        contents: SWNShared.emptyString(),
      }),
      public: new fields.SchemaField({
        label: SWNShared.emptyString(),
        contents: SWNShared.emptyString(),
      })
    });
    schema.baseSoakTotal = new fields.SchemaField({
      value: SWNShared.requiredNumber(0),
      max: SWNShared.requiredNumber(0),
    });

    // Add tweak schema for power toggles (subset of character tweaks)
    schema.tweak = new fields.SchemaField({
      showCyberware: new fields.BooleanField({initial: true}),
      showPsychic: new fields.BooleanField({initial: true}),
      showArts: new fields.BooleanField({initial: false}),
      showSpells: new fields.BooleanField({initial: false}),
      showAdept: new fields.BooleanField({initial: false}),
      showMutation: new fields.BooleanField({initial: false}),
      showPoolsInHeader: new fields.BooleanField({ initial: true }),
      showPoolsInPowers: new fields.BooleanField({ initial: false }),
    });

    return schema;
  }

  prepareDerivedData() {
    // Any derived data should be calculated here and added to "this."
    super.prepareDerivedData();

    const acBonus = Number(this.bonus?.ac) || 0;
    this.ac = this.baseAc + acBonus;
    // An NPC's melee AC (CWN armor) is a stored figure, not worked out from its
    // armor, so the bonus goes on top of it here. The sheet input still holds
    // the stored figure (SWNBaseSheet.STORED_VALUE_FIELDS).
    if (acBonus) this.meleeAc += acBonus;
    this.soakTotal = {
      value: 0,
      max: 0,
    };
    if (this.baseSoakTotal.max > 0) {
      this.soakTotal.max += this.baseSoakTotal.max;
    }
    if (this.baseSoakTotal.value > 0) {
      this.soakTotal.value += this.baseSoakTotal.value;
    }
    const useCWNArmor = game.settings.get("swnr", "useCWNArmor") ? true : false;
    const useTrauma = game.settings.get("swnr", "useTrauma") ? true : false;
    if (useTrauma) {
      this.modifiedTraumaTarget = this.traumaTarget;
    }
    if (useCWNArmor) {
      const armor = this.parent.items.filter((i) => i.type === "armor");
      for (const a of armor) {
        if (a.system.soak.max > 0) {
          this.soakTotal.value += a.system.soak.value;
          this.soakTotal.max += a.system.soak.max;
        }
        if (useTrauma) {
          this.modifiedTraumaTarget += a.system.traumaDiePenalty;
        }
      }
    }

    // Process inventory into gear and consumables (same as Character)
    const inventory = this.parent.items.filter(
      (i) => i.type === "item" || i.type === "weapon" || i.type === "armor"
    );
    let gear = [];
    let consumables = [];

    // Partition the item inventory into gear and consumables
    inventory.filter((i) => i.type === "item").map((i) => {
      const itemData = i.system;
      if (itemData.uses.consumable === "none") {
        gear.push(i);
      } else {
        consumables.push(i);
      }
    });

    this.gear = gear;
    this.consumables = consumables;

    // Calculate resource pools from Features/Foci/Edges
    this._calculateResourcePools();
  }

  /**
   * Calculate resource pools based on Features, Foci, and Edges (same as Character)
   * @private
   */
  _calculateResourcePools() {
    this.pools = this.calculatePoolsFromFeatures({
      parent: this.parent,
      dataModel: this,
      evaluateCondition: (cond) => this._evaluateCondition(cond),
      evaluateFormula: (formula) => this._evaluateFormula(formula, this._extractHitDiceNumber()),
    });
  }

  /**
   * Extract hit dice number for level-based calculations
   * @returns {number} The number of hit dice as effective level
   * @private
   */
  _extractHitDiceNumber() {
    const hitDice = this.hitDice;
    if (SWNNPC.numberRegex.test(hitDice)) {
      return parseInt(hitDice);
    } else if (SWNNPC.hitDiceD8Regex.test(hitDice)) {
      return parseInt(hitDice.replace('d', ''));
    } else if (SWNNPC.hitDiceRegex.test(hitDice)) {
      return parseInt(hitDice.split('d')[0]);
    } else if (SWNNPC.hpRegex.test(hitDice)) {
      return Math.floor(parseInt(hitDice.toLowerCase().replace(/hp/g, '').trim()) / 4); // Rough HP to level conversion
    }
    return 1; // Default to 1 if can't parse
  }

  /**
   * Evaluate a condition string for NPCs (simplified, no stats)
   * @param {string} condition - The condition to evaluate
   * @returns {boolean} - Whether the condition is met
   * @private
   */
  _evaluateCondition(condition) {
    try {
      const effectiveLevel = this._extractHitDiceNumber();
      // Conditions understand the same references as formulas. They used to substitute
      // only the level aliases, so a condition mentioning a skill still held an `@` when
      // it reached the safety check below, failed it, and silently denied the pool.
      let expr = this._substitutePoolReferences(condition, effectiveLevel);

      // Basic safety check
      if (!/^[\d\s+\-*/()>=<!&|.]+$/.test(expr)) {
        console.warn(`[SWN Pool] Unsafe condition: ${condition}`);
        return false;
      }
      
      return new Function('return ' + expr)();
    } catch (error) {
      console.warn(`[SWN Pool] Failed to evaluate condition "${condition}":`, error);
      return false;
    }
  }

  /**
   * Substitute the `@` references a pool formula or condition may contain. Shared by both
   * so the two cannot drift apart on which references they understand. NPCs have no
   * attributes, so `@stats...` is deliberately absent here.
   * @param {string} text - The formula or condition to substitute into
   * @param {number} effectiveLevel - The NPC's hit dice count, standing in for level
   * @returns {string} - The text with every reference replaced by a number
   * @private
   */
  _substitutePoolReferences(text, effectiveLevel) {
    // Skills are resolved by the helper that active effect values use too
    // (helpers/utils.mjs#resolveSkillRefs), so all three read a skill the same way.
    return resolveSkillRefs(text, this.parent)
      .replace(/@level/g, effectiveLevel)
      .replace(/@hitdice/g, effectiveLevel)
      .replace(/@HD/g, effectiveLevel);
  }

  /**
   * Evaluate a formula string for NPCs (simplified, no stats)
   * @param {string} formula - The formula to evaluate
   * @param {number} effectiveLevel - The NPC's effective level
   * @returns {number} - The calculated value
   * @private
   */
  _evaluateFormula(formula, effectiveLevel) {
    // Validate formula contains only allowed patterns before substitution
    const allowedPattern = /^[@\w\s+\-*/().MathMaxinflorceliwStrgmn,._]+$/;
    if (!allowedPattern.test(formula)) {
      throw new Error(`Unsafe formula: ${formula}`);
    }

    let expr = this._substitutePoolReferences(formula, effectiveLevel);

    // Final safety check - after substitution should only contain numbers and math
    if (!/^[\d\s+\-*/().MathMaxinflorceliwStrgmn,]+$/.test(expr)) {
      throw new Error(`Unsafe expression after substitution: ${expr}`);
    }
    
    const result = new Function('return ' + expr)();
    return Math.max(0, Math.floor(result));
  }

  /**
   * Provide roll data for NPCs to support standard Foundry formula evaluation
   * @returns {Object} Roll data object
   */
  getRollData() {
    const data = {};
    
    // Add level-equivalent from hit dice for formula compatibility
    const effectiveLevel = this._extractHitDiceNumber();
    data["lvl"] = effectiveLevel;
    data["level"] = effectiveLevel;
    data["HD"] = effectiveLevel;
    data["hitdice"] = effectiveLevel;
    
    // Add saves
    data["saves"] = this.saves;
    
    return data;
  }

  async rollSave(_saveType) {
    const roll = new Roll("1d20");
    await roll.roll();
    const flavor = game.i18n.format(
      parseInt(roll.result) >= this.saves
        ? game.i18n.localize("swnr.npc.saving.success")
        : game.i18n.localize("swnr.npc.saving.failure"),
      { actor: this.parent.name, target: this.saves }
    );
    roll.toMessage({ flavor, speaker: { actor: this.id } });
  }

  async rollMorale() {
    const roll = new Roll("2d6");
    await roll.roll();
    const flavor =
      +(roll.terms[0]?.total ?? 0) > this.moralScore
        ? game.i18n.localize("swnr.npc.morale.failure")
        : game.i18n.localize("swnr.npc.morale.success");
    roll.toMessage({ flavor, speaker: { actor: this.id } });
  }

  /**
   * Roll on the reaction table, privately, and record the result as the NPC's
   * reaction and as its token disposition (CONFIG.SWN.reactionDispositions).
   * @param {number} [modifier=0]  Added to the 2d6.
   * @returns {Promise<string|null>} The reaction rolled, a key of CONFIG.SWN.reactionTypes.
   */
  async rollReaction(modifier = 0) {
    modifier = Math.trunc(Number(modifier)) || 0;
    const result = (reaction, range) => ({
      type: CONST.TABLE_RESULT_TYPES.TEXT,
      description: game.i18n.localize(CONFIG.SWN.reactionTypes[reaction]),
      range,
      weight: 1 + range[1] - range[0],
      flags: { swnr: { type: reaction } },
      _id: reaction.padEnd(16, "0"),
    });
    const sign = modifier < 0 ? "-" : "+";
    // Built in memory and never saved: the table exists only to be drawn from.
    const table = new (getDocumentClass("RollTable"))({
      name: game.i18n.localize("swnr.npc.reaction.table"),
      formula: modifier ? `2d6 ${sign} ${Math.abs(modifier)}` : "2d6",
      results: [
        result("hostile", [-99, 2]),
        result("negative", [3, 5]),
        result("neutral", [6, 8]),
        result("positive", [9, 11]),
        result("friendly", [12, 99]),
      ],
    });
    const { results } = await table.draw(chatModeOption("gm"));
    const reaction = results[0]?.flags?.swnr?.type;
    if (!reaction) return null;
    await this.setReaction(reaction);
    return reaction;
  }

  /**
   * Record a reaction, and give the NPC's tokens the disposition that goes with it.
   *
   * For one token's own actor that is the token. For an actor in the sidebar it
   * is the prototype token and every token placed from it, apart from those that
   * have a reaction of their own.
   * @param {string} reaction  A key of CONFIG.SWN.reactionTypes.
   */
  async setReaction(reaction) {
    const actor = this.parent;
    const disposition = CONFIG.SWN.reactionDispositions[reaction];
    const changes = { "system.reaction": reaction };
    if (disposition === undefined) {
      await actor.update(changes);
      return;
    }

    if (actor.isToken) {
      await actor.update(changes);
      await actor.token.update({ disposition });
      return;
    }

    changes["prototypeToken.disposition"] = disposition;
    await actor.update(changes);
    const byScene = new Map();
    for (const token of actor.getDependentTokens()) {
      // The list can hold tokens that were never saved, such as the one core
      // builds while an actor is dragged onto a scene.
      if (!token.parent?.tokens?.has(token.id)) continue;
      if (token.disposition === disposition) continue;
      const ownReaction = !token.actorLink
        && foundry.utils.hasProperty(token.delta?._source ?? {}, "system.reaction");
      if (ownReaction) continue;
      if (!byScene.has(token.parent)) byScene.set(token.parent, []);
      byScene.get(token.parent).push({ _id: token.id, disposition });
    }
    for (const [scene, updates] of byScene) {
      await scene.updateEmbeddedDocuments("Token", updates);
    }
  }

  // Set the max/value health based on D8 hit dice
  async rollHitDice(forceDieRoll = false) {
    if (
      !forceDieRoll &&
      this.health_max_modified &&
      this.health.max >= 0
    ) {
      //For debug: console.log("You have modified the NPCs max health. Not rolling");
      return;
    }
    let hitDice = this.hitDice;
    if (hitDice == null || hitDice == "0" || hitDice == "") {
      return;
    }
    if (hitDice.includes("+")) {
      const split = hitDice.split("+", 2);
      hitDice = split[0].trim();
      if (split.length > 1) {
        const soak = split[1].trim();
        if (SWNNPC.numberRegex.test(soak)) {
          if (game.settings.get("swnr", "useCWNArmor") == false) {
            ui.notifications?.info(
              "NPC has soak, but CWN Armor is disabled. Ignoring soak"
            );
          } else {
            await this.parent.update({
              "system.baseSoakTotal.max": parseInt(soak),
              "system.baseSoakTotal.value": parseInt(soak),
            });
          }
        } else {
          ui.notifications?.error(
            "NPC soak must be a number, not " + soak + " Not rolling Hit Dice"
          );
          return;
        }
      }
    }
    // Heroic damage comes off hit dice, so the NPC has one hit point per die and
    // there is nothing to roll.
    if (isHeroicDamageEnabled()) {
      const hitPoints = heroicHitPoints(hitDice);
      if (hitPoints !== null) {
        await this.parent.update({
          "system.health.max": hitPoints,
          "system.health.value": hitPoints,
        });
        return;
      }
    }
    //For debug: console.log("rolling NPC hit dice", this);
    let dieRoll = "";
    if (SWNNPC.numberRegex.test(hitDice)) {
      dieRoll = `${hitDice}d8`;
    } else if (SWNNPC.hitDiceD8Regex.test(hitDice)) {
      dieRoll = `${hitDice}8`;
    } else if (SWNNPC.hitDiceRegex.test(hitDice)) {
      dieRoll = `${hitDice}`;
    } else if (SWNNPC.hpRegex.test(hitDice)) {
      hitDice = hitDice.toLowerCase().split("hp")[0].trim();
      dieRoll = `${hitDice}`;
    } else {
      ui.notifications?.error(
        "NPC hit dice must be a number, Nd, NdX, N HP (where N/X are numbers)  not " +
          hitDice +
          " Not rolling Hit Dice"
      );
      return;
    }
    //For debug: console.log(`Updating health using ${hitDice} hit die. Roll ${dieRoll} `);

    const roll = new Roll(`${dieRoll}`);
    await roll.roll();
    if (roll != undefined && roll.total != undefined) {
      const newHealth = roll.total;
      await this.parent.update({
        "system.health.max": newHealth,
        "system.health.value": newHealth,
      });
    }
  }

  async findOrCreatePool(resourceName, subResource) {
    // Ignore straing or uses
    if (resourceName == "Strain" || resourceName == "Uses") {
      return false;
    }
    for (const feature of this.parent.items.filter(i => i.type == "feature")) {
      for (const pool of feature.system.poolsGranted) {
        if (pool.resourceName == resourceName && pool.subResource == subResource) {
          // Pool already exists
          return false;
        }
      }
    }
    // Pool does not exist, create a feature with it
    this.parent.createEmbeddedDocuments(
      "Item",
      [
        {
          name: `${resourceName} ${subResource}`,
          type: "feature",
          img: "systems/swnr/assets/icons/game-icons.net/item-icons/reticule.svg",
          system: {
            poolsGranted: [{ resourceName: resourceName, subResource: subResource, formula: 1, cadence: "day" }]
          },
        },
      ],
      {}
    );
    return true;
  }


}
