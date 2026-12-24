const { api, sheets } = foundry.applications;
import { ContainerHelper } from '../helpers/container-helper.mjs';
import { getChatMessageMode } from '../helpers/utils.mjs';
import { applyHealthDropToActor, applyTraumaDamage, isAttackDamageMessage } from '../helpers/chat.mjs';
import { applyResultToActor } from '../helpers/apply-result.mjs';
import { unpackPackage } from '../helpers/builder/apply.mjs';

/**
 * How a stored or effective value reads in the "with active effects" tooltip.
 * @param {*} value
 * @returns {string|number}
 */
function _storedValueLabel(value) {
  if (typeof value === "boolean") return game.i18n.localize(value ? "Yes" : "No");
  return value ?? 0;
}

/**
 * Extend the basic ActorSheet with some very simple modifications
 * @extends {ActorSheetV2}
 */
export class SWNBaseSheet extends api.HandlebarsApplicationMixin(
  sheets.ActorSheetV2
) {
  #dragDrop;

  constructor(options = {}) {
    super(options);
    this.#dragDrop = this._createDragDropHandlers();
  }

  /* -------------------------------------------- */

  /**
   * Actions performed after any render of the Application.
   * Post-render steps are not awaited by the render process.
   * @param {ApplicationRenderContext} context      Prepared context data
   * @param {RenderOptions} options                 Provided render options
   * @protected
   * @override
   */
  _onRender(context, options) {
    this.#dragDrop.forEach((d) => d.bind(this.element));
    this._disableOverrides();
    this._showStoredValues();
  }

  /**
   * Fields whose input holds the *stored* value while an active effect (or, for
   * max hit points, a bonus) changes the effective one. The input stays
   * editable and the effective value is shown beside it (_showStoredValues). Every other field an
   * effect touches is disabled and kept out of submits, because its input shows
   * the effective value and saving that would bake the effect into the base.
   * @type {string[]}
   */
  static STORED_VALUE_FIELDS = [
    ...["str", "dex", "con", "int", "wis", "cha"].map((stat) => `system.stats.${stat}.boost`),
    "system.baseAc",
    "system.meleeAc",
    "system.traumaTarget",
    "system.traumaDieMod",
    "system.speed",
    "system.systemStrain.permanent",
    "system.initiative.mod",
    "system.tweak.modifiers.physicalSave",
    "system.tweak.modifiers.evasionSave",
    "system.tweak.modifiers.mentalSave",
    "system.tweak.modifiers.luckSave",
    "system.tweak.modifiers.readied",
    "system.tweak.modifiers.stowed",
    "system.skillPointsPerLevel",
    "system.psySkillPointsPerLevel",
    "system.bonus.ac",
    "system.bonus.hit.melee",
    "system.bonus.hit.ranged",
    "system.bonus.damage.melee",
    "system.bonus.damage.ranged",
    "system.bonus.shock",
    "system.bonus.shockImmune",
    "system.bonus.shockNegateFirst",
    "system.bonus.shockAsAc10",
    "system.bonus.hp",
    "system.bonus.hpPerLevel",
    "system.health.max",
  ];

  /**
   * Put the stored value in each STORED_VALUE_FIELDS input whose effective
   * value differs from it, and show the effective value beside it: the input is
   * split into "base → modified", the base editable and the modified read-only.
   * @private
   */
  _showStoredValues() {
    if (!this.element) return;
    const source = this.actor._source;
    for (const name of this.constructor.STORED_VALUE_FIELDS) {
      const stored = foundry.utils.getProperty(source, name);
      const effective = foundry.utils.getProperty(this.actor, name);
      if (stored === undefined || effective === undefined) continue;
      if ((stored ?? "") === (effective ?? "")) continue;
      const tooltip = game.i18n.format("swnr.effects.effectiveValue", {
        value: _storedValueLabel(effective),
        base: _storedValueLabel(stored),
      });
      for (const input of this.element.querySelectorAll(`[name="${name}"]`)) {
        if (input.type === "checkbox") input.checked = stored === true;
        else input.value = stored ?? "";
        input.classList.add("effect-modified");
        input.dataset.tooltip = game.i18n.localize("swnr.effects.storedValue");
        // A part left as it was by a partial render keeps its split: refresh it.
        let split = input.parentElement?.classList.contains("effect-split") ? input.parentElement : null;
        if (!split) {
          split = document.createElement("span");
          split.classList.add("effect-split");
          input.replaceWith(split);
          split.append(input);
          const arrow = document.createElement("i");
          arrow.classList.add("fas", "fa-arrow-right", "effect-arrow");
          arrow.inert = true;
          const total = document.createElement("span");
          total.classList.add("effect-total");
          split.append(arrow, total);
        }
        const total = split.querySelector(".effect-total");
        total.textContent = _storedValueLabel(effective);
        total.dataset.tooltip = tooltip;
      }
    }
  }

  /**
   * Handle dropping of an item reference or item data onto an Actor Sheet
   * @param {DragEvent} event            The concluding DragEvent which contains drop data
   * @param {object} data                The data transfer extracted from the event
   * @returns {Promise<Item[]|boolean>}  The created or updated Item instances, or false if the drop was not permitted.
   * @protected
   */
  async _onDropItem(event, data) {
    if (!this.actor.isOwner) return false;
    const item = await Item.implementation.fromDropData(data);

    // Handle item sorting within the same Actor
    if (this.actor.uuid === item.parent?.uuid)
      return this._onSortItem(event, item);

    // An equipment package (flags.swnr.package) unpacks into what it holds.
    if (this.actor.type === "character" && item.flags?.swnr?.package) {
      return unpackPackage(this.actor, item);
    }

    // Handle powers added to NPC 
    if (this.actor.type === "npc" && item.type === "power" && item.system.consumptions.length > 0) {
      for (const consumption of item.system.consumptions) {
        if (consumption.type == "poolResource") {
          this.actor.system.findOrCreatePool(consumption.resourceName, consumption.subResource);
        }
      }
    }
    // Toggle show power type on features tab
    if (this.actor.type === "character" && (item.type === "power" || item.type === "cyberware")) {
      const mapping = {
        "psychic": "showPsychic",
        "art": "showArts",
        "adept": "showAdept",
        "spell": "showSpells",
        "mutation": "showMutation",
        "cyberware": "showCyberware"
      }
      let propertyToUpdate = null;
      if (mapping[item.system.subType]) {
        propertyToUpdate = mapping[item.system.subType];
      } else if (item.type === "cyberware") {
        propertyToUpdate = mapping[item.type];
      }
      if (propertyToUpdate) {
        await this.actor.update({
          "system": {
            "tweak": {
              [propertyToUpdate]: true
            }
          }
        });
      }
    }

    // Create the owned item
    return this._onDropItemCreate(item, event);
  }

  /**
   * Handle dropping of a Folder on an Actor Sheet.
   * The core sheet currently supports dropping a Folder of Items to create all items as owned items.
   * @param {DragEvent} event     The concluding DragEvent which contains drop data
   * @param {object} data         The data transfer extracted from the event
   * @returns {Promise<Item[]>}
   * @protected
   */
  async _onDropFolder(event, data) {
    if (!this.actor.isOwner) return [];
    const folder = await Folder.implementation.fromDropData(data);
    if (folder.type !== 'Item') return [];
    const droppedItemData = await Promise.all(
      folder.contents.map(async (item) => {
        if (!(document instanceof Item)) item = await fromUuid(item.uuid);
        return item;
      })
    );
    return this._onDropItemCreate(droppedItemData, event);
  }

  /**
   * Handle the final creation of dropped Item data on the Actor.
   * This method is factored out to allow downstream classes the opportunity to override item creation behavior.
   * @param {object[]|object} itemData      The item data requested for creation
   * @param {DragEvent} event               The concluding DragEvent which provided the drop data
   * @returns {Promise<Item[]>}
   * @private
   */
  async _onDropItemCreate(itemData, event) {
    itemData = itemData instanceof Array ? itemData : [itemData];
    if (this.actor.type === "character") {
      itemData = itemData.map((item) => SWNBaseSheet.#asNewCharacterGear(item));
    }
    return this.actor.createEmbeddedDocuments('Item', itemData);
  }

  /** Item types that carry a Readied/Stowed location (SWNBaseGearItem). */
  static #GEAR_TYPES = ["item", "weapon", "armor"];

  /**
   * Prepare gear dropped onto a character from somewhere else: a compendium, the
   * Items directory, a folder, or another actor.
   *
   * It starts out Stowed, whatever location it had there. Compendium gear carries
   * a stored location (the SWN pack's is "other"), and gear from another actor
   * keeps the one it had there. Readying it is then the player's choice. The
   * Combat tab's add buttons, which create items straight into a Readied list,
   * don't come through here and are unaffected.
   *
   * It also leaves behind any container it was in: `containerId` named a
   * container on the actor it came from, and the gear tab hides an item with a
   * `containerId`, so it would arrive out of sight. A container arrives without
   * its contents, so it starts empty.
   *
   * @param {Item|object} item  A dropped Item or its data.
   * @returns {object}          Item data to create.
   */
  static #asNewCharacterGear(item) {
    const data = item instanceof foundry.abstract.Document ? item.toObject() : foundry.utils.deepClone(item);
    if (!SWNBaseSheet.#GEAR_TYPES.includes(data.type)) return data;
    data.system ??= {};
    data.system.location = "stowed";
    data.system.containerId = "";
    if (data.system.container?.capacity) data.system.container.capacity.value = 0;
    return data;
  }

  /**
   * Handle a drop event for an existing embedded Item to sort that Item relative to its siblings
   * @param {Event} event
   * @param {Item} item
   * @private
   */
  async _onSortItem(event, item) {
    // Get the drag source and drop target
    const items = this.actor.items;
    const dropTarget = event.target.closest('[data-item-id]');

    // Check if this is a container drop first (before checking for valid dropTarget)
    const containerInfo = ContainerHelper.getDropTargetContainer(event.target);
    if (containerInfo) {
      const container = items.get(containerInfo.itemId);
      if (container && container.id !== item.id) {
        // This is a drop onto a container, handle it specially
        return ContainerHelper.addItemToContainer(container, item);
      }
    }

    // Check if item is being removed from a container (dropped outside of containers)
    if (item.system.containerId) {
      // Item was in a container but dropped elsewhere, remove it from container
      await ContainerHelper.removeItemFromContainer(item);
    }

    // If no valid drop target, we're done (item was just removed from container)
    if (!dropTarget) return;
    const target = items.get(dropTarget.dataset.itemId);

    // Don't sort on yourself
    if (item.id === target.id) return;

    // Identify sibling items based on adjacent HTML elements
    const siblings = [];
    for (let el of dropTarget.parentElement.children) {
      const siblingId = el.dataset.itemId;
      if (siblingId && siblingId !== item.id)
        siblings.push(items.get(el.dataset.itemId));
    }

    // Perform the sort
    const sortUpdates = foundry.utils.SortingHelpers.performIntegerSort(item, {
      target,
      siblings,
    });
    const updateData = sortUpdates.map((u) => {
      const update = u.update;
      update._id = u.target._id;
      return update;
    });

    // Perform the update
    return this.actor.updateEmbeddedDocuments('Item', updateData);
  }

  /** The following pieces set up drag handling and are unlikely to need modification  */

  /**
   * Returns an array of DragDrop instances
   * @type {DragDrop[]}
   */
  get dragDrop() {
    return this.#dragDrop;
  }

  // This is marked as private because there's no real need
  // for subclasses or external hooks to mess with it directly

  /**
   * Create drag-and-drop workflow handlers for this Application
   * @returns {DragDrop[]}     An array of DragDrop handlers
   * @private
   */
  _createDragDropHandlers() {
    return this.options.dragDrop.map((d) => {
      d.permissions = {
        dragstart: this._canDragStart.bind(this),
        drop: this._canDragDrop.bind(this),
      };
      d.callbacks = {
        dragstart: this._onDragStart.bind(this),
        dragover: this._onDragOver.bind(this),
        dragleave: this._onDragLeave.bind(this),
        drop: this._onDrop.bind(this),
      };
      return new foundry.applications.ux.DragDrop.implementation(d);
    });
  }

  /** Helper Functions */

  /**
   * Fetches the embedded document representing the containing HTML element
   *
   * @param {HTMLElement} target    The element subject to search
   * @returns {Item | ActiveEffect} The embedded Item or ActiveEffect
   */
  _getEmbeddedDocument(target) {
    const docRow = target.closest('li[data-document-class]');
    if (docRow.dataset.documentClass === 'Item') {
      return this.actor.items.get(docRow.dataset.itemId);
    } else if (docRow.dataset.documentClass === 'ActiveEffect') {
      const parent =
        docRow.dataset.parentId === this.actor.id
          ? this.actor
          : this.actor.items.get(docRow?.dataset.parentId);
      return parent.effects.get(docRow?.dataset.effectId);
    } else return console.warn('Could not find document class');
  }

  /***************
   *
   * Shared Utils - Edit and Docs
   *
   ***************/

  /**
   * Handle changing a Document's image.
   *
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @returns {Promise}
   * @protected
   */
  static async _onEditImage(event, target) {
    const attr = target.dataset.edit;
    const current = foundry.utils.getProperty(this.document, attr);
    const { img } =
      this.document.constructor.getDefaultArtwork?.(this.document.toObject()) ??
      {};
    const fp = new FilePicker({
      current,
      type: 'image',
      redirectToRoot: img ? [img] : [],
      callback: (path) => {
        this.document.update({ [attr]: path });
      },
      top: this.position.top + 40,
      left: this.position.left + 10,
    });
    return fp.browse();
  }

  /**
   * Renders an embedded document's sheet
   *
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @protected
   */
  static async _viewDoc(event, target) {
    const doc = this._getEmbeddedDocument(target);
    doc.sheet.render(true);
  }

  /**
   * Handles item deletion
   *
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @protected
   */
  static async _deleteDoc(event, target) {
    const doc = this._getEmbeddedDocument(target);
    const skipConfirmation = target.dataset?.skipconfirmation?.toLowerCase() === "true";
    
    const executeDelete = async () => {
      // Clean up any consumed resources before deletion
      if (doc.type === "power") {
        await SWNBaseSheet._cleanupPowerResourcesBeforeDeletion(doc);
      }
      await doc.delete();
    }

    if (skipConfirmation) {
      await executeDelete();
      return;
    }
    
    await this._promptDelete(event, doc.name, doc.parent.name, executeDelete);
  }

  /**
   * Displays a prompt to confirm deletion
   * 
   * @param {PointerEvent} event  The originating click event
   * @param {String} name         The name of the item to delete
   * @param {String} parentName   The name of the parent of the deleted item
   * @param {Function} callback   The function to call on confirmed deletion
   * @protected
   */
  async _promptDelete(event, name, parentName, callback) {
    
    if (event.shiftKey){
      await callback();
      return;
    }
    
    await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.format("swnr.deleteTitle", { name: name}) },
      content: game.i18n.format("swnr.deleteContent", { name: name, actor: parentName}),
      yes: {
        callback: callback,
      }
    })
  }

  /**
   * Clean up any consumed resources before a power is deleted
   * @param {Item} power - The power being deleted
   * @private
   */
  static async _cleanupPowerResourcesBeforeDeletion(power) {
    try {
      const actor = power.parent;
      if (!actor || power.type !== "power") return;

      const pools = actor.system.pools || {};
      const poolUpdates = {};
      let restoredResources = [];

      // Check if power is prepared - restore preparation costs
      if (power.system.prepared) {
        const prepConsumptions = power.system.consumptions?.filter(c => c.spendOnPrep) || [];
        
        for (const consumption of prepConsumptions) {
          if (consumption.type === "poolResource" && consumption.resourceName) {
            const poolKey = `${consumption.resourceName}:${consumption.subResource || "Default"}`;
            const pool = pools[poolKey];
            
            if (pool && consumption.usesCost > 0) {
              const newValue = Math.min(pool.max, pool.value + consumption.usesCost);
              poolUpdates[`system.pools.${poolKey}.value`] = newValue;
              restoredResources.push(`${consumption.usesCost} ${consumption.resourceName}${consumption.subResource ? `:${consumption.subResource}` : ""} (prep cost)`);
            }
          }
        }
      }

      // Clean up any committed effort for this power
      const commitments = actor.system.effortCommitments || {};
      const newCommitments = {};
      let hasCommitmentChanges = false;

      for (const [poolKey, poolCommitments] of Object.entries(commitments)) {
        const remainingCommitments = poolCommitments.filter(c => c.powerId !== power.id);
        
        if (remainingCommitments.length !== poolCommitments.length) {
          // Some commitments were removed
          hasCommitmentChanges = true;
          newCommitments[poolKey] = remainingCommitments;
          
          // Calculate restored effort
          const releasedCommitments = poolCommitments.filter(c => c.powerId === power.id);
          const releasedAmount = releasedCommitments.reduce((sum, c) => sum + c.amount, 0);
          
          if (releasedAmount > 0 && pools[poolKey]) {
            const totalCommitted = remainingCommitments.reduce((sum, c) => sum + c.amount, 0);
            const newValue = Math.min(pools[poolKey].max, pools[poolKey].value + releasedAmount);
            
            poolUpdates[`system.pools.${poolKey}.value`] = newValue;
            poolUpdates[`system.pools.${poolKey}.committed`] = totalCommitted;
            poolUpdates[`system.pools.${poolKey}.commitments`] = remainingCommitments;
            
            restoredResources.push(`${releasedAmount} ${poolKey} (committed effort)`);
          }
        } else {
          newCommitments[poolKey] = poolCommitments;
        }
      }

      // Update commitments if changed
      if (hasCommitmentChanges) {
        poolUpdates["system.effortCommitments"] = newCommitments;
      }

      // Apply updates if any resources need to be restored
      if (Object.keys(poolUpdates).length > 0) {
        await actor.update(poolUpdates);
        
        // Create chat message about resource restoration
        if (restoredResources.length > 0) {
          let content = `<div class="power-deletion-cleanup">
            <h3><i class="fas fa-recycle"></i> Resources Restored</h3>
            <p><strong>${power.name}</strong> was deleted and the following resources were restored:</p>
            <ul>`;
          
          restoredResources.forEach(resource => {
            content += `<li>${resource}</li>`;
          });
          
          content += `</ul></div>`;
          
          ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor: actor }),
            content
          });
        }
      }
    } catch (error) {
      console.error("Error cleaning up power resources before deletion:", error);
      // Don't prevent deletion even if cleanup fails
    }
  }

  /**
   * Handle creating a new Owned Item or ActiveEffect for the actor using initial data defined in the HTML dataset
   *
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @private
   */
  static async _createDoc(event, target) {
    // Retrieve the configured document class for Item or ActiveEffect
    const docCls = getDocumentClass(target.dataset.documentClass);
    // Prepare the document creation data by initializing it a default name.
    const docData = {
      name: docCls.defaultName({
        // defaultName handles an undefined type gracefully
        type: target.dataset.type,
        parent: this.actor,
      }),
    };
    // Loop through the dataset and add it to our docData
    for (const [dataKey, value] of Object.entries(target.dataset)) {
      // These data attributes are reserved for the action handling
      if (['action', 'documentClass'].includes(dataKey)) continue;
      // Nested properties require dot notation in the HTML, e.g. anything with `system`
      // An example exists in spells.hbs, with `data-system.spell-level`
      // which turns into the dataKey 'system.spellLevel'
      foundry.utils.setProperty(docData, dataKey, value);
    }

    // Finally, create the embedded document!
    await docCls.create(docData, { parent: this.actor });
  }

  /**
   * Determines effect parent to pass to helper
   *
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @private
   */
  static async _toggleEffect(event, target) {
    const effect = this._getEmbeddedDocument(target);
    await effect.update({ disabled: !effect.disabled });
  }

  /**
   * Toggles a boolean property
   * 
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @private
   */
  static async _toggleProperty(event, target) {
    const item = this._getEmbeddedDocument(target);
    const property = target.dataset.property;
    const value = item.system[property];
    
    if (value === undefined) {
      console.log(`Unable to find ${property} property on item `, item.system);
    }
    
    if (typeof  value != "boolean"){
      console.log(`Property ${property} on item is not a boolean`);
    }

    await item.update({ [`system.${property}`]: !value });
  }

  /**
   * Handle clickable rolls.
   *
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @protected
   */
  static async _onRoll(event, target) {
    event.preventDefault();
    const dataset = target.dataset;

    // Handle item rolls.
    switch (dataset.rollType) {
      case 'item':
        const item = this._getEmbeddedDocument(target);
        if (item) return item.roll(event);
    }

    // Handle rolls that supply the formula directly.
    if (dataset.roll) {
      let label = dataset.label ? `[stat] ${dataset.label}` : '';
      let roll = new Roll(dataset.roll, this.actor.getRollData());
      await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: label,
        rollMode: getChatMessageMode(),
      });
      return roll;
    }
  }

  /**
   * Reload an item
   *
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @protected
   */
    static async _onReload(event, target) {
      const item = this._getEmbeddedDocument(target);
      if (!item || (item.type !== 'weapon' && item.type !== 'shipWeapon')) {
        ui.notifications.error("Only weapons can be reloaded.");
        return;
      }
      if (!item.system.ammo) {
        ui.notifications.error("This weapon does not use ammo.");
        return;
      }
      
      const ammoMax = item.system.ammo?.max;
      if (ammoMax == null) {
        console.log("Unable to find ammo max value in item", item.system);
        return;
      }
      
      let currentAmmo = item.system.ammo.value;
      let ammoNeeded = ammoMax - currentAmmo;
      if (ammoNeeded <= 0) {
        ui.notifications.info("Weapon already full.");
        return;
      }

      let shift = event?.shiftKey || false;

      // For specifying in chat msg where ammo comes from.
      let ammoReloadDesc = '';
      let extraMessage = "";
      if (item.system.ammo.longReload) {
        extraMessage = " This weapon takes extra time to reload.<br>";
      }
      let ammoToAdd = 0;
      if (item.type == 'shipWeapon' || shift) {
        ammoToAdd = ammoMax;
      } else {
        if (item.system.ammo.current == null || item.system.ammo.current == "") {
          ui.notifications?.error("No ammo source currently set. Not reloading. Hold shift+click to bypass and reload.");
          return;
        }

        let ammoItem = this.actor.items.get(item.system.ammo.current);
        if (ammoItem == null) {
          ui.notifications?.error("Selected ammo not found. Unsetting & select new ammo source. Not reloading. Hold shift+click to bypass and reload.");
          await item.update({ "system.ammo.current" : "" });
          return;
        }
        if (ammoItem.system.uses.consumable == 'bundle') {
          if (ammoItem.system.quantity == 0 || ammoItem.system.uses.emptyQuantity == ammoItem.system.quantity) {
            ui.notifications?.error(`All ${ammoItem.name} are empty. Hold shift+click to bypass and reload.`);
            return;
          }
          //uses the whole clip with capacity set by the weapon
          ammoToAdd = ammoMax;
          ammoItem.system.removeOneUse();
        }  else if (ammoItem.system.uses.consumable == "count") {
          // take the value from the clip
          if (ammoNeeded < ammoItem.system.uses.value) {
            // Can partially reload
            ammoToAdd = ammoNeeded;
            await ammoItem.update({ "system.uses.value": ammoItem.system.uses.value - ammoToAdd});
          } else {
            // Uses up clip
            ammoToAdd = ammoItem.system.uses.value;
            ammoItem.system.removeOneUse();
          }
        } else {
          ui.notifications.error("Item/Ammo consumable is not set to bundle or count");
          return;
        }
        ammoReloadDesc = ` using ${ammoItem.name} from your inventory`;
        // Readied vs stowed is a character's encumbrance; NPCs don't track it.
        if (this.actor.type === "character" && ammoItem.system.location != "readied") {
          extraMessage+=" Ammo source was not readied.";
        }
      }
      // Update the weapon with the ammo that was consumed.
      let newAmmoValue = currentAmmo + ammoToAdd;
      if (newAmmoValue > ammoMax) newAmmoValue = ammoMax;
      
      await item.update({ "system.ammo.value": newAmmoValue });
    
      if (shift) {
        // If shift is held, just reload the weapon without any checks.
        extraMessage = " (Shift-clicked to bypass checks)";
      }

      const content = `<p>Reloaded ${item.name}${ammoReloadDesc}.${extraMessage}</p>`;
      ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: content,
      });
    }

    static async _onCreditChange(event, target) {
      event.preventDefault();
      const _doAdd = async (_event, button, _html) => {
        const amount = button.form.elements.amount.value;
        if (isNaN(parseInt(amount))) {
          ui.notifications?.error(game.i18n.localize("swnr.InvalidNumber"));
          return;
        }
        if (this.actor.type === 'ship') {
          const creditField = target.dataset.creditType;

          const oldAmount = this.actor.system[creditField];
          if (oldAmount == undefined || oldAmount == null) {
            ui.notifications?.error("Invalid currency type");
            return;
          }
          const newAmount = oldAmount + parseInt(amount);
          await this.actor.update({
            system: {
                [creditField]: newAmount,
              },
          });
        } else if (this.actor.type === 'character') {
          const currencyType = target.dataset.currencyType;

          if (currencyType === 'custom') {
            const currencyIdx = target.dataset.currencyIdx;
            let extraCurrencies = foundry.utils.duplicate(this.actor.system.credits.extraCurrencies);
            const currency = extraCurrencies[currencyIdx];
            if (currency == undefined || currency == null) {
              ui.notifications?.error("Invalid currency");
              return;
            }
            extraCurrencies[currencyIdx].value = currency.value + parseInt(amount);
            await this.actor.update({
              "system.credits.extraCurrencies": extraCurrencies,
            });
          } else if (currencyType === 'base') {
            const oldAmount = this.actor.system.credits.carriedBase;
            const newAmount = oldAmount + parseInt(amount);
            await this.actor.update({
              "system.credits.carriedBase": newAmount,
            });
          } else {
            ui.notifications?.error("Invalid currency type");
          }
        } else {
          ui.notifications?.error("Credit change not supported for this actor type");
        }

      };
  
      const currencyName = target.dataset.creditType;
      const description = game.i18n.format("swnr.dialog.addCurrency", { type: currencyName });
      const proceed = await foundry.applications.api.DialogV2.prompt({
        window: { title: "Proceed" },
        content: `<p>${description}</p> <input type="number" name="amount">`,
        modal: false,
        rejectClose: false,
        ok: {
          callback: _doAdd,
        }
      });
    }

  /***************
   *
   * Drag and Drop
   *
   ***************/

  /**
   * Define whether a user is able to begin a dragstart workflow for a given drag selector
   * @param {string} selector       The candidate HTML selector for dragging
   * @returns {boolean}             Can the current user drag this selector?
   * @protected
   */
  _canDragStart(selector) {
    // game.user fetches the current user
    return this.isEditable;
  }

  /**
   * Define whether a user is able to conclude a drag-and-drop workflow for a given drop selector
   * @param {string} selector       The candidate HTML selector for the drop target
   * @returns {boolean}             Can the current user drop on this selector?
   * @protected
   */
  _canDragDrop(selector) {
    // game.user fetches the current user
    return this.isEditable;
  }

  /**
   * Callback actions which occur at the beginning of a drag start workflow.
   * @param {DragEvent} event       The originating DragEvent
   * @protected
   */
  _onDragStart(event) {
    const docRow = event.currentTarget.closest('li');
    if ('link' in event.target.dataset) return;

    // Chained operation
    let dragData = this._getEmbeddedDocument(docRow)?.toDragData();

    if (!dragData) return;

    // Set data transfer
    event.dataTransfer.setData('text/plain', JSON.stringify(dragData));
  }

  /**
   * Callback actions which occur when a dragged element is over a drop target.
   * @param {DragEvent} event       The originating DragEvent
   * @protected
   */
  _onDragOver(event, target) {
    // Handle container drag over visual feedback
    ContainerHelper.handleContainerDragOver(event, target);
  }

  /**
   * Callback actions which occur when a dragged element leaves a drop target.
   * @param {DragEvent} event       The originating DragEvent
   * @protected
   */
  _onDragLeave(event, target) {
    // Handle container drag leave visual feedback
    ContainerHelper.handleContainerDragLeave(event, target);
  }

  /**
   * Callback actions which occur when a dragged element is dropped on a target.
   * @param {DragEvent} event       The originating DragEvent
   * @protected
   */
  async _onDrop(event, target) {
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    const actor = this.actor;
    const allowed = Hooks.call('dropActorSheetData', actor, this, data);
    if (allowed === false) return;

    // Handle different data types
    switch (data.type) {
      case 'ActiveEffect':
        return this._onDropActiveEffect(event, data);
      case 'Actor':
        return this._onDropActor(event, data);
      case 'Item':
        return this._onDropItem(event, data);
      case 'Folder':
        return this._onDropFolder(event, data);
      case 'swnrDamage':
        return this._onDropDamage(event, data);
    }
  }

  /**
   * Handle a damage roll dragged from a chat card. From a weapon attack, the
   * attack is checked against this actor and a dialog offers the result or
   * another figure (helpers/apply-result.mjs). Otherwise the damage is applied,
   * with the card's Traumatic Hit check if it has a Trauma Die. Shift halves it.
   * @param {DragEvent} event
   * @param {{amount: number, messageId: string|null, trauma: boolean}} data
   * @protected
   */
  async _onDropDamage(event, data) {
    if (!this.actor.isOwner) return false;
    // The whole card or a single damage roll can be dragged (chat.mjs). An
    // attack card dragged before its damage was rolled carries no figure.
    const amount = data.amount === null || data.amount === undefined ? NaN : Number(data.amount);
    const half = event.shiftKey;
    const message = game.messages.get(data.messageId);
    if (await applyResultToActor(message, this.actor, { half })) return true;
    if (!Number.isFinite(amount)) return false;
    const trauma = data.trauma ? game.messages.get(data.messageId)?.getFlag("swnr", "trauma") : null;
    if (trauma) return applyTraumaDamage(amount, trauma, { half, actors: [this.actor] });
    return applyHealthDropToActor(this.actor, half ? Math.floor(amount * 0.5) : amount, undefined, {
      fromAttack: isAttackDamageMessage(message),
    });
  }

  /**
   * Handle dropping of an Actor data onto another Actor sheet
   * @param {DragEvent} event            The concluding DragEvent which contains drop data
   * @param {object} data                The data transfer extracted from the event
   * @returns {Promise<object|boolean>}  A data object which describes the result of the drop, or false if the drop was
   *                                     not permitted.
   * @protected
   */
  async _onDropActor(event, data) {
    if (!this.actor.isOwner) return false;
  }


  /**
 * Handle the dropping of ActiveEffect data onto an Actor Sheet
 * @param {DragEvent} event                  The concluding DragEvent which contains drop data
 * @param {object} data                      The data transfer extracted from the event
 * @returns {Promise<ActiveEffect|boolean>}  The created ActiveEffect object or false if it couldn't be created.
 * @protected
 */
  async _onDropActiveEffect(event, data) {
    const aeCls = getDocumentClass('ActiveEffect');
    const effect = await aeCls.fromDropData(data);
    if (!this.actor.isOwner || !effect) return false;
    if (effect.target === this.actor)
      return this._onSortActiveEffect(event, effect);
    return aeCls.create(effect, { parent: this.actor });
  }

  /**
   * Handle a drop event for an existing embedded Active Effect to sort that Active Effect relative to its siblings
   *
   * @param {DragEvent} event
   * @param {ActiveEffect} effect
   */
  async _onSortActiveEffect(event, effect) {
    /** @type {HTMLElement} */
    const dropTarget = event.target.closest('[data-effect-id]');
    if (!dropTarget) return;
    const target = this._getEmbeddedDocument(dropTarget);

    // Don't sort on yourself
    if (effect.uuid === target.uuid) return;

    // Identify sibling items based on adjacent HTML elements
    const siblings = [];
    for (const el of dropTarget.parentElement.children) {
      const siblingId = el.dataset.effectId;
      const parentId = el.dataset.parentId;
      if (
        siblingId &&
        parentId &&
        (siblingId !== effect.id || parentId !== effect.parent.id)
      )
        siblings.push(this._getEmbeddedDocument(el));
    }

    // Perform the sort
    const sortUpdates = SortingHelpers.performIntegerSort(effect, {
      target,
      siblings,
    });

    // Split the updates up by parent document
    const directUpdates = [];

    const grandchildUpdateData = sortUpdates.reduce((items, u) => {
      const parentId = u.target.parent.id;
      const update = { _id: u.target.id, ...u.update };
      if (parentId === this.actor.id) {
        directUpdates.push(update);
        return items;
      }
      if (items[parentId]) items[parentId].push(update);
      else items[parentId] = [update];
      return items;
    }, {});

    // Effects-on-items updates
    for (const [itemId, updates] of Object.entries(grandchildUpdateData)) {
      await this.actor.items
        .get(itemId)
        .updateEmbeddedDocuments('ActiveEffect', updates);
    }

    // Update on the main actor
    return this.actor.updateEmbeddedDocuments('ActiveEffect', directUpdates);
  }

  /**
   * Determines effect parent to pass to helper
   *
   * @this SWNActorSheet
   * @param {PointerEvent} event   The originating click event
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action]
   * @private
   */
  static async _toggleEffect(event, target) {
    const effect = this._getEmbeddedDocument(target);
    await effect.update({ disabled: !effect.disabled });
  }


  /********************
  *
  * Actor Override Handling
  *
  ********************/

  /**
   * Submit a document update based on the processed form data.
   * @param {SubmitEvent} event                   The originating form submission event
   * @param {HTMLFormElement} form                The form element that was submitted
   * @param {object} submitData                   Processed and validated form data to be used for a document update
   * @returns {Promise<void>}
   * @protected
   * @override
   */
  async _processSubmitData(event, form, submitData) {
    // An overridden field's input shows the effective value, so it is not
    // saved. STORED_VALUE_FIELDS inputs hold the stored value and are.
    const stored = new Set(this.constructor.STORED_VALUE_FIELDS);
    const overrides = foundry.utils.flattenObject(this.actor.overrides);
    const flat = foundry.utils.flattenObject(submitData);
    for (const k of Object.keys(overrides)) {
      if (stored.has(k)) continue;
      delete submitData[k];
      if (k in flat) foundry.utils.deleteProperty(submitData, k);
    }
    await this.document.update(submitData);
  }

  /**
   * Disables inputs subject to active effects
   * @private
   */
  _disableOverrides() {
    const stored = new Set(this.constructor.STORED_VALUE_FIELDS);
    const flatOverrides = foundry.utils.flattenObject(this.actor.overrides);
    for (const override of Object.keys(flatOverrides)) {
      if (stored.has(override)) continue;
      const input = this.element.querySelector(`[name="${override}"]`);
      if (input) {
        input.disabled = true;
      }
    }
  }

}