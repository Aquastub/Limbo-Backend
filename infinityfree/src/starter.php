<?php
declare(strict_types=1);

/*
 * PHP starter-profile port. Definitions are sourced from common/game_data by
 * tools/build-infinityfree-starter-catalog.js; unknown template IDs are never granted.
 */
function starter_guid(): string { return bin2hex(random_bytes(16)); }
function starter_catalog(): array {
    static $catalog=null;
    if ($catalog!==null) return $catalog;
    $file=dirname(__DIR__).'/data/starter_catalog.json';
    if (!is_file($file)) return $catalog=[];
    $decoded=json_decode((string)file_get_contents($file),true);
    return $catalog=is_array($decoded['items']??null)?$decoded['items']:[];
}
function starter_has(string $template): bool { return isset(starter_catalog()[$template]); }
function starter_item(array &$profile,string $template,array $attributes,int $quantity=1): string {
    $id=starter_guid();
    $profile['items'][$id]=['templateId'=>$template,'attributes'=>$attributes,'quantity'=>$quantity];
    return $id;
}
function starter_attributes(string $template): array {
    $a=['max_level_bonus'=>0,'level'=>1,'item_seen'=>false,'bItemSeen'=>0,'xp'=>0,'variants'=>[],'favorite'=>false];
    if(str_starts_with($template,'Quest.')) {
        $quest=array_merge($a,[
          'bSentNewNotification'=>false,'bAllObjectivesComplete'=>false,'quest_pool'=>'',
          'quest_state'=>'Active','state'=>'Active','last_state_change_time'=>gmdate('Y-m-d\\TH:i:s.000\\Z'),
          'quest_rarity'=>'uncommon','level'=>-1
        ]);
        foreach((starter_catalog()[$template]['properties']['Objectives']??[]) as $objective) {
            $row=strtolower((string)($objective['ObjectiveStatHandle']['RowName']??''));
            if($row!=='') $quest['completion_'.$row]=0;
        }
        return $quest;
    }
    if(str_starts_with($template,'MyFortBuilding.')) return array_merge($a,[
      'level'=>0,'buildingState'=>'Locked','managerInstanceId'=>'',
      'workerInstanceIds'=>['','','','','',''],'parentBuildingId'=>''
    ]);
    if(in_array(explode('.',$template,2)[0],['Weapon','Trap','Food'],true)) return array_merge($a,[
      'alterationDefinitions'=>[],'durability'=>375,'inventory_overflow_date'=>false,
      'itemSource'=>null,'loadedAmmo'=>0
    ]);
    if(str_starts_with($template,'Hero.')) return array_merge($a,['hero_name'=>'Default Hero Name','gender'=>1,'mode_loadouts'=>[]]);
    if(str_starts_with($template,'Worker.')) {
        $tag=starter_catalog()[$template]['properties']['FixedPersonalityTag'][0]??'';
        return array_merge($a,['personality'=>$tag!==''?preg_replace('/^Is/','',basename(str_replace('.','/',$tag))):'']);
    }
    return $a;
}
function starter_add(array &$profile,string $template,int $quantity=1,array $extra=[]): bool {
    if(!starter_has($template)) return false;
    starter_item($profile,$template,array_merge(starter_attributes($template),$extra),$quantity);
    return true;
}
function seed_starter_profile(array &$profile,bool $dedicated=false): bool {
    if(($profile['profileId']??'')!=='profile0') return false;
    $attrs=&$profile['stats']['attributes'];
    if(!empty($attrs['limbo_starter_seed_v2'])) return false;
    $catalog=starter_catalog();
    foreach(['AccountResource.poweritemdata'=>500,'AccountResource.manufacturingpartsitemdata'=>500,
      'AccountResource.constructionplans_class'=>1,'Quest.homebaseonboarding'=>1,'Quest.outpostquest_t1_l1'=>1] as $id=>$qty) {
        starter_add($profile,$id,$qty);
    }
    // Match Node's complete MyFortBuilding catalog: only Command Center starts built.
    foreach($catalog as $id=>$definition) {
        if(($definition['type']??'')!=='MyTownBuildingDefinitionData') continue;
        $extra=['buildingState'=>'CanBuild'];
        if(($definition['name']??'')==='Building_CommandCenter') $extra=['level'=>1,'buildingState'=>'Idle'];
        starter_add($profile,$id,1,$extra);
    }
    // Vanilla profile has empty wood/stone/metal stacks and all tier-one build pieces.
    foreach($catalog as $id=>$definition) {
        if(($definition['type']??'')==='FortResourceItemDefinition') starter_add($profile,$id,0);
        if(preg_match('/^ItemData\\.(Wall|Floor|Stairs|Roof|Cone)_.*_T01$/i',$id)) starter_add($profile,$id,1);
    }
    $schematics=[
      'Schematic.ammo_bulletslight','Schematic.ammo_bulletsmedium','Schematic.ammo_bulletsheavy',
      'Schematic.ammo_shells','Schematic.ammo_energycell','Schematic.ingredient_duct_tape',
      'Schematic.ingredient_gunpowder','Schematic.ingredient_mechanical_parts',
      'Schematic.consumable_recovery_balm','Schematic.consumable_recovery_bandage',
      'Schematic.consumable_recovery_firstaidkit','Schematic.consumable_recovery_healthregen',
      'Schematic.consumable_recovery_energyregen','Schematic.consumable_recovery_allregen',
      'Schematic.consumable_recovery_megabacon','Schematic.consumable_buff_buildingcost',
      'Schematic.consumable_buff_maxhealth','Schematic.consumable_buff_meleecrit',
      'Schematic.consumable_buff_superspeed','Schematic.assault_auto_t02','Schematic.trap_floor_track'
    ];
    foreach($schematics as $id) starter_add($profile,$id);
    if(!$dedicated) foreach([
      'Resource.wooditemdata'=>100,'Resource.stoneitemdata'=>100,'Resource.metalitemdata'=>100,
      'Ammo.ammodatabulletslight'=>100,'Ammo.ammodatabulletsmedium'=>100,
      'Ammo.ammodatabulletsheavy'=>50,'Ammo.ammodatashells'=>30,'Ammo.ammodataenergycell'=>100
    ] as $id=>$qty) starter_add($profile,$id,$qty);
    $attrs['limbo_starter_seed_v2']=true;
    $attrs['limbo_outposts'] ??= [];
    return true;
}
