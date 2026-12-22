/**
 * What damage does to an actor beyond the hit points: the reminders and checks
 * of AWN pp. 48, 52-53, also used for the other games.
 *
 *   - A PC at 0 HP is Mortally Wounded and dies at the end of the sixth round,
 *     or at once if they take more damage. An unremarkable NPC dies at 0 HP.
 *   - Major Injuries (setting `majorInjuries`): a PC who drops to 0 HP in the
 *     same fight (AWN) or scene (CWN) as a Traumatic Hit risks one; without the Traumatic Hit rules,
 *     one dropped by a hit that does 5 or more past their hit points does. A
 *     Physical save avoids it; a failure rolls on the table.
 *   - Glass PCs (setting `glassPCs`): more than 10 damage from attacks in a
 *     scene leaves the victim Mortally Wounded whatever their hit points.
 *
 * `planDamage` works out where damage goes without changing anything, so the
 * apply dialog can show it; chat.mjs applyHealthDropToActor applies the plan
 * and calls `postLethalityCard` with the notes.
 */
import { applyChatMessageMode, chatMode, chatModeOption, getChatMessageMode } from './utils.mjs';
import { askGM } from '../documents/combat.mjs';

/** The Major Injury tables, by the `majorInjuries` setting. */
export const MAJOR_INJURY_TABLES = {
  awn: "Compendium.swnr.awn-roll-tables.RollTable.AwnMajorInjury01",
  cwn: "Compendium.swnr.cwn-roll-tables.RollTable.CwnMajorInjury01",
};

const t = (key, data) => (data
  ? game.i18n.format(`swnr.chat.lethality.${key}`, data)
  : game.i18n.localize(`swnr.chat.lethality.${key}`));

/**
 * Where damage would go on an actor: armor Damage Reduction, then (with CWN
 * armor) the Soak of readied armor and an NPC's base Soak, then hit points.
 * Changes nothing.
 * @param {Actor} actor
 * @param {number} total  Damage, or negative for healing.
 * @returns {object|null}  Null for an actor without hit points.
 */
export function planDamage(actor, total) {
  const health = actor?.system?.health;
  if (!health) return null;
  let remaining = Number(total) || 0;
  const plan = { total: remaining, dr: 0, soak: [], npcSoak: null };
  const readied = (i) => i.type === "armor" && i.system.use && i.system.location === "readied";

  if (remaining > 0) {
    plan.dr = actor.items.filter((i) => readied(i) && i.system.dr > 0).reduce((acc, i) => acc + i.system.dr, 0);
    remaining = Math.max(remaining - plan.dr, 0);
  }
  if (game.settings.get("swnr", "useCWNArmor") && remaining > 0) {
    for (const armor of actor.items.filter((i) => readied(i) && i.system.soak?.value > 0)) {
      if (remaining <= 0) break;
      const before = armor.system.soak.value;
      const after = Math.max(before - remaining, 0);
      remaining -= before - after;
      plan.soak.push({ id: armor.id, before, after });
    }
    if (remaining > 0 && actor.type === "npc") {
      const before = actor.system.baseSoakTotal?.value ?? 0;
      const after = Math.max(before - remaining, 0);
      remaining -= before - after;
      plan.npcSoak = { before, after };
    }
  }
  plan.hpDamage = remaining;
  plan.hpBefore = health.value;
  plan.hpAfter = Math.clamp(health.value - remaining, 0, health.max);
  return plan;
}

/**
 * The fight an actor is in: the started combat holding it, or "scene".
 * @param {Actor} actor
 * @returns {string}
 */
export function currentFight(actor) {
  const combat = game.combats?.find(
    (c) => c.started && c.combatants.some((cb) => cb.actor?.uuid === actor.uuid)
  );
  return combat?.id ?? "scene";
}

/**
 * What a damage plan means for the actor beyond its hit points.
 * @param {Actor} actor
 * @param {object|null} plan       From planDamage().
 * @param {object} [options]
 * @param {boolean} [options.traumatic=false]   The damage is a Traumatic Hit.
 * @param {boolean} [options.fromAttack=false]  The damage is from an attack.
 * @returns {{notes: string[], hpAfter: number, glassTally: number|null, fight: string}}
 *   `notes` holds "dies", "mortal", "npcDown", "majorInjury" and "glass";
 *   `hpAfter` is the plan's, or 0 when Glass PCs puts the actor down.
 */
export function lethalityNotes(actor, plan, { traumatic = false, fromAttack = false } = {}) {
  const fight = currentFight(actor);
  const result = { notes: [], hpAfter: plan?.hpAfter ?? 0, glassTally: null, fight };
  if (!plan || plan.hpDamage <= 0) return result;
  const isPC = actor.type === "character";

  const glass = game.settings.get("swnr", "glassPCs");
  if (fromAttack && (glass === "all" || (glass === "pcs" && isPC))) {
    result.glassTally = (Number(actor.getFlag("swnr", "glassDamage")) || 0) + plan.hpDamage;
    if (result.glassTally > 10 && result.hpAfter > 0) {
      result.notes.push("glass");
      result.hpAfter = 0;
    }
  }

  if (plan.hpBefore <= 0) {
    if (isPC) result.notes.push("dies");
    return result;
  }
  if (result.hpAfter > 0) return result;
  result.notes.push(isPC ? "mortal" : "npcDown");

  const injuries = game.settings.get("swnr", "majorInjuries");
  if (isPC && injuries !== "off") {
    // AWN counts a Traumatic Hit in the same fight, CWN (p. 41) in the same
    // scene; the flag is cleared when the scene ends.
    const earlier = actor.getFlag("swnr", "traumaticHit");
    const sameWindow = injuries === "cwn" ? !!earlier : earlier === fight;
    const atRisk = game.settings.get("swnr", "useTrauma")
      ? traumatic || sameWindow
      : plan.hpDamage - plan.hpBefore >= 5;
    if (atRisk) result.notes.push("majorInjury");
  }
  return result;
}

/**
 * The text of a note.
 * @param {string} note
 * @param {Actor} actor
 * @returns {string}
 */
export function describeNote(note, actor) {
  return t(note, { name: actor.name });
}

/**
 * Post the notes on damage just applied. An NPC going down alone posts
 * nothing; the token is already marked defeated.
 * @param {Actor} actor
 * @param {{notes: string[]}} lethality  From lethalityNotes().
 * @param {object} [options]
 * @param {boolean} [options.whisper]  Whisper to the GM; else the chat's mode.
 */
export async function postLethalityCard(actor, lethality, { whisper } = {}) {
  const notes = lethality.notes.filter((n) => n !== "npcDown");
  if (!notes.length) return;
  const esc = foundry.utils.escapeHTML;
  const majorInjury = notes.includes("majorInjury");
  const table = MAJOR_INJURY_TABLES[game.settings.get("swnr", "majorInjuries")] ?? null;
  const items = notes.map((n) => `<li>${esc(describeNote(n, actor))}</li>`).join("");
  const button = majorInjury
    ? `<div class="card-buttons flex-center"><button type="button" class="major-injury-save">
         <i class="fas fa-dice-d20"></i> ${esc(t("rollSave"))}</button></div>`
    : "";
  const chatData = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="swnr chat-card lethality-card">
      <h4>${esc(t("title", { name: actor.name }))}</h4><ul>${items}</ul>${button}</div>`,
    flags: { swnr: { lethality: { actorUuid: actor.uuid, majorInjury, table } } },
  };
  if (whisper === true) applyChatMessageMode(chatData, chatMode("gm"));
  else applyChatMessageMode(chatData, getChatMessageMode());
  await getDocumentClass("ChatMessage").create(chatData);
}

/**
 * The Major Injury save from a lethality card: a Physical save, and on a
 * failure a roll on the Major Injuries table.
 * @param {ChatMessage} message
 */
export async function rollMajorInjurySave(message) {
  const flag = message.getFlag("swnr", "lethality");
  if (!flag?.majorInjury || flag.rolled) return;
  const actor = fromUuidSync(flag.actorUuid);
  if (!actor) return;
  if (!actor.isOwner) {
    ui.notifications?.warn(game.i18n.format("swnr.chat.trauma.notOwner", { name: actor.name }));
    return;
  }
  const target = Number(actor.system.save?.physical);
  if (!Number.isFinite(target)) return;
  const roll = await new Roll("1d20").evaluate();
  const success = roll.total >= target;
  const whispered = message.whisper?.length > 0;
  const chatData = {
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls: [roll],
    content: await foundry.applications.handlebars.renderTemplate("systems/swnr/templates/chat/save-throw.hbs", {
      title: t("saveTitle"),
      save_text: t(success ? "saveSuccess" : "saveFailure", { name: actor.name, target }),
      success,
      saveRoll: await roll.render(),
    }),
  };
  applyChatMessageMode(chatData, whispered ? chatMode("gm") : getChatMessageMode());
  await getDocumentClass("ChatMessage").create(chatData);
  await markMajorInjuryRolled(message);

  if (success) return;
  const table = flag.table ? await fromUuid(flag.table) : null;
  if (!table) {
    ui.notifications?.warn(t("noTable"));
    return;
  }
  await table.draw(whispered ? chatModeOption("gm") : {});
}

/** Record that a card's save was rolled; a player's client asks the GM to. */
async function markMajorInjuryRolled(message) {
  if (message.canUserModify(game.user, "update")) {
    return message.update({ "flags.swnr.lethality.rolled": true });
  }
  return askGM("swnr.markMajorInjuryRolled", { messageId: message.id });
}

/** What a player's client may ask of the GM's for a lethality card. */
export const LETHALITY_QUERIES = {
  "swnr.markMajorInjuryRolled": async ({ messageId }) => {
    const message = game.messages.get(messageId);
    if (!message?.getFlag("swnr", "lethality")?.majorInjury) return false;
    await message.update({ "flags.swnr.lethality.rolled": true });
    return true;
  },
};

/**
 * Wire a lethality card's save button.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function lethalityListeners(message, html) {
  const button = html.querySelector?.("button.major-injury-save");
  if (!button) return;
  if (message.getFlag("swnr", "lethality")?.rolled) {
    button.disabled = true;
    return;
  }
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      await rollMajorInjurySave(message);
    } finally {
      if (!message.getFlag("swnr", "lethality")?.rolled) button.disabled = false;
    }
  });
}

/**
 * The flags that a scene's end clears: the Glass PCs tally, and the Traumatic
 * Hit taken (a fight is over by then).
 * @param {Actor} actor
 * @returns {object}  Update data, empty when there is nothing to clear.
 */
export function sceneEndLethalityUpdate(actor) {
  const update = {};
  if (actor.getFlag("swnr", "glassDamage")) update["flags.swnr.glassDamage"] = 0;
  if (actor.getFlag("swnr", "traumaticHit")) update["flags.swnr.traumaticHit"] = null;
  return update;
}
