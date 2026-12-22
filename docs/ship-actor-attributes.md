# Ship Actor Attributes

A ship's data model is `SWNShip` in `module/data/actors/actor-ship.mjs`, which extends `SWNVehicleBase` in `module/data/actors/base-vehicle.mjs`. It does **not** share anything with `SWNActorBase`, so none of the character/NPC base fields (credits, pools, systemStrain, `bonus`, `traumaDieMod`, and so on) exist on a ship. Below is every `system.*` path it ends up with.

- **(S)** means the value is stored in the schema and can be targeted by an update or an Active Effect.
- **(D)** means it is worked out in `prepareDerivedData()`, so it's read-only and recalculated on every prepare.

## Inherited from SWNVehicleBase

| Path | Notes |
|---|---|
| `system.health.value` / `.max` (S) | default 10/10 |
| `system.health.percentage` (D) | |
| `system.armor.value` / `.max` (S) | default 1/1 |
| `system.armor.percentage` (D) | |
| `system.ac` (S) | default 10 |
| `system.traumaTarget` (S) | default 6 |
| `system.speed` (S) | default 1, minimum −100 |
| `system.cost` (S) | |
| `system.tl` (S) | default 5 |
| `system.crew.min`, `.current`, `.max` (S) | default 1/1/1 |
| `system.crewMembers` (S) | array of actor IDs |
| `system.description` (S) | HTML |
| `system.mods` (S) | HTML |
| `system.power.max` (S) | decimals allowed |
| `system.power.value` (S, **overwritten**) | the ship recalculates it as max − fitting power |
| `system.mass.max` (S) | decimals allowed |
| `system.mass.value` (S, **overwritten**) | the ship recalculates it as max − fitting mass |
| `system.hardpoints.max` (S) | |
| `system.hardpoints.value` (S, **overwritten**) | the ship recalculates it as max − weapon hardpoints |
| `system.carriedGear` (D) | array of Item documents (`item`, `weapon`, `armor`), sorted by type then name |

## Ship: stored fields

**Classification:**

- `system.shipClass`: one of `fighter` (default), `frigate`, `cruiser`, `capital`
- `system.shipHullType`: a key from `CONFIG.SWN.shipHullTypes` (default `freeMerchant`)

**Resources (each has `.value` / `.max`, default 1/1):**

- `system.lifeSupportDays`, `system.fuel`, `system.spikeDrive`
- `system.cargo.max` (S)
- `system.cargo.value` (S, **overwritten**): the ship recalculates it from the cargo manifest

**Cargo manifest:**

- `system.cargoCarried[n].name` (default `"CargoX"`), `.value`, `.max`

**Finances:**

- `system.operatingCost`, `system.maintenanceCost` (default 1 each)
- `system.amountOwed`, `system.paymentAmount`, `system.paymentMonths`, `system.maintenanceMonths`
- `system.creditPool`
- `system.lastMaintenance.year`, `.month`, `.day`
- `system.lastPayment.year`, `.month`, `.day`

**Crew roles (actor IDs):**

- `system.roles.captain`, `system.roles.bridge`, `system.roles.engineering`, `system.roles.gunner`, `system.roles.comms`
- `system.roleOrder` (array of strings)

**Combat:**

- `system.initiative.mod` (nullable; declared on the ship itself, not inherited)
- `system.commandPoints`, `system.npcCommandPoints`
- `system.crewSkillBonus`
- `system.actionsTaken` (array of strings)
- `system.supportingDept` (string)

## Ship: derived fields

The ship adds one new derived path:

- `system.cargo.percentage`: `cargo.value` as a percentage of `cargo.max`, clamped to 0–100. With a `cargo.max` of 0 it reads 100 once anything is loaded, else 0.

It overwrites four stored ones:

- `system.power.value`, `system.mass.value`: max minus the power/mass of every `shipWeapon`, `shipDefense` and `shipFitting`. Items flagged with a mass/power multiplier are scaled by ship class (fighter ×1, frigate ×2, cruiser ×3, capital ×4).
- `system.hardpoints.value`: max minus the hardpoints of every `shipWeapon`
- `system.cargo.value`: the sum of `cargoCarried[n].value`. Unlike a vehicle, gear in `carriedGear` is not counted: the hold is measured in tons, and an item's encumbrance is not a ton.

## Roll data

The ship defines no `getRollData()`. The only `@` shortcut is `@skills.<name>.rank`, which the Actor document adds for every actor type (every skill in the configured skill lists, at −1 unless the ship owns that skill item, plus `@skills.psychic.highest`).

## Caveat

The fields marked **overwritten** (`power.value`, `mass.value`, `hardpoints.value`, `cargo.value`) are recalculated in derived data. A stored value or an Active Effect on them is replaced by the calculation, so it won't stick. Change the `.max` instead, or for cargo, the entries in `cargoCarried`.
