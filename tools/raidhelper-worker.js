// Topform Roster – Raid-Helper event list + #logs reader (Cloudflare Worker)
//
// 1) Raid-Helper only gives the list of a server's events with the server's API key in a header,
//    and it does not allow that from a web page. This Worker holds the key and returns only
//    the id, title, time and channel of the events, so the roster page can find new events by itself.
// 2) /logs reads the Discord channel #logs with a Discord bot and returns the Warcraft Logs report
//    links posted there, so the roster page can put each log on the right raid by itself.
//
// Setup (Cloudflare dashboard → Workers & Pages → Create → Worker):
//   1. Paste this file as the Worker code and Deploy.
//   2. Settings → Variables and Secrets → add:
//        SERVER_ID        (Text)    your Discord server ID
//        RH_KEY           (Secret)  the key shown by /apikey in Discord (Raid-Helper)
//        LOGS_CHANNEL_ID  (Text)    the ID of the #logs channel (right-click #logs → Copy Channel ID)
//        DISCORD_BOT      (Secret)  the token of your Discord bot (Developer Portal → Bot → Reset Token)
//      The bot must be invited to the server, may read #logs (View Channel + Read Message History),
//      and needs "Message Content Intent" turned on (Developer Portal → Bot).
//   3. Copy the Worker address (https://….workers.dev) into Settings → Raid-Helper → Event list address
//      and into Settings → Warcraft Logs → #logs address.
//
// 3) Every Thursday at 22:20 (Danish time), after the raid, it creates BOTH next signups:
//    the coming Monday in #raid-mandag (4 days later) and next Thursday in #raid-torsdag
//    (7 days later). Each copies title, description, template, leader and time from the latest
//    event on that weekday, and is skipped if a signup for that day already exists.
//    Setup: Worker → Settings → Triggers → Cron Triggers → Add →  20 20,21 * * THU
//    (if an older  20 20,21 * * MON,THU  trigger is there, change it to THU only – Monday no longer posts)
//    (Cloudflare runs in UTC; the Worker itself checks that it is 22:20 in Denmark.)
//    Optional variables: TORSDAG_CHANNEL_ID / MANDAG_CHANNEL_ID (otherwise the channels are
//    found by name with the Discord bot), LEADER_ID (used if no earlier event exists).
//    Test without creating anything: open  https://…workers.dev/signup?day=thu  (or day=mon).
//
// The keys never reach the browser and are not in this repository.

const TZ = 'Europe/Copenhagen';
const RAIDS = [
  { day: 'Thu', key: 'thu', channelName: 'raid-torsdag', env: 'TORSDAG_CHANNEL_ID', title: 'Torsdag raid', time: '19:45' },
  { day: 'Mon', key: 'mon', channelName: 'raid-mandag', env: 'MANDAG_CHANNEL_ID', title: 'Mandag Raid', time: '19:45' },
];
const RH_API = 'https://raid-helper.xyz/api/v4';

// Dansk tid som dele: weekday (Mon…), day, month, year, hour, minute
function dk(ms) {
  const p = {};
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  p.date = `${p.day}-${p.month}-${p.year}`; // Raid-Helpers format på serveren (DD-MM-YYYY)
  return p;
}

const clean = v => String(v || '').trim().replace(/^["']|["']$/g, '');

async function findChannel(env, raid) {
  if (/^\d{15,21}$/.test(clean(env[raid.env]))) return clean(env[raid.env]);
  if (!env.DISCORD_BOT) throw new Error(`${raid.env} is missing, and there is no DISCORD_BOT to look up #${raid.channelName}`);
  const token = clean(env.DISCORD_BOT).replace(/^Bot\s+/i, '');
  const res = await fetch(`https://discord.com/api/v10/guilds/${clean(env.SERVER_ID)}/channels`, { headers: { Authorization: 'Bot ' + token } });
  const list = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(list)) throw new Error(`Discord could not list the server's channels (HTTP ${res.status}). Set ${raid.env} in the Worker instead.`);
  // Kanalnavne kan have emojis eller tegn foran (f.eks. "📅┃raid-torsdag"), så sammenlign kun bogstaverne
  const norm = s => String(s || '').toLowerCase().replace(/[^a-zæøå0-9]/g, '');
  const texts = list.filter(c => c.type === 0 || c.type === 5);
  const ch = texts.find(c => norm(c.name) === norm(raid.channelName)) || texts.find(c => norm(c.name).includes(norm(raid.channelName)));
  if (!ch) throw new Error(`No channel called #${raid.channelName} that the bot can see (it sees ${texts.length} text channels). Give the bot View Channel on #${raid.channelName}, or set ${raid.env} in the Worker.`);
  return ch.id;
}

// Laver (eller viser, når dry=true) næste uges signup for raid
async function createSignup(env, raid, dry, nowMs = Date.now()) {
  if (!env.SERVER_ID || !env.RH_KEY) throw new Error('SERVER_ID or RH_KEY is missing in the Worker settings');
  const server = clean(env.SERVER_ID), key = clean(env.RH_KEY);
  const channel = await findChannel(env, raid);

  // Næste gang ugedagen kommer (i dag tæller ikke – i dag er raidet jo lige kørt)
  let target = null;
  for (let i = 1; i <= 7; i++) {
    const d = dk(nowMs + i * 86400000);
    if (d.weekday === raid.day) { target = d; break; }
  }

  const listRes = await fetch(`${RH_API}/servers/${server}/events`, { headers: { Authorization: key } });
  const listData = await listRes.json().catch(() => ({}));
  if (!listRes.ok) throw new Error(listData.reason || `Raid-Helper HTTP ${listRes.status}`);
  const events = (listData.postedEvents || []).map(e => ({ ...e, local: dk(e.startTime * 1000) }));

  const exists = events.find(e => e.local.date === target.date && (e.channelId === channel || (e.title || '').toLowerCase() === raid.title.toLowerCase()));
  if (exists) return { skipped: true, reason: `A signup for ${target.date} already exists: "${exists.title}"`, eventId: String(exists.id) };

  // Kopiér det seneste event på samme ugedag
  let src = null, full = null;
  // Kun events i raidets egen kanal (så fx et alt run samme ugedag ikke bliver kopieret); ellers alle
  const sameDay = events.filter(e => e.local.weekday === raid.day);
  const inChannel = sameDay.filter(e => String(e.channelId) === String(channel));
  for (const e of (inChannel.length ? inChannel : sameDay).sort((a, b) => b.startTime - a.startTime)) {
    const r = await fetch(`${RH_API}/events/${e.id}`);
    full = r.ok ? await r.json().catch(() => null) : null;
    if (full && full.leaderId) { src = e; break; }
    full = null;
  }
  const leaderId = (full && full.leaderId) || clean(env.LEADER_ID);
  if (!leaderId) throw new Error('No earlier event to copy the leader from; set LEADER_ID (your Discord user ID) in the Worker');
  const body = {
    leaderId,
    templateId: (full && full.templateId) || 'wowforever',
    date: target.date,
    time: (full && full.time) || raid.time,
    title: (full && full.title) || raid.title,
    description: (full && full.description) || '',
  };
  if (full && full.advancedSettings) body.advancedSettings = full.advancedSettings;
  if (dry) return { dryRun: true, channel, copiedFrom: src ? `${src.title} (${src.local.date})` : null, body: { ...body, advancedSettings: body.advancedSettings ? '(copied)' : undefined } };

  const post = b => fetch(`${RH_API}/servers/${server}/channels/${channel}/event`, {
    method: 'POST',
    headers: { Authorization: key, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(b),
  });
  let res = await post(body);
  if (!res.ok && body.advancedSettings) { // hvis de kopierede indstillinger afvises, så prøv uden
    const { advancedSettings, ...rest } = body;
    res = await post(rest);
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.reason || out.error || `Raid-Helper HTTP ${res.status}`);
  return { created: true, date: target.date, eventId: out.event && String(out.event.id) };
}

const ALLOWED_ORIGINS = ['https://niko6778.github.io', 'http://localhost:8765'];
const WCL_LINK = /https?:\/\/(?:[a-z]+\.)?warcraftlogs\.com\/reports\/[A-Za-z0-9]{14,20}/gi;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
      'Content-Type': 'application/json',
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: cors });
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return json({ error: 'GET only' }, 405);

    const url = new URL(request.url);
    const num = k => (/^\d{1,21}$/.test(url.searchParams.get(k) || '') ? url.searchParams.get(k) : '');

    // ----- #logs: Warcraft Logs links posted in the channel -----
    if (url.pathname.replace(/\/+$/, '').endsWith('/logs')) {
      if (!env.DISCORD_BOT || !env.LOGS_CHANNEL_ID) return json({ error: 'DISCORD_BOT or LOGS_CHANNEL_ID is missing in the Worker settings' }, 500);
      // Tålsom over for kopi-fejl: mellemrum, anførselstegn og et "Bot " foran tokenet
      const token = String(env.DISCORD_BOT).trim().replace(/^["']|["']$/g, '').replace(/^Bot\s+/i, '').trim();
      const channel = String(env.LOGS_CHANNEL_ID).trim().replace(/^["']|["']$/g, '');
      if (!/^\d{15,21}$/.test(channel)) return json({ error: 'LOGS_CHANNEL_ID is not a channel ID', hint: 'It must be only digits (right-click #logs → Copy Channel ID). Did DISCORD_BOT and LOGS_CHANNEL_ID get swapped?' }, 500);
      const after = +num('after') || 0, before = +num('before') || Date.now() + 86400000;
      const res = await fetch(`https://discord.com/api/v10/channels/${channel}/messages?limit=100`, {
        headers: { Authorization: 'Bot ' + token },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        // Kun formen på tokenet – aldrig selve tokenet
        const parts = token.split('.').length;
        const hint = res.status === 401
          ? `Discord does not accept DISCORD_BOT. It has ${token.length} characters and ${parts} part${parts === 1 ? '' : 's'}; a bot token has about 70 characters and 3 parts (two dots). Copy it from Developer Portal → Bot → Reset Token, not the Application ID, Public Key or Client Secret.`
          : res.status === 403 ? 'The bot may not read #logs: give it View Channel and Read Message History on #logs, and turn on Message Content Intent.'
          : res.status === 404 ? 'Discord cannot find that channel: copy the channel ID of #logs again, and check the bot is in the server.'
          : '';
        return json({ error: (data && data.message) || `Discord HTTP ${res.status}`, hint }, res.status);
      }
      const links = [];
      for (const m of data || []) {
        const at = Date.parse(m.timestamp);
        if (at < after || at > before) continue;
        const text = [m.content || '', ...(m.embeds || []).map(e => [e.url, e.title, e.description].join(' '))].join(' ');
        for (const u of text.match(WCL_LINK) || []) links.push({ url: u, at });
      }
      return json({ links });
    }

    // ----- Test of the weekly signup: shows what would be created, creates nothing -----
    if (url.pathname.replace(/\/+$/, '').endsWith('/signup')) {
      const raid = RAIDS.find(r => r.key === url.searchParams.get('day'));
      if (!raid) return json({ error: 'Use ?day=thu or ?day=mon' }, 400);
      try { return json(await createSignup(env, raid, true)); }
      catch (e) { return json({ error: e.message }, 500); }
    }

    // ----- Raid-Helper event list -----
    if (!env.SERVER_ID || !env.RH_KEY) return json({ error: 'SERVER_ID or RH_KEY is missing in the Worker settings' }, 500);
    const headers = { Authorization: env.RH_KEY };
    if (num('start')) headers.StartTimeFilter = num('start');
    if (num('end')) headers.EndTimeFilter = num('end');
    if (num('channel')) headers.ChannelFilter = num('channel');

    const res = await fetch(`https://raid-helper.xyz/api/v4/servers/${env.SERVER_ID}/events`, { headers });
    let data = {};
    try { data = await res.json(); } catch (e) { /* tomt svar */ }
    if (!res.ok) return json({ error: data.reason || `Raid-Helper HTTP ${res.status}` }, res.status);
    const events = (data.postedEvents || []).map(e => ({
      id: String(e.id),
      title: e.title || e.displayTitle || '',
      startTime: e.startTime,
      channelId: e.channelId,
    }));
    return json({ events });
  },

  // Cron: 20 20,21 * * THU (UTC) – kører kun torsdag kl. 22:20 dansk tid, og laver både mandagens og torsdagens signup
  async scheduled(event, env, ctx) {
    const at = event.scheduledTime || Date.now();
    const now = dk(at);
    if (now.hour !== '22' || now.weekday !== 'Thu') return;
    ctx.waitUntil((async () => {
      for (const raid of [RAIDS.find(r => r.key === 'mon'), RAIDS.find(r => r.key === 'thu')]) { // mandag først, så torsdag
        try { console.log('signup', raid.key, JSON.stringify(await createSignup(env, raid, false, at))); }
        catch (e) { console.log('signup failed', raid.key, e.message); }
      }
    })());
  },
};
