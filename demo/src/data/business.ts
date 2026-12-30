// The one place for facts. Pages, footer, search data, legal pages and the form all read from here.
// A fact that is not confirmed stays "TODO: ...". With live: true the check fails while a TODO is left.
import type { Need } from "../lib/contact.ts";
import type { Hours, Notice, Schedule, Season, Todo } from "../lib/hours.ts";

export const business = {
  live: false, // false = noindex and TODO allowed. Set to true only for the public launch.
  url: "https://example.invalid",
  name: "TODO: name",
  schemaType: "LocalBusiness", // for example CafeOrCoffeeShop, HairSalon, BikeStore
  what: "TODO: what it is and where, one sentence",
  street: "TODO: street",
  zip: "TODO: zip",
  city: "TODO: city",
  phone: "", // as people read it; empty = not shown
  email: "TODO: mail",
  links: [] as { label: string; url: string }[],

  // One or more spans per day, 24 h. A day that is missing is closed.
  hours: {} as Hours,
  // Other hours in a part of every year: { from: "11-01", to: "02-28", hours: { sa: [["10:00", "14:00"]] } }.
  // May run over New Year. `hours` above then counts for the days no season covers.
  seasons: [] as Season[],
  closedWord: "geschlossen", // or "Ruhetag"
  // Public holidays: { state: "NW", hours: [["09:00", "16:00"]] }, hours: [] = closed, null = like any other day.
  holidays: null as Schedule["holidays"],
  // Special days win over the week. Empty list = closed all day.
  specialDays: {} as Record<string, [string, string][]>, // "2027-12-24": [["09:00", "13:00"]]
  // Holidays with closure, first and last day included.
  closures: [] as { from: string; to: string }[],

  legal: {
    owner: "TODO: full legal name and legal form (from the owner)",
    represented: "", // for GmbH/UG: managing director
    register: "", // court and number, if registered
    vatId: "TODO: USt-IdNr., or empty if there is none",
    taxNumber: "", // Steuernummer, shown only when vatId is empty
    hoster: "TODO: hosting company with address",
    formService: "", // company that delivers the form mails, with address and country
    authority: "TODO: data protection authority of the federal state",
    updated: "TODO: date",
  },

  form: {
    kind: "contact" as "none" | "contact" | "booking",
    // Address that accepts a JSON POST and answers 2xx. Empty = form shows but says it is a demo.
    endpoint: "",
    extra: {} as Record<string, string>, // public fields the service needs
    // Wording. For a workshop: "Reparatur anfragen", "Anfrage senden", "Was ist kaputt?", "Der Termin gilt, sobald wir zurückrufen."
    title: "Schreiben Sie uns",
    button: "Nachricht senden",
    message: "Nachricht",
    messageRequired: true,
    sent: "Danke, Ihre Nachricht ist angekommen.",
    next: "Wir melden uns bei Ihnen.",
    // Ask the client about everything below. The way the answer comes must be "required".
    answerBy: "mail" as "mail" | "phone",
    email: "required" as Need,
    phone: "optional" as Need,
    // Only for "booking":
    people: null as { max: number; more: string } | null, // { max: 8, more: "Mehr als 8 Personen? Bitte rufen Sie an." }
    // The page says these three rules in words next to the form. No answer yet = leave the TODO, never guess.
    minNotice: "TODO: Wie kurzfristig darf man anfragen?" as Notice | Todo, // { days: 1 } = at the latest the day before, { minutes: 60 }, { minutes: 0 }
    maxDaysAhead: "TODO: Wie weit im Voraus?" as number | Todo,
    lastBookingMinutesBeforeClosing: "TODO: Letzte Uhrzeit vor Schluss?" as number | Todo, // minutes, also before a lunch break
    slotMinutes: 30,
  },
};
