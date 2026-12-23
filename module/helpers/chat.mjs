import { applyChatMessageMode, getChatMessageMode } from './utils.mjs';
import {
  isHeroicDamageEnabled,
  heroicDamageFromRoll,
  heroicDamageFromRenderedRoll,
  buildHeroicDamageRow,
} from './heroic.mjs';
import {
  buildTraumaOutcomes,
  confirmTraumaticHits,
  currentTargetUuids,
  rollTrauma,
  traumaDamage,
  traumaOutcome,
} from './trauma.mjs';
import { attackOutcome, attackOutcomesVisible, buildAttackOutcomes } from './attack-outcome.mjs';
import { askGM } from '../documents/combat.mjs';
import { LETHALITY_QUERIES, lethalityListeners, lethalityNotes, planDamage, postLethalityCard } from './lethality.mjs';

function _canApplyChatDamage(li) {
  const message = game.messages.get(li.dataset.messageId);
  // canvas.tokens is null with no active scene, or when the canvas is
  // disabled -- an unguarded read throws when opening any chat context menu.
  if (!canvas.tokens?.controlled.length) return false;

  // Attack cards made with the "Auto Damage Roll" setting off carry no damage
  // roll at all -- the card renders a "Roll Damage" button instead, so it lacks
  // the "roll roll-damage" marker below and its only roll is the to-hit d20.
  // Without this guard the menu offers to apply the attack roll as damage.
  // item-weapon.mjs stamps this flag on exactly those cards.
  if (message?.getFlag("swnr", "damageRoll")) return false;

  // v13 rolls excluding messages with damage rolls
  return (message?.rolls?.length == 1 && !message?.content.includes("roll roll-damage"));
}

function _getChatDamageAmount(message) {
  // v13 rolls
  if (message?.rolls?.length) {
    return message.rolls[0].total;
  }

  return null;
}

async function _openDamageModifierDialog(baseDamage, apply = applyHealthDrop) {
  // DialogV2's ok callback runs only when the button is pressed. The legacy
  // Dialog this replaced applied damage from its close: handler, which fires on
  // every teardown path -- so dismissing with Escape still applied whatever had
  // been typed.
  const modifier = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Apply Modifier to Damage" },
    content: `
      <div class="form-group">
        <label>Modifier to damage (${baseDamage}) </label>
        <input type="text" name="inputField" autofocus>
      </div>`,
    ok: {
      icon: "fas fa-check",
      label: "Apply",
      callback: (_event, button) => button.form.elements.inputField.value,
    },
    rejectClose: false,
  });

  if (!modifier) {
    return;
  }

  const nModifier = Number(modifier);
  if (isNaN(nModifier)) {
    ui.notifications?.error(modifier + " is not a number");
    return;
  }
  apply(baseDamage + nModifier);
}

// Shared by the #callback and #onClick forms of the damage context-menu
// entries, which differ only in argument order. `target` is the .context-item's
// chat message element in both.
function _applyChatDamageOption(opt, target) {
  const message = game.messages.get(target.dataset.messageId);
  const damage = _getChatDamageAmount(message);
  if (damage === null) {
    return;
  }

  if (opt.isModified) {
    _openDamageModifierDialog(damage);
  } else {
    applyHealthDrop(Math.floor(damage * opt.multiplier));
  }
}

export const addChatMessageContextOptions = function (html, options) {
  const damageOptions = [
    {
      name: game.i18n.localize("swnr.chat.healthButtons.fullDamage"),
      icon: '<i class="fas fa-user-minus"></i>',
      multiplier: 1
    },
    {
      name: game.i18n.localize("swnr.chat.healthButtons.fullDamageModified"),
      icon: '<i class="fas fa-user-edit"></i>',
      isModified: true
    },
    {
      name: game.i18n.localize("swnr.chat.healthButtons.halfDamage"),
      icon: '<i class="fas fa-user-minus"></i>',
      multiplier: 0.5
    },
    {
      name: game.i18n.localize("swnr.chat.healthButtons.fullHealing"),
      icon: '<i class="fas fa-user-plus"></i>',
      multiplier: -1
    },
  ];

  // Heroic damage reads the dice one by one, so it works from the roll itself
  // where the entries above work from its total.
  const canApplyHeroic = (li) => isHeroicDamageEnabled() && _canApplyChatDamage(li);
  const applyHeroic = (target) => {
    const message = game.messages.get(target.dataset.messageId);
    const heroic = heroicDamageFromRoll(message?.rolls?.[0]);
    if (heroic) applyHealthDrop(heroic.total);
  };
  const heroicName = game.i18n.localize("swnr.chat.heroic.apply");
  options.push({
    condition: canApplyHeroic,
    visible: canApplyHeroic,
    icon: '<i class="fas fa-crown"></i>',
    name: heroicName,
    label: heroicName,
    callback: (target) => applyHeroic(target),
    onClick: (_event, target) => applyHeroic(target),
  });

  damageOptions.forEach(opt => {
    options.push({
      // v14 deprecated ContextMenuEntry#condition in favour of #visible, but
      // #visible does not exist on v13 (where it would be ignored, showing the
      // entry unconditionally). Setting both keeps either core happy: v14 reads
      // #visible and skips the deprecation warning, v13 falls back to #condition.
      condition: _canApplyChatDamage,
      visible: _canApplyChatDamage,
      icon: opt.icon,
      // Same story for #name -> #label and #callback -> #onClick, both removed
      // in v16. Core warns only when the old key is present without the new one,
      // so carrying both is silent on v14 and unchanged on v13. Note the handler
      // arguments are swapped between them: onClick(event, target) against the
      // legacy callback(target, event).
      name: opt.name,
      label: opt.name,
      callback: (target) => _applyChatDamageOption(opt, target),
      onClick: (_event, target) => _applyChatDamageOption(opt, target),
    });
  });

  return options;
}

export function chatListeners(message, html) {
//  html.on("click", "button.dmgroll", _onDmgRollClick.c(this));
  html.on("click", "button.dmgroll", (event) => _onDmgRollClick.call(this, event, message));

  html.on("click", ".card-buttons button", _onChatCardAction.bind(this));
  // Add reroll buttons to all dice rolls.
  // Must target ".dice-roll" (the roll container holding .dice-formula and
  // .dice-total), not ".roll" -- core puts "roll" on each individual die
  // (<li class="roll die d20">), so _addRerollButton() found no .dice-total
  // and silently bailed, leaving rerolls missing from every chat card.
  html.find(".dice-roll").each((_i, div) => {
    _addRerollButton($(div));
  });
  
  // Add health buttons to damage rolls
  html.find(".roll-damage").each((_i, div) => {
    _addHealthButtons($(div), message);
  });
  _makeCardDraggable(html[0], message);
  // The attack's own result rows say what the Trauma Die did to each target;
  // without them (nothing targeted, or results kept to the GM) the die's do.
  if (!_addAttackOutcomes(html, message)) _addTraumaOutcomes(html, message);
  lethalityListeners(message, html[0]);
  //  html.on("click", ".item-name", _onChatCardToggleContent.bind(this));
  // Desc toggle
  const longDesc = html.find(".longShowDesc");
  if (longDesc) {
    const bind = function (event) {
      event.preventDefault();
      const hiddenDesc = html.find(".hiddenLong");
      const shownDesc = html.find(".hiddenShort");
      hiddenDesc.show();
      //longDesc.hide();
      shownDesc.hide();
    };
    longDesc.on("click", bind);
  }
  const shortDesc = html.find(".longHideDesc");
  if (shortDesc) {
    const bind = function (event) {
      event.preventDefault();
      const hiddenDesc = html.find(".hiddenLong");
      const shownDesc = html.find(".hiddenShort");
      hiddenDesc.hide();
      //longDesc.hide();
      shownDesc.show();
    };
    shortDesc.on("click", bind);
  }

  html.find(".statApplyButton button").each((_i, button) => {
    // fix later
    const actorId = button.dataset.actorId;
    button = $(button);

    //const actorId = message.system["speaker"]["actor"];
    if (!actorId) throw new Error("no id");
    const actor = game.actors?.get(actorId);
    if (!actor) throw new Error("missing actor?");

    if (
      message.getFlag("swnr", "alreadyDone") ||
      (!game.user?.isGM && game.user?.id === user.id)
    ) {
      button.prop("disabled", true);
    } else {
      const bind = function (event) {
        event.preventDefault();
        message.setFlag("swnr", "alreadyDone", true);
        button.prop("disabled", true);
        const messageContent = button.parents(".message-content");
        const stats = {};
        ["str", "dex", "con", "int", "wis", "cha"].forEach((stat) => {
          stats[stat] = {
            base: parseInt(
              messageContent.find(`.stat-${stat} .statBase`).text()
            ),
          };
        });
        // swnrStatRoll: SWNActor#_preUpdate puts the new scores in the advancement log.
        const formula = String(message.rolls?.[0]?.formula ?? "").split("+")[0].trim();
        actor.update({ system: { stats } }, { swnrStatRoll: { formula } });
      };
      button.on("click", bind);
    }
  });
}

function getRerollButton(
  diceRoll,
  isAttack
) {
  const rerollButton = $("<button>")
    .addClass("dice-total-reroll-btn chat-button-small")
    .attr("title", game.i18n.localize("swnr.chat.rerollButton"))
    .append($("<i>").addClass("fas fa-redo"));
  rerollButton.on("click", async (ev) => {
    const rollMode = getChatMessageMode();
    ev.stopPropagation();
    const roll = new Roll(diceRoll);
    await roll.roll();
    const flavor = "Reroll";
    const chatTemplate = "systems/swnr/templates/chat/re-roll.hbs";
    const chatDialogData = {
      roll: await roll.render(),
      title: flavor,
      isAttack,
    };
    const chatContent = await foundry.applications.handlebars.renderTemplate(chatTemplate, chatDialogData);
    const chatData = {
      speaker: ChatMessage.getSpeaker(),
      // "rolls" is the current field; the legacy singular "roll" is no longer
      // honoured, which left rerolled messages with an empty message.rolls
      // (breaking Dice So Nice and anything reading rolls off the message).
      rolls: [roll],
      content: chatContent
    };
    applyChatMessageMode(chatData, rollMode);
    getDocumentClass("ChatMessage").create(chatData);
  });
  return rerollButton;
}

export function _addRerollButton(html) {
  const totalDiv = html.find(".dice-total");
  if (!totalDiv || totalDiv.length === 0) {
    return;
  }
  if (totalDiv.parent().parent().parent().hasClass("re-roll")) {
    // this is a re-roll do not add
    return;
  }

  // Check if reroll button already exists to prevent duplicates
  const existingContainer = totalDiv.parent().find(".dmgBtn-container");
  if (existingContainer.length > 0 && existingContainer.find(".dice-total-reroll-btn").length > 0) {
    return;
  }

  const diceRoll = totalDiv.parent().find(".dice-formula").text();
  const total = parseInt(totalDiv.text());
  if (isNaN(total)) {
    console.log("Error in converting a string to a number " + totalDiv.text());
    return;
  }

  // Use existing container or create new one
  let btnContainer = existingContainer.length > 0 ? existingContainer : $('<div class="dmgBtn-container"></div>');
  const rerollButton = getRerollButton(diceRoll, false);
  btnContainer.append(rerollButton);
  
  // Only append if we created a new container
  if (existingContainer.length === 0) {
    totalDiv.parent().append(btnContainer);
  }
}

export function _addHealthButtons(html, message = null) {
  const totalDiv = html.find(".dice-total");
  // An attack card rendered with "Auto Damage Roll" off has a .roll-damage
  // section holding a "Roll Damage" button rather than a rolled total, so there
  // is nothing to attach to. Bail the same way _addRerollButton does, rather
  // than falling through to parseInt("") and logging on every chat render.
  if (!totalDiv || totalDiv.length === 0) {
    return;
  }

  // Check if health buttons already exist to prevent duplicates
  const existingContainer = totalDiv.parent().find(".dmgBtn-container");
  if (existingContainer.length > 0 && existingContainer.find(".dice-total-fullDamage-btn").length > 0) {
    return;
  }
  
  const total = parseInt(totalDiv.text());
  if (isNaN(total)) {
    console.log("Error in converting a string to a number " + totalDiv.text());
    return;
  }
  // The weapon damage on a card with a Trauma Die (not its Shock) goes through
  // the Traumatic Hit check when applied.
  const trauma = html.is("[data-trauma]") ? message?.getFlag("swnr", "trauma") : null;
  // Damage on a weapon or power card counts as from an attack (Glass PCs).
  const fromAttack = isAttackDamageMessage(message) || html.closest(".chat-card.item-card").length > 0;
  const applyDamage = (amount, half = false) => {
    if (trauma) return applyTraumaDamage(amount, trauma, { half });
    return applyHealthDrop(half ? Math.floor(amount * 0.5) : amount, { fromAttack });
  };
  _makeDamageDraggable(html[0], total, message, !!trauma);

  const fullDamageButton = $("<button>")
    .addClass("dice-total-fullDamage-btn chat-button-small")
    .attr("title", game.i18n.localize("swnr.chat.healthButtons.fullDamage"))
    .append($("<i>").addClass("fas fa-user-minus"));

  const halfDamageButton = $("<button>")
    .addClass("dice-total-halfDamage-btn chat-button-small")
    .attr("title", game.i18n.localize("swnr.chat.healthButtons.halfDamage"))
    .append($("<i>").addClass("fas fa-user-shield"));

  const fullHealingButton = $("<button>")
    .addClass("dice-total-fullHealing-btn chat-button-small")
    .attr("title", game.i18n.localize("swnr.chat.healthButtons.fullHealing"))
    .append($("<i>").addClass("fas fa-user-plus"));

  const fullDamageModifiedButton = $("<button>")
    .addClass("dice-total-fullDamageMod-btn chat-button-small")
    .attr("title", game.i18n.localize("swnr.chat.healthButtons.fullDamageModified"))
    .append($("<i>").addClass("fas fa-user-edit"));

  // Use existing container or create new one
  let btnContainer = existingContainer.length > 0 ? existingContainer : $('<div class="dmgBtn-container"></div>');

  btnContainer.append(fullDamageButton);
  btnContainer.append(fullDamageModifiedButton);
  btnContainer.append(halfDamageButton);
  // btnContainer.append(doubleDamageButton);
  btnContainer.append(fullHealingButton);
  
  // Only append if we created a new container
  if (existingContainer.length === 0) {
    totalDiv.parent().append(btnContainer);
  }

  // Handle button clicks
  fullDamageButton.on("click", (ev) => {
    ev.stopPropagation();
    applyDamage(total);
  });

  fullDamageModifiedButton.on("click", (ev) => {
    ev.stopPropagation();
    _openDamageModifierDialog(total, (amount) => applyDamage(amount));
  });

  halfDamageButton.on("click", (ev) => {
    ev.stopPropagation();
    applyDamage(total, true);
  });

  // doubleDamageButton.click(ev => {
  //     ev.stopPropagation();
  // applyHealthDrop(total*2);
  // });

  fullHealingButton.on("click", (ev) => {
    ev.stopPropagation();
    applyHealthDrop(total * -1);
  });

  // Heroic damage (optional rule): the same roll read die by die, shown under the
  // normal buttons with its own apply. Not for vehicle weapons, whose damage is
  // on another scale.
  if (isHeroicDamageEnabled() && html.closest(".chat-card").data("itemType") !== "shipWeapon") {
    const heroic = heroicDamageFromRenderedRoll(html[0]);
    if (heroic) {
      totalDiv.parent().append(buildHeroicDamageRow(heroic, (amount) => applyHealthDrop(amount, { fromAttack })));
    }
  }
}

/**
 * Let a damage roll be dragged from the chat log onto an actor sheet, which
 * applies it to that actor (see SWNBaseSheet#_onDropDamage).
 * @param {HTMLElement} element  The .roll-damage element.
 * @param {number} total         Its damage.
 * @param {ChatMessage|null} message
 * @param {boolean} trauma       Whether the damage carries the message's Trauma Die.
 */
function _makeDamageDraggable(element, total, message, trauma) {
  if (!element || element.dataset.swnrDraggable) return;
  element.dataset.swnrDraggable = "true";
  element.setAttribute("draggable", "true");
  element.addEventListener("dragstart", (event) => {
    event.stopPropagation();
    event.dataTransfer.setData("text/plain", JSON.stringify({
      type: "swnrDamage",
      amount: total,
      messageId: message?.id ?? null,
      trauma,
    }));
  });
}

/**
 * Let a whole chat card be dragged onto an actor sheet to apply its damage,
 * not only its damage box. The card's damage is its first damage roll that is
 * not Shock. An attack card whose damage is not rolled yet is still draggable:
 * the sheet checks the attack against the actor (helpers/apply-result.mjs).
 * A single roll dragged by itself (_makeDamageDraggable) keeps its own figure.
 * @param {HTMLElement} element  The chat message element.
 * @param {ChatMessage|null} message
 */
function _makeCardDraggable(element, message) {
  if (!element || !message || element.dataset.swnrDamageCard) return;
  const roll = Array.from(element.querySelectorAll(".roll-damage:not(.roll-shock)"))
    .find((el) => Number.isFinite(parseInt(el.querySelector(".dice-total")?.textContent)));
  const amount = roll ? parseInt(roll.querySelector(".dice-total").textContent) : null;
  if (amount === null && !message.getFlag("swnr", "attack")) return;
  element.dataset.swnrDamageCard = "true";
  element.setAttribute("draggable", "true");
  element.addEventListener("dragstart", (event) => {
    // A drag that began on a single roll has already set its own data.
    if (event.target !== element) return;
    event.dataTransfer.setData("text/plain", JSON.stringify({
      type: "swnrDamage",
      amount,
      messageId: message.id,
      trauma: roll?.hasAttribute("data-trauma") ?? false,
    }));
  });
}

/**
 * Show what a card's Trauma Die did to each target, under the die.
 * @param {jQuery} html
 * @param {ChatMessage} message
 */
function _addTraumaOutcomes(html, message) {
  const trauma = message?.getFlag("swnr", "trauma");
  if (!trauma || !message.isContentVisible) return;
  const section = html.find(".trauma-section")[0];
  if (!section || section.querySelector(".trauma-outcomes")) return;
  section.append(buildTraumaOutcomes(trauma, (target, amount) => _applyToTargetToken(target, amount)));
}

/**
 * Show what an attack did to each token targeted when it was rolled, at the
 * foot of the card (see helpers/attack-outcome.mjs).
 * @param {jQuery} html
 * @param {ChatMessage} message
 * @returns {boolean} Were any rows added?
 */
function _addAttackOutcomes(html, message) {
  if (!message?.getFlag("swnr", "attack") || !attackOutcomesVisible(message)) return false;
  const card = html.find(".chat-card.item-card")[0];
  if (!card) return false;
  if (card.querySelector(".attack-outcomes")) return true;
  const list = buildAttackOutcomes(message, (index) => applyAttackOutcome(message, index));
  if (!list) return false;
  card.append(list);
  return true;
}

/**
 * Apply an attack's result to one of its targets. The result is worked out
 * again here, so a Total Defense taken or a first Shock negated since the card
 * was drawn counts.
 * @param {ChatMessage} message
 * @param {number} index  The target's place in the message's swnr.attack flag.
 */
export async function applyAttackOutcome(message, index) {
  const attack = message.getFlag("swnr", "attack");
  const target = attack?.targets?.[index];
  if (!target || message.getFlag("swnr", "attackApplied")?.[index]) return;
  const token = fromUuidSync(target.uuid);
  const actor = token?.actor;
  if (!actor) {
    ui.notifications?.warn(game.i18n.format("swnr.chat.trauma.targetGone", { name: target.name }));
    return;
  }
  if (!actor.isOwner) {
    ui.notifications?.warn(game.i18n.format("swnr.chat.trauma.notOwner", { name: actor.name }));
    return;
  }
  const trauma = message.getFlag("swnr", "trauma") ?? null;
  const outcome = attackOutcome(attack, token, trauma);
  if (!outcome || outcome.kind === "pending") return;

  if (outcome.kind === "damage" && trauma) {
    // Asks before a Traumatic Hit goes on, and the GM may refuse it.
    const amounts = await applyTraumaDamage(outcome.damage, trauma, { actors: [actor] });
    if (!amounts) return;
    outcome.amount = amounts[0];
    outcome.traumatic = amounts[0] !== outcome.damage;
  } else if (outcome.amount > 0) {
    await applyHealthDropToActor(actor, outcome.amount, token.object ?? null, { fromAttack: true });
  }
  if (outcome.usesShield && outcome.round) await actor.setFlag("swnr", "shockNegatedRound", outcome.round);
  await markAttackApplied(message, index, outcome);
}

/**
 * Record on the message that a target's result has been applied, so the row
 * shows it and cannot be applied twice. A player applying damage to their own
 * character cannot change the GM's message, so the GM's client does it.
 * @param {ChatMessage} message
 * @param {number} index
 * @param {object} outcome
 */
export async function markAttackApplied(message, index, outcome) {
  const record = {
    kind: outcome.kind,
    hit: outcome.hit,
    ac: outcome.ac,
    amount: outcome.amount,
    damage: outcome.damage ?? null,
    raised: outcome.raised === true,
    traumatic: outcome.traumatic === true,
    rating: outcome.rating ?? null,
    reason: outcome.reason ?? null,
    // Something other than the result, applied from a sheet (helpers/apply-result.mjs).
    override: outcome.override === true,
  };
  if (message.canUserModify(game.user, "update")) {
    return message.update({ [`flags.swnr.attackApplied.${index}`]: record });
  }
  return askGM("swnr.markAttackApplied", { messageId: message.id, index, record });
}

/** What a player's client may ask of the GM's for an attack card (see askGM). */
const ATTACK_QUERIES = {
  /** Record a result as applied. It changes nothing but the row's own mark. */
  "swnr.markAttackApplied": async ({ messageId, index, record }) => {
    const message = game.messages.get(messageId);
    const target = message?.getFlag("swnr", "attack")?.targets?.[index];
    if (!target || message.getFlag("swnr", "attackApplied")?.[index]) return false;
    const kinds = ["damage", "shock", "none"];
    if (!kinds.includes(record?.kind)) return false;
    await message.update({ [`flags.swnr.attackApplied.${index}`]: {
      kind: record.kind,
      hit: record.hit === true,
      ac: Number(record.ac) || 0,
      amount: Number(record.amount) || 0,
      damage: record.damage === null ? null : Number(record.damage) || 0,
      raised: record.raised === true,
      traumatic: record.traumatic === true,
      rating: record.rating === null ? null : Number(record.rating) || 0,
      reason: typeof record.reason === "string" ? record.reason : null,
      override: record.override === true,
    } });
    return true;
  },
};

/** Register the queries above. Call once, during init. */
export function registerAttackQueries() {
  Object.assign(CONFIG.queries, ATTACK_QUERIES, LETHALITY_QUERIES);
}

/**
 * Apply damage to a token targeted when the card was made.
 * @param {{uuid: string, name: string}} target
 * @param {number} amount
 */
async function _applyToTargetToken(target, amount) {
  const token = fromUuidSync(target.uuid);
  if (!token?.actor) {
    ui.notifications?.warn(game.i18n.format("swnr.chat.trauma.targetGone", { name: target.name }));
    return;
  }
  await applyHealthDropToActor(token.actor, amount, token.object ?? null, {
    traumatic: target.traumatic === true,
    fromAttack: true,
  });
}

/**
 * Does a message carry weapon damage, so damage from it counts as from an
 * attack? Attack cards and the damage rolled from them carry these flags.
 * @param {ChatMessage|null} message
 * @returns {boolean}
 */
export function isAttackDamageMessage(message) {
  if (!message) return false;
  return !!(message.getFlag("swnr", "attack") || message.getFlag("swnr", "trauma")
    || message.getFlag("swnr", "damageRoll") || message.content?.includes("item-card"));
}

export async function showValueChange(
  t,
  fillColor,
  total
) {
  const floaterData = {
    anchor: CONST.TEXT_ANCHOR_POINTS.CENTER,
    direction:
      total > 0
        ? CONST.TEXT_ANCHOR_POINTS.BOTTOM
        : CONST.TEXT_ANCHOR_POINTS.TOP,
    // duration: 2000,
    fontSize: 32,
    fill: fillColor,
    stroke: 0x000000,
    strokeThickness: 4,
    jitter: 0.3,
  };

  if (game?.release?.generation >= 10)
    canvas?.interface?.createScrollingText(
      t.center,
      `${total * -1}`,
      floaterData
    );
  // v10
  else t.hud.createScrollingText(`${total * -1}`, floaterData); // v9
}

/**
 * Apply damage (or, negative, healing) to every selected token.
 * @param {number} total
 * @param {object} [options]  Passed to applyHealthDropToActor.
 */
export async function applyHealthDrop(total, options = {}) {
  if (total == 0) return; // Skip changes of 0

  const tokens = canvas?.tokens?.controlled;
  if (!tokens || tokens.length == 0) {
    ui.notifications?.error("Please select at least one token");
    return;
  }
  for (const t of tokens) {
    if (!t.actor) {
      ui.notifications?.error("Error getting actor for token " + t.name);
      continue;
    }
    await applyHealthDropToActor(t.actor, total, t, options);
  }
}

/**
 * The token to show damage numbers over and mark defeated for an actor: its own
 * token if it is a synthetic token actor, else its first token in the scene.
 * @param {Actor} actor
 * @returns {Token|null}
 */
function _tokenForActor(actor) {
  if (actor?.isToken) return actor.token?.object ?? null;
  return actor?.getActiveTokens?.()[0] ?? null;
}

/**
 * Apply damage (or, negative, healing) to one actor, taking it from armor DR
 * and Soak first (helpers/lethality.mjs planDamage works out where it goes).
 *
 * Each actor works from its own copy of `total`: this ran as the body of
 * applyHealthDrop's token loop, where one token's DR and Soak reduced the
 * damage for every token after it, and an early return skipped the rest of the
 * selection whenever a token neither dropped to nor rose from zero.
 *
 * The damage is also checked for what it means past the hit points (Mortally
 * Wounded, Major Injuries, Glass PCs), and a card is posted when it matters.
 *
 * @param {Actor} actor
 * @param {number} total
 * @param {Token|null} [t]  The token to show the change over; found when omitted.
 * @param {object} [options]
 * @param {boolean} [options.traumatic=false]   The damage is a Traumatic Hit.
 * @param {boolean} [options.fromAttack=false]  The damage is from an attack.
 * @param {boolean} [options.whisper]           Whisper the lethality card to the GM.
 * @returns {Promise<object|null>}  The plan and notes applied, or null.
 */
export async function applyHealthDropToActor(actor, total, t = _tokenForActor(actor), options = {}) {
  if (!actor || total == 0) return null;
  if (!actor.isOwner) {
    ui.notifications?.warn(game.i18n.format("swnr.chat.trauma.notOwner", { name: actor.name }));
    return null;
  }
  if (!actor.system?.health) {
    ui.notifications?.warn(game.i18n.format("swnr.chat.trauma.noHealth", { name: actor.name }));
    return null;
  }
  const show = (fillColor, amount) => (t ? showValueChange(t, fillColor, amount) : null);

  if (actor.type == "cyberdeck") {
    const shielding = actor.system.health.value;
    if (total > 0) {
      // take from shielding first
      const newShielding = Math.max(shielding - total, 0);
      total -= shielding - newShielding;
      await actor.update({ "system.health.value": newShielding });
      await show("0xFFA500", shielding - newShielding);
      if (total > 0) {
        const hacker = actor.getHacker();
        // damage still to player
        if (hacker) {
          const oldHealth = hacker.system.health.value;
          const newHealth = Math.max(oldHealth - total, 0);
          const damage = oldHealth - newHealth;
          await hacker.update({ "system.health.value": newHealth });
          ui.notifications?.info(
            `${hacker.name} takes ${damage} damage, now at ${newHealth} health`
          );
        }
      }
    }
    return null;
  }

  const plan = planDamage(actor, total);
  const lethality = lethalityNotes(actor, plan, options);

  for (const soak of plan.soak) {
    await actor.items.get(soak.id)?.update({ "system.soak.value": soak.after });
    await show("0xFFA500", soak.before - soak.after);
  }
  if (plan.npcSoak) {
    await actor.update({ "system.baseSoakTotal.value": plan.npcSoak.after });
    await show("0xFFA500", plan.npcSoak.before - plan.npcSoak.after);
  }

  const update = {};
  if (options.traumatic && plan.hpDamage > 0) update["flags.swnr.traumaticHit"] = lethality.fight;
  if (lethality.glassTally !== null) update["flags.swnr.glassDamage"] = lethality.glassTally;
  const oldHealth = plan.hpBefore;
  const newHealth = lethality.hpAfter;
  if (plan.hpDamage !== 0 || newHealth !== oldHealth) update["system.health.value"] = newHealth;
  if (foundry.utils.isEmpty(update)) return { plan, lethality };
  await actor.update(update);
  if (plan.hpDamage !== 0) {
    // Taken from Mana
    //https://gitlab.com/mkahvi/fvtt-micro-modules/-/blob/master/pf1-floating-health/floating-health.mjs#L182-194
    show(plan.hpDamage < 0 ? "0x00FF00" : "0xFF0000", plan.hpDamage);
  }
  await postLethalityCard(actor, lethality, { whisper: options.whisper });

  let isDefeated;
  if (newHealth <= 0 && oldHealth > 0) {
    isDefeated = true;
  } else if (newHealth > 0 && oldHealth <= 0) {
    // token was at <=0 and now is not
    isDefeated = false;
  } else {
    // no status to update
    return { plan, lethality };
  }
  await t?.combatant?.update({ defeated: isDefeated });
  const status = CONFIG.statusEffects.find(
    (e) => e.id === CONFIG.specialStatusEffects.DEFEATED
  );
  if (!status) return { plan, lethality };
  // Token#toggleEffect was deprecated in v13 and is gone in v14, where
  // calling it threw and left the token unmarked. The actor method exists
  // on both.
  await actor.toggleStatusEffect(status.id, {
    overlay: true,
    active: isDefeated,
  });
  return { plan, lethality };
}

/**
 * Apply a damage roll that carries a Trauma Die. The die is checked against each
 * actor's current Trauma Target; if it beats any, a dialog lists those actors so
 * the GM can confirm the Traumatic Hit before the multiplied damage goes on.
 *
 * @param {number} damage                The damage before any Traumatic Hit.
 * @param {object} trauma                The message's swnr.trauma flag.
 * @param {object} [options]
 * @param {boolean} [options.half=false] Halve the damage after multiplying.
 * @param {Actor[]} [options.actors]     Who takes it; the selected tokens' actors when omitted.
 * @returns {Promise<number[]|null>}     The damage dealt to each, or null if it was cancelled.
 */
export async function applyTraumaDamage(damage, trauma, { half = false, actors, whisper } = {}) {
  let victims;
  if (actors) {
    victims = actors.map((actor) => ({ actor, token: _tokenForActor(actor), name: actor.name }));
  } else {
    const tokens = canvas?.tokens?.controlled ?? [];
    if (!tokens.length) {
      ui.notifications?.error("Please select at least one token");
      return;
    }
    victims = tokens.filter((t) => t.actor).map((t) => ({ actor: t.actor, token: t, name: t.name }));
  }
  for (const v of victims) Object.assign(v, traumaOutcome(trauma, v.actor));

  const hits = victims.filter((v) => v.traumatic);
  if (hits.length) {
    const confirmed = await confirmTraumaticHits(trauma, damage, hits);
    if (!confirmed) return null;
    hits.forEach((hit, i) => (hit.traumatic = confirmed[i]));
  }

  const amounts = [];
  for (const v of victims) {
    let amount = traumaDamage(damage, trauma, v.traumatic);
    if (half) amount = Math.floor(amount * 0.5);
    await applyHealthDropToActor(v.actor, amount, v.token, {
      traumatic: v.traumatic === true,
      fromAttack: true,
      whisper,
    });
    amounts.push(amount);
  }
  return amounts;
}

export function _findCharTargets() {
  const chars = [];
  canvas?.tokens?.controlled.forEach((i) => {
    if (i.actor?.type == "character" || i.actor?.type == "npc") {
      chars.push(i.actor);
    }
  });
  if (
    game.user?.character?.type == "character" ||
    game.user?.character?.type == "npc"
  ) {
    chars.push(game.user.character);
  }
  return chars;
}

// Load a saved damage roll from the message flags
export async function _onDmgRollClick(event, message) {
  event.preventDefault();
  const btn = event.currentTarget;
  const ns  = btn.dataset.flagns;
  const key = btn.dataset.flagkey;

  const payload = message.getFlag(ns, key);
  if (!payload?.formula) return;

  const actor = payload.actorId ? game.actors.get(payload.actorId) : null;

  const damageRoll = await (new Roll(payload.formula, payload.data)).evaluate();
  const rolls = [damageRoll];

  // Cards from before the setting existed carry a formula and rating but no
  // targets; those, and attacks made with nothing targeted, check against
  // whatever the clicking user targets now.
  let trauma = null;
  if (payload.traumaFormula && payload.traumaRating && game.settings.get("swnr", "useTrauma")) {
    const targetUuids = payload.traumaTargets?.length ? payload.traumaTargets : currentTargetUuids();
    trauma = await rollTrauma({
      formula: payload.traumaFormula,
      rating: payload.traumaRating,
      damage: damageRoll.total,
      targetUuids,
    });
    rolls.push(trauma.roll);
  }
  const rollMode = getChatMessageMode();

  const damageRollTemplate = "systems/swnr/templates/chat/damage-roll.hbs";
  const damageRollData = {
    actor: actor,
    // The weapon is embedded on the actor; game.items only holds world items.
    weapon: payload.weaponId
      ? (actor?.items.get(payload.weaponId) ?? game.items.get(payload.weaponId))
      : null,
    damageRoll: damageRoll,
    damage: await damageRoll.render(),
    damageExplain: payload.damageExplain,
    traumaRollRender: trauma?.render ?? null,
    traumaEligible: !!trauma,
  };
  const damageRollContent = await foundry.applications.handlebars.renderTemplate(damageRollTemplate, damageRollData);
  const chatData = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: damageRollContent,
    rolls,
    flavor: payload.flavor,
  };
  const swnrFlags = {};
  if (trauma) swnrFlags.trauma = trauma.flag;
  // The attack this damage belongs to: its rows here are for the targets it hit.
  const attack = message.getFlag("swnr", "attack");
  if (attack) swnrFlags.attack = { ...attack, damage: damageRoll.total, damageOnly: true };
  if (!foundry.utils.isEmpty(swnrFlags)) chatData.flags = { swnr: swnrFlags };
  applyChatMessageMode(chatData, rollMode);
  getDocumentClass("ChatMessage").create(chatData);
}

//Taken from WWN (which could have come from OSE)
export async function _onChatCardAction(
  event
) {
  event.preventDefault();

  // Extract card data
  const button = event.currentTarget;
  //button.disabled = true;
  const card = button.closest(".chat-card");
  const messageLi = button.closest(".message");
  const message = game.messages.get(messageLi.dataset.messageId);
  const action = button.dataset.action;

  // Validate permission to proceed with the roll
  const targets = _findCharTargets();
  if (action === "save") {
    if (!targets.length) {
      ui.notifications?.warn(
        `You must have one or more controlled Tokens in order to use this option.`
      );
      //return (button.disabled = false);
    }
    for (const t of targets) {
      await t.system.rollSave(button.dataset.save);
    }
  } else if (action === "skill") {
    if (!targets.length) {
      ui.notifications?.warn(
        `You must have one or more controlled Tokens in order to use this option.`
      );
      //return (button.disabled = false);
    }
    let skill = button.dataset.skill;
    let stat = null;
    if (skill.indexOf("/") != -1) {
      stat = skill.split("/")[0].toLowerCase();
      skill = skill.split("/")[1];
    }
    for (const t of targets) {
      if (t.type == "npc") {
        const skill = t.system.skillBonus;
        const roll = new Roll("2d6 + @skill", { skill });
        await roll.roll();
        const flavor = game.i18n.format(
          game.i18n.localize("swnr.npc.skill.trained"),
          { actor: t.name }
        );
        roll.toMessage({ flavor, speaker: { actor: t } });
      } else {
        const candidates = t.itemTypes.skill.filter(
          (i) => i.name?.toLocaleLowerCase() === skill.toLocaleLowerCase()
        );
        if (candidates.length == 1) {
          if (candidates[0].type == "skill") {
            if (stat == null || stat === "ask") {
              // No stat given or written as ask. Use roll default.
              candidates[0].roll(false);
            } else {
              // Stat given force the roll
              const skillItem = (
                (candidates[0])
              );
              const dice =
                skillItem.system.pool === "ask"
                  ? "2d6"
                  : skillItem.system.pool;
              const skillRank = skillItem.system.rank;

              const statShortName = game.i18n.localize(
                "swnr.stat.short." + stat
              );
              let statData = {
                mod: 0,
              };

              if (t.system["stats"][stat])
                statData = t.system["stats"][stat];

              skillItem.rollSkill(
                skillItem.name,
                statShortName,
                statData.mod,
                dice,
                skillRank,
                0,
                // npcs have no tweak block; characters carry a per-actor
                // adjustment to the world unskilled penalty.
                t.system.tweak?.modifiers?.unskilledPenalty ?? 0
              );
            }
          }
        } else {
          ui.notifications?.info(`Cannot find skill ${skill}`);
        }
      }
    }
  } else if (action === "use-power") {
    // Handle power resource spending with unified power system
    const powerId = button.dataset.powerId;
    const actorId = button.dataset.actorId;
    
    if (!powerId || !actorId) {
      ui.notifications?.error("Missing power or actor ID for resource spending");
      return;
    }
    
    // Get the actor and power
    const actor = game.actors?.get(actorId);
    if (!actor) {
      ui.notifications?.error("Could not find actor for power usage");
      return;
    }
    
    const power = actor.items.get(powerId);
    if (!power) {
      ui.notifications?.error("Could not find power on actor");
      return;
    }
    
    // Check if user can control this actor
    if (!actor.isOwner && !game.user?.isGM) {
      ui.notifications?.warn("You do not have permission to use this actor's powers");
      return;
    }
    
    try {
      // Check for selected token to target for costs
      let targetActor = actor;
      const controlled = canvas.tokens?.controlled;
      if (controlled && controlled.length === 1) {
        targetActor = controlled[0].actor;
        if (targetActor !== actor) {
          ui.notifications?.info(`Using selected token for costs: ${targetActor.name}`);
        }
      }
      
      // Use the power's resource spending system (without creating new chat message)
      const result = await power.system._performUseForChatUpdate(targetActor);
      
      if (result.success) {
        // Update the existing chat message with the new state showing recovery buttons
        // Preserve the original power roll from the existing message (don't reroll!)
        const chatCard = $(event.currentTarget).closest('.message');
        const existingRollElement = chatCard.find('.roll');
        let existingPowerRoll = null;
        
        if (existingRollElement.length > 0) {
          // Clone the element and remove any existing button containers to prevent duplication
          const cleanedRoll = existingRollElement.clone();
          cleanedRoll.find('.dmgBtn-container').remove();
          existingPowerRoll = cleanedRoll[0].outerHTML;
        }
        const consumptionResults = result.consumptionResults || [];
        
        // Calculate strain cost
        const totalStrainCost = consumptionResults
          .filter(r => r.type === "systemStrain")
          .reduce((sum, r) => sum + (r.spent || 0), 0);

        // Compute manual consumable presence
        let hasManualConsumables = false;
        const allConsumptions = power.system.consumptions || [];
        for (const c of allConsumptions) {
          if (c && c.type === 'consumableItem' && c.timing === 'manual') { hasManualConsumables = true; break; }
        }
        const consumableRequirements = allConsumptions
          .map((c, idx) => ({ index: idx, ...c }))
          .filter(c => c && c.type === 'consumableItem' && c.timing === 'manual' && (c.itemText || '').trim().length > 0)
          .map(c => ({ index: c.index, amount: c.usesCost || 0, text: (c.itemText || '').trim() }));

        const templateData = {
          actor: actor,
          power: power,
          powerRoll: existingPowerRoll, // Will be null if no roll exists
          strainCost: totalStrainCost,
          isPassive: !power.system.hasConsumption(),
          consumptions: consumptionResults,
          hasManualConsumables,
          hasUnprocessedConsumableManual: hasManualConsumables,
          consumableRequirements
        };



        const template = "systems/swnr/templates/chat/power-usage.hbs";
        const newContent = await foundry.applications.handlebars.renderTemplate(template, templateData);
        
        // Update the current message
        const messageId = chatCard.data('message-id');
        const message = game.messages?.get(messageId);
        if (message) {
          await message.update({ content: newContent });
        }
      }
      
    } catch (error) {
      ui.notifications?.error(`Failed to use power: ${error.message}`);
      console.error("Power usage error:", error);
    }
  } else if (action === "use-consumption") {
    // Handle individual consumption spending with token targeting
    const powerId = button.dataset.powerId;
    const actorId = button.dataset.actorId;
    const consumptionIndex = parseInt(button.dataset.consumptionIndex);
    
    if (!powerId || !actorId || isNaN(consumptionIndex)) {
      ui.notifications?.error("Missing power, actor ID, or consumption index");
      return;
    }
    
    try {
      const messageLi = button.closest(".message");
      const chatMsgLocal = game.messages.get(messageLi.dataset.messageId);
      if (!chatMsgLocal) {
        ui.notifications?.error("Could not find chat message");
        return;
      }

      const speaker = message.speaker;
      let originalActor;
      if (speaker.token) {
        const token = game.scenes.get(speaker.scene)?.tokens.get(speaker.token);
        originalActor = token?.actor;
      } else {
        originalActor = game.actors?.get(speaker.actor);
      }

      if (!originalActor) {
        ui.notifications?.error("Could not find the actor associated with the chat message.");
        return;
      }
      
      const power = originalActor.items?.get(powerId);
      if (!power) {
        ui.notifications?.error("Could not find power");
        return;
      }
      
      // Determine target actor (selected token or original actor)
      let targetActor = originalActor;
      const controlled = canvas.tokens?.controlled;
      if (controlled && controlled.length === 1) {
        targetActor = controlled[0].actor;
        if (targetActor !== originalActor) {
          ui.notifications?.info(`Using selected token for cost: ${targetActor.name}`);
        }
      }
      
      // Get the specific consumption to process using the original array index
      const consumptions = power.system.consumptions || [];
      if (consumptionIndex >= consumptions.length || consumptionIndex < 0) {
        ui.notifications?.error("Invalid consumption index");
        return;
      }
      
      const consumption = consumptions[consumptionIndex];
      if (!consumption || consumption.type === "none") {
        ui.notifications?.error("Invalid consumption for this power");
        return;
      }
      
      // Process the single consumption
      const result = await power.system._processConsumption(targetActor, consumption, {}, consumptionIndex);
      
      if (!result.success) {
        ui.notifications?.error(result.message || "Failed to process consumption");
        return;
      }
      
      // Get existing consumption results from the current message
      const chatCard = $(button).closest('.chat-message');
      const messageId = chatCard.data('message-id');
      const chatMsg = game.messages?.get(messageId);
      
      let existingConsumptions = [];
      if (chatMsg) {
        // Try to parse existing consumptions from message flags or content
        const messageFlags = chatMsg.flags?.swnr?.consumptions;
        if (messageFlags) {
          existingConsumptions = messageFlags;
        }
      }
      
      // Add this consumption result with the index
      result.consumptionIndex = consumptionIndex;
      existingConsumptions.push(result);
      
      // Track which consumptions have been processed
      let processedConsumptions = {};
      if (chatMsg?.flags?.swnr?.processedConsumptions) {
        processedConsumptions = chatMsg.flags.swnr.processedConsumptions;
      }
      processedConsumptions[consumptionIndex] = true;
      
      // Preserve existing power roll
      let existingPowerRoll = null;
      if (chatMsg) {
        const existingRollElement = $(chatMsg.content).find('.roll');
        if (existingRollElement.length > 0) {
          const cleanedRoll = existingRollElement.clone();
          cleanedRoll.find('.dmgBtn-container').remove();
          existingPowerRoll = cleanedRoll[0].outerHTML;
        }
      }
      
      // Calculate total strain cost
      const totalStrainCost = existingConsumptions
        .filter(r => r.type === "systemStrain")
        .reduce((sum, r) => sum + (r.spent || 0), 0);
      
      // Determine if any consumable manual costs remain unprocessed
      let hasUnprocessedConsumableManual = false;
      for (let i = 0; i < consumptions.length; i++) {
        const c = consumptions[i];
        if (!c || c.type === 'none') continue;
        if (c.type === 'consumableItem' && c.timing === 'manual' && !processedConsumptions[i]) { hasUnprocessedConsumableManual = true; break; }
      }

      // Build consumable requirements for display
      const allConsumptions2 = power.system.consumptions || [];
      const consumableRequirements = allConsumptions2
        .map((c, idx) => ({ index: idx, ...c }))
        .filter(c => c && c.type === 'consumableItem' && c.timing === 'manual' && (c.itemText || '').trim().length > 0)
        .map(c => ({ index: c.index, amount: c.usesCost || 0, text: (c.itemText || '').trim() }));

      const templateData = {
        actor: originalActor,
        power: power,
        powerRoll: existingPowerRoll,
        strainCost: totalStrainCost,
        isPassive: false,
        consumptions: existingConsumptions,
        processedConsumptions: processedConsumptions,
        hasUnprocessedConsumableManual,
        consumableRequirements
      };
      
      const template = "systems/swnr/templates/chat/power-usage.hbs";
      const newContent = await foundry.applications.handlebars.renderTemplate(template, templateData);
      
      if (chatMsg) {
        await chatMsg.update({ 
          content: newContent,
          flags: { 
            swnr: { 
              consumptions: existingConsumptions,
              processedConsumptions: processedConsumptions
            } 
          }
        });
      }
      
    } catch (error) {
      ui.notifications?.error(`Failed to use consumption: ${error.message}`);
      console.error("Consumption usage error:", error);
    }
  } else if (action === "use-consumables") {
    // Handle combined consumable item spending via a single button
    const powerId = button.dataset.powerId;
    const actorId = button.dataset.actorId;
    if (!powerId || !actorId) {
      ui.notifications?.error(game.i18n?.localize?.("swnr.consumption.errors.missingPowerOrActor") || "Missing power or actor ID");
      return;
    }
    try {
      const messageLi = button.closest(".message");
      const chatMsgLocal = game.messages.get(messageLi.dataset.messageId);
      if (!chatMsgLocal) {
        ui.notifications?.error(game.i18n?.localize?.("swnr.consumption.errors.noChatMessage") || "Could not find chat message");
        return;
      }

      const speaker = message.speaker;
      let originalActor;
      if (speaker.token) {
        const token = game.scenes.get(speaker.scene)?.tokens.get(speaker.token);
        originalActor = token?.actor;
      } else {
        originalActor = game.actors?.get(speaker.actor);
      }
      if (!originalActor) {
        ui.notifications?.error(game.i18n?.localize?.("swnr.consumption.errors.noActorForMessage") || "Could not find the actor associated with the chat message.");
        return;
      }

      const power = originalActor.items?.get(powerId);
      if (!power) {
        ui.notifications?.error(game.i18n?.localize?.("swnr.consumption.errors.noPower") || "Could not find power");
        return;
      }

      // Determine target actor (selected token or original actor)
      let targetActor = originalActor;
      const controlled = canvas.tokens?.controlled;
      if (controlled && controlled.length === 1) {
        targetActor = controlled[0].actor;
        if (targetActor !== originalActor) {
          ui.notifications?.info(`Using selected token for cost: ${targetActor.name}`);
        }
      }

      // Determine which consumable consumptions are unprocessed
      const consumptions = power.system.consumptions || [];
      const chatCard = $(button).closest('.chat-message');
      const messageId = chatCard.data('message-id');
      const chatMsg = game.messages?.get(messageId);
      let processed = {};
      if (chatMsg?.flags?.swnr?.processedConsumptions) processed = chatMsg.flags.swnr.processedConsumptions;

      const unprocessedIndices = [];
      const requirements = [];
      for (let i = 0; i < consumptions.length; i++) {
        const c = consumptions[i];
        if (!c || c.type === 'none') continue;
        if (c.type === 'consumableItem' && c.timing === 'manual' && !processed[i]) {
          unprocessedIndices.push(i);
          const amt = Math.max(0, c.usesCost || 0);
          const text = (c.itemText || '').trim();
          if (amt > 0 || text) requirements.push({ amount: amt, text });
        }
      }
      if (unprocessedIndices.length === 0) return;

      const result = await power.system._promptAndSpendConsumables(targetActor, requirements);
      if (!result?.success) return;

      // Get existing prior consumption results from message flags
      let existingConsumptions = [];
      if (chatMsg?.flags?.swnr?.consumptions) existingConsumptions = chatMsg.flags.swnr.consumptions;
      existingConsumptions.push(result);

      // Mark all relevant indices as processed
      for (const idx of unprocessedIndices) processed[idx] = true;

      // Preserve existing power roll
      let existingPowerRoll = null;
      if (chatMsg) {
        const existingRollElement = $(chatMsg.content).find('.roll');
        if (existingRollElement.length > 0) {
          const cleanedRoll = existingRollElement.clone();
          cleanedRoll.find('.dmgBtn-container').remove();
          existingPowerRoll = cleanedRoll[0].outerHTML;
        }
      }

      const totalStrainCost = existingConsumptions
        .filter(r => r.type === "systemStrain")
        .reduce((sum, r) => sum + (r.spent || 0), 0);

      // Compute whether any consumable remains unprocessed
      let hasUnprocessedConsumableManual = false;
      for (let i = 0; i < consumptions.length; i++) {
        const c = consumptions[i];
        if (!c || c.type === 'none') continue;
        if (c.type === 'consumableItem' && c.timing === 'manual' && !processed[i]) { hasUnprocessedConsumableManual = true; break; }
      }

      const templateData = {
        actor: originalActor,
        power: power,
        powerRoll: existingPowerRoll,
        strainCost: totalStrainCost,
        isPassive: false,
        consumptions: existingConsumptions,
        processedConsumptions: processed,
        hasUnprocessedConsumableManual,
        consumableRequirements: requirements.filter(r => (r.text || '').trim().length > 0)
      };

      const template = "systems/swnr/templates/chat/power-usage.hbs";
      const newContent = await foundry.applications.handlebars.renderTemplate(template, templateData);

      if (chatMsg) {
        await chatMsg.update({ 
          content: newContent,
          flags: { 
            swnr: { 
              consumptions: existingConsumptions,
              processedConsumptions: processed
            } 
          }
        });
      }
    } catch (error) {
      ui.notifications?.error(`${game.i18n?.localize?.("swnr.consumption.errors.failedConsumeGeneric") || "Failed to consume items"}: ${error.message}`);
      console.error("Consumables usage error:", error);
    }
  } else if (action === "recover-strain") {
    // Handle system strain recovery
    const amount = parseInt(button.dataset.amount);
    const actorId = button.dataset.actorId;
    
    if (!amount || !actorId) {
      ui.notifications?.error("Missing data for strain recovery");
      return;
    }
    
    const actor = game.actors?.get(actorId);
    if (!actor) {
      ui.notifications?.error("Could not find actor for strain recovery");
      return;
    }
    
    // Check if user can control this actor
    if (!actor.isOwner && !game.user?.isGM) {
      ui.notifications?.warn("You do not have permission to modify this actor's strain");
      return;
    }
    
    try {
      const currentStrain = actor.system.systemStrain?.value || 0;
      const newStrain = Math.max(currentStrain - amount, 0);
      await actor.update({ "system.systemStrain.value": newStrain });
      
      // Disable the button
      button.disabled = true;
      button.style.opacity = "0.5";
      button.innerHTML = "<i class='fas fa-check'></i> Recovered";
      
      ui.notifications?.info(`Recovered ${amount} system strain`);
    } catch (error) {
      ui.notifications?.error(`Failed to recover strain: ${error.message}`);
      console.error("Strain recovery error:", error);
    }
  } else if (action === "recover-item") {
    // Handle consumable item recovery
    const itemId = button.dataset.itemId;
    const amount = parseInt(button.dataset.amount);
    const actorId = button.dataset.actorId;
    
    if (!itemId || !amount || !actorId) {
      ui.notifications?.error("Missing data for item recovery");
      return;
    }
    
    const actor = game.actors?.get(actorId);
    if (!actor) {
      ui.notifications?.error("Could not find actor for item recovery");
      return;
    }
    
    // Check if user can control this actor
    if (!actor.isOwner && !game.user?.isGM) {
      ui.notifications?.warn("You do not have permission to modify this actor's items");
      return;
    }
    
    try {
      const item = actor.items.get(itemId);
      if (!item) {
        ui.notifications?.error("Could not find item for recovery");
        return;
      }
      
      const currentUses = item.system.uses?.value || 0;
      const maxUses = item.system.uses?.max || 0;
      const newUses = Math.min(currentUses + amount, maxUses);
      
      await item.update({ "system.uses.value": newUses });
      
      // Disable the button
      button.disabled = true;
      button.style.opacity = "0.5";
      button.innerHTML = "<i class='fas fa-check'></i> Recovered";
      
      ui.notifications?.info(`Recovered ${amount} uses of ${item.name}`);
    } catch (error) {
      ui.notifications?.error(`Failed to recover item: ${error.message}`);
      console.error("Item recovery error:", error);
    }
  } else if (action === "recover-uses") {
    // Handle power internal uses recovery
    const powerId = button.dataset.powerId;
    const consumptionIndex = parseInt(button.dataset.consumptionIndex);
    const amount = parseInt(button.dataset.amount);
    const actorId = button.dataset.actorId;
    
    if (!powerId || consumptionIndex === undefined || !amount || !actorId) {
      ui.notifications?.error("Missing data for uses recovery");
      return;
    }
    
    const actor = game.actors?.get(actorId);
    if (!actor) {
      ui.notifications?.error("Could not find actor for uses recovery");
      return;
    }
    
    // Check if user can control this actor
    if (!actor.isOwner && !game.user?.isGM) {
      ui.notifications?.warn("You do not have permission to modify this actor's powers");
      return;
    }
    
    try {
      const power = actor.items.get(powerId);
      if (!power) {
        ui.notifications?.error("Could not find power for recovery");
        return;
      }
      
      const consumption = power.system.consumptions?.[consumptionIndex];
      if (!consumption || consumption.type !== "uses") {
        ui.notifications?.error("Invalid consumption for uses recovery");
        return;
      }
      
      const currentUses = consumption.uses.value;
      const maxUses = consumption.uses.max;
      const newUses = Math.min(currentUses + amount, maxUses);
      
      // v13-safe: update full array element to avoid sparse array validation
      const updated = foundry.utils.deepClone(power.system.consumptions || []);
      if (!updated[consumptionIndex]) updated[consumptionIndex] = { type: 'uses', uses: { value: 0, max: 1 } };
      updated[consumptionIndex].type = 'uses';
      updated[consumptionIndex].uses = {
        ...(updated[consumptionIndex].uses || { value: 0, max: 1 }),
        value: newUses,
        max: maxUses
      };
      await power.update({ "system.consumptions": updated });
      
      // Disable the button
      button.disabled = true;
      button.style.opacity = "0.5";
      button.innerHTML = "<i class='fas fa-check'></i> Recovered";
      
      ui.notifications?.info(`Recovered ${amount} uses of ${power.name}`);
    } catch (error) {
      ui.notifications?.error(`Failed to recover uses: ${error.message}`);
      console.error("Uses recovery error:", error);
    }
  } else if (action === "releaseCommitment") {
    // Handle manual release of committed effort from chat
    const poolKey = button.dataset.poolKey;
    const powerId = button.dataset.powerId;
    const actorId = button.dataset.actorId;
    
    if (!poolKey || !powerId || !actorId) {
      ui.notifications?.error("Missing data for commitment release");
      return;
    }
    
    const actor = game.actors?.get(actorId);
    if (!actor) {
      ui.notifications?.error("Could not find actor for commitment release");
      return;
    }
    
    // Check if user can control this actor
    if (!actor.isOwner && !game.user?.isGM) {
      ui.notifications?.warn("You do not have permission to modify this actor's commitments");
      return;
    }
    
    try {
      const commitments = actor.system.effortCommitments || {};
      const poolCommitments = commitments[poolKey] || [];
      
      // Find and remove the specific commitment
      const commitmentIndex = poolCommitments.findIndex(c => c.powerId === powerId);
      if (commitmentIndex === -1) {
        ui.notifications?.warn("Could not find commitment to release");
        return;
      }
      
      const releasedCommitment = poolCommitments[commitmentIndex];
      poolCommitments.splice(commitmentIndex, 1);
      
      // Update actor with released commitment
      const newCommitments = { ...commitments };
      newCommitments[poolKey] = poolCommitments;
      
      // Recalculate pool availability
      const pools = actor.system.pools || {};
      const pool = pools[poolKey];
      if (pool) {
        const totalCommitted = poolCommitments.reduce((sum, c) => sum + c.amount, 0);
        const newValue = Math.min(pool.max, pool.value + releasedCommitment.amount);
        
        await actor.update({
          "system.effortCommitments": newCommitments,
          [`system.pools.${poolKey}.value`]: newValue,
          [`system.pools.${poolKey}.committed`]: totalCommitted,
          [`system.pools.${poolKey}.commitments`]: poolCommitments
        });
        
        // Disable the button
        button.disabled = true;
        button.style.opacity = "0.5";
        button.innerHTML = "<i class='fas fa-check'></i> Released";
        
        ui.notifications?.info(`Released ${releasedCommitment.amount} effort from ${releasedCommitment.powerName}`);
      }
    } catch (error) {
      ui.notifications?.error(`Failed to release commitment: ${error.message}`);
      console.error("Commitment release error:", error);
    }
  }
}

export async function welcomeMessage() {
		const template = "systems/swnr/templates/chat/welcome.hbs";

		const content = await foundry.applications.handlebars.renderTemplate(template, {});
		const card = {
			content,
			user: game.user.id,
			whisper: [game.user.id],
			flags: { core: { canPopout: true } },
			speaker: { alias: "wintersleepAI" },
		};
		await ChatMessage.create(card);

}
