const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const code = /<script id="insights">([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'))[1], box = { window: {} };
vm.runInNewContext(code, box); const find = box.window.findLinks;
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const check = (id) => ({ id, on: (r) => r[id], of: (r) => r.mood, least: .2 });
const days = (n, make) => Array.from({ length: n }, (_, i) => ({ n: 20000 + i, ...make(i) }));

test('a real link is found, with the right averages and direction', () => {
  const r = random(11), rows = days(90, () => { const a = r() < .5, b = r() < .5; return { a, b, mood: 3 + (a ? .8 : 0) - (b ? .8 : 0) + (r() - .5) * 1.5 }; });
  const { found } = find(rows, [check('a'), check('b')]), a = found.find((f) => f.id === 'a'), yes = rows.filter((x) => x.a).map((x) => x.mood);
  assert.equal(found.length, 2); assert.equal(a.up, true); assert.equal(found.find((f) => f.id === 'b').up, false); assert.equal(a.days, 90);
  assert.ok(Math.abs(a.yes - yes.reduce((x, y) => x + y) / yes.length) < 1e-9);
});
test('two things that only drift together over the year are not called a link', () => {
  let wrong = 0;
  for (let k = 1; k <= 100; k++) { const r = random(k * 977), rows = days(300, (i) => ({ a: r() < .15 + .7 * i / 300, mood: 2 + 2 * i / 300 + (r() - .5) * 1.5 })); wrong += find(rows, [check('a')]).found.length; }
  assert.ok(wrong <= 14, wrong + ' of 100'); // about 5 are expected by chance
});
test('random entries rarely produce a link, however many habits there are', () => {
  let wrong = 0; const ids = [...'abcdefghijkl'];
  for (let k = 1; k <= 200; k++) { const r = random(k * 7919), rows = days(120, () => ({ ...Object.fromEntries(ids.map((x) => [x, r() < .6])), mood: 1 + Math.floor(r() * 5) })); wrong += find(rows, ids.map(check)).found.length > 0; }
  assert.ok(wrong <= 22, wrong + ' of 200'); // about 10 are expected by chance
});
test('too few days, missing entries and identical moods stay quiet', () => {
  const r = random(5);
  assert.equal(find(days(14, (i) => ({ a: i % 2 === 0, mood: i % 2 ? 1 : 5 })), [check('a')]).found.length, 0);
  assert.equal(find(days(60, (i) => ({ a: i % 2 === 0, mood: null })), [check('a')]).found.length, 0);
  assert.equal(find(days(60, () => ({ a: r() < .5, mood: 3 })), [check('a')]).found.length, 0);
  assert.equal(find([], [check('a')]).found.length, 0);
});
