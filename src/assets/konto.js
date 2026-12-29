'use strict';
// Kontosidorna för slotten (/konto/, /konto/ansok/, /konto/granska/). Pratar med /api/konto/… (worker/konto.js).
(function () {
  var root = document.querySelector('[data-konto]');
  if (!root || !window.fetch) return;
  var page = root.getAttribute('data-konto');
  var OFFER_NAMES = { 'bo-pa-slott': 'Boende', spa: 'Spa', konferens: 'Konferens', 'brollop-och-fest': 'Bröllop och fest',
    'restaurang-och-kafe': 'Restaurang eller kafé', besok: 'Öppet för besök', 'park-och-tradgard': 'Park eller trädgård' };
  var ERR = { email: 'Kontrollera e-postadressen.', required: 'Fyll i de obligatoriska fälten.', castle: 'Välj slottet i listan. Saknas det? Skriv till kontakt@slottsregistret.se.',
    limit: 'Du har skickat flera gånger på kort tid. Vänta en minut och försök igen.', soon: 'Kontona öppnar inom kort.',
    rights: 'Kryssa i att ni har rätt att använda bilderna.', images: 'Någon av bilderna gick inte att hitta. Ladda om sidan och försök igen.', uploading: 'Vänta tills bilderna har laddats upp.', links: 'Fyll i både text och adress för varje länk.', note: 'Skriv en kort kommentar om varför. Den skickas till slottet.', stale: 'Slottet har skickat in en nyare version. Ladda om sidan.' };
  var IMG_ERR = { type: 'går inte att läsa. Spara den som JPG och försök igen.', small: 'är för liten. Bilden behöver vara minst 800 pixlar på långsidan.', big: 'är för stor.',
    many: 'fick inte plats. Ta bort någon bild först.', limit: 'fick vänta. Försök igen om en minut.', login: 'gick inte att ladda upp, för ni har loggats ut. Logga in igen.' };

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]); });
    (kids || []).forEach(function (k) { if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
    return e;
  }
  function show(name) { [].forEach.call(root.querySelectorAll('[data-view]'), function (v) { v.hidden = v.getAttribute('data-view') !== name; }); }
  function msg(name, on) { var m = root.querySelector('[data-msg="' + name + '"]'); if (m) m.hidden = !on; }
  function api(path, data) {
    var opt = data ? { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(data), credentials: 'same-origin' }
      : { headers: { accept: 'application/json' }, credentials: 'same-origin' };
    return fetch('/api/konto/' + path, opt).then(function (r) { return r.json().catch(function () { return { success: false, error: 'server' }; }); });
  }
  function formData(form) {
    var d = {};
    [].forEach.call(form.elements, function (f) {
      if (!f.name) return;
      if (f.type === 'checkbox') { d[f.name] = d[f.name] || []; if (f.checked) d[f.name].push(f.value); }
      else d[f.name] = f.value;
    });
    return d;
  }
  function errorAfter(form, j) {
    var p = form.querySelector(':scope > .form-msg') || form.appendChild(el('p', { class: 'form-msg', role: 'alert' }));
    p.textContent = ERR[j && j.error] || 'Det gick inte just nu. Försök igen om en stund, eller mejla kontakt@slottsregistret.se.';
    p.hidden = false;
  }
  // Skapar en etikett och ett fält.
  function field(slug, name, label, attrs) {
    var id = name + '-' + slug;
    return [el('label', { for: id, text: label }), el('input', Object.assign({ id: id, name: name }, attrs))];
  }

  // Förminskar en bild i webbläsaren. Då går uppladdningen fort, och uppgifter i filen (t.ex. var den togs) följer inte med.
  function shrink(bmp, max) {
    var k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(function (ok, no) { c.toBlob(function (b) { if (b) ok(b); else no('type'); }, 'image/jpeg', .85); });
  }
  function uploadImage(slug, file) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { throw 'type'; }).then(function (bmp) {
      if (Math.max(bmp.width, bmp.height) < 800) throw 'small';
      return Promise.all([shrink(bmp, 2000), shrink(bmp, 800)]);
    }).then(function (b) {
      var d = new FormData();
      d.append('slott', slug); d.append('stor', b[0], 'stor.jpg'); d.append('liten', b[1], 'liten.jpg');
      return fetch('/api/konto/bild', { method: 'POST', body: d, credentials: 'same-origin', headers: { accept: 'application/json' } });
    }).then(function (r) { return r.json(); }).then(function (j) { if (!j.success) throw j.error; return j.image; });
  }

  // Bilderna i slottets formulär: ladda upp, ordna, bildtext, fotograf. Returnerar rutan och en funktion som ger det som ska skickas in.
  function imageBox(slug, base, max) {
    var images = (base.images || []).slice(), busy = 0;
    var ul = el('ul', { class: 'img-edit' }), info = el('p', { class: 'form-msg', role: 'status', hidden: true });
    var pick = el('input', { type: 'file', id: 'bilder-' + slug, accept: 'image/jpeg,image/png,image/webp', multiple: true, class: 'visually-hidden' });
    var btn = el('label', { for: 'bilder-' + slug, class: 'btn btn-ghost', text: 'Välj bilder' });
    var rights = el('input', { type: 'checkbox', checked: images.length > 0 }), hero = el('input', { type: 'checkbox', checked: images.length ? !!base.hero : true });
    var more = el('div', { class: 'img-more' }, [
      el('label', { class: 'check' }, [hero, el('span', { text: 'Visa den första bilden överst på sidan (liggande bild fungerar bäst)' })]),
      el('label', { class: 'check' }, [rights, el('span', { text: 'Vi har rätt att använda bilderna och låter Slottsregistret visa dem. Personer som syns tydligt har sagt ja till det.' })]),
    ]);
    function draw() {
      ul.textContent = '';
      images.forEach(function (im, i) {
        function txt(key, label, ph) {
          var inp = el('input', { type: 'text', maxlength: key === 'caption' ? 160 : 80, value: im[key] || '', placeholder: ph, 'aria-label': label + ', bild ' + (i + 1) });
          inp.addEventListener('input', function () { im[key] = inp.value; });
          return inp;
        }
        function act(text, on, off) { var b = el('button', { type: 'button', class: 'linkbtn', text: text, disabled: off, 'aria-label': text + ', bild ' + (i + 1) }); b.addEventListener('click', on); return b; }
        function move(d) { return function () { images.splice(i + d, 0, images.splice(i, 1)[0]); draw(); }; }
        ul.appendChild(el('li', {}, [
          el('img', { src: '/slottsbilder/' + im.id + '-s.jpg', alt: im.caption || 'Bild ' + (i + 1), width: im.w, height: im.h }),
          el('div', {}, [txt('caption', 'Bildtext', 'Bildtext, t.ex. Rum med utsikt mot vattnet'), txt('credit', 'Fotograf', 'Fotograf, om namnet ska stå med'),
            el('p', { class: 'img-actions' }, [act('Flytta upp', move(-1), i === 0), act('Flytta ner', move(1), i === images.length - 1),
              act('Ta bort', function () { images.splice(i, 1); draw(); })])]),
        ]));
      });
      more.hidden = !images.length;
    }
    function say(t) { info.textContent = t; info.hidden = !t; }
    pick.addEventListener('change', function () {
      var files = [].slice.call(pick.files), wrong = []; pick.value = '';
      var room = max - images.length; if (files.length > room) { wrong.push('Högst ' + max + ' bilder får plats.'); files = files.slice(0, Math.max(0, room)); }
      var fresh = false, n = 0; busy++;
      files.reduce(function (p, f) {
        return p.then(function () { n++; say('Laddar upp bild ' + n + ' av ' + files.length + ' …'); return uploadImage(slug, f); })
          .then(function (im) { images.push({ id: im.id, w: im.w, h: im.h, caption: '', credit: '' }); fresh = true; draw(); },
            function (e) { wrong.push(f.name + ' ' + (IMG_ERR[e] || (e === 'image' ? IMG_ERR.type : 'gick inte att ladda upp. Försök igen.'))); });
      }, Promise.resolve()).then(function () {
        busy--; if (fresh) rights.checked = false; // intyget gäller de bilder som finns när man kryssar i
        say(wrong.concat(fresh ? ['Glöm inte att skicka för granskning längst ner.'] : []).join(' '));
      });
    });
    draw();
    return {
      node: el('fieldset', { class: 'img-box' }, [el('legend', { text: 'Bilder (högst ' + max + ')' }),
        el('p', { class: 'small', text: 'Visas på slottets sida. Den första bilden är viktigast.' }), ul, el('p', { class: 'img-pick' }, [pick, btn]), info, more]),
      busy: function () { return busy > 0; }, focusRights: function () { rights.focus(); },
      data: function () { return { images: images.map(function (i) { return { id: i.id, caption: i.caption, credit: i.credit }; }), rights: rights.checked, hero: hero.checked }; },
    };
  }

  // Länkar med egen text, t.ex. till en besöksguide eller båttider. En tom rad finns alltid tills taket är nått.
  function linkBox(slug, links, max) {
    var box = el('fieldset', { class: 'link-box' }, [el('legend', { text: 'Fler länkar (frivilligt, högst ' + max + ')' }),
      el('p', { class: 'small', text: 'Till exempel en besöksguide, båttider eller menyn. Länkar till bokning tar vi inte med.' })]);
    function row(l) {
      if (box.querySelectorAll('.link-row').length >= max) return;
      var n = box.querySelectorAll('.link-row').length + 1;
      var r = el('div', { class: 'link-row' }, [el('input', { type: 'text', maxlength: 80, value: l.label || '', placeholder: 'Text, t.ex. Båtar hit', 'aria-label': 'Länktext ' + n }),
        el('input', { type: 'url', value: l.url || '', placeholder: 'https://', 'aria-label': 'Länkadress ' + n })]);
      r.addEventListener('input', function () { if (r === box.lastElementChild) row({}); });
      box.appendChild(r);
    }
    links.concat([{}]).forEach(row);
    return { node: box, data: function () { return [].map.call(box.querySelectorAll('.link-row'), function (r) { return { label: r.children[0].value, url: r.children[1].value }; })
      .filter(function (l) { return l.label.trim() || l.url.trim(); }); } };
  }

  function onSubmit(form, fn) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var b = form.querySelector('[type=submit]'); if (b) b.disabled = true;
      fn(formData(form)).then(function (j) { if (b) b.disabled = false; if (!j.success) errorAfter(form, j); return j; });
    });
  }

  // ---- Ansökan ----
  if (page === '/konto/ansok/') {
    var s = new URLSearchParams(location.search).get('slott'), sel = root.querySelector('#slott');
    if (s && sel && sel.querySelector('option[value="' + s.replace(/[^a-z0-9-]/g, '') + '"]')) sel.value = s;
    var f = root.querySelector('[data-action=ansok]');
    onSubmit(f, function (d) {
      return api('ansok', d).then(function (j) {
        if (j.success) { f.hidden = true; msg('klar', true); }
        else if (j.error === 'soon') { f.hidden = true; msg('snart', true); }
        return j.error === 'soon' ? { success: true } : j;
      });
    });
    return;
  }

  // ---- Inloggning och mitt konto ----
  if (page === '/konto/') {
    var login = root.querySelector('[data-action=logga-in]');
    if (/fel=lank/.test(location.search)) msg('lank', true);
    onSubmit(login, function (d) { return api('logga-in', d).then(function (j) { if (j.success) { login.hidden = true; msg('lank', false); msg('skickat', true); } return j; }); });
    var one = new URLSearchParams(location.search).get('slott');
    api('jag' + (one ? '?slott=' + encodeURIComponent(one) : '')).then(function (j) {
      if (j.error === 'soon') return show('snart');
      if (!j.success) return show('logga-in');
      renderAccount(j);
      show('konto');
    });
    return;
  }

  function renderAccount(j) {
    var v = root.querySelector('[data-view=konto]');
    v.textContent = '';
    v.appendChild(el('p', { class: 'lead' }, ['Inloggad som ' + (j.user.name || j.user.email) + '. ',
      el('button', { class: 'linkbtn', type: 'button', 'data-logout': true, text: 'Logga ut' })]));
    if (j.user.admin) v.appendChild(el('p', {}, [el('a', { href: '/konto/granska/', class: 'btn btn-ghost', text: 'Granska ansökningar och ändringar' })]));
    if (!j.castles.length) v.appendChild(el('p', { text: 'Inga slott är kopplade till kontot än.' }));
    j.castles.forEach(function (c) { v.appendChild(castleForm(c, j.offers, j.max)); });
    v.querySelector('[data-logout]').addEventListener('click', function () { api('logga-ut', {}).then(function () { location.href = '/konto/'; }); });
  }

  function castleForm(c, offers, max) {
    // Nekade ändringar ligger kvar i formuläret, så att slottet kan rätta dem i stället för att börja om.
    var base = (c.latest && (c.latest.status === 'pending' || c.latest.status === 'rejected') ? c.latest.data : null) || (c.live && c.live.data) || {
      text: '', offers: (c.current.offers || []).filter(function (o) { return offers.indexOf(o) >= 0; }), website: c.current.website || '', booking: '', phone: '', email: '', open: '',
      rooms: c.current.rooms, beds: c.current.beds, party: c.current.party, meeting: c.current.meeting };
    var approved = c.membership === 'approved', images = approved && imageBox(c.slug, base, max.images), links = linkBox(c.slug, base.links || [], max.links);
    var num = { type: 'number', min: 1, max: 99999, inputmode: 'numeric' };
    function number(name, label) { return el('div', {}, field(c.slug, name, label, Object.assign({}, num, { value: base[name] || '' }))); }
    var status = c.membership !== 'approved' ? 'Ansökan väntar på att godkännas.'
      : c.latest && c.latest.status === 'pending' ? 'Era senaste ändringar väntar på granskning. Ni kan fortsätta ändra.'
      : c.latest && c.latest.status === 'rejected' ? 'De senaste ändringarna godkändes inte' + (c.latest.note ? ': ' + c.latest.note : '.')
      : c.live ? 'Uppgifterna är godkända. Ändringar syns på sajten strax efter att vi har godkänt dem.' + (c.latest && c.latest.status === 'approved' && c.latest.note ? ' Vår kommentar: ' + c.latest.note : '') : 'Fyll i och skicka, så granskar vi uppgifterna innan de syns.';
    var form = el('form', { class: 'form account-form account-castle' }, [
      el('h2', {}, [el('a', { href: '/slott/' + c.slug + '/', text: c.name })]),
      el('p', { class: 'note', text: status }),
      el('label', { for: 't-' + c.slug, text: 'Er text om slottet' }),
      el('textarea', { id: 't-' + c.slug, name: 'text', rows: 8, maxlength: 3000, placeholder: 'Berätta om slottet, vad gästerna kan göra och vad som gör det speciellt. Visas på sidan under rubriken ”Från slottet”.' }),
      el('fieldset', {}, [el('legend', { text: 'Det här erbjuder ni' })].concat(offers.map(function (o) {
        return el('label', {}, [el('input', { type: 'checkbox', name: 'offers', value: o, checked: base.offers.indexOf(o) >= 0 }), ' ' + OFFER_NAMES[o]]);
      }))),
      images && images.node,
      el('fieldset', { class: 'num-box' }, [el('legend', { text: 'Så många får plats (frivilligt)' }),
        el('p', { class: 'small', text: 'Antal gäster visas när ni har kryssat i bröllop och fest eller konferens ovan.' }),
        el('div', { class: 'num-row' }, [number('rooms', 'Rum'), number('beds', 'Bäddar'), number('party', 'Gäster, bröllop och fest'), number('meeting', 'Gäster, konferens')])]),
      el('label', { for: 'w-' + c.slug, text: 'Webbplats' }), el('input', { id: 'w-' + c.slug, name: 'website', type: 'url', placeholder: 'https://', value: base.website || '' }),
      el('label', { for: 'p-' + c.slug, text: 'Telefon, huvudnummer (frivilligt)' }), el('input', { id: 'p-' + c.slug, name: 'phone', type: 'tel', value: base.phone || '' }),
      c.direct && el('div', { class: 'direct' }, [el('label', { for: 'b-' + c.slug, text: 'Länk till bokning (frivilligt)' }), el('input', { id: 'b-' + c.slug, name: 'booking', type: 'url', placeholder: 'https://', value: base.booking || '' }),
      el('label', { for: 'e-' + c.slug, text: 'E-post för gäster (frivilligt)' }), el('input', { id: 'e-' + c.slug, name: 'email', type: 'email', value: base.email || '' })]),
      el('label', { for: 'o-' + c.slug, text: 'Säsong och öppet (frivilligt)' }), el('input', { id: 'o-' + c.slug, name: 'open', maxlength: 400, placeholder: 't.ex. Visningar maj–september, i övrigt efter bokning', value: base.open || '' }),
      links.node,
      el('input', { type: 'hidden', name: 'slott', value: c.slug }),
      el('button', { class: 'btn btn-gold', type: 'submit', disabled: c.membership !== 'approved', text: 'Skicka för granskning' }),
    ]);
    form.querySelector('textarea').value = base.text || '';
    onSubmit(form, function (d) {
      if (images && images.busy()) return Promise.resolve({ success: false, error: 'uploading' });
      d.links = links.data();
      if (d.links.some(function (l) { return !l.label.trim() || !l.url.trim(); })) return Promise.resolve({ success: false, error: 'links' });
      if (images) Object.assign(d, images.data());
      if (d.images && d.images.length && !d.rights) { images.focusRights(); return Promise.resolve({ success: false, error: 'rights' }); }
      return api('profil', d).then(function (j) {
        if (j.success) {
          var note = form.querySelector('.note'); note.textContent = 'Tack! Ändringarna väntar på granskning. Ni får gärna fortsätta ändra.';
          var old = form.querySelector(':scope > .form-msg'); if (old) old.hidden = true;
          note.scrollIntoView({ block: 'center' });
        }
        return j;
      });
    });
    return form;
  }

  // ---- Granskning (Daniel) ----
  if (page === '/konto/granska/') {
    api('granska').then(function (j) {
      if (!j.success) return show('logga-in');
      var v = root.querySelector('[data-view=granska]');
      v.appendChild(el('h2', { text: 'Ansökningar om konto (' + j.memberships.length + ')' }));
      if (!j.memberships.length) v.appendChild(el('p', { text: 'Inga just nu.' }));
      j.memberships.forEach(function (m) {
        v.appendChild(el('div', { class: 'review' }, [
          el('h3', {}, [el('a', { href: '/slott/' + m.castle + '/', text: m.castleName })]),
          el('p', { text: m.name + (m.role ? ', ' + m.role : '') + ' · ' + m.email + (m.phone ? ' · ' + m.phone : '') }),
          m.message ? el('p', { class: 'small', text: m.message }) : null,
          decide('konto', m.id, 'Kommentar (frivilligt, skickas till slottet)'),
        ]));
      });
      v.appendChild(el('h2', { text: 'Ändringar att granska (' + j.profiles.length + ')' }));
      if (!j.profiles.length) v.appendChild(el('p', { text: 'Inga just nu.' }));
      j.profiles.forEach(function (p) {
        var d = p.data, cur = p.current || {};
        // Texterna går att ändra innan man godkänner. Kontaktuppgifter i dem påpekas, så att de inte slinker med av misstag.
        var edit = {}, texts = [['text', 'Text', 6], ['open', 'Säsong och öppet', 2]].filter(function (t) { return d[t[0]]; }).map(function (t) {
          edit[t[0]] = el('textarea', { id: t[0] + '-' + p.id, rows: t[2] }); edit[t[0]].value = d[t[0]];
          return el('div', { class: 'review-text' }, [el('label', { for: t[0] + '-' + p.id, text: t[1] + ' (går att ändra innan du godkänner)' }), edit[t[0]],
            hasContact(d[t[0]]) ? el('p', { class: 'note note-warn', text: 'Texten innehåller telefonnummer, e-post eller webbadress.' }) : null]);
        });
        var rows = [['Erbjuder', d.offers.map(function (o) { return OFFER_NAMES[o]; }).join(', ') + (cur.offers ? '  (i dag: ' + cur.offers.filter(function (o) { return OFFER_NAMES[o]; }).map(function (o) { return OFFER_NAMES[o]; }).join(', ') + ')' : '')],
          ['Webbplats', d.website + (cur.website && cur.website !== d.website ? '  (i dag: ' + cur.website + ')' : '')], ['Bokning', d.booking], ['Telefon', d.phone], ['E-post', d.email],
          ['Rum', num(d, cur, 'rooms')], ['Bäddar', num(d, cur, 'beds')], ['Gäster, bröllop och fest', num(d, cur, 'party')], ['Gäster, konferens', num(d, cur, 'meeting')],
          ['Länkar', (d.links || []).map(function (l) { return l.label + ': ' + l.url; }).join('\n')]];
        var pics = d.images || [];
        v.appendChild(el('div', { class: 'review' }, [
          el('h3', {}, [el('a', { href: '/slott/' + p.castle + '/', text: p.castleName })]),
          el('p', { class: 'small', text: 'Från ' + (p.name || p.email) + ', ' + p.created_at.slice(0, 16).replace('T', ' ') }),
          el('div', {}, texts),
          el('dl', { class: 'facts' }, rows.filter(function (r) { return r[1]; }).map(function (r) { return el('div', {}, [el('dt', { text: r[0] }), el('dd', { text: r[1] })]); })),
          pics.length ? el('p', { class: 'small', text: 'Bilder (' + pics.length + ')' + (d.hero ? ', den första visas överst på sidan' : '') + '. ' + (p.name || p.email) + ' har intygat att slottet har rätt att använda dem.' }) : null,
          pics.length ? el('ul', { class: 'review-imgs' }, pics.map(function (i) { return el('li', {}, [
            el('a', { href: '/slottsbilder/' + i.id + '-l.jpg', target: '_blank', rel: 'noopener' }, [el('img', { src: '/slottsbilder/' + i.id + '-s.jpg', alt: i.caption || 'Bild', loading: 'lazy' })]),
            el('small', { text: [i.caption, i.credit && 'Foto: ' + i.credit].filter(Boolean).join(' · ') })]); })) : null,
          decide('profil', p.id, 'Kommentar, skickas till slottet', function () { var o = {}; Object.keys(edit).forEach(function (k) { o[k] = edit[k].value; }); return o; }),
        ]));
      });
      show('granska');
    });
  }
  function num(d, cur, k) { return d[k] ? d[k] + (cur[k] && cur[k] !== d[k] ? '  (i dag: ' + cur[k] + ')' : '') : cur[k] ? 'tas bort  (i dag: ' + cur[k] + ')' : ''; }
  function hasContact(t) {
    return /[^\s@]+@[^\s@]+\.[a-z]{2,}|https?:\/\/|\bwww\.|(?:\+46|\b0)[\s()-]*\d(?:[\s-]?\d){6,9}\b/i.test(t) || /[a-zåäö0-9-]\.(se|com|nu|net|org|eu)\b/.test(t);
  }
  function decide(typ, id, note, extra) {
    var box = el('p', { class: 'actions' });
    var input = note ? el('input', { type: 'text', maxlength: 500, placeholder: note, 'aria-label': note, class: 'review-note' }) : null;
    [['ja', 'Godkänn', 'btn btn-gold'], ['nej', 'Neka', 'btn btn-ghost']].forEach(function (b) {
      var btn = el('button', { type: 'button', class: b[2], text: b[1] });
      btn.addEventListener('click', function () {
        btn.disabled = true;
        api('granska', Object.assign({ typ: typ, id: id, beslut: b[0], note: input ? input.value : '' }, extra ? extra() : {})).then(function (j) {
          if (!j.success) { // låt knapparna vara kvar, så att det går att skriva en kommentar och försöka igen
            var m = box.querySelector('.form-msg') || box.appendChild(el('span', { class: 'form-msg', role: 'alert' }));
            m.textContent = ERR[j.error] || 'Det gick inte. Försök igen.'; btn.disabled = false;
            if (j.error === 'note') input.focus();
            return;
          }
          box.textContent = b[0] === 'ja' ? 'Godkänd. Slottet får ett mejl.' + (typ === 'konto' ? '' : j.live ? ' Sajten uppdateras nu och är klar om några minuter.' : ' Sajten uppdateras inom ett dygn.') : typ === 'konto' && !input.value.trim() ? 'Nekad. Inget mejl skickades.' : 'Nekad. Slottet får ett mejl.';
        });
      });
      box.appendChild(btn);
    });
    if (input) box.appendChild(input);
    return box;
  }
})();
