# Överlämning – slottsregistret.se

## Om projektet
- Ägare: Daniel Andersson, Konstad i Malmö AB (GitHub: KonstadAB). Systersajt till svenskakyrkor.se (samma grund och arbetssätt).
- Syfte utåt: register över Sveriges slott, borgar, fästningar och slottsmiljöer – vad man kan göra där (bo, spa, konferens, bröllop,
  mat, besöka, park) och "vägen in" via virtuella rundturer.
- **Huvudsyfte (står inte på sajten):** att sälja virtuella rundturer (360). Slott med rundtur lyfts fram överallt (först i listor,
  guld på kartan, startsidan), slott utan rundtur får en lugn ruta som får ägaren att vilja ha en. Daniel är underkonsult till VR Media International AB. VR Media är inte hans bolag (ägs av Elias och Jesper, hälften var).
- Framtid (beslutat 2 okt, inte byggt): inloggning för slotten (sköta sin sida), betalnivåer för synlighet, provision/förfrågningar
  för bröllop och konferens, affiliate till Booking/Expedia. Se Daniels utredning "Slottsregistret – intäktsmodeller" (Claude Docs).
- Plattform: Cloudflare (Worker med statiska filer, som svenskakyrkor.se; Daniel har Workers Paid). Senare D1/KV för konton och
  formulär, Stripe för betalningar. Inga gratistjänster med tak vi snart slår i.

## Struktur
- `data/slott.json` – grundlistan (252 slott: namn, typ, kommun, län, användning, öppet, prioritet 1–3). Källa: Claudes lista 30 sept.
- `data/manuellt.json` – rättelser per slott (qid, lat/lon, kommun, webbplats, offers/notOffers, image, article, text, skip).
- `data/rundturer.json` – granskade rundturer per slott (kind walk/look/view, provider, credit, year, embed eller null, url, title).
- `data/source/` – hämtade data (`svar.json`), matchning mot Wikidata (`matchning.json`), Street View-urval och miniatyrer.
- `tools/matcha.py` → `tools/sammanstall.py` → `data/site-data.json` → `node build.js` → `dist/`.
- `src/templates.js`, `src/assets/*` (CSS, app/sök/karta/slott/formulär-JS, SVG), `src/fonts` (Fraunces + Instrument Sans, OFL).
- `worker/index.js` (www-omdirigering, /img/ Commons-proxy, /tiles/ OSM-proxy, /api/skicka), `worker/forms.js` (formulären slott och tips).
- Kategorier (erbjudanden) räknas fram i `sammanstall.py` ur "användning" och slottets egen webbplats (nyckelord), kan rättas i manuellt.json.

## Rundturer – regel (Daniel 2 okt kväll)
- **Bara rundturer där man kan röra sig mellan platser räknas** (kind `walk`). Enstaka 360-bilder (`look`, även Kungliga slottens
  rumsvisningar) räknas inte och visas inte; de ligger kvar i rundturer.json och filtreras bort i `tools/sammanstall.py`.
  Därmed 23 slott med rundtur (var 36).
- Bjärsjölagård: startbilden vald av Daniel (pano CIHM0ogKEICAgICe6J7i-QE, riktning 252°).

## Rundturer (läge 2 okt)
- 36 slott med rundtur. Källor: Google Maps-bilder från andra än Google nära slottet (Street View-metadata i ett rutnät runt
  slottet, `streetview` i bestallning), granskade för hand via miniatyrer (Street View Static API). Bara bilder som visar slottet
  inifrån (eller inne i ruinen/fästningen) räknas; parkpromenader räknas inte. Kungliga slottens egna 360-visningar
  (vr.kungligaslotten.se) för Drottningholm, Gripsholm, Stockholms slott och Ulriksdal (öppnas i nytt fönster, inte inbäddade).
- VR Media International AB har rundturer på Gränsö slott och Svaneholms slott. Sedan 17 okt visas VR Medias egna versioner (StepInside,
  3DVista) inbäddade i stället för Google Maps, på Daniels begäran. De ligger på
  `https://googlestreetview.s3.eu-central-1.amazonaws.com/<Namn>/VR+Media+International+AB/index.htm` (Namn = Google-företagsnamnet
  utan å/ä/ö, + för mellanslag: `Svaneholm+Castle`, `Granso+Slott`). Alla 250 slott söktes av med namnvarianter 17 okt (konstad-repot,
  grenen claude/vr-media-rundturer): inga fler slott. Läckö är gjord men inte klar än (Daniel 17 okt); lägg in den när han säger till.
- Hemligheten MAPS_KEY gav tom nyckel 17 okt (grenen claude/vr-media-skanning, skanning av Street View runt slott och golfbanor,
  körs när nyckeln finns). Tidigare skanningar fick nyckeln som indata `nyckel`.
- Google-nyckeln (Daniels) skickas som indata `nyckel` till arbetsflödet Hämta data (maskeras), används i `{MAPS_KEY}`.

## Publicering
- `.github/workflows/publicera.yml`: push till `main` bygger och kör `wrangler deploy` (kräver hemligheten CLOUDFLARE_API_TOKEN).
- Workern heter `slottsregistret`, konto 36f39bea33a1d0e03815a8b01039efea.
- Formulären behöver en KV-namnrymd (FORMS) och e-post (Email Routing, MAIL/MAIL_TO) – läggs till i wrangler.jsonc när zonen finns.

## Läge 2 okt kl. 17 (flytt från chatten till Claude Code)
- Sajten ligger på provadressen https://slottsregistret.konstadab.workers.dev (Workern `slottsregistret`). Push till `main` publicerar automatiskt.
- GitHub-hemligheter finns: `CLOUDFLARE_API_TOKEN` (konto 36f39bea…, Workers + Zone Edit + DNS Edit för alla zoner) och `MAPS_KEY` (Google, Street View).
  Hemligheter kan inte läggas in härifrån (proxyn spärrar GitHubs secrets-API); be Daniel om det behövs fler.
- Cloudflare-zonen slottsregistret.se är skapad (id ea79ee838c7bee0ef2100f012784f653, status pending, namnservrar ian.ns.cloudflare.com och
  kimora.ns.cloudflare.com). Inga DNS-poster importerades (hos One.com fanns bara deras parkeringssida och MX "0 .").
- Domänen är registrerad hos One.com. Daniel stängde av DNSSEC där 2 okt kl. 16.16. DS-posten (1094 13 2 9CDD…) fanns kvar hos .se kl. 16.20. DS-posten var BORTA 3 okt 06.30 UTC (NS fortfarande One.com) – nästa steg är namnserverbytet.
  NÄSTA STEG: kontrollera DS (jsonUrls `https://dns.google/resolve?name=slottsregistret.se&type=DS`). När den är borta: guida Daniel att byta
  namnservrar hos One.com (https://www.one.com/admin/dns.do, välj slottsregistret.se, fliken Namnserver) till ian/kimora. När zonen är aktiv:
  lägg till slottsregistret.se och www som egna domäner på Workern (API: PUT /accounts/{account}/workers/domains), slå på DNSSEC i Cloudflare och
  be Daniel lägga in DS-posten hos One.com, skapa KV för formulären, Email Routing (kontakt@ → konstadab@gmail.com; nyckeln saknar Email Routing-behörighet,
  be om utökad nyckel eller ett klick), Search Console.
- Startsidan har en filmisk hero (2 okt): sju Commons-bilder (Läckö, Drottningholm, Gripsholm, Kalmar, Skokloster, Stora Sundby, Tjolöholm),
  `tools/hero.py` → `src/assets/hero/` + `src/hero.json`, `src/assets/hero.js` (övertoning var 7:e s, Ken Burns, laddar efter första bilden).
  Daniel vill ha en exklusiv känsla med guld; silver och brons finns som färger (`--silver*`, `--bronze*`) för t.ex. betalnivåer.
- Daniel tycker att designen i övrigt "hänger efter lite" – en designgenomgång av hela sajten är nästa större uppgift.
- Daniel vill inte ha mejl från misslyckade arbetsflöden: arbetsflödena ska inte misslyckas i onödan (saknad nyckel = hoppa över).

## Designgenomgång 2 okt kväll (grenen claude/project-thread-a4pzrq, inte publicerad)
- Förhandsvisning: skriv sidor i `data/source/granska.txt` och pusha på en claude/-gren → `.github/workflows/granska.yml` laddar upp
  en förhandsversion av Workern på https://granska-slottsregistret.konstadab.workers.dev (rör inte den publicerade sajten) och tar
  skärmbilder (dator + mobil, `tools/granska.mjs`) som sparas på grenen `claude/granska-bilder` (skrivs över varje gång).
- Slottens sidor: stor bild överst (bara om bilden är minst 1000 px bred, annars bild bredvid rubriken), rundturen som en välvd
  "port", "Dörren är ännu stängd"-ruta för slott utan rundtur. Den lilla kartan var tom (skripten laddades i fel ordning) – lagat.
- Kort: bilden bär kortet, ort i guld, "Kliv in"-märke med dörrikon. Två kort i bredd på mobil. Listsidor och län får bild överst.
- Startsidan: bildrutor för erbjudandena (handplockade slott i `TILE` i templates.js), länslistan sorterad på antal slott.
- För slott-sidan omgjord till säljsida (bild, siffror, tre fördelar, formulär).
- Kategorin "Bo" är bullrig (Bohus fästning, Läckö m.fl. räknas) – rättas när spa/boende kontrolleras.

## Natten 2–3 okt (samma gren, inte publicerad)
- Kategorier rensade för hand mot slottens webbplatser (`notOffers` i manuellt.json): Bo 42→35, Spa 7→5, Bohus inte Bröllop.
- Kartan: nedtonade kartplattor (CSS-filter), startvy södra/mellersta Sverige, rubrik i panelen. Kartbilden på startsidan har
  Sveriges och grannländernas konturer (`data/geo/norden.json`, Natural Earth, public domain).
- Sök (mörk rubrikdel), textsidorna (guldlinje), formulären (guldfokus) och 404 ("Här tog vägen slut", med bild och sök).
- Menyn: sökikon; i mobilmenyn även Spa och För slottsägare. Länssidan: bildrutor per län.
- Brödsmulor som strukturerad data (BreadcrumbList) på slott och listsidor.
- Bilder: Wikimedia begränsar nya miniatyrer ibland (429) – Workern försöker tre gånger, webbläsaren en gång till efter 2,5 s.
- `tools/hamta.mjs` sparar nu slutadressen (`url`) för jsonUrls, t.ex. för korta Google Maps-länkar.
- Datakontroll (natten till 3 okt): jämförde läge mot län och Wikidata-kommun, och dubbletter av Wikidata-poster.
  - Engsö slott var samma som Ängsö slott → `skip`. Rosendals slott (Skåne) gick inte att bekräfta (matchades mot
    Rosendal på Djurgården) → `skip` tills vi vet var det ligger.
  - Fjällnäs (låg i Gällivare) och Haga slott i Enköping (var Hagaslottet i Solna) → `qid: null` + rätt läge.
    `qid: null` i manuellt.json betyder nu "ingen Wikidata-post stämmer".
  - ~20 döda webbplatslänkar bytta (hovdala.se, svaneholmsslott.se, tyresoslott.se, julitagard.se, glimmingehus.se m.fl.).
    Kvar utan webbplats: Charlottenlund, Fiholm, Rödbergsfortet. Hjularöd och Sturehov blockerar bara robotar.
  - Bilder från Commons till 10 slott som saknade bild (Grönsöö, Sjöö, Yxtaholm, Wapnö m.fl.); bara 4 saknar nu bild.
  - Kommun rättad för 12 slott där Wikidata och Wikipedia var överens mot grundlistan (Boo, Haddebo, Svenstorp, Dybäck,
    Näsbyholm, Beritsholm, Tureborg, Dagsnäs, Huseby, Mem, Elghammar, Ekholmen). Koberg kvar (källorna oense).
- Sökmotorbeskrivning per slott: läge + "Här kan du bo, ha konferens …" + hela meningar ur texten upp till ~165 tecken.
- Rundturer (3 okt natt): 23 → 28 slott. Nya: Mårbacka (Kuula, 5 punkter ute och inne, inbäddad), Almnäs (Panotour med
  flygbild, länk), Glimmingehus (3D-modeller rum för rum på Sketchfab, länk). Kungliga slottens 360-visningar med flera
  punkter att gå mellan räknas nu som `walk`: Rikssalen, Gustav III:s antikmuseum, Vasa till Bernadotte, Ehrenstrahlsalongen,
  Ulriksdal. Enskilda rum utan förflyttning (Gripsholms rum, Hedvig Eleonoras sängkammare) är kvar som `look`.
  Daniel bör bekräfta att Mårbacka (5 punkter) och Glimmingehus (3D) räknas enligt hans regel.
- Större bilder (≥1280 px, valda för hand efter förhandsbild) för 14 slott som hade små bilder; 15 har fortfarande liten bild.
- Sökningen använder även andra namn från Wikidata/Wikipedia (`alts`, kan sättas för hand i manuellt.json).
- Formulären skickas med fetch (form.js) och visar fel på sidan i stället för en textsida. OBS: utan KV (bindningen
  FORMS) svarar /api/skicka 503 – formulären fungerar alltså inte förrän KV är skapat (se Att göra 2).
- Granska kan nu fotografera andra sidor (hel adress på en rad), trycka på rundturens startknapp (`/slott/x/ start`) och
  provskicka ett formulär (`/tipsa/ skicka`).
- Länssidorna har en ingress byggd av registret (kända slott, hur många man kan bo på / gifta sig på / besöka).
- Bilder: första gången en miniatyr begärs kan Wikimedia svara 429, och Cloudflares cache gäller bara per datacenter.
  Långsiktigt bättre: lägg miniatyrerna i R2 (en gång hämtad = sparad för alla). Kräver att Daniel slår på R2 i
  Cloudflare (betalkort/villkor) – föreslå när domänen är klar.
- Sökningen i hamta.mjs (DuckDuckGo) försöker igen vid 202 och har en tidsgräns på 12 min, så körningen aldrig går över tid.
  Gissa hellre adresser direkt med `textPages` – snabbare och säkrare.

## Att göra
1. Daniel: Cloudflare-nyckel som GitHub-hemlighet → skapa zonen slottsregistret.se, byt namnservrar hos registraren, publicera.
2. KV för formulären, Email Routing (kontakt@ → konstadab@gmail.com), Search Console.
3. Fler rundturer: slottens egna sidor (fler undersidor), Matterport/Kuula/3DVista-sökning, VR Medias egna listor.
4. Spa och boende behöver kontrolleras slott för slott (bara 7 spa hittades automatiskt).
5. Etapp 2: konton för slott, förfrågningar bröllop/konferens, affiliate-länkar.

## SEO-genomgång (22 oktober 2026)
Gjort 22 okt: sitemap har inget `lastmod` längre. Dagens datum på alla adresser vid varje bygge gjorde datumen meningslösa för Google (samma ändring som på svenskakyrkor.se). **Obs:** Publicera-körningen blev grön (26 s), men slottsregistret.se visade fortfarande 17 okt-versionen kl. 12.10 (sitemap med `lastmod` 2026-10-17). Troligen saknas hemligheten CLOUDFLARE_API_TOKEN, så att steget hoppades över (se Att göra 1). Kontrollera hur 17 okt-versionen kom ut och publicera igen.

Att göra. Daniel 22 okt: inget mer byggs före lördag natt 24–25 okt, när han får ny användning. Grunden (egna titlar, canonical, en H1, BreadcrumbList, platsdata, alt-texter) är bra.
1. **Search Console och Bing Webmaster Tools** saknas. De kräver Daniels godkännande en gång, som för svenskakyrkor.se.
2. ~~**Tunna sidor.**~~ Gjort 26 okt (se nedan).
3. ~~**Om, Kontakt, Integritet, Sök och Tack**~~ Gjort 26 okt (se nedan).
4. **Slottsidornas text:** kontrollera hur mycket som är unikt jämfört med Wikipedia. Text som redan finns på nätet rankar sämre än originalet.
5. **Länkar utifrån:** ett märke eller en länk som slotten kan sätta på sin egen sajt, turistorganisationer och VR Media.

### 26 okt: SEO-pass, punkt 2 och 3 (grenen hq/seo-pass-pa-slottsregistret-se-repo-kons-2610261042, inte publicerad)
- **Ingresser** på alla 19 länssidor, 104 kategorisidor per län och de 10 kategorisidorna för hela Sverige (133 sidor). Byggs i
  `src/ingress.js` ur `site-data.json` vid varje bygge (inga handskrivna texter, `sammanstall.py` kördes inte). Innehåll: antal,
  kända namn med kommun, typ och århundrade, vad slotten dessutom erbjuder (med länkar till kategorisidorna), slott med rundtur
  (eller närmaste slott med rundtur), privata/delvis öppna, slott inom fem mil, närmaste slott och län utanför länet. Ordval väljs
  med en slumpgenerator som utgår från sidans adress, så att samma sida alltid får samma text men sidorna skiljer sig åt.
  Ingressen visas under sidhuvudet, före länets mätare och knapparna. Sidornas korta ingress i sidhuvudet och beskrivning är oförändrade.
- Ord i ingressen: 134–238 (127 av 133 sidor ≥ 150). Lägst: Slott att besöka i Örebro län, Kalmar län och Värmland (två–tre slott).
  Innehållstext totalt (utan kortlistan) är minst 169 ord på alla sidorna.
- Sidor med ett enda slott (Jämtland, Norrbotten, Västernorrland och ett fyrtiotal kategori/län-sidor) får ett porträtt av slottet,
  närmaste slott och län utanför samt rundtur i närheten. De håller längden men blir naturligt mer lika varandra; mer unik text där
  kräver uppgifter vi inte har (egna beskrivningar).
- **Egna titlar och beskrivningar** för Om, Kontakt, Integritet, Sök och Tack (127–148 tecken).
- Rättat: `kommunLabel` skrev "Kalmars kommun" – nu "Kalmar kommun" (syns även på slottssidorna).
- `data/source/granska.txt`: Skåne, bröllop i Skåne, bo på slott i Södermanland och Jämtland för förhandsvisning. Pushad även som
  `claude/granska-seo-pass-2610` för att starta Granska, men inga nya skärmbilder kom på `claude/granska-bilder` inom en kvart
  (körningen syntes inte härifrån). Sidorna fotograferades i stället lokalt (dator och mobil) och såg rätt ut.

Nästa steg: Daniel läser några sidor (t.ex. /lan/skane/, /brollop-och-fest/skane/, /lan/jamtland/) och säger till om tonen; sedan publicera.
Vill man justera formuleringar finns alla varianter samlade i `CAT` och funktionerna i `src/ingress.js`.

## 3 okt förmiddag
- Daniel: Mårbacka räknas som rundtur; Glimmingehus 3D räknas inte (kind '3d', visas inte; kan bli en egen 3D-del). Slottens egna turer före Google Maps.
- Daniel vill att VR Medias egna StepInside-turer (Svaneholm, Läckö m.fl.) ersätter Google-turerna. vrmedia.se är en JS-app som inte går att läsa via hamta; behöver länkarna från Daniel eller skärmbild via granska.
- Allt från natten publicerat 3 okt på Daniels begäran.

## 6 okt: leta fler rundturer (grenen claude/project-thread-y52k5g, publicerad 17 okt)
- Nytt i `tools/hamta.mjs`: `tourScan` – läser startsidan + upp till 40 undersidor på en webbplats och söker hela koden efter
  kända rundtursleverantörer (Matterport, Kuula, 3DVista, krpano, StepInside, Street View-inbäddningar m.fl.).
- Körd på alla 141 slott med webbplats, ett tjugotal kataloger/museer och svenska 360-fotografers sidor. Webbsökningar slott för slott
  gav inget. Slutsats: nästan inga svenska slott har egen rundtur på sin webbplats (bra säljläge för VR Media).
- Nya: Häringe slott (3DVista av OneManWork, inbäddad, nedre/övre våningen/kavaljersflygeln) och Malmöhus (Malmö museers egen tur,
  Kungsvåningen m.fl., går före Google-turen). Kärnan: en Google 360-bild per våning på karnan.se, inte länkade → `look` tills Daniel säger annat.
- Prövat utan resultat: Karlskrona 360 (Drottningskär/Kungsholm bara en flygbild var), Stola "Rundtur" (bildgalleri), Huseby "rundtur" (text),
  Kungliga slottens 360-lista (laddas med JS, inga nya adresser hittade). Borgholm: möjlig 3D-modell på Sketchfab (okontrollerad).
- Daniel 6 okt: Kärnan räknas inte (ligger kvar som `look`). VR Medias turer (credit "VR Media") sorteras först bland slott med rundtur,
  Svaneholm först på startsidan. Läckö: VR Medias egen länk saknas fortfarande. Excel-lista över alla slott med kontaktuppgifter
  (hämtade från webbplatserna) i projektmappen listor-6-okt/.

## 17 okt: publicerat
- Ändringarna från 6 okt (Häringe, Malmöhus, VR Media först, Svaneholm överst) publicerade 17 okt på Daniels begäran, ihop med VR Medias egna
  turer för Svaneholm och Gränsö. `site-data.json` är 6 okt-versionen plus de två turerna. Obs: kör man `tools/sammanstall.py` nu ändras
  kategorierna för åtta slott (Sofiero, Bäckaskog, Ovesholm, Högestad, Skottorp, Solliden, Rockelstad, Tistad), eftersom svar.json fick nya
  webbplatstexter vid kontakthämtningen 6 okt. Granska dem innan nästa omkörning publiceras.

## 6 okt: domänen live (grenen claude/project-thread-a4pzrq)
- Namnservrar bytta hos One.com (Daniel 4 okt); zonen aktiv i Cloudflare. slottsregistret.se och www kopplade till Workern 6 okt.
- DNSSEC påslaget i Cloudflare; DS-posten (2371 13 2 8449D7BA…) syns hos .se (kollat 25 okt). Daniel 25 okt: inget mer görs hos One.com.
- tools/cloudflare.mjs fyller {zone}/{account} även i anropets innehåll. Kör aldrig hamta och cloudflare samtidigt (båda sparar på grenen).

## 29 okt – 2 nov: e-post, sökmotorer, förfrågan (publicerat)
- kontakt@slottsregistret.se: alias på daniel@konstad.se i Konstads Google Workspace (slottsregistret.se är sekundär domän,
  verifierad). Posten tas emot av Cloudflare Email Routing (MX ligger kvar hos Cloudflare, regel kontakt@ → daniel@konstad.se),
  så att formulärens send_email fortsätter fungera. SPF har include:_spf.google.com, DKIM google._domainkey är inlagd.
  Gmail-filter (to:kontakt@ och from:formular@) lägger posten i etiketten Slottsregistret.
- Formulären mejlar nu daniel@konstad.se (wrangler.jsonc MAIL_TO och destination_address).
- Google Search Console (domänegendom, daniel@konstad.se) och Bing Webmaster Tools: webbplatskartan inläst, 391 sidor.
- Förfrågan om bröllop, fest och konferens (formuläret `forfragan`) på de 68 slott som erbjuder det. Daniel 2 nov: lova
  "svar inom ett par vardagar" men aldrig att vi kontaktar slottet åt besökaren.
- Startsidans rundturer och "Fler slott i närheten" visar hela rader (fyra i bredd). Kartbilden fyller rutan.
- Större bilder för Stora Wäsby, Salnecke, Dalaborg och Stora Hästnäs (manuellt.json + bara bildfälten i site-data.json;
  en full omkörning av sammanstall.py ändrar även erbjudanden för flera slott – granska innan den publiceras).
- Väntar: Läckö och ev. fler VR Media-turer (Daniel frågar sin grupp).

## 2 nov: genomgång av rundturerna
- Daniels regel: bara sammanhängande rundturer räknas (flera bilder man kan gå mellan), aldrig en ensam 360-bild.
- Googlebilder kontrolleras med Googles `photometa`-adress via `jsonUrls` (se git-historiken 2 nov): grannbilderna (andra `CIHM…`-id före den långa A-raden) visar om bilden hänger ihop med andra. Kräv minst tre bilder.
- Panotour/krpano: räkna `<scene` i `…data/…_vr.xml`.
- Satt till `look` (visas inte): Bosjökloster, Borgholm, Visingsborg, Vadstena, Linköping, Mälsåker, Venngarn, Vaxholm, Gävle, Almnäs, Drottningholms och Skoklosters Googlebilder.
- Nya: Skokloster (Google Arts & Culture), Mauritzberg (slottets Panotour), Bäckaskog (GS360), Drottningholm Hedvig Eleonoras sängkammare (5 scener).
- Bara rundturerna i site-data.json patchades (inte hela sammanstall.py, som ändrar erbjudanden).

## Google-räkningen 2 nov (grenen claude/google-turer-nov)
- Ny genomsökning runt Googles egen punkt för varje slott (tät sökning ca 100 m, även ägaruppladdade bilder, CIHM), turer följda via
  länkarna, bara ihopkopplade grupper om minst 3 bilder och med bilder inomhus. Varje kandidat granskad för hand via miniatyrer.
- Tillagda (walk): Tyresö slott (slottets egen tur), Sundbyholms slott, Nynäs slott, Hovdala slott, Tullesbo, Stegeborgs slottsruin
  (inne i ruinen under skyddstaket). 28 → 34 slott med rundtur.
- Inte tillagda: Öster-Malma, Ekenäs, Karlbergs slott (bara utomhus); Glimmingehus (inomhus bara besökscentrets butik);
  Läckö (View360-tur finns, men VR Medias egen ska in när Daniel säger till).
- site-data.json lappades bara med turerna: en ny körning av sammanstall.py ändrade även erbjudanden för åtta slott
  (Sofiero, Backaskog, Övedskloster, Högestad, Solliden, Rockelstad, Tistad, Ängsö), det är inte med här och bör ses över separat.
- Herrgårdar med Google-tur som inte finns i listan än: Toftaholm, Söderfors och Fredensborg (alla VR Media), Skytteholm,
  Siggesta, Riddersvik, Hooks, Tokeryd, Friibergh, Hofsnäs, Baldersnäs, Ulfshyttan, Cedergrenska tornet, Stora Nyckelviken, Örestens fästning.
- Tillägg samma kväll (Daniel 2 nov): tre herrgårdar med VR Media-turer inlagda som nya poster: Toftaholm och Fredensborg (VR Medias
  egna 3DVista-versioner på S3), Söderfors (VR Medias tur på Google Maps, källarbaren; S3-version hittades inte under namnvarianter).
  Läckö har fått View360-turen från Google tills VR Medias egen är klar (Daniel: byt när den kommer). Nu 253 slott, 38 med rundtur.
  Fredensborg saknar Wikidata-post och bild; kort text i manuellt.json.
- 3 nov (Daniel: "kör på"): elva herrgårdar till med riktiga Google-turer (granskade för hand): Cedergrenska tornet, Skytteholm, Stora Nyckelviken,
  Riddersvik, Friibergh, Siggesta, Hooks, Tokeryd, Baldersnäs, Hofsnäs, Ulfshyttan. Läge och webbplats från Google Places, korta texter i
  manuellt.json där Wikipedia saknas. Bortsorterade (bara utomhus): Nolhaga, Örestens fästning. Nu 264 platser, 49 med rundtur.
- 3 nov: Linköpings slott tillbaka som walk på Daniels begäran (14 ihopkopplade bilder enligt länkarna i Maps). Publicerat samma dag.

## 3 nov: erbjudanden, egna texter, konton
- **Erbjudanden granskade slott för slott** (Daniel: "gå igenom noga så att vi inte har fel"): `data/erbjudanden.json` har för varje slott
  webbplats, erbjudanden med källa (URL + citat), vad som togs bort och varför, osäkerheter och korta fakta. `tools/sammanstall.py`
  använder den före allt annat (typtaggarna kungliga/borgar/fästningar räknas fortfarande ut). Underlaget: alla slottens webbplatser
  lästa med `siteRead` (hamta.mjs → `data/source/webbplatser/<id>.json`), sidor som byggs med JavaScript med granska.mjs " text".
- **Egna texter** (`data/texter.json`, sektioner + källor) till alla 264 slott, skrivna från källorna; visas i stället för Wikipedias
  inledning, med källor under. Obs: sv.wikipedia gick inte att läsa med WebFetch, så historiken bygger på inledningarna, engelska
  Wikipedia, länsstyrelser och slottens sidor. Kan fördjupas genom att hämta hela artiklarna via Actions.
- **Konton för slotten** (påslagna 3 nov): `worker/konto.js`, `migrations/0001_konton.sql`, sidorna `/konto/`, `/konto/ansok/`,
  `/konto/granska/` (`src/assets/konto.js`). Inloggning med e-postlänk från konto@slottsregistret.se (Cloudflare Email Service,
  bindningen EMAIL; svar går till kontakt@); slottet ansöker, Daniel (ADMIN_EMAILS = daniel@konstad.se) godkänner i /konto/granska/;
  slottets ändringar granskas innan de syns; godkända uppgifter hämtas från `/api/profiler.json` vid publiceringen
  (`data/slottsprofiler.json`), som nu också körs varje natt 03.17 UTC (hoppar över om hämtningen misslyckas).
  - Workers Paid finns (Daniel betalar 5 USD/mån). Email Sending onboardad för slottsregistret.se (cf-bounce-poster).
  - API-nyckeln "Edit Cloudflare Workers" (den GitHub använder) har fått Account · D1 · Edit.
  - D1 `slottsregistret` id 9c9bc08f-b808-44e7-b8a9-975232cdef40 (WEUR). Tabellerna skapades direkt via API:t (inte
    `wrangler d1 migrations apply`, så tabellen d1_migrations saknas: nästa migrering körs på samma sätt, eller skapa d1_migrations först).
  - Läs eller ändra databasen: `api POST /accounts/{account}/d1/database/<id>/query {"sql":"…"}` i cloudflare-kommando.txt.
  - Prov 3 nov i förhandsversionen (hela flödet: ansökan → godkänn → inloggning → slottet skickar text → godkänn → profiler.json),
    provdata raderad efteråt. Granska-verktyget kan nu `loggain`, `ansok`, `profil`, `godkann` (se tools/granska.mjs); länkarna läses i
    Daniels Gmail (Gmail-kopplingen).
  - Obs: `data/slott.json` används av kartan/sökningen; kontonas lista heter `data/konto-slott.json`.

## 3 nov 2026: tipsformuläret kunde skickas tomt (grenen hq/ratta-tipsformularet-pa-slottsregistret--2611032320, inte publicerad)
- Problem: två tips "En rundtur som saknas" kom in utan text. Fälten stämmer mellan sidan och workern (`meddelande` skickas som
  formdata och läses med `formData()`). Felet var att beskrivningen inte var obligatorisk, så ett tips med bara "Det gäller" ikryssat gick igenom.
- Trolig källa till just de två tipsen: Granskas provskick mot riktiga sajten 2 nov (`https://slottsregistret.se/tipsa/ skicka`,
  commit cf3dfeb) körs både i dator- och mobilvarvet och fyller bara i obligatoriska fält. Två tomma tips stämmer med det. Inte bekräftat
  mot tidsstämplarna i KV (går inte att nå härifrån; kör `formular` i tools/cloudflare.mjs för att jämföra med 2 nov ca 15.00 UTC).
- Rättat: textrutan på /tipsa/ är obligatorisk (`required`), och workern kräver `meddelande` för `tips`. Tom text eller bara blanksteg
  ger formulärets befintliga felmeddelande ("Fyll i de obligatoriska fälten …"). Inga nya texter; etiketten "Beskriv gärna" är kvar
  (Daniel kan vilja ändra den så att den inte låter frivillig).
- Testat lokalt: `node build.js` utan fel; workern med exempelanrop (texten finns i det som sparas i KV och i mejlet, tomt ger 400
  `required`); sidan i Chromium (tom ruta stoppas av webbläsaren, blanksteg ger felrutan, med text kommer man till /tack/).
- Obs: provskick med Granska fyller nu även textrutan ("Test från granskningen") – sådana tips går fortfarande in i KV/mejl som riktiga.
- Nästa steg: Daniel granskar PR:en och publicerar.

## 10 nov: e-postsignatur
- Bilden ligger på https://slottsregistret.se/signatur/slottsregistret-signatur.png (src/signatur/, kopieras utan hash i build.js). Källa: tools/signatur.html.
- Signaturen (HTML) följer Konstad-signaturens upplägg: bild, Daniels foto (konstad.se/signatur/daniel.png), namn, Slottsregistret.se, 0739-14 04 50, kontakt@slottsregistret.se.
- Förfrågningar från sajten: ge aldrig slottet kundens uppgifter innan Daniel har en överenskommelse (Gunnebo 10 nov).

## 10 nov: besöksstatistik
- **16 nov: Fathom ersätter Cloudflare Web Analytics** (Daniels beslut). Skriptet läggs in via `fathomSiteId` (SAUNKNRJ) i site.config.json. Sajten fanns redan i Daniels Fathom-konto (app.usefathom.com, 50 sajter ingår). Cloudflares räknare räknade inte EU-besökare. Robotstatistiken hämtas fortfarande från Cloudflare-zonen. Samma dag: Cloudflare Web Analytics för slottsregistret.se satt till Disable i dashboarden, och Fathoms rapporttidszon satt till Europe/Stockholm. Fathom fick sidvisningen direkt (kontrollerat i webbläsaren). Fathoms egna veckomejl går till konstadab@gmail.com, alla sajter, och de är avstängda.
- **16 nov: veckomejl från Fathom** (Daniel sa ja). En egen e-postrapport i Fathom: daniel@konstad.se, varje vecka, bara slottsregistret.se. Måndagsrapporten läser det mejlet via Gmail (från usefathom.com); om det inte kommit, läs Fathom i Daniels Chrome. Robotar, formulär och Search Console hämtas som förut. Fathoms veckomejl kommer måndag kväll (cirka 22 UTC), så den schemalagda veckorapporten körs tisdagar 08:46 från och med 24 nov.
- Cloudflare Web Analytics (site_tag f16fe1ec…, token 133e60e5…) fanns sedan 4 okt med automatisk inläggning, men den gav nästan ingen data eftersom Workern serverar sidorna. Nu ligger beacon-skriptet i varje sida via `cloudflareAnalyticsToken` i site.config.json. Den automatiska inläggningen står på "lite" (utan EU-besökare). Nyckeln får 403 på rum/site_info, så det går inte att ändra via API:t. Det spelar ingen roll, eftersom vår egen snippet räknar alla.
- 16 nov: Web Analytics räknar inte besökare i EU (inställningen "lite"/"excluding visitor data in the EU" på sajten). Nyckeln får 403 på att ändra den, så Daniel ändrar i dashboarden. Tills dess räknas svenska besökare ur zonens httpRequestsAdaptiveGroups (html, eyeball, land SE, utan robotar).
- Statistik läses med GraphQL via cloudflare-kommando.txt: zonens httpRequests1dGroups (räknar med robotar) och kontots rumPageloadEventsAdaptiveGroups (riktiga besökare). Siffror visas aldrig publikt (Daniels regel 5 nov).

## 10 nov: SEO – Bing, IndexNow, guider, antal gäster
- Bing Webmaster Tools: Daniel importerade slottsregistret.se från Search Console (10 nov).
- IndexNow: nyckelfilen skrivs av build.js; publicera.yml anmäler alla adresser i sitemap efter varje push till main.
- Guider under /guider/ (src/guider.js): gifta sig på slott, bo på slott, slott med spa, konferens på slott, slott med barn, slott nära Stockholm/Göteborg/Malmö (listorna i stadsguiderna räknas fram ur avståndet). Daniel 10 nov: fyll gärna på med fler guider när de fyller en funktion. Bara uppgifter från erbjudanden.json/slottens sajter. Länk från kategorisidorna och sidfoten.
- data/kapacitet.json: antal gäster för fest och konferens för 63 slott, med källa och ordagrant citat från slottens egna sajter. Visas i faktarutan på slottssidan (festText/konferensText) och som lista i bröllopsguiden (fest ≥ 150). Medvetet utelämnade vid osäkerhet (Åkeshov fest, Salsta, Hooks, Nya Älvsborg, m.fl.). Justerat för hand: Övedskloster 150 (bröllopssidan), Vadstena 400–600, Torup 400, Jordberga (bord för 150).

## 10 nov: tre granskare och rättningar (publicerat)
Tre agenter granskade sajten som besökare, som Google och som slottsägare. Betyg: besökare 6,5, SEO 6,5, slottsägare 5.
Rättat utifrån granskningen:
- Faktarutan räknas om i build.js:
  - "Öppet för besök" och "Används i dag" följer nu de verifierade erbjudandena, inte gamla Wikidata-värden. En del slott stod som "Privat" fast de är hotell. Det nya värdet "Bokning" visas som "För bokade sällskap".
  - "Byggt" visar inte längre Wikidatas avrundade sekelårtal (1300, 1600 …). Där våra texter ger ett säkrare årtal står det i BUILT i build.js.
  - Fotografernas namn rensas från Commons engelska standardfraser (`cleanArtist` i src/lib.js).
- Slottssidan:
  - Rutan om rundtur, när slottet saknar en, heter nu "Ingen virtuell rundtur ännu". Den är mindre och ligger längst ner, efter förfrågan.
  - Knappen "Skicka förfrågan" finns i sidhuvudet.
  - "Fler slott i närheten" visar de närmaste först, med avstånd i km.
  - Titeln har formen "Namn i Kommun – bröllop och boende". Slott som är öppna för besök har "besök" först.
  - JSON-LD: TouristAttraction bara för slott som går att besöka, EventVenue och maximumAttendeeCapacity för slott som tar bröllop och konferens.
- Förfrågan: texten säger att Slottsregistret svarar, inte slottet, och att vi tipsar om andra slott. Det följer Daniels regel om leads.
- Listsidorna: första stycket av ingressen står ovanför listan, resten under. Procentsiffrorna är borttagna, och du/ni blandas inte längre.
- Guider:
  - "Guider" finns i menyn, och startsidan har en rad med guiderna.
  - Läns- och kategorisidor i Stockholm, Uppsala, Sörmland, Västra Götaland, Halland och Skåne länkar till "Slott nära …" (fältet `near` i src/guider.js).
  - Guiderna "Så bor du på slott" och "Så väljer ni slott för konferensen" har fått egna rubriker, så att de inte krockar med kategorisidorna.
- Sökningen (src/assets/app.js):
  - Län med två ord fungerar.
  - göteborg, gbg, malmö och sthlm ger slotten inom 6–7 mil och länkar till "Slott nära …".
  - barn, familj och lekplats leder till barnguiden.
  - Små stavfel hittas också ("gunebo").
- SEO:
  - /tack/ har noindex.
  - /sok/ är inte längre spärrad i robots.txt, eftersom sidan redan har noindex.
  - Alla sidor har max-image-preview:large.
  - *.workers.dev får X-Robots-Tag noindex (worker/index.js).
- Kapacitet:
  - Nääs rättat till 140 vid fest, bara sommartid (det stod 200).
  - Tillagt: Nya Älvsborg 200–500, Carlsten konferens 20–200, Bohus 90.
- Bilder: Fredensborg, Riddersvik, Baldersnäs och Hofsnäs har fått Commons-bilder (`image` i data/manuellt.json och site-data.json).
  - Friibergh, Tokeryd och Johannesberg har inga fria bilder: inget på Commons, i Kulturmiljöbild eller via Openverse.

Kvar att besluta:
- Slottsägarna vill längre fram ha en egen statistiksida.

- Antal gäster (från data/kapacitet.json) visas nu också i en ruta "Så många får plats" vid förfrågan, eftersom faktarutan hamnar långt ner på mobilen (Daniel hittade inte siffran, 10 nov).

Länkarbetet: listan över sajter som kan länka till oss, mejlmallar och en plan finns i Claude-dokumentet "Länkplan Slottsregistret". Ingen är kontaktad än.

## 23 nov: konkurrentanalys och förfrågan överallt (grenen claude/project-thread-wtnj7g, inte publicerad)
- Konkurrentanalys (Claude Doc "Slottsregistret – konkurrentanalys november 2026"): Venuu största hotet, ingen annan använder 360-turer.
- Integritet (Daniel 23 nov): inget löfte om att inte lämna ut uppgifter. I stället en obligatorisk kryssruta `samtycke`: besökaren godkänner att vi
  vidarebefordrar uppgifterna till slott och arrangörer. Daniels interna regel gäller ändå (till slottet först när avtal finns).
- Nytt formulär `forslag` ("Få förslag på slott", `suggestForm` i templates.js): startsidan, kategorisidorna bröllop/konferens/bo/spa
  (även per län), alla länssidor, guiderna (utom barnguiden) och slottssidor där slottet inte själv tar bröllop/konferens
  (`nearSuggest`, antal slott inom 5 mil, länet förvalt). Fält: vad, område, datum, flexibelt, gäster, övernattning, budget.
- Slottssidan: "Skicka förfrågan" är huvudknappen; "Slottets webbplats" ligger i faktarutan när slottet tar förfrågningar.
  Privata hem: "Privat bostad" i rubriken och ingen "Hitta hit". Fast knapp längst ner på mobilen (`.sticky-cta`).
  Kryssruta "Tipsa mig om liknande slott i närheten" i förfrågan.
- Bekräftelsemejl till besökaren (forfragan och forslag) via bindningen EMAIL från kontakt@slottsregistret.se, bara fasta texter.
- Fathom-händelser: klick på `data-ev` (förfrågan, slottets webbplats, boka, rundtur), "Ser formulär", "Börjar fylla i", "Skickat".
- 23 nov, andra omgången (publiceras när Daniel säger till):
  - `data/praktiskt.json`: rum, bäddar och "från"-priser (bröllop, konferens, boende) för 52 slott, med källa och ordagrant citat från
    slottens egna sajter (kontrollerat 23 nov). Visas i faktarutan och i rutan "Bra att veta" vid förfrågan (`practicalRows`).
    Osäkra/motsägelsefulla uppgifter utelämnade (Hässelby, Häringe, Ekolsund, Ericsberg m.fl.; Johannesbergs rum kom från en jobbannons).
  - Förfrågan: kryssa i upp till fyra närliggande slott som tar samma sak (`alsoAsk`, fältet `fler`).
  - Åtta nya guider (src/guider.js `niche`): bröllop/konferens på slott nära Stockholm, Göteborg, Malmö, bröllop med övernattning,
    kickoff och konferens med övernattning. Listorna räknas fram ur erbjudanden och kapacitet.
  - Bröllops-, konferens-, bo- och spasidorna: rutan "Titta in innan du frågar" om hur många som har rundtur.

## 23 nov: kvalitetsgranskning av rundturerna
- Alla 41 slott med rundtur öppnades och bedömdes (typ av 360, fotograf, rum, inne/ute, betyg). Listan: projektfilen
  `rundturer-23-nov/rundturer-granskning.xlsx`.
- Daniel valde att ta bort sex turer (satta till `look` i rundturer.json, bara turerna lappade i site-data.json): Trollenäs (visade Näs kyrka),
  Helliden, Hovdala, Stegeborg, Nynäs och Mårbacka. Nu 35 slott med rundtur.
- Kungliga slottens Gustav III:s antikmuseum visade svart bild vid två försök 23 nov – kontrollera.

## 1 dec: tillväxtplanen steg 1 (grenen claude/project-thread-0d6e23, publicerad 10 dec)
Plan (Claude Doc "Slottsregistret – plan för fler besökare som stannar", https://claude.ai/artifact/NTog9k9N7ftTN1WXPa4D2Y). Daniel 1 dec: ja till steg 1, och ja till namn och foto som redaktör.
- Slottssidan: "Slott i närheten" (4 kort, `nearStrip`) efter första textstycket; knappen "Slott i närheten" överst på slott som inte tar förfrågningar;
  rutan "Hitta fler" (`moreLinks`) med länets kategorisidor, "… nära Stockholm/Göteborg/Malmö"-guider och länet; raden "kontrollerade vi … den 3 november 2026" (erbjudanden.json `checked`).
- Förslagsformuläret i två steg (`form-steps`, form.js): vad/var/gäster → namn/e-post; resten under "Fler detaljer (frivilligt)". Utan JS syns allt.
- Titlar: kategori- och länssidor med antal slott ("Bröllop och fest på slott i Skåne: 16 slott"); `inCounty` ger "på Gotland" och "i Stockholms län" (län som heter som en stad).
- Redaktör: src/assets/daniel.png (från konstad.se/signatur), Daniel med foto vid formulären, byline på guiderna, /om/ med "Så kontrollerar vi uppgifterna" och Person/Organization-data.
- Bilder: alt = slottets namn på korten.
- Fathom-händelser: "Läser 25/50/75/100 %: <sidtyp>", "Klick: slottskort (…)", "Klick: slott i närheten (…)", "Klick: hitta fler", "Klick: hitta hit", "Förslag: steg 1 klart", "Stoppat av fält: …".
- Jul och nyår: data/jul.json (204 erbjudanden från 68 slott, källa + ordagrant citat; alla 175 webbplatser lästa 1 dec via hamta: startsidor + jul-/nyårssidor, utdrag av fyra agenter).
  Guiden /guider/jul-och-nyar-pa-slott/ (julGuide i src/guider.js, Event-data), ruta "Jul och nyår 2026" på slottssidan, säsongsband på startsidan.
  Det som har varit faller bort vid varje bygge (S.today), och allt försvinner efter 7 jan 2027. Utan år på sidan visas bara julbord och presentkort, med en notis.

## 10 dec: läge och ägare i slottssidornas rubriker (grenen claude/project-thread-a4pzrq, publicerad 10 dec efter Daniels ja)
Search Console 8 nov–5 dec: 32 700 visningar, 180 klick (0,6 %). Slottsnamn ligger på plats 7–12 men får nästan inga klick;
många söker "var ligger X", "vem äger X", "X öppettider" och korsord ("slott 9 km sydväst om Norrköping", Löfstad, ~500 visningar/mån).
- data/orter.json: kommunernas centralorter (mittpunkt från OpenStreetMap place=city/town via Overpass-servern maps.mail.ru,
  invånare från Wikidata, se data/tatorter.json). Undantag där centralorten inte heter som kommunen (Haninge → Handen, Håbo → Bålsta,
  Gotland → Visby m.fl.). Järfälla saknas (Jakobsberg finns inte som ort i OSM) och får bara kommunen.
- `placeOf` (src/lib.js): "9 km sydväst om Norrköping", eller "i Kalmar" inom 2,5 km (i Stockholm/Göteborg/Malmö: hela kommunen). Över 35 km: bara kommunen.
- data/fakta.json: `owner` (92 slott, "ägs av …"/"förvaltas av …" ur våra egna texter; enskilda personer utelämnade utom kungen)
  och `place` (handplockade lägen: Löfstad 9 km enligt Wikipedia, Gripsholm i Mariefred, Carlsten i Marstrand).
- Rubrik: namn + läge + upp till två erbjudanden (privata slott: "historia och ägare"), högst 65 tecken.
  Beskrivning: läget, rundturen, högst tre saker att göra eller "Privat bostad, inte öppet för besök", ägaren. Faktarutan: Ägare och Läge.
- Förhandsgranskat på granska-slottsregistret.konstadab.workers.dev 10 dec (Löfstad, Vegeholm, Gripsholm, Kärnan).
- Öppettider har vi inte (de ändras per säsong) – nästa steg vore att läsa dem från slottens webbplatser.

## 28 dec: slotten lägger in bilder, antal och länkar själva (publicerat 28 dec efter Daniels ja)
- Bakgrund: Kastellet Bed & Breakfast (Vaxholm) ska bjudas in att sköta sidan om Vaxholms kastell som första riktiga test. Daniel vill att
  slotten själva ansvarar för bilder och uppgifter. Finns flera verksamheter på ett slott ska den som driver boendet ha kontot.
- **Bilder**: högst 12 per slott, minst 800 px. Webbläsaren förminskar till 2000 och 800 px (JPEG, platsuppgifter i filen följer inte med),
  `POST /api/konto/bild` sparar i R2-hinken `slottsregistret-bilder` (bindningen IMAGES). Tabellen `images` (migrations/0002_bilder.sql,
  skapad via API:t) visar vem som laddade upp och vem som intygade rätten, och när. `/slottsbilder/<id>-l.jpg` och `-s.jpg` visas för andra
  först när Daniel har godkänt. Borttagna bilder raderas efter tre dagar, uppladdade som aldrig skickas in efter 30 (`sweepImages`).
- Slottet kan låta sin första bild ersätta Commons-bilden överst på sidan (liggande, minst 1200 px bred). Korten i listorna har kvar Commons.
- **Nya fält**: rum, bäddar, gäster (fest och konferens) och högst fem länkar med egen text. Slottets tal går före
  `praktiskt.json`/`kapacitet.json`. Spårning (utm_) tas bort ur länkarna.
- Nekade ändringar ligger kvar i slottets formulär. Granskningen säger till om slottet har skickat in en nyare version.
- Rättat samtidigt: raden "Slott i närheten" gjorde slottssidorna bredare än skärmen på mobil.
- Daniel (administratör) kan öppna och ändra vilket slott som helst med `/konto/?slott=<slug>`.
- Daniel provade kontot i förhandsversionen 28 dec: fungerar. **Hans beslut: gästerna ska inte enkelt kunna kontakta eller boka hos slottet
  direkt.** Bokningsknapp och e-post ingår därför inte i gratiskontot (servern tar bort dem). Huvudnumret (växeln) och webbplatsen visas:
  besökaren ska inte uppleva att vi försvårar kontakten, utan välja oss för att vi ger något extra. Kontaktuppgifter i slottets texter är
  tillåtna men påpekas i granskningen, där Daniel kan ändra texten innan han godkänner.
  Slott med överenskommelse läggs i `DIRECT` i worker/konto.js. Bilder och grundläggande uppgifter ska alltid vara gratis; vad som ska kosta är
  inte bestämt.
- **Automatiska mejl till slottet** (publicerat 28 dec; Daniel: automatisera allt som går): när uppgifter godkänns, godkänns med ändring eller nekas, och när en
  ansökan godkänns. Nekar eller ändrar Daniel krävs en kommentar om varför, som följer med i mejlet. En ansökan som nekas utan kommentar ger inget
  mejl (skräp). Svar på mejlen går till kontakt@.
- **Direkt publicering** (Daniel 29 dec: varje godkännande ska upp på sajten omgående): `publish()` i worker/konto.js startar Publicera via GitHub
  med Workerns hemlighet `GITHUB_TOKEN` (fine-grained, bara detta arkiv, Actions: write; inlagd av Daniel och provad 29 dec: ett godkännande startade uppdateringen direkt, klar på en halv minut). Utan den
  tas ändringen med i dygnskörningen, som GitHub ofta startar först på förmiddagen. För hand: `gh api -X POST …/publicera.yml/dispatches -f ref=main`.
- **Vaxholms kastell** (första slottet med eget konto, Johan Blomqvist, Kastellet B&B) publicerat 29 dec. Mat på ön bara för förbokade grupper, så
  "Restaurang eller kafé" är borttaget. Konferens, mat och festlokal sköts av Strömma, B&B har bara boende och frukost.
- Läs inskickade uppgifter och formulär krypterat (`granska`, `formular-visa` i tools/cloudflare.mjs): arkivet är öppet för alla.
