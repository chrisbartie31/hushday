// Made-up entries for demo mode. They are built around today's date and never saved.
window.sampleData = ({ now, add, dow }) => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // same story on every visit
  const pick = (a) => a[Math.floor(rnd() * a.length)], today = now(), D = {}, DAYS = 220;
  const notes = ['Cold run before work. Did not want to go, felt great after.', 'Long call with my sister. We should do that more often.', 'Finally fixed the shelf that has been annoying me for months.', 'Tired today, so I kept it simple and went to bed early.', 'Cooked something new and it was actually good.', 'Read in the park for an hour with my phone at home.', 'Busy day. Wrote down three things to drop next week.', 'New personal best on the hill. The legs are coming back.', 'Rain all day. Soup, a book and no plans.', 'Said no to something I would have regretted. Good feeling.'];
  const plan = ['Strength', 'Easy run', '', 'Strength', '', 'Long run', ''];
  for (let i = DAYS; i >= 0; i--) {
    const s = add(today, -i), w = dow(s), t = 1 - i / DAYS, good = .5 + t * .33 + Math.sin(i / 9) * .1, yes = (p = good) => rnd() < p; // slowly getting better
    if (i > 12 && rnd() < .05) continue; // a few days were never logged
    const train = plan[w] && yes(good + .1), sleep = Math.round((6.3 + t * .8 + rnd() * 1.4) * 2) / 2, done = { veg: yes(), steps: yes(good + .08), bed: sleep >= 7, stretch: yes(good - .15), read: yes(good - .05), step: yes(good - .2) };
    D['day_' + s] = { done, sleep, water: Math.min(8, 3 + Math.floor(rnd() * 4 + t * 3)), mood: Math.max(1, Math.min(5, Math.round(1.7 + t * .6 + (train ? .6 : 0) + (sleep - 6.5) * .5 + rnd() * 1.8))), ...(train ? { train: { type: plan[w], min: Math.round((w === 5 ? 50 : 30) + t * 20 + rnd() * 10), effort: 4 + Math.floor(rnd() * 5) } } : {}), ...(rnd() < .5 ? { journal: pick(notes) } : {}) };
  }
  D['day_' + today] = { done: { veg: true, steps: true, step: true, read: false, stretch: false, bed: false }, sleep: 7.5, water: 5, mood: 4, train: { type: 'Easy run', min: 35, effort: 5 }, journal: notes[0] };
  const buys = { food: [['Groceries', 38, 72], ['Lunch', 9, 16], ['Coffee', 3, 6]], fun: [['Cinema', 14, 26], ['Dinner out', 28, 48]], transport: [['Train', 8, 24]], fitness: [['Climbing', 18, 24]] };
  for (let i = 85; i >= 0; i--) {
    const d = add(today, -i), m = 'b_' + d.slice(0, 7), put = (c, n, a) => { D[m] ??= { tx: {} }; D[m].tx['x' + i + Object.keys(D[m].tx).length] = { a, c, n, d, at: 1 }; };
    if (d.slice(8) === '01') { put('bills', 'Rent share', 520); put('bills', 'Phone and internet', 45); put('fitness', 'Gym', 35); }
    if (rnd() < .45) { const c = pick(['food', 'food', 'food', 'fun', 'transport', 'fitness']), [n, lo, hi] = pick(buys[c]); put(c, n, Math.round((lo + rnd() * (hi - lo)) * 2) / 2); }
  }
  const end = (+today.slice(0, 4) + (today.slice(5) > '10' ? 1 : 0)) + '-12-31', steps = (...a) => Object.fromEntries(a.map(([t, d], o) => ['s' + o, { t, d, o }]));
  D.g_run = { t: 'Run 500 km', area: 'Training', target: 500, now: 312, unit: 'km', start: null, due: end, at: 1, steps: {} };
  D.g_read = { t: 'Read 20 books', area: 'Mind', target: 20, now: 11, unit: 'books', start: null, due: end, at: 2, steps: {} };
  D.g_trip = { t: 'Save for a trip', area: 'Goals', target: 1500, now: 640, unit: '', start: null, due: end, at: 3, steps: {} };
  D.g_cook = { t: 'Learn to cook five good dinners', area: 'Health', target: null, unit: '', start: null, due: end, at: 4, steps: steps(['Curry from scratch', true], ['Fresh pasta', true], ['A proper roast', false], ['Fish tacos', false], ['Something for guests', false]) };
  D.settings = { plan: Object.fromEntries(plan.map((p, i) => [i, p])) };
  return D;
};
