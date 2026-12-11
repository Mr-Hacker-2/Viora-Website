/* Local mock of the Viora Community API for browser smoke checks.
   It keeps messages in memory and follows the real response shapes in viora-auth/community.js.
   Run: node tests/community-mock-server.mjs   (listens on 127.0.0.1:3002) */
import http from 'node:http';

const now = () => new Date().toISOString();
const me = { id: 'me', name: 'Alice Stone', avatar: '', status: 'online', settings: { notifications: { messages: true, mentions: true, friends: true, invites: true, ai: true, reminders: true }, presence: 'online' } };
const community = { id: 'c1', name: 'Makers Guild', description: 'Build cool things together', visibility: 'public', iconUrl: '', bannerUrl: '', role: 'owner', memberCount: 3, createdAt: now(),
  channels: [{ id: 'ch1', name: 'general', type: 'text', topic: 'Say hello', members: [], unread: 2, canPost: true, canManage: true }, { id: 'ch2', name: 'announcements', type: 'announcement', topic: 'Community news', members: [], unread: 0, canPost: true, canManage: true }] };
const dm = { id: 'dm1', type: 'dm', name: 'Bob Reed', avatar: '', members: [{ id: 'me', name: 'Alice Stone', status: 'online' }, { id: 'bob', name: 'Bob Reed', status: 'online' }], last: { content: 'See you there', at: now(), author: 'Bob Reed', ai: false }, unread: 1 };
const friends = [{ id: 'bob', name: 'Bob Reed', status: 'online' }, { id: 'carol', name: 'Carol Diaz', status: 'away' }];
let notifications = { items: [{ id: 'n1', type: 'mention', text: 'Bob Reed mentioned you in #general', at: now(), read: false, link: { type: 'channel', communityId: 'c1', channelId: 'ch1', messageId: 'm1' } }], unread: 1 };
const reminders = [{ id: 'r1', text: 'go to the doctor', dueAt: now(), userName: 'Alice Stone', userId: 'me', scopeType: 'channel', scopeId: 'ch1', createdAt: now() }];
const discover = [{ id: 'c2', name: 'Science Club', description: 'Curious minds welcome', visibility: 'public', memberCount: 12, iconUrl: '', joined: false }];
const messages = [
  { id: 'm1', scopeType: 'channel', scopeId: 'ch1', author: { id: 'bob', name: 'Bob Reed', avatar: '' }, content: 'Hello team', createdAt: now(), reactions: { '💜': ['bob'] }, attachments: [], ai: false },
  { id: 'm2', scopeType: 'channel', scopeId: 'ch1', author: { id: 'ai', name: 'Viora AI', avatar: '' }, content: 'Here is a shared checklist for the science project.', createdAt: now(), reactions: {}, attachments: [], ai: true, tasks: [{ id: 't1', text: 'Pick the topic', done: false, doneBy: '' }, { id: 't2', text: 'Research sources', done: true, doneBy: 'Bob Reed' }] }
];
const dmMessages = [{ id: 'd1', scopeType: 'dm', scopeId: 'dm1', author: { id: 'bob', name: 'Bob Reed', avatar: '' }, content: 'See you there', createdAt: now(), reactions: {}, attachments: [], ai: false }];
let seq = 20;

const send = (res, data, status = 200) => {
  res.writeHead(status, {
    'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
  });
  res.end(JSON.stringify(data));
};
const readBody = req => new Promise(resolve => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } }); });
const bootstrap = () => ({
  me, communities: [community], dms: [dm], friends, requests: { incoming: [{ id: 'dave', name: 'Dave Kim', at: now() }], outgoing: [] }, blocked: [],
  notifications, reminders, discover, capabilities: { ai: true, research: true, email: false, realtime: true }
});
const findMessage = id => [...messages, ...dmMessages].find(m => m.id === id);

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname.replace('/api/community', '');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' }); return res.end(); }
  if (req.method === 'GET' && p === '/bootstrap') return send(res, bootstrap());
  if (req.method === 'GET' && p === '/discover') return send(res, { communities: discover });
  if (req.method === 'GET' && p === '/users') return send(res, { users: [{ id: 'bob', name: 'Bob Reed', avatar: '', status: 'online', friend: true }, { id: 'dave', name: 'Dave Kim', avatar: '', status: 'offline', incoming: true }] });
  if (req.method === 'GET' && p === '/search') return send(res, { results: [{ scopeType: 'channel', scopeId: 'ch1', channelName: 'general', communityId: 'c1', communityName: 'Makers Guild', messageId: 'm1', content: 'Hello team', author: 'Bob Reed', createdAt: now() }] });
  if (req.method === 'GET' && p === '/notifications') return send(res, notifications);
  if (req.method === 'POST' && p === '/notifications/read') { notifications.unread = 0; notifications.items = notifications.items.map(n => ({ ...n, read: true })); return send(res, { ok: true, unread: 0 }); }
  if (req.method === 'POST' && p === '/stream-ticket') return send(res, { ticket: 'test-ticket', expiresIn: 60 });
  if (req.method === 'GET' && p === '/communities/c1') return send(res, { community, members: [{ id: 'me', name: 'Alice Stone', avatar: '', status: 'online', role: 'owner' }, { id: 'bob', name: 'Bob Reed', avatar: '', status: 'online', role: 'moderator' }, { id: 'carol', name: 'Carol Diaz', avatar: '', status: 'away', role: 'member' }], invites: [], permissions: { manage: true, owner: true } });
  if (req.method === 'GET' && p === '/channels/ch1/messages') return send(res, { messages: messages.filter(m => !m.deleted), channel: community.channels[0], hasMore: false });
  if (req.method === 'POST' && p === '/channels/ch1/messages') {
    const b = await readBody(req);
    const message = { id: 'm' + (++seq), scopeType: 'channel', scopeId: 'ch1', author: { id: 'me', name: 'Alice Stone', avatar: '' }, content: b.content || '', createdAt: now(), reactions: {}, attachments: (b.attachments || []).map(a => ({ ...a, id: a.key, url: '/api/community/media/channel/ch1/' + a.name })), ai: false, replyTo: b.replyTo ? { id: b.replyTo, author: 'Bob Reed', content: 'Hello team' } : null };
    messages.push(message); return send(res, { message }, 201);
  }
  if (req.method === 'GET' && p === '/channels/ch2/messages') return send(res, { messages: [], channel: community.channels[1], hasMore: false });
  if (p === '/channels/ch1/read' || p === '/channels/ch1/typing' || p === '/channels/ch2/read') return send(res, { ok: true });
  if (req.method === 'GET' && p === '/dms/dm1/messages') return send(res, { messages: dmMessages, conversation: dm, hasMore: false });
  if (req.method === 'POST' && p === '/dms/dm1/messages') {
    const b = await readBody(req);
    const message = { id: 'd' + (++seq), scopeType: 'dm', scopeId: 'dm1', author: { id: 'me', name: 'Alice Stone', avatar: '' }, content: b.content || '', createdAt: now(), reactions: {}, attachments: [], ai: false };
    dmMessages.push(message); return send(res, { message }, 201);
  }
  if (p === '/dms/dm1/read' || p === '/dms/dm1/typing') return send(res, { ok: true });
  const react = p.match(/^\/messages\/([^/]+)\/reactions$/);
  if (req.method === 'POST' && react) { const message = findMessage(react[1]); const b = await readBody(req); const list = message.reactions[b.emoji] || []; message.reactions[b.emoji] = list.includes('me') ? list.filter(x => x !== 'me') : [...list, 'me']; return send(res, { message }); }
  const task = p.match(/^\/messages\/([^/]+)\/tasks\/([^/]+)$/);
  if (req.method === 'POST' && task) { const message = findMessage(task[1]); const item = message.tasks.find(x => x.id === task[2]); item.done = !item.done; item.doneBy = item.done ? 'Alice Stone' : ''; return send(res, { message }); }
  if (req.method === 'POST' && p === '/media') return send(res, { ok: true, attachment: { key: 'channel/ch1/00000000-0000-4000-8000-000000000001.png', name: 'photo.png', contentType: 'image/png', size: 1200, url: '/api/community/media/channel/ch1/photo.png' } }, 201);
  if (req.method === 'PATCH' && p === '/settings') { const b = await readBody(req); if (b.notifications) Object.assign(me.settings.notifications, b.notifications); return send(res, { settings: me.settings }); }
  if (req.method === 'POST' && p === '/presence') return send(res, { status: 'online' });
  if (req.method === 'GET' && p === '/reminders') return send(res, { reminders });
  if (req.method === 'POST' && p === '/ai/confirm') return send(res, { ok: true, action: { id: 'a1', kind: 'email', status: 'unavailable', reason: 'No email integration is connected.' } });
  if (req.method === 'POST' && p === '/friends/requests') return send(res, { ok: true });
  if (req.method === 'POST' && p === '/communities/c1/invite') return send(res, { code: 'ABC12345', url: '/community.html?invite=ABC12345', expiresAt: now() });
  if (req.method === 'POST' && p === '/dms') return send(res, { conversation: dm }, 201);
  if (req.method === 'POST' && p === '/communities') return send(res, { community: { ...community, id: 'c9', name: 'Test Community' } }, 201);
  return send(res, { ok: true });
});
server.listen(3002, '127.0.0.1', () => console.log('Community mock API on 3002'));
