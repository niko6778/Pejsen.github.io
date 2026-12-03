// Topform Roster – Raid-Helper event list (Cloudflare Worker)
//
// Raid-Helper only gives the list of a server's events with the server's API key in a header,
// and it does not allow that from a web page. This small Worker holds the key and returns only
// the id, title, time and channel of the events, so the roster page can find new events by itself.
//
// Setup (Cloudflare dashboard → Workers & Pages → Create → Worker):
//   1. Paste this file as the Worker code and Deploy.
//   2. Settings → Variables and Secrets → add:
//        SERVER_ID  (Text)    your Discord server ID
//        RH_KEY     (Secret)  the key shown by /apikey in Discord (Raid-Helper)
//   3. Copy the Worker address (https://….workers.dev) into Settings → Raid-Helper → Event list address.
//
// The API key never reaches the browser and is not in this repository.

const ALLOWED_ORIGINS = ['https://niko6778.github.io', 'http://localhost:8765'];

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
      'Content-Type': 'application/json',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return new Response('{"error":"GET only"}', { status: 405, headers: cors });
    if (!env.SERVER_ID || !env.RH_KEY) return new Response('{"error":"SERVER_ID or RH_KEY is missing in the Worker settings"}', { status: 500, headers: cors });

    const url = new URL(request.url);
    const num = k => (/^\d{1,21}$/.test(url.searchParams.get(k) || '') ? url.searchParams.get(k) : '');
    const headers = { Authorization: env.RH_KEY };
    if (num('start')) headers.StartTimeFilter = num('start');
    if (num('end')) headers.EndTimeFilter = num('end');
    if (num('channel')) headers.ChannelFilter = num('channel');

    const res = await fetch(`https://raid-helper.xyz/api/v4/servers/${env.SERVER_ID}/events`, { headers });
    let data = {};
    try { data = await res.json(); } catch (e) { /* tomt svar */ }
    if (!res.ok) return new Response(JSON.stringify({ error: data.reason || `Raid-Helper HTTP ${res.status}` }), { status: res.status, headers: cors });
    const events = (data.postedEvents || []).map(e => ({
      id: String(e.id),
      title: e.title || e.displayTitle || '',
      startTime: e.startTime,
      channelId: e.channelId,
    }));
    return new Response(JSON.stringify({ events }), { headers: cors });
  },
};
