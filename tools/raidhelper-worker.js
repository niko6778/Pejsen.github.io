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
// The keys never reach the browser and are not in this repository.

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
};
