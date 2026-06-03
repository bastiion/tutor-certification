<?php

declare(strict_types=1);

use App\Http\SlimApplicationFactory;
use App\RuntimeConfig;

require __DIR__ . '/../vendor/autoload.php';

$apiRoot = is_dir(__DIR__ . '/vendor') ? __DIR__ : dirname(__DIR__);

RuntimeConfig::load($apiRoot);

$app = SlimApplicationFactory::fromApiRoot($apiRoot);

$scriptDir = dirname($_SERVER['SCRIPT_NAME'] ?? '/index.php');
if ($scriptDir !== '/' && $scriptDir !== '') {
    $app->setBasePath($scriptDir);
}

$app->run();
