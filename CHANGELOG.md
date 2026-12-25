# CHANGELOG

All notable changes to the Systems Without Number Redux (SWNR) system for Foundry VTT will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.5.0] Party window and level advancement
- New Character Builder: a window that walks through making a character one step at a time. Open it with the Character Builder button on a character's Biography tab, from the prompt on a new character's Combat tab, or from the window's menu. It covers the game (SWN, WWN, CWN or AWN), attributes (3d6 in order with one score set to 14, the 14, 12, 11, 10, 9, 7 array, or typed in), background (quick skills, two picks from Learning, or three rolls on Growth and Learning), a class or two partial classes, or Edges, Foci, skills, powers, equipment and a review. Nothing is written to the sheet until Create Character, which sets the attributes, adds the skill list with the ranks gained, the class, Edges, Foci, powers and gear, and rolls first-level hit points. The window can be closed and come back to.
- Either way of building works with any game: classes in CWN or AWN, or Edges in SWN or WWN, drawing on another game's compendium where the game's own has none. The first step also chooses which compendiums the options come from, so a module's or the world's own classes, Edges, Foci and backgrounds can be offered.
- Rolls made in the builder (attributes, a random background, Growth and Learning, starting money, gear tables) are shown in chat and kept with the character, so closing the window does not give a second roll. The GM can clear them with Start over.
- Skills follow the books: a skill gained once is level-0 and twice level-1, and a gain past that becomes any other skill. Bonus skills from classes, Edges and Foci are counted in, and a choice such as Any Combat is asked for on the Skills step.
- The first step shows the compendiums as a grid, one row each, with a box for each kind of option: backgrounds, classes, Edges, Foci, skills, packages and powers. Tick a row for everything in it, or single boxes to take only that, such as another game's backgrounds or a module's Foci. Edges in SWN or WWN, and classes in CWN or AWN, bring in only the Edges or classes of the other game. Roll a background rolls among the backgrounds ticked.
- Foci and Edges cannot be picked past what a new character gets: once the picks are used the rest are greyed out until one is given up, and a Focus cannot be set to a level the remaining picks do not reach. AWN's Forged By Fire counts as the character's only starting Edge.
- New world settings under Rules, Edges Gained at Levels ("5"; "3, 5" for AWN's optional Gifted Survivors rule) and Focus Levels Gained at Levels ("2, 5, 7, 10"). They are reminders: going up to one of those levels tells the player to pick a new Edge or Focus level and notes it in the Advancement Log, and the builder's Edges and Foci steps say when the next ones come. Nothing is added for the player, and Edges are only mentioned for a character that has one. Leave a field blank for no reminder.
- A Name step before the review, with a first name and a last name that can each be typed, or rolled on a table of the player's choice, and rolled again without changing the other. The two can come from different tables, so a Greek first name can go with a Japanese surname. Left blank, the character keeps its name.
- New in the SWN Roll Tables compendium: a Names folder with the name generators of SWN Revised p. 239-243, as male names, female names and surnames for Arabic, Chinese, English, Greek, Indian, Japanese, Latin, Nigerian, Russian and Spanish. The builder offers them in all four games.
- CWN characters get a third Edge under the Underdog Rule, and a Rolls step for Contacts. AWN mutants get a Rolls step for their Stigma and mutations, which adds the mutations rolled to the character.
- The builder follows each game's free edition. Classes, Edges and powers already in the compendiums from the deluxe editions and supplements are left out unless "Include options from outside the free rules" is ticked on the first step.
- New in the compendiums: the twenty backgrounds of each game (Character Options, Backgrounds), each with its free skill, quick skills and a Growth and a Learning roll table (Roll Tables, Character Creation); the starting equipment packages of SWN, WWN, CWN and AWN (Equipment, Equipment Packages); and the CWN and WWN skill lists, with Fix, Pilot and Program under their plain names for SWN. Feature items have a new type, Background.
- An equipment package dropped on a character's sheet unpacks into its contents and adds its money.
- A character made without a class or the On Target Edge starts with an attack bonus of +0, as the rules have it, where a blank sheet has +1.
- For modules: `swnr.characterBuilder` opens the builder for an actor and registers games and steps, and the hooks `swnr.preBuildCharacter` and `swnr.buildCharacter` run before and after a character is written. Items say what they give a new character in `flags.swnr.builder`. See docs/character-builder.md.
- New Party window, opened with the Party button in the Actors sidebar, shows the party side by side: each member's HP, System Strain, AC, saves, XP and money, with a marker on anyone who has the XP for their next level. It updates as the characters change. The GM builds the party by dragging characters, NPCs, or a folder of them onto the window, or with Choose Members, and can drag rows to reorder them or onto a scene to place a token.
- The GM's Award XP button gives XP to the party, and Share Money divides a sum among the members, in the base currency or any custom one. Either can give each full share the amount or split the amount by share, to all members or only those ticked. Each member's share can be changed in the dialog: characters start at a full share and NPCs at half. A split that does not divide evenly reports what is left over, and a negative amount takes away, for a shared expense. The result is announced in chat unless that is unticked.
- NPCs can be awarded XP. It is a tally only, with no levels to spend it on and no cap, and it keeps the fraction of a half share. The NPC sheet shows it, under Hit Dice, while the NPC is in the party.
- End Scene and Sleep buttons in the Party window do for the whole party what the End Scene and rest buttons on each sheet do. One popup lists the members, to untick anyone left out and, for Sleep, to mark characters who recover no HP, and one chat card reports the result in place of a message per member.
- The Party window carries a score the whole party shares, Heat by default, which the GM raises and lowers there. A new world setting, Party Tracker Name, renames it; leave it blank to hide it.
- New world setting, Share Party Window with Players, on by default, lets players open the window too. They see the same numbers but cannot change the party, the tracker, or hand out awards.
- For macros: `swnr.party.open()` opens the window, and `swnr.party` has the membership and award functions behind it.
- New world setting, XP Progression, picks the table characters level by: Fast or Slow XP (CWN p. 44, the same tables as SWN and WWN), Fast or Slow Cash for Levels (CWN p. 177), B/X Fighter, a Custom table, or Manual. When a character's level changes, and when a character is created, XP to level is filled in from the table; past the end of the table, and with Manual, it is left as it is. With a preset chosen, the Custom XP Table field shows that preset's table, and Copy into Custom starts a custom table from it. A custom table accepts `0, 2000, 4000` or `0 2,000 4,000`.
- The system settings are grouped into World, Rules, Attack, Party and Other sections, so related toggles sit together.
- New world setting, NPC Shock Only for Weapons with Shock, off by default, under Attack. An NPC with Shock Damage on its sheet uses it for every weapon attack; with the setting on it is used only when the weapon has shock damage of its own, so the NPC's ranged weapons no longer show shock.
- New world setting, Initiative, under a new Combat section, chooses how the combat tracker orders a fight. Individual, the starting value, is as before: every combatant rolls 1d8 plus their Dexterity modifier (SWN). By Side has each side roll 1d8 once, adding the best modifier among its members, and gives the result to the whole side (WWN, CWN, AWN). Everything a player owns and every Friendly token is one side, and other tokens are grouped by disposition: Neutral, Hostile, Secret. A member with 'Advantage' on Init. lets the side roll twice and keep the better. One chat card is posted per side, and a side that is entirely hidden rolls privately.
- With By Side, a player rolling for their character rolls for their whole side; Roll NPCs leaves the players' side for them to roll; a combatant who joins a side that has already rolled takes its initiative; and rerolling one combatant rerolls their side. An initiative typed into the tracker changes that combatant alone.
- New world setting, Reroll Initiative Each Round, off by default: when a round ends, everyone not defeated rolls initiative again (each side, with By Side) and the new round starts at the top of the new order. It also works when a player ends the last turn of the round, as long as a GM is connected.
- Initiative ties now go to the PCs, as the rules have it: to player-owned combatants with Individual, and to the Friendly side with By Side.
- Fixed: a player rolling their own initiative got a plain 1d8 plus Dexterity, without their Initiative Mod or 'Advantage' on Init., which only applied when the GM rolled for them.
- New characters start with a Friendly token and new NPCs with a Secret one, in place of Foundry's Hostile. Actors that already exist, copies and imports keep the disposition they have.
- The NPCs in the SWN, WWN, CWN and AWN Actors compendiums have a Secret token too, where they were Hostile (and a few AWN animals and civilians Neutral). The exceptions are the fifteen whose stat block comes with a Hostile reaction, which stay Hostile: fourteen in AWN, such as the Walker and the Hordes, and the CWN Vicious Guard Dog. Drones, ships and vehicles are unchanged. NPCs already imported into a world keep the token they have.
- Fixed: twenty NPCs in the CWN Actors compendium had another NPC's name on their token, so a Legendary Hired Killer dropped on a scene was labelled Veteran Corp. NPCs already imported keep the wrong name until it is changed in their Prototype Token, or they are imported again.
- An NPC's reaction roll now also sets its token disposition: Hostile for a hostile reaction, Friendly for a friendly one, and Neutral for negative, neutral and positive. Rolled from an actor in the sidebar it changes the prototype token and the tokens already placed from it, apart from tokens that have rolled a reaction of their own; rolled from a token's sheet it changes that token alone. Choosing a reaction from the sheet's list leaves the token as it is. A world script can change the pairing in `CONFIG.SWN.reactionDispositions`, and the starting dispositions in `CONFIG.SWN.defaultDispositions`.
- Fixed: the NPC reaction roll failed on Foundry v14 with a RollTable validation error, and rolled nothing.
- For modules: the combat documents are `swnr.documents.SWNCombat` and `swnr.documents.SWNCombatant`, and `actor.getInitiativeParts()` returns an actor's initiative modifiers.
- Feature items (classes, foci, edges) have a Level Advancement section that sets a character's attack bonus, hit die, base save, and a bonus to each of the Physical, Evasion, Mental and Luck saves. Attack bonus, base save and save bonuses take a formula of `@level` (`floor(@level/2)`, `16 - @level`, `(@level >= 5)` for +1 from level 5) or one value per level (`0, 0, 0, 2, 2, 2, 5`). Where several features set a value, the highest attack bonus, the lowest base save and the hit die giving the most hit points count, and save bonuses add up. With no feature setting a value, a character keeps the attack bonus and hit die on their sheet, and the base save stays 16 − level. Hover over a save on the Features tab to see the base save and feature bonus behind it.
- A hit die can be a schedule, where `N:` applies from level N on: `1d8; 10: 2` rolls 1d8 to level 9, then adds a flat 2 per level, as in B/X. CON is added to levels that roll dice and not to fixed numbers; `@con` places it by hand (`1d6; 6: 1 + @con`). The HP button rolls the schedule for every level, and its confirmation shows the full formula. A schedule can be set on a feature or typed into the character's Hit Die field.
- Adding a feature with Level Advancement to a character applies it at their current level. If the attack bonus or hit die it would change has been edited away from the default, the player is asked first and can keep their own value.
- Changing a character's level sets their attack bonus and hit die from their features at the new level. Once a character's XP reaches the XP to level, a + button beside Level takes them up a level, and going up a level offers to roll hit points.
- Characters have Skill Points per Level (3 to start) and Psychic Skill Points per Level (0) on the Features tab, and going up a level adds them to the unspent skill points and unspent psychic skill points, once per level gained. Active effects change them: the SWN Expert and Adventurer (Partial Expert) classes, the WWN Quick Learner class ability and the AWN and CWN Educated edges add 1 skill point, and the SWN Psychic and Adventurer (Partial Psychic) classes trade 1 skill point for 1 psychic skill point. The fields hold the value before effects, with the total beneath when an effect changes it. The points gained are recorded in the Advancement Log.
- The SWN psychic skills (Biopsionics, Metapsionics, Precognition, Telekinesis, Telepathy, Teleportation) in the SWN Items compendium now have Psionic as their source, so leveling them spends psychic skill points.
- Feature items have two more Level Advancement fields, Arts Known and Max Spell Level, taking a formula of `@level` or one value per level. They are not applied to the character; when such a class is added a notice tells the player how many arts to pick and the highest spell level at the character's current level, and on a level up how many new arts to pick and when they can cast a higher spell level, per class, and the Advancement Log records it. The WWN full and partial High Mage, Necromancer and Elementalist classes have their arts and spell levels filled in, the Invokers their spell levels, and the Healer, Vowed, Skinshifter, Duelist, Beastmaster, Blood Priest (miracles) and Thought Noble their arts, all checked against Worlds Without Number.
- The SWN Psychic and Adventurer (Partial Psychic) classes and the 15 WWN classes that use Effort now grant their Effort pool themselves, with the same formula as the matching Effort item, except that the Full High Mage, Full Necromancer and Full Elementalist get the full Mage's score, one plus Magic plus the better of Int or Cha, one more than the Effort item (which gives the partial score). Their descriptions say not to add that item as well, since pools from two items add up.
- The hit point roll confirmation is laid out as a short list (hit die, CON modifier, levels rolled, current max HP) with the full formula folded away, in place of one long sentence.
- Adding a feature to a character turns on the Powers tab sections it uses: Show Spells for a class with a Max Spell Level, Show Arts for one with Arts Known, and Show Psychic for one that grants psychic Effort or psychic skill points. Sections are only turned on, never off.
- The WWN Partial Expert class says to add the Quick Learner class ability for its bonus skill point, as the book gives Partial Experts Quick Learner.
- Sheet themes now cover Active Effect windows, and the level up + button shows on themed sheets.
- Characters have an Advancement Log, under the saves on the Features tab, recording each change to level, XP to level, attack bonus, hit die, base save and save bonuses, and each hit point roll with its result, dated and with what caused it.
- The character sheet's lock now protects Level, XP to level, Attack Bonus, maximum HP and the Advancement Log, so while it is locked these change only through leveling up, features and hit point rolls. XP and current HP stay editable.
- The XP field in the character header has room for seven-digit totals, so cash-for-levels XP no longer clips, and Level fits two digits beside the + button.
- New Class feature type. The SWN Items compendium has a Classes folder with the Warrior, Expert and Psychic and the three Adventurer partial classes (SWN Revised pp. 18–19), and the WWN Items compendium has one with 23 WWN classes, full and partial, each setting its attack bonus and hit die. A character with two partial classes takes the better of each; for the WWN Duelist with Partial Warrior, whose hit die the rules give as 1d6, set the hit die by hand. The AWN and CWN edges On Target (attack bonus equal to level) and Hard To Kill (1d6+2 hit die) set theirs too.
- New Level Advancement journal in the SWNR Documentation compendium explains XP progression, the advancement fields, hit die schedules, leveling up, skill points per level, arts and spell levels, what adding a class does (notices, Powers tab sections, Effort pools), the log and the lock. A new SWNR Examples compendium has three example features it links to: Example: B/X Fighter, Example: Iron Will and Example: Steady Veteran.
- For modules and macros: the `swnr.preLevelChange` hook (actor, changes, { from, to, userId }) runs before a level change is saved and can add to it or return false to stop it, and `swnr.levelChange` runs on every client afterwards. Passing `{ swnrSkipHpRoll: true }` as an update's options levels a character without the hit point prompt.
- New Sheet Theme world setting gives the system's sheets, windows and dialogs the look of the game being played: Stars Without Number (a ship's console, teal on deep space), Worlds Without Number (an illuminated manuscript: parchment, rubric red headings and gilt), Cities Without Number (neon on black, with clipped panels) or Ashes Without Number (worn paper, stencilled labels and hazard tape). Each theme has a light and a dark version, which follow each user's Foundry colour scheme. Players can choose a different theme for themselves with My Sheet Theme. Foundry Default, the starting value, leaves the sheets exactly as they were. Both settings are under a new Appearance section.
- New Theme the Foundry Interface world setting carries the chosen sheet theme to the rest of Foundry: the sidebar, chat cards, context menus, the main menu, the players list, the hotbar, the scene controls, and every other window (settings, journals, compendiums, the file picker). Players can turn it on or off for themselves with My Interface Theming. Light or dark is decided part by part as Foundry decides it: windows follow the Applications colour scheme, the sidebar and controls follow the Interface colour scheme, and chat cards stay light. Off by default, and it does nothing while the theme is Foundry Default.
- Foundry's two colour scheme choices, light or dark for windows and for the interface, are now also in the system's Appearance settings as Window Colour Scheme and Interface Colour Scheme, beside the themes that follow them. They are Foundry's own settings, the same ones found under Core, User Interface, so changing them in either place changes both.
- New Dark Chat Cards setting, each player's own: with the interface themed and their Interface colour scheme dark, chat cards are drawn in the theme's dark colours instead of the light ones Foundry keeps them in. Off by default.
- Fixed: eight folders in the CWN Items compendium, and seven more across the CWN Actors, SWN Items and WWN Roll Tables compendiums, had a pale grey colour that left their names unreadable under Foundry's light folder text. They now use the standard folder colour. With the interface themed, a folder with a colour of its own shows it as a stripe down the left edge and a tint of the bar, so no folder colour can hide the name.
- For modules and world scripts: `swnr.registerSheetTheme(id, { label, extends, light, dark })` adds a sheet theme to both theme settings. A registered theme starts from one of the built-in themes and changes only the values it names, so it can be a few lines and needs no CSS file. The guide, with the full list of values a theme can set, is in `docs/sheet-themes.md`.
- For theme authors: a theme is one file of `--swnr-t-*` CSS custom properties (colours, fonts, backgrounds, corner shapes) in `src/scss/themes/`, with no template or sheet code of its own, so the layout and behaviour of the sheets are the same in every theme. The themes' display fonts (Exo 2, Lora, Cinzel, Oxanium, Barlow Condensed and Big Shoulders Stencil, all SIL Open Font License) ship with the system, so they load without internet access.
- Traumatic Hits (Use CWN Trauma? setting) are now checked against the target. The Trauma Die is compared with each targeted token's Trauma Target, armor included, in place of a fixed 6, and the card lists each target with the damage it takes, multiplied on a Traumatic Hit, and a button to apply it. Drones and vehicles are listed as immune unless the weapon is a vehicle weapon marked as able to trauma vehicles. Non-lethal weapons no longer roll the Trauma Die. With Auto Damage Roll off, the die is rolled with the damage and checked against the tokens targeted at the attack.
- The apply damage buttons on a weapon's damage check its Trauma Die against each selected token. If it beats any of their Trauma Targets, a popup lists those tokens, ticked, before the multiplied damage is applied; untick a target the weapon could not plausibly maim. Half damage halves the multiplied total. The separate Trauma Damage line is gone, as it multiplied the damage for every token whatever its Trauma Target.
- A damage roll can be dragged from a chat card onto an actor sheet to apply it to that actor, with the same Traumatic Hit check. Hold Shift while dropping for half damage.
- Damage or Shock from a weapon attack, dropped on an actor sheet, opens a window that checks the attack against that actor: the hit roll against its AC, the Shock and the Trauma Die, with the result picked to apply and the damage alone, a Traumatic Hit, the Shock alone or another figure as the alternatives, plus a modifier and half damage. It can post what was applied to chat, whispered to the GM with the working or publicly without it. This works with nothing targeted, and on damage rolled later with Roll Damage, which carries the attack's hit roll, Swarm and Shock. A target's row on the card is marked applied.
- New actor field, Trauma Die Mod, added to every Trauma Die the actor rolls. It is shown with the Trauma Target on the character Features tab and the NPC sheet when trauma is in use.
- Active effects on the compendium items that change Traumatic Hits: Hard To Kill (CWN and AWN, Trauma Target +1), Redundant Organs (AWN, +1), Dermal Armor I, II and III (CWN, +1, +1, +2), Dermal Armor/Trauma Shielding (+1), Full Body Conversion (+6), and Killing Blow (CWN and AWN, Trauma Die +1).
- Fixed: a character's armor raised their Trauma Target only if it had a melee AC, and wearing several suits could add more than one. Now the suit giving the character's AC adds its Trauma Target mod.
- New journal in the SWNR Documentation compendium, Damage, Shock and Trauma: how attack cards, Shock, Traumatic Hits and the related settings work, the ways to apply damage, and a walkthrough of damaging a PC.
- Fixed: applying damage or healing to several selected tokens at once could skip tokens after the first one, and one token's armor DR and Soak reduced the damage for the tokens after it. Healing a token whose armor has DR did nothing.
- About 120 more compendium items carry active effects, so taking the item changes the sheet: attribute modifiers from origin foci, edges and mutations; innate Armor Class (Ironhide, Impervious Defense, Dermal Armor, Thick Hide); Move, initiative, encumbrance and System Strain changes; Die Hard's hit points; Killing Blow's damage; Deadeye, Gunslinger, Armsman and Armsmaster adding a skill to damage; Shocking Assault's Shock. Items already on a character are unchanged: drag the item in again to get its effects.
- Items that ask you to pick an attribute (Developed Attribute, Prodigy, All Natural, most origin foci) carry one switched-off effect per choice, named "Option: …". Switch on the one you picked on the item's Effects tab.
- Abilities that only count while in use (Armor of God, Stutterjump, Telekinetic Armory, Photon Manipulation) carry a switched-off "Active: …" effect to toggle by hand.
- A Focus's level 2 effect applies once the Focus's Level is 2. Disabled cyberware no longer applies its effects, and gear effects can be limited to readied gear.
- New Bonuses block on the Features tab of characters and NPCs: AC bonus, melee and ranged hit bonus, melee and ranged damage bonus, Shock bonus, a max HP modifier and max HP per level. Effects change them and they can be typed in.
- Max hit points can now carry a bonus. While one applies, the header shows the total read-only and the Features tab has Max HP (rolled) for the stored figure; the hit point roll replaces only the rolled figure.
- A sheet input that an active effect changes stays editable. It holds your own value, is drawn with a dashed border, and its tooltip gives the value with effects. Before, the input was locked while an effect touched it.
- Active effect values can be formulas on Foundry v13 as well as v14, and can use `@lvl`, `@str.base` and a skill's rank as `@skills.shoot.rank`.
- New journal, Active Effects, in the SWNR Documentation compendium. For effect authors, `docs/active-effects.md` lists every key an effect can change.
- Fixed: an active effect that added to an empty Initiative Mod did nothing on Foundry v14.
- An attack made with tokens targeted now ends its chat card with a result for each target: hit or miss against that target's Armor Class (melee AC for a melee weapon under CWN armor), and the damage or Shock that follows. A miss does Shock when the target's AC is at or below the weapon's Shock AC, a hit is raised to the Shock when it would do less, and a Traumatic Hit shows its multiplied damage. On a d20, a natural 1 misses and a natural 20 hits.
- Each result has a button that applies it to that target, for whoever owns the target. Nothing is applied by itself: the result is worked out again when the button is pressed, so a Total Defense declared after the roll counts. An applied result is ticked and cannot be applied twice. The damage and Shock totals keep their own buttons for selected tokens.
- A readied shield, against melee Shock (AWN p. 44), and Dermal Armor II and III, against any Shock, show as a reminder on a Shock result that the first Shock each round is negated. Which Shock is the first is left to the table.
- New setting, Attack Results for the GM Only?, hides the results from players, since they show whether a roll beat a target's Armor Class.
- The attack dialog has Snap Attack (-4 to hit) and Swarm Attack, where up to three others add +2 to hit and +1 damage each. The swarm's damage bonus is not added to Shock and cannot take the damage past the blow's own maximum, and its Shock lands whatever the target's AC, shield or immunity to Shock.
- New Total Defense status: +2 Armor Class and immunity to Shock, a Swarm Attack's included. Turn it on with the shield beside AC on a character or NPC sheet, or from the token's status effects. It ends when that combatant's next turn starts and when the combat ends. The Main Action it costs is not tracked.
- Three more boxes in the Bonuses block: Immune to Shock, Negates First Shock, and Shock Treats AC as 10. Active effects set them on Close Combatant, Shocking Assault, Armsmaster (level 2), Dermal Armor II and III, and, as options or toggles, on SWN Dermal Armor, the Undead origin focus, Sanctified Ward, Mob Justice and Piercing Strike.
- An AC bonus (`system.bonus.ac`) now also raises an NPC's melee AC under CWN armor. Before, it raised only the NPC's ranged AC.
- The Damage, Shock and Trauma journal entry has two new pages, Results for Each Target and Snap Attack, Swarm Attack and Total Defense.
- Shock never causes a Traumatic Hit: the apply window offers no Traumatic Hit on a miss, and says why.
- Damage applied to a character who drops to 0 HP posts a card: Mortally Wounded, with the stabilizing check, or dead if they were already at 0 (AWN p. 52). The apply window shows this under Consequences before applying, with the hit points before and after and what armor takes.
- New setting, Major Injuries (off, AWN table or CWN table): a PC who drops to 0 HP in the same fight (AWN) or scene (CWN) as a Traumatic Hit, or without the Traumatic Hit rules by a hit doing 5 or more past their hit points, is at risk. The card's Roll Physical Save button rolls the save and, on a failure, the new Major Injuries table in the AWN or CWN roll tables.
- New setting, Glass PCs (AWN p. 48): more than 10 damage from attacks in one scene leaves the victim Mortally Wounded, for PCs or for PCs and NPCs. The tally clears at the end of the scene.
- New setting, Hit Point Rule: Fragile PCs roll a hit die only at odd levels; Sturdy PCs start with at least 12 hit points or their Constitution (AWN p. 48).
- New settings, Radiation Saves and Rad Mutation (AWN p. 55): a radiation button beside a character's saves rolls a Physical save, adding 1d4 System Strain on a success (a failure if that passes the maximum) and taking 1d6 Constitution on a failure, with the death clock below Constitution 3 and, with Rad Mutation, a mutation on a natural 20 or 1. `swnr.radiationSave()` rolls for the selected tokens from a macro.
- New "Injury and Lethality" settings section, and Injury and Lethality and Radiation pages in the Damage, Shock and Trauma journal.
- Fixed: cancelling the Traumatic Hit popup could apply the damage anyway on Foundry v14.
- For modules: the effect class is `swnr.documents.SWNActiveEffect`. `actor.system.health.max` is now the total including `system.bonus.hp` and `system.bonus.hpPerLevel`; the stored figure is `actor._source.system.health.max`.
- New default health for PC is 1/1.
- New Game Rules Preset, the Apply Game Rules button at the top of the system settings, sets a world up for Stars, Worlds, Cities or Ashes Without Number in one go. It lists every setting it will overwrite with its current and new value before anything changes, and the optional rules (Traumatic Hits and Stress in AWN, Major Injuries, Glass PCs, Fragile or Sturdy PCs, Rad Mutation, Heroic Damage, rerolled initiative) at their current values, to change there or leave. It can also load the game's currency, sheet theme, XP progression and languages, each with a box to untick.
- A What's New window opens for everyone, GM and players, on loading a world: what is automated now, where to find the Party window, damage application, sheet themes, leveling and the initiative options, and for the GM a reminder to back up the world and to re-add foci, edges, cyberware and classes from the compendiums so their effects and level advancement apply. It comes back at each load until Don't show this again is ticked, and Show What's New in the system settings, or `swnr.whatsNew()`, opens it again.
- The currency menu's Load Preset confirmation uses Foundry's current dialog.
- For maintainers: a release tag with a hyphen or with alpha, beta or rc in it (`v2.5.0-beta.1`, `v2.5.0beta1`) is published as a GitHub prerelease that is never marked latest, and is not sent to foundryvtt.com at all.
- Dice formulas can use a skill's rank, as in `@skills.shoot.rank`, and `@skills.psychic.highest`, as active effect values and pool formulas already could: weapon damage and gear and power rolls. Any skill in the game's skill list can be named whether or not the character has it, and reads -1 when untrained. A skill is named in lower case with an underscore for each space or punctuation mark (`@skills.know_magic.rank` for Know Magic), and pool formulas, effect values and dice formulas now all match skill names this way.
- Fixed: a power's Roll ignored every `@` reference in it. It now rolls with the power's data, so it can use the caster (`@actor.wis.mod`) and the power's own fields (`@level`).
- Fixed: a pool's Condition on a feature that named a skill (`@skills.sunblade.rank >= 1`) always denied the pool.
- Fixed: `@HD` was always 0 on characters. It is now the character's hit die, such as `d6`; with a hit die schedule, the entry for the character's current level.
- New example in the SWNR Examples compendium, Example: Blade Guard: a focus whose active effect sets the Armor Class from a skill, 14 + Stab skill, with Dexterity added by the sheet. It raises Base AC by upgrade, so better readied armor still wins.
- New journal in the SWNR Documentation compendium, Formulas and References: every field that takes a formula, what each kind of formula accepts, which prefix a field needs, worked examples and troubleshooting. The README has a short version.
- For module and effect authors: `docs/character-actor-attributes.md`, `docs/npc-actor-attributes.md`, `docs/ship-actor-attributes.md` and `docs/cyberdeck-actor-attributes.md` list every `system` path each actor type has, and which are stored and which are worked out.
- When an active effect changes a value on the Features tab, its box is split into the value without effects, still editable, and the value with them after an arrow. It was one box holding the stored value, with the total only in a tooltip.
- A readied shield, and Dermal Armor II and III, again negate the first Shock each combat round on the attack card: the row reads "Shock negated" and its button records the round, after which further Shock that round lands. Out of combat there is no round to count, and the card shows the Shock with a reminder as before.
- The Features tab is regrouped: Defense and Combat, Advancement and Strain, Inventory and Bonuses in the main column, the sheet display toggles (Show Cyberware and the rest) under the Advancement Log, and the deprecated currency fields at the bottom.
- Applying a rolled stat block from chat now records the new attribute scores in the Advancement Log.
- The Game Rules Preset window scrolls when it is taller than the screen, keeping Apply in view. The What's New button that opens it reads Apply System Configuration/Rules.
- The window for damage dragged onto a sheet shows the Calculated Result in bold, and its Traumatic Hit option says when the Trauma Die did not reach the target's Trauma Target, or the target is immune.
- A chat card can be dragged onto a sheet from anywhere on it to apply its damage, not only by its damage box. An attack card can be dragged before its damage is rolled. Dragging the damage or Shock box itself still applies that roll.
- The Source column on the Effects tab names the item an effect comes from. Effects from compendium items showed None. The Source and Duration columns now line up with their headings.
- The compendiums are arranged alike: Character Options (classes, edges, foci, skills, psychic powers), Equipment, Cyberware, Programs, Vehicle Items, Mutations and Assets at the top of each game's Items, and Bestiary and Vehicles in its Actors. Folders no longer repeat the game's name ("AWN Armor" is "Armor"), top-level folders share one colour per kind of content, and the empty SWN Faction Assets folder is gone. The Major Injuries tables are in an Injuries folder. The CWN compendium labels are capitalised like the others.
- For developers: `npm run organize-packs` keeps the compendium folders in this arrangement (`scripts/organize-pack-folders.mjs`).
- Items in the compendiums have their own icons. Each weapon, piece of gear, cyberware, Focus, Edge, power, spell, mutation, background, class, skill and ship or vehicle fitting in the SWN, WWN, CWN and AWN packs now has an icon of its own in place of the one its type shared, and so does the gear and each ability on the NPCs in the actor packs. The icons are from game-icons.net and come with the system, so no module is needed. SWN faction assets keep their Wealth, Force and Cunning images. Items already in a world keep the icon they have; drag one in again from the compendium to get the new one. Thanks to cristianmtr, who chose the icons for more than 3,000 of them (#245).
- For developers: `npm run pack-icons` gives pack items the icons listed in `scripts/pack-icons.data.mjs` and copies any new icon into `assets/icons/game-icons.net/library`. The release fails on `npm run check-pack-icons` if a pack names an image the system does not hold.

## [2.4.0] Heroic damage option, vehicle weapon attacks, token soak, and AWN content
- A personal weapon fired from a drone, vehicle, mech, or ship now asks who is shooting, with which skill and attribute, the way a vehicle weapon does, and rolls with that crew member's attack bonus. It was rolling as if the vehicle were the attacker, which found no skill and applied a flat -2. Weapons already on vehicles need no conversion. (#209)
- Releasing committed Effort from the pool display now un-prepares the power that Effort was keeping prepared, matching what un-preparing the power already did to the Effort. A scene refresh that returns scene-committed Effort does the same. (#196)
- Changing a system setting updates open sheets straight away, without closing and reopening them or reloading. Settings that feed calculated values (CWN armor, trauma, cyberware, currency) recalculate them too. (#201)
- Soak Total can be chosen as a token bar for characters and NPCs (Token Config, Resources), so the soak left before damage reaches hit points shows on the token. It is the soak that Use CWN Armor adds: damage applied from a chat card spends the soak on worn armor first, then an NPC's base soak, and only then hit points, and the sheet's Scene and Rest buttons refill it. The bar follows those changes, and it can also be edited from the token HUD (type a new value, or -3 / +3 to change it by that much) to track soak spent or restored outside an applied roll. A change made there is taken from, or returned to, the armor and base soak in the same order, and stops at zero rather than carrying on into hit points. (#134)
- A weapon's attribute can be set to None, for weapons that add no attribute modifier such as land mines and demo charges. The AWN compendium's two land mines and its demo charge now use it. (#180)
- Unlocking the sheet no longer throws the skill list out of line: the edit, delete, and level-up buttons keep their own column and long skill names wrap beside them. Crew on ship and vehicle sheets fits four-digit values. (#195)
- New optional world setting, Use Heroic Damage (SWN Deluxe), off by default. With it on, each damage roll also shows a heroic reading (per die: 1 does nothing, 2-5 one point, 6-9 two, 10+ four, with any flat bonus added to one die) and a button to apply it, plain rolls gain an Apply Heroic Damage entry in the chat context menu, and NPCs get one hit point per hit die instead of rolled hit points. Normal damage and its buttons are unchanged. (#203)
- A ship's Repair All button restores the spike drive to its full rating, and now really repairs disabled systems: they were listed as repaired in chat but stayed disabled. Jury-rigged systems get the full repair too, at the same quarter of their price, and the chat card marks them; destroyed systems are still left for replacing. The book gives the drive no price of its own, so the card estimates its repair at a quarter of the drive's value, taken as 10% of the base hull price for drive-1 (what a system drive takes off the hull) plus the book price of its Drive-N upgrade, and shows the working. A drive repaired from drive-0, which System Failure reports as destroyed, gets a note saying so. (#29)
- System Failure works on weapons, defenses, and fittings; it threw an error for anything but the drive, and the systems it did pick were never marked disabled or destroyed. (#29)
- Weapons in the SWN, CWN and AWN compendiums name their combat skill, as the WWN weapons already did, so a character's attack roll starts on their Shoot, Stab or Punch skill instead of No Skill Set. Guns, bows, energy and heavy weapons, launchers, grenades and the AWN lariat use Shoot. Melee weapons, including the knives, spears and axes that can also be thrown, use Stab. Unarmed attacks and CWN Body Blades and Viper Sting use Punch. The attack dialog can still switch skills, for example to Shoot for a thrown knife. Demo charges, land mines and the wheatcutter belt make no attack roll and are unchanged. Weapons already in a world keep their setting. The CWN Spear is now a melee weapon; it was marked ranged. (#78)
- Gear, weapons, and armor added to a character, by dragging from a compendium, the Items directory, a folder, or another actor, start out Stowed, whatever location they had there; readying them is the player's choice. SWN compendium gear used to land in Other, and gear from another actor kept its location. The Combat tab's add buttons still create readied items. An item dragged out of another character's container now arrives on the gear tab; it kept the other character's container and didn't show. A container arrives empty, since its contents don't come with it.
- An NPC's weapon can use ammo the NPC carries: the weapon sheet offers a matching ammo source, as it does for characters, and reloading draws from it. NPC weapons showed no ammo to choose, and reload refused without a shift-click. (#179)
- Going over the Readied or Stowed limit is no longer silent. The character sheet shows Lightly Encumbered (up to 2 Readied or 4 Stowed items over, Move cut by 30%, 10m to 7m), Heavily Encumbered (up to twice that, Move halved), or Over the Carrying Limit beneath the encumbrance bars, and whoever makes the change that crosses a threshold gets a warning. The stored Move on the Features tab is not changed. A new world setting, Encumbrance Warnings, on by default, turns both off for tables that don't track encumbrance. (#177)
- Fixed a token dropped to 0 HP by applied damage not being marked defeated on Foundry v14.
- Vehicle weapon attack dialogs and out-of-ammo warnings name the weapon; they showed "undefined".
- GMs are told once per world, in a whispered chat note, about the separate SWN Importer module for Sectors Without Number exports, with the manifest URL to install it from. Importer 1.0.0 runs on Foundry v13 and v14; a GM with an older copy installed is asked to update it before enabling it.
- The AWN Items compendium gains the rest of the free edition's character options: the 19 skills, 32 foci and 8 beastfolk origin foci, the 42 negative and 60 positive mutations (as mutation powers, foldered by type), and from the Albuquerque Death Zone the nine Weapons of the West and the Cowboy edge with its Ride skill and 13 arts. (#237)
- The AWN Journals compendium, which shipped empty, holds the 80 enclave tags and 60 encounter site tags, one entry each. New AWN roll tables draw a tag or a mutation and link to its entry, including the book's d100 negative mutation table. (#237)
- Fixed the AWN Grenade Launcher failing to load from the compendium; its damage was not a dice formula.
- The WWN Journals compendium, which held only empty tag folders, now has the 199 community, court, ruin, and wilderness tags. The four WWN tag roll tables linked to a compendium that does not exist, and now open these entries.
- The SWN Journals compendium, which shipped empty, has the 100 world tags, and a new SWN World Tags table (d100) opens them. The CWN Journals compendium, also empty, has the 50 mission tags, and the CWN Mission Tags table now opens them in place of a bare name. (#237)
- Fixed 388 compendium links that went nowhere. WWN magic item and magic table results, and links in WWN art, item, and creature descriptions, pointed at the separate WWN system's compendiums; the CWN creation tables pointed at tables in the world they were built in; two SWN One Roll NPC results pointed at a compendium that was never shipped. All now open the matching entry in this system's compendiums, and 138 WWN magic item results that showed a missing icon use the item's own.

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