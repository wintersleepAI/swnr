/**
 * Core's Active Effect config, opened wider so the Effect Value column has room
 * for formulas and @-references. The column itself is widened in
 * src/scss/components/_effect-config.scss; core fixes it at 7rem.
 */
export class SWNActiveEffectConfig extends foundry.applications.sheets.ActiveEffectConfig {
  static DEFAULT_OPTIONS = {
    classes: ['swnr-effect-config'],
    position: { width: 720 },
  };
}

export function registerActiveEffectConfig() {
  foundry.applications.apps.DocumentSheetConfig.registerSheet(
    foundry.documents.ActiveEffect,
    'swnr',
    SWNActiveEffectConfig,
    { makeDefault: true, label: 'SWN.SheetLabels.ActiveEffect' },
  );
}
