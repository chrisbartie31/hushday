# personal_dashboard

A private daily dashboard: checklist, mood, sleep, water, training, goals, budget, journal and trends.

- `index.html` is the whole app: plain HTML, CSS and JavaScript, with no build step.
- It runs as a claude.ai artifact and saves through the artifact's `db` and `user` capabilities, in the signed-in person's private space (`data/users/<id>`).
- Opened straight from disk it still works for a look around, but nothing is saved.
- `designs/` holds the mockups the look was chosen from.

## Saved documents

| Document | Holds |
| --- | --- |
| `settings` | name, currency, water goal, weekly plan, habits, budget categories |
| `day_YYYY-MM-DD` | ticks, mood, water, sleep, weight, training, journal |
| `b_YYYY-MM` | that month's expenses |
| `g_<id>` | one goal and its steps |
