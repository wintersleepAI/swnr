/**
 * Writing a finished Character Builder draft to the character.
 *
 * The steps each add to one plan (steps.mjs `apply`); nothing touches the
 * actor until applyPlan runs, so a builder closed half way changes nothing.
 *
 *   plan.actor      update data for the actor, by path
 *   plan.items      items to add: { uuid, changes } copies an item and changes
 *                   it by path; { data } creates one from plain data
 *   plan.updates    updates to items the actor already has
 *   plan.gear       equipment package entries (content.mjs#normalizePackage)
 *   plan.credits    money to add, in the base currency
 *   plan.biography  HTML added to the end of the biography
 *   plan.notes      things left for the player to settle, shown at the end
 *   plan.replace    remove the character's skills, features and powers first
 *   plan.rollHp     roll first-level hit points afterwards
 *
 * Two hooks: `swnr.preBuildCharacter(actor, plan, draft)` before anything is
 * written (return false to stop it; change the plan to change what is
 * written), and `swnr.buildCharacter(actor, draft, created)` afterwards.
 */
import { offerFeatureAdvancement, revealPowerTypes, formatLogLine, appendLog, advancementFromItems } from '../advancement.mjs';
import { syncGrantedItems } from '../granted-items.mjs';
import { rollOnTable, normalizePackage } from './content.mjs';

const L = (key, data) => (data
  ? game.i18n.format(`swnr.builder.${key}`, data)
  : game.i18n.localize(`swnr.builder.${key}`));

/** The Powers tab section each kind of power shows in. */
const POWER_TWEAKS = {
  psychic: "showPsychic",
  art: "showArts",
  adept: "showAdept",
  spell: "showSpells",
  mutation: "showMutation",
};

export function newPlan(draft) {
  return {
    actor: {},
    items: [],
    updates: [],
    gear: [],
    credits: 0,
    biography: [],
    notes: [],
    replace: !!draft.options?.replace,
    rollHp: draft.options?.rollHp !== false,
  };
}

/** Item data for one plan entry, or null if its source is gone. */
async function entryData(entry) {
  let data;
  if (entry.uuid) {
    const item = await fromUuid(entry.uuid);
    if (!item) {return null;}
    data = item.toObject();
    delete data._id;
    delete data.folder;
    data.ownership = { default: 0 };
    foundry.utils.setProperty(data, "_stats.compendiumSource", entry.uuid);
  } else {data = foundry.utils.deepClone(entry.data);}
  for (const [path, value] of Object.entries(entry.changes ?? {})) {foundry.utils.setProperty(data, path, value);}
  return data;
}

/** A quantity that may be a dice formula ("1d4"), rolled now. */
async function rollQuantity(quantity) {
  if (typeof quantity !== "string") {return Math.max(1, Number(quantity) || 1);}
  try {
    return Math.max(1, (await new Roll(quantity).evaluate()).total);
  } catch {
    return 1;
  }
}

/**
 * Item data for the plan's equipment. Weapons and armor start readied (armor
 * worn), the rest stowed, unless the entry says where it goes.
 * @returns {Promise<object[]>}
 */
async function gearData(plan) {
  const out = [];
  for (const entry of plan.gear) {
    const quantity = await rollQuantity(entry.quantity);
    let uuid = entry.uuid;
    if (!uuid && entry.table) {
      // A roll on a table of items, e.g. a random piece of salvage.
      const table = await fromUuid(entry.table);
      const results = table ? (await rollOnTable(table)).results : [];
      uuid = results.map((r) => r.documentUuid).find((id) => id?.includes(".Item.")) ?? "";
      if (!uuid) {continue;}
    }
    let data;
    if (uuid) {
      data = await entryData({ uuid });
      if (!data) {
        plan.notes.push(L("finish.missingItem", { name: entry.name || uuid }));
        continue;
      }
    } else {
      data = { type: "item", name: entry.name, system: {} };
    }
    if (entry.name) {data.name = entry.name;}
    data.system ??= {};
    data.system.quantity = quantity;
    const carried = ["weapon", "armor"].includes(data.type);
    data.system.location = entry.location || (carried ? "readied" : "stowed");
    data.system.containerId = "";
    if (data.type === "armor") {data.system.use = data.system.location === "readied";}
    out.push(data);
  }
  return out;
}

/**
 * Write a plan to a character.
 * @param {Actor} actor
 * @param {object} plan
 * @param {object} draft  The draft it came from, for the hooks.
 * @returns {Promise<Item[]|null>}  The items created, or null if a hook stopped it.
 */
export async function applyPlan(actor, plan, draft) {
  if (Hooks.call("swnr.preBuildCharacter", actor, plan, draft) === false) {return null;}

  // 1. Clear what is being replaced. Copies a granting item made go with it.
  if (plan.replace) {
    const ids = actor.items.filter((i) => ["skill", "feature", "power"].includes(i.type)).map((i) => i.id);
    if (ids.length) {await actor.deleteEmbeddedDocuments("Item", ids);}
    plan.actor["system.health_max_modified"] = 0;
    // The class that went set these; the new class or Edges set them again.
    plan.actor["system.hitDie"] = actor.system.schema.getField("hitDie").initial;
    if (!("system.class" in plan.actor)) {plan.actor["system.class"] = "";}
  }

  // 2. The actor's own fields.
  const update = { ...plan.actor };
  if (plan.credits) {
    update["system.credits.carriedBase"] = (Number(actor._source.system.credits?.carriedBase) || 0) + plan.credits;
  }
  if (plan.biography.length) {
    update["system.biography"] = `${actor._source.system.biography ?? ""}${plan.biography.join("")}`;
  }
  const line = formatLogLine([L("finish.logLine")], draft.gameLabel);
  update["system.advancementLog"] = appendLog(actor.system.advancementLog, line);

  // 3. Items. Skip a feature or power the character already has by that name.
  const data = [];
  const owned = (d) => !plan.replace && ["feature", "power"].includes(d.type)
    && actor.items.some((i) => i.type === d.type && i.name === d.name);
  for (const entry of plan.items) {
    const itemData = await entryData(entry);
    if (itemData && !owned(itemData) && !data.some((d) => d.type === itemData.type && d.name === itemData.name && d.type !== "item")) {
      data.push(itemData);
    }
  }
  data.push(...await gearData(plan));
  for (const d of data) {
    const tweak = d.type === "power" ? POWER_TWEAKS[d.system?.subType] : (d.type === "cyberware" ? "showCyberware" : null);
    if (tweak && !actor.system.tweak?.[tweak]) {update[`system.tweak.${tweak}`] = true;}
  }

  await actor.update(update);
  // swnrBuilder: the actor leaves attack bonus, hit die and the Powers tab to
  // the awaited calls below, so the hit point roll sees the class's hit die.
  const created = data.length
    ? await actor.createEmbeddedDocuments("Item", data, { swnrBuilder: true })
    : [];
  if (plan.updates.length) {await actor.updateEmbeddedDocuments("Item", plan.updates);}
  await offerFeatureAdvancement(actor, created);
  // With nothing setting it (no class, no On Target), the attack bonus is half
  // the level rounded down: +0 for a new character, where a blank sheet has +1.
  const level = Number(actor.system.level?.value) || 1;
  if (!advancementFromItems(actor.items, level, { hitDie: false }).ab) {
    const ab = Math.floor(level / 2);
    if (Number(actor.system.ab) !== ab) {await actor.update({ "system.ab": ab });}
  }
  await revealPowerTypes(actor, created);
  await syncGrantedItems(actor);

  // 4. Hit points, from the hit die the class or Edges just set.
  if (plan.rollHp && typeof actor.system.rollHitDice === "function") {
    await actor.system.rollHitDice(true, { confirm: false, fill: true });
  } else {
    actor.system._calculateResourcePools?.();
  }

  await actor.unsetFlag("swnr", "builderDraft");
  Hooks.callAll("swnr.buildCharacter", actor, draft, created);
  return created;
}

/**
 * Unpack an equipment package dropped on a character: what it always holds,
 * and its money. What it leaves to choose is the Character Builder's to offer.
 * @param {Actor} actor
 * @param {Item} item  A gear item with `flags.swnr.package`.
 * @returns {Promise<Item[]>}  The items added.
 */
export async function unpackPackage(actor, item) {
  const pack = normalizePackage(item.flags?.swnr?.package);
  const plan = { gear: pack.items, notes: [] };
  const data = await gearData(plan);
  const created = data.length ? await actor.createEmbeddedDocuments("Item", data) : [];
  if (pack.credits) {
    await actor.update({
      "system.credits.carriedBase": (Number(actor._source.system.credits?.carriedBase) || 0) + pack.credits,
    });
  }
  ui.notifications.info(L(pack.choose ? "package.unpackedChoices" : "package.unpacked", {
    name: item.name, actor: actor.name, count: created.length,
  }));
  for (const note of plan.notes) {ui.notifications.warn(note);}
  return created;
}
