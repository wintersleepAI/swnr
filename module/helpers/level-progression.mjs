/**
 * What changes when a character's level changes.
 *
 * The XP needed for the next level comes from the world's XP progression
 * setting. Attack bonus and hit die come from the character's feature items
 * (helpers/advancement.mjs), so a GM customises those by choosing items; the
 * base save is derived from the same items. Anything else that follows level can
 * join in two ways:
 *   - in the system: add to applyLevelProgression() below;
 *   - from a module or macro: listen to the `swnr.preLevelChange` hook, which
 *     runs at the same point and may add to the same update.
 *
 * Hooks
 *   swnr.preLevelChange (actor, changes, { from, to, userId })
 *     Before the update is written, on the client that made it. `changes` is the
 *     pending update in expanded form; write into it (e.g.
 *     `foundry.utils.setProperty(changes, "system.ab", 2)`) to save more with the
 *     same update. Return false to stop the level change being written at all.
 *   swnr.levelChange (actor, { from, to, userId })
 *     After the update, on every client.
 */

/**
 * Total XP to reach each level, from level 1 (always 0) up. A character at level
 * L needs table[L] to reach L + 1.
 */
import { applyFeatureAdvancement, applySkillPointsPerLevel, changesValue } from './advancement.mjs';

export const XP_PROGRESSIONS = {
  // Cities Without Number, p. 44 (the same tables as SWN and WWN).
  xpFast: [0, 3, 6, 12, 18, 27, 39, 54, 72, 93],
  xpSlow: [0, 6, 15, 24, 36, 51, 69, 87, 105, 139],
  // Cities Without Number, p. 177: Optional Rule, Cash for Levels.
  cashFast: [0, 2500, 15000, 50000, 125000, 300000, 600000, 1200000, 2500000, 4000000],
  cashSlow: [0, 5000, 30000, 100000, 250000, 600000, 1200000, 2400000, 5000000, 8000000],
  // Classic B/X Fighter.
  bxFighter: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000, 240000, 360000, 480000, 600000, 720000, 840000],
};

export const DEFAULT_XP_CUSTOM_LIST = XP_PROGRESSIONS.bxFighter.join(", ");

/**
 * Parse an XP list. All of these read the same:
 *   "0,2000,4000"   "0, 2000, 4000"   "0 2,000 4,000"   "0, 2,000, 4,000"   "$0, $2,000"
 * Entries are split on whitespace, semicolons or a comma followed by a space. A
 * comma with no space after it is a thousands separator when the list is
 * otherwise split that way, and a plain separator when it is not ("0,500,750").
 * Anything that is not a number is dropped.
 * @param {string} text
 * @returns {number[]}
 */
export function parseXpList(text) {
  const tokens = String(text ?? "")
    .replace(/\$/g, "")
    .split(/[\s;]+|,\s+/)
    .filter((t) => t !== "");
  const thousands = /^\d{1,3}(,\d{3})+$/;
  return tokens
    .flatMap((t) => (tokens.length > 1 && thousands.test(t) ? [t.replace(/,/g, "")] : t.split(",")))
    .filter((t) => t !== "")
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 0);
}

/**
 * The XP table the world is set to use, or null when XP is tracked by hand.
 * @returns {number[]|null}
 */
export function getXpProgression() {
  const choice = game.settings.get("swnr", "xpProgression");
  if (choice === "manual") return null;
  if (choice === "custom") {
    const list = parseXpList(game.settings.get("swnr", "xpCustomList"));
    return list.length ? list : null;
  }
  return XP_PROGRESSIONS[choice] ?? null;
}

/**
 * XP a character of the given level needs to reach the next one, or null when
 * the table says nothing (manual XP, or the level is past the end of the table).
 * @param {number} level
 * @returns {number|null}
 */
export function xpToNextLevel(level) {
  const table = getXpProgression();
  if (!table) return null;
  const value = table[Math.floor(Number(level))];
  return Number.isFinite(value) ? value : null;
}

/**
 * Add everything that follows from a level change to a pending update.
 * Called from SWNActor#_preUpdate and #_preCreate.
 * @param {Actor} actor
 * @param {object} changes   The pending update, expanded. Mutated.
 * @param {object} context
 * @param {number|null} context.from  Level before the change (null on create).
 * @param {number} context.to         Level after the change.
 * @param {string} context.userId
 * @returns {boolean} false if a hook vetoed the change.
 */
export function applyLevelProgression(actor, changes, { from, to, userId }) {
  // XP for the next level, unless the same update sets it explicitly.
  const expPath = "system.level.expToLevel";
  if (!changesValue(actor, changes, expPath)) {
    const next = xpToNextLevel(to);
    if (next !== null) foundry.utils.setProperty(changes, expPath, next);
  }

  // Attack bonus and hit die from the character's features at the new level.
  // On create there is nothing to change: the features come in afterwards and
  // offerFeatureAdvancement() handles them.
  if (from !== null) {
    applyFeatureAdvancement(actor, changes, to);
    // Skill points for each level gained, from the character's per-level values.
    applySkillPointsPerLevel(actor, changes, from, to);
  }

  return Hooks.call("swnr.preLevelChange", actor, changes, { from, to, userId }) !== false;
}

/**
 * renderSettingsConfig listener: make the Custom XP Table field preview the
 * chosen progression.
 *
 * With a preset chosen, the field shows that preset's numbers, disabled, with a
 * "Copy into Custom" button that switches to Custom holding those numbers for
 * editing. With Custom chosen it holds the GM's own list. A disabled field is
 * left out when the form is saved (FormDataExtended skips :disabled on v13 and
 * v14), so previewing a preset never overwrites the saved custom list.
 * @param {foundry.applications.settings.SettingsConfig} _app
 * @param {HTMLElement|jQuery} html
 */
export function previewXpSettings(_app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const select = root?.querySelector('select[name="swnr.xpProgression"]');
  const input = root?.querySelector('input[name="swnr.xpCustomList"]');
  if (!select || !input || input.dataset.swnrPreview) return;
  input.dataset.swnrPreview = "true";

  // The GM's own list, kept while a preset is previewed in its place.
  let draft = input.value;
  input.addEventListener("input", () => {
    if (select.value === "custom") draft = input.value;
  });

  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "swnr-xp-copy";
  copy.innerHTML = `<i class="fa-solid fa-copy" inert></i> ${game.i18n.localize("swnr.settings.xpCopyToCustom")}`;
  input.after(copy);
  input.closest(".form-group")?.classList.add("swnr-xp-table");

  const show = () => {
    const choice = select.value;
    const preset = XP_PROGRESSIONS[choice];
    input.disabled = choice !== "custom";
    copy.hidden = !preset;
    if (choice === "custom") {
      input.value = draft;
      input.placeholder = "";
    } else if (preset) {
      input.value = preset.join(", ");
    } else {
      input.value = "";
      input.placeholder = game.i18n.localize("swnr.settings.xpManualPlaceholder");
    }
  };

  copy.addEventListener("click", (event) => {
    event.preventDefault();
    const preset = XP_PROGRESSIONS[select.value];
    if (!preset) return;
    draft = preset.join(", ");
    select.value = "custom";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    input.focus();
  });

  select.addEventListener("change", show);
  show();
}
