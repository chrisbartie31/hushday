# personal_dashboard

A private daily dashboard: checklist, mood, sleep, water, training, goals, budget, journal and trends.

- `index.html` is the whole app: plain HTML, CSS and JavaScript, with no build step.
- It runs as a claude.ai artifact and saves through the artifact's `db` and `user` capabilities, in the signed-in person's private space (`data/users/<id>`).
- It also runs on your own computer, see below. Opened straight from disk, nothing is saved.
- `designs/` holds the mockups the look was chosen from.

## Run it on your computer

Needs [Node.js](https://nodejs.org). Double-click `start.cmd`, or run `node server.js` and open http://localhost:2027.

- Entries are saved to `data/dashboard.json`, with a daily copy in `data/backups` for the last 30 days used. Git ignores that folder.
- Only this computer can reach it. Entries are separate from the claude.ai version.

## Saved documents

| Document | Holds |
| --- | --- |
| `settings` | name, currency, water goal, weekly plan, habits, budget categories |
| `day_YYYY-MM-DD` | ticks, mood, water, sleep, weight, training, journal |
| `b_YYYY-MM` | that month's expenses |
| `g_<id>` | one goal and its steps |
