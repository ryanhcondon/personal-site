// Seeds an invented team into the throwaway demo PT Hub on :5310. No real names or money.
const BASE = 'http://localhost:5310';
async function req(method, url, body, token) {
  const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${data.error || ''}`);
  return data;
}
const MEMBERS = ['Ryan', 'Ava', 'Ben', 'Chloe', 'Dev', 'Elena', 'Felix', 'Grace'];
const tok = {};
for (const n of MEMBERS) tok[n] = (await req('POST', '/api/auth/signup', { username: `demo_${n.toLowerCase()}`, displayName: n, password: `demo-${n.toLowerCase()}-password-1` })).token;
const { seasonId, joinCode } = await req('POST', '/api/seasons', { seasonName: 'Demo team — Spring Pro Tour' }, tok.Ryan);
for (const n of MEMBERS.slice(1)) await req('POST', `/api/seasons/${seasonId}/join`, { joinCode }, tok[n]);
for (const n of MEMBERS) {
  const st = await req('GET', `/api/seasons/${seasonId}/state`, null, tok[n]);
  for (const s of st.expectations.sections) await req('POST', `/api/seasons/${seasonId}/expectations`, { action: 'agree', sectionId: s.id, revision: s.revision, pronouns: 'they' }, tok[n]);
}
const hub = await req('GET', `/api/seasons/${seasonId}/state`, null, tok.Ryan);
const id = Object.fromEntries(hub.members.map(m => [m.name, m.id]));

// Deck Board: who is leaning towards which deck.
const decks = ['Izzet Prowess', 'Golgari Midrange', 'Azorius Control', 'Mono-Red Aggro'];
const arch = {};
for (const d of decks) arch[d] = (await req('POST', `/api/seasons/${seasonId}/lockin/archetypes`, { action: 'add', name: d }, tok.Ryan)).archId;
const leans = { Ryan: [50, 30, 20, 0], Ava: [70, 0, 10, 20], Ben: [10, 60, 30, 0], Chloe: [0, 20, 80, 0], Dev: [40, 40, 0, 20], Elena: [100, 0, 0, 0], Felix: [20, 50, 0, 30], Grace: [0, 30, 40, 30] };
for (const [n, w] of Object.entries(leans)) await req('POST', `/api/seasons/${seasonId}/lockin/snapshot`, { allocations: Object.fromEntries(decks.map((d, i) => [arch[d], w[i]]).filter(([, v]) => v)) }, tok[n]);

// Expenses: a week in a rented house; two people leave a night early.
const hs = await req('GET', `/api/seasons/${seasonId}/housesplit/state`, null, tok.Ryan);
const cat = Object.fromEntries(hs.categories.map(c => [c.name, c.id]));
const nights = { Ryan: 6, Ava: 6, Ben: 6, Chloe: 6, Dev: 6, Elena: 5, Felix: 5, Grace: 4 };
await req('POST', `/api/seasons/${seasonId}/housesplit/weights`, { updates: [...MEMBERS.map(n => ({ catId: cat.House, memberId: id[n], weight: nights[n] })), ...MEMBERS.map(n => ({ catId: cat.Groceries, memberId: id[n], weight: nights[n] }))] }, tok.Ryan);
const EXP = [['House', 'Ryan', '2640.00', 'House rental, 6 nights', '2026-03-02'], ['Groceries', 'Ava', '212.40', 'First big grocery run', '2026-03-02'], ['Groceries', 'Dev', '48.75', 'Coffee and breakfast things', '2026-03-03'], ['Groceries', 'Chloe', '96.20', 'Taco night', '2026-03-04'], ['Groceries', 'Ben', '134.10', 'Second grocery run', '2026-03-05'], ['Groceries', 'Felix', '31.60', 'Paper towels and soap', '2026-03-05']];
for (const [c, payer, amount, thing, date] of EXP) await req('POST', `/api/seasons/${seasonId}/housesplit/expenses`, { action: 'add', catId: cat[c], payerId: id[payer], amount, thing, date }, tok[payer]);

// Meetings: one poll still collecting answers.
const mtg = await req('POST', `/api/seasons/${seasonId}/instances`, { action: 'add', tool: 'meetings', title: 'Team meetings' }, tok.Ryan);
const mApi = (b, t) => req('POST', `/api/seasons/${seasonId}/${mtg.instanceId}/meetings`, b, t);
const day = (k) => { const d = new Date(Date.now() + k * 86400000); return d.toISOString().slice(0, 10); };
const p = await mApi({ action: 'propose', title: 'Limited strategy meeting', dates: [day(2), day(3)], startMin: 18 * 60, endMin: 22 * 60, durationMin: 90, nudgeAfterDays: 2, timezone: 'America/New_York' }, tok.Ryan);
const st = await req('GET', `/api/seasons/${seasonId}/${mtg.instanceId}/state`, null, tok.Ryan);
const m = st.meetings.find(x => x.id === p.meetingId); const s = m.slots;
const avail = { Ryan: [0, 1, 2, 3, 8, 9, 10], Ava: [1, 2, 3, 4, 9, 10], Ben: [2, 3, 4, 5], Chloe: [8, 9, 10, 11, 12], Dev: [1, 2, 3, 9, 10, 11] };
for (const [n, ix] of Object.entries(avail)) await mApi({ action: 'respond', meetingId: m.id, status: 'available', slots: ix.map(i => s[i]).filter(Boolean) }, tok[n]);
await mApi({ action: 'respond', meetingId: m.id, status: 'declined', note: 'Travelling that week' }, tok.Elena);
console.log(JSON.stringify({ seasonId, meetings: mtg.instanceId, login: 'demo_ryan / demo-ryan-password-1', slots: s.length }));
