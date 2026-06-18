import { defineConfig } from "cypress";
import { existsSync, readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  enrollAs,
  mintSessionCredential,
  qrCertPayload as taskQrCertPayload,
  signRevocationDocument,
  writeEnrollmentQrPng as taskWriteEnrollmentQrPng,
} from "./e2e/support/tasks/apiCryptoTasks.bundle.mjs";

const COMPOSE_BASE_URL = "http://localhost:7123";
const DEV_BASE_URL = "http://localhost:3000";

const isDocMode = process.env.CYPRESS_DOC_MODE === "1";
const isTutorialMode = process.env.CYPRESS_TUTORIAL === "1";
const isComposeMode =
  isTutorialMode ||
  process.env.CYPRESS_COMPOSE === "1" ||
  (process.env.CYPRESS_BASE_URL?.includes("7123") ?? false);

/** Load docker/php/dev.env into process.env when not already set (compose / tutorial runs). */
function loadDevEnvIfPresent() {
  const path = join(process.cwd(), "docker/php/dev.env");
  if (!existsSync(path)) {
    return;
  }
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eq);
    const val = trimmed.slice(eq + 1);
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

if (isComposeMode) {
  loadDevEnvIfPresent();
}

const baseUrl =
  process.env.CYPRESS_BASE_URL && process.env.CYPRESS_BASE_URL.trim() !== ""
    ? process.env.CYPRESS_BASE_URL.trim()
    : isComposeMode
      ? COMPOSE_BASE_URL
      : DEV_BASE_URL;

/** Keep in sync with e2e/support/docScreenshot.ts */
const DOC_BROWSER_WIDTH = 1280;
const DOC_BROWSER_MAX_HEIGHT = 2400;

const TUTORIAL_VIEWPORT_WIDTH = 1920;
const TUTORIAL_VIEWPORT_HEIGHT = 1080;

export default defineConfig({
  e2e: {
    baseUrl,
    specPattern: isTutorialMode
      ? "e2e/tutorial-video.cy.ts"
      : ["e2e/**/*.cy.ts", "!e2e/tutorial-video.cy.ts"],
    supportFile: "e2e/support/e2e.ts",
    video: false,
    experimentalOriginDependencies: true,
    ...(isTutorialMode && {
      defaultCommandTimeout: 120_000,
      viewportWidth: TUTORIAL_VIEWPORT_WIDTH,
      viewportHeight: TUTORIAL_VIEWPORT_HEIGHT,
    }),
    ...(isDocMode && {
      viewportWidth: 1280,
      viewportHeight: 800,
      screenshotsFolder: "cypress/screenshots/doc",
    }),
    env: {
      TUTOR_API_TOKEN: process.env.TUTOR_API_TOKEN ?? "",
      TUTOR_EMAIL: process.env.TUTOR_EMAIL ?? "tutor@example.test",
      TUTORIAL: isTutorialMode ? "1" : "",
    },
    setupNodeEvents(on) {
      on("before:browser:launch", (browser, launchOptions) => {
        if (isDocMode && browser.name === "electron") {
          launchOptions.preferences.width = DOC_BROWSER_WIDTH;
          launchOptions.preferences.height = DOC_BROWSER_MAX_HEIGHT;
        }
        if (isTutorialMode && browser.name === "chrome") {
          launchOptions.args.push("--autoplay-policy=no-user-gesture-required");
          launchOptions.args.push(
            `--window-size=${TUTORIAL_VIEWPORT_WIDTH},${TUTORIAL_VIEWPORT_HEIGHT}`,
          );
          launchOptions.args.push("--force-device-scale-factor=1");
        } else if (isComposeMode && browser.name === "chrome") {
          launchOptions.args.push("--autoplay-policy=no-user-gesture-required");
        }
        return launchOptions;
      });

      if (isDocMode) {
        // Headless Electron defaults to 1280×720; cy.viewport alone cannot exceed that for screenshots.
      }

      on("task", {
        mintSessionCredential(opts) {
          return mintSessionCredential(opts ?? {});
        },
        signRevocationDocument(opts) {
          return signRevocationDocument(opts);
        },
        enrollAs(opts) {
          return enrollAs(opts);
        },
        async writeEnrollmentQrPng(opts) {
          await taskWriteEnrollmentQrPng(opts);
          return null;
        },
        qrCertPayload(opts) {
          return Promise.resolve(taskQrCertPayload(opts));
        },
        async assertScreenshotsExist(expectedNames) {
          const dir = isDocMode
            ? join(process.cwd(), "cypress/screenshots/doc/doc-screenshots.cy.ts")
            : join(process.cwd(), "cypress/screenshots/doc-screenshots.cy.ts");
          let files;
          try {
            files = await readdir(dir);
          } catch {
            throw new Error(`Screenshots directory not found: ${dir}`);
          }
          const fileSet = new Set(files.map((f) => f.replace(/\.png$/, "")));
          const missing = expectedNames.filter((n) => !fileSet.has(n));
          if (missing.length > 0) {
            throw new Error(`Missing screenshots: ${missing.join(", ")}`);
          }
          return null;
        },
      });
    },
  },
});
