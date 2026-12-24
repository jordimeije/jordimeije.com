// Het begin: kiezen tussen een rustige 2D-pagina en de reis door het zwarte gat in 3D.
import { soundSwitch } from './sound.js';

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const sound = soundSwitch($('sound'));

// Is er een VR-bril? Browsers zonder WebXR slaan dit over.
const headset = navigator.xr?.isSessionSupported?.('immersive-vr').catch(() => false);
let journey = null;                                // een belofte: pas laden als 3D nog gekozen kan worden
const load = () => (journey ??= import('./journey.js')
  .then((m) => m.createJourney({ sound, toPage, no3d, headset }))
  .catch((e) => { console.warn('Zonder 3D verder:', e); return null; })
  .then((j) => { if (j) forHeadset(j); else no3d(); return j; }));
// De kasten zijn later klaar dan het gat. Vallen kan al wel: die paar seconden zijn meestal genoeg.
const whole = () => load().then((j) => j && j.ready.then(() => j, (e) => { console.warn('Zonder 3D verder:', e); j.stop(); no3d(); return null; }));

function no3d() {
  $('go-3d').disabled = true;
  $('go-3d').querySelector('span').textContent = 'This browser cannot show the 3D version.';
  $('to-3d').hidden = true;
  if (root.classList.contains('is-3d')) toPage();
}
function mode(name) {
  root.classList.remove('is-choice', 'is-2d', 'is-3d');
  root.classList.add(`is-${name}`);
  try { sessionStorage.setItem('mode', name); } catch { /* privémodus */ }
}

async function toPage(id = '') {
  if (sound.on) sound.set(false, false);
  mode('2d');
  history.replaceState(null, '', id ? `#${id}` : location.pathname);
  if (id) $(id)?.scrollIntoView(); else scrollTo(0, 0);
  (await journey)?.stop();
}
async function toSpace({ currentTarget: knob }) {
  if (knob.ariaBusy) return;
  const from = root.classList.contains('is-2d');
  sound.set(true);                                 // moet meteen in de klik, anders weigert de browser het geluid
  knob.setAttribute('aria-busy', 'true');
  const all = whole(), j = await (matchMedia('(prefers-reduced-motion: reduce)').matches ? all : load());
  knob.removeAttribute('aria-busy');
  if (root.classList.contains('is-2d') !== from) return;     // intussen toch 2D gekozen
  if (!j) return sound.set(false);
  mode('3d');
  j.fall();
}
// VR: xr.js laadt pas als er een bril is en de gewone 3D-versie klaarstaat. Dan verschijnen de knoppen.
async function forHeadset(j) {
  if (!await headset) return;
  const knobs = [$('go-vr'), $('to-vr')];
  function ended(place) {                          // bril af: verder in de gewone 3D-versie, op dezelfde plek
    if (place.hole) { root.classList.replace('is-3d', 'is-choice'); sound.set(false, false); j.stop(); j.wait(); }
    else { mode('3d'); j.fromHeadset(place); }
  }
  try {
    const vr = await (await import('./xr.js')).createVR({ journey: j, sound, ended });
    knobs.forEach((b) => {
      b.hidden = false;
      b.addEventListener('click', async () => {
        const had = sound.on;
        sound.set(true);
        try { if (await vr.enter()) root.classList.replace('is-choice', 'is-3d'); } catch (e) {
          console.warn('VR start niet:', e);
          if (!had) sound.set(false);
          b.textContent = 'VR did not start';
          setTimeout(() => { b.textContent = 'Enter VR'; }, 4000);
        }
      });
    });
  } catch (e) { console.warn('Zonder VR verder:', e); }
}
$('go-2d').addEventListener('click', () => toPage());
$('go-3d').addEventListener('click', toSpace);
$('to-3d').addEventListener('click', toSpace);
$('to-2d').addEventListener('click', () => toPage());
$('to-3d').hidden = false;

if (root.classList.contains('is-3d')) {            // terug van een projectpagina: meteen weer tussen de kasten
  whole().then((j) => { if (root.classList.contains('is-3d')) j?.enter(location.hash.slice(1)); });   // of intussen toch 2D gekozen
  sound.resumeOnClick();
} else if (root.classList.contains('is-choice')) load().then((j) => { if (root.classList.contains('is-choice')) j?.wait(); return whole(); });   // het echte gat verschijnt; dat is de 3D-knop
