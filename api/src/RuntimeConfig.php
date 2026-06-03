<?php

declare(strict_types=1);

namespace App;

/**
 * Loads build-time generated PHP config for shared hosts without OS environment injection.
 *
 * File: {apiRoot}/runtime-config/config.runtime.php — must return array<string, string>.
 * Real host env vars take precedence when already set.
 */
final class RuntimeConfig
{
    private const RELATIVE_PATH = 'runtime-config/config.runtime.php';

    public static function load(string $apiRoot): void
    {
        $file = rtrim($apiRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . self::RELATIVE_PATH;
        if (! is_readable($file)) {
            return;
        }

        /** @var mixed $vars */
        $vars = require $file;
        if (! is_array($vars)) {
            throw new \RuntimeException('Runtime config must return an array: ' . $file);
        }

        foreach ($vars as $name => $value) {
            if (! is_string($name) || $name === '') {
                continue;
            }
            if (! is_string($value) && ! is_int($value) && ! is_float($value) && ! is_bool($value)) {
                continue;
            }

            $existing = getenv($name);
            if ($existing !== false && $existing !== '') {
                continue;
            }

            $stringValue = is_bool($value) ? ($value ? '1' : '0') : (string) $value;
            putenv($name . '=' . $stringValue);
            $_ENV[$name] = $stringValue;
            $_SERVER[$name] = $stringValue;
        }
    }
}
