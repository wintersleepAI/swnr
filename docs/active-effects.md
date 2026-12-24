# Active effects

Foci, edges, origin foci, mutations, cyberware and some arts in the compendiums
carry active effects, so taking the item changes the character's numbers without
anyone typing them in. This page is for GMs who make their own effects and for
anyone adding effects to the packs. It covers what an effect can change, the
formulas a value can use, how the sheet shows the result, and how the pack
effects are maintained.

## The rule that decides everything

An effect is applied once, after the actor's stored data is loaded and before
the system works out its derived numbers. So an effect has to change an
**input** to a calculation, never its result.

An effect on `system.ac` does nothing: the system assigns `ac` a moment later
from Base AC, armor and Dexterity, and the effect's value is overwritten without
an error. The same goes for `system.save.*`, `system.stats.*.mod`,
`system.systemStrain.max` and the encumbrance limits. Change the input instead:

| To change | Target | What reads it |
|---|---|---|
| Attribute score | `system.stats.<stat>.boost` | `total` = base + boost + temp |
| Attribute modifier | `system.stats.<stat>.bonus` | `mod`, on top of the score's modifier |
| Armor Class, innate | `system.baseAc` (use **upgrade**) | `ac`: the better of this or armor, plus shields and Dexterity |
| Armor Class, stacking | `system.bonus.ac` | added to `ac` and `meleeAc` |
| Saving throws | `system.tweak.modifiers.physicalSave`, `evasionSave`, `mentalSave`, `luckSave` | `save.*`; a positive number is a bonus |
| Trauma Target | `system.traumaTarget` | `modifiedTraumaTarget`, which adds armor |
| Trauma Die | `system.traumaDieMod` | read when the die is rolled |
| Move | `system.speed` | the Move shown, less encumbrance |
| Initiative | `system.initiative.mod`; `system.tweak.advInit` (**override** `true`) | read when initiative is rolled |
| Encumbrance limits | `system.tweak.modifiers.readied`, `stowed` | `encumbrance.ready.max`, `stowed.max` |
| Max System Strain | `system.systemStrain.permanent` | taken off the maximum, so **-2 raises the maximum by 2** |
| Skill points per level | `system.skillPointsPerLevel`, `system.psySkillPointsPerLevel` | read when a level is gained |
| Attack rolls | `system.bonus.hit.melee`, `system.bonus.hit.ranged` | weapon attack roll, by the weapon's Melee box |
| Weapon damage | `system.bonus.damage.melee`, `system.bonus.damage.ranged` | weapon damage roll, by the weapon's Melee box |
| Shock | `system.bonus.shock` | the Shock of any weapon that has Shock |
| Immunity to Shock | `system.bonus.shockImmune` (**override** `true`) | the attack card: a miss does this actor no Shock |
| First Shock each round | `system.bonus.shockNegateFirst` (**override** `true`) | the attack card: in a combat, the first Shock each round is negated, as a readied shield negates the first melee Shock; out of combat the card only reminds |
| Own Shock ignores AC | `system.bonus.shockAsAc10` (**override** `true`) | the attack card: this actor's Shock lands whatever the target's AC |
| Max hit points | `system.bonus.hp` (flat), `system.bonus.hpPerLevel` (× level) | added to the stored max to give `health.max` |

`<stat>` is `str`, `dex`, `con`, `int`, `wis` or `cha`. Characters have every
field above; NPCs have Base AC, Trauma, Move, initiative and the `bonus` fields.
A change aimed at a field the actor does not have is skipped.

Shock does not take the damage bonus. An ability that adds to both, such as
Killing Blow, sets `bonus.damage.melee`, `bonus.damage.ranged` and `bonus.shock`.

### How Shock lands

The three Shock switches are read by the attack card, not by a roll. When an
attack is made with tokens targeted, the card works out a result for each
target (`module/helpers/attack-outcome.mjs`), and these decide whether a miss
does Shock:

| Switch | On whom | Effect on the result |
|---|---|---|
| `shockImmune` | the target | no Shock |
| `shockNegateFirst` | the target | no Shock the first time each combat round (applying that result records the round in the `swnr.shockNegatedRound` flag); a readied shield does the same for melee Shock with no switch. Out of combat there is no round to count, so the card shows the Shock with a reminder |
| `shockAsAc10` | the attacker | Shock lands even when the target's AC is above the weapon's Shock AC |

A Swarm Attack ignores the two defences. Total Defense is a status, not one of
these switches, and stops every Shock, a swarm's included. It also adds 2 to
`system.bonus.ac` while it lasts (`module/helpers/total-defense.mjs`).

Without a target the card decides nothing, and the switches have no effect.

### Never target these

- **`system.ab`.** Level advancement compares it with what the character's
  features give and rewrites it. Use `system.bonus.hit.*`.
- **`system.health.max`.** The stored value is the rolled figure, and the hit
  point roll writes it. Use `system.bonus.hp` or `system.bonus.hpPerLevel`.
- **`system.stats.<stat>.base`.** It is the rolled score. Use `boost`.
- **Any derived result** (`ac`, `save.*`, `stats.*.mod`, `systemStrain.max`).

## Values and formulas

A value can be a number or a formula. Formulas work on Foundry v13 and v14.

| In a formula | Is |
|---|---|
| `@lvl` | character level; for an NPC, its hit dice |
| `@<stat>.base`, `@<stat>.boost` | the stored score and boost, e.g. `@str.base` |
| `@skills.<name>.rank` | the rank of the skill of that name; -1 if the actor lacks it or is untrained. Case is ignored; write a space as `_` |
| `@skills.psychic.highest` | the highest rank among the actor's psychic skills |
| `floor()`, `ceil()`, `min()`, `max()` | as in any roll formula |

Examples from the packs:

```
15 + ceil(@lvl / 2)                    Ironhide: AC 15 plus half level, rounded up
max(0, @skills.shoot.rank)             Deadeye: Shoot skill added to ranged damage
max(0, 18 - @str.base - @str.boost)    a Strength score of 18
```

Attribute *modifiers* (`@str.mod`) are not available: they are worked out after
effects apply.

Modes that are useful here: **add**; **upgrade**, which raises the field to the
value if it is lower (an innate Armor Class); and **override**, for a checkbox.

## When an effect applies

An effect on an item applies to the actor that owns the item, unless it is
switched off or one of these holds it back.

The Effects tab keeps the two apart. The toggle icon shows the effect's own
switch (on or off) and is the only thing a click changes. An effect that is
switched on but held back is listed under **Waiting Effects**, with a line under
its name saying what it waits for ("needs Effort committed", "not readied",
"needs level 2"); it starts by itself once that changes, so leave its switch on.
**Switched Off** lists only effects whose switch is off. One that is also held
back shows the reason there too, and needs both: switching it on and the
condition being met.

| Condition | Set by | Used for |
|---|---|---|
| The item is cyberware and its Disabled box is ticked | always | cyberware switched off |
| The feature's Level is below the effect's `flags.swnr.minLevel` | the flag | a Focus's level 2 benefit: set the Focus to level 2 and the effect starts |
| The gear is not readied and the effect has `flags.swnr.whenReadied` | the flag | gear that only helps while worn |
| The power has nothing committed and the effect has `flags.swnr.whileCommitted` | the flag | a power that lasts while its Effort stays committed: commit it and the effect starts, release it and it stops |

Most pack foci have Level 0 or 1. Effects with no `minLevel` apply at any level.

The flags are set on the effect, for example from a macro:

```js
await effect.update({ "flags.swnr.minLevel": 2 });
```

### Effects on powers

A power's effect reaches only the power's owner. Three flags tie it to the
power's use (all under `flags.swnr`):

| Flag | What it does | Needs |
|---|---|---|
| `whileCommitted` | holds the effect back unless `system.effortCommitments` has an entry for this power | a pool cost with a `commit`, `scene` or `day` cadence, which records a commitment when paid. The commitment ends when it is released by hand or by the refresh of its cadence, and the effect with it |
| `untilSceneEnd` | switches the effect off when the scene ends: the sheet's Scene and Rest buttons, the party window and the GM's refresh all go through `refreshActor`, and its chat summary names what ended | nothing |
| `onUse` | switches the effect on when the power's cost is paid: at once, or by the chat card's button if part of the cost is paid there. A power with no cost switches it on when used | pair it with `untilSceneEnd`; use it only for powers that target the user alone |

A power that commits Effort for the *day* but lasts the scene (Holistic
Optimization Patterning, Battle Cry, most spells) takes `untilSceneEnd`, not
`whileCommitted`: the commitment outlives the effect. Powers that can target an
ally ship switched off, to be switched on when the user is the target. The
powers still to be done, and the reasons, are in [power-effects.md](power-effects.md).

### Options and toggles

- **Options.** "Pick an attribute" items carry one effect for each attribute
  allowed, all switched off and named `Option: …`. Open the item, go to its
  Effects tab, and switch on the one that was picked.
- **Toggles.** Abilities that only count while active (Warform, Piercing Strike)
  carry an effect named `Active: …`, switched off. Switch it on and off as the
  ability is used.
- **Committed.** Powers that last while their Effort is committed (Armor of God,
  Stutterjump) carry an effect named `Committed: …`, switched on and held back
  by `whileCommitted` until the Effort is committed.
- **Scene.** Powers that last the rest of the scene (Shield, Bless) carry an
  effect named `Scene: …` that switches off at the scene's end. It switches on by
  itself when the power targets only the user (`onUse`); otherwise switch it on.

## On the sheet

- The **Bonuses** block on the Features tab has an input for every
  `system.bonus` field. They can be set by hand as well as by effects.
- An input that an effect changes stays editable. It is split into
  **base → modified**: the input holds the **stored** value, drawn with a
  dashed border, and the read-only figure after the arrow is the effective
  value. This covers Base AC, Trauma Target, Trauma Die Mod, Move, Permanent
  Strain, Initiative Mod, the save and encumbrance modifiers, the attribute
  boosts, skill points per level and the Bonuses block. Any other input an
  effect touches is disabled, because it shows the effective value and saving
  that would turn the effect into part of the base.
- Attribute modifier effects use `bonus`, which has no input. The Mod Modifier
  column stays free for hand edits, and the Modifier's tooltip says how much of
  it comes from effects.
- **Hit points.** While a hit point bonus applies, the max in the header is the
  total and is read-only, and the Features tab shows **Max HP (rolled)** for the
  stored figure. `actor.system.health.max` is the total, so token bars, healing
  and rests use it. Code that writes max hit points must start from
  `actor._source.system.health.max`.

## For developers

- `module/documents/active-effect.mjs` is the effect class: suppression,
  `@skills` references, and formulas on v13 (v14 resolves them itself; v13
  casts the value with `Number()`).
- `resolveSkillRefs()` in `module/helpers/utils.mjs` is shared with the pool
  formulas on features, so both read a skill the same way.
- `SWNBaseSheet.STORED_VALUE_FIELDS` in `module/sheets/base-sheet.mjs` lists the
  inputs that hold stored values. A new field that effects target and that has
  an input belongs in it.
- A new bonus needs a stored field, something that reads it (derived data or a
  roll), an input, and a row in the table above.

## Effects in the packs

The effects on compendium items are not edited in the YAML by hand. They are
data in one file, `scripts/pack-effects.data.mjs` (the **table**), and a script
copies them into the item sources under `src/packs/`:

```
table (pack-effects.data.mjs)  →  add-pack-effects  →  src/packs/*.yml  →  pack-compendium  →  packs/
```

The items that carry no effect, and why, are listed in
[effect-coverage.md](effect-coverage.md), generated from
`scripts/effect-coverage.data.mjs` by `npm run effect-coverage`. When an item
gains an effect here, take its verdict out there (the check says so).

### The table

The file exports one object, `PACK_EFFECTS`. It has two levels: the pack folder,
then the item's name, then the list of effects that item carries.

```js
export const PACK_EFFECTS = {
  "swn-items": {
    "Ironhide": [ /* effects */ ],
    "Die Hard": [ /* effects */ ],
  },
  "awn-items": { /* ... */ },
};
```

The name must match exactly one item in that pack. If it matches none or more
than one, the script reports it and exits with an error.

### An entry

Each effect in an item's list is an entry:

```js
{
  name: "Level 2: Shock +2",
  changes: [["system.bonus.shock", ADD, 2]],
  description: "<p>+2 to the Shock of melee weapons and unarmed attacks. Applies once this Focus is level 2.</p>",
  minLevel: 2,
}
```

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | Shown on the item's Effects tab. The effect's id is made from the item's id and this name, so renaming an entry replaces the effect with a new one. Two entries on one item cannot share a name. |
| `changes` | yes | A list of `[key, mode, value]`. The mode is `ADD`, `UPGRADE` or `OVERRIDE`. The value is a number or a formula ([Values and formulas](#values-and-formulas)). |
| `description` | no | Shown when the effect is opened. Say what it does and name any limit of the rules it does not enforce. |
| `disabled` | no | Ships switched off: an option the player picks, or a toggle. |
| `minLevel` | no | Applies once the feature's Level reaches this ([When an effect applies](#when-an-effect-applies)). |
| `whenReadied` | no | Applies only while the gear is readied. |
| `whileCommitted` | no | Applies only while the power has Effort committed ([Effects on powers](#effects-on-powers)). |
| `untilSceneEnd` | no | Switched off at the end of the scene. |
| `onUse` | no | Switched on when the power is used and its cost paid. |

Naming conventions, so players can tell the kinds apart on the Effects tab:
`Option: …` for a choice, `Active: …` for a toggle, `Level 2: …` for a Focus's
second level, `Committed: …` for `whileCommitted` and `Scene: …` for
`untilSceneEnd`.

### Helpers

Most entries are built by small functions at the top of the file, so the same
effect reads the same on every item.

| Helper | Builds | Used by |
|---|---|---|
| `mods({ str: 1, dex: -1 })` | one effect with fixed attribute modifier changes | Anak, Lesser |
| `options(["str", "con"], 1)` | one switched-off `Option: …` effect per attribute | Bullfolk |
| `scoreTo14("dex")` | "a score of 14, or +2 if already 14 or more" | Coordination Augment I |
| `scoreTo18("str")` | "a score of 18" | Muscle Fiber Replacement II |
| `baseAc(value, text)` | an innate Armor Class, by upgrade | Ironhide |
| `move(5)` | Move, in meters | Mustang |
| `strain(2)` | maximum System Strain; it writes the opposite sign to Permanent Strain | Natural Immunity |
| `mentalSave(-2)` | a Mental save modifier | Drudge |

Each helper takes an optional last argument that overrides or adds fields:
`mods({ dex: 1 }, { name: "Level 2: Dex +1", minLevel: 2 })`.

Entries used by several items are defined once and reused: `alert`,
`killingBlow`, `shootDamage`, `stabDamage`, `shockingAssault`, `meleeHit`,
`dieHard`, `prodigy` and `dermal(ac)`.

A typical line combines them:

```js
"Mustang Origin Focus": [move(5), mods({ con: -1 }), ...options(["str", "dex"], 1)],
```

That gives Mustang four effects: Move +5, Constitution -1, and switched-off
options for Strength +1 and Dexterity +1.

### Adding or changing an effect

1. Edit the table: add an item line, or change an entry.
2. `npm run add-pack-effects -- --dry-run` to see which files would change.
3. `npm run add-pack-effects` to write them.
4. Review the diff. It should be only `effects:` blocks.
5. `npm run pack-compendium` with Foundry closed, then check the item in Foundry.
6. If the effect uses a new key, add the key to the tables on this page.
7. Refresh [Items and their effects](#items-and-their-effects) from
   `node scripts/add-pack-effects.mjs --list`.

### When to run the script

Only when the table changes. A normal build or release does not need it,
because its output is already in the YAML sources.

Run it after you:

- add, change or remove an entry;
- take an item out of the table, which removes the effects the script gave it;
- rename a compendium item that the table names, having changed the name in
  the table too;
- replace an item's YAML with a copy that lacks the effects, such as a fresh
  CSV import.

It is not needed after editing an item's description or stats, after making an
effect by hand in Foundry, or after code and stylesheet changes.

### The build check

`npm run check-pack-effects` compares the table with the sources and exits with
an error if they differ, writing nothing. `npm run local-release` and the
release workflow (`.github/workflows/release.yml`) run it before
`pack-compendium`, so a table edited without running the script stops the build
instead of shipping the old effects. The fix is always the same: run
`npm run add-pack-effects` and commit the result.

### What the script does to a file

```
node scripts/add-pack-effects.mjs [--dry-run] [--check] [--pack <name>] [--list]
```

- It edits each file as text and only touches its `effects:` block. The rest of
  the file, its wrapping and its line endings stay as they are.
- Effects it wrote have ids starting `swnrAE`. On each run they are replaced by
  what the table says now, so running it twice changes nothing. Effects with
  any other id, made by hand or in Foundry, are left alone.
- Effects are stored in the v13 form (`changes` with a numeric `mode`: 2 add,
  4 upgrade, 5 override). v14 converts it on load. v13 reads the v14 form as an
  effect with no changes, so do not write that form into the packs.
- `--pack awn-items` limits a run to one pack. `--list` prints the table as
  Markdown.

### Left to the player

| Kind | Examples | Do this instead |
|---|---|---|
| Skill dice | Specialist, Hacker, Healer, Sniper | set the skill's dice pool to 3d6 or 4d6 |
| Natural and implanted weapons | Unarmed Combatant, Body Blades, Savage Claws | make or edit the weapon item |
| Weapon mods | Autotargeting, Customized | the weapon's own attack bonus |
| Conditional bonuses | saves against poison or magic, bonuses against robots or beasts | the roll dialog's modifier |
| Limited-use abilities and drugs | rerolls, Titan, Olympus | not handled yet |
| Powers that help or hinder another character | Bless on an ally, War Curse | not handled yet; see [power-effects.md](power-effects.md) |

Limits the effects do not enforce, each noted in the effect's description:
the cap on a modifier (+2 or +3), the upper and lower limits on System Strain,
and the minimum of 1 hit point per level.

Where the data cannot tell cases apart: thrown weapons count as ranged and
unarmed attacks as melee, so Armsmaster's Stab bonus reaches unarmed attacks and
not thrown weapons. Killing Blow is added to weapon damage and Shock, not to
damage rolled by powers.

### Items and their effects

### swn-items

| Item | Effect | Changes | Notes |
|---|---|---|---|
| Alert | Initiative: roll twice | `tweak.advInit` override `true` |  |
| Armsman | Stab skill to melee damage and Shock | `bonus.damage.melee` add `max(0, @skills.stab.rank)`<br>`bonus.shock` add `max(0, @skills.stab.rank)` |  |
| Gunslinger | Shoot skill to ranged damage | `bonus.damage.ranged` add `max(0, @skills.shoot.rank)` |  |
| Die Hard | 2 hit points per level | `bonus.hpPerLevel` add `2` |  |
| Ironhide | Innate Armor Class 15 + half level, rounded up | `baseAc` upgrade `15 + ceil(@lvl / 2)` |  |
| Shocking Assault | Shock treats AC as 10 | `bonus.shockAsAc10` override `true` |  |
| Shocking Assault | Level 2: Shock +2 | `bonus.shock` add `2` | needs level 2 |
| Close Combatant | Immune to Shock | `bonus.shockImmune` override `true` |  |
| Close Combatant | Level 2: Shock treats AC as 10 | `bonus.shockAsAc10` override `true` | needs level 2 |
| Psychic Training | Level 2: bonus psychic skill point | `psySkillPointsPerLevel` add `1` | needs level 2 |
| Dermal Armor | Dermal armor: Armor Class 16 | `baseAc` upgrade `16` |  |
| Dermal Armor | Active: immune to Shock (primitive weapons) | `bonus.shockImmune` override `true` | off until switched on |
| Adrenal Suppression Pump | Active: initiative +2 | `initiative.mod` add `2` | off until switched on |
| Stutterjump | Committed: Armor Class 20 | `baseAc` upgrade `20` | while Effort is committed |
| Telekinetic Armory | Committed: telekinetic armor | `baseAc` upgrade `15 + max(0, @skills.telekinesis.rank)` | while Effort is committed |
| Metamorph | Committed: innate armor AC 13 | `baseAc` upgrade `13` | off until switched on; while Effort is committed |
| Holistic Optimization Patterning | Scene: +2 hit and damage, 20 hit points | `bonus.hit.melee` add `2`<br>`bonus.hit.ranged` add `2`<br>`bonus.damage.melee` add `2`<br>`bonus.damage.ranged` add `2`<br>`bonus.hp` add `20` | off until switched on; off at scene end |

### cwn-items

| Item | Effect | Changes | Notes |
|---|---|---|---|
| Alert | Initiative: roll twice | `tweak.advInit` override `true` |  |
| Deadeye | Shoot skill to ranged damage | `bonus.damage.ranged` add `max(0, @skills.shoot.rank)` |  |
| Shocking Assault | Shock treats AC as 10 | `bonus.shockAsAc10` override `true` |  |
| Shocking Assault | Level 2: Shock +2 | `bonus.shock` add `2` | needs level 2 |
| Close Combatant | Immune to Shock | `bonus.shockImmune` override `true` |  |
| Close Combatant | Level 2: Shock treats AC as 10 | `bonus.shockAsAc10` override `true` | needs level 2 |
| Killing Blow | Damage + half level | `bonus.damage.melee` add `ceil(@lvl / 2)`<br>`bonus.damage.ranged` add `ceil(@lvl / 2)`<br>`bonus.shock` add `ceil(@lvl / 2)` |  |
| Prodigy | Option: Strength 18, modifier +3 | `stats.str.boost` add `max(0, 18 - @str.base - @str.boost)`<br>`stats.str.bonus` add `1` | off until switched on |
| Prodigy | Option: Dexterity 18, modifier +3 | `stats.dex.boost` add `max(0, 18 - @dex.base - @dex.boost)`<br>`stats.dex.bonus` add `1` | off until switched on |
| Prodigy | Option: Intelligence 18, modifier +3 | `stats.int.boost` add `max(0, 18 - @int.base - @int.boost)`<br>`stats.int.bonus` add `1` | off until switched on |
| Prodigy | Option: Wisdom 18, modifier +3 | `stats.wis.boost` add `max(0, 18 - @wis.base - @wis.boost)`<br>`stats.wis.bonus` add `1` | off until switched on |
| Prodigy | Option: Charisma 18, modifier +3 | `stats.cha.boost` add `max(0, 18 - @cha.base - @cha.boost)`<br>`stats.cha.bonus` add `1` | off until switched on |
| All Natural | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| All Natural | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| All Natural | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| All Natural | Option: Intelligence modifier +1 | `stats.int.bonus` add `1` | off until switched on |
| All Natural | Option: Wisdom modifier +1 | `stats.wis.bonus` add `1` | off until switched on |
| All Natural | Option: Charisma modifier +1 | `stats.cha.bonus` add `1` | off until switched on |
| Coordination Augment I | Dexterity 14, or +2 | `stats.dex.boost` add `min(max(14 - (@dex.base + @dex.boost), 0) + 2 * floor(min((@dex.base + @dex.boost), 14) / 14), max(18 - (@dex.base + @dex.boost), 0))` |  |
| Coordination Augment II | Dexterity 18 | `stats.dex.boost` add `max(0, 18 - @dex.base - @dex.boost)` |  |
| Coordination Augment II | Move +10 m | `speed` add `10` |  |
| Muscle Fiber Replacement I | Strength 14, or +2 | `stats.str.boost` add `min(max(14 - (@str.base + @str.boost), 0) + 2 * floor(min((@str.base + @str.boost), 14) / 14), max(18 - (@str.base + @str.boost), 0))` |  |
| Muscle Fiber Replacement II | Strength 18 | `stats.str.boost` add `max(0, 18 - @str.base - @str.boost)` |  |
| Aesthetic Augmentation Suite | Charisma 14, or +2 | `stats.cha.boost` add `min(max(14 - (@cha.base + @cha.boost), 0) + 2 * floor(min((@cha.base + @cha.boost), 14) / 14), max(18 - (@cha.base + @cha.boost), 0))` |  |
| Dermal Armor I | Dermal armor: Armor Class 16 | `baseAc` upgrade `16` |  |
| Dermal Armor II | Dermal armor: Armor Class 18 | `baseAc` upgrade `18` |  |
| Dermal Armor II | Negates the first Shock each round | `bonus.shockNegateFirst` override `true` |  |
| Dermal Armor III | Dermal armor: Armor Class 20 | `baseAc` upgrade `20` |  |
| Dermal Armor III | Negates the first Shock each round | `bonus.shockNegateFirst` override `true` |  |
| Reaction Booster I | Initiative +2 | `initiative.mod` add `2` |  |
| Reaction Booster II | Initiative +2 | `initiative.mod` add `2` |  |

### awn-items

| Item | Effect | Changes | Notes |
|---|---|---|---|
| Beacon of Hope | Attribute modifiers: Cha +1 | `stats.cha.bonus` add `1` |  |
| Systemic Immunity | Attribute modifiers: Con +1 | `stats.con.bonus` add `1` |  |
| They're Here | Attribute modifiers: Wis +1 | `stats.wis.bonus` add `1` |  |
| Hardened Genetics | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Hardened Genetics | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Hardened Genetics | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| Hardened Genetics | Option: Intelligence modifier +1 | `stats.int.bonus` add `1` | off until switched on |
| Hardened Genetics | Option: Wisdom modifier +1 | `stats.wis.bonus` add `1` | off until switched on |
| Hardened Genetics | Option: Charisma modifier +1 | `stats.cha.bonus` add `1` | off until switched on |
| Mutant | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Mutant | Option: Dexterity modifier -1 | `stats.dex.bonus` add `-1` | off until switched on |
| Mutant | Option: Constitution modifier -1 | `stats.con.bonus` add `-1` | off until switched on |
| Mutant | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Mutant | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Mutant | Option: Charisma modifier -1 | `stats.cha.bonus` add `-1` | off until switched on |
| Prodigy | Option: Strength 18, modifier +3 | `stats.str.boost` add `max(0, 18 - @str.base - @str.boost)`<br>`stats.str.bonus` add `1` | off until switched on |
| Prodigy | Option: Dexterity 18, modifier +3 | `stats.dex.boost` add `max(0, 18 - @dex.base - @dex.boost)`<br>`stats.dex.bonus` add `1` | off until switched on |
| Prodigy | Option: Intelligence 18, modifier +3 | `stats.int.boost` add `max(0, 18 - @int.base - @int.boost)`<br>`stats.int.bonus` add `1` | off until switched on |
| Prodigy | Option: Wisdom 18, modifier +3 | `stats.wis.boost` add `max(0, 18 - @wis.base - @wis.boost)`<br>`stats.wis.bonus` add `1` | off until switched on |
| Prodigy | Option: Charisma 18, modifier +3 | `stats.cha.boost` add `max(0, 18 - @cha.base - @cha.boost)`<br>`stats.cha.bonus` add `1` | off until switched on |
| Killing Blow | Damage + half level | `bonus.damage.melee` add `ceil(@lvl / 2)`<br>`bonus.damage.ranged` add `ceil(@lvl / 2)`<br>`bonus.shock` add `ceil(@lvl / 2)` |  |
| Alert | Initiative: roll twice | `tweak.advInit` override `true` |  |
| Armsmaster | Stab skill to melee damage and Shock | `bonus.damage.melee` add `max(0, @skills.stab.rank)`<br>`bonus.shock` add `max(0, @skills.stab.rank)` |  |
| Armsmaster | Level 2: +1 to hit in melee | `bonus.hit.melee` add `1` | needs level 2 |
| Armsmaster | Level 2: Shock treats AC as 10 | `bonus.shockAsAc10` override `true` | needs level 2 |
| Deadeye | Shoot skill to ranged damage | `bonus.damage.ranged` add `max(0, @skills.shoot.rank)` |  |
| Shocking Assault | Shock treats AC as 10 | `bonus.shockAsAc10` override `true` |  |
| Shocking Assault | Level 2: Shock +2 | `bonus.shock` add `2` | needs level 2 |
| Close Combatant | Immune to Shock | `bonus.shockImmune` override `true` |  |
| Close Combatant | Level 2: Shock treats AC as 10 | `bonus.shockAsAc10` override `true` | needs level 2 |
| Slippery | Level 2: Dex +1 | `stats.dex.bonus` add `1` | needs level 2 |
| Survivalist | Level 2: Con +1 | `stats.con.bonus` add `1` | needs level 2 |
| Unnumbered Friends | Level 2: Cha +1 | `stats.cha.bonus` add `1` | needs level 2 |
| Strong Back | Strength 18 for Encumbrance | `tweak.modifiers.readied` add `max(0, 9 - floor((@str.base + @str.boost) / 2))`<br>`tweak.modifiers.stowed` add `max(0, 18 - @str.base - @str.boost)` |  |
| Strong Back | Level 2: Str +1 | `stats.str.bonus` add `1` | needs level 2 |
| Iron Stomach | Level 2: Maximum System Strain +2 | `systemStrain.permanent` add `-2` | needs level 2 |
| Natural Immunity | Maximum System Strain +2 | `systemStrain.permanent` add `-2` |  |
| Natural Immunity | Level 2: Maximum System Strain +2 more | `systemStrain.permanent` add `-2` | needs level 2 |
| Bronco Origin Focus | Strength 18 | `stats.str.boost` add `max(0, 18 - @str.base - @str.boost)` |  |
| Bronco Origin Focus | Move 20 m | `speed` upgrade `20` |  |
| Bronco Origin Focus | Innate Armor Class 14 | `baseAc` upgrade `14` |  |
| Bullfolk Origin Focus | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Bullfolk Origin Focus | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| Bullfolk Origin Focus | Option: Dexterity modifier -1 | `stats.dex.bonus` add `-1` | off until switched on |
| Bullfolk Origin Focus | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Goatfolk Origin Focus | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Goatfolk Origin Focus | Option: Charisma modifier +1 | `stats.cha.bonus` add `1` | off until switched on |
| Goatfolk Origin Focus | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Goatfolk Origin Focus | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Jackfolk Origin Focus | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Jackfolk Origin Focus | Option: Wisdom modifier +1 | `stats.wis.bonus` add `1` | off until switched on |
| Jackfolk Origin Focus | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Jackfolk Origin Focus | Option: Constitution modifier -1 | `stats.con.bonus` add `-1` | off until switched on |
| Mustang Origin Focus | Move +5 m | `speed` add `5` |  |
| Mustang Origin Focus | Attribute modifiers: Con -1 | `stats.con.bonus` add `-1` |  |
| Mustang Origin Focus | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Mustang Origin Focus | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Ratfolk Origin Focus | Attribute modifiers: Dex +1 | `stats.dex.bonus` add `1` |  |
| Ratfolk Origin Focus | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Ratfolk Origin Focus | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Wolfman Origin Focus | Attribute modifiers: Int -1 | `stats.int.bonus` add `-1` |  |
| Wolfman Origin Focus | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Wolfman Origin Focus | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Turtlekin Origin Focus | Innate Armor Class 16 + half level, rounded down | `baseAc` upgrade `16 + floor(@lvl / 2)` |  |
| Animalistic Mentality | Attribute modifiers: Cha -1 | `stats.cha.bonus` add `-1` |  |
| Anosmia | Attribute modifiers: Wis -1 | `stats.wis.bonus` add `-1` |  |
| Feeble Joints | Attribute modifiers: Str -1 | `stats.str.bonus` add `-1` |  |
| Feral Mind | Attribute modifiers: Int -1 | `stats.int.bonus` add `-1` |  |
| Glowbug | Attribute modifiers: Con -1 | `stats.con.bonus` add `-1` |  |
| Intuitive Leap | Attribute modifiers: Wis +1 | `stats.wis.bonus` add `1` |  |
| Loose Limbs | Attribute modifiers: Dex -1 | `stats.dex.bonus` add `-1` |  |
| Memory Damage | Attribute modifiers: Int -1 | `stats.int.bonus` add `-1` |  |
| Musclebound | Attribute modifiers: Dex -1 | `stats.dex.bonus` add `-1` |  |
| Narrow Focus | Attribute modifiers: Wis -1 | `stats.wis.bonus` add `-1` |  |
| Omniglot | Attribute modifiers: Cha +1 | `stats.cha.bonus` add `1` |  |
| Spindly | Attribute modifiers: Str -1 | `stats.str.bonus` add `-1` |  |
| Vexation Field | Attribute modifiers: Cha -1 | `stats.cha.bonus` add `-1` |  |
| Weak Heart | Attribute modifiers: Con -1 | `stats.con.bonus` add `-1` |  |
| Augmented Muscle | Attribute modifiers: Str +1 | `stats.str.bonus` add `1` |  |
| Augmented Muscle | Strength +4 for Encumbrance | `tweak.modifiers.readied` add `2`<br>`tweak.modifiers.stowed` add `4` |  |
| Improved Joints | Attribute modifiers: Dex +1 | `stats.dex.bonus` add `1` |  |
| Improved Joints | Move +5 m | `speed` add `5` |  |
| Digitigrade Legs | Move +5 m | `speed` add `5` |  |
| Centauroid | Move +10 m | `speed` add `10` |  |
| Augmented Cognition | Option: Intelligence modifier +1 | `stats.int.bonus` add `1` | off until switched on |
| Augmented Cognition | Option: Wisdom modifier +1 | `stats.wis.bonus` add `1` | off until switched on |
| Augmented Cognition | Option: Charisma modifier +1 | `stats.cha.bonus` add `1` | off until switched on |
| Predictive Analysis | Option: Intelligence modifier +1 | `stats.int.bonus` add `1` | off until switched on |
| Predictive Analysis | Option: Wisdom modifier +1 | `stats.wis.bonus` add `1` | off until switched on |
| Deficient Polycephaly | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Deficient Polycephaly | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Attribute Deficiency | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Attribute Deficiency | Option: Dexterity modifier -1 | `stats.dex.bonus` add `-1` | off until switched on |
| Attribute Deficiency | Option: Constitution modifier -1 | `stats.con.bonus` add `-1` | off until switched on |
| Attribute Deficiency | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Attribute Deficiency | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Attribute Deficiency | Option: Charisma modifier -1 | `stats.cha.bonus` add `-1` | off until switched on |
| Thick Hide | Innate Armor Class 15 + half level, rounded down | `baseAc` upgrade `15 + floor(@lvl / 2)` |  |
| Reinforced Tissues | Armor Class +2 | `bonus.ac` add `2` |  |
| Photon Manipulation | Active: shrouded, Armor Class +2 | `bonus.ac` add `2` | off until switched on |
| Fragile System | Maximum System Strain -2 | `systemStrain.permanent` add `2` |  |
| Overtaxed Physique | Maximum System Strain -3 | `systemStrain.permanent` add `3` |  |
| Eidetic Memory | Bonus skill point | `skillPointsPerLevel` add `1` |  |
| Primitive Cognition | One fewer skill point | `skillPointsPerLevel` add `-1` |  |
| Insensate Flesh | -1 hit point per level | `bonus.hpPerLevel` add `-1` |  |
| Tailored Rig | Encumbrance +1 Readied, +2 Stowed | `tweak.modifiers.readied` add `1`<br>`tweak.modifiers.stowed` add `2` | while readied |

### wwn-items

| Item | Effect | Changes | Notes |
|---|---|---|---|
| Alert | Initiative: roll twice | `tweak.advInit` override `true` |  |
| Armsmaster | Stab skill to melee damage and Shock | `bonus.damage.melee` add `max(0, @skills.stab.rank)`<br>`bonus.shock` add `max(0, @skills.stab.rank)` |  |
| Armsmaster | Level 2: +1 to hit in melee | `bonus.hit.melee` add `1` | needs level 2 |
| Armsmaster | Level 2: Shock treats AC as 10 | `bonus.shockAsAc10` override `true` | needs level 2 |
| Deadeye | Shoot skill to ranged damage | `bonus.damage.ranged` add `max(0, @skills.shoot.rank)` |  |
| Shocking Assault | Shock treats AC as 10 | `bonus.shockAsAc10` override `true` |  |
| Shocking Assault | Level 2: Shock +2 | `bonus.shock` add `2` | needs level 2 |
| Close Combatant | Immune to Shock | `bonus.shockImmune` override `true` |  |
| Close Combatant | Level 2: Shock treats AC as 10 | `bonus.shockAsAc10` override `true` | needs level 2 |
| Die Hard | 2 hit points per level | `bonus.hpPerLevel` add `2` |  |
| Class Ability: Killing Blow | Damage + half level | `bonus.damage.melee` add `ceil(@lvl / 2)`<br>`bonus.damage.ranged` add `ceil(@lvl / 2)`<br>`bonus.shock` add `ceil(@lvl / 2)` |  |
| Impervious Defense | Innate Armor Class 15 + half level, rounded up | `baseAc` upgrade `15 + ceil(@lvl / 2)` |  |
| Developed Attribute (Strength) | Attribute modifiers: Str +1 | `stats.str.bonus` add `1` |  |
| Developed Attribute | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Developed Attribute | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Developed Attribute | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| Developed Attribute | Option: Intelligence modifier +1 | `stats.int.bonus` add `1` | off until switched on |
| Developed Attribute | Option: Wisdom modifier +1 | `stats.wis.bonus` add `1` | off until switched on |
| Developed Attribute | Option: Charisma modifier +1 | `stats.cha.bonus` add `1` | off until switched on |
| Xenoblooded | Option: heavy gravity, Str +1, Dex -1 | `stats.str.bonus` add `1`<br>`stats.dex.bonus` add `-1` | off until switched on |
| Xenoblooded | Option: light gravity, Dex +1, Str -1 | `stats.dex.bonus` add `1`<br>`stats.str.bonus` add `-1` | off until switched on |
| Origin Focus: Anak, Great | Attribute modifiers: Str +1, Con +1, Dex -1, Cha -1 | `stats.str.bonus` add `1`<br>`stats.con.bonus` add `1`<br>`stats.dex.bonus` add `-1`<br>`stats.cha.bonus` add `-1` |  |
| Origin Focus: Anak, Lesser | Attribute modifiers: Dex +1, Con -1 | `stats.dex.bonus` add `1`<br>`stats.con.bonus` add `-1` |  |
| Origin Focus: Automaton | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Origin Focus: Automaton | Option: Dexterity modifier -1 | `stats.dex.bonus` add `-1` | off until switched on |
| Origin Focus: Automaton | Option: Constitution modifier -1 | `stats.con.bonus` add `-1` | off until switched on |
| Origin Focus: Automaton | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Origin Focus: Automaton | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Origin Focus: Automaton | Option: Charisma modifier -1 | `stats.cha.bonus` add `-1` | off until switched on |
| Origin Focus: Chattel Blighted | -2 to hit | `bonus.hit.melee` add `-2`<br>`bonus.hit.ranged` add `-2` |  |
| Origin Focus: Chattel Blighted | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| Origin Focus: Chattel Blighted | Option: Charisma modifier +1 | `stats.cha.bonus` add `1` | off until switched on |
| Origin Focus: Drudge | Attribute modifiers: Str +1, Con +1, Int -1, Cha -1 | `stats.str.bonus` add `1`<br>`stats.con.bonus` add `1`<br>`stats.int.bonus` add `-1`<br>`stats.cha.bonus` add `-1` |  |
| Origin Focus: Drudge | Mental saves -2 | `tweak.modifiers.mentalSave` add `-2` |  |
| Origin Focus: Dwarf | Attribute modifiers: Con +1 | `stats.con.bonus` add `1` |  |
| Origin Focus: Dwarf | Option: Dexterity modifier -1 | `stats.dex.bonus` add `-1` | off until switched on |
| Origin Focus: Dwarf | Option: Charisma modifier -1 | `stats.cha.bonus` add `-1` | off until switched on |
| Origin Focus: Dwarf, Gyre | 1 hit point per level | `bonus.hpPerLevel` add `1` |  |
| Origin Focus: Elf, Civilized | Attribute modifiers: Con -1 | `stats.con.bonus` add `-1` |  |
| Origin Focus: Elf, Civilized | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Origin Focus: Elf, Civilized | Option: Intelligence modifier +1 | `stats.int.bonus` add `1` | off until switched on |
| Origin Focus: Elf, Forest | Attribute modifiers: Dex +1, Con -1 | `stats.dex.bonus` add `1`<br>`stats.con.bonus` add `-1` |  |
| Origin Focus: Elf, Gyre | Level 2 option: Intelligence modifier +1 | `stats.int.bonus` add `1` | off until switched on; needs level 2 |
| Origin Focus: Elf, Gyre | Level 2 option: Wisdom modifier +1 | `stats.wis.bonus` add `1` | off until switched on; needs level 2 |
| Origin Focus: Elf, Gyre | Level 2 option: Charisma modifier +1 | `stats.cha.bonus` add `1` | off until switched on; needs level 2 |
| Origin Focus: Elf, Half-Elf | Option: elven parent, Dex +1, Con -1 | `stats.dex.bonus` add `1`<br>`stats.con.bonus` add `-1` | off until switched on |
| Origin Focus: Functionary Blighted | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Origin Focus: Functionary Blighted | Option: Dexterity modifier -1 | `stats.dex.bonus` add `-1` | off until switched on |
| Origin Focus: Functionary Blighted | Option: Constitution modifier -1 | `stats.con.bonus` add `-1` | off until switched on |
| Origin Focus: Functionary Blighted | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Origin Focus: Functionary Blighted | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Origin Focus: Functionary Blighted | Option: Charisma modifier -1 | `stats.cha.bonus` add `-1` | off until switched on |
| Origin Focus: Gnome | Attribute modifiers: Dex +1 | `stats.dex.bonus` add `1` |  |
| Origin Focus: Gnome | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Origin Focus: Gnome | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Origin Focus: Goblin, Savage | Attribute modifiers: Dex +1, Int -1 | `stats.dex.bonus` add `1`<br>`stats.int.bonus` add `-1` |  |
| Origin Focus: Goblin, Tinker | Attribute modifiers: Wis -1 | `stats.wis.bonus` add `-1` |  |
| Origin Focus: Goblin, Tinker | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Origin Focus: Goblin, Tinker | Option: Intelligence modifier +1 | `stats.int.bonus` add `1` | off until switched on |
| Origin Focus: Halfling | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| Origin Focus: Halfling | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Origin Focus: Halfman | Attribute modifiers: Con +1 | `stats.con.bonus` add `1` |  |
| Origin Focus: Halfman | Mental saves -2 | `tweak.modifiers.mentalSave` add `-2` |  |
| Origin Focus: Houri | Attribute modifiers: Cha +1 | `stats.cha.bonus` add `1` |  |
| Origin Focus: Houri | Mental saves -2 | `tweak.modifiers.mentalSave` add `-2` |  |
| Origin Focus: Laborer Blighted | Attribute modifiers: Str +1, Con +1, Int -1, Wis -1, Cha -1 | `stats.str.bonus` add `1`<br>`stats.con.bonus` add `1`<br>`stats.int.bonus` add `-1`<br>`stats.wis.bonus` add `-1`<br>`stats.cha.bonus` add `-1` |  |
| Origin Focus: Lizardman | Innate Armor Class 13 | `baseAc` upgrade `13` |  |
| Origin Focus: Lizardman | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Origin Focus: Lizardman | Option: Charisma modifier +1 | `stats.cha.bonus` add `1` | off until switched on |
| Origin Focus: Lizardman | Option: Dexterity modifier -1 | `stats.dex.bonus` add `-1` | off until switched on |
| Origin Focus: Lizardman | Option: Charisma modifier -1 | `stats.cha.bonus` add `-1` | off until switched on |
| Origin Focus: Orc | Attribute modifiers: Int -1 | `stats.int.bonus` add `-1` |  |
| Origin Focus: Orc | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Origin Focus: Orc | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| Origin Focus: Penal Blighted | All saves +2 | `tweak.modifiers.physicalSave` add `2`<br>`tweak.modifiers.evasionSave` add `2`<br>`tweak.modifiers.mentalSave` add `2`<br>`tweak.modifiers.luckSave` add `2` |  |
| Origin Focus: Penal Blighted | Option: Strength modifier -2 | `stats.str.bonus` add `-2` | off until switched on |
| Origin Focus: Penal Blighted | Option: Dexterity modifier -2 | `stats.dex.bonus` add `-2` | off until switched on |
| Origin Focus: Penal Blighted | Option: Constitution modifier -2 | `stats.con.bonus` add `-2` | off until switched on |
| Origin Focus: Penal Blighted | Option: Intelligence modifier -2 | `stats.int.bonus` add `-2` | off until switched on |
| Origin Focus: Penal Blighted | Option: Wisdom modifier -2 | `stats.wis.bonus` add `-2` | off until switched on |
| Origin Focus: Penal Blighted | Option: Charisma modifier -2 | `stats.cha.bonus` add `-2` | off until switched on |
| Origin Focus: Undead | Option: Strength modifier -1 | `stats.str.bonus` add `-1` | off until switched on |
| Origin Focus: Undead | Option: Dexterity modifier -1 | `stats.dex.bonus` add `-1` | off until switched on |
| Origin Focus: Undead | Option: Constitution modifier -1 | `stats.con.bonus` add `-1` | off until switched on |
| Origin Focus: Undead | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Origin Focus: Undead | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Origin Focus: Undead | Option: Charisma modifier -1 | `stats.cha.bonus` add `-1` | off until switched on |
| Origin Focus: Undead | Option: immune to Shock (level 2) | `bonus.shockImmune` override `true` | off until switched on; needs level 2 |
| Origin Focus: Warlike Blighted | +1 to hit | `bonus.hit.melee` add `1`<br>`bonus.hit.ranged` add `1` |  |
| Origin Focus: Warlike Blighted | Option: Intelligence modifier -1 | `stats.int.bonus` add `-1` | off until switched on |
| Origin Focus: Warlike Blighted | Option: Wisdom modifier -1 | `stats.wis.bonus` add `-1` | off until switched on |
| Origin Focus: Warlike Blighted | Option: Charisma modifier -1 | `stats.cha.bonus` add `-1` | off until switched on |
| Origin Focus: Warlike Blighted | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Origin Focus: Warlike Blighted | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Origin Focus: Warlike Blighted | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| Unarmored Defense | Innate Armor Class 13 + half level, rounded down | `baseAc` upgrade `13 + floor(@lvl / 2)` |  |
| Cold Flesh | Innate Armor Class 12 + half level, rounded down | `baseAc` upgrade `12 + floor(@lvl / 2)` |  |
| Feral Toughness | Innate Armor Class 13 + half level, rounded up | `baseAc` upgrade `13 + ceil(@lvl / 2)` |  |
| Whirling Evasion | Innate Armor Class 13 + half level, rounded up | `baseAc` upgrade `13 + ceil(@lvl / 2)` |  |
| Sanctified Ward | Committed: immune to Shock, +4 Armor Class and saves | `bonus.shockImmune` override `true`<br>`bonus.ac` add `4`<br>`tweak.modifiers.physicalSave` add `4`<br>`tweak.modifiers.evasionSave` add `4`<br>`tweak.modifiers.mentalSave` add `4`<br>`tweak.modifiers.luckSave` add `4` | while Effort is committed |
| Mob Justice | Active: immune to Shock | `bonus.shockImmune` override `true` | off until switched on; off at scene end |
| Piercing Strike | Active: Shock treats AC as 10 | `bonus.shockAsAc10` override `true` | off until switched on; off at scene end |
| Armor of God | Committed: Armor Class 15 + half level | `baseAc` upgrade `15 + floor(@lvl / 2)` | while Effort is committed |
| Pavis of Elements | Committed: Armor Class +4 | `bonus.ac` add `4` | while Effort is committed |
| Code Duello | Scene: Armor Class +4 | `bonus.ac` add `4` | off until switched on; on when used; off at scene end |
| Battle Cry | Scene: +1 hit, damage, Shock and saves | `bonus.hit.melee` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))`<br>`bonus.hit.ranged` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))`<br>`bonus.damage.melee` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))`<br>`bonus.damage.ranged` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))`<br>`bonus.shock` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))`<br>`tweak.modifiers.physicalSave` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))`<br>`tweak.modifiers.evasionSave` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))`<br>`tweak.modifiers.mentalSave` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))`<br>`tweak.modifiers.luckSave` add `1 + min(1, floor(@lvl / 4)) + min(1, floor(@lvl / 9))` | off until switched on; off at scene end |
| God Wills It | Scene: +1 hit, damage and Shock | `bonus.hit.melee` add `1 + min(1, floor(@lvl / 5)) + min(1, floor(@lvl / 10))`<br>`bonus.hit.ranged` add `1 + min(1, floor(@lvl / 5)) + min(1, floor(@lvl / 10))`<br>`bonus.damage.melee` add `1 + min(1, floor(@lvl / 5)) + min(1, floor(@lvl / 10))`<br>`bonus.damage.ranged` add `1 + min(1, floor(@lvl / 5)) + min(1, floor(@lvl / 10))`<br>`bonus.shock` add `1 + min(1, floor(@lvl / 5)) + min(1, floor(@lvl / 10))` | off until switched on; off at scene end |
| Warform | Active: melee hit +2 | `bonus.hit.melee` add `2` | off until switched on |
| Feral Prowess | Option: Strength modifier +1 | `stats.str.bonus` add `1` | off until switched on |
| Feral Prowess | Option: Dexterity modifier +1 | `stats.dex.bonus` add `1` | off until switched on |
| Feral Prowess | Option: Constitution modifier +1 | `stats.con.bonus` add `1` | off until switched on |
| Sculptor’s Beauty | Active: Cha +1 | `stats.cha.bonus` add `1` | off until switched on |
| Magebane | Active: damage + half level against casters | `bonus.damage.melee` add `ceil(@lvl / 2)`<br>`bonus.damage.ranged` add `ceil(@lvl / 2)`<br>`bonus.shock` add `ceil(@lvl / 2)` | off until switched on |
| Shield | Scene: Armor Class 15 | `baseAc` upgrade `15` | off until switched on; on when used; off at scene end |
| Bless | Scene: +1 hit and damage | `bonus.hit.melee` add `1`<br>`bonus.hit.ranged` add `1`<br>`bonus.damage.melee` add `1`<br>`bonus.damage.ranged` add `1` | off until switched on; off at scene end |
| Augment Mortal Vitality | Scene: Physical saves + Magic skill | `tweak.modifiers.physicalSave` add `max(0, @skills.magic.rank)` | off until switched on; off at scene end |
| Intrinsic Armor | Active: Armor Class 14 + half level | `baseAc` upgrade `14 + floor(@lvl / 2)` | off until switched on |

### swnr-examples

| Item | Effect | Changes | Notes |
|---|---|---|---|
| Example: Blade Guard | Innate Armor Class 14 + Stab skill | `baseAc` upgrade `14 + max(0, @skills.stab.rank)` |  |
