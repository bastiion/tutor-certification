#!/usr/bin/env bun
/**
 * Writes runtime-config/config.runtime.php from environment variables.
 * Used inside the static-distribution Docker build (env from --env-file).
 */

import { mkdir, writeFile } from "fs/promises";
import path from "path";

const RUNTIME_KEYS = [
  "APP_VERSION",
  "SERVER_BOX_KEYPAIR_BASE64",
  "TOKEN_HMAC_KEY_BASE64",
  "TUTOR_API_TOKEN",
  "TUTOR_EMAIL",
  "PUBLIC_BASE_URL",
  "CORS_ALLOWED_ORIGINS",
  "SMTP_HOST",
  "SMTP_PORT",
  "MAIL_FROM_ADDRESS",
  "SMTP_SECURE",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "API_SQLITE_PATH",
] as const;

const REQUIRED_KEYS = [
  "SERVER_BOX_KEYPAIR_BASE64",
  "TOKEN_HMAC_KEY_BASE64",
  "TUTOR_API_TOKEN",
  "TUTOR_EMAIL",
  "PUBLIC_BASE_URL",
  "SMTP_HOST",
  "SMTP_PORT",
  "MAIL_FROM_ADDRESS",
] as const;

function phpString(value: string): string {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

function usage(): never {
  console.error("Usage: bun generate-runtime-config.ts <output.php>");
  process.exit(1);
}

const outArg = process.argv[2];
if (!outArg || process.argv.includes("--help") || process.argv.includes("-h")) {
  usage();
}

const outFile = path.resolve(outArg);
const values: Record<string, string> = {};

for (const key of RUNTIME_KEYS) {
  const raw = process.env[key];
  if (raw === undefined || raw === "") {
    if (key === "API_SQLITE_PATH") {
      values[key] = "storage/certs.sqlite";
    }
    continue;
  }
  values[key] = raw;
}

if (!values.API_SQLITE_PATH) {
  values.API_SQLITE_PATH = "storage/certs.sqlite";
}

const missing = REQUIRED_KEYS.filter((key) => !values[key]);
if (missing.length > 0) {
  console.error("Missing required environment variables:");
  for (const key of missing) {
    console.error(`  - ${key}`);
  }
  console.error("\nCopy deploy/static-distribution/.env.example to .env and fill in values.");
  process.exit(1);
}

const lines = [
  "<?php",
  "",
  "declare(strict_types=1);",
  "",
  "/**",
  " * Generated at build time — do not edit on the server unless you know what you are doing.",
  " * Loaded by App\\RuntimeConfig before the API bootstrap.",
  " */",
  "return [",
];

for (const key of RUNTIME_KEYS) {
  const value = values[key];
  if (value !== undefined) {
    lines.push(`    ${phpString(key)} => ${phpString(value)},`);
  }
}

lines.push("];", "");

await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, lines.join("\n"), "utf8");
console.log(`Wrote ${outFile}`);
