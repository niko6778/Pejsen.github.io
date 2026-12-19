// ============================================================
// Læser eksport-tekst fra loot-addons og laver den om til ens rækker:
// { raw: navn, cls, item: id, name, date, time, type: ms|os|de, ext: unikt id fra addon'et, boss, note }
// Gargul: TMB, JSON, DFT og standard "Custom". RCLootCouncil: CSV, TSV, JSON og BisCouncil.
// ============================================================
const LootImport = (() => {
  const p2 = n => String(n).padStart(2, '0');
  const fromTs = ts => { const d = new Date(ts * 1000); return { date: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, time: `${p2(d.getHours())}:${p2(d.getMinutes())}` }; };

  // 2026-12-10, 2026/12/10, 10/12/26 (dag først, medmindre det ikke kan passe)
  function parseDate(s) {
    s = String(s || '').trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) return `${m[1]}-${p2(m[2])}-${p2(m[3])}`;
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (!m) return '';
    let [d, mo] = [+m[1], +m[2]];
    if (mo > 12) [d, mo] = [mo, d];
    return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${p2(mo)}-${p2(d)}`;
  }

  // CSV/TSV. Anførselstegn tæller kun, når de står først i feltet (så =HYPERLINK("…") i TSV går fri)
  function parseTable(text, sep) {
    const rows = []; let row = [], f = '', q = false, start = true;
    const endField = () => { row.push(f); f = ''; start = true; };
    const endRow = () => { endField(); if (row.some(x => x.trim())) rows.push(row); row = []; };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
      if (c === '"' && start) { q = true; start = false; continue; }
      if (c === sep) { endField(); continue; }
      if (c === '\n') { endRow(); continue; }
      if (c === '\r') continue;
      f += c; start = false;
    }
    if (f || row.length) endRow();
    return rows;
  }

  const typeOf = (response, offspec, isReason) => {
    const r = String(response || '');
    if (/disenchant|\bbank/i.test(r) && (isReason || /^\s*(disenchant|bank)/i.test(r))) return 'de';
    if (offspec === true || +offspec === 1 || /^true$/i.test(String(offspec))) return 'os';
    return /off.?spec|\bos\b|greed|transmog|minor/i.test(r) ? 'os' : 'ms';
  };

  // Ét objekt med addon'ets egne feltnavne → vores række
  function fromObject(o) {
    const g = {}; for (const k in o) g[k.trim().toLowerCase()] = o[k];
    const raw = String(g.player ?? g.character ?? g.awardedto ?? '').trim();
    const link = String(g.itemstring || g.itemlink || g.item || '');
    const item = +(g.itemid || (link.match(/item[:=](\d+)/) || [])[1] || 0);
    if (!raw || !item) return null;
    const id = g.id != null ? String(g.id).trim() : '';
    // RCLootCouncils id starter med unix-tid: "1536775847-4"
    const ts = +g.timestamp || +((id.match(/^(\d{10})-\d+$/) || [])[1] || 0);
    const when = ts ? fromTs(ts) : { date: parseDate(g.date || g.datetime), time: String(g.time || '').slice(0, 5) };
    const rc = g.response !== undefined;
    const ext = g.checksum ? 'g:' + g.checksum : id ? (rc ? 'rc:' : 'g:') + id : '';
    const nm = String(g.itemname || (String(g.item || link).match(/\[([^\]]+)\]/) || [])[1] || '');
    const de = /disenchanted|^\|+de\|+/i.test(raw);
    return {
      raw: de ? '' : raw, cls: String(g.class || '').trim(), item, name: nm, ...when,
      type: de ? 'de' : typeOf(g.response, g.offspec ?? g.os, String(g.isawardreason) === 'true'),
      ext, boss: String(g.boss || '').trim(), note: String(g.note || '').trim() === 'nil' ? '' : String(g.note || '').trim(),
    };
  }

  function parse(text) {
    text = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!text) return { rows: [], source: '', bad: 0 };
    let objs = null, source = '';
    if (/^[[{]\s*["{\]]/.test(text)) {
      let j; try { j = JSON.parse(text); } catch (e) { throw new Error('The JSON text is not complete. In the addon, click in the export field, press Ctrl+A and Ctrl+C, and paste again.'); }
      objs = Array.isArray(j) ? j : Object.values(j);
      source = objs[0] && objs[0].awardedTo !== undefined ? 'Gargul' : 'RCLootCouncil';
    } else {
      const head = text.split('\n')[0];
      if (/(^|[\t,;])(player|character)([\t,;]|$)/i.test(head) && /itemid/i.test(head)) {
        const sep = head.includes('\t') ? '\t' : head.includes(';') ? ';' : ',';
        const rows = parseTable(text, sep), cols = rows.shift().map(x => x.trim());
        objs = rows.map(r => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? ''])));
        source = /response/i.test(head) ? 'RCLootCouncil' : 'Gargul';
      }
    }
    let rows, bad = 0;
    if (objs) { rows = objs.map(fromObject); bad = rows.filter(r => !r).length; rows = rows.filter(Boolean); }
    else {
      source = 'Gargul'; rows = [];
      for (const line of text.split(/\r?\n/).map(x => x.trim()).filter(Boolean)) {
        // DFT: 10/12/2026;[278206];Navn     Custom/RRobin: 278206;2026-12-10 20:15;Navn
        let m = line.match(/^([\d/.-]{6,10});\[?(\d+)\]?;(.+)$/), r = null;
        if (m) r = { date: m[1], itemID: m[2], player: m[3] };
        else if ((m = line.match(/^(\d+)[;,]\s*(\d{4}-\d\d-\d\d)(?:[ T](\d\d:\d\d))?[;,]\s*(.+)$/))) r = { itemID: m[1], date: m[2], time: m[3], player: m[4] };
        const o = r && fromObject(r);
        if (o) rows.push(o); else bad++;
      }
    }
    return { rows, source, bad };
  }
  return { parse, parseDate };
})();
