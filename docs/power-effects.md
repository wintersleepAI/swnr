# Active effects on powers

Which psychic powers, arts and spells in the packs carry active effects, and
which ones should but cannot yet, with what each is waiting for. How effects
work, and the flags used here, is in [active-effects.md](active-effects.md#effects-on-powers).

Survey of 2026-12-23: every power item in `swn-items`, `wwn-items` and
`awn-items` (CWN has none). AWN's powers are all mutations, which are permanent
and are covered in active-effects.md, so they are not listed here.

Every feature, piece of cyberware and power without an effect, with a verdict
for each (including the gaps below), is in [effect-coverage.md](effect-coverage.md).

## Done

| Power | Game | Effect | Starts | Ends |
|---|---|---|---|---|
| Stutterjump | SWN | base AC 20 | Effort committed | Effort released |
| Telekinetic Armory | SWN | base AC 15 + Telekinesis | Effort committed | Effort released |
| Metamorph | SWN | base AC 13 | switched on, while Effort committed | Effort released |
| Holistic Optimization Patterning | SWN | +2 hit and damage, +20 max HP | switched on | scene end |
| Armor of God | WWN art | base AC 15 + half level | Effort committed | Effort released |
| Sanctified Ward | WWN art | immune to Shock, +4 AC and saves | Effort committed | Effort released |
| Pavis of Elements | WWN art | +4 AC | Effort committed | Effort released |
| Code Duello | WWN art | +4 AC | the art's use | scene end |
| Battle Cry | WWN art | +1/+2/+3 hit, damage, Shock, saves | switched on | scene end |
| God Wills It | WWN art | +1/+2/+3 hit, damage, Shock | switched on | scene end |
| Mob Justice | WWN art | immune to Shock | switched on | scene end |
| Piercing Strike | WWN art | own Shock treats AC as 10 | switched on | scene end |
| Warform | WWN art | +2 melee hit | switched on (in form) | switched off |
| Feral Prowess | WWN art | +1 Str, Dex or Con modifier | switched on (in form) | switched off |
| Sculptor's Beauty | WWN art | +1 Cha modifier | switched on (in form) | switched off |
| Intrinsic Armor | WWN art | base AC 14 + half level | switched on (in form) | switched off |
| Magebane | WWN art | +half level damage and Shock | switched on (against a caster) | switched off |
| Shield | WWN spell | base AC 15 | the spell's casting | scene end |
| Bless | WWN spell | +1 hit and damage | switched on | scene end |
| Augment Mortal Vitality | WWN spell | Physical saves + Magic skill | switched on | scene end |

"Switched on" powers can target an ally, so the effect waits for the player to
say the user is the target. The Skinshifter traits last while in the form, which
outlives a scene, so they stay plain toggles.

Pack data fixed along the way: Stutterjump, Telekinetic Armory and Metamorph got
an Effort cost (`commit`), and 19 WWN arts whose cost had the cadence `active`,
which is not a valid choice and committed nothing, now use `commit`.

## Not yet

Grouped by what is missing. A power can wait on more than one thing.

### 1. Applying an effect to another character

An effect on a power reaches only the power's owner. These help or hinder
someone else, and need a way to copy the power's effect onto targeted tokens
(a chat card button, say) and take it off again at the end of the scene. A
value that depends on the user (Final Repose's Heal skill) has to be worked out
when it is applied, not on the target.

| Power | Game | Effect on the target | Lasts |
|---|---|---|---|
| War Curse | WWN art | -2 hit, damage and Shock | scene |
| Cursed Tune | WWN art | -1/-2/-3 hit, damage, saves (levels 1/4/9) | 1 round per level |
| Scourging Curse | WWN art | -1/-2/-3 hit, damage, saves (levels 1/4/9) | 1 round per level |
| Final Repose | WWN art | Physical save penalty equal to the user's Heal skill | scene |
| Bless, reversed (Blight) | WWN spell | -1 hit and damage | 6 turns |
| Cure Disease, reversed (Cause Disease) | WWN spell | -2 to attack rolls | until cured |
| Remove Curse, reversed (Curse) | WWN spell | up to -2 saves, -4 hit, or half an attribute | permanent |
| The Grinding Geas | WWN spell | -2 hit and -1 skill checks per week, half max HP | until lifted |
| Holistic Optimization Patterning | SWN | +2 hit and damage, +20 HP (on an ally) | scene |
| Battle Cry, God Wills It, Bless | WWN | their bonuses on allies | as above |
| Augment Mortal Vitality | WWN spell | Physical saves + the user's Magic skill (on an ally) | scene |
| Metamorph | SWN | base AC 13 (on an ally) | while committed |

### 2. A skill check bonus field

There is no field for a bonus to skill checks, all or by skill.

| Power | Game | Bonus |
|---|---|---|
| Dread Awe | WWN art | +1 intimidation checks |
| Holy Sanctity | WWN art | +1 social checks with locals |
| Healer | WWN art | +1 Heal checks |
| Eyes of the Hawk | WWN art | +2 sensory Notice checks |
| Savage Senses | WWN art | +2 Notice checks by sight, sound or smell (scene) |
| Evoke Emotion | WWN art | +1 social checks, user and allies (scene) |
| Luck Blessing, Ill Fate | WWN art | +1 / -1 on the next check |
| Festering Curse | WWN spell | -2 social checks (target) |
| Holistic Optimization Patterning | SWN | +2 Str and Dex skill checks |
| Know Your Prey | WWN art | Magic skill counts one higher |

### 3. Multiplying Move

Effects can add to Move but not multiply it. Doubling needs either a Move
multiplier field or `@speed` in formulas.

Velocitous Imbuement, Boreal Wings, Haste, Wisdom of Fin and Scale (swim),
Telekinetic Flight (SWN). Change Form's quadruped Move +10' could be done now
as an option, but its unit (feet in WWN, meters in `system.speed`) needs
checking first.

### 4. Rerolls and rolling twice

No field makes a roll roll twice and keep the better or worse result, except
initiative (`tweak.advInit`).

Code Duello (hit rolls), Cursed Luck (SWN, target rolls worse), Enfeebling Wave
(target), Damnation of the Sense (blinded target), Auspicious Undertaking,
Alternate Outcome, Unworthy Rabble, Far Speech, Mirror Mask.

### 5. Situational bonuses

Bonuses that count only against one kind of attack or foe. The roll dialog's
modifier covers them for now; a switched-off `Active: …` effect would work but
is easy to leave on.

| Power | Game | Bonus |
|---|---|---|
| Psychic Refinement | SWN | +2 (+3 at level 2) saves against psionic powers |
| Protection from Evil (four versions) | WWN spell | +1 saves against creatures of another alignment |
| Resist Cold, Resist Fire | WWN spell | +2 saves against cold / fire |
| Like the Stones (air) | WWN spell | +4 AC against ranged attacks |
| Shield | WWN spell | AC 17 against missiles (15 is done) |

### 6. Temporary hit points

Holistic Optimization Patterning's 20 hit points are added to maximum HP. The
rules make them temporary: lost first, and gone at the end of the scene even if
unhurt. A temporary HP field that damage takes from first would fix it.

### 7. Durations shorter than a scene

Effects marked `untilSceneEnd` end with the scene. These last less, and are
switched off by hand: Battle Cry (1 round per level), Shield (2 turns), Bless
(6 turns), Cursed Tune and Scourging Curse (rounds). Foundry's own effect
duration (rounds and turns) could end them in combat, but it starts when an
effect is created, not when one already on an item is switched on.

### 8. Other

| Power | Game | What is missing |
|---|---|---|
| Intuitive Response, Lightning Draw | SWN / WWN | win initiative outright: no field for it |
| Unity of Thought | SWN | shared best initiative roll |
| Psychic Refinement | SWN | +1 max Effort at levels 1 and 3; permanent, but no field for an Effort bonus |
| Pavis of Elements | WWN art | the AC 18 cap is not enforced |
| Cold Flesh | WWN art | at most 2 damage from each Shock (its AC is done) |
| Mob Justice | WWN art | immunity to Swarm Attacks |
| Metamorph, Change Form | SWN / WWN | the System Strain that does not recover while the change lasts |
| Sanctified Ward | WWN art | ends on a hostile action: released by hand |
| Code Duello | WWN art | ends when the duel is disrupted: switched off by hand |

## Adding one

1. Add the entry to `scripts/pack-effects.data.mjs` with the flag that fits
   (`whileCommitted`, `untilSceneEnd`, `onUse`).
2. A `whileCommitted` power needs a pool cost with a commit, scene or day
   cadence; check the item's `consumptions`.
3. Run `npm run add-pack-effects`, then refresh the tables in
   active-effects.md with `node scripts/add-pack-effects.mjs --list`.
4. Move the power from "Not yet" to "Done" here.
