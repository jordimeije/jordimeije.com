# jordimeije.com

Portfolio van Jordi van Netten. Gewone HTML, CSS en JavaScript zonder bouwstap; GitHub Pages zet `main` online.

Je begint op een zwart scherm met in het midden een zwart gat: dat is de knop **3D**. Linksboven staat een kleinere knop **2D** (gewone pagina's zonder effecten). Kies je 3D, dan val je in precies dat gat en zweef je tussen eindeloze boekenkasten. Je kijkt zelf rond. Klik je op een boek, dan slaat het open en word je de bladzijde in gezogen: de informatie hangt daar in een eigen 3D-wereld. Achter één kast ligt het brein van Brein-CV; daar vlieg je dwars door de kast naartoe. Buiten bij het gat hangt een brief om een bericht te sturen.

| Wat | Waar |
| --- | --- |
| Hoofdpagina, met alle teksten | `index.html`, `assets/css/home.css` |
| Kiezen tussen 2D en 3D | `assets/js/home.js` |
| De val, rondkijken, boeken openen en door de kast vliegen | `assets/js/journey.js` |
| De bladzijden in een boek; bouwt ze uit `<project>/index.html` | `assets/js/world.js` |
| Contactformulier in 2D en 3D | `contact/index.html`, `assets/js/contact.js` |
| Zwart gat, boekenkasten en de werelden in de boeken (GLSL) | `assets/js/shaders.js`, getekend door `assets/js/space.js` |
| Voorlopig brein tot het echte geladen is | `assets/js/brain-map.js` |
| Omslagen en ruggen van de boeken | `assets/js/art.js`, voor 2D als plaatje in `assets/img/books/` |
| Leer, linnen en hout van de boeken en de kast (hoogtekaart en normal map) | `MATERIAL` in `assets/js/art.js`, gebruikt door `stuff()` in `shaders.js` |
| Het vlies tussen de boeken en het brein | `membrane()` in `assets/js/shaders.js`, aangestuurd door `film()` in `journey.js` |
| Muziek en geluidseffecten, live berekend | `assets/js/sound.js` |
| VR-bril (WebXR): de hele reis, aanwijzen en het tempo | `assets/js/xr.js` |
| Kaarten en knoppen in VR, getekend uit dezelfde HTML | `assets/js/xr-pages.js` |
| Projectpagina's | `<project>/index.html`, `assets/css/project.css` |
| Spelletjes op de pagina's van Pi Trainer en Happy Doomsday, ook in het boek in 3D | `assets/js/pi.js`, `assets/js/days.js` |
| Demo van Brein-CV | `brein-cv/demo/`, een kopie van de repo BrainCV met voorbeeldinhoud |
| Geluid van Brein-CV | `brein-cv/demo/js/geluid.js`; per onderwerp te kiezen met `klank` in `data.js` |

## Lokaal bekijken

```powershell
python -m http.server 8000
```

## Een project toevoegen

1. Kopieer een map zoals `pi-trainer/` en pas tekst, beelden en de kleuren op `<body>` aan.
2. Kopieer in `index.html` een `<article class="work">` op de plank waar het project hoort: Android apps, Websites and web apps, of For my own use. Houd de tekst op één korte zin; de rest staat op de projectpagina. De 3D-versie neemt de naam (`h3`) hieruit over. Een nieuwe plank is een `<section class="shelf">` met een regel in het menu.
3. Zet een staande omslag (512 × 768) in `assets/img/books/`. Dat is het plaatje dat `covers()` in `art.js` tekent, verkleind.
4. Voeg in `assets/js/art.js` een boek toe aan `books`, en op dezelfde plek in de rij een regel aan `books` in `assets/js/journey.js`. Daar kies je ook de wand, de plank en de wereld in het boek (`world`, zie `WORLD` in `shaders.js`). De plek op de plank is `z`: blijf uit de buurt van de staander (|z| tussen 0,62 en 0,84) en van de andere boeken op die plank.
5. Geef het boek in `assets/js/sound.js` een eigen klank in `MIX` en een toon in `CHIMES`, in dezelfde volgorde als de boeken. Brein-CV blijft de laatste.
6. Zet het project ook in het menu van de andere projectpagina's en laat "Next project" kloppen.

De ruggen staan met vier tegelijk op één laag van het plaatje voor de grafische kaart (`SPINES` in `art.js`). Bij meer boeken komt er vanzelf een laag bij.

## VR

Ziet de browser een VR-bril (bijvoorbeeld de browser van een Meta Quest), dan verschijnt de knop **Enter VR**: onderaan het beginscherm en in de knoppenbalk van de 3D-versie. Pas dan laadt `xr.js`; andere bezoekers merken er niets van.

- WebXR werkt alleen via `https` of `localhost`.
- Aanwijzen gaat met een controller of je hand. Zonder controllers kies je door even naar iets te blijven kijken. De duimstick draait je 30 graden, of slaat in een boek een bladzijde om; de knijpknop sluit het boek.
- Gewone HTML is in de bril niet te zien. De teksten, beelden en video's komen uit dezelfde projectpagina's en worden op kaarten getekend. Links tonen alleen het adres, en het contactformulier staat buiten VR.
- Het spelletje van Happy Doomsday zit niet in de bril: die bladzijde slaat VR over.
- Het echte Brein-CV is een aparte pagina en kan niet mee in de bril. Daar zie je het brein uit `brain-map.js`, met de onderwerpen uit `brein-cv/demo/js/data.js`.
- Haalt de bril het tempo niet, dan gaat de scherpte vanzelf omlaag (`QUALITY` in `xr.js`). Tekst en knoppen blijven altijd scherp.
- De shaders zijn dezelfde; wat alleen voor VR geldt, staat achter `#ifdef VR`.

## Goed om te weten

- Op een telefoon hangen de bladzijden rechtop onder elkaar en op zijn kant naast elkaar. Die twee schermmaten (`NARROW` en `LOW`) staan in `assets/js/world.js` en in `assets/css/home.css`; pas ze samen aan.
- Op een telefoon met een bewegingssensor verschijnt de knop "Look by moving". Die werkt alleen via https, en een iPhone vraagt eerst toestemming (`tilt` in `journey.js`).
- Heeft een telefoon weinig geheugen of staat databesparing aan, dan laadt het echte Brein-CV pas als je het kiest (`weak` in `journey.js`).
- Raakt een telefoon het 3D-beeld kwijt door een andere app, dan laadt de pagina opnieuw op dezelfde plek. Gebeurt dat twee keer binnen een minuut, dan wordt het 2D.
- Browsers staan geluid pas toe na een klik. De knop 3D is die klik, dus daar gaat het geluid vanzelf aan.
- Wie van een projectpagina terugkomt, slaat het beginscherm over en ziet hetzelfde boek weer.
- Wie in het systeem "minder beweging" aan heeft staan en 3D kiest, staat meteen tussen de kasten, zonder val.
- Zonder WebGL2 is de knop 3D uitgeschakeld. Zonder JavaScript zie je de 2D-pagina.
- Het echte Brein-CV laadt al op het beginscherm en draait live mee achter de kast. Verander je in `brein-cv/demo/js/data.js` de onderwerpen, dan verschuiven de neuronen; pas dan ook `brain-map.js` aan, dat is het beeld zolang het echte brein nog laadt.
- Brein-CV laadt three.js van jsDelivr en lettertypen van Google Fonts.
- De schermen en video's van in2canvas, flowkip, in2docs, poke-app en VHS Restauratie tonen verzonnen klanten, uren, prijzen, titels en opnamen. Gebruik er nooit echte klantgegevens of familiebeelden voor.
- Het lettertype van de site is Lexend (SIL Open Font License, `assets/fonts/lexend-OFL.txt`).
- Speelt er in 3D een video, dan valt alle muziek stil tot de video stopt.
- GitHub Pages kan geen mail versturen. Het contactformulier gaat daarom via [FormSubmit](https://formsubmit.co) naar info@jordimeije.com. Bij het eerste bericht stuurt FormSubmit een bevestigingsmail; pas na een klik daarin komen berichten door. Het adres staat in `assets/js/contact.js` en `contact/index.html`.
