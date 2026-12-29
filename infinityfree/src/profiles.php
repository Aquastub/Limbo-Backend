<?php
declare(strict_types=1);
require_once __DIR__.'/starter.php';

function profile_defaults(string $accountId, string $profileId): array {
    $now=gmdate('Y-m-d\\TH:i:s.000\\Z');
    return [
        'created'=>$now,'updated'=>$now,'accountId'=>$accountId,'profileId'=>$profileId,
        'rvn'=>1,'commandRevision'=>1,'wipeNumber'=>1,'version'=>'v1','notifications'=>0,
        'items'=>[],
        'stats'=>['templateId'=>'profile_v2','attributes'=>[
            'level'=>1,'xp'=>0,'level_info'=>0,'defaultHeroId'=>'',
            'quest_manager'=>['dailyLoginInterval'=>$now,'dailyQuestRerolls'=>1],
            'login_reward'=>['next_level'=>0,'last_claim_time'=>null],
            'gameplay_stats'=>[],
            'daily_rewards'=>['last_claim_time'=>$now,'next_level'=>0],
        ]],
    ];
}
function profile_get(PDO $pdo,string $accountId,string $profileId): ?array {
    $q=$pdo->prepare('SELECT profile_json FROM profiles WHERE account_id=? AND profile_id=?');
    $q->execute([$accountId,$profileId]); $row=$q->fetch();
    if(!$row) return null;
    $data=json_decode($row['profile_json'],true);
    return is_array($data)?$data:null;
}
function profile_create(PDO $pdo,string $accountId,string $profileId,bool $dedicated=false): array {
    $profile=profile_defaults($accountId,$profileId);
    if($profileId==='profile0') seed_starter_profile($profile,$dedicated);
    $q=$pdo->prepare('INSERT INTO profiles (account_id,profile_id,rvn,command_revision,profile_json) VALUES (?,?,?,?,?)');
    $q->execute([$accountId,$profileId,1,1,json_encode($profile,JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE)]);
    return $profile;
}
function profile_save(PDO $pdo,array &$profile): void {
    $profile['rvn']=(int)($profile['rvn']??1)+1;
    $profile['commandRevision']=(int)($profile['commandRevision']??1)+1;
    $profile['updated']=gmdate('Y-m-d\\TH:i:s.000\\Z');
    $q=$pdo->prepare('UPDATE profiles SET rvn=?,command_revision=?,profile_json=? WHERE account_id=? AND profile_id=?');
    $q->execute([$profile['rvn'],$profile['commandRevision'],json_encode($profile,JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE),$profile['accountId'],$profile['profileId']]);
}
function profile_response(array $profile): array {
    return ['profileRevision'=>$profile['rvn'],'profileId'=>$profile['profileId'],
        'profileChangesBaseRevision'=>$profile['rvn'],'profileChanges'=>[],
        'profileCommandRevision'=>$profile['commandRevision'],'serverTime'=>gmdate('c'),'responseVersion'=>1];
}
