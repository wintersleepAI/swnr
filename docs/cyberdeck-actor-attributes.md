# Cyberdeck Actor Attributes

A cyberdeck's data model is `SWNCyberdeck` in `module/data/actors/actor-cyberdeck.mjs`. It extends `TypeDataModel` directly, so it inherits **no** fields from `SWNActorBase` or `SWNVehicleBase` (no `bonus` block, for one). Below is every `system.*` path it ends up with.

- **(S)** means the value is stored in the schema and can be targeted by an update or an Active Effect.
- **(D)** means it is worked out in `prepareDerivedData()`, so it's read-only and recalculated on every prepare.

## Stored fields

| Path | Notes |
|---|---|
| `system.health.value` (S) | default 1 |
| `system.health.max` (S, **overwritten**) | recalculated; see below |
| `system.memory.max` (S) | default 1 |
| `system.memory.value` (S, **overwritten**) | recalculated; see below |
| `system.cpu.max` (S) | default 1 |
| `system.cpu.value` (S, **overwritten**) | recalculated; see below |
| `system.encumberance` (S) | spelled this way in the schema |
| `system.hackerId` (S) | ID of the character or NPC using the deck |
| `system.hacker` (S) | string; nothing in the data model sets it |
| `system.cost` (S) | |
| `system.neuralBuffer` (S) | boolean |
| `system.wirelessConnectionPenalty` (S) | boolean |
| `system.crownPenalty` (S) | boolean |
| `system.baseShielding` (S) | |
| `system.bonusShielding` (S) | |
| `system.bonusAccess` (S) | |

## Derived fields

**Overwritten stored fields:**

- `system.health.max`: `baseShielding + bonusShielding`, plus the hacker's level × 3 when `neuralBuffer` is on (for an NPC hacker, `hitDice` × 3)
- `system.cpu.value`: `cpu.max` − the number of running programs
- `system.memory.value`: `memory.max` − the number of programs + the number of running programs (so only stored programs use memory)

**Mirrored from the hacker (read-only):**

- `system.hackerHP.value`, `system.hackerHP.max`: the hacker's health, or 0/0 when there is no hacker. `max` is the hacker's prepared max, so it includes the hacker's `bonus.hp` (and, for a character, `bonus.hpPerLevel`)
- `system.access.value`, `system.access.max`: the hacker's access + `bonusAccess`, or 0/0 when there is no hacker. To spend access, update the hacker, not the deck.

## Roll data

The cyberdeck defines no `getRollData()`. The only `@` shortcut is `@skills.<name>.rank`, which the Actor document adds for every actor type (every skill in the configured skill lists, at −1 unless the deck owns that skill item, plus `@skills.psychic.highest`). These are the deck's own skills, not the hacker's.

## Caveats

- The fields marked **overwritten** (`health.max`, `cpu.value`, `memory.value`) are recalculated in derived data. A stored value or an Active Effect on them is replaced by the calculation, so it won't stick.
- For an NPC hacker, the neural buffer bonus multiplies the `hitDice` string by 3. That only works when `hitDice` is a plain number like `"3"`. A value like the default `"1d8"` gives `NaN`, which makes `health.max` `NaN`.
