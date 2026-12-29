const crypto = require('crypto');
const {getItem, getAllItems} = require('./gameData');
const pool = [
 // MtxGiveaway is the OT6.5 V-Bucks currency definition (Loot/Currency/MtxGiveaway.json).
 ['Currency.mtxgiveaway', 50],
 ['AccountResource.poweritemdata', 100], ['AccountResource.manufacturingpartsitemdata', 100],
 ['AccountResource.constructionplans_base', 1], ['AccountResource.constructionplans_advanced', 1],
 ['AccountResource.upgradeplans', 1], ['Worker.workerbasic_t01', 1],
 ...getAllItems('Schematic').filter(i => /_t0[123]$/.test(i.templateId) && /FortWeapon(?:Melee|Ranged)ItemDefinition|FortTrapItemDefinition/.test(i.Properties?.Result?.ObjectName || '') && !/test|prototype|debug/.test(i.templateId)).sort((a,b)=>a.templateId.localeCompare(b.templateId)).map(i=>[i.templateId,1])
].filter(([id])=>getItem(id));
// One base-resource/plan/worker bonus or one schematic, balanced by category rather than item count.
function utcDay(date = new Date()) {
 return date.toISOString().slice(0,10);
}
function dailyBonus(theaterId, missionGuid, date = new Date()) {
 const day = utcDay(date);
 const hash = crypto.createHash('sha256').update(`${day}:${theaterId}:${missionGuid}`).digest();
 const regular = pool.filter(([id])=>!id.startsWith('Schematic.'));
 const schematics = pool.filter(([id])=>id.startsWith('Schematic.'));
 const group = hash[0] % 4 === 0 && schematics.length ? schematics : regular;
 const [id, quantity] = group[hash.readUInt32LE(1)%group.length];
 return {itemType:id.replace('.',':'), quantity};
}

// Convert reward aliases from the later world-info dataset into item definitions
// that exist in this OT6.5 client build. The mission board needs loadable item
// definitions, not the newer zcp_* shorthand used by the reward grant mapping.
const kZoneCardPacks = {
 zcp_schematicxp: "zonecardpack_resources_schematicxp",
 zcp_heroxp: "zonecardpack_resources_personnelxp",
 zcp_personnelxp: "zonecardpack_resources_personnelxp",
 zcp_personnel: "zonecardpack_personnel",
 zcp_reagent_c: "zonecardpack_resources_parts",
 zcp_power: "zonecardpack_resources_power",
 zcp_parts: "zonecardpack_resources_parts",
};
const kOreTiers = {malachite:"03",obsidian:"04"};
const kCrystalTiers = {shadowshard:"05",sunbeam:"06"};
// Later world-info snapshots use reward tiers from a newer progression scale.
 // OT6.5 uses Start (T01-T05), Normal (T06-T10), Hard (T11-T15),
 // and Expert (T16-T20) difficulty rows.
function missionRewardTier(mission) {
 const row = String(mission?.missionDifficultyInfo?.rowName || "");
 const match = row.match(/^Theater_?(Start|Normal|Hard|Nightmare|Expert|Tutorial)_?Zone([1-5])$/i);
 if (!match) return null;
 const offsets = {theaterstart:0,theaternormal:5,theaterhard:10,theaternighmare:15,theaterexpert:15,theatertutorial:0};
 const tier = offsets[match[1].toLowerCase()] + Number(match[2]);
 return `t${String(tier).padStart(2,"0")}`;
}

function canonicalRewardItemType(itemType, rewardTier = null) {
 const [type,name] = String(itemType || "").split(":");
 if (!type || !name) return itemType;
 let templateId = getItem(`${type}.${name}`)?.templateId;
 if (!templateId && type === "CardPack") {
  const tier = name.match(/_(t\d+)(?:_|$)/i);
  if (tier) {
   const base = name.slice(0,tier.index).toLowerCase();
   const pack = kZoneCardPacks[base];
   // The source snapshot's pack suffix is from a newer progression scale.
   // For this client, the mission's difficulty row determines the actual OT6.5
   // pack tier (e.g. TheaterStartZone1 -> T01), just like tierGroupName.
   const clientTier = rewardTier || tier[1].toLowerCase();
   if (pack) templateId = getItem(`CardPack.${pack}_${clientTier}`)?.templateId;
  }
  const ore = name.match(/^zcp_ore_(malachite|obsidian)_/i);
  if (!templateId && ore) templateId = getItem(`CardPack.zonecardpack_world_ore_t${kOreTiers[ore[1].toLowerCase()]}`)?.templateId;
  const crystal = name.match(/^zcp_crystal_(shadowshard|sunbeam)_/i);
  if (!templateId && crystal) templateId = getItem(`CardPack.zonecardpack_world_crystal_t${kCrystalTiers[crystal[1].toLowerCase()]}`)?.templateId;
  const outpost = name.match(/^zcp_heroxp_outpost_theater([34])$/i);
  if (!templateId && outpost) templateId = getItem(`CardPack.zonecardpack_resources_personnelxp_t0${outpost[1]}`)?.templateId;
 }
 return templateId ? templateId.replace(".",":") : itemType;
}

function displayedRewards(mission, theaterId, date = new Date()) {
 const base = mission.missionRewards || {items:[]};
 const tier = missionRewardTier(mission);
 const items = (base.items || []).map(item => ({...item,itemType:canonicalRewardItemType(item.itemType,tier)}));
 const tierGroupName = tier ? `Mission_Select_${tier.toUpperCase()}` : base.tierGroupName;
 if (/TheOutpost_|Onboarding_/.test(mission.missionGenerator || '')) return {...base,tierGroupName,items};
 return {...base,tierGroupName,items:[...items,dailyBonus(theaterId,mission.missionGuid,date)]};
}
module.exports={dailyBonus,displayedRewards,utcDay,canonicalRewardItemType,missionRewardTier};
