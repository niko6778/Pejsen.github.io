// Kopi af rosteret til loot council, gemt under /lootRoster. Bruges af både rosteret (app.js) og loot-siden.
// Loot council må ikke læse /roster: der ligger noter, log og Discord-webhook. Kopien har kun det, loot-siden skal bruge.
const LootRoster = {
  last: '',
  copy(S) {
    const box = w => ({
      days: (w.days || []).map(d => ({ date: d.date || '', eventId: String(d.eventId || ''), events: (d.events || []).map(e => ({ id: String(e.id || ''), title: e.title || '', signups: (e.signups || []).map(s => ({ p: s.p, st: s.st })) })), signups: (d.signups || []).map(s => ({ p: s.p, st: s.st })), overrides: d.overrides || {} })),
      raids: (w.raids || []).map(r => ({ date: r.date || '', cont: r.cont || '', team: r.team || '', size: r.size || 0, type: r.type || '', roster: (r.roster || []).map(e => ({ p: e.p })) })),
    });
    const boxes = o => Object.fromEntries(Object.keys(o || {}).sort().map(k => [k, box(o[k])]));
    const players = Object.fromEntries(Object.keys(S.players || {}).sort().map(id => {
      const p = S.players[id];
      return [id, { name: p.name || '', discord: p.discord || '', cls: p.cls || '', spec: p.spec || '', team20: p.team20 || '', team10: p.team10 || '', team40: !!p.team40, active: p.active !== false }];
    }));
    const t = (S.settings || {}).teams || {};
    return JSON.stringify({ players, weeks: boxes(S.weeks), forty: { weeks: boxes((S.forty || {}).weeks) }, settings: { resetDay: (S.settings || {}).resetDay ?? 3, teams: { 10: t['10'] || [], 20: t['20'] || [] } } });
  },
  // Kun officerer må skrive. Fejler stille, hvis Firebase-reglerne ikke er sat endnu.
  async push(S) {
    if (!S || !S.players || !Object.keys(S.players).length) return;
    const json = this.copy(S);
    if (json === this.last) return;
    try {
      const ref = firebase.database().ref('lootRoster'), old = (await ref.child('json').once('value')).val();
      if (old !== json) await ref.set({ json, at: firebase.database.ServerValue.TIMESTAMP });
      this.last = json;
    } catch (e) { /* reglerne tillader det ikke endnu */ }
  },
};
