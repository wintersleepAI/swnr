import SWNShared from '../shared.mjs';

export default class SWNActorBase extends foundry.abstract
  .TypeDataModel {
  static LOCALIZATION_PREFIXES = ["SWN.Actor.base"];

  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = {};

    schema.health = SWNShared.resourceField(10,10);
    schema.biography = new fields.HTMLField();
    schema.species = SWNShared.requiredString("");

    schema.access = SWNShared.resourceField(1,1); // CWN
    schema.traumaTarget = SWNShared.requiredNumber(6); // CWN
    // Flat bonus on every Trauma Die this actor rolls (CWN/AWN Killing Blow +1,
    // the AWN Lethal Aim NPC edge +2).
    schema.traumaDieMod = SWNShared.requiredNumber(0, -20);
    schema.baseAc = SWNShared.requiredNumber(10);
    // schema.ac = SWNShared.requiredString("");
    schema.meleeAc = SWNShared.requiredNumber(10);
    schema.ab = SWNShared.requiredNumber(1);
    schema.meleeAb = SWNShared.requiredNumber(1);
    // Flat modifier on the initiative roll, e.g. CWN reflex cyberware.
    schema.initiative = new fields.SchemaField({
      mod: SWNShared.nullableNumber(),
    });
    schema.systemStrain = new fields.SchemaField({
      value: SWNShared.requiredNumber(0),
      permanent: SWNShared.requiredNumber(0,-99)
    });
    schema.pools = new fields.ObjectField({
      /* Dynamic keys: "${resourceName}:${subResource}" */
      /* Values: { value, max, cadence } */
    });

    schema.effortCommitments = new fields.ObjectField({
      /* Dynamic keys: "${resourceName}:${subResource}" */
      /* Values: array of { powerId, powerName, amount, duration } */
    });

    schema.credits = new fields.SchemaField({
      debt: SWNShared.requiredNumber(0), //deprecated
      balance: SWNShared.requiredNumber(0), //deprecated
      owed: SWNShared.requiredNumber(0), //deprecated
      carriedBase: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      extraCurrencies: new fields.ArrayField(new fields.SchemaField({
        name: SWNShared.requiredString(""),
        type: SWNShared.stringChoices('base', CONFIG.SWN.currencyTypes),
        value: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
        carried: new fields.BooleanField({required: true, initial: true}),
      }))
    });

    schema.speed = SWNShared.requiredNumber(10);
    // Flat modifiers for active effects and hand tweaks, where no other stored
    // field feeds the calculation. See docs/active-effects.md.
    const bonus = () => SWNShared.requiredNumber(0, -99);
    schema.bonus = new fields.SchemaField({
      // Added to AC and melee AC on top of armor, shields and Dexterity.
      ac: bonus(),
      // Added to a weapon's attack roll, by the weapon's melee flag.
      hit: new fields.SchemaField({ melee: bonus(), ranged: bonus() }),
      // Added to a weapon's damage roll, by the weapon's melee flag.
      damage: new fields.SchemaField({ melee: bonus(), ranged: bonus() }),
      // Added to Shock. Shock does not take the damage bonus: an ability that
      // raises both (Killing Blow) sets both.
      shock: bonus(),
      // How Shock lands on this actor, and how its own Shock lands on others.
      // The attack card reads these (helpers/attack-outcome.mjs). A Swarm
      // Attack ignores the two defences; only Total Defense stops its Shock.
      shockImmune: new fields.BooleanField({ initial: false }),
      // The first Shock each round is negated, as a readied shield does.
      shockNegateFirst: new fields.BooleanField({ initial: false }),
      // This actor's Shock treats every target as AC 10 (Shocking Assault).
      shockAsAc10: new fields.BooleanField({ initial: false }),
      // Added to max hit points: `hp` flat, `hpPerLevel` times character level.
      hp: bonus(),
      hpPerLevel: bonus(),
    });
    schema.cyberdecks = new fields.ArrayField(new fields.DocumentIdField()); 
    schema.health_max_modified = SWNShared.requiredNumber(0);
    return schema;
  }

  /**
   * Max hit points added by `bonus.hp` and `bonus.hpPerLevel` (Die Hard: +2 a
   * level). NPCs have no level, so only the flat bonus counts for them.
   * @returns {number}
   */
  get healthBonus() {
    const bonus = this.bonus ?? {};
    const level = Number(this.level?.value) || 0;
    return (Number(bonus.hp) || 0) + (Number(bonus.hpPerLevel) || 0) * level;
  }

  prepareDerivedData() {
    // The stored max is the rolled (or hand-set) figure; the prepared max is
    // the total everything else reads -- token bars, healing, rests. Code that
    // writes max hit points must start from the stored figure
    // (`actor._source.system.health.max`), or the bonus compounds.
    const healthBonus = this.healthBonus;
    if (healthBonus) this.health.max = Math.max(1, this.health.max + healthBonus);
    this.health.percentage = Math.clamp((this.health.value * 100) / this.health.max, 0, 100);
    for (let currency of this.credits.extraCurrencies) {
      if (currency.type === 'base') {
        currency.typeName = game.settings.get("swnr", "baseCurrencyName");
      } else {
        currency.typeName = game.settings.get("swnr", `customCurrencyName${currency.type}`);
      }
    }

    // Display labels for the gear tab's Location dropdown, keyed by the stored
    // values in CONFIG.SWN.itemLocations. Defined here rather than on the
    // character because SWNActorSheet renders gear.hbs for npcs too, and an
    // actor without this map renders an empty <select> for every item.
    // SWNCharacter overrides `other` and `extra` from its tweak labels.
    this.locations = {
      readied: game.i18n.localize("swnr.item.locationReadied"),
      stowed: game.i18n.localize("swnr.item.locationStowed"),
      other: game.i18n.localize("swnr.item.locationOther"),
      extra: game.settings.get("swnr", "defaultExtraLabel"),
    };
  }

  rollSave(_saveType) {
    console.log("rollSave call on base actor");
  }

  /**
   * The armor whose soak counts toward `soakTotal`. Each actor type decides which
   * of its armor that is; its prepareDerivedData sums the same items.
   * @returns {Item[]}
   */
  get soakArmor() {
    return [];
  }

  /**
   * Set the soak total. It is a sum (the soak on each piece of armor, plus an
   * NPC's own base soak), so the change is spread over what it is the sum of.
   * Soak is lost from armor first and then the base, the order damage takes it
   * in, and regained in the reverse order.
   * @param {number} target  The total wanted; clamped to 0..max.
   * @returns {Promise<void>}
   */
  async setSoakTotal(target) {
    const total = this.soakTotal;
    if (!total) return;
    let remaining = Math.clamp(Math.round(Number(target) || 0), 0, total.max) - total.value;
    if (!remaining) return;

    // Move `current` toward its limit by as much of `remaining` as it can take.
    const take = (current, max) => {
      const next = Math.clamp(current + remaining, 0, max);
      remaining -= next - current;
      return next;
    };

    const armor = remaining < 0 ? this.soakArmor : [...this.soakArmor].reverse();
    const base = this.baseSoakTotal ?? null; // NPCs only
    let baseValue = base?.value ?? 0;
    const itemUpdates = [];
    const takeFromArmor = () => {
      for (const a of armor) {
        if (!remaining) break;
        const soak = a.system.soak;
        const next = take(soak.value, soak.max);
        if (next !== soak.value) itemUpdates.push({ _id: a.id, "system.soak.value": next });
      }
    };

    if (remaining < 0) {
      takeFromArmor();
      if (base && remaining) baseValue = take(base.value, base.max);
    } else {
      if (base) baseValue = take(base.value, base.max);
      takeFromArmor();
    }

    const actor = this.parent;
    if (itemUpdates.length > 0) {
      await actor.updateEmbeddedDocuments("Item", itemUpdates);
    }
    if (base && baseValue !== base.value) {
      await actor.update({ "system.baseSoakTotal.value": baseValue });
    }
  }

  /**
   * Pool Helper: compute resource pools from feature items with poolsGranted
   * This consolidates shared logic used by Character and NPC data models.
   *
   * Options:
   * - parent: Actor document (required)
   * - dataModel: the actor data model (this) that holds `pools` (optional)
   * - evaluateCondition: function(string) => boolean
   * - evaluateFormula: function(string) => number
   * - includeCommitments: boolean (default true for all actors)
   *
   * Returns object keyed by poolKey with { value, max, cadence, committed?, commitments?, tempCommit, tempScene, tempDay }
   */
  calculatePoolsFromFeatures(options) {
    const {
      parent,
      dataModel = null,
      evaluateCondition = () => true,
      evaluateFormula = () => 0,
      includeCommitments = true,
    } = options || {};

    const pools = {};
    if (!parent) return pools;

    // Gather feature items that grant pools
    const poolGrantingItems = parent.items.filter((item) =>
      item.type === 'feature' && item.system.poolsGranted && item.system.poolsGranted.length > 0
    );

    for (const feature of poolGrantingItems) {
      for (const poolConfig of feature.system.poolsGranted) {
        // Conditional gating
        if (poolConfig.condition && !evaluateCondition(poolConfig.condition)) continue;

        const poolKey = `${poolConfig.resourceName}:${poolConfig.subResource || ''}`;

        // Compute base max from formula
        let maxValue = 0;
        if (poolConfig.formula) {
          try {
            maxValue = Math.max(0, Number(evaluateFormula(poolConfig.formula)) || 0);
          } catch (err) {
            console.warn(`[SWN Pool] Failed to evaluate formula "${poolConfig.formula}" for ${feature.name}:`, err);
            maxValue = 0;
          }
        } else {
          console.warn(`[SWN Pool] No formula provided for pool ${poolKey} in ${feature.name}`);
        }

        const sourcePoolData = parent._source?.system?.pools?.[poolKey] || {};

        if (pools[poolKey]) {
          // Merge with an already built pool from another feature
          const oldMax = pools[poolKey].max;
          const newBaseMax = Math.max(0, oldMax - ((pools[poolKey].tempCommit || 0) + (pools[poolKey].tempScene || 0) + (pools[poolKey].tempDay || 0))) + maxValue;

          const tempCommit = sourcePoolData?.tempCommit || 0;
          const tempScene = sourcePoolData?.tempScene || 0;
          const tempDay = sourcePoolData?.tempDay || 0;
          const totalTemp = tempCommit + tempScene + tempDay;

          const newMax = newBaseMax + totalTemp;

          // Preserve user-set current value if present, else preserve was-at-max behavior
          const userSetValue = sourcePoolData?.value;
          let newValue;
          if (userSetValue !== undefined) {
            newValue = Math.min(Number(userSetValue), newMax);
          } else {
            const wasAtMax = pools[poolKey].value >= pools[poolKey].max;
            const inc = Math.max(0, newMax - pools[poolKey].max);
            newValue = wasAtMax ? newMax : Math.min(pools[poolKey].value + inc, newMax);
          }

          pools[poolKey] = {
            ...pools[poolKey],
            value: newValue,
            max: newMax,
            tempCommit,
            tempScene,
            tempDay,
          };
        } else {
          // Create a new pool record
          const tempCommit = sourcePoolData?.tempCommit || 0;
          const tempScene = sourcePoolData?.tempScene || 0;
          const tempDay = sourcePoolData?.tempDay || 0;
          const totalTemp = tempCommit + tempScene + tempDay;

          const baseMax = Math.max(0, maxValue);
          const finalMax = baseMax + totalTemp;

          // Determine current value baseline
          const existingCurrentValue = sourcePoolData?.value;
          let finalValue;
          if (existingCurrentValue !== undefined) {
            // Stored value represents current available including prior temp modifiers.
            // Extract a base-current by removing current temp, then re-apply current temp.
            const inferredBase = Math.max(0, Number(existingCurrentValue) - totalTemp);
            const clampedBase = Math.min(inferredBase, baseMax);
            finalValue = Math.min(clampedBase + totalTemp, finalMax);
          } else if (includeCommitments) {
            // For Characters, subtract current committed effort to compute available
            const actorCommitments = parent.system?.effortCommitments || {};
            const commitments = actorCommitments[poolKey] || [];
            const committedAmount = commitments.reduce((sum, c) => sum + (c.amount || 0), 0);
            const baseCurrent = Math.max(0, baseMax - committedAmount);
            finalValue = Math.min(baseCurrent + totalTemp, finalMax);
          } else {
            // For NPCs (no commitments tracked), default to full
            finalValue = finalMax; // equals baseMax + totalTemp
          }

          const poolRecord = {
            value: finalValue,
            max: finalMax,
            cadence: poolConfig.cadence,
            tempCommit,
            tempScene,
            tempDay,
          };

          if (includeCommitments) {
            const actorCommitments = parent.system?.effortCommitments || {};
            const commitments = actorCommitments[poolKey] || [];
            const committedAmount = commitments.reduce((sum, c) => sum + (c.amount || 0), 0);
            poolRecord.committed = committedAmount;
            poolRecord.commitments = commitments;
          }

          pools[poolKey] = poolRecord;
        }
      }
    }

    return pools;
  }


}
