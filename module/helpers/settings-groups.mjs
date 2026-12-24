import { COLOR_SCHEME_KEYS, addColorSchemeRows } from "./color-scheme-settings.mjs";

/**
 * Group the system's tab of the core Configure Settings window into labelled
 * sections. Core lists a system's settings flat, in registration order; this
 * moves each row into a fieldset after the window renders, so registration order
 * no longer matters.
 *
 * To place a new setting, add its key to a group below. A setting that is in no
 * group lands in "Other" at the end, so nothing goes missing.
 */
export const SETTING_GROUPS = [
  {
    // First, so the Game Rules Preset is the first thing a GM setting up sees.
    legend: "swnr.settings.groups.setup",
    keys: ["rulesPresetMenu", "whatsNewMenu"],
  },
  {
    legend: "swnr.settings.groups.world",
    keys: [
      "currencySettingsMenu",
      "useHomebrewLuckSave",
      "languagePresetSelector",
      "availableLanguages",
      "defaultExtraLabel",
      "hideSpeciesHomeworld",
      "showTempPoolModifiers",
    ],
  },
  {
    legend: "swnr.settings.groups.rules",
    keys: [
      "xpProgression",
      "xpCustomList",
      "edgeLevels",
      "focusLevels",
      "useHeroicDamage",
      "useTrauma",
      "useCWNArmor",
      "useCWNCyber",
      "showAccess",
      "useStress",
      "useAWNVehicle",
      "useAWNGearCondition",
      "unskilledPenalty",
      "encumbranceWarnings",
      "useRollNPCHD",
      "attrRoll",
    ],
  },
  {
    legend: "swnr.settings.groups.lethality",
    keys: ["majorInjuries", "glassPCs", "hitPointRule", "radiationSaves", "radMutation"],
  },
  {
    legend: "swnr.settings.groups.combat",
    keys: ["initiativeMode", "initiativeReroll"],
  },
  {
    legend: "swnr.settings.groups.attack",
    keys: ["attackRoll", "damageRoll", "addShockMessage", "npcShockNeedsWeaponShock", "attackOutcomesGMOnly"],
  },
  {
    legend: "swnr.settings.groups.party",
    keys: ["partyTrackerName", "partyPlayerAccess"],
  },
  {
    legend: "swnr.settings.groups.appearance",
    keys: [
      "sheetTheme",
      "sheetThemeClient",
      "sheetThemeInterface",
      "sheetThemeInterfaceClient",
      // Not settings of the system: Foundry's own colour schemes, which the themes
      // follow (helpers/color-scheme-settings.mjs).
      ...COLOR_SCHEME_KEYS,
      "sheetThemeDarkChat",
    ],
  },
];

/**
 * The form row for one setting or menu in the settings window.
 * @param {HTMLElement} root
 * @param {string} id  "swnr.key"
 * @returns {HTMLElement|null}
 */
function findRow(root, id) {
  const control = root.querySelector(`[name="${id}"], button[data-key="${id}"]`);
  return control?.closest(".form-group") ?? null;
}

/**
 * renderSettingsConfig listener.
 * @param {foundry.applications.settings.SettingsConfig} _app
 * @param {HTMLElement|jQuery} html
 */
export function groupSystemSettings(_app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const section = root?.querySelector(`section[data-category="system"]`);
  if (!section || section.querySelector(".swnr-settings-group")) return;

  // Before grouping, so the rows are placed like any other.
  addColorSchemeRows(section);

  const ns = game.system.id;
  const fieldsets = [];
  const makeGroup = (legend) => {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "swnr-settings-group";
    const title = document.createElement("legend");
    title.textContent = game.i18n.localize(legend);
    fieldset.append(title);
    fieldsets.push(fieldset);
    return fieldset;
  };

  for (const group of SETTING_GROUPS) {
    const rows = group.keys.map((key) => findRow(section, `${ns}.${key}`)).filter(Boolean);
    if (!rows.length) continue;
    makeGroup(group.legend).append(...rows);
  }

  // Whatever is left: settings not yet given a group, or added by a module into
  // the system's namespace.
  const leftovers = [...section.querySelectorAll(":scope > .form-group")];
  if (leftovers.length) makeGroup("swnr.settings.groups.other").append(...leftovers);

  section.prepend(...fieldsets);
}
