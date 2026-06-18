/// <reference types="cypress" />

import type { MintSessionCredentialResult } from "./support/tasks/apiCryptoTasks";
import { mailpitBaseUrl, waitForMailpitSubject } from "./support/mailpit";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function jsonLowerIncludesEmail(hay: unknown, email: string): boolean {
  return JSON.stringify(hay ?? [])
    .toLowerCase()
    .includes(email.trim().toLowerCase());
}

function assertPdfMagic(body: Cypress.Response<unknown>["body"]): void {
  const raw =
    typeof body === "string"
      ? body
      : body instanceof ArrayBuffer
        ? new TextDecoder("latin1").decode(body)
        : String(body);
  expect(raw.slice(0, 4), "PDF magic bytes").to.eq("%PDF");
  expect(raw.length, "PDF size").to.be.greaterThan(5000);
}

describe("PDF certificate email (compose stack)", () => {
  it("issues PDF attached to participant email and tutor email", () => {
    const bearer = Cypress.env("TUTOR_API_TOKEN") as string | undefined;
    expect(bearer, "TUTOR_API_TOKEN from docker/php/dev.env").to.be.a("string").and.not.be.empty;

    cy.request({ method: "DELETE", url: `${mailpitBaseUrl()}/api/v1/messages`, failOnStatusCode: false });

    cy.intercept("POST", "**/api/enroll/**").as("postEnroll");

    cy.task<MintSessionCredentialResult>("mintSessionCredential", {
      additionalText: "Zeile 1\n\nZeile 2",
      logoBase64: TINY_PNG,
    }).then((pack) => {
      cy.request({
        method: "POST",
        url: "/api/sessions",
        headers: { Authorization: `Bearer ${bearer}` },
        body: pack.credential,
      }).then((sessionRes) => {
        expect(sessionRes.status).to.eq(200);
        const enrollUrl = sessionRes.body.enroll_url as string;
        cy.visit(enrollUrl);
        cy.get("[data-cy=name-input]").type("PDF E2E Tester");
        cy.get("[data-cy=email-input]").type("pdf-test@example.test");
        cy.get("[data-cy=submit]").click();
        cy.wait("@postEnroll").then((intercept) => {
          const rb = intercept.response?.body;
          const certJsonRaw =
            typeof rb === "string" ? rb : rb !== undefined ? JSON.stringify(rb) : "";
          const certObj = JSON.parse(certJsonRaw) as { course?: { description?: string } };
          expect(certObj.course?.description).to.eq("Zeile 1\n\nZeile 2");
        });

        cy.get("[data-cy=certificate-name]", { timeout: 20_000 }).should(
          "include.text",
          "PDF E2E Tester",
        );

        waitForMailpitSubject("Neue Teilnahmebescheinigung ausgestellt");

        cy.request("GET", `${mailpitBaseUrl()}/api/v1/messages`).then((listRes) => {
          expect(listRes.status).to.eq(200);
          const messages = (
            listRes.body as { messages?: Array<{ ID: string; Subject: string; To?: unknown }> }
          ).messages ?? [];

          const tutorHit = messages.find(
            (m) =>
              m.Subject === "Neue Teilnahmebescheinigung ausgestellt" &&
              jsonLowerIncludesEmail(m.To ?? [], "session-owner@example.test"),
          );
          expect(tutorHit, "Mailpit message to tutor").to.exist;

          cy.request("GET", `${mailpitBaseUrl()}/api/v1/message/${tutorHit!.ID}`).then((detailRes) => {
            expect(detailRes.status).to.eq(200);
            const detail = detailRes.body as {
              Attachments?: Array<{ FileName?: string; PartID?: string }>;
            };
            const attachments = detail.Attachments ?? [];
            expect(
              attachments.some(
                (a) => typeof a.FileName === "string" && /\.cert\.json$/i.test(a.FileName),
              ),
              ".cert.json attachment",
            ).to.eq(true);

            const pdfPart = attachments.find(
              (a) => typeof a.FileName === "string" && /\.bescheinigung\.pdf$/i.test(a.FileName),
            );
            expect(pdfPart, "tutor PDF attachment").to.exist;
            expect(pdfPart!.PartID, "tutor PDF PartID").to.be.a("string");

            cy.request({
              url: `${mailpitBaseUrl()}/api/v1/message/${tutorHit!.ID}/part/${pdfPart!.PartID}`,
              encoding: "binary",
            }).then((partRes) => {
              expect(partRes.status).to.eq(200);
              assertPdfMagic(partRes.body);
            });
          });

          const participantHit = messages.find((m) =>
            jsonLowerIncludesEmail(m.To ?? [], "pdf-test@example.test"),
          );
          expect(participantHit, "Mailpit message to participant").to.exist;

          cy.request("GET", `${mailpitBaseUrl()}/api/v1/message/${participantHit!.ID}`).then(
            (detailRes) => {
              expect(detailRes.status).to.eq(200);
              const detail = detailRes.body as {
                Attachments?: Array<{ FileName?: string; PartID?: string }>;
              };
              const attachments = detail.Attachments ?? [];
              const pdfPart = attachments.find(
                (a) => typeof a.FileName === "string" && /\.bescheinigung\.pdf$/i.test(a.FileName),
              );
              expect(pdfPart, "participant PDF attachment").to.exist;

              cy.request({
                url: `${mailpitBaseUrl()}/api/v1/message/${participantHit!.ID}/part/${pdfPart!.PartID}`,
                encoding: "binary",
              }).then((partRes) => {
                expect(partRes.status).to.eq(200);
                assertPdfMagic(partRes.body);
              });
            },
          );
        });
      });
    });
  });
});
