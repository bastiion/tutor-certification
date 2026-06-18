<?php

declare(strict_types=1);

namespace App\Db;

use PDO;
use PDOException;

/**
 * Ensures SQLite schema exists (idempotent).
 */
final class Bootstrap
{
    private const SCHEMA_RELATIVE = 'db/schema.sql';

    public function __construct(
        private readonly string $apiRoot,
    ) {}

    public function databasePath(): string
    {
        $override = getenv('API_SQLITE_PATH');
        if (is_string($override) && $override !== '') {
            return $this->resolvePath($override);
        }

        return $this->apiRoot . '/db/certs.sqlite';
    }

    /**
     * @param non-empty-string $path
     *
     * @return non-empty-string
     */
    private function resolvePath(string $path): string
    {
        if ($path[0] === '/' || preg_match('#^[A-Za-z]:\\\\#', $path) === 1) {
            return $path;
        }

        return $this->apiRoot . '/' . $path;
    }

    /**
     * Opens PDO to file SQLite, creates parent directory and applies schema if needed.
     */
    public function createPdo(): PDO
    {
        $path = $this->databasePath();
        $dbDir = dirname($path);
        if (! is_dir($dbDir)) {
            if (! mkdir($dbDir, 0o775, true) && ! is_dir($dbDir)) {
                throw new \RuntimeException('Cannot create database directory: ' . $dbDir);
            }
        }
        $dsn = 'sqlite:' . $path;

        try {
            $pdo = new PDO($dsn, options: [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
        } catch (PDOException $e) {
            throw new \RuntimeException('SQLite connection failed: ' . $e->getMessage(), 0, $e);
        }

        $schemaFile = $this->apiRoot . '/' . self::SCHEMA_RELATIVE;
        if (! is_readable($schemaFile)) {
            throw new \RuntimeException('Schema file not readable: ' . $schemaFile);
        }

        $sql = file_get_contents($schemaFile);
        if ($sql === false || $sql === '') {
            throw new \RuntimeException('Schema file empty: ' . $schemaFile);
        }

        $pdo->exec($sql);

        $this->ensureColumn($pdo, 'sessions', 'additional_text', "TEXT NOT NULL DEFAULT ''");
        $this->ensureColumn($pdo, 'sessions', 'logo_base64', "TEXT NOT NULL DEFAULT ''");

        return $pdo;
    }

    private function ensureColumn(PDO $pdo, string $table, string $column, string $definition): void
    {
        $stmt = $pdo->query('PRAGMA table_info(' . $table . ')');
        if ($stmt === false) {
            throw new \RuntimeException('Cannot inspect table schema: ' . $table);
        }

        while (($row = $stmt->fetch(PDO::FETCH_ASSOC)) !== false) {
            if (! is_array($row)) {
                continue;
            }

            $colName = $row['name'] ?? null;
            if ($colName === $column) {
                return;
            }
        }

        $pdo->exec('ALTER TABLE ' . $table . ' ADD COLUMN ' . $column . ' ' . $definition);
    }
}
