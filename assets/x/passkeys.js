// Passkeys: Settings > Security (app.html) and "Sign in with a passkey" (login.html).
// The server verifies everything; this file only passes data between it and the browser's WebAuthn API.

export const toBytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const toText = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const supported = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials;

const decodeList = list => (list || []).map(c => ({ ...c, id: toBytes(c.id) }));
export const creationOptions = o => ({ ...o, challenge: toBytes(o.challenge), user: { ...o.user, id: toBytes(o.user.id) }, excludeCredentials: decodeList(o.excludeCredentials) });
export const requestOptions = o => ({ ...o, challenge: toBytes(o.challenge), allowCredentials: decodeList(o.allowCredentials) });

/** The JSON shape @simplewebauthn/server expects. */
export function credentialJSON(credential) {
  const r = credential.response, response = { clientDataJSON: toText(r.clientDataJSON) };
  if (r.attestationObject) {
    response.attestationObject = toText(r.attestationObject);
    response.transports = r.getTransports ? r.getTransports() : [];
  } else {
    response.authenticatorData = toText(r.authenticatorData);
    response.signature = toText(r.signature);
    if (r.userHandle) response.userHandle = toText(r.userHandle);
  }
  return { id: credential.id, rawId: toText(credential.rawId), type: credential.type, authenticatorAttachment: credential.authenticatorAttachment || undefined, clientExtensionResults: credential.getClientExtensionResults(), response };
}

async function request(url, options) {
  let response;
  try { response = await fetch(url, options); }
  catch { throw new Error('Could not reach Viora. Check your connection and try again.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
const explain = error => error.name === 'NotAllowedError' || error.name === 'AbortError' ? 'Passkey request cancelled or timed out.'
  : error.name === 'InvalidStateError' ? 'This device already has a passkey for your account.' : error.message;

export function initPasskeySettings({ api, token }) {
  const $ = id => document.getElementById(id);
  const card = $('pk-card');
  if (!card) return;
  const dialog = $('sdlg'), form = $('pk-form'), list = $('pk-list'), password = $('pk-password');
  let needsPassword = true;
  const say = text => { $('pk-status').textContent = text; };
  const call = (path, body) => request(api + '/api/account/passkeys' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body && JSON.stringify(body)
  });
  const busy = on => card.querySelectorAll('button').forEach(b => { b.disabled = on; });
  async function run(task, done) {
    busy(true); say('Working…');
    try { const data = await task(); render(data.passkeys); password.value = ''; $('pk-name').value = ''; say(done); }
    catch (error) { say(explain(error)); }
    finally { busy(false); }
  }
  function button(label, action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'vs-action'; b.textContent = label; b.addEventListener('click', action);
    return b;
  }
  function render(passkeys) {
    list.textContent = '';
    if (!passkeys.length) { const li = document.createElement('li'); li.textContent = 'No passkeys yet.'; list.append(li); }
    for (const p of passkeys) {
      const li = document.createElement('li'), text = document.createElement('span');
      const date = value => new Date(value).toLocaleDateString();
      text.textContent = `${p.name} · added ${date(p.createdAt)} · ${p.lastUsedAt ? 'last used ' + date(p.lastUsedAt) : 'not used yet'} `;
      li.append(text,
        button('Rename', () => {
          const name = window.prompt('New name for this passkey', p.name);
          if (name && name.trim()) run(() => call('/rename', { id: p.id, name }), 'Passkey renamed.');
        }),
        button('Remove', () => {
          if (needsPassword && !password.value) { password.focus(); return say('Enter your current password, then choose Remove again.'); }
          if (window.confirm(`Remove "${p.name}"? You will not be able to sign in with it. Delete it from your device or password manager too.`)) run(() => call('/remove', { id: p.id, password: password.value }), 'Passkey removed.');
        }));
      list.append(li);
    }
  }
  async function load() {
    say('Loading…'); form.hidden = true; list.textContent = '';
    try {
      const data = await call('');
      needsPassword = data.needsPassword;
      $('pk-password-row').hidden = !needsPassword;
      render(data.passkeys); form.hidden = false;
      $('pk-add').hidden = !supported();
      say(supported() ? '' : 'This browser cannot create passkeys.');
    } catch (error) { say(error.message); }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!supported()) return;
    if (needsPassword && !password.value) return say('Enter your current password.');
    run(async () => {
      const { options } = await call('/options', { password: password.value });
      const credential = await navigator.credentials.create({ publicKey: creationOptions(options) });
      return call('', { name: $('pk-name').value, response: credentialJSON(credential) });
    }, 'Passkey added.');
  });
  dialog.addEventListener('click', event => { if (event.target.closest('[data-settings-tab="security"]')) load(); });
  dialog.addEventListener('close', () => { form.reset(); list.textContent = ''; say(''); });
}

export function initPasskeyLogin({ api, finish, done }) {
  const button = document.getElementById('passkey-signin');
  if (!button || !supported()) return;
  const status = document.getElementById('passkey-status');
  const post = (path, body) => request(api + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  // Sign-in only: hidden while the page is in sign-up mode.
  const sync = () => { button.hidden = document.body.dataset.mode === 'signup'; if (button.hidden) status.textContent = ''; };
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
  sync();
  button.addEventListener('click', async () => {
    button.disabled = true; status.textContent = 'Waiting for your passkey…';
    try {
      const { flowId, options } = await post('/api/auth/passkey/options', {});
      const credential = await navigator.credentials.get({ publicKey: requestOptions(options) });
      const data = await post('/api/auth/passkey/verify', { flowId, response: credentialJSON(credential) });
      await finish(data.token, data.provider);
      done();
    } catch (error) { status.textContent = explain(error); button.disabled = false; }
  });
}
