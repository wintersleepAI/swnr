import { canViewParty } from './party-sheet.mjs';
import { RulesPresetApp } from './rules-preset.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * The release the window describes. Bump it, and the text under swnr.whatsNew in
 * the language file, for the next release worth a window: everyone who ticked
 * "Don't show this again" for an older one sees it again.
 *
 * A constant rather than game.system.version, so a patch release does not bring
 * the window back, and it can be written before the version is bumped.
 */
export const WHATS_NEW_VERSION = "2.5.0";

const FLAG = "whatsNewDismissed";

/**
 * What the window says. Each section has a title and either a body, items, or
 * both, all under swnr.whatsNew.<section> in the language file. An entry with an
 * audience is shown to the GM ("gm") or to players ("player") only; `when` hides
 * it unless it returns true.
 */
const SECTIONS = [
  { id: "backup", audience: "gm", body: true },
  {
    id: "automated",
    items: [
      { id: "attacks" },
      { id: "damage" },
      { id: "lethality" },
      { id: "totalDefense" },
      { id: "radiation" },
      { id: "leveling" },
      { id: "initiative" },
      { id: "effects" },
      { id: "grants" },
    ],
  },
  {
    id: "compendium",
    audience: "gm",
    body: true,
    items: [{ id: "features" }, { id: "classes" }, { id: "options" }],
  },
  {
    id: "explore",
    items: [
      { id: "builder" },
      { id: "party", when: () => canViewParty() },
      { id: "dragDamage" },
      { id: "themesGM", audience: "gm" },
      { id: "themesPlayer", audience: "player" },
      { id: "levelUp" },
      { id: "combat", audience: "gm" },
      { id: "preset", audience: "gm" },
    ],
  },
  { id: "docs", body: true },
];

/**
 * Has this user dismissed the window for the current release?
 * @returns {boolean}
 */
function isDismissed() {
  const dismissed = game.user.getFlag("swnr", FLAG);
  return Boolean(dismissed) && !foundry.utils.isNewerVersion(WHATS_NEW_VERSION, dismissed);
}

/**
 * Open the window unless this user has dismissed it. Call from the ready hook,
 * for every user.
 * @returns {Promise<void>}
 */
export async function maybeShowWhatsNew() {
  if (isDismissed()) return;
  await openWhatsNew();
}

/**
 * Open the What's New window, or bring it to the front.
 * @returns {Promise<WhatsNewApp>}
 */
export function openWhatsNew() {
  const open = foundry.applications.instances.get(WhatsNewApp.DEFAULT_OPTIONS.id);
  if (open) return open.render({ force: true });
  return new WhatsNewApp().render({ force: true });
}

/**
 * A summary of what changed in the release, for GMs and players, with a "Don't
 * show this again" box. Shown at every load until that is ticked; reopened from
 * the system settings or with swnr.whatsNew().
 */
export class WhatsNewApp extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    id: "swnr-whats-new",
    classes: ["swnr", "whats-new"],
    window: {
      title: "swnr.whatsNew.title",
      icon: "fas fa-star",
      resizable: true,
    },
    position: { width: 620, height: 640 },
    actions: {
      openPreset: WhatsNewApp.#onOpenPreset,
    },
  };

  /** @override */
  static PARTS = {
    content: {
      template: "systems/swnr/templates/dialogs/whats-new.hbs",
      scrollable: [".whats-new-body"],
    },
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const isGM = game.user.isGM;
    const shown = (entry) =>
      (!entry.audience || entry.audience === (isGM ? "gm" : "player")) && (!entry.when || entry.when());
    // Not game.i18n.format: it would read the {label} of each @UUID link as a
    // placeholder and replace it with "undefined".
    const version = WHATS_NEW_VERSION;
    const enrich = (key) =>
      foundry.applications.ux.TextEditor.implementation.enrichHTML(
        game.i18n.localize(key).replaceAll("{version}", version)
      );

    const sections = [];
    for (const section of SECTIONS.filter(shown)) {
      const base = `swnr.whatsNew.${section.id}`;
      const items = [];
      for (const item of (section.items ?? []).filter(shown)) {
        items.push(await enrich(`${base}.items.${item.id}`));
      }
      sections.push({
        id: section.id,
        title: game.i18n.localize(`${base}.title`),
        body: section.body ? await enrich(`${base}.body`) : "",
        items,
      });
    }

    return {
      ...context,
      isGM,
      intro: await enrich(`swnr.whatsNew.intro.${isGM ? "gm" : "player"}`),
      sections,
      dismissed: isDismissed(),
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    this.element.querySelector('input[name="dismiss"]')?.addEventListener("change", (event) => {
      // Saved at once, so closing the window any way at all keeps the choice.
      const update = event.target.checked
        ? game.user.setFlag("swnr", FLAG, WHATS_NEW_VERSION)
        : game.user.unsetFlag("swnr", FLAG);
      update.catch((err) => console.warn("SWNR | Could not save the What's New choice", err));
    });
  }

  /** @this {WhatsNewApp} */
  static #onOpenPreset() {
    new RulesPresetApp().render({ force: true });
  }
}
