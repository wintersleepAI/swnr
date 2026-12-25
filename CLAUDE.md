# CLAUDE.md

Concise guidance for Claude Code on this Foundry VTT v13+/v14 system.

## Core Version Target

`system.json` declares `minimum: 13.345`, `verified: 14.365`. **Code must run on both
v13 and v14** — when an API differs between them, add a small compat helper rather than
branching inline or dropping v13.

## Namespaced Globals

Bare globals still work on v14 but are removed in v15. Always use the namespaced form:

| Deprecated global | Use instead |
|---|---|
| `Actors`, `Items` | `foundry.documents.collections.*` |
| `ActorSheet`, `ItemSheet` | `foundry.appv1.sheets.*` |
| `renderTemplate`, `loadTemplates` | `foundry.applications.handlebars.*` |
| `TextEditor` | `foundry.applications.ux.TextEditor.implementation` |
| `DragDrop` | `new foundry.applications.ux.DragDrop.implementation(...)` |

## Document Lifecycle

- **Always call `super` in `prepareBaseData()`.** Core's implementation runs `_clearData()`,
  which initializes `overrides`, `statuses`, and `tokenActiveEffectChanges`. Skipping it
  makes `applyActiveEffects()` throw during document construction on v14.
- Guard optional data in `static migrateData()` — it receives partial source data for
  newly-created documents (e.g. check `data.trauma` before reading `data.trauma.rating`).

## Chat Messages

- **Visibility:** never read `core.rollMode` directly. v14 renamed the setting to
  `core.messageMode` and changed its values (`gmroll` → `gm`, etc.); the old key still
  exists but reads back `null`, which silently makes private rolls public. Use the
  helpers in `helpers/utils.mjs`: `getChatMessageMode()`, `applyChatMessageMode(chatData)`,
  and `chatMode("gm")` for an explicit visibility.
- **Rolls:** attach rolls with `rolls: [roll]`. The legacy singular `roll:` field is no
  longer honoured, leaving `message.rolls` empty (breaks Dice So Nice and roll inspection).
- **Hook:** listen to `renderChatMessageHTML`, not `renderChatMessage`. It passes an
  `HTMLElement` where the old hook passed jQuery.
- **Markup:** the roll container is `.dice-roll`; `.roll` is on each individual die
  (`<li class="roll die d20">`). Selecting `.roll` for a container finds nothing.

## Application / Sheet Conventions

- Prefer native DOM APIs in new code. (`helpers/chat.mjs` is still jQuery-based and is
  adapted at the hook boundary; porting it is tracked separately.)
- Don’t rely on `submitOnChange`; wire listeners in `_onRender()`.
- Static action handlers only.
- Templates need a single root element.
- Prefer `DialogV2` (avoid adding new legacy `Dialog`).

## Pools & Powers
- Pools: `actor.system.pools` (computed), `actor._source.system.pools` (stored). Keys are `"Resource:SubResource"`.
- Powers: use `power.system.resourceKey()` to build keys.
- Update pattern: `await actor.update({ [\`system.pools.${key}.value\`]: newValue })` (batch when needed). Respect `_source` to preserve manual overrides when recalculating.

## Active Effects
- Full reference: `docs/active-effects.md`. Effects apply before derived data, so a change must target a stored **input** (`system.baseAc`, `system.stats.*.bonus`, `system.bonus.*`), never a result (`system.ac`, `save.*`, `stats.*.mod`).
- Never target `system.ab` (level advancement rewrites it; use `system.bonus.hit.*`), `system.health.max` (the stored rolled figure; use `system.bonus.hp` / `hpPerLevel`) or `system.stats.*.base` (use `boost`).
- The prepared `system.health.max` is stored max plus the hit point bonus. Code that writes max HP starts from `actor._source.system.health.max`.
- `SWNActiveEffect` (`module/documents/active-effect.mjs`) adds suppression (`flags.swnr.minLevel`, `flags.swnr.whenReadied`, disabled cyberware), `@skills.<name>.rank` in values, and formulas on v13. Keep both the v13 `apply` and the v14 `static applyChange` paths working.
- An input for a field that effects target belongs in `SWNBaseSheet.STORED_VALUE_FIELDS`, so it holds the stored value and stays editable. Other overridden inputs are disabled and stripped from submits.
- Pack effects are data: edit `scripts/pack-effects.data.mjs` and run `npm run add-pack-effects` (not the YAML by hand). The release build fails on `npm run check-pack-effects` if the two disagree. They are written in the v13 form (`changes`, numeric `mode`), which v14 converts; v13 cannot read the v14 form.
- Every pack feature, cyberware and power without an effect has a verdict in `scripts/effect-coverage/<pack>.mjs` (verdicts defined in `scripts/effect-coverage.data.mjs`); `npm run effect-coverage` writes `docs/effect-coverage.md`, and the release fails on `npm run check-effect-coverage` if a new item has no verdict, an item gained effects but kept its verdict, or the doc is stale. Notes there are our own words, never the book's.

## Granted Items
- A feature, cyberware or power can give its owner items: `flags.swnr.grants` = `[{uuid, when: always|scene|committed, minLevel?, maxLevel?}]`; copies carry `flags.swnr.grantedBy`. Reference: `docs/granted-items.md`.
- `syncGrantedItems(actor)` (`helpers/granted-items.mjs`) is the only thing that adds or removes copies. It runs from the actor's item create/update/delete and update hooks (level, `effortCommitments`), `SWNPower._onUsed` and `refreshActor` (`endSceneGrants`); don't add or delete granted copies anywhere else.
- Pack grants are data: `scripts/pack-grants.data.mjs` (`PACK_GRANTS`, and `PACK_ITEMS` for items to create from a template), written by `npm run add-pack-grants`; the release fails on `npm run check-pack-grants`. An item with grants counts as covered in the effect coverage list.
- A new bonus needs four things: a stored field, something that reads it, an input, and a row in `docs/active-effects.md`.
- Power effects use `flags.swnr.whileCommitted` (held back unless `effortCommitments` has the power's id), `untilSceneEnd` (switched off by `refreshActor` via `endSceneEffects`) and `onUse` (switched on once the cost is paid). A power that commits for the day but lasts a scene takes `untilSceneEnd`. Powers done and still blocked are tracked in `docs/power-effects.md`; update it when adding one.

## Attack Results
- A weapon attack keeps the rolls, Shock, Swarm and targets in the message's `swnr.attack` flag (with an empty target list when nothing was targeted), and the card shows a result for each target. A damage card from Roll Damage copies the flag with `damageOnly`. `module/helpers/attack-outcome.mjs` works the result out (rules: AWN p. 41-44); `chat.mjs` draws the rows and applies them.
- Never apply damage when the attack is rolled. Instant actions can follow the dice, so a result is applied by its button and worked out again at the click from the target as it stands. Results applied are recorded in `swnr.attackApplied`; a player who cannot change the GM's message has the GM's client record it (`askGM`).
- Shock on a miss depends on the target's `system.bonus.shockImmune` and the attacker's `shockAsAc10`. A Swarm Attack ignores the target's immunity; only Total Defense stops its Shock. `shockNegateFirst` (any Shock) and a readied shield (melee Shock, AWN p. 44) negate the first such Shock each combat round: applying that result stamps the round in the actor's `swnr.shockNegatedRound` flag. Out of combat (no round to count) they only add a reminder (`shieldNote`).
- Shock never causes a Traumatic Hit: don't offer or apply the Trauma Die on a miss.
- Total Defense is a status (`helpers/total-defense.mjs`). Check it with `hasTotalDefense(actor)`, not through a bonus field, because a swarm must ignore other immunities and not this one. `SWNCombat` ends it at the combatant's next turn.
- The per-target rows show whether a roll beat a target's AC. Anything new that reveals a target's numbers belongs behind `attackOutcomesVisible(message)` (the `attackOutcomesGMOnly` setting).
- Damage from an attack card dropped on a sheet goes through `helpers/apply-result.mjs`: the attack is worked out against that actor and a dialog offers the result or another figure, and can post a report (whispered reports alone show AC and HP). Anything without `swnr.attack` is applied as before.
- All damage goes through `applyHealthDropToActor` (chat.mjs) with `{traumatic, fromAttack, whisper}`. It applies `planDamage` and `lethalityNotes` (`helpers/lethality.mjs`): Mortally Wounded, Major Injuries (setting `majorInjuries`, tables in the AWN/CWN roll table packs), Glass PCs (`glassPCs`). A Traumatic Hit stamps `swnr.traumaticHit` with the fight; attack damage adds to `swnr.glassDamage`; both clear at scene end in `refreshActor`. Pass `fromAttack` only for damage from a weapon or power card.
- Radiation saves are `helpers/radiation.mjs` (`swnr.radiationSave()`); Fragile/Sturdy PCs are the `hitPointRule` setting in `rollHitDice` / `hitPointFormula`.
- With the result rows on a card, the Trauma Die's own target rows are left off; the result rows apply damage through `applyTraumaDamage`.

## Rules Preset & What's New
- The Game Rules Preset (`apps/rules-preset.mjs`, data in `helpers/rules-presets.mjs`) sets a world up for one game. A new rules setting that differs between the games gets a place in `RULES_PRESETS`: `core` when the book makes it part of the game (overwritten), `optional` when the book calls it optional or it is a house rule (shown at its current value, written only if changed). Currency and language presets live in the same file and are shared with the currency menu and the language setting.
- The What's New window (`apps/whats-new.mjs`) shows to every user until they tick "Don't show this again", stored as the user flag `swnr.whatsNewDismissed`. For the next release worth a window, bump `WHATS_NEW_VERSION` and rewrite `swnr.whatsNew.*` in `lang/en.json`; a patch release leaves both alone. Its strings are enriched, so `@UUID[...]{label}` links work; don't run them through `game.i18n.format` (it eats the `{label}`).
- Both menus sit in the first settings group (`settings-groups.mjs`, "Getting Started").

## Character Builder
- Full reference, with the module API: `docs/character-builder.md`. The window is `apps/character-builder.mjs`; the logic is in `helpers/builder/` (`rules.mjs` is pure: no Foundry globals, so it runs under node).
- The builder holds no lists of options. Backgrounds, classes, Edges, Foci, skills, powers and equipment packages are Items read from the draft's source compendiums (`content.mjs`); a game (`games.mjs`) is only dice, counts and sources. To offer something new, add the item, not code.
- What an option means for a new character is `flags.swnr.builder` (`exclude`, `free`, `partial`, `skills`, `foci`, `powers`, `note`), on the item or on a folder for everything in it. A background's tables are `flags.swnr.background` and a package's contents `flags.swnr.package`.
- Nothing is written until Create Character. A step changes `builder.draft` only; `steps.mjs` `apply` adds to one plan and `apply.mjs#applyPlan` writes it, with the hooks `swnr.preBuildCharacter` and `swnr.buildCharacter`.
- Rolls made in the builder go to chat and stay in the draft (`flags.swnr.builderDraft`, stored as text); only the GM can clear them. Don't add a way for a player to reroll by reopening the window.
- The builder's pack content is data: edit `scripts/builder-content/<game>.mjs` and run `npm run add-builder-content` (not the YAML by hand), then `npm run organize-packs`. The release fails on `npm run check-builder-content`. Free editions only: the tables are the books', summaries and notes our own words; mark anything from a deluxe edition or supplement `free: false`.
- A new step or game goes through `registerStep` / `registerGame` (`registry.mjs`), the same calls a module uses.
- A source gives every kind of option unless `draft.kinds[sourceId]` lists the ones taken from it (the grid on the first step). A fallback source for the other path is added for that kind alone, so a class game with Edges does not also pick up another game's backgrounds, Foci and skills.
- Name rolls (the Name step) are on RollTables flagged `flags.swnr.builder.names` ("first" or "last") in a game's `names.sources`. They are the one roll that is not posted to chat or kept from rerolling.
- Edges and Focus levels cannot be picked past the allowance (`rules.mjs#edgeBudget`, `focusBudget`); the steps refuse the pick and the templates disable it. Later Edges and Focus levels are reminders from the `edgeLevels` / `focusLevels` settings (`advancement.mjs#pickGains`), never added for the player.

## Compendium Packs
- Folders inside the packs are arranged and coloured by `npm run organize-packs` (`scripts/organize-pack-folders.mjs`): every game's Items has Character Options (Classes go inside it), Equipment and, where the game has them, Cyberware, Programs, Vehicle Items, Mutations and Assets at the top. A new top-level folder goes in its `LAYOUT`, and its name in `NAME_CATEGORIES` for a colour. Run it after adding folders; a second run must report 0 changes.
- A folder name inside a pack never repeats the game ("Armor", not "AWN Armor"): the pack label and its game folder in `system.json` already say it. Only top-level folders have a colour.
- A pack actor's prototype token has the actor's name, and an NPC's is Secret unless its stat block has a `system.reaction`, which gives the disposition in `CONFIG.SWN.reactionDispositions`. `npm run sync-pack-tokens` (`scripts/sync-pack-tokens.mjs`) applies both; run it after adding actors (an actor duplicated and renamed in Foundry keeps the old token name). `-- --check` exits 1 if anything is out of step.
- Content from the AWN Deluxe edition (the Albuquerque Death Zone) lives in the sibling module `../awn-deluxe`, not in the system's packs.

## Consumption Types & UX
- `poolResource`: spends from pools; supports cadence and commitments. Falls back to generic pools (blank subtype) when specific subtypes unavailable.
- `systemStrain`: adjusts `actor.system.systemStrain.value`.
- `consumableItem`: spends item charges; if no `itemId`, show multi‑item selection dialog and spend exactly what the user chooses.
- `uses`: internal per‑power counter; deduct 1 per use; optional cadence auto‑refresh.

Consumable dialog
- Template: `templates/dialogs/select-consumables.hbs`; attach +/- handlers on render.
- Multi‑item spend: re‑fetch the item for each decrement and call `item.system.removeOneUse()`.

## Embedded Item Updates
- Never use flattened `items.{id}` paths. Use `actor.updateEmbeddedDocuments('Item', payload)` and batch.

## Containers
- Items can be containers (`system.container.isContainer`, capacity `max/value`, `isOpen`).
- Use `ContainerHelper` for drag/drop, capacity, and location propagation. No nested containers; only gear/weapon/armor.

## Languages
- GM config: `availableLanguages` string (with presets). Biography tab provides add/remove; add panel shows only if languages exist.

## Theming
- Don’t toggle dark classes in JS. Style with `.swnr ...` and `.theme-dark .swnr ...`.
- Sheet themes (SWN, WWN, CWN, AWN) are CSS only. `helpers/theme.mjs` names the active one on `<body>` as `data-swnr-theme`; each theme is a file of `--swnr-t-*` tokens in `src/scss/themes/` (`_swn.scss` lists them all), and `themes/_skin.scss` is the one place that applies tokens to components. Don't add per-theme templates or sheet classes.
- With no theme chosen (the default) none of `themes/` applies, so base component styles must still stand on their own. New components that use Foundry's variables or `--swnr-c-*` are themed for free; add a rule to `_skin.scss` only where one hardcodes a colour.
- Tokens are set on whatever carries Foundry's colour scheme (`<body>`, and any `.themed.theme-light` / `.themed.theme-dark` element), so every part of the page inherits the half of the theme that matches the scheme Foundry draws it in. Rules that read them are scoped by the mixins in `themes/_mixins.scss`: `chrome` (variables, form controls), `frame` (window border and title bar) and `skin` (the system's components) in `_skin.scss`, and `interface` in `_interface.scss`.
- The rest of Foundry (sidebar, chat, menus, other windows) is themed only while `<body>` also has `data-swnr-theme-ui`, set from the `sheetThemeInterface` / `sheetThemeInterfaceClient` settings. Every rule that reaches outside the system's windows must sit behind it, and `_interface.scss` uses the existing tokens: don't add interface-only ones.
- Core always marks the chat log `.themed.theme-light`, so chat cards get a theme's light tokens. `data-swnr-theme-chat` on `<body>` (the `sheetThemeDarkChat` client setting) gives a chat log inside a dark `.themed` element the dark tokens instead. Don't hardcode a dark text colour in a chat card template; use Foundry's variables so the card reads on both.
- Modules add themes with `swnr.registerSheetTheme()` (`helpers/theme.mjs`), which writes tokens to a `<style>` in the `system` cascade layer using the selectors of the `theme` and `theme-dark` mixins (keep the two in step). A registered theme extends a built-in one and `<body>` then lists both (`data-swnr-theme="wwn ember"`), so match the attribute with `~=`, never `=`. When a token is added, renamed or removed, update the tables in `docs/sheet-themes.md`.
- Window Colour Scheme and Interface Colour Scheme in the Appearance settings are not system settings: `helpers/color-scheme-settings.mjs` adds the rows to core's settings form and reads and writes `core.uiConfig`. Don't register settings that mirror them; a second copy would drift from core's own menu.
- Every theme needs a light block and a dark block, and text/background pairs should stay at 4.5:1 or better.

## Refresh
- Internal `uses` may auto‑refresh by cadence (scene/day). Ensure chats reflect persisted changes.

## Assets

- **Token-art SVGs must declare `width` and `height` attributes on the `<svg>` tag.**
  Foundry sizes a canvas texture from those attributes; a CSS `style="width: 512px"`
  does not count, and neither does `viewBox` alone. Without them the texture falls back
  to a small default and the token renders undersized next to PNG tokens. The
  game-icons.net art ships without them.
- After adding icons, run `npm run normalize-icons` (`scripts/normalize-icon-svgs.mjs`).
  It derives the size from each file's own `viewBox`, skips files already sized, and is
  safe to re-run. Scope it with `--pack <name>` (token art for one pack) or a path, and
  preview with `--dry-run`.
- Item icons are only ever rendered in HTML sheets, so they are unaffected by the sizing
  bug -- but normalising them anyway keeps the library consistent.
- Pack item icons are data: to change one, add a `[game, type, name, icon]` row to `SWAPS`
  or `PICKS` in `scripts/pack-icons.data.mjs` and run `npm run pack-icons` (not the YAML
  by hand). It sets the item and every copy an NPC carries, and copies a new icon, sized,
  from a game-icons.net download (`--source`, default `../icons/ffffff/transparent`) into
  `assets/icons/game-icons.net/library`; `-- --prune` removes library icons nothing uses.
  The release fails on `npm run check-pack-icons` if a pack names an image the system
  does not hold. Never point a pack at a module's files.
- Three scripts copy an item's icon and must run after an icon changes: the builder's
  backgrounds, skills and packages (`add-builder-content`, which looks the icon up in the
  same tables), effects (`add-pack-effects`) and items made from a template
  (`add-pack-grants`). An item of the last kind takes its template's icon, so it gets no
  row of its own.
- SWN faction assets show their category's image (`assets/icons/hawkin/`), as assets made
  on the faction sheet do; `CATEGORY_ASSET_GAMES` in the data file lists the games.

## CSS/SCSS Development
- **NEVER edit `css/swnr.css` directly** - it's compiled from SCSS sources.
- Make style changes in `src/scss/` files:
  - Main file: `src/scss/swnr.scss`
  - Components: `src/scss/components/*.scss`
  - Utilities: `src/scss/utils/*.scss`
- After SCSS changes, run `npm run build` to compile CSS.
- For development, use `npm run watch` for auto-compilation.
