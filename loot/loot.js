// ============================================================
// Loot – Topform
// 1. Spildata  2. Hjælpere  3. Data + lager  4. Roster og signups  5. Forslag
// 6. Visninger  7. Vinduer  8. Handlinger  9. Login + fælles database
// Hver tildeling er sin egen post under /loot/awards i Firebase, så to officers kan skrive samtidig.
// Rosteret (/roster) læses kun. Denne side ændrer det aldrig.
// ============================================================

// ---------- 1. Spildata ----------
const CLASSES = {
  Warrior: { Arms: 'Melee', Fury: 'Melee', Protection: 'Tank' },
  Paladin: { Holy: 'Healer', Protection: 'Tank', Retribution: 'Melee' },
  Druid: { Balance: 'Ranged', Feral: 'Melee', Guardian: 'Tank', Restoration: 'Healer', Dreamstate: 'Healer' },
  Rogue: { Assassination: 'Melee', Combat: 'Melee', Subtlety: 'Melee' },
  Hunter: { Beastmastery: 'Ranged', Marksmanship: 'Ranged', Survival: 'Ranged' },
  Priest: { Discipline: 'Healer', Holy: 'Healer', Shadow: 'Ranged', Smite: 'Ranged' },
  Mage: { Arcane: 'Ranged', Fire: 'Ranged', Frost: 'Ranged' },
  Warlock: { Affliction: 'Ranged', Demonology: 'Ranged', Destruction: 'Ranged' },
  Shaman: { Elemental: 'Ranged', Enhancement: 'Melee', Restoration: 'Healer' },
};
const CLASS_COLOR = { Warrior: '#C69B6D', Paladin: '#F48CBA', Druid: '#FF7C0A', Rogue: '#FFF468', Hunter: '#AAD372', Priest: '#D9D9D9', Mage: '#3FC7EB', Warlock: '#8788EE', Shaman: '#0070DD' };
const SPEC_CLASS = { Protection: 'Warrior', Protection1: 'Paladin', Holy: 'Priest', Holy1: 'Paladin', Restoration: 'Druid', Restoration1: 'Shaman' };
for (const [c, specs] of Object.entries(CLASSES)) for (const s in specs) if (!(s in SPEC_CLASS)) SPEC_CLASS[s] = c;
const ARMOR = ['Cloth', 'Leather', 'Mail', 'Plate'];
const CLASS_ARMOR = { Warrior: 'Plate', Paladin: 'Plate', Hunter: 'Mail', Shaman: 'Mail', Rogue: 'Leather', Druid: 'Leather', Priest: 'Cloth', Mage: 'Cloth', Warlock: 'Cloth' };
// Hvem kan bruge hvilke våben. Bruges kun til forslag – man kan altid vælge en anden spiller.
const WEAPONS = {
  Warrior: /Axe|Mace|Sword|Dagger|Fist|Polearm|Staff|Bow|Gun|Crossbow|Thrown|Shield/,
  Paladin: /Axe|Mace|Sword|Polearm|Shield|Libram|Held/,
  Hunter: /Axe|Sword|Dagger|Fist|Polearm|Staff|Bow|Gun|Crossbow|Thrown/,
  Rogue: /(One|Main|Off).*(Sword|Dagger|Mace|Fist|Axe)|Bow|Gun|Crossbow|Thrown/,
  Priest: /(One|Main).*Mace|Dagger|Staff|Wand|Held/,
  Shaman: /Axe|Mace|Dagger|Fist|Staff|Shield|Totem|Held/,
  Mage: /(One|Main).*Sword|Dagger|Staff|Wand|Held/,
  Warlock: /(One|Main).*Sword|Dagger|Staff|Wand|Held/,
  Druid: /Mace|Dagger|Fist|Staff|Idol|Held/,
};
const SLOTS = ['Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet', 'Finger', 'Trinket', 'Weapon', 'Off hand', 'Ranged', 'Relic', 'Other'];
const RAIDS = {
  // Topforms rute: Bandalar, venstre wing (Undergrove), højre (Southern Peaks), midten (Verdant Labyrinth) og de sidste tre
  hyjal: { name: 'Hyjal Summit', size: 20, bosses: ['Bandalar', 'Old Gloomlurker', 'Gharalis the Abyssal', 'Kathris the Haunted', 'Anara Chillwind', 'Elder Minderel', 'Tracker Stillwind', 'Ancient of Decay', 'Time-Lost Battalion', 'Sylvestris Dusksong', 'Council of Thorns', 'Nythus the Dreambound', 'The Wild King'] },
  barrow: { name: 'Barrow Deeps', size: 10, bosses: ['Chillhowl', 'Elder Tangleclaw', 'Khalith the Dreadspinner', 'Well of Sorrow', 'Amethrax', "Del'lynar Songwood", 'Ravus and Darlissa', 'Sonya Darkhallow', 'Umbrinoth'] },
  ony: { name: "Onyxia's Lair", size: 40, bosses: ['Onyxia'] },
};
const NON_BOSS = ['Shared', 'Raid Trash', 'Unknown boss']; // altid med, når der kun vises nakkede bosser
// Så mange epics dropper en boss pr. kill: ét pr. 10 spillere, lidt ekstra hos dem med tier tokens. Kan rettes under Settings.
// Quest items, bøger og shards tæller for sig selv: højst ét af hver. Trash og ukendt boss har ingen grænse.
const LIMITS = { hyjal: 2, barrow: 1, ony: 6, bosses: { 'Kathris the Haunted': 3, 'Tracker Stillwind': 3, 'The Wild King': 3, 'Ravus and Darlissa': 2, 'Sonya Darkhallow': 2, Umbrinoth: 2 }, bag: 1 };
const TYPES = { ms: 'Main spec', os: 'Off-spec', roll: 'Rolled in game', de: 'Disenchant / bank' };
const BAG = 17966; // Onyxia Hide Backpack: rulles i spillet, én pr. spiller pr. runde
const ITEM_ALIAS = { 18422: 18423 }; // Garguls TMB-eksport skriver 18422 for Head of Onyxia

// ---------- 2. Hjælpere ----------
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoDate(new Date());
const fmtDay = s => {
  if (!/^\d{4}-\d\d-\d\d$/.test(s || '')) return '–';
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
const bareName = raw => String(raw || '').replace(/-[^-]*$/, ''); // "Abe Mad-Server" → "Abe Mad"
const fbKey = s => String(s).replace(/[.#$/[\]\x00-\x1f]/g, '_'); // tegn som Firebase ikke tillader i nøgler
const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`;
const roleOf = p => (CLASSES[p.cls] && CLASSES[p.cls][p.spec]) || '';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const clone = o => JSON.parse(JSON.stringify(o));

let UNDO = null; // ændringer der fortryder den sidste handling
function toast(msg, undo) {
  const t = $('toast');
  t.innerHTML = esc(msg) + (undo ? ' <button class="link" data-act="undo" style="margin-left:8px;font-weight:700">Undo</button>' : '');
  UNDO = undo || null; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, undo ? 9000 : 4500);
}

// ---------- 3. Data + lager ----------
// L er alt loot-data: awards, players (pugs), nights (pr. dato+hold), items (tilføjede items),
// alias (navn i addon → spiller), signups (pr. dato) og settings (hvilke hold der bruger siden)
const OFFLINE = typeof firebase === 'undefined' || /[?&]offline\b/.test(location.search);
const STORE = OFFLINE ? 'loot.offline' : 'loot.v1';
const emptyL = () => ({ awards: {}, players: {}, nights: {}, items: {}, alias: {}, signups: {}, settings: {}, have: {}, change: {}, need: {} });
let L = emptyL();
let PENDING = {}; // sti → værdi, der endnu ikke er bekræftet gemt i databasen
let R = { players: {}, weeks: {}, forty: { weeks: {} }, settings: {} }; // rosteret, kun læsning

function readLocal() {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (v) { L = { ...emptyL(), ...v.data }; PENDING = v.pending || {}; }
  } catch (e) { /* ignorer */ }
  try { const r = JSON.parse(localStorage.getItem('raidroster.v1') || 'null'); if (r) setRoster(r); } catch (e) { /* ignorer */ }
}
function saveLocal() {
  try { localStorage.setItem(STORE, JSON.stringify({ data: L, pending: PENDING })); }
  catch (e) { if (!CLOUD.ready) toast('This browser could not save the data: ' + e.message); }
}
function setRoster(r) {
  R = { players: r.players || {}, weeks: r.weeks || {}, forty: r.forty || { weeks: {} }, settings: r.settings || {} };
  PCACHE = null;
}
function setPath(obj, path, val) {
  const k = path.split('/'); let o = obj;
  for (const x of k.slice(0, -1)) { if (!o[x] || typeof o[x] !== 'object') o[x] = {}; o = o[x]; }
  if (val == null) delete o[k[k.length - 1]]; else o[k[k.length - 1]] = val;
}
// Læg en ændring i køen til databasen. Databasen afviser stier der overlapper,
// så en ny ændring erstatter de gamle under sig, eller lægges ind i en ventende forælder.
function queue(p, v) {
  for (const old of Object.keys(PENDING)) if (old === p || old.startsWith(p + '/')) delete PENDING[old];
  const parent = Object.keys(PENDING).find(o => p.startsWith(o + '/'));
  if (!parent) { PENDING[p] = v; return; }
  const o = PENDING[parent] && typeof PENDING[parent] === 'object' ? clone(PENDING[parent]) : {};
  setPath(o, p.slice(parent.length + 1), v);
  PENDING[parent] = o;
}
// Gem én eller flere ændringer: { 'awards/abc': {...}, 'nights/x/kills/Onyxia': true }. null sletter.
function write(changes) {
  for (const [p, v0] of Object.entries(changes)) {
    const v = v0 == null ? null : clone(v0);
    setPath(L, p, v);
    if (!OFFLINE) queue(p, v);
  }
  PCACHE = null;
  saveLocal(); flush(); render();
}
function flush() {
  setStatus();
  if (OFFLINE || !CLOUD.ready || !Object.keys(PENDING).length) return;
  const sent = { ...PENDING };
  firebase.database().ref('loot').update(sent).then(() => {
    for (const k in sent) if (PENDING[k] === sent[k]) delete PENDING[k];
    saveLocal(); setStatus();
  }, e => {
    if (/permission/i.test(e.message)) { CLOUD.ready = false; CLOUD.rules = true; render(); }
    else toast('Could not save to the shared database: ' + e.message);
    setStatus();
  });
}

// Items: den faste tabel + items man selv har tilføjet
const BASE_ITEMS = new Map(LOOT_ROWS.map(([id, name, q, icon, raid, boss, slot, kind, ilvl, classes, fit]) => [id, { id, name, q, icon, raid, boss, slot, kind, ilvl, classes, fit }]));
const getItem = id0 => {
  const id = ITEM_ALIAS[id0] || +id0;
  return BASE_ITEMS.get(id) || (L.items[id] ? { kind: '', classes: [], fit: [], ...L.items[id], id } : null);
};
const allItems = () => [...BASE_ITEMS.values(), ...Object.keys(L.items).filter(id => !BASE_ITEMS.has(+id)).map(getItem)];
const bossOrder = (raid, b) => {
  const i = [...(RAIDS[raid] ? RAIDS[raid].bosses : []), ...NON_BOSS].indexOf(b);
  return i < 0 ? 98 : i;
};
let ACACHE = null; // nulstilles sammen med spillerne
function awards() {
  players();
  return ACACHE || (ACACHE = Object.entries(L.awards).map(([id, a]) => ({ id, ...a, p: canon(a.p), team: awardTeam(a) }))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0)));
}

// ---------- 4. Roster og signups ----------
// Et hold er "20:A", "10:AA" eller "40" (Onyxia: begge 20-mands hold sammen). Navnene kommer fra rosterets Settings.
const teamNames = cat => { const t = R.settings.teams && R.settings.teams[cat]; return t && t.length ? t : cat === '20' ? ['A', 'B'] : ['A', 'AA', 'B', 'BB']; };
const allTeams = () => [...teamNames('20').map(t => '20:' + t), '40', ...teamNames('10').map(t => '10:' + t)];
const teamOff = k => !!(L.settings.teamsOff || {})[fbKey(k)];
const teamList = () => { const on = allTeams().filter(k => !teamOff(k)); return on.length ? on : allTeams(); };
const teamLabel = k => { const [cat, t] = String(k || '').split(':'); return cat ? `${cat}-man${t ? ' ' + t : ''}` : 'no team'; };
// 10-mands holdet AA hører til 20-mands holdet A
const teamParent = t10 => teamNames('20').filter(t => (t10 || '').startsWith(t)).sort((a, b) => b.length - a.length)[0] || '';
// En pugs hold er gemt som "20:A" / "10:AA" (før holdene blev delt op: bare "A")
const pugTeam = v => { const [a, b] = String(v || '').split(':'); return b === undefined ? { team: a, team10: '' } : a === '10' ? { team: teamParent(b), team10: b } : { team: b, team10: '' }; };
const onTeam = (p, k) => (k === '40' ? !!(p.team || p.team10 || p.team40) : k.startsWith('10:') ? p.team10 === k.slice(3) : p.team === k.slice(3));
const teamsOf = p => [p.team && '20-man ' + p.team, p.team10 && '10-man ' + p.team10].filter(Boolean).join(', ');
// Hvilket hold hører et item til? Onyxia er altid 40-man, Hyjal et 20-mands hold og Barrow Deeps et 10-mands hold.
function teamForRaid(raid, sel, pid) {
  const size = String((RAIDS[raid] || {}).size || ''), [cat, t] = sel.split(':'), p = getP(pid) || {};
  if (!size || size === cat) return sel;
  if (size === '40') return '40';
  const t20 = cat === '10' ? teamParent(t) : cat === '20' ? t : p.team;
  if (size === '20') return '20:' + (t20 || teamNames('20')[0]);
  return '10:' + (p.team10 || teamNames('10').find(x => teamParent(x) === t20) || teamNames('10')[0]);
}
// Loot gemt før holdene blev delt op har kun "A" eller "B"
const awardTeam = a => (/^(40$|\d+:)/.test(a.team || '') ? a.team : teamForRaid(a.raid, '20:' + (a.team || teamNames('20')[0]), a.p));
let PCACHE = null;
function players() {
  if (PCACHE) return PCACHE;
  ACACHE = FCACHE = LCACHE = GCACHE = null;
  // Spillere vises med deres Discord-navn. ig = navnet i spillet, names = alle navne de kan findes på
  // ("Enslayed / Healluminati" findes på begge dele).
  const who = p => {
    const ig = p.name || '', d = (p.discord || '').trim(), names = [...new Set([ig, d, ...d.split(/\s+-\s+|[/\\|]+/)].map(norm).filter(Boolean))];
    return { name: d || ig || '?', ig, names };
  };
  const map = {}, byName = {}, same = {};
  for (const [id, p] of Object.entries(R.players)) {
    map[id] = { id, ...who(p), cls: p.cls || '', spec: p.spec || '', team: p.team20 || teamParent(p.team10), team10: p.team10 || '', team40: !!p.team40, active: p.active !== false };
    for (const n of map[id].names) if (!byName[n] || n === norm(p.name)) byName[n] = id; // ingame-navnet vinder
  }
  // En pug slås sammen med roster-spilleren, når man har valgt det (same), eller når navnet er det samme
  for (const [id, p] of Object.entries(L.players)) {
    if (map[id]) continue;
    const r = p.same && map[p.same] ? p.same : byName[norm(p.name)];
    if (r) { same[id] = r; continue; }
    map[id] = { id, ...who(p), cls: p.cls || '', spec: p.spec || '', ...pugTeam(p.team), active: true, pug: true };
  }
  // Navn, class og spec skiftet her på siden (L.change) vinder over rosteret. Loot-historikken følger med,
  // og de gamle navne bliver i names, så import og signups stadig finder spilleren.
  for (const [id, c] of Object.entries(L.change || {})) {
    const p = map[id]; if (!p) continue;
    p.changed = c;
    if (c.cls) Object.assign(p, { cls: c.cls, spec: c.spec || '' });
    if (c.name) { p.orig = p.name; p.name = c.name; if (!p.names.includes(norm(c.name))) p.names.push(norm(c.name)); }
  }
  return (PCACHE = { map, same });
}
const canon = pid => (pid && players().same[pid]) || pid || '';
const getP = pid => players().map[canon(pid)];
// Søg på Discord-navn, ingame-navn eller klasse. igName = ingame-navnet, når det er et andet end det viste
const hits = (p, q) => norm([p.name, p.ig, p.cls].join(' ')).includes(q);
const igName = p => (p.ig && norm(p.ig) !== norm(p.name) ? p.ig : '');
const clsVar = c => `--cls:${CLASS_COLOR[c] || 'var(--text)'}`;
function pName(pid, fallback = {}) {
  const p = getP(pid);
  return `<button class="pl" data-act="openPlayer" data-p="${esc(canon(pid))}" ${p && igName(p) ? `title="In-game: ${esc(p.ig)}"` : ''} style="${clsVar(p ? p.cls : fallback.cls)}">${esc(p ? p.name : fallback.pn || '?')}</button>`;
}

const weekBoxes = () => [...Object.values(R.weeks), ...Object.values((R.forty || {}).weeks || {})];
const rosterDays = date => weekBoxes().flatMap(w => w.days || []).filter(d => d.date === date);
function eventIds(date) {
  const s = new Set(Object.keys((L.signups[date] || {}).events || {}));
  for (const d of rosterDays(date)) {
    String(d.eventId || '').split('+').filter(Boolean).forEach(x => s.add(x));
    (d.events || []).forEach(e => e.id && s.add(String(e.id)));
  }
  return [...s].filter(x => /^\d+$/.test(x));
}
// Tilmeldte på en dato: { pid: status }. Signups hentet her på siden vinder over rosterets.
function signups(date) {
  const out = {};
  for (const d of rosterDays(date)) {
    for (const s of d.signups || []) out[canon(s.p)] = s.st;
    for (const [p, st] of Object.entries(d.overrides || {})) if (st === 'none') delete out[canon(p)]; else out[canon(p)] = st;
  }
  for (const [p, st] of Object.entries((L.signups[date] || {}).people || {})) out[canon(p)] = st;
  return out;
}
const isComing = st => st === 'yes' || st === 'late';
const raidTeam = r => { // alt run-raids har ikke noget hold: se hvem der er med
  if (+r.size > 20) return '40';
  const big = +r.size > 10, t = r.team || mostTeam((r.roster || []).map(e => e.p), big ? 'team' : 'team10');
  return t ? `${big ? 20 : 10}:${t}` : '';
};
const rosterRaids = team => weekBoxes().flatMap(w => w.raids || []).filter(r => raidTeam(r) === team);
const rosterFor = (date, team) => new Set(rosterRaids(team).filter(r => r.date === date || r.cont === date).flatMap(r => (r.roster || []).map(e => canon(e.p))));
// Raidet følger holdet: det rosteret siger den dag, ellers det der passer til størrelsen
function teamRaid(date = UI.date, team = UI.team) {
  const r = rosterRaids(team).find(x => (x.date === date || x.cont === date) && RAIDS[x.type]);
  return r ? r.type : Object.keys(RAIDS).find(k => String(RAIDS[k].size) === team.split(':')[0]) || 'hyjal';
}
const curRaid = () => (UI.tab === 'raid' ? teamRaid() : UI.raid);
const nightKey = (date = UI.date, team = UI.team) => `${date}_${fbKey(team)}`;
// Hvem er med: det man selv har valgt, ellers holdets roster, ellers holdets tilmeldte. Dem der fik loot tæller altid med.
function nightPeople(date = UI.date, team = UI.team) {
  const n = L.nights[nightKey(date, team)] || {};
  let ids, from;
  if (n.peopleSet) { ids = new Set(Object.keys(n.people || {}).map(canon)); from = 'your own list'; }
  else {
    ids = rosterFor(date, team); from = `the ${teamLabel(team)} roster`;
    const sh = ids.size ? [] : sheets(date).filter(s => s.team === team);
    if (sh.length) { ids = new Set(sh.flatMap(s => Object.keys(s.people).filter(p => isComing(s.people[p])))); from = `the signup sheet "${sh.map(s => s.title).filter(Boolean).join('" and "') || fmtDay(date)}"`; }
    if (!ids.size) {
      const su = signups(date);
      ids = new Set(Object.keys(su).filter(p => isComing(su[p]) && getP(p) && onTeam(getP(p), team))); from = `${teamLabel(team)} players who signed up`;
    }
    if (!ids.size) {
      ids = new Set(Object.values(players().map).filter(p => p.active && onTeam(p, team)).map(p => p.id));
      from = ids.size ? `everyone on ${teamLabel(team)} – no roster or signups for this date` : '';
    }
    for (const p in n.people || {}) ids.add(canon(p));
  }
  for (const a of awards()) if (a.date === date && a.team === team && a.p) ids.add(a.p);
  return { ids: [...ids].filter(getP).sort((a, b) => getP(a).name.localeCompare(getP(b).name)), from };
}
// ----- Boss-drab fra logs (topform-logs, opdateres hver time) -----
let LOGS = [], LCACHE = null; // LOGS: [{ date, raid, boss, who: [[navn, klasse], …] }]
async function fetchLogs() {
  try {
    const j = await (await fetch('https://niko6778.github.io/topform-logs/data/index.json')).json();
    const byDate = [];
    for (const rep of j.reports || []) for (const k of rep.kills || []) {
      const raid = Object.keys(RAIDS).find(r => RAIDS[r].size === k.size && RAIDS[r].bosses.some(b => k.name.startsWith(b)));
      if (!raid) continue;
      byDate.push({ date: isoDate(new Date(rep.start + k.startTime - 5 * 36e5)), raid, boss: RAIDS[raid].bosses.find(b => k.name.startsWith(b)), // efter midnat hører til aftenen før
        who: Object.entries(rep.chars || {}).filter(([, c]) => c.k && c.k[k.id]).map(([n, c]) => [n, c.cls]) });
    }
    LOGS = byDate; LCACHE = null;
    if (UI.tab === 'raid') remoteRender();
    fetchGear(j.reports || []);
  } catch (e) { /* uden logs bruges kun hakkene og loot'et */ }
}
// ----- Gear fra logs (topform-logs gemmer hver spillers gear i hvert kill) -----
// done = kills der er læst, chars = { navn: { cls, at, worn: { slot: item }, own: { item: 1 } } }, items = { id: [navn, kvalitet, ikon, ilvl] }
const GEAR_URL = 'https://niko6778.github.io/topform-logs/data/fights/';
let GEARLOG = { v: 1, done: {}, chars: {}, items: {} }, GCACHE = null, gearBusy = false;
try { const g = JSON.parse(localStorage.getItem('loot.gear') || 'null'); if (g && g.v === 1) GEARLOG = g; } catch (e) { /* læses igen */ }
function addGear(name, cls, at, items) {
  const c = GEARLOG.chars[name] = GEARLOG.chars[name] || { cls, at: 0, worn: {}, own: {} };
  for (const g of items) { c.own[g.id] = 1; GEARLOG.items[g.id] = [g.name, g.q, String(g.icon || '').replace(/\.jpg$/, ''), g.il]; }
  if (at >= c.at) { c.at = at; c.cls = cls; c.worn = Object.fromEntries(items.map(g => [g.slot, g.id])); }
}
async function fetchGear(reports) {
  if (gearBusy) return;
  gearBusy = true;
  const todo = reports.filter(r => /forever/.test(r.host || '')).flatMap(r => (r.kills || []).map(k => ({ key: `${r.code}-${k.id}`, at: r.start + k.startTime })))
    .sort((a, b) => b.at - a.at).slice(0, 60).filter(k => !GEARLOG.done[k.key]);
  let got = 0;
  const next = async () => {
    for (let k; (k = todo.shift());) {
      try {
        const r = await fetch(GEAR_URL + k.key + '.json'); if (!r.ok) continue; // er endnu ikke hentet af Raid Lab
        const j = await r.json();
        for (const [n, p] of Object.entries(j.players || {})) { const l = (p.s && p.s.gear && p.s.gear.items) || []; if (l.length) addGear(n, p.cls, k.at, l); }
        got++; if (j.done) GEARLOG.done[k.key] = 1;
      } catch (e) { /* prøves igen næste gang */ }
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  gearBusy = false;
  if (got) { GCACHE = null; try { localStorage.setItem('loot.gear', JSON.stringify(GEARLOG)); } catch (e) { /* fuldt lager: hentes igen næste gang */ } }
  if (got || UI.tab === 'need') remoteRender();
}
const NO_GEAR = { at: 0, worn: {}, own: {} };
// Spillerens gear fra logs. Har man flere navne, der passer, lægges de sammen
function gearOf(pid) {
  players();
  if (!GCACHE) {
    GCACHE = {};
    const all = Object.entries(GEARLOG.chars).map(([n, c]) => ({ n, c, m: matchPlayer(n, c.cls) }));
    const linked = new Set(all.filter(x => logLink(x.n)).map(x => x.m.p));
    for (const { c, m: { p: id, how } } of all) {
      if (!id || (getP(id).cls && getP(id).cls !== c.cls)) continue;
      if (how === 'guess' && linked.has(id)) continue; // navnet er valgt i hånden: et gæt tæller ikke med
      const g = GCACHE[id]; GCACHE[id] = !g ? c : { ...(c.at > g.at ? c : g), own: { ...g.own, ...c.own } };
    }
  }
  return GCACHE[pid] || NO_GEAR;
}
// Navne fra logs. logKey = nøglen i L.alias, logLink = spilleren navnet er koblet til i hånden (eller ved en import)
const logKey = n => fbKey(norm(bareName(n)));
const logLink = n => { const id = canon(L.alias[logKey(n)]); return getP(id) ? id : ''; };
// Navnene der hører til en spiller, og dem man kan vælge (samme class). Navne uden spiller først
function logNames(p) {
  const all = Object.entries(GEARLOG.chars).map(([n, c]) => { const m = matchPlayer(n, c.cls); return { n, ...c, p: m.p, guess: m.how === 'guess', link: logLink(n) }; }).sort((a, b) => a.n.localeCompare(b.n));
  const rest = all.filter(x => x.p !== p.id && (!p.cls || x.cls === p.cls));
  const mine = all.filter(x => x.p === p.id), linked = mine.some(x => x.link);
  if (linked) rest.push(...mine.filter(x => x.guess).map(x => ({ ...x, p: '' }))); // et gæt bruges ikke, når der er valgt et navn
  return { mine: mine.filter(x => !linked || !x.guess), free: rest.filter(x => !x.p), used: rest.filter(x => x.p) };
}
const gearInfo = id => { const a = GEARLOG.items[id], g = GEAR[id], it = getItem(id); return { id, name: a ? a[0] : g ? g[0] : it ? it.name : 'Item ' + id, q: a ? a[1] : g ? g[1] : it ? it.q : 1, icon: a ? a[2] : g ? g[2] : it ? it.icon : '', il: a ? a[3] : 0 }; };
// Har spilleren itemet? Tokens tæller, når man har det item, de byttes til
function ownsItem(p, id, st) {
  const got = (st[p.id] || NO_STATS).items, tok = GEAR[id] && GEAR[id][5];
  return got[id] || (tok && got[tok]) ? 'loot' : gearOf(p.id).own[id] ? 'log' : (L.have[p.id] || {})[id] ? 'own' : '';
}
// Hvor meget har spilleren brug for itemet? Bruger wowtbc's top 5 for spec'en i de slots, itemet står i.
// off = '' (skal have det), 'has' (har det), 'better' (har noget bedre) eller 'out' (taget af listen i hånden)
const PAIR = { 'Finger 1': 'Finger', 'Finger 2': 'Finger', 'Trinket 1': 'Trinket', 'Trinket 2': 'Trinket' };
const LOG_SLOT = { Head: [0], Neck: [1], Shoulder: [2], Back: [14], Chest: [4], Wrist: [8], Hands: [9], Waist: [5], Legs: [6], Feet: [7], Finger: [10, 11], Trinket: [12, 13], Weapon: [15], 'Off hand': [16], Ranged: [17] };
function needOf(id, p, st) {
  const n = bisNo(p), lists = n === undefined ? null : GEAR_LISTS.t1[n], b = bisFor(id, p);
  if (!lists || !wants(b)) return null;
  const is = x => x === id || (GEAR[x] && GEAR[x][5] === id), slots = {};
  lists.forEach(([worn, ...top], i) => {
    if (!worn) return;
    const s = PAIR[GEAR_SLOTS[i]] || GEAR_SLOTS[i], l = slots[s] = slots[s] || {};
    for (const x of [worn, ...top]) l[x] = Math.min(l[x] ?? 99, x === worn ? 0 : top.indexOf(x) + 1);
  });
  // Hvert slot, itemet står i: hvad har man, der er bedre, og hvilke raid-items er der ellers at gå efter?
  const spots = Object.entries(slots).filter(([, l]) => Object.keys(l).some(x => is(+x))).map(([slot, l]) => {
    const ids = Object.keys(l).map(Number).sort((a, c) => l[a] - l[c]), mine = ids.filter(is), at = Math.min(...mine.map(x => l[x])), room = LOG_SLOT[slot].length;
    const have = ids.filter(x => ownsItem(p, x, st)), better = have.filter(x => !is(x) && l[x] < at);
    // Med to slots (ringe, trinkets) er det det næstbedste, man skal slå
    const floor = have.length >= room ? l[have[room - 1]] : 99;
    const all = ids.filter(x => is(x) || (GEAR[x] && GEAR_PLACES[GEAR[x][3]][1] === 'raid')), raid = all.filter(x => !is(x) && !have.includes(x) && l[x] < floor); // raid = andre, der stadig er en opgradering
    const opts = all.length - mine.length + 1;
    return { slot, better: better.length >= room ? better.slice(0, room) : null, raid, opts, floor, has: mine.some(x => have.includes(x)), rank: l };
  });
  if (!spots.length) return null;
  const has = ownsItem(p, id, st) || spots.some(s => s.has), spot = spots.find(s => !s.better) || spots[0];
  const said = ((L.need || {})[id] || {})[p.id], auto = has ? 'has' : spot.better ? 'better' : '';
  const g = gearOf(p.id), worn = LOG_SLOT[spot.slot].map(k => g.worn[k]).filter(Boolean);
  return { p, b, spot, auto, off: said === 'in' ? '' : said === 'out' ? 'out' : auto, said, opts: spot.opts, worn, seen: !!g.at };
}
// BiS-navnene på de andre faner: kun dem, der har itemet eller noget bedre ifølge wowtbc, fjernes. "Take off" gælder kun på Who needs it
const bisGone = x => !!x && x.said !== 'in' && !!x.auto;
const offText = x => (x.off === 'has' ? 'has it' : x.off === 'better' ? 'has better: ' + x.spot.better.map(i => gearInfo(i).name).join(' + ') : 'taken off by hand');

// { "2026-12-17_20:A": { Bandalar: true } }. Holdet er det, de fleste i drabet er på.
function logKills() {
  players();
  if (LCACHE) return LCACHE;
  const out = {}, seen = {};
  const pid = ([n, c]) => (n in seen ? seen[n] : (seen[n] = matchPlayer(n, c).p));
  for (const k of LOGS) {
    const size = String(RAIDS[k.raid].size), ids = k.who.map(pid).filter(Boolean), key = size === '10' ? 'team10' : 'team', t = size === '40' ? '' : mostTeam(ids, key);
    // for få kendte navne, eller et blandet hold: gæt ikke
    if (size !== '40' && (!t || ids.filter(p => getP(p)[key] === t).length < Math.max(3, k.who.length * 0.4))) continue;
    if (size === '40' && ids.length < 10) continue;
    const nk = nightKey(k.date, size === '40' ? '40' : size + ':' + t);
    (out[nk] = out[nk] || {})[k.boss] = true;
  }
  return (LCACHE = out);
}
// Bosser der er færdige: dræbt tidligere i samme reset, eller alt loot fra aftenen er delt ud. { boss: { date, early } }
function doneBosses(date = UI.date, team = UI.team) {
  const out = {}, bosses = RAIDS[teamRaid()].bosses, open = (L.nights[nightKey(date, team)] || {}).open || {}, before = [];
  for (let d = resetOf(date); d < date; d = addDays(d, 1)) before.push(d);
  const ds = drops(date, team), other = otherGiven(date, team), of = x => (getItem(x.item) || {}).boss;
  // Et fjernet hak på en tidligere aften tæller ikke mod logs og loot. "Move up" flytter bossen op, hvis det er forkert.
  for (const b of bosses) {
    const d = before.find(x => isKilled(b, x, team) || killProof(b, x, team)), mine = ds.filter(x => of(x) === b);
    if (d) out[b] = { date: d, early: true };
    else if ((mine.length && mine.every(x => x.given)) || (!mine.length && other.some(x => of(x) === b))) out[b] = { date };
    if (out[b]) out[b].open = !!open[fbKey(b)];
  }
  return out;
}
// En boss er nakket, når man har sat hak, når logs siger det, eller når der er droppet eller givet loot fra den samme aften
function isKilled(boss, date = UI.date, team = UI.team) {
  const k = ((L.nights[nightKey(date, team)] || {}).kills || {})[fbKey(boss)];
  return k !== undefined ? k : killProof(boss, date, team);
}
// Bevis for et drab uden om hakkene: logs eller loot
function killProof(boss, date, team) {
  return !!(logKills()[nightKey(date, team)] || {})[boss] || awards().some(a => a.date === date && a.team === team && a.boss === boss) || drops(date, team).some(x => (getItem(x.item) || {}).boss === boss);
}
// Det der er droppet i aften. Tildelingen af et drop hedder altid d_<drop>, så to officers ikke kan dele det samme ud to gange.
const drops = (date = UI.date, team = UI.team) => Object.entries((L.nights[nightKey(date, team)] || {}).drops || {})
  .map(([id, x]) => ({ id, ...x, given: !!L.awards['d_' + id] })).sort((a, b) => (a.at || 0) - (b.at || 0));
// ----- Grænse for hvor meget en boss dropper -----
const limitKey = it => (it.id === BAG ? 'bag' : it.boss);
const limitOf = (raid, key) => { const v = (L.settings.limits || {})[fbKey(key)]; return +v || (key === 'bag' ? LIMITS.bag : LIMITS.bosses[key] || LIMITS[raid]); };
const isExtra = it => +it.q < 4 || ['Quest Item', 'Miscellaneous'].includes(it.kind);
// Alt fra bossen i aften: drops og det der er importeret eller givet uden om listen
function bossLoot(boss, date = UI.date, team = UI.team) {
  return [...drops(date, team), ...otherGiven(date, team)].map(x => getItem(x.item)).filter(it => it && it.boss === boss);
}
// Givet den aften uden om "Dropped loot", fx fra en import
function otherGiven(date = UI.date, team = UI.team) {
  const own = new Set(drops(date, team).map(x => 'd_' + x.id));
  return awards().filter(a => a.date === date && a.team === team && !own.has(a.id));
}
const bossCount = boss => bossLoot(boss).filter(it => !isExtra(it)).length;
const hasLimit = (raid, boss) => !!RAIDS[raid] && RAIDS[raid].bosses.includes(boss);
// Hvorfor kan der ikke droppe én mere? '' = der er plads
function fullText(it) {
  if (!hasLimit(it.raid, it.boss)) return '';
  if (isExtra(it)) {
    const max = it.id === BAG ? limitOf(it.raid, 'bag') : 1;
    return bossLoot(it.boss).filter(x => x.id === it.id).length >= max ? `${it.name} only drops ${max === 1 ? 'once' : max + ' times'} per kill` : '';
  }
  const max = limitOf(it.raid, it.boss);
  if (bossCount(it.boss) < max) return '';
  const other = otherGiven().filter(a => (getItem(a.item) || {}).boss === it.boss);
  return `${it.boss} only drops ${plural(max, 'item')} per kill${other.length ? `, and ${other.map(a => `${a.name || (getItem(a.item) || {}).name} (${winner(a)})`).join(' and ')} ${other.length > 1 ? 'are' : 'is'} already given` : ''}`;
}
function limitTag(raid, boss) {
  if (UI.tab !== 'raid' || !hasLimit(raid, boss)) return '';
  const n = bossCount(boss), max = limitOf(raid, boss);
  return `<span class="pill ${n > max ? 'bad' : n === max ? 'ok' : ''}" title="Epics marked as dropped, out of what the boss drops per kill">${n}/${max} dropped${n > max ? ' – too many' : ''}</span>`;
}
// ----- Raid-aftener ud fra signup sheets -----
// Hvilket hold hører en lille flok til? Det hold, de fleste af dem er på.
function mostTeam(pids, key) {
  const n = {};
  for (const id of pids) { const t = (getP(id) || {})[key]; if (t) n[t] = (n[t] || 0) + 1; }
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
}
// Alt run (søndag) har ét signup sheet pr. 10-mands hold: { team, title, people: { pid: status } }
function sheets(date) {
  const out = [], fetched = (L.signups[date] || {}).events || {};
  for (const d of Object.values((R.forty || {}).weeks || {}).flatMap(w => w.days || []).filter(x => x.date === date)) {
    const evs = (d.events || []).filter(e => e.signups && e.signups.length);
    for (const e of evs.length ? evs : [d]) {
      const own = typeof fetched[e.id] === 'object' ? fetched[e.id] : Object.fromEntries((e.signups || []).map(s => [s.p, s.st]));
      const people = Object.fromEntries(Object.entries(own).map(([p, st]) => [canon(p), st]));
      for (const [p, st] of Object.entries(d.overrides || {})) if (canon(p) in people) people[canon(p)] = st;
      const coming = Object.keys(people).filter(p => isComing(people[p])); if (!coming.length) continue;
      const big = evs.length && coming.length > 15, t = mostTeam(coming, big ? 'team' : 'team10');
      if (t) out.push({ team: (big ? '20:' : '10:') + t, title: e.title || '', people });
    }
  }
  return out;
}
// Alle raid-aftener: dato → de hold der raider. Fra signup sheets, rosteret og det loot der allerede er gemt.
let NCACHE = { of: null, map: {} };
function nights() {
  const of = players(); if (NCACHE.of === of) return NCACHE.map;
  const map = {}, add = (d, t) => { if (d && t) (map[d] = map[d] || new Set()).add(t); };
  const signed = new Set(weekBoxes().flatMap(w => w.days || []).filter(d => d.eventId || (d.signups || []).length).map(d => d.date).concat(Object.keys(L.signups)));
  const alt = new Set(Object.values((R.forty || {}).weeks || {}).flatMap(w => w.days || []).map(d => d.date));
  for (const d of alt) for (const s of sheets(d)) add(d, s.team);
  for (const w of Object.values(R.weeks)) {
    // Torsdag og mandag: begge 20-mands hold
    for (const d of w.days || []) if (signed.has(d.date)) teamNames('20').forEach(t => add(d.date, '20:' + t));
    const own10 = new Set((w.raids || []).flatMap(r => [r.date]).filter(Boolean)), altTeams = new Set([...alt].filter(d => [...own10].some(x => Math.abs(new Date(x) - new Date(d)) < 4 * 864e5)).flatMap(d => sheets(d).map(s => s.team)));
    for (const r of w.raids || []) {
      const t = raidTeam(r), full = (r.roster || []).length;
      for (const d of [r.date, r.cont]) if (d && (full || signed.has(d))) if (!t.startsWith('10:') || full || !altTeams.has(t)) add(d, t);
    }
  }
  for (const a of awards()) add(a.date, a.team);
  for (const k in L.nights) { const t = allTeams().find(x => fbKey(x) === k.slice(11)); if (Object.keys(L.nights[k] || {}).length) add(k.slice(0, 10), t); }
  const on = teamList();
  for (const d in map) { map[d] = on.filter(t => map[d].has(t)); if (!map[d].length) delete map[d]; }
  NCACHE = { of, map };
  return map;
}
const teamDates = team => Object.keys(nights()).filter(d => nights()[d].includes(team)).sort();
const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return isoDate(d); };
// En raid-aften vises på dagen og dagen efter. Fra dag 2 vises næste raid, hvis der er signups til det.
function currentDate(dates) {
  const now = today(), past = dates.filter(d => d <= now).pop();
  return past && now < addDays(past, 2) ? past : dates.find(d => d > now) || past || now;
}
const defaultDate = () => currentDate(teamDates(UI.team));
// Når siden åbnes: den aktuelle raid-aften, og et hold der raider den aften (helst et der hører til det valgte)
function autoNight() {
  UI.auto = today(); UI.date = currentDate(Object.keys(nights()).sort());
  autoTeam(nights()[UI.date] || [], UI.team); UI.allTeams = false;
}
function autoTeam(on, cur) {
  const side = k => { const [c, t] = k.split(':'); return c === '10' ? teamParent(t) : t || ''; };
  if (on.length && !on.includes(cur)) UI.team = on.find(t => t !== '40' && side(t) === side(cur)) || on[0];
}
// Ugevælger: én uge ad gangen fra reset til reset (onsdag, som på rosteret), med ugens raid-dage som knapper
const resetOf = date => { const d = new Date(date + 'T12:00'), r = R.settings.resetDay ?? 3; d.setDate(d.getDate() - ((d.getDay() - r + 7) % 7)); return isoDate(d); };
const weekNights = wk => Object.keys(nights()).filter(d => resetOf(d) === wk).sort();
function weekBar() {
  const wk = resetOf(UI.date), weeks = [...new Set([...Object.keys(nights()), today()].map(resetOf))].sort(), prev = weeks.filter(w => w < wk).pop(), next = weeks.find(w => w > wk);
  const days = [...new Set([...weekNights(wk), UI.date])].sort(), now = resetOf(today());
  const arrow = (w, s, l) => `<button class="btn" data-act="week" data-w="${w || ''}" ${w ? '' : 'disabled'} title="${l}" aria-label="${l}">${s}</button>`;
  const short = d => fmtDay(d).replace(/ \w+$/, ''), names = d => (nights()[d] || []).map(teamLabel).join(', ') || 'No raid this day';
  return `<div class="day">${arrow(prev, '‹', 'Previous reset')}<span class="wk"><b>${wk === now ? 'This reset' : wk === resetOf(addDays(now, -1)) ? 'Last reset' : wk === resetOf(addDays(now, 7)) ? 'Next reset' : 'Reset'}</b><span class="small muted">${fmtDay(wk)} – ${fmtDay(addDays(wk, 6))}</span></span>${arrow(next, '›', 'Next reset')}
    <div class="seg">${days.map(d => `<button class="${d === UI.date ? 'active' : ''}" data-act="night" data-d="${d}" title="${esc(names(d))}">${d === today() ? 'Today · ' : ''}${short(d)}</button>`).join('')}</div>
    <input type="date" data-chg="date" value="${esc(UI.date)}" aria-label="Go to a date" title="Go to a date"></div>`;
}

// ----- Onyxia: fair deling mellem 20-mands holdene -----
// Hver epic har sin egen tæller pr. hold. De tre tier-hjelme har én fælles. Kun main spec tæller.
const fairKey = it => (it && it.raid === 'ony' && +it.q >= 4 && it.id !== BAG ? (it.kind === 'Tier token' ? 'helm' : String(it.id)) : '');
let FCACHE = null; // nulstilles sammen med awards
// { key: { A: { n: antal, last: nr. i rækken }, B: … } }
function fairCount() {
  const list = awards(); // først, så en gammel FCACHE nulstilles
  if (FCACHE) return FCACHE;
  const out = {};
  [...list].reverse().forEach((a, i) => {
    const k = a.team === '40' && a.type === 'ms' && a.p && fairKey(getItem(a.item)), side = k && (a.side || (getP(a.p) || {}).team);
    if (side) addTurn(out, k, side, i);
  });
  return (FCACHE = out);
}
function addTurn(out, k, side, i) { const x = (out[k] = out[k] || {}), s = (x[side] = x[side] || { n: 0, last: -1 }); s.n++; s.last = i; }
// Næste hold: det der har fået færrest, og står de lige, det hold der ikke fik den sidst. '' = ingen har fået den endnu
function nextTeam(count, k) {
  const x = count[k]; if (!k || !x) return '';
  return teamNames('20').map(t => ({ t, n: 0, last: -1, ...x[t] })).sort((a, b) => a.n - b.n || a.last - b.last)[0].t;
}
// Turen for hvert drop i aften. Dropper der to hjelme, går de til hvert sit hold
function dropTurns() {
  const count = clone(fairCount()), out = {}; let i = 1e6;
  for (const x of drops()) {
    const k = fairKey(getItem(x.item)); if (!k || x.given) continue;
    out[x.id] = nextTeam(count, k);
    if (out[x.id]) addTurn(count, k, out[x.id], i++);
  }
  return out;
}
const fairText = it => { const x = fairCount()[fairKey(it)] || {}; return teamNames('20').map(t => `${t}: ${(x[t] || { n: 0 }).n}`).join(' · ') + (it.kind === 'Tier token' ? ' (all tier helmets)' : ''); };
const turnTag = (it, turn = nextTeam(fairCount(), fairKey(it))) => (turn ? `<span class="pill turn" title="Main-spec items so far – ${esc(fairText(it))}">Next: ${esc(turn)}</span>` : '');
// Hvem har fået en taske i denne runde
const bagGot = () => new Set(awards().filter(a => a.item === BAG && a.p && a.type !== 'de' && (a.at || 0) > (L.settings.bagReset || 0)).map(a => a.p));

// ---------- 5. Forslag ----------
const WANT = { Tank: ['tank'], Healer: ['heal', 'caster'], Melee: ['phys'], Ranged: ['caster'] };
const NO_STATS = { ms: 0, os: 0, slots: {}, osSlots: {}, items: {}, last: '', list: [] };
// Loot tæller hver for sig i 10-, 20- og 40-mands. size = '10', '20', '40' eller '' (alle).
// items og list er altid fra alle raids: man skal ikke have det samme item to gange.
const sizeOf = team => String(team || '').split(':')[0];
function playerStats(size = sizeOf(UI.team)) {
  const s = {};
  for (const a of awards()) {
    if (!a.p || a.type === 'de') continue;
    const x = s[a.p] = s[a.p] || { ms: 0, os: 0, slots: {}, osSlots: {}, items: {}, last: '', list: [] };
    if (a.type === 'roll') { x.items[a.item] = (x.items[a.item] || 0) + 1; x.list.push(a); continue; } // tæller ikke som main spec
    x.items[a.item] = (x.items[a.item] || 0) + 1;
    x.list.push(a);
    if (size && sizeOf(a.team) !== size) continue;
    if (beforeStart(a)) continue; // fra før et skift af spec, hvor tællingen startede forfra
    const os = a.type === 'os', b = os ? x.osSlots : x.slots;
    x[os ? 'os' : 'ms']++;
    b[a.slot] = (b[a.slot] || 0) + 1;
    if (!os && a.date > x.last) x.last = a.date;
  }
  for (const [pid, c] of Object.entries(L.change || {})) {
    const n = c.base ? (size ? +c.base[size] || 0 : Object.values(c.base).reduce((m, v) => m + (+v || 0), 0)) : 0;
    if (n) (s[pid] = s[pid] || { ms: 0, os: 0, slots: {}, osSlots: {}, items: {}, last: '', list: [] }).ms += n;
  }
  return s;
}
// Loot fra før spilleren skiftede spec og startede tællingen forfra
const beforeStart = a => { const c = (L.change || {})[a.p]; return !!(c && c.since && (a.date < c.since || (a.date === c.since && (a.at || 0) < c.at))); };
// Kan spilleren bruge itemet? 0 = passer godt, 1 = kan bruges (lavere armor eller andre stats), 2 = kan ikke
function fitOf(it, p) {
  if (!CLASSES[p.cls]) return 1;
  if (it.classes.length && !it.classes.includes(p.cls)) return 2;
  let lvl = 0;
  if (ARMOR.includes(it.kind)) {
    const own = ARMOR.indexOf(CLASS_ARMOR[p.cls]), need = ARMOR.indexOf(it.kind);
    if (need > own) return 2;
    if (need < own) lvl = 1;
  } else if (['Weapon', 'Off hand', 'Ranged', 'Relic'].includes(it.slot) && it.kind && !WEAPONS[p.cls].test(it.kind)) return 2;
  const want = p.cls === 'Hunter' ? ['phys'] : WANT[roleOf(p)];
  if (it.fit.length && want && !want.some(w => it.fit.includes(w))) lvl = 1;
  return lvl;
}
const bisGroup = b => (!wants(b) ? 2 : b.worn ? 0 : 1); // BiS, så top 5, så resten
// turn = det 20-mands hold, der står for tur (Onyxia). Dem fra holdet, som itemet passer til, kommer først.
function suggestions(it, pids, turn) {
  const st = playerStats();
  return pids.map(getP).filter(Boolean)
    // Står itemet på spillerens top 5, passer det, også selvom det fx er leather til en warrior
    .map(p => { const s = st[p.id] || NO_STATS, bis = bisFor(it.id, p), need = needOf(it.id, p, st); return { p, s, bis, need, off: bisGone(need), fit: wants(bis) ? 0 : fitOf(it, p), has: !!ownsItem(p, it.id, st) || !!(need && need.auto === 'has') }; })
    .sort((a, b) => a.fit - b.fit || a.has - b.has || (turn ? (a.p.team !== turn) - (b.p.team !== turn) : 0) || (a.off ? 2 : bisGroup(a.bis)) - (b.off ? 2 : bisGroup(b.bis)) || a.s.ms - b.s.ms || (a.s.slots[it.slot] || 0) - (b.s.slots[it.slot] || 0) || a.s.last.localeCompare(b.s.last) || a.p.name.localeCompare(b.p.name));
}

// ----- BiS (bis-data.js, fra wowtbc.gg) -----
// Roster-spec → spec i BiS-listen. Dreamstate er en healer og bruger Restoration-listen.
const BIS_NO = Object.fromEntries(BIS_SPECS.map(([c, s], i) => [c + ':' + s, i]));
BIS_NO['Druid:Dreamstate'] = BIS_NO['Druid:Restoration'];
const bisNo = p => BIS_NO[p.cls + ':' + p.spec];
const bisList = id => (BIS[id] || []).map(([spec, rank, worn]) => ({ spec, rank, worn: !!worn }));
const bisFor = (id, p) => { const n = bisNo(p); return n === undefined ? null : bisList(id).find(b => b.spec === n) || null; };
const BIS_TOP = 5; // så mange placeringer vises på items
const wants = b => b && (b.worn || b.rank <= BIS_TOP);
const bisScore = b => (!b ? 99 : b.worn ? 0 : b.rank);
// Spillere der har itemet på deres top 5 og mangler det (har hverken itemet eller noget bedre). Bedste placering først.
function bisPlayers(id, pids, st) {
  if (!BIS[id]) return [];
  return pids.map(getP).filter(Boolean).map(p => needOf(id, p, st)).filter(x => x && !bisGone(x))
    .sort((a, b) => bisScore(a.b) - bisScore(b.b) || a.p.name.localeCompare(b.p.name));
}
const bisTag = b => `<span class="bis ${b.worn ? 'top' : ''}" title="${b.worn ? 'In the best-in-slot set' : `Number ${b.rank} in its slot`}">${b.worn ? 'BiS' : '#' + b.rank}</span>`;
const bisSpecName = n => `${BIS_SPECS[n][1]} ${BIS_SPECS[n][0]}`;

// ---------- 6. Visninger ----------
const UI = {
  tab: location.hash.slice(1) || 'raid', team: '20:A', date: today(), raid: 'hyjal', boss: '', killedOnly: false, slot: '', kind: '', bis: '', q: '',
  dlg: null, imp: null, farm: '', farmView: '', packRaid: '', farmList: 't1', farmBis: false, auto: '', otherOpen: true, doneOpen: false, min: {}, need: [], needOpen: {}, sort: 'ms', scope: 'team', more: 200, h: { q: '', slot: '', raid: '', boss: '', type: '' },
};
try { Object.assign(UI, JSON.parse(localStorage.getItem('loot.ui') || '{}')); } catch (e) { /* ignorer */ }
if (!RAIDS[UI.raid]) UI.raid = 'hyjal';
if (!GEAR_LISTS[UI.farmList]) UI.farmList = 't1';
if (!/^(40$|\d+:)/.test(UI.team)) UI.team = '20:' + UI.team;
const saveUI = () => { try { localStorage.setItem('loot.ui', JSON.stringify({ team: UI.team, raid: UI.raid, killedOnly: UI.killedOnly, min: UI.min, need: UI.need, farm: UI.farm, farmList: UI.farmList, farmView: UI.farmView, packRaid: UI.packRaid, farmBis: UI.farmBis })); } catch (e) { /* ignorer */ } };

const img = (icon, s = '') => `<img class="ic ${s}" src="https://wow.zamimg.com/images/wow/icons/medium/${encodeURIComponent(icon || 'inv_misc_questionmark')}.jpg" alt="" loading="lazy">`;
const wh = id => `https://www.wowhead.com/forever/item=${+id}`;
function itemLink(a, icon = true) {
  const it = getItem(a.item);
  return `<a class="q${it ? +it.q : 4}" href="${wh(a.item)}" target="_blank" rel="noopener" style="text-decoration:none;font-weight:600">${icon ? img(it && it.icon, 's') : ''}${esc(it ? it.name : a.name || 'Item ' + a.item)}</a>`;
}
const typeTag = t => `<span class="tag ${esc(t)}" title="${esc(TYPES[t])}">${esc(t).toUpperCase()}</span>`;
const typeLine = it => [it.slot !== 'Other' ? it.slot : '', it.kind, it.ilvl ? 'ilvl ' + it.ilvl : ''].filter(Boolean).join(' · ');

function teamBar(extra = '', all = false) {
  const isAll = all && UI.scope === 'all';
  // Raid night viser kun de hold, der raider den dag. Resten kommer frem med "…"
  const on = UI.tab === 'raid' && !UI.allTeams && nights()[UI.date], teams = on ? teamList().filter(t => on.includes(t) || t === UI.team) : teamList();
  return `<div class="row teambar"><div class="teams">${['20', '40', '10'].map(cat => [cat, teams.filter(t => t.split(':')[0] === cat)]).filter(x => x[1].length).map(([cat, l]) => `<span class="tg"><span class="tg-l">${cat}-man</span>${l.map(t => `<button class="${UI.team === t && !isAll ? 'active' : ''}" data-act="team" data-t="${esc(t)}" title="${esc(teamLabel(t))}">${esc(t.split(':')[1] || 'Onyxia')}</button>`).join('')}</span>`).join('')}${all ? `<span class="tg"><button class="${isAll ? 'active' : ''}" data-act="team" data-t="">All</button></span>` : ''}${on && teams.length < teamList().length ? '<button data-act="allTeams" title="Show the teams that do not raid this day" aria-label="Show all teams">…</button>' : ''}</div>${extra}</div>`;
}
const raidSeg = () => `<div class="seg">${Object.entries(RAIDS).map(([k, r]) => `<button class="${UI.raid === k ? 'active' : ''}" data-act="raid" data-r="${k}">${esc(r.name)}</button>`).join('')}</div>`;

// Hvem BiS vises for: aftenens raid på Raid night, ellers hele holdet (eller alle)
function bisWho() {
  if (UI.tab === 'raid') return nightPeople().ids;
  return Object.values(players().map).filter(p => p.active && (UI.scope === 'all' || onTeam(p, UI.team))).map(p => p.id);
}
function filterItems(ignoreKilled) {
  const q = norm(UI.q), who = UI.bis === 'any' ? bisWho() : [], st = who.length ? playerStats() : {};
  return allItems().filter(it => {
    if (q) { if (!norm(it.name).includes(q) && !norm(it.boss).includes(q)) return false; } // søgning leder i alle raids
    else {
      if (it.raid !== curRaid()) return false;
      if (UI.boss) { if (it.boss !== UI.boss) return false; }
      else if (!ignoreKilled && UI.killedOnly && !NON_BOSS.includes(it.boss) && !isKilled(it.boss)) return false;
    }
    if (UI.slot && it.slot !== UI.slot) return false;
    if (UI.bis && !(UI.bis === 'any' ? who.length && bisPlayers(it.id, who, st).length : bisList(it.id).some(b => b.spec === +UI.bis && wants(b)))) return false;
    return !UI.kind || it.kind === (UI.kind === 'token' ? 'Tier token' : UI.kind);
  });
}
const itemFilters = () => `<div class="row filters">
    <input type="text" id="q" data-inp="q" value="${esc(UI.q)}" placeholder="Search item or boss in all raids…" autocomplete="off">
    <select data-chg="slot" aria-label="Slot"><option value="">All slots</option>${SLOTS.map(s => opt(s, s, UI.slot)).join('')}</select>
    <select data-chg="kind" aria-label="Type"><option value="">All types</option>${ARMOR.map(s => opt(s, s, UI.kind)).join('')}${opt('token', 'Tier tokens', UI.kind)}</select>
    <select data-chg="bis" aria-label="Best in slot"><option value="">BiS: off</option>${opt('any', UI.tab === 'raid' ? 'BiS for someone in the raid' : 'BiS for someone here', UI.bis)}${Object.keys(CLASSES).map(c => `<optgroup label="${c}">${BIS_SPECS.map((s, i) => (s[0] === c ? opt(i, `${s[1]} ${c}`, UI.bis) : '')).join('')}</optgroup>`).join('')}</select>
  </div>`;
// Bosser kan minimeres (UI.min). Ved søgning eller én valgt boss er alt foldet ud.
const minKey = (raid, boss) => raid + '|' + boss;
const canMin = () => !UI.q && !UI.boss;
function itemGroups(items, perItem, extra) {
  const g = {}, raidNo = Object.keys(RAIDS);
  for (const it of items) (g[it.raid + '|' + it.boss] = g[it.raid + '|' + it.boss] || []).push(it);
  return Object.values(g)
    .sort(([a], [b]) => raidNo.indexOf(a.raid) - raidNo.indexOf(b.raid) || bossOrder(a.raid, a.boss) - bossOrder(b.raid, b.boss))
    .map((list, i, groups) => {
      const { raid, boss } = list[0], can = canMin(), min = can && !!UI.min[minKey(raid, boss)], keys = groups.map(([x]) => minKey(x.raid, x.boss)), allMin = keys.every(k => UI.min[k]);
      list.sort((x, y) => SLOTS.indexOf(x.slot) - SLOTS.indexOf(y.slot) || x.name.localeCompare(y.name));
      return `${can && !i && groups.length > 1 ? `<div class="min-all"><button class="link small" data-act="minAll" data-k="${esc(JSON.stringify(keys))}" data-v="${allMin ? '' : '1'}">${allMin ? 'Expand all' : 'Minimize all'}</button></div>` : ''}<div class="boss-h ${min ? 'min' : ''}"><h3>${can ? `<button class="min-btn" data-act="min" data-k="${esc(minKey(raid, boss))}" aria-expanded="${!min}" title="${min ? 'Expand' : 'Minimize'}"><span class="chev" aria-hidden="true">▾</span>${esc(boss || 'Unknown boss')}</button>` : esc(boss || 'Unknown boss')}</h3><span class="small muted">${esc(RAIDS[raid] ? RAIDS[raid].name : '')} · ${plural(list.length, 'item')}</span>${extra ? extra(boss) : limitTag(raid, boss)}</div>${min ? '' : `<div class="items">${list.map(perItem).join('')}</div>`}`;
    }).join('');
}
// Linjen på et item: spillere der har det som BiS eller top 5
function bisLine(list) {
  if (!list.length) return '';
  return `<span class="small bis-line">${list.slice(0, 4).map(x => `<span>${bisTag(x.b)} <span class="pl" style="${clsVar(x.p.cls)}">${esc(x.p.name)}</span></span>`).join('')}${list.length > 4 ? `<span class="muted">+${list.length - 4}</span>` : ''}</span>`;
}
// Ét item i listen. sub = ekstra linje (hvem har fået det), n = antal gange givet (eller droppet), bis = hvem der vil have det
const itemCard = (it, act, sub, n, on, bis = '', verb = 'Given', full = '') => `<a class="item ${on ? 'given' : ''} ${full ? 'full' : ''}" ${full ? `title="${esc(full)}"` : ''} href="${wh(it.id)}" data-act="${act}" data-id="${it.id}">${img(it.icon)}<span class="it-t"><b class="q${+it.q}">${esc(it.name)}</b><span class="small muted">${esc(typeLine(it))}${it.classes.length ? ' · ' + esc(it.classes.join(', ')) : ''}</span>${turnTag(it)}${sub ? `<span class="small">${esc(sub)}</span>` : ''}${bis}</span>${n ? `<span class="cnt" title="${verb} ${plural(n, 'time')}">${n}×</span>` : ''}</a>`;
const winner = a => (a.p ? (getP(a.p) || { name: a.pn }).name : 'Disenchanted');

// Raid night: klik det der dropper, og del det ud bagefter. Her vises kun BiS, ikke hvem der har fået hvad.
function viewRaid() {
  const raid = RAIDS[curRaid()], bosses = raid.bosses, killed = new Set(bosses.filter(b => isKilled(b)));
  const info = doneBosses(), early = bosses.filter(b => info[b] && info[b].early), isDone = b => !!info[b] && !info[b].open;
  const split = !UI.q && !UI.boss, all = filterItems(), items = split ? all.filter(it => !isDone(it.boss)) : all, doneItems = split ? all.filter(it => isDone(it.boss)) : [];
  const why = b => (info[b].early ? `Killed ${fmtDay(info[b].date)}` : 'Loot handed out');
  const chip = b => `<div class="boss ${killed.has(b) || (info[b] && info[b].early) ? 'dead' : ''} ${UI.boss === b ? 'sel' : ''}">${info[b] && info[b].early ? `<button class="kill" data-act="reopen" data-b="${esc(b)}" title="${why(b)} – click to move it ${info[b].open ? 'down' : 'up'}" aria-label="Move ${esc(b)} ${info[b].open ? 'down' : 'up'}">✓</button>` : `<button class="kill" data-act="kill" data-b="${esc(b)}" title="${killed.has(b) ? 'Killed – click to undo' : 'Mark as killed'}" aria-label="${esc(b)} killed" aria-pressed="${killed.has(b)}">✓</button>`}<button class="nm" data-act="boss" data-b="${esc(b)}" title="Show only loot from ${esc(b)}">${esc(b)}</button></div>`;
  const doneList = bosses.filter(isDone), todo = bosses.filter(b => !isDone(b)), nKilled = bosses.filter(b => killed.has(b) || early.includes(b)).length;
  const people = nightPeople(), su = signups(UI.date), st = playerStats();
  const ds = drops(), left = ds.filter(x => !x.given).length, cnt = {};
  for (const x of ds) cnt[x.item] = (cnt[x.item] || 0) + 1;
  const other = otherGiven(), got = {};
  for (const a of other) (got[a.item] = got[a.item] || []).push(a);
  const card = it => itemCard(it, 'drop', got[it.id] ? 'Given to ' + got[it.id].map(winner).join(', ') : '', (cnt[it.id] || 0) + (got[it.id] || []).length, cnt[it.id] || got[it.id], bisLine(bisPlayers(it.id, people.ids, st)), 'Dropped', fullText(it));
  const distBtn = `<button class="btn primary dist-btn" data-act="distribute">Distribute loot${left ? ` (${left})` : ''}</button>`;
  const dropRow = id => {
    const it = getItem(id) || {};
    return `<div class="aw">${img(it.icon)}<span class="it-t">${itemLink({ item: +id }, false)}<span class="small muted">${esc([it.slot, it.boss].filter(Boolean).join(' · '))}</span></span><span class="stepper"><button data-act="undrop" data-id="${id}" aria-label="One less">−</button><b>${cnt[id]}</b><button data-act="drop" data-id="${id}" aria-label="One more" ${it.id && fullText(it) ? `class="off" title="${esc(fullText(it))}"` : ''}>＋</button></span></div>`;
  };
  return weekBar() + teamBar()
    + `<div class="card"><div class="row"><h3>${esc(raid.name)}</h3><span class="pill ${nKilled ? 'ok' : ''}">${nKilled}/${bosses.length} killed</span>${early.length ? `<span class="small muted">${early.length} of them earlier this reset</span>` : ''}<span class="spacer"></span>
        <div class="seg"><button class="${!UI.killedOnly ? 'active' : ''}" data-act="killedOnly" data-v="">All bosses</button><button class="${UI.killedOnly ? 'active' : ''}" data-act="killedOnly" data-v="1">Killed only</button></div></div>
      <div class="bosses">${todo.map(chip).join('')}</div>${doneList.length ? `<p class="small muted done-t">Already distributed</p><div class="bosses done">${doneList.map(chip).join('')}</div>` : ''}</div>
    <div class="cols"><div class="card">${itemFilters()}${items.length ? itemGroups(items, card) : doneItems.length ? '<p class="muted" style="margin:8px 0">Nothing left here: the rest is already distributed.</p>' : `<div class="empty">${UI.q ? 'No item matches your search.' : UI.killedOnly && !killed.size ? 'No bosses are marked as killed yet. Tick ✓ on a boss above.' : 'No items match the filters.'}<br><br><button class="btn" data-act="addItem">＋ Add an item by Wowhead ID</button></div>`}${doneItems.length ? `<details class="done-items" ${UI.doneOpen ? 'open' : ''}><summary><b>Already distributed items</b> <span class="muted">${doneList.length} ${doneList.length === 1 ? 'boss' : 'bosses'}: killed earlier this reset, or the loot is handed out</span></summary>${itemGroups(doneItems, card, b => `<span class="small muted">${why(b)}</span><button class="link small" data-act="reopen" data-b="${esc(b)}">Move up</button>`)}</details>` : ''}</div>
    <div>
      <div class="card side-top"><div class="row"><h3>Dropped loot</h3><span class="spacer"></span>${ds.length ? `<span class="pill ${left ? 'warn' : 'ok'}">${ds.length - left}/${ds.length} handed out</span>` : ''}</div>
        <div class="drop-list">${[...new Set(ds.map(x => x.item))].map(dropRow).join('') || '<p class="muted" style="margin:8px 0 0">Click the items that drop. Click twice if two drop, and right-click to take one away.</p>'}</div>
        ${other.length ? `<details class="other" ${UI.otherOpen ? 'open' : ''}><summary><b>Already given</b> <span class="muted">${other.length} from an import – these count as dropped. ✕ removes one.</span></summary>${other.map(awardRow).join('')}</details>` : ''}
        ${distBtn}</div>
      <div class="card"><div class="row"><h3>In the raid</h3><span class="muted">${people.ids.length}</span><span class="spacer"></span><button class="btn small" data-act="addPlayer">＋ Add player</button></div>
        <p class="small muted" style="margin:6px 0 0">${people.from ? `From ${esc(people.from)}.` : 'No roster or signups found for this date.'} <button class="link" data-act="pickPeople">Choose who is in</button> · <button class="link" data-act="refreshSignups">${UI.busy ? 'Fetching…' : 'Fetch signups'}</button></p>
        <div class="people">${people.ids.map(pid => `<span class="person">${pName(pid)}${su[pid] && !isComing(su[pid]) ? `<span class="tag bad">${esc(su[pid])}</span>` : ''}${getP(pid).pug && !getP(pid).team ? '<span class="tag">pug</span>' : ''}<button class="icon-x" data-act="dropPerson" data-p="${esc(pid)}" title="Not in this raid" aria-label="Remove ${esc(getP(pid).name)}">✕</button></span>`).join('')}</div></div>
    </div></div>${ds.length ? `<div class="dist-bar">${distBtn}</div>` : ''}`;
}
const awardBtns = a => `<button class="icon-x" data-act="editAward" data-id="${esc(a.id)}" title="Edit" aria-label="Edit">✎</button><button class="icon-x" data-act="delAward" data-id="${esc(a.id)}" title="Delete" aria-label="Delete">✕</button>`;
function awardRow(a) {
  const it = getItem(a.item);
  return `<div class="aw">${img(it && it.icon)}<span class="it-t">${itemLink(a, false)}<span class="small muted">${a.p ? pName(a.p, a) : 'Disenchanted / bank'} · ${esc(a.boss || 'unknown boss')}</span></span>${typeTag(a.type)}${awardBtns(a)}</div>`;
}

function viewPlayers() {
  const all = UI.scope === 'all', size = all ? '' : sizeOf(UI.team), st = playerStats(size), q = norm(UI.q);
  const gotHere = new Set(awards().filter(a => a.team === UI.team).map(a => a.p));
  const val = (p, k) => { const s = st[p.id] || NO_STATS; return ['ms', 'os', 'last'].includes(k) ? s[k] : s.slots[k] || 0; };
  const list = Object.values(players().map)
    .filter(p => (all ? p.active || st[p.id] : (onTeam(p, UI.team) && p.active) || gotHere.has(p.id)) && (!q || hits(p, q)))
    .sort((a, b) => {
      const x = val(a, UI.sort), y = val(b, UI.sort);
      return (UI.sort !== 'name' && x !== y ? (y > x ? 1 : -1) : 0) || a.name.localeCompare(b.name);
    });
  const h = (k, l) => `<th><button class="${UI.sort === k ? 'on' : ''}" data-act="sort" data-k="${esc(k)}">${esc(l)}</button></th>`;
  const sum = k => list.reduce((n, p) => n + val(p, k), 0), dot = '<span class="z">·</span>';
  return teamBar(`<span class="spacer"></span><input type="text" id="q" data-inp="q" value="${esc(UI.q)}" placeholder="Search player or class…"><button class="btn" data-act="addPlayer">＋ Add player</button>`, true)
    + `<div class="card"><p class="small muted" style="margin:0 0 10px">Main-spec items per slot, ${size ? `<b>only from ${size}-man raids</b>` : 'from 10-, 20- and 40-man raids together'}. <span class="warn-txt">+1</span> = off-spec. Tier tokens count in the slot they are for. Click a player for the full list, the pencil to edit name and spec, or a heading to sort.</p>
    <div class="table-wrap"><table class="matrix"><thead><tr>${h('name', 'Player')}${h('ms', 'MS')}${h('os', 'OS')}${SLOTS.map(s => h(s, s)).join('')}${h('last', 'Last MS')}</tr></thead><tbody>${list.map(p => {
      const s = st[p.id] || NO_STATS;
      return `<tr><td><span class="nowrap"><button class="pen" data-act="changeSpec" data-p="${esc(p.id)}" title="Edit name and spec" aria-label="Edit ${esc(p.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z M14 6l4 4"/></svg></button>${pName(p.id)}</span> <span class="small muted">${igName(p) ? esc(p.ig) + ' · ' : ''}${esc(p.spec || p.cls)}${p.pug && !p.team ? ' · pug' : ''}${all && p.team ? ' · ' + esc(p.team10 || p.team) : ''}</span></td><td class="tot">${s.ms}</td><td>${s.os || dot}</td>${SLOTS.map(k => `<td>${s.slots[k] ? `<span class="n">${s.slots[k]}</span>` : ''}${s.osSlots[k] ? `<span class="osn">+${s.osSlots[k]}</span>` : ''}${s.slots[k] || s.osSlots[k] ? '' : dot}</td>`).join('')}<td class="small muted nowrap">${s.last ? fmtDay(s.last) : '–'}</td></tr>`;
    }).join('') || `<tr><td colspan="${SLOTS.length + 4}" class="empty">No players here yet.</td></tr>`}</tbody>${list.length ? `<tfoot><tr><td><b>Total</b></td><td class="tot">${sum('ms')}</td><td>${sum('os')}</td>${SLOTS.map(s => `<td><b>${sum(s)}</b></td>`).join('')}<td></td></tr></tfoot>` : ''}</table></div></div>`;
}

function historyList() {
  const h = UI.h, q = norm(h.q);
  return awards().filter(a => (UI.scope === 'all' || a.team === UI.team) && (!h.slot || a.slot === h.slot) && (!h.raid || a.raid === h.raid) && (!h.boss || a.boss === h.boss) && (!h.type || a.type === h.type)
    && (!q || [winner(a), a.name, a.note].some(x => norm(x).includes(q))));
}
function viewHistory() {
  const list = historyList(), h = UI.h, bySlot = {};
  list.forEach(a => { if (a.type !== 'de') bySlot[a.slot] = (bySlot[a.slot] || 0) + 1; });
  return teamBar(`<span class="spacer"></span><button class="btn" data-act="exportCsv">Download CSV</button><button class="btn" data-act="exportJson">Download backup</button>`, true)
    + `<div class="card"><div class="row filters"><input type="text" id="hq" data-inp="h.q" value="${esc(h.q)}" placeholder="Search player, item or note…">
      <select data-chg="h.raid" aria-label="Raid"><option value="">All raids</option>${Object.entries(RAIDS).map(([k, r]) => opt(k, r.name, h.raid)).join('')}</select>
      ${h.raid ? `<select data-chg="h.boss" aria-label="Boss"><option value="">All bosses</option>${RAIDS[h.raid].bosses.concat(NON_BOSS).map(b => opt(b, b, h.boss)).join('')}</select>` : ''}
      <select data-chg="h.slot" aria-label="Slot"><option value="">All slots</option>${SLOTS.map(s => opt(s, s, h.slot)).join('')}</select>
      <select data-chg="h.type" aria-label="Type"><option value="">All types</option>${Object.entries(TYPES).map(([k, v]) => opt(k, v, h.type)).join('')}</select></div>
    <div class="pills" style="margin-bottom:12px"><span class="pill info">${plural(list.length, 'item')}</span>${SLOTS.filter(s => bySlot[s]).map(s => `<span class="pill">${s} <b>${bySlot[s]}</b></span>`).join('')}</div>
    <div class="table-wrap"><table><thead><tr><th>Date</th><th>Team</th><th>Player</th><th>Item</th><th>Slot</th><th>Boss</th><th>Type</th><th>Note</th><th></th></tr></thead><tbody>${list.slice(0, UI.more).map(a => `<tr><td class="nowrap">${fmtDay(a.date)}</td><td class="nowrap">${esc(teamLabel(a.team))}</td><td>${a.p ? pName(a.p, a) : '<span class="muted">–</span>'}</td><td>${itemLink(a)}</td><td>${esc(a.slot)}</td><td>${esc(a.boss)}</td><td>${typeTag(a.type)}</td><td class="small muted">${esc(a.note)}</td><td class="nowrap">${awardBtns(a)}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">No loot matches.</td></tr>'}</tbody></table></div>
    ${list.length > UI.more ? `<button class="btn wide" data-act="more">Show more (${list.length - UI.more} left)</button>` : ''}</div>`;
}

function viewTable() {
  const by = {}, who = bisWho(), st = playerStats();
  for (const a of awards()) if (UI.scope === 'all' || a.team === UI.team) (by[a.item] = by[a.item] || []).push(a);
  const card = it => { const l = by[it.id] || []; return itemCard(it, 'itemInfo', [...new Set(l.map(winner))].join(', '), l.length, l.length, bisLine(bisPlayers(it.id, who, st))); };
  return teamBar('<span class="spacer"></span><button class="btn" data-act="addItem">＋ Add item</button>', true)
    + `<div class="card"><div class="row" style="margin-bottom:12px">${raidSeg()}<select data-chg="boss" aria-label="Boss"><option value="">All bosses</option>${RAIDS[UI.raid].bosses.concat(NON_BOSS).map(b => opt(b, b, UI.boss)).join('')}</select></div>${itemFilters()}
    ${itemGroups(filterItems(true), card) || '<div class="empty">No items match the filters.</div>'}</div>`;
}

const impTeam = r => teamForRaid((getItem(r.item) || UI.imp.items[r.item] || {}).raid, UI.team, r.p);
function viewImport() {
  const imp = UI.imp;
  if (!imp) return teamBar() + `<div class="card"><h3 style="margin-bottom:8px">Import from an addon</h3>
    <p class="muted" style="margin:0 0 10px">After the raid, copy the export from the loot master's addon and paste it here. Nothing is saved before you have checked the list.</p>
    <p style="margin:0 0 6px"><b>Gargul</b> – type <span class="mono">/gl export</span>, pick the raid date and copy the text. TMB, JSON and DFT all work; JSON has the most detail.</p>
    <p style="margin:0 0 12px"><b>RCLootCouncil</b> – type <span class="mono">/rc history</span>, choose CSV, TSV or JSON, press Export and copy the text.</p>
    <textarea class="big" id="imp-text" aria-label="Addon export" placeholder="Paste the export here (Ctrl+V)">${esc(UI.impText || '')}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn primary" data-act="impRead">Read the list</button><span class="muted small">You can paste the same export twice: items already saved are skipped.</span></div></div>`;
  const pl = Object.values(players().map).sort((a, b) => a.name.localeCompare(b.name)), on = imp.rows.filter(r => r.on).length;
  const status = r => (r.dup ? '<span class="pill">Already saved</span>' : !r.date ? '<span class="pill bad">Pick a date</span>' : r.how === 'guess' ? '<span class="pill warn">Check the name</span>' : r.raw && !r.p ? '<span class="pill info">New player</span>' : '<span class="pill ok">Ready</span>');
  return teamBar(`<span class="muted">Choose whose raid it was. Onyxia items always go to the 40-man, so one export can cover both raids.</span>`)
    + `<div class="card"><div class="row" style="margin-bottom:10px"><h3>${plural(imp.rows.length, 'item')} from ${esc(imp.source)}</h3>${imp.bad ? `<span class="pill warn">${plural(imp.bad, 'line')} could not be read</span>` : ''}<span class="spacer"></span><button class="btn" data-act="impCancel">Cancel</button><button class="btn primary" data-act="impSave" ${on ? '' : 'disabled'}>Save ${plural(on, 'item')}</button></div>
    <div class="table-wrap"><table><thead><tr><th></th><th>Date</th><th>Name in addon</th><th>Player</th><th>Item</th><th>Boss</th><th>Team</th><th>Type</th><th>Status</th></tr></thead><tbody>${imp.rows.map((r, i) => {
      const it = getItem(r.item);
      return `<tr class="${r.on ? '' : 'skip'}"><td><input type="checkbox" data-chg="impOn" data-i="${i}" ${r.on ? 'checked' : ''} aria-label="Import this item"></td><td><input type="date" data-chg="impDate" data-i="${i}" value="${esc(r.date)}" aria-label="Date"></td><td>${esc(r.raw || '–')}</td>
      <td>${r.raw ? `<select data-chg="impP" data-i="${i}" aria-label="Player">${opt('', '＋ New player: ' + bareName(r.raw), r.p)}${pl.map(p => opt(p.id, p.name + (igName(p) ? ` – ${p.ig}` : '') + (p.cls ? ` (${p.cls})` : ''), r.p)).join('')}</select>` : '<span class="muted">–</span>'}</td>
      <td>${itemLink({ item: r.item, name: r.name })}</td><td>${esc(it ? it.boss : r.boss) || '<span class="muted">unknown</span>'}</td><td class="nowrap">${esc(teamLabel(impTeam(r)))}</td><td><select data-chg="impType" data-i="${i}" aria-label="Type">${Object.keys(TYPES).map(t => opt(t, t.toUpperCase(), r.type)).join('')}</select></td><td>${status(r)}</td></tr>`;
    }).join('')}</tbody></table></div></div>`;
}

// Kun for officerer: hvem er loot council, og hvilke hold bruger siden
function viewSettings() {
  const list = Object.keys(CLOUD.council || {}).filter(k => CLOUD.council[k]).map(k => [k, k.replace(/,/g, '.')]).sort((a, b) => a[1].localeCompare(b[1]));
  const body = OFFLINE || !CLOUD.user ? '<p class="muted" style="margin:0">Sign in to manage the loot council.</p>'
    : CLOUD.councilError ? `<p class="error" style="margin:0">${esc(CLOUD.councilError)}</p>`
    : `${list.length ? `<table><tbody>${list.map(([k, e]) => `<tr><td>${esc(e)}</td><td style="text-align:right"><button class="btn small danger" data-act="removeCouncil" data-key="${esc(k)}">Remove</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nobody added yet.</p>'}
      <div class="row" style="margin-top:10px"><input type="text" id="council-email" placeholder="name@gmail.com" autocomplete="off" class="grow"><button class="btn primary" data-act="addCouncil">＋ Give access</button></div>`;
  const size = k => Object.values(players().map).filter(p => p.active && onTeam(p, k)).length;
  const lim = (raid, key, name) => `<label class="lim"><span>${esc(name)}</span><input type="number" min="1" max="20" data-chg="limit" data-r="${raid}" data-b="${esc(key)}" value="${limitOf(raid, key)}"></label>`;
  const limits = `<div class="card" style="max-width:720px"><div class="row" style="margin-bottom:6px"><h3>Items per boss</h3><span class="spacer"></span>${L.settings.limits ? '<button class="btn small" data-act="limitsReset">Use standard numbers</button>' : ''}</div><p class="small muted" style="margin:0">How many epics a boss drops per kill. Nobody can mark more than this on Raid night. Quest items, books and shards are counted on their own, one of each. Trash has no limit, and imports are never stopped.</p>
    ${Object.entries(RAIDS).map(([k, r]) => `<h4 class="lim-h">${esc(r.name)} <span class="muted">${r.size}-man</span></h4><div class="lims">${r.bosses.map(b => lim(k, b, b)).join('')}${k === 'ony' ? lim(k, 'bag', 'Onyxia Hide Backpack') : ''}</div>`).join('')}</div>`;
  return `<div class="card" style="max-width:720px"><h3 style="margin-bottom:6px">Loot council</h3><p class="small muted" style="margin:0 0 10px">They sign in here with Google and can use everything on Topform Loot except this Settings page. They cannot open the Raid Roster. Officers on the Raid Roster already have access and do not need to be added.</p>${body}</div>
    <div class="card" style="max-width:720px"><h3 style="margin-bottom:6px">Teams that use this page</h3><p class="small muted" style="margin:0 0 6px">Teams that are off are hidden in the menus. Their loot is kept, and they can be switched on again at any time. The names come from Raid Roster → Settings.</p>${allTeams().map(k => `<label class="aw" style="cursor:pointer"><input type="checkbox" data-chg="teamOn" data-t="${esc(k)}" ${teamOff(k) ? '' : 'checked'}><span class="it-t"><b>${esc(teamLabel(k))}</b></span><span class="small muted">${k === '40' ? 'both 20-man teams together' : plural(size(k), 'player')}</span></label>`).join('')}</div>${limits}`;
}

// ----- BiS farm (gear-data.js, fra wowtbc.gg): hvor skal man hen for at få flest af sine BiS-items? -----
const FARM_LISTS = { t1: ['BiS now (T1)', 'The best gear in the game right now. Most of it is from raids.'], 'pre-raid': ['Pre-raid BiS', 'The best gear you can get without raiding.'], 'pre-raid-realistic': ['Pre-raid, realistic', 'The more realistic pre-raid list from wowtbc.gg.'] };
// UI.farm = 'p:<spiller>' eller 's:<spec-nummer>'
function farmWho() {
  const [k, id] = [UI.farm.slice(0, 1), UI.farm.slice(2)], p = k === 'p' ? getP(id) : null;
  if (p) return { p, spec: bisNo(p) };
  return { p: null, spec: k === 's' && BIS_SPECS[id] ? +id : undefined };
}
// Har spilleren itemet? 'loot' = givet her på siden (også som token), 'log' = set i logs, 'own' = sat med flueben, '' = nej
function farmHas(p, id, st) {
  if (!p) return '';
  return ownsItem(p, id, st);
}
function farmPlan(who) {
  const st = playerStats(''), seen = {}, has = id => farmHas(who.p, id, st), best = { n: 0, got: 0 };
  GEAR_LISTS[UI.farmList][who.spec].forEach(([worn, ...top], i) => {
    if (!worn) return;
    const done = has(worn); best.n++; if (done) best.got++;
    for (const id of new Set([worn, ...top])) {
      const b = { worn: id === worn, rank: id === worn ? 1 : top.indexOf(id) + 1 };
      if (!b.worn && done && !has(id)) continue; // har man det bedste, skal man ikke bruge nr. 2
      const x = seen[id];
      // Ringe og trinkets står i begge slots: vis itemet én gang med den bedste placering
      if (!x) seen[id] = { id, b, slot: GEAR_SLOTS[i], has: has(id) };
      else if (bisScore(b) < bisScore(x.b)) Object.assign(x, { b, slot: GEAR_SLOTS[i] });
    }
  });
  const places = GEAR_PLACES.map(([name, kind]) => ({ name, kind, need: [], got: [], bis: 0 }));
  for (const x of Object.values(seen)) {
    if (!x.b.worn && UI.farmBis) continue;
    const pl = places[GEAR[x.id][3]];
    if (x.has) pl.got.push(x); else { pl.need.push(x); if (x.b.worn) pl.bis++; }
  }
  const order = (a, b) => bisScore(a.b) - bisScore(b.b) || GEAR_SLOTS.indexOf(a.slot) - GEAR_SLOTS.indexOf(b.slot);
  places.forEach(p => { p.need.sort(order); p.got.sort(order); });
  return { best, places: places.filter(p => p.need.length || p.got.length).sort((a, b) => b.bis - a.bis || b.need.length - a.need.length || a.name.localeCompare(b.name)) };
}
function farmItem(x, who) {
  const [name, q, icon, , src, tok] = GEAR[x.id], t = tok && getItem(tok), own = getItem(x.id);
  const from = src === 'Unknown' && own && own.boss ? own.boss : src; // wowtbc kender ikke altid bossen
  const slot = x.slot.replace(/ \d$/, '').replace('Ranged', 'Ranged / relic');
  return `<div class="aw ${x.has ? 'have' : ''}">${img(icon)}<span class="it-t"><a class="q${q}" href="${wh(x.id)}" target="_blank" rel="noopener" style="text-decoration:none;font-weight:600">${esc(name)}</a><span class="small muted">${esc([slot, from].filter(Boolean).join(' · '))}${t ? ` · from ${esc(t.name)}` : ''}</span></span>${bisTag(x.b)}${!who.p ? '' : x.has === 'loot' || x.has === 'log' ? `<span class="pill ok" title="${x.has === 'log' ? 'Seen in Warcraft Logs' : 'Given on this site'}">✓ has it</span>` : `<button class="btn small ${x.has ? 'on' : ''}" data-act="farmHave" data-id="${x.id}" aria-pressed="${!!x.has}" title="${x.has ? 'Click to remove it again' : 'Mark that the player has this item'}">${x.has ? '✓ Has it' : 'Has it'}</button>`}</div>`;
}
function farmPlace(pl, who, no) {
  const top5 = pl.need.length - pl.bis;
  return `<div class="card farm"><div class="farm-h">${no ? `<span class="farm-no">${no}</span>` : ''}<h3>${esc(pl.name)}</h3>${pl.kind === 'other' ? '' : `<span class="pill ${pl.kind === 'raid' ? 'info' : ''}">${pl.kind === 'raid' ? 'Raid' : 'Dungeon'}</span>`}<span class="spacer"></span><b class="farm-n">${pl.need.length ? `${pl.bis} BiS` : 'Done ✓'}</b>${top5 ? `<span class="small muted nowrap">+ ${top5} in top 5</span>` : ''}</div>${pl.need.map(x => farmItem(x, who)).join('')}${pl.got.length ? `<details ${pl.need.length ? '' : 'open'}><summary class="small muted">Already has ${plural(pl.got.length, 'item')}</summary>${pl.got.map(x => farmItem(x, who)).join('')}</details>` : ''}</div>`;
}
// ----- Gear til bosserne (biome-data.js, fra wowforeverbislist.com): items med bonus mod bossens creature type eller biome -----
const BIOME_PHASE = () => (UI.farmList === 't1' ? 'raidp1' : 'preraid');
const SPEC_ALIAS = { Guardian: 'Feral (Tank)', Feral: 'Feral (DPS)', 'Melee Survival': 'Survival (Melee)', Shockadin: 'Retribution (Holy Shock)', Beastmastery: 'Beast Mastery', Dreamstate: 'Restoration' };
// Er spec'en fra wowforeverbislist.com spillerens egen? "Combat (Daggers) Rogue" tæller som Combat
function ownSpec(label, cls, spec) {
  if (!spec) return false;
  const base = label.slice(0, -cls.length - 1), want = SPEC_ALIAS[spec] || spec;
  return base === want || base.replace(/ \(.*\)$/, '') === want || base.replace(/ \(.*\)$/, '') === spec;
}
function bossGear(who) {
  const cls = who.p ? who.p.cls : BIS_SPECS[who.spec][0], spec = who.p ? who.p.spec : BIS_SPECS[who.spec][1], ph = BIOME_PHASE(), st = playerStats('');
  const has = id => who.p && ((st[who.p.id] || NO_STATS).items[id] || (L.have[who.p.id] || {})[id]);
  // Hver række: de specs fra klassen, hvis BiS den slår, med spillerens egen spec først
  const rows = BIOME_ITEMS.map(([id, name, q, icon, meta, t, b, eff, from, beats]) => {
    const specs = (beats[ph] || []).filter(([s, pct]) => pct > 0 && BIOME_SPECS[s][1] === cls).map(([s, pct]) => ({ label: BIOME_SPECS[s][0].slice(0, -cls.length - 1), pct, own: ownSpec(BIOME_SPECS[s][0], cls, spec) }))
      .sort((x, y) => y.own - x.own || y.pct - x.pct);
    return { id, name, q, icon, meta, t, b, eff, from, specs, own: specs.some(s => s.own), has: has(id) };
  }).filter(r => r.specs.length);
  // Bosser med samme type og biome får de samme items: vis dem samlet pr. raid
  const raids = [];
  for (const [boss, x] of Object.entries(BIOME_BOSSES)) {
    let r = raids.find(y => y.name === x.raid); if (!r) raids.push(r = { name: x.raid, groups: [] });
    const key = [...x.t, '|', ...x.b].join(' '); let g = r.groups.find(y => y.key === key);
    if (!g) r.groups.push(g = { key, what: x.what, t: x.t, b: x.b, bosses: [], items: rows.filter(it => it.t.some(v => x.t.includes(v)) || it.b.some(v => x.b.includes(v))).sort((a, c) => c.own - a.own || c.specs[0].pct - a.specs[0].pct) });
    g.bosses.push(boss);
  }
  const order = Object.keys(RAIDS).map(k => RAIDS[k].name.replace(/^The /, ''));
  raids.sort((a, c) => order.indexOf(a.name) - order.indexOf(c.name));
  raids.forEach(r => r.groups.forEach(g => g.bosses.sort((a, c) => bossOrder(Object.keys(RAIDS).find(k => RAIDS[k].name.replace(/^The /, '') === r.name), a) - bossOrder(Object.keys(RAIDS).find(k => RAIDS[k].name.replace(/^The /, '') === r.name), c))));
  raids.forEach(r => r.groups.sort((a, c) => c.bosses.length - a.bosses.length));
  return { cls, spec, raids };
}
// Pakkeliste: hvad skal med til raidet, og til hvilke bosser. Kun spillerens egen spec, hvis den har nogen.
function packList(r) {
  const out = {};
  for (const g of r.groups) for (const it of g.items) {
    const x = out[it.id + it.eff] = out[it.id + it.eff] || { it, bosses: [], groups: [] };
    x.bosses.push(...g.bosses); x.groups.push(g);
  }
  const all = Object.values(out), own = all.filter(x => x.it.own);
  return { list: (own.length ? own : all).sort((a, b) => b.bosses.length - a.bosses.length || b.it.specs[0].pct - a.it.specs[0].pct), own: !!own.length };
}
const PACK_RAIDS = [['Hyjal Summit', '20-man'], ['Barrow Deeps', '10-man'], ["Onyxia's Lair", 'Onyxia']];
function viewBossGear(who) {
  const g0 = bossGear(who), { cls, spec } = g0, dot = '<span class="muted">·</span>';
  // Raidet følger holdet: 20-mands → Hyjal, 10-mands → Barrow Deeps, 40 → Onyxia, medmindre man har valgt selv
  const pick = UI.packRaid || { 20: 'Hyjal Summit', 10: 'Barrow Deeps', 40: "Onyxia's Lair" }[sizeOf(UI.team)] || 'Hyjal Summit';
  const raids = g0.raids.filter(r => r.name === pick), pack = raids[0] ? packList(raids[0]) : { list: [] };
  const n = raids[0] ? raids[0].groups.reduce((s, g) => s + g.bosses.length, 0) : 0;
  const where = (bosses, groups) => (bosses.length === n && n > 1 ? '<b>every boss</b>' : groups.map(g => (g.bosses.length > 2 ? `<b class="inl">the ${g.bosses.length} ${esc(g.what)} bosses</b>` : g.bosses.map(b => `<b class="inl">${esc(b)}</b>`).join(', '))).join(', '));
  const packRow = ({ it, bosses, groups }) => `<div class="aw ${it.has ? 'have' : ''}">${img(it.icon)}<span class="it-t"><a class="q${it.q}" href="${wh(it.id)}" target="_blank" rel="noopener" style="text-decoration:none;font-weight:600">${esc(it.name)}</a><span class="small muted">${esc([it.meta, it.from].filter(Boolean).join(' · '))}</span><span class="small wear">Wear on ${where(bosses, groups)}</span></span><span class="pill ${it.specs[0].own ? 'ok' : ''}" title="${esc(it.specs[0].label)}: better than the BiS item in that slot against these bosses">${pack.own ? '' : esc(it.specs[0].label) + ' '}+${it.specs[0].pct}%</span>${it.has ? '<span class="pill ok">✓ has it</span>' : ''}</div>`;
  const packCard = `<div class="card farm pack"><div class="farm-h"><h3>Bring to ${esc(pick)}</h3><span class="spacer"></span><b class="farm-n">${pack.list.length ? plural(pack.list.length, 'item') : ''}</b></div><p class="small muted" style="margin:0 0 6px">${pack.own ? `For ${esc(spec)} ${esc(cls)}.` : `None for ${spec ? esc(spec) + ' ' : ''}${esc(cls)} – showing the other ${esc(cls)} specs.`} Swap them in before the bosses they are for.</p>${pack.list.map(packRow).join('') || `<p class="muted small" style="margin:4px 0">Nothing to bring: no item beats a ${esc(cls)} BiS in ${esc(pick)}.</p>`}</div>`;

  const row = it => `<div class="aw ${it.has ? 'have' : ''}">${img(it.icon)}<span class="it-t"><a class="q${it.q}" href="${wh(it.id)}" target="_blank" rel="noopener" style="text-decoration:none;font-weight:600">${esc(it.name)}</a><span class="small muted">${esc([it.meta, it.from].filter(Boolean).join(' · '))}</span><span class="small eff">${esc(it.eff)}</span><span class="pills" style="margin-top:4px">${it.specs.map(s => `<span class="pill ${s.own ? 'ok' : ''}" title="${esc(s.label)} ${esc(cls)}: ${s.pct}% better than the item in its BiS list for that slot, against this boss">${esc(s.label)} <b>+${s.pct}%</b></span>`).join('')}</span></span>${it.has ? '<span class="pill ok">✓ has it</span>' : ''}</div>`;
  return `<p class="small muted" style="margin:14px 0 0">Items that get stronger against a boss's creature type or in its area, and beat the ${UI.farmList === 't1' ? 'raid' : 'pre-raid'} BiS of a ${esc(cls)} spec while it is active. Green = ${spec ? esc(spec) : 'your spec'}. From <a href="https://wowforeverbislist.com/biome-creature-gear/" target="_blank" rel="noopener">wowforeverbislist.com</a>, checked every Thursday, Sunday and Monday at 17:30.</p></div>`
    + `<div class="seg" style="margin:16px 0 0">${PACK_RAIDS.map(([k, l]) => `<button class="${pick === k ? 'active' : ''}" data-act="packRaid" data-v="${esc(k)}">${esc(l)} · ${esc(k)}</button>`).join('')}</div>` + packCard
    + raids.map(r => `<h2 class="farm-t">Boss by boss</h2><div class="farm-g">${r.groups.map(g => `<div class="card farm"><div class="farm-h"><h3>${esc(g.what === 'not known yet' ? 'Type not known yet' : g.what)}</h3><span class="spacer"></span><b class="farm-n">${g.items.length ? plural(g.items.length, 'item') : ''}</b></div><p class="small muted" style="margin:0 0 6px">${g.bosses.map(esc).join(` ${dot} `)}</p>${g.items.map(row).join('') || `<p class="muted small" style="margin:4px 0">Nothing here beats a ${esc(cls)} BiS item.</p>`}</div>`).join('')}</div>`).join('');
}

function viewFarm() {
  const who = farmWho(), all = Object.values(players().map).filter(p => p.active && CLASSES[p.cls]).sort((a, b) => a.name.localeCompare(b.name));
  const cur = who.p ? 'p:' + who.p.id : UI.farm;
  const pick = `<select id="farm-who" data-chg="farm" aria-label="Player or spec"><option value="">Choose player or spec…</option>${Object.keys(CLASSES).map(c => `<optgroup label="${c} players">${all.filter(p => p.cls === c).map(p => opt('p:' + p.id, `${p.name}${igName(p) ? ` – ${p.ig}` : ''} (${p.spec || c})`, cur)).join('')}</optgroup>`).join('')}${Object.keys(CLASSES).map(c => `<optgroup label="${c} specs">${BIS_SPECS.map((s, i) => (s[0] === c ? opt('s:' + i, `${s[1]} ${c}`, cur) : '')).join('')}</optgroup>`).join('')}</select>`;
  const boss = UI.farmView === 'boss';
  const head = `<div class="card"><div class="seg" style="margin-bottom:10px"><button class="${boss ? '' : 'active'}" data-act="farmView" data-v="">Where to farm</button><button class="${boss ? 'active' : ''}" data-act="farmView" data-v="boss">Gear for each boss</button></div><div class="row">${pick}<div class="seg">${Object.entries(FARM_LISTS).map(([k, v]) => `<button class="${UI.farmList === k ? 'active' : ''}" data-act="farmList" data-v="${k}" title="${esc(v[1])}">${v[0]}</button>`).join('')}</div>${boss ? '' : `<div class="seg"><button class="${UI.farmBis ? '' : 'active'}" data-act="farmBis" data-v="">BiS + top 5</button><button class="${UI.farmBis ? 'active' : ''}" data-act="farmBis" data-v="1">Only BiS</button></div>`}</div>`;
  if (!who.p && who.spec === undefined) return head + `<p class="muted" style="margin:12px 0 0">${boss ? 'Choose a player or a spec to see which items beat their BiS against each raid boss.' : 'Choose a player or a spec to see which raids and dungeons have the most of their best-in-slot items.'}</p></div>`;
  if (boss && (who.p ? CLASSES[who.p.cls] : who.spec !== undefined)) return head + viewBossGear(who);
  if (who.spec === undefined) return head + `<p class="muted" style="margin:12px 0 0">No BiS list for ${esc(who.p.name)}: the spec is missing on the roster, or wowtbc.gg has none for it. Choose a spec in the list instead.</p></div>`;
  const { best, places } = farmPlan(who), inst = places.filter(p => p.kind !== 'other'), other = places.filter(p => p.kind === 'other');
  const top = inst.find(p => p.bis), link = `https://wowtbc.gg/warcraftforever/bis-list/${BIS_SPECS[who.spec][2]}/`;
  let no = 0;
  return head + `<p style="margin:14px 0 4px;font-size:16px">${top ? `Go to <b>${esc(top.name)}</b> first: ${plural(top.bis, 'BiS item')} still missing there.` : best.got === best.n ? '<b>All BiS items are collected.</b>' : 'No raid or dungeon has more BiS items on this list. See the other sources below.'}</p>
    <p class="small muted" style="margin:0">${who.p ? `Has ${best.got} of ${best.n} BiS items. ` : ''}${FARM_LISTS[UI.farmList][1]} Only from the <a href="${link}" target="_blank" rel="noopener">${esc(bisSpecName(who.spec))} list on wowtbc.gg</a>. ${GEAR_CHANGED[who.spec] ? `This list last changed ${fmtDay(GEAR_CHANGED[who.spec])}. ` : ''}Checked for changes every Thursday, Sunday and Monday at 17:30. ${who.p ? 'Loot given on this site and gear seen in the logs is ticked off by itself. Click Has it for items from dungeons, quests and crafting.' : 'Choose a player instead of a spec to tick items off.'}</p></div>
    <h2 class="farm-t">Raids and dungeons</h2><div class="farm-g">${inst.map(p => farmPlace(p, who, p.need.length ? ++no : 0)).join('') || '<p class="muted">Nothing on this list comes from a raid or dungeon.</p>'}</div>
    ${other.length ? `<h2 class="farm-t">Other sources</h2><div class="farm-g">${other.map(p => farmPlace(p, who, 0)).join('')}</div>` : ''}`;
}

// ----- Who needs it: vælg items og se, hvem der har mest brug for dem -----
// Rækkefølgen: BiS før top 5, så dem med færrest raid-items i top 5 til slottet, så dem med det dårligste gear dér nu, så færrest main spec-items
function needList(id, pids, st) {
  const l = pids.map(getP).filter(Boolean).map(p => needOf(id, p, st)).filter(Boolean), ms = x => (st[x.p.id] || NO_STATS).ms;
  l.sort((a, b) => bisGroup(a.b) - bisGroup(b.b) || a.opts - b.opts || b.spot.floor - a.spot.floor || ms(a) - ms(b) || bisScore(a.b) - bisScore(b.b) || a.p.name.localeCompare(b.p.name));
  return { on: l.filter(x => !x.off), off: l.filter(x => x.off) };
}
function needCard(id, pids, st) {
  const it = getItem(id); if (!it) return '';
  const { on, off } = needList(id, pids, st);
  const link = i => { const g = gearInfo(i); return `<a class="q${+g.q}" href="${wh(i)}" target="_blank" rel="noopener">${esc(g.name)}</a>`; };
  const rankTag = (x, i) => { const r = x.spot.rank[i]; return r === undefined ? '' : ' ' + bisTag({ worn: r === 0, rank: r }); };
  const now = x => (!x.seen ? 'No gear in the logs yet' : x.worn.length ? 'Wears ' + x.worn.map(i => link(i) + rankTag(x, i)).join(' + ') : `Nothing in ${esc(x.spot.slot.toLowerCase())}`);
  const opts = x => (x.opts <= 1 ? `<span class="pill ok" title="The only raid item in the top 5 for this slot">Only raid option</span>` : `<span class="pill" title="${esc(`Raid items in the top 5 for this slot, this one included. Still an upgrade: ` + (x.spot.raid.map(i => `${gearInfo(i).name} (${x.spot.rank[i] ? '#' + x.spot.rank[i] : 'BiS'})`).join(', ') || 'only this one'))}">${x.opts} raid options</span>`);
  const row = (x, i) => `<div class="need-r ${x.off ? 'off' : ''}"><span class="need-n">${x.off ? '' : i + 1}</span><span class="it-t">${pName(x.p.id)} ${bisTag(x.b)} <span class="small muted need-s">${esc(x.p.spec)}</span><span class="small muted need-w">${x.off ? `<b class="inl">${esc(offText(x))}</b> · ` : ''}${now(x)}</span>${x.off || !x.spot.raid.length ? '' : `<span class="small muted need-w">Can also get ${x.spot.raid.map(j => link(j) + rankTag(x, j)).join(', ')}</span>`}</span><span class="pills">${x.off ? '' : opts(x)}<span class="pill" title="Main-spec items so far">${(st[x.p.id] || NO_STATS).ms} MS</span></span><button class="btn small" data-act="needSet" data-id="${it.id}" data-p="${esc(x.p.id)}" data-v="${x.off ? (x.said === 'out' && !x.auto ? '' : 'in') : (x.said === 'in' && x.auto ? '' : 'out')}">${x.off ? 'Put back' : 'Take off'}</button></div>`;
  return `<div class="card need"><div class="farm-h">${img(it.icon)}<span class="it-t"><a class="q${+it.q}" href="${wh(it.id)}" target="_blank" rel="noopener" style="text-decoration:none;font-weight:700">${esc(it.name)}</a><span class="small muted">${esc([typeLine(it), it.boss].filter(Boolean).join(' · '))}</span></span><span class="spacer"></span><b class="farm-n">${on.length ? on.length + (on.length === 1 ? ' needs it' : ' need it') : 'No one needs it'}</b><button class="icon-x" data-act="needPick" data-id="${it.id}" title="Remove from the selection" aria-label="Remove">✕</button></div>
    ${on.map(row).join('')}${!on.length && !off.length ? '<p class="small muted" style="margin:4px 0">Not in the top 5 on wowtbc.gg for anyone here.</p>' : ''}
    ${off.length ? `<details class="need-off" data-id="${it.id}" ${(UI.needOpen || {})[it.id] ? 'open' : ''}><summary class="small muted">Taken off the list: ${off.length}</summary>${off.map(row).join('')}</details>` : ''}</div>`;
}
function viewNeed() {
  const who = bisWho(), st = playerStats(), picked = UI.need.filter(getItem), sel = new Set(picked), miss = who.filter(p => !gearOf(p).at), seen = who.length - miss.length;
  const card = it => { const l = needList(it.id, who, st); return itemCard(it, 'needPick', '', 0, sel.has(it.id), bisLine(l.on) + (l.off.length ? `<span class="small muted">${l.off.length} taken off</span>` : '')); };
  const read = gearBusy && !seen ? 'Reading gear from the logs…' : `Gear found in the logs for ${seen} of ${plural(who.length, 'player')}.`;
  return teamBar('', true)
    + `<div class="card"><div class="row"><h3 style="margin:0">Who needs it</h3><span class="spacer"></span><span class="small muted">${read}</span></div>
      <p class="small muted" style="margin:6px 0 0">Click items below. Players who already have the item, or something better for that slot, are taken off the list. Order: BiS, then top 5 → fewest raid options for the slot → worst item there now → fewest main-spec items. Lists from <a href="https://wowtbc.gg/warcraftforever/bis-list/" target="_blank" rel="noopener">wowtbc.gg</a>, gear from Warcraft Logs.</p>
      ${miss.length && seen ? `<details class="need-off" data-id="miss" ${(UI.needOpen || {}).miss ? 'open' : ''}><summary class="small muted">No gear found for ${plural(miss.length, 'player')}</summary><p class="small muted" style="margin:6px 0">Click a player to choose their name in the logs. Players who have not been in a logged boss kill yet cannot be found.</p><div class="pills">${miss.map(getP).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)).map(p => `<button class="btn small" data-act="changeSpec" data-p="${esc(p.id)}" style="${clsVar(p.cls)};color:var(--cls)">${esc(p.name)}</button>`).join('')}</div></details>` : ''}
      ${picked.length ? '<button class="link small" data-act="needClear" style="margin-top:6px">Clear the selection</button>' : ''}</div>
    ${picked.length ? `<div class="need-g">${picked.map(id => needCard(id, who, st)).join('')}</div>` : ''}
    <div class="card"><div class="row" style="margin-bottom:12px">${raidSeg()}<select data-chg="boss" aria-label="Boss"><option value="">All bosses</option>${RAIDS[UI.raid].bosses.concat(NON_BOSS).map(b => opt(b, b, UI.boss)).join('')}</select></div>${itemFilters()}
    ${itemGroups(filterItems(true).filter(it => bisList(it.id).some(wants)), card) || '<div class="empty">No items match the filters.</div>'}</div>`;
}

const VIEWS = { raid: viewRaid, need: viewNeed, players: viewPlayers, farm: viewFarm, history: viewHistory, table: viewTable, import: viewImport, settings: viewSettings };
const canSettings = () => OFFLINE || CLOUD.officer;
const banner = () => (!CLOUD.rules ? '' : `<div class="banner"><b>Loot is only saved in this browser.</b> The shared database does not allow the new loot data yet. The owner opens Firebase → Realtime Database → Rules, adds the block below next to <span class="mono">"roster"</span>, presses Publish and reloads this page. Everything saved here is then sent to the shared database by itself.<pre>"loot": {
  ".read":  (same text as in "roster"),
  ".write": (same text as in "roster")
},</pre></div>`);
function render() {
  if (!VIEWS[UI.tab] || (UI.tab === 'settings' && CLOUD.role === 'council')) UI.tab = 'raid';
  document.querySelectorAll('.officer-only').forEach(b => { b.hidden = !canSettings(); });
  if (!teamList().includes(UI.team)) UI.team = teamList()[0];
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === UI.tab));
  const a = document.activeElement, id = a && a.id, sel = a && a.selectionStart;
  if ($('imp-text')) UI.impText = $('imp-text').value;
  $('view').innerHTML = banner() + VIEWS[UI.tab]();
  renderDialog();
  // Behold markøren i søgefeltet, når listen tegnes igen
  if (id && $(id) && $(id) !== document.activeElement) { $(id).focus(); try { $(id).setSelectionRange(sel, sel); } catch (e) { /* ikke et tekstfelt */ } }
}

// ---------- 7. Vinduer ----------
// Feltet "Name in logs" under blyanten
function logField(p) {
  const { mine, free, used } = logNames(p), seen = x => 'last seen ' + fmtDay(isoDate(new Date(x.at)));
  const o = (x, extra) => `<option value="${esc(x.n)}">${esc(`${x.n} (${extra})`)}</option>`;
  return `<label for="sp-log">Name in logs</label><div class="sp-logs">
    ${mine.map(x => (x.link ? `<label class="sp-link"><input type="checkbox" class="sp-keep" data-n="${esc(x.n)}" checked> <b>${esc(x.n)}</b> <span class="small muted">${seen(x)}</span></label>` : `<div class="sp-link"><b>${esc(x.n)}</b> <span class="small muted">found automatically, ${seen(x)}</span></div>`)).join('')}
    <select id="sp-log"><option value="">${mine.length ? 'Add another name…' : 'Not linked – choose a name…'}</option>${free.length ? `<optgroup label="Not linked to anyone">${free.map(x => o(x, seen(x))).join('')}</optgroup>` : ''}${used.length ? `<optgroup label="Used by another player">${used.map(x => o(x, getP(x.p).name)).join('')}</optgroup>` : ''}</select>
    <span class="small muted">${p.cls ? `Only ${esc(p.cls)} names are shown. ` : ''}Used for gear, boss kills and imports.</span></div>`;
}
let SCROLL = {}; // hvor langt hver liste er rullet, så man lander samme sted efter et valg
function renderDialog() {
  const d = $('dialog'), m = UI.dlg, old = d.querySelector('.give-list');
  if (old && d.dataset.s) SCROLL[d.dataset.s] = old.scrollTop;
  if (!m) { SCROLL = {}; d.dataset.s = ''; d.hidden = true; d.innerHTML = ''; d.dataset.k = ''; return; }
  // Formularer tegnes kun én gang, så man ikke mister det man skriver, når andre gemmer
  const key = m.kind + (m.drop || m.id || '');
  if (m.form && d.dataset.k === key && !d.hidden) return;
  d.hidden = false; d.dataset.k = d.dataset.s = key;
  d.innerHTML = `<div class="dialog ${m.form ? '' : 'wide'} ${m.kind === 'dist' ? 'xl' : ''}" role="dialog" aria-modal="true">${DIALOGS[m.kind](m)}</div>`;
  const gl = d.querySelector('.give-list'); if (gl) gl.scrollTop = SCROLL[key] || 0;
}
const openDlg = m => { UI.dlg = m; $('dialog').dataset.k = ''; renderDialog(); };
const closeDlg = () => openDlg((UI.dlg && UI.dlg.back) || null);
const closeBtn = '<button class="icon-btn" data-act="close" aria-label="Close">✕</button>';
const itemHead = it => `<div class="row" style="flex-wrap:nowrap">${img(it.icon)}<span class="it-t wrap"><a class="q${+it.q}" href="${wh(it.id)}" target="_blank" rel="noopener" style="font-size:16px;font-weight:700;text-decoration:none">${esc(it.name)}</a><span class="small muted">${esc(typeLine(it))} · drops from <b class="inl">${esc(it.boss || 'unknown')}</b>${RAIDS[it.raid] ? ` (${esc(RAIDS[it.raid].name)})` : ''}</span></span>${closeBtn}</div>`;
const specOpts = cur => '<option value="">Class / spec…</option>' + Object.entries(CLASSES).map(([c, s]) => `<optgroup label="${c}">${Object.keys(s).map(x => opt(c + ':' + x, `${c} – ${x}`, cur)).join('')}</optgroup>`).join('');
const teamOpts = cur => [...new Set([...teamList(), cur].filter(Boolean))].map(t => opt(t, teamLabel(t), cur)).join('');
// Alle specs der har itemet i top 5
function bisSpecs(it) {
  const l = bisList(it.id).filter(wants).sort((a, b) => bisScore(a) - bisScore(b) || a.rank - b.rank);
  return l.length ? `<div class="pills" style="margin-top:12px">${l.map(b => `<a class="pill" href="https://wowtbc.gg/warcraftforever/bis-list/${BIS_SPECS[b.spec][2]}/" target="_blank" rel="noopener" style="text-decoration:none">${bisTag(b)} <span class="pl" style="${clsVar(BIS_SPECS[b.spec][0])}">${esc(bisSpecName(b.spec))}</span></a>`).join('')}</div><p class="small muted" style="margin:6px 0 0">BiS from <a href="https://wowtbc.gg/warcraftforever/bis-list/" target="_blank" rel="noopener">wowtbc.gg</a>, last changed ${fmtDay(BIS_DATE)}. #2 = second best in its slot.</p>` : '';
}
// Spillerens egen liste: top 5-items fra raid, slot for slot, med flueben ved dem de har fået
function bisWishes(p, s) {
  const n = bisNo(p); if (n === undefined) return '<p class="muted">No BiS list: the class or spec is missing, or wowtbc.gg has none for it.</p>';
  const l = allItems().map(it => ({ it, b: bisFor(it.id, p) })).filter(x => wants(x.b)).sort((a, b) => SLOTS.indexOf(a.it.slot) - SLOTS.indexOf(b.it.slot) || bisScore(a.b) - bisScore(b.b) || a.b.rank - b.b.rank);
  const best = l.filter(x => x.b.worn), got = best.filter(x => s.items[x.it.id]).length;
  return `<p class="small muted" style="margin:0 0 4px">${got} of ${best.length} BiS raid items given. Drops in the top 5 for ${esc(bisSpecName(n))} on <a href="https://wowtbc.gg/warcraftforever/bis-list/${BIS_SPECS[n][2]}/" target="_blank" rel="noopener">wowtbc.gg</a>.</p>` + l.map(({ it, b }) => `<div class="aw">${img(it.icon)}<span class="it-t">${itemLink({ item: it.id }, false)}<span class="small muted">${esc([it.slot, it.boss, (RAIDS[it.raid] || {}).name].filter(Boolean).join(' · '))}</span></span>${bisTag(b)}${s.items[it.id] ? '<span class="pill ok">✓ has it</span>' : ''}</div>`).join('');
}
// Roster-spillere til "Same person as": dem der ligner mest, øverst
function sameOpts(p) {
  const l = Object.values(players().map).filter(x => !x.pug).sort((a, b) => a.name.localeCompare(b.name));
  const near = l.filter(x => looksLike(p.name, x) && x.cls === p.cls), cls = l.filter(x => x.cls === p.cls && !near.includes(x)), rest = l.filter(x => x.cls !== p.cls);
  const o = list => list.map(x => opt(x.id, x.name + (igName(x) ? ` – ${x.ig}` : '') + (x.cls ? ` (${x.cls})` : ''), '')).join('');
  return [['Looks similar', near], [p.cls || 'Class', cls], ['Everyone else', rest]].map(([t, list]) => (list.length ? `<optgroup label="${esc(t)}">${o(list)}</optgroup>` : '')).join('');
}
// Spillere et item kan gives til: dem i raidet, ellers alle
const givePeople = all => { const ids = nightPeople().ids; return all || !ids.length ? Object.values(players().map).filter(p => p.active).map(p => p.id) : ids; };
const DIALOGS = {
  // Overblik: alt der er droppet, med de bedste bud på hvert item
  dist() {
    const ds = drops(), ids = givePeople(), turns = dropTurns(), bags = bagGot(), left = ds.filter(x => !x.given).length;
    const night = awards().filter(a => a.date === UI.date && a.team === UI.team), own = new Set(ds.map(x => 'd_' + x.id)), other = night.filter(a => !own.has(a.id));
    const row = x => {
      const it = getItem(x.item) || { id: x.item, name: 'Item ' + x.item, q: 4, classes: [], fit: [], slot: 'Other' };
      const a = x.given && { ...L.awards['d_' + x.id], id: 'd_' + x.id }, isBag = it.id === BAG, turn = turns[x.id], top = a || isBag ? [] : suggestions(it, ids, turn).filter(s => s.fit < 2 && !s.has).slice(0, 3);
      return `<div class="dist ${a ? 'done' : ''}">${img(it.icon)}<span class="it-t">${itemLink({ item: it.id }, false)}<span class="small muted">${esc([typeLine(it), it.boss].filter(Boolean).join(' · '))}</span>${!a && fairKey(it) ? `<span class="fair">${turn ? turnTag(it, turn) : '<span class="pill">Either team</span>'}<span class="small muted">${esc(fairText(it))}</span></span>` : ''}</span><span class="dist-a">${a
        ? `→ ${a.p ? pName(a.p, a) : '<span class="muted">Disenchanted / bank</span>'} ${typeTag(a.type)}${awardBtns(a)}`
        : `${isBag ? `<span class="small muted">Roll in game · ${ids.filter(p => !bags.has(p)).length} of ${ids.length} can roll</span>` : ''}${top.map((s, i) => `<button class="btn small sug" data-act="quickGive" data-drop="${esc(x.id)}" data-id="${it.id}" data-p="${esc(s.p.id)}" title="Give to ${esc(s.p.name)} as main spec">${!i && s.fit === 0 ? '★ ' : ''}<span class="pl" style="${clsVar(s.p.cls)}">${esc(s.p.name)}</span>${UI.team === '40' && s.p.team ? ` <span class="tag">${esc(s.p.team)}</span>` : ''} ${s.bis ? bisTag(s.bis) : ''} <span class="muted">${s.s.ms} MS</span></button>`).join('')}<button class="btn small primary" data-act="openItem" data-id="${it.id}" data-drop="${esc(x.id)}">${isBag ? 'Pick the winner…' : 'Choose…'}</button>`}</span></div>`;
    };
    return `<div class="row"><h3 style="margin:0">Distribute loot</h3><span class="muted">${esc(teamLabel(UI.team))} · ${fmtDay(UI.date)}</span><span class="spacer"></span>${ds.length ? `<span class="pill ${left ? 'warn' : 'ok'}">${left ? left + ' left to give' : 'All handed out'}</span>` : ''}${closeBtn}</div>
      <p class="small muted" style="margin:6px 0 0">Click a name to give the item as main spec, or Choose… for everyone in the raid, off-spec and disenchant. MS = main-spec items so far in ${sizeOf(UI.team)}-man raids.</p>
      <div class="give-list tall">${[...ds.filter(x => !x.given), ...ds.filter(x => x.given)].map(row).join('') || '<div class="empty">Nothing is marked as dropped. Close this and click the items that dropped.</div>'}
      ${other.length ? `<h3 style="margin:16px 0 4px">Also given this night</h3>${other.map(awardRow).join('')}` : ''}</div>`;
  },
  // Giv et item: foreslåede spillere øverst
  give(m) {
    if (m.id === BAG) return this.bag(m);
    const it = getItem(m.id), everyone = m.all || !nightPeople().ids.length, q = norm(m.q), ony = UI.team === '40', turn = m.drop ? dropTurns()[m.drop] : ony ? nextTeam(fairCount(), fairKey(it)) : '';
    const list = suggestions(it, givePeople(m.all), turn).filter(x => !q || hits(x.p, q));
    const usable = list.filter(x => x.fit < 2), shown = m.unfit || q ? list : usable;
    const row = (x, i) => `<div class="give"><span>${i === 0 && !q && x.fit === 0 && !x.has ? '<span title="Top suggestion">★</span> ' : ''}${pName(x.p.id)}${ony && x.p.team ? ` <span class="tag">${esc(x.p.team)}</span>` : ''} <span class="small muted">${igName(x.p) ? esc(x.p.ig) + ' · ' : ''}${esc(x.p.spec || x.p.cls || 'unknown class')}</span></span><span class="pills">${x.bis ? bisTag(x.bis) : ''}${x.has ? '<span class="pill bad">has it</span>' : x.off ? `<span class="pill warn">${esc(offText({ ...x.need, off: x.need.auto }))}</span>` : ''}${x.fit === 1 ? '<span class="pill warn">not ideal</span>' : x.fit === 2 ? '<span class="pill bad">cannot use</span>' : ''}<span class="pill">${x.s.ms} MS${x.s.os ? ` +${x.s.os} OS` : ''}</span><span class="pill">${esc(it.slot)} ${x.s.slots[it.slot] || 0}</span></span><button class="btn small primary" data-act="give" data-p="${esc(x.p.id)}">Give</button></div>`;
    return itemHead(it) + bisSpecs(it) + (ony && fairKey(it) ? `<p class="fair" style="margin:12px 0 0">${turn ? turnTag(it, turn) : '<span class="pill">Either team</span>'}<span class="small muted">Main-spec so far – ${esc(fairText(it))}. Off-spec and disenchant do not count.</span></p>` : '') + `<div class="row" style="margin-top:14px"><div class="seg">${Object.entries(TYPES).filter(([k]) => k !== 'roll').map(([k, v]) => `<button class="${m.type === k ? 'active' : ''}" data-act="giveType" data-v="${k}">${v}</button>`).join('')}</div><span class="spacer"></span><span class="small muted">${esc(teamLabel(UI.team))} · ${fmtDay(UI.date)}</span></div>
      ${m.type === 'de' ? '<div class="empty"><button class="btn primary" data-act="give" data-p="">Save as disenchanted / bank</button></div>' : `
      <div class="row" style="margin-top:10px"><input type="text" id="give-q" data-inp="dlg.q" value="${esc(m.q)}" placeholder="Find player…" class="grow"><button class="btn" data-act="giveAll">${everyone ? 'Only players in the raid' : 'All players'}</button><button class="btn" data-act="addPlayer">＋ Pug</button></div>
      <p class="small muted" style="margin:10px 0 0">Suggested order: right armor and stats → does not have it${turn ? ` → on team ${esc(turn)}` : ''} → BiS, then top 5 → fewest main-spec items → fewest in this slot → longest since last item.</p>
      <div class="give-list">${shown.map(row).join('') || '<div class="empty">No one found.</div>'}
      ${shown.length < list.length ? `<button class="link" data-act="giveUnfit" style="padding:10px 4px">Show ${list.length - usable.length} who cannot use it</button>` : ''}</div>`}`;
  },
  // Onyxia-tasken: rulles i spillet. Man kan kun få én, før der startes en ny runde
  bag(m) {
    const it = getItem(m.id), got = bagGot(), q = norm(m.q), everyone = m.all || !nightPeople().ids.length, ids = givePeople(m.all), can = ids.filter(p => !got.has(p)).length;
    const list = ids.map(getP).filter(p => p && (!q || hits(p, q))).sort((a, b) => got.has(a.id) - got.has(b.id) || a.name.localeCompare(b.name));
    return itemHead(it) + `<div class="row" style="margin-top:14px"><div class="seg">${['roll', 'de'].map(k => `<button class="${m.type === k ? 'active' : ''}" data-act="giveType" data-v="${k}">${TYPES[k]}</button>`).join('')}</div><span class="spacer"></span><span class="small muted">${can} of ${ids.length} can roll</span></div>
      ${m.type === 'de' ? '<div class="empty"><button class="btn primary" data-act="give" data-p="">Save as disenchanted / bank</button></div>' : `
      <p class="small muted" style="margin:10px 0 0">Roll in game and click the winner. A player can only get one bag until a new round starts${L.settings.bagReset ? ` (this round started ${fmtDay(isoDate(new Date(L.settings.bagReset)))})` : ''}. Bags do not count as main-spec loot.</p>
      ${ids.length && !can ? '<p style="margin:10px 0 0"><b>Everyone here has a bag. Start a new round.</b></p>' : ''}
      <div class="row" style="margin-top:10px"><input type="text" id="give-q" data-inp="dlg.q" value="${esc(m.q)}" placeholder="Find player…" class="grow"><button class="btn" data-act="giveAll">${everyone ? 'Only players in the raid' : 'All players'}</button><button class="btn" data-act="addPlayer">＋ Pug</button><button class="btn ${can ? '' : 'primary'}" data-act="bagReset" ${got.size ? '' : 'disabled'}>Start a new round</button></div>
      <div class="give-list">${list.map(p => `<div class="give"><span>${pName(p.id)}${p.team ? ` <span class="tag">${esc(p.team)}</span>` : ''}</span><span class="pills">${got.has(p.id) ? '<span class="pill bad">has one this round</span>' : ''}</span>${got.has(p.id) ? '<span></span>' : `<button class="btn small primary" data-act="give" data-p="${esc(p.id)}">Won it</button>`}</div>`).join('') || '<div class="empty">No one found.</div>'}</div>`}`;
  },
  info(m) {
    const it = getItem(m.id), l = awards().filter(a => a.item === it.id);
    return itemHead(it) + `${bisSpecs(it)}<p style="margin:14px 0 6px"><b>Given ${plural(l.length, 'time')}</b></p><div class="give-list">${l.map(a => `<div class="aw"><span style="width:90px" class="muted">${fmtDay(a.date)}</span><span class="it-t">${a.p ? pName(a.p, a) : 'Disenchanted / bank'} <span class="muted">${esc(teamLabel(a.team))}</span></span>${typeTag(a.type)}</div>`).join('') || '<p class="muted">No one has got it yet.</p>'}</div>${L.items[it.id] && !BASE_ITEMS.has(it.id) ? `<div class="actions"><button class="btn danger" data-act="delItem" data-id="${it.id}">Remove from the loot table</button></div>` : ''}`;
  },
  player(m) {
    const p = getP(m.id); if (!p) return '<p>Player not found.</p><div class="actions"><button class="btn" data-act="close">Close</button></div>';
    const s = playerStats('')[p.id] || NO_STATS, sizes = ['20', '40', '10'].filter(z => s.list.some(a => sizeOf(a.team) === z));
    const sum = z => {
      const x = playerStats(z)[p.id] || NO_STATS;
      return `<div class="pills" style="margin:8px 0"><b class="sz">${z}-man</b><span class="pill ok">${x.ms} main spec</span><span class="pill warn">${x.os} off-spec</span>${SLOTS.filter(k => x.slots[k] || x.osSlots[k]).map(k => `<span class="pill">${k} <b>${(x.slots[k] || 0) + (x.osSlots[k] || 0)}</b></span>`).join('')}</div>`;
    };
    const loot = a => `<div class="aw">${img((getItem(a.item) || {}).icon)}<span class="it-t">${itemLink(a, false)}<span class="small muted">${esc([a.slot, a.boss, fmtDay(a.date), teamLabel(a.team), a.note].filter(Boolean).join(' · '))}</span></span>${typeTag(a.type)}</div>`;
    return `<div class="row"><h3 class="pl" style="margin:0;${clsVar(p.cls)}">${esc(p.name)}</h3><span class="muted">${igName(p) ? esc(p.ig) + ' · ' : ''}${esc([p.spec, p.cls].filter(Boolean).join(' '))}${teamsOf(p) ? ' · ' + esc(teamsOf(p)) : p.pug ? ' · pug' : ''}</span><span class="spacer"></span>${p.pug ? `<button class="btn small" data-act="editPlayer" data-p="${esc(p.id)}">Team / same person as</button>` : ''}${closeBtn}</div>
      ${p.changed && p.changed.log ? `<p class="small muted" style="margin:8px 0 0">${(p.changed.log || []).map(l => `${fmtDay(l.date)}: ${esc(l.from)} → ${esc(l.to)}${l.start ? ', ' + esc(l.start) : ''}.`).join(' ')}</p>` : ''}
      <div style="margin:12px 0">${sizes.map(sum).join('')}</div>
      <div class="seg" style="margin-bottom:10px"><button class="${m.bis ? '' : 'active'}" data-act="playerTab" data-v="">Loot</button><button class="${m.bis ? 'active' : ''}" data-act="playerTab" data-v="1">BiS list</button></div>
      ${bisNo(p) === undefined ? '' : `<button class="link" data-act="farmGo" data-p="${esc(p.id)}" style="margin:0 0 10px 12px">Where to get their BiS items →</button>`}
      <div class="give-list">${m.bis ? bisWishes(p, s) : s.list.map(loot).join('') || '<p class="muted">No loot yet.</p>'}</div>`;
  },
  // Ret navn, class og spec. Ved ny spec spørges der, hvor tællingen skal starte, når spilleren har fået loot.
  spec(m) {
    const p = getP(m.id), sizes = ['20', '40', '10'], st = Object.fromEntries(sizes.map(z => [z, (playerStats(z)[p.id] || NO_STATS).ms])), has = sizes.filter(z => st[z]);
    const total = has.reduce((n, z) => n + st[z], 0), roster = R.players[p.id], c = (L.change || {})[p.id];
    return `<h3>Edit ${esc(p.name)}</h3><div class="form"><label for="sp-name">Name</label><input type="text" id="sp-name" value="${esc(p.name)}" maxlength="40" autocomplete="off"><label for="sp-spec">Class / spec</label><select id="sp-spec" onchange="document.getElementById('sp-count').hidden = !this.value || this.value === this.dataset.now" data-now="${esc(p.cls + ':' + p.spec)}">${specOpts(p.cls + ':' + p.spec)}</select>${logField(p)}</div>
      <div id="sp-count" hidden>${total ? `<p style="margin:14px 0 6px"><b>${esc(p.name)} has got ${plural(total, 'main-spec item')}</b> <span class="muted">(${has.map(z => `${z}-man: ${st[z]}`).join(', ')})</span>. Where should ${esc(p.name)} start from now?</p>
      <label class="aw" style="cursor:pointer"><input type="radio" name="sp-start" value="keep" checked><span class="it-t"><b>Keep the count</b><span class="small muted">Still ${plural(total, 'item')}. Fair if the new spec uses the same gear.</span></span></label>
      <label class="aw" style="cursor:pointer"><input type="radio" name="sp-start" value="zero"><span class="it-t"><b>Start from 0</b><span class="small muted">Like a new player in the loot list. The old loot stays in the history.</span></span></label>
      <label class="aw" style="cursor:pointer"><input type="radio" name="sp-start" value="custom" id="sp-custom"><span class="it-t"><b>Start from</b><span class="small">${has.map(z => `<label class="nowrap" style="margin-right:12px">${z}-man <input type="number" min="0" max="99" class="sp-n" data-z="${z}" value="${st[z]}" style="width:60px" onfocus="document.getElementById('sp-custom').checked = true"></label>`).join('')}</span></span></label>` : '<p class="small muted">No main-spec loot yet, so the count does not change.</p>'}
      <p class="small muted">Their BiS list and the suggestions follow the new spec.</p></div>
      <p class="small muted">All their loot stays in the history, and imports still find them by their old name. ${roster && c ? `The Raid Roster says ${esc(p.orig || p.name)}, ${esc([roster.spec, roster.cls].filter(Boolean).join(' '))}.` : roster ? 'The Raid Roster is not changed.' : ''}</p>
      <div class="actions">${c ? '<button class="btn" data-act="resetSpec" style="margin-right:auto">' + (roster ? 'Use the Raid Roster again' : 'Remove the changes') + '</button>' : ''}<button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="saveSpec">Save</button></div>`;
  },
  addPlayer(m) {
    const p = (m.id && L.players[m.id]) || {}, pt = pugTeam(p.team), cur = pt.team10 ? '10:' + pt.team10 : pt.team ? '20:' + pt.team : '';
    return `<h3>${m.id ? 'Edit player' : 'Add player'}</h3><div class="form"><label for="np-name">Character</label><input type="text" id="np-name" value="${esc(p.name || m.name || '')}" autocomplete="off">${m.id ? '' : `<label for="np-spec">Class</label><select id="np-spec">${specOpts('')}</select>`}<label for="np-team">Belongs to</label><select id="np-team">${opt('', 'Pug / no team', cur)}${allTeams().filter(t => t !== '40').map(t => opt(t, teamLabel(t), cur)).join('')}</select>${m.id ? `<label for="np-same">Same person as</label><select id="np-same">${opt('', 'No one on the roster', '')}${sameOpts(p)}</select>` : ''}</div>
      <p class="small muted">${m.id ? 'Their loot history follows along. If you choose someone under "Same person as", the two become one player, also in later imports.' : `Added to the raid on ${fmtDay(UI.date)} for ${esc(teamLabel(UI.team))}. Regular raiders are best added on the Raid Roster.`}</p><div class="actions"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="savePlayer">Save</button></div>`;
  },
  editAward(m) {
    const a = L.awards[m.id], cur = canon(a.p);
    return `<h3>${itemLink(a)}</h3><div class="form"><label for="ea-p">Player</label><select id="ea-p">${opt('', 'No one (disenchanted / bank)', cur)}${cur && !getP(cur) ? opt(cur, a.pn, cur) : ''}${Object.values(players().map).sort((x, y) => x.name.localeCompare(y.name)).map(p => opt(p.id, p.name, cur)).join('')}</select><label for="ea-type">Type</label><select id="ea-type">${Object.entries(TYPES).map(([k, v]) => opt(k, v, a.type)).join('')}</select><label for="ea-team">Team</label><select id="ea-team">${teamOpts(awardTeam(a))}</select><label for="ea-date">Date</label><input type="date" id="ea-date" value="${esc(a.date)}"><label for="ea-note">Note</label><input type="text" id="ea-note" value="${esc(a.note || '')}"></div>
      <p class="small muted">Saved by ${esc((a.by || 'this browser').split('@')[0])}${a.src ? ' · from ' + esc(a.src) : ''}</p><div class="actions"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="saveAward">Save</button></div>`;
  },
  addItem() {
    return `<h3>Add an item to the loot table</h3><p class="small muted">Paste the item's Wowhead link or ID. Name, icon and slot are looked up for you.</p><div class="form"><label for="ni-id">Wowhead link / ID</label><input type="text" id="ni-id" placeholder="https://www.wowhead.com/forever/item=…"><label for="ni-boss">Drops from</label><select id="ni-boss">${opt('', 'Use what Wowhead says', '')}${Object.entries(RAIDS).map(([k, r]) => `<optgroup label="${esc(r.name)}">${r.bosses.concat('Raid Trash').map(b => opt(k + ':' + b, b, '')).join('')}</optgroup>`).join('')}</select></div><div class="actions"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="saveItem">Add</button></div>`;
  },
  people(m) {
    const su = signups(UI.date), q = norm(m.q), on = new Set(nightPeople().ids);
    const list = Object.values(players().map).filter(p => p.active && (!q || hits(p, q)))
      .sort((a, b) => (m.order[a.id] ?? 3) - (m.order[b.id] ?? 3) || a.name.localeCompare(b.name));
    return `<div class="row"><h3 style="margin:0">Who is in the raid?</h3><span class="muted">${on.size} chosen</span><span class="spacer"></span>${closeBtn}</div>
      <div class="row" style="margin-top:8px"><input type="text" id="pp-q" data-inp="dlg.q" value="${esc(m.q)}" placeholder="Find player…" class="grow"><button class="btn" data-act="peopleSignups">Add everyone signed up</button><button class="btn" data-act="peopleReset">Use the roster again</button></div>
      <div class="give-list">${list.map(p => `<label class="aw" style="cursor:pointer"><input type="checkbox" data-chg="person" data-p="${esc(p.id)}" ${on.has(p.id) ? 'checked' : ''}><span class="it-t"><span class="pl" style="${clsVar(p.cls)}">${esc(p.name)}</span> <span class="muted">${esc(p.spec || p.cls)}${teamsOf(p) ? ' · ' + esc(teamsOf(p)) : ''}</span></span>${su[p.id] ? `<span class="pill ${isComing(su[p.id]) ? 'ok' : 'warn'}">${esc(su[p.id] === 'yes' ? 'signed up' : su[p.id])}</span>` : ''}</label>`).join('')}</div>
      <div class="row" style="margin-top:12px"><input type="text" id="ev-link" value="${esc(m.ev || '')}" data-inp="dlg.ev" placeholder="Raid-Helper event link – fetches signups for this date" class="grow"><button class="btn" data-act="fetchEvent">Fetch</button></div>`;
  },
};

// ---------- 8. Handlinger ----------
const ACT = {};
const go = () => { saveUI(); render(); };
// Ny uge: den aktuelle raid-aften i denne uge, ellers holdets første raid den uge
ACT.week = d => {
  const l = weekNights(d.w), mine = l.filter(x => nights()[x].includes(UI.team));
  ACT.night({ d: d.w === resetOf(today()) ? (l.length ? currentDate(l) : today()) : mine[0] || l[0] || d.w });
};
ACT.allTeams = () => { UI.allTeams = true; render(); };
ACT.night = d => {
  UI.auto = ''; UI.allTeams = false; UI.date = d.d; UI.boss = '';
  const on = nights()[UI.date] || [];
  autoTeam(on, UI.team);
  go();
};
ACT.farmList = d => { UI.farmList = d.v; go(); };
ACT.farmGo = d => { UI.farm = 'p:' + d.p; closeDlg(); UI.dlg = null; ACT.tab({ tab: 'farm' }); };
ACT.packRaid = d => { UI.packRaid = d.v; go(); };
ACT.farmView = d => { UI.farmView = d.v; go(); };
ACT.farmBis = d => { UI.farmBis = !!d.v; go(); };
ACT.farmHave = d => { const p = farmWho().p; if (p) write({ [`have/${p.id}/${d.id}`]: (L.have[p.id] || {})[d.id] ? null : true }); };
ACT.tab = d => { UI.tab = d.tab; UI.q = ''; UI.boss = ''; history.replaceState(null, '', '#' + d.tab); go(); scrollTo(0, 0); };
// Hvert hold raider på sin egen dag: skift til holdets sidste raid, medmindre det også raidede på den valgte dato
ACT.team = d => {
  if (!d.t) UI.scope = 'all';
  else {
    UI.scope = 'team'; UI.boss = '';
    if (d.t !== UI.team) { UI.auto = ''; UI.team = d.t; if (UI.tab !== 'raid' && !teamDates(d.t).includes(UI.date)) UI.date = defaultDate(); }
  }
  go();
};
ACT.drop = d => {
  const it = getItem(d.id), full = it && fullText(it);
  if (full) return toast(`${full}. Remove one under ${otherGiven().some(a => (getItem(a.item) || {}).boss === it.boss) ? '"Already given"' : 'Dropped loot'} first${canSettings() ? ', or change the number under Settings' : ''}.`);
  if (it) write({ [`nights/${nightKey()}/drops/${uid()}`]: { item: it.id, at: Date.now(), by: CLOUD.user ? CLOUD.user.email : '' } });
};
ACT.undrop = d => {
  const x = drops().filter(y => y.item === +d.id && !y.given).pop();
  if (!x && otherGiven().some(a => a.item === +d.id)) { UI.otherOpen = true; render(); return toast('This one is already given. Remove it with ✕ under "Already given".'); }
  if (!x) return drops().some(y => y.item === +d.id) ? toast('Already handed out. Change it under Distribute loot.') : undefined;
  write({ [`nights/${nightKey()}/drops/${x.id}`]: null });
};
ACT.distribute = () => openDlg({ kind: 'dist' });
ACT.bagReset = () => { const was = L.settings.bagReset || null; write({ 'settings/bagReset': Date.now() }); toast('New bag round: everyone can roll again', { 'settings/bagReset': was }); };
ACT.limitsReset = () => { const was = L.settings.limits || null; write({ 'settings/limits': null }); toast('Standard numbers are back', { 'settings/limits': was }); };
ACT.raid = d => { UI.raid = d.r; UI.boss = ''; UI.q = ''; go(); };
ACT.boss = d => { UI.boss = UI.boss === d.b ? '' : d.b; UI.q = ''; go(); };
ACT.killedOnly = d => { UI.killedOnly = !!d.v; UI.boss = ''; go(); };
// Flyt en færdig boss op igen (eller ned), fx hvis logs tager fejl
ACT.reopen = d => { const x = doneBosses()[d.b]; write({ [`nights/${nightKey()}/open/${fbKey(d.b)}`]: x && x.open ? null : true }); };
ACT.min = d => { if (UI.min[d.k]) delete UI.min[d.k]; else UI.min[d.k] = 1; go(); };
ACT.minAll = d => { for (const k of JSON.parse(d.k)) if (d.v) UI.min[k] = 1; else delete UI.min[k]; go(); };
// Resultatet står over listen: hold det klikkede item samme sted på skærmen
ACT.needPick = (d, el) => {
  const id = +d.id, card = el.classList.contains('item'), y = el.getBoundingClientRect().top;
  UI.need = UI.need.includes(id) ? UI.need.filter(x => x !== id) : [...UI.need, id];
  go();
  const now = card && document.querySelector(`#view a.item[data-act="needPick"][data-id="${id}"]`);
  if (now) scrollBy(0, now.getBoundingClientRect().top - y);
};
ACT.needClear = () => { UI.need = []; go(); };
ACT.needSet = d => {
  const path = `need/${d.id}/${d.p}`, was = ((L.need || {})[d.id] || {})[d.p] || null, p = getP(d.p);
  write({ [path]: d.v || null });
  toast(`${p ? p.name : 'Player'} is ${needOf(+d.id, p, playerStats()).off ? 'off' : 'back on'} the list`, { [path]: was });
};
ACT.kill = d => write({ [`nights/${nightKey()}/kills/${fbKey(d.b)}`]: !isKilled(d.b) });
ACT.sort = d => { UI.sort = d.k; render(); };
ACT.more = () => { UI.more += 200; render(); };
ACT.close = closeDlg;
ACT.undo = () => { const u = UNDO; $('toast').hidden = true; UNDO = null; if (u) write(u); };
ACT.openItem = d => openDlg({ kind: 'give', id: +d.id, drop: d.drop || '', type: +d.id === BAG ? 'roll' : 'ms', q: '', back: UI.dlg });
ACT.itemInfo = d => openDlg({ kind: 'info', id: +d.id });
ACT.openPlayer = d => { if (getP(d.p)) openDlg({ kind: 'player', id: d.p, back: UI.dlg }); };
ACT.playerTab = d => { UI.dlg.bis = !!d.v; renderDialog(); };
ACT.giveType = d => { UI.dlg.type = d.v; renderDialog(); };
ACT.giveAll = () => { UI.dlg.all = !UI.dlg.all; renderDialog(); };
ACT.giveUnfit = () => { UI.dlg.unfit = true; renderDialog(); };
// Navn, slot og boss gemmes med, så historikken holder, selv hvis tabellen eller rosteret ændres
function makeAward(itemId, pid, type, extra = {}) {
  const it = getItem(itemId), p = getP(pid);
  return {
    team: UI.team, date: UI.date, item: it ? it.id : +itemId, name: it ? it.name : '', slot: it ? it.slot : 'Other', raid: it ? it.raid || '' : '', boss: it ? it.boss || '' : '',
    p: pid || '', pn: p ? p.name : '', cls: p ? p.cls : '', side: p ? p.team : '', type, at: Date.now(), by: CLOUD.user ? CLOUD.user.email : '', ...extra,
  };
}
function giveItem(itemId, drop, pid, type, back) {
  UI.dlg = back || null;
  if (drop && L.awards['d_' + drop]) { render(); return toast('Someone else has just handed this one out'); }
  if (itemId === BAG && type === 'roll' && bagGot().has(canon(pid))) { render(); return toast(`${getP(pid).name} already has a bag this round`); }
  const id = 'awards/' + (drop ? 'd_' + drop : uid()), a = makeAward(itemId, pid, type);
  write({ [id]: a });
  toast(`${a.name} → ${a.pn || 'disenchanted / bank'}`, { [id]: null });
}
ACT.give = d => { const m = UI.dlg; giveItem(m.id, m.drop, d.p, d.p ? m.type : 'de', m.back); };
ACT.quickGive = d => giveItem(+d.id, d.drop, d.p, 'ms', UI.dlg);
ACT.delAward = d => {
  const a = L.awards[d.id]; if (!a) return;
  write({ ['awards/' + d.id]: null });
  toast(`Deleted ${a.name} (${a.pn || 'disenchanted'})`, { ['awards/' + d.id]: a });
};
ACT.editAward = d => { if (L.awards[d.id]) openDlg({ kind: 'editAward', form: true, id: d.id, back: UI.dlg }); };
ACT.saveAward = () => {
  const id = UI.dlg.id, a = L.awards[id], pid = $('ea-p').value, date = $('ea-date').value;
  if (!a) { closeDlg(); return toast('This item was deleted by someone else'); }
  if (!date) return toast('Pick a date');
  const p = getP(pid), keep = pid && !p; // spilleren findes ikke længere: behold navnet
  const ch = { ...a, p: pid, pn: p ? p.name : keep ? a.pn : '', cls: p ? p.cls : keep ? a.cls : '', side: (pid === canon(a.p) && a.side) || (p ? p.team : ''), type: pid ? $('ea-type').value : 'de', team: $('ea-team').value, date, note: $('ea-note').value.trim() };
  UI.dlg = UI.dlg.back || null;
  write({ ['awards/' + id]: ch });
};
ACT.addPlayer = () => openDlg({ kind: 'addPlayer', form: true, back: UI.dlg, name: UI.dlg ? UI.dlg.q : '' });
ACT.editPlayer = d => openDlg({ kind: 'addPlayer', form: true, id: d.p, back: UI.dlg });
ACT.changeSpec = d => openDlg({ kind: 'spec', form: true, id: d.p, back: UI.dlg });
ACT.saveSpec = () => {
  const m = UI.dlg, p = getP(m.id), [cls, spec] = $('sp-spec').value.split(':'), name = $('sp-name').value.trim();
  if (!name) return toast('Write a name');
  const was = (L.change || {})[p.id] || null, renamed = name !== p.name, newSpec = !!cls && (cls !== p.cls || spec !== p.spec);
  // Navn i logs: { 'alias/...': pid }, og det der stod der før, til Undo
  const links = {}, unlink = {}, said = [], add = $('sp-log') ? $('sp-log').value : '';
  const link = (n, v) => { const k = logKey(n); links['alias/' + k] = v; unlink['alias/' + k] = L.alias[k] || null; };
  document.querySelectorAll('.sp-keep').forEach(i => { if (!i.checked) { link(i.dataset.n, null); said.push(`${i.dataset.n} is no longer linked to ${name}`); } });
  if (add) { link(add, p.id); said.push(`${name} is ${add} in the logs`); }
  if (!renamed && !newSpec) {
    UI.dlg = m.back || null;
    if (!said.length) return render();
    write(links);
    return toast(said.join('. '), unlink);
  }
  const taken = renamed && Object.values(players().map).find(x => x.id !== p.id && x.names.includes(norm(name)));
  if (taken) return toast(`${taken.name} already uses that name`);
  const ch = { ...(was || {}), log: [...((was || {}).log || [])] };
  if (renamed) {
    ch.name = name === (p.orig || p.name) ? null : name;
    ch.log.push({ date: today(), from: p.name, to: name });
    said.push(`${p.name} is now called ${name}`);
  }
  if (newSpec) {
    const mode = (document.querySelector('[name=sp-start]:checked') || {}).value || 'keep', base = {};
    if (mode === 'custom') document.querySelectorAll('.sp-n').forEach(i => { base[i.dataset.z] = Math.max(0, Math.round(+i.value) || 0); });
    const start = mode === 'zero' ? 'started from 0' : mode === 'custom' ? 'started from ' + Object.entries(base).map(([z, n]) => `${n} (${z}-man)`).join(', ') : 'kept the count';
    Object.assign(ch, { cls, spec });
    ch.log.push({ date: today(), from: `${p.spec} ${p.cls}`.trim() || '?', to: `${spec} ${cls}`, start });
    // "at" hører til since: den må ikke flyttes, når tællingen bare fortsætter
    if (mode !== 'keep') Object.assign(ch, { since: today(), at: Date.now(), base: mode === 'custom' ? base : null });
    said.push(`${name} is now ${spec} ${cls}, ${start}`);
  }
  UI.dlg = m.back || null;
  write({ ['change/' + p.id]: ch, ...links });
  toast(said.join('. '), { ['change/' + p.id]: was, ...unlink });
};
ACT.resetSpec = () => {
  const m = UI.dlg, p = getP(m.id), was = L.change[p.id], r = R.players[p.id] || {};
  if (!confirm(`${R.players[p.id] ? `Use the Raid Roster again (${[p.orig || p.name, r.spec, r.cls].filter(Boolean).join(' ')})?` : `Remove the changes to ${p.name}?`} The loot count goes back to counting all of ${p.name}'s loot.`)) return;
  UI.dlg = m.back || null;
  write({ ['change/' + p.id]: null });
  toast(`${p.orig || p.name}: changes removed`, { ['change/' + p.id]: was });
};
ACT.savePlayer = () => {
  const m = UI.dlg, name = $('np-name').value.trim(), old = (m.id && L.players[m.id]) || {}, [cls, spec] = $('np-spec') ? $('np-spec').value.split(':') : [old.cls, old.spec];
  if (!name) return toast('Write the character name');
  const to = m.id && $('np-same') && $('np-same').value;
  if (to) {
    const was = L.players[m.id]; UI.dlg = null;
    write({ ['players/' + m.id]: { ...was, same: to }, ['alias/' + fbKey(norm(was.name))]: to }); // også til næste import
    return toast(`${was.name} is now ${getP(to).name}`, { ['players/' + m.id]: was, ['alias/' + fbKey(norm(was.name))]: null });
  }
  const same = Object.values(players().map).find(p => p.names.includes(norm(name)) && p.id !== m.id);
  if (same && m.id && same.pug) return toast(`${same.name} already exists`);
  const id = m.id || (same ? same.id : 'm_' + uid()), ch = {};
  if (!same || m.id) ch['players/' + id] = { name, cls: cls || '', spec: spec || '', team: $('np-team').value };
  if (!m.id) ch[`nights/${nightKey()}/people/${id}`] = true;
  if (m.back) m.back.q = '';
  UI.dlg = same && m.id ? null : m.back || null; // slået sammen: den gamle spiller findes ikke længere
  write(ch);
  if (same) toast(m.id ? `Now the same player as ${same.name} on the roster` : `${same.name} is already in the list – added to the raid`);
};
// Første gang man retter listen, gemmes hele listen som den ser ud
function setPeople(ids) {
  const k = 'nights/' + nightKey();
  write({ [k + '/people']: Object.fromEntries(ids.map(p => [p, true])), [k + '/peopleSet']: true });
}
const gotLootTonight = pid => awards().some(a => a.date === UI.date && a.team === UI.team && a.p === pid);
ACT.dropPerson = d => {
  if (gotLootTonight(d.p)) return toast('This player got loot this night, so they stay on the list');
  setPeople(nightPeople().ids.filter(p => p !== d.p));
};
ACT.pickPeople = () => {
  const on = new Set(nightPeople().ids), su = signups(UI.date), order = {};
  for (const p in players().map) order[p] = on.has(p) ? 0 : isComing(su[p]) ? 1 : su[p] ? 2 : 3;
  openDlg({ kind: 'people', q: '', order });
};
ACT.peopleSignups = () => {
  const su = signups(UI.date), add = Object.keys(su).filter(p => isComing(su[p]) && getP(p));
  if (!add.length) return toast('No signups found for this date. Paste the event link below.');
  setPeople([...new Set([...nightPeople().ids, ...add])]);
};
ACT.peopleReset = () => { const k = 'nights/' + nightKey(); write({ [k + '/people']: null, [k + '/peopleSet']: null }); };

// Signups direkte fra Raid-Helper (samme adresse som rosteret bruger)
async function fetchSignups(ids, date) {
  const people = {}, events = {}, ch = {}, rank = ['yes', 'late', 'tentative', 'bench', 'absence'];
  for (const id of ids) {
    const res = await fetch(`https://raid-helper.xyz/api/v4/events/${id}`);
    if (!res.ok) throw new Error(`Raid-Helper answered ${res.status}`);
    const j = await res.json(), list = j.signUps || j.signups;
    if (!Array.isArray(list)) throw new Error('there are no signups in that event');
    const own = events[id] = {};
    for (const x of list) {
      const pid = String(x.userId ?? x.userid ?? ''); if (!/^\d+$/.test(pid)) continue;
      const raw = String(x.specName ?? x.spec ?? ''); let cls = String(x.className ?? x.class ?? '');
      const st = rank.slice(1).includes(cls.toLowerCase()) ? cls.toLowerCase() : 'yes';
      if (!CLASSES[cls]) cls = SPEC_CLASS[raw] || '';
      own[pid] = st;
      if (!people[pid] || rank.indexOf(st) < rank.indexOf(people[pid])) people[pid] = st;
      if (R.players[pid] || L.players[pid]) continue;
      // Ukendt spiller: "Jonas | Karakter" → "Karakter", som på rosteret
      const spec = raw.replace(/1$/, ''), parts = String(x.name || '').replace(/\([^)]*\)/g, ' ').split(/\s+-\s+|\s*[/\\|]+\s*/).map(s => s.trim()).filter(Boolean);
      ch['players/' + pid] = { name: parts.pop() || 'Unknown', discord: String(x.name || '').trim(), cls, spec: cls && CLASSES[cls][spec] ? spec : '', team: '' };
    }
  }
  ch['signups/' + date] = { people, events, at: Date.now() };
  write(ch);
  return Object.values(people).filter(isComing).length;
}
async function runFetch(ids) {
  if (UI.busy) return;
  const date = UI.date; UI.busy = true; render();
  try { const n = await fetchSignups(ids, date); toast(`${n} signed up for ${fmtDay(date)}`); }
  catch (e) { toast('Could not fetch signups: ' + e.message); }
  UI.busy = false; render();
}
ACT.refreshSignups = () => {
  const ids = eventIds(UI.date);
  if (ids.length) return runFetch(ids);
  ACT.pickPeople(); toast('No Raid-Helper event is known for this date. Paste its link at the bottom.');
};
ACT.fetchEvent = () => {
  const ids = $('ev-link').value.match(/\d{15,21}/g);
  if (!ids) return toast('Paste the event link or ID from Raid-Helper');
  UI.dlg.ev = '';
  return runFetch([...new Set([...eventIds(UI.date), ids[ids.length - 1]])]);
};

// Items der mangler i tabellen: slå op på Wowhead (kun item-ID'et sendes)
async function lookupItem(id) {
  const res = await fetch(`https://nether.wowhead.com/forever/tooltip/item/${+id}`);
  if (!res.ok) throw new Error('Wowhead does not know item ' + id);
  const j = await res.json(), html = j.tooltip || '', doc = new DOMParser().parseFromString(html, 'text/html'), txt = doc.body.textContent;
  const m = html.match(/<table width="100%"><tr><td>([^<]+)<\/td>/) || html.match(/<!--ue--><br>([A-Z][\w -]+)</), s0 = m ? m[1] : '';
  const k0 = (html.match(/<!--scstart[\d:]+--><span class="q1">([^<]+)/) || [])[1] || '';
  let slot = 'Other', kind = k0;
  if (/One-Hand|Main Hand|Two-Hand/.test(s0)) { slot = 'Weapon'; kind = `${s0} ${k0}`.trim(); }
  else if (/Off.?hand/i.test(s0)) { slot = 'Off hand'; kind = k0 || 'Held'; }
  else if (/Ranged|Thrown/.test(s0)) slot = 'Ranged';
  else if (SLOTS.includes(s0)) slot = s0;
  const by = (html.match(/Dropped by: ([^<]+)/) || [])[1] || '';
  let raid = '', boss = '';
  if (by) for (const [k, r] of Object.entries(RAIDS)) for (const b of r.bosses) if (by.startsWith(b) || b.startsWith(by)) { raid = k; boss = b; }
  const cl = (txt.match(/Classes: ((?:[A-Z][a-z]+, )*[A-Z][a-z]+)/) || [])[1] || '';
  return { name: j.name, q: +j.quality || 1, icon: j.icon || '', slot, kind, ilvl: +(txt.match(/Item Level (\d+)/) || [])[1] || 0, raid, boss, classes: Object.keys(CLASSES).filter(c => cl.includes(c)) };
}
ACT.addItem = () => openDlg({ kind: 'addItem', form: true });
ACT.saveItem = async () => {
  const v = $('ni-id').value.trim(), id = +((v.match(/item[=/:](\d+)/) || v.match(/^(\d+)$/) || [])[1] || 0), where = $('ni-boss').value;
  if (!id) return toast('Paste a Wowhead item link or ID');
  if (getItem(id)) { UI.q = getItem(id).name; UI.dlg = null; render(); return toast('That item is already in the table'); }
  let it; try { it = await lookupItem(id); } catch (e) { return toast(e.message); }
  if (where) { const i = where.indexOf(':'); it.raid = where.slice(0, i); it.boss = where.slice(i + 1); }
  if (!it.raid) return toast('Wowhead does not say who drops it. Choose the boss and press Add again.');
  UI.dlg = null; UI.q = it.name; UI.slot = UI.kind = UI.bis = '';
  write({ ['items/' + id]: it }); toast(`${it.name} added`, { ['items/' + id]: null });
};
ACT.delItem = d => { const it = L.items[d.id]; UI.dlg = null; write({ ['items/' + d.id]: null }); toast(`${it.name} removed from the table`, { ['items/' + d.id]: it }); };

// ----- Import fra addon -----
// Ligner navnet i addon'et en spiller? "Danværs Forever" ~ Danvers, "Dødensdill Ii" ~ Dødensdiller
const fold = s => norm(s).replace(/æ/g, 'e').replace(/ø/g, 'o').replace(/ß/g, 'ss');
function looksLike(raw, p) {
  const b = fold(bareName(raw));
  return p.names.map(fold).some(n => {
    if (n.length < 3 || b.length < 3) return false;
    let i = 0; while (i < n.length && n[i] === b[i]) i++;
    return i === n.length || i === b.length || i >= 7;
  });
}
function matchPlayer(raw, cls) {
  const list = Object.values(players().map), bare = norm(bareName(raw));
  const al = canon(L.alias[fbKey(bare)]); if (al && getP(al)) return { p: al, how: 'ok' };
  for (const k of [norm(raw), bare]) { const x = list.find(p => norm(p.ig) === k) || list.find(p => p.names.includes(k)); if (x) return { p: x.id, how: 'ok' }; }
  // Rosteret bruger korte navne (Abe = Abe Mad): begynder ens og ikke en anden klasse
  const c = list.filter(p => looksLike(raw, p) && (!cls || !p.cls || norm(p.cls) === norm(cls)));
  return c.length === 1 ? { p: c[0].id, how: 'guess' } : { p: '', how: 'new' };
}
const extId = ext => 'x_' + fbKey(ext);
// Marker det der allerede er gemt: samme id fra addon'et, eller samme spiller + item + dato (fx tastet ind i hånden)
function matchImport() {
  const old = awards(), used = new Set(), ids = new Set(UI.imp.rows.filter(r => r.ext).map(r => extId(r.ext)));
  for (const r of UI.imp.rows) {
    const x = r.ext && L.awards[extId(r.ext)] ? { id: extId(r.ext) } : old.find(a => !used.has(a.id) && !ids.has(a.id) && a.item === r.item && a.date === r.date && a.p === (r.p || ''));
    if (x) used.add(x.id);
    const was = r.dup; r.dup = !!x;
    if (r.dup !== was) r.on = !r.dup && !!r.date;
  }
}
ACT.impRead = async () => {
  const text = $('imp-text').value; UI.impText = text;
  let res; try { res = LootImport.parse(text); } catch (e) { return toast(e.message); }
  if (!res.rows.length) return toast(text.trim() ? 'No loot found in that text. Copy the whole export, also the first line.' : 'Paste the export text first');
  const seen = new Set();
  res.rows = res.rows.filter(r => !r.ext || (!seen.has(r.ext) && seen.add(r.ext)));
  for (const r of res.rows) { r.item = ITEM_ALIAS[r.item] || r.item; if (r.item === BAG && r.type !== 'de') r.type = 'roll'; Object.assign(r, r.raw ? matchPlayer(r.raw, r.cls) : { p: '', how: 'ok' }); }
  res.items = {}; UI.imp = res; matchImport(); render();
  // Ukendte items: hent navn og slot, så de også tæller rigtigt. De gemmes først sammen med importen.
  const miss = [...new Set(res.rows.map(r => r.item))].filter(id => !getItem(id)).slice(0, 40);
  for (const id of miss) {
    try {
      const it = res.items[id] = await lookupItem(id);
      res.rows.filter(r => r.item === id).forEach(r => { r.name = it.name; r.boss = it.boss || r.boss; });
    } catch (e) { /* navnet fra addon'et bruges */ }
    if (UI.imp !== res) return;
  }
  if (miss.length) render();
};
ACT.impCancel = () => { UI.imp = null; render(); };
ACT.impSave = () => {
  const imp = UI.imp, rows = imp.rows.filter(r => r.on);
  if (!rows.length) return;
  if (rows.some(r => !r.date)) return toast('Some rows have no date');
  const ch = {}, undo = {}, made = {}, teams = new Set(); let at = Date.now();
  const put = (k, v) => { ch[k] = v; undo[k] = null; };
  for (const r of rows) {
    const bare = norm(bareName(r.raw)); let pid = r.p;
    if (!pid && r.raw) {
      pid = made[bare];
      if (!pid) {
        pid = made[bare] = 'm_' + uid();
        const np = { name: bareName(r.raw), cls: Object.keys(CLASSES).find(x => norm(x) === norm(r.cls)) || '', spec: '', team: '' };
        put('players/' + pid, np); L.players[pid] = np; PCACHE = null;
      }
    } else if (pid && !getP(pid).names.includes(bare) && !L.alias[fbKey(bare)]) put('alias/' + fbKey(bare), pid); // husk navnet til næste gang
    const x = imp.items[r.item];
    if (x && x.raid && !getItem(r.item)) { put('items/' + r.item, x); L.items[r.item] = x; }
    const extra = { date: r.date, at: at++, src: imp.source, team: teamForRaid((getItem(r.item) || {}).raid, UI.team, pid) };
      teams.add(extra.team);
    if (!getItem(r.item)) { extra.name = r.name || 'Item ' + r.item; extra.boss = r.boss; if (x) extra.slot = x.slot; }
    if (r.note) extra.note = r.note;
    put('awards/' + (r.ext ? extId(r.ext) : uid()), makeAward(r.item, pid, pid ? r.type : 'de', extra));
  }
  UI.imp = null; UI.impText = ''; UI.date = rows.map(r => r.date).sort().pop(); UI.tab = 'history';
  if (teams.size > 1) UI.scope = 'all'; else { UI.scope = 'team'; UI.team = [...teams][0]; }
  history.replaceState(null, '', '#history');
  write(ch); toast(`${plural(rows.length, 'item')} saved for ${[...teams].map(teamLabel).join(' and ')}`, undo);
};

function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
ACT.exportCsv = () => {
  const q = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const rows = historyList().map(a => { const p = getP(a.p) || { name: a.pn, cls: a.cls }; return [a.date, teamLabel(a.team), p.name, p.ig, p.cls, a.name, a.item, a.slot, (RAIDS[a.raid] || {}).name, a.boss, a.type.toUpperCase(), a.note].map(q).join(','); });
  download(`topform-loot-${today()}.csv`, '\uFEFFdate,team,player,character,class,item,itemID,slot,raid,boss,type,note\n' + rows.join('\n'), 'text/csv');
};
ACT.exportJson = () => download(`topform-loot-backup-${today()}.json`, JSON.stringify(L, null, 1), 'application/json');
ACT.theme = () => {
  const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light';
  try { localStorage.setItem('raidroster.theme', r.dataset.theme); } catch (e) { /* ignorer */ }
};

const setH = k => v => { UI.h[k] = v; render(); };
const CHG = {
  farm: v => { UI.farm = v; go(); },
  date: v => { if (v) ACT.night({ d: v }); },
  slot: v => { UI.slot = v; render(); }, kind: v => { UI.kind = v; render(); }, bis: v => { UI.bis = v; render(); }, boss: v => { UI.boss = v; render(); },
  'h.raid': v => { UI.h.boss = ''; setH('raid')(v); }, 'h.boss': setH('boss'), 'h.slot': setH('slot'), 'h.type': setH('type'),
  impOn: (v, d, el) => { UI.imp.rows[d.i].on = el.checked; render(); },
  impType: (v, d) => { UI.imp.rows[d.i].type = v; render(); },
  impDate: (v, d) => { const r = UI.imp.rows[d.i]; r.date = v; r.on = !!v; r.dup = undefined; matchImport(); render(); },
  // Retter man navnet ét sted, rettes det for alle rækker med samme navn
  impP: (v, d) => { const raw = UI.imp.rows[d.i].raw; UI.imp.rows.filter(r => r.raw === raw).forEach(r => { r.p = v; r.how = v ? 'ok' : 'new'; }); matchImport(); render(); },
  teamOn: (v, d, el) => write({ ['settings/teamsOff/' + fbKey(d.t)]: el.checked ? null : true }),
  limit: (v, d, el) => {
    const n = Math.round(+v);
    if (!(n >= 1 && n <= 20)) { el.value = limitOf(d.r, d.b); return toast('Write a number from 1 to 20'); }
    write({ ['settings/limits/' + fbKey(d.b)]: n });
  },
  person: (v, d, el) => {
    const s = new Set(nightPeople().ids);
    if (el.checked) s.add(d.p); else if (gotLootTonight(d.p)) { el.checked = true; return toast('This player got loot this night, so they stay on the list'); } else s.delete(d.p);
    setPeople([...s]);
  },
};
document.addEventListener('click', e => {
  if (e.target.id === 'dialog' && !(UI.dlg && UI.dlg.form)) { UI.dlg = null; return renderDialog(); }
  const b = e.target.closest('[data-act]'); if (!b || !ACT[b.dataset.act]) return;
  if (b.tagName === 'A') { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); }
  ACT[b.dataset.act](b.dataset, b);
});
// Højreklik på et item fjerner ét drop igen. Et langt tryk på telefonen skal ikke gøre det.
document.addEventListener('contextmenu', e => {
  const b = e.target.closest('[data-act="drop"]'); if (!b || e.pointerType === 'touch') return;
  e.preventDefault(); ACT.undrop(b.dataset);
});
document.addEventListener('change', e => { const f = CHG[(e.target.dataset || {}).chg]; if (f) f(e.target.value, e.target.dataset, e.target); });
document.addEventListener('input', e => {
  const k = (e.target.dataset || {}).inp, v = e.target.value; if (!k) return;
  if (k === 'dlg.ev') { UI.dlg.ev = v; return; }
  if (k === 'dlg.q') { UI.dlg.q = v; const id = e.target.id, c = e.target.selectionStart; renderDialog(); $(id).focus(); $(id).setSelectionRange(c, c); return; }
  if (k === 'h.q') UI.h.q = v; else UI.q = v;
  render();
});
document.addEventListener('toggle', e => { if (e.target.classList.contains('other')) UI.otherOpen = e.target.open; if (e.target.classList.contains('done-items')) UI.doneOpen = e.target.open; if (e.target.classList.contains('need-off')) UI.needOpen[e.target.dataset.id] = e.target.open; }, true); // bliver åben, når siden tegnes igen
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && UI.dlg) closeDlg();
  if (e.key === 'Enter' && e.target.id === 'np-name') ACT.savePlayer();
  if (e.key === 'Enter' && e.target.id === 'sp-name') ACT.saveSpec();
  if (e.key === 'Enter' && e.target.id === 'council-email') ACT.addCouncil();
});

// ---------- 9. Login + fælles database ----------
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDEUumla0Beh1GCDEMss6RyS3DV4dCwrl0',
  authDomain: 'pejsen-63f0d.firebaseapp.com',
  databaseURL: 'https://pejsen-63f0d-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'pejsen-63f0d',
  storageBucket: 'pejsen-63f0d.firebasestorage.app',
  messagingSenderId: '146990349414',
  appId: '1:146990349414:web:b60a23be77aa8d807fc1a7',
};
const CLOUD = { user: null, ready: false, rules: false, connected: false, error: '', officer: false, role: '', council: null, councilError: '' };
function setStatus() {
  const el = $('sync-status'); let t = 'Saved in this browser', c = 'off';
  if (!OFFLINE && CLOUD.user) {
    c = 'warn';
    if (!CLOUD.ready) t = CLOUD.rules ? 'Only in this browser' : 'Connecting…';
    else if (!CLOUD.connected) t = 'Offline · saved when back online';
    else { t = Object.keys(PENDING).length ? 'Saving…' : 'Shared · live'; c = ''; }
  }
  el.textContent = t; el.className = 'status-dot ' + c; el.title = CLOUD.user ? `Signed in as ${CLOUD.user.email}` : '';
  $('signout').hidden = !CLOUD.user;
}
function renderGate() {
  const g = $('gate');
  if (OFFLINE || (CLOUD.user && !CLOUD.error)) { g.hidden = true; g.innerHTML = ''; return; }
  g.hidden = false;
  g.innerHTML = `<div class="dialog gate-box"><img src="logo.png" alt="" width="84" height="84" style="border-radius:18px"><h2>Topform Loot</h2>${CLOUD.error
    ? `<p class="error">${esc(CLOUD.error)}</p><div class="actions" style="justify-content:center"><button class="btn" data-act="signOut">Sign out and try another account</button></div>`
    : '<p class="muted">For Topform officers and loot council. Sign in with the Google account you were given access with.</p><div class="actions" style="justify-content:center"><button class="btn primary" data-act="signIn">Sign in with Google</button></div>'}</div>`;
}
ACT.signIn = async () => {
  try { await firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
  catch (e) { if (!/popup-closed|cancelled/.test(e.code || '')) toast('Sign-in failed: ' + e.message); }
};
ACT.signOut = () => firebase.auth().signOut();
// Loot council gemmes i /lootCouncil som officererne i /officers: mailen med "," i stedet for "."
ACT.addCouncil = async () => {
  const email = $('council-email').value.trim().toLowerCase();
  if (!/^[^\s@#$[\]/]+@[^\s@#$[\]/]+\.[^\s@#$[\]/]+$/.test(email)) return toast('Write a Google email address, e.g. name@gmail.com');
  try {
    await firebase.database().ref('lootCouncil/' + email.replace(/\./g, ',')).set(true);
    if ($('council-email')) $('council-email').value = '';
    render(); toast(`${email} can sign in to Topform Loot now`);
  } catch (e) { toast('Could not add: ' + e.message); }
};
ACT.removeCouncil = async d => {
  const email = d.key.replace(/,/g, '.');
  if (!confirm(`Remove ${email}'s access to Topform Loot?`)) return;
  try { await firebase.database().ref('lootCouncil/' + d.key).remove(); toast(`${email} removed`); }
  catch (e) { toast('Could not remove: ' + e.message); }
};
// Tegn siden igen, når der kommer nye data, men ikke mens man skriver i de store felter
const remoteRender = () => { if (!document.activeElement || !['imp-text', 'council-email'].includes(document.activeElement.id)) render(); };
function startCloud() {
  firebase.initializeApp(FIREBASE_CONFIG);
  const db = firebase.database(); let first = true;
  // Tegn ikke siden om, mens man skriver i importfeltet eller en mail
  db.ref('.info/connected').on('value', s => { CLOUD.connected = !!s.val(); setStatus(); });
  firebase.auth().onAuthStateChanged(user => {
    for (const p of ['roster', 'lootRoster', 'loot', 'lootCouncil']) db.ref(p).off();
    Object.assign(CLOUD, { user, ready: false, rules: false, error: '', officer: false, role: '', council: null, councilError: '' });
    renderGate(); setStatus();
    if (!user) return;
    const gotRoster = v => {
      if (v && v.json) { try { setRoster(JSON.parse(v.json)); } catch (e) { /* behold den gamle */ } }
      if (first) { first = false; if (!teamList().includes(UI.team)) UI.team = teamList()[0]; autoNight(); }
      remoteRender();
    };
    const denied = err => {
      CLOUD.error = /permission/i.test(err.message) ? `${user.email} does not have access. Ask a Topform officer to add your Google account under Topform Loot → Settings.` : 'Could not connect: ' + err.message;
      renderGate();
    };
    const watchCouncil = () => db.ref('lootCouncil').on('value', s => {
      CLOUD.council = s.val() || {}; CLOUD.councilError = '';
      if (UI.tab === 'settings') remoteRender();
    }, err => {
      CLOUD.councilError = /permission/i.test(err.message) ? 'The database rules are not updated yet. Paste the new rules in Firebase (Realtime Database → Rules), press Publish and reload this page.' : err.message;
      if (UI.tab === 'settings') remoteRender();
    });
    db.ref('roster').on('value', s => {
      const start = !CLOUD.officer; CLOUD.officer = true; CLOUD.role = 'officer';
      gotRoster(s.val());
      LootRoster.push(R); // hold loot councils kopi frisk
      if (start) watchCouncil();
    }, err => {
      if (!/permission/i.test(err.message)) return denied(err);
      // Ikke officer: prøv den rensede kopi, som loot council må læse
      CLOUD.officer = false;
      db.ref('lootRoster').on('value', s => { CLOUD.role = 'council'; gotRoster(s.val()); }, denied);
    });
    db.ref('loot').on('value', s => {
      const fresh = !CLOUD.ready; CLOUD.ready = true; CLOUD.rules = false;
      L = { ...emptyL(), ...(s.val() || {}) }; PCACHE = null;
      for (const [p, v] of Object.entries(PENDING)) setPath(L, p, v); // egne ændringer, der ikke er nået frem endnu
      saveLocal(); if (fresh) flush(); setStatus(); remoteRender();
    }, err => {
      CLOUD.ready = false; CLOUD.rules = /permission/i.test(err.message);
      if (!CLOUD.rules) toast('Could not read the shared loot: ' + err.message);
      setStatus(); render();
    });
  });
}

try { document.documentElement.dataset.theme = localStorage.getItem('raidroster.theme') || 'dark'; } catch (e) { /* ignorer */ }
readLocal();
autoNight();
// Står siden åben til en anden dag, skifter den selv til den aktuelle raid-aften
document.addEventListener('visibilitychange', () => { if (!document.hidden && UI.auto && UI.auto !== today() && !UI.dlg) { autoNight(); render(); } });
render(); setStatus(); renderGate();
if (!OFFLINE) startCloud();
fetchLogs(); setInterval(() => { if (!document.hidden) fetchLogs(); }, 6e5);
