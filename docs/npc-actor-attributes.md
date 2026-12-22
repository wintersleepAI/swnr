# NPC Actor Attributes

An NPC's data model is `SWNNPC` in `module/data/actors/actor-npc.mjs`, which extends `SWNActorBase` in `module/data/actors/base-actor.mjs`, the same base the character uses. Below is every `system.*` path it ends up with.

- **(S)** means the value is stored in the schema and can be targeted by an update or an Active Effect.
- **(D)** means it is worked out in `prepareDerivedData()`, so it's read-only and recalculated on every prepare.

NPCs have no stats, level or saves block. They use `hitDice` and a single `saves` number instead.

Which of these an Active Effect should target (an input, never a derived result) is covered in [`active-effects.md`](active-effects.md).

## Inherited from SWNActorBase

| Path | Notes |
|---|---|
| `system.health.value` (S) | default 1 |
| `system.health.max` (S, **bonus added**) | default 1. The prepared value adds `bonus.hp` (minimum 1); `bonus.hpPerLevel` counts for nothing, as an NPC has no level. See the caveat below |
| `system.health.percentage` (D) | from the prepared max |
| `system.health_max_modified` (S) | |
| `system.species` (S) | |
| `system.biography` (S) | HTMLField; the NPC keeps the base version |
| `system.access.value` / `.max` (S) | CWN; not recalculated for NPCs, so both stick as stored |
| `system.traumaTarget` (S) | default 6 |
| `system.traumaDieMod` (S) | default 0, minimum −20; added to every Trauma Die this actor rolls |
| `system.baseAc` (S) | default 10 |
| `system.meleeAc` (S, **bonus added**) | not worked out from armour; the prepared value adds `bonus.ac`, and the sheet input holds the stored figure |
| `system.ab`, `system.meleeAb` (S) | |
| `system.initiative.mod` (S) | nullable |
| `system.systemStrain.value`, `.permanent` (S) | NPCs get no derived `max` or `percentage` |
| `system.speed` (S) | default 10 |
| `system.bonus.ac` (S) | added to `ac` and `meleeAc` |
| `system.bonus.hit.melee`, `.ranged` (S) | added to a weapon's attack roll, by the weapon's melee flag |
| `system.bonus.damage.melee`, `.ranged` (S) | added to a weapon's damage roll, by the weapon's melee flag |
| `system.bonus.shock` (S) | added to Shock; Shock does not take `bonus.damage` |
| `system.bonus.shockImmune`, `.shockNegateFirst`, `.shockAsAc10` (S) | booleans, default false; read by the attack card |
| `system.bonus.hp` (S) | added to `health.max` |
| `system.bonus.hpPerLevel` (S) | present, but multiplied by a level the NPC doesn't have, so it adds nothing |
| `system.pools` (S object, **rebuilt**) | rebuilt from Feature items; see the Pools section below |
| `system.effortCommitments.<key>` (S object) | array of `{powerId, powerName, amount, duration}` |
| `system.credits.carriedBase` (S) | |
| `system.credits.debt`, `.balance`, `.owed` (S) | deprecated |
| `system.credits.extraCurrencies[n].name`, `.type`, `.value`, `.carried` (S) | |
| `system.credits.extraCurrencies[n].typeName` (D) | |
| `system.cyberdecks` (S) | array of actor IDs |
| `system.locations.readied`, `.stowed`, `.other`, `.extra` (D) | |

The numeric `bonus` fields all default to 0 and may go down to −99.

## NPC: stored fields

**Combat:**

- `system.armorType`: one of `street` (default), `combat`, `powered`, `primitive`
- `system.skillBonus`
- `system.hitDice` (string, default `"1d8"`)
- `system.saves`
- `system.moralScore` (default 6)
- `system.baseSoakTotal.value`, `system.baseSoakTotal.max`

**Attack (`system.attacks.*`):**

- `damage` (dice string, default `"d6"`), `bonusDamage`, `number` (default 1), `name`
- `trauma.die` (dice string, default `"1d6"`), `trauma.rating` (nullable)
- `shock.dmg` (dice string, default `"0"`), `shock.ac` (string)

**Identity:**

- `system.reaction`: one of `unknown` (default), `hostile`, `negative`, `neutral`, `positive`, `friendly`. `rollReaction()` and `setReaction()` also set the token disposition to match
- `system.homeworld`, `system.faction`

**Experience:**

- `system.xp`: XP awarded to an NPC in the party (default 0, minimum 0, fractions allowed). A tally only; NPCs have no levels to spend it on

**Notes:**

- `system.notes.left.label`, `system.notes.left.contents`
- `system.notes.right.label`, `system.notes.right.contents`
- `system.notes.public.label`, `system.notes.public.contents`

**Tweaks (`system.tweak.*`).** A subset of the character's tweaks:

- `showCyberware`, `showPsychic`, `showArts`, `showSpells`, `showAdept`, `showMutation`
- `showPoolsInHeader` (default **true**, unlike the character), `showPoolsInPowers` (default **false**, unlike the character)

## NPC: derived fields

**Armour and trauma:**

- `system.ac`: `baseAc` + `bonus.ac`. NPC armour items do **not** change AC.
- `system.soakTotal.value`, `system.soakTotal.max`: `baseSoakTotal`, plus the soak of every armour item when `useCWNArmor` is on (readied or not). Listed in `derivedTokenBars`, so Token Config offers it as a bar; a change from the token HUD is spread over the stored values (`setSoakTotal()`): lost from the armour's `soak.value` first and then `baseSoakTotal.value`, regained in the reverse order
- `system.modifiedTraumaTarget`: only set when the `useTrauma` setting is on; adds every armour item's trauma penalty when `useCWNArmor` is also on

**Item collections.** These hold arrays of Item documents, not plain data:

- `system.gear`, `system.consumables`

**Pools.** The key is `"Resource:SubResource"`:

- `system.pools.<key>.value`, `.max`, `.cadence`
- `system.pools.<key>.tempCommit`, `.tempScene`, `.tempDay`
- `system.pools.<key>.committed`, `.commitments`

## Roll data (`@` shortcuts, not `system.` paths)

`getRollData()` exposes these for roll formulas:

- `@lvl`, `@level`, `@HD`, `@hitdice`: all the hit dice count, parsed from `hitDice` (`"3"`, `"3d"`, `"3d8"`, or `"12 HP"` ÷ 4; falls back to 1)
- `@saves`
- `@skills.<name>.rank`, added by the Actor document for every actor type. Every skill in the configured skill lists is present, at −1 when the NPC lacks it. Plus `@skills.psychic.highest`

## Caveat

`system.pools` is recalculated in derived data. A stored value or an Active Effect on it is replaced by the calculation, so it won't stick.

`health.max` and `meleeAc` are marked **bonus added**: the prepared value is the stored figure plus `bonus.hp` or `bonus.ac`. Code that writes either must start from the stored figure (`actor._source.system.health.max`, `actor._source.system.meleeAc`), or the bonus compounds.
