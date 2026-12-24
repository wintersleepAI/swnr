/**
 * What the Character Builder (module/apps/character-builder.mjs) reads from the
 * compendiums that was not there already, as data. `add-builder-content.mjs`
 * writes it into the YAML sources under src/packs/. See docs/character-builder.md
 * for what the builder makes of it.
 *
 * Each game's file in builder-content/ exports:
 *
 *   game, book       the game's id and the book's title, for source lines
 *   items, tables    its item pack and its roll table pack
 *   skillFolder      the folder new skills go in (made in Character Options if absent)
 *   skillSource      the `system.source` line new skills carry
 *
 *   backgrounds      in the order of the book's d20 table:
 *                      { name, page, summary, free, quick, growth (6), learning (8) }
 *                    Each becomes a feature "Background: <name>" with
 *                    flags.swnr.background, and a d6 Growth and d8 Learning
 *                    RollTable. One more table, Backgrounds, rolls among them.
 *   skills           { name, summary }: skill items to create.
 *   packages         { name, page, credits, summary, items, choose }: each becomes
 *                    a gear item "Package: <name>" with flags.swnr.package.
 *                    An entry of `items` is
 *                      ["Item in the pack", quantity, "name for the copy", "location"]
 *                      { plain: "Name", quantity }      gear the pack has no item for
 *                      { table: "Roll table's name" }   a roll on a table of items
 *                    `quantity` may be a dice formula. `choose` is
 *                      { pick, roll, table, options: [{ label, items }] }
 *                    where `table` names a RollTable to make of the options.
 *   names            optional: { culture, male, female, surnames }, each list in
 *                    the book's order. Each becomes three RollTables in a Names
 *                    folder, flagged flags.swnr.builder.names "first" or "last",
 *                    which the builder's Name step rolls on.
 *   flags            flags.swnr.builder for existing features and skills, by name
 *                    (exclude, free, partial, skills, foci, edges, powers, note:
 *                    docs/character-builder.md has what each means).
 *   folderFlags      the same for a folder, which everything in it follows.
 *
 * The books' tables are game rules; the summaries, labels and notes are our own
 * words, never the book's.
 */

import SWN from "./builder-content/swn.mjs";
import WWN from "./builder-content/wwn.mjs";
import CWN from "./builder-content/cwn.mjs";
import AWN from "./builder-content/awn.mjs";

export const GAMES = [SWN, WWN, CWN, AWN];
