# Hushday

A private daily dashboard that runs on your own computer: checklist, mood, sleep, water, training, goals, budget, journal and trends.

**[Try the demo in your browser](https://chrisbartie31.github.io/hushday/)**, with made-up entries and nothing to install.

![The Today page with a checklist, progress ring, budget and goals](docs/today.png)

- **Yours only.** Entries stay on your computer, encrypted with your password. No account, no tracking, no cloud, no internet connection.
- **Nothing to install** apart from Node.js. No packages and no build step.
- **Free and open source** under the MIT license.

## Try it

You need [Node.js](https://nodejs.org) 22 or newer. Download this repository, then:

- **Windows:** double-click `start.cmd`. It runs without a window; `stop.cmd` stops it.
- **Mac or Linux:** run `sh start.sh`
- **Anywhere:** run `node server.js` and open http://localhost:2027

Choose **Try it with sample data** to look around first. This demo is filled with made-up entries and never saves anything or touches your own.

**Start with Windows:** double-click `start-with-windows.cmd` once, and the dashboard is ready whenever you sign in. Run it again to turn that off, and also before you move the folder.

## A closer look

**Trends** shows your streak, your averages and the whole year, one square per day.

![The Trends page with a grid of the year](docs/trends.png)

It also shows **what goes together**, such as whether your mood is higher on days you train or sleep longer. It compares days within the same few weeks, stays quiet until a link is clear, and works it all out on your computer.

**Your year in one picture:** make it in Trends, choose what it shows, then save or copy it. Your journal, spending, weight and sleep are never in it.

<img src="docs/year.png" width="420" alt="A year in review picture with a grid of days, totals, top habits and goals">

**Budget** tracks spending against monthly limits and tells you roughly what is left per day.

![The Budget page with categories and limits](docs/budget.png)

Also in Setup: an **evening reminder** as a desktop notification, and **spreadsheet exports** of your days, spending and goals.

It fits small screens too.

<p>
<img src="docs/phone-today.png" width="250" alt="Today on a narrow screen">
<img src="docs/phone-goals.png" width="250" alt="Goals on a narrow screen">
<img src="docs/phone-budget.png" width="250" alt="Budget on a narrow screen">
</p>

## Your data

- Entries are saved to `data/dashboard.json`, with a daily copy in `data/backups` for the last 30 days used. Git ignores that folder.
- The first time, you choose a password. After that the dashboard asks for it, or keeps you signed in for 30 days.
- Only this computer can reach the dashboard, so it does not open on your phone yet.
- It works fully offline. The pages load nothing from the internet, and the server tells your browser to block it if they ever try.

### Encryption

Your password locks the entries themselves, not only the page. The files in `data`, backups included, cannot be read without it.

- **Recovery key:** you get one when you choose your password. If you forget the password, pick **Forgot your password?** and enter the key. Lose both and the entries are gone for good.
- **Restoring a backup:** use **Restore a backup** in Setup, which you can also undo. If the main file is damaged, stop the dashboard, copy a file from `data/backups` over `data/dashboard.json`, and start it again. A backup copied this way opens with the password and recovery key that were in use on that day.
- **How it works:** AES-256-GCM with a random key. That key is locked by your password through scrypt, and separately by the recovery key. It uses only Node's built-in crypto.
- **What it does not cover:** someone using your computer while you are signed in, or malware on it. Staying signed in keeps a cookie in your browser that can open the entries, so sign out on a shared computer. **Copy a backup** and the spreadsheet exports in Setup are plain text. The reminder time is stored unencrypted.
- **Coming from an older version:** your entries and backups are encrypted the next time you sign in. A sync service such as OneDrive may still keep earlier, readable versions of those files.

## Working on it

Ideas, bug reports and changes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Found a security problem? Follow [SECURITY.md](SECURITY.md) instead of opening an issue.

| File | What it is |
| --- | --- |
| `index.html` | the whole app, in plain HTML, CSS and JavaScript |
| `login.html` | the sign-in page |
| `server.js` | the local server, password, encryption and file storage |
| `background.js` | starts and stops the server without a window |
| `demo.js` | the made-up entries for demo mode |
| `fonts/` | the Figtree font, under the [SIL Open Font License](fonts/OFL.txt) |
| `test/` | the automated tests |
| `designs/` | the mockups the look was chosen from |

- `node --test` starts the server on a spare port with temporary data and checks it.
- `node scripts/screenshots.js` retakes the pictures above from demo mode, using Chrome or Edge.
- `node scripts/build-demo.js` builds the online demo into `site`. GitHub publishes it on every change to `main`.
- `index.html` can also run as a claude.ai artifact, where it saves to the signed-in person's private space.

## Saved documents

| Document | Holds |
| --- | --- |
| `settings` | name, currency, water goal, weekly plan, habits, budget categories |
| `day_YYYY-MM-DD` | ticks, mood, water, sleep, weight, training, journal |
| `b_YYYY-MM` | that month's expenses |
| `g_<id>` | one goal and its steps |
