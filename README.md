# personal_dashboard

A private daily dashboard: checklist, mood, sleep, water, training, goals, budget, journal and trends.

- `index.html` is the whole app: plain HTML, CSS and JavaScript, with no build step.
- It runs as a claude.ai artifact and saves through the artifact's `db` and `user` capabilities, in the signed-in person's private space (`data/users/<id>`).
- It also runs on your own computer, see below. Opened straight from disk, nothing is saved.
- `designs/` holds the mockups the look was chosen from.

## Run it on your computer

Needs [Node.js](https://nodejs.org). Double-click `start.cmd`, or run `node server.js` and open http://localhost:2027.

- Entries are saved to `data/dashboard.json`, with a daily copy in `data/backups` for the last 30 days used. Git ignores that folder.
- The first time, you choose a password. After that the dashboard asks for it, or keeps you signed in for 30 days.
- Only this computer can reach it. Entries are separate from the claude.ai version.

### Forgot your password

Stop the dashboard, delete `data/auth.json` and `data/sessions.json`, then start it and choose a new one. Your entries stay.

The password protects the page, not the files: anyone who can open the `data` folder can read your entries. Use disk encryption if that matters to you.

## Tests

`node --test` starts the server on a spare port with temporary data. There is nothing to install.

## Saved documents

| Document | Holds |
| --- | --- |
| `settings` | name, currency, water goal, weekly plan, habits, budget categories |
| `day_YYYY-MM-DD` | ticks, mood, water, sleep, weight, training, journal |
| `b_YYYY-MM` | that month's expenses |
| `g_<id>` | one goal and its steps |
