export function getDefaultImage(itemType) {
  const icon_path = "systems/swnr/assets/icons/game-icons.net/item-icons";
  const imgMap = {
    shipWeapon: "sinusoidal-beam.svg",
    shipDefense: "bubble-field.svg",
    shipFitting: "power-generator.svg",
    cyberware: "cyber-eye.svg",
    focus: "reticule.svg",
    armor: "armor-white.svg",
    weapon: "weapon-white.svg",
    power: "psychic-waves-white.svg",
    skill: "book-white.svg",
    edge: "edge.svg",
    program: "program.svg",
  };
  if (itemType in imgMap) {
    return `${icon_path}/${imgMap[itemType]}`;
  } else {
    return "icons/svg/item-bag.svg";
  }
}

export function calcMod(value,  bonus=0) {
  const m = (value - 10.5) / 3.5;
  return  Math.min(2, Math.max(-2, Math[m < 0 ? "ceil" : "floor"](m))) + bonus;

}

/*--------------------------------------------*/
/*  Skill ranks in formulas                    */
/*--------------------------------------------*/

/**
 * The key a skill is addressed by in a formula: lower case, with every run of
 * spaces or punctuation written as one underscore, so "Know Magic" is
 * `know_magic`. Foundry's `@` parser stops at anything outside [a-z0-9._-],
 * which is why the key cannot simply be the name. resolveSkillRefs() and the
 * actor's roll data (SWNActor#getRollData) both key skills with this, so a
 * reference resolves the same way in a pool formula, an active effect value and
 * a dice roll.
 * @param {string} name  A skill's name, or the name part of a reference.
 * @returns {string}
 */
export function skillRefKey(name) {
  return String(name ?? "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Replace skill references in a formula with numbers. Pool formulas on features
 * and active effect values share this, so both read a skill the same way.
 *
 *   @skills.<name>.rank       the rank of the actor's skill of that name, keyed
 *                             by skillRefKey(): case is ignored and an
 *                             underscore stands for a space or punctuation;
 *                             -1 when the actor lacks the skill or is untrained
 *   @skills.psychic.highest   the highest rank among the actor's psychic skills,
 *                             0 at least
 *
 * @param {string} formula
 * @param {Actor} actor
 * @returns {string}  The formula with the references replaced; anything else is
 *                    left as it was.
 */
export function resolveSkillRefs(formula, actor) {
  if (typeof formula !== "string" || !formula.includes("@skills.")) return formula;
  const skills = actor?.items?.filter((i) => i.type === "skill") ?? [];
  const psionic = game.i18n.localize("swnr.skills.labels.psionic").toLocaleLowerCase();
  return formula
    .replace(/@skills\.psychic\.highest/g, () => {
      const psychic = skills.filter((i) => String(i.system.source ?? "").toLocaleLowerCase() === psionic);
      return Math.max(0, ...psychic.map((i) => Number(i.system.rank) || 0));
    })
    .replace(/@skills\.([^.]+)\.rank/g, (_match, skillName) => {
      const key = skillRefKey(skillName);
      const skill = skills.find((i) => skillRefKey(i.name) === key);
      return skill?.system.rank ?? -1;
    });
}

/*--------------------------------------------*/
/*  Chat message visibility (v13/v14 compat)  */
/*--------------------------------------------*/

/**
 * True when running on a core version that uses the v14 message-mode API.
 * v14 renamed the "core.rollMode" setting to "core.messageMode" and renamed the
 * values ("publicroll"->"public", "gmroll"->"gm", "blindroll"->"blind",
 * "selfroll"->"self"). The old setting is still registered on v14 but reads back
 * as null, so anything using it silently loses the GM's chosen visibility.
 * @returns {boolean}
 */
function usesMessageMode() {
  return game.settings.settings.has("core.messageMode");
}

/**
 * The configured visibility mode for new chat messages, on either core version.
 * Use this instead of reading "core.rollMode" directly.
 * @returns {string} A v14 message mode, or a v13 roll mode on older cores.
 */
export function getChatMessageMode() {
  return usesMessageMode()
    ? game.settings.get("core", "messageMode")
    : game.settings.get("core", "rollMode");
}

/**
 * Translate a semantic visibility into the value the running core expects.
 * Lets call sites ask for "gm" without caring that v13 spells it "gmroll".
 * @param {"public"|"gm"|"blind"|"self"} mode
 * @returns {string}
 */
export function chatMode(mode) {
  if (usesMessageMode()) return mode;
  return { public: "publicroll", gm: "gmroll", blind: "blindroll", self: "selfroll" }[mode];
}

/**
 * A visibility as the option that Roll#toMessage and RollTable#draw take, which
 * v13 calls `rollMode` and v14 `messageMode`. Spread it into their options.
 * @param {"public"|"gm"|"blind"|"self"} mode
 * @returns {{messageMode: string}|{rollMode: string}}
 */
export function chatModeOption(mode) {
  return { [usesMessageMode() ? "messageMode" : "rollMode"]: chatMode(mode) };
}

/**
 * Apply the configured visibility to outgoing chat data, on either core version.
 * Replaces direct calls to the deprecated ChatMessage.applyRollMode().
 * @param {object} chatData  Chat data to be mutated in place.
 * @param {string} [mode]    Mode to apply; defaults to the configured one.
 * @returns {object} The mutated chat data.
 */
export function applyChatMessageMode(chatData, mode) {
  const ChatMessageClass = getDocumentClass("ChatMessage");
  const resolved = mode ?? getChatMessageMode();
  return usesMessageMode()
    ? ChatMessageClass.applyMode(chatData, resolved)
    : ChatMessageClass.applyRollMode(chatData, resolved);
}

/*--------------------------------------------*/
/*  Dialog Utilities                          */
/*--------------------------------------------*/

/**
 * The root element of a DialogV2 from inside its `render` callback.
 * v13 hands the callback the dialog element, v14 the application instance, so
 * take the first candidate that is actually an element.
 * @param {Event} event             The render event.
 * @param {HTMLElement|object} dialog  The callback's second argument.
 * @returns {HTMLElement|null} The dialog element, or null if it cannot be found.
 */
export function getDialogElement(event, dialog) {
  const candidates = [
    dialog,
    dialog?.element,
    event?.target,
    event?.target?.element,
    event?.currentTarget,
  ];
  return candidates.find((c) => c instanceof HTMLElement) ?? null;
}

/**
 * The dice pool choices that can be rolled as-is, i.e. everything but "ask".
 * Dialogs that have no step resolving "ask" would otherwise build a formula
 * containing it and fail to evaluate.
 * @returns {Record<string, string>} Pool choices keyed by formula.
 */
export function rollablePools() {
  return Object.fromEntries(
    Object.entries(CONFIG.SWN.pool).filter(([key]) => key != "ask")
  );
}

/*--------------------------------------------*/
/*  Skill Utilities                           */
/*--------------------------------------------*/

export async function initCompendSkills(actor) {
  ui.notifications?.error("TODO - implement initCompendSkills");
  return;
  const candidates = {};
  for (const e of game.packs) {
    if (e.metadata.type === "Item") {
      const items = await e.getDocuments();
      if (items.filter((i) => (i).type == "skill").length) {
        candidates[e.metadata.name] = e;
        console.log("skills", e.name, e.metadata, candidates);
      }
    }
  }
  if (Object.keys(candidates).length == 0) {
    ui.notifications?.error("Cannot find a compendium with a skill item");
    return;
  }
  let compOptions = "";
  for (const label in candidates) {
    const cand = candidates[label];
    compOptions += `<option value='${cand.metadata.name}'>${cand.metadata.label}</option>`;
  }
  const dialogTemplate = `
    <div class="flex flex-col -m-2 p-2 pb-4 space-y-2">
      <h1> Select Compendium </h1>
      <div class="flex flexrow">
        Compendium: <select id="compendium"
        class="px-1.5 border border-gray-800 bg-gray-400 bg-opacity-75 placeholder-blue-800 placeholder-opacity-75 rounded-md">
        ${compOptions}
        </select>
      </div>
    </div>
    `;

  const popUpDialog = new ValidatedDialog(
    {
      title: "Add Skills",
      content: dialogTemplate,
      buttons: {
        addSkills: {
          label: "Add Skills",
          callback: async (html) => {
            const comped = (html.find("#compendium")[0])
              .value;
            const toAdd = await candidates[comped].getDocuments();
            const primarySkills = toAdd
              .filter((i) => i.type === "skill")
              .map((item) => item.toObject())
              .sort((a, b) => {
                if (a.name < b.name) {
                  return -1;
                }
                if (a.name > b.name) {
                  return 1;
                }
                return 0;
              });
            await actor.createEmbeddedDocuments("Item", primarySkills);
          },
        },
        close: {
          label: "Close",
        },
      },
      default: "addSkills",
    },
    {
      failCallback: () => {
        return;
      },
      classes: ["swnr"],
    }
  );
  const s = popUpDialog.render(true);
  if (s instanceof Promise) await s;
}

export function initSkills(actor, skillSet) {
  if (skillSet === undefined || skillSet === "") {
    return;
  }
  const items = CONFIG.SWN.skills[skillSet].map((element) => {
    const skillRoot = `swnr.skills.${skillSet}.${element}.`;
    return {
      type: "skill",
      name: game.i18n.localize(skillRoot + "name"),
      system: {
        rank: -1,
        pool: "ask",
        description: game.i18n.localize(skillRoot + "text"),
        source: game.i18n.localize("swnr.skills.labels." + skillSet),
        dice: "2d6",
      },
    };
  });
  actor.createEmbeddedDocuments("Item", items);
}

