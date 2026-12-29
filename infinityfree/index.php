<?php
declare(strict_types=1);
require __DIR__ . '/src/bootstrap.php';
require_once __DIR__ . '/src/profiles.php';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$body = request_json();

if ($method === 'GET' && $path === '/health') json_response(['status'=>'ok','edition'=>'infinityfree','api'=>'http']);
if ($method === 'POST' && $path === '/account/api/oauth/token') {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    $parts = explode(' ', $auth, 2);
    $decoded = isset($parts[1]) ? base64_decode($parts[1], true) : false;
    $clientId = is_string($decoded) ? explode(':', $decoded, 2)[0] : '';
    if ($parts[0] !== 'Basic' || $clientId === '') json_response(['error'=>'invalid_client'], 400);
    $grant = $body['grant_type'] ?? '';
    if ($grant === 'client_credentials') {
        $token = jwt_create(['clid'=>$clientId,'am'=>$grant,'t'=>'s','ic'=>true,'jti'=>bin2hex(random_bytes(16))], $config['jwt_secret'], (int)$config['client_token_hours']*3600);
        $wrapped='eg1~'.$token; $exp=time()+(int)$config['client_token_hours']*3600;
        save_token($pdo,$wrapped,'client',hash('sha256',$_SERVER['REMOTE_ADDR'] ?? ''),$exp);
        json_response(['access_token'=>$wrapped,'expires_in'=>$exp-time(),'expires_at'=>gmdate('c',$exp),'token_type'=>'bearer','client_id'=>$clientId,'internal_client'=>true,'client_service'=>'fortnite']);
    }
    if ($grant !== 'password') json_response(['error'=>'invalid_request'],400);
    $email=(string)($body['username'] ?? ''); $password=(string)($body['password'] ?? '');
    if ($email==='' || $password==='') json_response(['error'=>'invalid_request'],400);
    $username=explode('@',$email)[0];
    if (!preg_match('/^[A-Za-z0-9_.-]{1,64}$/',$username) || strlen($password)>200) json_response(['error'=>'invalid_request'],400);
    $q=$pdo->prepare('SELECT account_id,username,password_hash,is_dedicated FROM users WHERE username=?'); $q->execute([$username]); $user=$q->fetch();
    if (!$user) {
        $accountId=bin2hex(random_bytes(16));
        try {
            $q=$pdo->prepare('INSERT INTO users (account_id,username,password_hash) VALUES (?,?,?)');
            $q->execute([$accountId,$username,password_hash($password,PASSWORD_BCRYPT)]);
        } catch (PDOException $e) { json_response(['error'=>'account_creation_failed'],409); }
        $user=['account_id'=>$accountId,'username'=>$username,'password_hash'=>password_hash($password,PASSWORD_BCRYPT),'is_dedicated'=>0];
        profile_create($pdo,$accountId,'profile0',false);
        profile_create($pdo,$accountId,'theater0',false);
    } elseif (!password_verify($password,$user['password_hash'])) json_response(['error'=>'invalid_auth'],401);
    $accountId=$user['account_id'];
    delete_owner_tokens($pdo,'access',$accountId); delete_owner_tokens($pdo,'refresh',$accountId);
    $device=bin2hex(random_bytes(16));
    $accessExp=time()+(int)$config['access_token_hours']*3600;
    $refreshExp=time()+(int)$config['refresh_token_hours']*3600;
    $access='eg1~'.jwt_create(['sub'=>$accountId,'dn'=>$username,'clid'=>$clientId,'am'=>'password','dvid'=>$device,'jti'=>bin2hex(random_bytes(16))],$config['jwt_secret'],$accessExp-time());
    $refresh='eg1~'.jwt_create(['sub'=>$accountId,'clid'=>$clientId,'am'=>'password','dvid'=>$device],$config['jwt_secret'],$refreshExp-time());
    save_token($pdo,$access,'access',$accountId,$accessExp); save_token($pdo,$refresh,'refresh',$accountId,$refreshExp);
    json_response(['access_token'=>$access,'expires_in'=>$accessExp-time(),'expires_at'=>gmdate('c',$accessExp),'token_type'=>'bearer','refresh_token'=>$refresh,'refresh_expires'=>$refreshExp-time(),'refresh_expires_at'=>gmdate('c',$refreshExp),'account_id'=>$accountId,'client_id'=>$clientId,'internal_client'=>true,'client_service'=>'fortnite','displayName'=>$username,'app'=>'fortnite','in_app_id'=>$accountId,'device_id'=>$device]);
}
if ($method === 'GET' && $path === '/account/api/oauth/verify') {
    $token=bearer_token();
    if (!$token) json_response(['error'=>'invalid_token'],401);
    $claims=jwt_read(substr($token,4),$config['jwt_secret']);
    $q=$pdo->prepare('SELECT token_type,identifier,UNIX_TIMESTAMP(expires_at) AS expires FROM auth_tokens WHERE token_hash=?');
    $q->execute([hash('sha256',$token)]); $record=$q->fetch();
    if (!$claims || !$record || (int)$record['expires']<=time()) json_response(['error'=>'invalid_token'],401);
    $result=['token'=>$token,'token_type'=>'bearer','client_id'=>$claims['clid'] ?? null,'internal_client'=>true,'client_service'=>'fortnite','expires_in'=>(int)$record['expires']-time(),'expires_at'=>gmdate('c',(int)$record['expires']),'auth_method'=>$claims['am'] ?? null,'app'=>'fortnite','device_id'=>$claims['dvid'] ?? null];
    if (in_array($record['token_type'],['access','refresh'],true)) {
        $q=$pdo->prepare('SELECT account_id,username FROM users WHERE account_id=?'); $q->execute([$record['identifier']]); $u=$q->fetch();
        if ($u) { $result['account_id']=$u['account_id']; $result['display_name']=$u['username']; $result['in_app_id']=$u['account_id']; }
    }
    json_response($result);
}
if ($method === 'DELETE' && ($path === '/account/api/oauth/sessions/kill' || preg_match('#^/account/api/oauth/sessions/kill/.+$#',$path))) { http_response_code(204); exit; }
if ($method === 'GET' && preg_match('#^/account/api/accounts/([a-f0-9]{32})/metadata$#i',$path)) json_response(['authorizedClientIDs'=>'34a02cf8f4414e29b15921876da36f9a:daafbccc737745039dffe53d94fc76cf','FGOnboarded'=>true]);
if ($method === 'GET' && preg_match('#^/account/api/accounts/([a-f0-9]{32})/externalAuths$#i',$path)) json_response([]);
require __DIR__ . '/src/profile_routes.php';
require __DIR__ . '/src/mcp_routes.php';
json_response(['error'=>'Not Found','port_status'=>'endpoint_not_ported'],404);
