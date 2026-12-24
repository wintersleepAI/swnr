import { getGame, defaultGame, listSteps } from '../helpers/builder/registry.mjs';
import { newDraft, normalizeDraft, resolveDraft, pruneChoices } from '../helpers/builder/rules.mjs';
import { loadContent, resolveBackground, clearContentCache } from '../helpers/builder/content.mjs';
import { BUILDER_PARTIALS } from '../helpers/builder/steps.mjs';
import { newPlan, applyPlan } from '../helpers/builder/apply.mjs';

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

const TEMPLATES = {
  nav: "systems/swnr/templates/apps/character-builder/nav.hbs",
  footer: "systems/swnr/templates/apps/character-builder/footer.hbs",
};

const DRAFT_FLAG = "builderDraft";

/**
 * The Character Builder: a walk through making a character, one step at a time,
 * opened from a character's sheet.
 *
 * The window owns a draft (helpers/builder/rules.mjs) and shows one step of
 * helpers/builder/steps.mjs at a time. Nothing is written to the character
 * until Create Character on the last step; the draft is kept in a flag on the
 * actor so the window can be closed and come back to, and so a roll made in it
 * stays made.
 *
 * What it offers comes from compendiums (helpers/builder/content.mjs), and the
 * games and steps are registries a module can add to
 * (helpers/builder/registry.mjs). docs/character-builder.md has the whole of it.
 */
export class CharacterBuilder extends HandlebarsApplicationMixin(ApplicationV2) {
  /** One window per character. @type {Map<string, CharacterBuilder>} */
  static #instances = new Map();

  /** Where the walk has got to. */
  #stepId = null;
  #saveSoon = foundry.utils.debounce(() => this.saveDraft(), 400);
  #busy = false;
  /** Resolves once the draft and its content are read. @type {Promise<void>|null} */
  #ready = null;

  /**
   * @param {object} options
   * @param {Actor} options.actor  The character being made.
   */
  constructor(options = {}) {
    super(options);
    this.actor = options.actor;
    /** What is folded open: option rows by UUID, and groups by name. */
    this.ui = { open: new Set(), groups: new Set() };
    this.game = null;
    this.draft = null;
    this.content = null;
    this.resolved = null;
  }

  /**
   * Open the builder for a character, bringing an open one forward.
   * @param {Actor} actor
   * @returns {CharacterBuilder|null}
   */
  static open(actor) {
    if (actor?.type !== "character") {
      ui.notifications.warn(game.i18n.localize("swnr.builder.warn.notCharacter"));
      return null;
    }
    if (!actor.isOwner) {
      ui.notifications.warn(game.i18n.localize("swnr.builder.warn.notOwner"));
      return null;
    }
    let app = this.#instances.get(actor.uuid);
    if (!app) {
      app = new this({ actor, id: `swnr-character-builder-${actor.id}` });
      this.#instances.set(actor.uuid, app);
    }
    app.render({ force: true });
    return app;
  }

  /** @override */
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["swnr", "character-builder"],
    window: {
      icon: "fa-solid fa-user-plus",
      resizable: true,
    },
    position: { width: 880, height: 700 },
    actions: {
      gotoStep: CharacterBuilder.#onGotoStep,
      nextStep: CharacterBuilder.#onNextStep,
      previousStep: CharacterBuilder.#onPreviousStep,
      finish: CharacterBuilder.#onFinish,
      startOver: CharacterBuilder.#onStartOver,
      toggleOption: CharacterBuilder.#onToggleOption,
      toggleGroup: CharacterBuilder.#onToggleGroup,
      step: CharacterBuilder.#onStepAction,
    },
  };

  /** @override */
  static PARTS = {
    nav: { template: TEMPLATES.nav },
    // The template is the current step's: see _configureRenderParts.
    step: { template: TEMPLATES.nav, scrollable: [""] },
    footer: { template: TEMPLATES.footer },
  };

  /** @override */
  get title() {
    return game.i18n.format("swnr.builder.title", { name: this.actor.name });
  }

  /* -------------------------------------------- */
  /*  State                                       */
  /* -------------------------------------------- */

  /** The steps this draft walks through, in order. */
  get steps() {
    // A window that has written its character and closed has no draft left.
    if (!this.draft) {return [];}
    const skip = new Set(this.game?.skipSteps ?? []);
    return listSteps().filter((step) => !skip.has(step.id) && (!step.when || step.when(this)));
  }

  /** The step on screen. */
  get step() {
    const steps = this.steps;
    return steps.find((step) => step.id === this.#stepId) ?? steps[0];
  }

  /** Read the stored draft, or start one, and read what its sources offer. */
  async #begin() {
    const stored = CharacterBuilder.#readDraft(this.actor);
    this.game = getGame(stored?.game) ?? defaultGame();
    this.draft = stored ? normalizeDraft(stored, this.game) : newDraft(this.game);
    this.#stepId = stored?.step ?? null;
    // Packs may have been edited since a builder was last open.
    clearContentCache();
    await this.reloadContent();
  }

  /**
   * Read the draft's sources again, after they or the "beyond the free rules"
   * choice changed.
   */
  async reloadContent() {
    this.content = await loadContent(this.draft.sources, this.game, {
      beyondFree: this.draft.beyondFree,
      kinds: this.draft.kinds,
    });
    await this.#resolve();
  }

  /** Work the character out from the draft, and drop answers nothing asks for. */
  async #resolve() {
    const background = this.content.byUuid.get(this.draft.background.uuid);
    if (background) {await resolveBackground(background);}
    this.resolved = resolveDraft(this.draft, this.game, this.content);
    pruneChoices(this.draft, this.resolved.slots);
  }

  /**
   * Start again on another game. The attributes stay: the four games roll them
   * the same way, and a roll made is a roll made.
   * @param {string} id
   */
  async changeGame(id) {
    const next = getGame(id);
    if (!next) {return;}
    const { attributes, details } = this.draft;
    this.game = next;
    this.draft = newDraft(next);
    if ((next.attributes?.methods ?? []).includes(attributes.method)) {this.draft.attributes = attributes;}
    this.draft.details = details;
    this.ui.open.clear();
    this.ui.groups.clear();
    await this.reloadContent();
  }

  /**
   * Keep the draft on the actor. The sheet behind is not redrawn for it.
   * @returns {Promise<void>}
   */
  async saveDraft() {
    if (!this.draft || !this.actor.isOwner) {return;}
    const data = { ...this.draft, step: this.step?.id ?? null };
    // Stored as text: an object flag is merged on update, which would keep
    // answers the draft has since dropped.
    await this.actor.update({ [`flags.swnr.${DRAFT_FLAG}`]: JSON.stringify(data) }, { render: false });
  }

  /** The draft kept on an actor, or null. */
  static #readDraft(actor) {
    const stored = actor.getFlag("swnr", DRAFT_FLAG);
    if (!stored) {return null;}
    try {
      return typeof stored === "string" ? JSON.parse(stored) : stored;
    } catch {
      return null;
    }
  }

  /**
   * Whether a character has a builder draft under way.
   * @param {Actor} actor
   * @returns {boolean}
   */
  static hasDraft(actor) {
    return !!CharacterBuilder.#readDraft(actor);
  }

  /** Each step with what it still wants, for the list at the side and the review. */
  stepStates() {
    const current = this.step;
    return this.steps.map((step, index) => {
      let problems = [];
      try {
        problems = step.check?.(this) ?? [];
      } catch (err) {
        console.error(`swnr | character builder step "${step.id}" check failed`, err);
      }
      return {
        id: step.id,
        number: index + 1,
        label: game.i18n.localize(step.label),
        icon: step.icon ?? "fa-solid fa-circle",
        current: step.id === current.id,
        problems,
        count: problems.length,
      };
    });
  }

  /**
   * Everything the draft would write, gathered from the steps.
   * @returns {Promise<object>}  See helpers/builder/apply.mjs.
   */
  async buildPlan() {
    const plan = newPlan(this.draft);
    for (const step of this.steps) {await step.apply?.(this, plan);}
    return plan;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /**
   * @override
   * The draft and what its sources offer are read before the first render:
   * which step is shown, and so which template, is settled before the context
   * is prepared (_configureRenderParts).
   */
  async render(...args) {
    this.#ready ??= this.#begin();
    await this.#ready;
    return super.render(...args);
  }

  /** @override */
  async _preFirstRender(context, options) {
    await super._preFirstRender(context, options);
    await foundry.applications.handlebars.loadTemplates(BUILDER_PARTIALS);
  }

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if (parts.step && this.draft) {parts.step = { ...parts.step, template: this.step.template };}
    return parts;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    await this.#resolve();
    const states = this.stepStates();
    const at = states.findIndex((state) => state.current);
    const scores = this.resolved.stats.scores;
    return {
      ...context,
      steps: states,
      step: states[at],
      isFirst: at === 0,
      isLast: at === states.length - 1,
      hasScores: !!scores,
      actorName: this.actor.name,
      gameLabel: game.i18n.localize(this.game.label),
    };
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (partId !== "step") {return context;}
    const step = this.step;
    let data = {};
    try {
      data = (await step.prepare?.(this)) ?? {};
    } catch (err) {
      console.error(`swnr | character builder step "${step.id}" could not be prepared`, err);
      ui.notifications.error(game.i18n.format("swnr.builder.warn.stepFailed", { step: game.i18n.localize(step.label) }));
    }
    return { ...context, ...data, stepId: step.id, problems: context.step?.problems ?? [] };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    // No submitOnChange: every change is taken into the draft here.
    if (!this.element.dataset.builderBound) {
      this.element.dataset.builderBound = "true";
      this.element.addEventListener("change", (event) => this.#onChange(event));
      this.element.addEventListener("submit", (event) => event.preventDefault());
    }
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    CharacterBuilder.#instances.delete(this.actor.uuid);
    if (this.draft && !this.#busy) {this.saveDraft();}
  }

  /* -------------------------------------------- */
  /*  Input                                       */
  /* -------------------------------------------- */

  /** The step's inputs by name, as its `submit` receives them. */
  #formData() {
    return new foundry.applications.ux.FormDataExtended(this.element).object;
  }

  /** Take the step's inputs into the draft. */
  async #capture() {
    if (!this.draft) {return;}
    const step = this.step;
    if (!step?.submit || !this.element?.querySelector(".builder-step")) {return;}
    try {
      await step.submit(this, this.#formData(), this.element);
    } catch (err) {
      console.error(`swnr | character builder step "${step.id}" could not take its inputs`, err);
    }
  }

  async #onChange(event) {
    if (!event.target.closest(".builder-step")) {return;}
    await this.#capture();
    this.#saveSoon();
    await this.render();
  }

  async #goto(id) {
    await this.#capture();
    if (this.steps.some((step) => step.id === id)) {this.#stepId = id;}
    this.#saveSoon();
    await this.render();
    this.element.querySelector(".builder-step")?.scrollTo?.({ top: 0 });
  }

  /** @this {CharacterBuilder} */
  static async #onGotoStep(_event, target) {
    await this.#goto(target.dataset.step);
  }

  /** @this {CharacterBuilder} */
  static async #onNextStep() {
    await this.#capture();
    const steps = this.steps;
    const at = steps.findIndex((step) => step.id === this.step.id);
    await this.#goto(steps[Math.min(at + 1, steps.length - 1)].id);
  }

  /** @this {CharacterBuilder} */
  static async #onPreviousStep() {
    await this.#capture();
    const steps = this.steps;
    const at = steps.findIndex((step) => step.id === this.step.id);
    await this.#goto(steps[Math.max(at - 1, 0)].id);
  }

  /** @this {CharacterBuilder} */
  static async #onToggleOption(_event, target) {
    const uuid = target.closest("[data-uuid]")?.dataset.uuid;
    if (!uuid) {return;}
    await this.#capture();
    if (this.ui.open.has(uuid)) {this.ui.open.delete(uuid);}
    else {this.ui.open.add(uuid);}
    await this.render({ parts: ["step"] });
  }

  /** @this {CharacterBuilder} */
  static async #onToggleGroup(_event, target) {
    const name = target.closest("[data-group]")?.dataset.group;
    if (!name) {return;}
    await this.#capture();
    if (this.ui.groups.has(name)) {this.ui.groups.delete(name);}
    else {this.ui.groups.add(name);}
    await this.render({ parts: ["step"] });
  }

  /**
   * A step's own button: `data-action="step" data-step-action="name"`.
   * @this {CharacterBuilder}
   */
  static async #onStepAction(event, target) {
    const step = this.step;
    const handler = step.actions?.[target.dataset.stepAction];
    if (!handler || this.#busy) {return;}
    this.#busy = true;
    try {
      await this.#capture();
      await handler.call(step, this, event, target);
    } catch (err) {
      console.error(`swnr | character builder action "${target.dataset.stepAction}" failed`, err);
      ui.notifications.error(game.i18n.format("swnr.builder.warn.stepFailed", { step: game.i18n.localize(step.label) }));
    } finally {
      this.#busy = false;
    }
    this.#saveSoon();
    await this.render();
  }

  /** @this {CharacterBuilder} */
  static async #onStartOver() {
    const confirmed = await DialogV2.confirm({
      window: { title: game.i18n.localize("swnr.builder.startOver.title") },
      content: `<p>${game.i18n.localize(game.user.isGM ? "swnr.builder.startOver.bodyGM" : "swnr.builder.startOver.body")}</p>`,
      rejectClose: false,
    });
    if (!confirmed) {return;}
    const fresh = newDraft(this.game);
    // Only the GM's start over takes back what was rolled.
    if (!game.user.isGM) {
      fresh.attributes = this.draft.attributes;
      fresh.background = { ...this.draft.background, picks: [] };
      fresh.equipment.money = this.draft.equipment.money;
    }
    this.draft = fresh;
    this.#stepId = null;
    this.ui.open.clear();
    this.ui.groups.clear();
    await this.reloadContent();
    await this.saveDraft();
    await this.render();
  }

  /**
   * Write the character.
   * @this {CharacterBuilder}
   */
  static async #onFinish() {
    if (this.#busy || !this.draft) {return;}
    await this.#capture();
    await this.#resolve();
    const unfinished = this.stepStates().filter((state) => state.problems.length);
    if (unfinished.length) {
      const list = unfinished.map((state) => `<li><strong>${foundry.utils.escapeHTML(state.label)}:</strong> ${state.problems.map((p) => foundry.utils.escapeHTML(p)).join(" ")}</li>`).join("");
      const confirmed = await DialogV2.confirm({
        window: { title: game.i18n.localize("swnr.builder.finish.unfinishedTitle") },
        content: `<p>${game.i18n.localize("swnr.builder.finish.unfinishedBody")}</p><ul>${list}</ul>`,
        rejectClose: false,
      });
      if (!confirmed) {return;}
    }
    this.#busy = true;
    try {
      const plan = await this.buildPlan();
      const draft = { ...foundry.utils.deepClone(this.draft), gameLabel: game.i18n.localize(this.game.label) };
      const created = await applyPlan(this.actor, plan, draft);
      if (created === null) {return;}
      ui.notifications.info(game.i18n.format("swnr.builder.finish.done", { name: this.actor.name }));
      if (plan.notes.length) {
        await DialogV2.prompt({
          window: { title: game.i18n.format("swnr.builder.finish.notesTitle", { name: this.actor.name }) },
          content: `<p>${game.i18n.localize("swnr.builder.finish.notesBody")}</p><ul>${plan.notes.map((n) => `<li>${foundry.utils.escapeHTML(n)}</li>`).join("")}</ul>`,
          rejectClose: false,
        });
      }
      this.draft = null;
      await this.close();
      this.actor.sheet?.render({ force: true });
    } catch (err) {
      console.error("swnr | character builder could not write the character", err);
      ui.notifications.error(game.i18n.localize("swnr.builder.finish.failed"));
    } finally {
      this.#busy = false;
    }
  }
}
