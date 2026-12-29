<?php
declare(strict_types=1);
require_once __DIR__.'/profiles.php';

if ($method==='POST' && preg_match('#^/fortnite/api/game/v2/profile/([a-f0-9]{32})/client/QueryProfile$#i',$path,$m)) {
    $user=authenticate($pdo,$config); if(!$user) json_response(['error'=>'invalid_token'],401);
    $accountId=$user['account_id']; $profileId=(string)($_GET['profileId']??'');
    if($profileId==='') json_response(['error'=>'invalid_profile_id'],400);
    if($m[1]!==$accountId) json_response(['error'=>'no_access'],403);
    $profile=profile_get($pdo,$accountId,$profileId);
    if(!$profile) json_response(['error'=>'profile_id_not_found'],404);
    $base=(int)($profile['rvn']??1);
    $response=profile_response($profile);
    $requested=(int)($_GET['rvn']??-1);
    if($requested!==$base) $response['profileChanges']=[['changeType'=>'fullProfileUpdate','profile'=>$profile]];
    json_response($response);
}
if ($method==='GET' && preg_match('#^/fortnite/api/game/v2/homebase/([a-f0-9]{32})$#i',$path,$m)) {
    $user=authenticate($pdo,$config); if(!$user) json_response(['error'=>'invalid_token'],401);
    if($m[1]!==$user['account_id']) json_response(['error'=>'no_access'],403);
    $profile=profile_get($pdo,$user['account_id'],'profile0');
    if(!$profile) json_response(['error'=>'profile not found'],404);
    $items=$profile['items']??[]; $response=[
        'townProperties'=>$profile['stats']['attributes']['homebase']??['townName'=>'Homebase','flagPattern'=>0,'flagColor'=>0],
        'extraHeroSlots'=>[],'level'=>$profile['stats']['attributes']['level']??1,'levelXp'=>$profile['stats']['attributes']['xp']??0,
        'buildings'=>[],'workers'=>[],'heroes'=>[],'schematics'=>[]
    ];
    foreach($items as $id=>$item) {
        $template=$item['templateId']??'';
        foreach(['MyFortBuilding'=>'buildings','Worker'=>'workers','Hero'=>'heroes','Schematic'=>'schematics'] as $prefix=>$bucket) {
            if(str_starts_with($template,$prefix.'.') && (($_GET[strtolower($bucket)]??'true')!=='false')) $response[$bucket][$id]=$item;
        }
    }
    json_response($response);
}
