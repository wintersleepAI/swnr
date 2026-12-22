/**
 * Presets that set a world up for one of the four games, and the currency and
 * language presets they share with the rest of the settings.
 *
 * The Game Rules Preset window (apps/rules-preset.mjs) is the only caller of
 * planPreset/applyPreset. The currency menu uses applyCurrencyPreset, and the
 * language setting addLanguagePreset.
 *
 * A new rules setting that differs between the games belongs in RULES_PRESETS:
 * in `core` when the book makes it part of the game, in `optional` when the book
 * calls it optional or it is a house rule the GM should be reminded of.
 */

/* -------------------------------------------- */
/*  Languages                                   */
/* -------------------------------------------- */

const LANGUAGE_PRESETS = {
  earth: [
    "English", "Mandarin Chinese", "Hindi", "Spanish", "French",
    "Standard Arabic", "Bengali", "Portuguese", "Russian", "Japanese",
  ],
  wwn: [
    "Trade Cant", "Old Vothian", "Brass Speech", "Emedian",
    "Thurian", "Anak Speech", "Predecessant", "Preterite",
  ],
};

/**
 * The languages of a language preset.
 * @param {string} preset  "none", "earth", "wwn" or "both"
 * @returns {string[]}
 */
export function getLanguagePresetList(preset) {
  if (preset === "both") return [...LANGUAGE_PRESETS.earth, ...LANGUAGE_PRESETS.wwn];
  return [...(LANGUAGE_PRESETS[preset] ?? [])];
}

/** The world's Available Languages setting as a list. */
function currentLanguages() {
  const value = game.settings.get("swnr", "availableLanguages");
  return value ? value.split(",").map((lang) => lang.trim()).filter(Boolean) : [];
}

/**
 * Add a language preset to the available languages. Languages already listed
 * stay; none are removed.
 * @param {string} preset
 * @param {object} [options]
 * @param {boolean} [options.notify=true]  Report what was added.
 * @returns {Promise<string[]>} The languages added.
 */
export async function addLanguagePreset(preset, { notify = true } = {}) {
  const presetLanguages = getLanguagePresetList(preset);
  if (!presetLanguages.length) {
    if (notify) ui.notifications.warn("No languages to add from this preset.");
    return [];
  }
  const currentList = currentLanguages();
  const newLanguages = presetLanguages.filter((lang) => !currentList.includes(lang));
  if (!newLanguages.length) {
    if (notify) ui.notifications.info("All languages from this preset are already in your list.");
    return [];
  }
  await game.settings.set("swnr", "availableLanguages", [...currentList, ...newLanguages].join(", "));
  if (notify) ui.notifications.info(`Added ${newLanguages.length} language(s): ${newLanguages.join(", ")}`);
  return newLanguages;
}

/* -------------------------------------------- */
/*  Currency                                    */
/* -------------------------------------------- */

/**
 * Currency presets. A custom slot not listed has its name cleared, which hides
 * it; its weight and rate are left as they were.
 */
export const CURRENCY_PRESETS = {
  swn: { label: "SWN (Base is Credits only)", base: { name: "Credits", enc: 0 }, custom: [] },
  cwn: { label: "CWN (Base is Dollars only)", base: { name: "Dollars", enc: 0 }, custom: [] },
  awn: {
    label: "AWN Zone (Gold Escudo, Silver Peso, Mandate Credit, Ration)",
    base: { name: "Gold Escudo", enc: 100 },
    custom: [
      { name: "Silver Peso", enc: 100, rate: 10 },
      { name: "Mandate Credit", enc: 100, rate: 10 },
      { name: "Ration", enc: 1, rate: 10 },
    ],
  },
  wwn: {
    label: "WWN (Silver Standard with Gold and Copper)",
    base: { name: "Silver", enc: 100 },
    custom: [
      { name: "Gold", enc: 100, rate: -10 },
      { name: "Copper", enc: 100, rate: 0 },
    ],
  },
  ose: {
    label: "OSE (Gold Standard, Platinum, Silver, Copper, and Electrum)",
    base: { name: "Gold", enc: 100 },
    custom: [
      { name: "Silver", enc: 100, rate: 10 },
      { name: "Copper", enc: 100, rate: 100 },
      { name: "Platinum", enc: 100, rate: -5 },
      { name: "Electrum", enc: 100, rate: 2 },
    ],
  },
};

/**
 * The settings a currency preset writes, as key/value pairs.
 * @param {string} id
 * @returns {Array<[string, *]>}
 */
function currencyPresetValues(id) {
  const preset = CURRENCY_PRESETS[id];
  if (!preset) return [];
  const values = [
    ["baseCurrencyName", preset.base.name],
    ["baseCurrencyEnc", preset.base.enc],
  ];
  for (let i = 0; i < CONFIG.SWN.maxCustomCurrencyTypes; i++) {
    const custom = preset.custom[i];
    values.push([`customCurrencyName${i}`, custom?.name ?? ""]);
    if (custom) {
      values.push([`customCurrencyEnc${i}`, custom.enc]);
      values.push([`customCurrencyConversionRate${i}`, custom.rate]);
    }
  }
  return values;
}

/**
 * Does the world's currency already match a preset?
 * @param {string} id
 * @returns {boolean}
 */
function currencyMatches(id) {
  return currencyPresetValues(id).every(([key, value]) => game.settings.get("swnr", key) === value);
}

/**
 * Overwrite the world's currencies with a preset.
 * @param {string} id  A key of CURRENCY_PRESETS.
 * @returns {Promise<void>}
 */
export async function applyCurrencyPreset(id) {
  for (const [key, value] of currencyPresetValues(id)) {
    await game.settings.set("swnr", key, value);
  }
}

/* -------------------------------------------- */
/*  Game rules                                  */
/* -------------------------------------------- */

// Rules settings that SWN and WWN leave off: the CWN and AWN subsystems.
const NO_CWN_AWN = {
  useTrauma: false,
  useCWNArmor: false,
  useCWNCyber: false,
  showAccess: false,
  useStress: false,
  useAWNVehicle: false,
  useAWNGearCondition: false,
  radiationSaves: false,
  radMutation: false,
};

// Optional rules and house rules any of the games can use.
const COMMON_OPTIONAL = ["glassPCs", "hitPointRule", "initiativeReroll", "useHomebrewLuckSave"];

/**
 * Each game's settings.
 *
 * core      Overwritten by the preset: what the book makes part of the game.
 * optional  Shown at their current values for the GM to decide; written only
 *           when changed in the window.
 * notes     Book references shown beside a setting.
 * extras    Settings outside the rules the window offers to set too.
 */
export const RULES_PRESETS = {
  swn: {
    label: "Stars Without Number",
    core: { ...NO_CWN_AWN, initiativeMode: "individual" },
    optional: ["useHeroicDamage", "majorInjuries", ...COMMON_OPTIONAL],
    notes: { useHeroicDamage: "SWN Deluxe, optional", majorInjuries: "AWN p. 53, borrowed" },
    extras: { currency: "swn", theme: "swn", xp: "xpFast", languages: "earth" },
  },
  wwn: {
    label: "Worlds Without Number",
    core: { ...NO_CWN_AWN, initiativeMode: "side" },
    optional: ["majorInjuries", ...COMMON_OPTIONAL],
    notes: { majorInjuries: "AWN p. 53, borrowed" },
    extras: { currency: "wwn", theme: "wwn", xp: "xpFast", languages: "wwn" },
  },
  cwn: {
    label: "Cities Without Number",
    core: {
      ...NO_CWN_AWN,
      useTrauma: true,
      majorInjuries: "cwn",
      useCWNArmor: true,
      useCWNCyber: true,
      showAccess: true,
      initiativeMode: "side",
    },
    optional: COMMON_OPTIONAL,
    notes: {},
    extras: { currency: "cwn", theme: "cwn", xp: "xpFast", languages: "earth" },
  },
  awn: {
    label: "Ashes Without Number",
    // AWN armor has a single AC, so no CWN armor; Traumatic Hits, Major Injuries,
    // Stress and Rad Mutation are optional rules in the book.
    core: {
      useCWNArmor: false,
      useCWNCyber: false,
      showAccess: false,
      useAWNVehicle: true,
      useAWNGearCondition: true,
      radiationSaves: true,
      initiativeMode: "side",
    },
    optional: ["useTrauma", "majorInjuries", "useStress", "radMutation", ...COMMON_OPTIONAL],
    notes: {
      useTrauma: "AWN p. 45, optional",
      majorInjuries: "AWN p. 53, optional",
      useStress: "AWN p. 56, optional",
      radMutation: "AWN p. 55, optional",
      glassPCs: "AWN p. 48, optional",
      hitPointRule: "AWN p. 48, optional",
    },
    extras: { currency: "awn", theme: "awn", xp: "xpFast", languages: "earth" },
  },
};

export const EXTRA_KINDS = ["currency", "theme", "xp", "languages"];

/**
 * A registered setting's definition.
 * @param {string} key
 */
function settingConfig(key) {
  return game.settings.settings.get(`swnr.${key}`);
}

/**
 * A setting's name, localized.
 * @param {string} key
 */
export function settingLabel(key) {
  const name = settingConfig(key)?.name;
  return name ? game.i18n.localize(name) : key;
}

/**
 * A setting's value as the settings window would show it.
 * @param {string} key
 * @param {*} value
 */
export function settingValueLabel(key, value) {
  const config = settingConfig(key);
  if (config?.type === Boolean) return game.i18n.localize(value ? "swnr.rulesPreset.on" : "swnr.rulesPreset.off");
  const choice = config?.choices?.[value];
  if (choice) return game.i18n.localize(choice);
  return String(value ?? "");
}

/**
 * The control an optional rule is shown with.
 * @param {string} key
 * @param {string} note  A book reference to show beside it.
 * @returns {{key, label, note, hint, value, isBoolean, options}}
 */
function describeOptional(key, note) {
  const config = settingConfig(key);
  const value = game.settings.get("swnr", key);
  return {
    key,
    label: settingLabel(key),
    note,
    hint: config?.hint ? game.i18n.localize(config.hint) : "",
    value,
    isBoolean: config?.type === Boolean,
    options: Object.entries(config?.choices ?? {}).map(([id, label]) => ({
      id,
      label: game.i18n.localize(label),
      selected: id === value,
    })),
  };
}

/**
 * What applying a game's preset would change, for the window to show.
 * @param {string} gameId
 * @returns {{
 *   changes: Array<{key, label, from, to}>,
 *   unchanged: Array<{key, label, value}>,
 *   optional: Array<object>,
 *   extras: Array<{kind, label, description, alreadySet}>
 * }}
 */
export function planPreset(gameId) {
  const preset = RULES_PRESETS[gameId];
  if (!preset) throw new Error(`SWNR | No rules preset "${gameId}"`);

  const changes = [];
  const unchanged = [];
  for (const [key, to] of Object.entries(preset.core)) {
    if (!settingConfig(key)) continue;
    const from = game.settings.get("swnr", key);
    const label = settingLabel(key);
    if (from === to) unchanged.push({ key, label, value: settingValueLabel(key, to) });
    else changes.push({ key, label, from: settingValueLabel(key, from), to: settingValueLabel(key, to) });
  }

  const optional = preset.optional
    .filter((key) => settingConfig(key))
    .map((key) => describeOptional(key, preset.notes[key] ?? ""));

  const t = (key, data) => game.i18n.format(`swnr.rulesPreset.extras.${key}`, data ?? {});
  const { currency, theme, xp, languages } = preset.extras;
  const languageList = getLanguagePresetList(languages);
  const have = currentLanguages();
  const extras = [
    {
      kind: "currency",
      label: t("currency"),
      description: t("currencyHint", { preset: CURRENCY_PRESETS[currency]?.label ?? currency }),
      alreadySet: currencyMatches(currency),
    },
    {
      kind: "theme",
      label: t("theme"),
      description: t("themeHint", { theme: settingValueLabel("sheetTheme", theme) }),
      alreadySet: game.settings.get("swnr", "sheetTheme") === theme,
    },
    {
      kind: "xp",
      label: t("xp"),
      description: t("xpHint", { table: settingValueLabel("xpProgression", xp) }),
      alreadySet: game.settings.get("swnr", "xpProgression") === xp,
    },
    {
      kind: "languages",
      label: t("languages"),
      description: t("languagesHint", { languages: languageList.join(", ") }),
      alreadySet: languageList.every((lang) => have.includes(lang)),
    },
  ];

  return { changes, unchanged, optional, extras };
}

/**
 * Apply a game's preset.
 * @param {string} gameId
 * @param {object} choices
 * @param {Record<string, *>} [choices.optional]  Values for the optional rules;
 *   only those differing from the current value are written.
 * @param {Record<string, boolean>} [choices.extras]  Which extras to apply.
 * @returns {Promise<{changed: string[], requiresReload: boolean}>} Labels of what changed.
 */
export async function applyPreset(gameId, { optional = {}, extras = {} } = {}) {
  const preset = RULES_PRESETS[gameId];
  if (!preset) throw new Error(`SWNR | No rules preset "${gameId}"`);

  const changed = [];
  let requiresReload = false;
  const set = async (key, value) => {
    if (!settingConfig(key) || game.settings.get("swnr", key) === value) return;
    await game.settings.set("swnr", key, value);
    changed.push(settingLabel(key));
    if (settingConfig(key).requiresReload) requiresReload = true;
  };

  for (const [key, value] of Object.entries(preset.core)) await set(key, value);
  for (const key of preset.optional) {
    if (key in optional) await set(key, optional[key]);
  }

  const t = (key) => game.i18n.localize(`swnr.rulesPreset.extras.${key}`);
  if (extras.currency && !currencyMatches(preset.extras.currency)) {
    await applyCurrencyPreset(preset.extras.currency);
    changed.push(t("currency"));
  }
  if (extras.theme) await set("sheetTheme", preset.extras.theme);
  if (extras.xp) await set("xpProgression", preset.extras.xp);
  if (extras.languages) {
    const added = await addLanguagePreset(preset.extras.languages, { notify: false });
    if (added.length) changed.push(t("languages"));
  }

  return { changed, requiresReload };
}
