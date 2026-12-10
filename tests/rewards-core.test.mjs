import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { shiftDay, weekStrip, msUntilLocalMidnight, formatLeft, fmtNum, streakIncreased, flameSvg, GOAL } from '../assets/x/rewards-core.js';
import { ICON_NAMES } from '../assets/x/ic.js';

test('shiftDay does calendar arithmetic across months, years and leap days', () => {
  assert.equal(shiftDay('2026-12-10', 1), '2026-12-11');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2028-03-01', -1), '2028-02-29');
  assert.equal(shiftDay('2026-03-09', -1), '2026-03-08');
});

test('weekStrip marks earned days, today, and runs oldest to newest', () => {
  const strip = weekStrip('2026-12-10', [{ day: '2026-12-10' }, { day: '2026-12-09' }, { day: '2026-12-07' }, { day: '2026-11-01' }]);
  assert.equal(strip.length, 7);
  assert.equal(strip[0].day, '2026-12-04'); assert.equal(strip[6].day, '2026-12-10');
  assert.deepEqual(strip.map(d => d.earned), [false, false, false, true, false, true, true]);
  assert.equal(strip[6].today, true); assert.equal(strip.filter(d => d.today).length, 1);
  assert.equal(strip[6].label, 'Th', '2026-12-10 is a Thursday');
  assert.equal(weekStrip('2026-12-10', undefined).every(d => !d.earned), true, 'a missing history is safe');
});

test('the countdown reaches the next local midnight', () => {
  const noon = new Date(2026, 11, 10, 12, 0, 0).getTime();
  assert.equal(msUntilLocalMidnight(noon), 12 * 3600e3);
  const late = new Date(2026, 11, 10, 23, 59, 30).getTime();
  assert.equal(msUntilLocalMidnight(late), 30e3);
  assert.equal(formatLeft(12 * 3600e3 + 5 * 60e3), '12h 05m'); assert.equal(formatLeft(65e3), '1m 05s'); assert.equal(formatLeft(0), '0s'); assert.equal(formatLeft(NaN), '0s');
});

test('number and streak helpers', () => {
  assert.equal(fmtNum(10000), '10,000'); assert.equal(fmtNum(NaN), '—'); assert.equal(GOAL, 10000);
  assert.equal(streakIncreased(2, 3), true); assert.equal(streakIncreased(3, 3), false); assert.equal(streakIncreased(5, 0), false); assert.equal(streakIncreased(null, 3), false);
});

test('every flame drawing has its own gradient id', () => {
  const ids = [flameSvg(), flameSvg('live'), flameSvg('cold')].map(s => s.match(/linearGradient id="([^"]+)"/)[1]);
  assert.equal(new Set(ids).size, 3);
  for (const s of [flameSvg('x')]) assert.doesNotMatch(s, /[\u{1F300}-\u{1FAFF}]/u, 'the flame is drawn, not an emoji the app would strip');
});

test('new icons exist in the icon set', () => { for (const n of ['more', 'caret', 'flame']) assert.ok(ICON_NAMES.includes(n), n); });

test('Rewards is inside the sidebar More group, not a main navigation item', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const nav = html.slice(html.indexOf('<nav class="sh-nav">'), html.indexOf('</nav>', html.indexOf('<nav class="sh-nav">')));
  assert.match(nav, /id="nav-more"[^>]*aria-expanded="false"[^>]*aria-controls="nav-more-list"/, 'a More toggle exists');
  const sub = nav.slice(nav.indexOf('id="nav-more-list"'));
  assert.match(sub, /href="rewards\.html"/, 'Rewards is inside the More list');
  const beforeSub = nav.slice(0, nav.indexOf('id="nav-more-list"'));
  assert.doesNotMatch(beforeSub, /rewards\.html/, 'Rewards is not a main nav item');
  assert.match(html, /<link rel="stylesheet" href="assets\/x\/rewards\.css/);
});

test('the real-answer requests send the browser time zone, and never send points', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.equal((html.match(/tz: TZ/g) || []).length, 3);
  for (const f of ['../app.html', '../rewards.js', '../assets/x/rewards-live.js']) {
    const src = await readFile(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /points\s*:\s*\d|body:[^\n]*points/, f + ' never sends a points value');
  }
  const page = await readFile(new URL('../rewards.js', import.meta.url), 'utf8');
  const posts = [...page.matchAll(/api\('([^']+)',\s*'POST'\)/g)].map(m => m[1]).sort();
  assert.deepEqual(posts, ['/api/rewards/ack', '/api/rewards/claim'], 'the page can only acknowledge and claim');
});

test('the Rewards page has every required element', async () => {
  const html = await readFile(new URL('../rewards.html', import.meta.url), 'utf8');
  for (const id of ['rw-points', 'rw-track', 'rw-fill', 'rw-left', 'rw-streak', 'rw-longest', 'rw-daily', 'rw-claim', 'rw-reward', 'rw-week']) assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(html, /1 free year of Viora Membership/i);
  assert.match(html, /aria-valuemax="10000"/);
  assert.match(html, /assets\/rewards-icon\.svg/);
});
