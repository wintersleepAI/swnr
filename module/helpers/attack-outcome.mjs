/**
 * What an attack did to each token targeted when it was rolled: a hit or a
 * miss, and the damage or Shock that follows (AWN p. 41-44; the other games
 * rule the same).
 *
 *   - The attack hits when the roll equals or beats the target's Armor Class.
 *     On a d20 a natural 1 always misses and a natural 20 always hits.
 *   - A miss still does the weapon's Shock when the target's AC is at or below
 *     the weapon's Shock AC.
 *   - A hit never does less than the Shock would have done to that target.
 *   - A readied shield negates the first melee Shock each round, and Dermal
 *     Armor II (`system.bonus.shockNegateFirst`) the first of any kind. In a
 *     combat the round it was used is kept in the actor's
 *     `swnr.shockNegatedRound` flag; out of combat there is no round to count,
 *     so the result only reminds.
 *   - Total Defense makes the target immune to Shock.
 *   - A Swarm Attack's Shock lands whatever the target's AC, shield or immunity
 *     to Shock. Only Total Defense stops it.
 *
 * Nothing is applied when the attack is rolled. Instant actions can follow the
 * dice (a target going on Total Defense, a reroll), so the card shows a result
 * for each target with a button, and the result is worked out again from the
 * target as it stands when the button is clicked.
 *
 * The rolls, the targets and the attacker's choices are kept in the message's
 * `swnr.attack` flag, as returned by `buildAttackFlag()`. Results already
 * applied are kept in `swnr.attackApplied`, by target index.
 */
import { hasTotalDefense } from './total-defense.mjs';
import { traumaOutcome, traumaDamage } from './trauma.mjs';

/**
 * Can this user see the per-target results on a message?
 * @param {ChatMessage} message
 * @returns {boolean}
 */
export function attackOutcomesVisible(message) {
  if (!message?.isContentVisible) return false;
  return game.user.isGM || !game.settings.get("swnr", "attackOutcomesGMOnly");
}

/**
 * The largest total a formula can roll.
 * @param {string} formula
 * @param {object} data
 * @returns {number|null}  Null when the formula cannot be evaluated.
 */
export function maxOfFormula(formula, data) {
  try {
    const total = new Roll(formula, data).evaluateSync({ maximize: true }).total;
    return Number.isFinite(total) ? total : null;
  } catch (err) {
    return null;
  }
}

/**
 * The data to keep in a message's `swnr.attack` flag.
 * @param {object} options
 * @param {string[]} options.targetUuids  Token document UUIDs targeted at the roll.
 * @param {Roll} options.hitRoll          The evaluated attack roll.
 * @param {number|null} options.damage    The damage rolled with it; null when it is rolled later.
 * @param {number|null} options.shock     The Shock rolled; null when the weapon has none.
 * @param {number} [options.shockAc]      The highest AC the Shock affects.
 * @param {boolean} options.melee         Is the weapon a melee weapon?
 * @param {number} [options.swarm=0]      The other attackers in a Swarm Attack.
 * @param {boolean} [options.snap=false]  Was it a Snap Attack?
 * @param {Actor} [options.attacker]
 * @param {string} [options.weapon]       The weapon's name.
 * @returns {object}  Made with nothing targeted too, so damage dragged to a
 *   sheet can still be checked against that actor (helpers/apply-result.mjs).
 */
export function buildAttackFlag({
  targetUuids, hitRoll, damage, shock, shockAc, melee, swarm = 0, snap = false, attacker, weapon = null,
}) {
  const targets = [];
  for (const uuid of targetUuids ?? []) {
    const token = fromUuidSync(uuid);
    if (token?.actor) targets.push({ uuid, name: token.name });
  }
  const die = hitRoll.dice[0];
  return {
    targets,
    weapon: weapon ?? null,
    hit: {
      total: hitRoll.total,
      natural: die?.total ?? null,
      // The natural 1 and 20 rules are the d20's; the 2d6 option has neither.
      d20: die?.faces === 20 && die?.number === 1,
    },
    damage: Number.isFinite(damage) ? damage : null,
    shock: Number.isFinite(shock) && shock > 0 ? { total: shock, ac: Number(shockAc) || 0 } : null,
    melee: melee === true,
    swarm: Number(swarm) || 0,
    snap: snap === true,
    shockAsAc10: attacker?.system?.bonus?.shockAsAc10 === true,
  };
}

/**
 * The combat round a token is in, as a key that changes each round.
 * @param {TokenDocument|{actor: Actor}} token
 * @returns {string|null}  Null out of combat.
 */
export function shockRoundKey(token) {
  // An actor with no token in the scene stands in as { actor } alone.
  if (!token?.id) return null;
  // Not token.combatant: that only looks in the combat this user is viewing.
  const combat = game.combats.find(
    (c) => c.started && c.combatants.some((cb) => cb.tokenId === token.id && cb.sceneId === token.parent?.id)
  );
  return combat ? `${combat.id}.${combat.round}` : null;
}

/**
 * Might something negate this Shock? A readied shield negates the first melee
 * Shock a round (AWN p. 44), and `system.bonus.shockNegateFirst` (Dermal Armor
 * II) the first of any kind.
 * @param {object} attack  The message's swnr.attack flag.
 * @param {Actor} actor
 * @returns {"dermal"|"shield"|null}
 */
function mayNegateShock(attack, actor) {
  if (actor.system?.bonus?.shockNegateFirst === true) return "dermal";
  const shield = actor.items.some(
    (i) => i.type === "armor" && i.system.shield && i.system.use && i.system.location === "readied"
  );
  return attack.melee === true && shield ? "shield" : null;
}

/**
 * The Armor Class an attack is rolled against.
 * @param {object} attack  The message's swnr.attack flag.
 * @param {Actor} actor    The target.
 * @returns {number|null}  Null for an actor with no AC.
 */
function targetAc(attack, actor) {
  const system = actor.system ?? {};
  const number = (value) => {
    if (value === null || value === undefined || value === "") return null;
    return Number.isFinite(Number(value)) ? Number(value) : null;
  };
  const ac = number(system.ac);
  // CWN armor has a second AC against melee weapons.
  if (attack.melee && game.settings.get("swnr", "useCWNArmor")) return number(system.meleeAc) ?? ac;
  return ac;
}

/**
 * The Shock an attack would do to a target if it missed.
 * @param {object} attack        The message's swnr.attack flag.
 * @param {TokenDocument} token  The target.
 * @param {number} ac            The target's AC against this attack.
 * @returns {{amount: number, reason: string|null, shieldNote?: "dermal"|"shield"|null,
 *   usesShield?: boolean, round?: string|null}}
 *   `reason` says why there is none, or why it lands when it otherwise would not.
 *   `usesShield` and `round` mark Shock negated as the first this round: applying
 *   the result records the round in the actor's `swnr.shockNegatedRound` flag.
 *   `shieldNote` marks Shock a shield or Dermal Armor may negate out of combat,
 *   where which Shock is the first cannot be told.
 */
function shockOutcome(attack, token, ac) {
  const none = (reason, extra = {}) => ({ amount: 0, reason, ...extra });
  const amount = Number(attack.shock?.total) || 0;
  if (amount <= 0) return none(null);
  const actor = token.actor;
  if (hasTotalDefense(actor)) return none("totalDefense");
  if (attack.swarm > 0) return { amount, reason: "swarm" };
  if (actor.system?.bonus?.shockImmune === true) return none("immune");

  const shockAc = Number(attack.shock.ac) || 0;
  // A weapon with no Shock AC recorded cannot be checked, so it is let through.
  const tooHigh = shockAc > 0 && ac > shockAc;
  if (tooHigh && !(attack.shockAsAc10 && shockAc >= 10)) return none("ac");

  const negator = mayNegateShock(attack, actor);
  if (negator) {
    const round = shockRoundKey(token);
    if (!round) return { amount, reason: tooHigh ? "ac10" : null, shieldNote: negator };
    if (actor.getFlag("swnr", "shockNegatedRound") !== round) {
      return none(negator, { usesShield: true, round });
    }
  }
  return { amount, reason: tooHigh ? "ac10" : null, shieldNote: null };
}

/**
 * What an attack does to one target, as the target stands now.
 * @param {object} attack        The message's swnr.attack flag.
 * @param {TokenDocument} token  The target.
 * @param {object|null} [trauma] The message's swnr.trauma flag, if it has one.
 * @returns {object|null}  Null for a target with no AC to roll against.
 *   `kind` is "damage" (a hit), "pending" (a hit whose damage is not rolled
 *   yet), "shock" (a miss that does Shock) or "none" (a miss that does nothing).
 */
export function attackOutcome(attack, token, trauma = null) {
  const actor = token?.actor;
  if (!actor) return null;
  const ac = targetAc(attack, actor);
  if (ac === null) return null;

  const { total, natural, d20 } = attack.hit;
  let hit = total >= ac;
  if (d20 && natural === 20) hit = true;
  if (d20 && natural === 1) hit = false;

  const shock = shockOutcome(attack, token, ac);
  if (!hit) {
    return {
      hit,
      ac,
      kind: shock.amount > 0 ? "shock" : "none",
      amount: shock.amount,
      reason: shock.reason,
      shieldNote: shock.shieldNote ?? null,
      usesShield: shock.usesShield === true,
      round: shock.round ?? null,
    };
  }
  if (attack.damage === null || attack.damage === undefined) {
    return { hit, ac, kind: "pending", amount: 0, floor: shock.amount, reason: null };
  }
  // A hit never does less than the Shock a miss would have done.
  const damage = Math.max(attack.damage, shock.amount);
  const traumatic = trauma ? traumaOutcome(trauma, actor).traumatic : false;
  return {
    hit,
    ac,
    kind: "damage",
    damage,
    amount: trauma ? traumaDamage(damage, trauma, traumatic) : damage,
    raised: shock.amount > attack.damage,
    traumatic,
    rating: trauma?.rating ?? null,
    reason: null,
  };
}

/**
 * The text for one target's result.
 * @param {object} outcome  From attackOutcome(), or the record kept when it was applied.
 * @param {boolean} showAc  Show the target's AC, for those who may know it.
 * @returns {string}
 */
export function describeOutcome(outcome, showAc) {
  const t = (key, data = {}) => game.i18n.format(`swnr.chat.attack.${key}`, data);
  if (outcome.override) return t("appliedByHand", { amount: outcome.amount });
  switch (outcome.kind) {
    case "pending":
      return outcome.floor > 0 ? t("hitPendingFloor", { amount: outcome.floor }) : t("hitPending");
    case "damage":
      if (outcome.traumatic) {
        return t("hitTraumatic", { damage: outcome.damage, rating: outcome.rating, amount: outcome.amount });
      }
      return t(outcome.raised ? "hitRaised" : "hit", { amount: outcome.amount });
    case "shock":
      if (outcome.reason === "swarm") return t("missShockSwarm", { amount: outcome.amount });
      if (outcome.shieldNote === "shield") return t("missShockShield", { amount: outcome.amount });
      if (outcome.shieldNote === "dermal") return t("missShockDermal", { amount: outcome.amount });
      return t("missShock", { amount: outcome.amount });
    default:
      switch (outcome.reason) {
        case "totalDefense": return t("missTotalDefense");
        case "immune": return t("missImmune");
        case "shield": return t("missShield");
        case "dermal": return t("missDermal");
        case "ac": return showAc ? t("missAc", { ac: outcome.ac }) : t("missAcHidden");
        default: return t("miss");
      }
  }
}

/**
 * The results shown on an attack card: one row for each target.
 * @param {ChatMessage} message
 * @param {(index: number) => void} onApply  Called by a row's button.
 * @returns {HTMLElement|null}  Null when there is nothing to show.
 */
export function buildAttackOutcomes(message, onApply) {
  const attack = message.getFlag("swnr", "attack");
  if (!attack?.targets?.length) return null;
  const trauma = message.getFlag("swnr", "trauma") ?? null;
  const applied = message.getFlag("swnr", "attackApplied") ?? {};

  const list = document.createElement("div");
  list.classList.add("attack-outcomes");

  attack.targets.forEach((target, index) => {
    const token = fromUuidSync(target.uuid);
    const actor = token?.actor ?? null;
    const record = applied[index] ?? null;
    const outcome = record ?? (actor ? attackOutcome(attack, token, trauma) : null);
    if (!outcome) return;
    // A card for damage rolled after the attack only concerns the targets hit.
    // (and any target given a figure by hand from a sheet).
    if (attack.damageOnly && !outcome.hit && !record?.override) return;

    const row = document.createElement("div");
    row.classList.add("attack-outcome", outcome.hit ? "hit" : "miss");
    if (record) row.classList.add("applied");

    const name = document.createElement("span");
    name.classList.add("attack-target-name");
    name.textContent = target.name;

    const result = document.createElement("span");
    result.classList.add("attack-result");
    result.textContent = describeOutcome(outcome, actor?.isOwner === true);
    row.append(name, result);

    // Something to do: damage or Shock to take, or a negated Shock to record.
    const recordsShield = outcome.amount <= 0 && outcome.usesShield === true && !!outcome.round;
    const actionable = outcome.amount > 0 || recordsShield;
    if (record) {
      const done = document.createElement("i");
      done.classList.add("fas", "fa-check", "attack-applied");
      done.dataset.tooltip = game.i18n.localize("swnr.chat.attack.applied");
      row.append(done);
    } else if (actionable && actor?.isOwner) {
      const button = document.createElement("button");
      button.type = "button";
      button.classList.add("attack-apply", "chat-button-small");
      button.dataset.tooltip = recordsShield
        ? game.i18n.format("swnr.chat.attack.useShield", { name: target.name })
        : game.i18n.format("swnr.chat.trauma.applyTo", { damage: outcome.amount, name: target.name });
      const icon = document.createElement("i");
      const glyph = recordsShield ? "fa-shield-halved" : (outcome.traumatic ? "fa-skull" : "fa-user-minus");
      icon.classList.add("fas", glyph);
      button.append(icon);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        button.disabled = true;
        Promise.resolve(onApply(index)).finally(() => { button.disabled = false; });
      });
      row.append(button);
    }
    list.append(row);
  });
  return list.childElementCount ? list : null;
}
