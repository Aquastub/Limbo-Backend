<?php
declare(strict_types=1);

/*
 * PHP port of the known deterministic account-creation grants in src/routes/auth.js
 * and src/util/starter.js. Template IDs and quantities below are copied from those
 * sources; this deliberately does not fabricate the 3,000+ game-data definitions.
 */
function starter_guid(): string { return bin2hex(random_bytes(16)); }
function starter_item(array &$profile,string $template,array $attributes,int $quantity=1): string {
    $id=starter_guid();
    $profile['items'][$id]=['templateId'=>$template,'attributes'=>$attributes,'quantity'=>$quantity];
    return $id;
}
function starter_attributes(string $template): array {
    $a=['max_level_bonus'=>0,'level'=>1,'item_seen'=>false,'bItemSeen'=>0,'xp'=>0,'variants'=>[],'favorite'=>false];
    if(str_starts_with($template,'Quest.')) return $a+[
      'bSentNewNotification'=>false,'bAllObjectivesComplete'=>false,'quest_pool'=>'',
      'quest_state'=>'Active','state'=>'Active','last_state_change_time'=>gmdate('Y-m-d\\TH:i:s.000\\Z'),
      'quest_rarity'=>'uncommon','level'=>-1
    ];
    if(str_starts_with($template,'MyFortBuilding.')) return $a+[
      'level'=>0,'buildingState'=>'Locked','managerInstanceId'=>'',
      'workerInstanceIds'=>['','','','','',''],'parentBuildingId'=>''
    ];
    if(str_starts_with($template,'Schematic.')) return $a+[
      'alterationDefinitions'=>[],'durability'=>375,'inventory_overflow_date'=>false,
      'itemSource'=>null,'loadedAmmo'=>0
    ];
    return $a;
}
function starter_add(array &$profile,string $template,int $quantity=1,array $extra=[]): void {
    starter_item($profile,$template,array_merge(starter_attributes($template),$extra),$quantity);
}
function seed_starter_profile(array &$profile,bool $dedicated=false): bool {
    if(($profile['profileId']??'')!=='profile0') return false;
    $attrs=&$profile['stats']['attributes'];
    if(!empty($attrs['limbo_starter_seed_v1'])) return false;

    // Original OT6.5 tutorial construction resources.
    starter_add($profile,'AccountResource.poweritemdata',500);
    starter_add($profile,'AccountResource.manufacturingpartsitemdata',500);
    starter_add($profile,'AccountResource.constructionplans_class',1);

    // Same onboarding quest IDs and initial objective state as the Node edition.
    $q=starter_guid();
    $profile['items'][$q]=['templateId'=>'Quest.homebaseonboarding','attributes'=>starter_attributes('Quest.homebaseonboarding')+[
      'completion_hbonboarding_completezone'=>1,
      'completion_hbonboarding_watchsatellitecine'=>1
    ],'quantity'=>1];
    starter_add($profile,'Quest.outpostquest_t1_l1',1);

    // Keep the original starter schematics list. Game-data validation is performed
    // by the Node edition; these exact IDs are the port manifest and are not recipes invented here.
    $schematics=[
      'Schematic.ammo_bulletslight','Schematic.ammo_bulletsmedium','Schematic.ammo_bulletsheavy',
      'Schematic.ammo_shells','Schematic.ammo_energycell',
      'Schematic.ingredient_duct_tape','Schematic.ingredient_gunpowder','Schematic.ingredient_mechanical_parts',
      'Schematic.consumable_recovery_balm','Schematic.consumable_recovery_bandage',
      'Schematic.consumable_recovery_firstaidkit','Schematic.consumable_recovery_healthregen',
      'Schematic.consumable_recovery_energyregen','Schematic.consumable_recovery_allregen',
      'Schematic.consumable_recovery_megabacon','Schematic.consumable_buff_buildingcost',
      'Schematic.consumable_buff_maxhealth','Schematic.consumable_buff_meleecrit',
      'Schematic.consumable_buff_superspeed','Schematic.assault_auto_t02','Schematic.trap_floor_track'
    ];
    foreach($schematics as $template) starter_add($profile,$template);
    starter_add($profile,'Schematic.assault_auto_t02',1,['level'=>1]);

    if(!$dedicated) {
      foreach([
        'Resource.wooditemdata'=>100,'Resource.stoneitemdata'=>100,'Resource.metalitemdata'=>100,
        'Ammo.ammodatabulletslight'=>100,'Ammo.ammodatabulletsmedium'=>100,
        'Ammo.ammodatabulletsheavy'=>50,'Ammo.ammodatashells'=>30,'Ammo.ammodataenergycell'=>100
      ] as $template=>$quantity) starter_add($profile,$template,$quantity);
    }
    $attrs['limbo_starter_seed_v1']=true;
    $attrs['limbo_outposts'] ??= [];
    return true;
}
