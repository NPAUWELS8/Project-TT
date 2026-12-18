/** @OnlyCurrentDoc */
// RSVP back end for the wedding site: a Google Apps Script web app bound to the RSVP spreadsheet.
// The script can only touch THIS spreadsheet (@OnlyCurrentDoc above).
//
// Tabs (columns are found by their header name, so order doesn't matter; case doesn't matter):
//   Guests: code | names | max_people | ceremony | reception | dinner | party | role | compliment | message_niels | message_floor
//           ceremony..party: a checkbox, or x / yes / ja. compliment: optional personal message.
//           message_niels / message_floor: optional; shown in Niels's / Floor's speech bubble for this guest.
//   RSVPs:  timestamp | code | names | attending | people | diet | song | advice   (one row per invite)
//   Log:    created automatically; one row for every answer ever sent, so nothing is lost.
//
// Deploy: Deploy > New deployment > Web app, execute as Me, access Anyone.
// After edits: Deploy > Manage deployments > edit (pencil) > Version: New version > Deploy.
//   Never "New deployment" again: that gives a new URL and the site keeps calling the old one.
// Codes: menu Wedding > Generate missing codes (appears after reloading the spreadsheet).

const NOTIFY = 'changes';   // email to you: 'all' = every RSVP, 'changes' = only when someone changes an answer, 'none'

const GUEST_COLS = {
  code: ['code'], names: ['names', 'name'], max: ['max_people', 'max', 'people'],
  ceremony: ['ceremony'], reception: ['reception'], dinner: ['dinner'], party: ['party'],
  role: ['role'], compliment: ['compliment', 'message'],
  sayNiels: ['message_niels', 'message niels'], sayFloor: ['message_floor', 'message floor'],
};
const PARTS = [['ceremony', 'Ceremony'], ['reception', 'Reception'], ['dinner', 'Dinner'], ['party', 'Party']];
const RSVP_HEAD = ['timestamp', 'code', 'names', 'attending', 'people', 'diet', 'song', 'advice'];
const LOG_HEAD = ['timestamp', 'code', 'names', 'action', 'attending', 'people', 'diet', 'song', 'advice'];

const ss = () => SpreadsheetApp.getActiveSpreadsheet();
const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const norm = s => String(s || '').trim().toUpperCase().replace(/\s+/g, '');
const ticked = v => v === true || v === 1 || /^(x|yes|ja|y|true|1)$/i.test(String(v).trim());
// Plain text only: a leading = + - @ would make Sheets run it as a formula, so prefix an apostrophe.
const clip = s => { s = String(s || '').trim().slice(0, 500); return /^[=+\-@]/.test(s) ? "'" + s : s; };

function tab(name, head) {
  let sh = ss().getSheetByName(name);
  if (!sh) {
    if (!head) throw new Error('Missing tab: ' + name);
    sh = ss().insertSheet(name);
  }
  if (head && sh.getLastRow() === 0) sh.appendRow(head);
  const values = sh.getDataRange().getValues();
  const cols = values[0].map(h => String(h).trim().toLowerCase());
  return { sh, cols, rows: values.slice(1) };
}
const col = (cols, names) => cols.findIndex(h => names.includes(h));

function findGuest(code) {
  const t = tab('Guests'), c = {};
  for (const k in GUEST_COLS) c[k] = col(t.cols, GUEST_COLS[k]);
  if (c.code < 0) throw new Error('Guests tab needs a "code" column');
  const r = t.rows.find(r => norm(r[c.code]) === code);
  if (!r) return null;
  const get = k => (c[k] >= 0 ? r[c[k]] : '');
  const guest = {
    names: String(get('names') || 'Guest'),
    max: Math.max(1, Number(get('max')) || 1),
    parts: PARTS.filter(([k]) => ticked(get(k))).map(([, label]) => label),
    role: String(get('role') || ''),
  };
  const compliment = String(get('compliment') || '').trim();
  if (compliment) guest.compliment = compliment;   // only sent when you filled it in
  const sayNiels = String(get('sayNiels') || '').trim(), sayFloor = String(get('sayFloor') || '').trim();
  if (sayNiels || sayFloor) guest.says = { niels: sayNiels, floor: sayFloor };
  return guest;
}

function findRsvp(code) {
  const t = tab('RSVPs', RSVP_HEAD), cc = col(t.cols, ['code']);
  const i = t.rows.findIndex(r => norm(r[cc]) === code);
  if (i < 0) return { t, index: -1, rsvp: null };
  const r = t.rows[i], get = k => { const j = col(t.cols, [k]); return j >= 0 ? r[j] : ''; };
  const stamp = get('timestamp');
  return { t, index: i, rsvp: {
    attending: String(get('attending')) === 'yes' ? 'yes' : 'no',
    people: Number(get('people')) || 0,
    diet: String(get('diet') || '').replace(/^'/, ''),
    song: String(get('song') || '').replace(/^'/, ''),
    advice: String(get('advice') || '').replace(/^'/, ''),
    updated: stamp instanceof Date ? stamp.toISOString() : String(stamp || ''),
  } };
}

// Totals for the main screen: only two numbers, never names. Cached for 5 minutes; a new RSVP clears it.
function stats() {
  const cache = CacheService.getScriptCache(), hit = cache.get('stats');
  if (hit) return JSON.parse(hit);
  const t = tab('Guests'), n = col(t.cols, GUEST_COLS.names), m = col(t.cols, GUEST_COLS.max), c = col(t.cols, GUEST_COLS.code);
  const guests = t.rows.filter(r => String(r[n] || '').trim() && norm(r[c]));
  const codes = new Set(guests.map(r => norm(r[c])));
  const invited = guests.reduce((sum, r) => sum + Math.max(1, Number(r[m]) || 1), 0);
  const rs = tab('RSVPs', RSVP_HEAD), rc = col(rs.cols, ['code']), ra = col(rs.cols, ['attending']), rp = col(rs.cols, ['people']);
  const yes = rs.rows.filter(r => codes.has(norm(r[rc])) && String(r[ra]) === 'yes');
  const out = { invited, accepted: yes.reduce((sum, r) => sum + (Number(r[rp]) || 0), 0) };
  cache.put('stats', JSON.stringify(out), 300);
  return out;
}

// Site asks: "who is this code, and did they already answer?" (or ?stats=1 for the totals)
function doGet(e) {
  if (e && e.parameter && e.parameter.stats) return json(Object.assign({ ok: true }, stats()));
  const code = norm(e && e.parameter && e.parameter.code);
  const guest = code ? findGuest(code) : null;
  if (!guest) return json({ ok: false });
  return json({ ok: true, guest, rsvp: findRsvp(code).rsvp });
}

// Site sends an RSVP. One row per invite in RSVPs (updated on a new answer), plus a Log row every time.
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents);
    const code = norm(d.code);
    const guest = code ? findGuest(code) : null;
    if (!guest) return json({ ok: false, error: 'unknown code' });

    const attending = d.attending === 'yes' ? 'yes' : 'no';
    const entry = {
      timestamp: new Date(), code, names: clip(guest.names), attending,
      people: attending === 'yes' ? Math.max(1, Math.min(Number(d.people) || 1, guest.max)) : 0,
      diet: clip(d.diet), song: clip(d.song), advice: clip(d.advice),
    };

    const found = findRsvp(code), t = found.t, before = found.rsvp;
    const old = found.index >= 0 ? t.rows[found.index] : null;
    const row = t.cols.map((h, i) => (h in entry ? entry[h] : old ? old[i] : ''));
    if (old) t.sh.getRange(found.index + 2, 1, 1, row.length).setValues([row]);
    else t.sh.appendRow(row);

    CacheService.getScriptCache().remove('stats');   // totals on the main screen update right away
    const action = before ? 'changed' : 'new';
    const log = tab('Log', LOG_HEAD);
    log.sh.appendRow(log.cols.map(h => (h === 'action' ? action : h in entry ? entry[h] : '')));

    if (NOTIFY === 'all' || (NOTIFY === 'changes' && before)) notify(entry, before);
    return json({ ok: true, rsvp: Object.assign({}, entry, { timestamp: undefined, updated: entry.timestamp.toISOString() }) });
  } finally {
    lock.releaseLock();
  }
}

function notify(entry, before) {
  try {
    const line = r => `${r.attending === 'yes' ? 'Coming' : 'Not coming'}${r.attending === 'yes' ? ' with ' + r.people : ''}` +
      `${r.diet ? ' · diet: ' + r.diet : ''}${r.song ? ' · song: ' + r.song : ''}`;
    const subject = `RSVP ${before ? 'changed' : 'received'}: ${entry.names}`;
    const body = (before ? `Before: ${line(before)}\nNow:    ` : '') + line(entry) + (entry.advice ? `\n\nBest memory: ${entry.advice}` : '');
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), subject, body);
  } catch (err) {
    console.warn('RSVP email not sent: ' + err);   // never let an email problem block the RSVP
  }
}

/* ---------- spreadsheet menu: generate invite codes ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Wedding').addItem('Generate missing codes', 'generateCodes').addToUi();
}

// Fills an empty code cell for every guest row that has a name. Codes look like FN-7K2QX9:
// 6 characters without look-alikes (no 0/O, 1/I), about a billion combinations.
function generateCodes() {
  const t = tab('Guests'), c = col(t.cols, GUEST_COLS.code), n = col(t.cols, GUEST_COLS.names);
  if (c < 0) throw new Error('Guests tab needs a "code" column');
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const used = new Set(t.rows.map(r => norm(r[c])).filter(Boolean));
  let made = 0;
  t.rows.forEach((r, i) => {
    if (norm(r[c]) || !String(r[n] || '').trim()) return;
    let code;
    do { code = 'FN-' + Array.from({ length: 6 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); } while (used.has(code));
    used.add(code);
    t.sh.getRange(i + 2, c + 1).setValue(code);
    made++;
  });
  SpreadsheetApp.getUi().alert(made ? `${made} new code(s) added.` : 'Every guest already has a code.');
}
