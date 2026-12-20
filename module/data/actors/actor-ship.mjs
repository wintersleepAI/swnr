import SWNVehicleBase from './base-vehicle.mjs';
import SWNShared from '../shared.mjs';
import { applyChatMessageMode, chatMode, getChatMessageMode } from '../../helpers/utils.mjs';


export default class SWNShip extends SWNVehicleBase {
  ENGINE_ID = "SPIKE_DRIVE";

  static LOCALIZATION_PREFIXES = [
    ...super.LOCALIZATION_PREFIXES,
    'SWN.Actor.Ship',
  ];

  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();
    schema.lifeSupportDays = SWNShared.resourceField(1,1);
    schema.fuel = SWNShared.resourceField(1,1);
    schema.cargo = SWNShared.resourceField(1,1);
    schema.spikeDrive = SWNShared.resourceField(1,1);
    schema.shipClass= SWNShared.stringChoices("fighter", CONFIG.SWN.shipClasses, true);
    schema.shipHullType = SWNShared.stringChoices("freeMerchant", CONFIG.SWN.shipHullTypes, true);
    schema.operatingCost = SWNShared.requiredNumber(1);
    schema.maintenanceCost = SWNShared.requiredNumber(1);
    schema.amountOwed = SWNShared.requiredNumber(0);
    schema.paymentAmount = SWNShared.requiredNumber(0);
    schema.paymentMonths = SWNShared.requiredNumber(0);
    schema.maintenanceMonths = SWNShared.requiredNumber(0);
    schema.creditPool = SWNShared.requiredNumber(0);
    // Flat modifier on the initiative roll. Declared here rather than inherited:
    // ships hang off SWNVehicleBase, which shares no ancestor with SWNActorBase.
    schema.initiative = new fields.SchemaField({
      mod: SWNShared.nullableNumber(),
    });
    schema.lastMaintenance = SWNShared.date();
    schema.lastPayment = SWNShared.date();
    schema.roles = new fields.SchemaField({
      captain: new fields.DocumentIdField({readonly:false}),
      bridge: new fields.DocumentIdField({readonly:false}),
      engineering: new fields.DocumentIdField({readonly:false}),
      gunner: new fields.DocumentIdField({readonly:false}),
      comms: new fields.DocumentIdField({readonly:false}),
    });
    schema.cargoCarried = new fields.ArrayField(
      new fields.SchemaField({
        name: SWNShared.requiredString("CargoX"),
        value: new fields.NumberField({initial: 0, integer: true}),
        max: new fields.NumberField({initial: 0, integer: true}),
      })
    );
    schema.commandPoints = SWNShared.requiredNumber(0);
    schema.npcCommandPoints = SWNShared.requiredNumber(0);
    schema.crewSkillBonus = SWNShared.requiredNumber(0);
    schema.actionsTaken = new fields.ArrayField(new fields.StringField());
    schema.supportingDept = SWNShared.requiredString("");
    schema.roleOrder = new fields.ArrayField(new fields.StringField());
    return schema;
  }

  prepareDerivedData() {
    super.prepareDerivedData();

    let shipMass = this.mass.max;
    let shipPower = this.power.max;
    let shipHardpoint = this.hardpoints.max;

    let multiplier = 1;
    if (this.shipClass == "frigate") {
      multiplier = 2;
    } else if (this.shipClass == "cruiser") {
      multiplier = 3;
    } else if (this.shipClass == "capital") {
      multiplier = 4;
    }

    const shipInventory = this.parent.items.filter(
      (i) =>
        i.type === "shipWeapon" ||
        i.type === "shipDefense" ||
        i.type === "shipFitting"
    );

    for (let i = 0; i < shipInventory.length; i++) {
      const item = shipInventory[i];
      let itemMass = item.system.mass;
      let itemPower = item.system.power;
      if (item.system.massMultiplier) {
        itemMass *= multiplier;
      }
      if (item.system.powerMultiplier) {
        itemPower *= multiplier;
      }
      shipMass -= itemMass;
      shipPower -= itemPower;
      if (item.type == "shipWeapon") {
        const itemHardpoint = item.system["hardpoint"];
        if (itemHardpoint) {
          shipHardpoint -= itemHardpoint;
        }
      }
    }
    this.power.value = shipPower;
    this.mass.value = shipMass;
    this.hardpoints.value = shipHardpoint;

    // Cargo in use is derived from the cargo list, as on vehicles. Unlike a
    // vehicle, gear in the ship's locker is left out: the hold is measured in
    // tons, and an item's encumbrance is not a ton.
    this.cargo.value = this.cargoCarried.reduce((acc, curr) => acc + (curr.value ?? 0), 0);
    // No capacity at all still reads as full once anything is loaded.
    this.cargo.percentage = this.cargo.max > 0
      ? Math.clamp((this.cargo.value * 100) / this.cargo.max, 0, 100)
      : (this.cargo.value > 0 ? 100 : 0);
  }

  async moveDates(n) {
    if (game.modules?.get("foundryvtt-simple-calendar")?.active) {
      for (let x = 0; x < n; x++) {
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        SimpleCalendar.api.changeDate({ day: 1 });
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        const c = SimpleCalendar.api.getCurrentCalendar();
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        // eslint-disable-next-line prettier/prettier
        const entries = SimpleCalendar.api.getNotesForDay(c.currentDate.year, c.currentDate.month, c.currentDate.day);
        if (entries && entries.length > 0) {
          for (const e of entries) {
            if (e.data.content.indexOf("due") >= 0) {
              ui.notifications?.info(`Reminder: ${e.data.content}`);
            }
          }
        }
      }
    }
  }
  
  async setScheduledDate(d, type) {
    if (game.modules?.get("foundryvtt-simple-calendar")?.active) {
      const title = `${type} due`;
      const content = `${type} due for ${this.name}`;
      const simpleDate = {
        year: d.getFullYear(),
        month: d.getMonth(),
        day: d.getDate() - 1,
        hour: 0,
        minute: 0,
        seconds: 0,
      };
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      await SimpleCalendar.api.addNote(
        title,
        content,
        simpleDate,
        simpleDate,
        true,
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        SimpleCalendar.api.NoteRepeat.Never,
        ["ship"]
      );
    }
  }
  
  async useDaysOfLifeSupport(nDays) {
    if (this.crew.current > 0) {
      let newLifeDays = this.lifeSupportDays.value;
      newLifeDays -= this.crew.current * nDays;
      await this.parent.update({
        "system.lifeSupportDays.value": newLifeDays,
      });
      if (newLifeDays <= 0) {
        ui.notifications?.error("Out of life support!!!");
      }
    }
  }
  
  async rollSensor(actorName, targetMod, observerMod, skillMod, statMod, dice, rollingAs, rollMode) {
    const template = "systems/swnr/templates/chat/sensor-roll.hbs";
    let mod = observerMod;
    let opposedMod = targetMod;
    let typeDesc = "Observer";
    let otherDesc = "Target";
    if (rollingAs == "target") {
      mod = targetMod;
      opposedMod = observerMod;
      typeDesc = "Target";
      otherDesc = "Observer";
    }
    const rollData = {
      dice,
      skillMod,
      statMod,
      mod,
    };
    const skillRollStr = `${dice} + @skillMod + @statMod + @mod`;
    const skillRoll = new Roll(skillRollStr, rollData);
    await skillRoll.roll();
  
    const poolRolls = [skillRoll];
  
    let opposedRoll = null;
    let opposedRollStr = null;
  
    if (rollingAs != "single") {
      opposedRoll = new Roll(`2d6 + @opposedMod`, { opposedMod });
      await opposedRoll.roll();
      poolRolls.push(opposedRoll);
      opposedRollStr = await opposedRoll.render();
    }
    const dialogData = {
      skillRoll: await skillRoll.render(),
      skillRollStr,
      opposedRoll: opposedRollStr,
      rollingAs,
      actorName,
      typeDesc,
      otherDesc,
    };
    const diceData = Roll.fromTerms([foundry.dice.terms.PoolTerm.fromRolls(poolRolls)]);
    const chatContent = await foundry.applications.handlebars.renderTemplate(template, dialogData);
  
    let gm_ids = ChatMessage.getWhisperRecipients("GM")
      .filter((i) => i)
      .map((i) => i.id)
      .filter((i) => i !== null);
    let blind = false;
  
    // rollMode here is a semantic mode from the sensor dialog ("public"/"gm"/
    // "blind"), translated to the running core's vocabulary by chatMode() below.
    if (rollMode == "public") {
      gm_ids = null;
    } else if (rollMode == "blind") {
      blind = true;
    }
    const chatData = {
      speaker: { alias: actorName },
      rolls: [diceData],
      content: chatContent,
      // CHAT_MESSAGE_STYLES belongs on `style`; `type` is the document subtype
      // and only accepts "base", so a numeric `type` silently rejects create().
      style: CONST.CHAT_MESSAGE_STYLES.OTHER,
      whisper: gm_ids,
      blind,
    };
  
    applyChatMessageMode(chatData, chatMode(rollMode));
    getDocumentClass("ChatMessage").create(chatData);
  }
  
  async rollSpike(pilotId, pilotName, skillMod, statMod, mod, dice, difficulty, travelDays) {
    const template = "systems/swnr/templates/chat/spike-roll.hbs";
    const rollData = {
      dice,
      skillMod,
      statMod,
      mod,
    };
    const skillRollStr = `${dice} + @skillMod + @statMod + @mod`;
    const skillRoll = new Roll(skillRollStr, rollData);
    await skillRoll.roll();
  
    const pass =
      skillRoll.total && skillRoll.total >= difficulty ? true : false;
    const failRoll = null;
    let failText = null;
    if (!pass) {
      const failRoll = new Roll("3d6");
      await failRoll.roll();
      switch (failRoll.total) {
        case 3:
          // eslint-disable-next-line no-case-declarations
          const fRoll = new Roll("1d6");
          await fRoll.roll();
          failText = game.i18n.localize("swnr.chat.spike.fail3");
          failText += `<br> Rolled: ${fRoll.total}`;
          break;
        case 4:
        case 5:
          failText = game.i18n.localize("swnr.chat.spike.fail4-5");
          break;
        case 6:
        case 7:
        case 8:
          failText = game.i18n.localize("swnr.chat.spike.fail6-8");
          break;
        case 9:
        case 10:
        case 11:
        case 12:
          failText = game.i18n.localize("swnr.chat.spike.fail9-12");
          break;
        case 13:
        case 14:
        case 15:
          travelDays = 0;
          failText = game.i18n.localize("swnr.chat.spike.fail13-15");
          break;
        case 16:
        case 17:
          travelDays *= 2;
          failText = game.i18n.localize("swnr.chat.spike.fail16-17");
          break;
        case 18:
          failText = game.i18n.localize("swnr.chat.spike.fail18");
          break;
      }
    }
  
    const dialogData = {
      skillRoll: await skillRoll.render(),
      skillRollStr,
      travelDays,
      pass,
      failRoll,
      failText,
      pilotName,
    };
    const rollMode = getChatMessageMode();
    const poolRolls = [skillRoll];
    if (failRoll) {
      poolRolls.push(failRoll);
    }
    const diceData = Roll.fromTerms([foundry.dice.terms.PoolTerm.fromRolls(poolRolls)]);
    const chatContent = await foundry.applications.handlebars.renderTemplate(template, dialogData);
    const chatData = {
      speaker: { alias: pilotName },
      rolls: [diceData],
      content: chatContent
    };
  
    applyChatMessageMode(chatData, rollMode);
    getDocumentClass("ChatMessage").create(chatData);
  
    this.useDaysOfLifeSupport(travelDays);
    if (travelDays > 0) {
      let fuel = this.fuel.value;
      fuel -= 1;
      await this.parent.update({ "system.fuel.value": fuel });
      if (fuel <= 0) {
        ui.notifications?.info("Out of fuel...");
      }
      this.moveDates(travelDays);
    }
  }
  
  /**
   * Book price of each Drive-N upgrade fitting for a fighter hull, before the
   * hull-class multiplier (SWN p. 97).
   */
  static DRIVE_UPGRADE_COSTS = { 2: 10000, 3: 20000, 4: 40000, 5: 100000, 6: 500000 };

  /** Multiplier for fitting costs marked * in the book: 10 frigate, 25 cruiser, 100 capital (SWN p. 97). */
  get classCostMultiplier() {
    return { frigate: 10, cruiser: 25, capital: 100 }[this.shipClass] ?? 1;
  }

  /**
   * Estimate the cost of fully repairing the spike drive. A full repair is a
   * quarter of a system's original price (SWN p. 113), but the book gives the
   * drive no price of its own: the standard drive-1 comes with the hull. Swapping
   * it for a system drive takes 10% off the hull's cost (p. 100), so drive-1 is
   * taken to be worth that, and a higher rating adds the price of its Drive-N
   * upgrade (p. 97). The price is for the whole drive, however many ranks it lost.
   * @returns {{cost: number|null, price: number, parts: string[], note: string}}
   *   `parts` lists what the price is made of; `note` says what had to be left
   *   out. `cost` is null when the hull type has no price to work from.
   */
  estimateDriveRepair() {
    const hullCost = CONFIG.SWN.HullData[this.shipHullType]?.system?.cost;
    if (!hullCost) {
      return { cost: null, price: 0, parts: [], note: `There is no hull price for hull type "${this.shipHullType}".` };
    }
    const hullName = game.i18n.localize(CONFIG.SWN.shipHullTypes[this.shipHullType] ?? this.shipHullType);
    let price = hullCost * 0.1;
    const parts = [`drive-1 at 10% of the ${hullName} hull's ${hullCost} = ${price}`];
    let note = "";
    const rating = this.spikeDrive.max;
    if (rating >= 2) {
      const upgrade = SWNShip.DRIVE_UPGRADE_COSTS[rating];
      if (upgrade === undefined) {
        note = `The book lists no Drive-${rating} upgrade, so only drive-1 is priced.`;
      } else {
        const upgradeCost = upgrade * this.classCostMultiplier;
        price += upgradeCost;
        parts.push(`the Drive-${rating} upgrade at ${upgradeCost}`);
      }
    }
    return { cost: price * 0.25, price, parts, note };
  }

  async calcCost(maintenance) {
    const hull = this.shipHullType;
    const shipClass = this.shipClass;
    const shipData = CONFIG.SWN.HullData[hull];
    if (shipData) {
      let baseCost = shipData.system.cost;
      if (baseCost == 0) {
        baseCost = 1;
      }
      let multiplier = 1;
      if (shipClass == "frigate") {
        multiplier = 10;
      } else if (shipClass == "cruiser") {
        multiplier = 25;
      } else if (shipClass == "capital") {
        multiplier = 100;
      }
  
      const shipInventory = this.parent.items.filter(
        (i) =>
          i.type === "shipDefense" ||
          i.type === "shipWeapon" ||
          i.type === "shipFitting"
      );
  
      const shipHasSystemDrive = shipInventory.find(
        (elem) => elem.name == "System Drive"
      );
      if (shipHasSystemDrive) {
        baseCost *= 0.9;
      }

      for (let i = 0; i < shipInventory.length; i++) {
        const item = shipInventory[i];
        const itemCost = item.system.costMultiplier
          ? item.system.cost * multiplier
          : item.system.cost;
        baseCost += itemCost;
      }

      const updateJSON = { cost: baseCost };
      if (maintenance) {
        updateJSON["maintenanceCost"] = baseCost * 0.05;
      }
      await this.parent.update({ system: updateJSON });
    } else {
      ui.notifications?.warn("Hull type not found");
    }
    return null;
  }
  
  async updateFuel() {
    let fuel = this.fuel.value;
    fuel -= 1;
    await this.parent.update({ "system.fuel.value": fuel });
    if (fuel <= 0) {
      ui.notifications?.info("Out of fuel...");
    }
  }
  
  rollCrisis() {
    //TODO localize. Allow for rolls.
    const crisisArray = [
      "<b>Armor Loss:</b><i>(Continuing)</i><br> The hit melted an important patch of ship  armor, cracked an internal support, or exposed a      sensitive system. Until resolved, the ship’s Armor      rating is halved, rounded down.",
      "<b>Cargo Loss:</b><i>(Acute)</i><br> The hit has gored open a cargo bay, threatening to dump the hold or expose delicate contents to ruinous damage. If not resolved by the end of the next round, lose d10*10% of the ship’s cargo.",
      "<b>Crew Lost:</b><i>(Acute)</i><br> Brave crew risk their lives to keep damaged systems operating. Describe the danger they face. If the Crisis is not resolved by the end of the next round, 10% of the ship’s maximum crew are incapacitated, not counting any Extended Life Support fittings. Half these crewmen are dead or permanently disabled, and the other half return to duty in a week. Extended Medbay fittings halve the number of dead and crippled. If the ship has run out of NPC crew when it takes this Crisis, a random PC must roll a Physical save; on a success, they lose half their hit points, while on a failure, they are mortally wounded. If not stabilized by the end of the ship’s turn through some PC taking a Deal With A Crisis action to heal them, they will die.",
      "<b>Engine Lock:</b><i>(Continuing)</i><br> The ship’s engine has been jammed or control circuits have gone non-responsive. Until resolved, no bridge actions can be taken, though the pilot can still perform general actions.",
      "<b>Fuel Bleed:</b><i>(Acute)</i><br> The ship’s fuel tanks have been holed or emergency vents have been force-triggered by battle damage. If not resolved by the end of the next round, the ship will jettison all fuel except the minimal amount needed for in-system operation.",
      "<b>Haywire Systems:</b><i>(Continuing)</i><br> Critical command links have been damaged or disordered by the hit. Until resolved, the ship starts each round at -2 Command Points. Multiple such Crises can stack this penalty, crippling a ship until the Crises are resolved.",
      "<b>Hull Breach:</b><i>(Acute)</i><br> The hull has been damaged in a way that is currently non-critical but is about to tear open an important compartment or crumple on vital systems. If not resolved by the end of the next round, the ship will take damage: 1d10 for fighter-class hulls, 2d10 for frigates, 3d10 for cruisers, and 4d10 for capital hulls, all ignoring Armor.",
      "<b>System Damage:</b><i>(Continuing)</i><br> One of the ship’s systems has been cooked by the hit. The GM randomly picks a weapon, fitting, or engine; that system is disabled as if hit with a targeted shot, with drives suffering a 1 point drive level decrease. Disabled systems hit by this Crisis or drives reduced below drive-0 are destroyed and cannot be repaired during combat.",
      "<b>Target Decalibration:</b><i>(Continuing)</i><br> The gunnery computers are hopelessly confused and cannot lock the ship’s weaponry on a target until this Crisis is resolved.",
      "<b>VIP Imperiled:</b><i>(Acute)</i><br> Shipboard damage threatens a random PC or important NPC. That victim must immediately roll a Physical saving throw; on a success, they lose half their hit points, and on a failure they are mortally wounded. NPC crew can make a free attempt to stabilize the downed VIP using their usual NPC skill bonus. If the NPC fails, and no PC takes a Deal With a Crisis action to successfully stabilize them by the end of the ship’s turn, they die.",
    ];
    const coin = this._getRandomInt(crisisArray.length);
    const content = `<h3>Crisis</h3>${crisisArray[coin]}<br><i>10 base difficulty check</i>`;
    const chatData = {
      content: content,
    };
    ChatMessage.create(chatData);
  }

  _getRandomInt(exclusiveMax) {
    return Math.floor(Math.random() * exclusiveMax);
  }

  async _breakItem(
    id,
    forceDestroy
  ) {
    //console.log("breaking ", id);
    if (!id || id == "") {
      //console.log("Nothing to break");
      throw new TypeError();
    }
    if (id == this.ENGINE_ID) {
      let curSpike = this.spikeDrive.value;
      if (forceDestroy) {
        curSpike = 0;
      } else {
        curSpike -= 1;
      }
      await this.parent.update({ "system.spikeDrive.value": curSpike });
      if (curSpike == 0) {
        return [null, "Engine Destroyed"];
      } else {
        return [null, "Engine Damaged"];
      }
    } else {
      // `this` is the ship's data model, which has no embedded documents of its
      // own; calling getEmbeddedDocument on it threw for anything but the drive.
      const item = this.parent.items.get(id);
      if (!item) {
        throw new TypeError(`Ship has no item ${id}`);
      }
      // Updates go to `system`: the pre-v10 `data` key these used to write is
      // no longer translated, so nothing was ever marked disabled or destroyed.
      if (
        forceDestroy ||
        item.system.broken ||
        item.system.juryRigged
      ) {
        let msg = `${item.name} Destroyed`;
        if (item.system.juryRigged) {
          msg += " (item was jury-rigged)";
        }
        const eitem = {
          _id: id,
          system: { destroyed: true, broken: false, juryRigged: false },
        };
        return [eitem, msg];
      } else {
        const msg = `${item.name} Disabled`;
        const eitem = {
          _id: id,
          system: { destroyed: false, broken: true, juryRigged: false },
        };
        return [eitem, msg];
      }
    }
  }

  async rollSystemFailure(
    sysToInclude,
    whatToRoll
  ) {
    const candidateIds = [];
    let idx = sysToInclude.indexOf("drive");
    if (idx > -1) {
      if (this.spikeDrive.value > 0) {
        candidateIds.push(this.ENGINE_ID);
      }
      sysToInclude.splice(idx, 1);
    }
    //Get wpns if marked
    idx = sysToInclude.indexOf("wpn");
    if (idx > -1) {
      const shipWeapons = this.parent.items.filter((i) => i.type === "shipWeapon");
      for (const i of shipWeapons) {
        if (i.id && !i.system["destroyed"]) {
          candidateIds.push(i.id);
        }
      }
      sysToInclude.splice(idx, 1);
    }
    //Get def if marked
    idx = sysToInclude.indexOf("def");    
    if (idx > -1) {
      const shipDefenses = this.parent.items.filter((i) => i.type === "shipDefense");
      for (const i of shipDefenses) {
        if (i.id && !i.system["destroyed"]) {
          candidateIds.push(i.id);
        }
      }
      sysToInclude.splice(idx, 1);
    }
    //Get fit if marked
    idx = sysToInclude.indexOf("fit");
    if (idx > -1) {
      const shipFittings = this.parent.items.filter((i) => i.type === "shipFitting");

      for (const i of shipFittings) {
        if (i.id && !i.system["destroyed"]) {
          candidateIds.push(i.id);
        }
      }
      sysToInclude.splice(idx, 1);
    }
    // Should be nothing left
    if (sysToInclude.length > 0) {
      ui.notifications?.error("Sys to fail not evaluated: " + sysToInclude);
    }
    const msg = [];
    const eitems = [];
    if (whatToRoll == "dest-all") {
      for (const itemId of candidateIds) {
        const [eitem, m] = await this._breakItem(itemId, true);
        msg.push(m);
        if (eitem) {
          eitems.push(eitem);
        }
      }
    } else if (whatToRoll == "break-all") {
      for (const itemId of candidateIds) {
        const [eitem, m] = await this._breakItem(itemId, false);
        msg.push(m);
        if (eitem) {
          eitems.push(eitem);
        }
      }
    } else if (whatToRoll == "all-50") {
      for (const itemId of candidateIds) {
        const coin = this._getRandomInt(2);
        if (coin == 0) {
          const [eitem, m] = await this._breakItem(itemId, false);
          msg.push(m);
          if (eitem) {
            eitems.push(eitem);
          }
        }
      }
    } else if (whatToRoll == "break-1") {
      if (candidateIds.length > 0) {
        const coin = this._getRandomInt(candidateIds.length);
        const [eitem, m] = await this._breakItem(candidateIds[coin], false);
        msg.push(m);
        if (eitem) {
          eitems.push(eitem);
        }
      }
    } else {
      ui.notifications?.error(
        "Sys to fail not evaluated. What to include " + whatToRoll
      );
      return;
    }
    msg.filter((i) => i != "");
    let content = "<h3>Nothing to fail</h3>";
    if (msg.length > 0) {
      if (eitems.length > 0) {
        await this.parent.updateEmbeddedDocuments("Item", eitems);
      }
      content = "<h3>Systems Failure:</h3>";
      for (let i = 0; i < msg.length; i++) {
        if (msg[i]) {
          content += `<p>${msg[i]}</p>`;
        }
      }
    }
    const chatData = {
      content: content,
    };
    ChatMessage.create(chatData);
  }

}
