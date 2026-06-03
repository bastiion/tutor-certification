<?php

declare(strict_types=1);

use App\Http\SlimApplicationFactory;
use App\RuntimeConfig;

// Supports two layouts:
//   Docker: index.php lives in api/public/, vendor/ is in api/ (parent dir)
//   Static dist: index.php copied to docroot, vendor/ is a sibling
$apiRoot = is_dir(__DIR__ . '/vendor') ? __DIR__ : dirname(__DIR__);

require $apiRoot . '/vendor/autoload.php';

RuntimeConfig::load($apiRoot);

// Apache CGI strips the Authorization header; mod_rewrite re-exposes it as
// REDIRECT_HTTP_AUTHORIZATION (with REDIRECT_ prefix). Restore it so that
// Slim's PSR-7 layer sees it as a normal HTTP_AUTHORIZATION server var.
if (
    !isset($_SERVER['HTTP_AUTHORIZATION'])
    && isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])
    && $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] !== ''
) {
    $_SERVER['HTTP_AUTHORIZATION'] = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
}

$app = SlimApplicationFactory::fromApiRoot($apiRoot);

// Derive base path from the physical location of index.php relative to the
// document root — this is safe under rewrites because SCRIPT_FILENAME always
// points to the real file, not the rewritten URI.
$docRoot = rtrim($_SERVER['DOCUMENT_ROOT'] ?? '', '/');
$scriptFile = $_SERVER['SCRIPT_FILENAME'] ?? __FILE__;
$scriptDir = dirname($scriptFile);
if ($docRoot !== '' && $scriptDir !== $docRoot) {
    $basePath = substr($scriptDir, strlen($docRoot));
    if ($basePath !== '' && $basePath !== '/') {
        $app->setBasePath($basePath);
    }
}

$app->run();
