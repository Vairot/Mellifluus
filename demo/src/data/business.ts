// The one place for facts. Pages, footer, search data, legal pages and the form all read from here.
// A fact that is not confirmed stays "TODO: ...". With live: true the check fails while a TODO is left.
import type { Need } from "../lib/contact.ts";
import type { Hours, Notice, Schedule, Season, Todo } from "../lib/hours.ts";

const live = false as boolean;

export const business = {
  live, // false = noindex and TODO allowed. This is the private demo: it stays false.
  url: "https://example.invalid",
  name: "Mellifluus",
  schemaType: "CafeOrCoffeeShop",
  what: "Specialty Coffee, Matcha und Frühstück, 100 % halal, in der Mindener Altstadt.",
  street: "Kampstraße 7",
  zip: "32423",
  city: "Minden",
  phone: "",
  email: "info@mellifluus.de",
  links: [{ label: "Instagram", url: "https://www.instagram.com/cafe.mellifluus/" }] as { label: string; url: string }[],

  // Confirmed by Vairot 2026-12-26, same as the live site.
  hours: {
    mo: [["09:00", "18:00"]], we: [["09:00", "18:00"]], th: [["09:00", "18:00"]],
    fr: [["09:00", "19:00"]], sa: [["09:00", "19:00"]], su: [["09:00", "19:00"]],
  } as Hours,
  seasons: [] as Season[],
  closedWord: "Ruhetag",
  holidays: { state: "NW", hours: [["09:00", "16:00"]] } as Schedule["holidays"],
  // From the café's Instagram post "Weihnachtsöffnungszeiten" (16.12.2026). [] = closed that day.
  specialDays: { "2026-12-31": [["09:00", "14:00"]], "2027-01-01": [] } as Record<string, [string, string][]>,
  // Holidays with closure, first and last day included.
  closures: [] as { from: string; to: string }[],

  legal: {
    owner: "TODO: Name und Rechtsform (vom Inhaber)",
    represented: "", // for GmbH/UG: managing director
    register: "", // court and number, if registered
    vatId: "TODO: USt-IdNr. (vom Inhaber)",
    taxNumber: "", // Steuernummer, shown only when vatId is empty
    hoster: "TODO: Hosting-Anbieter",
    formService: "", // company that delivers the form mails, with address and country
    authority: "Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (ldi.nrw.de)",
    updated: "30. Dezember 2026",
  },

  // Rules as on the live site: from opening until 30 minutes before closing, up to "8+" people.
  form: {
    kind: "booking" as "none" | "contact" | "booking",
    endpoint: "", // the demo never sends; the live site uses Web3Forms
    extra: {} as Record<string, string>,
    title: "Tisch reservieren",
    button: "Anfrage senden", // the form only sends a mail and counts no seats: a request, not a booking
    message: "Nachricht",
    messageRequired: false,
    sent: "Ihre Anfrage ist angekommen.",
    next: "Wir bestätigen Ihnen den Tisch per E-Mail oder Telefon.",
    answerBy: "mail" as "mail" | "phone",
    email: "required" as Need,
    phone: "required" as Need,
    people: { max: 8, more: "Bei 8+ fragen wir gleich nach der genauen Zahl." } as { max: number; more: string } | null,
    minNotice: { minutes: 0 } as Notice | Todo,
    // 60 days is our own sample for the demo (2026-12-31), not confirmed by the café. A live page asks again.
    maxDaysAhead: (live ? "TODO: Wie weit im Voraus?" : 60) as number | Todo,
    lastBookingMinutesBeforeClosing: 30 as number | Todo,
    slotMinutes: 30,
  },
};
