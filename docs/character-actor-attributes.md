# Character Actor Attributes

A character's data model is `SWNCharacter` in `module/data/actors/actor-character.mjs`, which extends `SWNActorBase` in `module/data/actors/base-actor.mjs`. Below is every `system.*` path it ends up with.

- **(S)** means the value is stored in the schema and can be targeted by an update or an Active Effect.
- **(D)** means it is worked out in `prepareDerivedData()`, so it's read-only and recalculated on every prepare.

Which of these an Active Effect should target (an input, never a derived result) is covered in [`active-effects.md`](active-effects.md).

## Inherited from SWNActorBase

| Path | Notes |
|---|---|
| `system.health.value` (S) | default 1 |
| `system.health.max` (S, **bonus added**) | default 1. The stored value is the rolled figure; the prepared value adds `bonus.hp` + `bonus.hpPerLevel` × `level.value` (minimum 1). See the caveat below |
| `system.health.percentage` (D) | from the prepared max |
| `system.health_max_modified` (S) | |
| `system.species` (S) | |
| `system.biography` (S) | base declares an HTMLField; the character replaces it with a plain string |
| `system.access.value` (S) | CWN |
| `system.access.max` (S, **overwritten**) | the character recalculates it as INT mod + Program skill rank, minimum 0 |
| `system.traumaTarget` (S) | default 6 |
| `system.traumaDieMod` (S) | default 0, minimum −20; added to every Trauma Die this actor rolls |
| `system.baseAc` (S) | default 10 |
| `system.meleeAc` (S, **overwritten**) | recalculated only when the `useCWNArmor` setting is on, and then includes `bonus.ac` |
| `system.ab`, `system.meleeAb` (S) | level advancement can rewrite `ab` from the character's features |
| `system.initiative.mod` (S) | nullable |
| `system.systemStrain.value`, `.permanent` (S) | |
| `system.speed` (S) | default 10; the base Move, before encumbrance (see `encumbrance.move`) |
| `system.bonus.ac` (S) | added to `ac`, and to `meleeAc` when `useCWNArmor` is on |
| `system.bonus.hit.melee`, `.ranged` (S) | added to a weapon's attack roll, by the weapon's melee flag |
| `system.bonus.damage.melee`, `.ranged` (S) | added to a weapon's damage roll, by the weapon's melee flag |
| `system.bonus.shock` (S) | added to Shock; Shock does not take `bonus.damage` |
| `system.bonus.shockImmune`, `.shockNegateFirst`, `.shockAsAc10` (S) | booleans, default false; read by the attack card |
| `system.bonus.hp`, `.hpPerLevel` (S) | added to `health.max`: flat, and × `level.value` |
| `system.pools` (S object, **rebuilt**) | rebuilt from Feature items; see the Pools section below |
| `system.effortCommitments.<key>` (S object) | array of `{powerId, powerName, amount, duration}` |
| `system.credits.carriedBase` (S) | |
| `system.credits.debt`, `.balance`, `.owed` (S) | deprecated |
| `system.credits.extraCurrencies[n].name`, `.type`, `.value`, `.carried` (S) | |
| `system.credits.extraCurrencies[n].typeName` (D) | |
| `system.cyberdecks` (S) | array of actor IDs |
| `system.locations.readied`, `.stowed`, `.other`, `.extra` (D) | the character fills `other`/`extra` from `tweak` |

The numeric `bonus` fields all default to 0 and may go down to −99.

## Character: stored fields

**Stats.** `<stat>` is one of `str`, `dex`, `con`, `int`, `wis`, `cha`:

- `system.stats.<stat>.base` (default 9), `.bonus`, `.boost`, `.temp`, `.modModifier` (nullable)
- `.bonus` is added to the modifier and may be negative (minimum −99). It has no input on the sheet; it is what attribute-modifier effects change.

**Level and identity:**

- `system.hitDie` (default `"d6"`; may be a per-level schedule such as `"1d8; 10: 2"`, see `helpers/advancement.mjs`; level advancement can rewrite it from the character's features)
- `system.level.value`, `system.level.exp`, `system.level.expToLevel`
- `system.goals`, `system.class`, `system.homeworld`, `system.background`, `system.employer`
- `system.languages` (array of strings)
- `system.advancementLog` (plain text, one dated line per level, XP, attack bonus, hit die or save change; GMs may edit it)
- `system.unspentSkillPoints`, `system.unspentPsySkillPoints`
- `system.skillPointsPerLevel` (default 3), `system.psySkillPointsPerLevel` (default 0): added to the unspent points above on each level gained

**Other resources:**

- `system.extra.value` / `.max`
- `system.stress`, `system.breakdowns`

**Tweaks (`system.tweak.*`):**

- `advInit`, `extraHeader`, `otherLabel`, `extraLabel`
- `quickSkill1`, `quickSkill2`, `quickSkill3` (deprecated)
- `showResourceList`, `showCyberware`, `showPsychic`, `showArts`, `showSpells`, `showAdept`, `showMutation`
- `showPoolsInHeader`, `showPoolsInPowers`, `showPoolsInCombat`
- `resourceList[n].name`, `.value`, `.max`
- `debtDisplay`, `owedDisplay`, `balanceDisplay`
- `modifiers.readied`, `modifiers.stowed`
- `modifiers.physicalSave`, `modifiers.evasionSave`, `modifiers.mentalSave`, `modifiers.luckSave`
- `modifiers.unskilledPenalty`

## Character: derived fields

**Stats:**

- `system.stats.<stat>.baseTotal`: base + boost
- `system.stats.<stat>.total`: baseTotal + temp
- `system.stats.<stat>.mod`: the score modifier for `total`, plus `bonus`, plus `modModifier`
- `system.stats.<stat>.label`

**System strain:**

- `system.systemStrain.cyberware`
- `system.systemStrain.max`: CON total − cyberware − permanent
- `system.systemStrain.percentage`

**Saves:**

- `system.save.base`: the best base save a feature sets for this level, or 16 − level
- `system.save.bonus.physical`, `.evasion`, `.mental`, `.luck`: the sum of the features' bonuses to each save
- `system.save.physical`, `system.save.evasion`, `system.save.mental`, `system.save.luck`: `base` − the better stat mod (none for luck) − the `tweak.modifiers` save modifier − `save.bonus`, minimum 1

**Armour and trauma:**

- `system.ac`: the better of `baseAc` (after effects, e.g. an innate AC by upgrade) and the best readied, in-use armour's `ac`, plus the `shieldACBonus` of each other readied, in-use shield, the DEX mod and `bonus.ac`
- `system.soakTotal.value`, `system.soakTotal.max`: the soak of every readied, in-use armour. Listed in `derivedTokenBars`, so Token Config offers it as a bar; a change from the token HUD is spread over the armour's `soak.value` (`setSoakTotal()`)
- `system.modifiedTraumaTarget`: `traumaTarget` + the trauma penalty of the one armour giving the AC; only set when the `useTrauma` setting is on

**Encumbrance:**

- `system.encumbrance.ready.value`, `.max`, `.percentage`
- `system.encumbrance.stowed.value`, `.max`, `.percentage`
- `system.encumbrance.level`: 0 within limits, 1 lightly, 2 heavily encumbered, 3 over the limit. Every 2 Readied items (or part of 2) over the limit is a step, as is every 4 Stowed; the worse of the two counts
- `system.encumbrance.move`: `speed` × 1, 0.7 or 0.5 by level, rounded down; `null` at level 3

**Item collections.** These hold arrays of Item documents, not plain data:

- `system.powers`, `system.favorites`
- `system.readiedWeapons`, `system.readiedArmor`, `system.readiedGear`
- `system.gear`, `system.consumables`

**Pools.** The key is `"Resource:SubResource"`:

- `system.pools.<key>.value`, `.max`, `.cadence`
- `system.pools.<key>.tempCommit`, `.tempScene`, `.tempDay`
- `system.pools.<key>.committed`, `.commitments`

## Roll data (`@` shortcuts, not `system.` paths)

`getRollData()` also exposes these for roll formulas:

- `@str` … `@cha`: each a copy of the stat object, so `@str.mod` works
- `@lvl`
- `@HD`: the hit die for the current level (e.g. `d6`); from a schedule, only the entry that applies, with `@con` replaced by the CON mod. 0 before any entry applies
- `@skills.<name>.rank` (e.g. `@skills.know_magic.rank`), added by the Actor document for every actor type. Every skill in the configured skill lists is present, at −1 when the character lacks it. Plus `@skills.psychic.highest`

## Caveat

The fields marked **overwritten** (`access.max`, `meleeAc` when `useCWNArmor` is on, and `pools`) are recalculated in derived data. A stored value or an Active Effect on them is replaced by the calculation, so it won't stick.

`health.max` is different: the prepared value is the stored figure plus the hit point bonus, so `actor.system.health.max` is the total that token bars, healing and rests use. Code that writes max hit points must start from the stored figure, `actor._source.system.health.max`, or the bonus compounds. To raise max HP with an effect, target `bonus.hp` or `bonus.hpPerLevel`, not `health.max`.
