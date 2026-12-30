// How a visitor can be reached, and how the business can be reached.
export type Need = "none" | "optional" | "required";
export type ContactRules = { email: Need; phone: Need; answerBy: "mail" | "phone" };

/** The answer needs an address: that field must be required. Returns what is wrong in business.ts, or "". */
export function contactFault(f: ContactRules): string {
  const field = f.answerBy === "phone" ? "phone" : "email";
  return f[field] === "required" ? "" : `business.ts: form.answerBy is "${f.answerBy}", so form.${field} must be "required"`;
}

/** What is wrong with a filled-in mail address or number. Empty is fine here; required fields are checked before. */
export function contactProblem(field: string, value: string): string {
  const text = value.trim();
  if (field === "email" && text && !/^\S+@\S+\.\S{2,}$/.test(text)) return "Bitte eine gültige E-Mail-Adresse eingeben, zum Beispiel name@beispiel.de.";
  if (field === "phone" && text && (!/^[+\d\s()/.-]+$/.test(text) || text.replace(/\D/g, "").length < 6)) return "Bitte die Telefonnummer prüfen: mindestens 6 Ziffern, keine Buchstaben.";
  return "";
}

/** Link for a German number as people write it: "0571 / 123-45" becomes "tel:+4957112345". */
export function tel(phone: string): string {
  const number = phone.replace("(0)", "").replace(/[^\d+]/g, "");
  return `tel:${number.startsWith("+") ? number : number.startsWith("00") ? `+${number.slice(2)}` : `+49${number.replace(/^0/, "")}`}`;
}
