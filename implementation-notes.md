# Implementation notes

The first version kept data in SQLite behind a Next.js server; git history has it (up to `0df4857`).
The owner then chose Google Sheets and a static site, so that everyone in a group can use the app.

## How it fits together

- `src/lib/money.ts`, `validation.ts`, `balances.ts`: plain logic, no storage.
- `src/lib/sheet-format.ts`: the tabs and columns, and turning rows into data and back.
- `src/lib/store.ts`: everything the app does to a group, including conflict checks.
- `src/lib/google/`: sign-in, Picker, and the REST calls. All requests go through one function.
- `test/fake-google.ts`: answers like Google at the HTTP level. Only tests import it.

## The spreadsheet

One `spreadsheets.create` request makes the whole file, so a group is never half made. Tabs are found
by name: Read me first (notice only), Members, Expenses, Payments, Balances, About (schema version).

- Data rows start with `ID`, `Version`, `Deleted`. An expense is one row, with its splits as JSON, so an
  expense and its splits are saved in one write.
- Amounts are integer cents. A readable dollar column sits beside them and must match, so editing just
  one of the two is noticed.
- Text is written with `RAW`, so it is never run as a formula.
- Deleting marks the row. A blank row is ignored; a row erased by hand can't be detected.
- The group's name is the file's name. Expenses keep a summary with names as they were when saved.
- Protection on the data tabs only warns. It doesn't stop anyone, or the app, from writing.

## Saving, and what can still go wrong

Every save re-reads the group, validates the form against it, compares the row's version with the one
the user opened, then writes one row.

- **Remaining race:** Sheets has no "write only if unchanged". If two people save the same row within
  the moment between one's read and write, the later one wins. If someone sorts or inserts rows by
  hand in that same moment, the wrong row could be overwritten. Version history can undo both.
- **Lost answers:** a form picks its row's ID when it opens. After a dropped connection or a server
  error the app looks for that ID, and never sends the write again by itself. Pressing Save again
  reuses the ID.
- **Late arrival:** if a write that seemed lost reaches Google after both that check and a second Save,
  the row can appear twice. Both copies are then flagged and left out, not counted twice.
- **Bad rows** are named by tab and row, and left out of the balances. Nobody they mention can be
  removed until they are fixed.
- **The Balances tab** is a second, separate write after each change. If it fails, the change is still
  saved and the app says so. The tab carries the time it was worked out.
- There is no server, so the checks run in each person's browser. Anyone with edit access to the Sheet
  can bypass them by editing it; reading validates every row for that reason.

## Google choices

- **Listing groups:** all spreadsheets Drive returns under `drive.file`, with no `appProperties` marker.
  Google documents those as private to the app but doesn't say whether other users of the app see them.
- **Invite link:** simply the group's address. If Google says the app can't open the file, the page
  offers Picker, limited to that file with `setFileIds`.
- **Sign-in:** the token stays in memory. An expired one keeps the page and any open form as they are.
- **Delete** moves the file to the Drive trash and is offered only to people Google lets do that.
- **CSP:** Next.js writes inline scripts, so the build adds a hash for each. Styles need
  `'unsafe-inline'`. Google doesn't publish a CSP for Picker; the list came from watching it load.

## Decisions not in the spec

- **Leftover cents** go to the largest remainder; ties go to whoever joined first. $100.00 across three
  is 33.34, 33.33, 33.33, whoever paid.
- **Zero is not a split value.** Leave the person out instead.
- **Joining later** never changes earlier expenses, including when they are edited.
- **Names are unique within a group**, ignoring case, because lists show only names.
- **Overpaying is allowed** and turns into a debt the other way.
- **Two debt views.** "Who owes whom" nets each pair from real expenses. "Fewer payments" matches the
  largest debtor with the largest creditor: at most one payment fewer than there are people, though
  not always the smallest possible number.
- **Limits:** $99,999,999.99 per amount and 1,000 shares per person keep arithmetic in exact integers.
- **Refreshing waits** while a form is open, so it can't take the form away.

## To check once the real Google client exists

Everything above was tested against the fake. Google's real sign-in and Picker scripts were loaded with
dummy credentials, which shows only that the CSP lets them load.

1. Sign in, refuse consent, close the window, and block pop-ups.
2. Create a group. The Sheet has six tabs in order, opens on the notice, the notice's link works, and
   editing a data tab by hand shows a warning. Try it from localhost too: Sheets might refuse a
   localhost address as a link.
3. Add an expense described as `=1+1`. It stays text.
4. As a second person with Editor access: open the invite link, choose the file in Picker (it should be
   the only one listed), save an expense, and see the group in the list after signing in again.
5. As that person before sharing: Picker is empty and the page's advice makes sense.
6. As a Viewer: the read-only notice appears and saving is refused politely.
7. Only Even Up files appear in the list of groups.
8. Two people edit the same expense: the second is refused. Two people add at once: both rows survive.
9. Leave the page open for over an hour with a form half filled, then sign in again and save.
10. Rename and delete a group. A member who isn't the owner doesn't see Delete.
11. On Netlify: `/group?id=…` opens directly, the security headers are present, and the build made no
    functions. `NETLIFY_NEXT_PLUGIN_SKIP` is mentioned in only one Netlify article.
12. Picker on a phone. Google's minimum width for it is 566 pixels.
