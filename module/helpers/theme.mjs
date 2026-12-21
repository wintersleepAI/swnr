/**
 * Sheet themes.
 *
 * A theme is a block of CSS custom properties (src/scss/themes/_<id>.scss) that the
 * shared skin (src/scss/themes/_skin.scss) applies to every swnr window. Nothing in
 * the templates or sheet classes changes with the theme: this module only decides
 * which one is active and names it on <body>, as `data-swnr-theme="<id>"`.
 *
 * "default" sets no attribute at all, which leaves the sheets exactly as they are
 * without the theme layer.
 *
 * A second attribute, `data-swnr-theme-ui`, carries the theme to the rest of
 * Foundry (src/scss/themes/_interface.scss): the sidebar, chat, menus, other
 * windows. It is only ever set alongside a theme. A third, `data-swnr-theme-chat`,
 * lets chat cards go dark with a dark interface, and is only ever set alongside
 * the second.
 *
 * To add a built-in theme: add its id here, a label under swnr.settings.sheetThemes
 * in lang/en.json, and a token file next to the others (see _swn.scss for the list).
 *
 * A module or world script adds one with `swnr.registerSheetTheme()`, below. Such a
 * theme extends a built-in one, and <body> then names both, base first:
 * `data-swnr-theme="wwn ember"`. Guide for authors: docs/sheet-themes.md.
 */

/** Theme ids and their labels, in the order the settings form lists them. */
export const SHEET_THEMES = {
  default: "swnr.settings.sheetThemes.default",
  swn: "swnr.settings.sheetThemes.swn",
  wwn: "swnr.settings.sheetThemes.wwn",
  cwn: "swnr.settings.sheetThemes.cwn",
  awn: "swnr.settings.sheetThemes.awn",
};

/** The client setting's value for "use whatever the GM chose for the world". */
export const USE_WORLD_THEME = "world";

/** The themes that ship with the system: the ones a registered theme can extend. */
const BUILT_IN = new Set(Object.keys(SHEET_THEMES).filter((id) => id !== "default"));

/**
 * Themes added with registerSheetTheme().
 * @type {Map<string, {base: string, light: Record<string, string>, dark: Record<string, string>}>}
 */
const registered = new Map();

/** The <style> element that holds the registered themes' tokens. */
const STYLE_ID = "swnr-sheet-themes";

/**
 * The theme this client should show: its own choice, or the world's.
 * @returns {string} A key of SHEET_THEMES.
 */
export function getSheetTheme() {
  let theme = USE_WORLD_THEME;
  try {
    theme = game.settings.get("swnr", "sheetThemeClient");
    if (theme === USE_WORLD_THEME) theme = game.settings.get("swnr", "sheetTheme");
  } catch (_err) {
    // Settings not registered yet.
  }
  // Also covers a theme whose module has since been turned off.
  return theme in SHEET_THEMES ? theme : "default";
}

/**
 * Whether this client carries its sheet theme to the rest of Foundry: its own
 * choice, or the world's.
 * @returns {boolean}
 */
export function getInterfaceTheme() {
  try {
    const own = game.settings.get("swnr", "sheetThemeInterfaceClient");
    if (own === "on") return true;
    if (own === "off") return false;
    return game.settings.get("swnr", "sheetThemeInterface") === true;
  } catch (_err) {
    return false; // Settings not registered yet.
  }
}

/**
 * Whether this client wants chat cards dark when its interface is. Core draws them
 * light regardless, so this is a preference and not something to read off Foundry.
 * @returns {boolean}
 */
function getDarkChat() {
  try {
    return game.settings.get("swnr", "sheetThemeDarkChat") === true;
  } catch (_err) {
    return false; // Settings not registered yet.
  }
}

/**
 * Name the active theme on <body>, and whether it reaches past the sheets. The
 * stylesheet does the rest, so open windows change at once and nothing needs to
 * re-render.
 */
export function applySheetTheme() {
  const theme = getSheetTheme();
  const body = document.body;
  if (theme === "default") delete body.dataset.swnrTheme;
  else body.dataset.swnrTheme = [registered.get(theme)?.base, theme].filter(Boolean).join(" ");
  const ui = theme !== "default" && getInterfaceTheme();
  body.toggleAttribute("data-swnr-theme-ui", ui);
  body.toggleAttribute("data-swnr-theme-chat", ui && getDarkChat());
}

/**
 * @typedef {object} SheetThemeConfig
 * @property {string} label
 *   The name shown in the Sheet Theme settings. Plain text or a localization key.
 * @property {string} [extends="swn"]
 *   The built-in theme to start from: "swn", "wwn", "cwn" or "awn". The new theme
 *   uses that theme's value for every token it does not set itself.
 * @property {Record<string, string|number>} [light]
 *   Token values, keyed by token name without the `--swnr-t-` prefix, for example
 *   `{ accent: "#8a3b00", radius: "0" }`. Each value is the CSS the token stands
 *   for: a colour, a background, a font stack, a length.
 * @property {Record<string, string|number>} [dark]
 *   The values that differ when the window is shown in Foundry's dark colour scheme.
 */

/**
 * Add a sheet theme to the Sheet Theme and My Sheet Theme settings.
 *
 * For modules and world scripts. Call it from an `init` hook so the theme is there
 * before the first sheet opens; it also works later, for trying values out from the
 * console. Calling it again with the same id replaces that theme.
 *
 * In dark mode the base theme's dark values win over this theme's `light` values,
 * so a colour changed in `light` should be given in `dark` as well. Fonts, sizes
 * and corner shapes set in `light` carry through to both, since no built-in theme
 * changes those for dark.
 *
 * The full list of tokens, and what each one paints, is in docs/sheet-themes.md.
 *
 * @example
 * Hooks.once("init", () => {
 *   swnr.registerSheetTheme("ember", {
 *     label: "Ember",
 *     extends: "wwn",
 *     light: { accent: "#8a3b00", "tab-active": "#8a3b00" },
 *     dark: { accent: "#ffa64d", "tab-active": "#ffa64d" },
 *   });
 * });
 *
 * @param {string} id
 *   A unique id: lower-case letters, digits and hyphens, starting with a letter.
 *   Prefix it with your module's name to keep it clear of other modules' themes.
 * @param {SheetThemeConfig} config
 * @throws {Error} If the id, label or base theme is missing or not allowed.
 *   A token that cannot be used is left out with a console warning instead.
 */
export function registerSheetTheme(id, config = {}) {
  const { label, extends: base = "swn", light = {}, dark = {} } = config ?? {};
  const fail = (message) => {
    throw new Error(`swnr.registerSheetTheme("${id}"): ${message}`);
  };
  if (typeof id !== "string" || !/^[a-z][a-z0-9-]*$/.test(id)) {
    fail("the id must be lower-case letters, digits and hyphens, starting with a letter.");
  }
  if (id === "default" || id === USE_WORLD_THEME || BUILT_IN.has(id)) {
    fail("that id belongs to the system.");
  }
  if (typeof label !== "string" || !label.trim()) fail("a label is required.");
  if (!BUILT_IN.has(base)) fail(`"extends" must be one of ${[...BUILT_IN].join(", ")}.`);

  registered.set(id, {
    base,
    light: cleanTokens(id, "light", light),
    dark: cleanTokens(id, "dark", dark),
  });

  // The world setting lists SHEET_THEMES itself; the client setting has a copy.
  SHEET_THEMES[id] = label;
  for (const key of ["sheetTheme", "sheetThemeClient"]) {
    const choices = game.settings?.settings?.get(`swnr.${key}`)?.choices;
    if (choices) choices[id] = label;
  }

  writeRegisteredThemes();
  // The saved setting may already name this theme.
  applySheetTheme();
}

/**
 * Keep the tokens that can be written to a stylesheet, under their bare names.
 * @param {string} id      The theme, for the warnings.
 * @param {string} scheme  "light" or "dark", for the warnings.
 * @param {Record<string, string|number>} tokens
 * @returns {Record<string, string>}
 */
function cleanTokens(id, scheme, tokens) {
  const known = knownTokens();
  const clean = {};
  for (const [key, raw] of Object.entries(tokens ?? {})) {
    const name = key.replace(/^--swnr-t-/, "");
    const value = String(raw ?? "").trim();
    const where = `swnr.registerSheetTheme("${id}"): ${scheme}.${key}`;
    // CSS.supports refuses a value that would not stay inside its declaration.
    if (!/^[a-z0-9-]+$/.test(name) || !value || !CSS.supports(`--swnr-t-${name}`, value)) {
      console.warn(`${where} is not a usable CSS value and was left out.`);
      continue;
    }
    if (known.size && !known.has(name)) {
      console.warn(`${where} is not a token the sheets read. See docs/sheet-themes.md for the list.`);
    }
    clean[name] = value;
  }
  return clean;
}

/** @type {Set<string>|null} */
let tokenNames = null;

/**
 * The names of the tokens, read from the reference theme's rule in the system
 * stylesheet, so there is no second list to keep in step with _swn.scss. Empty if
 * the stylesheet cannot be read, in which case names go unchecked.
 * @returns {Set<string>}
 */
function knownTokens() {
  if (tokenNames?.size) return tokenNames;
  tokenNames = new Set();
  const visit = (sheet) => {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch (_err) {
      return; // A stylesheet from another origin.
    }
    for (const rule of rules) {
      if (rule.styleSheet) visit(rule.styleSheet); // Foundry loads the system's CSS by @import.
      const selector = rule.selectorText;
      if (!selector?.includes('[data-swnr-theme~="swn"]') || selector.includes("theme-dark")) continue;
      for (const property of rule.style) {
        if (property.startsWith("--swnr-t-")) tokenNames.add(property.slice("--swnr-t-".length));
      }
    }
  };
  for (const sheet of document.styleSheets) visit(sheet);
  return tokenNames;
}

/**
 * Write every registered theme's tokens to one <style> element.
 *
 * The rules use the selectors of the built-in themes (the theme and theme-dark
 * mixins in themes/_mixins.scss: keep the two in step) and go in the cascade layer
 * Foundry loads system stylesheets into. Coming later, a theme's values win over
 * its base theme's at equal specificity, while the base's dark rule, which is more
 * specific, still wins over the theme's light one.
 */
function writeRegisteredThemes() {
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.append(style);
  }
  const block = (selector, tokens) => {
    const lines = Object.entries(tokens).map(([name, value]) => `  --swnr-t-${name}: ${value};`);
    return lines.length ? `${selector} {\n${lines.join("\n")}\n}\n` : "";
  };
  let css = "";
  for (const [id, { light, dark }] of registered) {
    const themed = `body[data-swnr-theme~="${id}"]`;
    css += block(`${themed},\n${themed} .themed.theme-light`, light);
    css += block(
      `body.theme-dark[data-swnr-theme~="${id}"],\n${themed} .themed.theme-dark,\n` +
        `body[data-swnr-theme~="${id}"][data-swnr-theme-chat] .themed.theme-dark .chat-log`,
      dark,
    );
  }
  style.textContent = css ? `@layer system {\n${css}}\n` : "";
}
