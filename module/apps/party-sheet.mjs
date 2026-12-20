import { getDialogElement } from '../helpers/utils.mjs';
import * as party from '../helpers/party.mjs';

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

const TEMPLATES = {
  sheet: "systems/swnr/templates/apps/party-sheet.hbs",
  award: "systems/swnr/templates/dialogs/party-award.hbs",
  select: "systems/swnr/templates/dialogs/party-select.hbs",
  refresh: "systems/swnr/templates/dialogs/party-refresh.hbs",
  chat: "systems/swnr/templates/chat/party-card.hbs",
};

/** Hooks after which a member's row may be out of date. */
const REFRESH_HOOKS = [
  "updateActor", "deleteActor",
  "createItem", "updateItem", "deleteItem",
  "createActiveEffect", "updateActiveEffect", "deleteActiveEffect",
];

/**
 * Can the current user open the party window?
 * @returns {boolean}
 */
export function canViewParty() {
  return game.user.isGM || game.settings.get("swnr", "partyPlayerAccess");
}

/**
 * The party window: every member's vital numbers side by side, and for the GM the
 * buttons that award XP, share out currency, and end the scene or the day for
 * everyone at once.
 *
 * There is one party per world, so there is one window; use SWNPartySheet.open().
 */
export class SWNPartySheet extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @type {SWNPartySheet|null} */
  static #instance = null;

  #dragDrop;
  #hookIds = [];
  // An award updates every member in one request and fires a hook per member;
  // one render covers them all.
  #refresh = foundry.utils.debounce(() => {
    if (this.rendered) this.render();
  }, 50);

  constructor(options = {}) {
    super(options);
    this.#dragDrop = new foundry.applications.ux.DragDrop.implementation({
      dragSelector: ".party-member",
      dropSelector: null,
      permissions: {
        dragstart: () => true,
        drop: () => game.user.isGM,
      },
      callbacks: {
        dragstart: this._onDragStart.bind(this),
        drop: this._onDrop.bind(this),
      },
    });
  }

  /** @override */
  static DEFAULT_OPTIONS = {
    id: "swnr-party-sheet",
    classes: ["swnr", "party-sheet"],
    window: {
      title: "swnr.party.title",
      icon: "fa-solid fa-users",
      resizable: true,
    },
    position: {
      width: 780,
      height: "auto",
    },
    actions: {
      openMember: this._onOpenMember,
      removeMember: this._onRemoveMember,
      selectMembers: this._onSelectMembers,
      awardXP: this._onAwardXP,
      awardCurrency: this._onAwardCurrency,
      endScene: this._onEndScene,
      rest: this._onRest,
      trackerStep: this._onTrackerStep,
    },
  };

  /** @override */
  static PARTS = {
    party: {
      template: TEMPLATES.sheet,
      scrollable: [".party-members"],
    },
  };

  /* -------------------------------------------- */
  /*  Opening and refreshing                      */
  /* -------------------------------------------- */

  /**
   * The one party window, created on first use.
   * @returns {SWNPartySheet}
   */
  static get instance() {
    this.#instance ??= new this();
    return this.#instance;
  }

  /**
   * Open the party window, or bring it to the front.
   * @returns {Promise<SWNPartySheet>|null} Null when the user may not view it.
   */
  static open() {
    if (!canViewParty()) {
      ui.notifications?.warn("swnr.party.notShared", { localize: true });
      return null;
    }
    return this.instance.render({ force: true });
  }

  /**
   * Re-render the party window if it is open; close it if the user has just lost
   * access to it. Called when a setting it depends on changes.
   */
  static refresh() {
    const app = this.#instance;
    if (!app?.rendered) return;
    if (!canViewParty()) app.close();
    else app.render();
  }

  /**
   * `renderActorDirectory` handler: add the Party button to the sidebar header.
   * @param {Application} _app
   * @param {HTMLElement|jQuery} html
   */
  static addDirectoryButton(_app, html) {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const actions = root?.querySelector(".directory-header .header-actions");
    if (!actions) return;
    const existing = actions.querySelector(".swnr-open-party");
    if (!canViewParty()) return void existing?.remove();
    if (existing) return;

    const button = document.createElement("button");
    button.type = "button";
    button.classList.add("swnr-open-party");
    button.dataset.tooltip = game.i18n.localize("swnr.party.buttonHint");
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-users";
    icon.inert = true;
    const label = document.createElement("span");
    label.textContent = game.i18n.localize("swnr.party.title");
    button.append(icon, label);
    button.addEventListener("click", () => SWNPartySheet.open());
    actions.append(button);
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(_options) {
    const useCWNArmor = !!game.settings.get("swnr", "useCWNArmor");
    const baseCurrency = game.settings.get("swnr", "baseCurrencyName");
    const actors = party.getPartyMembers();
    const members = actors.map((actor) => SWNPartySheet.#describeMember(actor, { useCWNArmor }));
    const characters = actors.filter((a) => a.type === "character");

    const levelSum = characters.reduce((sum, a) => sum + a.system.level.value, 0);
    return {
      isGM: game.user.isGM,
      members,
      hasMembers: members.length > 0,
      tracker: party.getPartyTracker(),
      useCWNArmor,
      baseCurrency,
      saveLabels: SWNPartySheet.#saveLabels(),
      summary: {
        count: members.length,
        averageLevel: characters.length
          ? formatNumber(Math.round((levelSum / characters.length) * 10) / 10)
          : null,
        credits: formatNumber(actors.reduce((sum, a) => sum + a.system.credits.carriedBase, 0)),
      },
    };
  }

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    const onChange = (doc) => {
      // Items and effects belong to an actor, effects sometimes by way of an item.
      let actor = doc;
      while (actor && actor.documentName !== "Actor") actor = actor.parent;
      if (party.getPartyIds().includes(actor?.id)) this.#refresh();
    };
    this.#hookIds = REFRESH_HOOKS.map((hook) => [hook, Hooks.on(hook, onChange)]);
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    this.#dragDrop.bind(this.element);
    // The tracker can be typed into as well as stepped.
    this.element.querySelector("input.party-tracker-value")?.addEventListener("change", (event) => {
      if (game.user.isGM) party.setPartyTracker(event.currentTarget.value);
    });
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    for (const [hook, id] of this.#hookIds) Hooks.off(hook, id);
    this.#hookIds = [];
  }

  /**
   * Short and long labels for the four saves, in display order.
   * @returns {Array<{key: string, label: string, abbr: string}>}
   */
  static #saveLabels() {
    return ["physical", "evasion", "mental", "luck"].map((key) => {
      const label = game.i18n.localize(`swnr.sheet.saves.${key}`);
      return { key, label, abbr: label.charAt(0) };
    });
  }

  /**
   * The numbers shown on one member's row.
   * @param {Actor} actor
   * @param {object} options
   * @param {boolean} options.useCWNArmor  Show a melee AC beside the ranged one.
   * @returns {object}
   */
  static #describeMember(actor, { useCWNArmor }) {
    const system = actor.system;
    const isCharacter = actor.type === "character";
    const member = {
      id: actor.id,
      name: actor.name,
      img: actor.img,
      isCharacter,
      canView: actor.testUserPermission(game.user, "LIMITED"),
      hp: resource(system.health.value, system.health.max),
      ac: system.ac,
      meleeAc: useCWNArmor ? system.meleeAc : null,
      credits: formatNumber(system.credits.carriedBase),
      currencies: system.credits.extraCurrencies
        .filter((c) => c.value)
        .map((c) => ({
          label: c.name && c.type !== "base" ? `${c.name} (${c.typeName})` : (c.name || c.typeName),
          value: formatNumber(c.value),
        })),
    };

    if (isCharacter) {
      const level = system.level;
      member.subtitle = [
        game.i18n.format("swnr.party.levelN", { level: level.value }),
        system.class,
      ].filter(Boolean).join(" ");
      member.strain = resource(system.systemStrain.value, system.systemStrain.max);
      member.saves = SWNPartySheet.#saveLabels().map((s) => ({ ...s, value: system.save[s.key] }));
      member.xp = {
        value: level.exp,
        next: level.expToLevel,
        ready: level.expToLevel > 0 && level.exp >= level.expToLevel,
      };
    } else {
      member.subtitle = game.i18n.format("swnr.party.npcHD", { hd: system.hitDice });
      member.npcSave = system.saves;
      // An NPC's XP is a tally with nothing to reach.
      member.xp = { value: formatNumber(party.getXP(actor)), next: null, ready: false };
    }
    return member;
  }

  /* -------------------------------------------- */
  /*  Drag and drop                               */
  /* -------------------------------------------- */

  /**
   * Dragging a row carries the actor, so it can be dropped on the canvas or on
   * another row to reorder the party.
   * @param {DragEvent} event
   * @protected
   */
  _onDragStart(event) {
    const actor = game.actors.get(event.currentTarget.dataset.actorId);
    if (!actor) return;
    event.dataTransfer.setData("text/plain", JSON.stringify(actor.toDragData()));
  }

  /**
   * An actor, or a folder of them, dropped on the window joins the party. A member
   * dropped on another member's row takes that row's place.
   * @param {DragEvent} event
   * @protected
   */
  async _onDrop(event) {
    if (!game.user.isGM) return;
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type === "Actor") {
      const actor = await fromUuid(data.uuid);
      if (party.isPartyMember(actor)) {
        const targetId = event.target.closest?.(".party-member")?.dataset.actorId;
        if (targetId) await party.movePartyMember(actor.id, targetId);
        return;
      }
      if (!party.canJoinParty(actor)) {
        ui.notifications?.warn("swnr.party.cannotAdd", { localize: true });
        return;
      }
      await party.addPartyMembers([actor]);
    } else if (data?.type === "Folder") {
      const folder = await fromUuid(data.uuid);
      if (folder?.type !== "Actor") return;
      const actors = [folder, ...folder.getSubfolders(true)].flatMap((f) => f.contents);
      await party.addPartyMembers(actors.filter((a) => party.canJoinParty(a)));
    }
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  /**
   * Open a member's own sheet.
   * @this {SWNPartySheet}
   */
  static _onOpenMember(_event, target) {
    const actor = game.actors.get(target.closest("[data-actor-id]")?.dataset.actorId);
    if (actor?.testUserPermission(game.user, "LIMITED")) actor.sheet.render(true);
  }

  /**
   * Take a member out of the party. The actor itself is untouched.
   * @this {SWNPartySheet}
   */
  static async _onRemoveMember(_event, target) {
    if (!game.user.isGM) return;
    await party.removePartyMembers([target.closest("[data-actor-id]")?.dataset.actorId]);
  }

  /**
   * Choose the party from a list of the world's characters.
   * @this {SWNPartySheet}
   */
  static async _onSelectMembers() {
    if (!game.user.isGM) return;
    const memberIds = party.getPartyIds();
    // Characters are who a party is usually made of. NPCs are listed only once
    // they are members (drop one on the window to add it), or the list would be
    // every creature in the world.
    const candidates = game.actors
      .filter((a) => party.canJoinParty(a) && (a.type === "character" || memberIds.includes(a.id)))
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang))
      .map((a) => ({
        id: a.id,
        name: a.name,
        img: a.img,
        member: memberIds.includes(a.id),
        isNPC: a.type === "npc",
        playerOwned: a.hasPlayerOwner,
      }));
    if (!candidates.length) {
      ui.notifications?.info("swnr.party.noCandidates", { localize: true });
      return;
    }
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.select, { candidates });
    const chosen = await DialogV2.wait({
      classes: ["swnr", "party-dialog"],
      window: { title: game.i18n.localize("swnr.party.select.title"), icon: "fa-solid fa-users-gear" },
      position: { width: 420 },
      content,
      rejectClose: false,
      buttons: [{
        action: "save",
        label: game.i18n.localize("swnr.party.select.save"),
        icon: "fa-solid fa-check",
        default: true,
        callback: (_event, button) => checkedValues(button.form, "member"),
      }],
    });
    if (!Array.isArray(chosen)) return;
    // Members keep their order; anyone newly ticked goes on the end.
    const kept = memberIds.filter((id) => chosen.includes(id));
    await party.setPartyMembers([...kept, ...chosen.filter((id) => !kept.includes(id))]);
  }

  /**
   * Award XP to the party.
   * @this {SWNPartySheet}
   */
  static async _onAwardXP() {
    if (!game.user.isGM) return;
    const members = party.getPartyMembers();
    if (!members.length) return;
    const unit = game.i18n.localize("swnr.sheet.xp");
    const award = await SWNPartySheet.#promptAward({
      title: game.i18n.localize("swnr.party.xp.title"),
      icon: "fa-solid fa-star",
      // In the Without Number games everyone gets the session's XP in full.
      amount: 1,
      mode: "each",
      recipients: members.map((a) => ({
        id: a.id, name: a.name, img: a.img,
        share: party.defaultShare(a),
        decimals: party.xpDecimals(a),
        current: a.type === "character"
          ? `${a.system.level.exp} / ${a.system.level.expToLevel}`
          : formatNumber(party.getXP(a)),
      })),
      unit: () => unit,
    });
    if (!award) return;

    const results = await party.awardXP(award.awards);
    if (award.toChat) {
      await SWNPartySheet.#postCard({
        title: game.i18n.localize("swnr.party.xp.title"),
        icon: "fa-solid fa-star",
        note: award.note,
        footer: SWNPartySheet.#leftOver(award.remainder, unit),
        rows: results.map((r) => ({
          actor: r.actor,
          text: `${signed(r.after - r.before)} ${unit}`,
          ready: r.ready,
        })),
      });
    }
  }

  /**
   * Share out (or collect) currency among the party.
   * @this {SWNPartySheet}
   */
  static async _onAwardCurrency() {
    if (!game.user.isGM) return;
    const members = party.getPartyMembers();
    if (!members.length) return;
    const currencies = party.getCurrencyChoices();
    const labelFor = (type) => currencies.find((c) => c.type === type)?.label ?? currencies[0].label;
    const award = await SWNPartySheet.#promptAward({
      title: game.i18n.localize("swnr.party.currency.title"),
      icon: "fa-solid fa-coins",
      // Loot is found as one sum and divided.
      amount: 0,
      mode: "split",
      currencies,
      recipients: members.map((a) => ({
        id: a.id, name: a.name, img: a.img,
        share: party.defaultShare(a),
        decimals: 0,
        current: formatNumber(party.getCurrencyBalance(a, "base")),
      })),
      unit: (form) => labelFor(form.elements.currency?.value),
      // The balance shown follows the currency picked.
      balance: (form, id) =>
        party.getCurrencyBalance(game.actors.get(id), form.elements.currency?.value ?? "base"),
    });
    if (!award) return;

    const unit = labelFor(award.currency);
    const results = await party.awardCurrency(award.awards, award.currency);
    if (award.toChat) {
      await SWNPartySheet.#postCard({
        title: game.i18n.localize("swnr.party.currency.title"),
        icon: "fa-solid fa-coins",
        note: award.note,
        footer: SWNPartySheet.#leftOver(award.remainder, unit),
        rows: results.map((r) => ({ actor: r.actor, text: `${signed(r.after - r.before)} ${unit}` })),
      });
    }
  }

  /**
   * End the scene for the party.
   * @this {SWNPartySheet}
   */
  static _onEndScene() {
    return SWNPartySheet.#refreshParty("scene");
  }

  /**
   * A night's rest for the party.
   * @this {SWNPartySheet}
   */
  static _onRest() {
    return SWNPartySheet.#refreshParty("day");
  }

  /**
   * Raise or lower the party tracker by the button's step.
   * @this {SWNPartySheet}
   */
  static async _onTrackerStep(_event, target) {
    if (!game.user.isGM) return;
    const tracker = party.getPartyTracker();
    if (tracker) await party.setPartyTracker(tracker.value + (Number(target.dataset.step) || 0));
  }

  /* -------------------------------------------- */
  /*  End of scene and rest                       */
  /* -------------------------------------------- */

  /**
   * Ask once, for the whole party, who the scene is ending for or who is resting,
   * then do for each of them what the Scene or Rest button on their sheet does.
   * @param {"scene"|"day"} cadence
   * @returns {Promise<void>}
   */
  static async #refreshParty(cadence) {
    if (!game.user.isGM) return;
    const members = party.getPartyMembers();
    if (!members.length) return;
    const isDay = cadence === "day";
    const key = isDay ? "rest" : "scene";
    const title = game.i18n.localize(`swnr.party.${key}.title`);
    const icon = isDay ? "fa-solid fa-bed" : "fa-solid fa-hourglass-end";

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.refresh, {
      isDay,
      description: game.i18n.localize(`swnr.party.${key}.description`),
      members: members.map((a) => ({
        id: a.id, name: a.name, img: a.img,
        isCharacter: a.type === "character",
        hp: `${a.system.health.value} / ${a.system.health.max}`,
      })),
    });
    const answer = await DialogV2.wait({
      classes: ["swnr", "party-dialog"],
      window: { title, icon },
      position: { width: 440 },
      content,
      rejectClose: false,
      render: (event, dialog) => {
        const form = getDialogElement(event, dialog)?.querySelector("form");
        if (!form) return;
        const sync = () => {
          const confirm = form.querySelector('button[data-action="refresh"]');
          if (confirm) confirm.disabled = !checkedValues(form, "member").length;
        };
        form.addEventListener("change", sync);
        sync();
      },
      buttons: [{
        action: "refresh",
        label: title,
        icon,
        default: true,
        callback: (_event, button) => ({
          ids: checkedValues(button.form, "member"),
          frail: checkedValues(button.form, "frail"),
          toChat: button.form.elements.toChat.checked,
        }),
      }],
    });
    if (!answer || typeof answer !== "object" || !answer.ids.length) return;

    const actors = answer.ids.map((id) => game.actors.get(id)).filter(Boolean);
    const results = await party.refreshMembers(actors, cadence, { frail: answer.frail });
    const failed = results.filter((r) => r.error);
    if (failed.length) {
      ui.notifications?.error(game.i18n.format("swnr.party.refreshFailed", {
        names: failed.map((r) => r.actor.name).join(", "),
      }));
    }
    if (!answer.toChat) return;

    const hp = game.i18n.localize("swnr.sheet.hp");
    const strain = game.i18n.localize("swnr.party.columns.strain");
    await SWNPartySheet.#postCard({
      title, icon,
      rows: results.filter((r) => !r.error).map((r) => {
        // A scene's end restores pools and uses, not numbers worth listing.
        const parts = [];
        if (r.hp.after !== r.hp.before) parts.push(`${hp} ${r.hp.before} \u2192 ${r.hp.after}`);
        else if (r.frail) parts.push(game.i18n.localize("swnr.party.rest.noHPShort"));
        if (r.strain.after !== r.strain.before) parts.push(`${strain} ${r.strain.before} \u2192 ${r.strain.after}`);
        return { actor: r.actor, text: parts.join(", ") };
      }),
    });
  }

  /* -------------------------------------------- */
  /*  Award dialog and chat card                  */
  /* -------------------------------------------- */

  /**
   * Ask the GM how much to hand out, to whom, and in what shares. The dialog shows
   * what each recipient will get as it is typed.
   * @param {object} config
   * @param {string} config.title
   * @param {string} config.icon
   * @param {number} config.amount                  Starting amount.
   * @param {"each"|"split"} config.mode            Starting distribution.
   * @param {Array<{type: string, label: string}>} [config.currencies]  Offer a currency choice.
   * @param {Array<{id: string, name: string, img: string, share: number, decimals: number, current: string}>} config.recipients
   *   `share` is the starting share; `decimals` how finely this recipient's amount is kept.
   * @param {(form: HTMLFormElement) => string} config.unit  What is being counted, for the summary.
   * @param {(form: HTMLFormElement, id: string) => number} [config.balance]  A recipient's present
   *   balance, when it depends on the form (which currency). Rows the award would take
   *   below zero are marked; the award is still allowed, as a debt is the GM's call.
   * @returns {Promise<{awards: Array<{actor: Actor, amount: number}>, remainder: number,
   *   currency: string, note: string, toChat: boolean}|null>}
   */
  static async #promptAward({ title, icon, amount, mode, currencies, recipients, unit, balance }) {
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.award, {
      amount,
      isEach: mode === "each",
      currencies: currencies?.length > 1 ? currencies : null,
      recipients,
    });
    const decimals = Object.fromEntries(recipients.map((r) => [r.id, r.decimals ?? 0]));

    const read = (form) => {
      const mode = form.querySelector('input[name="mode"]:checked')?.value ?? "each";
      const amount = Math.trunc(Number(form.elements.amount.value) || 0);
      const picked = checkedValues(form, "member").map((id) => ({
        id,
        share: Math.max(0, Number(form.querySelector(`input[data-share="${id}"]`)?.value) || 0),
        decimals: decimals[id],
      }));
      const { amounts, total, remainder } = party.allocate(amount, picked, mode);
      return {
        amounts, total, remainder,
        // Whoever is ticked but gets nothing (a share of 0) is not a recipient.
        count: Object.values(amounts).filter(Boolean).length,
        currency: form.elements.currency?.value ?? "base",
        note: form.elements.note.value.trim(),
        toChat: form.elements.toChat.checked,
      };
    };

    const preview = (form) => {
      const { amounts, total, remainder, count } = read(form);
      for (const row of form.querySelectorAll("[data-recipient]")) {
        const id = row.dataset.recipient;
        const included = id in amounts;
        row.querySelector(".party-share").textContent = included ? signed(amounts[id]) : "";
        row.querySelector("input[data-share]").disabled = !included;
        if (!balance) continue;
        const has = balance(form, id);
        row.querySelector(".party-pick-current").textContent = formatNumber(has);
        row.classList.toggle("party-short", included && has + amounts[id] < 0);
      }
      const what = unit(form);
      let text;
      if (count) {
        text = game.i18n.format("swnr.party.award.summary", { total: signed(total), unit: what, count });
        const left = SWNPartySheet.#leftOver(remainder, what);
        if (left) text += ` ${left}`;
      } else if (!Object.keys(amounts).length) {
        text = game.i18n.localize("swnr.party.award.noRecipients");
      } else {
        text = game.i18n.localize("swnr.party.award.nothing");
      }
      form.querySelector(".party-award-summary").textContent = text;
      // Nothing to hand out: keep the dialog open rather than close on a no-op.
      const confirm = form.querySelector('button[data-action="award"]');
      if (confirm) confirm.disabled = !count;
    };

    const result = await DialogV2.wait({
      classes: ["swnr", "party-dialog"],
      window: { title, icon },
      position: { width: 480 },
      content,
      rejectClose: false,
      render: (event, dialog) => {
        const form = getDialogElement(event, dialog)?.querySelector("form");
        if (!form) return;
        // A share is any fraction the GM likes; do not hold them to the stepper's steps.
        form.noValidate = true;
        form.addEventListener("input", () => preview(form));
        form.addEventListener("change", () => preview(form));
        preview(form);
        form.elements.amount.select();
      },
      buttons: [{
        action: "award",
        label: game.i18n.localize("swnr.party.award.confirm"),
        icon,
        default: true,
        callback: (_event, button) => read(button.form),
      }],
    });
    if (!result || typeof result !== "object" || !result.count) return null;
    return {
      awards: Object.entries(result.amounts)
        .map(([id, amount]) => ({ actor: game.actors.get(id), amount }))
        .filter((a) => a.actor && a.amount),
      remainder: result.remainder,
      currency: result.currency,
      note: result.note,
      toChat: result.toChat,
    };
  }

  /**
   * "2 Credits left over.", or nothing when a split came out even.
   * @param {number} remainder
   * @param {string} unit
   * @returns {string}
   */
  static #leftOver(remainder, unit) {
    if (!remainder) return "";
    return game.i18n.format("swnr.party.award.leftOver", { remainder: formatNumber(Math.abs(remainder)), unit });
  }

  /**
   * Tell the table what happened to the party: one card with a line per member.
   * An award's card lists what each member gained, not their totals; those are in
   * the party window for whoever may see it.
   * @param {object} config
   * @param {string} config.title
   * @param {string} config.icon
   * @param {string} [config.note]     The GM's note, shown under the title.
   * @param {string} [config.footer]   A closing line, such as what was left over.
   * @param {Array<{actor: Actor, text?: string, ready?: boolean}>} config.rows
   * @returns {Promise<ChatMessage|void>}
   */
  static async #postCard({ title, icon, note = "", footer = "", rows }) {
    if (!rows.length) return;
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.chat, {
      title, icon, note, footer,
      rows: rows.map((r) => ({
        name: r.actor.name,
        img: r.actor.img,
        text: r.text ?? "",
        ready: !!r.ready,
      })),
    });
    return getDocumentClass("ChatMessage").create({
      content,
      speaker: { alias: game.i18n.localize("swnr.party.title") },
    });
  }
}

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

/**
 * A value/max pair with the percentage for its bar.
 * @param {number} value
 * @param {number} max
 * @returns {{value: number, max: number, percentage: number}}
 */
function resource(value, max) {
  const percentage = max > 0 ? Math.clamp((value * 100) / max, 0, 100) : 0;
  return { value, max, percentage };
}

/**
 * A number with the user's thousands separators.
 * @param {number} value
 * @returns {string}
 */
function formatNumber(value) {
  return new Intl.NumberFormat(game.i18n.lang).format(value);
}

/**
 * A change, always with its sign: "+3", "−40".
 * @param {number} value
 * @returns {string}
 */
function signed(value) {
  if (!value) return "0";
  return `${value > 0 ? "+" : "\u2212"}${formatNumber(Math.abs(value))}`;
}

/**
 * The values of the ticked checkboxes with this name.
 * @param {HTMLFormElement} form
 * @param {string} name
 * @returns {string[]}
 */
function checkedValues(form, name) {
  return Array.from(form.querySelectorAll(`input[name="${name}"]:checked`), (input) => input.value);
}
