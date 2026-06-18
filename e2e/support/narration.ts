/// <reference types="cypress" />

import {
  NARRATION_BEATS,
  type NarrationBeatId,
  narrationOggPath,
} from "./tutorialDemo.ts";

declare global {
  namespace Cypress {
    interface Chainable {
      /** Play a pre-rendered Opus narration clip and wait until it finishes. */
      narrate(beatId: NarrationBeatId): Chainable<void>;
    }
  }
}

const NARRATE_TIMEOUT_MS = 120_000;

function playNarrationInWindow(
  win: Cypress.AUTWindow,
  b64: string,
  beatId: string,
  oggPath: string,
): Cypress.Promise<void> {
  return new Cypress.Promise<void>((resolve, reject) => {
    const audio = new win.Audio(`data:audio/ogg;base64,${b64}`);
    const timer = win.setTimeout(() => {
      reject(new Error(`narrate(${beatId}) timed out after ${NARRATE_TIMEOUT_MS}ms`));
    }, NARRATE_TIMEOUT_MS);

    const cleanup = (): void => {
      win.clearTimeout(timer);
    };

    audio.addEventListener("ended", () => {
      cleanup();
      resolve();
    });
    audio.addEventListener("error", () => {
      cleanup();
      reject(new Error(`narrate(${beatId}): browser failed to decode/play ${oggPath}`));
    });

    void audio.play().catch((err: unknown) => {
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    });
  });
}

Cypress.Commands.add("narrate", (beatId: NarrationBeatId) => {
  const index = NARRATION_BEATS.findIndex((b) => b.id === beatId);
  if (index < 0) {
    throw new Error(`Unknown narration beat: ${beatId}`);
  }
  const beat = NARRATION_BEATS[index]!;
  const oggPath = narrationOggPath(beat, index);

  cy.readFile(oggPath, "base64", { timeout: 10_000 }).then((fileB64) => {
    cy.window({ log: false }).then((win) => {
      cy.wrap(playNarrationInWindow(win, fileB64, beatId, oggPath), {
        timeout: NARRATE_TIMEOUT_MS,
      });
    });
  });
});

export {};
