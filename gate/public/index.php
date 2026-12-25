<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Cache-Control: private, no-store, max-age=0, must-revalidate');
header('Vary: Cookie');
header('Pragma: no-cache');
header('X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');
header('Cross-Origin-Resource-Policy: same-origin');
header("Content-Security-Policy: default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('Content-Type: text/plain; charset=utf-8');
set_exception_handler(static function(Throwable $e): void {
    http_response_code(503);
    error_log('DemoVeil: '.$e->getMessage());
    exit('Preview unavailable. Ask the owner to check the private folder and PHP error log.');
});
if (!in_array(strtolower((string)($_SERVER['HTTPS'] ?? '')), ['on','1'], true)) {
    http_response_code(403);
    exit('Open this preview over HTTPS.');
}
// Set this to an absolute path if the private folder is elsewhere.
$private = dirname(__DIR__).'/guard-private';
$base = realpath($private);
$web = realpath($_SERVER['DOCUMENT_ROOT']);
if (!$web || !$base || str_starts_with($base.DIRECTORY_SEPARATOR, $web.DIRECTORY_SEPARATOR)
    || !is_file($base.'/guard.php')) {
    http_response_code(503);
    exit('Preview not configured. Check the private folder location.');
}
require $base.'/guard.php';
