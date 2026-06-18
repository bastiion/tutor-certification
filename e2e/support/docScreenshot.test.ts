import { test, expect } from "bun:test";
import {
  computeDocViewportSize,
  DOC_VIEWPORT_MAX_HEIGHT,
  DOC_VIEWPORT_MIN_HEIGHT,
  DOC_VIEWPORT_PADDING,
  DOC_VIEWPORT_WIDTH,
} from "./docScreenshot";

function fakeDoc(scrollWidth: number, scrollHeight: number): Pick<Document, "documentElement" | "body"> {
  const el = {
    scrollWidth,
    scrollHeight,
    clientWidth: scrollWidth,
    clientHeight: scrollHeight,
  };
  return { documentElement: el, body: el };
}

test("computeDocViewportSize uses minimum width and height", () => {
  const size = computeDocViewportSize(fakeDoc(900, 600));
  expect(size.width).toBe(DOC_VIEWPORT_WIDTH);
  expect(size.height).toBe(DOC_VIEWPORT_MIN_HEIGHT);
});

test("computeDocViewportSize expands for tall content", () => {
  const size = computeDocViewportSize(fakeDoc(1280, 1500));
  expect(size.width).toBe(1280);
  expect(size.height).toBe(1500 + DOC_VIEWPORT_PADDING);
});

test("computeDocViewportSize expands width when content overflows horizontally", () => {
  const size = computeDocViewportSize(fakeDoc(1400, 900));
  expect(size.width).toBe(1400);
  expect(size.height).toBe(900 + DOC_VIEWPORT_PADDING);
});

test("computeDocViewportSize caps height at max", () => {
  const size = computeDocViewportSize(fakeDoc(1280, 5000));
  expect(size.height).toBe(DOC_VIEWPORT_MAX_HEIGHT);
});
