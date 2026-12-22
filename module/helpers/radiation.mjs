/**
 * Radiation saves (AWN p. 55). The interval between saves is the GM's, from
 * the intensity of the radiation and the gear worn; this rolls one save.
 *
 *   - A Physical save. On a success the PC gains 1d4 System Strain; if that
 *     would push them past their maximum, the save fails instead.
 *   - On a failure the PC loses 1d6 Constitution, kept here in the attribute's
 *     temporary column (`system.stats.con.temp`) and recovered a point a day by
 *     hand. System Strain past the new maximum is lost. Below Constitution 3
 *     they die in 3d12 hours without TL4 care.
 *   - Rad Mutation (setting `radMutation`): a natural 20 gives a random
 *     positive mutation, a natural 1 a negative one.
 */
import { applyChatMessageMode, getChatMessageMode } from './utils.mjs';

const MUTATION_TABLES = {
  positive: "Compendium.swnr.awn-roll-tables.RollTable.OgzVdmkGUTzuF1mE",
  negative: "Compendium.swnr.awn-roll-tables.RollTable.8GMW1C2DchBFJGJW",
};

const t = (key, data) => (data
  ? game.i18n.format(`swnr.chat.radiation.${key}`, data)
  : game.i18n.localize(`swnr.chat.radiation.${key}`));

/**
 * Ask for the save's modifier.
 * @returns {Promise<number|null>}  Null if cancelled.
 */
async function promptModifier(actor) {
  const content = await foundry.applications.handlebars.renderTemplate("systems/swnr/templates/dialogs/roll-save.hbs", {});
  const value = await foundry.applications.api.DialogV2.prompt({
    window: { title: t("title", { name: actor.name }) },
    content,
    ok: {
      label: game.i18n.localize("swnr.chat.roll"),
      callback: (_event, button) => button.form.elements.modifier?.value ?? "0",
    },
    rejectClose: false,
  });
  if (value === null || value === undefined) return null;
  const modifier = parseInt(value);
  return Number.isNaN(modifier) ? 0 : modifier;
}

/**
 * Roll a radiation save for a character and apply what follows.
 * @param {Actor} actor
 * @param {object} [options]
 * @param {number} [options.modifier]  The save's modifier; asked for when omitted.
 * @returns {Promise<object|null>}  What happened, or null if nothing was rolled.
 */
export async function rollRadiationSave(actor, { modifier } = {}) {
  if (actor?.type !== "character") {
    ui.notifications?.warn(t("charactersOnly"));
    return null;
  }
  if (!actor.isOwner) {
    ui.notifications?.warn(game.i18n.format("swnr.chat.trauma.notOwner", { name: actor.name }));
    return null;
  }
  if (modifier === undefined) modifier = await promptModifier(actor);
  if (modifier === null) return null;

  const target = Number(actor.system.save.physical) - modifier;
  const save = await new Roll("1d20").evaluate();
  const natural = save.dice[0]?.total ?? save.total;
  const rolls = [save];
  const lines = [];
  const result = { saved: save.total >= target, natural, strain: 0, conLoss: 0, dyingHours: null, mutation: null };

  const strain = actor.system.systemStrain;
  if (result.saved) {
    const gain = await new Roll("1d4").evaluate();
    rolls.push(gain);
    if (strain.value + gain.total > strain.max) {
      result.saved = false;
      lines.push(t("strainOver", { amount: gain.total, value: strain.value, max: strain.max }));
    } else {
      result.strain = gain.total;
      await actor.update({ "system.systemStrain.value": strain.value + gain.total });
      lines.push(t("strainGain", { amount: gain.total, value: strain.value + gain.total, max: strain.max }));
    }
  }

  if (!result.saved) {
    const loss = await new Roll("1d6").evaluate();
    rolls.push(loss);
    const conBefore = actor.system.stats.con.total;
    const temp = Number(actor._source.system.stats.con.temp) || 0;
    // The schema keeps the temporary column at -18 or above.
    const newTemp = Math.max(temp - loss.total, -18);
    result.conLoss = temp - newTemp;
    await actor.update({ "system.stats.con.temp": newTemp });
    const conAfter = actor.system.stats.con.total;
    lines.push(t("conLoss", { amount: loss.total, before: conBefore, after: conAfter }));
    if (result.conLoss < loss.total) lines.push(t("conClamped"));

    const max = actor.system.systemStrain.max;
    if (actor.system.systemStrain.value > max) {
      const kept = Math.max(max, 0);
      lines.push(t("strainLost", { amount: actor.system.systemStrain.value - kept, max: kept }));
      await actor.update({ "system.systemStrain.value": kept });
    }
    lines.push(t("hpNote"));
    if (conAfter < 3) {
      const hours = await new Roll("3d12").evaluate();
      rolls.push(hours);
      result.dyingHours = hours.total;
      lines.push(t("dying", { hours: hours.total }));
    } else {
      lines.push(t("recovery"));
    }
  }

  const d20 = save.dice[0]?.faces === 20;
  if (game.settings.get("swnr", "radMutation") && d20 && (natural === 20 || natural === 1)) {
    result.mutation = natural === 20 ? "positive" : "negative";
    lines.push(t(natural === 20 ? "mutationPositive" : "mutationNegative"));
  }

  const esc = foundry.utils.escapeHTML;
  const chatData = {
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls,
    content: `<div class="swnr chat-card radiation-card">
      <h4>${esc(t("title", { name: actor.name }))}</h4>
      <h4 class="${result.saved ? "save-success" : "save-failure"}">${esc(t(result.saved ? "saved" : "failed", { target }))}</h4>
      ${await save.render()}
      <ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
    </div>`,
  };
  applyChatMessageMode(chatData, getChatMessageMode());
  await getDocumentClass("ChatMessage").create(chatData);

  if (result.mutation) {
    const table = await fromUuid(MUTATION_TABLES[result.mutation]);
    if (table) await table.draw();
    else ui.notifications?.warn(t("noMutationTable"));
  }
  return result;
}

/**
 * A radiation save for each selected token's character, or the user's own
 * character when nothing is selected. For a macro: `swnr.radiationSave()`.
 * @param {object} [options]  Passed to rollRadiationSave.
 */
export async function radiationSaveForSelected(options = {}) {
  const actors = (canvas?.tokens?.controlled ?? []).map((tk) => tk.actor).filter((a) => a?.type === "character");
  if (!actors.length && game.user.character) actors.push(game.user.character);
  if (!actors.length) {
    ui.notifications?.warn(t("noneSelected"));
    return [];
  }
  const results = [];
  for (const actor of actors) results.push(await rollRadiationSave(actor, options));
  return results;
}
