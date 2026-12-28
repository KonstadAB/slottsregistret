'use strict';
// Små hjälpare som delas av mallarna.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => new Intl.NumberFormat('sv-SE').format(n);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// Bilder från Wikimedia Commons hämtas via sajtens egen adress (/img/..., se worker/index.js), så att besökaren
// bara pratar med slottsregistret.se. Standardbredder: 250, 500, 960, 1280.
// Slottets egen bild (img.own, uppladdad i kontot) finns i två storlekar: 800 och 2000 px.
function commonsImage(img, width) {
  if (img && img.own) return `/slottsbilder/${img.own}-${width <= 800 ? 's' : 'l'}.jpg`;
  if (!img || !img.path) return null;
  const name = img.path.split('/').pop();
  if (img.w && img.w <= width) return `/img/${img.path}`;
  return `/img/thumb/${img.path}/${width}px-${name}`;
}

// Kortar Wikipedia-inledningen till hela meningar, utan hänvisningsrader.
function wikiText(text, maxChars = 1100) {
  if (!text) return [];
  const paras = text.split(/\n+/).map(p => p.trim())
    .filter(p => p && !/^(denna artikel handlar om|den här artikeln handlar om|för andra|för .* se |se (även|också) |.{0,80}(omdirigerar|redirigerar) (hit|här)\b)/i.test(p));
  const out = []; let n = 0;
  for (const p of paras) {
    if (n >= maxChars) break;
    let t = p;
    if (n + t.length > maxChars) {
      const cut = t.slice(0, maxChars - n), end = cut.lastIndexOf('. ');
      t = end > 40 ? cut.slice(0, end + 1) : '';
      if (!t) break;
    }
    if (!/[.!?»”)]$/.test(t)) { const end = t.lastIndexOf('. '); t = end > 40 ? t.slice(0, end + 1) : t; }
    if (!/[.!?»”)…]$/.test(t)) continue;
    out.push(t); n += t.length;
  }
  return out;
}

const haversine = (a, b) => {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

// Var slottet ligger i förhållande till kommunens centralort, t.ex. "9 km sydväst om Norrköping" eller "i Kalmar".
// Orterna (data/orter.json) har mittpunkter från OpenStreetMap. Längre bort än 35 km säger vi bara kommunen.
// Besökarna söker "var ligger X" och korsordsfrågor som "slott 9 km sydväst om Norrköping" (Search Console 7 dec 2026).
const DIRS = ['norr', 'nordost', 'öster', 'sydost', 'söder', 'sydväst', 'väster', 'nordväst'];
function bearing(a, b) {
  const r = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function placeOf(c, seats) {
  const s = c.lat != null && seats && seats[c.kommun];
  if (!s) return null;
  const town = { lat: s[1], lon: s[2] }, d = haversine(town, c);
  // Storstäderna räknas som "i Stockholm" inom hela kommunen; annars inom två km från mitten.
  if (d <= 2.5 || (s[3] >= 200000 && c.kommun === s[0])) return { town: s[0], in: true };
  if (d > 35) return null;
  return { town: s[0], km: Math.round(d), dir: DIRS[Math.round(bearing(town, c) / 45) % 8] };
}
const placeText = p => p && (p.in ? `i ${p.town}` : `${p.km} km ${p.dir} om ${p.town}`);

// "Malmö" -> "Malmö kommun", "Lund" -> "Lunds kommun"
function kommunLabel(k) {
  if (!k) return '';
  if (k === 'Gotland') return 'Region Gotland';
  if (k === 'Kalmar') return 'Kalmar kommun';
  return /[aeiouyåäösxz]$/i.test(k) ? `${k} kommun` : `${k}s kommun`;
}

// Fotografens namn från Commons utan engelska standardfraser, användarsidor och länkar.
function cleanArtist(s) {
  let a = String(s || '').replace(/\s+/g, ' ').trim();
  if (!a) return '';
  if (/^unknown author/i.test(a)) return 'Okänd fotograf';
  if (/^Swedish National Heritage Board/i.test(a)) return 'Riksantikvarieämbetet';
  a = a.replace(/^No machine-readable author provided\. (.+?) assumed.*$/i, '$1')
    .replace(/^The original uploader was (.+?) at .*$/i, '$1')
    .replace(/^This image was produced by me, ([^(.,]+).*$/i, '$1')
    .replace(/^This photo \(C\)\s*/i, '')
    .replace(/^.*\bPhoto: /i, '')
    .replace(/, a friend of .*$/i, '')
    .replace(/^User:?\s*/i, '').replace(/ on [a-z]+\.wikipedia$/i, '')
    .replace(/\s*\(talk\).*$/i, '').replace(/\s*\d{1,2}:\d{2}, \d{1,2} \w+ \d{4} \(UTC\)/, '')
    .replace(/https?:\/\/\S+/g, '').replace(/~commonswiki/g, '')
    .replace(/[\s.]+$/, '').trim();
  return a;
}

module.exports = { esc, nf, pct, commonsImage, wikiText, haversine, kommunLabel, cleanArtist, placeOf, placeText };
