# Known Issues and Technical Debt

This document tracks known issues in the codebase that should be considered when making changes. When working on related functionality, consider addressing these issues if they're closely related to your current work.

## Code Structure Issues

### 1. Duplicate Ready Hooks (Priority: Medium)
**Location**: `module/swnr.mjs:141` and `module/swnr.mjs:237`
- **Problem**: Two separate `Hooks.once("ready")` calls - initiative hook should be consolidated into main ready hook
- **Impact**: Code organization, potential race conditions
- **Consider fixing when**: Working on initialization code or hook management

### 2. Missing Error Handling (Priority: Medium)
**Location**: `module/swnr.mjs:209-270` (macro creation functions)
- **Problem**: Async functions lack try/catch blocks for error handling
- **Impact**: Could cause unhandled promise rejections, poor UX on failures
- **Consider fixing when**: Working on macro functionality or error handling improvements

### 3. ESLint Configuration Issue (Priority: Low)
**Location**: `eslint.config.mjs:16`
- **Problem**: `"no-undef": "off"` disables undefined variable checking
- **Impact**: Could hide potential bugs from undefined variables
- **Consider fixing when**: Updating linting rules or doing code quality improvements

## Runtime and Migration Issues

### 4. ~~Migration System Validation~~ ✅ **RESOLVED v2.1.0**
**Location**: `module/migration.mjs` 
- **Resolution**: Added comprehensive error handling, backup logging, and validation reporting
- **Impact**: Migration system now has proper error recovery and progress tracking

### 5. Initiative Override Conflicts (Priority: Low)
**Location**: `module/swnr.mjs:238-244`
- **Problem**: Directly modifies `Combatant.prototype.getInitiativeRoll` without checking for conflicts
- **Impact**: Could conflict with other modules that modify initiative
- **Consider fixing when**: Working on initiative system or module compatibility

## GitHub Issues (checked 2026-12-19)

Every open issue was checked against the code on the `dev-2.3.5` branch.

### Fixed on `dev-2.3.5` (its PR closes them)
#29, #78, #134, #177, #179, #180, #195, #196, #201, #203, #209, #237.

### Fixed in earlier releases but still open
These can be closed now.
- **#121** Description toggling: added in #174. Clicking an item name on the character sheet's gear tab, or on a vehicle sheet, expands the description.
- **#52** Better reload: added in #173. Reload uses up the selected ammo item, shift-click forces a full reload, and the chat message notes a long reload.

### Partly done
- **#66** Missing AWN features: stress and item quality, the two features it names, both exist. The `dev-2.3.5` commit closes it; open new issues for any other AWN features.
- **#177** (fixed on `dev-2.3.5`) leaves open questions; see item 13 below.

### Still open, with what was found in the code
- **#76** Attribute roll setting: `attrRoll` has four of its five choices commented out, and nothing outside `register-settings.mjs` reads it.
- **#145** NPC armor AC: an NPC's AC is `baseAc` only. Its armor items feed soak and trauma, not AC.
- **#157** Faction logs: `templates/actor/faction/logs.hbs` renders `<p>{{log}}</p>`, so migrated HTML logs show as escaped text.
- **#190** `@skills.x.rank` in rolls: neither the character's nor the NPC's `getRollData()` adds skills.
- **#20** Compendium skills: `initCompendSkills` still returns straight after its TODO error (item 6 below).
- **#25** Compendium search: the `.item-search` buttons in the item lists have no handler (item 7 below).
- **#26** Extra header field: the `tweak.extraHeader` input is commented out in `features.hbs`.
- **#51** YAML ids: `pack-compendium` still needs an `_id` in every file. `scripts/conversion/convert-yaml.mjs` already derives ids from a hash of the file path; the pack step could reuse that.
- **#6** Symlink script: there is none; the `foundry/` links are made by hand.
- **#226** Effect-modified fields are locked: the system's base sheet greys out, and discards edits to, any field an Active Effect changes. See item 23 below for the code and the approaches.
- **Feature requests nothing has started:** #236, #194, #185, #172, #158, #143, #125, #85, #39, #37, #16, #15, #13.

## Open Questions from 2.3.5

Decisions made while fixing issues on `dev-2.3.5` that a maintainer may want to revisit. Each item gives what the code does now and the options.

### 10. A drive at drive-0 is ambiguous (#29)
**Location**: `module/data/actors/actor-ship.mjs` `_breakItem`, `module/sheets/vehicle-sheet.mjs` `_onRepair`
- **Now**: System Failure takes one point off `spikeDrive.value` per hit and reports "Engine Destroyed" at 0. Under the rules, a drive is only destroyed when taken below drive-0 (SWN p. 116), so a drive-1 hit once is only damaged. Ships have no destroyed state for the drive, so Repair All restores any drive below its maximum, including 0, and its chat card says so.
- **Options**:
  - (a) Leave it. The GM sets a truly destroyed drive back by hand, as the card tells them to.
  - (b) Add a `spikeDrive.destroyed` boolean. System Failure would set it when a drive at 0 is hit, Repair All would skip it, and the sheet would show it. This needs a schema field defaulting to `false`; no migration of values.
  - (c) Let `value` reach -1 to mean destroyed. No schema change, but everything that reads `spikeDrive.value` would have to handle negatives.
- **Leaning**: (b).

### 11. Pricing the spike drive repair (#29)
**Location**: `SWNShip#estimateDriveRepair` in `module/data/actors/actor-ship.mjs`
- **Now**: the estimate is 25% of the drive's value. Drive-1 is valued at 10% of the base hull price, because a System Drive takes 10% off the hull for removing it (SWN p. 100). A higher rating adds the book price of its Drive-N upgrade, times the hull-class multiplier (p. 97). Full repair at 25% is from p. 113. The whole drive is charged however many ranks it lost.
- **Questions**:
  - Should a drive that lost one rank of three cost less than one knocked to 0?
  - The estimate uses book upgrade prices, not the price of a Drive-N upgrade fitting on the ship. If that fitting is also disabled and repaired in the same click, its cost is counted twice.
  - Drive-7 (from foci) has no book upgrade, so only drive-1 is priced.
  - Ships with a System Drive fitting are priced as if they had a spike drive.
- **Options**:
  - (a) Charge in proportion to ranks lost (`price × lost / max`).
  - (b) Use the ship's own Drive-N fitting price when one is present, and leave the upgrade out of the drive line if that fitting is in the same repair.
  - (c) Settle item 12 first, which removes the double count.

### 12. Drive upgrade fittings and System Failure (#29)
**Location**: `SWNShip#rollSystemFailure`
- **Now**: Drive-N upgrades are `shipFitting` items, so System Failure can pick one as a fitting and disable it without touching `spikeDrive`. Under the rules, an engine hit costs a drive rank instead. badgkat raised this on #29.
- **Options**:
  - (a) Leave drive upgrade fittings out of the fitting pool, so the drive is only hit as the drive.
  - (b) Treat a hit on one as a drive-rank loss.

  Either way, the code needs a way to recognise a drive upgrade. A new `isDriveUpgrade` flag on ship fittings, set in the SWN compendium, is sturdier than matching names (`/^Drive-\d upgrade$/`).

### 13. Encumbrance rules and what reduced Move affects (#177)
**Location**: `SWNCharacter#prepareDerivedData` (the `encumbrance.level` / `encumbrance.move` block), `module/helpers/encumbrance.mjs`
- **Now**:
  - The level is the worse of the two limits: each 2 Readied or 4 Stowed items over is one step, and anything past heavily encumbered counts as over the limit.
  - Move is derived (`encumbrance.move`). It's shown on the sheet only and is never written to `system.speed`.
  - The warning goes only to the user whose change raised the level.
  - NPCs are not tracked.
  - The world setting Encumbrance Warnings (on by default) hides both the sheet line and the warning.
- **Questions**:
  - Should overages on both limits combine? For example, 2 over Readied plus 4 over Stowed is Lightly Encumbered today. The book's wording ("up to two additional items can be carried Ready or four additional ones Stowed") doesn't settle it.
  - Nothing reads `system.speed`, so the reduced Move has no effect anywhere. Options: feed it to the v13+ token movement ruler, or apply an "Encumbered" status effect to the token.
  - A level change that doesn't come through an actor or item update goes unwarned: for example, changing a currency's encumbrance setting. The next change then compares against the old level and may warn late.
- **Options**: decide the combining rule first. Any of these can then be added behind the existing setting.

### 14. Heroic damage and NPCs already in the world (#203)
**Location**: `SWNActor#_preCreate`, `module/helpers/heroic.mjs`
- **Now**: with Use Heroic Damage on, an NPC gets 1 HP per hit die when dragged from a compendium, or when its hit dice are rolled. NPCs already in the world keep their rolled HP when the setting is turned on, and nothing is restored when it's turned off.
- **Options**:
  - (a) Document it.
  - (b) Offer a GM-only "recalculate NPC HP" action when the setting changes.

### 15. ~~SWN Importer note held back on v14~~ ✅ **RESOLVED 2.3.5**
**Location**: `module/helpers/sector-importer.mjs`
- **Resolution**: importer 1.0.0 (released 2026-12-20) runs on v13 and v14, so the note now shows on both. It gives the `releases/latest/download/module.json` manifest URL. A GM who has a copy older than 1.0.0 installed is told to update it before enabling it, because 0.9.1 calls the bare `mergeObject` global that v14 removed.
- **Note for the importer repo**: the `module.json` packed inside the 1.0.0 zip gives `download` as `.../v1.0.0/module.zip`, which doesn't exist. The published manifest's `download` (`swn-importer-1.0.0.zip`) is correct, and it is what Foundry installs from.

### 16. Invalid values in the WWN items compendium (Priority: Low)
**Location**: `src/packs/wwn-items/`
- **Problem**: 303 items have `save: None` and 19 have `cadence: active`. Neither is a valid choice: saves are `physical`, `mental`, `evasion`, `luck` or `null`, and cadences are `scene`, `day` or `commit`. Foundry drops them on load, so the effect is invisible but the source is wrong.
- **Approach**: rewrite `save: None` as `save: null`. Map `cadence: active` (WWN's "committed while the art is active") to `commit`, after checking a few of the 19 against the WWN rules.

### 17. Compendium generators and the link checker aren't in the repo (Priority: Low)
**Location**: `scratch/` (gitignored): `scratch/sxn-tags/`, `scratch/wwn-tags/`, `scratch/awn-gen/`, `scratch/links/`
- **Now**: the SWN, CWN, WWN and AWN tag entries, and the 388 dead-link repairs, were made with local scripts that aren't committed. Each folder has a README. The PDFs they read can't be committed.
- **Options**:
  - (a) Move `scratch/links/scan.mjs`, which resolves every `@UUID` and table result link against `src/packs`, into `scripts/` as `npm run check-links`, and run it in the release workflow. This also answers the "Compendium Data Integrity" note below.
  - (b) Keep the PDF-based generators local, but record in `docs/dev/` that they exist and how to run them.

### 18. Dark-mode CSS that never applies (Priority: Low)
**Location**: `src/scss/components/_consumption.scss:229`
- **Problem**: `@at-root .theme-dark .swnr { ... }` sits in a file loaded with `meta.load-css` inside `.swnr { }`. It compiles to `.swnr .theme-dark .swnr ...`, which matches nothing, so the consumption table's dark styling has never applied.
- **Approach**: use theme variables in `src/scss/utils/_colors.scss` (`:root` and `.theme-dark`), as `.encumbrance-status` does with `--swnr-c-warning`. Alternatively, move the rules into a partial loaded at the top level.

### 19. Hard-coded English in chat cards (Priority: Low, see #185)
**Location**: `module/sheets/vehicle-sheet.mjs` `_onRepair`, `module/data/actors/actor-ship.mjs` `rollSystemFailure` / `_breakItem`, `module/sheets/base-sheet.mjs` `_onReload`
- **Problem**: the ship repair and System Failure cards and the reload messages are built from English strings in code. The 2.3.5 additions (the jury-rigged note, the drive estimate, the drive-0 note) follow the existing card rather than mixing languages.
- **Consider fixing when**: working on #185. The whole card should move to `lang/en.json` at once.

### 20. 2.3.5 wasn't run on Foundry v13
- **Now**: the 2.3.5 changes were tested live on v14.371 only. Some of the core APIs they rely on were compared against the v13.348 source, but nothing was run on v13.
- **Worth a v13 pass**:
  - The Soak Total token bar (`SWNTokenDocument`, #134).
  - The encumbrance warnings (the actor's descendant-document callbacks, #177).
  - The settings refresh (#201).

### 21. Version number before release
- **Now**: `system.json` says 2.3.5, but the `CHANGELOG.md` heading says `[2.4.0]`. `npm run compile-release-notes` builds the in-game release notes from `CHANGELOG.md`.
- **To do**: pick one before tagging.

### 22. No way to set a default skill on an unowned weapon (#78 follow-up)
**Location**: `templates/item/attribute-parts/weapon.hbs` (the skill select), `SWNWeapon#resolveSkill`
- **Now**: the weapon sheet shows its skill picker only when a character owns the weapon, and picking a skill stores that skill's id. A weapon in the world's item list or a compendium has no skill field at all, so its default can only be set in the YAML source. The SWN, CWN and AWN compendium weapons now name `shoot`, `stab` or `punch` that way, and `resolveSkill` matches the name to a character's skill.
- **Option**: on a weapon no character owns, show a small select (Ask, Shoot, Stab, Punch, Exert) that stores the lowercase name. That would let GMs and contributors set defaults without editing YAML. Owned weapons keep the current select of the character's own skills.
- **Related**: a skill picked on an owned weapon is stored as an id, so a copy given to another character doesn't match the new owner's skill and shows No Skill Set. Storing the skill's name when the weapon leaves its owner would carry the choice over.

### 23. Fields changed by an Active Effect can't be adjusted by hand (#226)
**Location**: `module/sheets/base-sheet.mjs`: `_disableOverrides()`, called from `_onRender()`; `_processSubmitData()`
- **The request** (SirRolin): once an Active Effect changes a value, that value is locked on the sheet. To make a quick one-off change (a bonus or penalty that won't come up again soon), you either write another effect, or turn the effect off, edit the value, and turn it back on. They like that effects track where each bonus comes from, but at the table this slows play. They want to adjust such a value quickly without losing the tracking. A maintainer asked them on 2026-12-19 to say more; the issue doesn't yet say which values they mean.
- **Why it happens**: the lock is the system's own code, not core's.
  - `_disableOverrides()` disables every input whose `name` is in `actor.overrides`, the paths effects have changed, on each render of any sheet built on `SWNBaseSheet`: characters, NPCs, vehicles, cyberdecks and factions.
  - `_processSubmitData()` drops those paths from the form data before saving, so even a re-enabled input couldn't save.
  - The input shows the value after effects. Saving it would store the effect-boosted total as the base, so the effect would count twice. The lock prevents that.
- **Existing patterns to build on**:
  - Stats have a `temp` field (`system.stats.<stat>.temp`), edited on the Combat tab and added into `total` in `SWNCharacter#prepareDerivedData`.
  - Resource pools have temporary modifier inputs behind the `showTempPoolModifiers` world setting.
  - Both are values effects normally don't target, so they stay editable. (If an effect did target `temp`, that box would lock too.)
- **Approaches**, roughly from least to most work:
  1. **Temporary modifier inputs.** Add a "temp" box beside the values effects most often change, such as AC, saves and attack bonus, following the stat `temp` pattern. The effective value is base + effects + temp, and effects should never target the temp path. This is small and familiar, and fits a quick table adjustment. It adds a field per value, and the hand edit isn't tracked as a source.
  2. **Turn a hand edit into an effect.** Leave the overridden input editable. On submit, rather than dropping the path, compare the typed value with the effective value, and create or update a single "Manual adjustment" effect on the actor that adds the difference (ADD mode). Everything stays tracked and can be removed in one place, which suits someone who likes the tracking. The work is handling non-numeric fields, effects that aren't ADD mode (Foundry applies OVERRIDE effects after ADD effects by default, so the adjustment needs a higher priority or it is lost), and clearing the adjustment when it's no longer wanted.
  3. **A quick temporary-effect action.** Right-click or shift-click a value to open a small dialog ("+1, until end of scene"), which creates an Active Effect with that change and a duration. It stays within the effects model, expires by itself, and shows on the token. It takes more clicks than typing a number.
  4. **Edit the base, show the total.** Make the input edit the stored value (`_source`) and show the effective value next to it, for example "13 (+1) = 14". The edit can't double-count. But every field the lock covers needs template work, and players have to understand which number to change.
- **Leaning**: 1, with 2 as an option for players who want everything tracked. Before building any of them, get the reporter's answer on which values they adjust and where their effects come from: items such as armor and cyberware, or hand-made effects. That decides how many fields need it.

## Development Considerations

### Hot Reload Configuration
**Location**: `system.json:82-85`
- **Note**: Includes JSON files in hot reload, which may cause issues if `system.json` changes require full restart
- **Consider**: Review if JSON hot reload is actually needed

### Compendium Data Integrity
**Location**: Extensive pack structure with 40+ compendiums
- **Note**: No apparent validation system for pack/unpack operations
- **Consider**: Adding validation scripts when working on compendium tooling

### ~~Unified Power System Implementation~~ ✅ **COMPLETED v2.1.0**
**Location**: `module/data/items/item-power.mjs`, `module/data/actors/base-actor.mjs`
- **Resolution**: Successfully implemented unified power system with comprehensive migration and resource field integration
- **Status**: Production ready, all major power types supported (psychic, art, adept, spell, mutation)
- **Impact**: Resolved migration validation and error handling issues, implemented complete resource key architecture
- **Features**: Powers now have proper `resourceName`/`subResource` fields with automatic migration from legacy data

### ~~Feature-Based Pool Generation Architecture~~ ✅ **COMPLETED 2.1.0*
**Location**: `module/data/items/item-feature.mjs`, `module/data/actors/actor-character.mjs`
- **Resolution**: Fixed fundamental design flaw where pools were generated from Powers instead of Features/Foci/Edges
- **Status**: Production ready, proper SWN/CWN game mechanics implemented
- **Impact**: Features/Foci/Edges now grant pools, Powers consume from shared actor pools
- **Migration**: v2.1.1 automatically converts existing power-based pools to feature-based

### ~~Power Resource Field Implementation~~ ✅ **COMPLETED v2.1.0**
**Location**: `module/data/items/item-power.mjs`, `module/migration.mjs`, `templates/item/attribute-parts/power.hbs`
- **Resolution**: Implemented missing `resourceName` and `subResource` fields with proper schema validation
- **Status**: Production ready, includes automatic migration and comprehensive UI
- **Impact**: Powers can now properly reference actor resource pools using consistent `resourceKey()` method
- **Migration**: v2.1.0 automatically populates resource fields from existing power data (subType, source, level)

### TODO/Placeholder Code Issues

### 6. Broken initCompendSkills Function (Priority: Medium)
**Location**: `module/helpers/utils.mjs:102`
- **Problem**: Function shows error notification "TODO - implement initCompendSkills" and returns early, with dead code after return
- **Impact**: User-facing error message, unused function
- **Consider fixing when**: Working on skill management or compendium integration

### 7. Disabled Item Search Feature (Priority: Low)
**Location**: `src/scss/components/_items.scss`
- **Problem**: Item search UI is hidden with `display: none` and TODO comment "remove once search is implemented"
- **Impact**: Missing search functionality in item lists
- **Consider fixing when**: Working on item management or search features

### 8. Commented Settings Code (Priority: Low)
**Location**: `module/helpers/register-settings.mjs`
- **Problem**: Commented-out `showTempAttrMod` setting with TODO comments
- **Impact**: Code bloat, unclear whether feature should be implemented
- **Consider fixing when**: Reviewing settings system or temporary attribute modifiers

### 9. Dead calculateStats Code (Priority: Low)
**Location**: `module/sheets/actor-sheet.mjs`
- **Problem**: Commented `calculateStats(stats)` call with TODO "should we use this?"
- **Impact**: Code clarity, uncertain about stat calculation requirements
- **Consider fixing when**: Working on actor stat calculations

### Security Notes
- Macro execution follows Foundry's standard pattern but uses direct command strings
- No critical security issues identified, but follow Foundry best practices

## Guidelines for Addressing Issues

1. **When to address**: Only fix known issues when they're closely related to your current work
2. **Think through implications**: Consider how fixes might affect other parts of the system
3. **Test thoroughly**: Known issues often exist because they're complex to fix properly
4. **Update this document**: Remove items when fixed, add new issues as discovered
5. **Reference GitHub issues**: Check if your fix also resolves any open GitHub issues