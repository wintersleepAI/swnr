# Character Builder

The Character Builder walks a player through making a character: game, attributes,
background, class or Edges, Foci, skills, powers, rolls, equipment, name, review. It
opens from a character's sheet (the button on the Biography tab, the prompt on an
empty character's Combat tab, or the window's ⋮ menu) and from a macro:

```js
swnr.characterBuilder.open(actor);
```

Nothing is written to the character until **Create Character** on the last step.
Until then the choices live in a draft, kept in a flag on the actor
(`flags.swnr.builderDraft`), so the window can be closed and come back to, and a
roll made in it stays made. Only the GM's Start over clears rolls.

This page is for anyone adding to the builder: more content, another game, or a
step of their own. None of it needs a change to the system.

| To | Do this |
|---|---|
| Add backgrounds, classes, Edges, Foci, skills, packages or powers | Put the items in a compendium and add it as a source ([Content](#content)) |
| Change a game's dice, counts or sources | `swnr.characterBuilder.extendGame()` ([Games](#games)) |
| Add a game | `swnr.characterBuilder.registerGame()` ([Games](#games)) |
| Add tables to roll on during creation | A game's `extras` ([Extras](#extras)) |
| Add tables of names | Flag the tables and name their pack in `names.sources` ([Names](#names)) |
| Add, replace or remove a step | `swnr.characterBuilder.registerStep()` ([Steps](#steps)) |
| Change what is written, or act afterwards | The hooks ([Hooks](#hooks)) |

The code is in `module/helpers/builder/` (`rules.mjs` the rules, `content.mjs`
reading the compendiums, `registry.mjs` and `games.mjs` the games, `steps.mjs` the
steps, `apply.mjs` writing the character) and `module/apps/character-builder.mjs`
(the window).

## Content

The builder has no lists of its own. An option is an Item in one of the draft's
**sources**: Item compendiums, or the world's own Items directory. The first step
lists every source that holds any as a grid, one row a source and one column a
kind of option, with the game's own ticked. A row's box takes everything the
source has; a box in the row takes only that kind from it, so a table can play
SWN with another game's backgrounds, or add a module's Foci and nothing else.
*Roll a background* rolls among the backgrounds ticked there. An item is
recognised by its type:

| Item | Is |
|---|---|
| `feature`, type **Background** | A background. Its tables are in `flags.swnr.background` |
| `feature`, type **Class** | A class or partial class |
| `feature`, type **Edge** | An Edge |
| `feature`, type **Focus** | A Focus |
| `skill` | A skill of the game's list |
| `power` | A psychic technique, spell, art or mutation |
| Gear with `flags.swnr.package` | An equipment package |

A name that starts `Class:`, `Background:` or `Package:` is shown, and written to
the sheet's Class and Background lines, without it.

### What an option gives: `flags.swnr.builder`

Any option may carry this flag. Every field is optional.

| Field | Means |
|---|---|
| `exclude: true` | Never offered: a class resource filed as a Focus, a skill kept for another game |
| `free: false` | From outside the game's free edition. Offered only with *Include options from outside the free rules* ticked on the first step |
| `partial: true` | A partial class, taken two at a time. Read from the name (`Partial Warrior`) when left out |
| `skills` | Bonus skills gained at creation, in the [words of a Learning table](#the-words-of-a-table): `["Notice"]`, `["Any Combat"]`, `["Any Psychic", "Any Psychic"]` |
| `foci` | Extra Focus levels: a number, or a list saying what each is for (`["a combat Focus"]`, `[""]` for any). The words are shown to the player, not enforced |
| `edges` | A number added to the Edges a new character takes. AWN's Forged By Fire, which takes the place of both starting Edges, has `-1` |
| `powers` | What to pick on the Powers step, as text (`["Two first-level spells."]`). Having any brings the step up |
| `note` | Anything the player must settle on the sheet afterwards. Listed on the review step and again once the character is made |

Without `skills`, a bonus skill is read from the description, which the books
word one way: "Gain Notice as a bonus skill", "Gain any combat skill as a bonus
skill", "Gain Fix and Heal as bonus skills". Only the first such sentence counts.
Set `skills` where the description says it another way (`[]` for none).

A **folder** may carry the flag too: `exclude` and `free: false` on a folder apply
to everything in it and in the folders below. A power whose `system.source` names
a class that is `free: false` is treated the same way.

### Backgrounds: `flags.swnr.background`

```js
{
  freeSkill: "Trade",
  quickSkills: ["Talk", "Notice"],
  growth: "Compendium.my-module.tables.RollTable.abc...",   // or a list of six entries
  learning: ["Any Combat", "Connect", "Exert", "Notice", "Perform", "Talk", "Trade", "Work"],
}
```

`growth` and `learning` are each the UUID of a RollTable or a plain list. A table
is read one entry per face of its die (a result covering 2-3 counts twice), and a
roll in the builder is a roll on the table itself, shown in chat. The system's
own backgrounds use tables.

### The words of a table

One vocabulary serves a background's free skill, quick skills and tables, and
the `skills` of a class, Edge or Focus:

| Entry | Gives |
|---|---|
| `+1 Any Stat` | One point on any attribute |
| `+2 Physical` | Two points among Strength, Dexterity and Constitution, on one or two of them |
| `+2 Mental` | Two points among Intelligence, Wisdom and Charisma |
| `Any Skill` | Any skill that is not psychic |
| `Any Combat` | One of the game's combat skills (`skills.combat`) |
| `Any Non-Combat` | Any skill that is neither psychic nor a combat skill |
| `Any Psychic` | One of the psychic skills (a skill whose source line is Psionic) |
| `Stab or Punch` | One of those named |
| `Notice` | That skill |

A skill gained once is level-0 and twice level-1. A gain past that becomes any
other skill of the player's choice, as the books have it. No attribute goes above
18.

### Equipment packages: `flags.swnr.package`

```js
{
  credits: 100,                       // in the world's base currency
  items: [
    { uuid: "Compendium.my-module.items.Item.abc...", quantity: 2 },
    { uuid: "...", name: "Spear" },   // a copy under another name
    { name: "Mule" },                 // plain gear the pack has no item for
    { table: "Compendium....RollTable.def..." },   // a roll on a table of items
  ],
  choose: {                           // optional: more to take
    pick: 1,                          // pick this many of the options...
    roll: 3,                          // ...or roll this many times among them
    table: "Compendium....RollTable.ghi...",   // optional: one result per option
    options: [{ label: "A rifle and two loaded magazines", items: [ /* as above */ ] }],
  },
}
```

`quantity` is a number or a dice formula (`"1d4"`). Weapons and armor arrive
readied (armor worn) and the rest stowed, unless an entry has `location`.

Dropped on a character's sheet, a package unpacks what it always holds and its
money; what it leaves to choose needs the builder.

## Games

A game is data: dice, counts and where to look.

```js
Hooks.once("init", () => {
  // Offer a module's pack with one of the system's games.
  swnr.characterBuilder.extendGame("swn", { sources: ["my-module.my-items"] });

  // Or a game of its own.
  swnr.characterBuilder.registerGame("mygame", {
    label: "My Game",
    reference: "Core book, p. 10-40",
    path: "class",                       // or "edge"
    sources: ["my-module.my-items"],     // "world" is the world's Items directory
    fallbackSources: { edge: ["swnr.cwn-items"] },
    attributes: { methods: ["roll", "array", "manual"], roll: "3d6", array: [14, 12, 11, 10, 9, 7], swap: 14 },
    background: { picks: 2, pickExcludes: ["Any Skill"], rolls: 3, table: "Compendium....RollTable..." },
    edges: { count: 2, underdog: true },
    foci: { count: 1 },
    skills: { free: 1, combat: ["Punch", "Shoot", "Stab"], fallbackList: "revised" },
    money: { formula: "2d6 * 100" },
    names: { sources: ["my-module.my-tables"] },
    extras: [],
    skipSteps: [],
  });
});
```

Whatever is left out takes the default in `registry.mjs` (`GAME_DEFAULTS`, where
each field is described). `extendGame` merges objects and adds to `sources`,
`extras` and `skipSteps`, so two modules can each add a pack.

- `path` is the way the game starts on. The player can switch on the first step
  whatever the game: classes in an Edge game, or Edges in a class game. If the
  chosen sources have none of the other kind, `fallbackSources` are ticked for
  that kind alone: SWN with Edges takes CWN's Edges, not its backgrounds or Foci.
- `attributes.swap` is the score one rolled attribute may be set to; 0 for none.
- `background.table` is a RollTable whose results link to background items, for
  *Roll a background*. It is rolled when the backgrounds on offer are exactly the
  ones it lists; otherwise, and without one, the roll is an even choice among
  those on offer.
- `edges.count` and `foci.count` are what a new character starts with. Neither
  can be gone over: once they are taken, the rest cannot be picked until one is
  given up.
- `edges.underdog` gives one more Edge to a character whose attribute modifiers
  total -1 or less.
- `skills.fallbackList` names a `CONFIG.SWN.skills` list to use when the sources
  hold no skill items.
- `money.formula` with no dice (`"500"`) is a fixed sum. Leave it blank for a
  game with no starting money.

The system registers `swn`, `wwn`, `cwn` and `awn` (`games.mjs`). A new draft
starts on the game the world's sheet theme names.

### Names

The Name step has a field for the first name and one for the last. Each can be
typed, or rolled on a table chosen for it, so the two halves need not come from
the same language; either is rolled again without touching the other. Name rolls
are not shown in chat. Left blank, the character keeps the name it has.

A table is offered when it is in one of the game's `names.sources` (RollTable
compendium ids, or `"world"` for the world's own tables) and carries
`flags.swnr.builder.names`: `"first"` or `"last"`. The table's own name is what
the player picks it by.

```js
swnr.characterBuilder.extendGame("wwn", { names: { sources: ["my-module.gyre-names"] } });
```

`names.sources` is a list that replaces the game's, so include the system's
(`"swnr.swn-roll-tables"`) to keep it. All four games start with the name
generators of SWN Revised p. 239-243: male names, female names and surnames in
ten languages.

### Edges and Foci after creation

When later Edges and Focus levels come is not the builder's business, but it
tells the player. Two world settings hold the levels as plain text: **Edges
Gained at Levels** (`edgeLevels`, "5"; "3, 5" for AWN's optional Gifted
Survivors rule) and **Focus Levels Gained at Levels** (`focusLevels`,
"2, 5, 7, 10"). The Edges and Foci steps show them, and going up to one of those
levels reminds the player and notes it in the Advancement Log
(`helpers/advancement.mjs#pickGains`). Nothing is added for them, and Edges are
only mentioned for a character that has one. A character whose own schedule
differs (Forged By Fire) says so in the Edge's note.

### Extras

Things a game has the player roll for: contacts, a mutant's stigma and
mutations, a homeworld.

```js
swnr.characterBuilder.extendGame("swn", {
  extras: [{
    id: "homeworld",
    label: "Homeworld",
    hint: "Roll for where the character grew up.",
    tables: ["Compendium.my-module.tables.RollTable.abc..."],
    requires: ["Spacer"],          // optional: only with a class, Edge or Focus of one of these names
    // when: (builder) => true,    // or decide in code
  }],
});
```

Each table is a button on the Rolls step. A result that links to an Item is
added to the character; the rest is written to the biography under the extra's
label. A table that links to other tables is followed to its end.

## Steps

A step is an object. The system's own are registered the same way
(`steps.mjs`), in this order, 100 apart: `setup` 100, `attributes`, `background`,
`class` and `edges` (both 400, one shown), `foci`, `skills`, `powers`, `extras`,
`equipment`, `name` 950, `review` 1000.

```js
swnr.characterBuilder.registerStep({
  id: "homeworld",
  label: "Homeworld",
  icon: "fa-solid fa-earth-americas",
  template: "modules/my-module/templates/homeworld.hbs",
  after: "background",                       // or before: "...", or order: 350
  when: (builder) => builder.draft.game === "swn",
  prepare: (builder) => ({ worlds: ["Hesiod", "Gateway"], chosen: builder.draft.homeworld ?? "" }),
  submit: (builder, data) => { builder.draft.homeworld = data.homeworld ?? ""; },
  check: (builder) => (builder.draft.homeworld ? [] : ["No homeworld is chosen."]),
  apply: (builder, plan) => { plan.actor["system.homeworld"] = builder.draft.homeworld ?? ""; },
});
```

| Member | Does |
|---|---|
| `when(builder)` | Whether the step applies to this draft. Left out, it always does |
| `prepare(builder)` | Data for the template. May be async |
| `submit(builder, data, form)` | Take the inputs into `builder.draft`. `data` is the form's values by input name. Called on every change, and before leaving the step |
| `actions` | `{ name(builder, event, target) }` for a control with `data-action="step" data-step-action="name"` |
| `check(builder)` | What is unfinished, as text. Shown at the side and on the review step. It never blocks: the player can finish with steps open |
| `apply(builder, plan)` | Add to what is written (below) |

The template's root should be `<section class="builder-step">`. It also gets
`problems` (the step's own `check`) and `stepId`. Register a step under an id
already in use to replace that step, call `swnr.characterBuilder.unregisterStep(id)`
to remove one for every game, or list it in a game's `skipSteps` to leave it out
of that game.

`builder` is the window:

| Member | Is |
|---|---|
| `actor` | The character |
| `game` | The game definition |
| `draft` | The choices so far. Plain data, saved as it is; keep your own under a key of your module's name. `sources` are the ticked sources and `kinds` the kinds taken from one that does not give all (`{ "swnr.cwn-items": ["edge"] }`) |
| `content` | What the sources offer: `options.background`, `.class`, `.edge`, `.focus`, `.skill`, `.package`, `.power`; `byUuid`; `skills` |
| `resolved` | The character worked out from the draft: `base` and `stats` (scores), `skills` (`ranks`, `slots`), `foci`, `edges` |
| `saveDraft()` | Store the draft now. Call it after a roll |
| `reloadContent()` | Read the sources again after changing them |

### The plan

`apply` adds to one plan, which `apply.mjs` writes in a single pass:

| Field | Holds |
|---|---|
| `plan.actor` | Update data for the actor, by path (`"system.homeworld"`) |
| `plan.items` | Items to add: `{ uuid, changes }` copies one and changes it by path; `{ data }` creates one |
| `plan.updates` | Updates to items the actor already has |
| `plan.gear` | Equipment package entries, as in `flags.swnr.package.items` |
| `plan.credits` | Money to add, in the base currency |
| `plan.biography` | HTML added to the end of the biography |
| `plan.notes` | Text shown to the player once the character is made |

## Hooks

| Hook | When |
|---|---|
| `swnr.preBuildCharacter(actor, plan, draft)` | Before anything is written. Change `plan` to change what is written; return `false` to stop it |
| `swnr.buildCharacter(actor, draft, created)` | Afterwards, with the items created |

## The system's own content

The backgrounds, their Growth and Learning tables, the equipment packages, the
CWN and WWN skill lists, the SWN name tables and every `flags.swnr.builder` in
the system's packs are
data in `scripts/builder-content/<game>.mjs` (format in
`scripts/builder-content.data.mjs`). Edit that, never the YAML, then:

```sh
npm run add-builder-content     # write it into src/packs
npm run organize-packs          # must report 0 changes
npm run pack-compendium
```

The release build fails on `npm run check-builder-content` if the data and the
packs disagree. The script checks as it goes that every table entry is one the
builder can read and names a skill the game has, that every package item is in
the pack, and that every item or folder the flags name exists.

The content follows each game's free edition: SWN Revised p. 4-27, WWN p. 6-29,
CWN p. 5-27, AWN p. 5-35. The tables are the books'; summaries, labels and notes
are our own words. Items already in the packs from the deluxe editions and
supplements are marked `free: false`, so they stay out of the builder until a
table ticks the box for them.

### What is left to the player

The builder says so, on the review step and after creating the character, where
a choice has to be made on the sheet:

- An Edge or Focus that sets one attribute of the player's choice (Prodigy,
  Hardened Genetics, the Mutant's penalty): switch on that one of its effects.
- Gear the books give by budget and not by list: a CWN character's $500 and free
  item, Wired's cyberware, Hacker's deck and programs, a driver's vehicles.
- Combat and non-combat Foci: the books leave the call to the GM, so the Foci
  step says which kind each extra level is for and offers them all.
- Languages, homeworld, species and goals stay on the Biography tab.
- Focused can be taken once in the builder, for one more Focus level. The books
  let it be taken again; a second one is added on the sheet.
