# Implementation notes

## Status (2026-12-28)

Storage and server work (SQLite, Drizzle, server actions) is on hold while the owner considers a
browser-only app backed by a shared Google Sheet. The existing storage code works and is kept as is.
No Google Sheets work has started.

What carries over either way:

- `src/lib/money.ts`, `validation.ts`, `balances.ts`, `dates.ts`: plain TypeScript, no storage.
- `src/components/`: views take a `Group` as props and make changes through `data`.
- `src/lib/data.ts`: the boundary. It holds the data shapes, the `DataActions` interface, and one
  line choosing the implementation (currently the server actions).

Tied to the current storage: `src/lib/{db,schema,store}.ts`, `src/app/actions.ts`, `drizzle/`, and the
loading code in the two `page.tsx` files. `createGroup` and `deleteGroup` also navigate, so a new
implementation has to do that too.

## Decisions not in the spec

- **Leftover cents** go to the largest remainder; ties go to whoever joined the group first. $100.00
  across three is 33.34, 33.33, 33.33, whoever paid.
- **Typed values are kept** with each split (cents, hundredths of a percent, shares), so editing shows
  what was entered.
- **Forms send text** and the server parses it with the same functions the form used, so the two sets
  of rules can't drift apart.
- **Zero is not a split value.** Leave the person out instead.
- **Joining later** never changes earlier expenses, including when they are edited.
- **Names are unique within a group**, ignoring case, because lists show only names.
- **Overpaying is allowed** and turns into a debt the other way.
- **Two debt views.** "Who owes whom" nets each pair from real expenses. "Fewer payments" matches the
  largest debtor with the largest creditor: at most one payment fewer than there are people, though
  not always the smallest possible number.
- **Limits:** $99,999,999.99 per amount and 1,000 shares per person keep arithmetic in exact integers.
- **SQLite's default journal, not WAL**, so a backup is one file.
- **Dates** are calendar days without a time zone.
