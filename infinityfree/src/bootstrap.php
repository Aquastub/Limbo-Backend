<?php
declare(strict_types=1);

$configPath = dirname(__DIR__) . '/config.php';
if (!is_file($configPath)) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'server_configuration_missing']);
    exit;
}
$config = require $configPath;
$dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', $config['db']['host'], $config['db']['name'], $config['db']['charset'] ?? 'utf8mb4');
$pdo = new PDO($dsn, $config['db']['user'], $config['db']['pass'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);
date_default_timezone_set('UTC');

function json_response(array $data, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
function request_json(): array {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw ?: '', true);
    if (is_array($data)) return $data;
    return $_POST;
}
function bearer_token(): ?string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/^bearer\\s+(eg1~.+)$/i', $header, $m)) return null;
    return $m[1];
}
function base64url_encode(string $value): string {
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}
function jwt_create(array $claims, string $secret, int $ttl): string {
    $now = time();
    $claims['iat'] = $now;
    $claims['exp'] = $now + $ttl;
    $head = base64url_encode(json_encode(['typ'=>'JWT','alg'=>'HS256']));
    $body = base64url_encode(json_encode($claims, JSON_UNESCAPED_SLASHES));
    $sig = base64url_encode(hash_hmac('sha256', "$head.$body", $secret, true));
    return "$head.$body.$sig";
}
function jwt_read(string $token, string $secret): ?array {
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;
    [$head,$body,$sig] = $parts;
    $expected = base64url_encode(hash_hmac('sha256', "$head.$body", $secret, true));
    if (!hash_equals($expected, $sig)) return null;
    $claims = json_decode(base64_decode(strtr($body, '-_', '+/')), true);
    if (!is_array($claims) || (int)($claims['exp'] ?? 0) <= time()) return null;
    return $claims;
}
function save_token(PDO $pdo, string $token, string $type, string $identifier, int $expires): void {
    $q = $pdo->prepare('INSERT INTO auth_tokens (token_hash,token_type,identifier,expires_at) VALUES (?,?,?,FROM_UNIXTIME(?))');
    $q->execute([hash('sha256', $token), $type, $identifier, $expires]);
}
function delete_owner_tokens(PDO $pdo, string $type, string $identifier): void {
    $q=$pdo->prepare('DELETE FROM auth_tokens WHERE token_type=? AND identifier=?'); $q->execute([$type,$identifier]);
}
function authenticate(PDO $pdo, array $config): ?array {
    $token = bearer_token();
    if (!$token) return null;
    $claims = jwt_read(substr($token, 4), $config['jwt_secret']);
    if (!$claims) return null;
    $q=$pdo->prepare('SELECT token_type,identifier FROM auth_tokens WHERE token_hash=? AND expires_at>UTC_TIMESTAMP()');
    $q->execute([hash('sha256',$token)]); $record=$q->fetch();
    if (!$record || !in_array($record['token_type'], ['access','refresh'], true)) return null;
    $q=$pdo->prepare('SELECT account_id,username,is_dedicated FROM users WHERE account_id=?');
    $q->execute([$record['identifier']]); $user=$q->fetch();
    return $user ?: null;
}
