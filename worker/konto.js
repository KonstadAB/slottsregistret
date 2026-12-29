// Konton för slotten: /api/konto/… (inloggning, ansökan, slottets uppgifter, granskning) och /api/profiler.json.
//
// - Inloggning med engångslänk via e-post (bindningen EMAIL, Cloudflare Email Service), inga lösenord.
// - Ett slott söker om att få sköta sin sida (/konto/ansok/). Daniel godkänner i /konto/granska/ (administratörer i ADMIN_EMAILS).
// - Slottet skickar in sina uppgifter; de syns på sajten först när Daniel har godkänt dem.
// - /api/profiler.json visar de godkända uppgifterna (offentliga, de står ändå på sajten). Publiceringen hämtar dem
//   till data/slottsprofiler.json och bygger om sajten (.github/workflows/publicera.yml). Den startas härifrån direkt när
//   Daniel godkänner (hemligheten GITHUB_TOKEN), och en gång per dygn som reserv.
// - Bilder laddas upp en och en till R2 (bindningen IMAGES) och visas för andra först när Daniel har godkänt uppgifterna de
//   hör till. Vem som intygade rätten till bilden, och när, sparas i tabellen images.
// Databasen är D1 (bindningen DB, tabellerna i migrations/). Saknas bindningarna svarar allt "kommer snart".
import { EmailMessage } from 'cloudflare:email';
import { mime } from './forms.js';

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i;
const SLUG = /^[a-z0-9-]{2,80}$/;
const OFFERS = ['bo-pa-slott', 'spa', 'konferens', 'brollop-och-fest', 'restaurang-och-kafe', 'besok', 'park-och-tradgard'];
const DAY = 86400e3;
const COOKIE = 'konto';
const FROM = 'konto@slottsregistret.se';
const MAX_IMAGES = 12;     // på slottets sida
const MAX_STORED = 40;     // uppladdade per slott, även de som ännu inte har skickats in
const MAX_LINKS = 5;
// Slott som får visa bokningsknapp och e-post till gäster. Daniel 28 dec 2026: det ingår inte i gratiskontot, för då går
// gästerna förbi oss. Huvudnumret (växeln) får alla visa, så att ingen upplever att vi gör det svårt att nå slottet. Lägg till slottets slug här när det finns en överenskommelse.
const DIRECT = [];

const now = () => new Date().toISOString();
const rid = () => crypto.randomUUID().replace(/-/g, '');
const token = () => { const b = new Uint8Array(32); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };
async function sha(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (status, error) => json({ success: false, error }, status);
const clean = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const admins = env => String(env.ADMIN_EMAILS || '').toLowerCase().split(/[\s,]+/).filter(Boolean);

// Slotten (namn och slug) från den byggda sajten, så att bara riktiga slott går att välja.
let CASTLES;
async function castles(env, origin) {
  if (!CASTLES) {
    const r = await env.ASSETS.fetch(new Request(origin + '/data/konto-slott.json'));
    CASTLES = r.ok ? new Map((await r.json()).map(c => [c.slug, c])) : new Map();
  }
  return CASTLES;
}

async function session(request, env) {
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`));
  if (!m) return null;
  const row = await env.DB.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ? AND s.expires_at > ?`)
    .bind(await sha(m[1]), now()).first();
  if (!row) return null;
  row.admin = admins(env).includes(row.email);
  return row;
}

async function body(request) {
  const type = request.headers.get('content-type') || '';
  if (type.includes('application/json')) return request.json();
  return Object.fromEntries((await request.formData()).entries());
}

async function sendLink(env, url, user) {
  const t = token();
  await env.DB.prepare('INSERT INTO login_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha(t), user.id, new Date(Date.now() + 30 * 60e3).toISOString()).run();
  const link = `${url.origin}/api/konto/lank?t=${t}`;
  const text = `Hej${user.name ? ' ' + user.name.split(' ')[0] : ''}!\n\nKlicka på länken för att logga in på Slottsregistret.se:\n${link}\n\nLänken fungerar i 30 minuter och bara en gång. Har du inte bett om den kan du strunta i det här mejlet.\n\nVänliga hälsningar\nSlottsregistret.se\n`;
  await env.EMAIL.send({ from: { email: FROM, name: 'Slottsregistret.se' }, to: user.email, subject: 'Din inloggningslänk till Slottsregistret.se', text, replyTo: 'kontakt@slottsregistret.se' });
}

// Mejl till den som sköter ett slott: hälsning, styckena och avslutning. Daniel får inga sådana mejl till sig själv.
async function tellCastle(env, to, name, subject, paras) {
  if (!env.EMAIL || admins(env).includes(to)) return;
  const text = [`Hej${name ? ' ' + name.split(' ')[0] : ''}!`, ...paras.filter(Boolean), 'Har ni frågor är det bara att svara på det här mejlet.', 'Vänliga hälsningar\nSlottsregistret.se'].join('\n\n') + '\n';
  await env.EMAIL.send({ from: { email: FROM, name: 'Slottsregistret.se' }, to, subject, text, replyTo: 'kontakt@slottsregistret.se' });
}

// Startar publiceringen, så att det som just godkändes syns på sajten om några minuter. Hemligheten GITHUB_TOKEN får bara
// starta arbetsflöden i sajtens arkiv (Actions: write). Saknas den eller svarar GitHub fel kommer ändringen med i dygnets körning.
async function publish(env) {
  if (!env.GITHUB_TOKEN) return false;
  try {
    const r = await fetch('https://api.github.com/repos/KonstadAB/slottsregistret/actions/workflows/publicera.yml/dispatches', {
      method: 'POST', body: JSON.stringify({ ref: 'main' }), signal: AbortSignal.timeout(8000),
      headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'slottsregistret.se', 'x-github-api-version': '2022-11-28' },
    });
    if (!r.ok) console.log('Publiceringen startade inte:', r.status);
    return r.ok;
  } catch (e) { console.log('Publiceringen startade inte:', e.message); return false; }
}

// Meddelande till Daniel (samma väg som formulären).
async function tellAdmin(env, subject, text) {
  if (!env.MAIL || !env.MAIL_TO) return;
  const from = 'formular@slottsregistret.se';
  await env.MAIL.send(new EmailMessage(from, env.MAIL_TO, mime({ from: `Slottsregistret.se <${from}>`, to: env.MAIL_TO, subject, text })));
}

const link = v => { const s = clean(v, 400); return /^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/i.test(s) ? s : ''; };
// Tar bort spårningen (utm_…) som ofta följer med när man kopierar en länk.
function plainLink(v) {
  const s = link(v);
  if (!s || !/[?&]utm_/i.test(s)) return s;
  try { const u = new URL(s); for (const k of [...u.searchParams.keys()]) if (/^utm_/i.test(k)) u.searchParams.delete(k); return u.toString(); } catch { return s; }
}
const count = v => { const s = String(v ?? '').replace(/\s/g, ''); return /^\d{1,5}$/.test(s) && +s > 0 ? +s : null; };
const list = v => (Array.isArray(v) ? v : []);

function cleanProfile(d, direct) {
  return {
    text: clean(d.text, 3000),
    offers: [].concat(d.offers || []).map(String).filter(o => OFFERS.includes(o)),
    website: plainLink(d.website),
    booking: direct ? link(d.booking) : '',
    phone: clean(d.phone, 40).replace(/[^\d +()-]/g, ''),
    email: direct && EMAIL.test(clean(d.email, 200)) ? clean(d.email, 200).toLowerCase() : '',
    open: clean(d.open, 400),
    rooms: count(d.rooms), beds: count(d.beds), party: count(d.party), meeting: count(d.meeting),
    links: list(d.links).slice(0, MAX_LINKS).map(l => ({ label: clean(l && l.label, 80), url: plainLink(l && l.url) })).filter(l => l.label && l.url),
  };
}

// Bilderna i det som skickas in: bara bilder som är uppladdade för just det slottet. Måtten tas från databasen.
async function cleanImages(env, castle, sent) {
  const want = list(sent).slice(0, MAX_IMAGES).filter(i => i && IMAGE_ID.test(i.id));
  if (!want.length) return [];
  const { results } = await env.DB.prepare('SELECT id, w, h FROM images WHERE castle = ?').bind(castle).all();
  const have = new Map(results.map(r => [r.id, r]));
  const seen = new Set();
  return want.filter(i => have.has(i.id) && !seen.has(i.id) && seen.add(i.id))
    .map(i => ({ ...have.get(i.id), caption: clean(i.caption, 160), credit: clean(i.credit, 80) }));
}

// JPEG: kontrollerar filen och läser bredd och höjd ur den. Allt annat ger null.
export function jpegSize(b) {
  if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b[i + 5] << 8 | b[i + 6], w: b[i + 7] << 8 | b[i + 8] };
    i += 2 + (b[i + 2] << 8 | b[i + 3]);
  }
  return null;
}
const IMAGE_ID = /^[a-f0-9]{32}$/;
const fileOf = (id, size) => `${id}-${size}.jpg`;

// Tar bort bilder som inte längre används: borttagna från sidan för mer än tre dagar sedan (sidan byggs om varje natt),
// eller uppladdade för mer än 30 dagar sedan utan att skickas in.
async function sweepImages(env) {
  const ago = d => new Date(Date.now() - d * DAY).toISOString();
  const { results } = await env.DB.prepare(`SELECT id FROM images i WHERE ((status = 'gammal' AND decided_at < ?) OR (status = 'ny' AND created_at < ?))
    AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.castle = i.castle AND p.status IN ('pending', 'approved') AND instr(p.data, i.id) > 0) LIMIT 50`)
    .bind(ago(3), ago(30)).all();
  if (!results.length) return;
  await env.IMAGES.delete(results.flatMap(r => [fileOf(r.id, 'l'), fileOf(r.id, 's')]));
  await env.DB.batch(results.map(r => env.DB.prepare('DELETE FROM images WHERE id = ?').bind(r.id)));
}

// /slottsbilder/<id>-l.jpg (stor) och -s.jpg (liten). En bild som inte är godkänd visas bara för slottet självt och Daniel.
export async function handleBild(request, env, ctx) {
  const gone = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/slottsbilder\/([a-f0-9]{32})-([ls])\.jpg$/);
  if (!m || !env.DB || !env.IMAGES) return gone();
  const cache = caches.default, key = new Request(url.origin + url.pathname);
  const hit = await cache.match(key);
  if (hit) return hit;
  const row = await env.DB.prepare('SELECT castle, status FROM images WHERE id = ?').bind(m[1]).first();
  if (!row) return gone();
  const open = row.status !== 'ny';
  if (!open) {
    const me = await session(request, env);
    if (!me || (!me.admin && !(await mayEdit(env, me, row.castle)))) return gone();
  }
  const file = await env.IMAGES.get(fileOf(m[1], m[2]));
  if (!file) return gone();
  const res = new Response(file.body, { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff',
    'cache-control': open ? 'public, max-age=86400' : 'private, no-store' } });
  if (open && request.method === 'GET') ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
const mayEdit = (env, me, castle) => env.DB.prepare(`SELECT 1 FROM memberships WHERE user_id = ? AND castle = ? AND status = 'approved'`).bind(me.id, castle).first();

export async function handleKonto(request, env, ctx) {
  try { return await konto(request, env, ctx); }
  catch (e) { console.log('Konto-fel:', e.stack || e.message); return fail(500, 'server'); }
}

async function konto(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === '/api/profiler.json') return profilesExport(env);
  if (!env.DB) return fail(503, 'soon');
  // Bara anrop från sajten själv får ändra något.
  if (request.method === 'POST') {
    const origin = request.headers.get('origin');
    if (!origin || new URL(origin).host !== url.host) return fail(403, 'origin');
    if (env.FORM_LIMIT && path !== '/api/konto/bild') { // bilderna kommer många på en gång och har en egen gräns
      const { success } = await env.FORM_LIMIT.limit({ key: 'konto:' + (request.headers.get('cf-connecting-ip') || 'okänd') });
      if (!success) return fail(429, 'limit');
    }
  }
  const all = await castles(env, url.origin);

  // Ansökan om att få sköta ett slotts sida.
  if (path === '/api/konto/ansok' && request.method === 'POST') {
    const d = await body(request);
    if (String(d.webbplats || '').trim()) return json({ success: true }); // fällan för robotar
    const castle = clean(d.slott, 80), email = clean(d.epost, 200).toLowerCase(), name = clean(d.namn, 120);
    if (!SLUG.test(castle) || !all.has(castle)) return fail(400, 'castle');
    if (!EMAIL.test(email)) return fail(400, 'email');
    if (!name) return fail(400, 'required');
    let user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    if (!user) {
      user = { id: rid(), email, name, phone: clean(d.telefon, 40) };
      await env.DB.prepare('INSERT INTO users (id, email, name, phone, created_at) VALUES (?, ?, ?, ?, ?)').bind(user.id, email, name, user.phone, now()).run();
    }
    await env.DB.prepare(`INSERT INTO memberships (id, user_id, castle, role, message, created_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, castle) DO UPDATE SET role = excluded.role, message = excluded.message,
        status = CASE WHEN memberships.status = 'approved' THEN 'approved' ELSE 'pending' END`)
      .bind(rid(), user.id, castle, clean(d.roll, 120), clean(d.meddelande, 2000), now()).run();
    ctx.waitUntil(tellAdmin(env, `Ny ansökan om konto – ${all.get(castle).name}`,
      `${name} (${clean(d.roll, 120) || 'roll ej angiven'}) vill sköta sidan för ${all.get(castle).name}.\nE-post: ${email}\nTelefon: ${clean(d.telefon, 40) || '–'}\n\n${clean(d.meddelande, 2000)}\n\nGodkänn eller neka: ${url.origin}/konto/granska/\n`).catch(e => console.log(e.message)));
    return json({ success: true });
  }

  // Be om en inloggningslänk. Svaret är detsamma oavsett om adressen finns, så att ingen kan pröva sig fram.
  if (path === '/api/konto/logga-in' && request.method === 'POST') {
    const d = await body(request);
    const email = clean(d.epost, 200).toLowerCase();
    if (!EMAIL.test(email)) return fail(400, 'email');
    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    const ok = user && (admins(env).includes(email) ||
      await env.DB.prepare(`SELECT 1 FROM memberships WHERE user_id = ? AND status = 'approved'`).bind(user.id).first());
    if (ok && env.EMAIL) ctx.waitUntil(sendLink(env, url, user).catch(e => console.log('Inloggningslänken gick inte iväg:', e.code || '', e.message)));
    if (!user && admins(env).includes(email)) { // första inloggningen för en administratör
      const u = { id: rid(), email, name: '' };
      await env.DB.prepare('INSERT INTO users (id, email, name, created_at) VALUES (?, ?, ?, ?)').bind(u.id, email, '', now()).run();
      if (env.EMAIL) ctx.waitUntil(sendLink(env, url, u).catch(e => console.log(e.message)));
    }
    return json({ success: true });
  }

  // Länken i mejlet: loggar in och skickar vidare till kontot.
  if (path === '/api/konto/lank' && request.method === 'GET') {
    const t = url.searchParams.get('t') || '';
    if (!/^[a-f0-9]{64}$/.test(t)) return Response.redirect(url.origin + '/konto/?fel=lank', 303);
    const h = await sha(t);
    const row = await env.DB.prepare('SELECT * FROM login_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?').bind(h, now()).first();
    if (!row) return Response.redirect(url.origin + '/konto/?fel=lank', 303);
    const s = token();
    await env.DB.batch([
      env.DB.prepare('UPDATE login_tokens SET used_at = ? WHERE token_hash = ?').bind(now(), h),
      env.DB.prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha(s), row.user_id, now(), new Date(Date.now() + 30 * DAY).toISOString()),
      env.DB.prepare('UPDATE users SET last_login = ? WHERE id = ?').bind(now(), row.user_id),
    ]);
    return new Response(null, { status: 303, headers: {
      location: url.origin + '/konto/',
      'set-cookie': `${COOKIE}=${s}; Path=/; Max-Age=${30 * 86400}; HttpOnly; Secure; SameSite=Lax`,
      'cache-control': 'no-store',
    } });
  }

  const me = await session(request, env);
  if (path === '/api/konto/logga-ut' && request.method === 'POST') {
    const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`));
    if (m) await env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha(m[1])).run();
    return json({ success: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` });
  }
  if (!me) return fail(401, 'login');

  // Mitt konto: slotten jag sköter, med senaste inskickade och senaste godkända uppgifter.
  if (path === '/api/konto/jag' && request.method === 'GET') {
    const { results: ms } = await env.DB.prepare('SELECT castle, status FROM memberships WHERE user_id = ? ORDER BY created_at').bind(me.id).all();
    // Daniel kan öppna vilket slott som helst: /konto/?slott=vaxholms-kastell
    const extra = url.searchParams.get('slott');
    if (me.admin && all.has(extra) && !ms.some(m => m.castle === extra)) ms.push({ castle: extra, status: 'approved' });
    const out = [];
    for (const m of ms) {
      const c = all.get(m.castle) || { slug: m.castle, name: m.castle };
      const latest = await env.DB.prepare('SELECT data, status, note, created_at FROM profiles WHERE castle = ? ORDER BY created_at DESC LIMIT 1').bind(m.castle).first();
      const live = await env.DB.prepare(`SELECT data, decided_at FROM profiles WHERE castle = ? AND status = 'approved' ORDER BY decided_at DESC LIMIT 1`).bind(m.castle).first();
      out.push({ slug: c.slug, name: c.name, current: c, membership: m.status, direct: DIRECT.includes(c.slug),
        latest: latest && { ...latest, data: JSON.parse(latest.data) }, live: live && { ...live, data: JSON.parse(live.data) } });
    }
    return json({ success: true, user: { email: me.email, name: me.name, admin: me.admin }, castles: out, offers: OFFERS, max: { images: MAX_IMAGES, links: MAX_LINKS } });
  }

  // Ladda upp en bild (sidan har redan förminskat den och gjort en liten version). Den syns inte för andra än.
  if (path === '/api/konto/bild' && request.method === 'POST') {
    if (!env.IMAGES) return fail(503, 'server');
    if (env.IMAGE_LIMIT && !(await env.IMAGE_LIMIT.limit({ key: me.id })).success) return fail(429, 'limit');
    if (+(request.headers.get('content-length') || 0) > 6e6) return fail(413, 'big');
    const d = await request.formData();
    const castle = clean(d.get('slott'), 80), files = [d.get('stor'), d.get('liten')];
    if (!all.has(castle) || (!me.admin && !(await mayEdit(env, me, castle)))) return fail(403, 'castle');
    if (files.some(f => !f || typeof f === 'string')) return fail(400, 'image');
    if (files[0].size > 4e6 || files[1].size > 1e6) return fail(413, 'big');
    const [big, small] = await Promise.all(files.map(async f => new Uint8Array(await f.arrayBuffer())));
    const size = jpegSize(big), sm = jpegSize(small);
    if (!size || !sm || Math.max(size.w, size.h) > 2000 || Math.max(sm.w, sm.h) > 800) return fail(400, 'image');
    if (Math.max(size.w, size.h) < 800) return fail(400, 'small');
    ctx.waitUntil(sweepImages(env).catch(e => console.log('Bildstädning:', e.message)));
    const { n } = await env.DB.prepare(`SELECT COUNT(*) AS n FROM images WHERE castle = ? AND status <> 'gammal'`).bind(castle).first();
    if (n >= MAX_STORED) return fail(400, 'many');
    const id = rid(), meta = { httpMetadata: { contentType: 'image/jpeg' } };
    await Promise.all([env.IMAGES.put(fileOf(id, 'l'), big, meta), env.IMAGES.put(fileOf(id, 's'), small, meta)]);
    await env.DB.prepare('INSERT INTO images (id, castle, user_id, w, h, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, castle, me.id, size.w, size.h, big.length + small.length, now()).run();
    return json({ success: true, image: { id, ...size } });
  }

  // Skicka in slottets uppgifter (granskas innan de syns).
  if (path === '/api/konto/profil' && request.method === 'POST') {
    const d = await body(request);
    const castle = clean(d.slott, 80);
    if (!me.admin && !(await mayEdit(env, me, castle))) return fail(403, 'castle');
    const p = cleanProfile(d, DIRECT.includes(castle));
    p.images = await cleanImages(env, castle, d.images);
    if (p.images.length < list(d.images).length) return fail(400, 'images');
    if (p.images.length && d.rights !== true) return fail(400, 'rights');
    p.hero = p.images.length > 0 && d.hero === true;
    if (p.images.length) await env.DB.batch(p.images.map(i => env.DB.prepare('UPDATE images SET rights_at = ?, rights_by = ? WHERE id = ? AND rights_at IS NULL').bind(now(), me.email, i.id)));
    await env.DB.batch([
      env.DB.prepare(`UPDATE profiles SET status = 'replaced', decided_at = ? WHERE castle = ? AND status = 'pending'`).bind(now(), castle),
      env.DB.prepare('INSERT INTO profiles (id, castle, data, user_id, created_at) VALUES (?, ?, ?, ?, ?)').bind(rid(), castle, JSON.stringify(p), me.id, now()),
    ]);
    ctx.waitUntil(tellAdmin(env, `Nya uppgifter att granska – ${(all.get(castle) || {}).name || castle}`,
      `${me.name || me.email} har skickat in nya uppgifter för ${(all.get(castle) || {}).name || castle}.\n\nGranska: ${url.origin}/konto/granska/\n`).catch(e => console.log(e.message)));
    return json({ success: true });
  }

  // Granskning (bara administratörer).
  if (path.startsWith('/api/konto/granska')) {
    if (!me.admin) return fail(403, 'admin');
    if (request.method === 'GET') {
      const { results: ms } = await env.DB.prepare(`SELECT m.id, m.castle, m.role, m.message, m.created_at, u.name, u.email, u.phone
        FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.status = 'pending' ORDER BY m.created_at`).all();
      const { results: ps } = await env.DB.prepare(`SELECT p.id, p.castle, p.data, p.created_at, u.name, u.email
        FROM profiles p JOIN users u ON u.id = p.user_id WHERE p.status = 'pending' ORDER BY p.created_at`).all();
      return json({ success: true,
        memberships: ms.map(m => ({ ...m, castleName: (all.get(m.castle) || {}).name || m.castle })),
        profiles: ps.map(p => ({ ...p, data: JSON.parse(p.data), castleName: (all.get(p.castle) || {}).name || p.castle, current: all.get(p.castle) || null })) });
    }
    if (request.method === 'POST') {
      const d = await body(request);
      const yes = d.beslut === 'ja', id = clean(d.id, 40);
      if (d.typ === 'konto') {
        const m = await env.DB.prepare(`SELECT m.*, u.email, u.name FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.id = ?`).bind(id).first();
        if (!m) return fail(404, 'missing');
        await env.DB.prepare('UPDATE memberships SET status = ?, decided_at = ? WHERE id = ?').bind(yes ? 'approved' : 'rejected', now(), id).run();
        const castle = (all.get(m.castle) || {}).name || m.castle, note = clean(d.note, 500);
        // Nekas en ansökan utan kommentar skickas inget (t.ex. skräp).
        const mail = yes ? [`Ni kan nu sköta ${castle} på Slottsregistret.se`, [`Nu kan ni logga in och uppdatera uppgifterna om ${castle}: ${url.origin}/konto/`, 'Ange er e-postadress så får ni en inloggningslänk.', note]]
          : note && [`Er ansökan om ${castle} på Slottsregistret.se`, [`Vi kunde inte godkänna ansökan om att få sköta sidan om ${castle}.`, note]];
        if (mail) ctx.waitUntil(tellCastle(env, m.email, m.name, ...mail).catch(e => console.log('Mejlet till slottet gick inte iväg:', e.message)));
        return json({ success: true });
      }
      if (d.typ === 'profil') {
        const p = await env.DB.prepare('SELECT p.*, u.email, u.name FROM profiles p JOIN users u ON u.id = p.user_id WHERE p.id = ?').bind(id).first();
        if (!p) return fail(404, 'missing');
        if (p.status !== 'pending') return fail(409, 'stale'); // slottet har skickat in en nyare version
        // Daniel kan ändra i texterna (t.ex. ta bort ett telefonnummer) innan han godkänner.
        const data = JSON.parse(p.data), note = clean(d.note, 500), changed = [];
        if (yes) for (const [k, max, label] of [['text', 3000, 'Texten om slottet'], ['open', 400, 'Säsong och öppet']]) {
          if (typeof d[k] !== 'string' || clean(d[k], max) === (data[k] || '')) continue;
          data[k] = clean(d[k], max);
          changed.push(`${label} ${data[k] ? `lyder nu så här:\n\n${data[k]}` : 'har vi tagit bort.'}`);
        }
        // Slottet får alltid veta varför vi nekar eller ändrar något.
        if ((!yes || changed.length) && !note) return fail(400, 'note');
        const stmts = [env.DB.prepare('UPDATE profiles SET status = ?, note = ?, decided_at = ?, data = ? WHERE id = ?').bind(yes ? 'approved' : 'rejected', note, now(), JSON.stringify(data), id)];
        if (yes) stmts.unshift(env.DB.prepare(`UPDATE profiles SET status = 'replaced' WHERE castle = ? AND status = 'approved'`).bind(p.castle));
        if (yes) { // bilderna i den godkända versionen får visas, de som inte är med längre plockas bort
          const ids = JSON.stringify((data.images || []).map(i => i.id));
          stmts.push(env.DB.prepare(`UPDATE images SET status = 'gammal', decided_at = ? WHERE castle = ? AND status = 'godkand' AND id NOT IN (SELECT value FROM json_each(?))`).bind(now(), p.castle, ids),
            env.DB.prepare(`UPDATE images SET status = 'godkand', decided_at = ? WHERE castle = ? AND id IN (SELECT value FROM json_each(?))`).bind(now(), p.castle, ids));
        }
        await env.DB.batch(stmts);
        if (env.IMAGES) ctx.waitUntil(sweepImages(env).catch(e => console.log('Bildstädning:', e.message)));
        const live = yes && await publish(env), when = live ? 'om några minuter' : 'inom ett dygn';
        const castle = (all.get(p.castle) || {}).name || p.castle, page = `${url.origin}/slott/${p.castle}/`;
        const mail = !yes ? [`Ändringarna om ${castle} behöver justeras`, [`Tack för uppgifterna om ${castle}! Vi har tittat igenom dem, men kunde inte godkänna dem som de är.`, `Vår kommentar: ${note}`,
          `Det ni skrev finns kvar i formuläret. Logga in, justera och skicka in igen: ${url.origin}/konto/`]]
          : changed.length ? [`Uppgifterna om ${castle} är godkända, med en ändring`, [`Tack för uppgifterna om ${castle}! De är godkända och syns på sidan ${when}: ${page}`, `Vi har gjort en ändring. Vår kommentar: ${note}`, ...changed]]
          : [`Uppgifterna om ${castle} är godkända`, [`Tack för uppgifterna om ${castle}! De är godkända och syns på sidan ${when}: ${page}`, note && `Vår kommentar: ${note}`]];
        ctx.waitUntil(tellCastle(env, p.email, p.name, ...mail).catch(e => console.log('Mejlet till slottet gick inte iväg:', e.message)));
        return json({ success: true, live });
      }
      return fail(400, 'typ');
    }
  }
  return fail(404, 'missing');
}

// De godkända uppgifterna för alla slott, för publiceringen.
async function profilesExport(env) {
  if (!env.DB) return json({});
  const { results } = await env.DB.prepare(`SELECT castle, data, decided_at FROM profiles WHERE status = 'approved'`).all();
  const out = {};
  for (const r of results) out[r.castle] = { ...JSON.parse(r.data), approved: r.decided_at };
  return json(out, 200, { 'cache-control': 'public, max-age=60' });
}
