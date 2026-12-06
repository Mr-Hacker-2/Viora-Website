import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { toBytes, toText, creationOptions, requestOptions, credentialJSON } from '../assets/x/passkeys.js';

const bytes = (...n) => Uint8Array.from(n).buffer;
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('base64url round-trips without padding or +/', () => {
  const text = toText(bytes(251, 255, 190, 0));
  assert.equal(text, '-_--AA');
  assert.deepEqual([...toBytes(text)], [251, 255, 190, 0]);
});

test('server options are decoded for the browser', () => {
  const made = creationOptions({ challenge: 'AQI', user: { id: 'Aw', name: 'a' }, excludeCredentials: [{ id: 'BA', type: 'public-key' }] });
  assert.deepEqual([[...made.challenge], [...made.user.id], [...made.excludeCredentials[0].id]], [[1, 2], [3], [4]]);
  assert.deepEqual(requestOptions({ challenge: 'AQI' }).allowCredentials, []);
});

test('browser credentials are encoded for the server', () => {
  const base = { id: 'AQ', rawId: bytes(1), type: 'public-key', getClientExtensionResults: () => ({}) };
  const made = credentialJSON({ ...base, response: { clientDataJSON: bytes(2), attestationObject: bytes(3), getTransports: () => ['internal'] } });
  assert.deepEqual(made.response, { clientDataJSON: 'Ag', attestationObject: 'Aw', transports: ['internal'] });
  const used = credentialJSON({ ...base, response: { clientDataJSON: bytes(2), authenticatorData: bytes(3), signature: bytes(4), userHandle: bytes(5) } });
  assert.deepEqual(used.response, { clientDataJSON: 'Ag', authenticatorData: 'Aw', signature: 'BA', userHandle: 'BQ' });
});

test('pages wire up passkeys and load no third-party script for it', async () => {
  const app = await read('../app.html'), login = await read('../login.html');
  for (const id of ['pk-card', 'pk-list', 'pk-form', 'pk-password', 'pk-name', 'pk-add', 'pk-status']) assert.match(app, new RegExp(`id="${id}"`));
  assert.match(app, /initPasskeySettings\(/);
  assert.match(login, /id="passkey-signin"[^>]*hidden/);
  assert.match(login, /initPasskeyLogin\(/);
  assert.doesNotMatch(await read('../assets/x/passkeys.js'), /^import /m);
});
