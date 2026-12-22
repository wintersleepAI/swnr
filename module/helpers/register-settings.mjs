import { SWNPartySheet } from '../apps/party-sheet.mjs';
import { DEFAULT_XP_CUSTOM_LIST } from './level-progression.mjs';
import { SHEET_THEMES, USE_WORLD_THEME, applySheetTheme } from './theme.mjs';
import { refreshCombatOrder } from '../documents/combat.mjs';

/**
 * Get predefined language lists based on preset selection
 * @param {string} preset - The preset type ("none", "earth", "wwn", "both")
 * @returns {Array<string>} Array of language names
 */
function getLanguagePresetList(preset) {
  const earthLanguages = [
    "English", "Mandarin Chinese", "Hindi", "Spanish", "French",
    "Standard Arabic", "Bengali", "Portuguese", "Russian", "Japanese"
  ];

  const wwnLanguages = [
    "Trade Cant", "Old Vothian", "Brass Speech", "Emedian",
    "Thurian", "Anak Speech", "Predecessant", "Preterite"
  ];

  switch (preset) {
    case "earth":
      return earthLanguages;
    case "wwn":
      return wwnLanguages;
    case "both":
      return [...earthLanguages, ...wwnLanguages];
    default:
      return [];
  }
}

/**
 * Bring what is on screen in line with a setting that has just changed, so the GM
 * does not have to reload, or close and reopen sheets, to see it take effect.
 *
 * World settings fire onChange on every connected client, so each client
 * refreshes its own sheets and tokens.
 *
 * @param {object} [options]
 * @param {boolean} [options.reprepare]  Re-run actor data preparation first. Needed
 *   for a setting read in prepareDerivedData (AC, soak, trauma target, encumbrance),
 *   where re-rendering alone would show the values computed under the old setting.
 */
function refreshAfterSettingChange({ reprepare = false } = {}) {
  if (reprepare) {
    for (const actor of game.actors ?? []) {
      actor.reset();
    }
    for (const token of canvas?.tokens?.placeables ?? []) {
      // An unlinked token has its own synthetic actor, which is not in game.actors.
      if (!token.document.actorLink) token.actor?.reset();
      token.renderFlags?.set({ refreshBars: true });
    }
  }
  for (const app of foundry.applications.instances.values()) {
    const documentName = app.document?.documentName;
    if (documentName === "Actor" || documentName === "Item") {
      // An open sheet may be for an actor the loops above do not reach: one in a
      // compendium, or a token on another scene. Resetting twice is harmless.
      if (reprepare && documentName === "Actor") app.document.reset();
      app.render();
    }
  }
  // The party window is not a document sheet, but shows the same prepared values.
  SWNPartySheet.refresh();
}

// Debounced: the settings form and the currency menu each save several settings
// in one go, and one refresh covers them all.
let pendingReprepare = false;
const flushSettingRefresh = foundry.utils.debounce(() => {
  const reprepare = pendingReprepare;
  pendingReprepare = false;
  refreshAfterSettingChange({ reprepare });
}, 100);

/** onChange for a setting that only changes what sheets display. */
const refreshSheets = () => flushSettingRefresh();

/** onChange for a setting that changes values worked out in data preparation. */
const refreshPreparedData = () => {
  pendingReprepare = true;
  flushSettingRefresh();
};

export const registerSettings = function () {
  // Register any custom system settings here
  //
  // A setting whose change is visible on a sheet needs one of:
  //   onChange: refreshSheets        - read when a sheet renders
  //   onChange: refreshPreparedData  - read in prepareDerivedData
  //   requiresReload: true           - read once, e.g. as a schema field's initial
  // Settings read only at the moment of a roll need none of them.

  /**
   * Track the system version upon which point a migration was last applied
   */
  game.settings.register("swnr", "systemMigrationVersion", {
    name: "System Migration Version",
    scope: "world",
    config: false,
    type: String,
    default: "0.0",
  });


  game.settings.register("swnr", "useHomebrewLuckSave", {
    name: "swnr.settings.useHomebrewLuckSave",
    hint: "swnr.settings.useHomebrewLuckSaveHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshSheets,
  });

  game.settings.register("swnr", "useRollNPCHD", {
    name: "swnr.settings.useRollNPCHD",
    hint: "swnr.settings.useRollNPCHDHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  // The per-target results on an attack card (helpers/attack-outcome.mjs) show
  // whether a roll beat a target's AC.
  game.settings.register("swnr", "attackOutcomesGMOnly", {
    name: "swnr.settings.attackOutcomesGMOnly",
    hint: "swnr.settings.attackOutcomesGMOnlyHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    // Cards already in the log are redrawn for the new audience.
    onChange: () => ui.chat?.render(),
  });

  // What the dialog for damage dragged to a sheet last did with its report
  // (helpers/apply-result.mjs), kept for the next one.
  game.settings.register("swnr", "applyResultPost", {
    name: "Apply Result: Post to Chat",
    scope: "client",
    config: false,
    type: Boolean,
    default: true,
  });
  game.settings.register("swnr", "applyResultWhisper", {
    name: "Apply Result: Whisper to GM",
    scope: "client",
    config: false,
    type: Boolean,
    default: true,
  });

  // Injury and lethality (helpers/lethality.mjs, helpers/radiation.mjs,
  // helpers/advancement.mjs). AWN pp. 48, 52-55.
  game.settings.register("swnr", "majorInjuries", {
    name: "swnr.settings.majorInjuries",
    hint: "swnr.settings.majorInjuriesHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      off: "swnr.settings.majorInjuriesOff",
      awn: "swnr.settings.majorInjuriesAwn",
      cwn: "swnr.settings.majorInjuriesCwn",
    },
    default: "off",
  });
  game.settings.register("swnr", "glassPCs", {
    name: "swnr.settings.glassPCs",
    hint: "swnr.settings.glassPCsHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      off: "swnr.settings.glassPCsOff",
      pcs: "swnr.settings.glassPCsPcs",
      all: "swnr.settings.glassPCsAll",
    },
    default: "off",
  });
  game.settings.register("swnr", "hitPointRule", {
    name: "swnr.settings.hitPointRule",
    hint: "swnr.settings.hitPointRuleHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      normal: "swnr.settings.hitPointRuleNormal",
      fragile: "swnr.settings.hitPointRuleFragile",
      sturdy: "swnr.settings.hitPointRuleSturdy",
    },
    default: "normal",
  });
  game.settings.register("swnr", "radiationSaves", {
    name: "swnr.settings.radiationSaves",
    hint: "swnr.settings.radiationSavesHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });
  game.settings.register("swnr", "radMutation", {
    name: "swnr.settings.radMutation",
    hint: "swnr.settings.radMutationHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register("swnr", "addShockMessage", {
    name: "swnr.settings.addShockMessage",
    hint: "swnr.settings.addShockMessageHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  // Off keeps the behaviour from before the setting existed: an NPC's stat-block
  // shock applies to every weapon it attacks with.
  game.settings.register("swnr", "npcShockNeedsWeaponShock", {
    name: "swnr.settings.npcShockNeedsWeaponShock",
    hint: "swnr.settings.npcShockNeedsWeaponShockHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  // TODO wsAI : not used currently
  // game.settings.register("swnr", "showTempAttrMod", {
  //   name: "swnr.settings.showTempAttrMod",
  //   hint: "swnr.settings.showTempAttrModHint",
  //   scope: "world",
  //   config: true,
  //   type: Boolean,
  //   default: true,
  // });

  game.settings.register("swnr", "attrRoll", {
    name: "swnr.settings.attrRoll",
    hint: "swnr.settings.attrRollHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      // If choices are defined, the resulting setting will be a select menu
      // TODO wsAI : not used currently
      // "none": game.i18n.localize("swnr.settings.attrRollNo"),
      "d20": game.i18n.localize("swnr.settings.attrRolld20"),
      // "2d6": game.i18n.localize("swnr.settings.attrRoll2d6"),
      // "d20under": game.i18n.localize("swnr.settings.attrRollUnder"),
      // "d20underEqual": game.i18n.localize("swnr.settings.attrRollUnderEqual"),
    },
    default: "d20", // The default value for the setting
    onChange: (value) => {
      // A callback function which triggers when the setting is changed
    },
  });

  game.settings.register("swnr", "attackRoll", {
    name: "swnr.settings.attackRoll",
    hint: "swnr.settings.attackRollHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      // If choices are defined, the resulting setting will be a select menu
      "d20": "d20",
      "2d6": "2d6",
    },
    default: "d20", // The default value for the setting
  });

  game.settings.register("swnr", "damageRoll", {
    name: "swnr.settings.damageRoll",
    hint: "swnr.settings.damageRollHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  // Set once the GM has been told about the SWN Importer module; see
  // helpers/sector-importer.mjs.
  game.settings.register("swnr", "sectorImporterSuggested", {
    name: "Sector Importer Suggested",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
  });

  // SWN Deluxe heroic rules. A feature flag: everything it switches on is in
  // helpers/heroic.mjs. Chat cards already in the log were rendered without it,
  // hence the reload.
  game.settings.register("swnr", "useHeroicDamage", {
    name: "swnr.settings.useHeroicDamage",
    hint: "swnr.settings.useHeroicDamageHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true,
  });

  //CWN Settings
  game.settings.register("swnr", "useTrauma", {
    name: "swnr.settings.useTrauma",
    hint: "swnr.settings.useTraumaHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshPreparedData,
  });

  game.settings.register("swnr", "useCWNArmor", {
    name: "swnr.settings.useCWNArmor",
    hint: "swnr.settings.useCWNArmorHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshPreparedData,
  });

  game.settings.register("swnr", "useCWNCyber", {
    name: "swnr.settings.useCWNCyber",
    hint: "swnr.settings.useCWNCyberHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: refreshPreparedData,
  });

  game.settings.register("swnr", "showAccess", {
    name: "swnr.settings.showAccess",
    hint: "swnr.settings.showAccessHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshSheets,
  });

  game.settings.register("swnr", "hideSpeciesHomeworld", {
    name: "swnr.settings.hideSpeciesHomeworld",
    hint: "swnr.settings.hideSpeciesHomeworldHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshSheets,
  });

  // game.settings.register("swnr", "search", {
  //   name: "swnr.settings.search",
  //   hint: "swnr.settings.searchHint",
  //   scope: "world",
  //   config: true,
  //   type: String,
  //   choices: {
  //     swnOnly: "Defined SWN Compendium Only",
  //     cwnOnly: "Defined CWN Compendium Only",
  //     swnCWN: "Defined SWN AND CWN Compendium",
  //     search: "Compendium with the matching type exclusively",
  //   },
  //   default: "swnOnly", // The default value for the setting
  //   onChange: (value) => {
  //     // A callback function which triggers when the setting is changed
  //   },
  // });

  //AWN Settings
  game.settings.register("swnr", "useStress", {
    name: "swnr.settings.useStress",
    hint: "swnr.settings.useStressHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshSheets,
  });

  game.settings.register("swnr", "useAWNVehicle", {
    name: "swnr.settings.useAWNVehicle",
    hint: "swnr.settings.useAWNVehicleHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshSheets,
  });

  game.settings.register("swnr", "useAWNGearCondition", {
    name: "swnr.settings.useAWNGearCondition",
    hint: "swnr.settings.useAWNGearConditionHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshSheets,
  });

  // Language Settings
  game.settings.register("swnr", "languagePresetSelector", {
    name: "swnr.settings.languagePresetSelector",
    hint: "swnr.settings.languagePresetSelectorHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      "none": "swnr.settings.languagePresets.none",
      "earth": "swnr.settings.languagePresets.earth",
      "wwn": "swnr.settings.languagePresets.wwn",
      "both": "swnr.settings.languagePresets.both"
    },
    default: "none"
  });

  game.settings.register("swnr", "availableLanguages", {
    name: "swnr.settings.availableLanguages",
    hint: "swnr.settings.availableLanguagesHint",
    scope: "world",
    config: true,
    type: String,
    default: "",
    onChange: (value) => {
      // Parse the language string for use by sheets
      const languageList = value ? value.split(",").map(lang => lang.trim()).filter(lang => lang) : [];
      // Store the parsed list for easy access
      game.settings.set("swnr", "parsedLanguageList", languageList);
    }
  });

  game.settings.register("swnr", "parsedLanguageList", {
    name: "Parsed Language List",
    scope: "world",
    config: false,
    type: Array,
    default: [],
    onChange: refreshSheets,
  });

  game.settings.register("swnr", "showTempPoolModifiers", {
    name: "swnr.settings.showTempPoolModifiers",
    hint: "swnr.settings.showTempPoolModifiersHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: refreshSheets,
  });

  game.settings.register("swnr", "defaultExtraLabel", {
    name: "swnr.settings.defaultExtraLabel",
    hint: "swnr.settings.defaultExtraLabelHint",
    scope: "world",
    config: true,
    type: String,
    default: 'Ship',
    requiresReload: true,
  });


  game.settings.register("swnr", "unskilledPenalty", {
    name: "swnr.settings.unskilledPenalty",
    hint: "swnr.settings.unskilledPenaltyHint",
    scope: "world",
    config: true,
    type: Number,
    default: -1,
    requiresReload: true,
  });

  // On by default: a table that doesn't track encumbrance can turn it off.
  game.settings.register("swnr", "encumbranceWarnings", {
    name: "swnr.settings.encumbranceWarnings",
    hint: "swnr.settings.encumbranceWarningsHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: refreshSheets,
  });

  // Combat ---------------------------------------------------------------------
  // Read by SWNCombat (documents/combat.mjs) when initiative is rolled and when
  // a round ends.
  game.settings.register("swnr", "initiativeMode", {
    name: "swnr.settings.initiativeMode",
    hint: "swnr.settings.initiativeModeHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      individual: "swnr.settings.initiativeModes.individual",
      side: "swnr.settings.initiativeModes.side",
    },
    default: "individual",
    // The modes break ties differently, so a combat under way is put in order.
    onChange: refreshCombatOrder,
  });

  game.settings.register("swnr", "initiativeReroll", {
    name: "swnr.settings.initiativeReroll",
    hint: "swnr.settings.initiativeRerollHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  // Experience -----------------------------------------------------------------
  // Read when a character changes level (helpers/level-progression.mjs), which
  // writes the XP for the next level onto the sheet; changing the setting does
  // not rewrite characters already in play.
  game.settings.register("swnr", "xpProgression", {
    name: "swnr.settings.xpProgression",
    hint: "swnr.settings.xpProgressionHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      xpFast: "swnr.settings.xpProgressions.xpFast",
      xpSlow: "swnr.settings.xpProgressions.xpSlow",
      cashFast: "swnr.settings.xpProgressions.cashFast",
      cashSlow: "swnr.settings.xpProgressions.cashSlow",
      bxFighter: "swnr.settings.xpProgressions.bxFighter",
      custom: "swnr.settings.xpProgressions.custom",
      manual: "swnr.settings.xpProgressions.manual",
    },
    default: "xpFast",
  });

  game.settings.register("swnr", "xpCustomList", {
    name: "swnr.settings.xpCustomList",
    hint: "swnr.settings.xpCustomListHint",
    scope: "world",
    config: true,
    type: String,
    default: DEFAULT_XP_CUSTOM_LIST,
  });

  // Party --------------------------------------------------------------------

  // The party's members: world actor ids, in the GM's order. Edited from the
  // party window (helpers/party.mjs), never from the settings form.
  game.settings.register("swnr", "partyMembers", {
    name: "Party Members",
    scope: "world",
    config: false,
    type: Array,
    default: [],
    // Also the sheets: an NPC shows its XP only while it is in the party.
    onChange: refreshSheets,
  });

  game.settings.register("swnr", "partyTrackerName", {
    name: "swnr.settings.partyTrackerName",
    hint: "swnr.settings.partyTrackerNameHint",
    scope: "world",
    config: true,
    type: String,
    default: "Heat",
    onChange: () => SWNPartySheet.refresh(),
  });

  // The tracker's current value, changed from the party window.
  game.settings.register("swnr", "partyTrackerValue", {
    name: "Party Tracker Value",
    scope: "world",
    config: false,
    type: Number,
    default: 0,
    onChange: () => SWNPartySheet.refresh(),
  });

  game.settings.register("swnr", "partyPlayerAccess", {
    name: "swnr.settings.partyPlayerAccess",
    hint: "swnr.settings.partyPlayerAccessHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => {
      SWNPartySheet.refresh();
      // The sidebar button comes and goes with access.
      ui.actors?.render();
    },
  });

  // Appearance ---------------------------------------------------------------

  // The theme is named on <body> and applied by the stylesheet alone
  // (helpers/theme.mjs), so a change needs no re-render.
  game.settings.register("swnr", "sheetTheme", {
    name: "swnr.settings.sheetTheme",
    hint: "swnr.settings.sheetThemeHint",
    scope: "world",
    config: true,
    type: String,
    choices: SHEET_THEMES,
    default: "default",
    onChange: applySheetTheme,
  });

  // A player's own choice, which wins over the world's.
  game.settings.register("swnr", "sheetThemeClient", {
    name: "swnr.settings.sheetThemeClient",
    hint: "swnr.settings.sheetThemeClientHint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      [USE_WORLD_THEME]: "swnr.settings.sheetThemes.world",
      ...SHEET_THEMES,
    },
    default: USE_WORLD_THEME,
    onChange: applySheetTheme,
  });

  // Whether the theme also covers the rest of Foundry: the sidebar, chat, menus.
  game.settings.register("swnr", "sheetThemeInterface", {
    name: "swnr.settings.sheetThemeInterface",
    hint: "swnr.settings.sheetThemeInterfaceHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: applySheetTheme,
  });

  // A player's own choice, which wins over the world's.
  game.settings.register("swnr", "sheetThemeInterfaceClient", {
    name: "swnr.settings.sheetThemeInterfaceClient",
    hint: "swnr.settings.sheetThemeInterfaceClientHint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      [USE_WORLD_THEME]: "swnr.settings.sheetThemes.world",
      on: "swnr.settings.sheetThemeInterfaceChoices.on",
      off: "swnr.settings.sheetThemeInterfaceChoices.off",
    },
    default: USE_WORLD_THEME,
    onChange: applySheetTheme,
  });

  // Core draws chat cards light whatever the colour scheme. This is each
  // player's own call, like the colour scheme it goes with.
  game.settings.register("swnr", "sheetThemeDarkChat", {
    name: "swnr.settings.sheetThemeDarkChat",
    hint: "swnr.settings.sheetThemeDarkChatHint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: applySheetTheme,
  });

  // Currency Settings----------------------------------------------------------
  // TO add a currency setting, you need to add:
  // Setting here
  // Setting in getGameSettings 
  // Add input to currency-settings.hbs
  // Add field to CurrencyFormModel

  game.settings.register("swnr", "baseCurrencyName", {
    name: "swnr.settings.currency.baseName",
    hint: "swnr.settings.currency.baseNameHint",
    scope: "world",
    config: false, // restrict to menu
    // type: String,
    default: "Credits",
    type: String,
    // requiresReload has no effect on a config: false setting (only the core
    // settings form prompts for it), so the change is applied live instead.
    onChange: refreshPreparedData,
  });

  game.settings.register("swnr", "baseCurrencyEnc", {
    name: "swnr.settings.currency.baseEnc",
    hint: "swnr.settings.currency.baseEncHint",
    scope: "world",
    config: false, // restrict to menu
    // type: String,
    // default: "Credits",
    type: Number,
    default: 0,        // can be used to set up the default structure
    onChange: refreshPreparedData,
  });


  for (let i = 0; i < CONFIG.SWN.maxCustomCurrencyTypes; i++) {
    game.settings.register("swnr", `customCurrencyName${i}`, {
      name: `swnr.settings.currency.customName`,
      hint: `swnr.settings.currency.customNameHint`,
      scope: "world",
      config: false, // restrict to menu
      type: String,
      default: "",
      onChange: refreshPreparedData,
    });

    game.settings.register("swnr", `customCurrencyEnc${i}`, {
      name: `swnr.settings.currency.customEnc`,
      hint: `swnr.settings.currency.customEncHint`,
      scope: "world",
      config: false, // restrict to menu
      type: Number,
      default: 0,
      onChange: refreshPreparedData,
    });

    game.settings.register("swnr", `customCurrencyConversionRate${i}`, {
      name: `swnr.settings.currency.customConversionRate`,
      hint: `swnr.settings.currency.customConversionRateHint`,
      scope: "world",
      config: false, // restrict to menu
      type: Number,
      default: 0,
      onChange: refreshPreparedData,
    });
  }
  game.settings.registerMenu("swnr", "currencySettingsMenu", {
    name: "swnr.settings.currency.title",
    label: "swnr.settings.currency.title",      // The text label used in the button
    hint: "swnr.settings.currency.titleHint",
    icon: "fas fa-bars",               // A Font Awesome icon used in the submenu button
    type: CurrencySubmenuApplicationClass,   // A FormApplication subclass, defined at the bottom.
    restricted: true                   // Restrict this submenu to gamemaster only?
  });

  // End Currency Settings----------------------------------------------------------

};

export const getGameSettings = function () {
  let settings = {
    systemMigrationVersion: game.settings.get("swnr", "systemMigrationVersion"),
    useHomebrewLuckSave: game.settings.get("swnr", "useHomebrewLuckSave"),
    useRollNPCHD: game.settings.get("swnr", "useRollNPCHD"),
    addShockMessage: game.settings.get("swnr", "addShockMessage"),
    //showTempAttrMod: game.settings.get("swnr", "showTempAttrMod"),
    attrRoll: game.settings.get("swnr", "attrRoll"),
    attackRoll: game.settings.get("swnr", "attackRoll"),
    damageRoll: game.settings.get("swnr", "damageRoll"),
    useHeroicDamage: game.settings.get("swnr", "useHeroicDamage"),
    useTrauma: game.settings.get("swnr", "useTrauma"),
    useCWNArmor: game.settings.get("swnr", "useCWNArmor"),
    useCWNCyber: game.settings.get("swnr", "useCWNCyber"),
    encumbranceWarnings: game.settings.get("swnr", "encumbranceWarnings"),
    useStress: game.settings.get("swnr", "useStress"),
    useAWNVehicle: game.settings.get("swnr", "useAWNVehicle"),
    useAWNGearCondition: game.settings.get("swnr", "useAWNGearCondition"),
    showAccess: game.settings.get("swnr", "showAccess"),
    hideSpeciesHomeworld: game.settings.get("swnr", "hideSpeciesHomeworld"),
    // search: game.settings.get("swnr", "search"),
    languagePresetSelector: game.settings.get("swnr", "languagePresetSelector"),
    availableLanguages: game.settings.get("swnr", "availableLanguages"),
    parsedLanguageList: game.settings.get("swnr", "parsedLanguageList"),
    showTempPoolModifiers: game.settings.get("swnr", "showTempPoolModifiers"),
    initiativeMode: game.settings.get("swnr", "initiativeMode"),
    initiativeReroll: game.settings.get("swnr", "initiativeReroll"),
    radiationSaves: game.settings.get("swnr", "radiationSaves"),
    currency: {
      baseCurrencyName: game.settings.get("swnr", "baseCurrencyName"),
      baseCurrencyEnc: game.settings.get("swnr", "baseCurrencyEnc"),
    }
  };
  for (let i = 0; i < CONFIG.SWN.maxCustomCurrencyTypes; i++) {
    settings.currency[`customCurrencyName${i}`] = game.settings.get("swnr", `customCurrencyName${i}`);
    settings.currency[`customCurrencyEnc${i}`] = game.settings.get("swnr", `customCurrencyEnc${i}`);
    settings.currency[`customCurrencyConversionRate${i}`] = game.settings.get("swnr", `customCurrencyConversionRate${i}`);
  }
  return settings;
};

/**
 * Add a language preset to the available languages list
 * @param {string} preset - The preset type to add
 */
export function addLanguagePreset(preset) {
  const presetLanguages = getLanguagePresetList(preset);

  if (presetLanguages.length === 0) {
    ui.notifications.warn("No languages to add from this preset.");
    return;
  }

  const currentLanguages = game.settings.get("swnr", "availableLanguages");
  const currentList = currentLanguages ? currentLanguages.split(",").map(lang => lang.trim()).filter(lang => lang) : [];

  // Add new languages (avoiding duplicates)
  const newLanguages = presetLanguages.filter(lang => !currentList.includes(lang));

  if (newLanguages.length === 0) {
    ui.notifications.info("All languages from this preset are already in your list.");
    return;
  }

  const updatedList = [...currentList, ...newLanguages];
  const languageString = updatedList.join(", ");

  game.settings.set("swnr", "availableLanguages", languageString);
  ui.notifications.info(`Added ${newLanguages.length} language(s): ${newLanguages.join(", ")}`);
}

/**
 * For more information about FormApplications, see:
 * https://foundryvtt.wiki/en/development/guides/understanding-form-applications
 * https://foundryvtt.wiki/en/development/guides/applicationV2-conversion-guide
 * https://foundryvtt.wiki/en/development/guides/converting-to-appv2
 */

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { fields } = foundry.data;

export class CurrencyFormModel extends foundry.abstract.DataModel {
  static defineSchema() {
    const schema = {
      baseCurrencyName: new fields.StringField({ label: "swnr.settings.currency.baseName", hint: "swnr.settings.currency.baseNameHint", required: true }),
      baseCurrencyEnc: new foundry.data.fields.NumberField({
        label: "swnr.settings.currency.baseEnc",
        hint: "swnr.settings.currency.baseEncHint",
        min: 0, max: 100, step: 1,
        initial: 0, nullable: false
      }),
      // 5 custom currencies
      customCurrencyName0: new fields.StringField({ label: `swnr.settings.currency.customName`, hint: `swnr.settings.currency.customNameHint`, required: false }),
      customCurrencyEnc0: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customEnc`, hint: `swnr.settings.currency.customEncHint`, min: 0, max: 100, step: 1, initial: 0, nullable: false }),
      customCurrencyConversionRate0: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customConversionRate`, hint: `swnr.settings.currency.customConversionRateHint`, min: -100, max: 100, step: 1, initial: 10, nullable: false }),
      customCurrencyName1: new fields.StringField({ label: `swnr.settings.currency.customName`, hint: `swnr.settings.currency.customNameHint`, required: false }),
      customCurrencyEnc1: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customEnc`, hint: `swnr.settings.currency.customEncHint`, min: 0, max: 100, step: 1, initial: 0, nullable: false }),
      customCurrencyConversionRate1: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customConversionRate`, hint: `swnr.settings.currency.customConversionRateHint`, min: -100, max: 100, step: 1, initial: 10, nullable: false }),
      customCurrencyName2: new fields.StringField({ label: `swnr.settings.currency.customName`, hint: `swnr.settings.currency.customNameHint`, required: false }),
      customCurrencyEnc2: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customEnc`, hint: `swnr.settings.currency.customEncHint`, min: 0, max: 100, step: 1, initial: 0, nullable: false }),
      customCurrencyConversionRate2: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customConversionRate`, hint: `swnr.settings.currency.customConversionRateHint`, min: -100, max: 100, step: 1, initial: 10, nullable: false }),
      customCurrencyName3: new fields.StringField({ label: `swnr.settings.currency.customName`, hint: `swnr.settings.currency.customNameHint`, required: false }),
      customCurrencyEnc3: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customEnc`, hint: `swnr.settings.currency.customEncHint`, min: 0, max: 100, step: 1, initial: 0, nullable: false }),
      customCurrencyConversionRate3: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customConversionRate`, hint: `swnr.settings.currency.customConversionRateHint`, min: -100, max: 100, step: 1, initial: 10, nullable: false }),
      customCurrencyName4: new fields.StringField({ label: `swnr.settings.currency.customName`, hint: `swnr.settings.currency.customNameHint`, required: false }),
      customCurrencyEnc4: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customEnc`, hint: `swnr.settings.currency.customEncHint`, min: 0, max: 100, step: 1, initial: 0, nullable: false }),
      customCurrencyConversionRate4: new foundry.data.fields.NumberField({ label: `swnr.settings.currency.customConversionRate`, hint: `swnr.settings.currency.customConversionRateHint`, min: -100, max: 100, step: 1, initial: 10, nullable: false }),
    };

    return schema;
  }
}

class CurrencySubmenuApplicationClass extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "currency-settings-form",
    form: {
      handler: CurrencySubmenuApplicationClass.#onSubmit,
      closeOnSubmit: true,
      submitOnChange: false,
      // closeOnSubmit: true
    },
    position: {
      width: 640,
      height: "auto",
    },
    tag: "form", // The default is "div"
    window: {
      icon: "fas fa-gear", // You can now add an icon to the header
      contentClasses: ["standard-form"],
      title: "swnr.settings.currency.title"
    },
    classes: ['swnr', 'settings-form', 'currency-settings'],

  }

  constructor(data = {}, options = {}) {
    super(options);
    this.model = new CurrencyFormModel(data);  // holds values, validates, etc.
  }

  static PARTS = {
    form: {
      template: "systems/swnr/templates/dialogs/currency-settings.hbs"
    },
    footer: {
      template: "templates/generic/form-footer.hbs",
    },
  }

  _onRender(context, options) {
    super._onRender(context, options);
    this.element.querySelector("select[name=loadPreset]").addEventListener("change", this._onLoadPresetChange.bind(this));
  }
  async _onLoadPresetChange(event) {
    event.preventDefault();
    const value = event.target.value;
    if (value === "none") {
      return;
    }
    const confirmed = await Dialog.confirm({
      title: "Confirm Delete",
      content: `<p>Are you sure you want to load presets for currency? Existing currency settings will be overwritten and there is no undo.</p>`,
      yes: () => true,
      no: () => false,
      defaultYes: false
    });
    if (!confirmed) {
      event.target.value = "none";
      return;
    }
    // - Set the base currency name and encumbrance
    if (value === "swn") {
      game.settings.set("swnr", "baseCurrencyName", "Credits");
      game.settings.set("swnr", "baseCurrencyEnc", 0);
      game.settings.set("swnr", "customCurrencyName0", "");
      game.settings.set("swnr", "customCurrencyName1", "");
      game.settings.set("swnr", "customCurrencyName2", "");
      game.settings.set("swnr", "customCurrencyName3", "");
      game.settings.set("swnr", "customCurrencyName4", "");
    } else if (value === "cwn") {
      game.settings.set("swnr", "baseCurrencyName", "Dollars");
      game.settings.set("swnr", "baseCurrencyEnc", 0);
      game.settings.set("swnr", "customCurrencyName0", "");
      game.settings.set("swnr", "customCurrencyName1", "");
      game.settings.set("swnr", "customCurrencyName2", "");
      game.settings.set("swnr", "customCurrencyName3", "");
      game.settings.set("swnr", "customCurrencyName4", "");
    } else if (value === "awn") {
      game.settings.set("swnr", "baseCurrencyName", "Gold Escudo");
      game.settings.set("swnr", "baseCurrencyEnc", 100);
      game.settings.set("swnr", "customCurrencyName0", "Silver Peso");
      game.settings.set("swnr", "customCurrencyEnc0", 100);
      game.settings.set("swnr", "customCurrencyConversionRate0", 10);
      game.settings.set("swnr", "customCurrencyName1", "Mandate Credit");
      game.settings.set("swnr", "customCurrencyEnc1", 100);
      game.settings.set("swnr", "customCurrencyConversionRate1", 10);
      game.settings.set("swnr", "customCurrencyName2", "Ration");
      game.settings.set("swnr", "customCurrencyEnc2", 1);
      game.settings.set("swnr", "customCurrencyConversionRate2", 10);
      game.settings.set("swnr", "customCurrencyName3", "");
      game.settings.set("swnr", "customCurrencyName4", "");
    } else if (value === "wwn") {
      game.settings.set("swnr", "baseCurrencyName", "Silver");
      game.settings.set("swnr", "baseCurrencyEnc", 100);
      game.settings.set("swnr", "customCurrencyName0", "Gold");
      game.settings.set("swnr", "customCurrencyEnc0", 100);
      game.settings.set("swnr", "customCurrencyConversionRate0", -10);
      game.settings.set("swnr", "customCurrencyName1", "Copper");
      game.settings.set("swnr", "customCurrencyEnc1", 100);
      game.settings.set("swnr", "customCurrencyConversionRate1", 0);
      game.settings.set("swnr", "customCurrencyName2", "");
      game.settings.set("swnr", "customCurrencyName3", "");
      game.settings.set("swnr", "customCurrencyName4", "");
    } else if (value === "ose") {
      game.settings.set("swnr", "baseCurrencyName", "Gold");
      game.settings.set("swnr", "baseCurrencyEnc", 100);
      game.settings.set("swnr", "customCurrencyName0", "Silver");
      game.settings.set("swnr", "customCurrencyEnc0", 100);
      game.settings.set("swnr", "customCurrencyConversionRate0", 10);
      game.settings.set("swnr", "customCurrencyName1", "Copper");
      game.settings.set("swnr", "customCurrencyEnc1", 100);
      game.settings.set("swnr", "customCurrencyConversionRate1", 100);
      game.settings.set("swnr", "customCurrencyName2", "Platinum");
      game.settings.set("swnr", "customCurrencyEnc2", 100);
      game.settings.set("swnr", "customCurrencyConversionRate2", -5);
      game.settings.set("swnr", "customCurrencyName3", "Electrum");
      game.settings.set("swnr", "customCurrencyEnc3", 100);
      game.settings.set("swnr", "customCurrencyConversionRate3", 2);
      game.settings.set("swnr", "customCurrencyName4", "");
    }
    foundry.utils.debouncedReload();        
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    // context.baseCurrencyName = game.settings.get("swnr", "baseCurrencyName");
    context.settings = getGameSettings();
    // For formInput and formFields helpers
    // Necessary for formInput and formFields helpers
    context.fields = this.model.schema.fields;

    context.buttons = [
      { type: "submit", icon: "fa-solid fa-save", label: "Save" },
      { type: "cancel", icon: "fa-solid fa-circle-x", label: "Cancel" }
    ];
    return context;
  }

  // _updateObject(event, formData) {
  //   const data = expandObject(formData);
  //   game.settings.set('swnr', 'baseCurrencyName', data);
  // }

  static async #onSubmit(event, form, formData) {
    if (event.type === "submit") {
      const settings = foundry.utils.expandObject(formData.object);
      for (const [key, value] of Object.entries(settings)) {
        if (key !== "submit" && key !== "cancel" && key !== "loadPreset") {
          await game.settings.set("swnr", key, value);
        }
      }
    }
  }
}