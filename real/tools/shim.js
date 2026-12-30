// Test stand-in for Claude's storage: same paths, limits, frozen reads, merges and live updates, kept in this browser.
// ?as=ravi opens the app as another person, ?role=view|interact|admin sets the access level, ?slow=1 and ?fail=1 simulate a bad line.
(() => {
  const q = new URLSearchParams(location.search), me = 'u_' + (q.get('as') || 'owner'), role = q.get('role') || 'admin', RANK = { view: 0, interact: 1, admin: 2 };
  const K = 'db:', ADMIN = /^(imports|stockRows|diffRows|sales|salesRows|settings|batches|batchRows|approved|custs|custRows|buys|buyRows|months|monthRows|dues|dueRows|reviewed)\//, HIDDEN = /^(areas|orders|plans|counts|approved|batches|batchRows|wanted|salts|custs|custRows|buys|buyRows|months|monthRows|dues|dueRows|reviewed)(\/|$)/, SECRET = /^(dues|dueRows|reviewed)(\/|$)/;
  const hid = p => (role === 'view' && HIDDEN.test(p)) || (role !== 'admin' && SECRET.test(p));
  const people = { u_owner: 'Chirag (owner)', u_ravi: 'Ravi', u_meena: 'Meena' };
  const read = p => { const v = localStorage.getItem(K + p); return v ? JSON.parse(v) : undefined; };
  const bus = new BroadcastChannel('shim'), subs = new Set(), poke = p => { subs.forEach(s => s(p)); };
  bus.onmessage = e => poke(e.data);
  const err = (code, message) => Object.assign(new Error(message || code), { code });
  const freeze = o => { if (o && typeof o === 'object') { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  const lag = () => new Promise(r => setTimeout(r, q.get('slow') ? 900 : 15));
  const check = p => { const a = p.split('/'); if (!a.every(s => /^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(s) && s !== '.' && s !== '..')) throw new TypeError('bad path ' + p); return a.length; };
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
  const write = async (p, d) => {
    await lag();
    if (window.__fail || q.get('fail')) throw err('unavailable');
    if (RANK[role] < (ADMIN.test(p) ? 2 : 1)) throw err('invalid_argument');
    if (d === undefined) localStorage.removeItem(K + p);
    else { const s = JSON.stringify(d); if (new Blob([s]).size > 262144) throw err('invalid_argument', 'too large ' + p); localStorage.setItem(K + p, s); }
    window.__writes = (window.__writes || 0) + 1; poke(p); bus.postMessage(p);
  };
  const snap = (p, d) => ({ id: p.split('/').pop(), exists: d !== undefined, data: () => (d === undefined ? undefined : freeze(d)), metadata: { fromCache: false, hasPendingWrites: false } });
  const plain = d => { const s = JSON.stringify(d); if (!s || s[0] !== '{') throw err('invalid_argument'); return JSON.parse(s); };
  const doc = p => { if (check(p) % 2) throw new TypeError('odd ' + p); return { id: p.split('/').pop(), path: p,
    get: async () => { await lag(); if (hid(p)) return snap(p, undefined); return snap(p, read(p)); }, set: async d => write(p, plain(d)),
    update: async d => { const o = read(p); if (o === undefined) throw err('invalid_argument', 'no document'); await write(p, merge(read(p), plain(d))); }, delete: async () => write(p, undefined),
    onSnapshot: next => { const f = x => { if (!x || x === p) setTimeout(() => next(snap(p, read(p))), 5); }; subs.add(f); f(); return () => subs.delete(f); } }; };
  const query = (c, w = [], o = null, n = 1000) => {
    const run = () => {
      let a = Object.keys(localStorage).filter(k => k.startsWith(K + c + '/')).map(k => k.slice(K.length)).filter(p => p.split('/').length === c.split('/').length + 1).sort().map(p => [p, read(p)]);
      for (const [f, op, v] of w) a = a.filter(([, d]) => ({ '==': d[f] === v, '>=': d[f] >= v, '<': d[f] < v }[op]));
      if (o) a.sort((x, y) => (x[1][o[0]] < y[1][o[0]] ? -1 : x[1][o[0]] > y[1][o[0]] ? 1 : 0) * (o[1] === 'desc' ? -1 : 1));
      const docs = a.slice(0, n).map(([p, d]) => snap(p, d)); return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false } };
    };
    return { where: (f, op, v) => query(c, [...w, [f, op, v]], o, n), orderBy: (f, d) => query(c, w, [f, d], n), limit: k => query(c, w, o, k), get: async () => { await lag(); return run(); },
      onSnapshot: (next, bad) => { if (hid(c)) { setTimeout(() => bad && bad(err('invalid_argument')), 5); return () => {}; } let t = 0; const f = x => { if (!x || x.startsWith(c + '/')) { clearTimeout(t); t = setTimeout(() => next(run()), 5); } }; subs.add(f); f(); return () => subs.delete(f); } };
  };
  const caps = {
    db: { doc, collection: c => { if (check(c) % 2 === 0) throw new TypeError('even ' + c); return query(c); } },
    user: { id: async () => me, can: async () => RANK[role] >= 1, canEdit: async () => role === 'admin', isOwner: async () => me === 'u_owner', profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: people[i] || '' }])) },
    downloads: { save: async f => { (window.__saved ||= []).push(f); } }
  };
  if (!localStorage.getItem(K + 'imports/seeded') && !Object.keys(localStorage).some(k => k.startsWith(K)) && !q.get('empty')) {
    const x = new XMLHttpRequest(); x.open('GET', '/dev/seed.json', false); x.send();
    if (x.status === 200) for (const [p, d] of Object.entries(JSON.parse(x.responseText))) localStorage.setItem(K + p, JSON.stringify(d));
  }
  // a republish, simulated: __hot() saves what the page hands over and reloads
  let shot = null; const was = sessionStorage.getItem('hot'); sessionStorage.removeItem('hot');
  window.__hot = () => { sessionStorage.setItem('hot', JSON.stringify(shot())); location.reload(); };
  window.claude = { hot: { snapshot: f => { shot = f; }, ready: f => f(was ? JSON.parse(was) : {}) }, use: async n => { await lag(); return q.get('signedout') ? null : caps[n] || null; } };
})();
