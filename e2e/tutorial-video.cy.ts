/// <reference types="cypress" />

/**
 * Narrated tutorial walkthrough (local Compose stack).
 *
 * Run interactively for screen recording:
 *   nix develop -c bun run cypress:tutorial:open
 * Then pick Chrome and execute this spec.
 *
 * Skipped in normal CI / cypress runs (excluded via specPattern in cypress.config.mjs).
 * Start only via: nix develop -c bun run cypress:tutorial:open
 */

import type { MintSessionCredentialResult } from "./support/tasks/apiCryptoTasks";
import {
  primeSessionStorage,
  setGermanLocale,
} from "./support/docDemo";
import { jsonLowerIncludesEmail, mailpitBaseUrl, waitForMailpitSubject } from "./support/mailpit";
import { TUTORIAL_DEMO } from "./support/tutorialDemo";

/** Brief pause after visible actions so screen recordings breathe. */
const PAUSE_MS = 600;
const MAILPIT_ORIGIN = "http://localhost:8025";

describe("tutorial-video — narrated walkthrough", () => {
  let bearer: string;
  let pack: MintSessionCredentialResult;

  before(function () {
    bearer = Cypress.env("TUTOR_API_TOKEN") as string;
    expect(bearer, "TUTOR_API_TOKEN from docker/php/dev.env").to.be.a("string").and.not.be.empty;

    cy.request("DELETE", `${mailpitBaseUrl()}/api/v1/messages`).then((res) => {
      expect(res.status).to.be.oneOf([200, 204]);
    });

    cy.task<MintSessionCredentialResult>("mintSessionCredential", {
      validUntilOffsetSeconds: TUTORIAL_DEMO.validUntilOffsetDays * 86400,
    }).then((_pack) => {
      pack = _pack;
    });
  });

  it("creates a course and issues a certificate with narration", () => {
    cy.visit("/tutor/sessions/new", {
      onBeforeLoad(win) {
        setGermanLocale(win);
        primeSessionStorage(win, { bearer, masterSeedBase64Url: pack.masterSeedBase64Url });
      },
    });

    cy.get("[data-cy=server-key-status]", { timeout: 15_000 }).should("contain.text", "ok");
    cy.get("[data-cy=session-form-enabled]", { timeout: 10_000 }).should("exist");

    cy.narrate("intro");
    cy.wait(PAUSE_MS);

    cy.narrate("title");
    cy.get("[data-cy=session-course-title]").clear().type(TUTORIAL_DEMO.courseTitle);
    cy.wait(PAUSE_MS);

    cy.narrate("institute");
    cy.get("[data-cy=session-institute]").clear().type(TUTORIAL_DEMO.instituteName);
    cy.get("[data-cy=session-description-editor] .ProseMirror")
      .click()
      .type(TUTORIAL_DEMO.courseDescription);
    cy.get("[data-cy=session-tutor-email-input]").clear().type(TUTORIAL_DEMO.tutorEmail);
    cy.wait(PAUSE_MS);

    cy.narrate("logo");
    cy.get("[data-cy=session-logo-upload]").selectFile("e2e/fixtures/logo.png", { force: true });
    cy.get("[data-cy=session-logo-preview]", { timeout: 10_000 }).should("be.visible");
    cy.wait(PAUSE_MS);

    cy.narrate("submit");
    cy.get("[data-cy=session-submit]").should("not.be.disabled").click();
    cy.get("[data-cy=session-result]", { timeout: 20_000 }).should("be.visible");
    cy.wait(PAUSE_MS);

    cy.narrate("enroll-link");
    cy.get("[data-cy=session-enroll-url]")
      .invoke("text")
      .then((urlText) => urlText.trim())
      .should("match", /\/enroll\//)
      .as("enrollUrl");
    cy.wait(PAUSE_MS);

    cy.narrate("participant");
    cy.get<string>("@enrollUrl").then((url) => {
      cy.visit(url, {
        onBeforeLoad(win) {
          setGermanLocale(win);
        },
      });
      cy.get("[data-cy=name-input]", { timeout: 10_000 }).should("be.visible");
      cy.wait(PAUSE_MS);

      cy.narrate("certificate");
      cy.get("[data-cy=name-input]").type(TUTORIAL_DEMO.participantName);
      cy.get("[data-cy=email-input]").type(TUTORIAL_DEMO.participantEmail);
      cy.get("[data-cy=submit]").click();

      cy.get("[data-cy=certificate-name]", { timeout: 20_000 }).should(
        "contain.text",
        TUTORIAL_DEMO.participantName,
      );
      cy.get("[data-cy=pdf-mail-hint]", { timeout: 15_000 })
        .should("be.visible")
        .and("contain.text", TUTORIAL_DEMO.participantEmail);
      cy.get("[data-cy=certificate-qr] svg", { timeout: 10_000 }).should("exist");
      cy.wait(PAUSE_MS);

      const participantSubject = `Ihre Teilnahmebescheinigung — ${TUTORIAL_DEMO.courseTitle}`;
      waitForMailpitSubject(participantSubject);

      cy.request("GET", `${mailpitBaseUrl()}/api/v1/messages`).then((listRes) => {
        expect(listRes.status).to.eq(200);
        const messages = (
          listRes.body as { messages?: Array<{ ID: string; Subject?: string; To?: unknown }> }
        ).messages ?? [];
        const participantHit = messages.find(
          (m) =>
            m.Subject === participantSubject &&
            jsonLowerIncludesEmail(m.To, TUTORIAL_DEMO.participantEmail),
        );
        expect(participantHit, "participant Mailpit message").to.exist;

        cy.request("GET", `${mailpitBaseUrl()}/api/v1/message/${participantHit!.ID}`).then(
          (detailRes) => {
            expect(detailRes.status).to.eq(200);
            const detail = detailRes.body as {
              Attachments?: Array<{ FileName?: string; PartID?: string }>;
            };
            const pdfPart = (detail.Attachments ?? []).find(
              (a) => typeof a.FileName === "string" && /\.bescheinigung\.pdf$/i.test(a.FileName),
            );
            expect(pdfPart, "PDF attachment").to.exist;

            const messageId = participantHit!.ID;
            const partId = pdfPart!.PartID!;
            const pdfFileName = pdfPart!.FileName!;

            cy.narrate("mailpit-inbox");
            cy.origin(
              MAILPIT_ORIGIN,
              { args: { participantEmail: TUTORIAL_DEMO.participantEmail, pauseMs: PAUSE_MS } },
              ({ participantEmail, pauseMs }) => {
                cy.visit("/");
                cy.contains(participantEmail, { timeout: 15_000 }).should("be.visible");
                cy.contains("Ihre Teilnahmebescheinigung", { timeout: 15_000 }).should("be.visible");
                cy.wait(pauseMs);
              },
            );

            cy.narrate("mail-open");
            cy.origin(
              MAILPIT_ORIGIN,
              {
                args: {
                  messageId,
                  participantEmail: TUTORIAL_DEMO.participantEmail,
                  participantName: TUTORIAL_DEMO.participantName,
                  pdfFileName,
                  pauseMs: PAUSE_MS,
                },
              },
              ({ messageId, participantEmail, participantName, pdfFileName, pauseMs }) => {
                cy.visit(`/view/${messageId}`);
                cy.contains(participantEmail, { timeout: 15_000 }).should("be.visible");
                cy.contains(participantName).should("be.visible");
                cy.contains("button", /^Download$/).click();
                cy.contains("a", pdfFileName).should("be.visible");
                cy.wait(pauseMs);
              },
            );

            cy.narrate("mail-pdf");
            cy.origin(
              MAILPIT_ORIGIN,
              {
                args: {
                  messageId,
                  partId,
                  participantName: TUTORIAL_DEMO.participantName,
                  pauseMs: PAUSE_MS,
                },
              },
              ({ messageId, partId, participantName, pauseMs }) => {
                cy.visit(`/api/v1/message/${messageId}/part/${partId}`, { timeout: 15_000 });
                cy.title({ timeout: 15_000 }).should("contain", participantName);
                cy.wait(pauseMs);
              },
            );

            cy.narrate("outro");
            cy.wait(PAUSE_MS);
          },
        );
      });
    });
  });
});
