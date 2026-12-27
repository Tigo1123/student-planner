import test from "node:test";
import assert from "node:assert/strict";
import { selectDashboardDeadlines } from "../src/modules/academic/dashboardDeadlines.js";

const day = (start, offset) => { const date = new Date(`${start}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10); };
const items = (start, ...offsets) => offsets.map(offset => ({ id: `d${offset}`, date: day(start, offset) }));
const ids = (list, today) => selectDashboardDeadlines(list, today).map(item => item.id);
const SATURDAY = "2027-01-09";

test("on Saturday, work due Monday is shown", () => {
  assert.equal(new Date(`${SATURDAY}T00:00:00Z`).getUTCDay(), 6);
  assert.deepEqual(ids(items(SATURDAY, 2), SATURDAY), ["d2"]);
});
test("every weekday shows today through the next 7 days", () => {
  for (let i = 0; i < 7; i++) {
    const today = day(SATURDAY, i);
    assert.deepEqual(ids(items(today, 0, 1, 2, 7, 8), today), ["d0", "d1", "d2", "d7"], today);
  }
});
test("overdue work cannot hide upcoming work", () => {
  assert.deepEqual(ids(items(SATURDAY, -9, -8, -7, -6, -5, -4, 2), SATURDAY), ["d-9", "d-8", "d-7", "d2"]);
  assert.deepEqual(ids(items(SATURDAY, -5, -4, -3, -2, 0, 1, 2, 3), SATURDAY), ["d-5", "d-4", "d-3", "d0", "d1", "d2"]);
});
test("at most 6 items are shown, all overdue when nothing is upcoming", () => {
  assert.deepEqual(ids(items(SATURDAY, -8, -7, -6, -5, -4, -3, -2), SATURDAY).length, 6);
  assert.deepEqual(ids(items(SATURDAY, 0, 1, 2, 3, 4, 5, 6), SATURDAY).length, 6);
  assert.deepEqual(ids(items(SATURDAY, -1, 0, 1, 2, 3, 4, 5), SATURDAY), ["d-1", "d0", "d1", "d2", "d3", "d4"]);
});
