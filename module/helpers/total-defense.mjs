/**
 * The Total Defense action (AWN p. 43, and the same in the other games).
 *
 * As an Instant action a combatant gives up their Main Action for the round.
 * They become immune to Shock, including from Swarm Attacks, and gain +2 Armor
 * Class until their next turn.
 *
 * It is a status: the token HUD toggles it for any token, and the actor sheet
 * has a button beside AC. The status carries one change, +2 to
 * `system.bonus.ac`. The Shock immunity is not a change: the attack card looks
 * for the status itself (helpers/attack-outcome.mjs), because a Swarm Attack
 * ignores every other immunity to Shock and must not ignore this one.
 *
 * SWNCombat ends it when the combatant's next turn starts and when the combat
 * is deleted. Out of combat it stays until it is toggled off. The Main Action
 * it costs is not tracked.
 */

export const TOTAL_DEFENSE = "totalDefense";

/** Add the status to core's list. Call once, during init. */
export function registerTotalDefense() {
  if (CONFIG.statusEffects.some((e) => e.id === TOTAL_DEFENSE)) return;
  CONFIG.statusEffects.push({
    id: TOTAL_DEFENSE,
    name: "swnr.status.totalDefense",
    img: "icons/svg/shield.svg",
    // The v13 form, which v14 converts when it builds the effect.
    changes: [{ key: "system.bonus.ac", mode: 2, value: "2" }],
  });
}

/**
 * @param {Actor} actor
 * @returns {boolean} Is the actor on Total Defense?
 */
export function hasTotalDefense(actor) {
  return actor?.statuses?.has(TOTAL_DEFENSE) === true;
}

/**
 * Turn Total Defense on or off for an actor.
 * @param {Actor} actor
 * @param {boolean} [active]  Omit to toggle.
 */
export async function toggleTotalDefense(actor, active) {
  if (!actor) return;
  return actor.toggleStatusEffect(TOTAL_DEFENSE, active === undefined ? {} : { active });
}

/**
 * End an actor's Total Defense, if it has one and this user may change it.
 * @param {Actor} actor
 */
export async function endTotalDefense(actor) {
  if (!hasTotalDefense(actor) || !actor.isOwner) return;
  return toggleTotalDefense(actor, false);
}
