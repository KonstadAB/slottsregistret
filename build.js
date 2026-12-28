#!/usr/bin/env node
// Bygger hela sajten till dist/. Kör: node build.js  (Node 18+, inga paket behövs)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const T = require('./src/templates');
const { haversine } = require('./src/lib');

const ROOT = __dirname, OUT = path.join(ROOT, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site-data.json'), 'utf8'));

// Uppgifter som slotten själva har skickat in och som Daniel har godkänt (hämtas från /api/profiler.json vid publiceringen).
{
  const f = path.join(ROOT, 'data/slottsprofiler.json');
  const prof = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  const OFFERS = new Set(['bo-pa-slott', 'spa', 'konferens', 'brollop-och-fest', 'restaurang-och-kafe', 'besok', 'park-och-tradgard']);
  for (const c of data.castles) {
    const p = prof[c.slug];
    if (!p || typeof p !== 'object') continue;
    c.profile = { text: p.text || '', booking: p.booking || '', phone: p.phone || '', email: p.email || '', open: p.open || '', approved: p.approved || '',
      links: p.links || [], images: p.images || [], hero: !!p.hero };
    if (p.website) c.website = p.website;
    if (Array.isArray(p.offers)) c.offers = [...new Set([...c.offers.filter(o => !OFFERS.has(o)), ...p.offers.filter(o => OFFERS.has(o))])].sort();
  }
  for (const cat of data.categories) cat.total = data.castles.filter(c => c.offers.includes(cat.slug)).length;
}

// Antal gäster per slott, från slottens egna webbplatser (data/kapacitet.json, med källa och citat).
{
  const f = path.join(ROOT, 'data/kapacitet.json');
  const kap = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  for (const c of data.castles) if (kap[c.id]) c.capacity = kap[c.id];
}
// Rum, bäddar och "från"-priser, från slottens egna webbplatser (data/praktiskt.json, med källa och citat, kontrollerat 23 nov 2026).
{
  const f = path.join(ROOT, 'data/praktiskt.json');
  const pr = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  for (const c of data.castles) if (pr[c.id]) c.practical = pr[c.id];
}

// Antal rum, bäddar och gäster som slottet självt har skrivit i sitt konto går före det vi har läst på webbplatsen. Ett fält som
// slottet har tömt visas inte. Är talet detsamma behålls vår utförligare text (t.ex. "18 på slottet, 9 i slottsvillan").
{
  const f = path.join(ROOT, 'data/slottsprofiler.json');
  const prof = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  for (const c of data.castles) {
    const p = prof[c.slug];
    if (!p || !('rooms' in p)) continue;
    const pr = c.practical = { ...c.practical }, cap = c.capacity = { ...c.capacity };
    for (const [from, to, unit] of [['rooms', 'rum', 'rum'], ['beds', 'baddar', 'bäddar']]) {
      if (!p[from]) delete pr[to];
      else if (!pr[to] || pr[to].value !== p[from]) { pr[to] = { value: p[from], text: `${p[from]} ${p[from] === 1 && unit === 'bäddar' ? 'bädd' : unit}` }; pr.own = true; }
    }
    for (const [from, to] of [['party', 'fest'], ['meeting', 'konferens']]) {
      if (!p[from]) cap[to] = cap[to + 'Text'] = null;
      else if (cap[to] !== p[from]) { cap[to] = p[from]; cap[to + 'Text'] = `Upp till ${p[from]} gäster`; pr.own = true; }
    }
    if (!cap.fest && !cap.konferens && !cap.mingel) delete c.capacity;
    if (!Object.keys(pr).length) delete c.practical;
  }
}

// När erbjudandena senast kontrollerades mot slottets egen webbplats (data/erbjudanden.json). Visas på slottssidan.
{
  const f = path.join(ROOT, 'data/erbjudanden.json');
  const erb = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  for (const c of data.castles) if (erb[c.id] && erb[c.id].checked) c.checked = erb[c.id].checked;
}
// Faktarutan: "Öppet för besök" och "Används i dag" kommer från Wikidata och kan vara gamla. De verifierade erbjudandena
// (data/erbjudanden.json) vinner: ett slott som är hotell i dag ska inte stå som "Privat" (slottsägargranskningen 10 nov).
{
  const GUEST = ['bo-pa-slott', 'spa', 'restaurang-och-kafe', 'park-och-tradgard'], EVENT = ['brollop-och-fest', 'konferens'];
  const USE = [['bo-pa-slott', 'Hotell och boende'], ['restaurang-och-kafe', 'restaurang'], ['spa', 'spa'], ['konferens', 'konferens'], ['brollop-och-fest', 'bröllop och fest'], ['park-och-tradgard', 'park']];
  for (const c of data.castles) {
    const has = s => c.offers.includes(s);
    if (c.open === 'Nej') {
      if (has('besok') || GUEST.some(has)) c.open = 'Delvis';
      else if (EVENT.some(has)) c.open = 'Bokning';
    }
    if (/^(Privat|Kontor|Kommunkontor|Gods)/.test(c.use || '') && [...GUEST, ...EVENT].some(has)) {
      const parts = USE.filter(([s]) => has(s)).map(([, t]) => t).slice(0, 3);
      c.use = (parts[0] === 'Hotell och boende' ? parts : parts.map((t, i) => i ? t : t[0].toUpperCase() + t.slice(1))).join(', ');
    }
  }
}

// "Byggt": Wikidata anger ofta bara århundradet (1300 = någon gång på 1200- eller 1300-talet). Sådana årtal visas inte,
// utom där våra egna texter ger ett säkrare svar.
{
  const BUILT = { 'gunnebo-slott': '1784–1796', 'sofiero-slott': '1865', 'stjernsunds-slott': '1808', 'backaskog-slott': '1200-talet',
    'kulla-gunnarstorps-slott': '1500-talet och 1865–1872', 'skansen-kronan': '1687–1698', 'tosterups-slott': 'Troligen efter 1483',
    'halmstads-slott': '1609–1615', 'kalmar-slott': '1100-talet', graborg: '500-talet', 'nas-slottsruin': '1100-talet',
    'nykopingshus': '1100-talet', 'orebro-slott': '1300-talet', 'goksholms-slott': '1200-talet' };
  for (const c of data.castles) c.built = BUILT[c.id] || (c.inception && +c.inception > 900 && !/00$/.test(c.inception) ? c.inception : null);
}

// Vem som äger eller förvaltar slottet (data/fakta.json, ur våra egna texter) och var det ligger i förhållande till
// kommunens centralort (data/orter.json). Visas i faktarutan och i rubriken och beskrivningen i Google.
{
  const read = f => fs.existsSync(path.join(ROOT, f)) ? JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')) : {};
  const { placeOf } = require('./src/lib');
  const fakta = read('data/fakta.json'), owner = fakta.owner || {}, place = fakta.place || {}, seats = read('data/orter.json').seats || {};
  for (const c of data.castles) {
    if (owner[c.id]) c.owner = owner[c.id];
    c.place = place[c.id] ? (({ why, ...p }) => p)(place[c.id]) : placeOf(c, seats);
  }
}

// Fotografens namn från Commons kommer ibland som en hel mening på engelska ("No machine-readable author provided…").
{
  const { cleanArtist } = require('./src/lib');
  for (const c of data.castles) if (c.image) c.image.artist = cleanArtist(c.image.artist);
}

// Jul och nyår på slott (data/jul.json, från slottens egna webbplatser 1 dec 2026). Dagens datum styr vad som har varit.
const jul = fs.existsSync(path.join(ROOT, 'data/jul.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'data/jul.json'), 'utf8')) : null;
const S = {
  config, data, jul, today: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }),
  catBySlug: new Map(data.categories.map(c => [c.slug, c])),
  countyBySlug: new Map(data.counties.map(c => [c.slug, c])),
};
{ const n = new Map(); for (const c of data.castles) n.set(c.name, (n.get(c.name) || 0) + 1); S.dupNames = new Set([...n].filter(x => x[1] > 1).map(x => x[0])); }
const located = data.castles.filter(c => c.lat != null);
// Närliggande slott inom 60 km, närmast först (besökargranskningen 10 nov: "i närheten" ska betyda nära).
// Slott med rundtur syns ändå på sitt märke "Kliv in".
S.nearby = (c, n) => {
  if (c.lat == null) return [];
  const near = located.filter(o => o.id !== c.id).map(o => [haversine(c, o), o]).filter(x => x[0] < 60);
  return near.sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
};
// Startsidans urval: slott med rundtur, helst inbäddningsbar, med bild och hög prioritet; högst två per län.
// Först de som visar slottet inifrån bäst (granskade för hand), sedan övriga.
const FEATURE_FIRST = ['svaneholms-slott', 'granso-slott', 'drottningholms-slott', 'mauritzbergs-slott', 'bjarsjolagards-slott', 'trollenas-slott', 'osterbybruk-herrgard', 'kronovalls-slott', 'malmohus'];
S.featured = FEATURE_FIRST.map(id => data.castles.find(c => c.id === id)).filter(c => c && c.tours.length);
// Hela rader i rutnätet (fyra i bredd på dator, två på mobil), så att inget kort blir ensamt kvar.
const fullRows = list => list.length > 4 ? list.slice(0, list.length - list.length % 4) : list;
S.fullRows = fullRows;
S.featured = fullRows(S.featured);
{
  const per = {};
  const cand = data.castles.filter(c => c.tours.length && c.image)
    .sort((a, b) => (!!b.tours[0].embed - !!a.tours[0].embed) || (b.tours[0].kind === 'walk') - (a.tours[0].kind === 'walk') || a.prio - b.prio);
  for (const c of cand) { if (S.featured.length >= 8) break; if (S.featured.includes(c)) continue; if ((per[c.lan] = (per[c.lan] || 0) + 1) > 2) continue; S.featured.push(c); }
}

// ---- Tillgångar (allt under /assets/ får en innehållshash i adressen och cachas ett år) ----
const A = path.join(ROOT, 'src/assets'), LV = path.join(ROOT, 'src/vendor/leaflet');
const assets = new Map(), hashes = new Map();
const addAsset = (url, from) => assets.set(url, fs.readFileSync(from));
for (const f of fs.readdirSync(A)) if (/\.(js|svg|jpg|png|avif)$/.test(f)) addAsset(`/assets/${/\.(svg|jpg|png|avif)$/.test(f) ? 'img/' : ''}${f}`, path.join(A, f));
// Startsidans film: bilderna i src/assets/hero (skapas av tools/hero.py), med namn och fotograf i src/hero.json.
S.hero = fs.existsSync(path.join(ROOT, 'src/hero.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'src/hero.json'), 'utf8')) : [];
if (fs.existsSync(path.join(A, 'hero'))) for (const f of fs.readdirSync(path.join(A, 'hero'))) addAsset(`/assets/hero/${f}`, path.join(A, 'hero', f));
for (const f of fs.readdirSync(path.join(ROOT, 'src/fonts'))) addAsset(`/assets/fonts/${f}`, path.join(ROOT, 'src/fonts', f));
addAsset('/assets/vendor/leaflet.js', path.join(LV, 'leaflet.js'));
addAsset('/assets/vendor/leaflet.css', path.join(LV, 'leaflet.css'));
addAsset('/assets/vendor/LEAFLET-LICENSE.txt', path.join(LV, 'LICENSE'));
S.asset = url => {
  if (!assets.has(url)) throw new Error(`Okänd fil under /assets/: ${url}`);
  if (!hashes.has(url)) hashes.set(url, crypto.createHash('sha256').update(assets.get(url)).digest('hex').slice(0, 10));
  return `${url}?v=${hashes.get(url)}`;
};
// Kartbilden på startsidan: södra och mellersta Sverige med grannländerna (data/geo/norden.json, Natural Earth),
// slottens lägen ovanpå, guld för slott med rundtur.
{
  const [la0, la1, lo0, lo1] = [55.15, 61.3, 10.9, 19.6], W = 560, H = 420, k = Math.cos(58 * Math.PI / 180);
  const sx = W / ((lo1 - lo0) * k), sy = H / (la1 - la0), s = Math.min(sx, sy), ox = (W - (lo1 - lo0) * k * s) / 2;
  const px = (lon, lat) => [(ox + (lon - lo0) * k * s).toFixed(1), ((la1 - lat) * s).toFixed(1)];
  const geoFile = path.join(ROOT, 'data/geo/norden.json');
  const geo = fs.existsSync(geoFile) ? JSON.parse(fs.readFileSync(geoFile, 'utf8')) : {};
  const land = Object.entries(geo).map(([cc, rings]) => `<path d="${rings.map(r => 'M' + r.map(([x, y]) => px(x, y).join(',')).join('L') + 'Z').join('')}" fill="${cc === 'SWE' ? '#2A4A3E' : '#1C2F26'}" stroke="${cc === 'SWE' ? 'rgba(226,194,122,.45)' : 'rgba(226,194,122,.12)'}" stroke-width="${cc === 'SWE' ? 1 : .6}" stroke-linejoin="round"/>`).join('');
  const pts = located.filter(c => c.lat > la0 && c.lat < la1 && c.lon > lo0 && c.lon < lo1).sort((a, b) => a.tours.length - b.tours.length)
    .map(c => { const [x, y] = px(c.lon, c.lat);
      return c.tours.length ? `<circle cx="${x}" cy="${y}" r="9" fill="url(#glow)"/><circle cx="${x}" cy="${y}" r="4.6" fill="#E2C27A" stroke="#1A3128" stroke-width="1.2"/>` : `<circle cx="${x}" cy="${y}" r="2.6" fill="#9FB3A8" fill-opacity=".75"/>`; });
  assets.set('/assets/img/karta.svg', Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs><radialGradient id="glow"><stop offset="0" stop-color="#E2C27A" stop-opacity=".55"/><stop offset="1" stop-color="#E2C27A" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="#101D17"/>${land}${pts.join('')}</svg>`));
}
assets.set('/assets/style.css', Buffer.from(fs.readFileSync(path.join(A, 'style.css'), 'utf8').replace(/\/assets\/[\w./-]+\.(?:woff2|jpg|avif|png|svg)/g, S.asset)));

// ---- Skriv ----
fs.rmSync(OUT, { recursive: true, force: true });
const write = (rel, content) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content); };
const urls = [];
const page = (rel, html, loc, prio = 0.5) => { write(rel, html); if (loc) urls.push([loc, prio]); };

page('index.html', T.home(S), '/', 1.0);
page('karta/index.html', T.mapPage(S), '/karta/', 0.9);
page('virtuella-rundturer/index.html', T.tours(S), '/virtuella-rundturer/', 0.9);
page('lan/index.html', T.countiesIndex(S), '/lan/', 0.8);
for (const co of data.counties) page(`lan/${co.slug}/index.html`, T.county(S, co), T.countyURL(co), 0.8);
for (const cat of data.categories) {
  if (!cat.total) continue;
  page(`${cat.slug}/index.html`, T.category(S, cat), T.catURL(cat), 0.9);
  for (const co of data.counties) {
    const n = data.castles.filter(c => c.offers.includes(cat.slug) && c.lanSlug === co.slug).length;
    if (n) page(`${cat.slug}/${co.slug}/index.html`, T.category(S, cat, co), T.catURL(cat, co), n > 2 ? 0.7 : 0.5);
  }
}
for (const c of data.castles) page(`slott/${c.slug}/index.html`, T.castle(S, c), T.castleURL(c), c.tours.length ? 0.8 : 0.6);
page('guider/index.html', T.guidesIndex(S), '/guider/', 0.7);
for (const g of T.guides(S)) page(`guider/${g.slug}/index.html`, T.guide(S, g), g.path, 0.8);
page('om/index.html', T.about(S), '/om/', 0.5);
page('for-slott/index.html', T.forCastles(S), '/for-slott/', 0.6);
page('kontakt/index.html', T.contact(S), '/kontakt/', 0.3);
page('integritet/index.html', T.privacy(S), '/integritet/', 0.2);
write('tipsa/index.html', T.tip(S));
write('konto/index.html', T.account(S));
write('konto/ansok/index.html', T.accountApply(S));
write('konto/granska/index.html', T.accountReview(S));
// Slotten för kontona (worker/konto.js): bara namn, slug, län och det som står på sidan i dag.
write('data/konto-slott.json', JSON.stringify(data.castles.map(c => ({ slug: c.slug, name: c.name, lan: c.lan, offers: c.offers, website: c.website,
  rooms: c.practical?.rum?.value, beds: c.practical?.baddar?.value, party: c.capacity?.fest || undefined, meeting: c.capacity?.konferens || undefined }))));
write('tack/index.html', T.thanks(S));
write('sok/index.html', T.searchPage(S));
write('404.html', T.notFound(S));

// ---- Data för sök och karta ----
const r5 = x => Math.round(x * 1e5) / 1e5;
const thumb = c => c.image ? c.image.path : '';
write('data/slott.json', JSON.stringify({
  cats: data.categories.map(c => [c.slug, c.name, c.short]),
  counties: data.counties.map(c => [c.slug, c.name]),
  // [namn, slug, kommun, länsslug, typ, kategorier, rundtur (0/1), lat, lon, bild, bredd, andra namn]
  castles: data.castles.map(c => [c.name, c.slug, c.kommun, c.lanSlug, c.type, c.offers.join(' '), c.tours.length ? 1 : 0,
    c.lat != null ? r5(c.lat) : null, c.lon != null ? r5(c.lon) : null, thumb(c), c.image && c.image.w || 0, (c.alts || []).join(' ')]),
}));
for (const [url, buf] of assets) write(url.slice(1), buf);
write('favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="9" fill="#1F3A31"/><path d="M8 33V18l3.5-2.5V12h2.5v3.5L17.5 13V9h5v4l3.5 2.5V12h2.5v3.5L32 18v15" fill="none" stroke="#F3EBDB" stroke-width="2" stroke-linejoin="round"/><path d="M17 33v-6a3 3 0 0 1 6 0v6" fill="#C9A24E"/></svg>');

// ---- Sökmotorer ----
// E-postsignaturens bild på en fast adress (används i mejl, så den får ingen hash): https://slottsregistret.se/signatur/…
for (const f of fs.readdirSync(path.join(ROOT, 'src/signatur'))) write(`signatur/${f}`, fs.readFileSync(path.join(ROOT, 'src/signatur', f)));
// IndexNow (Bing, Yandex m.fl.): nyckelfilen visar att vi äger sajten; publicera.yml anmäler sidorna efter varje publicering.
write('ecfd97ed0b5d68350752b1ce21328549.txt', 'ecfd97ed0b5d68350752b1ce21328549');
// Söksidan har noindex i sidhuvudet, så den behöver inte spärras här (Google måste kunna läsa den för att se noindex).
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${config.domain}/sitemap.xml\n`);
write('.well-known/security.txt', `Contact: mailto:${config.contactEmail}\nExpires: ${new Date(Date.now() + 364 * 864e5).toISOString()}\nPreferred-Languages: sv, en\n`);
// Inget lastmod: bygget vet inte när en enskild sida senast ändrades, och dagens datum på alla adresser vid varje
// bygge gör att Google slutar lita på datumen (samma ändring som på svenskakyrkor.se 22 okt 2026).
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, p]) => `<url><loc>${config.domain}${u}</loc><priority>${p.toFixed(1)}</priority></url>`).join('\n')}\n</urlset>\n`);
write('_headers', ['/assets/*', '  Cache-Control: public, max-age=31536000, immutable', '/data/*', '  Cache-Control: public, max-age=3600', '/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin', '  Strict-Transport-Security: max-age=31536000', "  Content-Security-Policy: frame-ancestors 'self'"].join('\n') + '\n');

const count = fs.readdirSync(OUT, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).length;
console.log(`Klart: ${urls.length} sidor, ${count} filer. Slott ${data.castles.length}, med rundtur ${data.stats.withTour}. Utvalda: ${S.featured.map(c => c.name).join(', ') || '–'}`);
