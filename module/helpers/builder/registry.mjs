/**
 * What the Character Builder knows about: the games it can build for, and the
 * steps it walks through. Both are open to modules and world scripts through
 * `swnr.characterBuilder` (see docs/character-builder.md):
 *
 *   swnr.characterBuilder.registerGame("mygame", { label: "My Game", ... });
 *   swnr.characterBuilder.extendGame("swn", { sources: ["my-module.items"] });
 *   swnr.characterBuilder.registerStep({ id: "homeworld", after: "background", ... });
 *
 * Register from an `init`, `setup` or `ready` hook: the lists are read each
 * time a builder window opens, never before.
 *
 * A game is data only: the dice, the counts and where to look. What it offers
 * (backgrounds, classes, Edges, Foci, skills, equipment packages, powers) is
 * read from the compendiums and world items it names as sources
 * (content.mjs), so adding content needs no code at all: put the items in a
 * pack and add the pack as a source.
 */

/** @type {Map<string, object>} */
const games = new Map();
/** @type {Map<string, object>} */
const steps = new Map();

/** What a game has unless it says otherwise. */
const GAME_DEFAULTS = {
  label: "",
  // The book and pages the steps follow, shown under the game's name.
  reference: "",
  // "class" (one class, or two partial classes) or "edge" (a number of Edges).
  // The player may switch on the first step whichever the game starts with.
  path: "class",
  // Compendium ids ("swnr.swn-items") searched for options. "world" is the
  // world's own Items directory.
  sources: [],
  // Sources added when the player takes the path the game's own sources have
  // nothing for: Edges in a class game, classes in an Edge game.
  fallbackSources: { class: [], edge: [] },
  attributes: {
    // Offered in this order; the first is the default.
    methods: ["roll", "array", "manual"],
    // One attribute's dice, rolled six times in order.
    roll: "3d6",
    // Scores to hand out with the "array" method.
    array: [14, 13, 12, 10, 9, 7],
    // After a roll, one attribute may be set to this. 0 for no such rule.
    swap: 14,
  },
  background: {
    // Skills picked from the Learning table in place of the quick skills.
    picks: 2,
    // Entries of the Learning table that may not be picked (they can be rolled).
    pickExcludes: ["Any Skill"],
    // Rolls shared between the Growth and Learning tables.
    rolls: 3,
    // UUID of a RollTable whose results are the backgrounds, for a random one.
    table: "",
  },
  edges: { count: 2 },
  foci: { count: 1 },
  skills: {
    // Free picks of any non-psychic skill.
    free: 1,
    // The skills "Any Combat" stands for.
    combat: ["Punch", "Shoot", "Stab"],
    // A CONFIG.SWN.skills list to use when the sources hold no skill items.
    fallbackList: "",
  },
  money: {
    // Starting money for a character who takes no equipment package.
    formula: "",
  },
  // Where the Name step finds tables to roll a first or a last name on:
  // RollTable compendium ids ("world" for the world's own tables). A table is
  // offered if it has flags.swnr.builder.names "first" or "last".
  names: { sources: [] },
  // Extra things to roll for or pick, each from RollTables. See steps.mjs#extras.
  extras: [],
  // Step ids to leave out for this game.
  skipSteps: [],
};

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);

/** Merge `over` into a copy of `base`: objects deeply, everything else replaced. */
function merge(base, over) {
  const out = isObject(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(over ?? {})) {
    out[key] = isObject(value) && isObject(out[key]) ? merge(out[key], value) : (Array.isArray(value) ? [...value] : value);
  }
  return out;
}

/**
 * Add a game, or replace one.
 * @param {string} id          Lower-case letters, digits and dashes.
 * @param {object} definition  See GAME_DEFAULTS; whatever is left out takes its default.
 * @returns {object} The game as stored.
 */
export function registerGame(id, definition = {}) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(id))) {
    throw new Error(`swnr.characterBuilder.registerGame("${id}"): an id is lower-case letters, digits and dashes`);
  }
  if (!definition.label) {
    throw new Error(`swnr.characterBuilder.registerGame("${id}"): a game needs a label`);
  }
  const game = merge(merge({}, GAME_DEFAULTS), definition);
  game.id = id;
  games.set(id, game);
  return game;
}

/**
 * Change a registered game. Objects are merged; `sources`, `extras` and
 * `skipSteps` are added to, so two modules can each add a pack; any other list
 * is replaced.
 * @param {string} id
 * @param {object} changes
 * @returns {object} The game as stored.
 */
export function extendGame(id, changes = {}) {
  const game = games.get(id);
  if (!game) {throw new Error(`swnr.characterBuilder.extendGame("${id}"): no such game`);}
  const { sources, extras, skipSteps, ...rest } = changes;
  const next = merge(game, rest);
  next.sources = [...new Set([...(game.sources ?? []), ...(sources ?? [])])];
  next.skipSteps = [...new Set([...(game.skipSteps ?? []), ...(skipSteps ?? [])])];
  next.extras = [...(game.extras ?? [])];
  for (const extra of extras ?? []) {
    const at = next.extras.findIndex((e) => e.id === extra.id);
    if (at >= 0) {next.extras[at] = extra;}
    else {next.extras.push(extra);}
  }
  next.id = id;
  games.set(id, next);
  return next;
}

/** @returns {object|undefined} */
export function getGame(id) {
  return games.get(id);
}

/** Every game, in the order registered. */
export function listGames() {
  return [...games.values()];
}

/**
 * The game a new draft starts on: the one the world's sheet theme names, else
 * the first registered.
 * @returns {object}
 */
export function defaultGame() {
  let theme = "";
  try {
    theme = game.settings.get("swnr", "sheetTheme");
  } catch {
    // Settings not registered yet (a unit test, or a very early call).
  }
  return games.get(theme) ?? listGames()[0];
}

/**
 * Add a step, or replace one.
 *
 * @param {object} step
 * @param {string} step.id
 * @param {string} step.label       Localization key or text.
 * @param {string} step.template    Handlebars template for the step's body.
 * @param {string} [step.icon]      Font Awesome classes.
 * @param {number} [step.order]     Where it comes; the built-in steps are 100 apart.
 * @param {string} [step.after]     Or: the id of the step it follows.
 * @param {string} [step.before]    Or: the id of the step it precedes.
 * @param {(builder) => boolean} [step.when]             Whether the step applies to this draft.
 * @param {(builder) => object|Promise<object>} [step.prepare]  Template data.
 * @param {(builder, data: object, form: HTMLFormElement) => void|Promise<void>} [step.submit]
 *   Take the step's inputs into `builder.draft`. `data` is the form's values by input name.
 * @param {Record<string, (builder, event, target) => void|Promise<void>>} [step.actions]
 *   Handlers for `data-action="step" data-step-action="name"` controls.
 * @param {(builder) => string[]} [step.check]           What is unfinished, as text for the player.
 * @param {(builder, plan) => void|Promise<void>} [step.apply]   Add to what is written to the character.
 * @returns {object}
 */
export function registerStep(step) {
  if (!step?.id || !step.template || !step.label) {
    throw new Error("swnr.characterBuilder.registerStep(): a step needs an id, a label and a template");
  }
  steps.set(step.id, { ...step });
  return steps.get(step.id);
}

/** Take a step out, for every game. A game leaves one out with `skipSteps`. */
export function unregisterStep(id) {
  return steps.delete(id);
}

/**
 * The registered steps in the order they are walked: by `order`, with each
 * `after` / `before` step placed beside the one it names.
 * @returns {object[]}
 */
export function listSteps() {
  const all = [...steps.values()];
  const placed = all.filter((s) => !s.after && !s.before).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const waiting = all.filter((s) => s.after || s.before);
  // A step may name another that is itself waiting; go round until none moves.
  for (let pass = 0; waiting.length && pass <= all.length; pass++) {
    for (const step of [...waiting]) {
      const at = placed.findIndex((s) => s.id === (step.after ?? step.before));
      if (at < 0) {continue;}
      placed.splice(step.after ? at + 1 : at, 0, step);
      waiting.splice(waiting.indexOf(step), 1);
    }
  }
  // Named a step that does not exist: last but one, before the review.
  for (const step of waiting) {placed.splice(Math.max(0, placed.length - 1), 0, step);}
  return placed;
}
