// Recovery codes: Settings > Security (app.html) and account recovery (login.html).
// Codes are only ever held in the page; they are never stored or logged.
async function request(url, options) {
  let response;
  try { response = await fetch(url, options); }
  catch { throw new Error('Could not reach Viora. Check your connection and try again.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

export function initRecoverySettings({ api, token }) {
  const $ = id => document.getElementById(id);
  const card = $('rc-card');
  if (!card) return;
  const dialog = $('sdlg'), form = $('rc-form'), list = $('rc-list');
  const say = (text, error = false) => { $('rc-status').textContent = text; $('rc-status').style.color = error ? '#f06b7a' : ''; };
  const call = body => request(api + '/api/account/recovery-codes', {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body && JSON.stringify(body)
  });
  const clear = () => { list.textContent = ''; $('rc-result').hidden = true; form.reset(); };
  let remaining = 0;
  const show = n => { remaining = n; $('rc-count').textContent = n + ' unused recovery codes.'; };
  async function load() {
    clear(); say(''); form.hidden = true; $('rc-count').textContent = 'Loading…';
    try {
      const data = await call();
      if (!data.available) { $('rc-count').textContent = 'Recovery codes are for email and password accounts. Google accounts are recovered through Google.'; return; }
      show(data.remaining); form.hidden = false;
    } catch (error) { $('rc-count').textContent = ''; say(error.message, true); }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const password = $('rc-password').value, button = form.querySelector('button');
    if (!password) return say('Enter your current password.', true);
    if (remaining && !window.confirm('Generate new codes? All your old codes will stop working.')) return;
    button.disabled = true; say('Generating…');
    try {
      const data = await call({ password });
      clear(); list.textContent = data.codes.join('\n'); $('rc-result').hidden = false;
      show(data.remaining); say('Save these now. They will not be shown again.');
    } catch (error) { say(error.message, true); }
    finally { button.disabled = false; }
  });
  $('rc-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(list.textContent); say('Codes copied.'); }
    catch { say('Copy failed. Select the codes and copy them yourself.', true); }
  });
  $('rc-print').addEventListener('click', () => {
    const page = window.open('', '_blank');
    if (!page) return say('Allow pop-ups to print, or copy the codes instead.', true);
    const pre = page.document.createElement('pre');
    pre.textContent = 'Viora recovery codes\n\n' + list.textContent;
    page.document.body.append(pre); page.print();
  });
  dialog.addEventListener('click', event => { if (event.target.closest('[data-settings-tab="security"]')) load(); });
  dialog.addEventListener('close', clear);
}

export function initSessionSettings({ api, token, onToken }) {
  const $ = id => document.getElementById(id);
  const form = $('pw-change');
  if (!form) return;
  const revoke = $('pw-revoke');
  const say = text => { $('pw-status').textContent = text; };
  async function send(path, body, done) {
    const buttons = [form.querySelector('button'), revoke];
    buttons.forEach(b => { b.disabled = true; });
    say('Working…');
    try {
      const data = await request(api + path, { method: 'POST', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      onToken(data.token); form.reset(); say(done);
    } catch (error) { say(error.message); }
    finally { buttons.forEach(b => { b.disabled = false; }); }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const currentPassword = $('pw-current').value, newPassword = $('pw-new').value;
    if (!currentPassword || newPassword.length < 8) return say('Enter your current password and a new one of at least 8 characters.');
    send('/api/account/password', { currentPassword, newPassword }, 'Password changed. Other devices are signed out.');
  });
  revoke.addEventListener('click', () => {
    if (window.confirm('Sign out every other device?')) send('/api/account/sessions/revoke-others', {}, 'Other devices are signed out.');
  });
  $('sdlg').addEventListener('close', () => { form.reset(); say(''); });
}

export function initAccountRecovery({ api }) {
  const form = document.getElementById('recover-form');
  if (!form) return;
  const status = document.getElementById('recover-status'), button = form.querySelector('button');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const { email, code, newPassword } = Object.fromEntries(new FormData(form));
    if (!email || !code || newPassword.length < 8) { status.textContent = 'Enter your email, a recovery code and a new password of at least 8 characters.'; return; }
    button.disabled = true; status.textContent = 'Checking…';
    try {
      await request(api + '/api/auth/recover', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code, newPassword }) });
      form.reset(); status.textContent = 'Password changed. Sign in above with your new password.';
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  });
}
