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
by name: Read me first (notice only), Members, Expenses, Payments, Balances, About (schema version: 1, or 2 once an expense
has been on hold).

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
- **Sign-in:** the token is kept for the tab; see "Keeping the sign-in". An expired one keeps the page and any open form as they are, for the
  same account only; see "Changing accounts and signing out".
- **Delete** moves the file to the Drive trash and is offered only to people Google lets do that.
- **CSP:** Next.js writes inline scripts, so the build adds a hash for each. Styles need
  `'unsafe-inline'`. Google doesn't publish a CSP for Picker; the list came from watching it load. Scripts from
  `apis.google.com` are limited to `/js/api.js` and `/_/scs/`, so that a page with injected HTML couldn't load others
  from there. The price: if Google moves them, choosing a file breaks until the policy is changed.
- **Hosts:** the live site is on Cloudflare Workers static assets, with no Worker script (`wrangler.jsonc`). It was on
  Netlify until December 2026, and `netlify.toml` still works. Both read
  `out/_headers`, but Cloudflare drops a line over 2,000 characters with only a warning, so the build stops first. Where
  they differ: Cloudflare redirects `/group.html` to `/group` (307, keeping the query), and doesn't correct `/GROUP`.
  Both make browsers check every file again on each visit, hashed ones too. Wrangler is a pinned `npx` command, because
  as a dependency it would add about 90 packages to every install. The price: the lockfile doesn't cover it.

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

## Using it on a phone

- **Dialogs** hang from the top of the *visual* viewport, because an iPhone's keyboard covers the page
  without resizing it. The footer, with Save, the amount left to assign and any error, never scrolls.
- **Touch sizes** use `pointer-coarse:`, not a width: a sideways iPhone is wider than `md`. Fields keep
  16px text there, or Safari zooms in on them.
- **Split editor:** amounts nobody typed share what is left (`split-entry.ts`). It only fills in the
  form; `validation.ts` still decides what can be saved. Editing a saved split counts as all typed.
- **Rows open the form**, and Delete is inside it, so two small icons per row are gone.
- **The list of groups** reads up to 10 groups to say how to settle them, and reads one again only when
  Drive's modified time changes or this page saved to it. Google allows 60 reads a minute per person.
- **Remembered on the device** (`device.ts`): which person is you and who paid last, per account and
  group; that someone has signed in before; whether the rail is open; whether the next sign-in should ask for an account; and when someone last signed out. Never the token
  or an email address. While the account isn't known, who paid last is neither saved nor used.
- **Notices** are a plain `role="status"`. Base UI's toast has `role="dialog"`, which would stop
  refreshing while it shows.
- **Not done:** undo for deletes, because saving refuses deleted rows on purpose.

## The layout

- One page scrolls. The rail stays put, and the list of expenses is last, so nothing hides below it.
- **The compact header** is an overlay that is always mounted. Showing it moves nothing, and hiding it can't
  close a form opened from it. A 48px marker at the end of the title block turns it on when fully gone and off
  when fully back; between the two it stays as it was, so it can't flicker at the edge.
- **People and Share are panels**, not sections, so they are one press away at any depth and the place in the
  list is kept. The open one is in the address (`panel=`), so Back closes it and a reload keeps it. The invite
  link never contains it.
- **From 768px, forms open at the right** and the list stays readable beside them. They are still modal: the
  checks for unsaved edits and for refreshing depend on that.
- **Keeping the place:** after a reload the group arrives late, so the browser can't restore
  the scroll. `use-keep-place.ts` does, per group in sessionStorage. Opening a group from a list starts at the top.
- **Back closes what is open first** (`use-back.ts`). Every form and question on top of the page has a history
  entry with the same address, so it works on phones too. A form with typed text asks before closing, and while it
  asks, Back means "keep editing". Nothing closes while it saves. Browsers skip entries added without the user
  doing something on the page, which is why there is a spare one and why `history.back()` in a test proves little:
  check with the browser's own button. Known limits: three presses in a row with nothing touched in between do leave
  a form with typed text, and after reloading with a form or panel open, a press or two does nothing visible.
- **People and Share stay in the page once opened**, hidden. So what was typed or chosen is still there when they
  open again, and what happened to a change that was still saving is said in a notice.
- Signing out clears the list of groups, which outlives the pages, so the next person doesn't see it.
- **Jumps** to Balances and Expenses make no history entries and don't animate: the list can be very long.
- **In the list of expenses** the month is a heading, so the date block shows the weekday instead. Payments
  aren't grouped and keep the month.
- **From 1800px** the rail, the page and the column with the months grow together, so rows get only a little longer.
- **The rail starts folded** to icons from 1024px, and the choice is kept in the browser. It is an attribute on `<html>`
  that an inline script sets before the first paint, because the exported page can't know the choice and would jump.
  Styles use `folded:`. Names stay in the page for screen readers, and `RailTip` shows them on hover and focus. Groups
  show two initials, so two groups can look alike until their tooltip. From 768 to 1023px the rail is as it was: icons
  with small names and no button, as there is no room to open it.
- **The rail** lists up to 8 groups without balances, because each balance costs a read from Google.
- `useRemote` holds back a refresh under an open dialog only when it already has data. Otherwise the access
  list in the Share panel would never load.
- **Balance bars** grow from a center line: owed to the right, owing to the left. They only repeat the text.

## Rows in the lists

- An expense row is two lines at every width: description, then who paid. Both shorten with an ellipsis.
  Shares moved to the opened expense, which viewers can open too.
- The date is a block at the left, so the list can be scanned by day. The year appears above the day only
  when it isn't this year. A screen reader hears the full date, after the description.
- Payments and Settle up use two lines too: who pays, then whom. One line wrapped in odd places in a narrow
  column. Their names still wrap instead of shortening, because a viewer can't open a payment to read them.

## Keeping the sign-in

- The owner chose to stay signed in over a reload, knowing the price: any script running on the page can read the
  token in `sessionStorage` (`google/kept-token.ts`). Before, it was only in memory.
- It is kept with its expiry, when the person signed in, and the scope. Anything malformed, expired or for another
  scope is removed on load. The expiry is a minute before Google's and is compared with the clock at every use, not
  by a timer, so a computer that slept can't miss it. An expired token can stay in storage until that next use.
- **A sign-out also stores its time** in `localStorage`, and a token from before it isn't restored. The message to
  other tabs can't reach one that is closed or unloaded, and browsers bring `sessionStorage` back with such a tab.
  If the clock is set back after a sign-out, reloading asks for a sign-in until it has caught up. If it is set back
  between a sign-in and a sign-out elsewhere, a reopened tab can still come back signed in, for what is left of its hour.
- **The account is looked up again after a reload** (`RequireSignIn`), so that the same person can carry on when the
  session expires. If Google refuses the kept token at once, it can't be, and the page says it started over.
- **Copies:** browsers copy `sessionStorage` into a duplicated tab, and into one a page opens with an opener. The
  app's only such links, to Google Sheets, use `noreferrer`, which also means no opener.
- **No flash:** the exported home page is the sign-in screen. An inline script hides it when a token is kept, and
  `RequireSignIn` lifts that as soon as React has read the real state. React itself starts from "signed out", like
  the exported page, so nothing mismatches.

## Changing accounts and signing out

- **A session number** in `auth.ts` goes up when what is on screen stops belonging to whoever is signed in: at
  sign-out, and when a different account signs in after the hour is up. The signed-in part of the page is keyed on
  it, so everything starts over, typed text included.
- After an expiry the new token's account is looked up **before** the token is used. If the lookup fails, the page
  stays expired and nothing typed is lost. If it isn't known who was there before, it counts as someone else.
- **Saves with several requests** check the session right before each write, so a save one person began is never
  written by the next. A write already sent can't be called back.
- **Signing out tells the other tabs** through a `BroadcastChannel`. Browsers that block site data may not have it;
  then only that tab signs out. **Use another account** on an invite page doesn't tell them, because the other tab
  may hold a half-filled form.
- Google's `revoke` isn't called at sign-out: it withdraws the person's whole permission for Even Up, everywhere.
- Which person is you and who paid last stay on the device after signing out, under Google's ID for the account.

## Sharing from the app

- `drive.file` is enough: Google's API description (revision 20261215) lists it for
  `permissions.create`, `list`, `update` and `delete`, and for `about.get`.
- **Order:** read who has access, add the editor, and after any failure read again. Google can share
  and still answer with an error, for example when only its email failed. So the list decides, not the
  error text, and trying again can't email someone twice.
- Gmail addresses that differ only in dots, case or a plus tag count as the same person.
- Someone who could only look is made an editor. Google sends no email for that, and the app says so.
- Google may accept an address that has no Google account, so the app never claims it checked that.
- Access for a whole domain or "anyone with the link" is shown but can only be changed in Google Sheets.
  The app never creates it. It also doesn't offer to remove your own access.
- **Nobody is promised to be out** while the Sheet is open to a link, an organization or a Google Group. Google
  doesn't tell the app who those let in, so the text says "may still get in" instead of guessing.
- **The group's name in the invitation** is cut at 60 characters, and left out if it contains something like a link
  or an address. Any editor can rename the group, and the email comes from Google in the sender's name. A name such
  as "Trip.to Rome" is left out too, which costs little.
- Sharing doesn't go through `change()`, because nothing in the Sheet's tabs changes.

## Viewers

- A viewer is Google's `reader` on the file and nothing else. There is no list of viewers in the Sheet, so
  no format change, and older Sheets work as they are.
- What someone may do comes from Drive's `capabilities` each time the group loads, never from the device.
  `whoIsYou` ignores an answer saved while they could still edit.
- Inviting an editor as a viewer changes nothing. Lowering access takes the switch under Who has access,
  so a mistyped invitation can't do it.
- The switch reads the list again after an error, like removing does, because Google may have made the
  change anyway. It isn't offered for the owner, for your own row, or while it isn't known which row is yours.
- Opening a group never writes. `change()` refuses when the loaded group is view-only, and when Google
  refuses a save it reloads the group. If access was lowered meanwhile, the open form closes and a notice
  says nothing was saved. The same goes for someone removed meanwhile. That loses what was typed, but it could no longer be saved.
- An open page learns about a new role when it is reloaded, refreshed or focused, or when a save fails.
- Someone switched to Can view can still edit if a Google Group or "anyone with the link" lets them.

## The tour

- Steps are data in `src/lib/tour.ts`. Each names what it points at; `tourTarget` marks that element. A step
  whose target isn't on the page is left out, so `viewer.test.tsx` lists the steps each page must have.
  A new feature needs a step, and a check that the viewer steps are still true.
- The steps go from the top of the page to the bottom. People and Share are behind buttons, so the tour points at
  those and says what is there, in the title on a wide screen and in the bar on a phone. It doesn't use the rail or
  the compact header, because that header is there but invisible at the top.
- **Own code, no library.** The guide is one native `<dialog>` over the whole screen. The browser keeps
  mouse, keyboard and screen reader away from the page behind it, and handles Esc. A tour library would add
  its own styles and focus handling to fit to ours, and a dependency to keep up, for about 100 lines.
- The dialog has no `role` attribute on purpose. `use-remote` skips refreshing while an element with
  `role="dialog"` is open, to protect a form. The tour has nothing to lose, so data and access stay fresh.
- While open it measures every frame. That covers scrolling, turning a phone, data arriving, and the two
  buttons for each action, of which one is hidden. If a target disappears it goes to the nearest step left.
- A target is scrolled clear of the compact header and the month under it. One in the phone's bar
  (`data-fixed`) is always in view, so the page doesn't move.
- The caption goes where there is more room. A section longer than the screen gets it above.
- Nothing in it animates.
- The offer is part of the page and is there from the first moment, so nothing jumps. It shows even while
  "Which one is you?" is asked. The answer is kept in the browser as `product-tour`: `home` after the part
  on the list of groups, so that a group still offers the rest, and `done` after that. The old tour's
  answer (`tour`) is ignored, so everyone is offered the new one once. Skipping
  the part on the list of groups counts as having taken it, because a new user may only want to press New
  group. **Not now** means `done` on either page.
- Before signing in and while a group loads there is nothing to point at, so there is no Tour button.
- The form dialogs still don't animate for people who ask for less motion.

## Who "you" are

- The key is Google's `permissionId` from `about.get` plus the group's ID. It is looked up again after
  each sign-in. If that fails, the app uses real names and doesn't ask.
- An answer that names someone no longer in the group is ignored, so the app asks again. If a Members row
  can't be read, it waits instead.
- In a new group the question sits below People, so it doesn't push the name field away.
- "You" is only wording (`you.ts`). Members and everything written to the Sheet keep real names.
- "You owe" is your whole balance, not the first suggested payment.
- A blank payment starts with the settle-up payment that involves you, so if you are owed money someone
  else is the payer. Otherwise it starts from you.

## Expenses on hold

- `netBalances` and `directDebts` skip held expenses themselves, so no screen can forget to.
- **Column L, "On hold",** exists only once a group has used a hold. TRUE is held; FALSE and blank are not;
  anything else is a bad row.
- **The first hold also changes the schema version from 1 to 2.** It writes the heading, then the version,
  then the row, as three requests: Google doesn't say that several ranges in one request succeed or fail
  together, and stopping between these three leaves a group that works and can be tried again. Copies of the app from
  before holds accept only 1, so they ask for a reload rather than count the expense, and can't save or
  rewrite the Balances tab. Groups that never use a hold stay on 1 and work with either.
- **Still possible with an older copy left open:** it shows the old numbers until it refreshes or saves. A
  save it had already begun when the hold landed goes through, but it writes only columns A to K, so the
  hold stays. It may also write its old numbers to the Balances tab; the next change puts them right.
- **Going back:** a release of the app from before holds can't open groups that are on 2.
- Saving an expense never writes column L, so an edit can't undo a hold. Holding writes the whole row, with
  the same version check, and the same small race, as any other save.
- If something was typed in column L of an older Sheet, it is ignored, and holding asks to clear it first.
- Holding acts at once, so it is off while the form has unsaved changes.
- **Not done:** a reason, who placed the hold and when, holds on payments, and a filter for held expenses.

## The Recap

- `src/lib/recap.ts` decides everything, and the components only show it. Whether someone may see personal cards
  is decided in there too, from the group's `canEdit` and its members, so no view can forget it.
- **Period:** the expense date. "Under a year" and "under 3 months" are measured from the first to the last counted
  expense. All time shows the dates it covers. Expenses dated later this year count, as they do in the balances.
- **Busiest** is by amount, not by number of expenses. Quiet months or days in between are in the chart as gaps.
- **Biggest:** between equal amounts the newest comes first. **What keeps coming up:** at most 5, most often first,
  spelled as in the newest one.
- The note about expenses on hold counts those in the period. On the card for today it counts all of them, like the
  group page. Rows that need fixing are mentioned too.
- Cards are a native scroll-snap row, so swiping is the browser's own. Cards out of view are `inert`, or Tab and
  screen readers would wander into them. Back and Next use `aria-disabled` at the ends to keep the focus.
- **The picture** gets its content from `imageContent` in `src/lib/recap-image.ts` and nothing else, so a detail that
  is off can't be drawn. It is always olive, whatever the theme. It says how many
  expenses on hold are left out, without the amount.
- The file is made right after each switch, because Safari only shares directly after a tap. Until it matches the
  switches the button is off, so an older picture with more in it can't be sent.
- Only the first font is waited for, and a failure doesn't matter: its fallback is a local Arial, and where that is
  missing the browser fails the whole list, so there would be no picture.
- When the person changes, everything in the Recap starts over, and it also closes: `panel=recap` in the address would
  otherwise open it for the next person.
- The preview is the canvas itself: the Content-Security-Policy allows no `blob:` images, and needed no change.

## The olive accent

- The colors are the shadcn variables in `globals.css`: `--primary` is the accent, `--ring` a different
  lightness of it so a focused olive button still shows its ring. `icon.svg` repeats the light value.
  `--accent` stays neutral: in shadcn it is the menu hover background.
- Variables alone couldn't reach 4.5:1 for text and 3:1 for edges and focus, so the shared components
  changed a little: focus rings are solid, not half transparent; the primary hover is 90%, not 80%;
  outline buttons use the darker `--input` edge. In dark mode that also makes field backgrounds a bit lighter.
- "Is owed" amounts keep their bluer green, and the words beside them carry the meaning. Notices are
  neutral so they don't look like a button.

- `src/app/group/page.test.tsx` is the only test with a page (`happy-dom`): what disappears when the person changes is React
  state, which can't be seen in rendered text.
- `shadcn-variants.css` is the one file the app used from the `shadcn` package, copied from 4.24.1 (MIT), so the
  package and the 150 or so that came with it are gone. The command-line tool still works through `npx`.
- Unused parts of the stock shadcn components stay, except those that only served a component that was removed.

## To check with real Google accounts

**Checked on 2026-12-31** by the owner, at the Cloudflare address with the real Google client: signing in, opening a
group, and staying signed in after a reload. The served pages are identical to the build, with no script added by the host.

The rest hasn't been recorded as checked with real accounts: everything above was tested against the fake. Google's
real sign-in and Picker scripts were loaded with dummy credentials, which shows only that the CSP lets them load.

1. Sign in, refuse consent, close the window, and block pop-ups.
2. Create a group. The Sheet has six tabs in order, opens on the notice, the notice's link works, and
   editing a data tab by hand shows a warning. Try it from localhost too: Sheets might refuse a
   localhost address as a link.
3. Add an expense described as `=1+1`. It stays text.
4. As a second person with Editor access: open the invite link, choose the file in Picker (it should be
   the only one listed, and the console should show nothing blocked by the policy), save an expense, and see the group in the list after signing in again.
5. As that person before sharing: Picker is empty and the page's advice makes sense.
6. As a Viewer: choose the file in Picker, see everything with "View only" and no editing controls.
   Switch them to Can edit and back while their page is open, and refresh it.
7. Only Even Up files appear in the list of groups.
8. Two people edit the same expense: the second is refused. Two people add at once: both rows survive.
9. Leave the page open for over an hour with a form half filled, then sign in again and save. Then the same with a
   different account: the page starts over. Reload: still signed in, with no window from Google. Sign out, reload and
   sign in: Google asks which account.
10. Rename and delete a group. A member who isn't the owner doesn't see Delete.
11. If the site is on Netlify: `/group?id=…` opens directly, the security headers are present, and the build made no
    functions. `NETLIFY_NEXT_PLUGIN_SKIP` is mentioned in only one Netlify article.
12. Picker on a phone. Google documents a minimum width of 566 pixels, but its window measured 392 on a
    390 pixel screen in Chrome. What is inside it couldn't be seen with dummy credentials.
13. On an iPhone: the keyboard opens by itself for Amount, and Save stays above it.
14. Share a group: the email arrives and contains the Even Up link. See what happens with an address
    that has no Google account, with a work account that blocks sharing, and with someone already added.
    Repeat with Can view: the email says they can only look.
15. As an invited Editor who opened the file through Picker: sharing with a third person works.
16. Remove someone's access: they can no longer open the group.
17. Put an expense on hold in a group made before holds: column L gets its heading, About says 2, and the
    Balances tab leaves the expense out.
18. Share a Recap's picture from an iPhone and an Android phone: the share sheet opens, and the picture arrives.
