<?php
declare(strict_types=1);
require_once __DIR__.'/profiles.php';

function mcp_item_change(array &$profile,string $id,string $attribute,mixed $value,array &$changes): void {
    $profile['items'][$id]['attributes'][$attribute]=$value;
    $changes[]=['changeType'=>'itemAttrChanged','itemId'=>$id,'attributeName'=>$attribute,'attributeValue'=>$value];
}
function mcp_stat_change(array &$profile,string $key,mixed $value,array &$changes): void {
    $profile['stats']['attributes'][$key]=$value;
    $changes[]=['changeType'=>'statModified','statName'=>$key,'statValue'=>$value];
}
function mcp_add_quantity(array &$profile,string $template,int $quantity,array &$changes): ?string {
    if($quantity<=0 || !starter_has($template)) return null;
    $definition=starter_catalog()[$template];
    $prefix=explode('.',$template,2)[0];
    $max=(int)($definition['maxStackSize']??0);
    if($max<=0 || in_array($prefix,['AccountResource','Token','Resource','Currency','Ammo'],true)) $max=PHP_INT_MAX;
    $attributes=starter_attributes($template);
    $remaining=$quantity; $last=null;
    foreach($profile['items'] as $id=>&$item) {
        if(strcasecmp((string)($item['templateId']??''),$template)!==0) continue;
        $current=(int)($item['quantity']??0);
        if($current >= $max) continue;
        $item['quantity']=$current+min($remaining,$max-$current);
        $remaining-=$item['quantity']-$current; $last=$id;
        $changes[]=['changeType'=>'itemQuantityChanged','itemId'=>$id,'quantity'=>$item['quantity']];
        if($remaining<=0) break;
    }
    unset($item);
    while($remaining>0) {
        $id=starter_guid(); $stack=min($remaining,$max);
        $profile['items'][$id]=['templateId'=>$template,'attributes'=>$attributes,'quantity'=>$stack];
        $changes[]=['changeType'=>'itemAdded','itemId'=>$id,'item'=>$profile['items'][$id]];
        $remaining-=$stack; $last=$id;
    }
    return $last;
}
function mcp_charge(array &$profile,array $debits,array &$changes): bool {
    $totals=[];
    foreach($debits as $debit) {
        $template=(string)($debit['template']??''); $qty=(int)($debit['quantity']??0);
        if($template===''||$qty<=0) continue;
        $totals[$template]=($totals[$template]??0)+$qty;
    }
    foreach($totals as $template=>$qty) {
        $have=0;
        foreach($profile['items'] as $item) if(strcasecmp((string)($item['templateId']??''),$template)===0) $have+=(int)($item['quantity']??0);
        if($have<$qty) return false;
    }
    foreach($totals as $template=>$qty) foreach(array_keys($profile['items']) as $id) {
        if($qty<=0) break;
        if(strcasecmp((string)($profile['items'][$id]['templateId']??''),$template)!==0) continue;
        $have=(int)($profile['items'][$id]['quantity']??0); $take=min($have,$qty); $left=$have-$take; $qty-=$take;
        if($left<=0) { unset($profile['items'][$id]); $changes[]=['changeType'=>'itemRemoved','itemId'=>$id]; }
        else { $profile['items'][$id]['quantity']=$left; $changes[]=['changeType'=>'itemQuantityChanged','itemId'=>$id,'quantity'=>$left]; }
    }
    return true;
}
function mcp_homebase_debits(string $template,int $level,array $data): ?array {
    $name=explode('.',$template,2)[1]??'';
    foreach(($data['tables']['MyFortBuildingUpgrades']??[]) as $row) {
        if(($row['BuildingName']??'')!==$name||(int)($row['BuildingLevel']??0)!==$level) continue;
        $debits=[];
        foreach([['CostPower','AccountResource.poweritemdata'],['CostManufacturingParts','AccountResource.manufacturingpartsitemdata']] as [$field,$id]) {
            $qty=(int)($row[$field]??0); if($qty>0) $debits[]=['template'=>$id,'quantity'=>$qty];
        }
        foreach(array_filter(explode(';',(string)($row['RequiredItems']??''))) as $part) {
            $pair=explode('=',$part,2); if(count($pair)!==2) return null;
            $asset=trim($pair[0]); $qty=(int)$pair[1]; if($qty<=0) return null;
            $itemName=basename(str_replace('.','/',$asset));
            $match=null;
            foreach(starter_catalog() as $id=>$def) if(strcasecmp((string)($def['name']??''),$itemName)===0) {$match=$id;break;}
            if(!$match) return null;
            $debits[]=['template'=>$match,'quantity'=>$qty];
        }
        if((int)($row['CostSupplies']??0)>0||(int)($row['CostFood']??0)>0) return null;
        return $debits;
    }
    return null;
}
function mcp_complete_quest(array &$profile,string $id,array &$changes): bool {
    $item=$profile['items'][$id]??null;
    if(!$item || !str_starts_with((string)$item['templateId'],'Quest.')) return false;
    if(strtolower((string)($item['attributes']['quest_state']??''))!=='active') return false;
    $definition=starter_catalog()[$item['templateId']]??null;
    $objectives=$definition['properties']['Objectives']??[];
    if(!is_array($objectives)||!count($objectives)) return false;
    foreach($objectives as $objective) {
        $stat=strtolower((string)($objective['ObjectiveStatHandle']['RowName']??''));
        if($stat==='') return false;
        $key='completion_'.$stat;
        $target=(int)($objective['Count']??0);
        if((int)($item['attributes'][$key]??0)<$target) return false;
    }
    foreach(['state','quest_state'] as $key) mcp_item_change($profile,$id,$key,'Completed',$changes);
    mcp_item_change($profile,$id,'last_state_change_time',gmdate('Y-m-d\\TH:i:s.000\\Z'),$changes);
    mcp_item_change($profile,$id,'bAllObjectivesComplete',true,$changes);
    return true;
}
function mcp_sync_outposts(array &$profile): void {
    $levels=&$profile['stats']['attributes']['limbo_outposts'];
    if(!is_array($levels)) $levels=[];
    foreach([1,2,3,4] as $n) {
        $best=(int)($levels[$n]['Outpost_StormShield']??0);
        foreach($profile['items'] as $item) {
            if(!preg_match('/^Quest\\.outpostquest_t'. $n .'_l(\\d+)$/i',(string)($item['templateId']??''),$m)) continue;
            $state=strtolower((string)($item['attributes']['quest_state']??$item['attributes']['state']??''));
            if(in_array($state,['completed','claimed'],true)) $best=max($best,(int)$m[1]);
        }
        if($best>0) $levels[$n]['Outpost_StormShield']=$best;
    }
}
if($method==='POST' && preg_match('#^/fortnite/api/game/v2/profile/([a-f0-9]{32})/client/([A-Za-z0-9_]+)$#i',$path,$m)) {
    $user=authenticate($pdo,$config); if(!$user) json_response(['error'=>'invalid_token'],401);
    if(strtolower($m[1])!==strtolower($user['account_id'])) json_response(['error'=>'no_access'],403);
    $profileId=(string)($_GET['profileId']??''); if($profileId==='') json_response(['error'=>'invalid_profile_id'],400);
    $operation=$m[2];
    $allowed=['MarkItemSeen','SetDefaultHero','SetHomebaseMeta','UpdateQuestClientObjectives','ClaimQuestReward','UpgradeItem','RecycleItem','RetireHero','AssignWorkerToBuilding','CreateBuilding','UpgradeBuilding','UpgradeWorker','CreateHero','DeleteHero','SetHeroAbilities','SetModeLoadout','SetHeroModeLoadout','ClaimLoginReward','QuestLogin','MarkNewQuestNotificationSent','SetGameplayStats','PurchaseCatalogEntry'];
    if(!in_array($operation,$allowed,true)) json_response(['errorCode'=>'errors.fortify.mcp.operation_not_implemented','errorMessage'=>"Operation {$operation} is not implemented on this server.",'messageVars'=>[$operation],'numericErrorCode'=>0,'originatingService'=>'fortify-alpha','intent'=>'prod'],501);
    $pdo->beginTransaction();
    try {
        $profile=profile_get($pdo,$user['account_id'],$profileId);
        if(!$profile) { $pdo->rollBack(); json_response(['error'=>'profile_id_not_found'],404); }
        // OT6.5 routes hero and worker retirement through RecycleItem from the client UI.
        if($operation==='RecycleItem') {
            $retireId=$body['targetItemId']??'';
            $retireTemplate=is_string($retireId)?(string)($profile['items'][$retireId]['templateId']??''):'';
            if(str_starts_with($retireTemplate,'Hero.')||str_starts_with($retireTemplate,'Worker.')) $operation='RetireHero';
        }
        $base=(int)($profile['rvn']??0); $changes=[]; $notifications=[];
        if($operation==='MarkItemSeen') {
            if(!is_array($body['itemIds']??null)) { $pdo->rollBack(); json_response(['error'=>'missing_item_ids'],400); }
            foreach($body['itemIds'] as $id) if(is_string($id)&&isset($profile['items'][$id]['attributes'])) {
                mcp_item_change($profile,$id,'item_seen',true,$changes); mcp_item_change($profile,$id,'bItemSeen',1,$changes);
            }
        } elseif($operation==='SetDefaultHero') {
            $id=$body['defaultHeroId']??'';
            if(!is_string($id)||!str_starts_with((string)($profile['items'][$id]['templateId']??''),'Hero.')) { $pdo->rollBack(); json_response(['error'=>'invalid_hero_id'],400); }
            mcp_stat_change($profile,'defaultHeroId',$id,$changes);
        } elseif($operation==='SetHomebaseMeta') {
            mcp_stat_change($profile,'homebase',['townName'=>is_string($body['townName']??null)?substr($body['townName'],0,64):'Homebase','flagPattern'=>max(0,(int)($body['flagPattern']??0)),'flagColor'=>max(0,(int)($body['flagColor']??0))],$changes);
        } elseif($operation==='UpdateQuestClientObjectives') {
            foreach(($body['advance']??[]) as $entry) {
                $stat=strtolower((string)($entry['statName']??'')); $count=(int)($entry['count']??0);
                if($stat===''||$count<=0) continue;
                foreach($profile['items'] as $id=>&$quest) {
                    if(!str_starts_with((string)($quest['templateId']??''),'Quest.')||strtolower((string)($quest['attributes']['quest_state']??''))!=='active') continue;
                    $def=starter_catalog()[$quest['templateId']]??null;
                    foreach(($def['properties']['Objectives']??[]) as $objective) {
                        $primary=strtolower((string)($objective['ObjectiveStatHandle']['RowName']??''));
                        $alts=array_map(fn($x)=>strtolower((string)($x['RowName']??'')),$objective['AlternativeStatHandles']??[]);
                        if($stat!==$primary&&!in_array($stat,$alts,true)) continue;
                        $key='completion_'.$primary; $next=min((int)($objective['Count']??0),(int)($quest['attributes'][$key]??0)+$count);
                        if($next>(int)($quest['attributes'][$key]??0)) mcp_item_change($profile,$id,$key,$next,$changes);
                    }
                }
                unset($quest);
            }
            foreach(array_keys($profile['items']) as $id) mcp_complete_quest($profile,$id,$changes);
            mcp_sync_outposts($profile);
        } elseif($operation==='AssignWorkerToBuilding') {
            $workerId=$body['workerId']??''; $buildingId=$body['buildingId']??''; $slot=$body['slotIndex']??null;
            if(!is_string($buildingId)||!is_numeric($slot)||floor((float)$slot)!==(float)$slot||(int)$slot<0||(int)$slot>6) { $pdo->rollBack(); json_response(['error'=>'invalid_slot_index'],400); }
            $building=$profile['items'][$buildingId]??null;
            if(!$building||!str_starts_with((string)($building['templateId']??''),'MyFortBuilding.')) { $pdo->rollBack(); json_response(['error'=>'invalid_worker_or_building'],400); }
            $worker=null;
            if($workerId!=='') {
                if(!is_string($workerId)||!isset($profile['items'][$workerId])||!str_starts_with((string)($profile['items'][$workerId]['templateId']??''),'Worker.')) { $pdo->rollBack(); json_response(['error'=>'invalid_worker_or_building'],400); }
                $worker=$profile['items'][$workerId];
                $oldBuildingId=(string)($worker['attributes']['Slotted_Building_Id']??''); $oldSlot=$worker['attributes']['Building_Slot_Used']??null;
                if($oldBuildingId!==''&&isset($profile['items'][$oldBuildingId])&&!($oldBuildingId===$buildingId&&(int)$oldSlot===(int)$slot)) {
                    if((int)$oldSlot===0) mcp_item_change($profile,$oldBuildingId,'managerInstanceId','',$changes);
                    elseif((int)$oldSlot>=1&&(int)$oldSlot<=6) {
                        $oldWorkers=$profile['items'][$oldBuildingId]['attributes']['workerInstanceIds']??array_fill(0,6,'');
                        $oldWorkers[(int)$oldSlot-1]=''; mcp_item_change($profile,$oldBuildingId,'workerInstanceIds',$oldWorkers,$changes);
                    }
                }
            }
            if((int)$slot===0) {
                $previous=$profile['items'][$buildingId]['attributes']['managerInstanceId']??'';
                mcp_item_change($profile,$buildingId,'managerInstanceId',$workerId,$changes);
            } else {
                $workers=$profile['items'][$buildingId]['attributes']['workerInstanceIds']??array_fill(0,6,'');
                $previous=$workers[(int)$slot-1]??'';
                $workers[(int)$slot-1]=$workerId; mcp_item_change($profile,$buildingId,'workerInstanceIds',$workers,$changes);
            }
            if(is_string($previous)&&$previous!==''&&isset($profile['items'][$previous])) {
                mcp_item_change($profile,$previous,'Building_Slot_Used','',$changes);
                mcp_item_change($profile,$previous,'Slotted_Building_Id','',$changes);
            }
            if($worker) {
                mcp_item_change($profile,$workerId,'Slotted_Building_Id',$buildingId,$changes);
                mcp_item_change($profile,$workerId,'Building_Slot_Used',(int)$slot,$changes);
            }
        } elseif($operation==='CreateBuilding') {
            $template=$body['templateId']??'';
            if(!is_string($template)||!str_starts_with($template,'MyFortBuilding.')||!starter_has($template)) { $pdo->rollBack(); json_response(['error'=>'invalid_building_template_id'],400); }
            $id=null;
            foreach($profile['items'] as $itemId=>$item) if(($item['templateId']??'')===$template) {$id=$itemId;break;}
            if($id===null) { $pdo->rollBack(); json_response(['error'=>'building_not_found'],400); }
            if(($profile['items'][$id]['attributes']['buildingState']??'')!=='CanBuild') { $pdo->rollBack(); json_response(['error'=>'building_cannot_build'],400); }
            $data=json_decode((string)file_get_contents(dirname(__DIR__).'/data/starter_catalog.json'),true);
            $debits=mcp_homebase_debits($template,1,$data);
            if($debits===null) { $pdo->rollBack(); json_response(['error'=>'no_material_price'],400); }
            if(!mcp_charge($profile,$debits,$changes)) { $pdo->rollBack(); json_response(['error'=>'insufficient_materials','needed'=>$debits],400); }
            mcp_item_change($profile,$id,'level',1,$changes); mcp_item_change($profile,$id,'buildingState','CanUpgrade',$changes);
            mcp_item_change($profile,$id,'item_seen',true,$changes); mcp_item_change($profile,$id,'bItemSeen',1,$changes);
        } elseif($operation==='UpgradeBuilding') {
            $id=$body['buildingId']??''; $target=is_string($id)?($profile['items'][$id]??null):null;
            if(!$target||!str_starts_with((string)($target['templateId']??''),'MyFortBuilding.')) { $pdo->rollBack(); json_response(['error'=>'invalid_target_item'],400); }
            $level=(int)($target['attributes']['level']??0);
            if(!in_array($target['attributes']['buildingState']??'', ['CanUpgrade','Idle'],true)) { $pdo->rollBack(); json_response(['error'=>'building_cannot_upgrade'],400); }
            if($level>=5) { $pdo->rollBack(); json_response(['error'=>'max_level'],400); }
            $data=json_decode((string)file_get_contents(dirname(__DIR__).'/data/starter_catalog.json'),true);
            $debits=mcp_homebase_debits((string)$target['templateId'],$level+1,$data);
            if($debits===null) { $pdo->rollBack(); json_response(['error'=>'no_material_price'],400); }
            if(!mcp_charge($profile,$debits,$changes)) { $pdo->rollBack(); json_response(['error'=>'insufficient_materials','needed'=>$debits],400); }
            mcp_item_change($profile,$id,'level',$level+1,$changes);
            if($level+1>=5) mcp_item_change($profile,$id,'buildingState','Idle',$changes);
        } elseif($operation==='UpgradeWorker') {
            $id=$body['targetWorkerId']??''; $target=is_string($id)?($profile['items'][$id]??null):null;
            if(!$target||!str_starts_with((string)($target['templateId']??''),'Worker.')) { $pdo->rollBack(); json_response(['error'=>'invalid_target_item'],400); }
            $template=(string)$target['templateId']; $definition=starter_catalog()[$template]??null;
            $level=(int)($target['attributes']['level']??0); $max=(int)($definition['properties']['MaxLevel']??0);
            if($level<1||$max<1||$level>=$max) { $pdo->rollBack(); json_response(['error'=>'max_level'],400); }
            $parent=(string)($target['attributes']['parentBuildingId']??''); $building=$profile['items'][$parent]??null;
            if($building&&($building['attributes']['buildingState']??'')!=='Idle') { $pdo->rollBack(); json_response(['error'=>'worker_assigned_to_busy_building'],400); }
            $row=(string)($definition['properties']['LevelToXpHandle']['RowName']??'');
            $tables=json_decode((string)file_get_contents(dirname(__DIR__).'/data/starter_catalog.json'),true)['tables']['XPAccountItemLevels']??[];
            $cost=null; foreach(($tables[$row]['Keys']??[]) as $entry) if((int)($entry['Time']??-1)===$level) {$cost=(int)($entry['Value']??0);break;}
            if($row===''||$cost===null||$cost<=0) { $pdo->rollBack(); json_response(['error'=>'missing_xp_cost'],400); }
            if(!mcp_charge($profile,[['template'=>'AccountResource.personnelxp','quantity'=>$cost]],$changes)) { $pdo->rollBack(); json_response(['error'=>'insufficient_personnel_xp'],400); }
            mcp_item_change($profile,$id,'level',$level+1,$changes);
        } elseif($operation==='CreateHero') {
            $heroName=$body['heroName']??null; $gender=$body['gender']??null; $template=$body['heroTemplateId']??null;
            if(!is_string($heroName)||$heroName===''||$gender===null||!is_string($template)||$template==='') { $pdo->rollBack(); json_response(['error'=>'missing_parameters'],400); }
            if(!str_starts_with($template,'Hero.')||!starter_has($template)) { $pdo->rollBack(); json_response(['error'=>'invalid_hero_template_id'],400); }
            $genderValue=strtolower((string)$gender); $genderValue=explode('::',$genderValue); $genderValue=end($genderValue);
            $normalized=in_array($genderValue,['1','male','m'],true)?1:(in_array($genderValue,['2','female','f'],true)?2:0);
            if(!$normalized) { $pdo->rollBack(); json_response(['error'=>'invalid_gender'],400); }
            $attributes=starter_attributes($template);
            $attributes['hero_name']=$heroName; $attributes['gender']=$normalized; $attributes['ot65_variant']='default';
            $id=starter_guid(); $profile['items'][$id]=['templateId'=>$template,'attributes'=>$attributes,'quantity'=>1];
            $changes[]=['changeType'=>'itemAdded','itemId'=>$id,'item'=>$profile['items'][$id]];
            $default=(string)($profile['stats']['attributes']['defaultHeroId']??'');
            if(!str_starts_with((string)($profile['items'][$default]['templateId']??''),'Hero.')) mcp_stat_change($profile,'defaultHeroId',$id,$changes);
        } elseif($operation==='DeleteHero') {
            $id=$body['heroId']??'';
            if(!is_string($id)||!str_starts_with((string)($profile['items'][$id]['templateId']??''),'Hero.')) { $pdo->rollBack(); json_response(['error'=>'invalid_hero_id'],400); }
            if(($profile['stats']['attributes']['defaultHeroId']??'')===$id) mcp_stat_change($profile,'defaultHeroId','',$changes);
            unset($profile['items'][$id]); $changes[]=['changeType'=>'itemRemoved','itemId'=>$id];
        } elseif($operation==='SetHeroAbilities') {
            $id=$body['heroId']??''; $hero=is_string($id)?($profile['items'][$id]??null):null;
            if(!$hero||!str_starts_with((string)($hero['templateId']??''),'Hero.')) { $pdo->rollBack(); json_response(['error'=>'invalid_hero_id'],400); }
            $fields=['primaryTraitAbilities'=>'Primary_Trait_Abilities','secondaryTraitAbilities_Alpha'=>'Secondary_Trait_Alpha_Abilities','secondaryTraitAbilities_Beta'=>'Secondary_Trait_Beta_Abilities','secondaryTraitAbilities_Gamma'=>'Secondary_Trait_Gamma_Abilities','secondaryTraitAbilities_Delta'=>'Secondary_Trait_Delta_Abilities'];
            foreach($fields as $input=>$attribute) if(array_key_exists($input,$body)) {
                if(!is_array($body[$input])) { $pdo->rollBack(); json_response(['error'=>'invalid_hero_abilities'],400); }
                mcp_item_change($profile,$id,$attribute,$body[$input],$changes);
            }
        } elseif($operation==='ClaimLoginReward') {
            $login=$profile['stats']['attributes']['login_reward']??['next_level'=>0,'last_claim_time'=>null];
            $level=(int)($login['next_level']??0);
            if($level<0||$level>335) $level=0;
            $last=(string)($login['last_claim_time']??'');
            if($last!==''&&substr($last,0,10)===gmdate('Y-m-d')) { $pdo->rollBack(); json_response(['error'=>'already_claimed_daily_reward'],400); }
            $data=json_decode((string)file_get_contents(dirname(__DIR__).'/data/starter_catalog.json'),true);
            $reward=$data['tables']['DailyRewards'][(string)$level]??null;
            if(!is_array($reward)) { $pdo->rollBack(); json_response(['error'=>'missing_daily_reward'],400); }
            $raw=$reward['ItemDefinition']??null; $template=null;
            if(is_string($raw)) {
                $assetName=basename(str_replace('\\\\','/',$raw));
                if(str_contains($assetName,'.')) $assetName=substr($assetName,strrpos($assetName,'.')+1);
                foreach(starter_catalog() as $candidateId=>$definition) if(strcasecmp((string)($definition['name']??''),$assetName)===0||strcasecmp($candidateId,$raw)===0) {$template=$candidateId;break;}
            }
            $quantity=(int)($reward['ItemCount']??0);
            if($template===null||$quantity<=0) { $pdo->rollBack(); json_response(['error'=>'missing_daily_reward_item'],400); }
            $login['next_level']=$level+1; $login['last_claim_time']=gmdate('Y-m-d\\TH:i:s.000\\Z');
            mcp_add_quantity($profile,$template,$quantity,$changes);
            mcp_stat_change($profile,'login_reward',$login,$changes);
        } elseif($operation==='QuestLogin') {
            mcp_sync_outposts($profile);
            foreach(array_keys($profile['items']) as $questId) mcp_complete_quest($profile,$questId,$changes);
        } elseif($operation==='MarkNewQuestNotificationSent') {
            $ids=$body['itemIds']??null;
            if(!is_array($ids)) { $pdo->rollBack(); json_response(['error'=>'missing_item_ids'],400); }
            foreach($ids as $id) if(is_string($id)&&str_starts_with((string)($profile['items'][$id]['templateId']??''),'Quest.')) {
                mcp_item_change($profile,$id,'bSentNewNotification',true,$changes);
            }
        } elseif($operation==='SetGameplayStats') {
            $gameplayStats=$body['gameplayStats']??null;
            if(!is_array($gameplayStats)) { $pdo->rollBack(); json_response(['error'=>'missing_gameplay_stats'],400); }
            mcp_stat_change($profile,'gameplay_stats',$gameplayStats,$changes);
        } elseif($operation==='PurchaseCatalogEntry') {
            $offerId=$body['offerId']??null;
            $quantity=$body['purchaseQuantity']??1;
            $currency=$body['currency']??null;
            $subType=$body['currencySubType']??'';
            if(!is_string($offerId)||$offerId===''||!is_int($quantity)||$quantity<1||$quantity>100) { $pdo->rollBack(); json_response(['error'=>'invalid_purchase_request'],400); }
            $catalogPath=dirname(__DIR__,2).'/common/catalog.json';
            $catalog=is_file($catalogPath)?json_decode((string)file_get_contents($catalogPath),true):null;
            $offer=null;
            foreach(($catalog['storefronts']??[]) as $storefront) foreach(($storefront['catalogEntries']??[]) as $entry) {
                if(is_string($entry['offerId']??null)&&strcasecmp($entry['offerId'],$offerId)===0) { $offer=$entry; break 2; }
            }
            if(!is_array($offer)) { $pdo->rollBack(); json_response(['error'=>'offer_not_found'],404); }
            $price=null;
            foreach(($offer['prices']??[]) as $candidate) if(($candidate['currencyType']??null)===$currency&&($candidate['currencySubType']??'')===$subType) { $price=$candidate; break; }
            if(!is_array($price)||$currency!=='MtxCurrency') { $pdo->rollBack(); json_response(['error'=>'invalid_currency'],400); }
            $unitPrice=(int)($price['finalPrice']??-1);
            $expected=$body['expectedTotalPrice']??$body['expectedPrice']??null;
            $total=$unitPrice*$quantity;
            if($unitPrice<0||$expected!==$total) { $pdo->rollBack(); json_response(['error'=>'invalid_price'],400); }
            $grants=$offer['itemGrants']??null;
            if(!is_array($grants)||!count($grants)) { $pdo->rollBack(); json_response(['error'=>'offer_has_no_supported_grants'],400); }
            foreach($grants as $grant) if(!is_array($grant)||!is_string($grant['templateId']??null)||!starter_has($grant['templateId'])||(int)($grant['quantity']??0)<1) {
                $pdo->rollBack(); json_response(['error'=>'unsupported_offer_grant'],400);
            }
            if($total>0) {
                $currencyIds=['Currency.mtxcomplimentary','Currency.mtxpurchasebonus','Currency.mtxpurchased','Currency.mtxgiveaway'];
                $available=0;
                foreach($profile['items'] as $owned) if(in_array(strtolower((string)($owned['templateId']??'')),array_map('strtolower',$currencyIds),true)) $available+=(int)($owned['quantity']??0);
                if($available<$total) { $pdo->rollBack(); json_response(['error'=>'not_enough_currency'],400); }
                $remaining=$total;
                foreach($currencyIds as $currencyId) foreach(array_keys($profile['items']) as $ownedId) {
                    if($remaining<=0) break 2;
                    if(strcasecmp((string)($profile['items'][$ownedId]['templateId']??''),$currencyId)!==0) continue;
                    $have=(int)($profile['items'][$ownedId]['quantity']??0);
                    $take=min($have,$remaining); $left=$have-$take; $remaining-=$take;
                    if($left===0) { unset($profile['items'][$ownedId]); $changes[]=['changeType'=>'itemRemoved','itemId'=>$ownedId]; }
                    else { $profile['items'][$ownedId]['quantity']=$left; $changes[]=['changeType'=>'itemQuantityChanged','itemId'=>$ownedId,'quantity'=>$left]; }
                }
            }
            foreach($grants as $grant) mcp_add_quantity($profile,$grant['templateId'],(int)$grant['quantity']*$quantity,$changes);
        } elseif($operation==='SetModeLoadout'||$operation==='SetHeroModeLoadout') {
            $readField=static function(mixed $value,string $name): mixed {
                if(!is_array($value)) return null;
                foreach($value as $key=>$entry) if(strtolower((string)$key)===strtolower($name)) return $entry;
                return null;
            };
            $normalizeLoadout=static function(mixed $value,mixed $fallback=null) use ($readField): ?array {
                if(!is_array($value)||array_is_list($value)) return null;
                $name=$readField($value,'loadoutName')??$fallback;
                if(!is_string($name)||$name==='') return null;
                $result=[];
                foreach($value as $key=>$entry) if(!in_array(strtolower((string)$key),['loadoutname','selectedgadgets'],true)) $result[$key]=$entry;
                $result['loadoutName']=$name;
                $slots=$readField($value,'selectedGadgets');
                if(is_array($slots)) $result['selectedGadgets']=$slots;
                return $result;
            };
            $mergeLoadout=static function(mixed $list,array $value) use ($readField): array {
                $result=is_array($list)?$list:[];
                foreach($result as &$entry) if(is_array($entry)) {
                    $normalized=$entry;
                    $name=$readField($entry,'loadoutName');
                    if(is_string($name)) $normalized['loadoutName']=$name;
                    $entry=$normalized;
                }
                unset($entry);
                $name=strtolower($value['loadoutName']);
                foreach($result as $index=>$entry) if(is_array($entry)&&strtolower((string)($readField($entry,'loadoutName')??''))===$name) {
                    $result[$index]=array_merge($entry,$value); return $result;
                }
                $result[]=$value; return $result;
            };
            $heroId=$body['heroId']??null;
            $modeRaw=$readField($body,'modeLoadout');
            $bodyLoadoutName=$readField($body,'loadoutName');
            $bodySelectedGadgets=$readField($body,'selectedGadgets');
            $mode=$normalizeLoadout($modeRaw,$bodyLoadoutName);
            $heroRaw=$readField($body,'heroModeLoadout');
            $heroMode=$normalizeLoadout($heroRaw,$mode['loadoutName']??$bodyLoadoutName);
            $direct=$normalizeLoadout(['loadoutName'=>$bodyLoadoutName,'selectedGadgets'=>$bodySelectedGadgets],$mode['loadoutName']??($heroMode['loadoutName']??null));
            $directSelection=is_array($direct)&&is_array($direct['selectedGadgets']??null)?$direct:null;
            if($mode===null) $mode=$directSelection;
            if($heroMode===null&&is_string($heroId)&&$heroId!=='') $heroMode=$directSelection;
            $heroValid=is_string($heroId)&&isset($profile['items'][$heroId])&&str_starts_with((string)($profile['items'][$heroId]['templateId']??''),'Hero.')&&is_array($heroMode);
            if($mode===null&&!$heroValid) { $pdo->rollBack(); json_response(['error'=>'invalid_loadout'],400); }
            if($heroValid) {
                $current=$profile['items'][$heroId]['attributes']['mode_loadouts']??[];
                $merged=$mergeLoadout($current,$heroMode);
                mcp_item_change($profile,$heroId,'mode_loadouts',$merged,$changes);
            }
            $next=$mode;
            if($heroValid&&is_array($heroMode['selectedGadgets']??null)&&(!is_array($mode['selectedGadgets']??null))) {
                $next=array_merge($mode??[],['loadoutName'=>$mode['loadoutName']??$heroMode['loadoutName'],'selectedGadgets'=>$heroMode['selectedGadgets']]);
            }
            if(is_array($next)) {
                $current=$profile['stats']['attributes']['mode_loadouts']??[];
                $merged=$mergeLoadout($current,$next);
                mcp_stat_change($profile,'mode_loadouts',$merged,$changes);
            }
        } elseif($operation==='UpgradeItem') {
            $id=$body['targetItemId']??'';
            $target=is_string($id)?($profile['items'][$id]??null):null;
            if(!$target || !str_starts_with((string)($target['templateId']??''),'Schematic.')) { $pdo->rollBack(); json_response(['error'=>'invalid_target_item'],400); }
            $template=(string)$target['templateId']; $definition=starter_catalog()[$template]??null;
            if(!$definition) { $pdo->rollBack(); json_response(['error'=>'missing_item_info'],400); }
            $row=(string)($definition['properties']['LevelToXpHandle']['RowName']??'');
            $xpRows=(json_decode((string)file_get_contents(dirname(__DIR__).'/data/starter_catalog.json'),true)['tables']['XPAccountItemLevels']??[]);
            $level=(int)($target['attributes']['level']??0); $max=(int)($definition['properties']['MaxLevel']??0);
            if($row==='' || !isset($xpRows[$row])) { $pdo->rollBack(); json_response(['error'=>'invalid_row'],400); }
            if($level<1 || $max<1 || $level>=$max) { $pdo->rollBack(); json_response(['error'=>'max_or_invalid_level'],400); }
            $required=null;
            foreach(($xpRows[$row]['Keys']??[]) as $entry) if((int)($entry['Time']??-1)===$level) { $required=(int)($entry['Value']??0); break; }
            if($required===null || $required<=0) { $pdo->rollBack(); json_response(['error'=>'invalid_required_xp'],400); }
            $available=0; $xpIds=[];
            foreach($profile['items'] as $itemId=>$owned) if(strcasecmp((string)($owned['templateId']??''),'AccountResource.schematicxp')===0) { $available+=(int)($owned['quantity']??0); $xpIds[]=$itemId; }
            if($available<$required) { $pdo->rollBack(); json_response(['error'=>'insufficient_schematic_xp'],400); }
            $remaining=$required;
            foreach($xpIds as $xpId) {
                $have=(int)($profile['items'][$xpId]['quantity']??0); $take=min($have,$remaining);
                if($take<=0) continue;
                $left=$have-$take; $remaining-=$take;
                if($left===0) { unset($profile['items'][$xpId]); $changes[]=['changeType'=>'itemRemoved','itemId'=>$xpId]; }
                else { $profile['items'][$xpId]['quantity']=$left; $changes[]=['changeType'=>'itemQuantityChanged','itemId'=>$xpId,'quantity'=>$left]; }
                if($remaining===0) break;
            }
            mcp_item_change($profile,$id,'level',$level+1,$changes);

        } elseif($operation==='RetireHero') {
            $id=$body['heroId']??$body['targetItemId']??$body['itemId']??$body['workerId']??'';
            $target=is_string($id)?($profile['items'][$id]??null):null;
            $template=(string)($target['templateId']??'');
            $isHero=str_starts_with($template,'Hero.');
            $isWorker=str_starts_with($template,'Worker.');
            if(!$target||(!$isHero&&!$isWorker)) { $pdo->rollBack(); json_response(['error'=>'invalid_hero'],400); }
            $level=max(1,(int)($target['attributes']['level']??1));
            $catalog=starter_catalog(); $definition=$catalog[$template]??null;
            if(!$definition) { $pdo->rollBack(); json_response(['error'=>'missing_item_info'],400); }
            $data=json_decode((string)file_get_contents(dirname(__DIR__).'/data/starter_catalog.json'),true);
            $tables=$data['tables']??[];
            $gained=0;
            if($isHero) {
                $heroRow=$tables['XPHeroLevels'][(string)$level]??null;
                if(!is_array($heroRow)||!isset($heroRow['XP'])) { $pdo->rollBack(); json_response(['error'=>'missing_sacrifice_curve'],400); }
                $gained=(int)floor((float)$heroRow['XP']*1.1);
            } else {
                $row=(string)($definition['properties']['LevelToSacrificeXpHandle']['RowName']??'');
                if($row==='') { $pdo->rollBack(); json_response(['error'=>'missing_sacrifice_curve'],400); }
                $keys=$tables['XPAccountItemRewards'][$row]['Keys']??[];
                $last=null;
                foreach($keys as $entry) if((int)($entry['Time']??-1)===$level) { $last=(int)($entry['Value']??0); break; }
                if($last===null && count($keys)) {
                    $final=end($keys);
                    if($level>(int)($final['Time']??0)) $last=(int)($final['Value']??0);
                }
                if($last===null) { $pdo->rollBack(); json_response(['error'=>'missing_sacrifice_curve'],400); }
                $gained=$last;
            }
            if(($profile['stats']['attributes']['defaultHeroId']??'')===$id) mcp_stat_change($profile,'defaultHeroId','',$changes);
            if($isWorker) foreach($profile['items'] as $buildingId=>&$building) {
                if(!str_starts_with((string)($building['templateId']??''),'MyFortBuilding.')) continue;
                $attrs=$building['attributes']??[];
                if(($attrs['managerInstanceId']??'')===$id) mcp_item_change($profile,$buildingId,'managerInstanceId','',$changes);
                if(is_array($attrs['workerInstanceIds']??null)&&in_array($id,$attrs['workerInstanceIds'],true)) {
                    $workers=array_map(fn($worker)=>$worker===$id?'':$worker,$attrs['workerInstanceIds']);
                    mcp_item_change($profile,$buildingId,'workerInstanceIds',$workers,$changes);
                }
            }
            unset($building);
            unset($profile['items'][$id]); $changes[]=['changeType'=>'itemRemoved','itemId'=>$id];
            if($gained>0) {
                $rewardId=mcp_add_quantity($profile,'AccountResource.personnelxp',$gained,$changes);
                $persistent=[];
                if($rewardId!==null&&isset($profile['items'][$rewardId])) $persistent[]=['itemGuid'=>$rewardId,'itemType'=>'AccountResource.personnelxp','quantity'=>$gained,'attributes'=>$profile['items'][$rewardId]['attributes']??[]];
                $notifications[]=['type'=>'ItemReward','primary'=>true,'displayLevel'=>0,'overrideTier'=>0,'tier'=>0,'lootGranted'=>['persistentItems'=>$persistent,'worldItems'=>[],'tierGroupName'=>explode('.',$template,2)[1]??$template]];
            }
        } elseif($operation==='RecycleItem') {
            $id=$body['targetItemId']??'';
            $target=is_string($id)?($profile['items'][$id]??null):null;
            if(!$target) { $pdo->rollBack(); json_response(['error'=>'invalid_target_item'],400); }
            $template=(string)($target['templateId']??''); $lower=strtolower($template);
            if(preg_match('/^(?:schematic|ingredient|trap|gadget)\\.(?:outpostupgrade_stormshieldamplifier|trap_floor_track|g_track)$/i',$template)) { $pdo->rollBack(); json_response(['error'=>'protected_mission_item'],403); }
            if($lower==='schematic.assault_auto_t02') {
                $protected=$profile['stats']['attributes']['limbo_starter_striker_id']??null;
                if(!is_string($protected)||$protected==='') {
                    foreach($profile['items'] as $candidateId=>$candidate) if(strtolower((string)($candidate['templateId']??''))==='schematic.assault_auto_t02') { $protected=$candidateId; break; }
                }
                if($protected===$id) { $pdo->rollBack(); json_response(['error'=>'protected_starter_schematic'],403); }
            }
            if(str_starts_with($template,'Resource.')||str_starts_with($template,'Ingredient.')) {
                $quantity=$body['quantity']??1; $owned=(int)($target['quantity']??0);
                if(!is_int($quantity)||$quantity<1||$quantity>$owned) { $pdo->rollBack(); json_response(['error'=>'invalid_quantity'],400); }
                $left=$owned-$quantity;
                if($left===0) { unset($profile['items'][$id]); $changes[]=['changeType'=>'itemRemoved','itemId'=>$id]; }
                else { $profile['items'][$id]['quantity']=$left; $changes[]=['changeType'=>'itemQuantityChanged','itemId'=>$id,'quantity'=>$left]; }
            } elseif(str_starts_with($template,'Schematic.')||str_starts_with($template,'Trap.')) {
                $definition=starter_catalog()[$template]??null;
                if(!$definition) { $pdo->rollBack(); json_response(['error'=>'missing_item_info'],400); }
                $properties=$definition['properties']??[];
                if(str_starts_with($template,'Trap.') && empty($properties['LevelToSacrificeXpHandle'])) {
                    $definition=starter_catalog()['Schematic.'.explode('.',$template,2)[1]]??$definition;
                    $properties=$definition['properties']??[];
                }
                $row=(string)($properties['LevelToSacrificeXpHandle']['RowName']??'');
                $data=json_decode((string)file_get_contents(dirname(__DIR__).'/data/starter_catalog.json'),true);
                $keys=$data['tables']['XPAccountItemRewards'][$row]['Keys']??[];
                $level=max(1,(int)($target['attributes']['level']??1)); $reward=null; $lastTime=-1; $lastValue=0;
                foreach($keys as $entry) {
                    $time=(int)($entry['Time']??-1); $value=(int)($entry['Value']??0);
                    if($time===$level) { $reward=$value; break; }
                    if($time>$lastTime) { $lastTime=$time; $lastValue=$value; }
                }
                if($reward===null && $level>$lastTime) $reward=$lastValue;
                if($row===''||$reward===null) { $pdo->rollBack(); json_response(['error'=>'invalid_row_name'],400); }
                $grants=[['template'=>'AccountResource.schematicxp','quantity'=>$reward]];
                foreach(($properties['Requirements']??[]) as $requirement) {
                    if(($requirement['bIsConsumed']??true)===false) continue;
                    $object=(string)($requirement['ItemDefinition']['ObjectName']??'');
                    if(!preg_match("/^(FortResourceItemDefinition|FortIngredientItemDefinition|FortConsumableItemDefinition)'([^']+)'/",$object,$match)) continue;
                    $prefix=['FortResourceItemDefinition'=>'Resource','FortIngredientItemDefinition'=>'Ingredient','FortConsumableItemDefinition'=>'Food'][$match[1]];
                    $material=$prefix.'.'.strtolower($match[2]); $count=(int)($requirement['Count']??0);
                    if($count>0 && starter_has($material)) $grants[]=['template'=>$material,'quantity'=>$count];
                }
                unset($profile['items'][$id]); $changes[]=['changeType'=>'itemRemoved','itemId'=>$id];
                $persistent=[];
                foreach($grants as $grant) {
                    $existing=null;
                    foreach($profile['items'] as $ownedId=>$owned) if(strcasecmp((string)($owned['templateId']??''),$grant['template'])===0) {$existing=$ownedId;break;}
                    if($existing!==null) {
                        $profile['items'][$existing]['quantity']=(int)($profile['items'][$existing]['quantity']??0)+$grant['quantity'];
                        $rewardId=$existing;
                        $changes[]=['changeType'=>'itemQuantityChanged','itemId'=>$existing,'quantity'=>$profile['items'][$existing]['quantity']];
                    } else $rewardId=mcp_add_quantity($profile,$grant['template'],$grant['quantity'],$changes);
                    if($rewardId!==null && isset($profile['items'][$rewardId])) $persistent[]=['itemGuid'=>$rewardId,'itemType'=>$grant['template'],'quantity'=>$grant['quantity'],'attributes'=>$profile['items'][$rewardId]['attributes']??[]];
                }
                $notifications[]=['type'=>'ItemReward','primary'=>true,'displayLevel'=>0,'overrideTier'=>0,'tier'=>0,'lootGranted'=>['persistentItems'=>$persistent,'worldItems'=>[],'tierGroupName'=>explode('.',$template,2)[1]??$template]];
            } else { $pdo->rollBack(); json_response(['error'=>'invalid_target_item'],400); }

        } elseif($operation==='ClaimQuestReward') {
            $id=$body['questId']??'';
            $quest=$profile['items'][$id]??null;
            if(!$quest) { $pdo->rollBack(); json_response(['error'=>'invalid_quest_id'],400); }
            if(($quest['attributes']['quest_state']??'')!=='Completed') { $pdo->rollBack(); json_response(['error'=>'quest_not_completed'],400); }
            $template=(string)$quest['templateId']; $definition=starter_catalog()[$template]??null;
            if(!$definition) { $pdo->rollBack(); json_response(['error'=>'invalid_quest_template'],400); }
            mcp_item_change($profile,$id,'quest_state','Claimed',$changes); mcp_item_change($profile,$id,'state','Claimed',$changes);
            $persistent=[];
            foreach(($definition['properties']['Rewards']??[]) as $reward) {
                $object=(string)($reward['ItemDefinition']['ObjectName']??'');
                $raw=(string)($reward['ItemDefinition']??'');
                $name=$object!==''&&str_contains($object,"'")?explode("'",$object)[1]:(explode('.',$raw,2)[1]??basename(str_replace('.','/',$raw)));
                $rewardTemplate=null;
                foreach(starter_catalog() as $candidateId=>$candidate) if(strcasecmp((string)($candidate['name']??''),$name)===0) { $rewardTemplate=$candidateId; break; }
                if(!$rewardTemplate) continue;
                $qty=max(1,(int)($reward['Quantity']??1));
                if(str_starts_with($rewardTemplate,'Quest.')) {
                    $exists=false; foreach($profile['items'] as $owned) if(($owned['templateId']??'')===$rewardTemplate) {$exists=true;break;}
                    if(!$exists) { $new=starter_guid(); $profile['items'][$new]=['templateId'=>$rewardTemplate,'attributes'=>starter_attributes($rewardTemplate),'quantity'=>1]; $changes[]=['changeType'=>'itemAdded','itemId'=>$new,'item'=>$profile['items'][$new]]; }
                } else {
                    $rewardId=mcp_add_quantity($profile,$rewardTemplate,$qty,$changes);
                    if($rewardId) $persistent[]=['itemGuid'=>$rewardId,'itemType'=>$rewardTemplate,'quantity'=>$qty,'attributes'=>$profile['items'][$rewardId]['attributes']];
                }
            }
            $notifications[]=['client_request_id'=>'','questId'=>$template,'loot'=>['persistentItems'=>$persistent,'worldItems'=>[],'tierGroupName'=>explode('.',$template,2)[1]??$template],'primary'=>true,'type'=>'questClaim'];
            mcp_sync_outposts($profile);
        }
        if($changes) profile_save($pdo,$profile);
        $pdo->commit();
        $revision=(int)($profile['rvn']??$base);
        if((int)($_GET['rvn']??-1)!==$base) $changes=[['changeType'=>'fullProfileUpdate','profile'=>$profile]];
        $response=['profileRevision'=>$revision,'profileId'=>$profileId,'profileChangesBaseRevision'=>$base,'profileChanges'=>$changes,'profileCommandRevision'=>(int)($profile['commandRevision']??0),'serverTime'=>gmdate('c'),'responseVersion'=>1];
        if($notifications) $response['notifications']=$notifications;
        json_response($response);
    } catch(Throwable $e) {
        if($pdo->inTransaction()) $pdo->rollBack();
        json_response(['error'=>'internal_server_error'],500);
    }
}
