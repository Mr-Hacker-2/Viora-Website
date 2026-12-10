/* Planner quick-add: turns one typed line into task fields, so a task takes one line and one Enter.
   "Finish lab report friday !high #school"  ->  { title: 'Finish lab report', dueDate: <next Friday>, priority: 'high', tags: ['school'] }
   Pure functions (no DOM, no network) so they can be tested. Dates are read only from the END of the line, so a title such as
   "Call Monday Motors about the quote" is never cut up. */
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const PRIORITY = { urgent: 'urgent', high: 'high', normal: 'normal', low: 'low', p1: 'urgent', p2: 'high', p3: 'normal', p4: 'low' };

const pad = n => String(n).padStart(2, '0');
export const isoDay = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; };
const valid = (y, m, d) => { const x = new Date(y, m, d); return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? x : null; };

/* Soonest date for a month and day that is not in the past (this year, else next year). */
function monthDay(month, day, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let x = valid(now.getFullYear(), month, day);
  if (x && x < today) x = valid(now.getFullYear() + 1, month, day);
  return x;
}

/* The date phrase at the end of the text, or null. Returns { date, start } where start is where the phrase begins. */
function trailingDate(text, now) {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const lead = '(?:\\s+(?:due|by|on|for|until))?';
  const tries = [
    [new RegExp('\\s+(?:due\\s+|by\\s+|on\\s+)?(\\d{4})-(\\d{2})-(\\d{2})$', 'i'), m => valid(+m[1], +m[2] - 1, +m[3])],
    [new RegExp(lead + '\\s+(today|tonight)$', 'i'), () => base],
    [new RegExp(lead + '\\s+(tomorrow|tmrw|tmr)$', 'i'), () => addDays(base, 1)],
    [/\s+\+(\d{1,3})\s*([dw])$/i, m => addDays(base, +m[1] * (m[2].toLowerCase() === 'w' ? 7 : 1))],
    [new RegExp(lead + '\\s+in\\s+(\\d{1,3})\\s+(day|days|week|weeks)$', 'i'), m => addDays(base, +m[1] * (/^w/i.test(m[2]) ? 7 : 1))],
    [new RegExp(lead + '\\s+next\\s+week$', 'i'), () => addDays(base, (1 - base.getDay() + 7) % 7 || 7)],        // the coming Monday
    [new RegExp(lead + '\\s+(?:next\\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)$', 'i'), m => {
      const i = DAYS.indexOf(m[1].slice(0, 3).toLowerCase()); const ahead = (i - base.getDay() + 7) % 7 || 7;  // the same weekday means next week
      return addDays(base, ahead);
    }],
    [new RegExp(lead + '\\s+(?:(' + MONTHS.join('|') + ')[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)?\\s+(' + MONTHS.join('|') + ')[a-z]*\\.?)$', 'i'), m => {
      const month = MONTHS.indexOf((m[1] || m[4]).toLowerCase()), day = +(m[2] || m[3]); return monthDay(month, day, now);
    }],
    [new RegExp(lead + '\\s+(\\d{1,2})/(\\d{1,2})$', 'i'), m => monthDay(+m[1] - 1, +m[2], now)],
  ];
  for (const [re, build] of tries) {
    const m = text.match(re); if (!m) continue;
    const date = build(m); if (date) return { date, start: m.index };
  }
  return null;
}

/* Parse one line. Returns { title, priority, dueDate, tags }. priority and dueDate are '' when the line did not name one. */
export function parseQuickAdd(input, now = new Date()) {
  let text = String(input || '').replace(/\s+/g, ' ').trim();
  let priority = '', dueDate = '';
  const tags = [];
  text = text.replace(/(^|\s)!(urgent|high|normal|low|p[1-4])(?=\s|$)/gi, (_, lead, word) => { priority = PRIORITY[word.toLowerCase()]; return lead; });
  text = text.replace(/(^|\s)#([\p{L}\p{N}_-]{1,40})(?=\s|$)/gu, (_, lead, tag) => { if (!tags.includes(tag) && tags.length < 8) tags.push(tag); return lead; });
  text = text.replace(/\s+/g, ' ').trim();
  const found = trailingDate(text, now);
  if (found) { dueDate = isoDay(found.date); text = text.slice(0, found.start).trim(); }
  return { title: text.slice(0, 180), priority, dueDate, tags };
}

/* A short, human reading of what the parser understood, shown under the input while typing ("Due Fri, Dec 18 · High · #school"). */
export function describeQuickAdd(parsed, now = new Date()) {
  const bits = [];
  if (parsed.dueDate) {
    const d = new Date(parsed.dueDate + 'T12:00:00'), today = isoDay(now);
    bits.push(parsed.dueDate === today ? 'Due today' : parsed.dueDate === isoDay(addDays(now, 1)) ? 'Due tomorrow' : 'Due ' + d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
  }
  if (parsed.priority) bits.push(parsed.priority[0].toUpperCase() + parsed.priority.slice(1));
  for (const tag of parsed.tags) bits.push('#' + tag);
  return bits.join(' · ');
}
