# Granted items

Some features, cyberware and powers give their owner an item: Body Blades
implant a weapon, Savage Claws are a weapon, Accursed Blade conjures one,
Telekinetic Armory makes a rifle and a blade. The granting item lists what it
gives, and the system adds a copy to the actor and takes it away again.

The code is `module/helpers/granted-items.mjs`. Items that carry no effect or
grant, and why, are in [effect-coverage.md](effect-coverage.md).

## On the sheet

Open a feature, piece of cyberware or power and go to its **Effects** tab. Under
**Granted Items**, drop a weapon, armor, piece of gear or power from a
compendium or the Items directory (not from a character: a copy on an actor is
not a stable source, so drop the original). For each item:

| Field | Means |
|---|---|
| When | **While owned**: the copy is there as long as the granting item is. **On use, for the scene**: added when the power is used and its cost paid, gone at the end of the scene. **On use, while committed**: added when the power is used, gone once its Effort is released, by hand or by a refresh. |
| Levels | The character levels it applies at, both optional. A weapon that improves at levels 3, 6 and 9 is one row per step: 1 to 2, 3 to 5, 6 to 8, 9 and up. |

A copy opens with "Granted by …" on its own Effects tab. It is added readied
and weighing nothing, since it is part of the body or conjured.

## When copies come and go

One function, `syncGrantedItems(actor)`, makes the actor's copies match what
its granting items allow. It runs, for the user who made the change, when:

- a granting item is added to the actor, removed, or its grants edited;
- cyberware is switched off or on (disabled cyberware grants nothing);
- the character's level changes (level ranges);
- the Effort commitments change (**while committed**);
- a power is used and its cost paid (**on use** grants are added then);
- the scene ends, by the sheet's or the party's refresh (**for the scene**
  copies go, and the chat summary names them).

A copy deleted by hand comes back the next time the actor is synced, while its
grant still applies. Take the grant off the granting item instead.

A copy can grant in turn: Awkward Mouth grants the Crushing Jaws mutation, which
grants its bite. Only one step down is followed, so items that grant each other
stop there.

## The data

The granting item carries `flags.swnr.grants`, a list of:

| Key | |
|---|---|
| `uuid` | the item to copy |
| `when` | `always` (default), `scene` or `committed` |
| `minLevel`, `maxLevel` | optional character levels |

A copy carries `flags.swnr.grantedBy = { item, uuid, depth }`: the id of the
granting item on the same actor, the grant's uuid, and how many grants deep it
is.

## In the packs

Like the pack effects, the packs' grants are data:
`scripts/pack-grants.data.mjs` (the table), written into `src/packs/` by
`npm run add-pack-grants`. The release build fails on `npm run check-pack-grants`
if the two disagree. Run `npm run pack-compendium` afterwards.

- `PACK_GRANTS[pack][granting item]` lists what that item gives, by the name of
  an item in the same pack (with its `type` when a name is shared, as with
  Body Blades the cyberware and Body Blades the weapon).
- `PACK_ITEMS[pack]` creates items that the packs did not have, each copied
  from a template item (Savage Claws from Unarmed Attack, Natural Projectiles
  from Rifle) with its changes. They get ids starting `swnrGI` and go in the
  template's folder; one taken out of the table is deleted.
- The script owns `flags.swnr.grants` on the packs' features, cyberware and
  powers: an item taken out of the table loses its grants.

After adding a granting item, take its verdict out of
`scripts/effect-coverage/<pack>.mjs` (`npm run check-effect-coverage` says
which) and run `npm run effect-coverage`.

### What the packs grant

| Pack | Granting item | Gives | When |
|---|---|---|---|
| swn-items | Body Arsenal Array | Medium advanced weapon, Laser Rifle | while owned |
| swn-items | Telekinetic Armory | Telekinetic Rifle, Telekinetic Blade (created) | while committed |
| cwn-items | Body Blades I, Body Blades II, Viper Sting, Eye Mod/Flechette Launcher | the weapon of the same name | while owned |
| awn-items | Crushing Jaws | Crushing Jaws (bite) (created) | while owned |
| awn-items | Savage Claws | Savage Claws (attack) (created): 1d6 + level, Shock half level | while owned |
| awn-items | Awkward Mouth | the Crushing Jaws mutation, and through it the bite | while owned |
| awn-items | Natural Projectiles | Natural Projectiles (L1, L3, L6, L9) (created) | by level |
| wwn-items | Accursed Blade | Accursed Blade (1H) and (2H) | while committed |
| wwn-items | Accursed Bolt, Elemental Blast | the weapon of the same name | while committed |
| wwn-items | Natural Weaponry, Savage Talons | the (L1), (L3), (L6), (L9) weapons | by level |

Not granted, and why:

- **Spiritual Weapon** copies the favored weapon the player chose; duplicate it
  by hand.
- **Unarmed Combatant** and **Unarmed Might** change the unarmed attack the
  character already has (its damage grows with Punch), so they are left to the
  player.
- **Summons** (Animate Dead, Conjure Elemental, Henchkeeper, ...) bring an
  actor, not an item: listed under "Adds an actor" in effect-coverage.md.
