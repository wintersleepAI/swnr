// Import document classes.
import { SWNActor } from './documents/actor.mjs';
import { SWNItem } from './documents/item.mjs';
import { SWNTokenDocument } from './documents/token.mjs';
import { SWNCombat, SWNCombatant, registerCombatQueries } from './documents/combat.mjs';
import { SWNActiveEffect, registerActiveEffect } from './documents/active-effect.mjs';
// Import sheet classes.
import { SWNActorSheet } from './sheets/actor-sheet.mjs';
import { SWNItemSheet } from './sheets/item-sheet.mjs';
import { SWNVehicleSheet } from './sheets/vehicle-sheet.mjs';
import { SWNCyberdeckSheet } from './sheets/cyberdeck-sheet.mjs';
import { SWNFactionSheet } from './sheets/faction-sheet.mjs';
import { registerActiveEffectConfig } from './sheets/active-effect-config.mjs';
import { SWNPartySheet } from './apps/party-sheet.mjs';

// Import helper/utility classes and constants.
import { SWN } from './helpers/config.mjs';
import { registerSettings, addLanguagePreset } from './helpers/register-settings.mjs';
import { groupSystemSettings } from './helpers/settings-groups.mjs';
import { applySheetTheme, registerSheetTheme } from './helpers/theme.mjs';
import { previewXpSettings } from './helpers/level-progression.mjs';
import { registerHandlebarHelpers } from './helpers/handlebar.mjs';
import { chatListeners, welcomeMessage, addChatMessageContextOptions, registerAttackQueries } from './helpers/chat.mjs';
import { registerTotalDefense } from './helpers/total-defense.mjs';
import * as refreshHelpers from './helpers/refresh-helpers.mjs';
import * as refreshOrchestrator from './helpers/refresh-orchestrator.mjs';
import { addActorImportButton, importActorFromJSON } from './helpers/actor-import.mjs';
import { suggestSectorImporter } from './helpers/sector-importer.mjs';
import { maybeShowWhatsNew, openWhatsNew } from './apps/whats-new.mjs';
import { RulesPresetApp } from './apps/rules-preset.mjs';
import { CharacterBuilder } from './apps/character-builder.mjs';
import * as builderRegistry from './helpers/builder/registry.mjs';
import { registerBuiltInGames } from './helpers/builder/games.mjs';
import { registerBuiltInSteps } from './helpers/builder/steps.mjs';
import { getLanguagePresetList } from './helpers/rules-presets.mjs';
import * as party from './helpers/party.mjs';
import * as radiation from './helpers/radiation.mjs';

// Import dialog classes

// Import DataModel classes
import * as models from './data/_module.mjs';

// Import migrations
import * as migrations from './migration.mjs';

/* -------------------------------------------- */
/*  Init Hook                                   */
/* -------------------------------------------- */

// Add key classes to the global scope so they can be more easily used
// by downstream developers
globalThis.swnr = {
  documents: {
    SWNActor,
    SWNItem,
    SWNTokenDocument,
    SWNCombat,
    SWNCombatant,
    SWNActiveEffect,
  },
  applications: {
    SWNActorSheet,
    SWNItemSheet,
    SWNPartySheet,
    CharacterBuilder,
  },
  // The Character Builder: `open(actor)`, and the games and steps a module can
  // add to. See docs/character-builder.md.
  characterBuilder: {
    open: (actor) => CharacterBuilder.open(actor),
    registerGame: builderRegistry.registerGame,
    extendGame: builderRegistry.extendGame,
    getGame: builderRegistry.getGame,
    listGames: builderRegistry.listGames,
    registerStep: builderRegistry.registerStep,
    unregisterStep: builderRegistry.unregisterStep,
    listSteps: builderRegistry.listSteps,
  },
  // The summary of the release, shown once per user (apps/whats-new.mjs).
  whatsNew: () => openWhatsNew(),
  // The Game Rules Preset window (helpers/rules-presets.mjs), for the GM.
  rulesPreset: () => new RulesPresetApp().render({ force: true }),
  // The party: members, awards, and `swnr.party.open()` for a macro.
  party: {
    ...party,
    open: () => SWNPartySheet.open(),
  },
  utils: {
    rollItemMacro,
    importActorFromJSON,
    ...refreshHelpers,
    ...refreshOrchestrator,
  },
  // Global refresh functions
  refreshScene: () => refreshOrchestrator.refreshMany({ cadence: 'scene' }),
  refreshDay: () => refreshOrchestrator.refreshMany({ cadence: 'day' }),
  getRefreshStatus: refreshHelpers.getRefreshStatus,
  // A radiation save (AWN p. 55) for the selected tokens, for a macro;
  // `radiationSave(actor)` rolls one for an actor.
  radiationSave: (actor, options) => (actor
    ? radiation.rollRadiationSave(actor, options)
    : radiation.radiationSaveForSelected(options)),
  // Add a sheet theme from a module or world script. See docs/sheet-themes.md.
  registerSheetTheme,
  models,
};

// Before any hook, so a module's init can already change or add to them.
registerBuiltInGames();
registerBuiltInSteps();

Hooks.once('init', function () {
  // Add custom constants for configuration.
  CONFIG.SWN = SWN;

  // Initialize power usage mutex system
  CONFIG.SWN.poolMutex = new Map();
  CONFIG.SWN.poolResourceNames = ["Effort", "Slots", "Points", "Strain", "Uses"];

  registerSettings();
  // Before any window renders, so none opens in the default look and then changes.
  applySheetTheme();

  /**
   * Set an initiative formula for the system. A fallback: SWNCombatant asks the
   * actor for its roll, and SWNCombat rolls for a whole side when the world uses
   * side initiative.
   * @type {String}
   */
  CONFIG.Combat.initiative = {
    formula: '1d8 + @stats.dex.mod',
    decimals: 2,
  };
  CONFIG.Combat.documentClass = SWNCombat;
  CONFIG.Combatant.documentClass = SWNCombatant;
  registerCombatQueries();
  registerAttackQueries();
  registerTotalDefense();

  // Define custom Document and DataModel classes
  CONFIG.Actor.documentClass = SWNActor;

  // Note that you don't need to declare a DataModel
  // for the base actor/item classes - they are included
  // with the Character/NPC as part of super.defineSchema()
  CONFIG.Actor.dataModels = {
    character: models.SWNCharacter,
    npc: models.SWNNPC,
    ship: models.SWNShip,
    mech: models.SWNMech,
    drone: models.SWNDrone,
    cyberdeck: models.SWNCyberdeck,
    faction: models.SWNFaction,
    vehicle: models.SWNVehicle
  };
  CONFIG.Item.documentClass = SWNItem;
  CONFIG.Token.documentClass = SWNTokenDocument;
  CONFIG.Item.dataModels = {
    item: models.SWNItemItem,
    feature: models.SWNFeature,
    power: models.SWNPower,
    skill: models.SWNSkill,
    armor: models.SWNArmor,
    weapon: models.SWNWeapon,
    cyberware: models.SWNCyberware,
    program: models.SWNProgram,
    asset: models.SWNAsset,
    power: models.SWNPower,
    shipWeapon: models.SWNShipWeapon,
    shipFitting: models.SWNShipFitting,
    shipDefense: models.SWNShipDefense
  };

  // Active Effects are never copied to the Actor,
  // but will still apply to the Actor from within the Item
  // if the transfer property on the Active Effect is true.
  CONFIG.ActiveEffect.legacyTransferral = false;
  // Suppression by item state, skill ranks and (on v13) formulas in change
  // values. See documents/active-effect.mjs.
  registerActiveEffect();

  // Register sheet application classes.
  // The bare Actors/Items/ActorSheet/ItemSheet globals are deprecated since v13
  // and removed in v15; resolve them from their namespaces instead.
  const { Actors, Items } = foundry.documents.collections;
  const { ActorSheet, ItemSheet } = foundry.appv1.sheets;

  Actors.unregisterSheet('core', ActorSheet);
  Actors.registerSheet('swnr', SWNActorSheet, {
    makeDefault: true,
    label: 'SWN.SheetLabels.Actor',
    types: ['character', 'npc'],
  });
  Actors.registerSheet('swnr', SWNVehicleSheet, {
    makeDefault: true,
    label: 'SWN.SheetLabels.Vehicle',
    types: ['ship', 'mech', 'drone', 'vehicle'],
  });
  Actors.registerSheet('swnr', SWNCyberdeckSheet, {
    makeDefault: true,
    label: 'SWN.SheetLabels.Cyberdeck',
    types: ['cyberdeck']
  });
  Actors.registerSheet('swnr', SWNFactionSheet, {
    makeDefault: true,
    label: 'SWN.SheetLabels.Faction',
    types: ['faction']
  });
  Items.unregisterSheet('core', ItemSheet);
  Items.registerSheet('swnr', SWNItemSheet, {
    makeDefault: true,
    label: 'SWN.SheetLabels.Item',
  });
  registerActiveEffectConfig();
});

/* -------------------------------------------- */
/*  Handlebars Helpers                          */
/* -------------------------------------------- */

// If you need to add Handlebars helpers, here is a useful example:
Handlebars.registerHelper('toLowerCase', function (str) {
  return str.toLowerCase();
});

registerHandlebarHelpers();

/**
 * Initialize language settings on first load
 */
function initializeLanguageSettings() {
  const availableLanguages = game.settings.get("swnr", "availableLanguages");
  
  // Only initialize if no languages are currently set
  if (!availableLanguages || availableLanguages.trim() === "") {
    const presetValue = game.settings.get("swnr", "languagePresetSelector");
    
    // Set initial languages from preset
    const presetLanguages = getLanguagePresetList(presetValue);
    const languageString = presetLanguages.join(", ");
    game.settings.set("swnr", "availableLanguages", languageString);
  } else {
    // Parse existing languages to ensure the parsed list is up to date
    const languageList = availableLanguages.split(",").map(lang => lang.trim()).filter(lang => lang);
    game.settings.set("swnr", "parsedLanguageList", languageList);
  }
}

/* -------------------------------------------- */
/*  Ready Hook                                  */
/* -------------------------------------------- */

Hooks.once('ready', async function () {
  // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
  Hooks.on('hotbarDrop', (_bar, data, slot) => {

    if (data.type === 'Item' && (data.uuid?.includes('Actor.') || data.uuid?.includes('Token.'))) {
      createDocMacro(data, slot);
      return false;
    }

    return true;
  });

  // Every user, GM or player, until they tick "Don't show this again". Not
  // awaited and never fatal.
  maybeShowWhatsNew().catch((err) => console.warn("SWNR | What's New window failed", err));

  if (!game.user.isGM) {
    return;
  }

  // Initialize language settings on first load
  initializeLanguageSettings();

  // Tell the GM, once per world, about the separate sector importer module.
  // Not awaited and never fatal: it is a courtesy note, not part of start-up.
  suggestSectorImporter().catch((err) => console.warn("SWNR | Sector importer note failed", err));

  // Migration runs last: it awaits, and nothing above should wait on it.
  const storedVersion = game.settings.get('swnr', 'systemMigrationVersion');
  const currentVersion = game.system.version;

  // If there's no stored version, set it to the current system version (and don't migrate)
  if (!storedVersion) {
    return game.settings.set('swnr', 'systemMigrationVersion', currentVersion);
  }

  // If the stored version doesn't match the current system version, run migration
  if (storedVersion !== currentVersion) {
    welcomeMessage();
    try {
      // migrateWorld stores the new version itself, and only on success -- writing it
      // here as well would mark a failed migration complete and stop it retrying.
      await migrations.migrateWorld(storedVersion);
    } catch (err) {
      // migrateWorld has already notified the GM and left systemMigrationVersion
      // untouched, so the migration is retried on the next load.
      console.error('SWNR | World migration failed', err);
    }
  }
});

/* -------------------------------------------- */
/*  Actor Import                                */
/* -------------------------------------------- */

Hooks.on('renderActorDirectory', addActorImportButton);

/* -------------------------------------------- */
/*  Party Window                                */
/* -------------------------------------------- */

Hooks.on('renderActorDirectory', (app, html) => SWNPartySheet.addDirectoryButton(app, html));

/* -------------------------------------------- */
/*  Settings Enhancement Hook                   */
/* -------------------------------------------- */

Hooks.on('renderSettingsConfig', groupSystemSettings);
Hooks.on('renderSettingsConfig', previewXpSettings);

Hooks.on('renderSettingsConfig', (app, html, data) => {
  // Add a delay to ensure DOM is fully rendered
  setTimeout(() => {
    // The html parameter might be a jQuery object or array, try different approaches
    let htmlElement;
    
    if (html.jquery) {
      // jQuery object
      htmlElement = html[0];
    } else if (html instanceof Array && html.length > 0) {
      // Array of elements
      htmlElement = html[0];
    } else if (html instanceof HTMLElement) {
      // Direct HTML element
      htmlElement = html;
    } else {
      // Try to find the settings form in the document
      htmlElement = document.querySelector('#client-settings form') || 
                   document.querySelector('form') ||
                   document;
    }
    
    // If we got a button or other wrong element, try to find the form
    if (htmlElement && htmlElement.tagName !== 'FORM') {
      const form = document.querySelector('#client-settings form') || 
                   document.querySelector('form.flexcol') ||
                   document.querySelector('.settings-config form');
      if (form) {
        htmlElement = form;
      }
    }
    
    // Try to find our specific field
    let languagePresetField = htmlElement.querySelector('select[name="swnr.languagePresetSelector"]');
    
    // If not found, try alternative selectors
    if (!languagePresetField) {
      languagePresetField = htmlElement.querySelector('select[data-setting="swnr.languagePresetSelector"]');
    }
    
    if (!languagePresetField) {
      // Try to find by looking for the setting section
      const settingDivs = htmlElement.querySelectorAll('.form-group');
      for (const div of settingDivs) {
        const label = div.querySelector('label');
        if (label && label.textContent.includes('Add Language Preset')) {
          languagePresetField = div.querySelector('select');
          break;
        }
      }
    }
    
    if (languagePresetField) {
      console.log("Found language preset field, adding button");
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'add-preset-btn';
      button.style.marginLeft = '5px';
      button.style.padding = '2px 8px';
      button.innerHTML = '<i class="fas fa-plus"></i> Add Preset';
      
      button.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        
        // Prevent double-clicks
        if (button.disabled) return;
        button.disabled = true;
        
        const selectedPreset = languagePresetField.value;
        
        if (selectedPreset && selectedPreset !== 'none') {
          // Call addLanguagePreset and wait for it to complete
          addLanguagePreset(selectedPreset);
          
          // Wait a moment for the setting to be saved, then update the field
          setTimeout(() => {
            const availableLanguagesField = htmlElement.querySelector('input[name="swnr.availableLanguages"]') ||
                                            htmlElement.querySelector('input[data-setting="swnr.availableLanguages"]');
            
            if (availableLanguagesField) {
              const currentValue = game.settings.get("swnr", "availableLanguages");
              availableLanguagesField.value = currentValue;
              
              // Trigger input event to ensure Foundry recognizes the change
              availableLanguagesField.dispatchEvent(new Event('input', { bubbles: true }));
              availableLanguagesField.dispatchEvent(new Event('change', { bubbles: true }));
            }
            
            // Re-enable button
            button.disabled = false;
          }, 100);
        } else {
          ui.notifications.warn("Please select a preset other than 'None' to add languages.");
          button.disabled = false;
        }
      });
      
      languagePresetField.parentNode.insertBefore(button, languagePresetField.nextSibling);
      console.log("Button added to settings");
    } else {
      console.log("Language preset field still not found after all attempts");
    }
  }, 200); // Increased delay
});

/* -------------------------------------------- */
/* Chat Listeners                               */
/* -------------------------------------------- */

// renderChatMessage is deprecated since v13 and removed in v15. Its replacement
// passes an HTMLElement where the old hook passed jQuery, so wrap it at the
// boundary: chatListeners() and its helpers are still jQuery-based, and porting
// them to native DOM is tracked separately from this compatibility pass.
Hooks.on("renderChatMessageHTML", (message, html, _data) =>
  chatListeners(message, $(html))
);

Hooks.on("getChatMessageContextOptions", addChatMessageContextOptions);

/* -------------------------------------------- */
/* Other Hooks                                */
/* -------------------------------------------- */
Hooks.on("createToken", (document, _options, userId) => {
  if (game.settings.get("swnr", "useRollNPCHD")) {
    if (game.user?.isGM && game.userId === userId) {
      if (document.actor?.type == "npc") {
        document.actor.system.rollHitDice(false);
      }
    }
  }
});



/* -------------------------------------------- */
/*  Hotbar Macros                               */
/* -------------------------------------------- */

/**
 * Create a Macro from an Item drop.
 * Get an existing item macro if one exists, otherwise create a new one.
 * @param {Object} data     The dropped data
 * @param {number} slot     The hotbar slot to use
 * @returns {Promise}
 */
async function createDocMacro(data, slot) {
  // First, determine if this is a valid owned item.
  if (data.type !== 'Item') return;
  if (!data.uuid.includes('Actor.') && !data.uuid.includes('Token.')) {
    return ui.notifications.warn(
      'You can only create macro buttons for owned Items'
    );
  }
  // If it is, retrieve it based on the uuid.
  const item = await Item.fromDropData(data);

  // Create the macro command using the uuid.
  const command = `swnr.utils.rollItemMacro("${data.uuid}");`;
  let macro = game.macros.find(
    (m) => m.name === item.name && m.command === command
  );
  if (!macro) {
    macro = await Macro.create({
      name: item.name,
      type: 'script',
      img: item.img,
      command: command,
      flags: { 'swnr.itemMacro': true },
    });
  }
  game.user.assignHotbarMacro(macro, slot);
  return false;
}

/* -------------------------------------------- */
/*  Pool Refresh Hook Integration               */
/* -------------------------------------------- */

// Combat end - trigger scene refresh
Hooks.on("deleteCombat", async (combat, options, userId) => {
  if (game.user.isGM && combat.scene === canvas.scene) {
    console.log("[SWN Refresh] Combat ended, triggering scene refresh");
    await globalThis.swnr.refreshScene();
  }
});


// Daily refresh on new day (time-based if available)
Hooks.on("swnr.newDay", async () => {
  if (game.user.isGM) {
    console.log("[SWN Refresh] New day triggered");
    await globalThis.swnr.refreshDay();
  }
});

// Integration with Simple Calendar module if available
Hooks.on("swnr.timeAdvanced", async (advancement) => {
  if (game.user.isGM && advancement.days > 0) {
    console.log("[SWN Refresh] Time advanced by days, triggering refresh");
    await globalThis.swnr.refreshDay();
  }
});

/**
 * Create a Macro from an Item drop.
 * Get an existing item macro if one exists, otherwise create a new one.
 * @param {string} itemUuid
 */
function rollItemMacro(itemUuid) {
  // Reconstruct the drop data so that we can load the item.
  const dropData = {
    type: 'Item',
    uuid: itemUuid,
  };
  // Load the item from the uuid.
  Item.fromDropData(dropData).then((item) => {
    // Determine if the item loaded and if it's an owned item.
    if (!item || !item.parent) {
      const itemName = item?.name ?? itemUuid;
      return ui.notifications.warn(
        `Could not find item ${itemName}. You may need to delete and recreate this macro.`
      );
    }

    // Trigger the item roll
    item.roll();
  });
}
