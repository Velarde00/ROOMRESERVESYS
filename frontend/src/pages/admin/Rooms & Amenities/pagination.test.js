import assert from "node:assert/strict";
import test from "node:test";
import { getPageCount, getPageItems, normalizePage } from "./pagination.js";

test("getPageItems returns only the requested page", () => {
  assert.deepEqual(getPageItems([1, 2, 3, 4, 5, 6], 2, 3), [4, 5, 6]);
});

test("room list pages contain at most five rooms", () => {
  const rooms = [1, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(getPageItems(rooms, 1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(getPageItems(rooms, 2, 5), [6, 7]);
});

test("detail pages contain at most ten entries", () => {
  const entries = Array.from({ length: 12 }, (_, index) => index + 1);
  assert.equal(getPageItems(entries, 1, 10).length, 10);
  assert.deepEqual(getPageItems(entries, 2, 10), [11, 12]);
});

test("getPageCount returns one page for an empty list", () => {
  assert.equal(getPageCount([], 5), 1);
});

test("normalizePage keeps the page inside the current page range", () => {
  assert.equal(normalizePage(4, 3), 3);
  assert.equal(normalizePage(0, 3), 1);
});
