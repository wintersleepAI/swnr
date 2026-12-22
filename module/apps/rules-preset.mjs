import { RULES_PRESETS, EXTRA_KINDS, planPreset, applyPreset } from '../helpers/rules-presets.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * The Game Rules Preset window, opened from the top of the system settings.
 *
 * It lists the settings the chosen game's preset will overwrite, the optional
 * rules at their current values for the GM to decide, and the extras (currency,
 * theme, XP table, languages) the GM can tick off. Nothing is written until Apply.
 */
export class RulesPresetApp extends HandlebarsApplicationMixin(ApplicationV2) {
  /** The game shown. */
  #gameId;
  /** Optional rule values edited in the window, kept across a change of game. */
  #optional = {};
  /** Which extras are ticked. */
  #extras = Object.fromEntries(EXTRA_KINDS.map((kind) => [kind, true]));

  constructor(options = {}) {
    super(options);
    // Start on the game the world's theme names, if it names one.
    const theme = game.settings.get("swnr", "sheetTheme");
    this.#gameId = theme in RULES_PRESETS ? theme : "swn";
  }

  /** @override */
  static DEFAULT_OPTIONS = {
    id: "swnr-rules-preset",
    tag: "form",
    classes: ["swnr", "rules-preset"],
    window: {
      title: "swnr.rulesPreset.title",
      icon: "fas fa-dice-d20",
      contentClasses: ["standard-form"],
      resizable: true,
    },
    position: { width: 600, height: "auto" },
    form: {
      handler: RulesPresetApp.#onSubmit,
      closeOnSubmit: true,
      submitOnChange: false,
    },
  };

  /** @override */
  static PARTS = {
    form: {
      template: "systems/swnr/templates/dialogs/rules-preset.hbs",
      scrollable: [""],
    },
    footer: {
      template: "templates/generic/form-footer.hbs",
    },
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const plan = planPreset(this.#gameId);
    for (const row of plan.optional) {
      if (!(row.key in this.#optional)) continue;
      row.value = this.#optional[row.key];
      for (const option of row.options) option.selected = option.id === row.value;
    }
    for (const extra of plan.extras) extra.checked = this.#extras[extra.kind];

    return {
      ...context,
      games: Object.entries(RULES_PRESETS).map(([id, preset]) => ({
        id,
        label: preset.label,
        selected: id === this.#gameId,
      })),
      ...plan,
      buttons: [
        { type: "button", action: "close", icon: "fa-solid fa-xmark", label: "Cancel" },
        { type: "submit", icon: "fa-solid fa-check", label: "swnr.rulesPreset.apply" },
      ],
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    this.element.querySelector('select[name="game"]')?.addEventListener("change", (event) => {
      this.#captureForm();
      this.#gameId = event.target.value;
      this.render();
    });
  }

  /** Keep what has been ticked and chosen so a re-render does not lose it. */
  #captureForm() {
    const data = new foundry.applications.ux.FormDataExtended(this.element).object;
    const expanded = foundry.utils.expandObject(data);
    Object.assign(this.#optional, expanded.optional ?? {});
    Object.assign(this.#extras, expanded.extras ?? {});
  }

  /**
   * @this {RulesPresetApp}
   * @param {SubmitEvent} _event
   * @param {HTMLFormElement} _form
   * @param {FormDataExtended} formData
   */
  static async #onSubmit(_event, _form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const gameId = data.game ?? this.#gameId;
    const label = RULES_PRESETS[gameId]?.label ?? gameId;

    let result;
    try {
      result = await applyPreset(gameId, { optional: data.optional ?? {}, extras: data.extras ?? {} });
    } catch (err) {
      console.error("SWNR | Rules preset failed", err);
      ui.notifications.error(game.i18n.format("swnr.rulesPreset.failed", { game: label }));
      return;
    }

    if (!result.changed.length) {
      ui.notifications.info(game.i18n.format("swnr.rulesPreset.nothingChanged", { game: label }));
      return;
    }
    ui.notifications.info(game.i18n.format("swnr.rulesPreset.applied", {
      game: label,
      count: result.changed.length,
      settings: result.changed.join(", "),
    }));

    // An open settings window still shows the old values, and saving it would
    // write them back over the preset.
    const SettingsConfig = foundry.applications.settings.SettingsConfig;
    for (const app of foundry.applications.instances.values()) {
      if (app instanceof SettingsConfig) app.render();
    }
    if (result.requiresReload) SettingsConfig.reloadConfirm({ world: true });
  }
}
