# CHANGELOG

All notable changes to the Systems Without Number Redux (SWNR) system for Foundry VTT will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.3.4] Misc Fixes
- Fixed a weapon's attribute resetting to Ask whenever anything else on the weapon changed, including the ammo spent by firing it, so the attribute modifier went missing from attacks. Weapons already reset by this need their attribute chosen once more. Ship weapons and drone models had the same fault.
- A weapon set to Ask now rolls with the attribute picked in the attack dialog; the choice was shown but ignored. Ticking Remember on such a weapon keeps the attribute picked.
- A weapon's skill is matched by name when it is not linked to one of the character's skills, so compendium weapons and imported characters pick up the right skill without setting it by hand.
- The skill roll dialog starts on the dice pool set on the skill (3D6 or 4D6) rather than always 2D6, and shift-clicking a remembered skill opens the dialog again.
- HP, System Strain and Armor bars no longer clip values of three or more digits. (#246)
- Ship cargo is automated like vehicle cargo: Cargo Used is the total of the cargo list and is shown as a bar against capacity. The used figure entered by hand before is no longer read. Gear in the ship's locker does not count against the hold. (#244)
- New world setting to hide Species and Homeworld on the character Biography tab.
- New Import Actor button in the Actors sidebar creates an actor directly from an exported actor JSON file, such as the Foundry VTT export from Characters Without Number. (#241)

## [2.3.3] 2026-09-05 AWN Compendium and fixes
- Fix on attack roll failing if first attribute was ask and second was set.
- Weapon attack bonus accepts a dice formula or an annotated number (e.g. `1d4`, `2[cyberarm]`) instead of a plain number. Existing values are converted automatically. (Thanks @pandanielxd)
- An NPC with shock damage on its stat block now uses it for every weapon attack, in place of the weapon's own shock. (Thanks @pandanielxd)
- Fixed the melee attack bonus being applied to characters under the CWN armor setting. It is an NPC stat-block field with no character equivalent, so melee attacks were rolling a fixed 1 in place of the character's attack bonus.
- Fixed compendium tokens using the bundled game-icons.net art rendering undersized on the canvas. Those SVGs declared no `width`/`height` attributes, so Foundry sized the texture from a fallback rather than the art. Affects the AWN and WWN actor compendiums.
- The AWN Actors compendium is populated with the 95 stat blocks from *Creatures of the Wastes*, foldered by type (Animals, Beastfolk, Cyborgs, Humans, Mutant Animals, Mutant Humanoids, Robots, Zombies). Natural attacks ship as weapon items and named abilities as features; the shared Cyborg, Human, and Zombie special-ability menus are attached to the stat blocks that draw from them.
- The AWN Items compendium is filled out from the Ashes Without Number Equipment chapter with 313 entries (in folders) covering weapons, mods, survival gear, pharmaceuticals, vehicle gear, and the 150 high-tech devices, and the chapter's d100 and dN tables ship as RollTables whose results link to the matching items.
- The AWN Actors compendium gains the nine Equipment-chapter vehicles (Motorcycle, Micro Flyer, Car, Truck, Helicopter, Hovercycle, Gravcar, Gravtruck, Atmoflyer) in a Vehicles folder, with scrap cost, run hours, and fuel load recorded; km/h is left at 0 because AWN gives only the abstract Speed stat.


## [2.3.2] 2026-09-03 Misc fixes (initiative, fractional item attributes, and cyberdeck)
- Automate foundry package release via github actions
- Initiative modifiers are no longer character-only: NPCs and ships can have one too. The character setting moved out of tweaks onto a shared attribute and should be migrated automatically on load.
- A ship with no pilot assigned to the bridge now rolls its own initiative instead of nothing, and the ship's own initiative modifier applies whether or not a pilot is assigned.
- Rolling a crew member's skill from the vehicle sheet can now add the vehicle's Speed as a modifier. The box is checked by default for piloting and driving skills and follows the selected skill, but the roller has the final say.
- Cyberdeck Access now reads and writes the hacker's Access pool (plus the deck's bonus access) instead of a value stored on the deck, so spending it stays in sync with the character sheet. The field is disabled when no hacker is assigned.
- Program rolls now apply the program's own skill check modifier. It was read from the cyberdeck, which has no such field, so verb and subject modifiers were silently dropped.
- Item encumbrance and cost accept fractional values.
- Ship and vehicle power and mass accept fractional values, and ship fittings can have negative power and mass.
- Vehicle and ship speed can be negative.
- Fixed the vehicle and ship notes tab not scrolling, and the two note editors overlapping
- Cyberdeck shielding and access refresh buttons are on the same row again

## [2.3.1] 2026-07-28 Small fixes and updates

- Added another 'extra' item location (defaults to 'Ship'), and allowed for custom labels for other and extra locations (under character tweaks). GM can set default extra label in the system settings.
- Added a world defined unskilled skill roll penalty (default is -1) and allowed for a character defined unskilled skill roll penalty modifier (default is 0)
- Added save modifiers to character sheet (under features/tweaks)
- Fixed issue with vacc suit and skin descriptions
- Stowed currency encumbrance now only counts carried currencies (bug fix)
- Right-click a chat message roll to apply it to the selected token(s) as damage, modified damage, half damage, or healing (Thanks @pandanielxd)
- Fixed end ship round not updating command points, actions taken, or supporting department (Thanks @gvigh)
- Fixed ship, vehicle, mech, and drone weapon attacks throwing when the trauma setting is enabled
- Upgrades with no data migrations no longer show the migration warning notifications
- Failed migrations are now retried on the next load instead of being marked complete (bug fix)

### Foundry VTT v14 compatibility

Verified against Foundry v14.365. Minimum supported core remains 13.345.

- Fixed actors failing to create or load on v14 (Thanks @illyja)
- Fixed private and blind rolls being posted publicly on v14
- Fixed reroll buttons not appearing on chat cards
- Fixed missing rolls on several chat cards, including power cards (no Dice So Nice, empty `rolls`)
- Fixed creating a new weapon throwing on partial data (Thanks @illyja)
- Fixed weapon sheets failing to open from a character sheet (`Missing helper: "select"`)
- Fixed the ship sensor roll never posting to chat
- Fixed ship weapon migration silently aborting on items predating the trauma field
- Fixed vehicle sheet item descriptions throwing on every expand click
- Fixed editing character resources, custom currencies, and vehicle cargo throwing on v14 (the `duplicate` global was removed, not just deprecated)
- Replaced deprecated globals removed in v15, the `renderChatMessage` hook, and the roll mode APIs deprecated in v14 (`TextEditor`/`DragDrop` thanks @illyja)
- System now loads with no deprecation warnings or errors on v14
- Contributor docs (`CLAUDE.md`) now cover the v13/v14 rules, with `AGENTS.md` and `GEMINI.md` pointing at it

## [2.3.0] 2025-11-04 More XWN support

- Custom currency system configuration supported. Base currency and up to 5 custom currencies. Old debt, balance, and owed fields are deprecated and will be removed in a future version.  They should be migrated to the new system, but the old values are shown in the tweaks section as readonly.
- Added readied and stowed modifiers to character sheet (under features/tweaks)
- Fixed capt support department bug
- Added stress button to character sheet to modify and roll stress, along with tracking breakdowns (page 57 of AWN).
- Auto show power type on features tab when type is first added
- Setting to not roll damage/trauma dice on attack roll automatically with button to roll
- Added GM notes to item description (under description tab). GM notes are hidden by default and can be shown to players by checking the box.

## [2.2.1] 2025-11-11 CWN Cyberware compendium

- Re-added CWN Cyberware compendium

## [2.2.0] 2025-11-03 More AWN support

### Fixes:
- Bulk add skills dialog now has a dropdown for skill lists
- Moved movement attribute to Features tab
- Changed header layout to be more compact
- Added fuel to vehicle sheet (behind AWN setting)
- Added run time to vehicle sheet (behind AWN setting)
- Added cargo to vehicle sheet (tracks cargo and gear carried)
- NPC reaction roll now uses a private roll and takes a modifier
- Fixed issues for ship / mech attack
- Removed roll formula from item description by default
- Updated WWN / OSE compendium content
- Updated NPC import from CSV for compendium import
- Added condition to item description and chat messages. Not yet automated. Behind AWN setting.
- Shock damage now uses dice string
- Changed several fields to validate that they are valid dice strings (such as damage, trauma, etc)
- Misc fixes and more AWN support

## [2.1.0] - 2025-09-30 Unified Power System and AWN 

This comprehensive migration transforms the legacy effort system into the new resource pool system, 
populates power resource fields, converts legacy configurations to consumption arrays, and creates pool-granting features 
for characters. All worlds from 2.0.12 or earlier have been fully migrated to the new system. See the notes 
at <a href='https://github.com/wintersleepAI/swnr/wiki/Powers---Resource-Pools' target='_blank'>this wiki page</a> for more information.

**NOTE** v13 support only from this version onwards.

**NOTE** you may have old compendiums from previous versions. You will need to manually delete empty compendium folders.

### Major Features

#### Unified Power System
- **Complete overhaul of the power/effort resource system** - Legacy effort system has been transformed into a comprehensive resource pool system
- **Resource Field Integration** - Powers now include `resourceName` and `subResource` fields for precise pool targeting
- **Dynamic Pool System** - Pools are computed dynamically with support for manual overrides and committed resources
- **Resource Key Method** - New `power.system.resourceKey()` method returns standardized "ResourceName:SubResource" format
- **Pool Update Patterns** - Standardized patterns for updating pools while preserving manual changes

#### Advanced Consumption System
- **Multi-Cost Consumption Arrays** - Powers support multiple consumption types in expandable arrays
- **Enhanced Resource Timing** - New three-option timing system replaces boolean `spendOnPrep`:
  - **"Pay on Prep"** - Resources consumed during power preparation (no chat buttons)
  - **"Pay via Chat"** - Resources consumed via interactive chat card buttons (original behavior)
  - **"Pay Immediately"** - Resources consumed immediately when sending power to chat (new option)
- **Flexible Resource Types** - Support for pool resources, system strain, internal uses, and item consumption
- **Consumption Validation** - Comprehensive validation system ensures resources are available before consumption
- **Restoration Support** - Proper resource restoration when unpreparing powers or effects end

### Enhancements

#### Power System Improvements
- **Enhanced Power UI** - Improved power sheet interface with resource configuration section including timing dropdown
- **Better Power Display** - Enhanced UI/UX for powers display with clearer resource information
- **Improved Preparation Icons** - Brain icons now appear after power names for better alignment and visual clarity
- **Prepared Spell Support** - Full support for spell preparation mechanics with new timing system
- **Power Chat Cards** - Improved chat integration showing resource costs and consumption details
- **Passive Power Support** - Better handling of powers without casting costs

#### Compendium & Content
- **AWN Content Integration** - Extensive AWN additions including:
  - AWN-specific armor, weapons, and equipment
  - Mutation system support with roll tables
  - AWN edges and features
  - Wasteland-specific items and gear
- **CSV Import Tools** - New utility scripts for importing compendium content from CSV templates
- **Enhanced Compendium Support** - Improved tracking and management of compendium YAML files
- **Content Organization** - Better organization of features tab and power displays

#### User Interface
- **Improved Resource Management** - Better pool manager interface with clearer status indicators
- **Enhanced Chat Cards** - Power usage chat cards now show detailed consumption information
- **Container System**
  - Mark any gear item as a container with capacity max/value and open/closed state
  - Drag-and-drop items into open containers; auto-updates capacity and highlights valid drops
  - Drag items out to remove; contained item encumbrance recalculates capacity
  - Container location propagates to contained items; prevents container-in-container nesting; only gear/weapon/armor allowed
  - Dedicated Containers section in the items list with capacity display and toggle icon
- **Languages Management**
  - New world settings: Available Languages (comma-separated list) and Preset selector (Earth, WWN, Both)
  - Biography tab languages UI: open add panel with +, pick from available (excluding known), add, and remove per-language
  - Add panel only shown when at least one available language is configured; styles for a clean, concise flow

### Technical Changes

#### Migration System
- **Comprehensive v2.1.0 Migration** - Automatic migration transforms legacy data:
  - Populates `resourceName` and `subResource` fields based on power subtypes
  - Converts legacy effort configurations to consumption arrays
  - Creates pool-granting features for existing characters
  - Preserves existing resource values and committed effort
  - Handles strain costs, internal resources, and legacy configurations
- **Safe Migration Process** - Robust error handling and reporting; migration version is only updated on success
- **Migration Reporting** - Detailed logging and user notifications of migration results

#### Data Model Updates
- **Power Data Model** - Extensive updates to power schema:
  - New resource fields with proper validation
  - Consumption array with complete configuration options
  - Support for preparation mechanics
  - Enhanced derived data preparation
- **Pool System Architecture** - Clear separation between stored (`_source`) and computed data
- **Resource Pool Structure** - Standardized pool format with value, max, cadence, and commitment tracking

#### Developer Features
- **Development Documentation** - Enhanced developer documentation in `docs/dev/`
- **Build Tools** - Improved build process and development workflow
- **Template System** - CSV templates for creating new compendium content

#### Refresh Orchestration
- Introduced a clean split between orchestration and engine:
  - Orchestrator: `module/helpers/refresh-orchestrator.mjs` provides `refreshActor({ actor, cadence, frail? })` and `refreshMany({ cadence, actors? })`, owns HP/strain updates and chat creation.
  - Engine: `module/helpers/refresh-helpers.mjs` provides `refreshActorPools(actor, cadenceLevel)`, item updates, and cadence utilities; now chat-free.
- Global API updated: `globalThis.swnr.refreshScene()` and `globalThis.swnr.refreshDay()` now call the orchestrator (`refreshMany`).
- NPC and Character sheet buttons now call the orchestrator (`refreshActor`) for a single, consistent path.

#### Removed
- Deprecated helper `refreshPools(cadence)` removed. Use `refreshMany({ cadence })` instead for global refresh and `refreshActor({ actor, cadence })` for a single actor.

### Bug Fixes

- Fixed compendium tracking and git integration issues
- Corrected migration versioning and proper system updates

### Developer Notes

- **Breaking Changes**: This version includes significant data model changes. The migration system handles the transition automatically, but custom modules interfacing with the power system may need updates.
- **Pool System**: Developers should use the new `resourceKey()` method and standardized pool update patterns when working with character resources.
- **Backward Compatibility**: Legacy effort-based worlds will be automatically migrated to the new system on first load.
 - **Refresh API Changes**: The old helper `refreshPools(cadence)` was removed. For global/GM flows call `globalThis.swnr.refreshScene()` / `globalThis.swnr.refreshDay()` (which delegate to the orchestrator’s `refreshMany`). For targeted flows, call `refreshOrchestrator.refreshActor({ actor, cadence })` directly.

---

*This version represents a major milestone in the SWNR system's evolution, providing a robust foundation for resource management across all Kevin Crawford game systems (SWN, WWN, CWN, AWN).*


## [2.0.13] - 2025-07-30

### Fixed
- Keep 0 qty consumables
- Porting in NPC item bug

## [2.0.12] - 2025-07-17

### Fixed
- Fix for showing gear and consumables

## [2.0.11] - 2025-07-16

This version adds the ability for items to be marked as consumable (partially for AWN support) with the ability to track empty 'containers'. Ammo is treated as a consumable, which means a weapon should have the ammo source selected to reload. Shift+clicking reload will bypass this logic.


### Added
- Consumable item system with ability to track empty 'containers'
- Ammo specific reload functionality
- Ammo indicators on character sheets
- Shift+click reload to bypass reload logic
- Add/remove use buttons for consumables
- Ammo selector for matching types

### Fixed
- Secondary stat on weapon breaking NPC rolls
- Right click on mech/ship/etc functionality

### Changed
- Ammo is treated as a consumable - weapons need ammo source selected to reload
- Item list formatting improvements

## [2.0.10] - 2025-06-19

### Fixed
- MacroBar bug fix - limited to intercept hook to cases that the system function handled

## [2.0.9] - 2025-06-15

### Fixed
- Chat card now properly displays damage buttons for v13
- Character header issue
- Description boxes and text alignment
- Side bar context menu issue
- Prose-mirror box fixes

## [2.0.8] - 2025-05-30

This migration adds a 'melee' flag to weapons which is used for determining what attack bonus to use with CWN Armor setting enabled. <b>You will need to set this flag manually for existing items.</b>


### Added
- Melee flag to weapons for determining attack bonus with CWN Armor setting
- Ability to add powers/weapons/armor from compact list
- Melee AB display on character sheet
- Melee AC for NPCs
- Version migration logging

### Fixed
- Allow AB to be negative for weapons
- Mech calculation of PMH
- Rolls data for HP for dice so nice
- More accessible beige color

### Changed
- Adding melee tag to SWN weapons

## [2.0.7] - 2025-05-13

### Changed
- System bump

## [2.0.6] - 2025-04-09

### Added
- Reload on combat functionality
- Rank as slider with max value
- Skill select for weapons

### Fixed
- Cargo fix
- Skill remember setting
- Modifier modifier to break limit
- Remember dice setting fix
- Migrate invalid cyberware type and concealment

## [2.0.5]
 Cyber type and concealment 

## [2.0.3]
Remember and ask weapon fixes 

## [2.0.2]
Adding the image for system

## [2.0.1]
flag for access/stress. limit access max to 0. small UI tweak

## [2.0.0]
Initial release of the system rewrite. Original system can be found at 
https://github.com/wintersleepAI/foundry-swnr