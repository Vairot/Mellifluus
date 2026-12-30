import assert from "node:assert/strict";
import { test } from "node:test";
import { contactFault, contactProblem, tel } from "../src/lib/contact.ts";

test("the way the answer comes must be a required field", () => {
  assert.equal(contactFault({ email: "required", phone: "none", answerBy: "mail" }), "");
  assert.equal(contactFault({ email: "optional", phone: "required", answerBy: "phone" }), "");
  assert.match(contactFault({ email: "optional", phone: "optional", answerBy: "mail" }), /form\.email must be "required"/);
  assert.match(contactFault({ email: "required", phone: "optional", answerBy: "phone" }), /form\.phone must be "required"/);
});
test("an empty optional field passes, a wrong entry does not", () => {
  assert.equal(contactProblem("email", " "), "");
  assert.equal(contactProblem("phone", ""), "");
  assert.equal(contactProblem("email", "a@b.de"), "");
  assert.match(contactProblem("email", "a@b"), /gültige/);
  for (const wrong of ["123", "0571-", "0571 12345 abc", "ruft mich an", "12345x67"]) assert.match(contactProblem("phone", wrong), /prüfen/, wrong);
  for (const fine of ["0571 / 123-45", "+49 (0)571 12345", "0571.12345"]) assert.equal(contactProblem("phone", fine), "", fine);
});
test("readable numbers become links", () => {
  for (const number of ["0571 / 123-45", "(0571) 12345", "+49 571 12345", "+49 (0)571 12345", "0049 571 12345"]) assert.equal(tel(number), "tel:+4957112345", number);
  assert.equal(tel("+43 1 234567"), "tel:+431234567");
});
