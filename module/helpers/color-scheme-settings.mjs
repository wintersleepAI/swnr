/**
 * Foundry's two colour scheme choices, repeated in the system's Appearance
 * settings.
 *
 * The sheet themes follow them (light or dark for windows, and separately for the
 * interface), but core keeps them a menu away, under Core > User Interface. These
 * rows put them beside the theme they affect.
 *
 * They are not settings of the system. Each select reads `core.uiConfig` when the
 * settings window renders and writes it back when the form is saved, so there is
 * one copy of the value and nothing to drift when it is changed in core's own
 * menu. Core's save handler skips form fields that are not registered settings,
 * which is what lets the selects sit in its form.
 */

/** The rows, in order. `part` is the key under `core.uiConfig.colorScheme`. */
const FIELDS = [
  { key: "colorSchemeApplications", part: "applications" },
  { key: "colorSchemeInterface", part: "interface" },
];

/** Row keys, for placing them in a settings group (helpers/settings-groups.mjs). */
export const COLOR_SCHEME_KEYS = FIELDS.map((field) => field.key);

/** Core's own labels for the three choices, so they are translated with Foundry. */
const CHOICES = {
  "": "SETTINGS.UI.FIELDS.colorScheme.choices.default",
  dark: "SETTINGS.UI.FIELDS.colorScheme.choices.dark",
  light: "SETTINGS.UI.FIELDS.colorScheme.choices.light",
};

/** Forms that already save the rows: the window re-renders without being rebuilt. */
const wired = new WeakSet();

/**
 * The stored `core.uiConfig`, as plain data.
 * @returns {object|null}
 */
function getUiConfig() {
  try {
    const config = game.settings.get("core", "uiConfig");
    return config?.toObject?.() ?? config ?? null;
  } catch (_err) {
    return null;
  }
}

/**
 * Add the colour scheme rows to the system's tab of the settings window.
 * @param {HTMLElement} section  The system's `section[data-category]`.
 */
export function addColorSchemeRows(section) {
  const scheme = getUiConfig()?.colorScheme;
  const form = section.closest("form");
  if (!scheme || !form) return;

  for (const { key, part } of FIELDS) {
    const name = `${game.system.id}.${key}`;
    const id = `settings-config-${name}`;

    const row = document.createElement("div");
    row.className = "form-group";

    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = game.i18n.localize(`swnr.settings.${key}`);

    const select = document.createElement("select");
    select.name = name;
    select.id = id;
    for (const [value, text] of Object.entries(CHOICES)) {
      select.add(new Option(game.i18n.localize(text), value, false, value === (scheme[part] ?? "")));
    }
    const fields = document.createElement("div");
    fields.className = "form-fields";
    fields.append(select);

    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = game.i18n.localize(`swnr.settings.${key}Hint`);

    row.append(label, fields, hint);
    section.append(row);
  }

  if (wired.has(form)) return;
  wired.add(form);
  form.addEventListener("submit", () => saveColorScheme(form));
}

/**
 * Write the rows' values to `core.uiConfig`, which applies them at once. Leaves
 * the setting alone when neither has changed.
 * @param {HTMLFormElement} form
 */
async function saveColorScheme(form) {
  const config = getUiConfig();
  if (!config) return;
  const colorScheme = { ...config.colorScheme };
  for (const { key, part } of FIELDS) {
    const select = form.querySelector(`select[name="${game.system.id}.${key}"]`);
    if (select) colorScheme[part] = select.value;
  }
  const changed = FIELDS.some(({ part }) => colorScheme[part] !== (config.colorScheme?.[part] ?? ""));
  if (!changed) return;
  try {
    await game.settings.set("core", "uiConfig", { ...config, colorScheme });
  } catch (error) {
    ui.notifications.error(error);
  }
}
