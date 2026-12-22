/**
 * Traumatic Hits, from Cities Without Number (p. 37) and the optional rule in
 * Ashes Without Number (p. 45).
 *
 * When a lethal attack hits a living target, the attacker rolls the weapon's
 * Trauma Die, plus bonuses such as the Killing Blow Edge. If the roll equals or
 * beats the victim's Trauma Target (6, raised by heavy armor, cyberware and
 * abilities), the total damage of the blow is multiplied by the weapon's Trauma
 * Rating. The multiplied damage then comes off Soak before hit points. Shock
 * never causes Traumatic Hits, and non-lethal attacks do not roll the die.
 * Drones and vehicles are immune unless the weapon can plausibly hurt them.
 *
 * Everything here is behind the `useTrauma` world setting.
 *
 * The die is rolled once per attack. Each target's Trauma Target is checked
 * when the card is made (for targeted tokens) and again when damage is applied
 * (for selected tokens or a sheet the card is dropped on). The result is kept
 * in the chat message's `swnr.trauma` flag, as returned by `rollTrauma()`.
 */
import { isVehicleActor } from './vehicle-attack.mjs';

/** @returns {boolean} Whether the world uses Traumatic Hits. */
export function isTraumaEnabled() {
  return game.settings.get("swnr", "useTrauma") === true;
}

/**
 * Whether a weapon's data gives it a Trauma Die that can be rolled.
 * @param {object} system  A weapon or ship weapon's system data.
 * @returns {boolean}
 */
export function hasTraumaDie(system) {
  const die = String(system?.trauma?.die ?? "").trim();
  if (die === "" || die === "none" || die === "0") return false;
  return Number(system?.trauma?.rating) > 0;
}

/**
 * The Trauma Die formula an attacker rolls with a weapon: the weapon's die plus
 * the attacker's flat bonus (`system.traumaDieMod`, raised by Killing Blow).
 * @param {string} die      The weapon's Trauma Die, e.g. "1d8".
 * @param {Actor} [attacker]
 * @returns {string}
 */
export function traumaDieFormula(die, attacker) {
  const mod = Number(attacker?.system?.traumaDieMod) || 0;
  if (!mod) return die;
  return `${die} ${mod < 0 ? "-" : "+"} ${Math.abs(mod)}`;
}

/**
 * An actor's Trauma Target, armor included.
 * @param {Actor} actor
 * @returns {number|null}  Null for actors that have none (cyberdecks, factions).
 */
export function traumaTargetOf(actor) {
  const system = actor?.system;
  if (!system) return null;
  const tt = Number(system.modifiedTraumaTarget ?? system.traumaTarget);
  return Number.isFinite(tt) ? tt : null;
}

/**
 * How a rolled Trauma Die fares against one actor.
 * @param {{total: number, vehicle?: boolean}} trauma  The roll's total, and
 *   whether the weapon can inflict Traumatic Hits on drones and vehicles.
 * @param {Actor} actor
 * @returns {{tt: number|null, immune: boolean, traumatic: boolean}}
 */
export function traumaOutcome(trauma, actor) {
  const tt = traumaTargetOf(actor);
  const immune = tt === null || (isVehicleActor(actor) && !trauma?.vehicle);
  return { tt, immune, traumatic: !immune && Number(trauma?.total) >= tt };
}

/** @returns {string[]} The token document UUIDs the current user is targeting. */
export function currentTargetUuids() {
  return Array.from(game.user?.targets ?? [], (t) => t.document.uuid);
}

/**
 * Roll a Trauma Die and check it against each target.
 * @param {object} options
 * @param {string} options.formula          The die to roll, bonuses included.
 * @param {number} options.rating           The weapon's Trauma Rating multiplier.
 * @param {number} options.damage           The blow's total damage before multiplying.
 * @param {boolean} [options.vehicle=false] Whether the weapon can trauma drones and vehicles.
 * @param {string[]} [options.targetUuids]  Token document UUIDs to check against.
 * @returns {Promise<{roll: Roll, render: string, flag: object}>}  The evaluated
 *   roll, its rendered HTML, and the data to keep in the message's swnr.trauma flag.
 */
export async function rollTrauma({ formula, rating, damage, vehicle = false, targetUuids = [] }) {
  const roll = await new Roll(formula).evaluate();
  const trauma = { total: roll.total, vehicle };
  const targets = [];
  for (const uuid of targetUuids) {
    const token = fromUuidSync(uuid);
    if (!token?.actor) continue;
    targets.push({ uuid, name: token.name, ...traumaOutcome(trauma, token.actor) });
  }
  return {
    roll,
    render: await roll.render(),
    flag: {
      total: roll.total,
      formula: roll.formula,
      rating: Number(rating),
      vehicle,
      damage: Number(damage) || 0,
      targets,
    },
  };
}

/**
 * The damage to deal to one actor.
 * @param {number} damage       The damage before any Traumatic Hit.
 * @param {object} trauma       The message's swnr.trauma flag.
 * @param {boolean} traumatic   Whether the hit is Traumatic for this actor.
 * @returns {number}
 */
export function traumaDamage(damage, trauma, traumatic) {
  return traumatic ? damage * trauma.rating : damage;
}

/**
 * Ask which of the actors a Traumatic Hit lands on should take it. Only the
 * actors whose Trauma Target the roll beat are listed, each ticked, so the GM
 * can untick a target the weapon could not plausibly maim.
 * @param {object} trauma       The message's swnr.trauma flag.
 * @param {number} damage       The damage before multiplying.
 * @param {{name: string, tt: number}[]} hits  The actors the hit is Traumatic for.
 * @returns {Promise<boolean[]|null>}  For each hit, whether to multiply; null if cancelled.
 */
export async function confirmTraumaticHits(trauma, damage, hits) {
  const esc = foundry.utils.escapeHTML;
  const rows = hits.map((hit, i) => `
    <div class="form-group">
      <label class="checkbox">
        <input type="checkbox" name="hit-${i}" checked>
        ${esc(hit.name)}
        <span class="hint">(${game.i18n.localize("swnr.sheet.traumaTargetShort")} ${hit.tt})</span>
      </label>
      <span>${damage} &rarr; <strong>${traumaDamage(damage, trauma, true)}</strong></span>
    </div>`).join("");
  const content = `
    <p>${game.i18n.format("swnr.chat.trauma.confirmIntro", {
      total: trauma.total,
      rating: trauma.rating,
    })}</p>
    ${rows}`;
  return foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("swnr.chat.trauma.confirmTitle") },
    classes: ["swnr", "trauma-confirm"],
    content,
    buttons: [
      {
        action: "apply",
        label: game.i18n.localize("swnr.chat.trauma.apply"),
        icon: "fas fa-skull",
        default: true,
        callback: (_event, button) =>
          hits.map((_hit, i) => button.form.elements[`hit-${i}`].checked),
      },
      {
        action: "cancel",
        label: game.i18n.localize("Cancel"),
        icon: "fas fa-times",
        // DialogV2 answers with the action's name when a callback returns null.
        callback: () => false,
      },
    ],
    rejectClose: false,
  });
}

/**
 * The results shown under a card's Trauma Die: one row per target checked when
 * the card was made, or, with no targets, the highest Trauma Target it beats.
 * @param {object} trauma  The message's swnr.trauma flag.
 * @param {(target: object, amount: number) => void} onApply  Called by a target row's button.
 * @returns {HTMLElement}
 */
export function buildTraumaOutcomes(trauma, onApply) {
  const list = document.createElement("div");
  list.classList.add("trauma-outcomes");

  if (!trauma.targets?.length) {
    const row = document.createElement("div");
    row.classList.add("trauma-outcome");
    row.textContent = game.i18n.format("swnr.chat.trauma.untargeted", {
      total: trauma.total,
      rating: trauma.rating,
      damage: traumaDamage(trauma.damage, trauma, true),
    });
    list.append(row);
    return list;
  }

  for (const target of trauma.targets) {
    const row = document.createElement("div");
    row.classList.add("trauma-outcome");
    if (target.traumatic) row.classList.add("traumatic");

    const name = document.createElement("span");
    name.classList.add("trauma-target-name");
    name.textContent = target.name;

    const result = document.createElement("span");
    result.classList.add("trauma-result");
    if (target.immune) {
      result.textContent = game.i18n.localize("swnr.chat.trauma.immune");
    } else {
      const key = target.traumatic ? "swnr.chat.trauma.hit" : "swnr.chat.trauma.miss";
      result.textContent = game.i18n.format(key, { tt: target.tt, rating: trauma.rating });
    }

    const amount = traumaDamage(trauma.damage, trauma, target.traumatic);
    const value = document.createElement("strong");
    value.textContent = String(amount);

    const button = document.createElement("button");
    button.type = "button";
    button.classList.add("trauma-apply", "chat-button-small");
    button.dataset.tooltip = game.i18n.format("swnr.chat.trauma.applyTo", {
      damage: amount,
      name: target.name,
    });
    const icon = document.createElement("i");
    icon.classList.add("fas", target.traumatic ? "fa-skull" : "fa-user-minus");
    button.append(icon);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      onApply(target, amount);
    });

    row.append(name, result, value, button);
    list.append(row);
  }
  return list;
}
