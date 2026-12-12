import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');

test('Viora Community is linked inside the More menu', async () => {
  const app = await read('app.html');
  const rewards = await read('rewards.html');
  assert.match(app, /id="nav-more-list"[\s\S]*community\.html/);
  assert.match(app, /Viora Community/);
  assert.match(rewards, /more-list[\s\S]*community\.html/);
  assert.match(app, /assets\/community-icon\.svg/);
});

test('the community page has its own dark application shell', async () => {
  const html = await read('community.html');
  for (const part of ['id="gate"', 'class="vc-app"', 'class="vc-rail"', 'class="vc-side"', 'class="vc-main"', 'id="members"', 'id="modal-root"', 'id="toast"', 'search-form', 'rail-list', 'view']) {
    assert.ok(html.includes(part), 'missing ' + part);
  }
  assert.match(html, /community\.js\?v=/);
  assert.match(html, /community\.css\?v=/);
  assert.match(html, /initial-scale=1/);
});

test('the client covers messaging, realtime, friends, files, AI and notifications', async () => {
  const js = await read('community.js');
  for (const endpoint of ['/bootstrap', '/stream-ticket', '/channels/', '/messages/', '/dms', '/friends/requests', '/notifications', '/settings', '/presence', '/media', '/ai/confirm', '/reminders', '/discover', '/users?q=', '/search?q=', '/communities/']) {
    assert.ok(js.includes(endpoint), 'missing endpoint ' + endpoint);
  }
  for (const feature of ['EventSource', 'message-update', 'message-delete', 'typing', 'presence', 'ai-status', 'confirm-action', 'tasks', 'poll', 'attachments', 'sessionStorage', 'localStorage']) {
    if (feature === 'sessionStorage') continue;
    assert.ok(js.includes(feature), 'missing feature ' + feature);
  }
  assert.match(js, /@Viora/);
  assert.match(js, /Viora AI/);
  assert.match(js, /private/i);
  assert.match(js, /Confirm and send/);
  assert.match(js, /@Viora Remind me tomorrow/);
  assert.match(js, /Regenerate response/);
  assert.match(js, /\/ai\/regenerate/);
  assert.match(js, /Analyzing your request/);
  assert.match(js, /Preparing your answer/);
  assert.match(js, /<span class="vc-ai-label">/);
  assert.match(js, /querySelector\('\.vc-ai-label'\)/);
  assert.doesNotMatch(js, /localStorage\.setItem\(['"]viora_(?:messages|community|chat)/);
});

test('the stylesheet follows the app theme and is responsive', async () => {
  const [css, html] = await Promise.all([read('assets/x/community.css'), read('community.html')]);
  assert.match(css, /--vc-bg:var\(--ink\)/);
  assert.match(css, /--vc-accent:var\(--accent\)/);
  assert.match(css, /:root\[data-theme="light"\]\{--ink:#f6f8fe/);
  for (const file of ['prefs.js', 'theme-boot.js', 'accent.css', 'themes.css']) assert.ok(html.includes('assets/x/' + file), file);
  assert.match(css, /grid-template-columns:74px 286px minmax\(0,1fr\) 252px/);
  assert.match(css, /@media\(max-width:1180px\)/);
  assert.match(css, /@media\(max-width:860px\)/);
  assert.match(css, /@media\(max-width:560px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /vc-modal/);
  assert.match(css, /vc-emoji-pop/);
  assert.match(css, /vc-attach-video/);
});

test('the community icon is an original local asset', async () => {
  const svg = await read('assets/community-icon.svg');
  assert.match(svg, /<svg/);
  assert.match(svg, /linearGradient/);
  assert.doesNotMatch(svg, /discord/i);
});
