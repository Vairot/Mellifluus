import assert from "node:assert/strict";
import { test } from "node:test";
import { holidayNames, holidays } from "../src/lib/holidays.ts";
import { berlin, bookingProblem, closedDays, closureText, list, monthNotes, namesSpan, nextSlot, ruleFault, ruleText, schemaHours, slots, spansOn, status, weekRows, weeks, type BookingRules, type Schedule } from "../src/lib/hours.ts";

const s: Schedule = {
  hours: { mo: [["09:00", "18:00"]], we: [["09:00", "12:00"], ["14:00", "18:00"]], sa: [["09:00", "19:00"]], su: [["09:00", "19:00"]] },
  specialDays: { "2027-12-25": [], "2027-12-27": [["10:00", "16:00"]] },
  closures: [{ from: "2027-07-12", to: "2027-07-25" }],
  holidays: { state: "NW", hours: [["09:00", "16:00"]] },
};
const rules = { lastBookingMinutesBeforeClosing: 60, minNotice: { minutes: 60 }, maxDaysAhead: 365 };
const problem = (date: string, time: string, now = before) => bookingProblem(s, date, time, rules, now);
const before = new Date("2027-01-01T08:00:00Z");

test("last booking follows the closing time of that day", () => {
  assert.equal(problem("2027-03-01", "17:00"), null); // Monday
  assert.match(problem("2027-03-01", "17:30")!.text, /09:00 bis 17:00/);
  assert.equal(problem("2027-03-06", "18:00"), null); // Saturday
});
test("closed weekday, special day, closure and lunch break", () => {
  assert.match(problem("2027-03-02", "10:00")!.text, /geschlossen/);
  assert.deepEqual(spansOn(s, "2027-12-25"), []);
  assert.match(problem("2027-12-27", "15:30")!.text, /10:00 bis 15:00/);
  assert.match(problem("2027-07-12", "10:00")!.text, /geschlossen/);
  assert.match(problem("2027-07-25", "10:00")!.text, /geschlossen/);
  assert.match(problem("2027-03-03", "13:00")!.text, /und von 14:00/);
});
test("the past, short notice and a far future are refused at the right field", () => {
  const now = new Date("2027-03-01T10:00:00Z"); // Monday 11:00 in Berlin
  assert.equal(problem("2027-02-28", "10:00", now)!.field, "date");
  assert.match(problem("2027-03-01", "11:30", now)!.text, /frühestens um 12:00/);
  assert.equal(problem("2027-03-01", "12:00", now), null);
  assert.equal(problem("2027-03-01", "", new Date("2027-03-01T15:30:00Z"))!.field, "date"); // 16:30, last table 17:00
  assert.equal(problem("2099-01-05", "12:00", now)!.field, "date");
  assert.equal(problem("2027-03-02", "", now)!.field, "date"); // closed day, no time yet
});
test("German time in summer and winter", () => {
  assert.equal(berlin(new Date("2027-01-10T23:30:00Z")).date, "2027-01-11");
  assert.equal(berlin(new Date("2027-07-01T10:00:00Z")).time, "12:00");
});
test("status: open, lunch break, before opening", () => {
  assert.equal(status(s, new Date("2027-03-01T10:00:00Z")), "Jetzt geöffnet bis 18:00 Uhr.");
  assert.equal(status(s, new Date("2027-03-03T11:00:00Z")), "Gerade Pause, ab 14:00 Uhr wieder geöffnet."); // 12:00 sharp
  assert.equal(status(s, new Date("2027-03-01T06:00:00Z")), "Jetzt geschlossen, öffnet heute um 09:00 Uhr.");
});
test("status: next opening after closing time, closure, holiday and special day", () => {
  assert.equal(status(s, new Date("2027-03-01T17:00:00Z")), "Jetzt geschlossen, öffnet wieder am Mittwoch, 3. März um 09:00 Uhr.");
  assert.match(status(s, new Date("2027-07-11T18:00:00Z")), /Montag, 26\. Juli um 09:00/); // closure 12 to 25 July
  assert.match(status(s, new Date("2027-12-24T12:00:00Z")), /Sonntag, 26\. Dezember um 09:00/); // the 25th is a special closed day
  const closedOnHolidays: Schedule = { ...s, holidays: { state: "NW", hours: [] }, closures: [{ from: "2027-03-22", to: "2027-03-28" }] };
  assert.match(status(closedOnHolidays, new Date("2027-03-21T19:00:00Z")), /Mittwoch, 31\. März um 09:00/); // closure, then Easter Monday
  assert.equal(status({ ...s, hours: {}, specialDays: {} }, before), "");
});
test("equal neighbouring days share a row", () => {
  const rows = weekRows(s.hours);
  assert.equal(rows.at(-1)!.label, "Samstag und Sonntag");
  assert.equal(rows[1].text, "geschlossen");
});
test("public holidays follow the state and the year", () => {
  assert.deepEqual(holidays(2027, "NW"), ["2027-01-01", "2027-03-26", "2027-03-29", "2027-05-01", "2027-05-06", "2027-05-17", "2027-05-27", "2027-10-03", "2027-11-01", "2027-12-25", "2027-12-26"]);
  assert.ok(holidays(2026, "SN").includes("2026-11-18"));
  assert.ok(!holidays(2027, "NI").includes("2027-11-01"));
});
test("holiday hours, but a closed weekday stays closed and special days win", () => {
  assert.deepEqual(spansOn(s, "2027-03-29"), [["09:00", "16:00"]]); // Easter Monday
  assert.deepEqual(spansOn(s, "2027-01-01"), []); // Friday is closed in this example
  assert.deepEqual(spansOn(s, "2027-12-25"), []);
  assert.match(problem("2027-03-29", "16:00")!.text, /bis 15:00/);
});
test("offered times: last table before closing, none on closed days, short notice today", () => {
  const list = (date: string, now = before) => slots(s, date, { ...rules, slotMinutes: 30 }, now);
  assert.deepEqual([list("2027-03-01")[0], list("2027-03-01").at(-1)], ["09:00", "17:00"]);
  assert.deepEqual(list("2027-03-02"), []);
  assert.equal(list("2027-03-01", new Date("2027-03-01T10:10:00Z"))[0], "12:30");
  assert.deepEqual(list("2027-03-03").slice(4, 6), ["11:00", "14:00"]);
});

const nursery: Schedule = {
  hours: {}, specialDays: {}, closures: [], holidays: null,
  seasons: [
    { from: "03-01", to: "10-31", hours: { tu: [["09:00", "18:00"]], sa: [["09:00", "16:00"]] } },
    { from: "11-01", to: "02-28", hours: { sa: [["10:00", "14:00"]] } },
  ],
};
test("seasons repeat every year, run over New Year and include 29 February", () => {
  for (const [date, close] of [["2027-10-30", "16:00"], ["2027-11-06", "14:00"], ["2028-01-01", "14:00"], ["2031-02-22", "14:00"], ["2031-03-01", "16:00"], ["2048-02-29", "14:00"]])
    assert.deepEqual(spansOn(nursery, date).map(([, to]) => to), [close], date);
  assert.deepEqual(spansOn(nursery, "2027-11-02"), []); // Tuesday
});
test("seasons in the table, the slots, the validation and the status line", () => {
  assert.deepEqual(weeks(nursery).map((w) => w.label), ["März bis Oktober", "November bis Februar"]);
  assert.deepEqual(weeks({ ...nursery, seasons: [{ from: "03-15", to: "10-05", hours: {} }] }).map((w) => w.label), ["15. März bis 5. Oktober", "Übrige Zeit"]);
  assert.deepEqual(weeks({ ...nursery, seasons: [{ from: "12-01", to: "12-31", hours: {} }] })[0].label, "Dezember");
  assert.equal(list(closedDays(nursery)), "mo, we, th, fr und su");
  assert.deepEqual(slots(nursery, "2027-11-06", { ...rules, slotMinutes: 60 }, before), ["10:00", "11:00", "12:00", "13:00"]);
  assert.match(bookingProblem(nursery, "2027-11-06", "15:00", rules, before)!.text, /von 10:00 bis 13:00/);
  assert.match(status(nursery, new Date("2027-10-31T10:00:00Z")), /Samstag, 6\. November um 10:00/);
});
test("seasons in the search data have real dates and no gap", () => {
  const data = schemaHours(nursery, 2027) as { dayOfWeek: string; closes: string; validFrom: string; validThrough: string }[];
  assert.deepEqual(data.filter((d) => d.dayOfWeek === "Saturday").map((d) => [d.validFrom, d.validThrough, d.closes]), [
    ["2027-01-01", "2027-02-28", "14:00"], ["2027-03-01", "2027-10-31", "16:00"], ["2027-11-01", "2028-02-29", "14:00"],
    ["2028-03-01", "2028-10-31", "16:00"], ["2028-11-01", "2028-12-31", "14:00"],
  ]);
  assert.ok(!("validFrom" in schemaHours({ ...s, holidays: null, specialDays: {}, closures: [] })[0]));
});
test("notice in calendar days, also just before midnight", () => {
  const days = { ...rules, minNotice: { days: 1 } };
  const early = new Date("2027-03-05T23:10:00Z"); // Saturday 00:10 in Berlin
  const late = new Date("2027-03-05T22:50:00Z"); // Friday 23:50 in Berlin
  assert.equal(bookingProblem(s, "2027-03-06", "09:00", days, early)!.text, "Bitte spätestens einen Tag vorher anfragen.");
  assert.equal(bookingProblem(s, "2027-03-06", "09:00", days, late), null);
  assert.deepEqual(slots(s, "2027-03-06", { ...days, slotMinutes: 30 }, early), []);
  assert.match(bookingProblem(s, "2027-03-07", "09:00", { ...days, minNotice: { days: 3 } }, late)!.text, /3 Tage vorher/);
});
test("the booking period does not slip by a day when the clocks change", () => {
  const winterNight = new Date("2027-03-01T22:30:00Z"); // 23:30; 42 days later it is summer time
  assert.equal(bookingProblem(s, "2027-04-12", "", { ...rules, maxDaysAhead: 42 }, winterNight), null);
  assert.equal(bookingProblem(s, "2027-04-13", "", { ...rules, maxDaysAhead: 42 }, winterNight)!.field, "date");
});
test("a rule that is missing is an error, a TODO is shown and limits nothing", () => {
  const open: BookingRules = { minNotice: "TODO: wie kurzfristig?", maxDaysAhead: "TODO: wie weit?", lastBookingMinutesBeforeClosing: 30 };
  assert.equal(ruleFault(rules), "");
  assert.equal(ruleFault(open), "");
  for (const key of ["minNotice", "maxDaysAhead", "lastBookingMinutesBeforeClosing"]) assert.match(ruleFault({ ...rules, [key]: undefined } as unknown as BookingRules), new RegExp(key));
  assert.match(ruleFault({ ...rules, minNotice: 1 } as unknown as BookingRules), /minNotice/);
  assert.match(ruleText(open), /TODO: wie kurzfristig\? .*TODO: wie weit\?/);
  assert.equal(bookingProblem(s, "2027-03-01", "09:00", open, new Date("2027-03-01T07:59:00Z")), null);
  assert.equal(bookingProblem(s, "2027-12-20", "09:00", open, before), null);
});
test("the rules in words", () => {
  const text = (minNotice: BookingRules["minNotice"]) => ruleText({ ...rules, minNotice, maxDaysAhead: 90 });
  assert.equal(text({ days: 1 }), "Bitte spätestens einen Tag vorher anfragen. Die späteste Uhrzeit ist 60 Minuten vor Schluss. Möglich bis 90 Tage im Voraus.");
  assert.match(text({ minutes: 60 }), /spätestens eine Stunde vorher/);
  assert.match(text({ minutes: 90 }), /spätestens 90 Minuten vorher/);
  assert.match(text({ minutes: 0 }), /^Die späteste/);
});
test("next possible time: notice, closure, holiday, none at all", () => {
  const next = (now: string, extra = {}, plan = s) => nextSlot(plan, { ...rules, slotMinutes: 30, ...extra }, new Date(now));
  assert.deepEqual(next("2027-03-01T10:10:00Z"), { date: "2027-03-01", time: "12:30" });
  assert.deepEqual(next("2027-03-01T10:10:00Z", { minNotice: { days: 1 } }), { date: "2027-03-03", time: "09:00" });
  assert.deepEqual(next("2027-07-11T18:00:00Z"), { date: "2027-07-26", time: "09:00" });
  assert.deepEqual(next("2027-03-28T18:00:00Z", {}, { ...s, holidays: { state: "NW", hours: [] } }), { date: "2027-03-31", time: "09:00" }); // not Easter Monday
  assert.equal(next("2027-07-11T18:00:00Z", { maxDaysAhead: 7 }), null);
});
test("the month says why days are closed or different", () => {
  const plain = (month: string, today = "2027-01-01", plan = s) => monthNotes({ ...plan, closedWord: "Ruhetag" }, month, today).map((t) => t.replaceAll("\u00a0", " "));
  assert.deepEqual(plain("2027-03"), ["Dienstag, Donnerstag und Freitag: Ruhetag", "Montag, 29. März (Ostermontag): 09:00 bis 16:00 Uhr"]); // Good Friday is closed anyway
  assert.equal(plain("2027-07")[1], "Vom 12.07.2027 bis 25.07.2027 ist geschlossen.");
  assert.equal(plain("2027-07", "2027-07-26").length, 1);
  assert.deepEqual(plain("2027-12").slice(1), ["Samstag, 25. Dezember (1. Weihnachtstag): geschlossen", "Sonntag, 26. Dezember (2. Weihnachtstag): 09:00 bis 16:00 Uhr", "Montag, 27. Dezember: 10:00 bis 16:00 Uhr"]);
  assert.match(plain("2027-11", "2027-01-01", nursery)[0], /^Montag, Dienstag, Mittwoch, Donnerstag, Freitag und Sonntag/);
  assert.equal(closureText({ from: "2027-05-14", to: "2027-05-14" }), "Am 14.05.2027 ist geschlossen.");
  assert.equal(holidayNames(2027, "SN")["2027-11-17"], "Buß- und Bettag");
});

test("opening hours count as written on the page, also in the short form", () => {
  assert.ok(namesSpan("Freitag, 15:00 bis 18:00 Uhr", "15:00", "18:00"));
  assert.ok(namesSpan("Freitag, 15\u00a0bis\u00a018\u00a0Uhr", "15:00", "18:00"));
  assert.ok(namesSpan("9 bis 12:30 Uhr", "9:00", "12:30"));
  assert.ok(!namesSpan("15 bis 18:30 Uhr", "15:00", "18:00"));
  assert.ok(!namesSpan("15 bis 18 Uhr", "5:00", "18:00"));
  assert.ok(!namesSpan("15 bis 18 Uhr", "15:30", "18:00"));
});
