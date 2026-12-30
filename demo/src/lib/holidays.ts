// Public holidays in Germany by federal state, computed for every year.
export type State = "BW" | "BY" | "BE" | "BB" | "HB" | "HH" | "HE" | "MV" | "NI" | "NW" | "RP" | "SL" | "SN" | "ST" | "SH" | "TH";

const EXTRA: Record<State, string[]> = {
  BW: ["epiphany", "corpus", "allSaints"], BY: ["epiphany", "corpus", "allSaints"], BE: ["women"],
  BB: ["easter", "whitsun", "reformation"], HB: ["reformation"], HH: ["reformation"], HE: ["corpus"],
  MV: ["women", "reformation"], NI: ["reformation"], NW: ["corpus", "allSaints"], RP: ["corpus", "allSaints"],
  SL: ["corpus", "assumption", "allSaints"], SN: ["reformation", "repentance"], ST: ["epiphany", "reformation"],
  SH: ["reformation"], TH: ["children", "reformation"],
}; // Bavaria: Mariä Himmelfahrt (15.08.) only applies in some towns, enter it as a special day.

function easterSunday(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1));
}

const NAMES: Record<string, string> = {
  epiphany: "Heilige Drei Könige", women: "Frauentag", easter: "Ostersonntag", whitsun: "Pfingstsonntag", corpus: "Fronleichnam",
  assumption: "Mariä Himmelfahrt", children: "Weltkindertag", reformation: "Reformationstag", allSaints: "Allerheiligen", repentance: "Buß- und Bettag",
};

/** Date and name of every public holiday of a year. */
export function holidayNames(year: number, state: State): Record<string, string> {
  const easter = easterSunday(year);
  const fromEaster = (days: number) => new Date(easter.getTime() + days * 864e5).toISOString().slice(0, 10);
  const beforeAdvent = new Date(Date.UTC(year, 10, 23)); // Wednesday before 23 November
  do beforeAdvent.setUTCDate(beforeAdvent.getUTCDate() - 1); while (beforeAdvent.getUTCDay() !== 3);
  const extra: Record<string, string> = {
    epiphany: `${year}-01-06`, women: `${year}-03-08`, easter: fromEaster(0), whitsun: fromEaster(49), corpus: fromEaster(60),
    assumption: `${year}-08-15`, children: `${year}-09-20`, reformation: `${year}-10-31`, allSaints: `${year}-11-01`,
    repentance: beforeAdvent.toISOString().slice(0, 10),
  };
  return {
    [`${year}-01-01`]: "Neujahr", [fromEaster(-2)]: "Karfreitag", [fromEaster(1)]: "Ostermontag", [`${year}-05-01`]: "Tag der Arbeit",
    [fromEaster(39)]: "Christi Himmelfahrt", [fromEaster(50)]: "Pfingstmontag", [`${year}-10-03`]: "Tag der Deutschen Einheit",
    [`${year}-12-25`]: "1. Weihnachtstag", [`${year}-12-26`]: "2. Weihnachtstag",
    ...Object.fromEntries(EXTRA[state].map((k) => [extra[k], NAMES[k]])),
  };
}
export const holidays = (year: number, state: State): string[] => Object.keys(holidayNames(year, state)).sort();
