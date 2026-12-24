/**
 * The Character Builder's own steps. Each is an object given to
 * registry.mjs#registerStep, the same as a module's would be:
 *
 *   prepare(builder)             data for the step's template
 *   submit(builder, data, form)  take the form's inputs into builder.draft
 *   actions                      handlers for the step's buttons
 *   check(builder)               what is still to do, as text for the player
 *   apply(builder, plan)         add to what is written to the character
 *
 * `builder` is the window (apps/character-builder.mjs): `actor`, `draft`,
 * `game` (the game definition), `content` (content.mjs), `resolved`
 * (rules.mjs#resolveDraft) and `ui` (what is folded open).
 *
 * A step never writes to the actor. It changes the draft, and at the end
 * apply.mjs turns the draft into one plan and writes that.
 */
import { registerStep, listGames } from './registry.mjs';
import {
  STAT_KEYS, MAX_SCORE, modifier, chosenClasses, chosenEdges, edgeBudget, focusBudget, draftName,
} from './rules.mjs';
import { pickLevels } from '../advancement.mjs';
import {
  describeSources, enrichDescription, resolveBackground, peekItem, resultText, rollOnTable, OPTION_KINDS,
} from './content.mjs';

const TEMPLATE = (name) => `systems/swnr/templates/apps/character-builder/${name}.hbs`;

/** Templates shared by the steps, loaded as partials before the first render. */
export const BUILDER_PARTIALS = [TEMPLATE("option-list")];

const L = (key, data) => (data
  ? game.i18n.format(`swnr.builder.${key}`, data)
  : game.i18n.localize(`swnr.builder.${key}`));
/** A label that may be a localization key or plain text. */
const label = (text) => (text ? game.i18n.localize(text) : "");
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
const statLabel = (key) => game.i18n.localize(CONFIG.SWN.stats[key]);
const statShort = (key) => game.i18n.localize(CONFIG.SWN.statAbbreviations[key]);
const sameName = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/* -------------------------------------------- */
/*  Shared pieces                               */
/* -------------------------------------------- */

/** Checked values of the inputs with a name, in document order. */
function checkedValues(form, name) {
  return [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((input) => input.value);
}

/** Every value the form offers under a name, checked or not. */
function offeredValues(form, name) {
  return [...form.querySelectorAll(`input[name="${name}"]`)].map((input) => input.value);
}

/** What an option gives a new character, as short lines for its row. */
function gives(option) {
  const lines = [];
  const meta = option.builder ?? {};
  for (const skill of meta.skills ?? []) {lines.push(L("gives.skill", { skill }));}
  for (const kind of meta.foci ?? []) {lines.push(kind ? L("gives.focusKind", { kind }) : L("gives.focus"));}
  for (const text of meta.powers ?? []) {lines.push(label(text));}
  if (meta.note) {lines.push(label(meta.note));}
  return lines;
}

/**
 * Options as the rows of an option list, grouped by where they are filed.
 * @param {object} builder
 * @param {object[]} options
 * @param {object} [config]
 * @param {(option) => boolean} [config.chosen]
 * @param {(row, option) => void|Promise<void>} [config.decorate]  Add to a row.
 * @returns {Promise<Array<{label: string, options: object[]}>>}
 */
async function optionGroups(builder, options, { chosen = () => false, decorate } = {}) {
  const severalSources = new Set(options.map((o) => o.source)).size > 1;
  const groups = [];
  for (const option of options) {
    const heading = severalSources
      ? [option.sourceLabel, option.group].filter(Boolean).join(" · ")
      : option.group;
    let group = groups.find((g) => g.label === heading);
    if (!group) {groups.push(group = { label: heading, options: [] });}
    const open = builder.ui.open.has(option.uuid);
    const row = {
      uuid: option.uuid,
      name: option.name,
      img: option.img,
      chosen: chosen(option),
      open,
      gives: gives(option),
      description: open ? await enrichDescription(builder.content, option) : "",
    };
    await decorate?.(row, option);
    group.options.push(row);
  }
  // One group needs no heading of its own.
  if (groups.length === 1) {groups[0].label = "";}
  return groups;
}

/** The names of everything chosen that an extra may require. */
function chosenNames(builder) {
  return chosenOptions(builder).map((option) => option.name);
}

/** The game's extras that apply to this draft. */
export function activeExtras(builder) {
  const names = chosenNames(builder);
  return (builder.game.extras ?? []).filter((extra) => {
    if (typeof extra.when === "function") {return !!extra.when(builder);}
    if (!extra.requires?.length) {return true;}
    return extra.requires.some((name) => names.some((chosen) => sameName(chosen, name)));
  });
}

/** Every class, Edge and Focus the draft has chosen. */
function chosenOptions(builder) {
  const { draft, content } = builder;
  const chosen = [...chosenClasses(draft, content), ...chosenEdges(draft, content)];
  for (const [uuid, level] of Object.entries(draft.foci ?? {})) {
    if (Number(level) > 0 && content.byUuid.has(uuid)) {chosen.push(content.byUuid.get(uuid));}
  }
  return chosen;
}

/** What the chosen classes, Edges and Foci say to pick on the Powers step. */
function powerHints(builder) {
  const hints = [];
  for (const option of chosenOptions(builder)) {
    for (const text of option.builder?.powers ?? []) {hints.push({ source: option.name, text: label(text) });}
  }
  return hints;
}

/**
 * When more Edges or Focus levels come after creation, from the world's
 * setting, as a line for the step: "Another comes at levels 2, 5, 7 and 10."
 * @param {"edgeLevels"|"focusLevels"} setting
 * @param {string} key  The localization key, taking {levels}.
 * @returns {string}  Blank when the setting lists no levels.
 */
function laterPicks(setting, key) {
  const levels = pickLevels(setting);
  if (!levels.length) {return "";}
  const list = new Intl.ListFormat(game.i18n.lang, { style: "long", type: "conjunction" }).format(levels.map(String));
  return L(levels.length === 1 ? `${key}One` : `${key}Many`, { levels: list });
}

/** A plain chat message for a builder roll that has no table. */
async function postRoll(builder, roll, text) {
  return ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor: builder.actor }),
    flavor: text,
    rolls: [roll],
  });
}

/* -------------------------------------------- */
/*  1. Game                                     */
/* -------------------------------------------- */

const setup = {
  id: "setup",
  order: 100,
  label: "swnr.builder.steps.setup",
  icon: "fa-solid fa-book-open",
  template: TEMPLATE("setup"),

  async prepare(builder) {
    const { draft, actor } = builder;
    const sources = await describeSources({ beyondFree: draft.beyondFree });
    const existing = ["skill", "feature", "power"].map((type) => ({
      type,
      count: actor.items.filter((i) => i.type === type).length,
    })).filter((e) => e.count).map((e) => L(`setup.has.${e.type}`, { count: e.count }));
    // One column per kind of option that any source has.
    const columns = OPTION_KINDS.filter((kind) => sources.some((source) => source.counts[kind]))
      .map((kind) => ({ kind, label: L(`setup.kind.${kind}`) }));
    return {
      games: listGames().map((g) => ({
        id: g.id,
        label: label(g.label),
        reference: label(g.reference),
        selected: g.id === draft.game,
      })),
      paths: ["class", "edge"].map((id) => ({
        id,
        label: L(`setup.path.${id}`),
        hint: L(`setup.path.${id}Hint`),
        checked: draft.path === id,
      })),
      columns,
      sources: sources.map((source) => {
        const used = draft.sources.includes(source.id);
        const only = Array.isArray(draft.kinds[source.id]) ? draft.kinds[source.id] : null;
        return {
          id: source.id,
          label: source.label,
          checked: used,
          cells: columns.map(({ kind, label: kindLabel }) => ({
            kind,
            count: source.counts[kind],
            checked: used && (!only || only.includes(kind)),
            label: L("setup.cellLabel", { kind: kindLabel, source: source.label }),
          })),
        };
      }),
      beyondFree: draft.beyondFree,
      held: builder.content.held,
      showPowers: !!draft.options.showPowers,
      existing,
      hasExisting: existing.length > 0,
      replace: !!draft.options.replace,
    };
  },

  async submit(builder, data, form) {
    const { draft } = builder;
    if (data.game && data.game !== draft.game) {
      await builder.changeGame(data.game);
      return;
    }
    this._takeSources(builder, form);
    draft.beyondFree = !!data.beyondFree;
    draft.options.showPowers = !!data.showPowers;
    draft.options.replace = !!data.replace;
    const path = data.path === "edge" ? "edge" : "class";
    const pathChanged = path !== draft.path;
    draft.path = path;
    await builder.reloadContent();
    // Edges in a class game, or classes in an Edge game: take them, and only
    // them, from the sources the game names for that, if the chosen ones have none.
    if (pathChanged && !builder.content.options[path].length) {
      let added = false;
      for (const id of builder.game.fallbackSources?.[path] ?? []) {
        if (!draft.sources.includes(id)) {
          draft.sources.push(id);
          draft.kinds[id] = [path];
          added = true;
        } else if (Array.isArray(draft.kinds[id]) && !draft.kinds[id].includes(path)) {
          draft.kinds[id].push(path);
          added = true;
        }
      }
      if (added) {await builder.reloadContent();}
    }
  },

  /**
   * The grid of sources: a row's own box takes everything the source has, and
   * a box in the row takes that kind of option from it.
   */
  _takeSources(builder, form) {
    const { draft } = builder;
    const rows = checkedValues(form, "sources");
    const cells = new Map();
    for (const value of checkedValues(form, "kind")) {
      const at = value.lastIndexOf("|");
      const id = value.slice(0, at);
      if (!cells.has(id)) {cells.set(id, []);}
      cells.get(id).push(value.slice(at + 1));
    }
    const offered = new Map();
    for (const input of form.querySelectorAll('input[name="kind"]')) {
      const at = input.value.lastIndexOf("|");
      const id = input.value.slice(0, at);
      if (!offered.has(id)) {offered.set(id, []);}
      offered.get(id).push(input.value.slice(at + 1));
    }
    const next = [];
    const kinds = {};
    for (const id of offered.keys()) {
      const was = draft.sources.includes(id);
      const row = rows.includes(id);
      const ticked = cells.get(id) ?? [];
      if (row !== was) {
        // The row's own box was changed: all of it, or none.
        if (row) {next.push(id);}
        continue;
      }
      if (!ticked.length) {continue;}
      next.push(id);
      if (ticked.length < offered.get(id).length) {kinds[id] = ticked;}
    }
    // Keep the game's own sources first: where two sources share a skill's name
    // the first one's is used.
    const order = [...builder.game.sources, ...draft.sources];
    draft.sources = next.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia < 0 ? order.length : ia) - (ib < 0 ? order.length : ib);
    });
    draft.kinds = kinds;
  },

  check(builder) {
    const { draft, content } = builder;
    const problems = [];
    if (!draft.sources.length) {problems.push(L("warn.noSources"));}
    else {
      if (!content.skills.length) {problems.push(L("warn.noSkills"));}
      if (!content.options[draft.path].length) {problems.push(L(`warn.no${draft.path === "class" ? "Classes" : "Edges"}`));}
    }
    return problems;
  },
};

/* -------------------------------------------- */
/*  2. Attributes                               */
/* -------------------------------------------- */

const attributes = {
  id: "attributes",
  order: 200,
  label: "swnr.builder.steps.attributes",
  icon: "fa-solid fa-dice",
  template: TEMPLATE("attributes"),

  prepare(builder) {
    const { draft, resolved } = builder;
    const rules = builder.game.attributes;
    const attr = draft.attributes;
    const base = resolved.base.scores;
    const final = resolved.stats.scores;
    const array = rules.array ?? [];
    const methods = (rules.methods ?? []).map((id) => ({
      id,
      label: L(`attributes.method.${id}`, { dice: rules.roll, array: array.join(", ") }),
      checked: attr.method === id,
    }));
    const rows = STAT_KEYS.map((key, i) => {
      const score = final?.[key] ?? base?.[key];
      const rolled = Array.isArray(attr.rolled) ? attr.rolled[i] : null;
      return {
        key,
        label: statLabel(key),
        rolled,
        swapped: attr.method === "roll" && attr.swap === key && rules.swap > 0,
        arrayValue: attr.array?.[key] ?? "",
        manualValue: attr.manual?.[key] ?? "",
        base: base?.[key] ?? "",
        gain: base && final ? final[key] - base[key] : 0,
        score: score ?? "",
        mod: score !== undefined ? signed(modifier(score)) : "",
      };
    });
    // Each distinct array value once, with how many of it there are to hand out.
    const arrayOptions = [...new Set(array)].map((value) => ({ value }));
    return {
      methods,
      method: attr.method,
      isRoll: attr.method === "roll",
      isArray: attr.method === "array",
      isManual: attr.method === "manual",
      rolled: Array.isArray(attr.rolled),
      dice: rules.roll,
      swapTo: rules.swap,
      swapOptions: STAT_KEYS.map((key) => ({ key, label: statLabel(key), selected: attr.swap === key })),
      arrayOptions,
      arrayText: array.join(", "),
      rows,
      total: final ? signed(STAT_KEYS.reduce((sum, key) => sum + modifier(final[key]), 0)) : "",
      hasGains: rows.some((row) => row.gain),
    };
  },

  submit(builder, data) {
    const attr = builder.draft.attributes;
    const rules = builder.game.attributes;
    if ((rules.methods ?? []).includes(data.method)) {attr.method = data.method;}
    if ("swap" in data) {attr.swap = STAT_KEYS.includes(data.swap) ? data.swap : "";}
    if (attr.method === "array") {
      // Giving an attribute a score another already holds swaps the two, so
      // the array never has to be emptied to be rearranged.
      const pool = rules.array ?? [];
      const before = { ...attr.array };
      for (const key of STAT_KEYS) {
        const raw = data[`array.${key}`];
        if (raw === undefined) {continue;}
        const value = raw === "" || raw === null ? "" : Number(raw);
        if (value === (before[key] ?? "")) {continue;}
        attr.array[key] = value;
        if (value === "") {continue;}
        const allowed = pool.filter((v) => v === value).length;
        const holders = STAT_KEYS.filter((k) => k !== key && attr.array[k] === value);
        if (holders.length >= allowed) {attr.array[holders[0]] = before[key] ?? "";}
      }
    }
    if (attr.method === "manual") {
      for (const key of STAT_KEYS) {
        const raw = data[`manual.${key}`];
        if (raw === undefined) {continue;}
        const value = Math.floor(Number(raw));
        attr.manual[key] = Number.isFinite(value) && raw !== "" && raw !== null ? Math.clamp(value, 3, MAX_SCORE) : "";
      }
    }
  },

  actions: {
    /** Roll the six attributes in order, where everyone can see. */
    async rollAttributes(builder) {
      const attr = builder.draft.attributes;
      const formula = builder.game.attributes.roll;
      if (Array.isArray(attr.rolled)) {
        const again = await foundry.applications.api.DialogV2.confirm({
          window: { title: L("attributes.rerollTitle") },
          content: `<p>${L("attributes.rerollBody")}</p>`,
          rejectClose: false,
        });
        if (!again) {return;}
      }
      const rolls = [];
      for (let i = 0; i < STAT_KEYS.length; i++) {rolls.push(await new Roll(formula).evaluate());}
      attr.rolled = rolls.map((roll) => roll.total);
      attr.swap = "";
      attr.method = "roll";
      const rows = STAT_KEYS.map((key, i) => `<tr><td>${statLabel(key)}</td><td>${rolls[i].total}</td><td>${signed(modifier(rolls[i].total))}</td></tr>`).join("");
      await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({ actor: builder.actor }),
        flavor: L("attributes.chatFlavor", { formula }),
        content: `<table class="swnr-builder-roll"><tbody>${rows}</tbody></table>`,
        rolls,
      });
      await builder.saveDraft();
    },
  },

  check(builder) {
    const problems = builder.resolved.base.problems.map((key) => L(`warn.${key}`));
    const final = builder.resolved.stats.scores;
    if (final && STAT_KEYS.some((key) => final[key] > MAX_SCORE)) {problems.push(L("warn.statCapped"));}
    return problems;
  },

  apply(builder, plan) {
    const scores = builder.resolved.stats.scores;
    if (!scores) {return;}
    for (const key of STAT_KEYS) {plan.actor[`system.stats.${key}.base`] = scores[key];}
  },
};

/* -------------------------------------------- */
/*  3. Background                               */
/* -------------------------------------------- */

const TABLES = ["growth", "learning"];

const background = {
  id: "background",
  order: 300,
  label: "swnr.builder.steps.background",
  icon: "fa-solid fa-scroll",
  template: TEMPLATE("background"),

  async prepare(builder) {
    const { draft, content, resolved } = builder;
    const rules = builder.game.background;
    const bg = draft.background;
    const groups = await optionGroups(builder, content.options.background, {
      chosen: (option) => option.uuid === bg.uuid,
    });
    const option = content.byUuid.get(bg.uuid);
    const data = option ? await resolveBackground(option) : null;
    const context = {
      groups,
      hasOptions: content.options.background.length > 0,
      canRoll: content.options.background.length > 1,
      selected: null,
    };
    if (!data) {return context;}

    const excluded = (rules.pickExcludes ?? []).map((text) => text.toLowerCase());
    const rollsLeft = Math.max(0, (Number(rules.rolls) || 0) - bg.rolls.length);
    const modes = [];
    if (data.quickSkills.length) {
      modes.push({ id: "quick", label: L("background.mode.quick", { skills: data.quickSkills.join(", ") }) });
    }
    if (rules.picks > 0 && data.learning.length) {
      modes.push({ id: "pick", label: L("background.mode.pick", { count: rules.picks }) });
    }
    if (rules.rolls > 0 && (data.growth.length || data.learning.length)) {
      modes.push({ id: "roll", label: L("background.mode.roll", { count: rules.rolls }) });
    }
    for (const mode of modes) {mode.checked = mode.id === bg.mode;}

    const rolledAt = (table) => bg.rolls.filter((roll) => roll.table === table).map((roll) => roll.index);
    const tables = TABLES.filter((key) => data[key].length).map((key) => ({
      key,
      label: L(`background.${key}`),
      die: `d${data[key].length}`,
      canRoll: bg.mode === "roll" && rollsLeft > 0,
      rows: data[key].map((text, index) => ({
        face: index + 1,
        text,
        hit: bg.mode === "roll" && rolledAt(key).includes(index),
      })),
    }));

    const picks = [];
    if (bg.mode === "pick") {
      for (let i = 0; i < rules.picks; i++) {
        picks.push({
          index: i,
          options: data.learning.map((text, index) => ({
            index,
            text,
            selected: bg.picks[i] === index,
            disabled: excluded.includes(text.toLowerCase()),
          })),
        });
      }
    }

    const statSlots = resolved.stats.slots.map((slot) => ({
      id: slot.id,
      text: slot.entry.text,
      points: slot.points.map((point) => ({
        index: point.index,
        problem: point.problem ? L(`warn.${point.problem}`) : "",
        options: slot.keys.map((key) => ({ key, label: statLabel(key), selected: point.value === key })),
      })),
    }));

    context.selected = {
      name: option.name,
      freeSkill: data.freeSkill,
      quickSkills: data.quickSkills.join(", "),
      modes,
      mode: bg.mode,
      isPick: bg.mode === "pick",
      isRoll: bg.mode === "roll",
      picks,
      tables,
      rolls: bg.rolls.map((roll, i) => ({
        number: i + 1,
        table: L(`background.${roll.table}`),
        face: roll.index + 1,
        text: data[roll.table]?.[roll.index] ?? "",
      })),
      rollsLeft,
      rollsAllowed: rules.rolls,
      statSlots,
      canClearRolls: game.user.isGM && bg.rolls.length > 0,
    };
    return context;
  },

  async submit(builder, data) {
    const { draft, content } = builder;
    const bg = draft.background;
    const rules = builder.game.background;
    if (data.background && data.background !== bg.uuid && content.byUuid.has(data.background)) {
      await this._choose(builder, data.background);
      return;
    }
    if (["quick", "pick", "roll"].includes(data.mode)) {bg.mode = data.mode;}
    for (let i = 0; i < rules.picks; i++) {
      const raw = data[`pick.${i}`];
      if (raw === undefined) {continue;}
      bg.picks[i] = raw === "" || raw === null ? null : Number(raw);
    }
    // Attribute points: one select each, named stat|<slot id>|<point>.
    for (const slot of builder.resolved.stats.slots) {
      const chosen = [];
      let seen = false;
      for (const point of slot.points) {
        const raw = data[`stat|${slot.id}|${point.index}`];
        if (raw !== undefined) {seen = true;}
        chosen[point.index] = STAT_KEYS.includes(raw) ? raw : "";
      }
      if (seen) {draft.choices[slot.id] = chosen;}
    }
  },

  /** Take a background: its tables are read, and the old one's rolls go. */
  async _choose(builder, uuid) {
    const bg = builder.draft.background;
    const option = builder.content.byUuid.get(uuid);
    const data = await resolveBackground(option);
    builder.ui.open.delete(bg.uuid);
    builder.ui.open.add(uuid);
    bg.uuid = uuid;
    bg.picks = [];
    bg.rolls = [];
    bg.mode = data?.quickSkills.length ? "quick" : "pick";
  },

  actions: {
    /**
     * A random background among those on offer. The game's own table is rolled
     * when it lists exactly those; with another game's backgrounds, or several
     * games' at once, each one on offer is as likely as the next.
     */
    async rollBackground(builder) {
      const options = builder.content.options.background;
      if (!options.length) {return;}
      let uuid = null;
      const tableUuid = builder.game.background?.table;
      const table = tableUuid ? await fromUuid(tableUuid).catch(() => null) : null;
      const listed = table ? new Set(table.results.map((r) => r.documentUuid).filter(Boolean)) : new Set();
      const sameSet = listed.size === options.length && options.every((o) => listed.has(o.uuid));
      if (table && sameSet) {
        const { results } = await rollOnTable(table);
        uuid = results.map((r) => r.documentUuid).find((id) => builder.content.byUuid.has(id)) ?? null;
      }
      if (!uuid) {
        const roll = await new Roll(`1d${options.length}`).evaluate();
        const option = options[roll.total - 1];
        await postRoll(builder, roll, L("background.chatRandom", { name: option.name }));
        uuid = option.uuid;
      }
      await background._choose(builder, uuid);
      await builder.saveDraft();
    },

    /** One of the three rolls, on the Growth or the Learning table. */
    async rollTable(builder, _event, target) {
      const key = target.dataset.table;
      const bg = builder.draft.background;
      const option = builder.content.byUuid.get(bg.uuid);
      const data = option ? await resolveBackground(option) : null;
      if (!data || !TABLES.includes(key) || !data[key].length) {return;}
      if (bg.rolls.length >= (Number(builder.game.background.rolls) || 0)) {return;}
      let face;
      const table = data.tables[key];
      if (table) {face = (await rollOnTable(table)).roll.total;}
      else {
        const roll = await new Roll(`1d${data[key].length}`).evaluate();
        face = roll.total;
        await postRoll(builder, roll, L("background.chatRoll", {
          table: L(`background.${key}`), background: option.name, result: data[key][face - 1],
        }));
      }
      const index = Math.clamp(face - 1, 0, data[key].length - 1);
      bg.rolls.push({ table: key, index });
      bg.mode = "roll";
      await builder.saveDraft();
    },

    /** The GM lets the rolls be made again. */
    async clearRolls(builder) {
      if (!game.user.isGM) {return;}
      builder.draft.background.rolls = [];
      await builder.saveDraft();
    },
  },

  check(builder) {
    const { draft, content, resolved } = builder;
    const rules = builder.game.background;
    const bg = draft.background;
    if (!content.options.background.length) {return [];}
    const option = content.byUuid.get(bg.uuid);
    if (!option) {return [L("warn.noBackground")];}
    const problems = [];
    if (bg.mode === "pick") {
      const made = bg.picks.slice(0, rules.picks).filter((index) => Number.isInteger(index)).length;
      if (made < rules.picks) {problems.push(L("warn.picksLeft", { count: rules.picks - made }));}
    }
    if (bg.mode === "roll" && bg.rolls.length < rules.rolls) {
      problems.push(L("warn.rollsLeft", { count: rules.rolls - bg.rolls.length }));
    }
    if (resolved.stats.open) {problems.push(L("warn.statPoints", { count: resolved.stats.open }));}
    return problems;
  },

  apply(builder, plan) {
    const option = builder.content.byUuid.get(builder.draft.background.uuid);
    if (option) {plan.actor["system.background"] = option.name;}
  },
};

/* -------------------------------------------- */
/*  4. Class, or Edges                          */
/* -------------------------------------------- */

const classStep = {
  id: "class",
  order: 400,
  label: "swnr.builder.steps.class",
  icon: "fa-solid fa-shield-halved",
  template: TEMPLATE("class"),
  when: (builder) => builder.draft.path === "class",

  async prepare(builder) {
    const { draft, content } = builder;
    const all = content.options.class;
    const full = all.filter((o) => !o.builder.partial);
    const partial = all.filter((o) => o.builder.partial);
    const mode = draft.classes.mode === "partial" && partial.length ? "partial" : "full";
    const modes = [
      { id: "full", label: L("class.mode.full"), checked: mode === "full" },
      { id: "partial", label: L("class.mode.partial"), checked: mode === "partial" },
    ];
    const taken = draft.classes.partial.filter(Boolean);
    return {
      hasOptions: all.length > 0,
      modes: partial.length && full.length ? modes : [],
      isPartial: mode === "partial",
      groups: mode === "partial"
        ? await optionGroups(builder, partial, { chosen: (o) => taken.includes(o.uuid) })
        : await optionGroups(builder, full, { chosen: (o) => o.uuid === draft.classes.full }),
      partialCount: taken.length,
    };
  },

  submit(builder, data, form) {
    const classes = builder.draft.classes;
    const byUuid = builder.content.byUuid;
    if (["full", "partial"].includes(data.mode) && data.mode !== classes.mode) {
      classes.mode = data.mode;
      return;
    }
    if (classes.mode === "partial") {
      // Two at most: a third takes the place of the one chosen first.
      const checked = checkedValues(form, "classPartial").filter((uuid) => byUuid.has(uuid));
      const kept = classes.partial.filter((uuid) => checked.includes(uuid));
      const added = checked.filter((uuid) => !kept.includes(uuid));
      const next = [...kept, ...added].slice(-2);
      classes.partial = [next[0] ?? "", next[1] ?? ""];
      for (const uuid of added) {builder.ui.open.add(uuid);}
    } else if (data.classFull && byUuid.has(data.classFull) && data.classFull !== classes.full) {
      builder.ui.open.delete(classes.full);
      builder.ui.open.add(data.classFull);
      classes.full = data.classFull;
    }
  },

  check(builder) {
    const { draft, content } = builder;
    if (!content.options.class.length) {return [];}
    const hasPartial = content.options.class.some((o) => o.builder.partial);
    if (draft.classes.mode === "partial" && hasPartial) {
      const taken = draft.classes.partial.filter((uuid) => content.byUuid.has(uuid)).length;
      return taken < 2 ? [L("warn.partialLeft", { count: 2 - taken })] : [];
    }
    return content.byUuid.has(draft.classes.full) ? [] : [L("warn.noClass")];
  },

  apply(builder, plan) {
    const classes = chosenClasses(builder.draft, builder.content);
    if (!classes.length) {return;}
    plan.actor["system.class"] = classes.map((o) => o.name).join(" / ");
    for (const option of classes) {plan.items.push({ uuid: option.uuid });}
  },
};

const edges = {
  id: "edges",
  order: 400,
  label: "swnr.builder.steps.edges",
  icon: "fa-solid fa-bolt",
  template: TEMPLATE("edges"),
  when: (builder) => builder.draft.path === "edge",

  async prepare(builder) {
    const { draft, content, resolved } = builder;
    const full = resolved.edges.taken >= resolved.edges.allowed;
    return {
      hasOptions: content.options.edge.length > 0,
      groups: await optionGroups(builder, content.options.edge, {
        chosen: (o) => draft.edges.includes(o.uuid),
        // With every Edge taken, the rest cannot be ticked until one is given up.
        decorate: (row) => { row.disabled = full && !row.chosen; },
      }),
      taken: resolved.edges.taken,
      allowed: resolved.edges.allowed,
      underdog: resolved.edges.underdog,
      later: laterPicks("edgeLevels", "edges.later"),
    };
  },

  submit(builder, _data, form) {
    const { draft, content } = builder;
    const checked = checkedValues(form, "edges").filter((uuid) => content.byUuid.has(uuid));
    const kept = draft.edges.filter((uuid) => checked.includes(uuid));
    const added = checked.filter((uuid) => !kept.includes(uuid));
    // One at a time, so an Edge that changes the allowance (Forged By Fire)
    // counts before the next is let in.
    draft.edges = kept;
    for (const uuid of added) {
      const { allowed } = edgeBudget({ ...draft, edges: [...draft.edges, uuid] }, builder.game, builder.resolved.stats.scores, content);
      if (draft.edges.length + 1 > allowed) {continue;}
      draft.edges.push(uuid);
      builder.ui.open.add(uuid);
    }
  },

  check(builder) {
    const { taken, allowed } = builder.resolved.edges;
    if (!builder.content.options.edge.length) {return [];}
    if (taken < allowed) {return [L("warn.edgesLeft", { count: allowed - taken })];}
    if (taken > allowed) {return [L("warn.edgesOver", { count: taken - allowed, allowed })];}
    return [];
  },

  apply(builder, plan) {
    for (const option of chosenEdges(builder.draft, builder.content)) {plan.items.push({ uuid: option.uuid });}
  },
};

/* -------------------------------------------- */
/*  5. Foci                                     */
/* -------------------------------------------- */

const foci = {
  id: "foci",
  order: 500,
  label: "swnr.builder.steps.foci",
  icon: "fa-solid fa-crosshairs",
  template: TEMPLATE("foci"),

  async prepare(builder) {
    const { draft, content, resolved } = builder;
    const budget = resolved.foci;
    const left = Math.max(0, budget.allowed - budget.taken);
    return {
      hasOptions: content.options.focus.length > 0,
      taken: budget.taken,
      allowed: budget.allowed,
      later: laterPicks("focusLevels", "foci.later"),
      hints: budget.hints.map((hint) => (hint.source
        ? L(hint.label ? "foci.hintKind" : "foci.hintFrom", { source: hint.source, kind: hint.label })
        : L("foci.hintAny"))),
      groups: await optionGroups(builder, content.options.focus, {
        chosen: (o) => Number(draft.foci[o.uuid]) > 0,
        decorate: (row, option) => {
          const level = Number(draft.foci[option.uuid]) || 0;
          row.levels = [0, 1, 2].map((value) => ({
            value,
            label: value ? L("foci.level", { level: value }) : "—",
            selected: value === level,
            // A level the remaining picks do not reach cannot be chosen.
            disabled: value > level + left,
          }));
        },
      }),
    };
  },

  submit(builder, data) {
    const { draft, content } = builder;
    for (const [name, raw] of Object.entries(data)) {
      if (!name.startsWith("focus|")) {continue;}
      const uuid = name.slice("focus|".length);
      if (!content.byUuid.has(uuid)) {continue;}
      let level = Math.clamp(Math.floor(Number(raw) || 0), 0, 2);
      // Never past the Focus levels this character gets: a level asked for
      // beyond them is cut back to what is left.
      const before = Number(draft.foci[uuid]) || 0;
      if (level > before) {
        const others = focusBudget({ ...draft, foci: { ...draft.foci, [uuid]: 0 } }, builder.game, content);
        level = Math.max(before, Math.min(level, others.allowed - others.taken));
      }
      if (level > 0) {
        if (!draft.foci[uuid]) {builder.ui.open.add(uuid);}
        draft.foci[uuid] = level;
      } else {delete draft.foci[uuid];}
    }
  },

  check(builder) {
    const { taken, allowed } = builder.resolved.foci;
    if (!builder.content.options.focus.length) {return [];}
    if (taken < allowed) {return [L("warn.fociLeft", { count: allowed - taken })];}
    if (taken > allowed) {return [L("warn.fociOver", { count: taken - allowed, allowed })];}
    return [];
  },

  apply(builder, plan) {
    for (const [uuid, level] of Object.entries(builder.draft.foci)) {
      if (!builder.content.byUuid.has(uuid) || !(Number(level) > 0)) {continue;}
      plan.items.push({ uuid, changes: { "system.level": Number(level) } });
    }
  },
};

/* -------------------------------------------- */
/*  6. Skills                                   */
/* -------------------------------------------- */

const skills = {
  id: "skills",
  order: 600,
  label: "swnr.builder.steps.skills",
  icon: "fa-solid fa-book",
  template: TEMPLATE("skills"),

  prepare(builder) {
    const { resolved, content } = builder;
    const groupLabel = { background: "steps.background", class: "steps.class", edge: "steps.edges", focus: "steps.foci" };
    const rows = resolved.skills.slots.map((slot) => ({
      id: slot.id,
      source: slot.group === "free"
        ? L("skills.freePick")
        : `${L(groupLabel[slot.group] ?? "steps.skills")}: ${slot.source}`,
      text: slot.group === "free" ? "" : slot.entry.text,
      fixed: slot.fixed,
      value: slot.value,
      overflow: slot.overflow,
      problem: slot.problem ? L(`warn.${slot.problem}`) : "",
      open: !slot.fixed && (!slot.value || !!slot.problem),
      options: slot.options.map((option) => ({
        name: option.name,
        selected: option.name === slot.value,
        // A skill already at level-1 cannot be taken again; it stays listed so
        // the player sees why it is not on offer.
        disabled: option.full && option.name !== slot.value,
      })),
    }));
    const ranks = resolved.skills.ranks;
    const known = new Set(content.skills.map((s) => s.name));
    const list = [
      ...content.skills.filter((s) => !s.psychic || s.name in ranks),
      ...Object.keys(ranks).filter((name) => !known.has(name)).map((name) => ({ name })),
    ].map((skill) => ({
      name: skill.name,
      trained: skill.name in ranks,
      rank: skill.name in ranks ? L("skills.level", { level: ranks[skill.name] }) : "—",
    }));
    return { rows, list, hasSkills: content.skills.length > 0, open: resolved.skills.open };
  },

  submit(builder, data) {
    for (const slot of builder.resolved.skills.slots) {
      const raw = data[`skill|${slot.id}`];
      if (raw === undefined) {continue;}
      if (raw) {builder.draft.choices[slot.id] = String(raw);}
      else {delete builder.draft.choices[slot.id];}
    }
  },

  check(builder) {
    const open = builder.resolved.skills.open;
    return open ? [L("warn.skillsLeft", { count: open })] : [];
  },

  apply(builder, plan) {
    const { content, resolved, actor } = builder;
    const ranks = resolved.skills.ranks;
    const known = new Set(content.skills.map((s) => s.name));
    const wanted = [
      // Every skill of the game's list, trained or not; psychic ones only if trained.
      ...content.skills.filter((s) => !s.psychic || s.name in ranks),
      ...Object.keys(ranks).filter((name) => !known.has(name)).map((name) => ({ name, uuid: null })),
    ];
    for (const skill of wanted) {
      const rank = skill.name in ranks ? ranks[skill.name] : -1;
      const owned = plan.replace ? null : actor.items.find((i) => i.type === "skill" && sameName(i.name, skill.name));
      if (owned) {
        if (rank > owned.system.rank) {plan.updates.push({ _id: owned.id, "system.rank": rank });}
        continue;
      }
      if (skill.uuid) {plan.items.push({ uuid: skill.uuid, changes: { "system.rank": rank } });}
      else {
        const root = skill.list ? `swnr.skills.${skill.list}.${skill.key}.` : null;
        plan.items.push({
          data: {
            type: "skill",
            name: skill.name,
            system: {
              rank,
              pool: "ask",
              description: root ? game.i18n.localize(`${root}text`) : "",
              source: skill.list ? game.i18n.localize(`swnr.skills.labels.${skill.list}`) : "",
            },
          },
        });
      }
    }
  },
};

/* -------------------------------------------- */
/*  7. Powers                                   */
/* -------------------------------------------- */

const powers = {
  id: "powers",
  order: 700,
  label: "swnr.builder.steps.powers",
  icon: "fa-solid fa-wand-sparkles",
  template: TEMPLATE("powers"),
  when: (builder) => builder.content.options.power.length > 0
    && (powerHints(builder).length > 0 || !!builder.draft.options.showPowers || builder.draft.powers.length > 0),

  async prepare(builder) {
    const { draft, content } = builder;
    const all = content.options.power;
    const severalSources = new Set(all.map((o) => o.source)).size > 1;
    // By folder, and within it by the tradition or discipline the power names.
    const key = (o) => {
      const parts = [severalSources ? o.sourceLabel : "", o.group];
      if (o.skillSource && !sameName(o.skillSource, o.group) && !o.group.toLowerCase().includes(o.skillSource.toLowerCase())) {
        parts.push(o.skillSource.replace(/^./, (c) => c.toUpperCase()));
      }
      return parts.filter(Boolean).join(" · ") || L("powers.ungrouped");
    };
    // A long list (WWN has several hundred): only the groups folded open are
    // drawn, and one with a power chosen in it starts open.
    const names = [...new Set(all.map(key))].sort((a, b) => a.localeCompare(b));
    const groups = [];
    for (const name of names) {
      const members = all.filter((o) => key(o) === name);
      const chosen = members.filter((o) => draft.powers.includes(o.uuid)).length;
      const open = builder.ui.groups.has(name);
      const rows = open
        ? (await optionGroups(builder, members, { chosen: (o) => draft.powers.includes(o.uuid) }))
          .flatMap((g) => g.options)
        : [];
      for (const row of rows) {
        const option = content.byUuid.get(row.uuid);
        row.tag = option.level ? L("powers.level", { level: option.level }) : "";
      }
      groups.push({ name, open, count: members.length, chosen, options: rows });
    }
    return {
      hints: powerHints(builder),
      groups,
      chosen: draft.powers.map((uuid) => content.byUuid.get(uuid)).filter(Boolean).map((o) => ({ uuid: o.uuid, name: o.name })),
    };
  },

  submit(builder, _data, form) {
    const { draft, content } = builder;
    // Only the powers on screen can have changed; the rest keep their state.
    const offered = offeredValues(form, "powers");
    const checked = checkedValues(form, "powers");
    const kept = draft.powers.filter((uuid) => !offered.includes(uuid) || checked.includes(uuid));
    const added = checked.filter((uuid) => !kept.includes(uuid) && content.byUuid.has(uuid));
    draft.powers = [...kept, ...added];
  },

  actions: {
    removePower(builder, _event, target) {
      builder.draft.powers = builder.draft.powers.filter((uuid) => uuid !== target.dataset.uuid);
    },
  },

  apply(builder, plan) {
    for (const uuid of builder.draft.powers) {
      if (builder.content.byUuid.has(uuid)) {plan.items.push({ uuid });}
    }
  },
};

/* -------------------------------------------- */
/*  8. Extras: things to roll for               */
/* -------------------------------------------- */

const extras = {
  id: "extras",
  order: 800,
  label: "swnr.builder.steps.extras",
  icon: "fa-solid fa-dice-d20",
  template: TEMPLATE("extras"),
  when: (builder) => activeExtras(builder).length > 0,

  prepare(builder) {
    return {
      extras: activeExtras(builder).map((extra) => ({
        id: extra.id,
        label: label(extra.label),
        hint: label(extra.hint),
        tables: (extra.tables ?? []).map((uuid) => ({ uuid, name: peekItem(uuid)?.name })).filter((t) => t.name),
        results: (builder.draft.extras[extra.id] ?? []).map((result, index) => ({ ...result, index })),
      })),
    };
  },

  actions: {
    /** Roll on one of an extra's tables and keep what comes up. */
    async rollExtra(builder, _event, target) {
      const extra = activeExtras(builder).find((e) => e.id === target.dataset.extra);
      const uuid = target.dataset.table;
      if (!extra || !(extra.tables ?? []).includes(uuid)) {return;}
      const table = await fromUuid(uuid);
      if (!table) {return;}
      const { results } = await rollOnTable(table);
      const list = builder.draft.extras[extra.id] ??= [];
      for (const result of results) {
        const linked = result.documentUuid ? peekItem(result.documentUuid) : null;
        list.push({
          table: result.parent?.name ?? table.name,
          text: resultText(result) || linked?.name || "",
          // A result that is an item is added to the character.
          uuid: linked && result.documentUuid.includes(".Item.") ? result.documentUuid : "",
        });
      }
      await builder.saveDraft();
    },

    removeExtra(builder, _event, target) {
      const list = builder.draft.extras[target.dataset.extra];
      if (!list) {return;}
      list.splice(Number(target.dataset.index), 1);
    },
  },

  apply(builder, plan) {
    for (const extra of activeExtras(builder)) {
      const results = builder.draft.extras[extra.id] ?? [];
      if (!results.length) {continue;}
      const lines = [];
      for (const result of results) {
        if (result.uuid) {plan.items.push({ uuid: result.uuid });}
        lines.push(`<li><strong>${foundry.utils.escapeHTML(result.table)}:</strong> ${foundry.utils.escapeHTML(result.text)}</li>`);
      }
      plan.biography.push(`<h3>${foundry.utils.escapeHTML(label(extra.label))}</h3><ul>${lines.join("")}</ul>`);
    }
  },
};

/* -------------------------------------------- */
/*  9. Equipment                                */
/* -------------------------------------------- */

/** One package entry as a line: "2 × Power cell, type A". */
function entryLine(entry) {
  const name = entry.name || (entry.uuid ? peekItem(entry.uuid)?.name : null)
    || (entry.table ? L("equipment.rollOn", { table: peekItem(entry.table)?.name ?? "?" }) : "?");
  return entry.quantity === 1 ? name : `${entry.quantity} × ${name}`;
}

const currencyName = () => game.settings.get("swnr", "baseCurrencyName");

const equipment = {
  id: "equipment",
  order: 900,
  label: "swnr.builder.steps.equipment",
  icon: "fa-solid fa-suitcase",
  template: TEMPLATE("equipment"),

  async prepare(builder) {
    const { draft, content } = builder;
    const eq = draft.equipment;
    const money = builder.game.money ?? {};
    const packages = content.options.package;
    const hasDice = /d\d/i.test(money.formula ?? "");
    const modes = [];
    if (packages.length) {modes.push({ id: "package", label: L("equipment.mode.package") });}
    if (money.formula) {
      modes.push({
        id: "money",
        label: L(hasDice ? "equipment.mode.moneyRoll" : "equipment.mode.moneyFixed", { formula: money.formula, currency: currencyName() }),
      });
    }
    modes.push({ id: "none", label: L("equipment.mode.none") });
    const mode = modes.some((m) => m.id === eq.mode) ? eq.mode : modes[0].id;
    for (const m of modes) {m.checked = m.id === mode;}

    const groups = mode === "package" ? await optionGroups(builder, packages, {
      chosen: (o) => o.uuid === eq.package,
      decorate: (row, option) => {
        row.contents = option.package.items.map(entryLine);
        row.credits = option.package.credits ? `${option.package.credits} ${currencyName()}` : "";
      },
    }) : [];

    const option = mode === "package" ? content.byUuid.get(eq.package) : null;
    const choose = option?.package.choose ?? null;
    let choice = null;
    if (choose) {
      const canPick = choose.pick > 0;
      const canRoll = choose.roll > 0;
      const chooseMode = eq.chooseMode === "roll" && canRoll ? "roll" : (canPick ? "pick" : "roll");
      choice = {
        modes: canPick && canRoll ? [
          { id: "pick", label: L("equipment.choose.pick", { count: choose.pick }), checked: chooseMode === "pick" },
          { id: "roll", label: L("equipment.choose.roll", { count: choose.roll }), checked: chooseMode === "roll" },
        ] : [],
        heading: canPick && !canRoll ? L("equipment.choose.pick", { count: choose.pick }) : "",
        isPick: chooseMode === "pick",
        isRoll: chooseMode === "roll",
        picked: eq.picks.length,
        pick: choose.pick,
        options: choose.options.map((o, index) => ({
          index,
          label: o.label || o.items.map(entryLine).join(", "),
          checked: eq.picks.includes(index),
        })),
        rolls: eq.rolls.map((index, i) => ({ number: i + 1, face: index + 1, label: choose.options[index]?.label ?? "" })),
        rollsLeft: Math.max(0, choose.roll - eq.rolls.length),
        die: `d${choose.options.length}`,
        canClear: game.user.isGM && eq.rolls.length > 0,
      };
    }
    return {
      modes,
      isPackage: mode === "package",
      isMoney: mode === "money",
      groups,
      choice,
      money: {
        formula: money.formula,
        hasDice,
        rolled: eq.money,
        currency: currencyName(),
        note: label(money.note),
      },
    };
  },

  submit(builder, data, form) {
    const eq = builder.draft.equipment;
    const { content } = builder;
    if (["package", "money", "none"].includes(data.mode)) {eq.mode = data.mode;}
    if (data.package && data.package !== eq.package && content.byUuid.has(data.package)) {
      builder.ui.open.delete(eq.package);
      builder.ui.open.add(data.package);
      eq.package = data.package;
      eq.picks = [];
      eq.rolls = [];
      eq.chooseMode = "pick";
      return;
    }
    if (["pick", "roll"].includes(data.chooseMode)) {eq.chooseMode = data.chooseMode;}
    const choose = content.byUuid.get(eq.package)?.package.choose;
    if (choose && form.querySelector('input[name="packagePick"]')) {
      const checked = checkedValues(form, "packagePick").map(Number).filter((i) => i >= 0 && i < choose.options.length);
      const kept = eq.picks.filter((i) => checked.includes(i));
      const added = checked.filter((i) => !kept.includes(i));
      // Past the number allowed, a new pick takes the place of the oldest.
      eq.picks = [...kept, ...added].slice(-Math.max(1, choose.pick));
    }
  },

  actions: {
    async rollMoney(builder) {
      const money = builder.game.money ?? {};
      if (!money.formula) {return;}
      const eq = builder.draft.equipment;
      if (eq.money !== null && !game.user.isGM) {return;}
      const roll = await new Roll(money.formula).evaluate();
      eq.money = roll.total;
      eq.mode = "money";
      await postRoll(builder, roll, L("equipment.chatMoney", { currency: currencyName() }));
      await builder.saveDraft();
    },

    /** One of a package's rolls among its options. */
    async rollPackage(builder) {
      const eq = builder.draft.equipment;
      const option = builder.content.byUuid.get(eq.package);
      const choose = option?.package.choose;
      if (!choose?.roll || eq.rolls.length >= choose.roll) {return;}
      let face;
      const table = choose.table ? await fromUuid(choose.table).catch(() => null) : null;
      if (table) {face = (await rollOnTable(table)).roll.total;}
      else {
        const roll = await new Roll(`1d${choose.options.length}`).evaluate();
        face = roll.total;
        await postRoll(builder, roll, L("equipment.chatRoll", {
          package: option.name, result: choose.options[face - 1]?.label ?? "",
        }));
      }
      eq.rolls.push(Math.clamp(face - 1, 0, choose.options.length - 1));
      eq.chooseMode = "roll";
      await builder.saveDraft();
    },

    async clearPackageRolls(builder) {
      if (!game.user.isGM) {return;}
      builder.draft.equipment.rolls = [];
      await builder.saveDraft();
    },
  },

  check(builder) {
    const eq = builder.draft.equipment;
    const { content } = builder;
    const money = builder.game.money ?? {};
    const packages = content.options.package;
    if (eq.mode === "none") {return [];}
    if (eq.mode === "money" && money.formula) {
      return /d\d/i.test(money.formula) && eq.money === null ? [L("warn.moneyNotRolled")] : [];
    }
    if (!packages.length) {return [];}
    const option = content.byUuid.get(eq.package);
    if (!option) {return [L("warn.noPackage")];}
    const choose = option.package.choose;
    if (!choose) {return [];}
    const rolling = eq.chooseMode === "roll" && choose.roll > 0 || !choose.pick;
    if (rolling) {
      return eq.rolls.length < choose.roll ? [L("warn.rollsLeft", { count: choose.roll - eq.rolls.length })] : [];
    }
    return eq.picks.length < choose.pick ? [L("warn.picksLeft", { count: choose.pick - eq.picks.length })] : [];
  },

  apply(builder, plan) {
    const eq = builder.draft.equipment;
    const { content } = builder;
    const money = builder.game.money ?? {};
    const packages = content.options.package;
    const mode = eq.mode === "package" && !packages.length ? "none" : eq.mode;
    if (mode === "money" && money.formula) {
      const amount = /d\d/i.test(money.formula) ? eq.money : Number(money.formula);
      if (Number(amount) > 0) {plan.credits += Number(amount);}
      return;
    }
    if (mode !== "package") {return;}
    const option = content.byUuid.get(eq.package);
    if (!option) {return;}
    plan.credits += option.package.credits;
    plan.gear.push(...option.package.items);
    const choose = option.package.choose;
    if (!choose) {return;}
    const rolling = eq.chooseMode === "roll" && choose.roll > 0 || !choose.pick;
    for (const index of rolling ? eq.rolls : eq.picks) {plan.gear.push(...(choose.options[index]?.items ?? []));}
  },
};

/* -------------------------------------------- */
/*  10. Name                                    */
/* -------------------------------------------- */

const NAME_PARTS = ["first", "last"];

const nameStep = {
  id: "name",
  order: 950,
  label: "swnr.builder.steps.name",
  icon: "fa-solid fa-signature",
  template: TEMPLATE("name"),

  prepare(builder) {
    const { draft, content, actor } = builder;
    const details = draft.details;
    const parts = NAME_PARTS.map((key) => {
      const tables = content.names?.[key] ?? [];
      const value = key === "first" ? (details.first ?? details.name ?? "") : (details.last ?? "");
      return {
        key,
        label: L(`name.${key}`),
        value,
        hasTables: tables.length > 0,
        tables: tables.map((t) => ({ uuid: t.uuid, name: t.name, selected: details[`${key}Table`] === t.uuid })),
        from: details[`${key}From`] ? L("name.from", { table: details[`${key}From`] }) : "",
      };
    });
    return { parts, full: draftName(draft), current: actor.name };
  },

  submit(builder, data) {
    const details = builder.draft.details;
    for (const key of NAME_PARTS) {
      if (key in data) {
        const value = String(data[key] ?? "").trim();
        // Typed over: it is no longer what the table gave.
        if (value !== (details[key] ?? "")) {delete details[`${key}From`];}
        details[key] = value;
      }
      if (`${key}Table` in data) {details[`${key}Table`] = String(data[`${key}Table`] ?? "");}
    }
    delete details.name;
  },

  actions: {
    /**
     * Roll one half of the name, on the table chosen for it or on any of them.
     * Not shown in chat: a name is the player's to reroll as often as they like.
     */
    async rollName(builder, _event, target) {
      const key = target.dataset.part === "last" ? "last" : "first";
      const details = builder.draft.details;
      const tables = builder.content.names?.[key] ?? [];
      if (!tables.length) {return;}
      const entry = tables.find((t) => t.uuid === details[`${key}Table`])
        ?? tables[Math.floor(Math.random() * tables.length)];
      const table = await fromUuid(entry.uuid);
      if (!table) {return;}
      const { results } = await table.roll();
      const text = results.map(resultText).filter(Boolean).join(" ");
      if (!text) {return;}
      details[key] = text;
      details[`${key}From`] = entry.name;
      delete details.name;
    },
  },

  apply(builder, plan) {
    const name = draftName(builder.draft);
    if (name && name !== builder.actor.name) {plan.actor.name = name;}
  },
};

/* -------------------------------------------- */
/*  11. Review                                  */
/* -------------------------------------------- */

const review = {
  id: "review",
  order: 1000,
  label: "swnr.builder.steps.review",
  icon: "fa-solid fa-clipboard-check",
  template: TEMPLATE("review"),

  async prepare(builder) {
    const { draft, content, resolved, actor } = builder;
    const scores = resolved.stats.scores;
    const classes = chosenClasses(draft, content);
    const edgeOptions = chosenEdges(draft, content);
    const focusRows = Object.entries(draft.foci)
      .filter(([uuid, level]) => content.byUuid.has(uuid) && Number(level) > 0)
      .map(([uuid, level]) => `${content.byUuid.get(uuid).name} ${level}`);
    const ranks = resolved.skills.ranks;
    const plan = await builder.buildPlan();
    const gear = plan.gear.map(entryLine);
    const unfinished = builder.stepStates().filter((state) => state.id !== "review" && state.problems.length);
    return {
      name: draftName(draft) || actor.name,
      game: label(builder.game.label),
      stats: STAT_KEYS.map((key) => ({
        label: statShort(key),
        score: scores?.[key] ?? "—",
        mod: scores ? signed(modifier(scores[key])) : "",
      })),
      background: content.byUuid.get(draft.background.uuid)?.name ?? "",
      classes: classes.map((o) => o.name).join(", "),
      edges: edgeOptions.map((o) => o.name).join(", "),
      foci: focusRows.join(", "),
      skills: Object.keys(ranks).sort().map((name) => `${name}-${ranks[name]}`).join(", "),
      powers: draft.powers.map((uuid) => content.byUuid.get(uuid)?.name).filter(Boolean).join(", "),
      gear: gear.join(", "),
      credits: plan.credits ? `${plan.credits} ${currencyName()}` : "",
      notes: plan.notes,
      unfinished,
      hasUnfinished: unfinished.length > 0,
      rollHp: draft.options.rollHp !== false,
      replace: !!draft.options.replace,
      hasExisting: actor.items.some((i) => ["skill", "feature", "power"].includes(i.type)),
    };
  },

  submit(builder, data) {
    const { draft } = builder;
    draft.options.rollHp = !!data.rollHp;
    if ("replace" in data || builder.actor.items.some((i) => ["skill", "feature", "power"].includes(i.type))) {
      draft.options.replace = !!data.replace;
    }
  },

  apply(builder, plan) {
    // What a chosen option leaves for the player to settle on the sheet.
    const chosen = chosenOptions(builder);
    for (const option of chosen) {
      if (option.builder.note) {plan.notes.push(`${option.name}: ${label(option.builder.note)}`);}
    }
  },
};

export function registerBuiltInSteps() {
  for (const step of [setup, attributes, background, classStep, edges, foci, skills, powers, extras, equipment, nameStep, review]) {
    registerStep(step);
  }
}
