/**
 * The party: the world's list of adventuring actors, and the awards the GM hands
 * out to them. The window that shows it is in apps/party-sheet.mjs; this file
 * holds the data and the arithmetic so both can be used from a macro too.
 *
 * Membership is a world setting (an ordered list of actor ids) rather than a flag
 * on each actor: one write changes the party, the order is the GM's, and a copied
 * or exported actor does not carry its membership along with it.
 */

import { refreshActor, resetActorSoak } from './refresh-orchestrator.mjs';

/** Actor types that can be party members. */
export const PARTY_MEMBER_TYPES = ["character", "npc"];

/**
 * Can this actor be added to the party?
 * Only actors in the world's Actors directory: an unlinked token's actor and a
 * compendium actor have no world id to store.
 * @param {Actor} actor
 * @returns {boolean}
 */
export function canJoinParty(actor) {
  return !!actor
    && actor.documentName === "Actor"
    && PARTY_MEMBER_TYPES.includes(actor.type)
    && !actor.isToken
    && !actor.pack
    && game.actors.get(actor.id) === actor;
}

/**
 * The stored member ids, in party order. May name actors that no longer exist.
 * @returns {string[]}
 */
export function getPartyIds() {
  const ids = game.settings.get("swnr", "partyMembers");
  return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
}

/**
 * The party's actors, in party order. Members deleted since they were added are
 * skipped; their ids are dropped the next time the party is saved.
 * @returns {Actor[]}
 */
export function getPartyMembers() {
  return getPartyIds()
    .map((id) => game.actors.get(id))
    .filter((actor) => actor && PARTY_MEMBER_TYPES.includes(actor.type));
}

/**
 * Is this actor in the party?
 * @param {Actor} actor
 * @returns {boolean}
 */
export function isPartyMember(actor) {
  return !!actor && !actor.isToken && !actor.pack && getPartyIds().includes(actor.id);
}

/**
 * Replace the party with these actors, in this order. GM only.
 * @param {Array<Actor|string>} members  Actors or actor ids.
 * @returns {Promise<string[]>} The ids stored.
 */
export async function setPartyMembers(members) {
  const ids = [];
  for (const member of members) {
    const actor = typeof member === "string" ? game.actors.get(member) : member;
    if (canJoinParty(actor) && !ids.includes(actor.id)) ids.push(actor.id);
  }
  await game.settings.set("swnr", "partyMembers", ids);
  return ids;
}

/**
 * Add actors to the end of the party. Actors already in it keep their place.
 * @param {Actor[]} actors
 * @returns {Promise<Actor[]>} The actors that were added.
 */
export async function addPartyMembers(actors) {
  const current = getPartyMembers();
  const added = [];
  for (const actor of actors) {
    if (canJoinParty(actor) && !current.includes(actor) && !added.includes(actor)) added.push(actor);
  }
  if (added.length) await setPartyMembers([...current, ...added]);
  return added;
}

/**
 * Remove actors from the party.
 * @param {Array<Actor|string>} members  Actors or actor ids.
 * @returns {Promise<void>}
 */
export async function removePartyMembers(members) {
  const remove = new Set(members.map((m) => (typeof m === "string" ? m : m.id)));
  const current = getPartyMembers();
  const kept = current.filter((actor) => !remove.has(actor.id));
  if (kept.length !== current.length) await setPartyMembers(kept);
}

/**
 * Move one member to the place of another, shifting the rest.
 * @param {string} movedId   The member being moved.
 * @param {string} targetId  The member whose place it takes.
 * @returns {Promise<void>}
 */
export async function movePartyMember(movedId, targetId) {
  const ids = getPartyMembers().map((actor) => actor.id);
  const from = ids.indexOf(movedId);
  const to = ids.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return;
  ids.splice(from, 1);
  ids.splice(to, 0, movedId);
  await setPartyMembers(ids);
}

/* -------------------------------------------- */
/*  Party tracker                               */
/* -------------------------------------------- */

/**
 * The party's shared score (Heat, by default). The GM names it in the system
 * settings; a blank name turns it off.
 * @returns {{name: string, value: number}|null} Null when the tracker is off.
 */
export function getPartyTracker() {
  const name = (game.settings.get("swnr", "partyTrackerName") ?? "").trim();
  if (!name) return null;
  return { name, value: Number(game.settings.get("swnr", "partyTrackerValue")) || 0 };
}

/**
 * Set the party's shared score. GM only.
 * @param {number} value
 * @returns {Promise<number>} The value stored.
 */
export async function setPartyTracker(value) {
  value = Math.trunc(Number(value) || 0);
  await game.settings.set("swnr", "partyTrackerValue", value);
  return value;
}

/* -------------------------------------------- */
/*  Awards                                      */
/* -------------------------------------------- */

/** The share of an award an NPC member is offered by default; a character's is 1. */
export const NPC_SHARE = 0.5;

/**
 * The share of an award this member gets unless the GM says otherwise: a full
 * share for a character, half for an NPC (a retainer or henchman).
 * @param {Actor} actor
 * @returns {number}
 */
export function defaultShare(actor) {
  return actor?.type === "npc" ? NPC_SHARE : 1;
}

/**
 * Round toward zero to a number of decimal places.
 * The nudge keeps a product that should be whole (9 * 1/3) from landing just under it.
 * @param {number} value
 * @param {number} [decimals]
 * @returns {number}
 */
function roundDown(value, decimals = 0) {
  const factor = 10 ** decimals;
  return Math.trunc(value * factor + Math.sign(value) * 1e-6) / factor;
}

/**
 * Work out what each recipient gets from an award.
 *
 * "each": a full share is `amount`, and everyone gets `amount` times their share.
 * "split": `amount` is divided in proportion to the shares.
 *
 * Amounts round toward zero to what the recipient can hold (see `decimals`). What a
 * split cannot hand out evenly is reported as the remainder; nobody is given the
 * odd credit, that is the table's call.
 * @param {number} amount   The amount entered. May be negative (a cost).
 * @param {Array<{id: string, share?: number, decimals?: number}>} recipients
 *   `share` defaults to 1. `decimals` is how finely this recipient's amount can be
 *   kept: 0 (the default) for whole numbers.
 * @param {"each"|"split"} mode
 * @returns {{amounts: Record<string, number>, total: number, remainder: number}}
 */
export function allocate(amount, recipients, mode) {
  amount = Number(amount) || 0;
  const weights = recipients.map((r) => Math.max(0, Number(r.share ?? 1) || 0));
  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  const amounts = {};
  let total = 0;
  recipients.forEach((r, i) => {
    let raw = amount * weights[i];
    if (mode === "split") raw = weightSum ? raw / weightSum : 0;
    amounts[r.id] = roundDown(raw, r.decimals ?? 0);
    total += amounts[r.id];
  });
  total = roundDown(total, 2);
  return { amounts, total, remainder: mode === "split" ? roundDown(amount - total, 2) : 0 };
}

/**
 * How finely a member's XP is kept. A character's is whole numbers; an NPC's is
 * only a tally, and keeps fractions so that half of a 1 XP award is not lost.
 * @param {Actor} actor
 * @returns {number} Decimal places.
 */
export function xpDecimals(actor) {
  return actor?.type === "npc" ? 2 : 0;
}

/**
 * A member's XP: a character's progress to the next level, or an NPC's tally.
 * @param {Actor} actor
 * @returns {number}
 */
export function getXP(actor) {
  if (actor?.type === "character") return actor.system.level.exp;
  return Number(actor?.system?.xp) || 0;
}

/**
 * The currencies an award can be paid in: the base currency, then each custom
 * currency the GM has named in Currency Settings.
 * @returns {Array<{type: string, label: string}>}
 */
export function getCurrencyChoices() {
  const choices = [{ type: "base", label: game.settings.get("swnr", "baseCurrencyName") }];
  for (let i = 0; i < CONFIG.SWN.maxCustomCurrencyTypes; i++) {
    const label = game.settings.get("swnr", `customCurrencyName${i}`);
    if (label) choices.push({ type: `${i}`, label });
  }
  return choices;
}

/**
 * The stored currency entry an award of a custom currency is paid into: the
 * actor's carried entry of that type, or failing that any entry of the type.
 * @param {object[]} list   An actor's `credits.extraCurrencies`.
 * @param {string} type     A custom currency index ("0".."4").
 * @returns {object|undefined}
 */
function findCurrencyEntry(list, type) {
  return list.find((c) => c.type === type && c.carried) ?? list.find((c) => c.type === type);
}

/**
 * What an actor holds of a currency, in the place an award of it would be paid.
 * @param {Actor} actor
 * @param {string} [type]   "base", or a custom currency index ("0".."4").
 * @returns {number}
 */
export function getCurrencyBalance(actor, type = "base") {
  const credits = actor?.system?.credits;
  if (!credits) return 0;
  if (type === "base") return credits.carriedBase;
  return findCurrencyEntry(credits.extraCurrencies, type)?.value ?? 0;
}

/**
 * Add XP to members. A character's goes toward their next level, in whole XP.
 * An NPC's is only a tally (`system.xp`): it has no levels to buy and no cap.
 * @param {Array<{actor: Actor, amount: number}>} awards
 *   What each member gets; negative takes it away, down to 0. See `allocate`.
 * @returns {Promise<Array<{actor: Actor, before: number, after: number, ready: boolean}>>}
 *   One entry per member changed. `ready` is true when the award carried a
 *   character to the XP needed for their next level.
 */
export async function awardXP(awards) {
  const results = [];
  const updates = [];
  for (const { actor, amount } of awards) {
    if (!PARTY_MEMBER_TYPES.includes(actor?.type)) continue;
    const isCharacter = actor.type === "character";
    const before = getXP(actor);
    const after = Math.max(0, roundDown(before + (Number(amount) || 0), xpDecimals(actor)));
    if (after === before) continue;
    updates.push({ _id: actor.id, [isCharacter ? "system.level.exp" : "system.xp"]: after });
    const next = isCharacter ? actor.system.level.expToLevel : 0;
    results.push({ actor, before, after, ready: next > 0 && after >= next && before < next });
  }
  if (updates.length) await getDocumentClass("Actor").updateDocuments(updates);
  return results;
}

/**
 * Add currency to members.
 * The base currency goes to the carried balance. A custom currency goes to the
 * actor's existing entry of that type (a carried one for preference), or a new
 * carried entry if they have none.
 * @param {Array<{actor: Actor, amount: number}>} awards
 *   What each member gets, in whole units; negative takes it away. See `allocate`.
 * @param {string} [type]   "base", or a custom currency index ("0".."4").
 * @returns {Promise<Array<{actor: Actor, before: number, after: number}>>}
 */
export async function awardCurrency(awards, type = "base") {
  const results = [];
  const updates = [];
  for (const award of awards) {
    const actor = award.actor;
    const amount = Math.trunc(Number(award.amount) || 0);
    if (!amount || !PARTY_MEMBER_TYPES.includes(actor?.type)) continue;
    if (type === "base") {
      const before = actor.system.credits.carriedBase;
      updates.push({ _id: actor.id, "system.credits.carriedBase": before + amount });
      results.push({ actor, before, after: before + amount });
      continue;
    }
    // Work on the stored array: the prepared one carries derived labels.
    const list = foundry.utils.deepClone(actor._source.system.credits.extraCurrencies ?? []);
    let entry = findCurrencyEntry(list, type);
    if (!entry) {
      entry = { name: "", type, value: 0, carried: true };
      list.push(entry);
    }
    const before = entry.value;
    entry.value = before + amount;
    updates.push({ _id: actor.id, "system.credits.extraCurrencies": list });
    results.push({ actor, before, after: entry.value });
  }
  if (updates.length) await getDocumentClass("Actor").updateDocuments(updates);
  return results;
}

/* -------------------------------------------- */
/*  End of scene and rest                       */
/* -------------------------------------------- */

/**
 * End the scene, or rest for the night, for several members at once: what the
 * Scene and Rest buttons on each sheet do, without a chat message apiece.
 * @param {Actor[]} actors
 * @param {"scene"|"day"} cadence
 * @param {object} [options]
 * @param {string[]} [options.frail]  Ids of characters who recover no HP from the rest.
 * @returns {Promise<Array<{actor: Actor, frail: boolean, hp: {before: number, after: number},
 *   strain: {before: number, after: number}, error?: string}>>}
 */
export async function refreshMembers(actors, cadence, { frail = [] } = {}) {
  const results = [];
  for (const actor of actors) {
    const read = () => ({ hp: actor.system.health.value, strain: actor.system.systemStrain.value });
    const before = read();
    const isFrail = cadence === "day" && actor.type === "character" && frail.includes(actor.id);
    const result = { actor, frail: isFrail };
    try {
      await refreshActor({ actor, cadence, frail: isFrail, createChat: false });
      await resetActorSoak(actor);
    } catch (err) {
      // One member's bad data should not stop the rest of the party resting.
      console.error("swnr | Party refresh failed for", actor.name, err);
      result.error = err?.message ?? String(err);
    }
    const after = read();
    result.hp = { before: before.hp, after: after.hp };
    result.strain = { before: before.strain, after: after.strain };
    results.push(result);
  }
  return results;
}
