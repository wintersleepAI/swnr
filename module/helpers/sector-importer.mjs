/**
 * A one-time pointer to the SWN Importer module.
 *
 * The importer turns a Sectors Without Number export into a hex-map scene with
 * journals and map notes. It is a separate, system-agnostic module and stays
 * that way: it ships 3 MB of map art that only Stars Without Number tables use,
 * and the scenes and journals it has already made in people's worlds point at its
 * own module paths. So the system does not bundle it; it tells the GM once per
 * world that it exists and how to get it.
 *
 * Nothing else in the system depends on this file.
 */

const MODULE_ID = "swn-importer";
// Always the newest release. 1.0.0 and later run on v13 and v14.
const MANIFEST_URL =
  "https://github.com/wintersleepAI/swn-importer/releases/latest/download/module.json";
// Older copies call the bare `mergeObject` global, which v14 removed, so a GM who
// has one installed is told to update it before enabling it.
const FIRST_V14_VERSION = "1.0.0";

/**
 * Whisper the note to the GM if this world has not had it yet.
 * Call once, from the ready hook.
 * @returns {Promise<void>}
 */
export async function suggestSectorImporter() {
  // One GM posts it, so two GMs loading together do not both whisper.
  if (!game.users.activeGM?.isSelf) return;
  if (game.settings.get("swnr", "sectorImporterSuggested")) return;

  const module = game.modules.get(MODULE_ID);
  if (module?.active) {
    // Already in use here; nothing to suggest, now or later.
    await game.settings.set("swnr", "sectorImporterSuggested", true);
    return;
  }

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/swnr/templates/chat/sector-importer.hbs",
    {
      installed: Boolean(module),
      outdated: Boolean(module?.version) && foundry.utils.isNewerVersion(FIRST_V14_VERSION, module.version),
      manifestUrl: MANIFEST_URL,
    }
  );
  await getDocumentClass("ChatMessage").create({
    content,
    whisper: [game.user.id],
    speaker: { alias: game.i18n.localize("swnr.sectorImporter.speaker") },
  });
  await game.settings.set("swnr", "sectorImporterSuggested", true);
}
