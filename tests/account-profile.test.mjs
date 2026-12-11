import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the account page can change the display name', async () => {
  const page = await readFile(new URL('../account.html', import.meta.url), 'utf8');
  const script = await readFile(new URL('../assets/app.js', import.meta.url), 'utf8');
  assert.match(page, /<form id="profile-form"/, 'account page has a profile form');
  assert.match(page, /id="pf-name"[^>]*maxlength="80"/, 'display name input has a length limit');
  assert.match(page, /<button class="btn btn-primary" type="submit">Save name<\/button>/, 'form has a save button');
  assert.match(page, /id="pf-status"[^>]*role="status"/, 'form reports save status');
  assert.match(script, /\/api\/account\/profile/, 'save posts to the profile endpoint');
  assert.match(script, /LS\.set\('viora_session', s\)/, 'saved name updates the stored session');
  assert.match(script, /#pf-status/, 'save result is shown on the page');
});
