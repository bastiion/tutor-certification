/**
 * Doc-mode screenshot helpers: resize viewport to page content before capture
 * so handbook PNGs avoid scrollbars (CYPRESS_DOC_MODE=1).
 *
 * Requires matching `before:browser:launch` in cypress.config.mjs (doc mode) so
 * headless Electron’s window is at least DOC_VIEWPORT_MAX_HEIGHT tall — otherwise
 * screenshots stay capped at 1280×720 regardless of cy.viewport().
 */

export const DOC_VIEWPORT_WIDTH = 1280;
export const DOC_VIEWPORT_MIN_HEIGHT = 800;
export const DOC_VIEWPORT_MAX_HEIGHT = 2400;
export const DOC_VIEWPORT_PADDING = 16;

export interface DocViewportSize {
  width: number;
  height: number;
}

export interface DocViewportShotOptions {
  minWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  padding?: number;
}

export const DOC_VIEWPORT_DEFAULTS = {
  minWidth: DOC_VIEWPORT_WIDTH,
  minHeight: DOC_VIEWPORT_MIN_HEIGHT,
  maxHeight: DOC_VIEWPORT_MAX_HEIGHT,
  padding: DOC_VIEWPORT_PADDING,
} as const;

/** Pure sizing logic (testable without Cypress). */
export function computeDocViewportSize(
  doc: Pick<Document, "documentElement" | "body">,
  opts: DocViewportShotOptions = {},
): DocViewportSize {
  const minWidth = opts.minWidth ?? DOC_VIEWPORT_WIDTH;
  const minHeight = opts.minHeight ?? DOC_VIEWPORT_MIN_HEIGHT;
  const maxHeight = opts.maxHeight ?? DOC_VIEWPORT_MAX_HEIGHT;
  const padding = opts.padding ?? DOC_VIEWPORT_PADDING;

  const root = doc.documentElement;
  const body = doc.body;
  const scrollWidth = Math.max(root.scrollWidth, body.scrollWidth, root.clientWidth);
  const scrollHeight = Math.max(root.scrollHeight, body.scrollHeight, root.clientHeight);

  const width = Math.max(minWidth, scrollWidth);
  const height = Math.min(Math.max(scrollHeight + padding, minHeight), maxHeight);

  return { width, height };
}

/**
 * Fit viewport to current page, scroll to top-left, capture viewport PNG.
 */
export function docViewportShot(name: string, opts: DocViewportShotOptions = {}): void {
  cy.document().then((doc) => {
    const { width, height } = computeDocViewportSize(doc, opts);
    cy.viewport(width, height).then(() => {
      cy.window().scrollTo(0, 0, { ensureScrollable: false });
      cy.screenshot(name, { capture: "viewport", overwrite: true });
    });
  });
}
