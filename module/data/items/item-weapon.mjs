import SWNBaseGearItem from './base-gear-item.mjs';
import SWNShared from '../shared.mjs';
import { applyChatMessageMode, getChatMessageMode } from '../../helpers/utils.mjs';
import { isVehicleActor, promptVehicleAttack } from '../../helpers/vehicle-attack.mjs';
import { currentTargetUuids, hasTraumaDie, isTraumaEnabled, rollTrauma, traumaDieFormula } from '../../helpers/trauma.mjs';
import { buildAttackFlag, maxOfFormula } from '../../helpers/attack-outcome.mjs';

export default class SWNWeapon extends SWNBaseGearItem {
  static LOCALIZATION_PREFIXES = [
    'SWN.Item.base',
    'SWN.Item.Weapon',
  ];

  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();
    // The attribute whose modifier is added to hit and damage. "ask" leaves it to
    // the attack dialog; "none" adds nothing, for a weapon that works the same in
    // anyone's hands (a land mine, a demo charge).
    schema.stat = new fields.StringField({
      required: true,
      nullable: false,
      initial: "dex",
      choices: { ...CONFIG.SWN.stats, ask: "swnr.sheet.ask", none: "swnr.sheet.none" },
    });
    schema.secondStat = SWNShared.stats(null, true, false);
    schema.skill = SWNShared.requiredString("ask");
    schema.skillBoostsDamage = new fields.BooleanField({ initial: false });
    schema.skillBoostsShock = new fields.BooleanField({ initial: false });
    schema.shock = new fields.SchemaField({
      dmg: SWNShared.diceString("0"),
      ac: SWNShared.requiredNumber(10),
    });
    schema.ab = SWNShared.diceString("0", true, false);
    schema.ammo = new fields.SchemaField({
      longReload: new fields.BooleanField({ initial: false }),
      suppress: new fields.BooleanField({ initial: false }),
      type: SWNShared.stringChoices("none", CONFIG.SWN.ammoTypes),
      max: SWNShared.requiredNumber(10),
      value: SWNShared.requiredNumber(10),
      burst: new fields.BooleanField({ initial: false }),
      current: new fields.DocumentIdField({ readonly: false })
    });
    schema.range = new fields.SchemaField({
      normal: SWNShared.requiredNumber(1),
      max: SWNShared.requiredNumber(2),
    });
    schema.damage = SWNShared.diceString("1d6");
    schema.remember = new fields.SchemaField({
      use: new fields.BooleanField({ initial: false }),
      burst: new fields.BooleanField({ initial: false }),
      modifier: SWNShared.requiredNumber(0),
      isNonLethal: new fields.BooleanField({ initial: false }),
    });
    //schema.quantity = SWNShared.requiredNumber(1);
    schema.save = SWNShared.stringChoices(null, CONFIG.SWN.saveTypes, false);
    schema.trauma = new fields.SchemaField({
      die: SWNShared.diceString("1d6"),
      rating: SWNShared.nullableNumber(),
    });
    schema.isTwoHanded = new fields.BooleanField({ initial: false });
    schema.isNonLethal = new fields.BooleanField({ initial: false });
    schema.isMelee = new fields.BooleanField({ initial: false });


    return schema;
  }

  static migrateData(data) {

    if (data.trauma && (data.trauma.rating == "none" || data.trauma.rating == "")) {
      data.trauma.rating = null;
    }

    // Only when `stat` is present. migrateData also runs on the partial diff of
    // every update, where an absent key means "unchanged" -- coercing it there
    // reset the weapon's stat to "ask" on any unrelated edit (e.g. spending ammo).
    if (
      data.stat !== undefined &&
      data.stat !== "ask" &&
      data.stat !== "none" &&
      !(data.stat in CONFIG.SWN.stats)
    ) {
      data.stat = "ask";
    }

    return data;
  }

  /**
   * The skill item on `actor` that this weapon rolls with. `skill` normally holds
   * the embedded skill's id, but compendium weapons and characters imported from
   * other tools name the skill instead ("shoot"), so fall back to a name match.
   * @param {Actor} actor               The actor wielding the weapon.
   * @param {string} [skillRef]         An id or name; defaults to this weapon's skill.
   * @returns {Item|null}               The skill item, or null when none matches.
   */
  resolveSkill(actor, skillRef = this.skill) {
    if (!actor || !skillRef || skillRef === "ask") return null;
    const byId = actor.items.get(skillRef);
    if (byId) return byId.type === "skill" ? byId : null;
    const name = String(skillRef).toLowerCase();
    return actor.itemTypes.skill.find((s) => s.name.toLowerCase() === name) ?? null;
  }

  get canBurstFire() {
    return (
      this.ammo.burst &&
      (this.ammo.type === "infinite" ||
        (this.ammo.type !== "none" && this.ammo.value >= 3))
    );
  }

  /** Whether this weapon deals shock damage of its own. */
  get hasShock() {
    const dmg = String(this.shock?.dmg ?? "").trim();
    return dmg !== "" && dmg !== "0";
  }

  get hasAmmo() {
    return (
      this.ammo.type === "none" ||
      this.ammo.type === "infinite" ||
      this.ammo.value > 0
    );
  }

  safeDamageRoll(damageRoll) {
    if (!Roll.validate(damageRoll.formula)) {
      damageRoll = new Roll("1d0");
    }
    return damageRoll;
  };

  async rollAttack(
    damageBonus, // number
    stat, // number
    skillMod, // number
    modifier, // number
    useBurst, // boolean
    crew = null, // { shooterName, abMod, weaponAb, crewSkill } when fired from a vehicle
    { snap = false, swarm = 0 } = {} // a Snap Attack; the other attackers in a Swarm Attack
  ) {
    let item = this.parent;
    const actor = item.actor;

    if (!actor) {
      const message = `Called rollAttack on item without an actor.`;
      ui.notifications?.error(message);
      throw new Error(message);
    }
    if (!this.hasAmmo) {
      ui.notifications?.error(`Your ${item.name} is out of ammo!`);
      return;
    }
    if (
      useBurst &&
      this.ammo.type !== "infinite" &&
      this.ammo.type !== "none" &&
      this.ammo.value < 3
    ) {
      ui.notifications?.error(
        `Your ${item.name} is does not have enough ammo to burst!`
      );
      return;
    }
    const template = "systems/swnr/templates/chat/attack-roll.hbs";
    const burstFire = useBurst ? 2 : 0;
    const attackRollDie = game.settings.get("swnr", "attackRoll");
    let gearCondition = null;
    if (game.settings.get("swnr", "useAWNGearCondition")) {
      gearCondition = this.condition;
    }
    const rollData = {
      actor: actor.getRollData(),
      weapon: this,
      hitRoll: undefined,
      stat,
      burstFire,
      modifier,
      damageBonus,
      effectiveSkillRank: skillMod < 0 ? -2 : skillMod,
      attackRollDie,
    };
    let hitExplainTip = "1d20 +burst +mod +CharAB +WpnAB +Stat +Skill";
    let dieString =
      "@attackRollDie + @burstFire + @modifier + @actor.ab + @weapon.ab + @stat + @effectiveSkillRank";

    // if using CWN armor and NPC grab melee AB.
    const useA = game.settings.get("swnr", "useCWNArmor") ? true : false;
    if (useA && item.system.isMelee && actor.type == "npc") {
      dieString =
        "@attackRollDie + @burstFire + @modifier + @actor.meleeAb + @weapon.ab + @stat + @effectiveSkillRank";
      hitExplainTip = "1d20 +burst +mod +CharMeleeAB +WpnAB +Stat +Skill";
    }
    // Fired from a vehicle: it has no attack bonus of its own, so the shooter's
    // stands in for it, and an NPC crew's flat skill bonus is added on top.
    if (crew) {
      rollData.shooterAb = crew.abMod ?? 0;
      rollData.weaponAb = crew.weaponAb ?? this.ab;
      rollData.crewSkill = crew.crewSkill ?? 0;
      dieString =
        "@attackRollDie + @burstFire + @modifier + @shooterAb + @weaponAb + @stat + @effectiveSkillRank + @crewSkill";
      hitExplainTip = "1d20 +burst +mod +ShooterAB +WpnAB +Stat +Skill +CrewBonus";
    }
    // The attacker's own bonuses (system.bonus, set by hand or by active
    // effects such as Killing Blow), by whether this weapon is melee or ranged.
    // Left out of the formulas when zero, so other rolls read as before.
    const actorBonus = actor.system.bonus ?? {};
    const reach = this.isMelee ? "melee" : "ranged";
    rollData.hitBonus = Number(actorBonus.hit?.[reach]) || 0;
    rollData.actorDamage = Number(actorBonus.damage?.[reach]) || 0;
    rollData.shockBonus = Number(actorBonus.shock) || 0;
    if (rollData.hitBonus) {
      dieString += " + @hitBonus";
      hitExplainTip += " +Bonus";
    }
    // A Snap Attack is made at -4. A Swarm Attack gains +2 to hit and +1 damage
    // for each other attacker, to +6/+3 at most (AWN p. 42).
    const swarmOthers = Math.clamp(Math.trunc(Number(swarm) || 0), 0, 3);
    const attackTags = [];
    if (snap) {
      rollData.snapPenalty = -4;
      dieString += " + @snapPenalty";
      hitExplainTip += " +Snap";
      attackTags.push(game.i18n.localize("swnr.chat.attack.snapTag"));
    }
    if (swarmOthers) {
      rollData.swarmHit = swarmOthers * 2;
      rollData.swarmDamage = swarmOthers;
      dieString += " + @swarmHit";
      hitExplainTip += " +Swarm";
      attackTags.push(game.i18n.format("swnr.chat.attack.swarmTag", {
        others: swarmOthers,
        hit: rollData.swarmHit,
        damage: rollData.swarmDamage,
      }));
    }
    let hitRoll = new Roll(dieString, rollData);
    hitRoll = this.safeDamageRoll(hitRoll);
    await hitRoll.roll();
    rollData.hitRoll = +(hitRoll.dice[0].total?.toString() ?? 0);

    // Non-lethal attacks don't roll the Trauma Die (CWN p. 37).
    const useTrauma = isTraumaEnabled() && hasTraumaDie(this) && !this.isNonLethal;
    const traumaFormula = useTrauma ? traumaDieFormula(this.trauma.die, actor) : null;
    const targetUuids = currentTargetUuids();
    const traumaTargets = useTrauma ? targetUuids : [];
    let traumaRollRender = null;
    let traumaFlag = null;
    let damageRoll = null;

    const rollArray = [hitRoll];

    let damageExplainTip = "roll +burst +statBonus +dmgBonus" + (rollData.actorDamage ? " +bonus" : "");
    let damageFormula =
      this.damage + " + @burstFire + @stat + @damageBonus" + (rollData.actorDamage ? " + @actorDamage" : "");
    if (swarmOthers) {
      // The swarm's damage cannot take the blow past the most it could do alone,
      // and it is not added to Shock.
      const cap = maxOfFormula(damageFormula, rollData);
      if (cap === null) {
        damageFormula += " + @swarmDamage";
      } else {
        rollData.swarmCap = cap;
        damageFormula = `min(${damageFormula} + @swarmDamage, @swarmCap)`;
      }
      damageExplainTip += " +swarm, to the blow's maximum";
    }
    damageRoll = new Roll(damageFormula, rollData);

    let diceTooltip = {
      hitExplain: hitExplainTip,
      hit: await hitRoll.render(),
      damage: null,
      damageFormula: damageRoll.formula,
      damageExplain: damageExplainTip,
    };


    // Roll Damage automatically if the setting is enabled
    const damageRollEnabled = game.settings.get("swnr", "damageRoll");
    if (damageRollEnabled) {

      damageRoll = this.safeDamageRoll(damageRoll);
      await damageRoll.roll();
      diceTooltip.damage = await damageRoll.render();

      if (useTrauma) {
        const trauma = await rollTrauma({
          formula: traumaFormula,
          rating: this.trauma.rating,
          damage: damageRoll.total,
          targetUuids: traumaTargets,
        });
        traumaRollRender = trauma.render;
        traumaFlag = trauma.flag;
        rollArray.push(trauma.roll);
      }
    } // End of Damage Roll if setting is enabled
    // Placeholder for shock damage
    let shock_content = null;
    let shock_roll = null;
    let shockTotal = null;
    let shockAc = null;
    // Show shock damage
    if (game.settings.get("swnr", "addShockMessage")) {
      let shockFormula = null;

      // The shock on an NPC's stat block stands in for the weapon's. With the
      // setting on it only does so for a weapon that deals shock itself, so the
      // NPC's ranged weapons show none.
      const npcShock = actor?.type === "npc" ? actor.system.attacks.shock : null;
      const npcShockApplies =
        this.hasShock || !game.settings.get("swnr", "npcShockNeedsWeaponShock");
      if (npcShockApplies && npcShock?.dmg && npcShock.dmg !== "0") {
        shockFormula = `${npcShock.dmg}`;
      } else if (this.hasShock) {
        shockFormula =
          this.shock.dmg +
          " + @stat " +
          (this.skillBoostsShock ? ` + ${damageBonus}` : "");
      }

      if (shockFormula && rollData.shockBonus) shockFormula += " + @shockBonus";

      if (shockFormula) {
        shockAc = actor?.type == "npc" && actor.system.attacks.shock.ac
          ? actor.system.attacks.shock.ac
          : this.shock.ac;
        shock_content = `Shock Damage  AC ${shockAc}`;

        let _shockRoll = new Roll(shockFormula, rollData);
        _shockRoll = this.safeDamageRoll(_shockRoll);
        await _shockRoll.roll();
        shock_roll = await _shockRoll.render();
        shockTotal = _shockRoll.total;
        rollArray.push(_shockRoll);
      }
    }

    const dialogData = {
      actor,
      weapon: this.parent,
      hitRoll,
      stat,
      damageRoll,
      burstFire,
      modifier,
      effectiveSkillRank: rollData.effectiveSkillRank,
      diceTooltip,
      ammoRatio: Math.clamp(
        Math.floor((this.ammo.value * 20) / this.ammo.max),
        0,
        20
      ),
      shock_roll,
      shock_content,
      traumaRollRender,
      traumaEligible: !!traumaFlag,
      gearCondition,
      attackTags,
    };
    const rollMode = getChatMessageMode();
    const diceData = Roll.fromTerms([foundry.dice.terms.PoolTerm.fromRolls(rollArray)]);
    if (
      this.ammo.type !== "none" &&
      this.ammo.type !== "infinite"
    ) {
      const newAmmoTotal = this.ammo.value - 1 - burstFire;
      await this.parent.update({
        system: {
          "ammo.value": newAmmoTotal
        }
      });
      if (newAmmoTotal === 0)
        ui.notifications?.warn(`Your ${item.name} is now out of ammo!`);
    }
    const chatContent = await foundry.applications.handlebars.renderTemplate(template, dialogData);
    const speaker = ChatMessage.getSpeaker({ actor: actor ?? undefined });
    if (crew?.shooterName) {
      speaker.alias = `${crew.shooterName} (${actor.name})`;
    }
    const chatData = {
      speaker,
      rolls: rollArray, // Added for dice so nice trigger. 
      content: chatContent
    };
    // What the attack does to each token targeted now (helpers/attack-outcome.mjs).
    const attackFlag = buildAttackFlag({
      targetUuids,
      hitRoll,
      damage: damageRollEnabled ? damageRoll.total : null,
      shock: shockTotal,
      shockAc,
      melee: this.isMelee === true,
      swarm: swarmOthers,
      snap,
      attacker: actor,
      weapon: this.parent.name,
    });
    if (!damageRollEnabled) {
      chatData.flags = {
        "swnr": {
          "damageRoll": {
            "formula": damageRoll.formula,
            "damageExplain": damageExplainTip,
            "actorId": actor.id,
            "flavor": `Damage roll for ${dialogData.weapon.name}`,
            "weaponId": this.id,
            "traumaFormula": traumaFormula,
            "traumaRating": useTrauma ? this.trauma.rating : null,
            // The tokens targeted at the attack, so the Trauma Die rolled with
            // the damage later is checked against them.
            "traumaTargets": traumaTargets,
          },
        }
      };
    } else if (traumaFlag) {
      chatData.flags = { swnr: { trauma: traumaFlag } };
    }
    foundry.utils.setProperty(chatData, "flags.swnr.attack", attackFlag);
    applyChatMessageMode(chatData, rollMode);
    getDocumentClass("ChatMessage").create(chatData);
  }

  async roll(shiftKey = false) {
    let item = this.parent;
    const actor = item.actor;

    if (!actor) {
      const message = `Called weapon.roll on item without an actor.`;
      ui.notifications?.error(message);
      new Error(message);
      return;
    }
    if (!this.hasAmmo) {
      ui.notifications?.error(`Your ${item.name} is out of ammo!`);
      return;
    }

    if (isVehicleActor(actor)) {
      return this._rollFromVehicle();
    }

    const title = game.i18n.format("swnr.dialog.attackRoll", {
      actorName: actor.name,
      weaponName: item.name,
    });
    const ammo = this.ammo;
    const burstFireHasAmmo =
      ammo.type !== "none" && ammo.burst && ammo.value >= 3;

    let dmgBonus = 0;

    // for finesse weapons take the stat with the higher mod
    let statName = this.stat;
    const secStatName = this.secondStat;
    // check if there is 2nd stat name and its mod is better
    if (
      actor.type == "character" &&
      statName != "ask" &&
      secStatName != null &&
      secStatName != "none" &&
      actor.system["stats"]?.[statName]?.mod <
      actor.system["stats"]?.[secStatName].mod
    ) {
      statName = secStatName;
    }

    // A remembered roll has no dialog to pick a stat in, so a character's weapon
    // still set to "ask" has to fall through to it rather than roll with +0.
    const needsStatChoice = actor.type == "character" && statName == "ask";
    if (!shiftKey && this.remember?.use && needsStatChoice) {
      ui.notifications?.info(game.i18n.localize("swnr.weapon.rememberNeedsStat"));
    }

    // Set to not ask and just roll
    if (!shiftKey && this.remember && this.remember.use && !needsStatChoice) {
      const stat = actor.system["stats"]?.[statName] || {
        mod: 0,
      };

      const skill = this.resolveSkill(actor);
      let skillMod = -2;
      if (skill) {
        skillMod = skill?.system.rank < 0 ? -2 : skill.system.rank;
      } else {
        ui.notifications?.info("No skill found, using -2. Unsetting remember.");
        await this.parent.update({
          system: {
            remember: {
              use: false,
              burst: false,
              modifier: 0,
            },
          }
        });
      }

      if (actor?.type == "character") {
        dmgBonus = this.skillBoostsDamage ? (skill?.system.rank ?? 0) : 0;
      }
      return this.rollAttack(
        dmgBonus,
        stat.mod,
        skillMod,
        this.remember.modifier,
        this.remember.burst
      );
    }

    const dialogData = {
      actor: actor,
      weapon: this,
      skills: actor.itemTypes.skill,
      statName: statName,
      skill: this.resolveSkill(actor)?.id ?? "",
      burstFireHasAmmo,
      stats: actor.system.stats,
    };
    const template = "systems/swnr/templates/dialogs/roll-attack.hbs";
    const html = await foundry.applications.handlebars.renderTemplate(template, dialogData);

    const _rollForm = async (_event, button, html) => {
      const modifier = parseInt(button.form.elements.modifier.value);
      const burstFire = (button.form.elements.burstFire?.checked) ? true : false;
      const attackOptions = {
        snap: button.form.elements.snapAttack?.checked === true,
        swarm: parseInt(button.form.elements.swarm?.value) || 0,
      };
      const skillRef = button.form.elements.skill?.value || this.skill;

      if (!actor) {
        console.log("Error actor no longer exists ");
        return;
      }
      let skillMod = 0;

      const skill = this.resolveSkill(actor, skillRef);
      const skillId = skill?.id ?? skillRef;

      if (actor?.type == "npc") {
        const npcSkillMod = button.form.elements.skilled?.checked ? actor.system.skillBonus : 0;
        if (npcSkillMod) skillMod = npcSkillMod;
      } else if (skill) {
        skillMod = skill.system.rank < 0 ? -2 : skill.system.rank;
      } else {
        skillMod = -2;
      }
      // `statName` was resolved above (including the finesse second stat). When
      // the weapon is set to "ask" the dialog offers a stat select instead, and
      // its choice is the stat to roll with.
      let rollStatName = statName;
      const chosenStat = button.form.elements.stat?.value;
      if (rollStatName == "ask" && chosenStat) {
        rollStatName = chosenStat;
      }

      const stat = actor.system.stats?.[rollStatName] || {
        mod: 0,
      };
      // 1d20 + attack bonus (PC plus weapon) + skill mod (-2 if untrained)
      // weapon dice + stat mod + skill if enabled or punch.
      // shock: damage + stat
      // const skill = actor.items.filter(w => w.)
      // Burst is +2 To hit and to damage
      if (actor?.type == "character") {
        dmgBonus = this.skillBoostsDamage ? (skill?.system.rank ?? 0) : 0;
      } else if (actor?.type == "npc") {
        dmgBonus = this.skillBoostsDamage
          ? actor.system.skillBonus
          : 0;
        if (actor.system.attacks.bonusDamage) {
          dmgBonus += actor.system.attacks.bonusDamage;
        }
      }
      // If remember is checked, set the skill and data
      const remember = (button.form.elements.remember?.checked) ? true : false;
      if (remember) {
        const remembered = {
          remember: {
            use: true,
            burst: burstFire,
            modifier: modifier,
          },
          skill: skillId,
        };
        // Remembering an "ask" weapon keeps the stat picked here; otherwise the
        // next quick roll would have nothing to roll with.
        if (this.stat == "ask" && rollStatName in CONFIG.SWN.stats) {
          remembered.stat = rollStatName;
        }
        await this.parent.update({ system: remembered });
      }

      return this.rollAttack(dmgBonus, stat.mod, skillMod, modifier, burstFire, null, attackOptions);
      // END roll form
    };

    const attackDialog = await foundry.applications.api.DialogV2.wait({
      window: { title: title },
      content: html,
      modal: false,
      rejectClose: false,
      buttons: [
        {
          label: game.i18n.localize("swnr.chat.roll"),
          callback: _rollForm,
        },
      ],
    });

  }

  /**
   * Fire this weapon from a vehicle-type actor: a rifle on a drone's hardpoint, a
   * gun carried aboard a car. The vehicle has no skills, attributes or attack
   * bonus, so the roll prompts for a shooter from the crew exactly as a vehicle
   * weapon does, where the personal-weapon dialog would find no skill and apply
   * the untrained -2.
   */
  async _rollFromVehicle() {
    const choice = await promptVehicleAttack(this.parent, {
      // `skill` holds a name on compendium weapons; an id left over from a
      // previous owner matches nothing and falls through to the second default.
      defaultSkills: [this.skill, this.isMelee ? "Stab" : "Shoot"],
      // "" selects the dialog's None option; a weapon still set to Ask starts on Dex.
      defaultStat: this.stat === "none" ? "" : (this.stat in CONFIG.SWN.stats ? this.stat : "dex"),
      weaponAb: this.ab,
      abIsFormula: true,
    });
    if (!choice) return;

    // The bonus is editable in the dialog and is substituted into the formula as
    // written, so anything that does not parse falls back to the weapon's own.
    const editedAb = String(choice.weaponAb ?? "").trim();
    const weaponAb = editedAb && Roll.validate(editedAb) ? editedAb : this.ab;

    const damageBonus = this.skillBoostsDamage ? (choice.skill?.system.rank ?? 0) : 0;

    return this.rollAttack(
      damageBonus,
      choice.statMod,
      choice.skillMod,
      choice.modifier,
      choice.burstFire,
      {
        shooterName: choice.shooterName,
        abMod: choice.abMod,
        weaponAb,
        crewSkill: choice.npcSkill,
      }
    );
  }
}
