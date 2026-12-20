import SWNVehicleItemBase from './base-ship.mjs';
import SWNShared from '../shared.mjs';
import { applyChatMessageMode, getChatMessageMode } from '../../helpers/utils.mjs';
import { isVehicleActor, promptVehicleAttack } from '../../helpers/vehicle-attack.mjs';

export default class SWNShipWeapon extends SWNVehicleItemBase {
  static LOCALIZATION_PREFIXES = [
    'SWN.Item.base',
    'SWN.Item.vehiclebase',
    'SWN.Item.ShipWeapon',
  ];

  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();
    schema.damage = SWNShared.diceString("1d6");
    schema.ab = SWNShared.requiredNumber(0);
    schema.hardpoint = SWNShared.requiredNumber(1);
    schema.qualities = SWNShared.requiredString("");
    schema.ammo = new fields.SchemaField({
      type: SWNShared.stringChoices("none", CONFIG.SWN.ammoTypes),
      max: SWNShared.requiredNumber(4),
      value: SWNShared.requiredNumber(4)
    });
    schema.trauma = new fields.SchemaField({
      die: SWNShared.diceString("1d6"),
      rating: SWNShared.nullableNumber(),
      vehicle: new fields.BooleanField({ initial: false }),
    });
    schema.range = new fields.SchemaField({
      normal: SWNShared.requiredNumber(1),
      max: SWNShared.requiredNumber(2),
    });
    schema.stat = SWNShared.stats("ask", false, true);
    return schema;
  }

  static migrateData(data) {

    // `trauma` is absent on documents authored before it entered the schema.
    // migrateData is wrapped in a try/catch by core, so an unguarded access
    // here would silently abort the rest of this migration.
    if (data.trauma && (data.trauma.rating == "none" || data.trauma.rating == "")) {
      data.trauma.rating = null;
    }

    // Only when `stat` is present: migrateData also runs on the partial diff of
    // every update, where an absent key means "unchanged".
    if (data.stat !== undefined && data.stat !== "ask" && !(data.stat in CONFIG.SWN.stats)) {
      data.stat = "ask";
    }

    return data;
  }

  async roll(shiftKey = false) {
    let item = this.parent;
    const actor = item.actor;

    if (!actor) {
      const message = `Called ship-weapon.roll on item without an actor.`;
      ui.notifications?.error(message);
      new Error(message);
      return;
    }

    if (this.broken || this.destroyed) {
      ui.notifications?.error(
        "Weapon is broken/disabled or destroyed. Cannot fire!"
      );
      return;
    }

    if (!this.hasAmmo) {
      ui.notifications?.error(`Your ${item.name} is out of ammo!`);
      return;
    }

    if (!isVehicleActor(actor)) {
      ui.notifications?.error("Ship weapon roll called on non-ship/drone/mech/vehicle actor");
      return;
    }

    const choice = await promptVehicleAttack(item, {
      defaultSkills: ["Shoot", "Combat/Gunnery"],
      defaultStat: "int",
      weaponAb: this.ab,
    });
    if (!choice) return;

    return this.rollAttack(
      choice.shooterName,
      choice.skillMod,
      choice.statMod,
      choice.abMod,
      choice.modifier,
      parseInt(choice.weaponAb) || 0,
      choice.npcSkill,
      choice.burstFire
    );
  }

  async rollAttack(
      shooterName,
      skillMod,
      statMod,
      abMod,
      mod,
      weaponAb,
      npcSkill,
      useBurst
    ) {
      const template = "systems/swnr/templates/chat/attack-roll.hbs";
      const burstFire = useBurst ? 2 : 0;

      const attackRollDie = game.settings.get("swnr", "attackRoll");
      const rollData = {
        skillMod,
        statMod,
        abMod,
        mod,
        weaponAb,
        npcSkill,
        attackRollDie,
        burstFire,
      };

      const hitRollStr =
        "@attackRollDie + @skillMod + @statMod + @abMod + @mod + @weaponAb + @npcSkill + @burstFire";
      const damageRollStr = `${this.damage} + @statMod + @burstFire`;
      const hitRoll = new Roll(hitRollStr, rollData);
      await hitRoll.roll();
      const damageRoll = new Roll(damageRollStr, rollData);
      await damageRoll.roll();

      let traumaRollRender = null;
      let traumaDamage = null;
      let useTrauma = (game.settings.get("swnr", "useTrauma") ? true : false);

      if (
        useTrauma &&
        this.trauma.die != null &&
        this.trauma.die !== "none" &&
        this.trauma.rating != null
      ) {
        const traumaRoll = new Roll(this.trauma.die);
        await traumaRoll.roll();
        traumaRollRender = await traumaRoll.render();
        if (
          traumaRoll &&
          traumaRoll.total &&
          traumaRoll.total >= 6 &&
          damageRoll?.total
        ) {
          const traumaDamageRoll = new Roll(
            `${damageRoll.total} * ${this.trauma.rating}`
          );
          await traumaDamageRoll.roll();
          traumaDamage = await traumaDamageRoll.render();
        }
      }

      const diceTooltip = {
        hit: await hitRoll.render(),
        damage: await damageRoll.render(),
        hitExplain: hitRollStr,
        damageExplain: damageRollStr,
      };

      if (
        useBurst &&
        this.ammo.type !== "infinite" &&
        this.ammo.type !== "none" &&
        this.ammo.value < 3
      ) {
        ui.notifications?.error(
          `Your ${this.parent.name} does not have enough ammo to burst!`
        );
        return;
      }

      if (this.ammo.type !== "none") {
        const ammoUsed = useBurst ? 3 : 1;
        const newAmmoTotal = this.ammo.value - ammoUsed;
        await this.parent.update({ "system.ammo.value": newAmmoTotal }, {});
        if (newAmmoTotal === 0)
          ui.notifications?.warn(`Your ${this.parent.name} is now out of ammo!`);
      }

      const dialogData = {
        weapon: this.parent,
        hitRoll,
        damageRoll,
        diceTooltip,
        traumaDamage,
        traumaRollRender,
      };

      const rollMode = getChatMessageMode();
      // const dice = hitRoll.dice.concat(damageRoll.dice)
      // const formula = dice.map(d => (<any>d).formula).join(' + ');
      // const results = dice.reduce((a, b) => a.concat(b.results), [])
      const diceData = Roll.fromTerms([
        foundry.dice.terms.PoolTerm.fromRolls([hitRoll, damageRoll]),
      ]);

      const chatContent = await foundry.applications.handlebars.renderTemplate(template, dialogData);
      const chatData = {
        speaker: { alias: shooterName },
        rolls: [diceData],
        content: chatContent
      };
      applyChatMessageMode(chatData, rollMode);
      getDocumentClass("ChatMessage").create(chatData);
    }

  get hasAmmo() {
      return (
        this.ammo.type === "none" ||
        this.ammo.type === "infinite" ||
        this.ammo.value > 0
      );
    }
  }
