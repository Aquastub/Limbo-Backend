<?php
declare(strict_types=1);
require_once __DIR__.'/profiles.php';

function mcp_error(string $message,int $status=400): never {
    json_response(['errorCode'=>'errors.fortify.mcp.operation_failed','errorMessage'=>$message,
      'messageVars'=>[],'numericErrorCode'=>0,'originatingService'=>'fortify-alpha','intent'=>'prod'],$status);
}
function mcp_item_change(array &$profile,string $id,string $attribute,mixed $value,array &$changes): void {
    $profile['items'][$id]['attributes'][$attribute]=$value;
    $changes[]=['changeType'=>'itemAttrChanged','itemId'=>$id,'attributeName'=>$attribute,'attributeValue'=>$value];
}
function mcp_stat_change(array &$profile,string $key,mixed $value,array &$changes): void {
    $profile['stats']['attributes'][$key]=$value;
    $changes[]=['changeType'=>'statModified','statName'=>$key,'statValue'=>$value];
}

if($method==='POST' && preg_match('#^/fortnite/api/game/v2/profile/([a-f0-9]{32})/client/([A-Za-z0-9_]+)$#i',$path,$m)) {
    $user=authenticate($pdo,$config); if(!$user) json_response(['error'=>'invalid_token'],401);
    if(strtolower($m[1])!==strtolower($user['account_id'])) json_response(['error'=>'no_access'],403);
    $profileId=(string)($_GET['profileId']??'');
    if($profileId==='') json_response(['error'=>'invalid_profile_id'],400);
    $operation=$m[2];
    $allowed=['MarkItemSeen','SetDefaultHero','SetHomebaseMeta'];
    if(!in_array($operation,$allowed,true)) json_response(['errorCode'=>'errors.fortify.mcp.operation_not_implemented',
      'errorMessage'=>"Operation {$operation} is not implemented on this server.",'messageVars'=>[$operation],
      'numericErrorCode'=>0,'originatingService'=>'fortify-alpha','intent'=>'prod'],501);
    $pdo->beginTransaction();
    try {
        $profile=profile_get($pdo,$user['account_id'],$profileId);
        if(!$profile) { $pdo->rollBack(); json_response(['error'=>'profile_id_not_found'],404); }
        $base=(int)($profile['rvn']??0); $changes=[]; $body=$body??[];
        if($operation==='MarkItemSeen') {
            $ids=$body['itemIds']??null;
            if(!is_array($ids)) { $pdo->rollBack(); json_response(['error'=>'missing_item_ids'],400); }
            foreach($ids as $id) if(is_string($id) && isset($profile['items'][$id]['attributes'])) {
                mcp_item_change($profile,$id,'item_seen',true,$changes);
                mcp_item_change($profile,$id,'bItemSeen',1,$changes);
            }
        } elseif($operation==='SetDefaultHero') {
            $id=$body['defaultHeroId']??'';
            if(!is_string($id)||!str_starts_with((string)($profile['items'][$id]['templateId']??''),'Hero.')) {
                $pdo->rollBack(); json_response(['error'=>'invalid_hero_id'],400);
            }
            mcp_stat_change($profile,'defaultHeroId',$id,$changes);
        } elseif($operation==='SetHomebaseMeta') {
            mcp_stat_change($profile,'homebase',[
              'townName'=>is_string($body['townName']??null)?substr($body['townName'],0,64):'Homebase',
              'flagPattern'=>max(0,(int)($body['flagPattern']??0)),
              'flagColor'=>max(0,(int)($body['flagColor']??0))
            ],$changes);
        }
        if($changes) profile_save($pdo,$profile);
        $pdo->commit();
        $revision=(int)($profile['rvn']??$base);
        if((int)($_GET['rvn']??-1)!==$base) $changes=[['changeType'=>'fullProfileUpdate','profile'=>$profile]];
        json_response(['profileRevision'=>$revision,'profileId'=>$profileId,'profileChangesBaseRevision'=>$base,
          'profileChanges'=>$changes,'profileCommandRevision'=>(int)($profile['commandRevision']??0),
          'serverTime'=>gmdate('c'),'responseVersion'=>1]);
    } catch(Throwable $e) {
        if($pdo->inTransaction()) $pdo->rollBack();
        json_response(['error'=>'internal_server_error'],500);
    }
}
