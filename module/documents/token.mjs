/**
 * Token document for the system.
 *
 * Core builds the list of attributes a token bar can track from the actor's data
 * schema, so a value worked out in prepareDerivedData (soak total, which is the sum
 * of the soak on worn armor plus an NPC's own) never appears in Token Config even
 * though it sits on `actor.system` like any other. A data model opts such a value
 * in by naming it in a static `derivedTokenBars` array.
 *
 * Setting CONFIG.Actor.trackableAttributes would also list it, but that replaces
 * the schema-derived list outright and every other attribute would have to be
 * enumerated by hand for each actor type.
 *
 * @extends {TokenDocument}
 */
export class SWNTokenDocument extends foundry.documents.TokenDocument {
  /**
   * The derived bar attributes declared by a data model.
   * @param {object|Function} data  A system data model instance or class.
   * @returns {string[]}
   */
  static #derivedBars(data) {
    const DataModel = foundry.abstract.DataModel;
    let model = null;
    if (data instanceof DataModel) {
      model = data.constructor;
    } else if (typeof data === "function" && foundry.utils.isSubclass(data, DataModel)) {
      model = data;
    }
    return model?.derivedTokenBars ?? [];
  }

  /** @override */
  static getTrackedAttributes(data, _path = []) {
    const attributes = super.getTrackedAttributes(data, _path);
    // Only at the top of the walk: core recurses into nested schemas with a
    // non-empty path, and those are SchemaFields rather than data models anyway.
    if (_path.length === 0) {
      for (const name of SWNTokenDocument.#derivedBars(data)) {
        if (!attributes.bar.some((path) => path.join(".") === name)) {
          attributes.bar.push([name]);
        }
      }
    }
    return attributes;
  }

  /** @override */
  getBarAttribute(barName, options = {}) {
    const bar = super.getBarAttribute(barName, options);
    // Core marks a bar editable only when a schema field backs it. These are
    // written through SWNActor#modifyTokenAttribute instead, so allow the HUD
    // input.
    if (bar && SWNTokenDocument.#derivedBars(this.actor?.system).includes(bar.attribute)) {
      bar.editable = true;
    }
    return bar;
  }
}
