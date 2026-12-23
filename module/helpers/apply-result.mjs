/**
 * Damage from an attack card dragged onto an actor's sheet. The attack is
 * checked against that actor as it stands now (helpers/attack-outcome.mjs), and
 * a dialog shows the working and what to apply: the result, or the damage, a
 * Traumatic Hit, the Shock or another figure in its place. It can post what was
 * done to chat, whispered to the GM or for everyone.
 *
 * A card for damage rolled after the attack carries the attack's flag too (see
 * chat.mjs _onDmgRollClick), so the hit roll, Swarm and Shock are known there.
 */
import { applyChatMessageMode, chatMode, getDialogElement } from './utils.mjs';
import { attackOutcome, describeOutcome } from './attack-outcome.mjs';
import { traumaDamage, traumaOutcome } from './trauma.mjs';
import { applyHealthDropToActor, markAttackApplied } from './chat.mjs';
import { describeNote, lethalityNotes, planDamage } from './lethality.mjs';

const esc = (value) => foundry.utils.escapeHTML(String(value ?? ""));
const t = (key, data) => (data
  ? game.i18n.format(`swnr.chat.applyResult.${key}`, data)
  : game.i18n.localize(`swnr.chat.applyResult.${key}`));

/**
 * The target an actor was on the card, if it was one.
 * @param {object} attack  The message's swnr.attack flag.
 * @param {Actor} actor
 * @returns {{index: number, token: TokenDocument|null}}
 */
function findTarget(attack, actor) {
  const index = (attack.targets ?? []).findIndex(
    (target) => fromUuidSync(target.uuid)?.actor?.uuid === actor.uuid
  );
  return { index, token: index >= 0 ? fromUuidSync(attack.targets[index].uuid) : null };
}

/**
 * The token to check an attack against for an actor: its own if it is a token
 * actor, else its first in the scene, else the actor alone, which has no combat
 * round for a shield to count in.
 * @param {Actor} actor
 * @returns {TokenDocument|{actor: Actor}}
 */
function tokenFor(actor) {
  if (actor.isToken) return actor.token;
  return actor.getActiveTokens(false, true)[0] ?? { actor };
}

/**
 * Apply an attack card's damage to an actor dropped on, through the dialog.
 * @param {ChatMessage} message
 * @param {Actor} actor
 * @param {object} [options]
 * @param {boolean} [options.half=false]  Start with Half ticked.
 * @returns {Promise<boolean>}  False when the card cannot be checked against the
 *   actor (no attack, or no AC), so the caller applies the damage as it is.
 */
export async function applyResultToActor(message, actor, { half = false } = {}) {
  const attack = message?.getFlag("swnr", "attack");
  if (!attack?.hit) return false;
  if (!actor?.isOwner) {
    ui.notifications?.warn(game.i18n.format("swnr.chat.trauma.notOwner", { name: actor?.name }));
    return true;
  }
  const trauma = message.getFlag("swnr", "trauma") ?? null;
  const { index, token: targetToken } = findTarget(attack, actor);
  const token = targetToken ?? tokenFor(actor);
  const outcome = attackOutcome(attack, token, trauma);
  if (!outcome) return false;
  const applied = index >= 0 ? message.getFlag("swnr", "attackApplied")?.[index] ?? null : null;

  const options = applyOptions(attack, actor, outcome, trauma);
  const choice = await promptApplyResult({ attack, actor, outcome, trauma, options, half, applied });
  if (!choice) return true;

  const option = options.find((o) => o.id === choice.id);
  let amount = choice.id === "custom" ? choice.custom : option.amount;
  amount += choice.modifier;
  if (choice.half) amount = Math.floor(amount * 0.5);

  const hpBefore = actor.system?.health?.value ?? null;
  if (amount !== 0) {
    await applyHealthDropToActor(actor, amount, token.object ?? undefined, {
      traumatic: isTraumatic(choice.id, outcome),
      fromAttack: true,
      whisper: choice.whisper,
    });
  }
  const hpAfter = actor.system?.health?.value ?? null;
  // The result negated the first Shock this round: that uses it up.
  if (choice.id === "result" && outcome.usesShield && outcome.round) {
    await actor.setFlag("swnr", "shockNegatedRound", outcome.round);
  }
  if (index >= 0 && !applied) {
    await markAttackApplied(message, index, appliedRecord(outcome, option, amount));
  }

  await game.settings.set("swnr", "applyResultPost", choice.post);
  await game.settings.set("swnr", "applyResultWhisper", choice.whisper);
  if (choice.post) {
    await postResult({ attack, actor, outcome, trauma, option, amount, hpBefore, hpAfter, whisper: choice.whisper });
  }
  return true;
}

/**
 * Is the figure picked a Traumatic Hit? Shock never is, so only a hit can be.
 * @param {string} id  The option picked.
 * @param {object} outcome
 * @returns {boolean}
 */
function isTraumatic(id, outcome) {
  return id === "trauma" || (id === "result" && outcome.traumatic === true);
}

/**
 * What the dialog offers to apply. Shock never causes a Traumatic Hit (AWN
 * p. 45), so a miss is not offered one. A Traumatic Hit the Trauma Die did not
 * earn is still offered, for the GM's call, and says so.
 * @returns {{id: string, amount: number|null, label: string}[]}
 */
function applyOptions(attack, actor, outcome, trauma) {
  const options = [];
  if (outcome.kind !== "pending") {
    options.push({ id: "result", amount: outcome.amount, label: t("optResult", { result: describeOutcome(outcome, true) }) });
  }
  const damage = attack.damage;
  const traumaPossible = !!trauma && outcome.hit;
  if (Number.isFinite(damage)) {
    options.push({
      id: "damage",
      amount: damage,
      label: t(traumaPossible ? "optDamageNoTrauma" : "optDamage", { amount: damage }),
    });
    if (traumaPossible) {
      const amount = traumaDamage(damage, trauma, true);
      const tr = traumaOutcome(trauma, actor);
      let key = "optTrauma";
      if (tr.immune) key = "optTraumaImmune";
      else if (!tr.traumatic) key = "optTraumaNotHit";
      options.push({
        id: "trauma",
        amount,
        label: t(key, { damage, rating: trauma.rating, amount, total: trauma.total, tt: tr.tt }),
      });
    }
  }
  if (attack.shock) {
    options.push({ id: "shock", amount: attack.shock.total, label: t("optShock", { amount: attack.shock.total }) });
  }
  options.push({ id: "custom", amount: null, label: t("optCustom") });
  return options;
}

/**
 * The record kept on the card's row for an actor that was a target. A figure
 * other than the result is marked as applied by hand.
 */
function appliedRecord(outcome, option, amount) {
  const base = {
    hit: outcome.hit,
    ac: outcome.ac,
    amount,
    damage: outcome.damage ?? null,
    raised: false,
    traumatic: false,
    rating: outcome.rating ?? null,
    reason: null,
  };
  if (option.id === "result") {
    return { ...base, kind: outcome.kind, raised: outcome.raised === true,
      traumatic: outcome.traumatic === true, reason: outcome.reason ?? null };
  }
  return { ...base, kind: amount > 0 ? "damage" : "none", override: true };
}

/**
 * The lines of working shown in the dialog and in a whispered report.
 * @returns {string[]}  HTML, escaped.
 */
function workingLines(attack, actor, outcome, trauma) {
  const lines = [];
  const { total, natural, d20 } = attack.hit;
  const nat = d20 && (natural === 20 || natural === 1) ? ` ${t(natural === 20 ? "nat20" : "nat1")}` : "";
  const acKind = attack.melee && game.settings.get("swnr", "useCWNArmor") ? t("meleeAc") : "AC";
  lines.push(t("lineHit", {
    total, ac: `${acKind} ${outcome.ac}`,
    result: t(outcome.hit ? "hit" : "miss"),
  }) + nat);
  if (attack.snap) lines.push(esc(game.i18n.localize("swnr.chat.attack.snapTag")));
  if (attack.swarm > 0) lines.push(t("lineSwarm", { others: attack.swarm }));
  lines.push(Number.isFinite(attack.damage)
    ? t("lineDamage", { amount: attack.damage })
    : t("lineDamagePending"));
  if (attack.shock) {
    lines.push(t("lineShock", { amount: attack.shock.total, ac: attack.shock.ac || "-" }));
  }
  if (outcome.shieldNote === "shield") lines.push(t("lineShield"));
  if (outcome.shieldNote === "dermal") lines.push(t("lineDermal"));
  if (outcome.usesShield && outcome.reason === "shield") lines.push(t("lineShieldUsed"));
  if (outcome.usesShield && outcome.reason === "dermal") lines.push(t("lineDermalUsed"));
  if (trauma && !outcome.hit) {
    lines.push(t("lineTraumaMiss", { total: trauma.total }));
  } else if (trauma) {
    const tr = traumaOutcome(trauma, actor);
    const result = tr.immune
      ? game.i18n.localize("swnr.chat.trauma.immune")
      : game.i18n.format(`swnr.chat.trauma.${tr.traumatic ? "hit" : "miss"}`, { tt: tr.tt, rating: trauma.rating });
    lines.push(t("lineTrauma", { total: trauma.total, result }));
  }
  return lines;
}

/**
 * Ask what to apply.
 * @returns {Promise<object|null>}  The choices, or null if cancelled.
 */
async function promptApplyResult({ attack, actor, outcome, trauma, options, half, applied }) {
  const first = options[0]?.id;
  const radios = options.map((o) => `
    <label class="apply-result-option${o.id === "result" ? " is-result" : ""}">
      <input type="radio" name="choice" value="${o.id}" data-amount="${o.amount ?? ""}"${o.id === first ? " checked" : ""}>
      <span>${o.id === "result" ? `<strong>${esc(o.label)}</strong>` : esc(o.label)}</span>
      ${o.id === "custom" ? '<input type="number" name="custom" step="1" value="0">' : ""}
    </label>`).join("");
  const working = workingLines(attack, actor, outcome, trauma).map((l) => `<li>${l}</li>`).join("");
  const post = game.settings.get("swnr", "applyResultPost");
  const whisper = game.settings.get("swnr", "applyResultWhisper");
  const content = `
    <p class="apply-result-heading">${t("heading", {
      weapon: `<strong>${esc(attack.weapon ?? t("theAttack"))}</strong>`,
      name: `<strong>${esc(actor.name)}</strong>`,
    })}</p>
    <ul class="apply-result-working">${working}</ul>
    ${applied ? `<p class="notification warning">${t("alreadyApplied")}</p>` : ""}
    <fieldset class="apply-result-options">
      <legend>${t("apply")}</legend>
      ${radios}
    </fieldset>
    <div class="form-group">
      <label>${t("modifier")}</label>
      <input type="number" name="modifier" step="1" value="0">
    </div>
    <div class="form-group">
      <label class="checkbox"><input type="checkbox" name="half"${half ? " checked" : ""}> ${t("half")}</label>
    </div>
    <p class="apply-result-total">${t("total")}: <strong data-total></strong> <span class="hint">${t("totalHint")}</span></p>
    <div class="apply-result-consequences"></div>
    <div class="form-group">
      <label class="checkbox"><input type="checkbox" name="post"${post ? " checked" : ""}> ${t("post")}</label>
      <label class="checkbox"><input type="checkbox" name="whisper"${whisper ? " checked" : ""}> ${t("whisper")}</label>
    </div>`;

  const read = (form) => {
    const el = form.elements;
    const id = form.querySelector('input[name="choice"]:checked')?.value ?? first;
    return {
      id,
      custom: Math.trunc(Number(el.custom?.value) || 0),
      modifier: Math.trunc(Number(el.modifier.value) || 0),
      half: el.half.checked,
      post: el.post.checked,
      whisper: el.whisper.checked,
    };
  };
  const totalOf = (choice) => {
    const option = options.find((o) => o.id === choice.id);
    let amount = (choice.id === "custom" ? choice.custom : option?.amount ?? 0) + choice.modifier;
    if (choice.half) amount = Math.floor(amount * 0.5);
    return amount;
  };

  return foundry.applications.api.DialogV2.wait({
    window: { title: t("title", { name: actor.name }) },
    classes: ["swnr", "apply-result-dialog"],
    position: { width: 420 },
    content,
    render: (event, dialog) => {
      const form = getDialogElement(event, dialog)?.querySelector("form");
      if (!form) return;
      const whisperBox = form.elements.whisper;
      const consequences = form.querySelector(".apply-result-consequences");
      const update = () => {
        const choice = read(form);
        const amount = totalOf(choice);
        form.querySelector("[data-total]").textContent = amount;
        whisperBox.disabled = !form.elements.post.checked;
        consequences.innerHTML = consequencesHtml(actor, amount, isTraumatic(choice.id, outcome));
      };
      form.addEventListener("input", update);
      form.addEventListener("change", update);
      // Typing a figure picks the figure.
      form.elements.custom?.addEventListener("focus", () => {
        form.querySelector('input[name="choice"][value="custom"]').checked = true;
        update();
      });
      update();
    },
    buttons: [
      {
        action: "apply",
        label: t("apply"),
        icon: "fas fa-user-minus",
        default: true,
        callback: (_event, button) => read(button.form),
      },
      {
        action: "cancel",
        label: game.i18n.localize("Cancel"),
        icon: "fas fa-times",
        // DialogV2 answers with the action's name when a callback returns null.
        callback: () => false,
      },
    ],
    rejectClose: false,
  });
}

/**
 * What the figure would do to the actor: where it goes, and what follows.
 * @param {Actor} actor
 * @param {number} amount
 * @param {boolean} traumatic
 * @returns {string}  HTML.
 */
function consequencesHtml(actor, amount, traumatic) {
  const plan = planDamage(actor, amount);
  if (!plan || amount === 0) return "";
  const absorbed = Math.max(amount, 0) - Math.max(plan.hpDamage, 0);
  const { notes, hpAfter } = lethalityNotes(actor, plan, { traumatic, fromAttack: true });
  const lines = [t("previewHp", { before: plan.hpBefore, after: hpAfter })];
  if (absorbed > 0) lines.push(t("previewAbsorbed", { amount: absorbed }));
  const items = notes.map((n) => `<li class="note-${n}">${esc(describeNote(n, actor))}</li>`).join("");
  return `<p><strong>${t("consequences")}</strong>: ${lines.map(esc).join("; ")}</p>${items ? `<ul>${items}</ul>` : ""}`;
}

/**
 * Say in chat what was applied. Only a whisper to the GM shows the working,
 * since it gives away the target's AC and hit points.
 */
async function postResult({ attack, actor, outcome, trauma, option, amount, hpBefore, hpAfter, whisper }) {
  const what = option.id === "custom" ? t("optCustom") : option.label;
  let body = `<p>${t(amount < 0 ? "reportHealed" : "reportTook", {
    name: `<strong>${esc(actor.name)}</strong>`,
    amount: Math.abs(amount),
    weapon: esc(attack.weapon ?? t("theAttack")),
  })}</p>`;
  if (whisper) {
    const lines = workingLines(attack, actor, outcome, trauma).map((l) => `<li>${l}</li>`).join("");
    body += `<p>${t("reportApplied")}: ${esc(what)}</p><ul>${lines}</ul>`;
    if (hpBefore !== null && hpAfter !== null) {
      body += `<p>${t("reportHp", { before: hpBefore, after: hpAfter })}</p>`;
    }
  }
  const chatData = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="swnr chat-card apply-result-card">${body}</div>`,
  };
  applyChatMessageMode(chatData, chatMode(whisper ? "gm" : "public"));
  await getDocumentClass("ChatMessage").create(chatData);
}
