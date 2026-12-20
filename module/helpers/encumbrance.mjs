/**
 * Encumbrance warnings (#177).
 *
 * A character's encumbrance level (0 within limits, 1 lightly encumbered, 2 heavily
 * encumbered, 3 over the limit) is worked out in SWNCharacter#prepareDerivedData.
 * Data preparation runs far too often to warn from there, so this remembers the
 * level each actor was last seen at and warns when a change raises it.
 *
 * Every client sees every change, but only the user who made it is warned: a GM
 * owns every character and would otherwise hear about all of them.
 */

/** Localization keys for each level; level 0 has none. */
export const ENCUMBRANCE_LEVEL_LABELS = [
  "",
  "swnr.encumbrance.light",
  "swnr.encumbrance.heavy",
  "swnr.encumbrance.over",
];

// A WeakMap, so an actor that is discarded (an unlinked token's synthetic actor,
// say) takes its entry with it.
const lastLevel = new WeakMap();

/**
 * Note an actor's starting level, the first time it is prepared, so the first
 * change made to it has something to compare against.
 * @param {Actor} actor
 */
export function rememberEncumbrance(actor) {
  const level = actor.system?.encumbrance?.level;
  if (level !== undefined && !lastLevel.has(actor)) lastLevel.set(actor, level);
}

/**
 * Warn if a change has just raised the actor's encumbrance level. Call it once the
 * change is applied and the actor re-prepared, from the actor's _onUpdate and
 * descendant-document callbacks.
 * @param {Actor} actor
 * @param {string} userId  The user who made the change.
 */
export function noticeEncumbranceChange(actor, userId) {
  const encumbrance = actor.system?.encumbrance;
  const level = encumbrance?.level;
  if (level === undefined) return;
  const before = lastLevel.get(actor) ?? level;
  lastLevel.set(actor, level);

  if (level <= before || userId !== game.user.id) return;
  if (!game.settings.get("swnr", "encumbranceWarnings")) return;

  const key = level >= 3 ? "swnr.encumbrance.warnOver" : "swnr.encumbrance.warn";
  ui.notifications.warn(game.i18n.format(key, {
    name: actor.name,
    level: game.i18n.localize(ENCUMBRANCE_LEVEL_LABELS[level]),
    move: encumbrance.move,
    readied: `${encumbrance.ready.value}/${encumbrance.ready.max}`,
    stowed: `${encumbrance.stowed.value}/${encumbrance.stowed.max}`,
  }));
}
