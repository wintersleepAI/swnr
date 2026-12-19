/**
 * Creating an actor straight from an exported actor JSON file.
 *
 * Core only imports JSON *over* an existing document (right-click > Import Data),
 * so bringing in a character built elsewhere -- e.g. the "Foundry VTT" export of
 * Characters Without Number -- means creating a throwaway actor of the right type
 * first. The sidebar button added here does both steps.
 */

/**
 * Create a new actor from the text of an actor JSON export.
 * @param {string} json     The file contents.
 * @returns {Promise<Actor|null>} The created actor, or null if the file was rejected.
 */
export async function importActorFromJSON(json) {
  let data;
  try {
    data = JSON.parse(json);
  } catch (_err) {
    ui.notifications?.error("swnr.import.invalidJSON", { localize: true });
    return null;
  }

  const type = data?.type;
  const isActor = data && typeof data === "object" && !Array.isArray(data)
    && typeof data.name === "string" && type in CONFIG.Actor.dataModels;
  // An export from another game system can share a type name ("character", "npc")
  // while meaning something else entirely by `system`.
  const systemId = data?._stats?.systemId;
  if (!isActor || (systemId && systemId !== game.system.id)) {
    ui.notifications?.error("swnr.import.notAnActor", { localize: true });
    return null;
  }

  const actor = await getDocumentClass("Actor").create({ name: data.name, type });
  if (!actor) return null;
  try {
    await actor.importFromJSON(json);
  } catch (err) {
    console.error("swnr | Actor import failed", err);
    await actor.delete();
    ui.notifications?.error(game.i18n.format("swnr.import.failed", { error: err.message }));
    return null;
  }
  actor.sheet?.render(true);
  return actor;
}

/**
 * `renderActorDirectory` handler: add the import button beside Create Actor.
 * @param {Application} _app
 * @param {HTMLElement|jQuery} html
 */
export function addActorImportButton(_app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const actions = root?.querySelector(".directory-header .header-actions");
  if (!actions || actions.querySelector(".swnr-import-actor")) return;
  if (!getDocumentClass("Actor").canUserCreate(game.user)) return;

  const button = document.createElement("button");
  button.type = "button";
  button.classList.add("swnr-import-actor");
  button.dataset.tooltip = game.i18n.localize("swnr.import.buttonHint");
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-file-import";
  icon.inert = true;
  const label = document.createElement("span");
  label.textContent = game.i18n.localize("swnr.import.button");
  button.append(icon, label);

  button.addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      const json = await foundry.utils.readTextFromFile(file);
      await importActorFromJSON(json);
    });
    input.click();
  });

  actions.append(button);
}
