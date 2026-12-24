/**
 * Why each compendium feature, piece of cyberware and power without an active
 * effect has none. `effect-coverage.mjs` checks these against the packs and
 * writes docs/effect-coverage.md from them. See docs/active-effects.md.
 *
 * COVERAGE[pack][item name] = [verdict, note]. The note is a few words of our
 * own (never the book's text): what would be needed, or why nothing is.
 * Items that share a name in a pack share an entry. Take an entry out when its
 * item gains an effect (the check says so).
 */

import SWN from "./effect-coverage/swn-items.mjs";
import CWN from "./effect-coverage/cwn-items.mjs";
import AWN from "./effect-coverage/awn-items.mjs";
import WWN from "./effect-coverage/wwn-items.mjs";

export const PACKS = ["swn-items", "cwn-items", "awn-items", "wwn-items"];
export const TYPES = ["feature", "cyberware", "power"];

const POWERS = "power-effects.md";

/**
 * The verdicts, in the order the doc lists them. `short` heads the summary
 * column; `link` points at the section of power-effects.md about that gap.
 */
export const VERDICTS = {
  todo: {
    label: "Could be done now",
    short: "To do",
    means: "An effect could do it with the fields that exist today; the note says which.",
  },
  grant: {
    label: "Adds an item",
    short: "Item",
    means: "It gives the character a weapon, armor or other item, which the sheet should add (and take away with it).",
  },
  summon: {
    label: "Adds an actor",
    short: "Actor",
    means: "It brings a creature, servant or construct, which would be an actor of its own.",
  },
  ally: {
    label: "Blocked: another character",
    short: "Ally",
    means: "It helps or hinders someone other than its user, and an effect only applies to the item's owner.",
    link: { text: "power-effects.md", href: `${POWERS}#1-applying-an-effect-to-another-character` },
  },
  skill: {
    label: "Blocked: skill check bonus",
    short: "Skill",
    means: "A bonus to skill checks, which has no field to add to.",
    link: { text: "power-effects.md", href: `${POWERS}#2-a-skill-check-bonus-field` },
  },
  move: {
    label: "Blocked: Move",
    short: "Move",
    means: "It multiplies or replaces Move, which an effect cannot express.",
    link: { text: "power-effects.md", href: `${POWERS}#3-multiplying-move` },
  },
  reroll: {
    label: "Blocked: rerolls",
    short: "Reroll",
    means: "A reroll, or rolling twice and keeping one.",
    link: { text: "power-effects.md", href: `${POWERS}#4-rerolls-and-rolling-twice` },
  },
  situational: {
    label: "Blocked: situational bonus",
    short: "Situ.",
    means: "A bonus only against some foes or in some circumstances; until rolls know the circumstance, use the roll dialog's modifier.",
    link: { text: "power-effects.md", href: `${POWERS}#5-situational-bonuses` },
  },
  tempHp: {
    label: "Blocked: temporary hit points",
    short: "Temp HP",
    means: "Hit points that are lost first and go away, which the sheet has no place for.",
    link: { text: "power-effects.md", href: `${POWERS}#6-temporary-hit-points` },
  },
  short: {
    label: "Blocked: shorter than a scene",
    short: "Short",
    means: "It lasts rounds or minutes, and effects end only with the scene or by hand.",
    link: { text: "power-effects.md", href: `${POWERS}#7-durations-shorter-than-a-scene` },
  },
  blocked: {
    label: "Blocked: other",
    short: "Other",
    means: "An effect would need something else the system does not have; the note says what.",
    link: { text: "power-effects.md", href: `${POWERS}#8-other` },
  },
  player: {
    label: "Left to the player",
    short: "Player",
    means: "Set once by hand with what the sheet already has: a skill's dice, a weapon's own bonus, a pool's maximum.",
  },
  none: {
    label: "Nothing to automate",
    short: "None",
    means: "It rolls on its own card, works in the fiction, or is the referee's call: there is no number for an effect to change.",
  },
};

export const COVERAGE = {
  "swn-items": SWN,
  "cwn-items": CWN,
  "awn-items": AWN,
  "wwn-items": WWN,
};
