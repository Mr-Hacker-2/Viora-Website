/* /admin/plugins: manage the plugin catalog. Administrators see definitions, switches, counters and execution logs.
   The server never sends credentials to this page and this page never asks for them. */
const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s);
const root = $('#pl-root');
const token = () => { try { return sessionStorage.getItem('viora_admin_session') || JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
let data = null, logs = [], health = {}, logFilter = { plugin: '', ok: '' };

/* replaceChildren would print null and arrays as text ("null", "[object HTMLDivElement]"), so flatten and drop empties first. */
const put = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false));
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const toast = (message, kind = '') => { const el = h('div', { class: 'pl-toast ' + kind, text: message }); $('#pl-toasts').append(el); setTimeout(() => el.remove(), 6000); };
async function api(path, { method = 'GET', body } = {}) {
  let res;
  try { res = await fetch(API + path, { method, headers: { Authorization: 'Bearer ' + token(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) }); }
  catch { return { status: 0, body: { error: 'The server could not be reached.' } }; }
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
function dialog({ title, fields = [], confirm = 'Save', text }) {
  return new Promise(done => {
    const inputs = fields.map(f => {
      const el = f.type === 'textarea' ? h('textarea', { id: 'f-' + f.key, maxlength: f.max, rows: 4 }) : f.type === 'select' ? h('select', { id: 'f-' + f.key }, f.options.map(o => h('option', { value: o.id, text: o.name }))) : h('input', { id: 'f-' + f.key, maxlength: f.max, autocomplete: 'off' });
      el.value = f.value ?? ''; return [f, el];
    });
    const form = h('form', { class: 'pl-form', method: 'dialog' }, text ? h('p', { text }) : null, inputs.map(([f, el]) => h('label', { for: 'f-' + f.key }, f.label, el)),
      h('div', { class: 'pl-dialog-actions' }, h('button', { class: 'pl-btn', type: 'button', text: 'Cancel', onclick: () => dlg.close('no') }), h('button', { class: 'pl-btn primary', type: 'submit', text: confirm })));
    const dlg = h('dialog', { class: 'pl-dialog', 'aria-labelledby': 'adm-t' }, h('h2', { id: 'adm-t', text: title }), form);
    form.addEventListener('submit', e => { e.preventDefault(); dlg.close('yes'); });
    dlg.addEventListener('close', () => { const ok = dlg.returnValue === 'yes'; const out = Object.fromEntries(inputs.map(([f, el]) => [f.key, el.value])); dlg.remove(); done(ok ? out : null); });
    document.body.append(dlg); dlg.showModal(); inputs[0]?.[1].focus();
  });
}
const confirmBox = (title, text, label = 'Confirm') => dialog({ title, text, confirm: label }).then(Boolean);
const LOGOS = new Set(['github', 'drive', 'calendar', 'slack', 'discord', 'notion', 'mcp']); // company logos in /assets/plugins/logos/
const logo = p => h('span', { class: 'pl-icon sm' + (LOGOS.has(p.icon) ? ' logo' : '') }, LOGOS.has(p.icon) ? h('img', { src: `/assets/plugins/logos/${p.icon}.svg`, alt: '' }) : p.name.slice(0, 1).toUpperCase());
const catName = id => data.categories.find(c => c.id === id)?.name || id;

async function load() {
  const r = await api('/api/admin/plugins');
  if (r.status === 401 || r.status === 403) { put(root, h('section', { class: 'pl-panel' }, h('h2', { text: 'Administrator access required' }), h('p', { text: r.body.error || 'Sign in with an administrator account.' }), h('a', { class: 'pl-btn primary', href: '/admin/', text: 'Go to admin sign-in' }))); return false; }
  if (r.status !== 200) { put(root, h('div', { class: 'pl-note bad', role: 'alert', text: r.body.error || 'Could not load plugins.' })); return false; }
  data = r.body;
  const l = await api('/api/admin/plugins/logs' + (logFilter.plugin || logFilter.ok ? '?' + new URLSearchParams(Object.entries(logFilter).filter(([, v]) => v)) : ''));
  logs = l.body.logs || [];
  return true;
}
async function update(id, patch, okText) { const r = await api('/api/admin/plugins/' + encodeURIComponent(id), { method: 'PUT', body: patch }); if (r.status !== 200) return toast(r.body.error || 'Could not save.', 'bad'); if (okText) toast(okText, 'ok'); await refresh(); }
async function refresh() { if (await load()) render(); }

function render() {
  const totals = data.plugins.reduce((t, p) => ({ connected: t.connected + p.stats.connected, executions: t.executions + p.stats.executions, errors: t.errors + p.stats.errors }), { connected: 0, executions: 0, errors: 0 });
  put(root, 
    h('section', { class: 'pl-hero' }, h('span', { class: 'pl-eyebrow', text: 'Administration' }), h('h1', { text: 'Plugin management' }), h('p', { text: 'Switch plugins on or off, feature them, edit how they are listed, and watch connections and errors. User tokens are encrypted and are never visible here.' })),
    data.encryptionConfigured && data.ready ? null : h('div', { class: 'pl-note bad', role: 'alert', text: 'Plugins are not ready: ' + [!data.encryptionConfigured && 'PLUGIN_ENCRYPTION_KEY is not set', !data.ready && 'storage is not available'].filter(Boolean).join(' and ') + '. Users cannot connect until this is fixed.' }),
    h('div', { class: 'pl-grid pl-stats' }, [['Plugins', data.plugins.filter(p => !p.removed).length], ['Connections', totals.connected], ['Executions', totals.executions], ['Errors', totals.errors]].map(([k, v]) => h('div', { class: 'pl-card' }, h('span', { class: 'pl-cat', text: k }), h('b', { style: 'font-size:28px', text: String(v) })))),
    h('h2', { class: 'pl-h', text: 'Plugins' }),
    h('div', { class: 'pl-table-wrap' }, h('table', { class: 'pl-table' },
      h('caption', { class: 'pl-sr', text: 'Plugins' }),
      h('thead', null, h('tr', null, ['Plugin', 'Category', 'Enabled', 'Featured', 'Connected', 'Runs / errors', 'Actions'].map(t => h('th', { scope: 'col', text: t })))),
      h('tbody', null, data.plugins.map(p => h('tr', { style: p.removed ? 'opacity:.55' : '' },
        h('td', null, h('div', { class: 'pl-name' }, logo(p), h('div', null, h('b', { text: p.name }), h('div', { class: 'pl-cat', text: `${p.id} · v${p.version} · ${p.authType}${p.custom ? ' · custom' : ''}` }), h('div', null, p.availability === 'planned' ? h('span', { class: 'pl-badge', text: 'Listing only' }) : p.configured ? null : h('span', { class: 'pl-badge warn', text: 'Not configured' }), p.removed ? h('span', { class: 'pl-badge bad', text: 'Removed' }) : null)))),
        h('td', { text: catName(p.category) }),
        h('td', null, h('label', { class: 'pl-switch' }, h('input', { type: 'checkbox', checked: p.enabled, 'aria-label': `Enable ${p.name}`, onchange: e => update(p.id, { enabled: e.target.checked }, `${p.name} ${e.target.checked ? 'enabled' : 'disabled'}.`) }))),
        h('td', null, h('label', { class: 'pl-switch' }, h('input', { type: 'checkbox', checked: p.featured, 'aria-label': `Feature ${p.name}`, onchange: e => update(p.id, { featured: e.target.checked }) }))),
        h('td', { text: String(p.stats.connected) }),
        h('td', { text: `${p.stats.executions} / ${p.stats.errors}` }),
        h('td', null, h('div', { class: 'pl-row-actions' },
          h('button', { class: 'pl-btn sm', type: 'button', text: 'Edit', onclick: () => edit(p) }),
          h('button', { class: 'pl-btn sm', type: 'button', text: 'Test health', onclick: () => runHealth(p) }),
          p.removed ? h('button', { class: 'pl-btn sm', type: 'button', text: 'Restore', onclick: () => update(p.id, { removed: false }, 'Restored.') })
            : h('button', { class: 'pl-btn sm danger', type: 'button', text: 'Remove', onclick: () => remove(p) })))))))),
    h('div', { id: 'pl-health' }, ...Object.entries(health).map(([id, r]) => healthPanel(id, r))),
    h('div', { class: 'pl-actions' }, h('button', { class: 'pl-btn primary', type: 'button', text: 'Add a plugin listing', onclick: add }), h('button', { class: 'pl-btn', type: 'button', text: 'Recount connections', onclick: recount })),
    h('h2', { class: 'pl-h', text: 'Categories' }),
    h('div', { class: 'pl-chips' }, data.categories.map(c => h('span', { class: 'pl-badge' }, c.name, !['developer', 'storage', 'productivity', 'communication', 'custom'].includes(c.id) ? h('button', { class: 'pl-chip', type: 'button', style: 'min-height:28px;padding:0 8px;margin-left:6px', text: '✕', 'aria-label': `Delete category ${c.name}`, onclick: () => delCategory(c) }) : null)), h('button', { class: 'pl-chip', type: 'button', text: '+ New category', onclick: addCategory })),
    h('h2', { class: 'pl-h', text: 'Execution log', small: '' }),
    h('div', { class: 'pl-tools' },
      h('label', { class: 'pl-sr', for: 'lf-p', text: 'Filter by plugin' }), h('select', { id: 'lf-p', class: 'pl-chip', onchange: e => { logFilter.plugin = e.target.value; refresh(); } }, h('option', { value: '', text: 'All plugins' }), data.plugins.map(p => h('option', { value: p.id, text: p.name, selected: logFilter.plugin === p.id }))),
      h('label', { class: 'pl-sr', for: 'lf-o', text: 'Filter by result' }), h('select', { id: 'lf-o', class: 'pl-chip', onchange: e => { logFilter.ok = e.target.value; refresh(); } }, [['', 'All results'], ['true', 'Succeeded'], ['false', 'Failed']].map(([v, t]) => h('option', { value: v, text: t, selected: logFilter.ok === v })))),
    logs.length ? h('div', { class: 'pl-table-wrap' }, h('table', { class: 'pl-table' }, h('caption', { class: 'pl-sr', text: 'Recent executions' }),
      h('thead', null, h('tr', null, ['Time', 'Plugin', 'Action', 'User', 'Source', 'Result', 'ms'].map(t => h('th', { scope: 'col', text: t })))),
      h('tbody', null, logs.slice(0, 100).map(l => h('tr', null, h('td', { text: new Date(l.at).toLocaleString() }), h('td', { text: l.plugin }), h('td', { text: l.action + (l.risk === 'write' ? ' (write)' : '') }), h('td', { class: 'pl-cat', text: l.user }), h('td', { text: l.source }), h('td', null, h('span', { class: 'pl-badge ' + (l.ok ? 'ok' : 'bad'), text: l.ok ? 'OK' : `${l.code}: ${l.message || ''}` })), h('td', { text: String(l.ms) })))))) : h('div', { class: 'pl-empty', text: 'No executions yet.' }));
}
const healthPanel = (id, r) => h('section', { class: 'pl-panel' }, h('h2', { text: `Health: ${id} ` , }), h('span', { class: 'pl-badge ' + (r.ok ? 'ok' : 'bad'), text: r.ok ? 'Healthy' : 'Problems found' }), h('ul', { class: 'pl-list pl-health', style: 'margin-top:12px' }, r.checks.map(c => h('li', { class: c.ok ? 'ok' : 'bad' }, c.name, c.detail ? h('span', { text: ' — ' + c.detail }) : null))));
async function runHealth(p) { toast(`Testing ${p.name}…`); const r = await api(`/api/admin/plugins/${encodeURIComponent(p.id)}/health`, { method: 'POST' }); if (r.status !== 200) return toast(r.body.error || 'Health test failed.', 'bad'); health[p.id] = r.body; render(); }
async function edit(p) {
  const out = await dialog({ title: `Edit ${p.name}`, fields: [{ key: 'name', label: 'Name', value: p.name, max: 60 }, { key: 'description', label: 'Description', value: p.description, type: 'textarea', max: 600 }, { key: 'category', label: 'Category', type: 'select', options: data.categories, value: p.category }] });
  if (out) update(p.id, out, 'Saved.');
}
async function remove(p) { if (await confirmBox(`Remove ${p.name}?`, p.custom ? 'This deletes the listing.' : 'It disappears from the marketplace and chat. People who connected it keep their connection until they disconnect, and you can restore it any time.', 'Remove')) { const r = await api('/api/admin/plugins/' + encodeURIComponent(p.id), { method: 'DELETE' }); toast(r.status === 200 ? 'Removed.' : r.body.error || 'Could not remove.', r.status === 200 ? 'ok' : 'bad'); refresh(); } }
async function add() {
  const out = await dialog({ title: 'Add a plugin listing', text: 'Adds a marketplace entry. It shows as “Coming soon” until a handler module exists for it.', fields: [{ key: 'id', label: 'ID (letters, digits, dashes)', max: 41 }, { key: 'name', label: 'Name', max: 60 }, { key: 'description', label: 'Description (10+ characters)', type: 'textarea', max: 600 }, { key: 'category', label: 'Category', type: 'select', options: data.categories, value: 'custom' }] });
  if (!out) return;
  const r = await api('/api/admin/plugins', { method: 'POST', body: { definition: { ...out, icon: 'api', auth: { type: 'none' } } } });
  toast(r.status === 201 ? 'Listing added.' : r.body.error || 'Could not add.', r.status === 201 ? 'ok' : 'bad'); refresh();
}
async function addCategory() { const out = await dialog({ title: 'New category', fields: [{ key: 'id', label: 'ID', max: 30 }, { key: 'name', label: 'Name', max: 60 }] }); if (!out) return; const r = await api('/api/admin/plugins/categories', { method: 'POST', body: out }); toast(r.status === 200 ? 'Category saved.' : r.body.error || 'Could not save.', r.status === 200 ? 'ok' : 'bad'); refresh(); }
async function delCategory(c) { if (!await confirmBox(`Delete ${c.name}?`, 'Plugins must be moved out of a category before it can be deleted.', 'Delete')) return; const r = await api('/api/admin/plugins/categories/' + encodeURIComponent(c.id), { method: 'DELETE' }); toast(r.status === 200 ? 'Deleted.' : r.body.error || 'Could not delete.', r.status === 200 ? 'ok' : 'bad'); refresh(); }
async function recount() { const r = await api('/api/admin/plugins/recount', { method: 'POST' }); toast(r.status === 200 ? 'Connection counts refreshed.' : r.body.error || 'Could not recount.', r.status === 200 ? 'ok' : 'bad'); refresh(); }
refresh();
