/**
 * Items that another item gives its owner: the weapon a piece of cyberware
 * implants, a mutation's claws, the blade an art conjures. See
 * docs/granted-items.md.
 *
 * The granting item lists them in `flags.swnr.grants`, each entry
 *   uuid      the item to copy (usually a compendium item)
 *   when      "always"     while the granting item is on the actor (the default)
 *             "scene"      from when the power is used until the scene ends
 *             "committed"  from when the power is used while its Effort stays
 *                          committed (released by hand or by a refresh)
 *   minLevel  only from this character level (optional)
 *   maxLevel  only up to this character level (optional), so a weapon that
 *             grows can be one entry per step of levels
 *
 * A copy carries `flags.swnr.grantedBy` = { item: <granting item id>, uuid, depth }.
 * A copy can grant in turn (a mutation that brings another mutation and its
 * weapon), but only one step down, so items that grant each other stop there.
 * syncGrantedItems() is the one place that adds and removes copies: it makes
 * the actor's copies match what its granting items allow right now. It runs
 * for the user who made the change, when a granting item is added, removed or
 * its grants edited, when the level or the Effort commitments change, when a
 * power is used, and at the end of a scene.
 */

export const GRANT_TIMINGS = ["always", "scene", "committed"];

/** A copy made by a copy may not grant again. */
const MAX_DEPTH = 2;

/** The grants an item lists, cleaned up. */
export function grantsOf(item) {
  const list = item?.flags?.swnr?.grants;
  if (!Array.isArray(list)) {return [];}
  return list
    .filter((g) => g && typeof g.uuid === "string" && g.uuid)
    .map((g) => ({
      uuid: g.uuid,
      when: GRANT_TIMINGS.includes(g.when) ? g.when : "always",
      minLevel: Number(g.minLevel) || 0,
      maxLevel: Number(g.maxLevel) || 0,
    }));
}

/** @returns {{item: string, uuid: string}|null} what granted this item, if anything */
export function grantedBy(item) {
  const g = item?.flags?.swnr?.grantedBy;
  return g && typeof g.item === "string" ? g : null;
}

/** Does the actor have anything committed for this power? */
function hasCommitment(actor, powerId) {
  const commitments = actor?.system?.effortCommitments;
  if (!commitments || typeof commitments !== "object") {return false;}
  return Object.values(commitments).some((list) =>
    Array.isArray(list) && list.some((c) => c?.powerId === powerId));
}

function levelAllows(actor, grant) {
  const level = Number(actor.system?.level?.value);
  // An actor without a level (an NPC stat block) takes the first step.
  const lvl = Number.isFinite(level) && level > 0 ? level : 1;
  if (grant.minLevel && lvl < grant.minLevel) {return false;}
  if (grant.maxLevel && lvl > grant.maxLevel) {return false;}
  return true;
}

/**
 * May the actor hold a copy of this grant right now? For grants that start on
 * use, this says whether an existing copy may stay, not whether to make one.
 */
function allowed(actor, granter, grant) {
  if (!levelAllows(actor, grant)) {return false;}
  if (granter.type === "cyberware" && granter.system?.disabled) {return false;}
  if (grant.when === "committed" && !hasCommitment(actor, granter.id)) {return false;}
  return true;
}

/** The data for a new copy of a grant, or null if its source is gone. */
async function copyData(granter, grant) {
  const source = await fromUuid(grant.uuid);
  if (!source || source.documentName !== "Item") {
    ui.notifications?.warn(game.i18n.format("swnr.grants.missing", { name: granter.name, uuid: grant.uuid }));
    return null;
  }
  const data = source.toObject();
  delete data._id;
  delete data.folder;
  delete data.sort;
  delete data.ownership;
  const depth = (Number(grantedBy(granter)?.depth) || 0) + 1;
  foundry.utils.setProperty(data, "flags.swnr.grantedBy", { item: granter.id, uuid: grant.uuid, depth });
  foundry.utils.setProperty(data, "_stats.compendiumSource", grant.uuid.startsWith("Compendium.") ? grant.uuid : null);
  // Part of the body, or conjured: it is to hand and weighs nothing.
  if (data.system && "location" in data.system) {data.system.location = "readied";}
  if (data.system && "encumbrance" in data.system) {data.system.encumbrance = 0;}
  return data;
}

const queues = new WeakMap();

/**
 * Make the actor's granted copies match its granting items. Calls for one
 * actor run one after another, so two changes landing together cannot add a
 * copy twice.
 * @param {Actor} actor
 * @param {object} [options]
 * @param {string} [options.used]       the id of a power just used: its "scene"
 *                                      and "committed" grants are added
 * @param {boolean} [options.sceneEnd]  the scene is over: "scene" copies go
 * @returns {Promise<{added: string[], removed: string[]}>}
 */
export function syncGrantedItems(actor, options = {}) {
  if (!actor?.isOwner || !actor.items) {return Promise.resolve({ added: [], removed: [] });}
  const previous = queues.get(actor) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(() => runSync(actor, options));
  queues.set(actor, next);
  return next;
}

async function runSync(actor, { used = null, sceneEnd = false } = {}) {
  const granters = new Map();
  for (const item of actor.items) {
    if (!grantsOf(item).length) {continue;}
    if ((Number(grantedBy(item)?.depth) || 0) >= MAX_DEPTH) {continue;}
    granters.set(item.id, item);
  }

  const remove = [];
  const held = new Set();
  for (const item of actor.items) {
    const from = grantedBy(item);
    if (!from) {continue;}
    const granter = granters.get(from.item);
    const grant = granter && grantsOf(granter).find((g) => g.uuid === from.uuid);
    const key = `${from.item}|${from.uuid}`;
    const keep = grant && !held.has(key) && allowed(actor, granter, grant)
      && !(sceneEnd && grant.when === "scene");
    if (keep) {held.add(key);}
    else {remove.push(item);}
  }

  const create = [];
  for (const granter of granters.values()) {
    for (const grant of grantsOf(granter)) {
      if (held.has(`${granter.id}|${grant.uuid}`)) {continue;}
      if (grant.when !== "always" && granter.id !== used) {continue;}
      if (!allowed(actor, granter, grant)) {continue;}
      const data = await copyData(granter, grant);
      if (data) {create.push(data);}
    }
  }

  if (remove.length) {await actor.deleteEmbeddedDocuments("Item", remove.map((i) => i.id), { swnrGrantSync: true });}
  if (create.length) {await actor.createEmbeddedDocuments("Item", create, { swnrGrantSync: true });}
  return { added: create.map((d) => d.name), removed: remove.map((i) => i.name) };
}

/** A power was used and its cost paid: add what it grants on use. */
export function grantOnUse(power) {
  if (!power?.actor || !grantsOf(power).some((g) => g.when !== "always")) {return Promise.resolve(null);}
  return syncGrantedItems(power.actor, { used: power.id });
}

/**
 * The scene is over: take away the copies that last a scene.
 * @returns {Promise<string[]>} the names of the items taken away
 */
export async function endSceneGrants(actor) {
  if (!actor?.items?.some((i) => grantedBy(i))) {return [];}
  return (await syncGrantedItems(actor, { sceneEnd: true })).removed;
}

/** Does this change to an actor need its granted items checked? */
export function actorChangeNeedsSync(actor, changed) {
  if (!actor.items?.some((i) => grantsOf(i).length || grantedBy(i))) {return false;}
  return foundry.utils.hasProperty(changed, "system.level") || foundry.utils.hasProperty(changed, "system.effortCommitments");
}

/** Do these created, deleted or updated items need the actor's grants checked? */
export function itemsNeedSync(items, changes = null) {
  if (changes) {
    return changes.some((c) => foundry.utils.hasProperty(c, "flags.swnr.grants")
      || foundry.utils.hasProperty(c, "system.disabled"));
  }
  return items.some((i) => grantsOf(i).length);
}
