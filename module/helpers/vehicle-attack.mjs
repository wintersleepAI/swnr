/**
 * Attacks made from a vehicle-type actor (ship, mech, drone, vehicle).
 *
 * A vehicle has no attack bonus, skills or attributes of its own, so anything
 * fired from one draws on whoever in the crew is doing the shooting. Vehicle
 * weapons (shipWeapon) and personal weapons mounted on or carried in a vehicle
 * both prompt with the dialog here.
 */

export const VEHICLE_ACTOR_TYPES = ["ship", "mech", "drone", "vehicle"];

/**
 * @param {Actor|null} actor
 * @returns {boolean} True for the actor types that are crewed rather than acting themselves.
 */
export function isVehicleActor(actor) {
  return VEHICLE_ACTOR_TYPES.includes(actor?.type);
}

/**
 * The crew who can fire a weapon: the character and npc actors aboard.
 * @param {Actor} actor  A vehicle-type actor.
 * @returns {Actor[]}
 */
export function getVehicleCrew(actor) {
  const crew = [];
  for (const id of actor.system.crewMembers ?? []) {
    const member = game.actors?.get(id);
    if (member && (member.type == "character" || member.type == "npc")) {
      crew.push(member);
    }
  }
  return crew;
}

/**
 * Who the dialog offers as the shooter to begin with: a sole crew member or the
 * ship's assigned gunner, otherwise the first of the crew. A character is
 * preferred to an NPC because only a character has skills and attributes to add.
 * @param {Actor} actor   A vehicle-type actor.
 * @param {Actor[]} crew  From getVehicleCrew().
 * @returns {Actor|null}
 */
function pickDefaultGunner(actor, crew) {
  let gunnerId = null;
  if (actor.system.crewMembers?.length == 1) {
    gunnerId = actor.system.crewMembers[0];
  } else if (actor.type == "ship") {
    gunnerId = actor.system.roles?.gunner;
  }
  let gunner = crew.find((c) => c.id === gunnerId) ?? crew[0] ?? null;
  if (gunner?.type == "npc") {
    gunner = crew.find((c) => c.type == "character") ?? gunner;
  }
  return gunner;
}

/**
 * Ask who is firing a weapon from a vehicle and with what.
 *
 * @param {Item} item                       The weapon being fired; must be owned by a vehicle-type actor.
 * @param {object} [options]
 * @param {string[]} [options.defaultSkills]  Skill names to preselect when the shooter has one of them.
 * @param {string} [options.defaultStat]      Attribute key to preselect.
 * @param {number|string} [options.weaponAb]  The weapon's attack bonus as offered for editing.
 * @param {boolean} [options.abIsFormula]     Offer the attack bonus as text, for weapons whose bonus is a
 *                                            dice formula rather than a plain number.
 * @returns {Promise<object|null>}  The choices made, or null when the dialog was closed. `shooter` is null
 *                                  when the vehicle has no crew; every modifier is then 0.
 */
export async function promptVehicleAttack(item, {
  defaultSkills = [],
  defaultStat = "int",
  weaponAb = 0,
  abIsFormula = false,
} = {}) {
  const actor = item.actor;
  const crew = getVehicleCrew(actor);
  const gunner = pickDefaultGunner(actor, crew);
  const ammo = item.system.ammo;

  const dialogData = {
    actor,
    weapon: item.system,
    defaultSkill1: defaultSkills[0] ?? "",
    defaultSkill2: defaultSkills[1] ?? "",
    defaultStat,
    gunner,
    gunnerId: gunner?.id ?? "",
    crewArray: crew,
    noCrew: crew.length == 0,
    // A ship carries its own bonus for an NPC crew. Other vehicles have no such
    // field, so an NPC at the controls brings the skill bonus from its stat block.
    crewSkillBonus:
      actor.system.crewSkillBonus ?? (gunner?.type == "npc" ? gunner.system.skillBonus : 0) ?? 0,
    weaponAb,
    abIsFormula,
    burstFireHasAmmo: Boolean(ammo?.burst) && ammo.type !== "none" && ammo.value >= 3,
  };
  const html = await foundry.applications.handlebars.renderTemplate(
    "systems/swnr/templates/dialogs/roll-ship-attack.hbs",
    dialogData
  );

  const readForm = (_event, button) => {
    const elements = button.form.elements;
    const shooterId = elements.shooterId?.value;
    const shooter = shooterId ? game.actors?.get(shooterId) ?? null : null;
    const skillName = elements.skill?.value;
    const statName = elements.stat?.value;

    let skill = null;
    let skillMod = 0;
    let statMod = 0;
    let abMod = 0;
    if (shooter) {
      if (skillName) {
        // Skills are offered by name: the list is built from the default shooter,
        // and the one picked here may be someone else.
        skill = shooter.itemTypes.skill.find((s) => s.name == skillName) ?? null;
        if (skill) {
          skillMod = skill.system.rank < 0 ? -2 : skill.system.rank;
        }
      }
      if (statName) {
        statMod = shooter.system.stats?.[statName]?.mod || 0;
      }
      abMod = shooter.system.ab ?? 0;
    }

    return {
      shooter,
      shooterName: shooter?.name ?? "",
      skill,
      skillMod,
      statMod,
      abMod,
      modifier: parseInt(elements.modifier?.value) || 0,
      weaponAb: elements.weaponAb?.value ?? "",
      npcSkill: parseInt(elements.npcSkill?.value) || 0,
      burstFire: Boolean(elements.burstFire?.checked),
    };
  };

  const choice = await foundry.applications.api.DialogV2.wait({
    window: {
      title: game.i18n.format("swnr.dialog.attackRoll", {
        actorName: actor.name,
        weaponName: item.name,
      }),
    },
    content: html,
    modal: false,
    rejectClose: false,
    buttons: [
      {
        action: "roll",
        label: game.i18n.localize("swnr.chat.roll"),
        default: true,
        callback: readForm,
      },
    ],
  });
  // Closing the dialog resolves to null (or undefined on some cores); only the
  // roll button yields the choices object.
  return choice && typeof choice === "object" ? choice : null;
}
