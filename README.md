# Even Up

Split shared costs with people you know and see who owes whom, in US dollars.

Even Up is a static website with no server and no database. Each group is a Google Sheet in its
creator's Drive. The browser talks to Google directly, and the app can open only the files it created
or that you chose for it (the `drive.file` permission).

## Google Cloud setup

You need this once, in any Google account. None of these values is a secret: they are visible in the
finished site, and the restrictions below are what protect them.

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project. Note its
   **project number**, shown on the dashboard.
2. Under **APIs & Services > Library**, enable **Google Sheets API**, **Google Drive API** and
   **Google Picker API**.
3. Under **Google Auth Platform**, set up the consent screen with the audience **External**. Under
   **Data access**, add only the scope `https://www.googleapis.com/auth/drive.file`.
4. Under **Clients**, create a **Web application** client. Add your site addresses as **Authorized
   JavaScript origins**: `http://localhost:3000` and later `https://YOUR-SITE.netlify.app`. No
   redirect address is needed, and Even Up never uses the client secret.
5. Under **APIs & Services > Credentials**, create an **API key** and restrict it:
   - Websites: `http://localhost:3000/*`, `https://YOUR-SITE.netlify.app/*` and
     `https://docs.google.com/*`. Picker runs on that last one and fails without it.
   - APIs: Google Picker API only.
6. Under **Audience**, either add everyone's Google account as a test user (up to 100, and Google
   makes them approve the app again every 7 days), or press **Publish app**. `drive.file` is a
   non-sensitive scope, so it needs only Google's basic verification.

## Run it on your computer

Needs Node.js 22 or newer.

```sh
npm install
cp .env.example .env.local   # then fill in the three values
npm run dev                  # http://localhost:3000, reachable from this computer only
```

| Setting | Value |
| --- | --- |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Client ID from step 4 |
| `NEXT_PUBLIC_GOOGLE_API_KEY` | API key from step 5 |
| `NEXT_PUBLIC_GOOGLE_APP_ID` | Project number from step 1 |

If any is missing, the app says which. Without the API key or the project number everything works
except opening groups that other people share. The address must be exactly `http://localhost:3000`, so
the app won't start on another port if that one is taken.

## Put it on Netlify

1. Create a Netlify site from this repository. `netlify.toml` already has the build command, the
   folder to publish (`out`) and the Node version.
2. Add the three settings above as environment variables. They are built into the site, so **deploy
   again after changing them**.
3. Add the site's address to the client (step 4) and the API key (step 5).

The build also writes `out/_headers` with the security headers, including a Content-Security-Policy
that allows only this site and the Google addresses it needs.

## Share a group

1. In the group, enter the person's Google email under **Share this group**, choose **Can edit** or
   **Can view**, and press **Share and email them**. They become an Editor or a Viewer of the Sheet, and
   Google emails them the invite link.
2. You can also send the invite link yourself. The link alone gives nobody access.
3. The first time, they sign in with that email, press **Choose the file** and select the group's
   Sheet. Google requires this once per person before the app may open a file someone else made. After
   that the group is in their list.

**While the Google app is in Testing**, only people listed as test users (setup step 6) can sign in.
Google still emails anyone else you invite, but they can't get into Even Up until you add them there.

**Viewers** see everything in the group but can't change it, and Google enforces that. They aren't one of
the people, so they are never in a split, a balance or a payment. Don't add them under **People**.

**Who has access** lists everyone who can open the Sheet. There you can switch someone between Can edit
and Can view, or remove them, but not the owner. Editors can do this too, unless the owner turned that
off in Google Sheets.

## The tour

A short tour is offered once per browser, and the **?** at the top opens it again at any time. Inside a
group you can only view, it covers only what you can do there.

## Which one is you

Even Up asks once per group which person you are. It then says what you owe, and starts new expenses
with you as the payer. The answer is kept in this browser, separately for each Google account, and
can be changed under **People**. The Sheet always holds real names. It is a convenience, not proof of
who added something.

## Put an expense on hold

If you disagree about an expense, open it and press **Put on hold**. It stays in the list, marked **On
hold**, for everyone in the group, but counts for nothing in the balances or in Settle up. The group says
how much is on hold. **Take off hold** counts it again in full.

The first time a group uses this, anyone who still has an older copy of Even Up open is asked to reload.

## Your data

- Make changes in the app, not in the Sheet. The first tab says so, and the other tabs show a warning.
- If a row was changed by hand and no longer makes sense, the app names it and leaves it out of the
  balances. **File > Version history** in Google Sheets can restore an earlier copy.
- To back a group up, use **File > Make a copy** or **File > Download** in Google Sheets.
- Deleting a group moves its Sheet to the creator's Drive trash.
- Signing in lasts about an hour and ends when the page is reloaded, because the app never stores
  Google's token.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build      # writes the site to out/
```
