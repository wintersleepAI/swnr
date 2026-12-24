/**
 * The four games the Character Builder knows out of the box, from their free
 * editions. Each is data for registry.mjs#registerGame; a module adds another,
 * or changes one of these, the same way (docs/character-builder.md).
 *
 * The numbers are the books': SWN Revised p. 4-27, WWN p. 6-29, CWN p. 5-27,
 * AWN p. 5-35. What a game offers is not listed here: it is whatever the
 * compendiums named in `sources` hold.
 */
import { registerGame } from './registry.mjs';

const pack = (name) => `swnr.${name}`;
const table = (packName, id) => `Compendium.swnr.${packName}.RollTable.${id}`;

/**
 * The name generators of SWN Revised p. 239-243, the only name tables the
 * packs have: ten languages of Earth, which suit the other games' worlds about
 * as well. A module gives a game its own with `names.sources`.
 */
const NAMES = { sources: [pack("swn-roll-tables")] };

/** All four games roll 3d6 in order, or hand out this array. */
const ATTRIBUTES = {
  methods: ["roll", "array", "manual"],
  roll: "3d6",
  array: [14, 12, 11, 10, 9, 7],
  swap: 14,
};

export function registerBuiltInGames() {
  registerGame("swn", {
    label: "swnr.builder.games.swn.label",
    reference: "swnr.builder.games.swn.reference",
    path: "class",
    sources: [pack("swn-items")],
    fallbackSources: { edge: [pack("cwn-items")] },
    attributes: ATTRIBUTES,
    background: { picks: 2, pickExcludes: ["Any Skill"], rolls: 3, table: table("swn-roll-tables", "swnrCBbgTableSWN") },
    foci: { count: 1 },
    edges: { count: 2 },
    skills: { free: 1, combat: ["Punch", "Shoot", "Stab"], fallbackList: "revised" },
    money: { formula: "2d6 * 100" },
    names: NAMES,
  });

  registerGame("wwn", {
    label: "swnr.builder.games.wwn.label",
    reference: "swnr.builder.games.wwn.reference",
    path: "class",
    sources: [pack("wwn-items")],
    fallbackSources: { edge: [pack("awn-items")] },
    attributes: ATTRIBUTES,
    background: { picks: 2, pickExcludes: ["Any Skill"], rolls: 3, table: table("wwn-roll-tables", "swnrCBbgTableWWN") },
    foci: { count: 1 },
    edges: { count: 2 },
    skills: { free: 1, combat: ["Punch", "Shoot", "Stab"] },
    money: { formula: "3d6 * 10" },
    names: NAMES,
  });

  registerGame("cwn", {
    label: "swnr.builder.games.cwn.label",
    reference: "swnr.builder.games.cwn.reference",
    path: "edge",
    sources: [pack("cwn-items")],
    fallbackSources: { class: [pack("swn-items")] },
    attributes: ATTRIBUTES,
    // The book bars nothing on the Learning table from being picked.
    background: { picks: 2, pickExcludes: [], rolls: 3, table: table("cwn-roll-tables", "swnrCBbgTableCWN") },
    foci: { count: 1 },
    // A character whose modifiers total -1 or less takes a third Edge (p. 16).
    edges: { count: 2, underdog: true },
    skills: { free: 1, combat: ["Punch", "Shoot", "Stab"], fallbackList: "cwn" },
    // $500 to spend and one item worth up to $1,000, in place of a package (p. 25).
    money: { formula: "500", note: "swnr.builder.games.cwn.moneyNote" },
    names: NAMES,
    extras: [
      {
        id: "contacts",
        label: "swnr.builder.games.cwn.contacts.label",
        hint: "swnr.builder.games.cwn.contacts.hint",
        tables: [
          table("cwn-roll-tables", "tC4ES4LHb8tZgjCB"), // Contact Examples
          table("cwn-roll-tables", "YjApHmDxCsdOTSjo"), // CWN Contact Creation (all six one-roll tables)
        ],
      },
    ],
  });

  registerGame("awn", {
    label: "swnr.builder.games.awn.label",
    reference: "swnr.builder.games.awn.reference",
    path: "edge",
    sources: [pack("awn-items")],
    fallbackSources: { class: [pack("swn-items")] },
    attributes: ATTRIBUTES,
    background: { picks: 2, pickExcludes: [], rolls: 3, table: table("awn-roll-tables", "swnrCBbgTableAWN") },
    foci: { count: 1 },
    edges: { count: 2, underdog: true },
    skills: { free: 1, combat: ["Punch", "Shoot", "Stab"] },
    // No starting money: the GM picks one of the three equipment options (p. 34).
    money: { formula: "" },
    names: NAMES,
    extras: [
      {
        id: "stigma",
        requires: ["Mutant"],
        label: "swnr.builder.games.awn.stigma.label",
        hint: "swnr.builder.games.awn.stigma.hint",
        tables: [
          table("awn-roll-tables", "n8psi7gnDhuv0UEn"), // Mutated Body Part
          table("awn-roll-tables", "9MOEqh4DsSpkHZ3z"), // Nature of the Mutation
          table("awn-roll-tables", "fLkGwJcF84uM7hBf"), // Textures
          table("awn-roll-tables", "chRKgpr42UTT9UkG"), // Appearance
          table("awn-roll-tables", "jE1b2v190ds8kMRu"), // Animal Influence
          table("awn-roll-tables", "ieQdNuKO6DL7lQBs"), // Plant Influence
        ],
      },
      {
        id: "mutations",
        requires: ["Mutant"],
        label: "swnr.builder.games.awn.mutations.label",
        hint: "swnr.builder.games.awn.mutations.hint",
        tables: [
          table("awn-roll-tables", "8GMW1C2DchBFJGJW"), // Negative Mutations
          table("awn-roll-tables", "OgzVdmkGUTzuF1mE"), // Positive Mutations (category, then mutation)
          table("awn-roll-tables", "IxFFpBLW9tu8N6Ge"), // Structure
          table("awn-roll-tables", "lMQeWVbeyhJXAnA7"), // Sense
          table("awn-roll-tables", "BjS72CTTCcX8hasl"), // Hybrid
          table("awn-roll-tables", "dI9h7PvDBkBBFZ0b"), // Cognition
          table("awn-roll-tables", "bJikNpnWoxhf0jML"), // Pseudo-Psychic
          table("awn-roll-tables", "QDffGFY463ZVtWyt"), // Exotic
        ],
      },
    ],
  });
}
