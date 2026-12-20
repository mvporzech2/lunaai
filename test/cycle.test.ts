import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, calendarDays, isDate, type Period } from "../shared/cycle.ts";
import { parseFlo } from "../shared/flo.ts";

const p = (start: string, end: string | null, id = "1"): Period => ({ id, start, end });

test("prognoza z historii cykli", () => {
  const list = [p("2026-01-01", "2026-01-05"), p("2026-01-31", "2026-02-04"), p("2026-03-02", "2026-03-06")];
  const a = analyze(list, "2026-03-10");
  assert.equal(a.cycleLength, 30);
  assert.equal(a.current!.day, 9);
  assert.equal(a.current!.nextStart, "2026-04-01");
  assert.equal(a.current!.ovulation, "2026-03-18");
  const days = calendarDays(list, "2026-03-10");
  assert.equal(days.get("2026-03-04"), "period");
  assert.equal(days.get("2026-03-18"), "ovulation");
  assert.equal(days.get("2026-03-14"), "fertile");
  assert.equal(days.get("2026-04-02"), "predicted");
});
test("trwający okres: przyszłe dni są tylko przewidywane", () => {
  const days = calendarDays([p("2026-03-08", null)], "2026-03-10");
  assert.equal(days.get("2026-03-10"), "period");
  assert.equal(days.get("2026-03-11"), "estimated");
  assert.equal(days.get("2026-03-13"), undefined);
});
test("spóźnienie i nieaktualne dane", () => {
  const a = analyze([p("2026-01-01", "2026-01-05")], "2026-02-02");
  assert.equal(a.current!.late, 4);
  assert.equal(a.current!.phase, "spóźnienie");
  assert.equal(calendarDays([p("2026-01-01", "2026-01-05")], "2026-02-02").get("2026-02-02"), "predicted");
  assert.equal(analyze([p("2025-01-01", null)], "2026-02-02").current!.stale, true);
});
test("walidacja dat", () => { assert.ok(isDate("2024-02-29")); assert.ok(!isDate("2026-02-30")); assert.ok(!isDate("x")); });

test("Flo JSON: okresy, objawy, pominięte prognozy", () => {
  const file = JSON.stringify({ operationalData: {
    cycles: [
      { period_start_date: "2026-01-01 00:00:00", period_end_date: "2026-01-05 00:00:00" },
      { period_start_date: "2026-01-30 00:00:00", period_end_date: "2026-02-03 00:00:00" },
    ],
    predicted_cycles: [{ period_start_date: "2026-02-27", period_end_date: "2026-03-02" }],
    subscription: { start_date: "2025-12-01" },
    point_events_manual_v2: [
      { date: "2026-01-01 10:00:00", category: "Symptom", subcategory: "Cramps" },
      { date: "2026-01-02 10:00:00", category: "Sex", subcategory: "Unprotected" },
      { date: "2026-01-03 10:00:00", category: "Mood", subcategory: "Happy" },
    ],
  } });
  const adult = parseFlo(file, "2026-03-10", true);
  assert.deepEqual(adult.periods, [{ start: "2026-01-01", end: "2026-01-05" }, { start: "2026-01-30", end: "2026-02-03" }]);
  assert.equal(adult.logs.length, 3);
  assert.equal(parseFlo(file, "2026-03-10", false).logs.length, 2);
});
test("Flo TXT i śmieci", () => {
  const r = parseFlo("Period start date: 2026-01-01\nPeriod end date: 2026-01-05\n\nPeriod: 2026-01-29 - 2026-02-02", "2026-03-10", true);
  assert.deepEqual(r.periods, [{ start: "2026-01-01", end: "2026-01-05" }, { start: "2026-01-29", end: "2026-02-02" }]);
  assert.deepEqual(parseFlo("lorem ipsum", "2026-03-10", true), { periods: [], logs: [] });
});
