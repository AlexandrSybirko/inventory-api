# Glossary

## Employee

A warehouse worker who uses the API. Identified by a unique email and a display name. All Employees are equal: there are no roles. _Avoid_: User, Worker, Staff.

## Session

A period during which an Employee is authenticated. Starts at login, lasts exactly 7 days and is never extended. Ends early at logout. An Employee can have several Sessions at once (for example, on different devices). _Avoid_: Token (a token is only how a client proves it holds a Session).

## Public endpoint

An endpoint that can be called without a Session. Only `GET /health` and login are public. Every other endpoint requires a Session.

## Product

An item the warehouse keeps track of. Has a name, a SKU and a Unit. Never deleted, because its Movements must stay in the history. _Avoid_: Item, Good, Article.

## SKU

The unique code of a Product, compared ignoring case and surrounding spaces (including Cyrillic); stored trimmed and in lower case. Fixed when the Product is created. _Avoid_: Article number, Code.

## Unit

The unit of measure in which a Product's quantities are counted (for example `pcs`, `kg`, `l`). Free text. Cannot change once the Product has a Movement. _Avoid_: UoM, Measure.

## Movement

A record that a quantity of one Product entered or left the warehouse, together with the Employee who recorded it, the time, and an optional comment. Never changed or removed once recorded; a mistake is corrected by a new, opposite Movement. A Movement is either a Receipt or a Write-off. _Avoid_: Transaction, Operation, Entry.

## Receipt

A Movement that adds a quantity of a Product to the warehouse. _Avoid_: Intake, Income, Incoming.

## Write-off

A Movement that removes a quantity of a Product from the warehouse. Cannot take more than the current Stock of the Product. _Avoid_: Issue, Outgoing, Withdrawal.

## Stock

The quantity of a Product currently in the warehouse: the sum of its Receipts minus the sum of its Write-offs. Never negative. Derived from Movements, never entered by hand. A new Product has a Stock of zero. _Avoid_: Balance, Inventory level, Quantity on hand.
