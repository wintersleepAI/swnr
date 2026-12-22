import { chatModeOption } from '../helpers/utils.mjs';
import { endTotalDefense } from '../helpers/total-defense.mjs';

/**
 * Combat for the Without Number games: initiative by side, and an optional
 * reroll each round. Both are world settings (helpers/register-settings.mjs):
 *
 *   initiativeMode    "individual" - every combatant rolls for themselves
 *                     "side"       - each side rolls once and acts together
 *   initiativeReroll  roll again when a round ends
 *
 * A side's initiative is written to each of its combatants, so the tracker, the
 * turn order and other modules read it as they would any initiative.
 */

/* -------------------------------------------- */
/*  Settings                                    */
/* -------------------------------------------- */

/** @returns {boolean} Is initiative rolled once for each side? */
export function isSideInitiative() {
  return game.settings.get("swnr", "initiativeMode") === "side";
}

/** @returns {boolean} Is initiative rolled again each round? */
export function isInitiativeRerolled() {
  return game.settings.get("swnr", "initiativeReroll");
}

/**
 * onChange for the initiative mode: the two modes break ties differently, so put
 * combats already under way into the new order.
 */
export function refreshCombatOrder() {
  for (const combat of game.combats ?? []) combat.setupTurns();
  ui.combat?.render();
}

/* -------------------------------------------- */
/*  Sides                                       */
/* -------------------------------------------- */

/**
 * The side a combatant fights on, as a token disposition. Anything a player owns
 * is on the Friendly side whatever its token says, since new actors' tokens are
 * Hostile until someone changes them; everything else goes by its token.
 * @param {Combatant} combatant
 * @returns {number} A value of CONST.TOKEN_DISPOSITIONS.
 */
export function getCombatantSide(combatant) {
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  if (combatant.hasPlayerOwner) return FRIENDLY;
  return combatant.token?.disposition
    ?? combatant.actor?.prototypeToken?.disposition
    ?? HOSTILE;
}

/**
 * A side's name, from core's own disposition labels.
 * @param {number} side
 * @returns {string}
 */
function getSideLabel(side) {
  const key = Object.entries(CONST.TOKEN_DISPOSITIONS).find(([, value]) => value === side)?.[0];
  return key ? game.i18n.localize(`TOKEN.DISPOSITION.${key}`) : String(side);
}

/**
 * The initiative a side already has: the value most of its members share. One
 * the GM has moved by hand does not speak for the side.
 * @param {Combatant[]} members
 * @returns {number|null} Null when nobody on the side has rolled.
 */
function getSideInitiative(members) {
  const counts = new Map();
  for (const { initiative } of members) {
    if (initiative !== null) counts.set(initiative, (counts.get(initiative) ?? 0) + 1);
  }
  let best = null;
  for (const [value, count] of counts) {
    if ((best === null) || (count > counts.get(best))) best = value;
  }
  return best;
}

/** A flat modifier as a formula suffix: ` + 2`, ` - 1`, or nothing for zero. */
function signed(value) {
  if (!value) return '';
  return value < 0 ? ` - ${Math.abs(value)}` : ` + ${value}`;
}

/**
 * One side's initiative roll: 1d8 plus the best modifier among its members. A
 * member who rolls initiative twice (the Alert focus) lets the side do so.
 * @param {Combatant[]} members
 * @returns {{roll: Roll, best: Combatant|null}} The unevaluated roll, and the
 *   member whose modifier it uses, if any member has one.
 */
function getSideRoll(members) {
  let best = null;
  let bestMod = 0;
  let adv = false;
  for (const member of members) {
    const parts = member.actor?.getInitiativeParts?.();
    if (!parts) continue;
    adv ||= parts.adv;
    if ((best === null) || (parts.total > bestMod)) {
      best = member;
      bestMod = parts.total;
    }
  }
  const formula = `${adv ? "2d8kh1" : "1d8"}${signed(bestMod)}`;
  return { roll: new Roll(formula), best: bestMod ? best : null };
}

/* -------------------------------------------- */
/*  Asking the GM                               */
/* -------------------------------------------- */

/**
 * Have the active GM's client do something this user has no permission for.
 * @param {string} name  A key of QUERIES.
 * @param {object} data
 * @returns {Promise<boolean>} Did the GM do it? False with no GM connected.
 */
export async function askGM(name, data) {
  const gm = game.users.activeGM;
  if (!gm) return false;
  try {
    return (await gm.query(name, data, { timeout: 10000 })) === true;
  } catch (err) {
    console.warn(`SWNR | The GM did not answer "${name}"`, err);
    return false;
  }
}

/**
 * What a player's client may ask of the GM's (see askGM). Both act on the combat
 * as it stands for the GM and take no values from the player.
 */
const QUERIES = {
  /** End the round, rerolling initiative on the way. */
  "swnr.nextRound": async ({ combatId, round }) => {
    const combat = game.combats.get(combatId);
    // The round is checked so that a request arriving twice ends one round.
    if (!combat?.started || (combat.round !== round)) return false;
    await combat.nextRound();
    return true;
  },

  /** Give a combatant's initiative to the rest of its side. */
  "swnr.shareSideInitiative": async ({ combatId, combatantId }) => {
    const combat = game.combats.get(combatId);
    const source = combat?.combatants.get(combatantId);
    if (!source || (source.initiative === null) || !isSideInitiative()) return false;
    const side = getCombatantSide(source);
    const updates = combat.combatants
      .filter(c => (c.initiative !== source.initiative) && (getCombatantSide(c) === side))
      .map(c => ({ _id: c.id, initiative: source.initiative }));
    if (updates.length) await combat.updateEmbeddedDocuments("Combatant", updates, { turnEvents: false });
    return true;
  },
};

/** Register the queries above. Call once, during init. */
export function registerCombatQueries() {
  Object.assign(CONFIG.queries, QUERIES);
}

/* -------------------------------------------- */
/*  Documents                                   */
/* -------------------------------------------- */

export class SWNCombat extends foundry.documents.Combat {

  /**
   * In side mode, roll once for each side the given combatants are on.
   *
   * A side rolls afresh when nobody on it has an initiative, or when a combatant
   * who already has one is asked to roll again; the result goes to every member.
   * Otherwise the side has rolled and the newcomers take the roll it made.
   * @override
   */
  async rollInitiative(ids, options = {}) {
    // An explicit formula is a request to roll for those combatants alone.
    if (!isSideInitiative() || options.formula) return super.rollInitiative(ids, options);
    const { updateTurn = true, messageOptions = {} } = options;
    ids = typeof ids === "string" ? [ids] : ids;

    const asked = new Map();
    for (const id of ids) {
      const combatant = this.combatants.get(id);
      if (!combatant?.isOwner) continue;
      const side = getCombatantSide(combatant);
      if (!asked.has(side)) asked.set(side, []);
      asked.get(side).push(combatant);
    }

    const updates = [];
    const messages = [];
    const shared = [];
    for (const [side, combatants] of asked) {
      const members = this.combatants.filter(c => getCombatantSide(c) === side);
      const standing = combatants.some(c => c.initiative !== null) ? null : getSideInitiative(members);
      if (standing !== null) {
        for (const c of combatants) updates.push({ _id: c.id, initiative: standing });
        continue;
      }

      const { roll, best } = getSideRoll(members);
      await roll.evaluate();
      for (const c of members) {
        if (c.isOwner) updates.push({ _id: c.id, initiative: roll.total });
      }
      // A player rolls for their side but can only write to their own
      // combatants; the GM's client passes the result on to the rest.
      if (members.some(c => !c.isOwner)) shared.push(combatants[0].id);

      messages.push(await this.#getSideMessage(side, members, roll, best, messageOptions));
    }
    if (!updates.length) return this;

    // As core does: keep the turn on the same combatant unless told otherwise.
    const updateOptions = { turnEvents: false };
    if (!updateTurn) updateOptions.combatTurn = this.turn;
    await this.updateEmbeddedDocuments("Combatant", updates, updateOptions);
    for (const combatantId of shared) {
      const done = await askGM("swnr.shareSideInitiative", { combatId: this.id, combatantId });
      if (!done) ui.notifications.warn("swnr.combat.sideNeedsGM", { localize: true });
    }

    messages.forEach((message, i) => {
      if (i > 0) message.sound = null; // One sound for the whole set.
    });
    await getDocumentClass("ChatMessage").create(messages);
    return this;
  }

  /* -------------------------------------------- */

  /**
   * Chat data for one side's roll.
   * @param {number} side
   * @param {Combatant[]} members
   * @param {Roll} roll            The evaluated roll.
   * @param {Combatant|null} best  The member whose modifier was used.
   * @param {object} messageOptions
   * @returns {Promise<object>}
   */
  async #getSideMessage(side, members, roll, best, messageOptions) {
    const { escapeHTML } = foundry.utils;
    const label = game.i18n.format("swnr.combat.side", { side: getSideLabel(side) });
    let flavor = game.i18n.format("swnr.combat.sideRollsInitiative", { side: escapeHTML(label) });
    // Naming a hidden combatant would give it away.
    if (best && !best.hidden) {
      flavor += ` <span class="swnr-initiative-best">${game.i18n.format("swnr.combat.sideBestModifier", {
        name: escapeHTML(best.name),
      })}</span>`;
    }
    const messageData = foundry.utils.mergeObject({
      speaker: getDocumentClass("ChatMessage").getSpeaker({ alias: label }),
      flavor,
      flags: { "core.initiativeRoll": true },
    }, messageOptions);

    // A side nobody can see rolls where nobody can see, as core does for a
    // hidden combatant.
    const visibility = members.every(c => c.hidden) ? chatModeOption("gm") : {};
    return roll.toMessage(messageData, { create: false, ...visibility });
  }

  /* -------------------------------------------- */

  /**
   * The Roll NPCs button. In side mode it leaves out any side with a player's
   * character on it, which would otherwise be rolled for by the first allied NPC.
   * @override
   */
  async rollNPC(options = {}) {
    if (!isSideInitiative()) return super.rollNPC(options);
    const playerSides = new Set(
      this.combatants.filter(c => c.hasPlayerOwner).map(getCombatantSide)
    );
    const ids = this.combatants
      .filter(c => c.isOwner && (c.initiative === null) && !playerSides.has(getCombatantSide(c)))
      .map(c => c.id);
    return this.rollInitiative(ids, options);
  }

  /* -------------------------------------------- */

  /**
   * Roll initiative again for everyone still in the fight.
   * @returns {Promise<this>}
   */
  async rerollInitiative() {
    const ids = this.combatants.filter(c => c.isOwner && !c.isDefeated).map(c => c.id);
    if (ids.length) await this.rollInitiative(ids);
    return this;
  }

  /* -------------------------------------------- */

  /**
   * Reroll initiative as the round ends, when the world is set to.
   *
   * The reroll comes before the round changes, so that the new round opens on
   * whoever is first in the new order and their turn starts as any other does.
   * Until then the turn stays with the combatant whose turn is ending.
   * @override
   */
  async nextRound() {
    if (!this.started || !isInitiativeRerolled()) return super.nextRound();

    // A player ending the last turn of the round can only roll for their own
    // combatants, so the GM's client ends the round for them.
    if (!game.user.isGM) {
      const round = this.round;
      if (await askGM("swnr.nextRound", { combatId: this.id, round })) return this;
      // No GM to roll: carry on in the old order. Unless the round moved on
      // while waiting, when ending it again would skip one.
      return this.round === round ? super.nextRound() : this;
    }

    await this.rerollInitiative();
    return super.nextRound();
  }

  /* -------------------------------------------- */

  /**
   * Total Defense lasts until the combatant's next turn (helpers/total-defense.mjs).
   * Core runs turn events on the active GM's client only.
   * @inheritDoc
   */
  async _onStartTurn(combatant, context) {
    await super._onStartTurn(combatant, context);
    if (game.user.isActiveGM) await endTotalDefense(combatant?.actor);
  }

  /**
   * A fight that is over ends every Total Defense in it.
   * @inheritDoc
   */
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    if (!game.user.isActiveGM) return;
    for (const combatant of this.combatants) endTotalDefense(combatant.actor);
  }

  /* -------------------------------------------- */

  /**
   * Initiative order, high to low. On a tie the PCs go first, as every one of
   * the games rules; in side mode that is the whole Friendly side, and each
   * side's members are kept together.
   *
   * Core calls this unbound (`contents.sort(this._sortCombatants)`), so it
   * cannot use `this`.
   * @override
   */
  _sortCombatants(a, b) {
    const ia = Number.isNumeric(a.initiative) ? a.initiative : -Infinity;
    const ib = Number.isNumeric(b.initiative) ? b.initiative : -Infinity;
    if (ia !== ib) return ib - ia;
    if (isSideInitiative()) {
      // Dispositions run from Friendly (1) down to Secret (-2).
      const side = getCombatantSide(b) - getCombatantSide(a);
      if (side) return side;
      const name = (a.name ?? "").localeCompare(b.name ?? "");
      if (name) return name;
    } else {
      const pc = Number(b.hasPlayerOwner) - Number(a.hasPlayerOwner);
      if (pc) return pc;
    }
    return a.id > b.id ? 1 : -1;
  }

  /* -------------------------------------------- */

  /**
   * In side mode, a combatant who joins a side that has already rolled takes its
   * initiative.
   * @inheritDoc
   */
  _onCreateDescendantDocuments(...args) {
    super._onCreateDescendantDocuments(...args);
    const [, collection, documents] = args;
    if ((collection !== "combatants") || !game.user.isActiveGM || !isSideInitiative()) return;

    const created = new Set(documents);
    const updates = [];
    for (const combatant of documents) {
      if (combatant.initiative !== null) continue;
      const side = getCombatantSide(combatant);
      const initiative = getSideInitiative(
        this.combatants.filter(c => !created.has(c) && (getCombatantSide(c) === side))
      );
      if (initiative !== null) updates.push({ _id: combatant.id, initiative });
    }
    if (updates.length) this.updateEmbeddedDocuments("Combatant", updates, { turnEvents: false });
  }
}

/* -------------------------------------------- */

export class SWNCombatant extends foundry.documents.Combatant {

  /**
   * Roll the actor's own initiative: its modifiers, and two dice for one who
   * rolls twice. An explicit formula still wins.
   * @override
   */
  getInitiativeRoll(formula) {
    if (!formula && this.actor?.rollInitiative) return this.actor.rollInitiative();
    return super.getInitiativeRoll(formula);
  }
}
