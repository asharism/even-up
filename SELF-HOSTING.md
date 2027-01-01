# Host Even Up yourself

This sets up your own copy of Even Up, from nothing to a working site. You need:

- a Google account, for the Google Cloud project
- [Node.js](https://nodejs.org/) 22 or newer, and [Git](https://git-scm.com/)
- a free [Cloudflare](https://www.cloudflare.com/) account, or another host for static files, to put it online

There is no server or database to run. See [Security and privacy](README.md#security-and-privacy) for what that
does and doesn't protect.

1. [Get the code](#1-get-the-code)
2. [Set up Google Cloud](#2-set-up-google-cloud)
3. [Run it on your computer](#3-run-it-on-your-computer)
4. [Put it online](#4-put-it-online)
5. [Let other people in](#5-let-other-people-in)
6. [Check that it works](#6-check-that-it-works)

[When something doesn't work](#when-something-doesnt-work) lists what each wrong setting looks like.

In the examples, replace `YOUR-NAME` with your Cloudflare account's `workers.dev` name ([step 4](#4-put-it-online)) and
`REPOSITORY-URL` with the address of this repository or your copy of it.

## 1. Get the code

```sh
git clone REPOSITORY-URL even-up
cd even-up
npm install
```

To have your host build the site each time the code changes, you need a copy of the repository in your own GitHub or
GitLab account. To deploy from your computer, you don't.

## 2. Set up Google Cloud

You need this once, in any Google account. It gives you three values. Tell them apart by how they look:

| Setting | Value | Looks like | From |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_GOOGLE_APP_ID` | Project number | `123456789012` | [Step A](#a-create-a-project) |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | OAuth client ID | `123456789012-abc123.apps.googleusercontent.com` | [Step D](#d-create-the-client-id) |
| `NEXT_PUBLIC_GOOGLE_API_KEY` | API key | `AIza` and then 35 more characters | [Step E](#e-create-and-restrict-the-api-key) |

**The client ID and the API key are two different things.** Google lists both on its **Credentials** page, and each
has its own list of website addresses, written differently:

| | OAuth client ID | API key |
| --- | --- | --- |
| Starts or ends with | Ends with `.apps.googleusercontent.com` | Starts with `AIza` |
| Used for | Signing in | Google's window for choosing a shared file |
| Its list of addresses is called | Authorized JavaScript origins | Website restrictions |
| How to write an address there | `https://even-up.YOUR-NAME.workers.dev`, nothing after it | `https://even-up.YOUR-NAME.workers.dev/*`, ends in `/*` |
| `https://docs.google.com/*` in the list | No | Yes, it is required |
| Limited to one API | No such setting | Yes, **Google Picker API** only |

**None of these is a secret.** They are visible to anyone in the finished site, and that is how Google designed
them. The restrictions in steps D and E are what protect them, so don't skip those. Google moves its menus now
and then, so names may differ a little.

### A. Create a project

In the [Google Cloud console](https://console.cloud.google.com/), create a project. Note its **project number**,
shown on the dashboard. It is digits only, and isn't the project *ID*, which contains words.

> **If this is wrong:** everything seems fine until someone opens a group that another person shared. They
> choose the file, but the group still doesn't open.

Do every step below in this same project. The client ID and the project number must belong together.

### B. Turn on three APIs

Under **APIs & Services > Library**, enable each of these:

- **Google Sheets API**
- **Google Drive API**
- **Google Picker API**

> **If one is missing:** without Sheets or Drive, the app says "The Google Sheets API or Google Drive API is
> turned off for this app." Without Picker, choosing a shared file fails.

### C. Set up the consent screen

This is the window where Google asks people for permission.

1. Under **Google Auth Platform**, set up the consent screen with the audience **External**.
2. Under **Data access**, add only this scope:

   ```text
   https://www.googleapis.com/auth/drive.file
   ```

3. Under **Audience**, add your own Google account as a **test user**.

> **If this is wrong:** if you aren't a test user, Google's window says access is blocked, with
> `access_denied`. A wider scope isn't needed. The app never asks for one, and adding one can make Google
> require a longer review.

### D. Create the client ID

This is the value for **signing in**. It ends with `.apps.googleusercontent.com`.

1. Under **Google Auth Platform > Clients**, create a client of the type **Web application**.
2. Under **Authorized JavaScript origins**, add `http://localhost:3000`. You add your site's address in
   [step 4](#4-put-it-online).
3. Copy the **client ID** into `NEXT_PUBLIC_GOOGLE_CLIENT_ID`. If what you copied starts with `AIza`, it is the API
   key from step E, not this.

No redirect address is needed, and Even Up never uses the client secret. Don't put the secret anywhere in the
project.

An origin is only the start of an address: `https`, the name, and a port if there is one. It has no path, no
`*` and no `/` at the end.

> **If this is wrong:** Google's sign-in window shows `origin_mismatch` when the site's address isn't listed
> exactly, or `invalid_client` when the client ID was copied wrongly. Changes can take from 5 minutes to a few
> hours to work.

### E. Create and restrict the API key

This is the value for **choosing a shared file**, and nothing else. It starts with `AIza`.

1. Under **APIs & Services > Credentials**, press **Create credentials > API key**. Don't open anything under
   **OAuth 2.0 Client IDs** on that page: that is the client ID from step D.
2. Open the new key and set **both limits**. A key needs the two together:

   | Limit | Choose | Then add |
   | --- | --- | --- |
   | **Application restrictions** | **Websites** | These three, each ending in `/*`:<br>`http://localhost:3000/*`<br>`https://docs.google.com/*`<br>`https://even-up.YOUR-NAME.workers.dev/*` |
   | **API restrictions** | **Restrict key** | Only **Google Picker API** |

   Google's own file window runs on `docs.google.com`, so choosing a file fails without it. If you don't know your
   site's address yet, leave the third one out and add it in [step 4](#4-put-it-online).
3. Save, and copy the key into `NEXT_PUBLIC_GOOGLE_API_KEY`. If what you copied ends with
   `.apps.googleusercontent.com`, it is the client ID, not this.
4. Open the key again and check that both limits are there.

Don't select the Sheets or Drive API for the key. Even Up reaches those with the person's own sign-in, not with the key.

> **If this is wrong:** signing in and your own groups work, but **Choose the file** opens a window with an error
> such as "API developer key is invalid" or "403. That's an error." With no limits at all nothing looks
> broken, but anyone could copy the key and use it as yours.

## 3. Run it on your computer

```sh
cp .env.example .env.local   # then fill in the three values
npm run dev                  # http://localhost:3000, reachable from this computer only
```

Open `http://localhost:3000` and sign in. Restart `npm run dev` after changing `.env.local`. Git ignores that
file, so your values stay out of the repository.

- If a setting is missing, the app says which one.
- Without the API key or the project number, everything works except opening groups that other people share.
- The address must be exactly `http://localhost:3000`, so the app won't start on another port if that one is
  taken. `http://127.0.0.1:3000` doesn't count as the same address.

The security headers are added by the build, so they aren't there when you run it this way.

## 4. Put it online

Even Up is set up for Cloudflare Workers, which serves the site as plain files. There is no Worker script, so Cloudflare
doesn't charge for visits or limit them. `wrangler.jsonc` has the name `even-up`, the folder (`out`) and how addresses work.

### Choose the address

1. [Create a Cloudflare account](https://dash.cloudflare.com/sign-up) and confirm your email address.
2. Open **Workers & Pages** and look at **Your subdomain**. Your site's address will be
   `https://even-up.YOUR-NAME.workers.dev`, so **this name is public**: if it gives away your own name or email address,
   press **Change** before you go on. Changing it later changes the site's address.

### Deploy it

**From your computer.** Fill in `.env.local` first ([step 3](#3-run-it-on-your-computer)).

```sh
npx wrangler@4.177.0 login --device   # once
npm run build
npm run deploy
```

Wrangler is Cloudflare's tool. `login --device` shows a code and gives you 5 minutes to approve it, in a browser on any
device. Without `--device`, or if you deploy before you sign in, you have about 2 minutes, and the page it opens works
only in a browser on the same computer.

**Or from your repository,** each time the code changes:

1. In **Workers & Pages**, press **Create application**, choose GitHub or GitLab, and select your copy of the repository. Set:

   | Setting | Value |
   | --- | --- |
   | Name | `even-up`, the same as `name` in `wrangler.jsonc`, or the build fails |
   | Build command | `npm run build` |
   | Deploy command | `npm run deploy` |
   | Build variables | The three settings from [step 2](#2-set-up-google-cloud) |

   The three settings must be **build** variables (later under **Settings > Build > Build variables and secrets**), not the
   Worker's own **Variables and Secrets**.
2. Under **Settings > Build > Branch control**, turn off **Enable Preview Builds**. Google would refuse to sign anyone
   in at a preview's address.

Either way the three settings are built into the site, so **build and deploy again after changing them**.

### Tell Google the address

Add it in Google Cloud, in both places:

| Where | What to add |
| --- | --- |
| The **OAuth client**'s **Authorized JavaScript origins** ([step D](#d-create-the-client-id)) | `https://even-up.YOUR-NAME.workers.dev` |
| The **API key**'s **Websites** ([step E](#e-create-and-restrict-the-api-key)), which then has three | `https://even-up.YOUR-NAME.workers.dev/*` |

Do the same for your own domain, if you use one.

### The security headers

The build also writes `out/_headers` with the security headers, including a Content-Security-Policy that allows
only this site and the Google addresses it needs. From `apis.google.com` it allows only the two places that Google's
file window loads its scripts from. It does allow inline styles, which Google's scripts and the app's own components
use. Cloudflare leaves out any line over 2,000 characters, so the build stops if the policy gets that long.

The policy lets any script from your site's own address run, so don't turn on a host's extras that add one, such as
Cloudflare's Web Analytics or Zaraz.

### Or on Netlify

Netlify works too. Create a site from your copy of the repository: `netlify.toml` already has the build command, the
folder and the Node version. Add the three settings as environment variables, and use your `https://….netlify.app`
address wherever this guide has `https://even-up.YOUR-NAME.workers.dev`. Know these first:

- **Credits.** Its Free plan has 300 credits a month, and each production deploy uses 15
  ([Netlify's list](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/)).
  Visits use some too. When they run out, Netlify pauses all your sites.
- **A badge.** On the Free plan, Netlify adds a script for its own badge (`/.netlify/scripts/hud`) to every page. It isn't
  part of Even Up, and the policy lets it run because it comes from your site's address.
- **Previews.** Its preview addresses are different sites to Google, so signing in doesn't work there.
- **Secret scanning.** If Netlify stops the deploy because it found a secret, see which value the deploy log names. If it
  is one of the three settings, it is a false alarm, because all three are public. Add that exact value to a Netlify
  environment variable called `SECRETS_SCAN_SMART_DETECTION_OMIT_VALUES`
  ([Netlify's guide](https://docs.netlify.com/manage/security/secret-scanning/)). Don't turn scanning off, and don't
  mark the three settings as secret in Netlify.

### Another host

Any host for static files can work. Run `npm run build` with the three settings in place and publish the `out`
folder. The host must do two things that Cloudflare Workers and Netlify do by themselves:

- open `out/group.html` for the address `/group`
- send the headers in `out/_headers`. Many hosts ignore that file, and then the site runs **without** its
  Content-Security-Policy and other protections. Copy them into the host's own settings after each build,
  because the policy changes with the code.

Use the host's address wherever this guide has `https://even-up.YOUR-NAME.workers.dev`. It must start with `https://`.

## 5. Let other people in

A new Google project starts in **Testing**, and only the people you list can sign in. Under **Audience**, choose
one:

- **Stay in Testing.** Add everyone's Google account as a test user, up to 100. Google makes them approve the app
  again every 7 days.
- **Press Publish app.** Anyone with a Google account can then sign in, but they still see only groups shared
  with them. `drive.file` is a non-sensitive scope, so it needs only Google's basic verification, of your app's
  name and logo. Until that is done, Google may show people your site's address instead of the name. Google asks
  for links to a home page and a privacy policy, and Even Up doesn't come with a privacy policy, so you need to
  write one.

**While the Google app is in Testing,** Google still emails anyone you invite to a group, but they can't get into
Even Up until you add them as a test user.

## 6. Check that it works

Use the finished site, and a second Google account for the last two.

1. Sign in, make a group and add an expense. A Sheet with the group's name appears in your Google Drive.
2. Share the group with the second account. The email arrives.
3. As the second account, open the link, press **Choose the file** and select the Sheet. The group opens. This is
   the only check that covers the API key and the project number.
4. Look at the site's response headers, for example with `curl -I https://even-up.YOUR-NAME.workers.dev`. There should be
   a `content-security-policy` line.

## When something doesn't work

Google's own wording changes, so look for the code or the general sense.

| What you see | Likely cause | What to do |
| --- | --- | --- |
| "Even Up isn't set up yet" and a list of settings | The client ID was missing when the site was built | Add the settings it lists, then restart `npm run dev` or deploy again |
| "Opening shared groups isn't set up yet" | The API key or project number was missing when the site was built | The same, for the settings it names |
| `origin_mismatch` in Google's window | The address in your browser isn't an Authorized JavaScript origin | Add it exactly, with no path or final `/` ([step D](#d-create-the-client-id)). Wait a few minutes |
| `invalid_client` in Google's window | The client ID is wrong or was deleted, or the API key was put in its place | `NEXT_PUBLIC_GOOGLE_CLIENT_ID` must end with `.apps.googleusercontent.com` ([step D](#d-create-the-client-id)). Copy it again, then deploy again |
| `access_denied`, or access is blocked, in Google's window | The app is in Testing and this person isn't a test user | Add them, or publish the app ([step 5](#5-let-other-people-in)) |
| "Even Up needs your permission to use its own files in Google Drive" | Permission was refused in Google's window | Sign in again and allow access |
| "Google's sign-in window closed before you finished" | It was closed, perhaps after one of the errors above | Try again and read what Google's window says |
| "Your browser blocked Google's sign-in window" | A pop-up blocker | Allow pop-ups for the site |
| "Google sign-in didn't load" or "Google's file picker didn't load" | A content blocker, or no connection | Allow `accounts.google.com`, `apis.google.com` and `docs.google.com` |
| "The Google Sheets API or Google Drive API is turned off for this app" | One of them isn't enabled in this project | Enable both ([step B](#b-turn-on-three-apis)) |
| **Choose the file** shows "API developer key is invalid" or a 403 page | The key is wrong, or the client ID was put in its place; Picker isn't enabled; or `https://docs.google.com/*` or your site is missing from the key's websites | `NEXT_PUBLIC_GOOGLE_API_KEY` must start with `AIza`. Then check [step B](#b-turn-on-three-apis) and [step E](#e-create-and-restrict-the-api-key) |
| "Google's file picker didn't load", or **Choose the file** does nothing, and the browser's console says a script from `apis.google.com` was blocked by the Content-Security-Policy | Google moved its file window's scripts | Get the newest version of Even Up. Otherwise, in `scripts/write-headers.mjs`, replace the two `https://apis.google.com/…` addresses with `https://apis.google.com` and deploy again |
| The file window opens, but its list is empty | The group isn't shared with this Google account | Share it with this account, or sign in with the right one |
| The right file is chosen, but the group still doesn't open | The project number is wrong, or belongs to another project than the client ID | Check [step A](#a-create-a-project), then deploy again |
| People have to approve the app again every week | The app is in Testing | Expected. Publish it to end that ([step 5](#5-let-other-people-in)) |
| You have to sign in again after an hour, or in a new tab | Google's token lasts about an hour, and Even Up keeps it for one tab only | Expected |
| You have to sign in again after every reload | The browser blocks site data, or its clock was set back | Allow site data for the site, and check the clock |
| `npm run dev` stops because port 3000 is in use | Another program uses it | Stop that program. Another port wouldn't match the origin |
| You changed one of the three settings and nothing happened | They are built into the site | Build and deploy again |
| "Timed out waiting for authorization code" when you deploy | Cloudflare's sign-in page wasn't approved within about 2 minutes, or was opened on another computer | Run `npx wrangler@4.177.0 login --device`, then deploy again ([step 4](#deploy-it)) |
| The build stops and says `out/_headers` has a line that is too long | The Content-Security-Policy has outgrown Cloudflare's limit | Get the newest version of Even Up. Don't remove the check: without the policy the site is less protected |
| Cloudflare's build says the name must match | The project in Cloudflare has another name than `name` in `wrangler.jsonc` | Make them the same |
| Netlify says it found a secret | Its scanner noticed the public API key | See [On Netlify](#or-on-netlify) |

## Keeping it safe

- Keep both limits on the API key (your websites, and only Google Picker API), and no wider scope than `drive.file`.
- Protect the Google, hosting and repository accounts with two-step verification. Anyone who gets into them can
  change what your site does for everyone who uses it.
- To get a newer version, pull the changes into your copy. If your host builds from your repository, it deploys them by
  itself. Otherwise run `npm install`, `npm run build` and `npm run deploy`. Ask people to reload Even Up afterwards.
- Even Up writes nothing to your Google Cloud project. Each group is in the Drive of the person who created it,
  so you can't see, back up or recover other people's groups.
