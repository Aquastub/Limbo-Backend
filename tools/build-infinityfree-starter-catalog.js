'use strict';
// Run from repository root: node tools/build-infinityfree-starter-catalog.js
// Produces the compact, verified subset needed by the PHP starter-profile port.
const fs = require('fs');
const path = require('path');
const game = require('../src/util/gameData');
const starter = require('../src/util/starter');
const ids = new Set([
  'Quest.homebaseonboarding','Quest.outpostquest_t1_l1',
  ...starter.kStarterSchematics,
  'Resource.wooditemdata','Resource.stoneitemdata','Resource.metalitemdata',
  'Ammo.ammodatabulletslight','Ammo.ammodatabulletsmedium','Ammo.ammodatabulletsheavy',
  'Ammo.ammodatashells','Ammo.ammodataenergycell'
]);
// Include every quest plus every item referenced by its reward list so PHP can
// complete objectives and grant rewards without loading thousands of JSON files.
for (const quest of game.getItemsStartingWith('Quest.')) {
  ids.add(quest.templateId);
  for (const reward of quest.Properties?.Rewards || []) {
    const objectName = String(reward.ItemDefinition?.ObjectName || '');
    const name = objectName.includes("'") ? objectName.split("'")[1] : String(reward.ItemDefinition || '').split('.')[1] || String(reward.ItemDefinition || '').split('.').pop();
    const definition = game.getItem(name);
    if (definition) ids.add(definition.templateId);
  }
}
// Include all schematics and their consumed/non-consumed ingredient definitions so
// UpgradeItem and future recycle/crafting operations can validate against real data.
for (const schematic of [...game.getAllItems('FortSchematicItemDefinition'), ...game.getAllItems('FortTrapItemDefinition')]) {
  ids.add(schematic.templateId);
  for (const requirement of schematic.Properties?.Requirements || []) {
    const objectName = String(requirement.ItemDefinition?.ObjectName || '');
    const match = objectName.match(/^(Fort(?:Resource|Ingredient|Consumable)ItemDefinition)'([^']+)'$/);
    if (!match) continue;
    const prefix = {FortResourceItemDefinition:'Resource',FortIngredientItemDefinition:'Ingredient',FortConsumableItemDefinition:'Food'}[match[1]];
    const definition = game.getItem(match[2]);
    if (definition && prefix) ids.add(definition.templateId);
  }
}
for (const item of game.getAllItems('MyFortBuilding')) ids.add(item.templateId);
for (const item of game.getAllItems('Resource')) ids.add(item.templateId);
for (const item of game.getItemsStartingWith('Hero.')) ids.add(item.templateId);
for (const item of game.getItemsStartingWith('Worker.')) ids.add(item.templateId);
for (const item of game.getAllItems('ItemData')) {
  if (/^ItemData\\.(Wall|Floor|Stairs|Roof|Cone)_/.test(item.templateId) &&
      /_T01$/i.test(item.templateId)) ids.add(item.templateId);
}
const items = {};
for (const id of [...ids].sort()) {
  const item = game.getItem(id);
  if (item) items[id] = { type: item.Type, name: item.Name, maxStackSize: item.MaxStackSize ?? null,
    properties: item.Properties ?? {} };
}
const output = path.join(__dirname, '../infinityfree/data/starter_catalog.json');
fs.mkdirSync(path.dirname(output), {recursive:true});
const xpTable = game.getTable('XPAccountItemLevels');
const dailyRewards = game.getTable('DailyRewards');
for (const reward of Object.values(dailyRewards?.Rows || {})) {
  const definition = reward?.ItemDefinition ? game.getItem(reward.ItemDefinition) : null;
  if (definition) ids.add(definition.templateId);
}
// Rebuild item map after including DailyRewards definitions.
for (const id of [...ids]) {
  const item = game.getItem(id);
  if (item) items[id] = { type: item.Type, name: item.Name, maxStackSize: item.MaxStackSize ?? null, properties: item.Properties ?? {} };
}
fs.writeFileSync(output, JSON.stringify({version:1,items,tables:{XPAccountItemLevels:xpTable?.Rows || {},XPAccountItemRewards:game.getTable('XPAccountItemRewards')?.Rows || {},XPHeroLevels:game.getTable('XPHeroLevels')?.Rows || {},MyFortBuildingUpgrades:game.getTable('MyFortBuildingUpgrades')?.Rows || {},DailyRewards:dailyRewards?.Rows || {}}}, null, 2)+'\n');
console.log('Wrote '+Object.keys(items).length+' verified definitions to '+output);
