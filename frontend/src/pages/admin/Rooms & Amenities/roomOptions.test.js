import assert from "node:assert/strict";
import test from "node:test";
import { resolveRoomOption } from "./roomUtils.js";

test("resolveRoomOption trims a new room value", () => {
  assert.equal(resolveRoomOption(["Lecture Hall"], "  Seminar Room  "), "Seminar Room");
});

test("resolveRoomOption reuses a saved value without duplicating its casing", () => {
  assert.equal(resolveRoomOption(["Lecture Hall"], " lecture hall "), "Lecture Hall");
});

test("resolveRoomOption rejects an empty value", () => {
  assert.equal(resolveRoomOption(["Lecture Hall"], "   "), null);
});
