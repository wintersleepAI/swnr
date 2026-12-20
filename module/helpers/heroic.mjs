/**
 * Heroic damage, from the Heroic Characters rules of Stars Without Number Deluxe.
 *
 * Damage is read per die rather than summed: a die showing 1 does nothing, 2-5
 * does one point, 6-9 two, and 10 or more four. A flat bonus is added to one die
 * before it is read. The points come off hit dice, so an NPC under these rules
 * has one hit point per hit die.
 *
 * Everything here is behind the `useHeroicDamage` world setting. With it off, no
 * chat card, context menu or NPC hit point changes. With it on, the normal damage
 * total and its buttons stay where they are and a heroic reading is shown beside
 * them, because a table needs both: a heroic PC's hit on an NPC is read this way,
 * while other damage is applied as rolled.
 */

/** @returns {boolean} Whether the world has the heroic damage option turned on. */
export function isHeroicDamageEnabled() {
  return game.settings.get("swnr", "useHeroicDamage") === true;
}

/**
 * The heroic damage done by one die.
 * @param {number} value  The die's result, after any bonus added to it.
 * @returns {number}
 */
export function heroicPointsForDie(value) {
  if (value >= 10) return 4;
  if (value >= 6) return 2;
  if (value >= 2) return 1;
  return 0;
}

/**
 * Read a set of damage dice as heroic damage.
 *
 * The flat modifier goes on a single die. Which one is the roller's choice, so it
 * is placed where it leaves the highest total, and on the highest die among equals.
 *
 * @param {number[]} dice     The kept die results.
 * @param {number} [bonus=0]  The flat modifier: the roll's total less its dice.
 * @returns {{total: number, parts: number[], bonus: number, bonusIndex: number}|null}
 *   The damage and what each die contributed, or null when there are no dice to read.
 */
export function convertHeroicDamage(dice, bonus = 0) {
  if (!Array.isArray(dice) || dice.length === 0) return null;
  let best = null;
  for (let i = 0; i < dice.length; i++) {
    const parts = dice.map((value, j) => heroicPointsForDie(j === i ? value + bonus : value));
    const total = parts.reduce((sum, p) => sum + p, 0);
    const better =
      best === null ||
      total > best.total ||
      (total === best.total && dice[i] > dice[best.bonusIndex]);
    if (better) best = { total, parts, bonus, bonusIndex: i };
    if (!bonus) break; // nothing to place, so every choice reads the same
  }
  return best;
}

/**
 * Heroic damage for an evaluated Roll.
 * The modifier is taken as everything in the total that is not a kept die, which
 * is exact for the usual "NdX + n" damage formula and an approximation for one
 * that multiplies.
 * @param {Roll} roll
 * @returns {ReturnType<typeof convertHeroicDamage>}
 */
export function heroicDamageFromRoll(roll) {
  if (!roll?.dice?.length) return null;
  const dice = roll.dice.flatMap((term) =>
    term.results.filter((r) => r.active !== false && !r.discarded).map((r) => r.result)
  );
  const sum = dice.reduce((a, b) => a + b, 0);
  return convertHeroicDamage(dice, (roll.total ?? sum) - sum);
}

/**
 * Heroic damage for a roll as rendered into a chat card.
 * A card can hold several damage rolls (weapon damage, shock) and none of them
 * says which entry of `message.rolls` it is, so each is read back from its own
 * markup: the dice in the roll's tooltip and the total beneath them.
 * @param {HTMLElement} element  An element containing one rendered roll.
 * @returns {ReturnType<typeof convertHeroicDamage>}
 */
export function heroicDamageFromRenderedRoll(element) {
  const total = parseInt(element.querySelector(".dice-total")?.textContent);
  if (Number.isNaN(total)) return null;
  const dice = [];
  for (const li of element.querySelectorAll(".dice-tooltip .dice-rolls .roll")) {
    if (li.classList.contains("discarded") || li.classList.contains("rerolled")) continue;
    const value = parseInt(li.textContent);
    if (!Number.isNaN(value)) dice.push(value);
  }
  const sum = dice.reduce((a, b) => a + b, 0);
  return convertHeroicDamage(dice, total - sum);
}

/**
 * The line and apply button added under a damage roll.
 * @param {ReturnType<typeof convertHeroicDamage>} heroic
 * @param {(total: number) => void} onApply  Called with the heroic damage when the button is pressed.
 * @returns {HTMLElement}
 */
export function buildHeroicDamageRow(heroic, onApply) {
  const row = document.createElement("div");
  row.classList.add("heroic-damage");
  row.dataset.tooltip = game.i18n.localize("swnr.chat.heroic.explain");

  const label = document.createElement("span");
  label.classList.add("heroic-damage-label");
  label.textContent = `${game.i18n.localize("swnr.chat.heroic.label")}: `;
  const value = document.createElement("strong");
  value.textContent = String(heroic.total);
  label.append(value);
  if (heroic.parts.length > 1) {
    const detail = document.createElement("small");
    detail.textContent = ` (${heroic.parts.join(" + ")})`;
    label.append(detail);
  }

  const button = document.createElement("button");
  button.type = "button";
  button.classList.add("heroic-damage-apply", "chat-button-small");
  button.dataset.tooltip = game.i18n.localize("swnr.chat.heroic.apply");
  const icon = document.createElement("i");
  icon.classList.add("fas", "fa-crown");
  button.append(icon);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onApply(heroic.total);
  });

  row.append(label, button);
  return row;
}

/**
 * An NPC's hit points under heroic damage: one per hit die.
 * @param {string} hitDice  The stat block's hit dice with any "+soak" already removed:
 *                          "3", "3d", "3d8", or a fixed "12 hp".
 * @returns {number|null}   Null when the string does not lead with a number.
 */
export function heroicHitPoints(hitDice) {
  const count = parseInt(hitDice);
  return Number.isNaN(count) ? null : count;
}
