'use strict';
// ============================================================
//  Raid Roster – din egen raid-planlægger
//
//  Opbygning af filen:
//   1. Spildata (klasser, specs, roller, farver)
//   2. Standard-indstillinger
//   3. Hjælpefunktioner (datoer, gem/hent)
//   4. Raid-Helper import
//   5. Roster-logik (auto-fyld, buffs, fremmøde)
//   6. Visninger (Uge, Spillere, Fremmøde, Log, Indstillinger)
//   7. Klik- og ændrings-handlinger
//
//  Alle data gemmes i browserens localStorage under nøglen STORE_KEY.
//  Tag jævnligt backup under Indstillinger → "Download backup".
// ============================================================


// ---------- 1. Spildata ----------
// Klasse → { spec: rolle }. Tilføj/ret specs her hvis jeres server har andre.
const CLASSES = {
  Warrior: { Arms: 'Melee', Fury: 'Melee', Protection: 'Tank' },
  Paladin: { Holy: 'Healer', Protection: 'Tank', Retribution: 'Melee' },
  Druid:   { Balance: 'Ranged', Feral: 'Melee', Guardian: 'Tank', Restoration: 'Healer', Dreamstate: 'Healer' },
  Rogue:   { Assassination: 'Melee', Combat: 'Melee', Subtlety: 'Melee' },
  Hunter:  { Beastmastery: 'Ranged', Marksmanship: 'Ranged', Survival: 'Ranged' },
  Priest:  { Discipline: 'Healer', Holy: 'Healer', Shadow: 'Ranged', Smite: 'Ranged' },
  Mage:    { Arcane: 'Ranged', Fire: 'Ranged', Frost: 'Ranged' },
  Warlock: { Affliction: 'Ranged', Demonology: 'Ranged', Destruction: 'Ranged' },
  Shaman:  { Elemental: 'Ranged', Enhancement: 'Melee', Restoration: 'Healer' },
};
// Klassefarver (som i spillet)
const CLASS_COLOR = {
  Warrior: '#C69B6D', Paladin: '#F48CBA', Druid: '#FF7C0A', Rogue: '#FFF468', Hunter: '#AAD372',
  Priest: '#D9D9D9', Mage: '#3FC7EB', Warlock: '#8788EE', Shaman: '#0070DD',
};
const ROLES = ['Tank', 'Healer', 'Melee', 'Ranged'];
const ROLE_LABEL = { Tank: 'Tanks', Healer: 'Healers', Melee: 'Melee', Ranged: 'Ranged' };
// Små ikoner for hver rolle: skjold, kors, sværd og sigtekorn
const ROLE_ICON = {
  Tank: '<svg viewBox="0 0 16 16"><path d="M8 1l6 2.2v4.6c0 3.4-2.5 6-6 7.2-3.5-1.2-6-3.8-6-7.2V3.2z"/></svg>',
  Healer: '<svg viewBox="0 0 16 16"><path d="M6 1.5h4v4.5h4.5v4H10v4.5H6V10H1.5V6H6z"/></svg>',
  Melee: '<svg viewBox="0 0 16 16"><path d="M14.5 1.5l-.6 3.2-6.6 6.6 1.4 1.4-1.2 1.2-1.6-1.6-2.3 2.3-1.3-1.3 2.3-2.3-1.6-1.6 1.2-1.2 1.4 1.4 6.6-6.6z"/></svg>',
  Ranged: '<svg viewBox="0 0 16 16"><path d="M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1zm0 2.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6zM8 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
};
const ROLE_ONE = { Tank: 'Tank', Healer: 'Healer', Melee: 'Melee DPS', Ranged: 'Ranged DPS' };
// Rolle-ikon (evt. med tekst). Rollens farve styres i style.css (.role-tank osv.)
const roleIcon = (role, text = '') => `<span class="role role-${role.toLowerCase()}" title="${ROLE_ONE[role]}">${ROLE_ICON[role]}${text ? `<span>${text}</span>` : ''}</span>`;
const SPEC_SHORT = {
  Protection: 'Prot', Retribution: 'Ret', Restoration: 'Resto', Enhancement: 'Enh', Elemental: 'Ele',
  Beastmastery: 'BM', Marksmanship: 'MM', Survival: 'Surv', Affliction: 'Affli', Demonology: 'Demo',
  Destruction: 'Destro', Assassination: 'Assa', Subtlety: 'Sub', Discipline: 'Disc', Balance: 'Boomkin',
  Guardian: 'Bear', Dreamstate: 'Dream',
};
// Raid-Helper skriver nogle gange "Tank" som klasse, så spec'en må afgøre klassen.
// Specs som to klasser deler har et "1" på den anden (Holy1 = Paladin).
const SPEC_CLASS = { Protection: 'Warrior', Protection1: 'Paladin', Holy: 'Priest', Holy1: 'Paladin', Restoration: 'Druid', Restoration1: 'Shaman' };
for (const [c, specs] of Object.entries(CLASSES)) for (const s of Object.keys(specs)) if (!(s in SPEC_CLASS)) SPEC_CLASS[s] = c;

// Tilmeldings-status fra Raid-Helper. "score" bruges af auto-fyld.
const STATUS = {
  yes:       { label: 'Signed up',   score: 100 },
  late:      { label: 'Late',        score: 60 },
  tentative: { label: 'Tentative',   score: 40 },
  bench:     { label: 'Bench',       score: 10 },
  absence:   { label: 'Absent',      score: -1 },
};
const STATUS_ORDER = ['yes', 'late', 'tentative', 'bench', 'absence'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];


// ---------- 2. Standard-indstillinger ----------
const DEFAULT_SETTINGS = {
  v: 12,          // version af indstillingerne (bruges til at opdatere ældre data)
  teamName: 'My guild',
  resetDay: 3, // 3 = onsdag (EU reset). Raid-ugen løber fra reset-dag til dagen før næste reset.
  raidTime: '19:45', // fast starttid for raids
  firstWeek: '2026-12-09', // første raid-uge (WoW Forever åbner 9. dec) – tidligere uger vises ikke i ugevælgeren
  // Raid-skabeloner. "lockout": raids med samme lockout kan en spiller kun være i én af pr. uge.
  // day: 0 = søndag, 1 = mandag … 4 = torsdag
  // Ugens raids som et træ: 40-man → 20-man A/B → 10-man A/AA (under A) og B/BB (under B)
  raids: [
    { id: 't40',   name: '40-man',    type: 'ony',    team: '',   size: 40, tanks: 4, healers: 10, day: 4, lockout: '40' },
    { id: 't20',   name: '20-man A',  type: 'hyjal',  team: 'A',  size: 20, tanks: 2, healers: 4, day: 1, lockout: '20' },
    { id: 't20b',  name: '20-man B',  type: 'hyjal',  team: 'B',  size: 20, tanks: 2, healers: 4, day: 1, lockout: '20' },
    { id: 't10a',  name: '10-man A',  type: 'barrow', team: 'A',  size: 10, tanks: 2, healers: 2, day: 4, lockout: '10' },
    { id: 't10aa', name: '10-man AA', type: 'barrow', team: 'AA', size: 10, tanks: 2, healers: 2, day: 4, lockout: '10' },
    { id: 't10b',  name: '10-man B',  type: 'barrow', team: 'B',  size: 10, tanks: 2, healers: 2, day: 4, lockout: '10' },
    { id: 't10bb', name: '10-man BB', type: 'barrow', team: 'BB', size: 10, tanks: 2, healers: 2, day: 4, lockout: '10' },
  ],
  // Raid-typer: hvert raid i spillet har sin egen størrelse, roller og buff-krav (se buffs[].modes)
  raidTypes: [
    { id: 'barrow', name: 'Barrow Deeps',   size: 10, tanks: 2, healers: 2 },
    { id: 'hyjal',  name: 'Hyjal Summit',   size: 20, tanks: 2, healers: 4 },
    { id: 'ony',    name: "Onyxia's Lair",  size: 40, tanks: 4, healers: 10 },
  ],
  fortyType: 'barrow', // raid-typen for "＋ Add alt run raid" på fanen "Raider alt run"
  // Raids der oprettes for hver dag på "Raider alt run": ét 20-mands og to 10-mands hold
  altRaids: [
    { id: 'a20',  name: 'Alt 20-man',   type: 'hyjal',  lockout: 'alt20' },
    { id: 'a10a', name: 'Alt 10-man A', type: 'barrow', lockout: 'alt10' },
    { id: 'a10b', name: 'Alt 10-man B', type: 'barrow', lockout: 'alt10' },
  ],
  altEventIds: [], // Raid-Helper events der er flyttet til "Raider alt run"
  altChannels: [], // Discord-kanaler hvis signups altid går til "Raider alt run"
  // 40-man raids (fanen "40-man") – bruges kun hvis raid-typen mangler
  forty: { size: 40, tanks: 4, healers: 10 },
  // Buffs der tjekkes på hvert roster. specs: tom = alle specs tæller. min = hvor mange af klassen der skal til.
  // Tilpasset WoW Forever: Battle Shout, totems, Leader of the Pack og Moonkin Aura er raid-wide,
  // og Windfury + Grace of Air er begge Air-totems, så de kræver 2 shamans.
  buffs: [
    { label: 'Kings',                                cls: 'Paladin', specs: [], min: 1 },
    { label: '2nd Paladin (Might / Wisdom)',         cls: 'Paladin', specs: [], min: 2 },
    { label: 'Windfury Totem',                       cls: 'Shaman',  specs: [], min: 1 },
    { label: '2nd Shaman (Grace of Air)',            cls: 'Shaman',  specs: [], min: 2 },
    { label: 'Fortitude & Spirit',                   cls: 'Priest',  specs: [], min: 1 },
    { label: 'Dark Inspiration (Shadow Priest)',     cls: 'Priest',  specs: ['Shadow'], min: 1 },
    { label: 'Arcane Intellect',                     cls: 'Mage',    specs: [], min: 1 },
    { label: 'Curse of the Elements',                cls: 'Warlock', specs: [], min: 1 },
    { label: 'Battle Shout',                         cls: 'Warrior', specs: [], min: 1 },
    { label: 'Leader of the Pack / Moonkin Aura',    cls: 'Druid',   specs: ['Balance', 'Feral', 'Guardian'], min: 1 },
    // "Nice to have": tæller ikke i x/y buffs, og auto-fyld giver dem halv vægt
    { label: 'Trueshot Aura (MM Hunter, ranged AP only)', cls: 'Hunter', specs: ['Marksmanship'], min: 1, optional: true },
    { label: '2nd Warlock (Curse of Recklessness)',  cls: 'Warlock', specs: [], min: 2, optional: true },
    { label: 'Faerie Fire (armor reduction)',        cls: 'Druid',   specs: [], min: 1, modes: { barrow: 'nice', hyjal: 'need', ony: 'need' } },
    // Onyxia: ildmodstand (raid-wide). Fire Resistance Totem bruger shamanens Fire-totem-plads.
    { label: 'Fire Resistance Aura (Paladin)',       cls: 'Paladin', specs: [], min: 1, modes: { barrow: 'off', hyjal: 'off', ony: 'nice' } },
    { label: 'Fire Resistance Totem (Shaman)',       cls: 'Shaman',  specs: [], min: 1, modes: { barrow: 'off', hyjal: 'off', ony: 'nice' } },
  ],
  benchBonus: 30,   // auto-fyld: ekstra point pr. gang spilleren har siddet på bænk de sidste 4 uger
  prioBonus: 50,    // auto-fyld: ekstra point til spillere markeret "Prio"
  earlierBonus: 120, // auto-fyld: ekstra point til spillere der allerede har raidet tidligere samme uge (fx torsdag → mandag)
  buffWeight: 40,    // auto-fyld: point for at dække en manglende buff ("nice to have" giver det halve)
  teamWeight: 30,    // auto-fyld: point for spillerens foretrukne hold (Players-fanen). Under buffWeight = buffs vinder
  pointsPerBoss: 1,  // attendance: point pr. boss man var med til at dræbe (fra Warcraft Logs)
  benchFactor: 1,    // attendance: bænkede får raidets antal bosser × denne faktor (1 = fuld credit)
  // Hold: hvert 10- og 20-mands raid har et hold, og spillere kan have et foretrukket hold i hver størrelse (Players-fanen)
  teams: { '20': ['A', 'B'], '10': ['A', 'AA', 'B', 'BB'] },
};


// ---------- 3. Hjælpefunktioner ----------
const STORE_KEY = 'raidroster.v1';
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);

// Datoer gemmes som tekst "ÅÅÅÅ-MM-DD"
const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s, n) => { const d = parseIso(s); d.setDate(d.getDate() + n); return isoDate(d); };
const today = () => isoDate(new Date());
const fmtDay = s => parseIso(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
// Raidets dag(e): "Thu 10 Dec", eller "Thu 10 Dec + Mon 14 Dec" når det fortsætter en anden dag
const raidDays = r => fmtDay(r.date) + (r.cont && r.cont !== r.date ? ' + ' + fmtDay(r.cont) : '');
const fmtShort = s => parseIso(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
// Ugens id = datoen for reset-dagen der starter raid-ugen
function resetOf(s) {
  const d = parseIso(s);
  d.setDate(d.getDate() - ((d.getDay() - S.settings.resetDay + 7) % 7));
  return isoDate(d);
}
function isoWeek(s) {
  const d = parseIso(s);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const jan4 = new Date(d.getFullYear(), 0, 4, 12);
  return 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
}
const weekLabel = wid => `Week ${isoWeek(wid)}`;
const weekSpan = wid => `${fmtShort(wid)} – ${fmtShort(addDays(wid, 6))}`;

const roleOf = (c, s) => (CLASSES[c] && CLASSES[c][s]) || 'Ranged';
const shortSpec = s => SPEC_SHORT[s] || s;
const clsColor = c => CLASS_COLOR[c] || 'var(--line)';
const capFirst = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const nameKey = n => String(n || '').trim().toLowerCase().replace(/[\s-]+/g, '-');

// Discord-navne som "Jonas | Karakternavn" → "Karakternavn"
function guessChar(name) {
  const clean = String(name || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const parts = clean.split(/\s+-\s+|\s*[\/\\|]+\s*/).map(x => x.trim()).filter(Boolean);
  const last = parts.length ? parts[parts.length - 1] : clean;
  return last.split(' ').filter(Boolean).map(capFirst).join(' ') || clean;
}

// --- Gem og hent ---
// To-do: opgaver fra Claude til ejeren af siden (lægges ind én gang)
const CLAUDE_TODOS = [
  'Create the free Cloudflare Worker for Raid-Helper (code in tools/raidhelper-worker.js, with SERVER_ID and RH_KEY from /apikey) and paste its address in Settings → Raid-Helper',
  'Paste the Discord link to the signup channel in Settings → Raid-Helper (right-click the channel → Copy Link)',
  'Save the Warcraft Logs API key on the Log Analysis page once that page is published',
  'After the first raid on 10 Dec: paste the Warcraft Logs link under each raid (Fetch log) and check Points and Avg parse in Attendance',
  'Ask the other raid leaders to sign in once and check they can edit (Settings → Access)',
];
// Runde 2 (7. dec.): Discord-opslag i #roster og automatiske logs
const CLAUDE_TODOS_2 = [
  'Discord: create a webhook on #roster (Edit Channel → Integrations → Webhooks → New Webhook → Copy Webhook URL) and paste it in Settings → Discord',
  'Warcraft Logs: paste Topform\'s guild page from warcraftlogs.com in Settings → Warcraft Logs (logs must be uploaded with the guild Topform chosen)',
  '#logs: create a Discord bot (discord.com/developers → New Application → Bot), turn on Message Content Intent, invite it to the server with View Channel + Read Message History on #logs, and add DISCORD_BOT and LOGS_CHANNEL_ID to the Cloudflare Worker – then paste the Worker address in Settings → Warcraft Logs → #logs address',
  'Leave Settings → Raid-Helper → Signup channel empty: signups are in both #raid-torsdag and #raid-mandag',
];
// Runde 3 (8. dec.): funktionstest – ting der skal tjekkes, når opsætningen er lavet
const CLAUDE_TODOS_3 = [
  'After saving the Warcraft Logs API key: check that it says "saved for all raid leaders". If it says "this browser only", the Firebase rules must let raid leaders write /wcl',
  'After the Worker is set up: open the Worker address + /signup?day=thu and + /logs in the browser and check that neither shows an "error"',
];
function seedTodos(st) {
  const at = Date.now();
  if (st.todoSeed < 1) { for (const text of CLAUDE_TODOS) st.todos.push({ id: uid(), text, for: 'Site owner', by: 'Claude', at, done: false }); st.todoSeed = 1; }
  if (st.todoSeed < 2) { for (const text of CLAUDE_TODOS_2) st.todos.push({ id: uid(), text, for: 'Site owner', by: 'Claude', at, done: false }); st.todoSeed = 2; }
  if (st.todoSeed < 3) {
    // "Log Analysis"-siden blev aldrig lavet – nøglen gemmes nu i Settings → Warcraft Logs
    for (const t of st.todos) if (/Log Analysis page/.test(t.text)) t.text = 'Save the Warcraft Logs API key in Settings → Warcraft Logs (create a client at warcraftlogs.com/api/clients)';
    for (const text of CLAUDE_TODOS_3) st.todos.push({ id: uid(), text, for: 'Site owner', by: 'Claude', at, done: false });
    st.todoSeed = 3;
  }
  if (st.todoSeed < 4) {
    // Lavet af Claude 8. dec. (v38): krydses af én gang
    const DONE_4 = [/enhanc.*shaman/i, /AI selv sletter/i, /barrow/i];
    for (const t of st.todos) if (!t.done && DONE_4.some(re => re.test(t.text))) { t.done = true; t.doneBy = 'Claude'; t.doneAt = at; }
    st.todoSeed = 4;
  }
}

function normalize(s) {
  s = s || {};
  const out = {
    // Gemte indstillinger uden versionsnummer er version 1 (før de faste torsdag/mandag-dage)
    settings: { ...clone(DEFAULT_SETTINGS), ...(s.settings || {}), v: s.settings ? (s.settings.v || 1) : DEFAULT_SETTINGS.v },
    players: s.players || {},
    weeks: s.weeks || {},
    log: s.log || [],
    todos: s.todos || [],
    todoSeed: s.todoSeed || 0,
  };
  // Raid comps: fri sandkasse (fanen "Raid comps"), uafhængig af signups og uger
  out.comp = normalizeComp(s.comp, out.players);
  // Ældre data: byg raid-dage ud fra raidenes datoer
  for (const w of Object.values(out.weeks)) fixWeek(w);
  // 40-man har sine egne uger med samme opbygning som 20 & 10-man (raid-dage oprettes ved import)
  const f = s.forty || {};
  out.forty = { weeks: f.weeks || {} };
  // Ældre 40-man data: en liste af raids → læg hvert raid i sin uge med en raid-dag
  for (const r of (f.raids || [])) {
    const wid = resetWith(r.date, out.settings.resetDay);
    const w = out.forty.weeks[wid] = out.forty.weeks[wid] || emptyWeek();
    let day = w.days.find(x => x.date === r.date);
    if (!day) { day = newDay(r.date); w.days.push(day); w.days.sort((a, b) => a.date.localeCompare(b.date)); }
    day.events = r.events || [];
    day.signups = mergeEvents(day.events);
    day.eventTitle = day.events.map(e => e.title).join(' + ');
    if (r.time) day.time = r.time;
    delete r.events;
    w.raids.push(r);
  }
  for (const w of Object.values(out.forty.weeks)) { fixWeek(w); for (const r of w.raids) r.forty = true; }
  migrate(out);
  seedTodos(out);
  return out;
}
function fixWeek(w) {
  if (!w.days) {
    w.days = [];
    for (const r of w.raids) {
      if (w.days.some(d => d.date === r.date)) continue;
      w.days.push({ ...newDay(r.date), signups: r.signups || [], eventId: r.eventId || '', eventTitle: r.eventTitle || '' });
    }
  }
  for (const d of w.days) d.overrides = d.overrides || {};
  w.notes = w.notes || '';
  w.final = !!w.final;
  w.posted = !!w.posted;
}
const emptyWeek = () => ({ raids: [], days: [], notes: '', final: false, posted: false });
const newDay = date => ({ date, signups: [], eventId: '', eventTitle: '', importedAt: null, overrides: {} });
// Ugens id ud fra en reset-dag (bruges før S findes)
function resetWith(date, resetDay) {
  const d = parseIso(date);
  d.setDate(d.getDate() - ((d.getDay() - resetDay + 7) % 7));
  return isoDate(d);
}

// Opdatér ældre data til nyeste version af indstillingerne
function migrate(st) {
  const set = st.settings;
  if ((set.v || 1) < 2) {
    // Faste raid-dage: 10-man A/B torsdag, 20-man mandag, kl. 19:45
    for (const t of set.raids) {
      if (t.id === 't20') t.day = 1;
      if (t.id === 't10a' || t.id === 't10b') t.day = 4;
    }
    set.raidTime = set.raidTime || '19:45';
    // Kommende uger uden tilmeldinger eller rosters bygges om med de nye dage
    const d = new Date(); d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() - set.resetDay + 7) % 7));
    const thisWeek = isoDate(d);
    for (const [wid, w] of Object.entries(st.weeks)) {
      const untouched = w.days.every(x => !x.signups.length && !Object.keys(x.overrides).length) && w.raids.every(r => !r.roster.length);
      if (wid >= thisWeek && untouched) createWeek(wid, st);
    }
    set.v = 2;
  }
  if (set.v < 3) {
    // Salvation er lavet om: buffen hedder nu bare "Kings"
    for (const b of set.buffs) if (b.label === 'Kings / Salvation') b.label = 'Kings';
    set.v = 3;
  }
  if (set.v < 4) {
    // Buff-listen tilpasset WoW Forever: tydeligere navne + 2nd Shaman og Shadow Priest
    const rename = { '2nd Paladin': '2nd Paladin (Might / Wisdom)', '2. Paladin': '2nd Paladin (Might / Wisdom)', 'Fortitude': 'Fortitude & Spirit', 'Moonkin / LotP': 'Leader of the Pack / Moonkin Aura' };
    for (const b of set.buffs) if (rename[b.label]) b.label = rename[b.label];
    const has = (cls, min, spec) => set.buffs.some(b => b.cls === cls && b.min === min && (spec ? b.specs.includes(spec) : true));
    if (!has('Shaman', 2)) set.buffs.splice(set.buffs.findIndex(b => b.cls === 'Shaman') + 1 || set.buffs.length, 0, { label: '2nd Shaman (Grace of Air)', cls: 'Shaman', specs: [], min: 2 });
    if (!has('Priest', 1, 'Shadow')) set.buffs.splice(set.buffs.findIndex(b => b.cls === 'Priest') + 1 || set.buffs.length, 0, { label: 'Dark Inspiration (Shadow Priest)', cls: 'Priest', specs: ['Shadow'], min: 1 });
    set.v = 4;
  }
  if (set.v < 5) {
    // Dobbelttjek af WoW Forever (dec. 2026): Trueshot Aura og en 2. Warlock (to curses) som "nice to have"
    if (!set.buffs.some(b => b.cls === 'Hunter')) set.buffs.push({ label: 'Trueshot Aura (MM Hunter)', cls: 'Hunter', specs: ['Marksmanship'], min: 1, optional: true });
    if (!set.buffs.some(b => b.cls === 'Warlock' && b.min === 2)) set.buffs.push({ label: '2nd Warlock (Curse of Recklessness)', cls: 'Warlock', specs: [], min: 2, optional: true });
    set.v = 5;
  }
  if (set.v < 6) {
    // Raid-typer (Barrow Deeps / Hyjal Summit / Onyxia's Lair) med hver sin opsætning
    if (!set.raidTypes) set.raidTypes = clone(DEFAULT_SETTINGS.raidTypes);
    const ony = set.raidTypes.find(t => t.id === 'ony');
    if (ony && set.forty) Object.assign(ony, { size: set.forty.size, tanks: set.forty.tanks, healers: set.forty.healers });
    set.fortyType = set.fortyType || 'ony';
    const typeBySize = n => (set.raidTypes.find(t => t.size === +n) || set.raidTypes[0]).id;
    for (const t of set.raids) if (!t.type) t.type = typeBySize(t.size);
    // Buffs: "nice to have" bliver til en indstilling pr. raid-type; Salvation findes ikke; Trueshot = kun ranged AP
    for (const b of set.buffs) {
      if (b.label === 'Trueshot Aura (MM Hunter)') b.label = 'Trueshot Aura (MM Hunter, ranged AP only)';
      if (!b.modes) b.modes = Object.fromEntries(set.raidTypes.map(t => [t.id, b.optional ? 'nice' : 'need']));
    }
    set.buffs = set.buffs.filter(b => !/salvation/i.test(b.label));
    for (const nb of DEFAULT_SETTINGS.buffs.filter(b => b.modes)) {
      if (!set.buffs.some(b => b.label === nb.label)) set.buffs.push(clone(nb));
    }
    // Eksisterende raids får en type ud fra deres skabelon eller størrelse
    const tplType = Object.fromEntries(set.raids.map(t => [t.id, t.type]));
    for (const w of [...Object.values(st.weeks), ...Object.values(st.forty.weeks)]) {
      for (const r of w.raids) if (!r.type) r.type = r.forty ? set.fortyType : (tplType[r.tpl] || typeBySize(r.size));
    }
    set.v = 6;
  }
  if (set.v < 7) {
    // Hold pr. raid-størrelse (20-man A/B, 10-man A/AA/B/BB) og flere off-specs pr. spiller
    set.teams = set.teams || clone(DEFAULT_SETTINGS.teams);
    const tplTeam = { t10a: 'A', t10b: 'B', t20: 'A' };
    for (const t of set.raids) if (!t.team && tplTeam[t.id]) t.team = tplTeam[t.id];
    const byTpl = Object.fromEntries(set.raids.map(t => [t.id, t]));
    for (const w of Object.values(st.weeks)) for (const r of w.raids) if (!r.team && byTpl[r.tpl]) r.team = byTpl[r.tpl].team || '';
    for (const p of Object.values(st.players)) {
      // Gammelt "foretrukket raid" (skabelon-id) → hold i den rigtige størrelse
      if (p.team && byTpl[p.team]) {
        const t = byTpl[p.team];
        const cat = (set.raidTypes.find(x => x.id === t.type) || t).size <= 10 ? 'team10' : 'team20';
        p[cat] = t.team || '';
      }
      delete p.team;
      // Én off-spec → liste af off-specs
      if (!Array.isArray(p.offspecs)) p.offspecs = p.offspec ? [p.offspec] : [];
      delete p.offspec;
    }
    set.v = 7;
  }
  if (set.v < 8) {
    // Ét samlet hold pr. spiller: 10-mands hold → dets 20-mands hold → 40-mands holdet
    const t20 = set.teams['20'] || [];
    const parent = t10 => t20.filter(t => t10.startsWith(t)).sort((a, b) => b.length - a.length)[0] || '';
    for (const p of Object.values(st.players)) {
      if (p.team10) p.team20 = parent(p.team10) || p.team20 || '';
      p.team40 = !!(p.team40 || p.team10 || p.team20);
    }
    set.v = 8;
  }
  if (set.v < 9) {
    // Én samlet raid-side: 40-man → 20-man A/B → 10-man A/AA/B/BB i de samme uger
    const def = Object.fromEntries(DEFAULT_SETTINGS.raids.map(t => [t.id, t]));
    const t20 = set.raids.find(t => t.id === 't20');
    if (t20 && t20.name === '20-man') t20.name = '20-man A';
    for (const id of ['t40', 't20b', 't10aa', 't10bb']) if (!set.raids.some(t => t.id === id)) set.raids.push(clone(def[id]));
    const order = DEFAULT_SETTINGS.raids.map(t => t.id);
    set.raids.sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99));
    // 40-man raids flyttes fra deres egne uger ind i de fælles uger
    for (const [wid, fw] of Object.entries(st.forty.weeks || {})) {
      const w = st.weeks[wid] = st.weeks[wid] || emptyWeek();
      for (const fd of fw.days) {
        const d = w.days.find(x => x.date === fd.date);
        if (!d) { w.days.push(fd); continue; }
        // Samme dag findes: slå events sammen
        const evs = d.events || (d.signups.length ? [{ id: d.eventId, title: d.eventTitle, signups: d.signups }] : []);
        d.events = [...evs, ...(fd.events || [])];
        d.signups = mergeEvents(d.events);
        d.eventTitle = d.events.map(e => e.title).join(' + ');
      }
      w.days.sort((a, b) => a.date.localeCompare(b.date));
      for (const r of fw.raids) { r.forty = false; r.tpl = r.tpl || 't40'; w.raids.push(r); }
    }
    st.forty.weeks = {};
    // Kommende uger får de nye raids (eksisterende raids og rosters røres ikke)
    const d0 = new Date(); d0.setHours(12, 0, 0, 0);
    d0.setDate(d0.getDate() - ((d0.getDay() - set.resetDay + 7) % 7));
    const thisWeek = isoDate(d0);
    for (const [wid, w] of Object.entries(st.weeks)) {
      if (wid < thisWeek) continue;
      for (const r of w.raids) if (r.tpl === 't20' && r.name === '20-man') r.name = '20-man A';
      for (const tpl of set.raids) {
        if (w.raids.some(r => r.tpl === tpl.id)) continue;
        const date = addDays(wid, (tpl.day - set.resetDay + 7) % 7);
        if (!w.days.some(x => x.date === date)) { w.days.push(newDay(date)); w.days.sort((a, b) => a.date.localeCompare(b.date)); }
        w.raids.push(newRaid(withType(tpl, st), date));
      }
    }
    set.v = 9;
  }
  if (set.v < 10) {
    // (8. dec.) "Alt run"-flaget på Barrow Deeps blev taget af igen
    set.v = 10;
  }
  if (set.v < 11) {
    // Fanen "Raider alt run" genbruger den gamle 40-man-fane: nye alt runs er Barrow Deeps
    if ((set.raidTypes || []).some(t => t.id === 'barrow')) set.fortyType = 'barrow';
    for (const t of set.raidTypes || []) delete t.alt;
    set.v = 11;
  }
  if (set.v < 12) {
    // "Raider alt run": 20-mands + 2× 10-mands hold pr. dag, og events man har flyttet derover
    if (!Array.isArray(set.altRaids)) set.altRaids = clone(DEFAULT_SETTINGS.altRaids);
    if (!Array.isArray(set.altEventIds)) set.altEventIds = [];
    if (!Array.isArray(set.altChannels)) set.altChannels = [];
    set.v = 12;
  }
}
// Hold-kategori ud fra raidets størrelse: '10', '20' eller null (40-man har ingen hold)
const teamCat = r => (r.size <= 10 ? '10' : r.size <= 20 ? '20' : null);

// Hold-hierarki: 20-man A/B → 10-man A/AA (under A) og B/BB (under B).
// Et 10-mands hold hører til det 20-mands hold, hvis navn det starter med (AA → A).
function teamParent(t10) {
  return (S.settings.teams['20'] || []).filter(t => t10.startsWith(t)).sort((a, b) => b.length - a.length)[0] || '';
}
// Spillerens samlede hold-valg som én værdi: '', '40', '20:A', '10:AA' …
const teamValue = p => (p.team10 ? '10:' + p.team10 : p.team20 ? '20:' + p.team20 : '');
function setTeam(p, val) {
  const [cat, t] = val.split(':');
  p.team40 = false; // 40-man har ikke hold
  p.team20 = cat === '20' ? t : cat === '10' ? teamParent(t) : '';
  p.team10 = cat === '10' ? t : '';
}
const teamLabel = val => {
  if (!val) return 'none';
  const [cat, t] = val.split(':');
  return `${cat}-man ${t}`;
};
// Én stor liste: 40-man, så 20-mands holdene, så 10-mands holdene (med deres 20-mands hold)
function teamOptions(cur) {
  const t20 = S.settings.teams['20'] || [], t10 = S.settings.teams['10'] || [];
  const opt = (v, l) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  return opt('', 'None')
    + `<optgroup label="20-man">${t20.map(t => opt('20:' + t, `20-man ${t}`)).join('')}</optgroup>`
    + `<optgroup label="10-man">${t10.map(t => opt('10:' + t, `10-man ${t}${teamParent(t) ? ` (20-man ${teamParent(t)})` : ''}`)).join('')}</optgroup>`;
}

// Raid-typens størrelse og roller lægges på en skabelon, før et raid oprettes
function withType(tpl, st = S) {
  const ty = st.settings.raidTypes && st.settings.raidTypes.find(x => x.id === tpl.type);
  return ty ? { ...tpl, size: ty.size, tanks: ty.tanks, healers: ty.healers } : tpl;
}
const typeOf = r => (S.settings.raidTypes || []).find(t => t.id === r.type);
// Hvilke buffs gælder for et raid: "need" (nødvendig), "nice" (nice to have) eller "off" (skjult) pr. raid-type
function raidBuffs(r) {
  return S.settings.buffs
    .map(b => ({ ...b, mode: (b.modes && b.modes[r.type]) || (b.optional ? 'nice' : 'need') }))
    .filter(b => b.mode !== 'off')
    .map(b => ({ ...b, optional: b.mode === 'nice' }));
}

// Tilmeldinger for en raid-dag, inkl. de ændringer officerer har lavet i Availability
function daySignups(day) {
  const list = clone(day.signups || []);
  for (const [pid, st] of Object.entries(day.overrides || {})) {
    const i = list.findIndex(x => x.p === pid);
    if (st === 'none') { if (i >= 0) list.splice(i, 1); continue; }
    if (i >= 0) { list[i].st = st; continue; }
    const p = S.players[pid];
    if (!p) continue;
    list.push({ p: pid, n: p.name, st, opts: p.cls && p.spec ? [{ c: p.cls, s: p.spec }] : [], t: Date.now() });
  }
  return list;
}
// Hvert raid får tilmeldingerne fra raid-dagen med samme dato
function syncWeek(w) {
  for (const r of w.raids) {
    const day = w.days.find(d => d.date === r.date);
    r.signups = day ? daySignups(day) : [];
  }
}
// Opret en ny uge med raid-dage og raids ud fra skabelonerne
function createWeek(wid, st = S) {
  const w = { raids: [], days: [], notes: '', final: false, posted: false };
  for (const tpl of st.settings.raids) {
    const date = addDays(wid, (tpl.day - st.settings.resetDay + 7) % 7);
    if (!w.days.some(d => d.date === date)) w.days.push({ date, signups: [], eventId: '', eventTitle: '', importedAt: null, overrides: {} });
    const r = newRaid(withType(tpl, st), date);
    // "Continues": raidet fortsætter en anden dag samme uge (samme hold og lockout), fx 20-man torsdag → mandag
    if (tpl.cont !== undefined && tpl.cont !== '' && +tpl.cont !== +tpl.day) {
      r.cont = addDays(wid, (+tpl.cont - st.settings.resetDay + 7) % 7);
      if (r.cont < r.date) [r.date, r.cont] = [r.cont, r.date]; // første dag i lockout-ugen først
    }
    w.raids.push(r);
  }
  w.days.sort((a, b) => a.date.localeCompare(b.date));
  st.weeks[wid] = w;
  return w;
}

// 40-man: slå tilmeldinger fra flere Raid-Helper events sammen til én liste pr. spiller
function mergeEvents(events) {
  const people = {};
  for (const ev of events) for (const su of ev.signups) {
    const prev = people[su.p];
    if (!prev) { people[su.p] = clone(su); continue; }
    for (const o of su.opts) if (!prev.opts.some(q => q.c === o.c && q.s === o.s)) prev.opts.push(o);
    if (STATUS_ORDER.indexOf(su.st) < STATUS_ORDER.indexOf(prev.st)) prev.st = su.st; // bedste status vinder
    if (su.t && (!prev.t || su.t < prev.t)) prev.t = su.t;
  }
  return Object.values(people);
}
function syncAll() { for (const w of [...Object.values(S.weeks), ...Object.values(S.forty.weeks)]) syncWeek(w); }
// Et 40-man raid på en dato
// Fanen "Raider alt run" (S.forty.weeks): egne raid-dage, egne Raid-Helper-signups og egne raids.
// Den rører ikke main-raidene: egen lockout, tæller ikke i Attendance eller Points.
// Flyt en raid-dag mellem Raids og Raider alt run. Eventsene og deres Discord-kanal huskes,
// så alle senere signups fra den kanal også havner på Raider alt run (og tilbage, hvis man flytter den tilbage).
function moveDayBetween(wid, date, toAlt) {
  const from = (toAlt ? S.weeks : S.forty.weeks)[wid];
  const day = from && from.days.find(x => x.date === date);
  if (!day) return null;
  const box = toAlt ? S.forty.weeks : S.weeks;
  const to = box[wid] = box[wid] || (toAlt ? emptyWeek() : createWeek(wid));
  const evsOf = x => x.events || (x.signups.length ? [{ id: x.eventId, title: x.eventTitle, signups: x.signups }] : []);
  const old = to.days.find(x => x.date === date);
  if (old) { old.events = [...evsOf(old), ...evsOf(day)]; fortyDayFromEvents(old); }
  else { to.days.push(day); to.days.sort((a, b) => a.date.localeCompare(b.date)); }
  from.days = from.days.filter(x => x !== day);
  if (toAlt && !to.raids.some(r => r.date === date)) to.raids.push(...newAltDayRaids(date));
  const evs = evsOf(day);
  const ids = new Set(S.settings.altEventIds || []), chans = new Set(S.settings.altChannels || []);
  for (const e of evs) for (const id of String(e.id || '').split('+').filter(Boolean)) toAlt ? ids.add(id) : ids.delete(id);
  for (const e of evs) if (e.channelId) toAlt ? chans.add(String(e.channelId)) : chans.delete(String(e.channelId));
  S.settings.altEventIds = [...ids]; S.settings.altChannels = [...chans];
  return day.eventTitle || evs.map(e => e.title).join(' + ');
}
// Et event der er flyttet til alt run, men importeret før kanalen blev gemt: husk dets kanal nu
function learnAltChannel(ev) {
  if (!ev.channelId || !(S.settings.altEventIds || []).includes(String(ev.id))) return;
  const chans = new Set(S.settings.altChannels || []);
  if (!chans.has(ev.channelId)) { chans.add(ev.channelId); S.settings.altChannels = [...chans]; }
}
// Én gang (8. dec.): "Barrow Deeps rep run" fredag 11. dec. flyttes fra Raids til Raider alt run
function autoMoveAlt() {
  if (CLOUD.enabled && !CLOUD.ready) return;
  if (S.settings.altMoveSeed >= 1) return;
  let n = 0;
  for (const [wid, w] of Object.entries(S.weeks)) {
    for (const d of w.days.slice()) {
      const titles = [d.eventTitle, ...(d.events || []).map(e => e.title)].join(' ');
      if (/barrow deeps rep run/i.test(titles) && moveDayBetween(wid, d.date, true) !== null) n++;
    }
  }
  S.settings.altMoveSeed = 1;
  if (n) log(`Moved ${n} "Barrow Deeps rep run" day${n > 1 ? 's' : ''} to Raider alt run`);
  save();
}
// Ugens raids for en ny dag på "Raider alt run" (Settings: altRaids)
function newAltDayRaids(date) {
  const tpls = S.settings.altRaids && S.settings.altRaids.length ? S.settings.altRaids : null;
  if (!tpls) return [newFortyRaid(date)];
  return tpls.map(t => { const r = newRaid(withType({ ...t, size: 10, tanks: 2, healers: 2 }), date); r.forty = true; return r; });
}
function newFortyRaid(date) {
  const ty = (S.settings.raidTypes || []).find(t => t.id === S.settings.fortyType);
  const f = ty || S.settings.forty;
  const r = newRaid(withType({ id: 'alt', name: 'Alt run', type: ty ? ty.id : '', size: f.size, tanks: f.tanks, healers: f.healers, lockout: 'alt' }), date);
  r.forty = true;
  return r;
}

// Den aktive fane bestemmer, hvilke uger der vises: 20 & 10-man (S.weeks) eller 40-man (S.forty.weeks)
const isForty = () => UI.tab === 'forty';
const WK = () => (isForty() ? S.forty.weeks : S.weeks);
const tabTag = () => (isForty() ? 'Alt run ' : ''); // til log-beskeder
function loadState() {
  try { const raw = localStorage.getItem(STORE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
function saveNow() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { toast('Could not save: ' + e.message); }
  if (typeof CLOUD !== 'undefined' && CLOUD.ready) pushCloud();
}
let saveTimer;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 150); }
window.addEventListener('beforeunload', saveNow);

// Hele appens data
let S = normalize(loadState());
// Midlertidig tilstand for skærmen (gemmes ikke)
const UI = { tab: location.hash.slice(1) || 'week', weekId: resetOf(today()), autoWeek: true, fortyWeekId: resetOf(today()), imp: null, playerFilter: '', undo: [], snap: null };
// UI.wid = den viste uge på den aktive fane (hver fane husker sin egen uge)
Object.defineProperty(UI, 'wid', {
  get() { return isForty() ? UI.fortyWeekId : UI.weekId; },
  // Vælger man selv en uge, stopper siden med at skifte uge automatisk
  set(v) { UI.autoWeek = false; if (isForty()) UI.fortyWeekId = v; else UI.weekId = v; },
});


// Den mest relevante uge: denne raid-uge (dog tidligst "First raid week").
// Raid-ugen skifter på reset-dagen (onsdag), så fra onsdag vises den nye uge.
function relevantWeek() {
  const cur = resetOf(today());
  const first = S.settings.firstWeek ? resetOf(S.settings.firstWeek) : cur;
  return first > cur ? first : cur;
}
// Alle uger findes bare: en uge oprettes automatisk, første gang den vises (aldrig uger i fortiden)
function ensureWeek(wid) {
  if (WK()[wid] || wid < resetOf(today())) return;
  if (isForty()) S.forty.weeks[wid] = emptyWeek(); // alt run: tom uge – dage og raids kommer med import / Add raid day
  else createWeek(wid);
  syncAll();
  UI.snap = JSON.stringify(S);
  save();
}
// Hold den automatiske uge opdateret, også hvis siden står åben hen over reset-dagen
function followWeek() {
  if (!UI.autoWeek || UI.weekId === relevantWeek()) return;
  UI.weekId = UI.fortyWeekId = relevantWeek();
  if (UI.tab === 'week' && !UI.modal && !UI.imp) render();
}
setInterval(followWeek, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) followWeek(); });
syncAll();
UI.snap = JSON.stringify(S);

function log(text) {
  S.log.unshift({ t: Date.now(), text });
  if (S.log.length > 500) S.log.length = 500;
}
// Gem + log + tegn siden igen. Gemmer også en "fortryd"-kopi af tilstanden før ændringen.
function commit(text) {
  syncAll();
  if (text) log(text);
  const now = JSON.stringify(S);
  if (UI.snap && now !== UI.snap) {
    UI.undo.push(UI.snap);
    if (UI.undo.length > 50) UI.undo.shift();
  }
  UI.snap = now;
  save(); render();
}
function undo() {
  if (!UI.undo.length) { toast('Nothing to undo'); return; }
  const what = S.log[0] ? S.log[0].text : 'last change';
  S = normalize(JSON.parse(UI.undo.pop()));
  log(`Undid: ${what}`);
  UI.snap = JSON.stringify(S);
  save(); render();
  toast(`Undid: ${what}`);
}
const ago = t => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? 's' : ''} ago`;
};

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}


// ---------- 4. Raid-Helper import ----------
// Læser JSON fra Raid-Helper (https://raid-helper.xyz/api/v4/events/<id>)
function parseRaidHelper(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { throw new Error('That is not valid JSON. Open the data link, select all (Ctrl+A), copy and paste again.'); }
  const list = obj.signUps || obj.signups;
  if (!Array.isArray(list)) throw new Error('No signups found. Make sure you copy the data link (api/v4/events/…), not the normal event page.');

  let date = null;
  const ts = obj.startTime || obj.unixtime;
  let time = '';
  if (ts) { const dt = new Date(ts * 1000); date = isoDate(dt); time = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`; }
  else if (typeof obj.date === 'string' && /^\d{2}-\d{2}-\d{4}$/.test(obj.date)) { const [d, m, y] = obj.date.split('-'); date = `${y}-${m}-${d}`; }

  const people = {};
  for (const x of list) {
    const pid = String(x.userId ?? x.userid ?? '');
    if (!pid) continue;
    let cls = String(x.className ?? x.class ?? '');
    const rawSpec = String(x.specName ?? x.spec ?? '');
    let st = 'yes';
    const lc = cls.toLowerCase();
    if (['late', 'bench', 'tentative', 'absence'].includes(lc)) st = lc;
    if (!CLASSES[cls]) cls = SPEC_CLASS[rawSpec] || '';
    const opts = [];
    if (cls) {
      const s = rawSpec.replace(/1$/, '');
      if (CLASSES[cls][s]) opts.push({ c: cls, s });
    }
    const t = Number(x.entryTime ?? x.signuptime ?? 0) || 0;
    const prev = people[pid];
    if (!prev) { people[pid] = { p: pid, n: String(x.name || ''), st, opts, t }; continue; }
    // Samme person tilmeldt flere gange (fx main + offspec): slå sammen
    for (const o of opts) if (!prev.opts.some(q => q.c === o.c && q.s === o.s)) prev.opts.push(o);
    if (STATUS_ORDER.indexOf(st) < STATUS_ORDER.indexOf(prev.st)) prev.st = st;
    if (t && (!prev.t || t < prev.t)) prev.t = t;
  }
  return {
    id: String(obj.id || obj.raidId || ''),
    channelId: String(obj.channelId || obj.channelid || ''),
    title: obj.title || obj.displayTitle || 'Raid-Helper event',
    date: date || today(),
    time,
    signups: Object.values(people),
  };
}

// Hent event direkte fra Raid-Helper (virker hvis Raid-Helper tillader det fra browseren)
async function fetchEvent(input) {
  const t = input.trim();
  if (t.startsWith('{')) return t;
  const m = t.match(/(\d{15,21})/);
  if (!m) throw new Error('Could not find an event ID. Paste the event link, the ID or the JSON data.');
  const url = `https://raid-helper.xyz/api/v4/events/${m[1]}`; // v4 virker direkte fra browseren (v2 gør ikke)
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } catch (err) {
    const e = new Error('Could not fetch the event directly. Open the link below, select all (Ctrl+A), copy and paste the text into the field.');
    e.url = url;
    throw e;
  }
}

// ----- Automatisk import fra Raid-Helper -----
// Ugens events hentes selv, når ugen vises (højst hvert 10. minut), og med knappen "Sync Raid-Helper".
// Events, der allerede er importeret, opdateres altid (kræver ingen nøgle).
// Nye events findes via Raid-Helpers liste over serverens events. Den kræver serverens API-nøgle i en
// header, og det tillader Raid-Helper ikke fra en browser – derfor går listen gennem en lille
// Cloudflare Worker (tools/raidhelper-worker.js), som har nøglen. Workerens adresse står i Settings.
const RH = { busy: {}, last: {}, err: {} };
const LOGF = { busy: {}, last: {}, msg: {}, seen: new Set() }; // automatisk log-søgning (se "Find logs automatisk")
const LOGF_EVERY = 15 * 60 * 1000;
const RH_EVERY = 10 * 60 * 1000;
function parseChannelLink(s) {
  const m = String(s || '').match(/channels\/(\d{15,21})\/(\d{15,21})/);
  return m ? { server: m[1], channel: m[2] } : null;
}
// Find et event (id) i ugen: ny form (day.events) eller ældre enkelt-import (day.eventId)
function findWeekEvent(wid, id) { return findEventIn(WK()[wid], id); }
function findEventIn(w, id) {
  for (const d of (w || {}).days || []) {
    const e = (d.events || []).find(x => x.id === id);
    if (e) return { day: d, signups: e.signups, title: e.title };
    if (!d.events && d.eventId === id) return { day: d, signups: d.signups, title: d.eventTitle };
  }
  return null;
}
// Alt-run-signups: events i alt-run-kanalen (Settings → Raid-Helper), eller med "alt run" i titlen
function isAltEvent(e) {
  if ((S.settings.altEventIds || []).includes(String(e.id))) return true;
  if (e.channelId && (S.settings.altChannels || []).includes(String(e.channelId))) return true;
  const ch = parseChannelLink(S.settings.rhAltChannel);
  if (ch && String(e.channelId || '') === ch.channel) return true;
  return /\balt[\s-]*runs?\b/i.test(e.title || '');
}
async function listWeekEvents(wid) {
  const ids = new Set();
  // Begge faner: events kan flytte fra Raids til Raider alt run (deres Discord-kanal er en alt-run-kanal)
  for (const w of [S.weeks[wid], S.forty.weeks[wid]]) for (const d of (w || {}).days || []) { if (d.eventId) ids.add(d.eventId); for (const e of d.events || []) if (e.id) ids.add(e.id); }
  const proxy = (S.settings.rhProxy || '').trim();
  if (proxy) {
    const d0 = parseIso(wid);
    const start = Math.floor(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime() / 1000);
    const u = new URL(proxy);
    u.searchParams.set('start', start);
    u.searchParams.set('end', start + 7 * 86400 - 1);
    const ch = parseChannelLink(S.settings.rhChannel); // kun main-kanalen + alt-run-kanalerne
    // Fejler listen (fx mangler SERVER_ID/RH_KEY i Worker'en), opdateres de importerede events alligevel
    try {
      const res = await fetch(u);
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
      for (const e of j.events || j.postedEvents || []) if (e.id && (!ch || String(e.channelId) === ch.channel || isAltEvent(e))) ids.add(String(e.id));
    } catch (e) { RH.err[wid] = `event list: ${e.message}`; }
  }
  return [...ids];
}
async function rhSyncWeek(wid, manual) {
  if (RH.busy[wid]) return;
  RH.busy[wid] = true; RH.err[wid] = '';
  if (manual) render();
  const changed = [], failed = [];
  try {
    for (const id of await listWeekEvents(wid)) {
      try {
        const ev = parseRaidHelper(await fetchEvent(id));
        learnAltChannel(ev);
        const alt = isAltEvent(ev);
        const inMain = findEventIn(S.weeks[wid], ev.id), inAlt = findEventIn(S.forty.weeks[wid], ev.id);
        // Et alt-run-event der ligger under Raids flyttes over på Raider alt run
        if (alt && inMain) { moveDayBetween(wid, inMain.day.date, true); changed.push(`"${ev.title}" → Raider alt run`); continue; }
        const prev = alt ? inAlt : (inMain || inAlt);
        const toAlt = alt || (!inMain && !!inAlt);
        if (!prev && resetOf(ev.date) !== wid) continue; // et nyt event i en anden uge
        if (prev && prev.title === ev.title && JSON.stringify(prev.signups) === JSON.stringify(ev.signups)) continue; // uændret
        importFortyEvent(ev, prev ? prev.day.date : ev.date, toAlt);
        changed.push(`"${ev.title}" (${ev.signups.length})`);
      } catch (e) { failed.push(e); }
    }
  } catch (e) { failed.push(e); }
  RH.busy[wid] = false; RH.last[wid] = Date.now();
  if (failed.length) RH.err[wid] = `${failed.length} could not be read: ${failed[0].message}`;
  if (changed.length) commit(`Raid-Helper sync ${weekLabel(wid)}: ${changed.join(', ')}`);
  else if (['week', 'forty'].includes(UI.tab) && UI.wid === wid && !UI.modal && !UI.imp) render();
  if (manual) toast(changed.length ? `Updated ${changed.length} event${changed.length > 1 ? 's' : ''}` : failed.length ? 'Raid-Helper sync failed' : 'Already up to date');
}
// Kaldes efter hver visning og hvert minut: synk den viste uge, hvis det er længe siden
function maybeAutoSync() {
  if (!['week', 'forty'].includes(UI.tab) || document.hidden) return;
  let cloudOk = true; try { cloudOk = !CLOUD.enabled || CLOUD.ready; } catch (e) { cloudOk = false; }
  const wid = UI.wid, w = WK()[wid];
  if (!cloudOk || !w || wid < resetOf(today()) || RH.busy[wid]) return;
  if (Date.now() - (RH.last[wid] || 0) < RH_EVERY) return;
  const hasEvents = w.days.some(d => d.eventId || (d.events && d.events.length));
  if (!hasEvents && !(S.settings.rhProxy || '').trim()) return;
  rhSyncWeek(wid, false);
}
setInterval(maybeAutoSync, 60000);
function syncLine(wid) {
  const hasSource = (S.settings.rhProxy || '').trim();
  const t = RH.last[wid];
  const when = t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<span class="small muted">${RH.busy[wid] ? 'Syncing with Raid-Helper…' : t ? `Raid-Helper synced ${when}` : hasSource ? 'Syncs with Raid-Helper automatically' : 'Imported events update automatically'}${RH.err[wid] ? ` · <span style="color:var(--warn)">${esc(RH.err[wid])}</span>` : ''}</span>`;
}

// Opret/opdater spillere ud fra tilmeldingerne
function ensurePlayers(signups) {
  for (const su of signups) {
    if (S.players[su.p]) { S.players[su.p].discord = su.n; continue; }
    const name = guessChar(su.n);
    // Fandtes spilleren allerede som manuelt oprettet med samme navn? Så flyt over på Discord-ID'et.
    const manual = Object.values(S.players).find(p => p.id.startsWith('m_') && nameKey(p.name) === nameKey(name));
    if (manual) { rekeyPlayer(manual.id, su.p); S.players[su.p].discord = su.n; continue; }
    const o = su.opts[0] || {};
    S.players[su.p] = { id: su.p, name, discord: su.n, cls: o.c || '', spec: o.s || '', note: '', prio: false, active: true };
  }
}
function rekeyPlayer(oldId, newId) {
  const p = S.players[oldId];
  delete S.players[oldId];
  S.players[newId] = { ...p, id: newId };
  for (const w of [...Object.values(S.weeks), ...Object.values(S.forty.weeks)]) {
    for (const r of w.raids) {
      for (const e of r.roster) if (e.p === oldId) e.p = newId;
      for (const su of r.signups) if (su.p === oldId) su.p = newId;
    }
    for (const d of w.days) {
      for (const su of d.signups) if (su.p === oldId) su.p = newId;
      for (const ev of d.events || []) for (const su of ev.signups) if (su.p === oldId) su.p = newId;
      if (d.overrides[oldId]) { d.overrides[newId] = d.overrides[oldId]; delete d.overrides[oldId]; }
    }
  }
  for (const T of Object.values(S.comp.teams)) for (const g of T) for (const e of g) if (e.p === oldId) e.p = newId;
}


// ---------- 5. Roster-logik ----------
// Find et raid i begge faner. box = ugerne det ligger i (S.weeks eller S.forty.weeks)
function findRaid(id) {
  for (const [box, forty] of [[S.weeks, false], [S.forty.weeks, true]]) {
    for (const [wid, w] of Object.entries(box)) {
      const r = w.raids.find(x => x.id === id);
      if (r) return { wid, w, r, box, forty };
    }
  }
  return null;
}
const boxOf = r => (r.forty ? S.forty.weeks : S.weeks);
// Raids der deler lockout-regler med r (samme uge, samme fane)
function raidPool(wid, r) {
  const w = boxOf(r)[wid];
  return (w && w.raids) || [];
}
function newRaid(tpl, date) {
  return {
    id: uid(), tpl: tpl.id, name: tpl.name, size: +tpl.size, tanks: +tpl.tanks, healers: +tpl.healers,
    type: tpl.type || '', team: tpl.team || '', lockout: tpl.lockout || tpl.id, date, eventId: '', eventTitle: '', signups: [], roster: [], done: false,
  };
}
function tplDate(wid, tpl) { return addDays(wid, (tpl.day - S.settings.resetDay + 7) % 7); }
// Starttid for en raid-dag: fra Raid-Helper hvis importeret, ellers den faste tid
function dayTime(wid, date, box = S.weeks) {
  const d = box[wid] && box[wid].days.find(x => x.date === date);
  return (d && d.time) || S.settings.raidTime || '';
}

const pName = pid => (S.players[pid] && S.players[pid].name) || '?';
const signupOf = (r, pid) => r.signups.find(x => x.p === pid);

// Hvilke klasse/spec-muligheder har spilleren i dette raid?
// Main spec først, derefter off-specs: fra Raid-Helper-tilmeldingen og spillerens Off-spec på Players-fanen.
// Auto-fyld kan så sætte spilleren ind på off-spec i stedet for at lade dem sidde på bænken.
function optsFor(r, pid) {
  const su = signupOf(r, pid);
  const p = S.players[pid];
  const opts = su && su.opts.length ? su.opts.slice() : (p && p.cls && p.spec ? [{ c: p.cls, s: p.spec }] : []);
  for (const s of (p && p.cls && p.offspecs) || []) {
    if (CLASSES[p.cls] && CLASSES[p.cls][s] && !opts.some(o => o.c === p.cls && o.s === s)) opts.push({ c: p.cls, s });
  }
  return opts;
}
// Er spilleren allerede sat i et andet raid med samme lockout denne uge?
function lockedElsewhere(wid, r, pid) {
  const o = raidPool(wid, r).find(x => x !== r && x.lockout === r.lockout && x.roster.some(e => e.p === pid));
  return o ? o.name : null;
}
// Fordel rosteret i grupper á 5. I WoW Forever er de fleste buffs raid-wide, men nogle virker kun i egen gruppe:
//  - Shadow Priest: Dark Inspiration (+15% Spirit) og Vampiric Embrace → sammen med healerne
//  - Paladin auras (Devotion/Concentration/Retribution) → prot-paladins med tanks, holy med healers, ret spredes ud
//  - Mana Spring / Mana Tide (resto shaman) → i healer-gruppen
// Tanks lægges i gruppe 1, healers i de sidste grupper, resten fylder op (melee før ranged).
function arrangeGroups(r) {
  const ORDER = ['Tank', 'Melee', 'Ranged', 'Healer'];
  const list = r.roster.map((e, i) => ({ ...e, i }));
  const G = Math.max(1, Math.ceil(Math.max(r.size, list.length) / 5));
  const groups = Array.from({ length: G }, () => []);
  const room = g => groups[g].length < 5;
  const role = e => roleOf(e.c, e.s);
  const byClass = (a, b) => ORDER.indexOf(role(a)) - ORDER.indexOf(role(b)) || a.c.localeCompare(b.c) || pName(a.p).localeCompare(pName(b.p));
  const used = new Set();
  const put = (e, g) => { groups[g].push(e); used.add(e.i); };
  // Spillere der er trukket på plads i en gruppe (e.g) bliver der; resten fordeles automatisk
  for (const e of list) if (Number.isInteger(e.g) && e.g < G && room(e.g)) put(e, e.g);
  const healers = list.filter(e => role(e) === 'Healer' && !used.has(e.i)).sort(byClass);
  const shadow = list.filter(e => e.c === 'Priest' && e.s === 'Shadow' && !used.has(e.i)).sort(byClass);
  // Healer-grupper sidst
  const nh = healers.length ? Math.min(G, Math.max(1, Math.ceil((healers.length + shadow.length) / 5))) : 0;
  const hg = Array.from({ length: nh }, (_, k) => G - nh + k);
  const other = [...Array(G).keys()].filter(g => !hg.includes(g));
  healers.forEach((e, k) => { const g = hg[k % nh]; if (room(g)) put(e, g); });
  // Dark Inspiration stacker ikke (hotfix 16. nov.): højst én shadow priest pr. healer-gruppe, resten fylder op andre steder
  shadow.forEach((e, k) => { if (k < nh && room(hg[k])) put(e, hg[k]); });
  const firstFree = pref => pref.find(room) ?? [...Array(G).keys()].find(room);
  // Tanks i de første grupper
  // Med flere Enhancement-shamaner deles tanks over flere grupper, så hver tank-gruppe kan få en shaman
  const tanks = list.filter(e => role(e) === 'Tank' && !used.has(e.i)).sort(byClass);
  const nEnh = list.filter(e => e.c === 'Shaman' && e.s === 'Enhancement' && !used.has(e.i)).length;
  const perGroup = nEnh > 1 ? Math.max(1, Math.ceil(tanks.length / nEnh)) : 5;
  const tankRoom = g => room(g) && groups[g].filter(x => role(x) === 'Tank').length < perGroup;
  for (const e of tanks) { const pref = other.length ? other : hg; put(e, pref.find(tankRoom) ?? firstFree(pref)); }
  // Enhancement-shamaner i tank-grupperne (Tremor/Windfury til tanks og melee), spredt så flere tank-grupper får én
  const tankGroups = [...Array(G).keys()].filter(g => groups[g].some(e => role(e) === 'Tank'));
  const shamCount = g => groups[g].filter(e => e.c === 'Shaman').length;
  for (const e of list.filter(e => e.c === 'Shaman' && e.s === 'Enhancement' && !used.has(e.i))) {
    const g = tankGroups.filter(room).sort((a, b) => shamCount(a) - shamCount(b))[0];
    if (g !== undefined) put(e, g);
  }
  // Elemental-shamaner med healerne (resto-shamaner er healers og står der allerede)
  for (const e of list.filter(e => e.c === 'Shaman' && e.s === 'Elemental' && !used.has(e.i))) {
    const g = hg.filter(room).sort((a, b) => shamCount(a) - shamCount(b))[0];
    if (g !== undefined) put(e, g);
  }
  // Ret-paladins spredes, så flere grupper får en aura
  const palCount = g => groups[g].filter(e => e.c === 'Paladin').length;
  for (const e of list.filter(e => e.c === 'Paladin' && !used.has(e.i))) {
    const g = other.filter(room).sort((a, b) => palCount(a) - palCount(b))[0] ?? firstFree(hg);
    if (g !== undefined) put(e, g);
  }
  // Resten: melee før ranged
  for (const e of list.filter(e => !used.has(e.i)).sort(byClass)) {
    const g = firstFree(other.length ? other : hg);
    if (g !== undefined) put(e, g);
  }
  // Rækkefølgen i gruppen: den man har trukket (e.o), ellers efter rolle og klasse
  const pos = e => (Number.isInteger(e.o) ? e.o : 99);
  for (const g of groups) g.sort((a, b) => pos(a) - pos(b) || byClass(a, b));
  return groups;
}

// Første raid tidligere samme uge, som spilleren er sat ind i (eller null)
function earlierRaid(wid, r, pid) {
  return raidPool(wid, r).find(x => x !== r && x.date < r.date && x.roster.some(e => e.p === pid)) || null;
}
function roleCounts(r) {
  const c = { Tank: 0, Healer: 0, Melee: 0, Ranged: 0 };
  for (const e of r.roster) c[roleOf(e.c, e.s)]++;
  return c;
}
const buffMatch = (b, c, s) => c === b.cls && (!b.specs.length || b.specs.includes(s));
function buffStatus(r) {
  return raidBuffs(r).map(b => {
    const n = r.roster.filter(e => buffMatch(b, e.c, e.s)).length;
    return { ...b, n, ok: n >= b.min };
  });
}
// Kun de nødvendige buffs (ikke "nice to have") tæller i "x/y buffs"
const reqBuffs = bs => bs.filter(b => !b.optional);

// Fremmøde: hver (uge, lockout) er én "raid-aften". For hver spiller: raid / bænk / afbud.
function computeAttendance() {
  const units = [];
  const now = today();
  const wids = Object.keys(S.weeks).sort(); // kun main-raids – "Raider alt run" tæller ikke
  for (const wid of wids) {
    const groups = {};
    const all = (S.weeks[wid] && S.weeks[wid].raids) || [];
    for (const r of all) {
      if (!(r.done || r.date < now)) continue;          // kun raids der er overstået / markeret færdige
      if (!r.signups.length && !r.roster.length) continue;
      (groups[r.lockout] = groups[r.lockout] || []).push(r);
    }
    for (const [lo, rs] of Object.entries(groups)) {
      const out = {};
      for (const r of rs) for (const su of r.signups) {
        const v = su.st === 'absence' ? 'absence' : 'bench';
        if (!out[su.p] || (out[su.p] === 'absence' && v === 'bench')) out[su.p] = v;
      }
      for (const r of rs) for (const e of r.roster) out[e.p] = 'raid';
      units.push({ wid, lockout: lo, name: rs.map(r => r.name).join(' / '), date: rs.map(r => r.date).sort()[0], out });
    }
  }
  units.sort((a, b) => a.date.localeCompare(b.date));
  return units;
}
function playerStats(units) {
  const st = {};
  for (const pid of Object.keys(S.players)) st[pid] = { raid: 0, bench: 0, absence: 0, none: 0, seen: false };
  for (const u of units) for (const pid of Object.keys(st)) {
    const o = u.out[pid];
    if (o) { st[pid].seen = true; st[pid][o]++; }
    else if (st[pid].seen && S.players[pid].active !== false) st[pid].none++; // ikke tilmeldt
  }
  for (const s of Object.values(st)) {
    s.total = s.raid + s.bench + s.absence + s.none;
    // Fremmøde = raidet eller stod klar på bænken
    s.pct = s.total ? Math.round(100 * (s.raid + s.bench) / s.total) : null;
  }
  return st;
}

// Auto-fyld: beholder dem du selv har sat ind, og fylder resten op.
// 1) tanks, 2) healers, 3) DPS – med point for status, prio, bænk-tid, manglende buffs og variation.
function autofill(wid, r) {
  const from = addDays(wid, -28);
  const recent = computeAttendance().filter(u => u.wid < wid && u.wid >= from);
  const benchCount = pid => recent.filter(u => u.out[pid] === 'bench').length;

  const roster = r.roster.slice();
  const taken = new Set(roster.map(e => e.p));
  // Spillere der er i et raid tidligere samme uge (fx torsdag) prioriteres i de senere raids (fx mandag)
  const earlier = new Set(raidPool(wid, r).filter(x => x !== r && x.date < r.date).flatMap(x => x.roster.map(e => e.p)));
  // Hold-præference (Players-fanen): plus i det foretrukne raid, minus i de andre raids med samme lockout
  // (fx foretrækker 10-man B → trækkes ned i 10-man A). Roller kommer altid først, og en manglende buff
  // vejer "Buff weight" – så er Team preference lavere end den, vinder det optimale setup.
  const teamW = S.settings.teamWeight ?? 30;
  // Spillerens hold for denne raid-størrelse (team10 / team20). Plus i raidet med det hold,
  // minus i de andre raids med samme lockout, hvis et af dem har spillerens hold.
  const cat = teamCat(r);
  const sameLockTeams = raidPool(wid, r).filter(x => x !== r && x.lockout === r.lockout).map(x => x.team);
  const teamScore = pid => {
    const p = S.players[pid];
    if (!p || !teamW) return 0;
    if (!cat) return 0; // 40-man har ingen hold
    const t = p['team' + cat];
    if (!t) return 0;
    return t === r.team ? teamW : sameLockTeams.includes(t) ? -teamW : 0;
  };
  // Hold er et ønske, ikke et krav – men spillere med Prio bliver på deres hold:
  // de sættes altid ind i raidet med deres hold, og aldrig i et andet raid med samme lockout, der har deres hold.
  const teamOf = pid => (cat && S.players[pid] && S.players[pid]['team' + cat]) || '';
  const prioLocked = pid => !!(S.players[pid] && S.players[pid].prio && teamOf(pid) && teamOf(pid) === r.team);
  const prioElsewhere = pid => !!(S.players[pid] && S.players[pid].prio && teamOf(pid) && teamOf(pid) !== r.team && sameLockTeams.includes(teamOf(pid)));
  const buffW = S.settings.buffWeight ?? 40;
  const cands = r.signups
    .filter(su => su.st !== 'absence' && !taken.has(su.p) && !lockedElsewhere(wid, r, su.p) && !prioElsewhere(su.p)
      && (!S.players[su.p] || S.players[su.p].active !== false) && optsFor(r, su.p).length)
    .map(su => ({
      su,
      base: STATUS[su.st].score + (S.players[su.p] && S.players[su.p].prio ? S.settings.prioBonus : 0)
        + benchCount(su.p) * S.settings.benchBonus
        + (earlier.has(su.p) ? (S.settings.earlierBonus ?? 120) : 0)
        + teamScore(su.p),
    }));
  cands.sort((a, b) => b.base - a.base || (a.su.t || Infinity) - (b.su.t || Infinity)); // tidligst tilmeldt vinder

  const count = role => roster.filter(e => roleOf(e.c, e.s) === role).length;
  const need = { Tank: r.tanks, Healer: r.healers };
  const pick = (c, o) => { roster.push({ p: c.su.p, c: o.c, s: o.s }); cands.splice(cands.indexOf(c), 1); };

  // Prio-spillere på raidets hold sættes ind først – på main spec, eller en off-spec hvis deres rolle er fyldt
  for (const c of cands.filter(c => prioLocked(c.su.p))) {
    if (roster.length >= r.size) break;
    const opts = optsFor(r, c.su.p);
    const fits = o => { const rr = roleOf(o.c, o.s); return need[rr] === undefined || count(rr) < need[rr]; };
    pick(c, opts.find(fits) || opts[0]);
  }

  for (const role of ['Tank', 'Healer']) {
    while (count(role) < need[role] && roster.length < r.size) {
      // Først dem med rollen som main spec – og blandt dem helst dem, der IKKE også kan spille DPS,
      // så de fleksible kan bruges som DPS på off-spec i stedet for at nogen ender på bænken.
      // Ellers en der kan spille rollen som off-spec.
      const isDps = rr => rr === 'Melee' || rr === 'Ranged';
      const mains = cands.filter(c => { const o = optsFor(r, c.su.p)[0]; return o && roleOf(o.c, o.s) === role; });
      const flexible = c => optsFor(r, c.su.p).some(o => isDps(roleOf(o.c, o.s)));
      const c = mains.find(c => !flexible(c)) || mains[0]
        || cands.find(c => optsFor(r, c.su.p).some(o => roleOf(o.c, o.s) === role));
      if (!c) break;
      pick(c, optsFor(r, c.su.p).find(o => roleOf(o.c, o.s) === role));
    }
  }
  while (roster.length < r.size && cands.length) {
    let best = null, bestOpt = null, bestScore = -Infinity;
    for (const c of cands) {
      optsFor(r, c.su.p).forEach((o, i) => {
        const role = roleOf(o.c, o.s);
        if (need[role] !== undefined && count(role) >= need[role]) return; // ingen ekstra tanks/healers
        let sc = c.base - i * 20;                                          // main spec foretrækkes
        sc -= roster.filter(e => e.c === o.c && e.s === o.s).length * 15;  // variation
        for (const b of raidBuffs(r)) {
          if (buffMatch(b, o.c, o.s) && roster.filter(e => buffMatch(b, e.c, e.s)).length < b.min) sc += b.optional ? buffW / 2 : buffW;
        }
        if (sc > bestScore) { bestScore = sc; best = c; bestOpt = o; }
      });
    }
    if (!best) break;
    pick(best, bestOpt);
  }
  r.roster = roster;
}

// Tekst til Discord
function rosterText(wid, r) {
  const lines = [`**${r.name} – ${fmtDay(r.date)}**`];
  for (const role of ROLES) {
    const list = r.roster.filter(e => roleOf(e.c, e.s) === role).map(e => `${pName(e.p)} (${shortSpec(e.s)})`);
    if (list.length) lines.push(`${ROLE_LABEL[role]}: ${list.join(', ')}`);
  }
  const bench = benchList(wid, r).map(su => pName(su.p));
  if (bench.length) lines.push(`Bench: ${bench.join(', ')}`);
  return lines.join('\n');
}
// Tilmeldte der ikke er sat i noget raid med samme lockout
function benchList(wid, r) {
  return r.signups.filter(su => su.st !== 'absence' && !r.roster.some(e => e.p === su.p) && !lockedElsewhere(wid, r, su.p) && !(S.players[su.p] && S.players[su.p].active === false));
}


// ---------- 6. Visninger ----------
// Opsætnings-to-do'er krydses selv af, når siden kan se at de er lavet (de fjernes aldrig igen af sig selv)
const AUTO_TODOS = [
  [/Cloudflare Worker for Raid-Helper/, () => !!S.settings.rhProxy],
  [/Discord link to the signup channel/, () => true], // erstattet af "Leave … Signup channel empty"
  [/Leave Settings → Raid-Helper → Signup channel empty/, () => !S.settings.rhChannel],
  [/webhook on #roster/, () => !!S.settings.discordHook],
  [/guild page from warcraftlogs\.com/, () => !!parseGuildLink(S.settings.wclGuild)],
  [/Save the Warcraft Logs API key/, () => !!WCLR.id],
  [/^#logs: create a Discord bot/, () => !!S.settings.logsProxy],
  [/other raid leaders to sign in/, () => !!CLOUD.officers && Object.values(CLOUD.officers).filter(Boolean).length >= 2],
];
function autoTickTodos() {
  if (CLOUD.enabled && !CLOUD.ready) return; // vent til den fælles database er hentet
  let n = 0;
  for (const t of S.todos) {
    if (t.done || t.by !== 'Claude') continue;
    const rule = AUTO_TODOS.find(([re]) => re.test(t.text));
    let ok = false; try { ok = rule && rule[1](); } catch (e) { /* ikke klar endnu */ }
    if (!ok) continue;
    t.done = true; t.doneBy = 'the page (set up)'; t.doneAt = Date.now(); n++;
    log(`To-do done (set up): ${t.text}`);
  }
  if (n) save();
}
function render() {
  try { autoTickTodos(); } catch (e) { /* CLOUD/WCLR ikke klar endnu */ }
  try { autoMoveAlt(); } catch (e) { /* CLOUD ikke klar endnu */ }
  if (UI.autoWeek) UI.weekId = UI.fortyWeekId = relevantWeek();
  let cloudOk = true; try { cloudOk = !CLOUD.enabled || CLOUD.ready; } catch (e) { /* CLOUD ikke klar endnu */ }
  if ((UI.tab === 'week' || UI.tab === 'forty') && cloudOk) ensureWeek(UI.wid);
  $('team-name').textContent = S.settings.teamName || '';
  document.title = (S.settings.teamName || 'Raid') + ' Roster';
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('active', b.dataset.tab === UI.tab);
  const views = { week: viewWeek, forty: viewWeek, players: viewPlayers, attendance: viewAttendance, log: viewLog, settings: viewSettings, todo: viewTodo, comp: viewComp };
  const tb = document.querySelector('#tabs [data-tab="todo"]');
  if (tb) { const n = S.todos.filter(t => !t.done).length; tb.textContent = n ? `To-do (${n})` : 'To-do'; }
  $('view').classList.toggle('wide', UI.tab === 'comp');
  $('view').innerHTML = (views[UI.tab] || viewWeek)();
  renderDialog();
  setTimeout(maybeAutoSync, 0);
}

// ----- Uge -----
// Bruges af både "20 & 10-man" og "40-man" – WK() og UI.wid peger på den aktive fanes uger
function viewWeek() {
  const forty = isForty();
  const wid = UI.wid;
  const w = WK()[wid];
  // Ugevælgeren: denne raid-uge og de næste 8 uger (de oprettes automatisk, når man vælger dem).
  // Tidligere uger ligger under "Old raids" (de sidste 10 uger). Ældre uger slettes ikke – de tæller stadig i Attendance og parses.
  const cur = resetOf(today());
  const start = relevantWeek();
  const all = Object.keys(WK()).sort();
  const weekIds = all.filter(k => k >= start);
  for (let k = start, n = 0; n < 9; k = addDays(k, 7), n++) if (!weekIds.includes(k)) weekIds.push(k);
  const oldIds = all.filter(k => k < cur && (k >= addDays(cur, -70) || k === wid)).reverse();
  const isOld = !!WK()[wid] && wid < cur;
  if (!isOld && !weekIds.includes(wid)) weekIds.push(wid);
  weekIds.sort();
  const opt = k => `<option value="${k}" ${k === wid ? 'selected' : ''}>${weekLabel(k)} · ${weekSpan(k)}${k === cur ? ' (this week)' : ''}</option>`;

  const head = `
  <section class="card">
    <div class="row" style="align-items:flex-end">
      <div>
        <div class="label">Raid week</div>
        <div class="row">
          <select class="week-select" data-chg="weekPick">${isOld ? '<option value="" selected>— Old raid —</option>' : ''}${weekIds.map(opt).join('')}</select>
          ${w ? `<span class="pill ${w.final ? 'ok' : ''}">${w.final ? 'Final' : 'Draft'}</span>` : ''}
          ${UI.autoWeek ? '' : `<button class="btn small ghost" data-act="weekToday" title="Go back to the current raid week">This week</button>`}
        </div>
      </div>
      <span class="spacer"></span>
      ${w ? `<button class="btn danger" data-act="deleteWeek" title="Empty this raid week: signups, rosters and notes are removed">${wid < cur ? 'Remove week' : 'Reset week'}</button>` : ''}
      <button class="btn" data-act="undo" title="Undo the last change" ${UI.undo.length ? '' : 'disabled'}>↶ Undo</button>
      <div class="old-raids">
        <div class="label">Old raids</div>
        <select class="old-select" data-chg="weekPick" ${oldIds.length ? '' : 'disabled'}>
          ${isOld ? '' : `<option value="" selected>${oldIds.length ? `${oldIds.length} earlier week${oldIds.length === 1 ? '' : 's'}…` : 'No old raids yet'}</option>`}
          ${oldIds.map(opt).join('')}
        </select>
      </div>
    </div>
    ${w ? weekChecklist(wid, w) : ''}
  </section>`;

  if (!w) return head + `<div class="card empty"><p><b>${weekLabel(wid)} has no raids.</b></p><p>Pick a week in <b>Raid week</b>.</p></div>`;
  const raids = sortRaids(w.raids);
  return head
    + (raids.length ? `<div class="summary">${raids.map(summaryCard).join('')}</div>` : '')
    + raidDaysSection(wid, w)
    + availabilitySection(wid, w)
    + (forty ? '' : planSection(wid, w))
    + (forty ? raids.map(r => raidCard(wid, r)).join('') : raidTree(wid, raids))
    + logsSection(wid, w)
    + discordSection(wid, w)
    + `<div class="row" style="justify-content:flex-end">${forty
      ? `<button class="btn" data-act="addFortyRaid">＋ Add alt run raid</button>`
      : `<select data-chg="addRaid"><option value="">＋ Add raid…</option>${S.settings.raids.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select>`}</div>`;
}

// Fyld en gruppe spillere ind i flere raids af samme størrelse, fra venstre mod højre
// (fx 40 → 20 A, så 20 B; eller 20 A → 10 A, så 10 AA). Spillerne tages i tilmeldingsrækkefølge (tidligst først).
// 1) Prio-spillere sættes på deres hold  2) Raidene fyldes ét ad gangen: først tanks og healers, så buff-klasser,
// så resten (DPS først, overskydende tanks/healers sidst). Spillere der ønsker et senere hold, tages sidst.
// 3) Mangler et raid en tank/healer, skifter en DPS med den rolle som off-spec over.
function splitRoster(members, targets) {
  const cat = teamCat(targets[0]);
  const out = new Map(targets.map(t => [t, []]));
  const left = members.slice();
  const roleIn = (t, role) => out.get(t).filter(e => roleOf(e.c, e.s) === role).length;
  const room = t => out.get(t).length < t.size;
  const pref = m => (S.players[m.p] && S.players[m.p]['team' + cat]) || '';
  const isPrio = m => !!(S.players[m.p] && S.players[m.p].prio);
  const isTH = m => ['Tank', 'Healer'].includes(roleOf(m.c, m.s));
  const put = (m, t, o) => { out.get(t).push({ p: m.p, c: (o || m).c, s: (o || m).s }); left.splice(left.indexOf(m), 1); };
  // 1) Prio
  for (const m of left.filter(m => isPrio(m) && targets.some(t => t.team === pref(m)))) {
    const t = targets.find(t => t.team === pref(m));
    if (room(t)) put(m, t);
  }
  // 2) Fyld raidene ét ad gangen
  targets.forEach((t, i) => {
    const later = targets.slice(i + 1).map(x => x.team);
    const order = list => list.slice().sort((a, b) => later.includes(pref(a)) - later.includes(pref(b)));
    for (const role of ['Tank', 'Healer']) {
      const need = () => (role === 'Tank' ? t.tanks : t.healers) - roleIn(t, role);
      for (const m of order(left.filter(m => roleOf(m.c, m.s) === role))) { if (need() <= 0 || !room(t)) break; put(m, t); }
    }
    for (const b of raidBuffs(t).filter(b => !b.optional)) {
      for (const m of order(left.filter(m => buffMatch(b, m.c, m.s) && !isTH(m)))) {
        if (!room(t) || out.get(t).filter(e => buffMatch(b, e.c, e.s)).length >= b.min) break;
        put(m, t);
      }
    }
    for (const m of [...order(left.filter(m => !isTH(m))), ...order(left.filter(isTH))]) { if (!room(t)) break; put(m, t); }
  });
  // 3) Mangler en rolle: brug en off-spec
  for (const t of targets) {
    for (const role of ['Tank', 'Healer']) {
      const need = (role === 'Tank' ? t.tanks : t.healers);
      while (roleIn(t, role) < need) {
        const e = out.get(t).find(e => !['Tank', 'Healer'].includes(roleOf(e.c, e.s)) && optsFor(t, e.p).some(o => o.c === e.c && roleOf(o.c, o.s) === role));
        if (!e) break;
        const o = optsFor(t, e.p).find(o => o.c === e.c && roleOf(o.c, o.s) === role);
        e.s = o.s;
      }
    }
  }
  return { out, bench: left };
}

// Fyld 20- og 10-mands raids med spillerne fra 40-mands rosteret
async function splitFrom40(wid, r40) {
  const w = S.weeks[wid];
  const t20 = S.settings.teams['20'] || [];
  const twenties = w.raids.filter(r => r.size > 10 && r.size <= 20).sort((a, b) => t20.indexOf(a.team) - t20.indexOf(b.team));
  const t10 = S.settings.teams['10'] || [];
  const tensOf = r20 => w.raids.filter(r => r.size <= 10 && r.team && teamParent(r.team) === r20.team).sort((a, b) => t10.indexOf(a.team) - t10.indexOf(b.team));
  const all = [...twenties, ...twenties.flatMap(tensOf)];
  const filled = all.filter(r => r.roster.length);
  if (filled.length && !await ask(`Replace the rosters of ${filled.map(r => r.name).join(', ')} with a split of the 40-man roster?`, 'Split')) return;
  // Tilmeldingsrækkefølge: tidligst tilmeldt først
  const signedAt = pid => { const su = r40.signups.find(x => x.p === pid); return (su && su.t) || 9e15; };
  const bySignup = list => list.slice().sort((a, b) => signedAt(a.p) - signedAt(b.p));
  const members = bySignup(r40.roster.map(e => ({ p: e.p, c: e.c, s: e.s })));
  const s1 = splitRoster(members, twenties);
  let benched = s1.bench.length;
  for (const r20 of twenties) {
    r20.roster = s1.out.get(r20);
    const kids = tensOf(r20);
    if (!kids.length) continue;
    const s2 = splitRoster(bySignup(r20.roster.map(e => ({ ...e }))), kids);
    for (const k of kids) k.roster = s2.out.get(k);
    benched += s2.bench.length;
  }
  commit(`${weekLabel(wid)}: split the 40-man roster (${members.length}) into ${twenties.map(r => `${r.name} (${r.roster.length})`).join(', ')}`
    + ` and ${twenties.flatMap(tensOf).map(r => `${r.name} (${r.roster.length})`).join(', ')}${benched ? ` – ${benched} did not fit` : ''}`);
}

// Raids i træets rækkefølge: 40-man, 20-man A/B, 10-man A/AA/B/BB (skabelonernes rækkefølge)
function sortRaids(list) {
  const order = S.settings.raids.map(t => t.id);
  const rank = r => (order.indexOf(r.tpl) + 1) || 99;
  return list.slice().sort((a, b) => b.size - a.size || rank(a) - rank(b) || a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

// Raids der ikke er overstået endnu (dato i dag eller senere, ikke markeret done) og har spillere
const clearableRaids = raids => raids.filter(r => !r.done && r.date >= today() && r.roster.length);

// Ugens raids som et træ: 40-man øverst → hvert 20-man → dets 10-mans ved siden af hinanden
function raidTree(wid, raids) {
  const t20 = S.settings.teams['20'] || [], t10 = S.settings.teams['10'] || [];
  const used = new Set();
  const take = list => { list.forEach(r => used.add(r)); return list; };
  const forties = take(raids.filter(r => r.size > 20));
  const twenties = take(raids.filter(r => r.size > 10 && r.size <= 20)
    .sort((a, b) => (t20.indexOf(a.team) + 1 || 99) - (t20.indexOf(b.team) + 1 || 99) || a.name.localeCompare(b.name)));
  const tens = raids.filter(r => r.size <= 10);
  const canSplit = forties.length && forties[0].roster.length && twenties.length;
  const clearable = clearableRaids(raids).length > 0;
  const splitBar = forties.length ? `<div class="tree-split">
      <span class="tree-arrow">↓</span>
      <button class="btn primary" data-act="splitFrom40" data-raid="${forties[0].id}" ${canSplit ? '' : 'disabled'}
        title="${canSplit ? 'Fill the 20-man and 10-man raids with the players from the 40-man roster' : 'Make the 40-man roster first (Auto-fill on the 40-man raid)'}">Split 40-man into 20s and 10s</button>
      <span class="small muted">The 40-man roster fills the raids left to right, earliest signup first: ${twenties.map(r => esc(r.name)).join(', then ') || 'the 20-mans'}, and each 20-man fills its 10-mans the same way – each raid gets its tanks, healers and buffs first. Teams and Prio are used.</span>
      <button class="btn danger" data-act="clearAllRosters" ${clearable ? '' : 'disabled'} title="${clearable ? 'Empty the rosters of all raids in this week that have not been played yet' : 'All raids in this week are over (or have no players)'}">Clear all rosters</button>
    </div>` : '';
  // Under-faner: 40-man | 20-man A (med 10-man A og AA) | 20-man B (med 10-man B og BB) | øvrige raids
  const branch = r20 => {
    const kids = kidsOf(r20);
    return `<div class="tree-branch">
      ${raidCard(wid, r20)}
      ${kids.length ? `<div class="tree-kids">${kids.map(r => `<div class="tree-kid">${raidCard(wid, r)}</div>`).join('')}</div>` : ''}
    </div>`;
  };
  const kidsOf = r20 => tens.filter(r => r.team && teamParent(r.team) === r20.team).sort((a, b) => t10.indexOf(a.team) - t10.indexOf(b.team));
  for (const r20 of twenties) kidsOf(r20).forEach(r => used.add(r));
  const rest = raids.filter(r => !used.has(r));
  const tabs = [];
  if (forties.length) tabs.push({ id: 'forty', list: forties, html: () => forties.map(r => raidCard(wid, r)).join('') + splitBar });
  for (const r20 of twenties) tabs.push({ id: 't20:' + r20.id, list: [r20, ...kidsOf(r20)], html: () => branch(r20) });
  if (rest.length) tabs.push({ id: 'rest', list: rest, html: () => `<div class="tree-kids">${rest.map(r => `<div class="tree-kid">${raidCard(wid, r)}</div>`).join('')}</div>` });
  if (!tabs.length) return '';
  const cur = tabs.find(t => t.id === UI.raidTab) || tabs[0];
  const label = t => t.id === 'rest' ? 'Other raids' : t.list.map(r => esc(r.name)).join(' · ');
  const fill = t => { const n = t.list.reduce((s, r) => s + r.roster.length, 0), m = t.list.reduce((s, r) => s + r.size, 0); return `<span class="mono">${n}/${m}</span>`; };
  return `<nav class="raid-tabs">${tabs.map(t => `<button class="${t === cur ? 'active' : ''}" data-act="raidTab" data-id="${esc(t.id)}">${label(t)} ${fill(t)}</button>`).join('')}</nav>
  <div class="raid-tree">${cur.html()}</div>`;
}

// "Plan the week": vælg hvilke raids der køres på hvilken dag (fx 10-man torsdag og 20-man mandag, eller omvendt)
function planSection(wid, w) {
  const days = w.days.filter(d => w.raids.some(r => r.date === d.date || r.cont === d.date));
  if (days.length !== 2) return '';
  const [a, b] = days;
  // Samme rækkefølge som fanerne: 40-man, 20-mans, 10-mans. Et raid der fortsætter står på begge dage.
  // swapped: hvordan det ser ud efter "Switch" (raids på én dag bytter dag; raids over begge dage bliver)
  const other = x => (x === a.date ? b.date : x === b.date ? a.date : x);
  const at = (r, swapped) => {
    if (!swapped) return [r.date, r.cont];
    const d = other(r.date), c = r.cont ? other(r.cont) : r.cont;
    return c && c < d ? [c, d] : [d, c];
  };
  const names = (date, swapped) => sortRaids(w.raids).filter(r => at(r, swapped).includes(date))
    .sort((x, y) => y.size - x.size)
    .map(r => r.name + (at(r, swapped)[1] === date ? ' (continued)' : '')).join(' + ');
  const dayLabel = d => `${parseIso(d.date).toLocaleDateString('en-GB', { weekday: 'long' })} ${fmtShort(d.date)}`;
  const option = (first, second, current) => `
    <button class="plan-opt ${current ? 'active' : ''}" ${current ? 'disabled' : 'data-act="swapDays"'}>
      <span class="label" style="margin:0">${current ? '✓ Current plan' : 'Switch to'}</span>
      <span><span class="muted">${esc(dayLabel(a))}:</span> <b>${esc(first)}</b></span>
      <span><span class="muted">${esc(dayLabel(b))}:</span> <b>${esc(second)}</b></span>
    </button>`;
  return `<section class="card">
    <h3>Plan the week</h3>
    <p class="small muted" style="margin:4px 0 12px">Choose which raids you clear on which day this week. Switching moves the raids to the other day and their Raid-Helper signups go with them.</p>
    <div class="plan-opts">
      ${option(names(a.date), names(b.date), true)}
      ${option(names(a.date, true), names(b.date, true), false)}
    </div>
  </section>`;
}

// Spillere der står i flere raids med samme lockout samme uge
function lockoutClashes(w) {
  const seen = {}, out = [];
  for (const r of sortRaids(w.raids)) for (const e of r.roster) (seen[r.lockout + '|' + e.p] = seen[r.lockout + '|' + e.p] || []).push(r.name);
  for (const [k, raids] of Object.entries(seen)) if (raids.length > 1) out.push({ p: k.split('|').slice(1).join('|'), raids });
  return out;
}
// "This week": tjekliste og officer-noter
function weekChecklist(wid, w) {
  const raids = sortRaids(w.raids);
  const dayName = d => parseIso(d).toLocaleDateString('en-GB', { weekday: 'short' });
  const items = []; // [status, tekst, handling]  status: ok | todo | warn
  for (const d of w.days) items.push([d.signups.length ? 'ok' : 'todo', `${dayName(d.date)}: ${d.signups.length ? 'signups' : 'import signups'}`]);
  for (const r of raids) items.push([r.roster.length >= r.size ? 'ok' : 'warn', `${r.name}${r.roster.length >= r.size ? '' : ': ' + r.roster.length + '/' + r.size}`]);
  // Samme spiller i to raids med samme lockout (fx 20-man A og 20-man B) – må ikke ske
  for (const c of lockoutClashes(w)) items.push(['bad', `${pName(c.p)} is in ${c.raids.join(' and ')}`]);
  items.push([w.posted ? 'ok' : 'todo', w.posted ? 'Posted on Discord' : 'Post on Discord', 'togglePosted']);
  for (const r of raids) items.push([r.done ? 'ok' : 'warn', `${r.name}: attendance`]);
  items.push([w.final ? 'ok' : 'warn', w.final ? 'Final' : 'Mark final', 'toggleFinal']);
  const done = items.filter(i => i[0] === 'ok').length;
  const sym = { ok: '✓', todo: '○', warn: '!', bad: '✗' };
  return `
    <div class="week-status">
      <div class="row" style="margin-bottom:8px"><div class="label" style="margin:0">This week</div><span class="spacer"></span>
        <span class="small muted">${done} of ${items.length} done</span></div>
      <div class="pills">${items.map(([st, t, act]) => act
        ? `<button class="pill ${st} clickable" data-act="${act}">${sym[st]} ${esc(t)}</button>`
        : `<span class="pill ${st}">${sym[st]} ${esc(t)}</span>`).join('')}</div>
      <textarea class="notes" data-chg="weekNotes" placeholder="Officer notes for ${weekLabel(wid)}, e.g. who is late on Sunday">${esc(w.notes)}</textarea>
    </div>`;
}

// Optælling af roller for en raid-dag. "+n" = kan spille rollen som off-spec
function dayRoles(signups) {
  const main = { Tank: 0, Healer: 0, Melee: 0, Ranged: 0 }, off = { Tank: 0, Healer: 0, Melee: 0, Ranged: 0 };
  for (const su of signups) {
    if (su.st === 'absence' || !su.opts.length) continue;
    const m = roleOf(su.opts[0].c, su.opts[0].s);
    main[m]++;
    for (const r of new Set(su.opts.slice(1).map(o => roleOf(o.c, o.s)))) if (r !== m) off[r]++;
  }
  return { main, off };
}

function raidDaysSection(wid, w) {
  const cards = w.days.map(d => {
    const sus = daySignups(d);
    const avail = sus.filter(s => s.st !== 'absence').length;
    const { main, off } = dayRoles(sus);
    const raidsOn = w.raids.filter(r => r.date === d.date);
    const box = role => `<div class="role-box"><div class="small muted">${ROLE_LABEL[role]}</div><b class="mono">${main[role]}</b>${off[role] ? `<span class="muted small"> +${off[role]}</span>` : ''}</div>`;
    // 40-man: et eller to events pr. dag, som kan fjernes enkeltvis
    const events = d.events && d.events.length
      ? `<div class="pills" style="margin:2px 0">${d.events.map((ev, i) => `<span class="pill info">📋 ${esc(ev.title)} · ${ev.signups.length}
          <button class="link" data-act="removeDayEvent" data-date="${d.date}" data-i="${i}" title="Remove this event">✕</button></span>`).join('')}</div>`
      : `<div class="small muted">${d.eventTitle ? esc(d.eventTitle) : 'No signups imported yet'}</div>`;
    return `<div class="day-card">
      <div class="row"><h3>${esc(fmtDay(d.date))} <span class="muted" style="font-weight:500">· ${esc(d.time || S.settings.raidTime)}</span></h3><span class="spacer"></span><button class="link" data-act="moveDayTab" data-date="${d.date}" title="${isForty() ? 'Move this day and its signups back to Raids' : 'Move this day and its signups to Raider alt run'}">${isForty() ? '→ Raids' : '→ Alt run'}</button>&nbsp;<button class="link danger" data-act="removeDay" data-date="${d.date}">Remove</button></div>
      ${events}
      ${d.importedAt ? `<div class="small muted">Imported ${ago(d.importedAt)}</div>` : ''}
      <div class="small" style="margin:8px 0"><b>${avail}</b> <span class="muted">available</span></div>
      <div class="role-boxes">${ROLES.map(box).join('')}</div>
      <div class="pills" style="margin:10px 0">${raidsOn.map(r => `<span class="pill info">${esc(r.name)}</span>`).join('') || '<span class="small muted">No raids on this day</span>'}</div>
      <button class="btn wide" data-act="openImport" data-date="${d.date}">${d.signups.length ? 'Add / re-import event' : 'Import signups'}</button>
    </div>`;
  }).join('');
  return `<section class="card">
    <div class="row" style="align-items:flex-start">
      <div><h3>Raid days</h3><p class="small muted" style="margin:4px 0 0">${isForty()
        ? 'Raider alt run has its own signups: import the alt-run Raid-Helper event here (or set the alt-run channel in Settings → Raid-Helper and it syncs by itself). The raid day and its raid are created when you import. Nothing on this tab affects the main raids, Attendance or Points.'
        : 'Signups come from Raid-Helper automatically – or import a day by hand.'} Numbers after + can play that role as off-spec.</p>
        ${wid >= resetOf(today()) ? `<div style="margin-top:4px">${syncLine(wid)}</div>` : ''}</div>
      <span class="spacer"></span>
      ${wid >= resetOf(today()) ? `<button class="btn" data-act="syncRaidHelper" ${RH.busy[wid] ? 'disabled' : ''} title="Fetch this week's Raid-Helper events now">⟳ Sync Raid-Helper</button>` : ''}
      <button class="btn primary" data-act="openImportAll">Import all days</button>
      <input type="date" id="new-day" value="${addDays(wid, 1)}" min="${wid}" max="${addDays(wid, 6)}">
      <button class="btn" data-act="addDay">Add raid day</button>
    </div>
    <div class="day-cards">${cards || '<p class="small muted">No raid days yet. Add one above.</p>'}</div>
  </section>`;
}

const AVAIL_OPTS = [['yes', 'Signed up'], ['tentative', 'Tentative'], ['late', 'Late'], ['bench', 'Bench'], ['absence', 'Absent'], ['none', 'Not signed up']];
function availabilitySection(wid, w) {
  const players = Object.values(S.players).filter(p => p.active !== false);
  const days = w.days.map(d => ({ d, sus: daySignups(d) }));
  const mainRole = p => p.cls && p.spec ? roleOf(p.cls, p.spec) : null;
  // Off-specs: de andre specs spilleren har meldt sig til med i denne uge
  const offspecs = p => {
    const seen = new Map();
    for (const { sus } of days) {
      const su = sus.find(x => x.p === p.id);
      if (su) for (const o of su.opts) if (!(o.c === p.cls && o.s === p.spec)) seen.set(o.c + o.s, o);
    }
    for (const s of p.offspecs || []) if (p.cls) seen.set(p.cls + s, { c: p.cls, s }); // Off-specs fra Players-fanen
    return [...seen.values()];
  };
  const specCell = (c, s) => `${roleIcon(roleOf(c, s))}<span>${esc(s)}</span>`;
  const row = p => {
    const offs = offspecs(p);
    return `<tr>
    <td><span class="pname" style="--cls:${clsColor(p.cls)}"><span class="cls-icon">${esc((p.cls || '?').charAt(0))}</span><b>${esc(p.name)}</b></span></td>
    <td><span class="spec-cell">${p.cls && p.spec ? specCell(p.cls, p.spec) : '<span class="muted">–</span>'}</span>
      ${offs.length ? `<div class="offs">${offs.map(o => `<span class="spec-cell off" title="Off-spec: ${esc(o.s)} ${esc(o.c)}">+ ${specCell(o.c, o.s)}</span>`).join('')}</div>` : ''}</td>
    ${days.map(({ d, sus }) => {
      const su = sus.find(x => x.p === p.id);
      const st = su ? su.st : 'none';
      const away = awayOn(p, d.date);
      const title = su && su.opts.length ? `Signed up as ${su.opts.map(o => o.s + ' ' + o.c).join(' / ')}` : '';
      return `<td><select class="avail st-${st}" data-chg="avail" data-date="${d.date}" data-p="${esc(p.id)}" title="${esc(title)}">${AVAIL_OPTS.map(([v, l]) => `<option value="${v}" ${v === st ? 'selected' : ''}>${l}</option>`).join('')}</select>${away ? `<div class="small muted" title="${esc(awaySpan(away) + (away.note ? ' · ' + away.note : ''))}">🏖 Vacation</div>` : ''}</td>`;
    }).join('')}
  </tr>`;
  };
  // Grupper efter rolle: tanks og healers til venstre, melee og ranged til højre
  // Spillere uden klasse/spec vises under Ranged
  const byRole = role => players.filter(p => (mainRole(p) || 'Ranged') === role)
    .sort((a, b) => a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name));
  const cols = 2 + days.length;
  const group = role => {
    const list = byRole(role);
    if (!list.length) return '';
    return `<tr class="role-head"><td colspan="${cols}">${roleIcon(role, `${ROLE_LABEL[role]} <span class="muted">${list.length}</span>`)}</td></tr>${list.map(row).join('')}`;
  };
  const table = roles => `<table class="avail-table"><thead><tr><th>Player</th><th>Spec <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:500">(+ off-spec)</span></th>${days.map(({ d }) => `<th>${esc(fmtDay(d.date))}</th>`).join('')}</tr></thead><tbody>${roles.map(group).join('')}</tbody></table>`;
  const count = role => byRole(role).length;
  // Knapper: tag dem der mangler signup (kun kommende raid-dage på Raids-fanen)
  const next = isForty() ? [] : missingDays(wid);
  const missing = new Set(next.flatMap(x => x.tag.map(p => p.id))).size;
  const tagRow = next.length && players.length ? `<div class="row" style="margin:10px 0">
        <button class="btn primary" data-act="tagMissing" ${UI.tagBusy ? 'disabled' : ''} title="Tag active players without a signup on Discord. You see the names before anything is posted.">${UI.tagBusy ? 'Checking signups…' : `🔔 Tag missing signups${missing ? ` (${missing})` : ''}`}</button>
        <button class="btn" data-act="goVacation" title="Open the vacation calendar on the Players tab">🏖 Vacation</button>
        <span class="small muted">Inactive players and players on vacation are not tagged.</span>
      </div>` : '';
  return `<section class="card">
    <details open>
      <summary><h3 style="display:inline">Availability</h3></summary>
      <div class="row" style="margin:10px 0 6px">
        <span class="pill st-yes">Signed up</span><span class="pill st-tentative">Tentative</span><span class="pill st-late">Late</span><span class="pill st-bench">Bench</span><span class="pill st-absence">Absent</span><span class="pill">Not signed up</span>
        <span class="spacer"></span><span class="small muted">Change a status with its dropdown. Hover it to see the spec they signed up as.</span>
      </div>
      ${tagRow}
      <div class="row role-legend">
        ${ROLES.map(r => roleIcon(r, `${ROLE_ONE[r]} <b>${count(r)}</b>`)).join('')}
        <span class="small muted">· <span class="spec-cell off" style="margin:0">+ off-spec</span> = other specs the player signed up with this week, or their Off-spec on the Players tab</span>
      </div>
      ${!players.length ? '<p class="small muted">No players yet. They are added when you import signups, or on the Players tab.</p>'
        : !days.length ? '<p class="small muted">Add a raid day to set availability.</p>'
        : `<div class="avail-cols"><div class="table-wrap">${table(['Tank', 'Healer'])}</div><div class="table-wrap">${table(['Melee', 'Ranged'])}</div></div>`}
    </details>
  </section>`;
}

// Lille oversigtskort øverst på ugen
function summaryCard(r) {
  const n = r.roster.length;
  const bs = reqBuffs(buffStatus(r));
  const okB = bs.filter(b => b.ok).length;
  const segs = 10;
  const on = Math.round(Math.min(n / r.size, 1) * segs);
  return `<div class="sum-card">
    <div class="top"><span class="name">${esc(r.name)}</span><span class="small muted">${esc(raidDays(r))}</span></div>
    <div class="top" style="margin-top:4px">
      <span class="count mono">${n}<span>/${r.size}</span></span>
      <span class="pill ${okB === bs.length ? 'ok' : 'warn'}">${okB}/${bs.length} buffs</span>
    </div>
    <div class="segs">${Array.from({ length: segs }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>
  </div>`;
}

function chip(pid, c, s, inner, extraCls = "", attrs = "") {
  // Hover: klasse/spec og den note, officererne har skrevet på spilleren (Players-fanen)
  const note = ((S.players[pid] && S.players[pid].note) || "").trim();
  if (note) inner = inner.replace("</span>", "</span><span class=\"note-ico\">📝</span>"); // efter navnet
  // Med note: et eget hover-kort der vises med det samme (se showNoteCard). Uden note: browserens titel.
  const hover = note
    ? `data-note="${esc(note)}" data-who="${esc(pName(pid))}" data-spec="${esc(c ? c + " – " + s : "")}"`
    : `title="${esc(c ? c + " – " + s : "")}"`;
  return `<div class="chip ${extraCls}" ${attrs} style="--cls:${clsColor(c)}" ${hover}><span class="cls-icon">${esc((c || "?").charAt(0))}</span>${inner}</div>`;
}

function raidCard(wid, r, extra = '') {
  const counts = roleCounts(r);
  const full = r.roster.length;
  const sizeCls = full === r.size ? 'ok' : full > r.size ? 'bad' : 'warn';
  const bs = buffStatus(r);
  const okB = reqBuffs(bs).filter(b => b.ok).length;

  // Én spiller i en gruppe
  const slot = e => {
    const su = signupOf(r, e.p);
    const opts = optsFor(r, e.p);
    const off = opts.length && !(opts[0].c === e.c && opts[0].s === e.s); // ikke main spec
    let flag = '';
    if (r.signups.length && !su) flag = '<span class="tag bad">not signed up</span>';
    else if (su && su.st === 'absence') flag = '<span class="tag bad">absent</span>';
    else if (su && su.st !== 'yes') flag = `<span class="tag">${esc(STATUS[su.st].label.toLowerCase())}</span>`;
    const specSel = opts.length > 1
      ? `<select class="${off ? 'offspec' : ''}" data-chg="rosterSpec" data-raid="${r.id}" data-i="${e.i}">${opts.map((o, k) => `<option value="${k}" ${o.c === e.c && o.s === e.s ? 'selected' : ''}>${shortSpec(o.s)}</option>`).join('')}</select>`
      : `<span class="spec ${off ? 'offspec' : ''}">${esc(shortSpec(e.s))}</span>`;
    const tank = roleOf(e.c, e.s) === 'Tank' ? '<span class="tag tank">Tank</span>' : '';
    return chip(e.p, e.c, e.s, `<span class="name">${esc(pName(e.p))}</span>${specSel}${flag}${tank}<button class="x" data-act="unassign" data-raid="${r.id}" data-i="${e.i}" title="Remove">✕</button>`, flag.includes("bad") ? "flag" : "", `draggable="true" data-drag-raid="${r.id}" data-drag-i="${e.i}"`);
  };

  // Roster delt i grupper á 5 (se arrangeGroups)
  const groupList = arrangeGroups(r);
  const groupsHtml = groupList.map((members, g) => {
    const empty = Math.max(0, Math.min(5, r.size - g * 5) - members.length);
    return `<div class="group" data-drop-raid="${r.id}" data-drop-g="${g}"><div class="label"><span>Group ${g + 1}</span><span>${members.length}/5</span></div>
      ${members.map(slot).join('')}${'<div class="slot-empty">Empty slot</div>'.repeat(empty)}</div>`;
  }).join('');

  // Tilmeldte der ikke er sat ind (bænk)
  const inRoster = new Set(r.roster.map(e => e.p));
  const benchRows = STATUS_ORDER.map(st => {
    const list = r.signups.filter(su => su.st === st && !inRoster.has(su.p) && !lockedElsewhere(wid, r, su.p) && !(S.players[su.p] && S.players[su.p].active === false)) // brugt i et andet raid med samme lockout, eller inaktiv: vises ikke
      .sort((a, b) => (a.t || 0) - (b.t || 0));
    if (!list.length) return '';
    return `<div class="label" style="margin-top:4px">${esc(STATUS[st].label)} (${list.length})</div><div class="status-row">${list.map(su => {
      const other = lockedElsewhere(wid, r, su.p);
      const p = S.players[su.p];
      const opts = optsFor(r, su.p);
      const o0 = opts[0] || {};
      const btns = opts.map((o, k) => `<button class="opt" data-act="assign" data-raid="${r.id}" data-p="${esc(su.p)}" data-k="${k}" ${other ? 'disabled' : ''} title="Add as ${esc(o.s)} ${esc(o.c)}">＋ ${esc(shortSpec(o.s))}</button>`).join('');
      const before = earlierRaid(wid, r, su.p);
      const tags = (p && p.prio ? '<span class="tag prio">prio</span>' : '') + (other ? `<span class="tag">in ${esc(other)}</span>` : '')
        + (before ? `<span class="tag tank" title="Raided ${esc(before.name)} earlier this week, so auto-fill picks them first">raided ${esc(parseIso(before.date).toLocaleDateString('en-GB', { weekday: 'short' }))}</span>` : '');
      return chip(su.p, o0.c, o0.s, `<span class="name">${esc(pName(su.p))}</span>${tags}${btns}`, other ? 'blocked' : '', `draggable="true" data-drag-raid="${r.id}" data-drag-p="${esc(su.p)}"`);
    }).join('')}</div>`;
  }).join('');
  const benchCount = r.signups.filter(su => su.st !== 'absence' && !inRoster.has(su.p) && !lockedElsewhere(wid, r, su.p) && !(S.players[su.p] && S.players[su.p].active === false)).length;

  const notSigned = Object.values(S.players)
    .filter(p => p.active !== false && !inRoster.has(p.id) && !signupOf(r, p.id) && !lockedElsewhere(wid, r, p.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Nødvendige buffs: ✓ / ✗ (rød). "Nice to have": ✓ / ○ (grå) og tæller ikke med i x/y buffs.
  const buffs = bs.map(b => {
    const cls = b.ok ? 'ok' : b.optional ? 'opt' : 'bad';
    const sym = b.ok ? '✓' : b.optional ? '○' : '✗';
    return `<span class="buff ${cls}" title="${b.optional ? 'Nice to have' : 'Needed'}${b.min > 1 ? ` – needs ${b.min}` : ''}">${sym} ${esc(b.label)}${b.min > 1 ? ` ${b.n}/${b.min}` : ''}</span>`;
  }).join('');

  return `
  <section class="card raid ${r.done ? 'done' : ''}">
    <div class="raid-head">
      <input class="raid-name" type="text" value="${esc(r.name)}" data-chg="raidName" data-raid="${r.id}">
      ${teamCat(r) ? `<select class="raid-team ${r.team ? '' : 'muted'}" data-chg="raidTeam" data-raid="${r.id}" title="Team: players with this ${teamCat(r)}-man team on the Players tab are preferred here"><option value="">No team</option>${(S.settings.teams[teamCat(r)] || []).map(t => `<option value="${esc(t)}" ${t === r.team ? 'selected' : ''}>Team ${esc(t)}</option>`).join('')}</select>` : ''}
      <select class="raid-type" data-chg="raidType" data-raid="${r.id}" title="Raid type: decides size, tanks, healers and which buffs are needed">${!typeOf(r) ? '<option value="">Choose raid…</option>' : ''}${(S.settings.raidTypes || []).map(t => `<option value="${t.id}" ${t.id === r.type ? 'selected' : ''}>${esc(t.name)} (${t.size})</option>`).join('')}</select>
      <select data-chg="raidDate" data-raid="${r.id}">${[...new Set([r.date, ...boxOf(r)[wid].days.map(d => d.date)])].sort().map(dt => `<option value="${dt}" ${dt === r.date ? 'selected' : ''}>${esc(fmtDay(dt))} · ${esc(dayTime(wid, dt, boxOf(r)))}</option>`).join('')}</select>
      ${r.size > 10 && !r.forty ? `<select class="${r.cont ? '' : 'muted'}" data-chg="raidCont" data-raid="${r.id}" title="Same team and lockout carry on another day if the raid is not cleared"><option value="">No 2nd day</option>${boxOf(r)[wid].days.map(d => d.date).filter(dt => dt > r.date).map(dt => `<option value="${dt}" ${dt === r.cont ? 'selected' : ''}>continues ${esc(fmtDay(dt))}</option>`).join('')}</select>` : ''}
      <span class="pill ${sizeCls} mono">${full}/${r.size}</span>
      <span class="small muted">${counts.Tank} tanks · ${counts.Healer} healers · ${counts.Melee} melee · ${counts.Ranged} ranged</span>
      <span class="pill ${okB === reqBuffs(bs).length ? 'ok' : 'warn'}">${okB}/${reqBuffs(bs).length} buffs</span>
      ${r.done ? '<span class="pill ok">✓ Attendance</span>' : ''}
      <div class="raid-actions">
        <button class="btn small primary" data-act="autofill" data-raid="${r.id}" title="Fill up from the signups">✨ Auto-fill</button>
        <button class="btn small" data-act="copy" data-raid="${r.id}">Copy for Discord</button>
        ${r.roster.some(e => Number.isInteger(e.g)) ? `<button class="btn small" data-act="autoGroups" data-raid="${r.id}" title="Forget the groups you dragged players into, and sort the groups automatically again">Auto groups</button>` : ""}
        <button class="btn small" data-act="clear" data-raid="${r.id}">Clear</button>
        <button class="btn small" data-act="toggleDone" data-raid="${r.id}" title="Records attendance for this raid: everyone in the roster raided, the rest who signed up were bench">${r.done ? 'Undo attendance' : 'Record attendance'}</button>
        <button class="btn small danger" data-act="deleteRaid" data-raid="${r.id}">Delete</button>
      </div>
    </div>
    ${extra}
    ${logLine(r)}
    <div class="buffs">${buffs}</div>
    <div class="groups">${groupsHtml}</div>
    <div class="legend small muted">Specs in <span class="offspec">amber</span> are off-specs: the player is in this raid on their second spec.
      Groups: tanks first, healers last with one Shadow Priest per healer group (Dark Inspiration and Vampiric Embrace only reach their own group, and Dark Inspiration does not stack), Retribution Paladins spread out for auras.</div>
    <div class="bench" data-drop-bench="${r.id}">
      <div class="row" style="margin-bottom:6px">
        <div class="label" style="margin:0">Bench · signed up, not in the raid</div><span class="pill">${benchCount}</span>
        <span class="spacer"></span>
        ${notSigned.length ? `<select data-chg="addPlayer" data-raid="${r.id}"><option value="">＋ Add player manually…</option>${notSigned.map(p => `<option value="${esc(p.id)}">${esc(p.name)}${p.spec ? ' – ' + esc(shortSpec(p.spec)) : ''}</option>`).join('')}</select>` : ''}
      </div>
      ${benchRows || `<p class="muted small" style="margin:0">${r.signups.length ? 'Everyone who signed up is in the raid.' : r.forty ? 'No signups yet. Import a Raid-Helper event above.' : 'No signups for this day yet. Import them under <b>Raid days</b>.'}</p>`}
    </div>
  </section>`;
}

// ----- Spillere -----
function viewPlayers() {
  const stats = playerStats(computeAttendance());
  const ls = logStats();
  const f = UI.playerFilter.toLowerCase();
  const list = Object.values(S.players)
    .filter(p => !f || (p.name + ' ' + (p.discord || '') + ' ' + p.cls + ' ' + p.spec).toLowerCase().includes(f))
    .sort((a, b) => (b.active !== false) - (a.active !== false) || ROLES.indexOf(roleOf(a.cls, a.spec)) - ROLES.indexOf(roleOf(b.cls, b.spec)) || a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name));
  const clsOpts = c => `<option value="">–</option>` + Object.keys(CLASSES).map(k => `<option ${k === c ? 'selected' : ''}>${k}</option>`).join('');
  const specOpts = (c, s) => `<option value="">–</option>` + (CLASSES[c] ? Object.keys(CLASSES[c]).map(k => `<option ${k === s ? 'selected' : ''}>${k}</option>`).join('') : '');
  return `
  <div class="row" style="margin-bottom:16px">
    <h2>Players</h2><span class="muted">(${Object.keys(S.players).length})</span>
    <span class="spacer"></span>
    <input type="text" placeholder="Search…" value="${esc(UI.playerFilter)}" data-chg="playerFilter">
    <button class="btn primary" data-act="addPlayer">＋ New player</button>
  </div>
  ${teamOverview()}
  ${vacationCard()}
  <div class="card table-wrap">
  ${list.length ? `<table>
    <thead><tr><th title="Role of the main spec">Role</th><th>Character</th><th>Discord</th><th>Class</th><th>Spec</th><th title="Other specs the player can play. Click to turn on or off – several are allowed. Auto-fill can place the player on them instead of the bench, in 10, 20 and 40-man">Off-specs</th><th title="The player's 20-man team and 10-man team – pick one or both. A wish, not a rule: auto-fill may move them if the composition needs it (weighted by Team preference in Settings). Players marked Prio always stay on their team.">Teams</th><th>Prio</th><th>Active</th><th>Notes</th><th>Attendance</th><th title="Points from Warcraft Logs (boss kills + bench), see the Attendance tab">Points</th><th title="Average Warcraft Logs parse over all logged raids">Avg parse</th><th></th></tr></thead>
    <tbody>${list.map(p => {
      const s = stats[p.id] || {};
      const offBtns = CLASSES[p.cls] ? Object.keys(CLASSES[p.cls]).filter(k => k !== p.spec).map(k => { const on = (p.offspecs || []).includes(k); return `<button class="off-chip ${on ? 'on' : ''}" data-act="toggleOffspec" data-p="${esc(p.id)}" data-s="${k}" title="${on ? 'Remove' : 'Add'} ${k} (${ROLE_ONE[roleOf(p.cls, k)]}) as off-spec">${roleIcon(roleOf(p.cls, k))}${esc(shortSpec(k))}</button>`; }).join('') : '<span class="muted">–</span>';
      const teamSel = cat => `<select class="team-select ${p['team' + cat] ? '' : 'muted'}" data-chg="pField" data-p="${esc(p.id)}" data-f="team${cat}" title="${cat}-man team"><option value="">${cat}-man: none</option>${(S.settings.teams[cat] || []).map(t => `<option value="${esc(t)}" ${t === p['team' + cat] ? 'selected' : ''}>${cat}-man ${esc(t)}</option>`).join('')}</select>`;
      return `<tr style="${p.active === false ? 'opacity:.5' : ''}">
        <td>${p.cls && p.spec ? roleIcon(roleOf(p.cls, p.spec)) : '<span class="muted">–</span>'}</td>
        <td><input type="text" value="${esc(p.name)}" data-chg="pField" data-p="${esc(p.id)}" data-f="name" style="width:150px"></td>
        <td class="muted small">${esc(p.discord || '–')}</td>
        <td><select class="cls-select ${p.cls ? 'has-cls' : ''}" style="--cls:${clsColor(p.cls)}" data-chg="pField" data-p="${esc(p.id)}" data-f="cls">${clsOpts(p.cls)}</select></td>
        <td><select data-chg="pField" data-p="${esc(p.id)}" data-f="spec">${specOpts(p.cls, p.spec)}</select></td>
        <td><div class="off-chips">${offBtns}</div></td>
        <td><div class="team-sels">${teamSel('20')}${teamSel('10')}</div></td>
        <td><input type="checkbox" ${p.prio ? 'checked' : ''} data-chg="pField" data-p="${esc(p.id)}" data-f="prio"></td>
        <td><input type="checkbox" ${p.active !== false ? 'checked' : ''} data-chg="pField" data-p="${esc(p.id)}" data-f="active"></td>
        <td><input type="text" value="${esc(p.note || '')}" data-chg="pField" data-p="${esc(p.id)}" data-f="note"></td>
        <td class="small">${s.pct == null ? '<span class="muted">–</span>' : `<span class="bar"><span style="width:${s.pct}%"></span></span>${s.pct}%`}</td>
        <td>${ls[p.id] ? `<b>${Math.round(ls[p.id].pts * 10) / 10}</b>` : '<span class="muted">–</span>'}</td>
        <td>${parseCell(ls[p.id] && ls[p.id].avg)}</td>
        <td><button class="btn small danger" data-act="deletePlayer" data-p="${esc(p.id)}">Delete</button></td>
      </tr>`;
    }).join('')}</tbody></table>` : `<div class="empty">No players yet. They are created automatically when you import from Raid-Helper.</div>`}
  </div>`;
}

// Oversigt over holdene: 20-man → 10-man, med antal og roller
function teamOverview() {
  const ps = Object.values(S.players).filter(p => p.active !== false);
  const roles = list => {
    const c = { Tank: 0, Healer: 0, Melee: 0, Ranged: 0 };
    for (const p of list) if (p.cls && p.spec) c[roleOf(p.cls, p.spec)]++;
    return ROLES.map(r => roleIcon(r, `<b>${c[r]}</b>`)).join('');
  };
  const box = (label, list, sub = '') => `<div class="team-box">
      <div class="row"><b>${esc(label)}</b><span class="pill">${list.length}</span><span class="spacer"></span><span class="team-roles">${roles(list)}</span></div>${sub}</div>`;
  const t20 = S.settings.teams['20'] || [], t10 = S.settings.teams['10'] || [];
  if (!ps.some(p => p.team20 || p.team10)) return '';
  const no20 = ps.filter(p => !p.team20).length, no10 = ps.filter(p => !p.team10).length;
  const row = (cat, list) => `<div class="label" style="margin:10px 0 6px">${cat}-man teams</div>
    <div class="team-subs" style="margin-top:0">${list.map(t => box(`${cat}-man ${t}`, ps.filter(p => p['team' + cat] === t))).join('')}</div>`;
  return `<section class="card">
    <h3 style="margin-bottom:2px">Teams</h3>
    ${row('20', t20)}
    ${row('10', t10)}
    <div class="small muted" style="margin-top:8px">${no20} active without a 20-man team · ${no10} without a 10-man team</div>
  </section>`;
}

// ----- Fremmøde -----
function viewAttendance() {
  const units = computeAttendance();
  const stats = playerStats(units);
  const ls = logStats();
  const last = units.slice(-10);
  const players = Object.values(S.players).filter(p => (stats[p.id] && stats[p.id].total) || ls[p.id])
    .sort((a, b) => ((ls[b.id] || {}).pts || 0) - ((ls[a.id] || {}).pts || 0) || ((stats[b.id] || {}).pct ?? -1) - ((stats[a.id] || {}).pct ?? -1) || a.name.localeCompare(b.name));
  const sym = { raid: ['●', 'att-raid', 'Raided'], bench: ['◐', 'att-bench', 'Bench'], absence: ['✗', 'att-absence', 'Absent'] };
  const logged = Object.values(S.weeks).flatMap(w => w.raids).filter(r => r.log).length;
  return `
  <div class="row" style="margin-bottom:16px"><h2>Attendance</h2>
    <span class="spacer"></span>
    <span class="small muted"><span class="att-raid">●</span> raided &nbsp; <span class="att-bench">◐</span> bench &nbsp; <span class="att-absence">✗</span> absent &nbsp; <span class="att-none">·</span> not signed up</span>
  </div>
  <div class="card table-wrap">
  ${players.length ? `<table>
    <thead><tr><th>Player</th>
      <th title="From Warcraft Logs: ${S.settings.pointsPerBoss ?? 1} point per boss kill the player was in. Benched players get the raid's bosses × ${S.settings.benchFactor ?? 1}.">Points</th>
      <th title="Boss kills the player was in / bosses killed in the raids they raided or were benched for (Warcraft Logs)">Bosses</th>
      <th title="Average Warcraft Logs parse over all logged raids (dps for tanks and dps, hps for healers)">Avg parse</th>
      <th>Attendance</th><th>Raids</th><th>Bench</th><th>Absent</th><th>Not signed</th>
      ${last.map(u => `<th class="att-cell" title="${esc(u.name)} – ${fmtDay(u.date)}">${fmtShort(u.date)}<br><span class="muted">${esc(u.lockout)}</span></th>`).join('')}</tr></thead>
    <tbody>${players.map(p => {
      const s = stats[p.id] || { raid: 0, bench: 0, absence: 0, none: 0, pct: null };
      const l = ls[p.id];
      return `<tr><td><span class="pname" style="--cls:${clsColor(p.cls)}"><b>${esc(p.name)}</b></span></td>
        <td>${l ? `<b>${Math.round(l.pts * 10) / 10}</b>` : '<span class="muted">–</span>'}</td>
        <td class="small">${l ? `${l.kills}/${l.bosses}` : '<span class="muted">–</span>'}</td>
        <td>${parseCell(l && l.avg)}</td>
        <td>${s.pct == null ? '<span class="muted">–</span>' : `<span class="bar"><span style="width:${s.pct}%"></span></span>${s.pct}%`}</td>
        <td>${s.raid}</td><td>${s.bench}</td><td>${s.absence}</td><td>${s.none}</td>
        ${last.map(u => { const o = u.out[p.id]; const x = sym[o]; return x ? `<td class="att-cell ${x[1]}" title="${x[2]}">${x[0]}</td>` : '<td class="att-cell att-none">·</td>'; }).join('')}
      </tr>`;
    }).join('')}</tbody></table>` : `<div class="empty">No attendance yet. Raids count once their date has passed or you have clicked <b>Record attendance</b>.</div>`}
  </div>
  <p class="small muted">Points come from Warcraft Logs: paste the report link on each raid card after the raid (${logged} raid${logged === 1 ? '' : 's'} with a log so far).
    Raided players get ${S.settings.pointsPerBoss ?? 1} point per boss kill they were in; benched players get the raid's number of bosses × ${S.settings.benchFactor ?? 1}. A player in the roster who is not in the log gets 0.
    Attendance % = (raids + bench) / all raid nights since the player first showed up; raids with the same lockout in the same week count as one night.</p>`;
}

// ----- To-do -----
// Fælles liste for officerne: hvad der skal laves eller opdateres i raid rosteren
function whoAmI() {
  try { if (CLOUD.user) return CLOUD.user.displayName || CLOUD.user.email.split('@')[0]; } catch (e) { /* ikke logget ind */ }
  return 'Me';
}
function viewTodo() {
  const open = S.todos.filter(t => !t.done);
  const done = S.todos.filter(t => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const when = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const item = t => `<div class="todo-item ${t.done ? 'done' : ''}">
      <input type="checkbox" ${t.done ? 'checked' : ''} data-act="toggleTodo" data-id="${t.id}" title="${t.done ? 'Mark as not done' : 'Mark as done'}">
      <div class="todo-text">
        <div>${esc(t.text)}</div>
        <div class="small muted">${t.for ? `<span class="pill info">for ${esc(t.for)}</span> ` : ''}added by ${esc(t.by || '?')} · ${when(t.at)}${t.done ? ` · done by ${esc(t.doneBy || '?')} ${when(t.doneAt)}` : ''}</div>
      </div>
      <button class="link" data-act="removeTodo" data-id="${t.id}" title="Delete this to-do">✕</button>
    </div>`;
  return `<div class="row" style="margin-bottom:16px"><h2>To-do</h2><span class="spacer"></span>
      ${done.length ? '<button class="btn small" data-act="clearDoneTodos">Clear done</button>' : ''}</div>
    <div class="card">
      <p class="small muted" style="margin:0 0 10px">What needs to be done or updated in the raid roster. Everyone with access sees the same list.</p>
      <div class="row todo-add">
        <input type="text" id="todo-text" placeholder="What should be done? e.g. Add Bob as healer off-spec" style="flex:1;min-width:260px">
        <input type="text" id="todo-for" placeholder="For (optional)" style="width:150px">
        <button class="btn primary" data-act="addTodo">Add</button>
      </div>
    </div>
    <div class="card"><h3 style="margin-bottom:8px">Open <span class="muted">(${open.length})</span></h3>
      ${open.length ? open.map(item).join('') : '<div class="empty">Nothing to do right now.</div>'}</div>
    ${done.length ? `<div class="card"><h3 style="margin-bottom:8px">Done <span class="muted">(${done.length})</span></h3>${done.map(item).join('')}</div>` : ''}`;
}

// ----- Log -----
function viewLog() {
  return `<div class="row" style="margin-bottom:16px"><h2>Log</h2><span class="spacer"></span>
    ${S.log.length ? '<button class="btn small" data-act="clearLog">Clear log</button>' : ''}</div>
  <div class="card">${S.log.length ? S.log.map(l => `<div class="log-item"><time>${new Date(l.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time><span>${esc(l.text)}</span></div>`).join('') : '<div class="empty">No changes yet.</div>'}</div>`;
}

// ----- Indstillinger -----
function viewSettings() {
  const st = S.settings;
  const clsSel = (c, i) => `<select data-chg="buffField" data-i="${i}" data-f="cls">${Object.keys(CLASSES).map(k => `<option ${k === c ? 'selected' : ''}>${k}</option>`).join('')}</select>`;
  return `
  <h2 style="margin-bottom:16px">Settings</h2>
  <div class="card">
    <h3 style="margin-bottom:10px">General</h3>
    <div class="kv">
      <label>Team name</label><input type="text" value="${esc(st.teamName)}" data-chg="setting" data-f="teamName">
      <label>Reset day</label><select data-chg="setting" data-f="resetDay" data-num="1">${DAYS.map((d, i) => `<option value="${i}" ${i === +st.resetDay ? 'selected' : ''}>${d}</option>`).join('')}</select>
      <label>First raid week</label><span><input type="date" value="${esc(st.firstWeek || '')}" data-chg="setting" data-f="firstWeek"> <span class="small muted">weeks before this are not offered in the week picker</span></span>
      <label>Raid time</label><span><input type="time" value="${esc(st.raidTime || '')}" data-chg="setting" data-f="raidTime"> <span class="small muted">start time for raid days you create (imported events use their own time)</span></span>
      <label>Bench bonus</label><span><input type="number" value="${st.benchBonus}" data-chg="setting" data-f="benchBonus" data-num="1" style="width:80px"> <span class="small muted">points per bench in the last 4 weeks (auto-fill)</span></span>
      <label>Prio bonus</label><span><input type="number" value="${st.prioBonus}" data-chg="setting" data-f="prioBonus" data-num="1" style="width:80px"> <span class="small muted">points for players marked prio</span></span>
      <label>Raided earlier</label><span><input type="number" value="${st.earlierBonus ?? 120}" data-chg="setting" data-f="earlierBonus" data-num="1" style="width:80px"> <span class="small muted">points for players who are already in a raid earlier the same week (Thursday raiders get Monday first). 0 turns it off.</span></span>
      <label>Points per boss</label><span><input type="number" step="0.1" value="${st.pointsPerBoss ?? 1}" data-chg="setting" data-f="pointsPerBoss" data-num="1" style="width:80px"> <span class="small muted">attendance points per boss kill the player was in (from the Warcraft Logs link on each raid)</span></span>
      <label>Bench credit</label><span><input type="number" step="0.1" value="${st.benchFactor ?? 1}" data-chg="setting" data-f="benchFactor" data-num="1" style="width:80px"> <span class="small muted">benched players get the raid's bosses × this (1 = same as raiding, 0.5 = half)</span></span>
      <label>Buff weight</label><span><input type="number" value="${st.buffWeight ?? 40}" data-chg="setting" data-f="buffWeight" data-num="1" style="width:80px"> <span class="small muted">points for a player who covers a missing buff (nice-to-have buffs give half)</span></span>
      <label>Teams</label><span class="row" style="gap:14px">
        <span><span class="small muted">20-man</span> <input type="text" value="${esc((st.teams['20'] || []).join(', '))}" data-chg="teamsField" data-cat="20" style="width:120px"></span>
        <span><span class="small muted">10-man</span> <input type="text" value="${esc((st.teams['10'] || []).join(', '))}" data-chg="teamsField" data-cat="10" style="width:160px"></span>
        <span class="small muted">comma-separated. Pick a team on each raid card, and each player's 20-man and 10-man team on the Players tab.</span></span>
      <label>Team preference</label><span><input type="number" value="${st.teamWeight ?? 30}" data-chg="setting" data-f="teamWeight" data-num="1" style="width:80px"> <span class="small muted">points for placing a player in a raid with their preferred team for that size (and minus in another raid with the same lockout that has their team). <b>Lower than Buff weight</b>: the optimal setup wins over your teams. <b>Higher</b>: your teams win over a missing buff. Tanks and healers always come first. 0 turns it off. <b>Players marked Prio always stay on their team.</b></span></span>
    </div>
  </div>

  <div class="card table-wrap">
    <div class="row" style="margin-bottom:10px"><h3>Raid types</h3><span class="spacer"></span><button class="btn small" data-act="addRaidType">＋ Add raid</button></div>
    <p class="small muted" style="margin-top:0">One row per raid in the game. Each raid type has its own size and roles, and its own buffs in the table below.
      Changes apply to new raids and when you pick a raid type on a raid card.</p>
    <table><thead><tr><th>Raid</th><th>Size</th><th>Tanks</th><th>Healers</th><th></th></tr></thead>
    <tbody>${(st.raidTypes || []).map((t, i) => `<tr>
      <td><input type="text" value="${esc(t.name)}" data-chg="typeField" data-i="${i}" data-f="name"></td>
      <td><input type="number" value="${t.size}" data-chg="typeField" data-i="${i}" data-f="size" data-num="1" style="width:70px"></td>
      <td><input type="number" value="${t.tanks}" data-chg="typeField" data-i="${i}" data-f="tanks" data-num="1" style="width:60px"></td>
      <td><input type="number" value="${t.healers}" data-chg="typeField" data-i="${i}" data-f="healers" data-num="1" style="width:60px"></td>
      <td><button class="btn small danger" data-act="delRaidType" data-i="${i}">Delete</button></td></tr>`).join('')}</tbody></table>
    <div class="row" style="margin-top:12px">
      <span class="small muted">New raids on the Raider alt run tab are</span>
      <select data-chg="setting" data-f="fortyType">${(st.raidTypes || []).map(t => `<option value="${t.id}" ${t.id === st.fortyType ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
    </div>
  </div>

  <div class="card table-wrap">
    <div class="row" style="margin-bottom:10px"><h3>Raid templates (20 &amp; 10-man tab)</h3><span class="spacer"></span><button class="btn small" data-act="addTpl">＋ Add</button></div>
    <p class="small muted" style="margin-top:0">The raids created in each new week. Size and roles come from the raid type. A player can only be in one raid per <b>lockout</b> each week.</p>
    <table><thead><tr><th>Name</th><th>Raid type</th><th>Team</th><th>Day</th><th title="The same team and lockout carry on this day if the raid is not cleared">Continues</th><th>Lockout</th><th></th></tr></thead>
    <tbody>${st.raids.map((t, i) => `<tr>
      <td><input type="text" value="${esc(t.name)}" data-chg="tplField" data-i="${i}" data-f="name"></td>
      <td><select data-chg="tplField" data-i="${i}" data-f="type">${(st.raidTypes || []).map(ty => `<option value="${ty.id}" ${ty.id === t.type ? 'selected' : ''}>${esc(ty.name)} (${ty.size})</option>`).join('')}</select></td>
      <td>${(() => { const ty = (st.raidTypes || []).find(x => x.id === t.type); const cat = ty ? (ty.size <= 10 ? '10' : ty.size <= 20 ? '20' : null) : null; return cat ? `<select data-chg="tplField" data-i="${i}" data-f="team"><option value="">No team</option>${(st.teams[cat] || []).map(x => `<option value="${esc(x)}" ${x === t.team ? 'selected' : ''}>Team ${esc(x)}</option>`).join('')}</select>` : '<span class="muted">–</span>'; })()}</td>
      <td><select data-chg="tplField" data-i="${i}" data-f="day" data-num="1">${DAYS.map((d, k) => `<option value="${k}" ${k === +t.day ? 'selected' : ''}>${d}</option>`).join('')}</select></td>
      <td><select data-chg="tplField" data-i="${i}" data-f="cont"><option value="">–</option>${DAYS.map((d, k) => k === +t.day ? '' : `<option value="${k}" ${t.cont !== undefined && t.cont !== '' && k === +t.cont ? 'selected' : ''}>${d}</option>`).join('')}</select></td>
      <td><input type="text" value="${esc(t.lockout)}" data-chg="tplField" data-i="${i}" data-f="lockout" style="width:80px"></td>
      <td><button class="btn small danger" data-act="delTpl" data-i="${i}">Delete</button></td></tr>`).join('')}</tbody></table>
  </div>

  <div class="card table-wrap">
    <div class="row" style="margin-bottom:10px"><h3>Buffs to check</h3><span class="spacer"></span><button class="btn small" data-act="addBuff">＋ Add</button></div>
    <p class="small muted" style="margin-top:0">For each raid type: <b>Needed</b> counts in "x/y buffs" and is red when missing. <b>Nice</b> is grey when missing and has half weight in auto-fill. <b>Off</b> is not shown for that raid.</p>
    <table><thead><tr><th>Name</th><th>Class</th><th>Specs (comma, empty = all)</th><th>Need</th>${(st.raidTypes || []).map(t => `<th>${esc(t.name)}</th>`).join('')}<th></th></tr></thead>
    <tbody>${st.buffs.map((b, i) => `<tr>
      <td><input type="text" value="${esc(b.label)}" data-chg="buffField" data-i="${i}" data-f="label"></td>
      <td>${clsSel(b.cls, i)}</td>
      <td><input type="text" value="${esc(b.specs.join(', '))}" data-chg="buffField" data-i="${i}" data-f="specs"></td>
      <td><input type="number" value="${b.min}" data-chg="buffField" data-i="${i}" data-f="min" data-num="1" style="width:60px"></td>
      ${(st.raidTypes || []).map(t => {
        const m = (b.modes && b.modes[t.id]) || (b.optional ? 'nice' : 'need');
        return `<td><select class="mode-${m}" data-chg="buffMode" data-i="${i}" data-t="${t.id}">${[['need', 'Needed'], ['nice', 'Nice'], ['off', 'Off']].map(([v, l]) => `<option value="${v}" ${v === m ? 'selected' : ''}>${l}</option>`).join('')}</select></td>`;
      }).join('')}
      <td><button class="btn small danger" data-act="delBuff" data-i="${i}">Delete</button></td></tr>`).join('')}</tbody></table>
  </div>

  ${raidHelperCard()}
  ${logsCard()}
  ${discordCard()}
  ${accessCard()}

  <div class="card">
    <h3 style="margin-bottom:10px">Backup</h3>
    <p class="small muted" style="margin-top:0">Save everything (players, weeks, attendance, settings) as a file now and then. Restoring replaces what is here now – for all raid leaders when you are signed in.</p>
    <div class="row">
      <button class="btn primary" data-act="exportData">Save backup</button>
      <button class="btn" data-act="copyData">Show backup as text</button>
      <button class="btn" data-act="pasteData">Paste backup text…</button>
      <label class="btn">Restore from file… <input type="file" accept=".json,application/json" data-chg="importData" hidden></label>
      <span class="spacer"></span>
      <button class="btn danger" data-act="resetAll">Delete all data</button>
    </div>
  </div>`;
}

// ----- Små pop-up vinduer (i stedet for browserens confirm/prompt) -----
// Brug:  if (await ask('Er du sikker?')) ...   /   const navn = await askText('Navn:')
function openModal(m) { return new Promise(res => { UI.modal = { ...m, res }; renderDialog(); }); }
const ask = (msg, okLabel = 'Yes', danger = true) => openModal({ kind: 'confirm', msg, okLabel, danger });
const askText = (msg, value = '') => openModal({ kind: 'prompt', msg, value });
const showText = (msg, value) => openModal({ kind: 'text', msg, value });
function closeModal(result) {
  const m = UI.modal;
  UI.modal = null;
  renderDialog();
  if (m) m.res(result);
}
function renderModal(d, m) {
  if (m.kind === 'tagMissing') { d.innerHTML = tagMissingDialog(m); return; }
  const field = m.kind === 'prompt' ? `<input type="text" id="modal-input" value="${esc(m.value)}" style="width:100%">`
    : m.kind === 'text' ? `<textarea id="modal-input" readonly>${esc(m.value)}</textarea>` : '';
  const buttons = m.kind === 'text'
    ? `<button class="btn" data-act="modalCancel">Close</button><button class="btn primary" data-act="modalCopy">Copy</button>`
    : `<button class="btn" data-act="modalCancel">Cancel</button><button class="btn ${m.danger ? 'danger' : 'primary'}" data-act="modalOk">${esc(m.okLabel || 'OK')}</button>`;
  d.innerHTML = `<div class="dialog"><p style="margin-top:0">${esc(m.msg)}</p>${field}<div class="actions">${buttons}</div></div>`;
  setTimeout(() => { const i = $('modal-input'); if (i) { i.focus(); i.select(); } }, 0);
}

// ----- Import-dialog -----
function renderDialog() {
  const d = $('dialog');
  if (UI.modal) { d.hidden = false; renderModal(d, UI.modal); return; }
  const imp = UI.imp;
  if (!imp) { d.hidden = true; d.innerHTML = ''; return; }
  d.hidden = false;
  if (imp.forty) { renderFortyDialog(d, imp); return; }
  if (!imp.parsed) {
    const links = (imp.urls || []).map(u => `<br><a href="${esc(u)}" target="_blank" rel="noopener">Open ${esc(u.split('/').pop())} ↗</a>`).join('');
    d.innerHTML = `<div class="dialog">
      <h3>${imp.all ? 'Import all days' : imp.forDay ? `Import signups for ${esc(fmtDay(imp.forDay))}` : 'Import from Raid-Helper'}</h3>
      <p class="small muted" style="margin-top:0">${imp.all
        ? 'Paste the <b>event links</b> or <b>event IDs</b> from Raid-Helper, <b>one per line</b>. Each event goes to the raid day with its date.'
        : 'Paste the <b>event link</b> or the <b>event ID</b> from Raid-Helper (in Discord: right-click the event → Copy ID).'}
      If that does not work, open <code>https://raid-helper.xyz/api/v4/events/&lt;ID&gt;</code>, select all (Ctrl+A), copy and paste the text here${imp.all ? ' (one event at a time)' : ''}.</p>
      <textarea id="imp-text" placeholder="https://raid-helper.dev/event/1234567890123456789${imp.all ? '\nhttps://raid-helper.dev/event/…' : '  –  or JSON'}">${esc(imp.text || '')}</textarea>
      ${imp.error ? `<div class="error">${esc(imp.error)}${links}</div>` : ''}
      <div class="actions">
        <button class="btn" data-act="closeImport">Cancel</button>
        <button class="btn primary" data-act="readImport" ${imp.loading ? 'disabled' : ''}>${imp.loading ? 'Fetching…' : imp.all ? 'Import' : 'Read event'}</button>
      </div></div>`;
    setTimeout(() => { const t = $('imp-text'); if (t && !imp.text) t.focus(); }, 0);
    return;
  }
  const p = imp.parsed;
  const wid = resetOf(imp.date);
  const w = S.weeks[wid];
  const days = w ? w.days : [];
  const counts = STATUS_ORDER.map(st => [st, p.signups.filter(s => s.st === st).length]).filter(x => x[1]);
  d.innerHTML = `<div class="dialog">
    <h3>${esc(p.title)}</h3>
    <div class="kv">
      <label>Date</label><input type="date" value="${imp.date}" data-chg="impDate">
      <label>Week</label><span>${weekLabel(wid)} <span class="muted">(${weekSpan(wid)})${w ? '' : ' – will be created'}</span></span>
      <label>Signups</label><span>${p.signups.length} — ${counts.map(([st, n]) => `${STATUS[st].label}: ${n}`).join(', ')}</span>
      <label>Import into</label>
      <select data-chg="impTarget">
        ${days.map(x => `<option value="day:${x.date}" ${imp.target === 'day:' + x.date ? 'selected' : ''}>Raid day ${esc(fmtDay(x.date))}${x.signups.length ? ' (update)' : ''}</option>`).join('')}
        ${days.some(x => x.date === imp.date) ? '' : `<option value="new" ${imp.target === 'new' ? 'selected' : ''}>New raid day ${esc(fmtDay(imp.date))}</option>`}
      </select>
    </div>
    <p class="small muted">All raids on that day get these signups. Your rosters are kept, and players who dropped out are marked in red.</p>
    <div class="actions">
      <button class="btn" data-act="closeImport">Cancel</button>
      <button class="btn primary" data-act="doImport">Import</button>
    </div></div>`;
}

// 40-man import: et eller flere events. Events med samme dato slås sammen til ét hold på den raid-dag.
function renderFortyDialog(d, imp) {
  const links = (imp.urls || []).map(u => `<br><a href="${esc(u)}" target="_blank" rel="noopener">Open ${esc(u.split('/').pop())} ↗</a>`).join('');
  d.innerHTML = `<div class="dialog">
    <h3>${imp.forDay ? `Import signups for ${esc(fmtDay(imp.forDay))}` : 'Import Raid-Helper events'}</h3>
    <p class="small muted" style="margin-top:0">Paste the <b>event links</b> or <b>event IDs</b> from Raid-Helper, <b>one per line</b>.
    ${imp.forDay ? 'All events go to this raid day, and their signups are merged into one list.' : 'Each event goes to the raid day with its date. Events on the same date are merged into one list.'}
    An event that is already imported is updated. If fetching does not work, open <code>https://raid-helper.xyz/api/v4/events/&lt;ID&gt;</code>, select all (Ctrl+A), copy and paste the text here – one event at a time.</p>
    <textarea id="imp-text" placeholder="https://raid-helper.dev/event/1234567890123456789\nhttps://raid-helper.dev/event/…">${esc(imp.text || '')}</textarea>
    ${imp.error ? `<div class="error">${esc(imp.error)}${links}</div>` : ''}
    <div class="actions">
      <button class="btn" data-act="closeImport">Cancel</button>
      <button class="btn primary" data-act="readImport" ${imp.loading ? 'disabled' : ''}>${imp.loading ? 'Fetching…' : 'Import'}</button>
    </div></div>`;
  setTimeout(() => { const t = $('imp-text'); if (t && !imp.text) t.focus(); }, 0);
}

// Læg et Raid-Helper event på en 40-man raid-dag (opretter uge, dag og 40-man raid hvis de mangler)
// Læg et Raid-Helper event på en raid-dag. En dag kan have flere events (de slås sammen til én liste).
// Ugen oprettes med alle skabelon-raids, hvis den mangler.
function importFortyEvent(ev, date, alt = isForty()) {
  const wid = resetOf(date);
  const w = alt ? (S.forty.weeks[wid] = S.forty.weeks[wid] || emptyWeek()) : (S.weeks[wid] || createWeek(wid));
  let day = w.days.find(x => x.date === date);
  if (!day) { day = newDay(date); w.days.push(day); w.days.sort((a, b) => a.date.localeCompare(b.date)); }
  if (alt && !w.raids.some(r => r.date === date)) w.raids.push(...newAltDayRaids(date));
  // Ældre dag med én import: gør den til et event, så den kan slås sammen med flere
  if (!day.events) day.events = day.signups.length ? [{ id: day.eventId, title: day.eventTitle, signups: day.signups, importedAt: day.importedAt }] : [];
  ensurePlayers(ev.signups);
  const e = { id: ev.id, channelId: ev.channelId || '', title: ev.title, date: ev.date, time: ev.time, signups: ev.signups, importedAt: Date.now() };
  const i = day.events.findIndex(x => x.id && x.id === ev.id);
  if (i >= 0) day.events[i] = e; else day.events.push(e);
  fortyDayFromEvents(day);
  if (ev.time && !day.time) day.time = ev.time;
  return { wid, day };
}
// En 40-man dags tilmeldinger = alle dagens events slået sammen
function fortyDayFromEvents(day) {
  day.signups = mergeEvents(day.events || []);
  day.eventId = (day.events || []).map(e => e.id).join('+');
  day.eventTitle = (day.events || []).map(e => e.title).join(' + ');
  day.importedAt = Date.now();
}
function defaultTarget(date, forDay) {
  const w = S.weeks[resetOf(date)];
  if (forDay && w && w.days.some(d => d.date === forDay) && resetOf(forDay) === resetOf(date)) return 'day:' + forDay;
  if (w && w.days.some(d => d.date === date)) return 'day:' + date;
  return 'new';
}

// Læg tilmeldinger ind på en raid-dag (opretter uge og dag hvis de mangler)
function importIntoDay(parsed, date, target) {
  const wid = resetOf(date);
  const w = S.weeks[wid] || createWeek(wid);
  let day = target && target.startsWith('day:') ? w.days.find(x => x.date === target.slice(4)) : w.days.find(x => x.date === date);
  if (!day) {
    day = { date, signups: [], eventId: '', eventTitle: '', importedAt: null, overrides: {} };
    w.days.push(day);
    w.days.sort((a, b) => a.date.localeCompare(b.date));
  }
  ensurePlayers(parsed.signups);
  day.signups = parsed.signups;
  day.eventId = parsed.id;
  day.eventTitle = parsed.title;
  day.importedAt = Date.now();
  if (parsed.time) day.time = parsed.time;
  return { wid, day };
}


// ---------- 7. Handlinger ----------
const raidOf = d => findRaid(d.raid);

const ACT = {
  tab(d) { UI.tab = d.tab; history.replaceState(null, '', '#' + d.tab); render(); },
  theme() {
    const root = document.documentElement;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('raidroster.theme', next); } catch (e) { /* ignorer */ }
  },
  weekNav(d) { UI.wid = addDays(UI.wid, +d.d); render(); },
  weekToday() { UI.autoWeek = true; UI.weekId = UI.fortyWeekId = relevantWeek(); render(); },

  // Import (på 40-man-fanen åbnes 40-man-dialogen)
  openImport(d) { UI.imp = { text: '', forDay: d.date || null, forty: true }; renderDialog(); },
  openImportAll() { UI.imp = { text: '', all: true, forty: true }; renderDialog(); },
  closeImport() { UI.imp = null; renderDialog(); },
  async removeDayEvent(d) {
    const w = WK()[UI.wid];
    const day = w.days.find(x => x.date === d.date);
    const ev = day.events[+d.i];
    if (!await ask(`Remove the event "${ev.title}" from ${fmtDay(day.date)}? Its signups are removed from the raid day.`)) return;
    day.events.splice(+d.i, 1);
    fortyDayFromEvents(day);
    commit(`Removed the event "${ev.title}" from ${fmtDay(day.date)}`);
  },
  async readImport() {
    const imp = UI.imp;
    imp.text = $('imp-text').value;
    imp.error = ''; imp.urls = []; imp.loading = true; renderDialog();
    if (imp.forty) {
      // 40-man: et eller flere events (eller én JSON-tekst). Importeres direkte.
      const t = imp.text.trim();
      const lines = t.startsWith('{') ? [t] : t.split(/\s*\n\s*/).filter(Boolean);
      const done = [], failed = [];
      for (const line of lines) {
        try {
          const ev = parseRaidHelper(await fetchEvent(line));
          const { wid, day } = importFortyEvent(ev, imp.forDay || ev.date);
          if (isForty()) { // importeret på Raider alt run: eventet og dets kanal hører til alt run fremover
            S.settings.altEventIds = [...new Set([...(S.settings.altEventIds || []), ev.id])];
            if (ev.channelId) S.settings.altChannels = [...new Set([...(S.settings.altChannels || []), ev.channelId])];
          }
          UI.wid = wid;
          done.push(`"${ev.title}" → ${fmtDay(day.date)}`);
        } catch (e) { failed.push(e); }
      }
      imp.loading = false;
      if (done.length) commit(`Imported ${done.join(', ')}`);
      if (!lines.length) { imp.error = 'Paste at least one event link.'; renderDialog(); return; }
      if (!failed.length) { UI.imp = null; renderDialog(); toast(`Imported ${done.length} event${done.length > 1 ? 's' : ''}`); return; }
      imp.error = `${done.length ? `Imported ${done.length}. ` : ''}${failed.length} event${failed.length > 1 ? 's' : ''} could not be read: ${failed[0].message}`;
      imp.urls = failed.map(e => e.url).filter(Boolean);
      renderDialog();
      return;
    }
    if (imp.all && !imp.text.trim().startsWith('{')) {
      // Flere events: hent hvert enkelt og læg det på dagen med samme dato
      const lines = imp.text.split(/\s*\n\s*/).filter(Boolean);
      const done = [], failed = [];
      for (const line of lines) {
        try {
          const parsed = parseRaidHelper(await fetchEvent(line));
          const { wid, day } = importIntoDay(parsed, parsed.date);
          UI.wid = wid;
          done.push(`${fmtDay(day.date)} (${parsed.signups.length})`);
        } catch (e) { failed.push(e); }
      }
      imp.loading = false;
      if (done.length) commit(`Imported signups for ${done.join(', ')}`);
      if (!failed.length) { UI.imp = null; renderDialog(); toast(`Imported ${done.length} day${done.length > 1 ? 's' : ''}`); return; }
      imp.error = `${done.length ? `Imported ${done.join(', ')}. ` : ''}${failed.length} event${failed.length > 1 ? 's' : ''} could not be fetched: ${failed[0].message}`;
      imp.urls = failed.map(e => e.url).filter(Boolean);
      renderDialog();
      return;
    }
    try {
      const json = await fetchEvent(imp.text);
      imp.parsed = parseRaidHelper(json);
      imp.date = imp.parsed.date;
      imp.target = defaultTarget(imp.date, imp.forDay);
    } catch (e) { imp.error = e.message; imp.urls = e.url ? [e.url] : []; }
    imp.loading = false;
    renderDialog();
  },
  doImport() {
    const { parsed, date, target } = UI.imp;
    const { wid, day } = importIntoDay(parsed, date, target);
    UI.imp = null;
    UI.wid = wid;
    UI.tab = 'week';
    commit(`Imported ${parsed.signups.length} signups for ${fmtDay(day.date)} (${parsed.title})`);
    toast(`${parsed.signups.length} signups imported`);
  },

  // Uge
  undo() { undo(); },
  syncRaidHelper() { rhSyncWeek(UI.wid, true); },
  splitFrom40(d) { const { wid, r } = raidOf(d); splitFrom40(wid, r); },
  addFortyRaid() {
    const w = WK()[UI.wid];
    if (!w.days.length) { toast('Import from Raid-Helper or add a raid day first'); return; }
    const r = newFortyRaid(w.days[0].date);
    w.raids.push(r);
    commit(`Created 40-man raid (${fmtDay(r.date)})`);
  },
  // "Reset week": tømmer ugen (nye tomme raids fra skabelonerne). En gammel uge fjernes helt.
  async deleteWeek() {
    const wid = UI.wid;
    const w = WK()[wid];
    if (!w) return;
    const past = wid < resetOf(today());
    if (!await ask(`${past ? 'Remove' : 'Reset'} ${weekLabel(wid)} (${weekSpan(wid)})? Its signups, rosters and notes are removed${past ? ' and it no longer counts in Attendance' : ' and the raids start empty again'}. You can use Undo right after if it was a mistake.`, past ? 'Remove' : 'Reset')) return;
    delete WK()[wid];
    if (past) UI.autoWeek = true; else { createWeek(wid); UI.wid = wid; }
    commit(`${past ? 'Removed' : 'Reset'} ${weekLabel(wid)} (${weekSpan(wid)})`);
  },
  async previewSetups() {
    const w = WK()[UI.wid];
    if (!w || !setupRows(w, true).length) return toast('No rosters to show yet');
    const url = URL.createObjectURL(await setupImage(UI.wid, w));
    window.open(url, '_blank');
  },
  // mode "text": announcement med tags af alle i rosterne. mode "image": kun billedet af setups.
  async postDiscord(d) {
    const w = WK()[UI.wid];
    const hook = S.settings.discordHook;
    const image = d.mode === 'image';
    if (!hook) {
      if (await ask('Discord is not connected yet. The page needs a webhook for the #roster channel: in Discord, right-click #roster → Edit Channel → Integrations → Webhooks → New Webhook → Copy Webhook URL. Then paste it in Settings → Discord. Open Settings now?', 'Open Settings', false)) ACT.goDiscordSettings();
      return;
    }
    if (!w || !setupRows(w, true).length) return toast('No rosters to post yet');
    const raids = setupRows(w, true).flat();
    const tagged = new Set(raids.flatMap(r => r.roster.map(e => e.p)).filter(isDiscordId)).size;
    const q = image
      ? `Post the screenshot of the ${weekLabel(UI.wid)} setups (${raids.map(r => r.name).join(', ')}) in the Discord channel? Nobody is tagged.`
      : `Send the ${weekLabel(UI.wid)} announcement to the raiders in the Discord channel? ${tagged} players are tagged, raid by raid (${raids.map(r => r.name).join(', ')}).${w.posted ? ' It has already been sent once this week.' : ''}`;
    if (!await ask(q, image ? 'Post screenshot' : 'Send', false)) return;
    toast('Posting to Discord…');
    try {
      if (image) {
        await postToHook(hook, `📸 **${weekLabel(UI.wid)} raid setups** (${weekSpan(UI.wid)})`, await setupImage(UI.wid, w), true);
        commit(`${tabTag()}${weekLabel(UI.wid)}: screenshot of the setups posted on Discord`);
      } else {
        for (const m of setupMessages(UI.wid, w)) await postToHook(hook, m);
        w.posted = true;
        commit(`${tabTag()}${weekLabel(UI.wid)}: announcement sent on Discord (${raids.length} raids, ${tagged} players tagged)`);
      }
      toast('Posted on Discord ✓');
    } catch (e) {
      toast(`Could not post on Discord: ${e.message}`);
    }
  },
  raidTab(d) { UI.raidTab = d.id; render(); },
  goDiscordSettings() {
    UI.tab = 'settings'; history.replaceState(null, '', '#settings'); render();
    const el = document.querySelector('[data-chg="discordHook"]');
    if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
  },
  togglePosted() {
    const w = WK()[UI.wid];
    w.posted = !w.posted;
    commit(`${tabTag()}${weekLabel(UI.wid)}: ${w.posted ? 'marked as posted on Discord' : 'unmarked as posted'}`);
  },
  async toggleFinal() {
    const w = WK()[UI.wid];
    w.final = !w.final;
    commit(`${tabTag()}${weekLabel(UI.wid)} marked ${w.final ? 'final' : 'draft'}`);
  },
  addDay() {
    const date = $('new-day').value;
    const w = WK()[UI.wid];
    if (!date) return;
    if (resetOf(date) !== UI.wid) { toast(`That date is not in ${weekLabel(UI.wid)} (${weekSpan(UI.wid)})`); return; }
    if (w.days.some(d => d.date === date)) { toast('That raid day already exists'); return; }
    w.days.push(newDay(date));
    w.days.sort((a, b) => a.date.localeCompare(b.date));
    if (isForty()) w.raids.push(...newAltDayRaids(date)); // alt run: hver dag får sine alt-raids
    commit(`Added ${tabTag()}raid day ${fmtDay(date)}`);
  },
  // Flyt en raid-dag (med dens Raid-Helper events) mellem Raids og Raider alt run.
  async moveDayTab(d) {
    const toAlt = !isForty();
    const wid = UI.wid;
    const from = WK()[wid];
    const raidsOn = from.raids.filter(r => r.date === d.date || r.cont === d.date);
    if (raidsOn.length && !await ask(`${fmtDay(d.date)} has ${raidsOn.map(r => r.name).join(', ')} on this tab. Move the day's signups to ${toAlt ? 'Raider alt run' : 'Raids'}? The raids stay here without signups.`, 'Move')) return;
    const title = moveDayBetween(wid, d.date, toAlt);
    if (title === null) return;
    if (toAlt) { UI.tab = 'forty'; UI.fortyWeekId = wid; } else { UI.tab = 'week'; UI.weekId = wid; }
    history.replaceState(null, '', '#' + UI.tab);
    commit(`Moved ${fmtDay(d.date)} (${title || 'signups'}) to ${toAlt ? 'Raider alt run' : 'Raids'}`);
  },
  async removeDay(d) {
    const w = WK()[UI.wid];
    const raidsOn = w.raids.filter(r => r.date === d.date);
    const extra = !raidsOn.length ? ''
      : isForty() ? ` Its 40-man raid and roster are removed too.`
      : ` ${raidsOn.map(r => r.name).join(', ')} will have no signups until you move ${raidsOn.length > 1 ? 'them' : 'it'} to another day.`;
    if (!await ask(`Remove the raid day ${fmtDay(d.date)} and its signups?${extra}`)) return;
    w.days = w.days.filter(x => x.date !== d.date);
    if (isForty()) w.raids = w.raids.filter(r => r.date !== d.date);
    commit(`Removed ${tabTag()}raid day ${fmtDay(d.date)}`);
  },
  async swapDays() {
    const wid = UI.wid;
    const w = WK()[wid];
    const [a, b] = w.days.filter(d => w.raids.some(r => r.date === d.date || r.cont === d.date)).map(d => d.date);
    const hasRoster = w.raids.some(r => r.roster.length);
    if (hasRoster && !await ask('Switch the days? The raids keep their rosters and their Raid-Helper signups.', 'Switch')) return;
    const other = x => (x === a ? b : x === b ? a : x);
    for (const r of w.raids) {
      r.date = other(r.date);
      if (r.cont) r.cont = other(r.cont);
      if (r.cont && r.cont < r.date) [r.date, r.cont] = [r.cont, r.date]; // første dag først
    }
    // Tilmeldingerne følger raidet: byt også de importerede events mellem de to dage
    const da = w.days.find(x => x.date === a), db = w.days.find(x => x.date === b);
    for (const k of ['signups', 'events', 'eventId', 'eventTitle', 'importedAt', 'overrides']) [da[k], db[k]] = [db[k], da[k]];
    const names = date => w.raids.filter(r => r.date === date || r.cont === date).map(r => r.name).sort().join(' + ');
    commit(`${weekLabel(wid)}: ${names(a)} on ${fmtDay(a)}, ${names(b)} on ${fmtDay(b)}`);
  },

  // Raids
  autofill(d) {
    const { wid, r } = raidOf(d);
    const before = r.roster.length;
    autofill(wid, r);
    commit(`Auto-fill on ${r.name}: ${r.roster.length - before} players added`);
  },
  assign(d) {
    const { wid, r } = raidOf(d);
    const busy = lockedElsewhere(wid, r, d.p);
    if (busy) return toast(`${pName(d.p)} is already in ${busy} – one raid per lockout each week`);
    const o = optsFor(r, d.p)[+d.k];
    if (!o || r.roster.some(e => e.p === d.p)) return;
    r.roster.push({ p: d.p, c: o.c, s: o.s });
    commit(`${pName(d.p)} added to ${r.name} as ${o.s}`);
  },
  unassign(d) {
    const { r } = raidOf(d);
    const [e] = r.roster.splice(+d.i, 1);
    commit(`${pName(e.p)} removed from ${r.name}`);
  },
  async clear(d) {
    const { r } = raidOf(d);
    if (!r.roster.length || !await ask(`Clear the whole roster for ${r.name}?`)) return;
    const n = r.roster.length;
    r.roster = [];
    commit(`Cleared the roster for ${r.name} (${n} players removed)`);
  },
  autoGroups(d) {
    const { r } = raidOf(d);
    for (const e of r.roster) { delete e.g; delete e.o; }
    commit(`${r.name}: groups sorted automatically again`);
  },
  async clearAllRosters() {
    const w = WK()[UI.wid];
    const list = w ? clearableRaids(w.raids) : [];
    if (!list.length) return;
    const n = list.reduce((s, r) => s + r.roster.length, 0);
    if (!await ask(`Clear the rosters of ${list.map(r => r.name).join(', ')}? ${n} placements are removed. Undo can bring them back.`, 'Clear all')) return;
    for (const r of list) r.roster = [];
    commit(`${weekLabel(UI.wid)}: cleared all rosters (${list.map(r => r.name).join(', ')} – ${n} placements removed)`);
  },
  toggleDone(d) {
    const { r } = raidOf(d);
    r.done = !r.done;
    commit(`${r.name} marked ${r.done ? 'done' : 'not done'}`);
  },
  async deleteRaid(d) {
    const { w, r } = raidOf(d);
    if (!await ask(`Delete ${r.name} (${fmtDay(r.date)})? Signups and roster will be lost.`)) return;
    w.raids.splice(w.raids.indexOf(r), 1);
    commit(`Deleted ${r.name} (${fmtDay(r.date)})`);
  },
  async copy(d) {
    const { wid, r } = raidOf(d);
    const text = rosterText(wid, r);
    try { await navigator.clipboard.writeText(text); toast('Copied – paste it in Discord'); }
    catch (e) { showText('Copy the text:', text); }
  },

  // Spillere
  async addPlayer() {
    const name = await askText('Character name of the new player:');
    if (!name) return;
    const id = 'm_' + uid();
    S.players[id] = { id, name: name.trim(), discord: '', cls: '', spec: '', note: '', prio: false, active: true };
    commit(`Added the player ${name.trim()}`);
  },
  toggleOffspec(d) {
    const p = S.players[d.p];
    p.offspecs = p.offspecs || [];
    const on = p.offspecs.includes(d.s);
    p.offspecs = on ? p.offspecs.filter(s => s !== d.s) : [...p.offspecs, d.s];
    commit(`${p.name}: ${on ? 'removed' : 'added'} ${d.s} as off-spec${p.offspecs.length ? ` (off-specs: ${p.offspecs.join(', ')})` : ''}`);
  },
  async deletePlayer(d) {
    const p = S.players[d.p];
    if (!await ask(`Delete ${p.name}? The player is also removed from all rosters.`)) return;
    for (const w of [...Object.values(S.weeks), ...Object.values(S.forty.weeks)]) for (const r of w.raids) r.roster = r.roster.filter(e => e.p !== d.p);
    for (const T of Object.values(S.comp.teams)) T.forEach((g, k) => { T[k] = g.filter(e => e.p !== d.p); });
    delete S.players[d.p];
    commit(`Deleted the player ${p.name}`);
  },

  // Indstillinger
  addTpl() { S.settings.raids.push({ id: 't' + uid(), name: 'New raid', type: S.settings.raidTypes[0].id, size: 20, tanks: 2, healers: 4, day: 4, lockout: 'new' }); commit('Added raid template'); },
  delTpl(d) { const [t] = S.settings.raids.splice(+d.i, 1); commit(`Deleted the template ${t.name}`); },
  addBuff() { S.settings.buffs.push({ label: 'New buff', cls: 'Warrior', specs: [], min: 1, modes: Object.fromEntries(S.settings.raidTypes.map(t => [t.id, 'need'])) }); commit('Added buff'); },
  addRaidType() {
    const id = 'rt' + uid();
    S.settings.raidTypes.push({ id, name: 'New raid', size: 40, tanks: 4, healers: 10 });
    // Nye raids arver buff-krav: nødvendige buffs er "Needed", resten "Nice"
    for (const b of S.settings.buffs) {
      b.modes = b.modes || {};
      b.modes[id] = Object.values(b.modes).includes('need') || !b.optional ? 'need' : 'nice';
    }
    commit('Added raid type "New raid"');
  },
  async delRaidType(d) {
    const t = S.settings.raidTypes[+d.i];
    const used = [...Object.values(S.weeks), ...Object.values(S.forty.weeks)].flatMap(w => w.raids).filter(r => r.type === t.id).length;
    if (S.settings.raidTypes.length === 1) { toast('Keep at least one raid type'); return; }
    if (!await ask(`Delete the raid type ${t.name}?${used ? ` ${used} raid${used > 1 ? 's use' : ' uses'} it – they keep their size, and you can pick another raid type on their cards.` : ''}`, 'Delete')) return;
    S.settings.raidTypes.splice(+d.i, 1);
    const first = S.settings.raidTypes[0].id;
    for (const tpl of S.settings.raids) if (tpl.type === t.id) tpl.type = first;
    if (S.settings.fortyType === t.id) S.settings.fortyType = (S.settings.raidTypes.find(x => x.size >= 40) || S.settings.raidTypes[0]).id;
    for (const b of S.settings.buffs) if (b.modes) delete b.modes[t.id];
    commit(`Deleted raid type ${t.name}`);
  },
  delBuff(d) { const [b] = S.settings.buffs.splice(+d.i, 1); commit(`Deleted the buff ${b.label}`); },
  exportData() {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `raid-roster-backup-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  // Backup som tekst – virker også hvor downloads er blokeret
  copyData() { showText('Backup – copy the text and keep it somewhere safe (e.g. in a .json file):', JSON.stringify(S)); },
  modalOk() {
    const i = $('modal-input');
    closeModal(UI.modal.kind === 'prompt' ? i.value : true);
  },
  modalCancel() { closeModal(UI.modal && UI.modal.kind === 'prompt' ? null : false); },
  async modalCopy() {
    const v = $('modal-input').value;
    try { await navigator.clipboard.writeText(v); toast('Copied'); } catch (e) { $('modal-input').select(); toast('Press Ctrl+C to copy'); }
  },
  async resetAll() {
    if (!await ask('Delete ALL data (players, raids, settings)? This cannot be undone – save a backup first.')) return;
    S = normalize(null);
    commit('All data deleted');
  },
  async clearLog() { if (await ask('Clear the whole log?')) { S.log = []; commit('Log cleared'); } },
  // To-do
  addTodo() {
    const text = $('todo-text').value.trim();
    if (!text) { toast('Write what should be done'); return; }
    const t = { id: uid(), text, for: $('todo-for').value.trim(), by: whoAmI(), at: Date.now(), done: false };
    S.todos.push(t);
    commit(`To-do added: ${text}`);
    setTimeout(() => { const i = $('todo-text'); if (i) i.focus(); }, 0);
  },
  toggleTodo(d) {
    const t = S.todos.find(x => x.id === d.id);
    if (!t) return;
    t.done = !t.done;
    if (t.done) { t.doneBy = whoAmI(); t.doneAt = Date.now(); } else { delete t.doneBy; delete t.doneAt; }
    commit(`To-do ${t.done ? 'done' : 'reopened'}: ${t.text}`);
  },
  async removeTodo(d) {
    const t = S.todos.find(x => x.id === d.id);
    if (!t || !await ask(`Delete the to-do "${t.text}"?`, 'Delete')) return;
    S.todos = S.todos.filter(x => x.id !== d.id);
    commit(`To-do deleted: ${t.text}`);
  },
  async clearDoneTodos() {
    const n = S.todos.filter(t => t.done).length;
    if (!await ask(`Delete the ${n} done to-do${n > 1 ? 's' : ''}?`, 'Delete')) return;
    S.todos = S.todos.filter(t => !t.done);
    commit(`Cleared ${n} done to-do${n > 1 ? 's' : ''}`);
  },
  async pasteData() {
    const text = await askText('Paste the backup text (JSON):');
    if (!text) return;
    try {
      const data = JSON.parse(text);
      if (!data.players || !data.weeks) throw new Error('The text does not look like a backup from here');
      if (!await ask('Replace all current data with the backup?', 'Replace')) return;
      S = normalize(data);
      commit('Backup restored');
      toast('Backup restored');
    } catch (e) { toast('Could not read the backup: ' + e.message); }
  },
};

const CHG = {
  weekPick(d, el) { if (el.value) { UI.wid = el.value; render(); } },
  addRaid(d, el) {
    const tpl = S.settings.raids.find(t => t.id === el.value);
    if (!tpl) return;
    const w = WK()[UI.wid];
    // Læg raidet på skabelonens dag, hvis den er en raid-dag – ellers på den første raid-dag
    let date = tplDate(UI.wid, tpl);
    if (w.days.length && !w.days.some(x => x.date === date)) date = w.days[0].date;
    if (!w.days.length) w.days.push({ date, signups: [], eventId: '', eventTitle: '', importedAt: null, overrides: {} });
    const r = newRaid(withType(tpl), date);
    w.raids.push(r);
    commit(`Created ${r.name} (${fmtDay(r.date)})`);
  },
  raidName(d, el) { const { r } = raidOf(d); const old = r.name; r.name = el.value.trim() || old; commit(`Renamed ${old} to ${r.name}`); },
  raidTeam(d, el) {
    const { r } = raidOf(d);
    const old = r.team;
    r.team = el.value;
    commit(`${r.name} (${fmtDay(r.date)}): team ${old || 'none'} → ${r.team || 'none'}`);
  },
  async raidType(d, el) {
    const { r } = raidOf(d);
    const ty = S.settings.raidTypes.find(t => t.id === el.value);
    if (!ty) return;
    const extra = r.roster.length > ty.size ? r.roster.length - ty.size : 0;
    if (extra && !await ask(`${ty.name} is ${ty.size}-man, but ${r.name} has ${r.roster.length} players. The last ${extra} placed are removed from the roster.`, 'Change')) { render(); return; }
    const old = typeOf(r);
    r.type = ty.id; r.size = ty.size; r.tanks = ty.tanks; r.healers = ty.healers;
    if (extra) r.roster = r.roster.slice(0, ty.size);
    commit(`${r.name} (${fmtDay(r.date)}): raid ${old ? old.name : 'none'} → ${ty.name}`);
  },
  raidDate(d, el) {
    if (!el.value) return;
    const found = raidOf(d);
    const { r } = found;
    r.date = el.value;
    // Flyt raidet hvis datoen nu ligger i en anden uge (ikke for 40-man, de ligger i deres egen liste)
    const nw = resetOf(r.date);
    if (nw !== found.wid) {
      found.w.raids.splice(found.w.raids.indexOf(r), 1);
      (found.box[nw] || (found.box[nw] = emptyWeek())).raids.push(r);
      UI.wid = nw;
    }
    if (r.cont && r.cont <= r.date) delete r.cont;
    commit(`${r.name} moved to ${fmtDay(r.date)}`);
  },
  raidCont(d, el) {
    const { r } = raidOf(d);
    if (el.value) r.cont = el.value; else delete r.cont;
    commit(`${r.name} (${fmtDay(r.date)}): ${r.cont ? 'continues ' + fmtDay(r.cont) : 'no 2nd day'}`);
  },
  raidTime(d, el) {
    const { r } = raidOf(d);
    if (!el.value || el.value === r.time) return;
    r.time = el.value;
    commit(`${r.name} (${fmtDay(r.date)}) starts at ${r.time}`);
  },
  rosterSpec(d, el) {
    const { r } = raidOf(d);
    const e = r.roster[+d.i];
    const o = optsFor(r, e.p)[+el.value];
    e.c = o.c; e.s = o.s;
    commit(`${pName(e.p)} switched to ${o.s} in ${r.name}`);
  },
  addPlayer(d, el) {
    const { wid, r } = raidOf(d);
    const p = S.players[el.value];
    if (!p) return;
    if (!p.cls || !p.spec) { toast(`Give ${p.name} a class and spec on the Players tab first`); el.value = ''; return; }
    const busy = lockedElsewhere(wid, r, p.id);
    if (busy) { toast(`${p.name} is already in ${busy} – one raid per lockout each week`); el.value = ''; return; }
    r.roster.push({ p: p.id, c: p.cls, s: p.spec });
    commit(`${p.name} added to ${r.name} (manually)`);
  },
  playerFilter(d, el) { UI.playerFilter = el.value; render(); },
  pTeam(d, el) {
    const p = S.players[d.p];
    const old = teamValue(p);
    setTeam(p, el.value);
    const now = teamValue(p);
    const also = p.team10 ? ` (also 20-man ${p.team20 || '–'})` : '';
    commit(`${p.name}: team ${teamLabel(old)} → ${teamLabel(now)}${also}`);
  },
  pField(d, el) {
    const p = S.players[d.p];
    const v = el.type === 'checkbox' ? el.checked : el.value;
    const old = p[d.f];
    const who = p.name;
    p[d.f] = v;
    if (d.f === 'cls') { p.spec = CLASSES[v] ? Object.keys(CLASSES[v])[0] : ''; p.offspecs = []; }
    if (d.f === 'spec') p.offspecs = (p.offspecs || []).filter(s => s !== v);
    // Inaktiv: træk spilleren ud af alle rosters i raids, der ikke er spillet endnu (dato i dag eller senere, ikke done)
    let pulled = [];
    if (d.f === 'active' && !v) {
      for (const box of [S.weeks, S.forty.weeks]) for (const w of Object.values(box)) for (const r of w.raids || []) {
        if (r.done || r.date < today()) continue;
        const n = r.roster.length;
        r.roster = r.roster.filter(e => e.p !== d.p);
        if (r.roster.length < n) pulled.push(r.name);
      }
    }
    const msg = {
      name: `Renamed the player ${old} to ${v}`,
      cls: `${who}: class ${old || '–'} → ${v || '–'}${p.spec ? ` (spec ${p.spec})` : ''}`,
      spec: `${who}: spec ${old || '–'} → ${v || '–'}`,
      prio: `${who}: prio ${v ? 'on' : 'off'}`,
      team20: `${who}: 20-man team ${old || 'none'} → ${v || 'none'}`,
      team10: `${who}: 10-man team ${old || 'none'} → ${v || 'none'}`,
      active: `${who}: marked ${v ? 'active' : 'inactive'}${pulled.length ? ' and removed from ' + pulled.join(', ') : ''}`,
      note: `${who}: note "${old || ''}" → "${v}"`,
    }[d.f] || `${who}: ${d.f} changed`;
    commit(msg);
  },
  setting(d, el) {
    const old = S.settings[d.f];
    S.settings[d.f] = d.num ? +el.value : el.value;
    const label = { teamName: 'Team name', resetDay: 'Reset day', raidTime: 'Raid time', firstWeek: 'First raid week', rhChannel: 'Raid-Helper channel', rhProxy: 'Raid-Helper event list address', wclGuild: 'Warcraft Logs guild page', logsProxy: '#logs address', benchBonus: 'Bench bonus', prioBonus: 'Prio bonus', earlierBonus: 'Raided earlier bonus', pointsPerBoss: 'Points per boss', benchFactor: 'Bench credit', buffWeight: 'Buff weight', teamWeight: 'Team preference', fortyType: 'Alt run raid type', rhAltChannel: 'Alt run signup channel' }[d.f] || d.f;
    const show = x => d.f === 'resetDay' ? DAYS[x] : d.f === 'fortyType' ? ((S.settings.raidTypes.find(t => t.id === x) || {}).name || x) : x;
    commit(`Settings: ${label} ${show(old)} → ${show(S.settings[d.f])}`);
  },
  discordHook(d, el) {
    const v = el.value.trim();
    if (v && !HOOK_RE.test(v)) { el.value = S.settings.discordHook || ''; return toast('That is not a webhook address. Copy it with Copy Webhook URL in Discord – it starts with https://discord.com/api/webhooks/'); }
    if (v === (S.settings.discordHook || '')) return;
    S.settings.discordHook = v;
    commit(`Settings: Discord webhook ${v ? 'saved' : 'removed'}`); // adressen skrives aldrig i loggen
  },
  post10(d, el) {
    S.settings.post10 = el.checked;
    commit(`Discord: 10-man raids ${el.checked ? 'included in' : 'left out of'} the announcement and screenshot`);
  },
  teamsField(d, el) {
    const old = (S.settings.teams[d.cat] || []).join(', ');
    S.settings.teams[d.cat] = [...new Set(el.value.split(',').map(s => s.trim()).filter(Boolean))];
    commit(`Settings: ${d.cat}-man teams ${old || 'none'} → ${S.settings.teams[d.cat].join(', ') || 'none'}`);
  },
  typeField(d, el) {
    const t = S.settings.raidTypes[+d.i];
    const old = t[d.f];
    t[d.f] = d.num ? +el.value : el.value.trim() || old;
    commit(`Raid type ${d.f === 'name' ? old : t.name}: ${d.f} ${old} → ${t[d.f]}`);
  },
  buffMode(d, el) {
    const b = S.settings.buffs[+d.i];
    const t = S.settings.raidTypes.find(x => x.id === d.t);
    b.modes = b.modes || Object.fromEntries(S.settings.raidTypes.map(x => [x.id, b.optional ? 'nice' : 'need']));
    const old = b.modes[d.t];
    b.modes[d.t] = el.value;
    const L = { need: 'needed', nice: 'nice to have', off: 'off' };
    commit(`Buff ${b.label} in ${t.name}: ${L[old] || old} → ${L[el.value]}`);
  },
  fortyField(d, el) {
    const f = S.settings.forty;
    const old = f[d.f];
    f[d.f] = +el.value;
    commit(`Settings: 40-man ${d.f} ${old} → ${f[d.f]}`);
  },
  tplField(d, el) {
    const t = S.settings.raids[+d.i];
    const old = t[d.f];
    const name = t.name;
    t[d.f] = d.num ? +el.value : el.value;
    const show = x => d.f === 'cont' ? (x === '' || x === undefined ? 'none' : DAYS[+x]) : d.f === 'day' ? DAYS[x] : d.f === 'type' ? ((S.settings.raidTypes.find(t => t.id === x) || {}).name || x) : x;
    commit(`Raid template ${name}: ${d.f} ${show(old)} → ${show(t[d.f])}`);
  },
  buffField(d, el) {
    const b = S.settings.buffs[+d.i];
    const name = b.label;
    const old = d.f === 'specs' ? (b.specs.join(', ') || 'any spec') : b[d.f];
    if (d.f === 'optional') {
      b.optional = el.checked;
      commit(`Buff ${name}: ${b.optional ? 'nice to have' : 'needed'}`);
      return;
    }
    if (d.f === 'specs') b.specs = el.value.split(',').map(s => s.trim()).filter(Boolean);
    else b[d.f] = d.num ? +el.value : el.value;
    const now = d.f === 'specs' ? (b.specs.join(', ') || 'any spec') : b[d.f];
    const label = { label: 'name', cls: 'class', specs: 'specs', min: 'need' }[d.f] || d.f;
    commit(`Buff ${name}: ${label} ${old} → ${now}`);
  },
  importData(d, el) {
    const file = el.files[0];
    if (!file) return;
    el.value = '';
    file.text().then(async text => {
      const data = JSON.parse(text);
      if (!data.players || !data.weeks) throw new Error('The file does not look like a backup from here');
      if (!await ask('Replace all current data with the backup?', 'Replace')) return;
      S = normalize(data);
      commit('Backup restored');
      toast('Backup restored');
    }).catch(e => toast('Could not read the backup: ' + e.message));
  },
  impDate(d, el) {
    if (!el.value) return;
    UI.imp.date = el.value;
    if (UI.imp.forty) return;
    UI.imp.target = defaultTarget(el.value, UI.imp.forDay);
    renderDialog();
  },
  impTarget(d, el) { UI.imp.target = el.value; },
  weekNotes(d, el) {
    const w = WK()[UI.wid];
    if (w.notes === el.value) return;
    w.notes = el.value;
    commit(`${tabTag()}${weekLabel(UI.wid)}: officer notes updated`);
  },
  avail(d, el) {
    const w = WK()[UI.wid];
    const day = w.days.find(x => x.date === d.date);
    const p = S.players[d.p];
    const label = AVAIL_OPTS.find(o => o[0] === el.value)[1];
    // Status fra Raid-Helper? Så fjernes overstyringen i stedet for at gemme den samme værdi
    const orig = (day.signups.find(x => x.p === d.p) || {}).st || 'none';
    if (el.value === orig) delete day.overrides[d.p];
    else day.overrides[d.p] = el.value;
    commit(`${p.name} on ${tabTag()}${fmtDay(d.date)}: ${label}`);
  },
};

// Ét fælles sted der lytter efter klik og ændringer (data-act / data-chg i HTML'en)
// ---------- Discord-opslag: billede af ugens setups + tags ----------
// Opslaget sendes gennem en Discord-webhook til #roster-kanalen (signups ligger i #raid-torsdag og #raid-mandag) (Kanal-indstillinger → Integrations → Webhooks).
// Webhook-adressen gemmes i den fælles database, som kun officerer kan læse – aldrig i koden.
const HOOK_RE = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const isDiscordId = pid => /^\d{17,20}$/.test(pid);

// Ugens raids i rækker: 40-man, så 20-mans, så 10-mans (samme rækkefølge som på siden)
// forPost: til Discord – 10-mans udelades, når "Include 10-man raids" er slået fra
const post10 = () => S.settings.post10 !== false;
// "Thu 10 Dec 19:45", og "… · continues Mon 14 Dec 19:45" hvis raidet fortsætter
const raidWhen = (wid, r) => `${fmtDay(r.date)} ${dayTime(wid, r.date, boxOf(r))}` + (r.cont ? ` · continues ${fmtDay(r.cont)} ${dayTime(wid, r.cont, boxOf(r))}` : "");
function setupRows(w, forPost = false) {
  const raids = sortRaids(w.raids).filter(r => r.roster.length && (!forPost || post10() || r.size > 10));
  const t20 = S.settings.teams['20'] || [], t10 = S.settings.teams['10'] || [];
  const rk = (list, r) => (list.indexOf(r.team) + 1) || 99;
  return [
    raids.filter(r => r.size > 20),
    raids.filter(r => r.size > 10 && r.size <= 20).sort((a, b) => rk(t20, a) - rk(t20, b)),
    raids.filter(r => r.size <= 10).sort((a, b) => rk(t10, a) - rk(t10, b)),
  ].filter(row => row.length);
}

// Nederst på ugen: send til Discord – announcement (tags) og screenshot (billede) hver for sig
function discordSection(wid, w) {
  const has = setupRows(w, true).length;
  const hook = !!S.settings.discordHook;
  const tens = w.raids.some(r => r.size <= 10 && r.roster.length);
  const off = has ? '' : 'disabled'; // uden webhook er knapperne aktive, men et klik forklarer hvad der mangler
  return `<section class="card discord-send">
    <div class="row">
      <h3 style="margin:0">Discord</h3>
      <span class="small muted">${!hook ? '<b class="warn-text">Not connected yet:</b> add the channel webhook in <button class="linklike" data-act="goDiscordSettings">Settings → Discord</button>.' : !has ? 'Make the rosters first.' : 'Posts in the channel of the webhook (#roster).'}${w.posted ? ' · <b>announcement sent</b>' : ''}</span>
      <span class="spacer"></span>
      ${tens ? `<label class="small" title="Off: the 10-man raids are left out of the announcement and the screenshot (the setups stay on the page)"><input type="checkbox" data-chg="post10" ${post10() ? 'checked' : ''}> Include 10-man raids</label>` : ''}
      <button class="btn" data-act="postDiscord" data-mode="text" ${off} title="Post a message that tags every player in the rosters, raid by raid">📣 Send announcement to raiders</button>
      <button class="btn" data-act="previewSetups" ${has ? '' : 'disabled'} title="Open the image here, without posting it">🖼 Preview</button>
      <button class="btn primary" data-act="postDiscord" data-mode="image" ${off} title="Post only the image of the setups, no tags">📸 Post screenshot of setups</button>
    </div>
  </section>`;
}

// Tegn ugens setups som et PNG-billede
function setupImage(wid, w) {
  const COLW = 150, ROWH = 21, PAD = 12, HEAD = 46, GAP = 14, M = 18, TOP = 54;
  const FONT = '"Segoe UI", Roboto, Arial, sans-serif';
  const rows = setupRows(w, true).map(row => row.map(r => {
    const groups = arrangeGroups(r);
    return { r, groups, wd: groups.length * COLW + PAD * 2, ht: HEAD + 18 + 5 * ROWH + PAD };
  }));
  const rowW = row => row.reduce((s, b) => s + b.wd, 0) + GAP * (row.length - 1);
  const W = Math.max(640, ...rows.map(rowW)) + M * 2;
  const H = TOP + rows.reduce((s, row) => s + Math.max(...row.map(b => b.ht)) + GAP, 0) + M - GAP;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#10151c'; g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle';
  g.fillStyle = '#e6ebf2'; g.font = `700 20px ${FONT}`;
  g.fillText(`${S.settings.teamName || 'Raid'} – ${weekLabel(wid)} · ${weekSpan(wid)}`, M, M + 12);
  const fit = (t, max) => { let s = t; while (s.length > 1 && g.measureText(s).width > max) s = s.slice(0, -1); return s === t ? t : s.slice(0, -1) + '…'; };
  let y = TOP;
  for (const row of rows) {
    let x = M;
    for (const b of row) {
      const { r } = b;
      g.fillStyle = '#1a212b'; g.beginPath(); g.roundRect ? g.roundRect(x, y, b.wd, b.ht, 8) : g.rect(x, y, b.wd, b.ht); g.fill();
      g.fillStyle = '#e6ebf2'; g.font = `700 16px ${FONT}`;
      g.fillText(r.name, x + PAD, y + 16);
      g.fillStyle = '#8b97a8'; g.font = `12px ${FONT}`;
      g.fillText(`${raidWhen(wid, r)} · ${r.roster.length}/${r.size}`, x + PAD, y + 35);
      b.groups.forEach((members, k) => {
        const gx = x + PAD + k * COLW, gy = y + HEAD;
        g.fillStyle = '#8b97a8'; g.font = `700 10px ${FONT}`;
        g.fillText(`GROUP ${k + 1}`, gx, gy + 6);
        members.forEach((e, n) => {
          const ry = gy + 18 + n * ROWH;
          g.fillStyle = '#222b37'; g.fillRect(gx, ry, COLW - 8, ROWH - 3);
          g.fillStyle = CLASS_COLOR[e.c] || '#e6ebf2'; g.fillRect(gx, ry, 3, ROWH - 3);
          g.font = `11px ${FONT}`;
          const spec = shortSpec(e.s);
          const sw = g.measureText(spec).width;
          g.fillStyle = '#8b97a8'; g.fillText(spec, gx + COLW - 12 - sw, ry + (ROWH - 3) / 2);
          g.font = `600 12.5px ${FONT}`; g.fillStyle = CLASS_COLOR[e.c] || '#e6ebf2';
          g.fillText(fit(pName(e.p), COLW - 26 - sw), gx + 8, ry + (ROWH - 3) / 2);
        });
      });
      x += b.wd + GAP;
    }
    y += Math.max(...row.map(b => b.ht)) + GAP;
  }
  return new Promise(res => cv.toBlob(res, 'image/png'));
}

// Teksten: én linje pr. raid med tags (<@discord-id>) – delt op i beskeder under Discords grænse på 2000 tegn
function setupMessages(wid, w) {
  const tag = pid => (isDiscordId(pid) ? `<@${pid}>` : pName(pid));
  // Én blok pr. raid (overskrift + tags), så et raid aldrig deles over to beskeder
  const blocks = [`📣 **${weekLabel(wid)} raid rosters are up!** (${weekSpan(wid)}) – check which raid you are in:`]
    .concat(setupRows(w, true).flat().map(r => `**${r.name}** – ${raidWhen(wid, r)}\n${r.roster.map(e => tag(e.p)).join(' ')}`));
  const msgs = [];
  let cur = '';
  for (const b of blocks) {
    if (cur && (cur + '\n\n' + b).length > 1900) { msgs.push(cur); cur = b; } else cur = cur ? cur + '\n\n' + b : b;
  }
  if (cur) msgs.push(cur);
  return msgs;
}

async function postToHook(hook, content, file, noTags) {
  const fd = new FormData();
  const payload = { content, allowed_mentions: { parse: noTags ? [] : ["users"] } };
  if (file) payload.attachments = [{ id: 0, filename: 'raid-setups.png' }];
  fd.append('payload_json', JSON.stringify(payload));
  if (file) fd.append('files[0]', file, 'raid-setups.png');
  const res = await fetch(hook, { method: 'POST', body: fd });
  if (!res.ok) {
    let why = '';
    try { why = (await res.json()).message || ''; } catch (e) { /* tomt svar */ }
    throw new Error(`Discord answered ${res.status}${why ? ': ' + why : ''}`);
  }
}

// ---------- Ferie (Players-fanen) og "Tag missing signups" (Availability) ----------
// Ferie gemmes på spilleren: p.away = [{ id, from, to, note }] (datoer inkl. første og sidste dag).
const awayOn = (p, date) => ((p && p.away) || []).find(a => a.from <= date && date <= a.to);
const awaySpan = a => (a.from === a.to ? fmtDay(a.from) : `${fmtDay(a.from)} – ${fmtDay(a.to)}`);
const AWAY = { month: '', p: '', from: '', to: '', note: '' }; // det viste i kalenderen og formularen (gemmes ikke)
const isRaidDate = date => {
  const w = S.weeks[resetOf(date)];
  return w ? w.days.some(d => d.date === date) : S.settings.raids.some(t => +t.day === parseIso(date).getDay());
};
function vacationCard() {
  const now = today();
  const month = AWAY.month || now.slice(0, 7);
  const first = month + '-01';
  const start = addDays(first, -((parseIso(first).getDay() + 6) % 7)); // mandag først
  const players = Object.values(S.players).sort((a, b) => a.name.localeCompare(b.name));
  const cells = [];
  for (let k = start; k.slice(0, 7) <= month || cells.length % 7; k = addDays(k, 1)) {
    const away = players.filter(p => p.active !== false && awayOn(p, k));
    const sel = AWAY.from && k >= AWAY.from && k <= (AWAY.to || AWAY.from);
    cells.push(`<button class="vac-day ${k.slice(0, 7) === month ? '' : 'other'} ${k === now ? 'now' : ''} ${isRaidDate(k) ? 'raid' : ''} ${sel ? 'sel' : ''}" data-act="awayDay" data-date="${k}" title="${esc(fmtDay(k) + (isRaidDate(k) ? ' · raid day' : '') + (away.length ? ' · ' + away.map(p => p.name).join(', ') : ''))}">
      <span class="vac-num">${+k.slice(8)}${isRaidDate(k) ? '<i>raid</i>' : ''}</span>
      ${away.slice(0, 4).map(p => `<span class="vac-name" style="--cls:${clsColor(p.cls)}">${esc(p.name)}</span>`).join('')}${away.length > 4 ? `<span class="small muted">+${away.length - 4} more</span>` : ''}</button>`);
  }
  const list = players.flatMap(p => (p.away || []).filter(a => a.to >= now).map(a => ({ p, a }))).sort((x, y) => x.a.from.localeCompare(y.a.from) || x.p.name.localeCompare(y.p.name));
  return `<section class="card" id="vacation">
    <div class="row"><h3 style="margin:0">🏖 Vacation</h3><span class="small muted">Players on vacation are not tagged by <b>Tag missing signups</b> on the Raids tab.</span></div>
    <div class="row vac-form">
      <select data-chg="awayField" data-f="p"><option value="">Choose player…</option>${players.filter(p => p.active !== false).map(p => `<option value="${esc(p.id)}" ${p.id === AWAY.p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <label>First day <input type="date" value="${AWAY.from}" data-chg="awayField" data-f="from"></label>
      <label>Last day <input type="date" value="${AWAY.to}" min="${AWAY.from}" data-chg="awayField" data-f="to"></label>
      <input type="text" placeholder="Note (optional)" maxlength="80" value="${esc(AWAY.note)}" data-chg="awayField" data-f="note">
      <button class="btn primary" data-act="awayAdd">Add vacation</button>
      <span class="small muted">Or click the first and the last day in the calendar.</span>
    </div>
    <div class="vac-cols">
      <div>
        <div class="row vac-head"><button class="btn small" data-act="awayMonth" data-d="-1" title="Previous month">‹</button>
          <b>${parseIso(first).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b>
          <button class="btn small" data-act="awayMonth" data-d="1" title="Next month">›</button>
          ${month === now.slice(0, 7) ? '' : '<button class="btn small ghost" data-act="awayMonth" data-d="0">This month</button>'}</div>
        <div class="vac-grid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<span class="vac-wd">${x}</span>`).join('')}${cells.join('')}</div>
      </div>
      <div><div class="label">Now and coming up</div>
        ${list.length ? list.map(({ p, a }) => `<div class="vac-item"><b style="color:${clsColor(p.cls)}">${esc(p.name)}</b><span class="spacer"></span><button class="link danger" data-act="awayDel" data-p="${esc(p.id)}" data-id="${esc(a.id)}">Remove</button>
          <div class="small muted">${esc(awaySpan(a))}${a.note ? ' · ' + esc(a.note) : ''}</div></div>`).join('') : '<p class="small muted">Nobody has vacation planned.</p>'}</div>
    </div>
  </section>`;
}
Object.assign(ACT, {
  awayMonth(d) {
    if (d.d === '0') AWAY.month = '';
    else { const x = parseIso((AWAY.month || today().slice(0, 7)) + '-01'); x.setMonth(x.getMonth() + +d.d); AWAY.month = isoDate(x).slice(0, 7); }
    render();
  },
  awayDay(d) { // første klik = første dag, andet klik = sidste dag
    if (AWAY.from && !AWAY.to && d.date >= AWAY.from) AWAY.to = d.date; else { AWAY.from = d.date; AWAY.to = ''; }
    render();
  },
  awayAdd() {
    const p = S.players[AWAY.p];
    if (!p) return toast('Choose a player first');
    if (!AWAY.from) return toast('Choose the first day');
    const a = { id: uid(), from: AWAY.from, to: AWAY.to || AWAY.from, note: AWAY.note.trim() };
    if (a.to < a.from) return toast('The last day is before the first day');
    p.away = (p.away || []).concat(a).sort((x, y) => x.from.localeCompare(y.from));
    const hit = date => date && date >= today() && date >= a.from && date <= a.to;
    const inRaids = [S.weeks, S.forty.weeks].flatMap(b => Object.values(b)).flatMap(w => w.raids).filter(r => !r.done && (hit(r.date) || hit(r.cont)) && r.roster.some(e => e.p === p.id));
    Object.assign(AWAY, { p: '', from: '', to: '', note: '' });
    commit(`${p.name}: vacation ${awaySpan(a)}`);
    toast(inRaids.length ? `Vacation saved. Note: ${p.name} is still in the roster for ${inRaids.map(r => `${r.name} (${fmtDay(r.date)})`).join(', ')}` : `Vacation saved for ${p.name}`);
  },
  awayDel(d) {
    const p = S.players[d.p], a = p && (p.away || []).find(x => x.id === d.id);
    if (!a) return;
    p.away = p.away.filter(x => x !== a);
    commit(`${p.name}: vacation ${awaySpan(a)} removed`);
  },
  goVacation() {
    UI.tab = 'players'; history.replaceState(null, '', '#players'); render();
    $('vacation').scrollIntoView({ block: 'start' });
  },
  // Hent de nyeste signups først, så ingen tagges, fordi siden er et par minutter bagud
  async tagMissing() {
    if (!S.settings.discordHook) {
      if (await ask('Discord is not connected yet. Paste the webhook for the #roster channel in Settings → Discord. Open Settings now?', 'Open Settings', false)) ACT.goDiscordSettings();
      return;
    }
    if (UI.tagBusy) return;
    UI.tagBusy = true; render();
    const wid = UI.wid;
    try {
      for (let n = 0; RH.busy[wid] && n < 60; n++) await new Promise(r => setTimeout(r, 500));
      await rhSyncWeek(wid, false);
    } finally { UI.tagBusy = false; render(); }
    if (UI.modal || UI.imp) return;
    const dates = await openModal({ kind: 'tagMissing', wid, off: new Set() });
    if (!dates || !dates.length) return;
    let n = 0;
    try {
      for (const date of dates) {
        const x = missingDays(wid).find(y => y.date === date);
        if (!x || !x.tag.length) continue;
        toast('Posting to Discord…');
        for (const m of missingMessages(x)) await postToHook(S.settings.discordHook, m);
        const day = S.weeks[wid].days.find(y => y.date === date); // S kan være skiftet ud imens
        if (day) day.reminded = Date.now();
        n += x.tag.length;
        commit(`${fmtDay(date)}: ${x.tag.length} player${x.tag.length === 1 ? "" : "s"} without a signup tagged on Discord`);
      }
      toast(n ? 'Posted on Discord ✓' : 'Nobody is missing a signup any more');
    } catch (e) { toast(`Could not post on Discord: ${e.message}`); }
  },
  tagSend() {
    const m = UI.modal;
    closeModal(missingDays(m.wid).filter(x => x.tag.length && !m.off.has(x.date)).map(x => x.date));
  },
});
Object.assign(CHG, {
  awayField(d, el) {
    AWAY[d.f] = el.value;
    if (d.f === 'from' && AWAY.to && AWAY.to < AWAY.from) AWAY.to = '';
    if (d.f === 'from' && el.value) AWAY.month = el.value.slice(0, 7);
    if (d.f === 'from' || d.f === 'to') render();
  },
  tagDay(d, el) { if (el.checked) UI.modal.off.delete(d.date); else UI.modal.off.add(d.date); renderDialog(); },
});

// Hvem mangler signup? Kun dage fra i dag og frem. "Absent" er også et svar, så de tagges ikke.
function missingDays(wid) {
  const w = S.weeks[wid];
  return ((w && w.days) || []).filter(d => d.date >= today()).map(d => {
    // Er der lavet et signup til dagen? Ellers må ingen tagges (fx en uge, hvor der kun er raid mandag)
    const made = !!((d.events || []).length || d.eventId || (d.signups || []).length);
    const has = new Set(daySignups(d).map(s => s.p));
    const miss = Object.values(S.players).filter(p => !has.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
    const act = miss.filter(p => p.active !== false);
    const free = act.filter(p => !awayOn(p, d.date));
    return {
      date: d.date, day: d, time: dayTime(wid, d.date), made, reminded: d.reminded || 0,
      tag: made ? free.filter(p => isDiscordId(p.id)) : [], noId: free.filter(p => !isDiscordId(p.id)),
      away: act.filter(p => awayOn(p, d.date)), inactive: miss.length - act.length,
    };
  });
}
// Én besked pr. dag, med link til signup-kanalen. Deles op, så den holder sig under Discords grænser.
function missingMessages(x) {
  const chans = [...new Set((x.day.events || []).map(e => e.channelId).filter(isDiscordId))].map(c => `<#${c}>`);
  const head = `🔔 **Signup missing for ${fmtDay(x.date)} ${x.time}**\nPlease sign up${chans.length ? ' in ' + chans.join(' or ') : ''} – also if you can't make it, then choose Absence.`;
  const out = [];
  for (let i = 0; i < x.tag.length; i += 60) out.push((i ? '' : head + '\n') + x.tag.slice(i, i + 60).map(p => `<@${p.id}>`).join(' '));
  return out;
}
function tagMissingDialog(m) {
  const days = missingDays(m.wid);
  const names = list => esc(list.map(p => p.name).join(', '));
  const n = new Set(days.filter(x => !m.off.has(x.date)).flatMap(x => x.tag.map(p => p.id))).size;
  return `<div class="dialog"><h3>Tag missing signups</h3>
    <p class="small muted" style="margin-top:0">Posts in the channel of the webhook (#roster) and tags the players below.</p>
    ${RH.err[m.wid] ? `<p class="small warn-text">Raid-Helper could not be read just now, so somebody may have signed up already.</p>` : ''}
    ${days.map(x => !x.made ? `<div class="tag-day muted"><b>${esc(fmtDay(x.date))}</b> · no signup made for this day, so nobody is tagged</div>` : `<div class="tag-day">
      <label><input type="checkbox" data-chg="tagDay" data-date="${x.date}" ${x.tag.length && !m.off.has(x.date) ? 'checked' : ''} ${x.tag.length ? '' : 'disabled'}> <b>${esc(fmtDay(x.date))}</b> · ${x.tag.length ? `${x.tag.length} to tag` : 'nobody to tag'}</label>
      ${x.reminded ? `<div class="small warn-text">Already tagged ${ago(x.reminded)}.</div>` : ''}
      ${x.tag.length ? `<div class="small">${names(x.tag)}</div>` : ''}
      ${x.away.length ? `<div class="small muted">🏖 On vacation, not tagged: ${names(x.away)}</div>` : ''}
      ${x.noId.length ? `<div class="small muted">Added by hand, cannot be tagged: ${names(x.noId)}</div>` : ''}
      ${x.inactive ? `<div class="small muted">Inactive, not tagged: ${x.inactive}</div>` : ''}
    </div>`).join('')}
    <div class="actions"><button class="btn" data-act="modalCancel">Cancel</button><button class="btn primary" data-act="tagSend" ${n ? '' : 'disabled'}>Tag ${n} player${n === 1 ? '' : 's'}</button></div></div>`;
}

// ---------- Hover-kort med spillerens note ----------
function noteCard() {
  let el = $('note-card');
  if (!el) { el = document.createElement('div'); el.id = 'note-card'; el.className = 'note-card'; el.hidden = true; document.body.appendChild(el); }
  return el;
}
document.addEventListener('mouseover', e => {
  const c = e.target.closest && e.target.closest('.chip[data-note]');
  const card = noteCard();
  if (!c || DRAG) { card.hidden = true; return; }
  card.innerHTML = `<div class="nc-head"><b>${esc(c.dataset.who)}</b> <span class="muted">${esc(c.dataset.spec)}</span></div><div class="nc-note">📝 ${esc(c.dataset.note)}</div>`;
  card.hidden = false;
  const b = c.getBoundingClientRect(), cw = card.offsetWidth, ch = card.offsetHeight;
  const left = Math.min(window.innerWidth - cw - 8, Math.max(8, b.left));
  const top = b.bottom + 6 + ch > window.innerHeight ? b.top - ch - 6 : b.bottom + 6;
  card.style.left = left + 'px'; card.style.top = top + 'px';
});
document.addEventListener('dragstart', () => { noteCard().hidden = true; }, true);
window.addEventListener('scroll', () => { const c = $('note-card'); if (c) c.hidden = true; }, { passive: true });

// ---------- Træk og slip navneskilte ----------
// Træk en spiller fra bænken ind i en gruppe, mellem grupper, mellem raids (fx 10-man A ↔ AA) eller tilbage på bænken.
// Slip oven på en spiller i en fuld gruppe for at bytte plads. Grupperne fryses, når man trækker, så intet hopper rundt.
let DRAG = null;
function freezeGroups(r) { arrangeGroups(r).forEach((m, k) => m.forEach((x, pos) => { r.roster[x.i].g = k; r.roster[x.i].o = pos; })); }
function dropChip(src, zone, onto) {
  const A = findRaid(src.raid);
  if (!A) return;
  const from = A.r;
  const entry = src.i !== undefined ? from.roster[+src.i] : null;
  const pid = entry ? entry.p : src.p;
  if (!pid) return;
  // Til bænken: fjern fra raidet
  if (zone.dropBench !== undefined) {
    if (!entry || zone.dropBench !== from.id) return;
    freezeGroups(from);
    from.roster.splice(from.roster.indexOf(entry), 1);
    return commit(`${pName(pid)} moved to the bench in ${from.name}`);
  }
  const B = findRaid(zone.dropRaid);
  if (!B || B.wid !== A.wid || B.forty !== A.forty) return;
  const to = B.r, g = +zone.dropG;
  const grp = arrangeGroups(to);
  const groupOfIdx = i => grp.findIndex(m => m.some(x => x.i === i));
  const other = onto && onto.dragI !== undefined ? to.roster[+onto.dragI] : null;

  // Inden for samme raid: flyt til gruppen, eller byt med spilleren man slipper på
  if (entry && from === to) {
    const gA = groupOfIdx(+src.i);
    if (other === entry || (gA === g && !other)) return;
    if (!other && grp[g].length >= 5) return toast(`Group ${g + 1} is full – drop onto a player to swap`);
    freezeGroups(to);
    if (other) {
      // Byt plads: begge gruppe og placering i gruppen
      [entry.g, other.g] = [other.g, entry.g];
      [entry.o, other.o] = [other.o, entry.o];
    } else { entry.g = g; entry.o = 98; } // sidst i gruppen
    const same = other && other.g === entry.g;
    return commit(other ? `${pName(pid)} and ${pName(other.p)} swapped ${same ? "places in Group " + (entry.g + 1) : "groups"} in ${to.name}` : `${pName(pid)} moved to Group ${g + 1} in ${to.name}`);
  }

  // Ind i et andet raid
  if (to.roster.some(e => e.p === pid)) return toast(`${pName(pid)} is already in ${to.name}`);
  const sameLock = entry && from.lockout === to.lockout;
  const busy = raidPool(B.wid, to).find(x => x !== to && x.lockout === to.lockout && x.roster.some(e => e.p === pid));
  if (busy && !(sameLock && busy === from)) return toast(`${pName(pid)} is already in ${busy.name} (same lockout)`);
  const opts = optsFor(to, pid);
  const o = (entry && opts.find(x => x.c === entry.c && x.s === entry.s)) || opts[0] || entry;
  if (!o) return toast(`${pName(pid)} has no class/spec yet – set it on the Players tab`);
  if (!other && grp[g] && grp[g].length >= 5) return toast(`Group ${g + 1} is full – drop onto a player to swap`);
  freezeGroups(to);
  if (sameLock) freezeGroups(from);
  const gA = sameLock ? entry.g : -1, oA = sameLock ? entry.o : 98; // pladsen spilleren kom fra (sat af freezeGroups)
  const oB = other ? other.o : 98;
  if (other) {
    to.roster.splice(to.roster.indexOf(other), 1);
    if (sameLock) from.roster.push({ ...other, g: gA, o: oA });
  }
  if (sameLock) from.roster.splice(from.roster.indexOf(entry), 1);
  to.roster.push({ p: pid, c: o.c, s: o.s, g, o: oB });
  const verb = sameLock ? 'moved from ' + from.name + ' to' : 'added to';
  commit(`${pName(pid)} ${verb} ${to.name} (Group ${g + 1})${other ? (sameLock ? `, ${pName(other.p)} moved to ${from.name}` : `, ${pName(other.p)} to the bench`) : ''}`);
}
const dropZone = t => (t && t.closest ? t.closest('[data-drop-raid],[data-drop-bench]') : null);
const clearDropMarks = () => document.querySelectorAll('.dragging,.drop-over').forEach(x => x.classList.remove('dragging', 'drop-over'));
document.addEventListener('dragstart', e => {
  const el = e.target.closest && e.target.closest('[data-drag-raid]');
  if (!el) return;
  DRAG = { raid: el.dataset.dragRaid, i: el.dataset.dragI, p: el.dataset.dragP };
  e.dataTransfer.effectAllowed = 'move';
  try { e.dataTransfer.setData('text/plain', pName(DRAG.p || '')); } catch (x) { /* ignorer */ }
  el.classList.add('dragging');
});
document.addEventListener('dragend', () => { DRAG = null; clearDropMarks(); });
document.addEventListener('dragover', e => {
  if (!DRAG) return;
  const z = dropZone(e.target);
  document.querySelectorAll('.drop-over').forEach(x => { if (x !== z) x.classList.remove('drop-over'); });
  if (!z) return;
  e.preventDefault();
  z.classList.add('drop-over');
});
document.addEventListener('drop', e => {
  if (!DRAG) return;
  const z = dropZone(e.target);
  if (!z) return;
  e.preventDefault();
  const onto = e.target.closest('[data-drag-i]');
  const src = DRAG;
  DRAG = null;
  clearDropMarks();
  dropChip(src, z.dataset, onto && z.contains(onto) ? onto.dataset : null);
});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) fn(el.dataset, el, e);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-chg]');
  if (!el) return;
  const fn = CHG[el.dataset.chg];
  if (fn) fn(el.dataset, el, e);
});
$('dialog').addEventListener('click', e => { if (e.target.id !== 'dialog') return; if (UI.modal) ACT.modalCancel(); else ACT.closeImport(); });
document.addEventListener('keydown', e => {
  if (UI.modal && e.key === 'Enter' && UI.modal.kind !== 'text') { e.preventDefault(); ACT.modalOk(); return; }
  if (e.key === 'Escape') { if (UI.modal) ACT.modalCancel(); else if (UI.imp) ACT.closeImport(); }
  if (e.key === 'Enter' && !UI.modal && (e.target.id === 'todo-text' || e.target.id === 'todo-for')) { e.preventDefault(); ACT.addTodo(); }
});

// ----- Raid comps (sandkasse) -----
// En fri legeplads til raid-sammensætninger: 10-, 20- og 40-mands hold af alle spillere fra Players-fanen.
// Har intet med signups, uger eller attendance at gøre – opsætningen gemmes bare permanent i S.comp.
// Regel: en spiller kan kun være på ét hold af hver størrelse (ét 10-mands, ét 20-mands, ét 40-mands),
// men gerne på et 10-, et 20- og et 40-mands hold på samme tid.
// S.comp.teams['10:A'] = [[{ p, s }, …], [ … ]]  – én liste pr. gruppe á 5
const COMP_SIZES = ['10', '20', '40'];
const compCat = key => key.split(':')[0];
// Holdene på fanen: S.comp.lists['10'] / ['20'], når man har tilføjet eller fjernet hold. Ellers holdene fra Settings.
function compTeamKeys(cat) {
  if (cat === '40') return ['40'];
  const own = S.comp.lists && S.comp.lists[cat];
  if (Array.isArray(own) && own.length) return own;
  const names = (S.settings.teams[cat] || []).filter(Boolean);
  return (names.length ? names : cat === '10' ? ['A', 'AA', 'B', 'BB'] : ['A', 'B']).map(t => cat + ':' + t);
}
// Tilføjede hold har nøglen "10:+<id>" og hedder "10-man 5" osv. efter deres plads
const compId = key => {
  const t = key.split(':')[1] || '';
  return t.startsWith('+') ? String(compTeamKeys(compCat(key)).indexOf(key) + 1) : t;
};
const compBase = key => (key === '40' ? '40-man' : `${compCat(key)}-man ${compId(key)}`);
// Holdene kan omdøbes på fanen (S.comp.names) – det ændrer ikke holdene i Settings
const compName = key => ((S.comp.names || {})[key] || '').trim();
const compLabel = key => compName(key) || compBase(key);
const compShort = key => compName(key) || (key === '40' ? '40' : compCat(key) + (/^\d+$/.test(compId(key)) ? '#' : '') + compId(key));
// 10-mands hold har en ekstra "gruppe" til sidst: bænken med plads til COMP_BENCH spillere.
// En bænket spiller hører stadig til holdet (kan ikke være på et andet 10-mands hold), men tæller ikke i rollerne og buffs.
const COMP_BENCH = 2;
const compGroups = key => +compCat(key) / 5;
const compHasBench = key => compCat(key) === '10';
const compIsBench = (key, g) => compHasBench(key) && g === compGroups(key);
const compCap = (key, g) => (compIsBench(key, g) ? COMP_BENCH : 5);
function compTeam(key) {
  const n = compGroups(key) + (compHasBench(key) ? 1 : 0);
  const T = S.comp.teams[key] = S.comp.teams[key] || [];
  while (T.length < n) T.push([]);
  return T;
}
function normalizeComp(c, players) {
  const out = { teams: {}, names: { ...((c && c.names) || {}) }, lists: {} };
  for (const cat of ['10', '20']) { const l = c && c.lists && c.lists[cat]; if (Array.isArray(l) && l.length) out.lists[cat] = l.filter(k => typeof k === 'string'); }
  for (const [key, groups] of Object.entries((c && c.teams) || {})) {
    if (!Array.isArray(groups)) continue;
    out.teams[key] = groups.map(g => (Array.isArray(g) ? g : []).filter(e => e && players[e.p]).slice(0, 5));
  }
  return out;
}
// Spillerens spec på et hold: den valgte, ellers main spec
function compSpec(e) {
  const p = S.players[e.p] || {};
  return e.s && CLASSES[p.cls] && CLASSES[p.cls][e.s] ? e.s : p.spec;
}
const compMembers = key => compTeam(key).slice(0, compGroups(key)).flat();
// Hvor står spilleren i en given størrelse? { key, g, i } eller null
function compFind(cat, pid) {
  for (const key of Object.keys(S.comp.teams)) {
    if (compCat(key) !== cat) continue;
    const T = S.comp.teams[key];
    for (let g = 0; g < T.length; g++) { const i = T[g].findIndex(e => e.p === pid); if (i >= 0) return { key, g, i }; }
  }
  return null;
}
// Et "falsk" raid, så buff- og rolletjek fra rosterne kan genbruges
function compRaid(key) {
  const size = +compCat(key);
  const ty = (S.settings.raidTypes || []).find(t => t.size === size) || {};
  return { type: ty.id, size, roster: compMembers(key).map(e => ({ p: e.p, c: (S.players[e.p] || {}).cls, s: compSpec(e) })) };
}
// Hvilke hold er 20-mands holdets "børn"? 10-mands hold hvis navn starter med det (AA → A), ellers to i rækkefølge
function compSources(key) {
  const cat = compCat(key);
  if (cat === '10') return [];
  if (cat === '40') return compTeamKeys('20');
  const t = key.split(':')[1], t10 = compTeamKeys('10');
  const kids = t10.filter(k => teamParent(k.split(':')[1]) === t);
  if (kids.length) return kids;
  const k = compTeamKeys('20').indexOf(key);
  return t10.slice(k * 2, k * 2 + 2);
}

function viewComp() {
  const cat = COMP_SIZES.includes(UI.compTab) ? UI.compTab : '10';
  const keys = compTeamKeys(cat);
  const fill = c => { const ks = compTeamKeys(c); return `${ks.reduce((s, k) => s + compMembers(k).length, 0)}/${ks.length * +c}`; };
  const tabName = { '10': `${compTeamKeys('10').length}× 10-man`, '20': `${compTeamKeys('20').length}× 20-man`, '40': '40-man' };
  return `
  <div class="row" style="margin-bottom:6px">
    <h2>Raid comps</h2>
    <span class="small muted">A sandbox for trying out compositions with everyone on the Players tab. It has nothing to do with signups, weeks or attendance – it is just saved as it is.</span>
    <span class="spacer"></span>
    <button class="btn" data-act="undo" title="Undo the last change" ${UI.undo.length ? '' : 'disabled'}>↶ Undo</button>
  </div>
  <nav class="raid-tabs">${COMP_SIZES.map(c => `<button class="${c === cat ? 'active' : ''}" data-act="compTab" data-id="${c}">${tabName[c]} <span class="mono">${fill(c)}</span></button>`).join('')}</nav>
  <div class="comp-teams comp-${cat}" style="--n:${keys.length}">${keys.map(compCard).join('')}</div>
  ${cat !== '40' ? `<div class="row" style="margin-top:12px"><button class="btn" data-act="compAddTeam" data-cat="${cat}">＋ Add ${cat}-man team</button><span class="small muted">${keys.length} ${cat}-man teams</span></div>` : ''}
  ${compPool(cat)}
  <p class="small muted">Drag players from the list into a group, between groups and teams, or back to the list to take them out. Drop onto a player to swap. A player can be on one ${cat}-man team only – dragging them to another ${cat}-man team moves them – but can also be on a team of each other size.</p>`;
}

function compPool(cat) {
  const f = (UI.compFilter || '').toLowerCase();
  const hide = UI.compHide !== false;
  const all = Object.values(S.players).filter(p => p.active !== false || COMP_SIZES.some(c => compFind(c, p.id)));
  const list = all
    .filter(p => !f || (p.name + ' ' + p.cls + ' ' + p.spec).toLowerCase().includes(f))
    .filter(p => !hide || !compFind(cat, p.id))
    .sort((a, b) => a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name));
  const free = all.filter(p => !compFind(cat, p.id)).length;
  const badges = p => COMP_SIZES.map(c => compFind(c, p.id)).filter(Boolean)
    .map(l => { const b = compIsBench(l.key, l.g); return `<span class="tag ${compCat(l.key) === cat ? 'here' : ''}" title="${b ? 'Bench on' : 'On'} ${esc(compLabel(l.key))}">${esc(compShort(l.key))}${b ? ' bench' : ''}</span>`; }).join('');
  const byRole = ROLES.map(role => {
    const ps = list.filter(p => (p.cls && p.spec ? roleOf(p.cls, p.spec) : 'Ranged') === role);
    if (!ps.length) return '';
    return `<div class="comp-col"><div class="label comp-role">${roleIcon(role)} ${ROLE_LABEL[role]} <span>${ps.length}</span></div>
      ${ps.map(p => chip(p.id, p.cls, p.spec, `<span class="name">${esc(p.name)}</span><span class="spec">${esc(shortSpec(p.spec || ''))}</span>${badges(p)}`,
        compFind(cat, p.id) ? 'used' : '', `draggable="true" data-comp-drag="pool" data-p="${esc(p.id)}"`)).join('')}</div>`;
  }).join('');
  return `<section class="card comp-pool" data-comp-pool="1">
    <div class="row" style="margin-bottom:8px">
      <h3>Players</h3><span class="pill">${free} free</span>
      <span class="small muted">Drag into a group above – drag a player back here to take them off the team</span>
      <span class="spacer"></span>
      <label class="small muted comp-hide"><input type="checkbox" ${hide ? 'checked' : ''} data-chg="compHide"> Hide players already on a ${cat}-man team</label>
      <input type="text" placeholder="Search…" value="${esc(UI.compFilter || '')}" data-chg="compFilter">
    </div>
    ${byRole ? `<div class="comp-cols">${byRole}</div>` : `<p class="small muted">${Object.keys(S.players).length ? 'Everyone is placed.' : 'No players yet – add them on the Players tab.'}</p>`}
  </section>`;
}

function compCard(key) {
  const T = compTeam(key);
  const r = compRaid(key);
  const counts = roleCounts(r);
  const n = r.roster.length;
  const bs = buffStatus(r), need = reqBuffs(bs), okB = need.filter(b => b.ok).length;
  const src = compSources(key);
  const groupHtml = (members, g) => `<div class="group ${compIsBench(key, g) ? 'comp-bench' : ''}" data-comp-drop="${esc(key)}" data-g="${g}">
      <div class="label"><span>${compIsBench(key, g) ? 'Bench' : `Group ${g + 1}`}</span><span>${members.length}/${compCap(key, g)}</span></div>
      ${members.map((e, i) => {
        const p = S.players[e.p] || {};
        const s = compSpec(e);
        const specs = CLASSES[p.cls] ? [p.spec, ...(p.offspecs || [])].filter((x, k, a) => x && CLASSES[p.cls][x] && a.indexOf(x) === k) : [];
        const specSel = specs.length > 1
          ? `<select class="${s !== p.spec ? 'offspec' : ''}" data-chg="compSpec" data-key="${esc(key)}" data-g="${g}" data-i="${i}">${specs.map(x => `<option value="${esc(x)}" ${x === s ? 'selected' : ''}>${esc(shortSpec(x))}</option>`).join('')}</select>`
          : `<span class="spec">${esc(shortSpec(s || ''))}</span>`;
        const tank = s && roleOf(p.cls, s) === 'Tank' ? '<span class="tag tank">Tank</span>' : '';
        return chip(e.p, p.cls, s, `<span class="name">${esc(p.name)}</span>${specSel}${tank}<button class="x" data-act="compRemove" data-key="${esc(key)}" data-g="${g}" data-i="${i}" title="Remove">✕</button>`,
          '', `draggable="true" data-comp-drag="team" data-key="${esc(key)}" data-g="${g}" data-i="${i}" data-p="${esc(e.p)}"`);
      }).join('')}${'<div class="slot-empty">Empty slot</div>'.repeat(Math.max(0, compCap(key, g) - members.length))}</div>`;
  const groups = T.slice(0, compGroups(key)).map(groupHtml).join('');
  const bench = compHasBench(key) ? groupHtml(T[compGroups(key)], compGroups(key)) : '';
  // Kun de manglende nødvendige buffs vises, så kortene er til at overskue. Resten står i hover-teksten.
  const missing = need.filter(b => !b.ok);
  const buffTitle = bs.map(b => `${b.ok ? '✓' : b.optional ? '○' : '✗'} ${b.label}${b.min > 1 ? ` ${b.n}/${b.min}` : ''}`).join('\n');
  const buffs = !n ? '' : missing.length
    ? `<span class="small muted">Missing:</span> ${missing.map(b => `<span class="buff bad">✗ ${esc(b.label)}${b.min > 1 ? ` ${b.n}/${b.min}` : ''}</span>`).join('')}`
    : '<span class="buff ok">✓ All needed buffs</span>';
  return `<section class="card comp-team">
    <div class="row comp-head">
      <input class="comp-name" type="text" value="${esc(compLabel(key))}" placeholder="${esc(compBase(key))}" data-chg="compName" data-key="${esc(key)}" title="Click to rename this team (only on this tab)">
      <span class="pill ${n === r.size ? 'ok' : 'warn'} mono">${n}/${r.size}</span>
      <span class="pill ${okB === need.length ? 'ok' : 'warn'}" title="${esc(buffTitle)}">${okB}/${need.length} buffs</span>
      <span class="spacer"></span>
      ${src.length ? `<button class="btn small" data-act="compFillFrom" data-key="${esc(key)}" title="Put the players from ${esc(src.map(compLabel).join(' and '))} into this team, group by group">Fill from ${esc(src.map(compShort).join(' + '))}</button>` : ''}
      <button class="btn small" data-act="compClear" data-key="${esc(key)}" ${T.flat().length ? '' : 'disabled'}>Clear</button>
      ${key !== '40' && compTeamKeys(compCat(key)).length > 1 ? `<button class="btn small danger" data-act="compRemoveTeam" data-key="${esc(key)}" title="Remove this team">✕</button>` : ''}
    </div>
    <div class="team-roles small">${ROLES.map(x => roleIcon(x, `<b>${counts[x]}</b>`)).join('')}</div>
    <div class="groups">${groups}</div>
    ${bench}
    ${buffs ? `<div class="buffs">${buffs}</div>` : ''}
  </section>`;
}

// Slip en spiller i en gruppe. src = { p, key?, g?, i? } (key mangler når spilleren kommer fra listen)
function compDrop(src, key, g, onto) {
  const pid = src.p;
  if (!S.players[pid]) return;
  const cat = compCat(key);
  const dst = compTeam(key)[g];
  const from = src.key && compCat(src.key) === cat ? { key: src.key, g: +src.g, i: +src.i } : compFind(cat, pid);
  const entry = from ? S.comp.teams[from.key][from.g][from.i] : { p: pid, s: (src.key && src.s) || S.players[pid].spec };
  // Fra listen ind i en gruppe med plads: sæt bare ind. Ellers byttes der med spilleren man slipper på.
  const other = onto != null && (from || dst.length >= compCap(key, g)) ? dst[onto] : null;
  if (other && other.p === pid) return;
  const sameGroup = from && from.key === key && from.g === g;
  if (sameGroup && !other) return;
  if (!other && dst.length >= compCap(key, g)) return toast(`${compIsBench(key, g) ? 'The bench' : `Group ${g + 1}`} is full – drop onto a player to swap`);
  let msg = '';
  if (other && from) { // byt plads
    S.comp.teams[from.key][from.g][from.i] = other;
    dst[onto] = entry;
    if (from.key !== key) msg = `${pName(other.p)} moved to ${compLabel(from.key)}`;
  } else if (other) { // fra listen ind på en andens plads: den anden ryger tilbage på listen
    dst[onto] = entry;
    msg = `${pName(other.p)} back to the list`;
  } else {
    if (from) S.comp.teams[from.key][from.g].splice(from.i, 1);
    dst.push(entry);
  }
  if (from && from.key !== key && !src.key) msg = `${pName(pid)} moved from ${compLabel(from.key)}` + (msg ? ', ' + msg : '');
  commit();
  if (msg) toast(msg);
}

let CDRAG = null;
const compZone = t => (t && t.closest ? t.closest('[data-comp-drop],[data-comp-pool]') : null);
document.addEventListener('dragstart', e => {
  const el = e.target.closest && e.target.closest('[data-comp-drag]');
  if (!el) return;
  const d = el.dataset;
  CDRAG = { p: d.p, key: d.compDrag === 'team' ? d.key : undefined, g: d.g, i: d.i };
  if (CDRAG.key) { const x = S.comp.teams[CDRAG.key][+d.g][+d.i]; CDRAG.s = x && x.s; }
  e.dataTransfer.effectAllowed = 'move';
  try { e.dataTransfer.setData('text/plain', pName(d.p)); } catch (x) { /* ignorer */ }
  el.classList.add('dragging');
});
document.addEventListener('dragend', () => { if (CDRAG) { CDRAG = null; clearDropMarks(); } });
document.addEventListener('dragover', e => {
  if (!CDRAG) return;
  const z = compZone(e.target);
  document.querySelectorAll('.drop-over').forEach(x => { if (x !== z) x.classList.remove('drop-over'); });
  if (!z || (z.dataset.compPool && !CDRAG.key)) return;
  e.preventDefault();
  z.classList.add('drop-over');
});
document.addEventListener('drop', e => {
  if (!CDRAG) return;
  const z = compZone(e.target);
  if (!z) return;
  e.preventDefault();
  const src = CDRAG;
  CDRAG = null;
  clearDropMarks();
  if (z.dataset.compPool) { // tilbage til listen = ud af holdet
    if (!src.key) return;
    S.comp.teams[src.key][+src.g].splice(+src.i, 1);
    return commit();
  }
  const onto = e.target.closest('[data-comp-drag="team"]');
  compDrop(src, z.dataset.compDrop, +z.dataset.g, onto && z.contains(onto) ? +onto.dataset.i : null);
});

Object.assign(ACT, {
  compTab(d) { UI.compTab = d.id; render(); },
  compRemove(d) { S.comp.teams[d.key][+d.g].splice(+d.i, 1); commit(); },
  compAddTeam(d) {
    const cat = d.cat;
    S.comp.lists = S.comp.lists || {};
    const list = S.comp.lists[cat] = compTeamKeys(cat).slice();
    const key = `${cat}:+${uid()}`;
    list.push(key);
    compTeam(key);
    commit();
    toast(`Added ${compLabel(key)}`);
  },
  async compRemoveTeam(d) {
    const key = d.key, cat = compCat(key);
    const n = compTeam(key).flat().length;
    if (!await ask(`Remove ${compLabel(key)}${n ? ` and take its ${n} player${n > 1 ? 's' : ''} off it` : ''}?`, 'Remove')) return;
    S.comp.lists = S.comp.lists || {};
    S.comp.lists[cat] = compTeamKeys(cat).filter(k => k !== key);
    delete S.comp.teams[key];
    delete S.comp.names[key];
    commit();
  },
  async compClear(d) {
    if (!await ask(`Empty ${compLabel(d.key)}?`, 'Clear')) return;
    S.comp.teams[d.key] = [];
    compTeam(d.key);
    commit();
  },
  // 20-mands hold fra dets 10-mands hold (eller 40-mands fra 20-mands holdene), gruppe for gruppe
  async compFillFrom(d) {
    const key = d.key, cat = compCat(key);
    const groups = compSources(key).flatMap(k => compTeam(k).slice(0, compGroups(k)).map(g => g.map(e => ({ ...e })))); // bænken kommer ikke med
    if (!groups.flat().length) return toast(`${compSources(key).map(compLabel).join(' and ')} are empty`);
    if (compMembers(key).length && !await ask(`Replace ${compLabel(key)} with the players from ${compSources(key).map(compLabel).join(' and ')}?`, 'Replace')) return;
    const moved = [];
    for (const e of groups.flat()) { // ét hold pr. størrelse: tag dem ud af det andet hold
      const l = compFind(cat, e.p);
      if (l && l.key !== key) { S.comp.teams[l.key][l.g].splice(l.i, 1); moved.push(pName(e.p)); }
    }
    S.comp.teams[key] = groups.slice(0, compGroups(key));
    compTeam(key);
    commit();
    if (moved.length) toast(`Moved from the other ${cat}-man team: ${moved.join(', ')}`);
  },
});
Object.assign(CHG, {
  compSpec(d, el) { const e = S.comp.teams[d.key][+d.g][+d.i]; if (e) { e.s = el.value; commit(); } },
  compFilter(d, el) { UI.compFilter = el.value; render(); },
  compHide(d, el) { UI.compHide = el.checked; render(); },
  compName(d, el) { S.comp.names = S.comp.names || {}; const v = el.value.trim(); if (!v || v === compBase(d.key)) delete S.comp.names[d.key]; else S.comp.names[d.key] = v.slice(0, 40); commit(); },
});

// ---------- 8. Deling: fælles database (Firebase) ----------
// Når siden er logget ind, ligger alle data i Firebase Realtime Database under /roster.
// Alle der har siden åben får ændringer live. Kun mailadresserne i databasens "Rules" har adgang.
// localStorage bruges stadig som lokal kopi, så siden åbner hurtigt.
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDEUumla0Beh1GCDEMss6RyS3DV4dCwrl0',
  authDomain: 'pejsen-63f0d.firebaseapp.com',
  databaseURL: 'https://pejsen-63f0d-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'pejsen-63f0d',
  storageBucket: 'pejsen-63f0d.firebasestorage.app',
  messagingSenderId: '146990349414',
  appId: '1:146990349414:web:b60a23be77aa8d807fc1a7',
};
const CLOUD = {
  // false hvis Firebase-scripts ikke kunne hentes, eller hvis adressen indeholder ?offline (til test uden at røre de fælles data)
  enabled: typeof firebase !== 'undefined' && !/[?&]offline\b/.test(location.search),
  user: null, ref: null, ready: false, loaded: false,
  officers: null, officersError: '', // adgangslisten (/officers i databasen)
  rev: 0, lastJson: null, connected: false, error: '',
};

function setSyncStatus() {
  const el = $('sync-status');
  let text = 'Saved in this browser', cls = 'off';
  if (CLOUD.enabled && CLOUD.user && CLOUD.ready) {
    text = CLOUD.connected ? 'Shared · live' : 'Offline · changes saved when back online';
    cls = CLOUD.connected ? '' : 'warn';
  } else if (CLOUD.enabled && CLOUD.user) { text = 'Connecting…'; cls = 'warn'; }
  el.textContent = text;
  el.className = 'status-dot ' + cls;
  el.title = CLOUD.user ? `Signed in as ${CLOUD.user.email}` : '';
  $('signout').hidden = !CLOUD.user;
}

// Login-skærm
function renderGate() {
  const g = $('gate');
  if (!CLOUD.enabled || (CLOUD.user && !CLOUD.error)) { g.hidden = true; g.innerHTML = ''; return; }
  g.hidden = false;
  g.innerHTML = `<div class="dialog gate-box">
    <div class="logo" style="font-size:28px">⚔</div>
    <h2>Raid Roster</h2>
    ${CLOUD.error
      ? `<p class="error">${esc(CLOUD.error)}</p><div class="actions" style="justify-content:center"><button class="btn" data-act="signOut">Sign out and try another account</button></div>`
      : `<p class="muted">Sign in with your Google account to see and edit the shared roster.</p>
         <div class="actions" style="justify-content:center"><button class="btn primary" data-act="signIn">Sign in with Google</button></div>`}
  </div>`;
}

// Gem hele tilstanden i databasen. Afvises hvis en anden har gemt imellemtiden (så overskriver vi ikke deres ændring).
function pushCloud() {
  const json = JSON.stringify(S);
  if (json === CLOUD.lastJson) return;
  const base = CLOUD.rev;
  CLOUD.ref.transaction(cur => {
    if (cur && (cur.rev || 0) !== base) return; // en anden har gemt: afbryd
    return { json, rev: base + 1, by: CLOUD.user.email, at: firebase.database.ServerValue.TIMESTAMP };
  }, (err, committed, snap) => {
    if (err) { toast('Could not save to the shared roster: ' + err.message); return; }
    if (!committed) {
      toast('Someone else saved at the same time. Their version is shown now – please redo your last change.');
      applyRemote(snap.val(), true);
      return;
    }
    CLOUD.rev = base + 1;
    pushPublicPlayers();
    LootRoster.push(S); // renset kopi til loot council (loot/roster-copy.js)
    CLOUD.lastJson = json;
  }, false);
}

// Offentlig liste med kun spillernes navne (ingen noter, Discord-navne e.l.), så Topform Logs-siden
// (niko6778.github.io/topform-logs) kan finde hver spillers logs, også pugs. Kræver at Firebase-reglerne
// tillader at alle læser /public, og at officerer skriver der. Fejler stille, hvis reglerne ikke er sat endnu.
function pushPublicPlayers() {
  if (!CLOUD.user || !S.players) return;
  const names = [...new Set(Object.values(S.players).filter(p => p && p.name && p.active !== false).map(p => String(p.name).trim()).filter(Boolean))].sort();
  const key = names.join("\n");
  if (key === CLOUD.publicKey) return;
  firebase.database().ref("public/players").set({ names, at: firebase.database.ServerValue.TIMESTAMP })
    .then(() => { CLOUD.publicKey = key; })
    .catch(() => { /* reglerne tillader det ikke endnu */ });
}

// Tegn kun siden igen, når man ikke er midt i at skrive i et felt
function safeRender() {
  const a = document.activeElement;
  if (a && $('view').contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /text|number|date/.test(a.type)))) {
    if (!UI.pendingRender) {
      UI.pendingRender = true;
      a.addEventListener('blur', () => { UI.pendingRender = false; render(); }, { once: true });
    }
    return;
  }
  render();
}

// Data fra databasen (fra en anden officer, eller første gang siden åbnes)
function applyRemote(v, force) {
  if (!v) return;
  CLOUD.rev = v.rev || 0;
  CLOUD.lastJson = v.json;
  if (!force && v.json === JSON.stringify(S)) return;
  S = normalize(JSON.parse(v.json));
  syncAll();
  UI.snap = JSON.stringify(S);
  UI.undo = []; // Fortryd må ikke rulle en andens ændring tilbage
  try { localStorage.setItem(STORE_KEY, UI.snap); } catch (e) { /* ignorer */ }
  // Ældre data blev opdateret (fx nye faste raid-dage): gem den opdaterede udgave
  if (JSON.parse(v.json).settings?.v !== S.settings.v) save();
  if (CLOUD.loaded && v.by && CLOUD.user && v.by !== CLOUD.user.email) toast(`Updated by ${v.by.split('@')[0]}`);
  safeRender();
}

function startCloud() {
  if (!CLOUD.enabled) { setSyncStatus(); return; }
  try { firebase.initializeApp(FIREBASE_CONFIG); } catch (e) { CLOUD.enabled = false; setSyncStatus(); return; }
  renderGate();
  firebase.database().ref('.info/connected').on('value', s => { CLOUD.connected = !!s.val(); setSyncStatus(); });
  firebase.auth().onAuthStateChanged(user => {
    if (CLOUD.ref) { CLOUD.ref.off(); CLOUD.ref = null; }
    firebase.database().ref('officers').off();
    firebase.database().ref('wcl').off();
    CLOUD.officers = null; CLOUD.officersError = '';
    CLOUD.user = user; CLOUD.ready = false; CLOUD.loaded = false; CLOUD.error = '';
    setSyncStatus(); renderGate();
    if (!user) return;
    // Adgangslisten: hvem (ud over ejeren) må se og rette rosteret
    firebase.database().ref('officers').on('value', s => {
      CLOUD.officers = s.val() || {}; CLOUD.officersError = '';
      if (UI.tab === 'settings') safeRender();
    }, err => {
      CLOUD.officers = null;
      CLOUD.officersError = /permission/i.test(err.message) ? 'rules' : err.message;
      if (UI.tab === 'settings') safeRender();
    });
    watchWclKey(); // Warcraft Logs-nøglen fra Settings
    CLOUD.ref = firebase.database().ref('roster');
    CLOUD.ref.on('value', snap => {
      const v = snap.val();
      if (!CLOUD.loaded) {
        CLOUD.loaded = true;
        CLOUD.ready = true;
        if (!v) {
          // Databasen er tom: flyt data fra denne browser derop
          log(`Moved the data from ${user.email}'s browser to the shared roster`);
          UI.snap = JSON.stringify(S);
          pushCloud();
          render();
        } else if (v.json !== JSON.stringify(S)) {
          // Gem browserens egne data som reserve, før de fælles data vises
          try { if (!localStorage.getItem(STORE_KEY + '.before-shared')) localStorage.setItem(STORE_KEY + '.before-shared', JSON.stringify(S)); } catch (e) { /* ignorer */ }
          applyRemote(v, true);
        } else { CLOUD.rev = v.rev || 0; CLOUD.lastJson = v.json; }
        pushPublicPlayers();
        LootRoster.push(S);
        setSyncStatus();
        return;
      }
      if (v && v.rev !== CLOUD.rev) applyRemote(v);
    }, err => {
      CLOUD.error = /permission/i.test(err.message)
        ? `${user.email} does not have access to this roster. Ask the guild officer to add your Google account.`
        : 'Could not connect to the shared roster: ' + err.message;
      CLOUD.ready = false;
      setSyncStatus(); renderGate();
    });
  });
}

ACT.signIn = async () => {
  try { await firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
  catch (e) { if (!/popup-closed|cancelled/.test(e.code || '')) toast('Sign-in failed: ' + e.message); }
};
ACT.signOut = () => { firebase.auth().signOut(); };

// Adgang: mails gemmes som nøgler i /officers, hvor "." er byttet ud med "," (Firebase tillader ikke punktum i nøgler)
const officerKey = email => email.trim().toLowerCase().replace(/\./g, ',');
const officerEmail = key => key.replace(/,/g, '.');
ACT.addOfficer = async () => {
  const el = $('officer-email');
  const email = (el.value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('Write a Google email address, e.g. name@gmail.com'); return; }
  try {
    await firebase.database().ref('officers/' + officerKey(email)).set(true);
    commit(`Access: ${email} can now see and edit the roster`);
    toast(`${email} added – they can sign in now`);
  } catch (e) { toast('Could not add: ' + e.message); }
};
ACT.removeOfficer = async d => {
  const email = officerEmail(d.key);
  const self = CLOUD.user && CLOUD.user.email.toLowerCase() === email;
  if (!await ask(`Remove ${email}'s access to the roster?${self ? ' This is you – you lose access unless you are the owner.' : ''}`, 'Remove')) return;
  try {
    await firebase.database().ref('officers/' + d.key).remove();
    commit(`Access: removed ${email}`);
  } catch (e) { toast('Could not remove: ' + e.message); }
};

// Settings-kortet "Access"
// Settings: hvor Raid-Helper-events hentes fra
function raidHelperCard() {
  const st = S.settings;
  const ch = parseChannelLink(st.rhChannel);
  return `<div class="card">
    <h3 style="margin-bottom:6px">Raid-Helper</h3>
    <p class="small muted" style="margin:0 0 10px">Signups for the shown week are fetched automatically (every 10 minutes while the page is open, or with <b>⟳ Sync Raid-Helper</b>). Events that are already imported always update. To find <i>new</i> events by themselves, the page needs the event list address below. Every raid is saved in the shared database, also old weeks, so Attendance and parses keep their history.</p>
    <div class="kv">
      <label>Signup channel</label><span><input type="text" value="${esc(st.rhChannel || '')}" data-chg="setting" data-f="rhChannel" placeholder="https://discord.com/channels/…/…" style="min-width:320px"> <span class="small muted">${ch ? 'only events from this channel' : 'Leave empty to use every channel – needed when signups are in more than one channel, like #raid-torsdag and #raid-mandag. Or paste one channel link (right-click the channel → Copy Link).'}</span></span>
      <label>Alt run signup channel</label><span><input type="text" value="${esc(st.rhAltChannel || '')}" data-chg="setting" data-f="rhAltChannel" placeholder="https://discord.com/channels/…/…" style="min-width:320px"> <span class="small muted">the channel with the alt-run signups (right-click → Copy Link). Its events go to <b>Raider alt run</b> only. Events with "alt run" in the title go there too.</span></span>
      <label>Event list address</label><span><input type="text" value="${esc(st.rhProxy || '')}" data-chg="setting" data-f="rhProxy" placeholder="https://topform-raidhelper.….workers.dev" style="min-width:320px"> <span class="small muted">the Cloudflare Worker that holds the Raid-Helper API key</span></span>
    </div>
  </div>`;
}
function discordCard() {
  const hook = S.settings.discordHook || '';
  return `<div class="card">
    <h3 style="margin-bottom:6px">Discord</h3>
    <p class="small muted" style="margin:0 0 10px">At the bottom of the Raids page: <b>📣 Send announcement to raiders</b> tags the players in the rosters, raid by raid, and <b>📸 Post screenshot of setups</b> posts the image of the setups. In Availability, <b>🔔 Tag missing signups</b> tags active players without a signup.
      It needs a webhook for the channel to post in, <b>#roster</b>: in Discord, right-click <b>#roster</b> → <b>Edit Channel → Integrations → Webhooks → New Webhook</b> → <b>Copy Webhook URL</b>, and paste it here.
      It is saved in the shared database that only officers can read. Anyone with the address can post in the channel, so do not share it.</p>
    <div class="kv">
      <label>Channel webhook</label><span><input type="password" autocomplete="off" value="${esc(hook)}" data-chg="discordHook" placeholder="https://discord.com/api/webhooks/…" style="min-width:320px">
        <span class="small ${hook ? '' : 'muted'}">${hook ? '✓ saved' : 'not set'}</span></span>
    </div>
  </div>`;
}
function accessCard() {
  if (!CLOUD.enabled || !CLOUD.user) {
    return `<div class="card"><h3 style="margin-bottom:6px">Access</h3><p class="small muted" style="margin:0">Sign in to manage who can see and edit the roster.</p></div>`;
  }
  const list = Object.keys(CLOUD.officers || {}).filter(k => CLOUD.officers[k]).map(officerEmail).sort();
  const body = CLOUD.officersError === 'rules'
    ? `<p class="error" style="margin:0">The database rules are not updated yet, so the list cannot be read. Paste the new rules in Firebase (Realtime Database → Rules) and reload the page.</p>`
    : CLOUD.officersError ? `<p class="error" style="margin:0">${esc(CLOUD.officersError)}</p>`
    : `${list.length ? `<table><tbody>${list.map(e => `<tr><td>${esc(e)}${CLOUD.user.email.toLowerCase() === e ? ' <span class="pill info">you</span>' : ''}</td>
          <td style="text-align:right"><button class="btn small danger" data-act="removeOfficer" data-key="${esc(officerKey(e))}">Remove</button></td></tr>`).join('')}</tbody></table>`
        : '<p class="small muted">Nobody added yet.</p>'}
      <div class="row" style="margin-top:10px">
        <input type="text" id="officer-email" placeholder="name@gmail.com" style="width:260px">
        <button class="btn primary" data-act="addOfficer">＋ Give access</button>
      </div>`;
  return `<div class="card">
    <h3 style="margin-bottom:6px">Access</h3>
    <p class="small muted" style="margin-top:0">Raid leaders who can sign in with Google and see and edit the shared roster. The guild owner always has access.</p>
    ${body}
  </div>`;
}

// ---------- 9. Warcraft Logs: bosser pr. spiller (attendance) og parses ----------
// Bruger den fælles API-nøgle, som Settings → Warcraft Logs gemmer i Firebase under /wcl (kun raid leaders kan læse den).
// Pr. raid indsætter man linket til loggen; så hentes hvilke bosser hver spiller var med til at dræbe og deres parses.
const WCLR = { id: '', secret: '', token: null, exp: 0, host: '', keyState: 'none' };
function loadWclKey() {
  if (WCLR.id) return;
  try { const k = JSON.parse(localStorage.getItem('wcl.key') || 'null'); if (k && k.id) { WCLR.id = k.id; WCLR.secret = k.secret; WCLR.keyState = 'ok'; } } catch (e) { /* ignorer */ }
}
function watchWclKey() {
  if (!CLOUD.enabled || !CLOUD.user) { loadWclKey(); return; }
  firebase.database().ref('wcl').on('value', s => {
    const v = s.val();
    WCLR.id = v ? v.clientId || '' : ''; WCLR.secret = v ? v.clientSecret || '' : '';
    WCLR.keyState = WCLR.id ? 'ok' : 'none'; WCLR.token = null;
    if (!WCLR.id) loadWclKey();
  }, () => { WCLR.keyState = 'denied'; loadWclKey(); });
}
function parseWclLink(text) {
  const s = String(text || '').trim();
  const m = s.match(/(?:https?:\/\/)?((?:[a-z]+\.)?warcraftlogs\.com)\/reports\/([A-Za-z0-9]{14,20})/i);
  if (!m) return null;
  const host = m[1].toLowerCase();
  return { host: host.split('.').length > 2 ? host : 'www.' + host, code: m[2] };
}
async function wclQuery(host, query, variables) {
  if (/^forever\./i.test(host)) host = 'www.warcraftlogs.com'; // forever.warcraftlogs.com har intet API; www kender alle logs
  if (!WCLR.id || !WCLR.secret) throw new Error('No Warcraft Logs API key yet. Add it in Settings → Warcraft Logs.');
  if (!WCLR.token || WCLR.host !== host || Date.now() > WCLR.exp - 60000) {
    const res = await fetch(`https://${host}/oauth/token`, {
      method: 'POST',
      headers: { 'Authorization': 'Basic ' + btoa(WCLR.id + ':' + WCLR.secret), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!res.ok) throw new Error(res.status === 401 ? 'Warcraft Logs rejected the API key.' : `Warcraft Logs login failed (${res.status}).`);
    const j = await res.json();
    WCLR.token = j.access_token; WCLR.host = host; WCLR.exp = Date.now() + (j.expires_in || 3600) * 1000;
  }
  const res = await fetch(`https://${host}/api/v2/client`, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + WCLR.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 429) throw new Error('Warcraft Logs API limit reached for this hour. Try again later.');
  const j = await res.json().catch(() => null);
  if (!j || (j.errors && !j.data)) throw new Error('Warcraft Logs: ' + ((j && j.errors || []).map(e => e.message).join('; ') || res.status));
  return j.data;
}
// Hent en log: dræbte bosser, hvem der var med på hver kill, og parses (dps for tanks/dps, hps for healers)
async function fetchRaidLog(link, size) {
  const L = parseWclLink(link);
  if (!L) throw new Error('That is not a Warcraft Logs report link (…warcraftlogs.com/reports/…).');
  if (size) { // ligger loggen på Raid Lab, kræves ingen API-nøgle
    await loadLab(true);
    const rep = LAB.reports.find(x => x.code === L.code && labKills(x, size).length);
    if (rep) return buildLabLog([rep], size);
  }
  const d = await wclQuery(L.host, `query($code:String){ reportData { report(code:$code) {
      title startTime
      fights(killType: Kills) { id encounterID name kill friendlyPlayers }
      masterData { actors(type: "Player") { id name } } } } }`, { code: L.code });
  const rep = d.reportData && d.reportData.report;
  if (!rep) throw new Error('Report not found, or it is private.');
  const kills = rep.fights.filter(f => f.kill && f.encounterID > 0);
  const actors = new Map(rep.masterData.actors.map(a => [a.id, a.name]));
  const players = {};
  const P = name => (players[name.toLowerCase()] = players[name.toLowerCase()] || { name, kills: 0, parses: [] });
  for (const f of kills) for (const id of new Set(f.friendlyPlayers || [])) if (actors.has(id)) P(actors.get(id)).kills++;
  if (kills.length) {
    for (const metric of ['dps', 'hps']) {
      const r = await wclQuery(L.host, `query($code:String,$f:[Int],$m:ReportRankingMetricType){ reportData { report(code:$code) {
          rankings(fightIDs:$f, playerMetric:$m) } } }`, { code: L.code, f: kills.map(f => f.id), m: metric });
      const raw = r.reportData.report.rankings;
      for (const fight of (raw && raw.data) || []) {
        const roles = fight.roles || {};
        const groups = metric === 'hps' ? [roles.healers] : [roles.tanks, roles.dps];
        for (const g of groups) for (const c of (g && g.characters) || []) {
          if (c && c.name && typeof c.rankPercent === 'number') P(c.name).parses.push(c.rankPercent);
        }
      }
    }
  }
  return { host: L.host, code: L.code, title: rep.title, at: Date.now(), kills: kills.map(f => ({ id: f.encounterID, name: f.name })), players };
}
// Find spilleren til et navn fra loggen. Rosteret bruger korte navne (Abe = Abe Mad, Danvers = Danværs Forever):
// passer navnet ikke helt, tages den eneste spiller af samme klasse, hvis navn begynder ens (samme regel som på Loot)
const FOLD = new Map();
function foldName(s) {
  let f = FOLD.get(s);
  if (f === undefined) FOLD.set(s, f = String(s || '').toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').replace(/æ/g, 'e').replace(/ø/g, 'o').replace(/ß/g, 'ss'));
  return f;
}
function sameStart(a, b) {
  if (a.length < 3 || b.length < 3) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return i === a.length || i === b.length || i >= 7;
}
function playerByLogName(name, cls) {
  const all = Object.values(S.players), n = foldName(name);
  const hit = all.find(p => p.logName && foldName(p.logName) === n) || all.find(p => foldName(p.name) === n);
  if (hit) return hit;
  const c = all.filter(p => (!cls || !p.cls || p.cls === cls) && sameStart(foldName(p.name), n));
  return c.length === 1 ? c[0] : undefined;
}
const logEntry = (r, pid) => {
  if (!r.log) return null;
  const p = S.players[pid];
  if (!p) return null;
  return Object.values(r.log.players).find(x => playerByLogName(x.name, x.cls) === p) || null;
};
// Point for et raid med log: raidede = bosser de var med på; bænkede = alle raidets bosser (× bench-faktor)
function raidPoints(r) {
  const out = {};
  if (!r.log) return out;
  const per = S.settings.pointsPerBoss ?? 1, benchF = S.settings.benchFactor ?? 1;
  const total = r.log.kills.length;
  for (const e of r.roster) { const x = logEntry(r, e.p); out[e.p] = { pts: (x ? x.kills : 0) * per, kills: x ? x.kills : 0, raided: true, noShow: !x }; }
  for (const su of r.signups) {
    if (out[su.p] || su.st === 'absence') continue;
    out[su.p] = { pts: total * benchF * per, kills: 0, bench: true };
  }
  return out;
}
const parseColor = p => p >= 99 ? '#e5cc80' : p >= 95 ? '#ff8000' : p >= 75 ? '#a335ee' : p >= 50 ? '#0070ff' : p >= 25 ? '#1eff00' : '#9d9d9d';
// Points og gennemsnitlig parse pr. spiller over alle raids med en log
function logStats() {
  const st = {};
  const S0 = pid => (st[pid] = st[pid] || { pts: 0, kills: 0, bosses: 0, parses: [], raids: 0 });
  for (const w of Object.values(S.weeks)) for (const r of w.raids) {
    if (!r.log) continue;
    for (const [pid, x] of Object.entries(raidPoints(r))) { const s = S0(pid); s.pts += x.pts; s.kills += x.kills; s.bosses += r.log.kills.length; s.raids++; }
    for (const x of Object.values(r.log.players)) { const p = playerByLogName(x.name, x.cls); if (p) S0(p.id).parses.push(...x.parses); }
  }
  for (const s of Object.values(st)) s.avg = s.parses.length ? Math.round(s.parses.reduce((a, b) => a + b, 0) / s.parses.length) : null;
  return st;
}
const parseCell = avg => avg == null ? '<span class="muted">–</span>' : `<b style="color:${parseColor(avg)}">${avg}</b>`;

// Linjen på raid-kortet: indsæt log-link / vis hvad der er hentet
function logLine(r) {
  if (r.log) {
    const names = Object.values(r.log.players).map(x => x.name);
    const unmatched = Object.values(r.log.players).filter(x => !playerByLogName(x.name, x.cls)).map(x => x.name);
    const parts = r.log.parts || [{ host: r.log.host, code: r.log.code, title: r.log.title }];
    return `<div class="log-line">
      📊 ${parts.map(x => `<a href="https://${esc(x.host)}/reports/${esc(x.code)}" target="_blank" rel="noopener">${esc(x.title || 'Warcraft Logs')}${x.date ? ' · ' + fmtDay(x.date) : ''}</a>`).join(' + ')}
      <span class="pill ok">${r.log.kills.length} boss${r.log.kills.length === 1 ? '' : 'es'} killed</span>
      <span class="small muted">${names.length - unmatched.length}/${names.length} players matched · fetched ${ago(r.log.at)}</span>
      <button class="btn small ghost" data-act="refreshLog" data-raid="${r.id}">Refresh</button>
      <button class="link danger" data-act="removeLog" data-raid="${r.id}" title="Remove the log from this raid">✕</button>
      ${unmatched.length ? `<div class="small muted" style="width:100%">Not found on the Players tab: ${unmatched.map(esc).join(', ')}. Give them the same character name on the Players tab.</div>` : ''}
    </div>`;
  }
  return `<div class="log-line">
    <input type="text" id="log-${r.id}" placeholder="Paste the Warcraft Logs report link after the raid" style="flex:1;min-width:220px">
    <button class="btn small" data-act="fetchLog" data-raid="${r.id}">📊 Fetch log</button>
    ${WCLR.keyState === 'none' && !WCLR.id ? '<span class="small muted">Logs come by themselves from Raid Lab.</span>' : ''}
  </div>`;
}
ACT.fetchLog = async d => {
  const { r } = raidOf(d);
  const link = r.log ? `https://${r.log.host}/reports/${r.log.code}` : ($('log-' + r.id) || {}).value;
  if (!link) { toast('Paste the report link first'); return; }
  toast('Fetching the log…');
  try {
    if (r.log && r.log.parts) { await loadLab(true); const reps = LAB.reports.filter(x => logCodes(r.log).includes(x.code)); if (reps.length) r.log = buildLabLog(reps, +r.size); }
    else r.log = await fetchRaidLog(link, +r.size);
    const total = r.log.kills.length;
    commit(`${r.name} (${fmtDay(r.date)}): Warcraft Logs "${r.log.title}" – ${total} boss${total === 1 ? '' : 'es'}, ${Object.keys(r.log.players).length} players`);
    toast(`${total} bosses fetched`);
  } catch (e) { toast(e.message); }
};
ACT.refreshLog = d => ACT.fetchLog(d);
ACT.removeLog = async d => {
  const { r } = raidOf(d);
  if (!await ask(`Remove the Warcraft Logs report from ${r.name} (${fmtDay(r.date)})? Its points and parses are no longer counted.`, 'Remove')) return;
  (r.logSkip = r.logSkip || []).push(...logCodes(r.log)); // auto-find sætter den ikke ind igen
  delete r.log;
  commit(`${r.name} (${fmtDay(r.date)}): removed the Warcraft Logs report`);
};

// ---------- Logs fra Raid Lab (topform-logs) ----------
// Raid Lab henter guildens logs hver time, så her kræves hverken API-nøgle eller Discord-adresse.
// En log hører til det raid i ugen, der har samme størrelse og flest fælles spillere – uanset dagen, for et 20-mands
// hold kan fortsætte mandag. Flere logs til samme raid (to aftener, eller to der logger) lægges sammen; hver boss tæller én gang.
const LAB = { reports: [], at: 0, busy: null, msg: '' };
const LAB_WEEKS = 3; // denne uge og de to forrige
const cleanHost = h => (/warcraftlogs\.com$/i.test(h || '') ? h : 'www.warcraftlogs.com');
function loadLab(force) {
  if (LAB.busy) return LAB.busy;
  if (!force && Date.now() - LAB.at < LOGF_EVERY) return Promise.resolve();
  LAB.busy = (async () => {
    try {
      const res = await fetch('https://niko6778.github.io/topform-logs/data/index.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      LAB.reports = (await res.json()).reports || []; LAB.msg = '';
    } catch (e) { LAB.msg = 'Raid Lab: ' + e.message; }
    LAB.at = Date.now(); LAB.busy = null;
  })();
  return LAB.busy;
}
const labKills = (rep, size) => (rep.kills || []).filter(k => k.size === size);
const labChars = (rep, kills) => Object.entries(rep.chars || {}).filter(([, c]) => c.k && kills.some(k => c.k[k.id]));
// Læg logs sammen til ét raid-log i samme form som fetchRaidLog
function buildLabLog(reps, size) {
  const kills = [], players = {}, seen = new Set();
  const sorted = reps.slice().sort((a, b) => a.start - b.start || (a.code < b.code ? -1 : 1));
  for (const rep of sorted) for (const k of labKills(rep, size)) {
    if (seen.has(k.enc)) continue;
    seen.add(k.enc); kills.push({ id: k.enc, name: k.name });
    for (const [name, c] of labChars(rep, [k])) {
      const key = name.toLowerCase(), p = players[key] = players[key] || { name, cls: c.cls || '', kills: 0, parses: [] };
      p.kills++;
      if (typeof c.k[k.id].p === 'number') p.parses.push(c.k[k.id].p);
    }
  }
  const main = sorted[0];
  return { host: cleanHost(main.host), code: main.code, title: main.title || 'Warcraft Logs', at: Date.now(), kills, players,
    parts: sorted.map(r => ({ code: r.code, host: cleanHost(r.host), title: r.title || 'Warcraft Logs', date: isoDate(new Date(r.start)) })) };
}
const logCodes = l => (l ? (l.parts ? l.parts.map(p => p.code) : [l.code]) : []);
const logSig = l => logCodes(l).slice().sort().join() + '|' + l.kills.length + '|' + Object.values(l.players).reduce((n, p) => n + p.kills, 0);
function applyLabLogs(wid) {
  const w = S.weeks[wid], added = [];
  if (!w) return added;
  const from = parseIso(wid).getTime(), to = parseIso(addDays(wid, 7)).getTime(), mine = new Map();
  for (const rep of LAB.reports) {
    if (rep.start < from || rep.start >= to) continue;
    for (const size of new Set((rep.kills || []).map(k => k.size))) {
      const ids = new Set(labChars(rep, labKills(rep, size)).map(([n, c]) => (playerByLogName(n, c.cls) || {}).id || n));
      let best = null, top = 0;
      for (const r of w.raids) {
        if (+r.size !== size || !r.roster.length || (r.logSkip || []).includes(rep.code)) continue;
        const score = r.roster.filter(e => ids.has(e.p)).length / Math.max(ids.size, r.roster.length);
        if (score > top) { top = score; best = r; }
      }
      if (best && top >= 0.4) mine.set(best, [...(mine.get(best) || []), rep]);
    }
  }
  for (const [r, reps] of mine) {
    // En log, der er sat ind i hånden, bliver: findes den på Raid Lab, lægges den sammen med de andre
    for (const code of logCodes(r.log)) if (!reps.some(x => x.code === code)) {
      const rep = LAB.reports.find(x => x.code === code && labKills(x, +r.size).length);
      if (rep) reps.push(rep);
    }
    if (r.log && !r.log.parts && !reps.some(x => x.code === r.log.code) && r.log.kills.length) continue;
    const log = buildLabLog(reps, +r.size);
    if (r.log && logSig(r.log) === logSig(log)) continue;
    r.log = log;
    added.push(`${r.name} (${log.kills.length} boss${log.kills.length === 1 ? '' : 'es'})`);
  }
  return added;
}
async function syncLab(manualWid) {
  await loadLab(!!manualWid);
  const weeks = manualWid ? [manualWid] : Array.from({ length: LAB_WEEKS }, (_, i) => addDays(resetOf(today()), -7 * i));
  const done = weeks.map(wid => [wid, applyLabLogs(wid)]).filter(([, a]) => a.length);
  if (done.length) commit('Warcraft Logs from Raid Lab: ' + done.map(([wid, a]) => `${weekLabel(wid)} – ${a.join(', ')}`).join(' · '));
  return done.flatMap(([, a]) => a);
}
function maybeSyncLab() {
  if (UI.tab !== 'week' && UI.tab !== 'attendance') return;
  let cloudOk = true; try { cloudOk = !CLOUD.enabled || CLOUD.ready; } catch (e) { cloudOk = false; }
  if (!cloudOk || document.hidden || UI.modal || LAB.busy || Date.now() - LAB.at < LOGF_EVERY) return;
  syncLab();
}
setInterval(maybeSyncLab, 5000);

// ---------- Find logs automatisk ----------
// To kilder: 1) guildens reports på Warcraft Logs (Settings → Warcraft Logs → guild page)
//            2) links i Discord-kanalen #logs (via Cloudflare Worker'en med en Discord-bot)
// Hver log sættes på raidet samme dag, hvis spillere i loggen passer bedst med (helst størrelsen af) raidets roster.
function parseGuildLink(text) {
  const s = String(text || '').trim();
  const host = (s.match(/((?:[a-z]+\.)?warcraftlogs\.com)/i) || [])[1];
  if (!host) return null;
  const h = host.toLowerCase().split('.').length > 2 ? host.toLowerCase() : 'www.' + host.toLowerCase();
  let m = s.match(/\/guild\/id\/(\d+)/i);
  if (m) return { host: h, id: +m[1] };
  m = s.match(/\/guild\/([a-z]{2,3})\/([^/?#]+)\/([^/?#]+)/i);
  if (m) return { host: h, region: m[1].toLowerCase(), server: decodeURIComponent(m[2]), name: decodeURIComponent(m[3]) };
  return null;
}
// Kandidat-reports for en uge: [{ host, code, from }]
async function logCandidates(wid) {
  const out = [], errs = [];
  const start = parseIso(wid).getTime(), end = parseIso(addDays(wid, 7)).getTime();
  const G = parseGuildLink(S.settings.wclGuild);
  if (G) {
    try {
      const args = G.id ? 'guildID:$id' : 'guildName:$name, guildServerSlug:$server, guildServerRegion:$region';
      const vars = G.id ? { id: G.id } : { name: G.name, server: G.server, region: G.region };
      const decl = G.id ? '$id:Int' : '$name:String,$server:String,$region:String';
      const d = await wclQuery(G.host, `query(${decl},$s:Float,$e:Float){ reportData { reports(${args}, startTime:$s, endTime:$e, limit:50) { data { code } } } }`,
        { ...vars, s: start, e: end });
      for (const r of (d.reportData.reports.data || [])) out.push({ host: G.host, code: r.code, from: 'Warcraft Logs guild' });
    } catch (e) { errs.push('Warcraft Logs guild: ' + e.message); }
  }
  const proxy = (S.settings.logsProxy || '').trim();
  if (proxy) {
    try {
      const u = new URL(proxy); u.pathname = u.pathname.replace(/\/?$/, '/logs').replace('//logs', '/logs');
      u.searchParams.set('after', String(start)); u.searchParams.set('before', String(end));
      const res = await fetch(u);
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'HTTP ' + res.status);
      for (const l of j.links || []) { const L = parseWclLink(l.url); if (L) out.push({ ...L, from: '#logs' }); }
    } catch (e) { errs.push('#logs: ' + e.message); }
  }
  const uniq = [...new Map(out.map(x => [x.code, x])).values()];
  return { list: uniq, errs };
}
// Hvilket raid passer en log til? Samme dag, og flest fælles spillere i forhold til den største af log og roster
function matchLogToRaid(w, date, names) {
  const set = new Set(names.map(n => (playerByLogName(n) || {}).id || n));
  let best = null, bestScore = 0;
  for (const r of w.raids) {
    if ((r.date !== date && r.cont !== date) || r.log) continue;
    const common = r.roster.filter(e => set.has(e.p)).length;
    const score = common / Math.max(set.size, r.roster.length || 1);
    if (score > bestScore) { bestScore = score; best = r; }
  }
  return bestScore >= 0.4 ? best : null;
}
async function findLogsWeek(wid, manual) {
  const w = S.weeks[wid];
  if (!w || LOGF.busy[wid]) return;
  if (!WCLR.id) { if (manual) toast('Needs the Warcraft Logs API key in Settings → Warcraft Logs'); return; }
  LOGF.busy[wid] = true; if (manual) render();
  const added = [], errs = [];
  try {
    const { list, errs: e1 } = await logCandidates(wid);
    errs.push(...e1);
    const used = new Set(w.raids.flatMap(r => [...logCodes(r.log), ...(r.logSkip || [])]).filter(Boolean));
    for (const c of list) {
      if (used.has(c.code) || LOGF.seen.has(c.code)) continue;
      try {
        const d = await wclQuery(c.host, `query($code:String){ reportData { report(code:$code) { startTime masterData { actors(type: "Player") { name } } } } }`, { code: c.code });
        const rep = d.reportData && d.reportData.report;
        if (!rep) { LOGF.seen.add(c.code); continue; }
        const date = isoDate(new Date(rep.startTime));
        const r = matchLogToRaid(w, date, rep.masterData.actors.map(a => a.name));
        if (!r) { LOGF.seen.add(c.code); continue; } // ingen raid passer (fx en anden gruppe eller dag)
        r.log = await fetchRaidLog(`https://${c.host}/reports/${c.code}`);
        used.add(c.code);
        added.push(`${r.name} (${r.log.kills.length} boss${r.log.kills.length === 1 ? '' : 'es'}, from ${c.from})`);
      } catch (e) { errs.push(`${c.code}: ${e.message}`); }
    }
    LOGF.msg[wid] = errs.length ? errs[0] : '';
  } finally {
    LOGF.busy[wid] = false; LOGF.last[wid] = Date.now();
  }
  if (added.length) commit(`${weekLabel(wid)}: Warcraft Logs found automatically – ${added.join(', ')}`);
  else { render(); if (manual) toast(errs.length ? errs[0] : 'No new logs found for this week'); }
}
function maybeFindLogs() {
  if (UI.tab !== 'week' || document.hidden || !WCLR.id) return;
  if (!(S.settings.wclGuild || '').trim() && !(S.settings.logsProxy || '').trim()) return;
  let cloudOk = true; try { cloudOk = !CLOUD.enabled || CLOUD.ready; } catch (e) { cloudOk = false; }
  const wid = UI.weekId, w = S.weeks[wid];
  if (!cloudOk || !w || LOGF.busy[wid] || wid > today()) return;          // ugen er ikke begyndt
  if (!w.raids.some(r => !r.log && r.roster.length && r.date <= today())) return; // intet mangler en log
  if (Date.now() - (LOGF.last[wid] || 0) < LOGF_EVERY) return;
  findLogsWeek(wid, false);
}
setInterval(maybeFindLogs, 60000);
// Nederst på ugen: status for automatisk log-søgning
function logsSection(wid, w) {
  const src = ['Raid Lab', (S.settings.wclGuild || '').trim() && 'Warcraft Logs guild', (S.settings.logsProxy || '').trim() && '#logs in Discord'].filter(Boolean);
  const withLog = w.raids.filter(r => r.log).length;
  const t = Math.max(LOGF.last[wid] || 0, LAB.at), msg = LAB.msg || LOGF.msg[wid];
  const status = LOGF.busy[wid] ? 'Looking for logs…'
    : `Looks in ${src.join(' and ')} every 15 minutes while the page is open${t ? ` · last check ${new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}`;
  return `<section class="card discord-send">
    <div class="row">
      <h3 style="margin:0">Warcraft Logs</h3>
      <span class="small muted">${withLog}/${w.raids.length} raids have a log · ${status}${msg ? ` · <span style="color:var(--warn)">${esc(msg)}</span>` : ''}</span>
      <span class="spacer"></span>
      <button class="btn" data-act="findLogs" ${LOGF.busy[wid] ? 'disabled' : ''} title="Find this week's logs now and put each one on the raid it belongs to">🔎 Find logs now</button>
    </div>
  </section>`;
}
ACT.findLogs = async () => {
  const wid = UI.wid, got = await syncLab(wid);
  if (got.length) return toast('Logs added: ' + got.join(', '));
  if (WCLR.id && ((S.settings.wclGuild || '').trim() || (S.settings.logsProxy || '').trim())) return findLogsWeek(wid, true);
  render(); toast(LAB.msg || 'No new logs found for this week');
};
ACT.goLogsSettings = () => {
  UI.tab = 'settings'; history.replaceState(null, '', '#settings'); render();
  const el = document.querySelector('[data-f="wclGuild"]');
  if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
};
function logsCard() {
  const st = S.settings;
  const g = parseGuildLink(st.wclGuild);
  return `<div class="card">
    <h3 style="margin-bottom:6px">Warcraft Logs</h3>
    <p class="small muted" style="margin:0 0 10px">The page gets the guild's logs from Raid Lab by itself (updated about every hour) and puts each log on the raid of the same size that has the most players from the log, also when the raid continued on another day. The fields below are extra sources, only needed for logs Raid Lab does not have.</p>
    <div class="kv">
      <label>Guild page</label><span><input type="text" value="${esc(st.wclGuild || '')}" data-chg="setting" data-f="wclGuild" placeholder="https://…warcraftlogs.com/guild/id/…" style="min-width:320px">
        <span class="small ${g ? '' : 'muted'}">${g ? '✓ guild found' : (st.wclGuild ? 'not a guild link' : "Topform's guild page on Warcraft Logs. Logs must be uploaded with the guild Topform chosen.")}</span></span>
      <label>#logs address</label><span><input type="text" value="${esc(st.logsProxy || '')}" data-chg="setting" data-f="logsProxy" placeholder="https://topform-raidhelper.….workers.dev" style="min-width:320px">
        <span class="small muted">the Cloudflare Worker with the Discord bot that reads the #logs channel (see the To-do tab)</span></span>
      <label>API key</label><span>
        <input type="text" id="wcl-id" autocomplete="off" placeholder="Client ID" style="min-width:200px">
        <input type="password" id="wcl-secret" autocomplete="new-password" placeholder="Client secret" style="min-width:200px">
        <button class="btn small" data-act="saveWclKey">Save key</button>
        ${WCLR.id ? '<button class="btn small ghost" data-act="removeWclKey">Remove</button>' : ''}
        <span class="small ${WCLR.id ? '' : 'muted'}">${WCLR.id ? '✓ key saved' : 'Needed for bosses, points and parses. Create a client at warcraftlogs.com/api/clients (any name, redirect URL e.g. https://niko6778.github.io).'}</span></span>
    </div>
  </div>`;
}
// Warcraft Logs-nøglen gemmes i den fælles database under /wcl (kun raid leaders kan læse den), ellers kun i denne browser
ACT.saveWclKey = async () => {
  const id = ($('wcl-id').value || '').trim(), secret = ($('wcl-secret').value || '').trim();
  if (!id || !secret) return toast('Fill in both Client ID and Client secret from warcraftlogs.com/api/clients');
  const key = { clientId: id, clientSecret: secret };
  if (CLOUD.enabled && CLOUD.user) {
    try { await firebase.database().ref('wcl').set(key); WCLR.id = id; WCLR.secret = secret; WCLR.keyState = 'ok'; WCLR.token = null; render(); return toast('Warcraft Logs key saved for all raid leaders'); }
    catch (e) { /* fx regler der ikke tillader /wcl – gem i browseren i stedet */ }
  }
  try { localStorage.setItem('wcl.key', JSON.stringify({ id, secret })); } catch (e) { /* ignorer */ }
  WCLR.id = id; WCLR.secret = secret; WCLR.keyState = 'ok'; WCLR.token = null; render();
  toast(CLOUD.enabled && CLOUD.user ? 'Could not save the key in the shared database, so it is saved in this browser only' : 'Warcraft Logs key saved in this browser');
};
ACT.removeWclKey = async () => {
  if (!(await ask('Remove the Warcraft Logs API key?', 'Remove', true))) return;
  if (CLOUD.enabled && CLOUD.user) { try { await firebase.database().ref('wcl').remove(); } catch (e) { /* ignorer */ } }
  try { localStorage.removeItem('wcl.key'); } catch (e) { /* ignorer */ }
  WCLR.id = ''; WCLR.secret = ''; WCLR.keyState = 'none'; WCLR.token = null; render();
};

// Tema
(function initTheme() {
  let t = null;
  try { t = localStorage.getItem('raidroster.theme'); } catch (e) { /* ignorer */ }
  document.documentElement.dataset.theme = t || 'dark';
})();

render();
startCloud();
if (!CLOUD.enabled) loadWclKey();
