'use strict';
// Sidmallarna. Varje funktion får sammanhanget S (se build.js) och returnerar en hel HTML-sida.
const { esc, nf, pct, commonsImage, wikiText, kommunLabel, haversine, placeText } = require('./lib');
const { categoryIngress, countyIngress } = require('./ingress');

const KIND = {
  walk: { label: 'Virtuell rundvandring', verb: 'Gå runt i slottet', lead: 'Gå från rum till rum och se dig omkring åt alla håll, i din egen takt.' },
  look: { label: 'Titta runt från en plats', verb: 'Titta runt', lead: 'Stå mitt i rummet och se dig omkring åt alla håll.' },
  view: { label: 'Se slottet inifrån', verb: 'Se slottet inifrån', lead: 'Se salarna inifrån, var du än är.' },
};
const castleURL = c => `/slott/${c.slug}/`;
const countyURL = co => `/lan/${co.slug}/`;
const catURL = (cat, co) => `/${cat.slug}/${co ? co.slug + '/' : ''}`;
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// Ikoner för erbjudandena (24×24, linjer).
const ICON = {
  'bo-pa-slott': '<path d="M4 20V10l8-5 8 5v10M9 20v-5h6v5"/>', spa: '<path d="M12 4c3 4 5 6.5 5 9a5 5 0 0 1-10 0c0-2.5 2-5 5-9Z"/>',
  konferens: '<path d="M4 6h16v10H4zM9 20h6M12 16v4"/>', 'brollop-och-fest': '<circle cx="9" cy="13" r="5"/><circle cx="15" cy="13" r="5"/>',
  'restaurang-och-kafe': '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M16 3c-2 2-2 6 0 8v10"/>', besok: '<path d="M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6"/>',
  'park-och-tradgard': '<path d="M12 21v-7M12 14c-4 0-6-3-6-6 3 0 6 2 6 6Zm0 0c4 0 6-3 6-6-3 0-6 2-6 6Z"/>',
};
const icon = slug => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[slug] || ''}</svg>`;
const TOUR_ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V11a6 6 0 0 1 12 0v10M3 21h18M12 15v2"/></svg>';

// ---------- Delar ----------
function layout(S, { title, description, path, body, image, jsonld, scripts = [], noindex = false, bodyClass = '', preload = '' }) {
  const c = S.config;
  const full = title ? `${title} | ${c.name}` : `${c.name} – ${c.tagline}`;
  const canonical = c.domain + path;
  const og = image ? (image.startsWith('http') ? image : c.domain + image) : c.domain + S.asset('/assets/img/og.jpg');
  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description || c.description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="robots" content="${noindex ? 'noindex' : 'max-image-preview:large'}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(c.name)}">
<meta property="og:title" content="${esc(title || c.name)}">
<meta property="og:description" content="${esc(description || c.description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(og)}">
<meta property="og:locale" content="sv_SE">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#1F3A31">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="${S.asset('/assets/fonts/fraunces-latin.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${S.asset('/assets/fonts/instrument-sans-latin.woff2')}" as="font" type="font/woff2" crossorigin>
${preload}
<link rel="stylesheet" href="${S.asset('/assets/style.css')}">
${[].concat(jsonld || []).map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body class="${bodyClass}">
<a class="skip" href="#innehall">Till innehållet</a>
${header(S, path)}
<main id="innehall">
${body}
</main>
${footer(S)}
<script src="${S.asset('/assets/app.js')}" defer></script>
${scripts.map(s => `<script src="${S.asset(s)}" defer></script>`).join('\n')}
${c.fathomSiteId ? `<script src="https://cdn.usefathom.com/script.js" data-site="${esc(c.fathomSiteId)}" defer></script>` : ''}
</body>
</html>`;
}

const LOGO = `<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 35V17l4-3v-4h3v4l4-3V7h6v4l4 3v-4h3v4l4 3v18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M16 35v-8a4 4 0 0 1 8 0v8" fill="currentColor" class="door"/></svg>`;

function header(S, path) {
  const nav = [['/karta/', 'Karta'], ['/virtuella-rundturer/', 'Rundturer'], ['/lan/', 'Län'], ['/bo-pa-slott/', 'Bo på slott'], ['/brollop-och-fest/', 'Bröllop'], ['/konferens/', 'Konferens'], ['/besok/', 'Besöka'], ['/guider/', 'Guider']];
  return `<header class="site-header">
  <div class="wrap hdr">
    <a class="logo" href="/" aria-label="${esc(S.config.name)}, till startsidan">${LOGO}<span>Slotts<b>registret</b></span></a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="huvudmeny"><span class="visually-hidden">Meny</span><span class="bars" aria-hidden="true"></span></button>
    <nav id="huvudmeny" class="nav" aria-label="Huvudmeny">
      ${nav.map(([u, t]) => `<a href="${u}"${path.startsWith(u) ? ' aria-current="page"' : ''}>${t}</a>`).join('')}
      <a class="nav-m nav-m-first" href="/spa/">Spa</a><a class="nav-m" href="/for-slott/">För slottsägare</a>
      <a class="nav-search" href="/sok/" aria-label="Sök"${path.startsWith('/sok/') ? ' aria-current="page"' : ''}><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><span class="nav-m-label">Sök</span></a>
    </nav>
  </div>
</header>`;
}

function footer(S) {
  const c = S.config;
  return `<footer class="site-footer">
  <div class="wrap ftr">
    <div>
      <a class="logo logo-light" href="/">${LOGO}<span>Slotts<b>registret</b></span></a>
      <p>${esc(c.tagline)}. Ett register över ${nf(S.data.stats.total)} slott, borgar och fästningar i hela Sverige.</p>
    </div>
    <div>
      <h2>Hitta</h2>
      <ul>${S.data.categories.map(cat => `<li><a href="${catURL(cat)}">${esc(cat.name)}</a></li>`).join('')}</ul>
    </div>
    <div>
      <h2>Län</h2>
      <ul class="cols">${S.data.counties.map(co => `<li><a href="${countyURL(co)}">${esc(co.name)}</a></li>`).join('')}</ul>
    </div>
    <div>
      <h2>Om</h2>
      <ul>
        <li><a href="/guider/">Guider</a></li>
        <li><a href="/om/">Om Slottsregistret</a></li>
        <li><a href="/for-slott/">För slott och slottsägare</a></li>
        <li><a href="/tipsa/">Tipsa om en rundtur eller ett fel</a></li>
        <li><a href="/kontakt/">Kontakt</a></li>
        <li><a href="/integritet/">Integritet</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap fine">Texterna om slotten är våra egna, med källorna angivna under varje text. Bilder från Wikimedia Commons visas med upphov och licens. Kartdata © OpenStreetMap.</div>
</footer>`;
}

// Brödsmulorna som strukturerad data, så att sökmotorerna kan visa sökvägen i träfflistan.
function crumbLd(S, items) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map(([u, t], i) => ({ '@type': 'ListItem', position: i + 1, name: t, item: S.config.domain + u })) };
}

function crumbs(items) {
  return `<nav class="crumbs" aria-label="Brödsmulor"><ol>${items.map(([u, t], i) => i < items.length - 1 ? `<li><a href="${u}">${esc(t)}</a></li>` : `<li aria-current="page">${esc(t)}</li>`).join('')}</ol></nav>`;
}

function card(S, c, opts = {}) {
  const img = commonsImage(c.image, 500);
  const offers = c.offers.map(o => S.catBySlug.get(o)).filter(x => x && x.kind === 'offer' && x.slug !== 'besok').slice(0, 3);
  const kind = c.tours.length ? (KIND[c.tours[0].kind] || KIND.view).label : '';
  return `<li class="card${c.tours.length ? ' has-tour' : ''}">
  <a href="${castleURL(c)}"${opts.ev ? ` data-ev="${esc(opts.ev)}"` : ''}>
    <span class="card-img">${img ? `<img src="${esc(img)}" alt="${esc(c.name)}" loading="lazy" decoding="async" width="500" height="375">` : '<span class="ph" aria-hidden="true"></span>'}${c.tours.length ? `<span class="lit" title="${esc(kind)}">${TOUR_ICON}Kliv in<span class="visually-hidden">: ${esc(kind)}</span></span>` : ''}</span>
    <span class="card-body">
      <small class="card-loc">${esc(c.kommun)}${opts.dist ? ` · ca ${opts.dist(c)} km` : opts.noCounty || c.kommun === c.lan ? '' : ` · ${esc(c.lan)}`}</small>
      <strong>${esc(c.name)}</strong>
      ${offers.length ? `<small class="card-offers">${offers.map(o => esc(o.short)).join(' · ')}</small>` : ''}
    </span>
  </a>
</li>`;
}

const cards = (S, list, opts) => `<ul class="cards">${list.map(c => card(S, c, opts)).join('')}</ul>`;

function coverage(n, total, label) {
  return n ? `<p class="coverage-text">${nf(n)} av ${nf(total)} ${esc(label)}.</p>` : '';
}

function searchBox(S, big = false) {
  return `<form class="search${big ? ' search-big' : ''}" action="/sok/" role="search">
  <label class="visually-hidden" for="q${big ? 'h' : ''}">Sök slott, ort, län eller vad du vill göra</label>
  <input id="q${big ? 'h' : ''}" name="q" type="search" autocomplete="off" placeholder="Sök slott, ort eller t.ex. ”bröllop Skåne”" data-short="Sök slott eller ”bröllop Skåne”" data-search>
  <button type="submit">Sök</button>
  <ul class="suggest" role="listbox" hidden></ul>
</form>`;
}

// Sorterar så att slott med rundtur kommer först, sedan prioritet och namn.
// VR Medias egna turer visas först bland slotten med rundtur (Daniel 6 okt).
const isVRM = c => c.tours.some(t => (t.credit || []).some(x => /VR Media/i.test(x)));
const byTour = (a, b) => (b.tours.length > 0) - (a.tours.length > 0) || isVRM(b) - isVRM(a) || a.prio - b.prio || a.name.localeCompare(b.name, 'sv');

// ---------- Sidor ----------
function home(S) {
  const d = S.data, st = d.stats;
  const offers = d.categories.filter(c => c.kind === 'offer');
  const types = d.categories.filter(c => c.kind === 'type');
  // En bild per erbjudande: utvalda slott som visar just det (TILE), annars ett slott med bild och hög prioritet.
  const TILE = { 'bo-pa-slott': 'hackeberga-slott', spa: 'nasby-slott', konferens: 'snogeholms-slott', 'brollop-och-fest': 'gunnebo-slott',
    'restaurang-och-kafe': 'svaneholms-slott', besok: 'gripsholms-slott', 'park-och-tradgard': 'sofiero-slott' };
  const used = new Set();
  const offerTiles = offers.filter(o => o.total).map(o => {
    const c = d.castles.find(c => c.id === TILE[o.slug] && c.image) || d.castles.filter(c => c.image && c.offers.includes(o.slug) && !used.has(c.id))
      .sort((a, b) => a.prio - b.prio || (b.tours.length > 0) - (a.tours.length > 0) || a.name.localeCompare(b.name, 'sv'))[0];
    if (c) used.add(c.id);
    return [o, c];
  });
  return layout(S, {
    path: '/', bodyClass: 'home', scripts: [...(S.hero.length ? ['/assets/hero.js'] : []), '/assets/form.js'],
    preload: S.hero.length ? `<link rel="preload" as="image" type="image/avif" imagesrcset="${S.asset(`/assets/hero/${S.hero[0].id}-1100.avif`)} 1100w, ${S.asset(`/assets/hero/${S.hero[0].id}-1920.avif`)} 1920w" imagesizes="100vw" fetchpriority="high">` : '',
    jsonld: { '@context': 'https://schema.org', '@type': 'WebSite', name: S.config.name, url: S.config.domain + '/',
      potentialAction: { '@type': 'SearchAction', target: S.config.domain + '/sok/?q={q}', 'query-input': 'required name=q' } },
    body: `
<section class="hero hero-film">
  ${S.hero.length ? `<div class="film" aria-hidden="true">${S.hero.map((h, i) => `<div class="slide${i === 0 ? ' on' : ''}" style="--dx:${['-2%', '2%', '-1.5%', '1.5%'][i % 4]};--dy:${['-1%', '1%', '1.5%', '-1.5%'][i % 4]}" data-name="${esc(h.name)}" data-href="/slott/${esc(h.id)}/" data-credit="${esc(h.credit)}"><picture><source type="image/avif" ${i === 0 ? 'srcset' : 'data-srcset'}="${S.asset(`/assets/hero/${h.id}-1100.avif`)} 1100w, ${S.asset(`/assets/hero/${h.id}-1920.avif`)} 1920w" sizes="100vw"><img ${i === 0 ? 'src' : 'data-src'}="${S.asset(`/assets/hero/${h.id}-1600.jpg`)}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></picture></div>`).join('')}</div>` : ''}
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="wrap hero-in">
    <p class="kicker kicker-gold"><span>${nf(st.total)} slott, borgar och fästningar</span></p>
    <h1>Sveriges slott –<br><em class="gold-text">och vägen in</em></h1>
    <p class="lead">Hitta slott att besöka, bo på, gifta dig eller ha konferens på. Och kliv in i dem redan nu: ${nf(st.withTour)} slott kan du gå runt i digitalt.</p>
    ${searchBox(S, true)}
    <ul class="quick">${offers.filter(o => o.total).map(o => `<li><a href="${catURL(o)}">${icon(o.slug)}${esc(o.short)}</a></li>`).join('')}</ul>
  </div>
  ${S.hero.length ? `<p class="film-caption"><a href="/slott/${esc(S.hero[0].id)}/">${esc(S.hero[0].name)}</a><small>${esc(S.hero[0].credit)}</small></p>` : ''}
</section>

${S.featured.length ? `<section class="band band-dark">
  <div class="wrap">
    <div class="sec-head">
      <div><p class="kicker kicker-gold"><span>Virtuella rundturer</span></p><h2>Kliv in i slottet</h2></div>
      <p>Virtuella rundturer där du går runt i salarna själv, i din egen takt – var du än är.</p>
    </div>
    ${cards(S, S.featured, { ev: 'Klick: slottskort (startsidan)' })}
    <p class="more"><a class="btn btn-light" href="/virtuella-rundturer/">Alla ${nf(st.withTour)} slott med rundtur</a></p>
  </div>
</section>` : ''}

${(() => { const g = guides(S).find(x => x.slug === 'jul-och-nyar-pa-slott'); return g ? `<section class="band band-tight jul-band">
  <div class="wrap jul-band-in">
    <div><p class="kicker">Säsong</p><h2><a href="${g.path}">${esc(g.h1)}</a></h2><p>${esc(g.description)}</p></div>
    <p><a class="btn btn-gold" href="${g.path}" data-ev="Klick: jul och nyår (startsidan)">Se julbord, julmarknader och nyår</a></p>
  </div>
</section>` : ''; })()}

<section class="band">
  <div class="wrap">
    <div class="sec-head"><div><p class="kicker">Upptäck</p><h2>Vad vill du göra?</h2></div><p>Bo en natt på ett slott, gift dig i en slottssal eller gå på upptäcktsfärd i en borgruin.</p></div>
    <ul class="photo-tiles">${offerTiles.map(([o, c]) => `<li><a href="${catURL(o)}">${c ? `<img src="${esc(commonsImage(c.image, 500))}" alt="" loading="lazy" decoding="async">` : ''}<span class="pt-in">${icon(o.slug)}<strong>${esc(o.name)}</strong><small>${nf(o.total)} slott</small></span></a></li>`).join('')}</ul>
    <ul class="pills">${types.map(t => `<li><a href="${catURL(t)}">${esc(t.name)} <small>${nf(t.total)}</small></a></li>`).join('')}</ul>
  </div>
</section>

${suggestForm(S, { heading: 'Planerar ni bröllop, fest eller konferens på slott?', page: '/',
  lead: 'Berätta vad ni har i tankarna, så letar vi fram slott som passar och svarar med förslag. Det kostar ingenting och ni binder er inte till något.' })}

<section class="band band-tight">
  <div class="wrap">
    <div class="sec-head"><div><p class="kicker">Guider</p><h2>Tips inför besöket, bröllopet eller konferensen</h2></div><p>Våra guider samlar slotten efter vad du vill göra och var du bor.</p></div>
    <ul class="pills guide-pills">${guides(S).map(g => `<li><a href="${g.path}">${esc(g.h1)}</a></li>`).join('')}<li><a href="/guider/">Alla guider</a></li></ul>
  </div>
</section>

<section class="band band-paper2">
  <div class="wrap">
    <div class="sec-head">
      <div><p class="kicker">Hela Sverige</p><h2>Län för län</h2></div>
      <p>Från Skånes borgar till Uppsalas kungsgårdar. Den gyllene linjen visar hur stor del av länets slott du kan kliva in i digitalt.</p>
    </div>
    <ol class="county-list">${[...d.counties].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'sv')).map(co => `<li><a href="${countyURL(co)}"><strong>${esc(co.name)}</strong><span class="mini"><span style="width:${pct(co.withTour, co.total)}%"></span></span><small>${nf(co.total)} slott${co.withTour ? `<span class="visually-hidden">, ${nf(co.withTour)} med rundtur</span>` : ''}</small></a></li>`).join('')}</ol>
  </div>
</section>

<section class="band">
  <div class="wrap split">
    <div>
      <h2>Alla slott på en karta</h2>
      <p>Guldmarkerade slott har en virtuell rundtur. Filtrera på vad du vill göra och se vad som finns nära dig.</p>
      <p><a class="btn" href="/karta/">Öppna kartan</a></p>
    </div>
    <a class="map-teaser" href="/karta/" aria-label="Öppna kartan"><img src="${S.asset('/assets/img/karta.svg')}" alt="" width="560" height="420" loading="lazy"></a>
  </div>
</section>`,
  });
}

// Beskrivning för sökmotorer: läge, vad man kan göra och början av texten om slottet, helst 120–160 tecken.
const DO = { 'bo-pa-slott': 'bo', 'brollop-och-fest': 'gifta dig eller ha fest', konferens: 'ha konferens', 'restaurang-och-kafe': 'äta och fika',
  spa: 'gå på spa', besok: 'besöka slottet', 'park-och-tradgard': 'promenera i parken' };
// Beskrivningen i Google: först var slottet ligger, sedan rundturen, vad man kan göra där (eller att det är privat) och vem
// som äger det. Det är vad folk söker på: "var ligger", "öppettider", "vem äger" (Search Console 7 dec 2026).
const TYPE_WORD = /(slott|borg|hus|herrgård|gård|fästning|ruin|kastell|torn|citadell|bruk|säteri|kloster|skans|fort|mur|paviljong|residens)/i;
const cap = s => s[0].toUpperCase() + s.slice(1);
// "besöka slottet", "besöka ruinen", "besöka fästningen" efter vilken sorts byggnad det är.
function visitWhat(c) {
  const t = c.type.split(/[/ ]/)[0].toLowerCase();
  if (/ruin$/.test(t)) return 'ruinen';
  if (/torn$/.test(t)) return 'tornet';
  if (/herrgård$/.test(t)) return 'herrgården';
  return { borg: 'borgen', fornborg: 'borgen', fästning: 'fästningen', stadsmur: 'muren', kungsgård: 'kungsgården', stenhus: 'stenhuset' }[t] || 'slottet';
}
function lanText(c, co) {
  if (c.lan === 'Gotland') return 'på Gotland';
  return ['Stockholm', 'Uppsala', 'Jönköping', 'Kalmar', 'Örebro'].includes(c.lan) && co ? `i ${co.full}` : `i ${c.lan}`;
}
function castleDesc(c, co, offerCats) {
  const p = c.place, where = p ? (p.in ? placeText(p) : `ca ${placeText(p)}`) : `i ${kommunLabel(c.kommun)}`;
  const type = c.type.split('/')[0].toLowerCase();
  const lan = ` ${lanText(c, co)}`;
  const parts = [TYPE_WORD.test(c.name) ? `${c.name} ligger ${where}${lan}.`
    : `${c.name} är ${/(slott|torn|hus|hotell)$/.test(type) ? 'ett' : 'en'} ${type} ${where}${lan}.`];
  if (c.tours.length) parts.push('Kliv in med en virtuell rundtur.');
  // Högst tre saker att göra, i samma ordning som i rubriken, så att meningen ryms i Google.
  const order = c.open === 'Ja' ? [...TITLE_DO.filter(x => x[0] === 'besok'), ...TITLE_DO.filter(x => x[0] !== 'besok')] : TITLE_DO;
  const verbs = order.filter(([slug]) => offerCats.some(o => o.slug === slug)).map(([slug]) => slug === 'besok' ? `besöka ${visitWhat(c)}` : DO[slug]).filter(Boolean).slice(0, 3);
  if (verbs.length) parts.push(`Här kan du ${verbs.length > 1 ? verbs.slice(0, -1).join(', ') + ' och ' + verbs.at(-1) : verbs[0]}.`);
  else if (c.open === 'Nej') parts.push(/^Privat/.test(c.use || '') ? 'Privat bostad, inte öppet för besök.' : 'Inte öppet för besök.');
  if (c.owner) parts.push(cap(c.owner) + '.');
  let d = parts.join(' ');
  const text = (c.text || (c.article && c.article[0].p[0]) || (c.wiki && c.wiki.text) || '').replace(/\s+/g, ' ').trim();
  if (d.length < 130 && text) {
    // Lägg till hela meningar ur texten så länge det ryms (inte den som säger var slottet ligger, det står redan först).
    for (const m of text.match(/[^.!?]+[.!?]+/g) || []) {
      if (/ligger/.test(m)) continue;
      if ((d + ' ' + m.trim()).length > 160) break;
      d += ' ' + m.trim();
    }
  }
  return d;
}

// Förfrågan om bröllop, fest eller konferens på slottets sida (bara slott som tar emot sådant). Den går till Daniel,
// som svarar besökaren. Underlag för att visa slotten hur många förfrågningar sajten ger.
const LEAD = [['brollop-och-fest', ['Bröllop', 'Fest']], ['konferens', ['Konferens']]];
const leadKinds = c => LEAD.filter(([slug]) => c.offers.includes(slug)).flatMap(([, k]) => k);
// Hur många gäster slottet tar, enligt slottets egen webbplats (data/kapacitet.json). Visas vid förfrågan,
// eftersom faktarutan hamnar långt ner på mobilen.
// Rader om antal gäster, rum och priser (kapacitet.json och praktiskt.json), bara för det slottet faktiskt erbjuder.
function practicalRows(c) {
  const cap = c.capacity || {}, pr = c.practical || {}, has = o => c.offers.includes(o);
  const t = x => x && x.text;
  const sleep = [t(pr.rum), t(pr.baddar)].filter(Boolean).join(', ');
  return [
    ['Bröllop och fest', cap.festText && has('brollop-och-fest') ? cap.festText : null],
    ['Konferens', cap.konferensText && has('konferens') ? cap.konferensText : null],
    ['Övernattning', sleep && (has('bo-pa-slott') || has('brollop-och-fest') || has('konferens')) ? sleep : null],
    ['Pris bröllop', has('brollop-och-fest') ? t(pr.prisBrollop) : null],
    ['Pris konferens', has('konferens') ? t(pr.prisKonferens) : null],
    ['Pris boende', has('bo-pa-slott') ? t(pr.prisNatt) : null],
  ].filter(r => r[1]);
}
function capacityBox(c) {
  const rows = practicalRows(c);
  if (!rows.length) return '';
  const price = rows.some(r => r[0].startsWith('Pris'));
  const src = (c.capacity && c.capacity.source) || Object.values(c.practical || {}).find(x => x && x.source)?.source;
  // Har slottet självt skrivit uppgifterna i sitt konto kommer de därifrån, inte från webbplatsen.
  const own = c.practical && c.practical.own;
  return `<div class="inquiry-cap"><h3>${price ? 'Bra att veta' : 'Så många får plats'}</h3><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <p class="small">Enligt ${own ? 'slottet' : src ? `<a href="${esc(src)}" rel="nofollow noopener" target="_blank">slottets egen webbplats</a>` : 'slottets egen webbplats'}${price ? ' (november 2026). Priser och villkor kan ändras' : ''}.</p></div>`;
}

// Besökaren godkänner att vi vidarebefordrar uppgifterna (kryssrutan). Daniels interna regel gäller ändå: uppgifterna går till ett slott
// först när han har en överenskommelse med det.
const PRIVACY = `<p class="small">Det är vi på Slottsregistret som läser och svarar. Vi sparar uppgifterna i högst två år. Se <a href="/integritet/">integritet</a>.</p>`;
const CONSENT = `<label class="check consent"><input type="checkbox" name="samtycke" value="Ja" required> Jag godkänner att Slottsregistret vidarebefordrar mina uppgifter till slott och arrangörer, så att ni kan hjälpa mig på bästa sätt.</label>`;
// Vem som svarar, med namn och foto (Daniel 1 dec 2026: "Absolut, det går bra").
const WHO = S => `<p class="inquiry-who"><img src="${S.asset('/assets/img/daniel.png')}" alt="" width="48" height="48" loading="lazy"><span>Daniel Andersson, redaktör för Slottsregistret, läser och svarar på varje förfrågan själv. <a href="/om/#redaktor">Om oss</a></span></p>`;
// Datum som "3 november 2026".
const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const svDate = iso => { const [y, m, d] = String(iso).split('-').map(Number); return d ? `${d} ${MONTHS[m - 1]} ${y}` : iso; };
// Redaktören som person i den strukturerade datan (guider, Om-sidan).
const EDITOR = S => ({ '@type': 'Person', name: S.config.owner, jobTitle: 'Redaktör', url: S.config.domain + '/om/#redaktor', image: S.config.domain + S.asset('/assets/img/daniel.png'),
  worksFor: { '@type': 'Organization', name: S.config.company } });

// "Få förslag på slott": en kort förfrågan utan bestämt slott, för start-, kategori-, läns- och guidesidorna och för
// slottssidor där slottet självt inte tar emot bröllop eller konferens. Går till Daniel som vanligt (formuläret forslag).
const SUGGEST_KINDS = ['Bröllop', 'Fest', 'Konferens', 'Övernattning'];
function suggestForm(S, { heading = 'Få förslag på slott – gratis', lead, kind = null, lan = null, near = null, page = '/' } = {}) {
  const kinds = kind ? [kind, ...SUGGEST_KINDS.filter(k => k !== kind)] : SUGGEST_KINDS;
  const counties = [...S.data.counties].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  return `<section class="band band-dark inquiry" id="forslag">
  <div class="wrap form-split">
    <div>
      <p class="kicker kicker-gold"><span>Förslag på slott</span></p>
      <h2>${esc(heading)}</h2>
      <p>${esc(lead || 'Berätta vad ni planerar, så letar vi fram slott som passar och svarar med förslag. Det kostar ingenting och ni binder er inte till något.')}</p>
      <ul class="inquiry-points"><li>Svar från oss inom ett par vardagar</li><li>Kostnadsfritt och utan förpliktelser</li><li>Vi känner ${nf(S.data.stats.total)} slott i hela Sverige</li></ul>
      ${WHO(S)}
    </div>
    <form class="form form-steps" method="post" action="/api/skicka" data-form>
${formFields(S, 'forslag')}
${near ? `<input type="hidden" name="slott" value="${esc(near)}">` : ''}
<input type="hidden" name="sida" value="${esc(page)}">
<div class="step step-1">
<fieldset><legend>Vad planerar ni?</legend>
${kinds.map((k, i) => `  <label><input type="radio" name="vad" value="${k}"${kind === k ? ' checked' : ''}${i ? '' : ' required'}> ${k}</label>`).join('\n')}
</fieldset>
<label for="f-omrade">Var någonstans?</label><select id="f-omrade" name="omrade"><option value="">Var som helst i Sverige</option>${counties.map(co => `<option value="${esc(co.full)}"${lan === co.slug ? ' selected' : ''}>${esc(co.full)}</option>`).join('')}</select>
<label for="f-gaster">Hur många gäster? (frivilligt)</label><input id="f-gaster" name="gaster" inputmode="numeric" placeholder="t.ex. 80">
<button class="btn btn-gold step-next" type="button" data-next>Nästa</button>
</div>
<div class="step step-2">
<p class="step-sum" data-sum hidden></p>
<label for="f-namn">Ditt namn</label><input id="f-namn" name="namn" required autocomplete="name">
<label for="f-epost">E-post</label><input id="f-epost" name="epost" type="email" required autocomplete="email">
<label for="f-telefon">Telefon (frivilligt)</label><input id="f-telefon" name="telefon" type="tel" autocomplete="tel">
<details class="more-fields"><summary>Fler detaljer (frivilligt)</summary>
<label for="f-datum">När ungefär?</label><input id="f-datum" name="datum" placeholder="t.ex. juni 2027">
<label class="check"><input type="checkbox" name="flexibelt" value="Ja"> Datumet är flexibelt</label>
<fieldset><legend>Behöver ni övernatta?</legend>
  <label><input type="radio" name="overnattning" value="Ja"> Ja</label>
  <label><input type="radio" name="overnattning" value="Nej"> Nej</label>
  <label><input type="radio" name="overnattning" value="Vet inte än"> Vet inte än</label>
</fieldset>
<label for="f-budget">Ungefärlig budget</label><input id="f-budget" name="budget" placeholder="t.ex. 100 000 kr">
<label for="f-meddelande">Berätta gärna mer</label><textarea id="f-meddelande" name="meddelande" rows="3"></textarea>
</details>
${CONSENT}
<button class="btn btn-gold" type="submit">Skicka och få förslag</button>
${PRIVACY}
</div>
</form>
  </div>
</section>`;
}
// Fast knapp längst ner på mobilen, så att förfrågan går att nå utan att skrolla igenom hela sidan.
const stickyCta = (href, label) => `<a class="sticky-cta" href="${href}" data-ev="Klick: ${esc(label)} (mobilknapp)">${esc(label)}</a>`;

// En förfrågan till flera slott: de närmaste slotten som tar emot samma sak (bröllop/fest eller konferens) går att kryssa i.
function alsoAsk(S, c) {
  if (c.lat == null) return '';
  const kinds = LEAD.filter(([slug]) => c.offers.includes(slug)).map(([slug]) => slug);
  const near = S.data.castles.filter(o => o !== c && o.lat != null && kinds.some(k => o.offers.includes(k)))
    .map(o => [haversine(c, o), o]).filter(x => x[0] <= 80).sort((a, b) => a[0] - b[0]).slice(0, 4);
  if (!near.length) return '';
  return `<fieldset class="also"><legend>Fråga även dessa slott i närheten (frivilligt)</legend>
${near.map(([d, o]) => `  <label><input type="checkbox" name="fler" value="${esc(o.slug)}"> ${esc(o.name)} <small>ca ${Math.max(1, Math.round(d))} km</small></label>`).join('\n')}
</fieldset>`;
}

function leadForm(S, c) {
  const kinds = leadKinds(c);
  if (!kinds.length) return '';
  const what = kinds.length > 1 ? kinds.slice(0, -1).join(', ').toLowerCase() + ' eller ' + kinds[kinds.length - 1].toLowerCase() : 'en ' + kinds[0].toLowerCase();
  return `<section class="band band-dark inquiry" id="forfragan">
  <div class="wrap form-split">
    <div>
      <p class="kicker kicker-gold"><span>Förfrågan</span></p>
      <h2>Planerar du ${esc(what)} på ${esc(c.name)}?</h2>
      <p>Berätta vad du har i tankarna, så hör vi på Slottsregistret av oss. Det kostar ingenting och du binder dig inte till något.</p>
      <ul class="inquiry-points"><li>Svar från oss inom ett par vardagar</li><li>Kostnadsfritt och utan förpliktelser</li><li>Passar inte slottet tipsar vi om andra</li></ul>
${capacityBox(c)}
${WHO(S)}
    </div>
    <form class="form" method="post" action="/api/skicka" data-form>
${formFields(S, 'forfragan')}
<input type="hidden" name="slott" value="${esc(c.slug)}">
<fieldset><legend>Det gäller</legend>
${kinds.map((k, i) => `  <label><input type="radio" name="vad" value="${k}"${i ? '' : ' required'}> ${k}</label>`).join('\n')}
</fieldset>
<label for="datum">När ungefär? (frivilligt)</label><input id="datum" name="datum" placeholder="t.ex. juni 2027">
<label for="gaster">Hur många gäster? (frivilligt)</label><input id="gaster" name="gaster" inputmode="numeric" placeholder="t.ex. 80">
<label for="namn">Ditt namn</label><input id="namn" name="namn" required autocomplete="name">
<label for="epost">E-post</label><input id="epost" name="epost" type="email" required autocomplete="email">
<label for="telefon">Telefon (frivilligt)</label><input id="telefon" name="telefon" type="tel" autocomplete="tel">
<label for="meddelande">Berätta gärna mer (frivilligt)</label><textarea id="meddelande" name="meddelande" rows="4"></textarea>
${alsoAsk(S, c)}
<label class="check"><input type="checkbox" name="liknande" value="Ja" checked> Tipsa mig gärna om fler liknande slott</label>
<input type="hidden" name="sida" value="${esc(castleURL(c))}">
${CONSENT}
<button class="btn btn-gold" type="submit" data-ev="Skickar förfrågan">Skicka förfrågan</button>
${PRIVACY}
</form>
  </div>
</section>`;
}

// Vår egen text om slottet (data/texter.json, skriven från källorna som listas under texten).
function articleHtml(c, after1 = '') {
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  const label = u => /wikipedia\.org/.test(u) ? 'Wikipedia' + (/\/\/en\./.test(u) ? ' (engelska)' : '') : host(u);
  const src = [...new Map((c.articleSources || []).filter(u => /^https?:\/\//.test(u)).map(u => [label(u), u])).entries()].slice(0, 6);
  return c.article.map((sec, i) => `${sec.h ? `<h3>${esc(sec.h)}</h3>` : ''}${sec.p.map(p => `<p>${esc(p)}</p>`).join('')}${i === 0 ? after1 : ''}`).join('') +
    (src.length ? `<p class="source">Källor: ${src.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>`).join(', ')}.</p>` : '');
}
// Det slottet själv har skrivit (via kontot, granskat innan det syns).
function profileHtml(c) {
  const p = c.profile;
  // Bilden som redan visas överst på sidan visas inte en gång till.
  const top = topImage(c), imgs = p.images.filter(i => !(top && top.own === i.id));
  return `<div class="from-castle"><h3>Från slottet</h3>${p.text ? p.text.split(/\n\s*\n/).map(t => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('') : ''}${p.open ? `<p><b>Säsong och öppet:</b> ${esc(p.open)}</p>` : ''}${
    p.links.length ? `<ul>${p.links.map(l => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener" data-ev="Klick: slottets länk">${esc(l.label)}</a></li>`).join('')}</ul>` : ''}${
    imgs.length ? `<ul class="castle-imgs">${imgs.map((i, n) => `<li><figure><a href="${commonsImage({ own: i.id }, 2000)}" target="_blank" rel="noopener"><img src="${commonsImage({ own: i.id }, 800)}" alt="${esc(i.caption || `${c.name}, bild ${n + 1}`)}" loading="lazy" decoding="async" width="${i.w}" height="${i.h}"></a>${
      i.caption || i.credit ? `<figcaption>${esc(i.caption)}${i.credit ? `${i.caption ? ' ' : ''}<small>Foto: ${esc(i.credit)}</small>` : ''}</figcaption>` : ''}</figure></li>`).join('')}</ul>` : ''}</div>`;
}

// Sidans titel i Googles träfflista: namn, ort och det man oftast söker på (t.ex. "Tjolöholms slott i Kungsbacka – bröllop och konferens").
const TITLE_DO = [['brollop-och-fest', 'bröllop'], ['bo-pa-slott', 'boende'], ['konferens', 'konferens'], ['spa', 'spa'], ['besok', 'besök'], ['restaurang-och-kafe', 'restaurang'], ['park-och-tradgard', 'park']];
function castleTitle(c) {
  const p = c.place, k = c.kommun && !c.name.includes(c.kommun) ? (c.kommun === 'Gotland' ? ' på Gotland' : ` i ${c.kommun}`) : '';
  const loc = p && !c.name.includes(p.town) ? (p.in ? ` i ${p.town}` : `, ${placeText(p)}`) : k;
  // Slott som är öppna för besök söks mest för besöket, övriga för bröllop, boende och konferens. Privata slott söks
  // på historia och ägare ("vegeholms slott ägare").
  const order = c.open === 'Ja' ? [...TITLE_DO.filter(x => x[0] === 'besok'), ...TITLE_DO.filter(x => x[0] !== 'besok')] : TITLE_DO;
  let what = order.filter(([slug]) => c.offers.includes(slug)).map(([, t]) => t);
  if (!what.length) what = c.owner ? ['historia', 'ägare'] : ['historia'];
  // Google visar ungefär 60–65 tecken; hellre läget och ett erbjudande än två erbjudanden och avkapat.
  for (const l of loc === k ? [k] : [loc, k]) {
    for (let n = Math.min(2, what.length); n >= 0; n--) {
      const t = `${c.name}${l}${n ? ` – ${what.slice(0, n).join(' och ')}` : ''}`;
      if (t.length <= 65) return t;
    }
  }
  return `${c.name}${k}`;
}

// Slott som inte själva tar emot bröllop eller konferens (privata hem, museer, ruiner): erbjud förslag på slott i närheten
// som gör det, i stället för att sidan tar slut. Antalet räknas inom fem mil.
function nearSuggest(S, c, co) {
  const near = c.lat != null ? S.data.castles.filter(o => o !== c && o.lat != null && haversine(c, o) <= 50) : [];
  const wed = near.filter(o => o.offers.includes('brollop-och-fest')).length, conf = near.filter(o => o.offers.includes('konferens')).length;
  const lead = wed > 1 ? `${nf(wed)} slott inom fem mil från ${c.name} tar emot bröllop och fest${conf > 1 ? `, och ${nf(conf)} har konferens` : ''}. Berätta vad ni planerar, så föreslår vi de som passar.`
    : `Berätta vad ni planerar, så letar vi fram slott ${co ? `i ${co.full} eller i närheten` : 'som passar'}.`;
  return suggestForm(S, { heading: `Vill ni gifta er eller ha fest nära ${c.name}?`, lead, kind: wed ? 'Bröllop' : null, lan: c.lanSlug, near: c.slug, page: castleURL(c) });
}

// En kort rad med de närmaste slotten högt upp på slottssidan (efter första stycket), så att besökaren har ett nästa
// steg innan texten tar slut. Hela listan finns kvar längst ner (Fler slott i närheten). Tillväxtplanen 1 dec 2026.
function nearStrip(S, c, near, km) {
  const list = near.slice(0, 4);
  if (!list.length) return '';
  return `<aside class="near-strip" id="nara" aria-labelledby="nara-h">
  <h3 id="nara-h">Slott i närheten</h3>
  <ul>${list.map(o => { const im = commonsImage(o.image, 330); return `<li><a href="${castleURL(o)}" data-ev="Klick: slott i närheten (överst)"><span class="ns-img">${im ? `<img src="${esc(im)}" alt="${esc(o.name)}" loading="lazy" decoding="async" width="330" height="248">` : '<span class="ph" aria-hidden="true"></span>'}${o.tours.length ? `<span class="lit">${TOUR_ICON}Kliv in</span>` : ''}</span><strong>${esc(o.name)}</strong><small>ca ${km(o)} km${o.offers.includes('brollop-och-fest') ? ' · Bröllop' : o.offers.includes('bo-pa-slott') ? ' · Bo' : o.offers.includes('besok') ? ' · Besök' : ''}</small></a></li>`; }).join('')}</ul>
  ${near.length > list.length ? `<p class="small"><a href="#fler-nara">Fler slott i närheten</a></p>` : ''}
</aside>`;
}

// Län: "på Gotland", och länets fulla namn där länet heter som en stad (i Stockholms län, inte i Stockholm).
const CITY_COUNTY = new Set(['stockholm', 'uppsala', 'jonkoping', 'kalmar', 'orebro']);
const inCounty = co => co.slug === 'gotland' ? 'på Gotland' : `i ${CITY_COUNTY.has(co.slug) ? co.full : co.name}`;

// Länkar från slottssidan till länets kategorisidor och till guiderna "… nära Stockholm/Göteborg/Malmö", så att de sidorna
// får länkar inifrån sajten och besökaren hittar fler slott av samma slag.
const CITIES = [['stockholm', { lat: 59.3293, lon: 18.0686 }, 60], ['goteborg', { lat: 57.7089, lon: 11.9746 }, 70], ['malmo', { lat: 55.605, lon: 13.0038 }, 60]];
function moreLinks(S, c, co) {
  if (!co) return '';
  const links = [];
  for (const slug of ['brollop-och-fest', 'konferens', 'bo-pa-slott', 'spa', 'besok']) {
    const cat = S.catBySlug.get(slug);
    if (!cat || !c.offers.includes(slug)) continue;
    const n = S.data.castles.filter(o => o.offers.includes(slug) && o.lanSlug === co.slug).length;
    if (n > 1) links.push([catURL(cat, co), `${cat.name.replace(/ på slott$/, '')} på slott ${inCounty(co)}`.replace(/^Slott att besöka på slott/, 'Slott att besöka'), n]);
  }
  if (c.lat != null) {
    const gs = guides(S);
    for (const [city, p, km] of CITIES) {
      if (haversine(c, p) > km) continue;
      const pick = [[`brollop-pa-slott-nara-${city}`, 'brollop-och-fest'], [`konferens-pa-slott-nara-${city}`, 'konferens'], [`slott-nara-${city}`, null]];
      for (const [slug, need] of pick) {
        const g = gs.find(x => x.slug === slug);
        if (g && (!need || c.offers.includes(need))) links.push([g.path, g.h1]);
      }
    }
  }
  links.push([countyURL(co), `Alla slott ${inCounty(co)}`, co.total]);
  return `<nav class="more-links" aria-labelledby="mer-h"><h3 id="mer-h">Hitta fler</h3><ul>${links.slice(0, 7).map(([u, t, n]) => `<li><a href="${u}" data-ev="Klick: hitta fler (slottssidan)">${esc(t)}${n ? ` <small>${nf(n)}</small>` : ''}</a></li>`).join('')}</ul></nav>`;
}

// Jul och nyår på slottet (data/jul.json), bara det som inte redan har varit. Visas i texten om slottet.
function julBox(S, c) {
  const g = guides(S).find(x => x.slug === 'jul-och-nyar-pa-slott');
  if (!g) return '';
  const { julItems, JUL_TYPES } = require('./guider');
  const list = julItems(S).filter(x => x.c.id === c.id);
  if (!list.length) return '';
  const order = t => JUL_TYPES.findIndex(x => x[0] === t);
  return `<div class="jul-box"><h3>Jul och nyår 2026</h3><ul>${list.sort((a, b) => order(a.type) - order(b.type)).map(x => `<li><b>${esc(x.title)}</b>${[x.dates, x.price].filter(Boolean).length ? `: ${esc([x.dates, x.price].filter(Boolean).join(' · '))}` : ''}${x.year_certain === false ? ' <small>(året står inte på slottets sida)</small>' : ''} <small><a href="${esc(x.source)}" target="_blank" rel="noopener nofollow" data-ev="Klick: jul hos slottet">Läs mer</a></small></li>`).join('')}</ul>
<p class="small">Enligt slottets egen webbplats ${svDate(S.jul.checked || '2026-12-01')}. <a href="${g.path}">Fler slott med julbord, julmarknad och nyår</a></p></div>`;
}

// Bilden överst på slottets sida: slottets egen om det har valt det och bilden är liggande och skarp nog, annars Commons-bilden.
function topImage(c) {
  const own = c.profile && c.profile.hero && c.profile.images[0];
  return own && own.w >= 1200 && own.w > own.h ? { own: own.id, w: own.w, h: own.h, artist: own.credit || c.name } : c.image;
}
const imageCredit = im => im.own ? `Foto: ${esc(im.artist)}`
  : `${im.artist ? `Foto: ${esc(im.artist)}` : 'Foto'}${im.license ? `, ${esc(im.license)}` : ''} · <a href="${esc(im.page || 'https://commons.wikimedia.org/wiki/File:' + im.file)}" target="_blank" rel="noopener">Wikimedia Commons</a>`;

function castle(S, c) {
  const top = topImage(c);
  const img = commonsImage(top, 1280), imgSm = commonsImage(top, 960);
  const imgXl = top && !top.own && top.w > 1920 ? commonsImage(top, 1920) : null;
  const wiki = c.text ? [c.text] : wikiText(c.wiki && c.wiki.text);
  const co = S.countyBySlug.get(c.lanSlug);
  const offers = c.offers.map(o => S.catBySlug.get(o)).filter(Boolean);
  const near = S.fullRows(S.nearby(c, 8));
  const km = o => Math.max(1, Math.round(haversine(c, o)));
  const t = c.tours[0];
  const facts = [
    ['Typ', c.type], ['Byggt', c.built],
    ['Används i dag', c.use], ['Öppet för besök', { Ja: 'Ja', Delvis: c.website ? 'Delvis – se slottets egen webbplats' : 'Delvis', Nej: 'Nej, privat', Bokning: 'För bokade sällskap' }[c.open]],
    ...practicalRows(c),
    c.owner && [/^förvaltas/.test(c.owner) ? 'Förvaltas av' : 'Ägare', c.owner === 'ägs privat' ? 'Privat' : cap(c.owner.replace(/^(ägs|förvaltas) av /, ''))],
    ['Läge', c.place && (c.place.in ? (c.place.town !== c.kommun ? `I ${c.place.town}` : null) : `Ca ${placeText(c.place)}`)],
    ['Kommun', kommunLabel(c.kommun)], ['Län', co ? co.full : c.lan],
    ['Telefon', c.profile && c.profile.phone], ['E-post', c.profile && c.profile.email],
  ].filter(f => f && f[1]);
  const directions = c.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lon}` : null;
  const offerCats = offers.filter(o => o.kind === 'offer');
  // Stor bild överst bara när bilden är skarp nog; annars bilden bredvid rubriken.
  const big = !!(img && top.w >= 1000);
  const lead = leadKinds(c).length > 0, priv = c.open === 'Nej';
  const titleBlock = `<p class="kicker${big ? ' kicker-gold' : ''}"><span>${esc(c.type)} · ${esc(kommunLabel(c.kommun))}${priv ? ' · Privat bostad' : ''}</span></p>
    <h1>${esc(c.name)}</h1>
    ${offerCats.length ? `<p class="c-offers">${offerCats.map(o => `<a href="${catURL(o)}">${icon(o.slug)}${esc(o.short)}</a>`).join('')}</p>` : ''}
    <p class="actions">${lead ? `<a class="btn btn-gold" href="#forfragan" data-ev="Klick: förfrågan (överst)">Skicka förfrågan</a>` : ''}${t ? `<a class="btn ${lead ? (big ? 'btn-light' : 'btn-ghost') : 'btn-gold'}" href="#rundtur">${TOUR_ICON}Kliv in i slottet</a>` : ''}${c.profile && c.profile.booking ? `<a class="btn ${big ? 'btn-light' : 'btn-ghost'}" href="${esc(c.profile.booking)}" target="_blank" rel="noopener" data-ev="Klick: boka">Boka</a>` : ''}${!lead && near.length ? `<a class="btn ${t ? (big ? 'btn-light' : 'btn-ghost') : 'btn-gold'}" href="#nara" data-ev="Klick: slott i närheten (knapp)">Slott i närheten</a>` : ''}${c.website && !lead ? `<a class="btn ${big ? 'btn-light' : 'btn-ghost'}" href="${esc(c.website)}" target="_blank" rel="noopener" data-ev="Klick: slottets webbplats">Slottets webbplats</a>` : ''}${directions && !priv ? `<a class="btn ${big ? 'btn-light' : 'btn-ghost'}" href="${esc(directions)}" target="_blank" rel="noopener" data-ev="Klick: hitta hit">Hitta hit</a>` : ''}</p>`;
  const desc = castleDesc(c, co, offerCats);
  const tk = t ? (KIND[t.kind] || KIND.view) : null;
  const tourBlock = t ? `
<section class="tour" id="rundtur" aria-labelledby="rundtur-h">
  <div class="wrap tour-in">
    <div class="tour-text">
      <p class="kicker kicker-gold"><span>${esc(tk.label)}${t.title ? ` · ${esc(t.title)}` : ''}</span></p>
      <h2 id="rundtur-h">Kliv in i ${esc(c.name)}</h2>
      <p class="tour-lead">${esc(tk.lead)}</p>
      <p>${t.embed ? `<button class="btn btn-gold" type="button" data-start data-ev="Startar rundtur">${TOUR_ICON}${esc(tk.verb)}</button>` : `<a class="btn btn-gold" href="${esc(t.url)}" target="_blank" rel="noopener" data-ev="Startar rundtur">${TOUR_ICON}${esc(tk.verb)}</a>`}</p>
      <p class="consent">${t.embed ? `Rundturen visas från ${esc(t.provider)} och laddas först när du startar den.` : `Öppnas i ett nytt fönster hos ${esc(t.provider)}.`}</p>
      <p class="credit">Rundtur: ${esc(t.provider)}${t.credit && t.credit.length ? ` · Foto: ${esc(t.credit.join(', '))}` : ''}${t.year ? ` · ${esc(t.year)}` : ''}${t.url && t.embed ? ` · <a href="${esc(t.url)}" target="_blank" rel="noopener">Öppna i nytt fönster</a>` : ''}</p>
    </div>
    <div class="tour-frame" data-embed="${esc(t.embed || '')}" data-title="${esc(c.name)}">
      ${imgSm ? `<img src="${esc(imgSm)}" alt="" class="poster" loading="lazy" decoding="async">` : ''}
      ${t.embed ? `<button class="portal" type="button" data-start data-ev="Startar rundtur" aria-label="${esc(tk.verb)}">${TOUR_ICON}</button>` : `<a class="portal" href="${esc(t.url)}" target="_blank" rel="noopener" aria-label="${esc(tk.verb)}">${TOUR_ICON}</a>`}
    </div>
  </div>
  ${c.tours.length > 1 ? `<div class="wrap"><h3 class="more-tours">Fler rum att kliva in i</h3><ul class="tour-list">${c.tours.slice(1).map(tour => `<li><a href="${esc(tour.url)}" target="_blank" rel="noopener"><strong>${esc(tour.title || (KIND[tour.kind] || KIND.view).label)}</strong><small>${esc(tour.provider)}${tour.credit && tour.credit.length ? ` · Foto: ${esc(tour.credit.join(', '))}` : ''}</small></a></li>`).join('')}</ul></div>` : ''}
</section>` : '';
  // Inget om rundtur högt upp när det inte finns någon: rutan ligger längst ner och läses inte som att slottet är stängt.
  const noTour = t ? '' : `
<section class="tour-none" id="rundtur" aria-labelledby="rundtur-h">
  <div class="wrap">
    <div class="tour-none-in">
      <span class="door" aria-hidden="true"><svg viewBox="0 0 60 80"><path d="M4 78V30a26 26 0 0 1 52 0v48"/><path d="M14 78V32a16 16 0 0 1 32 0v46"/><path d="M30 16v62" opacity=".5"/><circle cx="25" cy="52" r="1.6"/><circle cx="35" cy="52" r="1.6"/></svg></span>
      <div>
        <h2 id="rundtur-h">Ingen virtuell rundtur ännu</h2>
        <p>Det finns ingen virtuell rundtur av ${esc(c.name)} här än. ${nf(S.data.stats.withTour)} andra slott kan du redan <a href="/virtuella-rundturer/">gå runt i digitalt</a>.</p>
        <p class="small">Äger du slottet? <a href="/for-slott/?slott=${esc(c.slug)}" rel="nofollow">Visa det inifrån</a> · Finns det redan en rundtur? <a href="/tipsa/?slott=${esc(c.slug)}" rel="nofollow">Tipsa oss</a></p>
      </div>
    </div>
  </div>
</section>`;
  return layout(S, {
    title: castleTitle(c), description: metaDesc(desc, 160), path: castleURL(c),
    image: img || undefined,
    scripts: [...(c.lat != null ? ['/assets/vendor/leaflet.js'] : []), '/assets/castle.js', '/assets/form.js'], bodyClass: (big ? 'overlay ' : '') + 'has-cta',
    jsonld: [crumbLd(S, [['/', 'Start'], [countyURL(co), co.full], [castleURL(c), c.name]]), {
      '@context': 'https://schema.org', '@type': ['LandmarksOrHistoricalBuildings', ...(c.open !== 'Nej' && (c.offers.includes('besok') || c.offers.includes('park-och-tradgard')) ? ['TouristAttraction'] : []), ...(leadKinds(c).length ? ['EventVenue'] : [])], name: c.name,
      ...(leadKinds(c).length && c.capacity && (c.capacity.fest || c.capacity.konferens) ? { maximumAttendeeCapacity: Math.max(c.capacity.fest || 0, c.capacity.konferens || 0) } : {}),
      description: desc, url: S.config.domain + castleURL(c), ...(img ? { image: encodeURI(S.config.domain + img) } : {}),
      ...(c.lat != null ? { geo: { '@type': 'GeoCoordinates', latitude: c.lat, longitude: c.lon } } : {}),
      address: { '@type': 'PostalAddress', addressLocality: c.kommun, addressRegion: co ? co.full : c.lan, addressCountry: 'SE' },
      ...(c.website || c.qid || c.wiki ? { sameAs: [c.website, c.qid && `https://www.wikidata.org/wiki/${c.qid}`,
        c.wiki && `https://sv.wikipedia.org/wiki/${encodeURIComponent(c.wiki.title.replace(/ /g, '_'))}`].filter(Boolean) } : {}),
    }],
    body: `
${big ? `<header class="c-hero">
  <img class="c-hero-img" src="${esc(img)}" ${top.own ? '' : `srcset="${esc(imgSm)} 960w, ${esc(img)} 1280w${imgXl ? `, ${esc(imgXl)} 1920w` : ''}" `}sizes="(max-width: 700px) 250vw, 100vw" alt="${esc(c.name)}" fetchpriority="high">
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="wrap c-hero-top">${crumbs([['/', 'Start'], [countyURL(co), co.full], [castleURL(c), c.name]])}</div>
  <div class="wrap c-hero-in">
    ${titleBlock}
  </div>
  <p class="film-caption"><small>${imageCredit(top)}</small></p>
</header>` : `<div class="wrap">${crumbs([['/', 'Start'], [countyURL(co), co.full], [castleURL(c), c.name]])}</div>
<header class="c-head"><div class="wrap c-head-in"><div>${titleBlock}</div>${img ? `<figure class="c-img"><img src="${esc(img)}" alt="${esc(c.name)}" fetchpriority="high"><figcaption>${imageCredit(top)}</figcaption></figure>` : ''}</div></header>`}
${tourBlock}
<section class="c-body">
  <div class="wrap c-grid">
    <div class="c-text">
      <h2>Om ${esc(c.name)}</h2>
      ${c.article ? articleHtml(c, nearStrip(S, c, near, km)) : `${wiki.length ? wiki.map(p => `<p>${esc(p)}</p>`).join('') : `<p>${esc(c.name)} är ${esc(c.type.toLowerCase())} i ${esc(kommunLabel(c.kommun))}.</p>`}
      ${c.wiki && !c.text ? `<p class="source">Text från <a href="https://sv.wikipedia.org/wiki/${encodeURIComponent(c.wiki.title.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA 4.0).</p>` : ''}`}
      ${c.article ? '' : nearStrip(S, c, near, km)}
      ${c.profile && (c.profile.text || c.profile.open || c.profile.links.length || c.profile.images.length) ? profileHtml(c) : ''}
      ${julBox(S, c)}
      ${offerCats.length ? `<h3>Här kan du</h3><ul class="offer-list">${offerCats.map(o => `<li><a href="${catURL(o)}">${icon(o.slug)}<span>${esc(o.short)}</span></a></li>`).join('')}</ul>
      ${c.website ? `<p class="small checked">${c.checked ? `Vad du kan göra här kontrollerade vi mot slottets egen webbplats den ${svDate(c.checked)}. ` : ''}Kontrollera alltid öppettider, priser och bokning på <a href="${esc(c.website)}" target="_blank" rel="noopener" data-ev="Klick: slottets webbplats">slottets egen webbplats</a>.</p>` : ''}` : ''}
    </div>
    <aside class="c-side">
      <dl class="facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}${c.website && lead ? `<div><dt>Webbplats</dt><dd><a href="${esc(c.website)}" target="_blank" rel="noopener" data-ev="Klick: slottets webbplats">${esc(hostOf(c.website))}</a></dd></div>` : ''}</dl>
      ${c.lat != null ? `<link rel="stylesheet" href="${S.asset('/assets/vendor/leaflet.css')}"><div class="mini-map" id="minikarta" data-lat="${c.lat}" data-lon="${c.lon}" data-name="${esc(c.name)}" role="img" aria-label="Karta över läget för ${esc(c.name)}"></div>` : ''}
      ${moreLinks(S, c, co)}
      <p class="small">Stämmer något inte? <a href="/tipsa/?slott=${esc(c.slug)}" rel="nofollow">Tipsa oss</a> · Är det ditt slott? <a href="/konto/ansok/?slott=${esc(c.slug)}" rel="nofollow">Sköt sidan själva</a></p>
    </aside>
  </div>
</section>
${lead ? leadForm(S, c) : nearSuggest(S, c, co)}
${noTour}
${lead ? stickyCta('#forfragan', 'Skicka förfrågan') : stickyCta('#forslag', 'Få förslag på slott')}
${near.length ? `<section class="band band-paper2">
  <div class="wrap">
    <h2 id="fler-nara">Fler slott i närheten</h2>
    ${cards(S, near, { dist: km, ev: 'Klick: slottskort (i närheten, nederst)' })}
  </div>
</section>` : ''}`,
  });
}

// Beskrivningen i träfflistan: hela meningar upp till ungefär 155 tecken (Google kortar resten).
function metaDesc(t, max = 158) {
  if (t.length <= max) return t;
  let out = '';
  for (const m of t.match(/[^.!?]+[.!?]+/g) || [t]) { if ((out + m).trim().length > max) break; out += m; }
  return (out.trim() || t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…');
}
function listPage(S, { title, h1, intro, path, list, crumbsList, extra = '', countyFilter = null, noCounty = false, kicker = '', ingress = '', form = '' }) {
  const sorted = [...list].sort(byTour);
  const tours = sorted.filter(c => c.tours.length).length;
  // Första stycket ovanför listan, resten under den, så att slotten syns utan att man behöver skrolla förbi texten.
  const paras = (ingress || '').match(/<p>[\s\S]*?<\/p>/g) || (ingress ? [ingress] : []);
  const ingTop = paras.slice(0, 1).join(''), ingMore = paras.slice(1).join('');
  // Sidhuvudet får en bild från ett av de första slotten i listan (helst ett med rundtur).
  const hero = sorted.find(c => c.image && c.image.w >= 1280) || sorted.find(c => c.image);
  return layout(S, {
    title, path, description: metaDesc(`${intro} ${nf(list.length)} slott${tours && tours < list.length ? `, varav ${nf(tours)} med virtuell rundtur` : ''}.`),
    image: hero ? commonsImage(hero.image, 1280) : undefined, jsonld: crumbLd(S, crumbsList),
    body: `
${hero ? `<header class="page-hero">
  <img class="c-hero-img" src="${esc(commonsImage(hero.image, 1280))}" srcset="${esc(commonsImage(hero.image, 960))} 960w, ${esc(commonsImage(hero.image, 1280))} 1280w${hero.image.w > 1920 ? `, ${esc(commonsImage(hero.image, 1920))} 1920w` : ''}" sizes="100vw" alt="" fetchpriority="high">
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="wrap c-hero-top">${crumbs(crumbsList)}</div>
  <div class="wrap page-hero-in">
    ${kicker ? `<p class="kicker kicker-gold"><span>${esc(kicker)}</span></p>` : ''}
    <h1>${esc(h1)}</h1>
    <p class="lead">${esc(intro)}</p>
  </div>
  <p class="film-caption"><a href="${castleURL(hero)}">${esc(hero.name)}</a><small>${hero.image.artist ? `Foto: ${esc(hero.image.artist)}` : ''}${hero.image.license ? `, ${esc(hero.image.license)}` : ''}, Wikimedia Commons</small></p>
</header>` : `<div class="wrap">${crumbs(crumbsList)}</div>
<header class="page-head"><div class="wrap"><h1>${esc(h1)}</h1><p class="lead">${esc(intro)}</p></div></header>`}
<section class="band band-tight">
  <div class="wrap">
    ${ingTop ? `<div class="ingress">${ingTop}</div>` : ''}
    ${extra ? `<div class="list-extra">${extra}</div>` : ''}
    ${countyFilter || ''}
    ${sorted.length ? `<p class="count">${nf(sorted.length)} slott${tours ? ` · <span class="lit-text">${nf(tours)} med virtuell rundtur</span>` : ''}</p>${cards(S, sorted, { noCounty, ev: 'Klick: slottskort (lista)' })}` : '<p>Inga slott här ännu.</p>'}
    ${ingMore ? `<div class="ingress ingress-more">${ingMore}</div>` : ''}
  </div>
</section>
${form}`,
    scripts: form ? ['/assets/form.js'] : [], bodyClass: (hero ? 'overlay' : '') + (form ? ' has-cta' : ''),
  });
}

// Kategorier där besökaren planerar något och kan vilja ha förslag (formuläret forslag).
const CAT_FORM = {
  'brollop-och-fest': { kind: 'Bröllop', heading: 'Få förslag på slott för bröllopet' },
  konferens: { kind: 'Konferens', heading: 'Få förslag på slott för konferensen' },
  'bo-pa-slott': { kind: 'Övernattning', heading: 'Få förslag på slott att bo på' },
  spa: { kind: 'Övernattning', heading: 'Få förslag på slott med spa' },
};
function category(S, cat, co) {
  const list = S.data.castles.filter(c => c.offers.includes(cat.slug) && (!co || c.lanSlug === co.slug));
  const counties = S.data.counties.map(x => [x, S.data.castles.filter(c => c.offers.includes(cat.slug) && c.lanSlug === x.slug).length]).filter(x => x[1]);
  const filter = `<nav class="chips" aria-label="Välj län"><a href="${catURL(cat)}"${!co ? ' aria-current="page"' : ''}>Hela Sverige</a>${counties.map(([x, n]) => `<a href="${catURL(cat, x)}"${co && co.slug === x.slug ? ' aria-current="page"' : ''}>${esc(x.name)} <small>${n}</small></a>`).join('')}</nav>`;
  const h1 = co ? `${cat.name} ${inCounty(co)}` : cat.name;
  // Titeln i Googles träfflista: antal slott, och att vi visar antal gäster och priser där vi har dem (tillväxtplanen 1 dec 2026).
  const withCap = list.filter(c => c.capacity || (c.practical && Object.keys(c.practical).length)).length;
  const extraT = ['brollop-och-fest', 'konferens', 'bo-pa-slott', 'spa'].includes(cat.slug) && withCap >= 2 ? (cat.slug === 'bo-pa-slott' || cat.slug === 'spa' ? ', rum och priser' : ', antal gäster och priser') : '';
  const titleC = list.length > 1 ? `${h1}: ${nf(list.length)} slott${(h1 + extraT).length < 52 ? extraT : ''}` : h1;
  return listPage(S, {
    title: titleC, h1, kicker: co ? co.full : `${nf(list.length)} slott i hela Sverige`, intro: co ? `${cat.intro.replace(/\.$/, '')} i ${co.full}.` : cat.intro, path: catURL(cat, co), list, countyFilter: filter,
    ingress: categoryIngress(S, cat, co, list),
    form: CAT_FORM[cat.slug] ? suggestForm(S, { ...CAT_FORM[cat.slug], lan: co && co.slug, page: catURL(cat, co),
      heading: CAT_FORM[cat.slug].heading + (co ? ` ${inCounty(co)}` : '') }) + stickyCta('#forslag', 'Få förslag på slott') : '',
    extra: guideLinks(S, guides(S).filter(g => g.cat === cat.slug || (co && (g.near || []).includes(co.slug)))) +
      (CAT_FORM[cat.slug] && list.some(c => c.tours.length) ? `<p class="tour-note">${TOUR_ICON}<span><b>Titta in innan du frågar.</b> ${nf(list.filter(c => c.tours.length).length)} av slotten här har en virtuell rundtur, så att du kan gå runt i salarna hemifrån. De visas först i listan.</span></p>` : ''),
    crumbsList: co ? [['/', 'Start'], [catURL(cat), cat.name], [catURL(cat, co), co.name]] : [['/', 'Start'], [catURL(cat), cat.name]],
  });
}

// Länkar till guiderna som hör till sidan (kategorins guide, och "Slott nära …" för länen runt storstäderna).
const guideLinks = (S, list) => list.length ? `<p class="guide-link">Läs vår guide: ${list.map(g => `<a href="${g.path}">${esc(g.h1)}</a>`).join(' · ')}</p>` : '';

// Ingress per län, byggd av registret: kända slott först och vad man kan göra där.
function countyIntro(co, list) {
  const and = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' och ' + a.at(-1) : a[0];
  const top = [...list].sort((a, b) => a.prio - b.prio || (b.tours.length > 0) - (a.tours.length > 0) || (b.image ? 1 : 0) - (a.image ? 1 : 0)).slice(0, 3).map(c => c.name);
  let t = list.length > 3 ? `Slott, borgar och fästningar i ${co.full}, bland dem ${and(top)}.` : `Från ${co.full} finns än så länge ${and(top)} i registret.`;
  if (list.length === 1) return t;
  const n = slug => list.filter(c => c.offers.includes(slug)).length;
  const W = ['', 'ett', 'två', 'tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio', 'tio', 'elva', 'tolv'];
  const bits = [[n('bo-pa-slott'), 'går att bo på'], [n('brollop-och-fest'), 'tar emot bröllop'], [n('besok'), k => k === 1 ? 'är öppet för besök' : 'är öppna för besök']]
    .filter(x => x[0]).map(([k, v], i) => `${k === list.length ? (k === 2 ? 'båda' : `alla ${W[k] || k}`) : `${W[k] || k}${i ? '' : ' av dem'}`} ${typeof v === 'function' ? v(k) : v}`);
  if (bits.length) t += ' ' + and(bits).replace(/^./, x => x.toUpperCase()) + '.';
  return t;
}

function county(S, co) {
  const list = S.data.castles.filter(c => c.lanSlug === co.slug);
  const cats = S.data.categories.map(cat => [cat, list.filter(c => c.offers.includes(cat.slug)).length]).filter(x => x[1]);
  return listPage(S, {
    title: `Slott ${co.slug === 'gotland' ? 'på Gotland' : `i ${co.full}`}${list.length > 1 ? `: ${nf(list.length)} slott, borgar och herrgårdar` : ''}`, h1: `Slott ${inCounty(co)}`, path: countyURL(co), list, noCounty: true, kicker: list.length === 1 ? '1 slott i registret' : `${nf(list.length)} slott, borgar och fästningar`,
    intro: countyIntro(co, list), ingress: countyIngress(S, co, list),
    form: suggestForm(S, { heading: `Planerar ni något på slott ${inCounty(co)}?`, lan: co.slug, page: countyURL(co) }) + stickyCta('#forslag', 'Få förslag på slott'),
    crumbsList: [['/', 'Start'], ['/lan/', 'Län'], [countyURL(co), co.name]],
    extra: guideLinks(S, guides(S).filter(g => (g.near || []).includes(co.slug))) + coverage(co.withTour, co.total, 'slott i länet går att besöka digitalt') +
      `<nav class="chips" aria-label="Kategorier i länet">${cats.map(([cat, n]) => `<a href="${catURL(cat, co)}">${esc(cat.short)} <small>${n}</small></a>`).join('')}</nav>`,
  });
}

function countiesIndex(S) {
  const d = S.data;
  // En bild per län: länets bästa slott med bild (rundtur först, sedan prioritet).
  const pick = co => d.castles.filter(c => c.lanSlug === co.slug && c.image)
    .sort((a, b) => (b.tours.length > 0) - (a.tours.length > 0) || a.prio - b.prio || (b.image.w || 0) - (a.image.w || 0))[0];
  const list = [...d.counties].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'sv'));
  return layout(S, {
    title: 'Slott län för län', path: '/lan/', description: 'Sveriges slott, borgar och fästningar län för län – från Skånes borgar till Norrbottens herrgårdar.',
    jsonld: crumbLd(S, [['/', 'Start'], ['/lan/', 'Län']]),
    body: `
<div class="wrap">${crumbs([['/', 'Start'], ['/lan/', 'Län']])}</div>
<header class="page-head"><div class="wrap"><p class="kicker kicker-gold"><span>${nf(d.counties.length)} län</span></p><h1>Slott län för län</h1>
<p class="lead">Välj ett län och se dess slott, borgar och fästningar. ${nf(d.stats.withTour)} av Sveriges ${nf(d.stats.total)} slott i registret kan du redan kliva in i digitalt.</p></div></header>
<section class="band band-tight"><div class="wrap">
<ul class="photo-tiles county-tiles">${list.map(co => { const c = pick(co); return `<li><a href="${countyURL(co)}">${c ? `<img src="${esc(commonsImage(c.image, 500))}" alt="" loading="lazy" decoding="async">` : ''}<span class="pt-in"><strong>${esc(co.name)}</strong><small>${nf(co.total)} slott${co.withTour ? ` · ${nf(co.withTour)} med rundtur` : ''}</small></span></a></li>`; }).join('')}</ul>
</div></section>`,
  });
}

function tours(S) {
  const list = S.data.castles.filter(c => c.tours.length);
  return listPage(S, {
    title: 'Slott med virtuell rundtur', h1: 'Kliv in i slottet', path: '/virtuella-rundturer/', list, kicker: 'Virtuella rundturer',
    intro: 'Slott du kan gå runt i digitalt – i din egen takt, var du än är. För den som har långt att resa, inte kan ta sig dit eller vill se salarna före ett bröllop eller en konferens.',
    crumbsList: [['/', 'Start'], ['/virtuella-rundturer/', 'Virtuella rundturer']],
    extra: coverage(S.data.stats.withTour, S.data.stats.total, 'slott i registret har en virtuell rundtur'),
  });
}

function mapPage(S) {
  return layout(S, {
    title: 'Karta över Sveriges slott', path: '/karta/', bodyClass: 'map-body',
    description: 'Alla slott, borgar och fästningar i registret på en karta. Guldmarkerade slott har en virtuell rundtur.',
    scripts: ['/assets/vendor/leaflet.js', '/assets/map.js'],
    body: `
<div class="map-layout">
  <aside class="map-panel">
    <p class="kicker">${nf(S.data.stats.total)} slott</p>
    <h1 class="map-title">Karta över Sveriges slott</h1>
    ${searchBox(S)}
    <fieldset class="map-filter"><legend class="visually-hidden">Visa</legend>
      <label><input type="checkbox" id="bara-rundtur"> Bara slott med virtuell rundtur</label>
      <select id="kategori" aria-label="Kategori"><option value="">Alla slott</option>${S.data.categories.map(c => `<option value="${c.slug}">${esc(c.name)}</option>`).join('')}</select>
    </fieldset>
    <p class="legend"><span><span class="dot dot-gold"></span> Virtuell rundtur</span> <span><span class="dot dot-grey"></span> Ingen rundtur ännu</span></p>
    <p class="count" data-count aria-live="polite"></p>
    <ul id="kartlista" class="map-list"></ul>
  </aside>
  <div id="karta" class="map" role="region" aria-label="Karta"></div>
</div>
<link rel="stylesheet" href="${S.asset('/assets/vendor/leaflet.css')}">`,
  });
}

function searchPage(S) {
  return layout(S, {
    title: 'Sök bland Sveriges slott', path: '/sok/', noindex: true,
    description: 'Sök bland Sveriges slott, borgar och fästningar på namn, ort, län eller vad du vill göra – till exempel bröllop i Skåne eller bo på slott.', scripts: ['/assets/search.js'], bodyClass: 'overlay',
    body: `
<header class="page-dark"><div class="wrap"><p class="kicker kicker-gold"><span>${nf(S.data.stats.total)} slott, borgar och fästningar</span></p><h1>Sök bland Sveriges slott</h1>${searchBox(S, true)}</div></header>
<section class="band band-tight"><div class="wrap"><p class="count" id="sok-antal" aria-live="polite"></p><ul class="cards" id="sok-traffar"></ul></div></section>`,
  });
}

// Guiderna (src/guider.js): egna artiklar med länkar till slotten och till kategorin per län.
let GUIDES;
const SEE_ALL = { besok: 'Se alla slott att besöka', 'bo-pa-slott': 'Se alla slott att bo på', spa: 'Se alla slott med spa', konferens: 'Se alla slott för konferens',
  'brollop-och-fest': 'Se alla slott för bröllop och fest', 'restaurang-och-kafe': 'Se alla slott med restaurang och kafé', 'park-och-tradgard': 'Se alla slottsparker' };
function guides(S) {
  if (GUIDES) return GUIDES;
  const bySlug = new Map(S.data.castles.map(c => [c.slug, c]));
  const L = slug => { const c = bySlug.get(slug); if (!c) throw new Error(`Guiderna: okänt slott ${slug}`); return `<a href="${castleURL(c)}">${esc(c.name)}</a>`; };
  const list = cat => S.data.castles.filter(c => c.offers.includes(cat));
  return (GUIDES = require('./guider')(S, L, list).map(g => ({ ...g, path: `/guider/${g.slug}/`, html: g.body() })));
}
function guide(S, g) {
  const cat = g.cat && S.catBySlug.get(g.cat);
  const counties = cat ? S.data.counties.map(x => [x, S.data.castles.filter(c => c.offers.includes(g.cat) && c.lanSlug === x.slug).length]).filter(x => x[1]) : [];
  const chips = cat ? `<nav class="chips" aria-label="Välj län"><a href="${catURL(cat)}">Hela Sverige <small>${cat.total}</small></a>${counties.map(([x, n]) => `<a href="${catURL(cat, x)}">${esc(x.name)} <small>${n}</small></a>`).join('')}</nav>
<p><a class="btn btn-gold" href="${catURL(cat)}">${esc(SEE_ALL[cat.slug] || 'Se alla')} (${nf(cat.total)})</a></p>` : '';
  const others = guides(S).filter(o => o.slug !== g.slug);
  const items = [['/', 'Start'], ['/guider/', 'Guider'], [g.path, g.h1]];
  return layout(S, { title: g.title, path: g.path, description: g.description,
    jsonld: [crumbLd(S, items), ...(g.jsonld ? g.jsonld() : []), { '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.description, inLanguage: 'sv', url: S.config.domain + g.path, dateModified: g.updated || '2026-11-10', author: EDITOR(S), publisher: { '@type': 'Organization', name: S.config.name, url: S.config.domain } }],
    body: `<div class="wrap">${crumbs(items)}</div><article class="prose wrap"><p class="kicker kicker-gold"><span>Guide</span></p>
<h1>${esc(g.h1)}</h1>
<p class="byline"><img src="${S.asset('/assets/img/daniel.png')}" alt="" width="36" height="36"><span>Av <a href="/om/#redaktor">Daniel Andersson</a>, redaktör · Uppdaterad ${svDate(g.updated || '2026-11-10')}</span></p>
<p class="lead">${esc(g.lead)}</p>
${g.html}
${chips}
<h2>Fler guider</h2>
<ul>${others.map(o => `<li><a href="${o.path}">${esc(o.h1)}</a></li>`).join('')}</ul>
</article>
${g.slug === 'slott-med-barn' ? '' : suggestForm(S, { kind: (CAT_FORM[g.cat] || {}).kind || null, lan: (g.near || [])[0] || null, page: g.path,
  heading: (CAT_FORM[g.cat] || {}).heading || 'Få förslag på slott – gratis' }) + stickyCta('#forslag', 'Få förslag på slott')}`,
    scripts: g.slug === 'slott-med-barn' ? [] : ['/assets/form.js'], bodyClass: g.slug === 'slott-med-barn' ? '' : 'has-cta' });
}
function guidesIndex(S) {
  const items = [['/', 'Start'], ['/guider/', 'Guider']];
  return layout(S, { title: 'Guider om slott i Sverige', path: '/guider/', description: 'Guider om slott i Sverige: gifta sig, bo, spa och konferens på slott, slott att besöka med barn och slott nära Stockholm, Göteborg och Malmö.', jsonld: crumbLd(S, items),
    body: `<div class="wrap">${crumbs(items)}</div><article class="prose wrap"><p class="kicker kicker-gold"><span>Slottsregistret</span></p>
<h1>Guider</h1>
<p class="lead">Tips och råd för den som vill gifta sig, bo eller unna sig något extra på ett slott i Sverige.</p>
${guides(S).map(g => `<h2><a href="${g.path}">${esc(g.h1)}</a></h2><p>${esc(g.lead)}</p>`).join('\n')}
</article>` });
}

function textPage(S, { title, path, body, description, scripts, crumb = title, noindex = false, jsonld }) {
  return layout(S, { title, path, description, scripts, noindex, jsonld, body: `<div class="wrap">${crumbs([['/', 'Start'], [path, crumb]])}</div><article class="prose wrap"><p class="kicker kicker-gold"><span>Slottsregistret</span></p>${body}</article>` });
}

function about(S) {
  const st = S.data.stats;
  return textPage(S, { title: 'Om Slottsregistret', path: '/om/', jsonld: [{ '@context': 'https://schema.org', '@type': 'AboutPage', url: S.config.domain + '/om/', mainEntity: { '@type': 'Organization', name: S.config.name, url: S.config.domain + '/', email: S.config.contactEmail, parentOrganization: { '@type': 'Organization', name: S.config.company }, employee: EDITOR(S) } }],
    description: `Om Slottsregistret: ${nf(st.total)} svenska slott, borgar och fästningar på ett ställe. Så tar vi fram uppgifterna och vem som står bakom registret.`, body: `
<h1>Om Slottsregistret</h1>
<p class="lead">Slottsregistret samlar Sveriges slott, borgar, fästningar och slottsmiljöer på ett ställe – med vad du kan göra där, och vägen in.</p>
<p>Registret har i dag ${nf(st.total)} slott, och ${nf(st.withTour)} av dem går att besöka digitalt med en virtuell rundtur. Rundturerna gör slotten tillgängliga för den som har långt att resa, inte kan ta sig dit, eller vill se salarna innan ett bröllop, en konferens eller en vistelse.</p>
<h2>Varifrån kommer uppgifterna?</h2>
<p>Grunduppgifterna – läge, byggår och bilder – kommer från öppna källor: Wikidata och Wikimedia Commons. Texterna om slotten skriver vi själva, utifrån slottens egna webbplatser, Wikipedia, länsstyrelserna och andra källor som vi anger under varje text. Vad du kan göra på varje slott har vi kontrollerat slott för slott på slottens egna webbplatser. Rundturerna kommer från slotten själva och från fotografer som har publicerat dem. Upphov och licens står vid varje bild och text.</p>
<p>Öppettider och priser ändras. Kontrollera alltid hos slottet innan du åker.</p>
<h2 id="kontroll">Så kontrollerar vi uppgifterna</h2>
<ul>
<li>Vad man kan göra på ett slott (bo, bröllop, konferens, spa, besök med mera) räknas bara när slottet själv skriver det på sin egen webbplats. Vi sparar adressen och citatet för varje uppgift.</li>
<li>Antal gäster, rum och priser hämtar vi ordagrant från slottens egna sidor, och vi skriver när vi kontrollerade dem. Är uppgifterna osäkra eller säger emot varandra lämnar vi dem hellre bort.</li>
<li>Rundturerna går vi igenom en och en. Bara rundturer där man kan röra sig mellan rum räknas, inte enstaka 360-bilder.</li>
<li>Slott som vill rätta eller lägga till något kan <a href="/konto/ansok/">sköta sin sida själva</a>. Det de skickar granskas innan det syns.</li>
</ul>
<h2 id="redaktor">Vem står bakom?</h2>
<div class="editor"><img src="${S.asset('/assets/img/daniel.png')}" alt="Daniel Andersson" width="96" height="96"><div><p><b>Daniel Andersson</b>, redaktör. Daniel driver Slottsregistret och läser och svarar själv på alla förfrågningar som kommer in via sajten.</p>
<p>Slottsregistret drivs av ${esc(S.config.company)} och är en del av samma familj som <a href="https://svenskakyrkor.se">Svenskakyrkor.se</a>. Du når oss på <a href="mailto:${esc(S.config.contactEmail)}">${esc(S.config.contactEmail)}</a>.</p></div></div>
<p>Hittar du ett fel, eller känner du till en rundtur som saknas? <a href="/tipsa/">Tipsa oss</a>.</p>` });
}

function contact(S) {
  return textPage(S, { title: 'Kontakta Slottsregistret', crumb: 'Kontakt', path: '/kontakt/',
    description: 'Kontakta Slottsregistret om frågor, rättelser eller samarbeten. Äger du ett slott? Hör av dig om rundtur och uppgifter om ert slott.', body: `
<h1>Kontakt</h1>
<p>Frågor, rättelser eller samarbeten: <a href="mailto:${esc(S.config.contactEmail)}">${esc(S.config.contactEmail)}</a>.</p>
<p>Äger eller förvaltar du ett slott? Läs mer på sidan <a href="/for-slott/">För slott och slottsägare</a>.</p>
<p>Ansvarig för sajten och personuppgifterna: ${esc(S.config.owner)}, ${esc(S.config.company)}.</p>` });
}

function privacy(S) {
  return textPage(S, { title: 'Integritet och kakor', crumb: 'Integritet', path: '/integritet/',
    description: 'Så hanterar Slottsregistret integritet och kakor: inga egna kakor, ingen annonsspårning, rundturer laddas först när du startar dem.', body: `
<h1>Integritet och kakor</h1>
<p>Slottsregistret sätter inga egna kakor och använder ingen spårning för annonser.</p>
<h2>Bilder och kartor</h2>
<p>Bilder från Wikimedia Commons och kartplattor från OpenStreetMap hämtas via slottsregistret.se, så att Wikimedia och OpenStreetMap inte ser ditt besök.</p>
<h2>Slottens egna bilder</h2>
<p>Bilder under rubriken ”Från slottet” har slottet självt lagt in och intygat att det har rätt att använda. Vi sparar vem som laddade upp en bild och när. Vill du att en bild tas bort, skriv till <a href="mailto:${esc(S.config.contactEmail)}">${esc(S.config.contactEmail)}</a>.</p>
<h2>Virtuella rundturer</h2>
<p>En rundtur laddas först när du trycker på knappen för att starta den. Då hämtas den från leverantören (till exempel Google, Matterport eller Kuula), som kan sätta egna kakor enligt sina villkor. Att starta rundturen är ditt samtycke till det.</p>
<h2>Formulär</h2>
<p>Det du skickar via våra formulär sparas i högst två år och används bara för att svara dig och uppdatera registret. En förfrågan om bröllop, fest, konferens eller boende läser och besvarar vi på Slottsregistret. När du skickar den godkänner du att vi vidarebefordrar uppgifterna till slott och arrangörer, så att vi kan hjälpa dig på bästa sätt. Ansvarig: ${esc(S.config.owner)}, ${esc(S.config.company)}, <a href="mailto:${esc(S.config.contactEmail)}">${esc(S.config.contactEmail)}</a>.</p>` });
}

function formFields(S, name) {
  return `<input type="hidden" name="formular" value="${name}"><input type="hidden" name="tack" value="/tack/">
<div class="trap" aria-hidden="true"><label>Lämna tomt <input name="webbplats" tabindex="-1" autocomplete="off"></label></div>`;
}

function castleSelect(S, required) {
  return `<label for="slott">Slott${required ? '' : ' (om det gäller ett visst slott)'}</label>
<select id="slott" name="slott"${required ? ' required' : ''}><option value="">Välj slott</option>${[...S.data.castles].sort((a, b) => a.name.localeCompare(b.name, 'sv')).map(c => `<option value="${esc(c.slug)}">${esc(c.name)} (${esc(c.kommun)})</option>`).join('')}<option value="annat">Ett slott som saknas</option></select>`;
}

function forCastles(S) {
  const st = S.data.stats, path = '/for-slott/';
  const hero = S.hero.find(h => h.id === 'drottningholms-slott') || S.hero[0];
  return layout(S, { title: 'För slott och slottsägare', path, scripts: ['/assets/form.js'], bodyClass: hero ? 'overlay' : '',
    description: 'Visa ert slott inifrån för besökare, bröllopspar och konferensgäster – och håll uppgifterna om slottet aktuella.', body: `
<header class="page-hero sales-hero">
  ${hero ? `<img class="c-hero-img" src="${S.asset(`/assets/hero/${hero.id}-1600.jpg`)}" alt="" fetchpriority="high">` : ''}
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="wrap c-hero-top">${crumbs([['/', 'Start'], [path, 'För slott och slottsägare']])}</div>
  <div class="wrap page-hero-in">
    <p class="kicker kicker-gold"><span>För slott och slottsägare</span></p>
    <h1>Låt gästerna kliva in <em class="gold-text">innan de bokar</em></h1>
    <p class="lead">Brudpar, konferensbokare och resenärer vill se salarna innan de bestämmer sig. Med en virtuell rundtur kan de gå runt i ert slott redan i dag, var de än är.</p>
    <p class="actions"><a class="btn btn-gold" href="#formular">${TOUR_ICON}Visa ert slott inifrån</a><a class="btn btn-light" href="/virtuella-rundturer/">Se slott med rundtur</a></p>
  </div>
</header>
<section class="band">
  <div class="wrap">
    <ul class="stats">
      <li><b>${nf(st.total)}</b><span>slott, borgar och fästningar i registret</span></li>
      <li><b class="gold-text">${nf(st.withTour)}</b><span>går redan att besöka digitalt</span></li>
      <li><b>1:a</b><span>Slott med rundtur visas först i sök, listor och på kartan</span></li>
    </ul>
    <ul class="benefits">
      <li>${TOUR_ICON}<h2>Visa slottet inifrån</h2><p>Har ni redan en rundtur visar vi den på ert slotts sida. Saknar ni en hjälper vi er att ta fram en, som ni också kan använda på er egen webbplats.</p></li>
      <li>${icon('brollop-och-fest')}<h2>Fler förfrågningar</h2><p>Den som redan har gått runt i festsalen eller konferensrummet hemifrån vet vad de bokar. Rundturen visar slottet innan visningen.</p></li>
      <li>${icon('besok')}<h2>Rätt uppgifter</h2><p>Egna bilder, er egen text, vad ni erbjuder (boende, spa, konferens, bröllop, restaurang, visningar) och länk till er bokning. Kontot är gratis: <a href="/konto/ansok/">ansök om konto</a> och sköt sidan själva, eller <a href="/konto/">logga in</a>.</p></li>
    </ul>
  </div>
</section>
<section class="band band-paper2" id="formular">
  <div class="wrap form-split">
    <div>
      <p class="kicker">Kontakt</p>
      <h2>Berätta om ert slott</h2>
      <p>Skicka uppgifterna här så hör vi av oss. Vill ni hellre sköta slottets sida själva? <a href="/konto/ansok/">Ansök om ett gratis konto</a>.</p>
      <p class="small">Hellre e-post? <a href="mailto:${esc(S.config.contactEmail)}">${esc(S.config.contactEmail)}</a></p>
    </div>
    <form class="form" method="post" action="/api/skicka" data-form>
${formFields(S, 'slott')}
${castleSelect(S, true)}
<fieldset><legend>Det gäller</legend>
  <label><input type="checkbox" name="vill" value="Vi vill ta fram en virtuell rundtur"> Vi vill ta fram en virtuell rundtur</label>
  <label><input type="checkbox" name="vill" value="Vi har en rundtur som ska visas"> Vi har redan en rundtur som ska visas</label>
  <label><input type="checkbox" name="vill" value="Uppdatera uppgifterna om slottet"> Uppdatera uppgifterna om slottet</label>
</fieldset>
<label for="lank">Länk till rundturen eller er webbplats (om ni har)</label><input id="lank" name="lank" type="url" inputmode="url">
<label for="namn">Ditt namn</label><input id="namn" name="namn" required autocomplete="name">
<label for="roll">Roll</label><input id="roll" name="roll" placeholder="t.ex. ägare, förvaltare, marknadsansvarig" autocomplete="organization-title">
<label for="epost">E-post</label><input id="epost" name="epost" type="email" required autocomplete="email">
<label for="telefon">Telefon (frivilligt)</label><input id="telefon" name="telefon" type="tel" autocomplete="tel">
<label for="meddelande">Meddelande</label><textarea id="meddelande" name="meddelande" rows="5"></textarea>
<button class="btn btn-gold" type="submit">Skicka</button>
<p class="small">Vi sparar uppgifterna i högst två år och använder dem bara för att svara er. Se <a href="/integritet/">integritet</a>.</p>
</form>
  </div>
</section>` });
}

function tip(S) {
  return textPage(S, { title: 'Tipsa oss', path: '/tipsa/', scripts: ['/assets/form.js'], description: 'Tipsa om en virtuell rundtur som saknas eller ett fel i registret.', body: `
<h1>Tipsa oss</h1>
<p class="lead">Känner du till en virtuell rundtur av ett slott som saknas här, eller har du hittat ett fel?</p>
<form class="form" method="post" action="/api/skicka" data-form>
${formFields(S, 'tips')}
${castleSelect(S, false)}
<fieldset><legend>Det gäller</legend>
  <label><input type="radio" name="vad" value="En rundtur som saknas" required> En rundtur som saknas</label>
  <label><input type="radio" name="vad" value="En rundtur som inte fungerar"> En rundtur som inte fungerar</label>
  <label><input type="radio" name="vad" value="Fel uppgift"> Fel uppgift om slottet</label>
  <label><input type="radio" name="vad" value="Slott som saknas"> Ett slott som saknas i registret</label>
  <label><input type="radio" name="vad" value="Annat"> Annat</label>
</fieldset>
<label for="lank">Länk (frivilligt)</label><input id="lank" name="lank" type="url" inputmode="url">
<label for="meddelande">Beskriv gärna</label><textarea id="meddelande" name="meddelande" rows="5" required></textarea>
<label for="epost">Din e-post (frivilligt, om du vill ha svar)</label><input id="epost" name="epost" type="email" autocomplete="email">
<button class="btn btn-gold" type="submit">Skicka tipset</button>
</form>` });
}

function thanks(S) {
  return textPage(S, { title: 'Tack för ditt meddelande', crumb: 'Tack', path: '/tack/', noindex: true,
    description: 'Tack för att du hörde av dig till Slottsregistret.', body: `<h1>Tack!</h1><p class="lead">Vi har tagit emot det du skickade. Gällde det en förfrågan får du strax en bekräftelse via e-post (titta i skräpposten om den inte syns), och vi hör av oss inom ett par vardagar.</p><p><a class="btn" href="/">Till startsidan</a></p>` });
}

function notFound(S) {
  return layout(S, { title: 'Sidan finns inte', path: '/404.html', noindex: true, bodyClass: 'overlay', body: `<header class="page-hero nf-hero">${S.hero.length ? `<img class="c-hero-img" src="${S.asset(`/assets/hero/${S.hero[S.hero.length - 1].id}-1600.jpg`)}" alt="">` : ''}<div class="hero-shade" aria-hidden="true"></div>
<div class="wrap page-hero-in"><p class="kicker kicker-gold"><span>Sidan finns inte</span></p><h1>Här tog vägen slut</h1><p class="lead">Sidan kan ha flyttats. Sök efter slottet i stället, eller gå till <a href="/">startsidan</a>.</p>${searchBox(S, true)}</div></header>` });
}

// ---- Konton för slotten (sidorna fylls av /assets/konto.js från /api/konto/…) ----
function accountPage(S, { title, path, body }) {
  return layout(S, { title, path, noindex: true, scripts: ['/assets/konto.js'], description: 'Logga in och sköt ert slotts sida på Slottsregistret.se.',
    body: `<div class="wrap">${crumbs([['/', 'Start'], ['/konto/', 'Konto'], ...(path !== '/konto/' ? [[path, title]] : [])])}</div>
<section class="account wrap" data-konto="${esc(path)}">${body}</section>` });
}
function account(S) {
  return accountPage(S, { title: 'Konto för slott', path: '/konto/', body: `
<p class="kicker kicker-gold"><span>För slott och slottsägare</span></p>
<h1>Ert slotts sida</h1>
<div data-view="laddar"><p>Ett ögonblick …</p></div>
<div data-view="logga-in" hidden>
  <p class="lead">Logga in med er e-postadress. Ni får en länk i mejlet, inget lösenord behövs.</p>
  <form class="form account-form" data-action="logga-in">
    <label for="k-epost">E-post</label><input id="k-epost" name="epost" type="email" required autocomplete="email">
    <button class="btn btn-gold" type="submit">Skicka inloggningslänk</button>
  </form>
  <p data-msg="skickat" class="note" hidden>Om adressen hör till ett slott hos oss har vi skickat en länk. Titta i inkorgen (och skräpposten) – länken fungerar i 30 minuter.</p>
  <p data-msg="lank" class="note note-warn" hidden>Länken har redan använts eller gått ut. Be om en ny här.</p>
  <p class="small">Har ni inget konto än? <a href="/konto/ansok/">Ansök om att få sköta ert slotts sida</a>.</p>
</div>
<div data-view="konto" hidden></div>
<div data-view="snart" hidden><p class="lead">Kontona för slotten öppnar inom kort. Hör av er så länge via <a href="/for-slott/#formular">formuläret för slott</a>.</p></div>` });
}
function accountApply(S) {
  return accountPage(S, { title: 'Ansök om konto', path: '/konto/ansok/', body: `
<p class="kicker kicker-gold"><span>För slott och slottsägare</span></p>
<h1>Sköt ert slotts sida själva</h1>
<p class="lead">Lägg in egna bilder, skriv om slottet och håll koll på vad ni erbjuder, antal rum och länken till er bokning. Vi kontrollerar att ni företräder slottet innan kontot öppnas, och vi tittar på ändringarna innan de syns.</p>
<form class="form account-form" data-action="ansok">
${castleSelect(S, true)}
<label for="namn">Ditt namn</label><input id="namn" name="namn" required autocomplete="name">
<label for="roll">Roll</label><input id="roll" name="roll" placeholder="t.ex. ägare, förvaltare, marknadsansvarig" autocomplete="organization-title">
<label for="epost">E-post</label><input id="epost" name="epost" type="email" required autocomplete="email">
<p class="small">Använd gärna en adress hos slottet (t.ex. namn@slottet.se), så går det fortare att bekräfta.</p>
<label for="telefon">Telefon (frivilligt)</label><input id="telefon" name="telefon" type="tel" autocomplete="tel">
<label for="meddelande">Något mer vi bör veta? (frivilligt)</label><textarea id="meddelande" name="meddelande" rows="3"></textarea>
<div class="trap" aria-hidden="true"><label>Lämna tomt <input name="webbplats" tabindex="-1" autocomplete="off"></label></div>
<button class="btn btn-gold" type="submit">Skicka ansökan</button>
<p class="small">Vi sparar uppgifterna så länge kontot finns. Se <a href="/integritet/">integritet</a>.</p>
</form>
<p data-msg="klar" class="note" hidden>Tack! Vi hör av oss när kontot är klart, oftast inom ett par vardagar.</p>
<p data-msg="snart" class="note" hidden>Kontona öppnar inom kort. Skicka gärna uppgifterna via <a href="/for-slott/#formular">formuläret för slott</a> så länge.</p>` });
}
function accountReview(S) {
  return accountPage(S, { title: 'Granska', path: '/konto/granska/', body: `
<h1>Granska</h1>
<div data-view="laddar"><p>Ett ögonblick …</p></div>
<div data-view="granska" hidden></div>
<div data-view="logga-in" hidden><p>Logga in först på <a href="/konto/">kontosidan</a>.</p></div>` });
}

module.exports = { guides, guide, guidesIndex, account, accountApply, accountReview, home, castle, category, county, countiesIndex, tours, mapPage, searchPage, about, contact, privacy, forCastles, tip, thanks, notFound, castleURL, countyURL, catURL };
