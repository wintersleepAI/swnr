/**
 * Prepare the data structure for Active Effects which are currently embedded in an Actor or Item.
 *
 * An effect that is switched on but held back (by its item: disabled cyberware,
 * a focus below the level the effect needs, gear not readied, a power with
 * nothing committed; see SWNActiveEffect) goes under Waiting, so it is not
 * mistaken for one that is switched off. Inactive holds only effects switched
 * off. Waiting is left out when it is empty, and takes no new effects.
 * @param {ActiveEffect[]} effects    A collection or generator of Active Effect documents to prepare sheet data for
 * @return {object}                   Data for rendering
 */
export function prepareActiveEffectCategories(effects) {
  // Define effect header categories
  const categories = {
    temporary: {
      type: 'temporary',
      label: game.i18n.localize('SWN.Effect.Temporary'),
      effects: [],
    },
    passive: {
      type: 'passive',
      label: game.i18n.localize('SWN.Effect.Passive'),
      effects: [],
    },
    waiting: {
      type: 'waiting',
      label: game.i18n.localize('SWN.Effect.Waiting'),
      noCreate: true,
      effects: [],
    },
    inactive: {
      type: 'inactive',
      label: game.i18n.localize('SWN.Effect.Inactive'),
      effects: [],
    },
  };

  // Iterate over active effects, classifying them into categories
  for (const e of effects) {
    if (e.disabled) {categories.inactive.effects.push(e);}
    else if (e.isSuppressed) {categories.waiting.effects.push(e);}
    else if (e.isTemporary) {categories.temporary.effects.push(e);}
    else {categories.passive.effects.push(e);}
  }

  if (!categories.waiting.effects.length) {delete categories.waiting;}

  // Sort each category
  for (const c of Object.values(categories)) {
    c.effects.sort((a, b) => (a.sort || 0) - (b.sort || 0));
  }
  return categories;
}
