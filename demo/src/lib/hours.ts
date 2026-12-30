// Opening hours: one set of rules for display, search data and the booking form.
import { holidayNames, holidays, type State } from "./holidays.ts";

export type Day = "mo" | "tu" | "we" | "th" | "fr" | "sa" | "su";
export type Span = [string, string];
export type Hours = Partial<Record<Day, Span[]>>;
/** Part of every year, "MM-DD", first and last day included. from later than to runs over New Year. */
export type Season = { from: string; to: string; hours: Hours };
export type Schedule = {
  /** All year, or the days that no season covers. */
  hours: Hours;
  /** The first season that fits a day wins over hours. */
  seasons?: Season[];
  specialDays: Record<string, Span[]>;
  closures: { from: string; to: string }[];
  /** Hours on public holidays. A weekday that is always closed stays closed. null = like any other day. */
  holidays: { state: State; hours: Span[] } | null;
};

export const DAYS: Day[] = ["mo", "tu", "we", "th", "fr", "sa", "su"];
export const DAY_NAMES: Record<Day, string> = {
  mo: "Montag", tu: "Dienstag", we: "Mittwoch", th: "Donnerstag", fr: "Freitag", sa: "Samstag", su: "Sonntag",
};
const SCHEMA_DAYS: Record<Day, string> = {
  mo: "Monday", tu: "Tuesday", we: "Wednesday", th: "Thursday", fr: "Friday", sa: "Saturday", su: "Sunday",
};

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

export function dayOf(date: string): Day {
  return DAYS[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7];
}

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * 864e5).toISOString().slice(0, 10);

const lastDay = (x: Season) => (x.to === "02-28" ? "02-29" : x.to); // end of February, leap years too
function seasonOn(s: Schedule, date: string): Season | undefined {
  const day = date.slice(5);
  return s.seasons?.find((x) => (x.from <= lastDay(x) ? day >= x.from && day <= lastDay(x) : day >= x.from || day <= lastDay(x)));
}

/** "März bis Oktober" for whole months, otherwise "15. März bis 5. Oktober". */
function seasonLabel(x: Season): string {
  const wholeMonths = x.from.endsWith("-01") && addDays(`2028-${lastDay(x)}`, 1).endsWith("-01");
  const name = (day: string) => new Date(`2028-${day}T12:00:00Z`)
    .toLocaleDateString("de-DE", { month: "long", timeZone: "UTC", ...(!wholeMonths && { day: "numeric" }) });
  return [...new Set([name(x.from), name(x.to)])].join(" bis ");
}

/** The different weeks of a year for display. Without seasons it is one week without a label. */
export function weeks(s: Schedule): { label: string; hours: Hours }[] {
  if (!s.seasons?.length) return [{ label: "", hours: s.hours }];
  const gap = Array.from({ length: 366 }, (_, i) => addDays("2028-01-01", i)).some((d) => !seasonOn(s, d));
  return [...s.seasons.map((x) => ({ label: seasonLabel(x), hours: x.hours })), ...(gap ? [{ label: "Übrige Zeit", hours: s.hours }] : [])];
}

/** Weekdays that are closed all year. */
export const closedDays = (s: Schedule) => DAYS.filter((d) => weeks(s).every((w) => !w.hours[d]?.length));
export const list = (words: string[]) => words.join(", ").replace(/, ([^,]*)$/, " und $1");

export function isClosure(s: Schedule, date: string): boolean {
  return s.closures.some((c) => date >= c.from && date <= c.to);
}

/** The normal week on that date, without holidays, special days and closures. */
const usual = (s: Schedule, date: string): Span[] => (seasonOn(s, date) ?? s).hours[dayOf(date)] ?? [];

export function spansOn(s: Schedule, date: string): Span[] {
  if (isClosure(s, date)) return [];
  if (s.specialDays[date]) return s.specialDays[date];
  const week = usual(s, date);
  if (s.holidays && week.length && holidays(Number(date.slice(0, 4)), s.holidays.state).includes(date)) return s.holidays.hours;
  return week;
}

/** Date and time in Germany, whatever the visitor's clock zone is. */
export function berlin(now: Date): { date: string; time: string } {
  const text = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  }).format(now);
  return { date: text.slice(0, 10), time: text.slice(11, 16) };
}

/** "Freitag, 15. Januar" */
export const longDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** One sentence about now: open until, back after a break, or the next opening. Empty if nothing opens within a year. */
export function status(s: Schedule, now: Date): string {
  const { date, time } = berlin(now);
  const today = spansOn(s, date);
  const running = today.find(([from, to]) => time >= from && time < to);
  if (running) return `Jetzt geöffnet bis ${running[1]} Uhr.`;
  const later = today.find(([from]) => from > time);
  if (later) return today[0][0] < time ? `Gerade Pause, ab ${later[0]} Uhr wieder geöffnet.` : `Jetzt geschlossen, öffnet heute um ${later[0]} Uhr.`;
  for (let i = 1; i <= 366; i++) {
    const day = addDays(date, i);
    const [next] = spansOn(s, day);
    if (next) return `Jetzt geschlossen, öffnet wieder am ${longDate(day)} um ${next[0]} Uhr.`;
  }
  return "";
}

/** An answer the client still owes. It is shown on the page as it stands, and limits nothing. */
export type Todo = `TODO${string}`;
/** days counts calendar days: 1 = at the latest the day before, at any hour. */
export type Notice = { days: number } | { minutes: number };
export type BookingRules = {
  minNotice: Notice | Todo;
  maxDaysAhead: number | Todo;
  lastBookingMinutesBeforeClosing: number | Todo;
};
/** Every rule is a real answer or a TODO, never missing. Returns what is wrong in business.ts, or "". */
export function ruleFault(r: BookingRules): string {
  const fine = (x: unknown) => (typeof x === "number" && x >= 0) || (typeof x === "string" && x.startsWith("TODO"));
  const notice = r.minNotice as unknown;
  if (!fine(notice && typeof notice === "object" ? Object.values(notice)[0] : typeof notice === "number" ? null : notice)) return 'business.ts: form.minNotice must be { days: 1 }, { minutes: 60 } or "TODO: ..."';
  const wrong = (["maxDaysAhead", "lastBookingMinutesBeforeClosing"] as const).find((k) => !fine(r[k]));
  return wrong ? `business.ts: form.${wrong} must be a number or "TODO: ..."` : "";
}
function limits(r: BookingRules) {
  const notice = { days: 0, minutes: 0, ...(typeof r.minNotice === "object" && r.minNotice) };
  const number = (x: number | Todo, open: number) => (typeof x === "number" ? x : open);
  return { ...notice, ahead: number(r.maxDaysAhead, 365), last: number(r.lastBookingMinutesBeforeClosing, 0) };
}

function noticeText({ days, minutes }: { days: number; minutes: number }): string {
  const hours = minutes / 60;
  const time = days ? (days === 1 ? "einen Tag" : `${days} Tage`) : hours === 1 ? "eine Stunde" : Number.isInteger(hours) ? `${hours} Stunden` : `${minutes} Minuten`;
  return days || minutes ? `Bitte spätestens ${time} vorher anfragen.` : "";
}
/** The booking rules in words. Every sentence on the page about them comes from here, so page and form say the same. */
export function ruleText(r: BookingRules): string {
  const { last, ahead, ...notice } = limits(r);
  return [
    typeof r.minNotice === "string" ? r.minNotice : noticeText(notice),
    typeof r.lastBookingMinutesBeforeClosing === "string" ? r.lastBookingMinutesBeforeClosing : last ? `Die späteste Uhrzeit ist ${last} Minuten vor Schluss.` : "",
    typeof r.maxDaysAhead === "string" ? r.maxDaysAhead : `Möglich bis ${ahead} Tage im Voraus.`,
  ].filter(Boolean).join(" ");
}
export const lastDate = (r: BookingRules, now: Date) => addDays(berlin(now).date, limits(r).ahead);
export type BookingProblem = { field: "date" | "time"; text: string } | null;

/** Times a guest can choose on that day, for example every 30 minutes. Empty = the day itself is not possible. */
export function slots(s: Schedule, date: string, rules: BookingRules & { slotMinutes: number }, now: Date): string[] {
  return spansOn(s, date).flatMap(([from, to]) => {
    const last = minutes(to) - limits(rules).last;
    const list = [];
    for (let t = minutes(from); t <= last; t += rules.slotMinutes) list.push(clock(t));
    return list;
  }).filter((time) => !bookingProblem(s, date, time, rules, now));
}

/** The first day and time that can be booked. */
export function nextSlot(s: Schedule, rules: BookingRules & { slotMinutes: number }, now: Date): { date: string; time: string } | null {
  for (let date = berlin(now).date; date <= lastDate(rules, now); date = addDays(date, 1)) {
    const [time] = slots(s, date, rules, now);
    if (time) return { date, time };
  }
  return null;
}

/** null = fine. The time may still be empty: a wrong day is reported at the day, before a time is chosen. */
export function bookingProblem(s: Schedule, date: string, time: string, rules: BookingRules, now: Date): BookingProblem {
  const { days, minutes: ahead, last: beforeClosing } = limits(rules);
  const earliest = berlin(new Date(now.getTime() + ahead * 60000));
  const today = berlin(now).date;
  const latest = lastDate(rules, now);
  if (date < today) return { field: "date", text: "Dieser Tag ist schon vorbei." };
  if (date > latest) return { field: "date", text: `Anfragen sind bis zum ${germanDate(latest)} möglich.` };
  const ranges = spansOn(s, date)
    .map(([from, to]): Span => [from, clock(minutes(to) - beforeClosing)])
    .filter(([from, last]) => last >= from);
  if (!ranges.length) return { field: "date", text: "An diesem Tag ist geschlossen. Bitte wählen Sie einen anderen Tag." };
  if (date < addDays(today, days)) return { field: "date", text: noticeText({ days, minutes: 0 }) };
  if (date < earliest.date || (date === earliest.date && ranges.at(-1)![1] < earliest.time))
    return { field: "date", text: "Für diesen Tag ist es schon zu spät. Bitte wählen Sie einen anderen Tag." };
  if (!time) return null;
  if (date === earliest.date && time < earliest.time) return { field: "time", text: `An diesem Tag geht es frühestens um ${earliest.time} Uhr.` };
  if (ranges.some(([from, last]) => time >= from && time <= last)) return null;
  return { field: "time", text: `An diesem Tag geht es ${ranges.map(([from, last]) => `von ${from} bis ${last} Uhr`).join(" und ")}.` };
}

export const germanDate = (date: string) => date.split("-").reverse().join(".");
/** With hard spaces: a line never ends inside "09:00 bis 12:00". */
export const spanText = (spans: Span[]) => spans.map(([a, b]) => `${a}\u00a0bis\u00a0${b} Uhr`).join(", ") || "geschlossen";

export const closureText = (c: { from: string; to: string }) =>
  `${c.from === c.to ? `Am ${germanDate(c.from)}` : `Vom ${germanDate(c.from)} bis ${germanDate(c.to)}`} ist geschlossen.`;

/** Why days of a month ("2027-01") cannot be chosen or are different: closed weekdays, closures, holidays, special days. */
export function monthNotes(s: Schedule & { closedWord?: string }, month: string, today: string): string[] {
  const dates = Array.from({ length: 31 }, (_, i) => addDays(`${month}-01`, i)).filter((d) => d.startsWith(month));
  const closed = DAYS.filter((day) => dates.every((d) => dayOf(d) !== day || !usual(s, d).length));
  const special = dates.filter((d) => d >= today && !isClosure(s, d)).flatMap((d) => {
    const holiday = s.holidays ? holidayNames(Number(d.slice(0, 4)), s.holidays.state)[d] : "";
    if (!s.specialDays[d] && !(holiday && usual(s, d).length)) return [];
    return `${longDate(d)}${holiday ? ` (${holiday})` : ""}: ${spanText(spansOn(s, d))}`;
  });
  return [
    ...(closed.length ? [`${list(closed.map((d) => DAY_NAMES[d]))}: ${s.closedWord ?? "geschlossen"}`] : []),
    ...s.closures.filter((c) => c.to >= today && c.from.slice(0, 7) <= month && c.to.slice(0, 7) >= month).map(closureText),
    ...special,
  ];
}

/** Neighbouring days with the same hours in one row: "Montag bis Mittwoch". */
export function weekRows(hours: Hours): { label: string; text: string }[] {
  const text = (d: Day) => spanText(hours[d] ?? []);
  const rows: { first: Day; last: Day; text: string }[] = [];
  for (const d of DAYS) {
    const row = rows.at(-1);
    if (row && row.text === text(d)) row.last = d;
    else rows.push({ first: d, last: d, text: text(d) });
  }
  return rows.map((r) => ({
    label:
      r.first === r.last ? DAY_NAMES[r.first]
      : DAYS.indexOf(r.last) - DAYS.indexOf(r.first) === 1 ? `${DAY_NAMES[r.first]} und ${DAY_NAMES[r.last]}`
      : `${DAY_NAMES[r.first]} bis ${DAY_NAMES[r.last]}`,
    text: r.text,
  }));
}

/** Whether a page's text names this span: "15:00 bis 18:00" or the short "15 bis 18 Uhr". */
export function namesSpan(text: string, from: string, to: string) {
  const time = (t: string) => (t.endsWith(":00") ? `${t.slice(0, -3)}(?::00)?` : t);
  return new RegExp(`(?<![\\d:])${time(from)} bis ${time(to)}(?!:?\\d)`).test(text.replace(/\s+/g, " "));
}

/** Holidays and seasons are written out for this year and the next. */
export function schemaHours(s: Schedule, year = new Date().getFullYear()) {
  const parts: { hours: Hours; validFrom?: string; validThrough?: string }[] = s.seasons?.length ? [] : [{ hours: s.hours }];
  if (s.seasons?.length)
    for (let date = `${year}-01-01`; date < `${year + 2}`; date = addDays(date, 1)) {
      const { hours } = seasonOn(s, date) ?? s;
      const part = parts.at(-1);
      if (part?.hours === hours) part.validThrough = date;
      else parts.push({ hours, validFrom: date, validThrough: date });
    }
  const week = parts.flatMap(({ hours, ...valid }) => DAYS.flatMap((d) =>
    (hours[d] ?? []).map(([opens, closes]) => ({
      "@type": "OpeningHoursSpecification", dayOfWeek: SCHEMA_DAYS[d], opens, closes, ...valid,
    })),
  ));
  const closed: Span = ["00:00", "00:00"];
  const publicHolidays = s.holidays ? [year, year + 1].flatMap((y) => holidays(y, s.holidays!.state)) : [];
  const days = [...new Set([...publicHolidays, ...Object.keys(s.specialDays)])].sort();
  const special = days.map((date): [string, Span[]] => [date, spansOn({ ...s, closures: [] }, date)]).flatMap(([date, spans]) =>
    (spans.length ? spans : [closed]).map(([opens, closes]) => ({ "@type": "OpeningHoursSpecification", validFrom: date, validThrough: date, opens, closes })));
  const closures = s.closures.map((c) => ({ "@type": "OpeningHoursSpecification", validFrom: c.from, validThrough: c.to, opens: closed[0], closes: closed[1] }));
  return [...week, ...special, ...closures];
}
