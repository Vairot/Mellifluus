# Table ordering: rules that must always be true

For reviews of the money and order code (`api/`, `lib/order/`, `js/order/`). Ask the reviewer to check every rule and to show,
for each broken one, a concrete sequence of events that breaks it. Change a rule only when the behaviour is meant to change.

1. A guest never pays by card without getting either the order or a refund. A refund that is not finished stays visible to staff until Stripe confirms it or staff tap "Erledigt", however long that takes.
2. No payment is ever both used for an order and refunded, or refunded twice (automatically, or automatically after staff refunded by hand).
3. One cart makes at most one order, however often requests, webhooks, reloads or second tabs repeat.
4. A card order exists only after Stripe reported the full amount (items plus tip) as paid, through a signed webhook or a server-side query.
5. Prices, sums, VAT and tip limits are computed and checked on the server. Nothing the phone sends sets a price.
6. A sold-out item is never accepted into a new order. A payment that arrives for one, or more than 15 minutes after closing, is refunded in full.
7. A guest is not left able to pay twice for the same thing: a second payable page exists only after the first is closed.
8. The guest can always tell what happened: ordered, not ordered and refunded, or still being checked.
9. Kitchen sees food only, bar sees drinks only, and every accepted order reaches its screens and the service screen.
10. Served work is not reopened by an out-of-date screen. "Tisch frei" never removes unpaid money or unserved food from the staff screens.
11. A cash order counts as paid only when staff tap "Bezahlt". With ORDER_CASH_FIRST=1 it reaches kitchen and bar only after that.
12. Every staff action needs the staff key. A guest cannot read or change another guest's order without knowing its random id.
13. Text typed by a guest (name, note) is only ever shown as text, never run as HTML.
14. The live site takes no test payments and no live Stripe keys, and takes no orders without a database.
15. Missing allergen or additive data is never shown as "none".
