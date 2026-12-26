# Systems Without Number Redux for Foundry VTT
<!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->
[![All Contributors](https://img.shields.io/badge/all_contributors-14-orange.svg?style=flat-square)](#contributors-)
<!-- ALL-CONTRIBUTORS-BADGE:END -->

![Foundry v13](https://img.shields.io/badge/foundry-v13-green)

A comprehensive Foundry VTT system for Stars Without Number Revised and the Kevin Crawford suite of games including Worlds Without Number (WWN), Cities Without Number (CWN), and Ashes Without Number (AWN).

## Game Support

- **Stars Without Number (SWN)** - Full support for space opera adventures
- **Worlds Without Number (WWN)** - Fantasy campaigns with spells and arts
- **Cities Without Number (CWN)** - Cyberpunk settings with hacking and cybernetics
- **Ashes Without Number (AWN)** - Post-apocalyptic survival gameplay

Game-specific features are enabled through system settings, allowing you to customize the interface and mechanics for your preferred game type.

See the [SWNR game wiki for instructions](https://github.com/wintersleepAI/swnr/wiki)

## Key Features

- **Unified Resource Pool System** - Flexible effort, spell slots, and custom resource management
- **Character Sheets** - Complete character management with skills, equipment, and powers
- **NPC Support** - Quick NPC creation and management tools  
- **Vehicle Systems** - Ships, mechs, drones, and ground vehicles
- **Faction Management** - Track faction assets and conflicts
- **Automated Calculations** - AC, saves, skill checks, and combat rolls
- **Compendium Content** - Extensive pre-loaded equipment, powers, and creatures

## Installation

1. In Foundry VTT, go to the **Game Systems** tab
2. Click **Install System** 
3. Search for "Stars Without Number Redux" or use this manifest URL:
   ```
   https://github.com/wintersleepAI/swnr/releases/latest/download/system.json
   ```
4. Click **Install** and create a new world using the SWNR system


## Formulas and References

Many fields take a formula instead of a fixed number. They are read in four different ways, and
which one a field uses decides what you may type into it.

| | Dice formulas | Pool formulas | Active effect values | Level Advancement |
|---|---|---|---|---|
| Where | Weapon damage, gear and power rolls, sheet rollables | Feature → Pools Granted → Formula / Condition | An effect's Value | Feature → Level Advancement |
| Dice | Yes | No; arithmetic and `Math.*` | No | Hit Die only |
| Level | `@lvl` | `@level` | `@lvl` | `@level` or `@lvl` |
| Attribute modifier | `@str.mod` or `@stats.str.mod` | `@stats.str.mod` | not available; `@str.base` is | not available |
| Skill rank | `@skills.sunblade.rank` | `@skills.sunblade.rank` | `@skills.sunblade.rank` | not available |

Attributes are `str`, `dex`, `con`, `int`, `wis`, `cha`. A skill is named in lower case with an
underscore for each space or punctuation mark: `@skills.know_magic.rank` for "Know Magic". An
untrained skill reads `-1` everywhere, so wrap it in `max(0, …)` if untrained should mean zero.
Dice formulas can name any skill from your game's skill list even when the character does not
have it; a name that is not in the list or on the sheet will break the roll. `@skills.psychic.highest`
is the highest psychic skill rank, and `@HD` is the character's hit die for their current level.

### Which prefix does a field need?

The actor sits at a different depth depending on how the roll is built, so the prefix changes:

| Field | Write it as |
|---|---|
| Weapon → Damage, Shock Damage | `1d4 + @actor.str.mod`, `1d8 + @actor.skills.stab.rank` |
| Power → Roll | `1d6 + @level + @actor.wis.mod` (`@level` is the *power's* level) |
| Gear → Roll Modifier | `+@str.mod` |
| Feature → Pools Granted → Formula / Condition | `1 + @skills.sunblade.rank`, `@level >= 3` |
| Active effect → Value | `14 + max(0, @skills.stab.rank)`, `15 + ceil(@lvl / 2)` |
| Feature → Level Advancement | `floor(@level/2) + 1`, or one value per level: `0, 0, 0, 2, 2, 2, 5` |
| Weapon → Attack Bonus | a number or plain dice; `@` references are not resolved here |
| Ship Weapon → Damage | no actor data; `@statMod` and `@burstFire` only |

Getting the prefix wrong is the usual reason a reference silently adds nothing. To see what an
actor offers a dice formula, run `game.actors.getName("Name").getRollData()` in the browser
console.

### Examples

**A damage roll of `1d4` + Str mod.** A weapon's damage roll already adds the modifier of the
attribute the attack used, so a Str-based weapon with Damage `1d4` rolls 1d4 + Str on its own.
Write `1d4 + @actor.str.mod` only for an attribute the attack did *not* use, such as a weapon
that attacks with Dex but adds Str to damage. To make the weapon's own skill add to damage, tick
**Skill Boosts Damage** rather than writing a reference.

**An AC of 14 + Stab skill + Dex.** A character's AC is
`max(Base AC, best readied armor) + shield bonus + Dex mod + AC bonus`, so an Armor Class that
comes from the character is an active effect raising Base AC. On the feature that grants it, add
an effect with key `system.baseAc`, mode **Upgrade** and the value
`14 + max(0, @skills.stab.rank)`. Dex is added by the sheet, so leave it out (an effect cannot
read `@dex.mod` anyway: it applies before modifiers are worked out). Upgrade means better
readied armor still replaces it, as with Ironhide and Telekinetic Armory. The **SWNR Examples**
compendium has this as **Example: Blade Guard**.

The full reference, with NPC roll data, pool conditions, worked examples and troubleshooting,
ships in Foundry as the **SWNR Documentation → Formulas and References** compendium journal. For
active effects, see [docs/active-effects.md](docs/active-effects.md).

## License and Attribution

The background art for this system is taken from the SWN Revised book download and is used per the license file. The artwork is by Grzegorz Pedrycz. Asset tokens were provided by Hawkin. Additional icons provided by [game-icons.net](https://game-icons.net) under CC BY 3.0 (a few are CC0); their artists are listed in `assets/icons/game-icons.net/license.txt`, and the artist of each icon in [docs/game-icons-credits.md](docs/game-icons-credits.md).

---

## Development

This section is for developers who want to contribute to the SWNR system.

### Project Overview

This is a complete re-write of the Stars Without Number Revised system for Foundry VTT. The system was originally written by SpiceKing and taken over by wintersleepAI. The prior system was written in TypeScript and was not compatible with the latest version of Foundry VTT. This system is a complete re-write in JavaScript using the modern Foundry system architecture and is compatible with Foundry v13+.

### Development Notes

- Some of the data organization is changed, but most of it follows the same structure as the original system
- The UI is designed to be modular to allow for customization across different game types (SWN, CWN, AWN, WWN)
- Characters have a lock button/toggle that is needed to edit skills. Other attributes may go under locks in the future
- **Important**: Old game worlds should NOT be migrated unless a backup is made first
- Sheet themes are CSS only, and modules can add their own with `swnr.registerSheetTheme()`. See [docs/sheet-themes.md](docs/sheet-themes.md)
- The Character Builder reads its options from compendiums, and modules can add content, games and steps through `swnr.characterBuilder`. See [docs/character-builder.md](docs/character-builder.md)

### Getting Started with Development

Contributing guide is in development. Please message wintersleepAI on Discord if you want to help out before making any significant PR (especially anything that changes the data model or core functionality).

For learning about the new Foundry data model and ApplicationV2 architecture, see the [tutorial on the Foundry Wiki](https://foundryvtt.wiki/en/development/guides/SD-tutorial).

### Building the System

#### Compiling CSS
Run `npm run build` to compile the SCSS to CSS

#### Other Build Commands
- `npm run build` - Compile SCSS and build system
- `npm run watch` - Auto-compile SCSS during development
- `npm run pack-compendium` - Rebuild compendium packs from source YAML files

### Architecture Notes

The system uses:
- **Modern Foundry ApplicationV2** framework (V13 compatible)
- **JavaScript** (no TypeScript compilation needed)
- **Handlebars** templates with single root elements
- **DataModel** classes for structured data
- **Native DOM APIs** (no jQuery dependencies)

### Contributing

This project follows the [all-contributors](https://github.com/all-contributors/all-contributors) specification. Contributions of any kind are welcome!

## Contributors ✨

Thanks goes to these wonderful people ([emoji key](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/CyborgYeti"><img src="https://avatars.githubusercontent.com/u/4867637?v=4?s=100" width="100px;" alt="IronLlama"/><br /><sub><b>IronLlama</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=CyborgYeti" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Sealio956"><img src="https://avatars.githubusercontent.com/u/44585912?v=4?s=100" width="100px;" alt="Sealio"/><br /><sub><b>Sealio</b></sub></a><br /><a href="#infra-Sealio956" title="Infrastructure (Hosting, Build-Tools, etc)">🚇</a> <a href="https://github.com/wintersleepAI/swnr/commits?author=Sealio956" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/wesleygriffin"><img src="https://avatars.githubusercontent.com/u/6266349?v=4?s=100" width="100px;" alt="Wesley Griffin"/><br /><sub><b>Wesley Griffin</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=wesleygriffin" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Demonox"><img src="https://avatars.githubusercontent.com/u/189772363?v=4?s=100" width="100px;" alt="Demonox"/><br /><sub><b>Demonox</b></sub></a><br /><a href="#infra-Demonox" title="Infrastructure (Hosting, Build-Tools, etc)">🚇</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/binary-idiot"><img src="https://avatars.githubusercontent.com/u/13305186?v=4?s=100" width="100px;" alt="Jonah"/><br /><sub><b>Jonah</b></sub></a><br /><a href="#infra-binary-idiot" title="Infrastructure (Hosting, Build-Tools, etc)">🚇</a> <a href="https://github.com/wintersleepAI/swnr/commits?author=binary-idiot" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/wintersleepAI"><img src="https://avatars.githubusercontent.com/u/88955427?v=4?s=100" width="100px;" alt="wintersleepAI"/><br /><sub><b>wintersleepAI</b></sub></a><br /><a href="#infra-wintersleepAI" title="Infrastructure (Hosting, Build-Tools, etc)">🚇</a> <a href="https://github.com/wintersleepAI/swnr/commits?author=wintersleepAI" title="Tests">⚠️</a> <a href="https://github.com/wintersleepAI/swnr/commits?author=wintersleepAI" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/badgkat"><img src="https://avatars.githubusercontent.com/u/109937927?v=4?s=100" width="100px;" alt="badgkat"/><br /><sub><b>badgkat</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=badgkat" title="Tests">⚠️</a> <a href="https://github.com/wintersleepAI/swnr/commits?author=badgkat" title="Code">💻</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/TheToonerfish"><img src="https://avatars.githubusercontent.com/u/120363141?v=4?s=100" width="100px;" alt="TheToonerfish"/><br /><sub><b>TheToonerfish</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=TheToonerfish" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Torticute"><img src="https://avatars.githubusercontent.com/u/30007326?v=4?s=100" width="100px;" alt="Torticute"/><br /><sub><b>Torticute</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=Torticute" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/pgotsis"><img src="https://avatars.githubusercontent.com/u/7128789?v=4?s=100" width="100px;" alt="Panos Gotsis"/><br /><sub><b>Panos Gotsis</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=pgotsis" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/pandanielxd"><img src="https://avatars.githubusercontent.com/u/65407753?v=4?s=100" width="100px;" alt="pandanielxd"/><br /><sub><b>pandanielxd</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=pandanielxd" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/illyja"><img src="https://avatars.githubusercontent.com/u/21970862?v=4?s=100" width="100px;" alt="Ilija Anastasijević"/><br /><sub><b>Ilija Anastasijević</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=illyja" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/gvigh"><img src="https://avatars.githubusercontent.com/u/50030969?v=4?s=100" width="100px;" alt="gvigh"/><br /><sub><b>gvigh</b></sub></a><br /><a href="https://github.com/wintersleepAI/swnr/commits?author=gvigh" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/cristianmtr"><img src="https://avatars.githubusercontent.com/u/8330330?v=4?s=100" width="100px;" alt="cristian"/><br /><sub><b>cristian</b></sub></a><br /><a href="#content-cristianmtr" title="Content">🖋</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->
