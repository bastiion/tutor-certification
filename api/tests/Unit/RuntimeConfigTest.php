<?php

declare(strict_types=1);

use App\RuntimeConfig;

describe('RuntimeConfig', function (): void {
    test('loads values from config.runtime.php when env is unset', function (): void {
        $root = sys_get_temp_dir() . '/runtime-config-' . bin2hex(random_bytes(4));
        $configDir = $root . '/runtime-config';
        mkdir($configDir, 0o775, true);

        $varName = 'API_RUNTIME_CFG_TEST_' . bin2hex(random_bytes(4));
        file_put_contents(
            $configDir . '/config.runtime.php',
            '<?php return ["' . $varName . '" => "from-file"];',
        );

        try {
            RuntimeConfig::load($root);
            expect(getenv($varName))->toBe('from-file');
        } finally {
            putenv($varName);
            unset($_ENV[$varName], $_SERVER[$varName]);
            @unlink($configDir . '/config.runtime.php');
            @rmdir($configDir);
            @rmdir($root);
        }
    });

    test('does not override existing environment variables', function (): void {
        $root = sys_get_temp_dir() . '/runtime-config-skip-' . bin2hex(random_bytes(4));
        $configDir = $root . '/runtime-config';
        mkdir($configDir, 0o775, true);

        $varName = 'API_RUNTIME_CFG_SKIP_' . bin2hex(random_bytes(4));
        putenv($varName . '=from-env');
        $_ENV[$varName] = 'from-env';
        $_SERVER[$varName] = 'from-env';

        file_put_contents(
            $configDir . '/config.runtime.php',
            '<?php return ["' . $varName . '" => "from-file"];',
        );

        try {
            RuntimeConfig::load($root);
            expect(getenv($varName))->toBe('from-env');
        } finally {
            putenv($varName);
            unset($_ENV[$varName], $_SERVER[$varName]);
            @unlink($configDir . '/config.runtime.php');
            @rmdir($configDir);
            @rmdir($root);
        }
    });

    test('no-ops when config file is absent', function (): void {
        $root = sys_get_temp_dir() . '/runtime-config-missing-' . bin2hex(random_bytes(4));
        mkdir($root, 0o775, true);

        try {
            RuntimeConfig::load($root);
            expect(true)->toBeTrue();
        } finally {
            @rmdir($root);
        }
    });
});
