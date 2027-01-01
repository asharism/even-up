<p align="center">
  <img src="src/app/icon.svg" width="72" height="72" alt="">
</p>

<h1 align="center">Even Up</h1>

<p align="center">
  <strong>Split shared costs with people you know, and always see who owes whom.</strong><br>
  Every group lives in a Google Sheet in its creator's Drive. There is no Even Up database.
</p>

<p align="center">
  <a href="https://even-up-split.netlify.app"><strong>Open Even Up</strong></a>
  &nbsp;·&nbsp; <a href="#what-you-can-do">Features</a>
  &nbsp;·&nbsp; <a href="#security-and-privacy">Security and privacy</a>
  &nbsp;·&nbsp; <a href="#self-hosting">Host it yourself</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/group-dark.webp">
    <img src="docs/images/group-light.webp" width="300" alt="A group called Lake cabin on a phone. Ana is owed $196.75, and Settle up lists the two payments that make everyone even.">
  </picture>
  &nbsp;
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/split-dark.webp">
    <img src="docs/images/split-light.webp" width="300" alt="Adding a $60 expense on a phone, split by shares: Ana has 2 shares and pays $30, Bo and Cy have 1 each and pay $15.">
  </picture>
</p>

For a trip, a shared home or a regular dinner. Even Up runs in the browser on a phone or a computer, with
nothing to install. It works in US dollars and keeps track only: you pay each other the way you already do.

## How it works

1. **Sign in with Google and make a group.** Even Up creates a Google Sheet for it in your Drive.
2. **Add the people** who share the costs. A name is enough; they don't need an account.
3. **Add expenses** as they happen. Even Up works out everyone's share.
4. **Settle up.** See who should pay whom, pay each other, and record it.

Invite others whenever you like, to add expenses with you or just to look.

## What you can do

### Keep a group for everything you share

Make as many groups as you need, one for each trip, home or habit. The list of groups says where each of the
latest ones stands, so you can see what you owe without opening them.

### Split it the way you agreed

An expense is split equally between everyone unless you say otherwise. Untick anyone who wasn't part of it,
or choose another way:

- **Equally:** everyone ticked pays the same.
- **Amounts:** type what someone owes. Whoever you leave empty shares the rest.
- **Percent:** the same, with parts of 100%.
- **Shares:** someone with 2 shares pays twice as much as someone with 1.

Every split adds up to the exact cent.

### Settle up without the arithmetic

**Balances** show who is owed and who owes. **Settle up** then gives you two ways to get even:

- **Fewer payments** is the short way. You may pay someone you shared nothing with.
- **Who owes whom** goes pair by pair, from what those two people actually shared.

Pay each other as you normally would, then press **Record**, and the balances follow.

### Find any expense, and pause the ones in dispute

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/expenses-dark.webp">
    <img src="docs/images/expenses-light.webp" width="340" alt="The list of expenses under a month heading. Each has its date at the left, what it was for, who paid and the amount. Boat hire is marked On hold.">
  </picture>
</p>

Expenses are grouped by month, newest first. Each shows its date, what it was for, who paid and how much.
A longer list can be searched by description or by who paid. Open an expense for everyone's share.

Disagree about one? Open it and press **Put on hold**. It stays in the list for everyone, marked **On hold**,
but counts for nothing in the balances or in Settle up, and the group says how much is on hold. **Take off
hold** counts it again in full. The first time a group uses this, anyone with an older copy of Even Up still
open is asked to reload.

### Share it, and choose who can change it

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/share-dark.webp">
    <img src="docs/images/share-light.webp" width="340" alt="Sharing a group by email with Can edit or Can view, and the list of who has access.">
  </picture>
</p>

Press **Share**, enter someone's Google email, and Google emails them an invite link. You can also
copy the link and send it yourself. The link alone gives nobody access, unless someone has opened the Sheet to
more people in Google Sheets.

- **Can edit** lets them add and change expenses, payments and people.
- **Can view** lets them see everything and change nothing. They are never part of a split, a balance or a
  payment, so don't add them under **People**.

**Who has access** lists who the group is shared with. You can switch someone between the two or remove
them, but not the owner. People who can edit can do this too, unless the owner turned that off in Google Sheets.

If the Sheet is also open to anyone with its link, to a whole organization or to a Google Group, the list says so.
Someone you remove may then still get in that way, and Even Up tells you before you confirm. A Google Group is one
entry: removing it removes all its members at once. Access for a link or an organization can only be changed in
Google Sheets, under **Share**.

The first time someone opens your invite, they sign in with the email you invited, press **Choose the file**
and select the group's Sheet. Google asks for this once per person and group. After that, it is in their list.
If Google tells them access is blocked, the site's Google app may still be
[in Testing](SELF-HOSTING.md#5-let-other-people-in), where only people its owner has listed can sign in.

### It knows which one is you

Even Up asks once per group **which one is you**. It then says "You owe" or "You are owed", and starts new
expenses with you as the payer. You can change the answer under **People**. It is kept in this browser,
separately for each Google account, and the Sheet always holds real names. It is a convenience, not proof of
who added something.

### Take a tour, if you want one

A short tour points at each part of the page and says what it is for. Nothing can be pressed or changed while
it runs. It is offered at the top of the page until you take it or say **Not now**, and **Tour** starts it again. The list of groups has a short one, a group has the rest, and viewers see only what they can use.

### At home on a phone, a computer, and in the dark

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/desktop-dark.webp">
    <img src="docs/images/desktop-light.webp" width="800" alt="The same group on a computer: your groups at the left, and Balances and Settle up side by side above the expenses.">
  </picture>
</p>

The same app fits a small phone and a wide screen. On a phone, **Add expense** and the parts of the group are in a
bar at the bottom, by your thumb. On a wide screen, a narrow bar at the left
has your groups and the parts of the open one as icons. Open it to see their names, and it stays that way in this browser. When you scroll down a group, a
small header keeps its name and where you stand in view. Your browser's Back button closes what is open first,
and asks before it drops an expense or a payment you were typing.

Even Up follows your device's light or dark setting, or you can choose one under **Settings**.

### Look back with a Recap

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/recap-dark.webp">
    <img src="docs/images/recap-light.webp" width="300" alt="A Recap card with the biggest expenses of Lake cabin. Each has its date, its full amount and your part of it.">
  </picture>
  &nbsp;
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/summary-dark.webp">
    <img src="docs/images/summary-light.webp" width="300" alt="The preview of a picture to share, with the group's name, dates, total and busiest day. My share and Biggest expenses are switched off.">
  </picture>
</p>

Press **Recap** under your balance for a group at a glance, one card at a time or all on one page: your share of the
total, the biggest expenses and your part of each, what you paid up front for others, the busiest month or day, what
keeps coming up, the payments, and where you stand today. Choose this year, last year or all time. Expenses on hold
aren't counted. Viewers, and anyone who hasn't said who they are, see only the cards about the whole group.

**Share a summary** at the end makes a picture to send. You always see it first. It has the group's name, the period,
the total, the number of expenses, the busiest month or day, and how many expenses on hold aren't counted. Your share and the biggest expenses are added only if
you switch them on, and Even Up never adds anyone's name, balance or payments. A description you typed is shown as it is.
The picture is made in your browser: nothing is uploaded, and there is no public link. Where a browser can't share
pictures, you download it instead.

<!-- New features: add a "###" section here, above "Security and privacy". -->

## Security and privacy

**There is no Even Up server or database.** Even Up is a set of plain web pages. The app sends your expenses
straight from your browser to Google, and never to whoever runs the site.

- **The data stays in Google Drive.** Each group is a Google Sheet in the Drive of whoever created it. They can open,
  copy, download or delete it without Even Up.
- **It can't look around your Drive.** Even Up asks Google for one permission, `drive.file`. It lets the app
  read and change only the files it made and the ones you choose for it. Google enforces that limit.
- **Your sign-in is kept for one tab, for about an hour.** Google's access token is in that tab's session storage,
  so you stay signed in when you reload the page. It never goes into cookies, your Sheets or the storage that all
  tabs share. Signing out removes it, and Google stops accepting it after about an hour. Even Up never sees your password.
- **View only is enforced by Google.** People with Can view are Viewers of the Sheet itself. Google refuses
  their changes, whatever they do to the app.
- **The page is restricted.** The site is sent with a Content-Security-Policy: only scripts from the site's own address
  and Google's scripts for signing in and choosing a file can run, and the page can connect only to this site and the
  Google services it needs. Other headers stop other sites from showing Even Up inside theirs, and turn off the camera, microphone and location.
- **No analytics, ads or tracking** in Even Up's own code. Besides its own scripts, that code loads only Google's,
  for signing in and choosing a file.

### What this doesn't protect you from

- **Anyone who can edit a group can change anything in it,** in the app or directly in the Sheet, where the
  app's checks don't apply. They can usually invite others too, so share with people you trust. Rows that no longer
  make sense are named and left out, but a believable false one is not caught.
- **Anyone who can view can see everything,** and can usually copy or download the Sheet.
- **Sharing set in Google Sheets counts too.** If you turn on access for "anyone with the link" or for a Google
  Group there, people get whatever that allows, even if Even Up lists them as Can view or you removed them. Even Up
  shows when a group is open like that, but not who gets in that way. It never turns that on by itself.
- **Google sees what Google normally sees.** Your groups are Google Sheets, so Google stores and handles everything in
  them under its own terms. Its sign-in script loads as soon as you open Even Up, and its
  file-choosing script when you open a shared group.
- **The website's host sees normal visits,** such as your internet address and the address of the page you opened. For
  a group, that address includes the ID of its file. The ID by itself gives nobody access, and the app never sends
  your expenses to the host.
- **The live site's host adds a script of its own.** Netlify, which hosts even-up-split.netlify.app, puts a script for
  its badge (`/.netlify/scripts/hud`) on every page. It isn't part of Even Up, and Netlify decides what it does. It
  comes from the site's own address, so the Content-Security-Policy lets it run.
- **A script running on the page could read your sign-in,** and use it until it expires to reach the files Even Up can.
  The rules above about which scripts may run are there to prevent that. They let in Google's and the host's.
- **Closing a tab doesn't always erase the sign-in.** A tab you duplicate starts with a copy of it, and a browser may
  bring it back when you reopen a closed tab or restore a session. On a shared computer, sign out.
- **Some things stay in this browser** (local storage): the theme you picked, whether the bar at the
  left is open, that you have signed in before, when you last signed out, that you've seen the tour, whether to ask which Google account to use next time, and for each group which person is you
  and who paid last. Those last two are stored with Google's ID for your account and the ID of the group's file, and
  stay after you sign out. Never Google's token, your email address or your expenses.
  Each tab also remembers how far down each page you were, until you close it.
  Clearing the site's data removes all of this. Separately, the browser's own history may keep the names of groups you
  opened and their addresses.
- **Signing out covers this browser only.** It signs out every Even Up tab open in it, and the next sign-in asks which
  Google account to use. (**Use another account**, on the page for opening a shared group, affects only that tab.) If the browser blocks site data, sign out in each tab. It doesn't sign you out of Google.
- **Signing out doesn't withdraw the permission.** Even Up forgets the token, but to take the permission back
  remove Even Up from your Google Account's third-party connections.
- **Deleted expenses stay in the Sheet,** marked as deleted, and Google keeps older versions of the file.
- **The site's Google client ID and API key are public.** That is by design, and they open nobody's data. Whoever
  runs a copy must [restrict them](SELF-HOSTING.md#2-set-up-google-cloud) so other sites can't use them.
- **You trust whoever runs the copy you use,** because they choose the code it serves. If you host it yourself,
  that is you, and its safety also depends on your own Google and hosting accounts.

## Good to know about your data

- Make changes in the app, not in the Sheet. The Sheet's first tab says so, and the other tabs show a warning.
- If a row was changed by hand and no longer makes sense, the app names it and leaves it out of the balances.
  **File > Version history** in Google Sheets can restore an earlier copy.
- To back a group up, use **File > Make a copy** in Google Sheets, or **File > Download > Microsoft Excel (.xlsx)**.
  Don't use CSV: it saves only one tab.
- Deleting a group moves its Sheet to the creator's Drive trash.
- Signing in lasts about an hour, in one tab. Reloading the page keeps it; a new tab asks again.
  When the hour is up, sign in again with the same account and what you were typing is still there. With a different
  account, the page starts over, so nothing is saved in the wrong person's name.

## Self-hosting

Even Up is a static website, so you can run your own copy with your own Google project. The
**[self-hosting guide](SELF-HOSTING.md)** starts from nothing: the Google Cloud setup, each setting and where to
find it, running it on your computer, putting it on Netlify, and what to do when something doesn't work.

## For developers

Next.js, exported as static files, with Google Sheets as the only storage. It needs Node.js 22 or newer.
[Run it on your computer](SELF-HOSTING.md#3-run-it-on-your-computer) first, then check changes with:

```sh
npm run lint
npm run typecheck
npm test
npm run build      # writes the site to out/
```

[implementation-notes.md](implementation-notes.md) explains how it fits together, how the Sheet is laid out, and
the decisions and known limits behind it.

## License

[Apache License 2.0](LICENSE)
