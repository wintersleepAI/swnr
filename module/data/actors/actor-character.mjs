import SWNActorBase from './base-actor.mjs';
import SWNShared from '../shared.mjs';
import { calcMod, applyChatMessageMode, getChatMessageMode, resolveSkillRefs } from '../../helpers/utils.mjs';
import { hitDieAt, hitPointFormula, isValidHitDie, savesAt } from '../../helpers/advancement.mjs';
export default class SWNCharacter extends SWNActorBase {
  static LOCALIZATION_PREFIXES = [
    ...super.LOCALIZATION_PREFIXES,
    'SWN.Actor.Character',
  ];


  // Soak total is derived (the sum of worn armor's soak), so it has no schema
  // field for core to offer as a token bar. See SWNTokenDocument.
  static derivedTokenBars = ["soakTotal"];

  /** @override */
  get soakArmor() {
    return this.parent.items.filter(
      (i) =>
        i.type === "armor" &&
        i.system.use &&
        i.system.location === "readied" &&
        i.system.soak.max > 0
    );
  }

  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();

    // Iterate over stat names and create a new SchemaField for each.
    schema.stats = new fields.SchemaField(
      Object.keys(CONFIG.SWN.stats).reduce((obj, stat) => {
        obj[stat] = new fields.SchemaField({
          base: SWNShared.requiredNumber(9),
          // Added to the modifier. No input on the sheet: this is what active
          // effects change ("Strength modifier +1"), so it may be negative.
          bonus: SWNShared.requiredNumber(0, -99),
          boost: SWNShared.requiredNumber(0),
          temp: SWNShared.requiredNumber(0,-18),
          modModifier: SWNShared.nullableNumber(),
        });
        return obj;
      }, {})
    );

    schema.hitDie = SWNShared.requiredString("d6");
    schema.level = new fields.SchemaField({
      value: SWNShared.requiredNumber(1),
      exp: SWNShared.requiredNumber(0),
      expToLevel: SWNShared.requiredNumber(3)
    });
    schema.goals = SWNShared.requiredString("");
    schema.class = SWNShared.requiredString("");
    schema.homeworld = SWNShared.requiredString("");
    schema.background = SWNShared.requiredString("");
    schema.employer = SWNShared.requiredString("");
    schema.biography = SWNShared.requiredString("");
    schema.languages = new fields.ArrayField(SWNShared.requiredString(""));
    // Plain-text record of level, XP, attack bonus, hit die and save changes,
    // one dated line each (helpers/advancement.mjs). GMs may edit it.
    schema.advancementLog = new fields.StringField({ required: true, blank: true, initial: "" });
    schema.unspentSkillPoints = SWNShared.requiredNumber(0);
    schema.unspentPsySkillPoints = SWNShared.requiredNumber(0);
    // Added to the unspent points above on each level gained
    // (helpers/advancement.mjs#applySkillPointsPerLevel). Active effects on
    // class and edge items adjust these: Expert or Educated +1 general, a
    // psychic class -1 general and +1 psychic.
    schema.skillPointsPerLevel = SWNShared.requiredNumber(3);
    schema.psySkillPointsPerLevel = SWNShared.requiredNumber(0);
    schema.extra = SWNShared.resourceField(0, 10);
    schema.stress = SWNShared.requiredNumber(0);
    schema.breakdowns = SWNShared.requiredNumber(0);

    schema.tweak = new fields.SchemaField({
      advInit: new fields.BooleanField({initial: false}),
      quickSkill1: SWNShared.emptyString(), //deprecated
      quickSkill2: SWNShared.emptyString(), //deprecated
      quickSkill3: SWNShared.emptyString(), //deprecated
      extraHeader: SWNShared.emptyString(),
      otherLabel: SWNShared.requiredString(game.i18n.localize("swnr.item.locationOther")),
      // Read once at schema-definition time, so this only tracks the setting
      // because defaultExtraLabel is registered with requiresReload: true.
      // Drop that flag and existing characters keep the stale initial value.
      extraLabel: SWNShared.requiredString(game.settings.get("swnr", "defaultExtraLabel")),
      showResourceList: new fields.BooleanField({initial: false}),
      showCyberware: new fields.BooleanField({initial: true}),
      showPsychic: new fields.BooleanField({initial: true}),
      showArts: new fields.BooleanField({initial: false}),
      showSpells: new fields.BooleanField({initial: false}),
      showAdept: new fields.BooleanField({initial: false}),
      showMutation: new fields.BooleanField({initial: false}),
      showPoolsInHeader: new fields.BooleanField({ initial: false }),
      showPoolsInPowers: new fields.BooleanField({ initial: true }),
      showPoolsInCombat: new fields.BooleanField({ initial: true }),
      resourceList: new fields.ArrayField(new fields.SchemaField({
        name: SWNShared.emptyString(),
        value: SWNShared.requiredNumber(0),
        max: SWNShared.requiredNumber(0),
      })),
      debtDisplay: SWNShared.requiredString("Debt"),
      owedDisplay: SWNShared.requiredString("Owed"),
      balanceDisplay: SWNShared.requiredString("Balance"),
      modifiers: new fields.SchemaField({
        readied: SWNShared.requiredNumber(0,-99),
        stowed: SWNShared.requiredNumber(0,-99),
        physicalSave: SWNShared.requiredNumber(0,-20),
        evasionSave: SWNShared.requiredNumber(0,-20),
        mentalSave: SWNShared.requiredNumber(0,-20),
        luckSave: SWNShared.requiredNumber(0,-20),
        unskilledPenalty: SWNShared.requiredNumber(0,0),
      })
    });

    return schema;
  }

  // The initiative mod used to live under `tweak`; it now sits on SWNActorBase so
  // npcs and ships can carry one too. Only fill in from the old path when the new
  // field is absent from source -- an actor the world migration has already moved
  // stores `initiative`, and re-reading `tweak` would undo a later edit (including
  // clearing the mod back to null).
  static migrateData(data) {
    if (data.initiative === undefined && data.tweak?.initiative?.mod != null) {
      data.initiative = { mod: data.tweak.initiative.mod };
    }
    return super.migrateData(data);
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    // Loop through stat scores, and add their modifiers to our sheet output.
    for (const key in this.stats) {
      this.stats[key].baseTotal = this.stats[key].base + this.stats[key].boost;
      this.stats[key].total = this.stats[key].baseTotal + this.stats[key].temp;
      this.stats[key].mod = calcMod(this.stats[key].total , this.stats[key].bonus) ;
      if (this.stats[key].modModifier) {
        this.stats[key].mod += this.stats[key].modModifier;
      }
      // Handle stat label localization.
      this.stats[key].label =
        game.i18n.localize(CONFIG.SWN.stats[key]) ?? key;
    }
    //Cyberware
    const cyberware = this.parent.items.filter((i) => i.type === "cyberware");       
    
    // Sum up cyberware strain, forcing to number
    let cyberwareStrain = cyberware.reduce((acc, item) => {
      return acc + Number(item.system.strain);
    }, 0);
    // System Strain
    this.systemStrain.cyberware = cyberwareStrain;
    this.systemStrain.max = this.stats.con.total - this.systemStrain.cyberware - this.systemStrain.permanent;
    this.systemStrain.percentage = Math.clamp((this.systemStrain.value * 100) / this.systemStrain.max, 0, 100);

    // Calculate saves
    // Base save: the best a feature sets for this level, or 16 - level; bonus:
    // the sum of the features' bonuses to each save (helpers/advancement.mjs).
    const save = {};
    const { base, bonus } = savesAt(this.parent.items, this.level.value);
    save.base = base;
    save.bonus = bonus;
    save.physical = Math.max(
      1,
      base - Math.max(this.stats.str.mod, this.stats.con.mod) - 
      this.tweak.modifiers.physicalSave - bonus.physical
    );
    save.evasion = Math.max(
      1,
      base - Math.max(this.stats.dex.mod, this.stats.int.mod) - 
      this.tweak.modifiers.evasionSave - bonus.evasion
    );
    save.mental = Math.max(
      1,
      base - Math.max(this.stats.wis.mod, this.stats.cha.mod) - 
      this.tweak.modifiers.mentalSave - bonus.mental
    );
    save.luck = Math.max(1, base - this.tweak.modifiers.luckSave - bonus.luck);
    this.save = save;

    // Access calculation
    this.access.max = this.stats.int.mod;
    // If the character has a program skill add it
    const programSkill = 
      this.parent.items
        .filter((i) => i.type === "skill")
        .filter((i) => i.name === "Program");
    if (programSkill && programSkill.length == 1) {
      this.access.max += programSkill[0].system.rank;
    }
    this.access.max = Math.max(0, this.access.max);

    // Set up soak and trauma target
    const useCWNArmor = game.settings.get("swnr", "useCWNArmor") ? true : false;
    const useTrauma = game.settings.get("swnr", "useTrauma") ? true : false;
    
    this.soakTotal = {
      value: 0,
      max: 0,
    };

    if (useTrauma) {
      this.modifiedTraumaTarget = this.traumaTarget;
    }

    // AC
    const armor = this.parent.items.filter(
        (i) =>
          i.type === "armor" &&
          i.system.use &&
          i.system.location === "readied"
      );
    const shields = armor.filter((i) => i.system.shield);
    let armorId = "";
    let baseAc = this.baseAc;
    let baseMeleeAc = this.baseAc;
    for (const a of armor) {
      if (a.system.ac > baseAc) {
        baseAc = a.system.ac;
        if (a.system.meleeAc) {
          baseMeleeAc = a.system.meleeAc;
        }
        if (a.id) {
          armorId = a.id;
        }
      }
      if (a.system.soak.max > 0) {
        this.soakTotal.max += a.system.soak.max;
        this.soakTotal.value += a.system.soak.value;
      }
    }
    // Only one suit of armor is worn at a time, so only the one giving the AC
    // raises the Trauma Target. This was added inside the melee AC check above,
    // which skipped armor without a melee AC and could count several suits.
    if (useTrauma && armorId) {
      this.modifiedTraumaTarget += this.parent.items.get(armorId)?.system.traumaDiePenalty ?? 0;
    }
    for (const shield of shields) {
      if (shield.system.shieldACBonus && shield.id != armorId) {
        baseAc += shield.system.shieldACBonus;
        if (shield.system.shieldMeleeACBonus) {
          baseMeleeAc += shield.system.shieldMeleeACBonus;
        }
      }
    }
    // bonus.ac stacks with whatever gives the AC (Reinforced Tissues +2).
    const acBonus = Number(this.bonus?.ac) || 0;
    this.ac = baseAc + this.stats.dex.mod + acBonus;
    if (useCWNArmor) {
      this.meleeAc = baseMeleeAc + this.stats.dex.mod + acBonus;
    }

    // effort
    const psychicSkills = 
      this.parent.items.filter(
        (i) =>
          i.type === "skill" &&
          i.system.source.toLocaleLowerCase() ===
            game.i18n.localize("swnr.skills.labels.psionic").toLocaleLowerCase()
      );
    const useCyber = game.settings.get("swnr", "useCWNCyber");
    const cyberStrain = useCyber ? this.systemStrain.cyberware : 0;

    //encumbrance
    if (!this.encumbrance)
      this.encumbrance = {
        ready: { max: 0, value: 0, percentage: 100 },
        stowed: { max: 0, value: 0, percentage: 100 },
      };
    const encumbrance = this.encumbrance;
    encumbrance.ready.max = Math.floor(this.stats.str.total / 2) + this.tweak.modifiers.readied;
    encumbrance.stowed.max = this.stats.str.total + this.tweak.modifiers.stowed;
    
    const inventory = this.parent.items.filter(
        (i) => i.type === "item" || i.type === "weapon" || i.type === "armor");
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

    const itemInvCost = function (i) {
      let itemSize = 1;
      if (i.type === "item") {
        const itemData = i.system;
        const bundle = itemData.bundle;
        itemSize = Math.ceil(
          itemData.quantity / (bundle.bundled ? bundle.amount : 1)
        );
      } else {
        if (i.system.quantity) {
          // Weapons and armor can have qty
          itemSize = i.system.quantity;
        }
      }
      return itemSize * i.system.encumbrance;
    };
    const readiedItems = inventory.filter((i) => i.system.location === "readied");

    encumbrance.ready.value = readiedItems
      .filter((i) => i.system.noEncReadied === false)
      .map(itemInvCost)
      .reduce((i, n) => i + n, 0);
    encumbrance.stowed.value = inventory
      .filter((i) => i.system.location === "stowed")
      .map(itemInvCost)
      .reduce((i, n) => i + n, 0);

    const baseCurrencyEnc = game.settings.get("swnr", "baseCurrencyEnc");

    // calculate stowed encumbrance from currency
    if (baseCurrencyEnc > 0) {
      const baseCurrency = this.credits.carriedBase;
      const baseCurrencyValue = Math.floor(baseCurrency / baseCurrencyEnc);
      encumbrance.stowed.value += baseCurrencyValue;
    }
    for (let currency of this.credits.extraCurrencies) {
      if (currency.type !== 'base') {
        const currencyEnc = game.settings.get("swnr", `customCurrencyEnc${currency.type}`);
        if (currencyEnc > 0 && currency.carried) {
          const currencyValue = Math.floor(currency.value / currencyEnc);
          encumbrance.stowed.value += currencyValue;
        }
      } else if (baseCurrencyEnc > 0 && currency.carried) {
        // more base 
        const currencyValue = Math.floor(currency.value / baseCurrencyEnc);
        encumbrance.stowed.value += currencyValue;
      } else {
        // Base has no encumbrance
      }
    }

    encumbrance.ready.percentage = Math.clamp((encumbrance.ready.value * 100) / encumbrance.ready.max, 0, 100);
    encumbrance.stowed.percentage = Math.clamp((encumbrance.stowed.value * 100) / encumbrance.stowed.max, 0, 100);

    // Going over the limits slows a character (SWN p. 61, CWN p. 48). Up to two
    // extra Readied or four extra Stowed items is Lightly Encumbered, Move cut by
    // 30% (10m to 7m); two or four more is Heavily Encumbered, Move cut by 50%;
    // more than that cannot be carried. The worse of the two limits counts.
    // `move` is derived rather than written to `speed`, which is the stored base
    // the Features tab edits.
    // Level: 0 within limits, 1 lightly, 2 heavily encumbered, 3 over the limit.
    const stepsOver = (part, step) => Math.ceil(Math.max(0, part.value - part.max) / step);
    encumbrance.level = Math.min(3, Math.max(stepsOver(encumbrance.ready, 2), stepsOver(encumbrance.stowed, 4)));
    const moveFactor = [1, 0.7, 0.5][encumbrance.level];
    // The rules give no Move for a load past heavily encumbered.
    encumbrance.move = moveFactor === undefined ? null : Math.floor(this.speed * moveFactor);

    const powers = this.parent.items.filter((i) => i.type == "power");

    powers.sort(function (a, b) {
      if (a.system.source == b.system.source) {
        return a.system.level - b.system.level;
      } else {
        return a.system.source.localeCompare(b.system.source);
      }
    });
    this.powers = powers;
      
    this.favorites = this.parent.items.filter((i) => i.system["favorite"]);;
    this.readiedWeapons = readiedItems.filter((i) => i.type === "weapon");
    this.readiedArmor = readiedItems.filter((i) => i.type === "armor");
    this.readiedGear = readiedItems.filter((i) => i.type === "item");
    this.gear = gear;
    this.consumables = consumables;
    
    // Calculate resource pools from Features/Foci/Edges
    this._calculateResourcePools();

    // Base fills in the defaults; only these two are renameable per character.
    this.locations.other = this.tweak.otherLabel;
    this.locations.extra = this.tweak.extraLabel;
  }

  getRollData() {
    const data = {};

    // Copy the stat scores to the top level, so that rolls can use
    // formulas like `@str.mod + 4`.
    if (this.stats) {
      for (let [k, v] of Object.entries(this.stats)) {
        data[k] = foundry.utils.deepClone(v);
      }
    }

    data["lvl"] = this.level.value;
    // `hitDie` is a die string ("d6"), not a value/max resource, so reading `.value` off
    // it always yielded 0 and `@HD` silently contributed nothing. Hand over the die for
    // the character's current level, which a roll formula can use directly
    // ("@HD + @con.mod" -> "d6 + 2"). A schedule ("1d8; 10: 2") is not itself a roll
    // formula, so only the entry that applies at this level is given; an `@con` written
    // into that entry is the CON modifier, as it is when hit points are rolled. Before
    // any entry applies there is no die, and `@HD` is 0 as it always used to be.
    const hitDie = hitDieAt(this.hitDie, this.level.value);
    data["HD"] = hitDie
      ? hitDie.replace(/@con\b/g, `(${Number(this.stats.con.mod) || 0})`)
      : 0;
    return data;
  }

  async rollSave(saveType) {
    const target = this.save[saveType];
    if (isNaN(target)) {
      ui.notifications?.error("Unable to find save: " + saveType);
      return;
    }
    const template = "systems/swnr/templates/dialogs/roll-save.hbs";
    const title = game.i18n.format("swnr.titles.savingThrow", {
      throwType: game.i18n.localize("swnr.sheet.saves." + saveType),
    });
    const dialogData = {};
    const html = await foundry.applications.handlebars.renderTemplate(template, dialogData);

    //Callback for rolling
    const _doRoll = async (_event, button, _html) => {
      const rollMode = getChatMessageMode();
      const modifier = parseInt(button.form.elements.modifier?.value);
      if (isNaN(modifier)) {
        ui.notifications?.error(`Error, modifier is not a number ${modString}`);
        return;
      }
      // old approach const formula = `1d20cs>=(@target - @modifier)`;
      const formula = `1d20`;
      const roll = new Roll(formula, {
        modifier,
        target: target,
      });
      await roll.roll();
      const success = roll.total ? roll.total >= target - modifier : false;
      const save_text = game.i18n.format(
        success
          ? game.i18n.localize("swnr.npc.saving.success")
          : game.i18n.localize("swnr.npc.saving.failure"),
        { actor: this.parent.name, target: target - modifier }
      );
      const chatTemplate = "systems/swnr/templates/chat/save-throw.hbs";
      const chatDialogData = {
        saveRoll: await roll.render(),
        title,
        save_text,
        success,
      };
      const chatContent = await foundry.applications.handlebars.renderTemplate(chatTemplate, chatDialogData);
      const chatData = {
        speaker: ChatMessage.getSpeaker(),
        rolls: [roll],
        content: chatContent
      };
      applyChatMessageMode(chatData, rollMode);
      getDocumentClass("ChatMessage").create(chatData);
    };
    const popUpDialog = await foundry.applications.api.DialogV2.prompt(
      {
        window: { title: title },
        content: html,
        modal: false,
        rejectClose: false,
        ok: {
          label: game.i18n.localize("swnr.chat.roll"),
          callback: _doRoll,
        },
      }
    );
  }

  /**
   * Roll hit points for the current level.
   * @param {boolean} [_force]
   * @param {object} [options]
   * @param {boolean} [options.confirm=true]  Ask before rolling. The Character
   *   Builder has already asked, and passes false.
   * @param {boolean} [options.fill=false]    Also set current hit points to the
   *   new maximum: a character just made starts unhurt.
   */
  async rollHitDice(_force = false, { confirm = true, fill = false } = {}) {
    // 2e warrior/partial : +2
    // 1e psy 1d4, expert 1d6, warrior 1d8

    const currentLevel = this.level.value;
    const lastModified = this.health_max_modified;
    if (currentLevel <= lastModified) {
      ui.notifications?.info(
        "Not rolling hp: already rolled this level (or higher)"
      );
      return;
    }
    // const lastLevel =
    // currentLevel === 1 ? 0 : this.parent.getFlag("swnr", "lastHpLevel");
    // The stored max, without bonus.hp / bonus.hpPerLevel: the roll replaces the
    // stored figure, and starting from the total would bake the bonus into it.
    const currentHp = Number(this.parent._source.system.health.max) || 0;
    // The hit die may be a schedule ("1d8; 10: 2"): one term per level, CON on
    // each rolled level (helpers/advancement.mjs).
    const hd = this.hitDie;
    // AWN p. 48: Fragile PCs gain a hit die only at odd levels; Sturdy PCs
    // start with at least 12 hit points or their Constitution.
    const hpRule = game.settings.get("swnr", "hitPointRule");
    const formula = hitPointFormula(hd, currentLevel, this.stats.con.mod, { oddLevelsOnly: hpRule === "fragile" });
    const sturdyMin = hpRule === "sturdy" ? Math.max(12, Number(this.stats.con.total) || 0) : 0;

    const _rollHP = async () => {
      let msg = `Rolling Level ${currentLevel} HP: ${formula}<br>(Rolling a hitdice per level, with adding the CON mod. Each roll cannot be less than 1)<br>`;
      const roll = new Roll(formula);
      await roll.roll();
      if (roll.total) {
        let hpRoll = roll.total;
        msg += `Got a ${hpRoll}<br>`;
        if (currentLevel == 1) {
          // Rolling the first time
          if (hpRoll < sturdyMin) {
            hpRoll = sturdyMin;
            msg += `${game.i18n.format("swnr.dialog.hp.sturdyApplied", { min: sturdyMin })}<br>`;
          }
        } else if (currentLevel > 1) {
          hpRoll = Math.max(hpRoll, currentHp + 1);
        }
        msg += `Setting HP max to ${hpRoll}<br>`;
        // swnrHpRoll: SWNActor#_preUpdate puts the roll in the advancement log.
        await this.parent.update({ 
          system: {
            health_max_modified: currentLevel,
            health: { 
              max: hpRoll,
              // The prepared max adds bonus.hp / bonus.hpPerLevel to the stored one.
              ...(fill ? { value: Math.max(1, hpRoll + (Number(this.healthBonus) || 0)) } : {}),
            }
          }
        }, { swnrHpRoll: { total: roll.total, hitDie: hd, level: currentLevel } });
        getDocumentClass("ChatMessage").create({
          speaker: ChatMessage.getSpeaker({ actor: this.parent }),
          flavor: msg,
          rolls: [roll],
        });
      } else {
        console.log("Something went wrong with roll ", roll);
      }
    };

    if (hd && isValidHitDie(hd) && formula && !confirm) {
      await _rollHP();
    } else if (hd && isValidHitDie(hd) && formula) {
      const performHPRoll = await foundry.applications.api.DialogV2.confirm({
        window: {
          title: game.i18n.format("swnr.dialog.hp.title", {
            actor: this.parent.name,
          }),
        },
        content: this._hitDiceDialogContent({ hd, formula, level: currentLevel, currentHp, hpRule, sturdyMin }),
        rejectClose: false,
      });
      if (performHPRoll) await _rollHP();
    } else {
      ui.notifications?.info("Set the character's HitDie");
    }

    // Calculate resource pools from Features/Foci/Edges
    this._calculateResourcePools();

    return;
  }

  /**
   * The hit point roll confirmation: what is rolled, set out as a short list,
   * with the full per-level formula folded away.
   * @param {object} data
   * @param {string} data.hd         Hit die or schedule.
   * @param {string} data.formula    Per-level roll formula.
   * @param {number} data.level
   * @param {number} data.currentHp  Max HP before the roll.
   * @returns {string}
   */
  _hitDiceDialogContent({ hd, formula, level, currentHp, hpRule = "normal", sturdyMin = 0 }) {
    const L = (key, data) => data
      ? game.i18n.format(`swnr.dialog.hp.${key}`, data)
      : game.i18n.localize(`swnr.dialog.hp.${key}`);
    const esc = foundry.utils.escapeHTML;
    const con = Number(this.stats.con.mod) || 0;
    const signedCon = con >= 0 ? `+${con}` : `${con}`;
    const lvl = Number(level);
    const rows = [
      [L("hitDie"), `<code>${esc(hd)}</code>`],
      [L("con"), esc(L("conValue", { con: signedCon }))],
      [L("rolls"), esc(lvl > 1 ? L("rollsValue", { level: lvl }) : L("rollsValueOne"))],
    ];
    if (lvl > 1) rows.push([L("currentMax"), esc(String(currentHp))]);
    if (hpRule === "fragile") rows.push([L("rule"), esc(L("ruleFragile"))]);
    if (hpRule === "sturdy") rows.push([L("rule"), esc(L("ruleSturdy", { min: sturdyMin }))]);
    const note = lvl > 1 ? L("noteLater", { min: Number(currentHp) + 1 }) : L("noteFirst");
    return `<div class="swnr-hp-roll">
      <p class="swnr-hp-roll-lead">${esc(L("lead", { actor: this.parent.name, level: lvl }))}</p>
      <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>
      <p class="swnr-hp-roll-note">${esc(note)} ${esc(L("noteHitDie"))}</p>
      <details><summary>${esc(L("formula"))}</summary><code>${esc(formula)}</code></details>
    </div>`;
  }

  /**
   * Calculate resource pools based on Features, Foci, and Edges
   * @private
   */
  _calculateResourcePools() {
    this.pools = this.calculatePoolsFromFeatures({
      parent: this.parent,
      dataModel: this,
      evaluateCondition: (cond) => this._evaluateCondition(cond),
      evaluateFormula: (formula) => this._evaluateFormula(formula),
    });
  }

  /**
   * Evaluate a condition string (e.g., "@level >= 3")
   * @param {string} condition - The condition to evaluate
   * @returns {boolean} - Whether the condition is met
   * @private
   */
  _evaluateCondition(condition) {
    try {
      // Conditions understand the same references as formulas. They used to substitute
      // only level and stats, so a condition mentioning a skill still held an `@` when it
      // reached the safety check below, failed it, and silently denied the pool.
      let expr = this._substitutePoolReferences(condition);

      // Basic safety check - only allow numbers, operators, and parentheses
      if (!/^[\d\s+\-*/()>=<!&|.]+$/.test(expr)) {
        console.warn(`[SWN Pool] Unsafe condition: ${condition}`);
        return false;
      }
      
      // Use Function constructor for evaluation (safer than eval)
      return new Function('return ' + expr)();
    } catch (error) {
      console.warn(`[SWN Pool] Failed to evaluate condition "${condition}":`, error);
      return false;
    }
  }

  /**
   * Substitute the `@` references a pool formula or condition may contain. Shared by both
   * so the two cannot drift apart on which references they understand.
   * @param {string} text - The formula or condition to substitute into
   * @returns {string} - The text with every reference replaced by a number
   * @private
   */
  _substitutePoolReferences(text) {
    // Skills are resolved by the helper that active effect values use too
    // (helpers/utils.mjs#resolveSkillRefs), so all three read a skill the same way.
    return resolveSkillRefs(text, this.parent)
      .replace(/@level/g, this.level.value)
      .replace(/@stats\.(\w+)\.mod/g, (match, stat) => this.stats[stat]?.mod || 0)
      .replace(/@stats\.(\w+)\.total/g, (match, stat) => this.stats[stat]?.total || 0);
  }

  /**
   * Evaluate a formula string (e.g., "@level + @stats.cha.mod")
   * @param {string} formula - The formula to evaluate
   * @returns {number} - The calculated value
   * @private
   */
  _evaluateFormula(formula) {
    // Validate formula contains only allowed patterns before substitution
    const allowedPattern = /^[@\w\s+\-*/().MathMaxinflorceliwStrgmn,._]+$/;
    if (!allowedPattern.test(formula)) {
      throw new Error(`Unsafe formula: ${formula}`);
    }

    let expr = this._substitutePoolReferences(formula);

    // Final safety check - after substitution should only contain numbers and math
    if (!/^[\d\s+\-*/().MathMaxinflorceliwStrgmn,]+$/.test(expr)) {
      throw new Error(`Unsafe expression after substitution: ${expr}`);
    }
    
    // Use Function constructor for evaluation with Math object available
    const result = new Function('Math', 'return ' + expr)(Math);
    
    // If the formula already used Math.ceil or Math.floor, don't apply additional rounding
    // Otherwise, default to Math.floor (current behavior)
    if (formula.includes('Math.ceil') || formula.includes('Math.floor')) {
      return Math.max(0, Math.round(result)); // Use round to preserve existing rounding
    } else {
      return Math.max(0, Math.floor(result)); // Default behavior: round down
    }
  }

  /**
   * Handle a full rest for the night (day cadence refresh)
   * @param {Object} options - Rest options
   * @param {boolean} options.isFrail - Whether this is a frail rest (no HP recovery)
   * @returns {Promise<RefreshResult>} Rest results in standardized format
   */
  async restForNight(options = {}) {
    const { isFrail = false } = options;
    // Delegate completely to orchestrator for consistency
    return await globalThis.swnr.utils.refreshActor({ actor: this.parent, cadence: 'day', frail: isFrail });
  }

  /**
   * Handle end of scene refresh (scene cadence refresh)
   * @returns {Promise<RefreshResult>} Scene refresh results in standardized format
   */
  async endScene() {
    return await globalThis.swnr.utils.refreshActor({ actor: this.parent, cadence: 'scene' });
  }

  async modStress() {
    const stressText = `
    <b>Gaining Stress</b>
    &bull; Killing another human being +2 <br>
    &nbsp; - and it's your first kill +1d6 <br>
    &nbsp; - killing more than one in the scene +1 <br>
    &nbsp; - they were not threatening your life +2 <br>
    &nbsp; - they were helpless or non-violent +2 <br>
   &bull; A friend is Mortally Wounded +1 <br>
    &nbsp; - and then dies +2 <br>
    &bull; You are Mortally Wounded +2 <br>
    &nbsp; - and suffer a Major Injury +2 <br>
    &bull; You steal valuables from a non-enemy +1 <br>
    &nbsp; - they'll probably die without it +1 <br>
    &bull; You witness a massacre site or atrocity +1 <br>
    &bull; You commit an act of great cruelty +1 to +3 <br>
    &bull; You suffer hunger or great privation +2/week <br>

    <b>Losing Stress</b>
    &bull; Spend a day resting in a safe, familiar place, well-fed and comfortable. -1 <br>
    &bull; An evening of heavy drinking, feasting, or indulgence, gaining 1 System Strain instead of recovering any. -1 <br>
    &bull; Once per day, talk to a friend for an hour, who must make a Cha or Wis/Heal or Lead skill check against difficulty 9. On a success, lose 1 Stress. On a failure, they gain 1 Stress. +/-1 <br>
    &bull; Accomplish a major personal goal or community purpose, justifying the suffering. This must be a task worth at least one adventure to accomplish it.      -1d10 <br>

    <input name='modifier' />
    `;
    const prompt = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Mod Stress" },
      content: stressText,
      ok: {
        label: "Modify Stress (can be roll and/or negative number)",
        callback: async (event, button, dialog) => {
          const modifier = (button.form.elements.modifier?.value);
          const roll = await (new Roll(modifier)).evaluate({ async: true });
          let oldStress = this.stress;
          let newStress = Math.max(0, oldStress + roll.total);
          let stressUpdate = `Stress updated from ${oldStress} to ${newStress}`;
          if (newStress > this.stats.wis.total) {
            stressUpdate += ` <br> Stress is greater than Wisdom (${this.stats.wis.total}), roll a breakdown. Page 57 of AWN.`;
            ui.notifications?.info(stressUpdate);
          }
          await roll.toMessage({
            flavor: stressUpdate,
            speaker: ChatMessage.getSpeaker({ actor: this.parent ?? null })
          });
          await this.parent.update({ 
            system: {
              stress: newStress,
            }
          });
        }
      },
      reject: true
    });
  }

  async rollStress() {
    const stress = this.stress;
    if (isNaN(stress)) {
      ui.notifications?.error("Unable to find stress");
      return;
    }
    ui.notifications?.info("Rolling stress for " + this.parent.name + " at " + stress);

    const target = this.save.mental;
    const modifier = this.breakdowns * -2;
    const title = game.i18n.format("swnr.titles.savingThrow", {
      throwType: game.i18n.localize("swnr.sheet.saves.mental") + " (Stress)"
    });
    const rollMode = getChatMessageMode();


    const formula = `1d20`;
    const roll = new Roll(formula, {
      modifier,
      target: target,
    });
    await roll.roll();
    const success = roll.total ? roll.total >= target - modifier : false;
    const save_text = game.i18n.format(
      success
        ? game.i18n.localize("swnr.npc.saving.success")
        : game.i18n.localize("swnr.npc.saving.failure"),
      { actor: this.parent.name, target: target - modifier }
    );

    let stressUpdate = null;
    if (success) {
      await this.parent.update({ 
        system: {
          breakdowns: this.breakdowns + 1,
        }
      });
      stressUpdate = "Updated breakdowns to " + (this.breakdowns + 1);
    } else {

      await this.parent.update({ 
        system: {
          breakdowns: 0,
        }
      });
      stressUpdate = `Stress failed, breakdown checks reset to 0. Suffer breakdown until stress is <= Wisdom (${this.stats.wis.total}) or become hardened. Page 57 of AWN.`;
    }

    const chatTemplate = "systems/swnr/templates/chat/save-throw.hbs";
    const chatDialogData = {
      saveRoll: await roll.render(),
      title,
      save_text,
      success,
      stressUpdate
    };
    const chatContent = await foundry.applications.handlebars.renderTemplate(chatTemplate, chatDialogData);
    const chatData = {
      speaker: ChatMessage.getSpeaker(),
      rolls: [roll],
      content: chatContent,
    };
    applyChatMessageMode(chatData, rollMode);
    getDocumentClass("ChatMessage").create(chatData);


    // const template = "systems/swnr/templates/dialogs/roll-stress.hbs";
    // const title = game.i18n.format("swnr.titles.stressRoll", {
  }

  /**
   * Collect all refresh updates without applying them
   * @param {string} cadence - The cadence to refresh ('scene' or 'day')
   * @returns {Promise<Object>} Object containing poolUpdates, itemUpdates, and effortReleased
   * @private
   */
  // Removed: _collectRefreshUpdates — logic consolidated into refresh-helpers.refreshActorPools
  
  // Removed: _collectConsumptionUseUpdates, _updateEmbeddedItemsFromFlattened, _collectPreparedPowerUpdates — consolidated in refresh-helpers
  
  // Removed: per-actor standardized chat utilities — handled by refresh-orchestrator

}
