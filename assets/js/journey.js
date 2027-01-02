// De reis in 3D: het zwarte gat in, zelf rondkijken tussen de boekenkasten, een boek in gezogen worden,
// en dwars door de kast heen het brein in vliegen dat erachter ligt.
import { createSpace } from './space.js';
import { createWorld, fetchPage, NARROW, LOW } from './world.js';
import { contactForm } from './contact.js';
import { NEURONS, FOV, HOME, HOME_FAR } from './brain-map.js';

const EYE = [0, 0.1, 0];                           // hier zweef je, midden tussen twee kasten
const WALL = 1.8, ROW = 0.88;
// Elk boek: linker- of rechterwand (side), plek langs de wand (z), rij (-2 t/m 2) en de kleur in lineair licht.
// De volgorde is die van de omslagen in art.js; color is de kleur van het streepje aan de rand van het beeld.
// world, ink en mark: de wereld in het boek (zie WORLD in shaders.js) en zijn kleuren, ook in lineair licht.
const books = [
  { id: 'pi-trainer', side: 1, z: 1.72, row: 0, tint: [0.012, 0.056, 0.55], color: '#2f5bff', world: 0, ink: [0.012, 0.056, 0.55], mark: [1.0, 0.58, 0.05] },
  { id: 'scroll-patrol', side: -1, z: 1.55, row: 1, tint: [0.003, 0.078, 0.45], color: '#2f8bff', world: 1, ink: [0.003, 0.078, 0.45], mark: [1.0, 0.55, 0.02] },
  { id: 'supermarkt-scan', side: 1, z: -0.35, row: -1, tint: [1.0, 0.66, 0.004], color: '#ffd60a', world: 2, ink: [0.004, 0.15, 0.055], mark: [1.0, 0.67, 0.004] },
  { id: 'puzzel-samen', side: -1, z: -1.6, row: 1, tint: [0.02, 0.10, 0.28], color: '#f7971d', world: 3, ink: [0.006, 0.036, 0.107], mark: [0.93, 0.37, 0.03] },
  { id: 'in2canvas', side: 1, z: -1.5, row: 0, tint: [0.45, 0.80, 0.03], color: '#c8f135', world: 4, ink: [0.070, 0.022, 0.20], mark: [0.586, 0.883, 0.031] },
  { id: 'flowkip', side: 1, z: 0.36, row: 1, tint: [0.0, 0.20, 0.25], color: '#2bb8c4', world: 5, ink: [0.0, 0.075, 0.095], mark: [1.0, 0.488, 0.072] },
  { id: 'in2docs', side: -1, z: 1.75, row: -1, tint: [0.26, 0.004, 1.0], color: '#a64dff', world: 6, ink: [0.095, 0.004, 0.36], mark: [0.76, 0.58, 1.0] },
  { id: 'poke-app', side: -1, z: -1.7, row: -1, tint: [1.0, 0.139, 0.07], color: '#ff684c', world: 7, ink: [0.045, 0.020, 0.050], mark: [1.0, 0.139, 0.07] },
  { id: 'vhs-restauratie', side: 1, z: 1.3, row: -1, tint: [0.90, 0.76, 0.54], color: '#ffe2ad', world: 8, ink: [0.110, 0.036, 0.016], mark: [1.0, 0.50, 0.12] },
  { id: 'happy-doomsday', side: 1, z: -1.3, row: 1, tint: [0.105, 0.017, 0.184], color: '#b06ae0', world: 9, ink: [0.062, 0.010, 0.120], mark: [1.0, 0.381, 0.047] },
];
// Brein-CV is geen boek: het ligt achter een hele kast. z = 0 is recht naast je.
const gap = { id: 'brein-cv', side: -1, z: 0, row: 0, color: '#36e0d0', size: 0.03 };
const finds = [...books, gap];
const GAP = finds.length - 1;

const FALL = 7.2, SILENCE = 0.7, DIVE = 4.6;       // seconden: vallen, stilte op de horizon, tussen de kasten door
const APPEAR = 1.2, ROUND = 2.6;                   // eerst nog het gat zien opkomen, of er buitenom naartoe vliegen
const PAGE = 6;                                    // zoveel keer groter is de wereld achter de bladzijde
const OPEN = 1.1, SUCK = 1.5, INTO = 2.3;          // de kaft gaat open, je wordt naar binnen gezogen, je komt aan bij de eerste bladzijde
const FLIGHT = 3.4, LEAVE = 2.0, ORBIT = 3.4;      // het brein in, omhoog weg, en buiten om het gat heen

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia(NARROW), low = matchMedia(LOW), finger = matchMedia('(pointer: coarse)');
const phone = () => narrow.matches || low.matches;
// Weinig geheugen of databesparing: dan komt het echte brein pas als je het kiest, en gaat het daarna weer weg.
const weak = finger.matches && (!!navigator.connection?.saveData || navigator.deviceMemory <= 4);

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const wide = () => !narrow.matches;
const aspect = () => innerWidth / innerHeight;
const angles = (from, to) => { const d = to.map((v, i) => v - from[i]); return { yaw: Math.atan2(d[0], d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) }; };
const ahead = (pos, yaw, pitch) => [pos[0] + Math.sin(yaw) * Math.cos(pitch), pos[1] + Math.sin(pitch), pos[2] + Math.cos(yaw) * Math.cos(pitch)];

// ------------------------------------------------------------------ plekken in de kast
const slotOf = (f) => [f.side * (WALL + 0.31), f.row * ROW + 0.01, f.z];
const faceOf = (f) => [f.side * WALL, f.row * ROW + 0.01, f.z];
const lookTan = () => (wide() ? 0.62 : 0.80);

// Het brein heeft zijn eigen ruimte met de maten van de demo; de camera daarin staat precies waar de demo begint.
const cells = NEURONS.flatMap((n) => [n[0], n[1], n[2], n[3]].map((v) => v * gap.size));
const demoTan = Math.tan((FOV * Math.PI) / 360);
const brainEye = () => ({ pos: HOME.map((v) => v * Math.max(HOME_FAR, 70 / (demoTan * aspect())) * gap.size), target: [0, 0, 0], tan: demoTan });
// Hoe ver het beeld uitvergroot moet zijn om achter de hele kast te passen, en als je ervoor staat.
const behindAll = () => Math.max(2.62, 1.24 / (demoTan * aspect()));
const upClose = () => 1.45;

function shotOf(i) {
  const f = finds[i], [, y, z] = slotOf(f);
  if (i === GAP) return { pos: [-f.side * (wide() ? 0.25 : 0.6), y + 0.05, z], target: [f.side * 9, y + 0.05, z], shift: [0, 0], tan: wide() ? 0.62 : 0.80, roll: 0 };
  const far = wide() ? 1 : 1.55, dz = f.z > 0 ? 1 : -1;
  return { pos: [-f.side * 0.75, y + 0.16, z - dz * 1.75 * far], target: [f.side * 0.5, y, z - dz * 0.42], shift: [0, 0], tan: 0.5, roll: f.side * dz * 0.03 };
}
// Een boek schuift eerst recht uit de kast en draait daarna zijn omslag naar je toe.
// flat = 1: recht voor je, om open te slaan. shot: waar je staat (pos) en waar het boek komt te hangen (target).
function bookAt(i, out, time, flat = 0, shot = shotOf(i)) {
  const f = books[i], slot = slotOf(f), end = shot.target;
  const pull = lerp(0.09, 1, smooth(clamp(out / 0.55))), turn = smooth(clamp((out - 0.35) / 0.65));
  const rest = f.side > 0 ? 0 : Math.PI;
  const face = Math.atan2(shot.pos[0] - end[0], shot.pos[2] - end[2]) + (0.36 + Math.sin(time * 0.5 + i) * 0.05 * turn) * (1 - flat);
  const a = rest + wrap(face - rest) * turn;
  const x = slot[0] - f.side * 0.75 * pull;
  const pos = [lerp(x, end[0], turn), lerp(slot[1], end[1], turn) + Math.sin(time * 0.8 + i * 2) * 0.012 * turn * (1 - flat), lerp(slot[2], end[2], turn)];
  const c = Math.cos(a), s = Math.sin(a);
  return { pos, slot, light: Math.max(pull, 0.42 + 0.16 * Math.sin(time * 1.5 + i * 2)), tint: f.tint, axes: [c, 0, -s, 0, 1, 0, s, 0, c] };
}

// ------------------------------------------------------------------ buiten: rond het zwarte gat
function outside() {
  const back = wide() ? 25 * Math.max(1, 1.6 / aspect()) : 40, far = wide() ? back : 62;
  return {
    start: { pos: [0, back * 0.085, back], shift: [0, 0], tan: 0.42, roll: wide() ? -0.09 : -0.2 },
    exit: { pos: [-3.0, 3.4, 2.0], shift: [0, 0], tan: 0.75, roll: -0.6 },
    end: { pos: [-far * 0.72, far * 0.30, far * 0.72], shift: wide() ? [-0.75, 0] : [0, -0.6], tan: 0.46, roll: 0.16 },
  };
}
// Reis om het gat heen in plaats van er dwars doorheen.
function orbit(a, b, t) {
  const pa = Math.atan2(a.pos[2], a.pos[0]), turn = wrap(Math.atan2(b.pos[2], b.pos[0]) - pa);
  const r = lerp(Math.hypot(a.pos[0], a.pos[2]), Math.hypot(b.pos[0], b.pos[2]), t);
  return {
    pos: [Math.cos(pa + turn * t) * r, lerp(a.pos[1], b.pos[1], t), Math.sin(pa + turn * t) * r], target: [0, 0, 0],
    shift: lerp3(a.shift, b.shift, t), tan: lerp(a.tan, b.tan, t), roll: lerp(a.roll, b.roll, t),
  };
}

const glare = (r) => clamp(0.30 + (r - 5) * 0.034, 0.26, 1);

// t loopt van 0 tot 1; 0 is precies het gat van het beginscherm. Eerst nauwelijks merkbaar, dan in een steeds snellere spiraal over de schijf.
function fallView(t, from) {
  const g = t ** 2.5, twist = t ** 3.2, r0 = Math.hypot(from.pos[0], from.pos[2]);
  const r = 1.0 + (r0 - 1.0) * (1 - g) ** 1.15;
  const a = Math.PI / 2 + twist * Math.PI * 2.7;
  const shake = t ** 5 * 0.05;
  return {
    pos: [Math.cos(a) * r, r * lerp(from.pos[1] / r0, 0.20, smooth(t)) * (1 - t ** 9), Math.sin(a) * r],
    target: [(Math.random() - 0.5) * shake * r, (Math.random() - 0.5) * shake * r, 0],
    shift: [0, 0], tan: lerp(from.tan, 1.15, t ** 4), roll: from.roll + twist * 2.6,
    disk: glare(r), fade: clamp((1 - t) / 0.035), rush: t ** 5 * 0.8,
    inside: false, stars: smooth(clamp(t * 2.6)), keep: lerp(0.8, 0.45, clamp(t * 5)),
  };
}
// Achter de horizon: met een rotgang langs honderden kasten, tot je stilhangt en kunt rondkijken.
function diveView(t) {
  const k = 1 - (1 - t) ** 3.4, near = smooth(clamp((t - 0.45) / 0.55));
  const pos = [lerp(Math.sin(t * 5) * 0.5, EYE[0], near), lerp(-13 * (1 - k), EYE[1], near), lerp(-150, EYE[2], k)];
  return {
    pos, target: [pos[0], pos[1] + 0.18 * (1 - t), pos[2] + 1], shift: [0, 0],
    tan: lerp(1.25, lookTan(), smooth(t)), roll: lerp(3.4, 0, 1 - (1 - t) ** 2.4),
    fade: clamp(t / 0.06), rush: (1 - t) ** 2.2 * 0.8, inside: true, keep: lerp(0.2, 0.8, t),
  };
}

// De naam wordt letter voor letter uitgerekt en naar het gat getrokken, en de 2D-knop gaat mee.
// Het gat zelf blijft staan waar het staat; alleen het woord 3D valt er vast in.
function pullApart(seconds, wait) {
  const who = $('who'), text = who.textContent;
  who.setAttribute('aria-label', text);
  who.replaceChildren(...text.split(/( )/).map((word) => {
    if (word.length === 1 && !word.trim()) return document.createTextNode(word);
    const w = document.createElement('span');
    w.setAttribute('aria-hidden', 'true');
    w.style.whiteSpace = 'nowrap';
    w.append(...[...word].map((c) => Object.assign(document.createElement('span'), { textContent: c })));
    return w;
  }));
  const cx = innerWidth / 2, cy = innerHeight / 2;
  const parts = [...who.querySelectorAll('span span'), ...document.querySelectorAll('.what,.flat b,.way span')];
  const boxes = parts.map((el) => el.getBoundingClientRect());
  const far = boxes.map((b) => Math.hypot(b.left + b.width / 2 - cx, b.top + b.height / 2 - cy));
  const max = Math.max(...far, 1);
  const runs = parts.map((el, i) => {
    const b = boxes[i], dx = cx - b.left - b.width / 2, dy = cy - b.top - b.height / 2;
    const dir = Math.atan2(dy, dx) * 180 / Math.PI;
    // rekken in de richting van het gat: draaien, uitrekken, terugdraaien
    const pose = (k, long, thin, spin) => `translate(${dx * k}px,${dy * k}px) rotate(${dir + spin}deg) scale(${long},${thin}) rotate(${-dir}deg)`;
    return el.animate([
      { transform: pose(0, 1, 1, 0), opacity: 1 },
      { transform: pose(0.10, 1.5, 0.8, 0), opacity: 1, offset: 0.4 },
      { transform: pose(0.52, 3.2, 0.32, 25), opacity: 0.9, offset: 0.78 },
      { transform: pose(1, 0.3, 0.02, 110), opacity: 0 },
    ], { duration: seconds * 1000 * 0.55, delay: wait * 1000 + (far[i] / max) * seconds * 190, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' });
  });
  const deep = document.querySelector('.deep b'), d = deep.getBoundingClientRect();
  runs.push(deep.animate([{}, { transform: `translateY(${(cy - d.top - d.height / 2) * 0.4}px) scale(.12)`, opacity: 0 }], { duration: seconds * 260, delay: wait * 1000, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'both' }));
  return () => { runs.forEach((r) => r.cancel()); who.textContent = text; who.removeAttribute('aria-label'); };
}

// Wat xr.js nodig heeft om dezelfde ruimte in een VR-bril te laten zien.
export { EYE, WALL, books, gap, slotOf, bookAt, glare };

export async function createJourney({ sound, toPage, no3d, headset }) {
  try { await document.fonts.load('600 100px Lexend'); } catch { /* dan maar het systeemlettertype */ }
  const canvas = $('space'), stage = $('stage'), panel = $('panel'), hint = $('hint'), pause = $('pause'), skip = $('skip'), leave = $('leave');
  // Is er een VR-bril? Dan meteen de juiste videokaart kiezen. Weten we het na een kwart seconde nog niet, dan niet wachten.
  const xr = headset ? await Promise.race([headset, new Promise((r) => setTimeout(r, 250))]) === true : false;
  const space = createSpace(canvas, { maxScale: 2, xr });
  if (!space) return null;
  await space.first;                               // alleen het gat; de kasten mogen klaarkomen terwijl je valt

  let phase = 'off';                               // off, wait (het beginscherm), fall, look, book, world, unbook, in, brain, back, leave, out
  let t = 0;                                       // seconden in deze fase
  let restore = null, landed = false, orbiting = null, hot = 0;
  const entry = $('go-3d');
  let built = false;
  space.ready.then(() => { built = true; if (phase === 'fall') offerSkip(); }, () => {});
  let chosen = -1, open = 0;                       // het gekozen boek en hoe ver de camera er al naartoe is
  let clock = 40, still = false, dirty = true, settle = 0;
  const look = { yaw: 0, pitch: 0, vy: 0, vp: 0, to: null };
  const outs = finds.map(() => 0);
  let aim = -1, hovered = -1, touched = false;
  const seen = new Set();

  // ---------------------------------------------------------------- knoppen voor de boeken
  const tags = finds.map((f, i) => {
    const b = document.createElement('button'), name = document.createElement('b');
    name.textContent = document.querySelector(`#${f.id} h3`).textContent;
    b.type = 'button'; b.className = i === GAP ? 'find wall' : 'find'; b.style.setProperty('--c', f.color);
    b.append(name);
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hovered = i; dirty = true; } if (i !== GAP) fetchPage(f.id).catch(() => {}); });
    b.addEventListener('pointerleave', () => { if (hovered === i) { hovered = -1; dirty = true; } });
    b.addEventListener('focus', () => { if (b.matches(':focus-visible') && phase === 'look' && chosen < 0) { touched = true; face(i); } });
    b.addEventListener('blur', () => { dirty = true; });
    b.addEventListener('click', (e) => {
      if (chosen >= 0) return;
      // een streepje aan de rand draait je alleen die kant op; het boek pak je daarna zelf
      if (b.classList.contains('off') && e.detail) { touched = true; face(i); return; }
      choose(i);
    });
    $('finds').append(b);
    return b;
  });
  function face(i) { const a = angles(EYE, faceOf(finds[i])); look.to = { yaw: look.yaw + wrap(a.yaw - look.yaw), pitch: a.pitch }; look.vy = look.vp = 0; dirty = true; }

  function choose(i) {
    if (phase !== 'look' || chosen >= 0) return;
    chosen = i; touched = true; hint.classList.remove('show');
    seen.add(i);
    face(i);
    doors(false);
    root.classList.add('opened', 'busy');
    history.replaceState(null, '', `#${finds[i].id}`);
    dirty = true;
    if (i === GAP) { preload(true); sound.play('touch', i); sound.play('setMood', 'memory'); return; }   // goIn volgt zodra je ervoor hangt
    fetchPage(finds[i].id).catch(() => {});
    sound.play('book', i);
  }
  // Terug in de kast.
  function putBack() {
    if (chosen < 0 || phase !== 'look') return;
    const was = chosen;
    chosen = -1;
    root.classList.remove('opened', 'busy');
    doors(true);
    history.replaceState(null, '', location.pathname);
    sound.play('setMood', 'shelves');
    if (was !== GAP) sound.play('shut');
    tags[was].focus({ preventScroll: true, focusVisible: false });
    look.to = null; dirty = true;
  }

  // ---------------------------------------------------------------- een boek in
  const world = createWorld({ stage, sound });
  const bar = $('turn'), prev = $('prev'), next = $('next'), shut = $('shut');
  let at = 0, goal = 0, suck = 0, leaf = 0, loaded = null, rushing = 0, resume = -1;   // resume: na VR meteen op die bladzijde verder
  function openBook() {                            // het boek hangt voor je: openslaan en naar binnen
    phase = 'book'; t = 0;
    const id = books[chosen].id;
    loaded = null;
    world.open(id).then((mine) => { if (mine) { loaded = true; world.shade(0); } }).catch((e) => { console.warn(e); loaded = false; });
    sound.play('openBook'); sound.play('inhale', SUCK, OPEN * 0.8);
    if (calm.matches) t = OPEN + SUCK;
  }
  function enterWorld() {
    phase = 'world'; t = 0;
    at = goal = clamp(resume, 0, world.count - 1);
    if (resume < 0 && !calm.matches) at = -world.START;
    resume = -1;
    root.classList.add('reading');
    root.classList.remove('busy');
    bar.hidden = false;
    sound.play('setMood', books[chosen].id, 2);
    buttons();
    next.focus({ preventScroll: true, focusVisible: false });
  }
  function buttons() {
    prev.disabled = goal <= 0;
    next.hidden = goal >= world.count - 1;
    shut.classList.toggle('main', next.hidden);
  }
  function step(d) {
    if (phase !== 'world') return;
    const to = clamp(goal + d, 0, world.count - 1);
    if (to === goal) return;
    world.leave(goal);
    goal = to;
    sound.play('page', books[chosen].id);
    const had = document.activeElement;
    buttons();
    if (had === next && next.hidden) shut.focus({ preventScroll: true }); else if (!bar.contains(had)) world.focus(goal);
    dirty = true;
  }
  function closeBook() {
    if (phase !== 'world') return;
    world.leave(goal);
    phase = 'unbook'; t = calm.matches ? 9 : 0;
    rushing = at;
    bar.hidden = true;
    root.classList.add('busy');
    sound.duck(false);
    sound.play('inhale', 0.9); sound.play('setMood', 'shelves', 1.5);
  }
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  shut.addEventListener('click', closeBook);

  // ---------------------------------------------------------------- het gat door, het brein in
  // De demo wordt al op het beginscherm geladen en tekent daarna live het beeld achter de kast.
  let frame_ = null, ready = false, drawn = 0, lastDraw = 0, inSight = false;
  function preload(now = false) {
    if (frame_ || (weak && !now)) return;
    ready = false; drawn = 0;
    frame_ = Object.assign(document.createElement('iframe'), { className: 'brain', title: 'Brein-CV', src: '/brein-cv/demo/?binnen' });
    frame_.inert = true;
    document.body.append(frame_);
  }
  function dropFrame() { frame_?.remove(); frame_ = null; ready = false; drawn = 0; }
  const tell = (what) => frame_?.contentWindow?.dispatchEvent(new Event(what));
  // Dit pakt de demo op als hij in deze pagina draait (brein-cv/demo/js/main.js).
  window.breinHost = {
    ready: () => { ready = true; dirty = true; },
    back: () => goBack(),
    sound: () => sound.share(),
    get on() { return sound.on; },
    get edges() { return edge; },                  // een iframe weet zelf niets van de inkeping in het scherm
    setSound: (v) => sound.set(v),
    // Beeldpunten per schermpunt voor de demo. Achter de kast wordt het beeld uitvergroot, dus daar tekent hij het fijner,
    // met een grens aan het totaal. Halverwege de vlucht al de scherpte van het echte beeld, dan zie je geen overgang.
    get calmly() {
      const real = Math.min(devicePixelRatio, 2), half_ = phase === 'in' ? t / FLIGHT : phase === 'back' ? 1 - t / (FLIGHT * 0.7) : 0;
      if (phase === 'brain' || half_ > 0.45) return real;
      const most = (phone() ? 1.5e6 : 3.6e6) * Math.min(phone() ? 1 : 2, (levels[level] / 0.7) ** 2);
      const want = 1.15 * real * levels[level] * demoTan * behindAll() / lookTan();
      return Math.max(0.75, Math.round(Math.min(want, 2.5, Math.sqrt(most / (innerWidth * innerHeight))) * 4) / 4);
    },
    // Mag de demo nu tekenen? Alleen als het te zien is, en dan hooguit 30 keer per seconde (20 op een telefoon of traag apparaat).
    wants(now) {
      if (phase === 'vr') return false;
      if (phase === 'brain' || (!weak && (phase === 'in' || phase === 'back'))) return true;
      if (drawn >= 8 && (still || !inSight || level >= levels.length - 1)) return false;
      if (now - lastDraw < (phone() || level > 3 ? 48 : 31)) return false;
      lastDraw = now;
      return true;
    },
    frame(source) {
      if (phase === 'brain' && t > 1.2) return;
      if (phase === 'fall' && drawn >= 8) return;
      space.setLive(source); drawn++; dirty = true;
    },
  };
  function goIn() {
    if (phase !== 'look' || chosen !== GAP) return;
    preload(true);
    phase = 'in'; t = 0;
    root.classList.add('busy');
    sound.play('part'); sound.play('through', FLIGHT); sound.play('setMood', 'brain', 2);
    if (calm.matches) t = FLIGHT;
  }
  function arrive() {
    phase = 'brain'; t = 0;
    root.classList.add('inside');
    frame_.inert = false;
    frame_.contentWindow?.focus();
    tell('brein-binnen');
  }
  function goBack() {
    if (phase !== 'brain') return;
    phase = 'back'; t = calm.matches ? FLIGHT * 0.7 : 0;
    root.classList.remove('inside');
    frame_.inert = true;
    tell('brein-buiten');
    sound.play('through', FLIGHT * 0.7); sound.play('setMood', 'memory', 2);
  }

  // ---------------------------------------------------------------- vallen, landen en weer weg
  function clear() {
    restore?.(); restore = null;
    chosen = -1; open = 0; panel.hidden = true; hovered = -1;
    world.close(); bar.hidden = true; suck = leaf = 0;
    outs.fill(0);
    hint.classList.remove('show');
    root.classList.remove('opened', 'busy', 'inside', 'falling', 'again', 'reading');
    skip.hidden = true; doors(false);
    if (frame_) frame_.inert = true;
  }
  function wake() {
    measure();
    if (!running) { running = true; last = 0; requestAnimationFrame(frame); }
    root.classList.add('live');
  }
  // Het beginscherm: het gat staat er al, precies zoals de val straks begint.
  function wait() {
    if (phase !== 'off') return;
    phase = 'wait'; t = 0;
    wake();
    preload();                                     // het brein kost bij het starten even rekentijd; dat valt dan samen met het opkomen
  }
  function offerSkip() { skip.hidden = false; skip.focus({ preventScroll: true }); }
  function fall() {
    const was = phase;
    clear();
    history.replaceState(null, '', location.pathname);
    if (calm.matches) return land();
    // Vanaf het beginscherm val je meteen. Kom je van buiten, dan vlieg je eerst terug naar de voorkant van het gat.
    const lead = was === 'wait' ? 0 : was === 'out' ? ROUND : APPEAR;
    if (was !== 'out') orbiting = null;
    phase = 'fall'; t = -lead; landed = false;
    root.classList.add('falling', 'busy');
    root.classList.toggle('again', lead > 0);
    restore = pullApart(FALL, lead);
    if (built) offerSkip();
    sound.play('fall', FALL + lead, SILENCE, DIVE);
    frames = 0; ema = 16;
    if (was === 'off') requestAnimationFrame(wake); else wake();
  }
  function land(id = '') {
    const had = document.activeElement === skip;
    clear();
    phase = 'look'; t = 0; touched = false;
    preload();
    look.yaw = look.pitch = look.vy = look.vp = 0; look.to = null;
    doors(true);
    sound.play('setMood', 'shelves', 3);
    hint.textContent = matchMedia('(pointer:coarse)').matches ? 'Swipe to look around. Tap a book to fall into it.' : 'Drag to look around. Click a book to fall into it.';
    hint.classList.add('show');
    wake();
    dirty = true;
    if (had) tags[0].focus({ preventScroll: true, focusVisible: false });
    const i = finds.findIndex((f) => f.id === id);
    if (i >= 0) { choose(i); look.yaw = look.to.yaw; look.pitch = look.to.pitch; look.to = null; }
  }
  function goOut() {
    if (phase !== 'look') return;
    clear();
    root.classList.add('busy');
    phase = 'leave'; t = calm.matches ? LEAVE : 0;
    sound.play('setMood', 'out');
  }
  const button = (text, cls, run) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text, className: cls }); b.addEventListener('click', run); return b; };
  // Buiten zweeft een brief voor je. Verstuur je hem, dan verdwijnt hij in het zwarte gat.
  async function contact() {
    if (!panel.hidden) return;
    const again = () => { const p = document.createElement('p'); p.className = 'go'; p.append(button('Back to the bookcases', 'btn', () => { root.classList.remove('live'); setTimeout(() => { if (phase === 'out') land(); }, calm.matches ? 0 : 600); }), button('Fall in again', 'plain', fall)); return p; };
    panel.hidden = false;
    panel.className = 'letter';
    try {
      const doc = await fetchPage('contact'), form = document.importNode(doc.getElementById('letter'), true), text = document.importNode(doc.querySelector('.say'), true);
      if (phase !== 'out') return;
      const title = document.createElement('h2'); title.textContent = text.querySelector('h1').textContent;
      panel.replaceChildren(title, ...text.querySelectorAll('p'), form, again());
      contactForm(form, { done() {
        sound.play('through', 2.2);
        panel.classList.add('gone');
        setTimeout(() => {
          if (phase !== 'out') return;
          const p = document.createElement('p'); p.textContent = 'Your message is on its way. I will reply by email.';
          title.textContent = 'Sent';
          panel.className = 'letter sent';
          panel.replaceChildren(title, p, again());
          panel.focus({ preventScroll: true });
        }, calm.matches ? 0 : 1900);
      } });
    } catch { panel.replaceChildren(...document.importNode($('contact'), true).childNodes, again()); }
    panel.focus({ preventScroll: true });
  }
  skip.addEventListener('click', () => { if (!built) return; sound.play('stopFall'); land(); });
  leave.addEventListener('click', goOut);

  // ---------------------------------------------------------------- rondkijken
  let drag = null, moved = 0;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const held = new Set();
  const wheeled = { sum: 0, last: 0, turned: 0 };
  // vegen in een boek: opzij of omhoog is verder
  let swipe = null;
  // kan deze kaart zelf nog schuiven? d: 1 = naar beneden lezen, -1 = terug omhoog
  const roomIn = (c, d) => !!c && c.scrollHeight > c.clientHeight + 2 && (d > 0 ? c.scrollTop + c.clientHeight < c.scrollHeight - 2 : c.scrollTop > 2);
  stage.addEventListener('touchstart', (e) => { const p = e.touches[0]; const card = e.target.closest('.card');
    swipe = phase === 'world' && e.touches.length === 1 && !e.target.closest('input,video,.turn,.tools') ? { x: p.clientX, y: p.clientY, up: roomIn(card, 1), down: roomIn(card, -1) } : null;
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const p = e.changedTouches[0], dx = p.clientX - swipe.x, dy = p.clientY - swipe.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) step(-Math.sign(dx)); else if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx) && !(dy < 0 ? swipe.up : swipe.down)) step(-Math.sign(dy));
    swipe = null;
  }, { passive: true });
  const free = () => phase === 'look' || phase === 'out';
  stage.addEventListener('pointerdown', (e) => {
    moved = 0;
    if (e.button || !free() || e.target.closest('.letter,.tools,.turn')) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, at: e.timeStamp };
    look.to = null; look.vy = look.vp = 0;
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(e.timeStamp - drag.at, 4) / 1000;
    drag.x = e.clientX; drag.y = e.clientY; drag.at = e.timeStamp;
    moved += Math.hypot(dx, dy);
    if (moved < 7) return;
    root.classList.add('dragging');
    if (chosen >= 0) return;
    if (!touched && moved > 40) { touched = true; hint.classList.remove('show'); }
    const k = (2 * lookTan() / innerHeight) * 1.25;            // het beeld blijft ongeveer onder je vinger
    look.yaw += dx * k; look.pitch += dy * k;
    look.vy = clamp(lerp(look.vy, dx * k / dt, 0.4), -4, 4); look.vp = clamp(lerp(look.vp, dy * k / dt, 0.4), -4, 4);
    dirty = true;
  });
  const drop = (e) => {
    if (drag && e.timeStamp - drag.at > 90) look.vy = look.vp = 0;      // je hield al stil voor je losliet: dan niet doorglijden
    drag = null; root.classList.remove('dragging');
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  stage.addEventListener('click', (e) => {
    if (moved > 7 && e.detail) { e.stopPropagation(); e.preventDefault(); moved = 0; return; }        // slepen is geen klik
  }, true);
  stage.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return;
    if (phase === 'world') {                       // scrollen slaat bladzijden om, tenzij de kaart zelf nog kan schuiven
      if (roomIn(e.target.closest('.card'), e.deltaY > 0 ? 1 : -1)) return;
      const now = performance.now();
      if (now - wheeled.last > 220) wheeled.sum = 0;
      wheeled.last = now; wheeled.sum += e.deltaY || e.deltaX;
      if (Math.abs(wheeled.sum) > 60 && now - wheeled.turned > 750) { step(Math.sign(wheeled.sum)); wheeled.sum = 0; wheeled.turned = now; }
      return;
    }
    if (phase !== 'look' || chosen >= 0) return;
    touched = true; hint.classList.remove('show'); look.to = null;
    look.vy = clamp(look.vy - (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.006, -2.6, 2.6);
    dirty = true;
  }, { passive: true });
  const KEYS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  addEventListener('keydown', (e) => {
    if (phase === 'off') return;
    if (e.key === 'Escape') { if (phase === 'fall') skip.click(); else if (phase === 'world') closeBook(); else putBack(); }
    else if (phase === 'world') {
      if (e.target.closest?.('input,textarea,video')) return;
      const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (d) { e.preventDefault(); step(d); }
    } else if (e.target.closest?.('input,textarea')) return;
    else if (KEYS[e.key] && free() && chosen < 0) { held.add(e.key); touched = true; hint.classList.remove('show'); look.to = null; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => held.delete(e.key));
  addEventListener('blur', (e) => { held.clear(); drop(e); });

  // ---------------------------------------------------------------- rondkijken door de telefoon te bewegen
  // We tellen alleen de verandering op bij waar je al kijkt; daarom werkt vegen er gewoon doorheen.
  const tilt = { on: false, can: false, was: null, yaw: 0, pitch: 0 };
  const Sensor = window.DeviceOrientationEvent, ask = Sensor?.requestPermission;
  const move = button('Look by moving', '', () => (tilt.on ? swing(false) : allow()));
  move.hidden = true;
  leave.before(move);
  function doors(v) { leave.hidden = !v; move.hidden = !v || !tilt.can; }
  function sense(e) {
    if (e.beta === null) return;
    if (!tilt.can) { tilt.can = true; move.hidden = leave.hidden; }       // er zit echt een sensor in
    if (!tilt.on) return removeEventListener('deviceorientation', sense);
    if (phase !== 'look' || chosen >= 0 || look.to) { tilt.was = null; tilt.yaw = tilt.pitch = 0; return; }
    // de kant waar de achterkant van de telefoon heen wijst; hoe je hem gedraaid houdt maakt dan niet uit
    const [a, b, g] = [e.alpha, e.beta, e.gamma].map((v) => v * Math.PI / 180), sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), sg = Math.sin(g), cg = Math.cos(g);
    const now = { yaw: -Math.atan2(-ca * sg - sa * sb * cg, ca * sb * cg - sa * sg), pitch: Math.asin(clamp(-Math.cos(b) * cg, -1, 1)) }, was = tilt.was;
    tilt.was = now;
    if (!was || Math.abs(now.pitch) > 1.35) return;                      // recht omhoog of omlaag bestaat er geen links en rechts
    const dy = wrap(now.yaw - was.yaw), dp = now.pitch - was.pitch;
    if (Math.abs(dy) + Math.abs(dp) > 0.8) return;                       // een sprong van de sensor
    tilt.yaw += dy; tilt.pitch += dp;
  }
  function swing(on) {
    tilt.on = on; tilt.was = null; tilt.yaw = tilt.pitch = 0;
    move.textContent = on ? 'Look by swiping' : 'Look by moving';
    if (on) { addEventListener('deviceorientation', sense); touched = true; say('Move your phone to look around.'); } else removeEventListener('deviceorientation', sense);
  }
  async function allow() {                         // een iPhone vraagt hier toestemming; dat mag alleen in de tik zelf
    try { if (ask && await ask.call(Sensor) !== 'granted') throw new Error('geen toestemming'); swing(true); } catch { say('Motion is turned off for this site. Swipe to look around.'); }
  }
  let saying = 0;
  function say(text) {
    hint.textContent = text; hint.classList.add('show');
    clearTimeout(saying);
    saying = setTimeout(() => { if (hint.textContent === text) hint.classList.remove('show'); }, 4000);
  }
  if (Sensor && finger.matches && Math.min(screen.width, screen.height) <= 600) { if (ask) tilt.can = true; else addEventListener('deviceorientation', sense); }

  // Een toetsenbord schuift over de pagina heen. De kaart of de brief gaat dan naar het stuk dat nog te zien is.
  const eyes = window.visualViewport;
  let typing = 0;
  function keyboard() {
    const field = document.activeElement, keys = stage.clientHeight - eyes.height - eyes.offsetTop;
    const on = phase !== 'off' && eyes.scale < 1.05 && keys > 90 && !!field?.matches('input,textarea') ? eyes.height : 0;
    if (!on && !typing) return;
    const same = on === typing;
    typing = on;
    root.classList.toggle('typing', !!on);
    root.style.setProperty('--keys', `${keys}px`); root.style.setProperty('--seen', `${eyes.height}px`);
    if (world.ready) world.measure(on ? { top: eyes.offsetTop, height: eyes.height } : null);
    if (!on) scrollTo(0, 0); else if (!same && panel.contains(field)) field.scrollIntoView({ block: 'nearest' });
    dirty = true;
  }
  if (eyes) for (const e of ['resize', 'scroll']) eyes.addEventListener(e, keyboard);

  function turn(s) {
    if (tilt.on && Math.abs(tilt.yaw) + Math.abs(tilt.pitch) > 0.0008) {   // zacht volgen, zodat het trillen van je hand wegvalt
      const k = 1 - Math.exp(-s * 13), y = tilt.yaw * k, p = tilt.pitch * k;
      look.yaw += y; look.pitch += p; tilt.yaw -= y; tilt.pitch -= p;
      dirty = true;
    }
    for (const k of held) { look.vy = lerp(look.vy, KEYS[k][0] * 1.5, KEYS[k][0] ? 0.2 : 0); look.vp = lerp(look.vp, KEYS[k][1] * 1.1, KEYS[k][1] ? 0.2 : 0); }
    if (look.to) {
      const k = calm.matches ? 1 : 1 - Math.exp(-s * 4.2);
      look.yaw += (look.to.yaw - look.yaw) * k; look.pitch += (look.to.pitch - look.pitch) * k;
      if (Math.abs(look.to.yaw - look.yaw) + Math.abs(look.to.pitch - look.pitch) < 0.002) look.to = null;
      dirty = true;
    } else if (!drag) {
      look.yaw += look.vy * s; look.pitch += look.vp * s;
      const e = Math.exp(-s * (calm.matches ? 14 : 3.6));
      look.vy *= e; look.vp *= e;
      if (Math.abs(look.vy) + Math.abs(look.vp) > 0.002) dirty = true; else look.vy = look.vp = 0;
    }
    const top = phase === 'out' ? 0.8 : 1.05;
    look.pitch = clamp(look.pitch, -top, top);
  }

  // ---------------------------------------------------------------- het beeld in elke fase
  const gapNow = () => [...slotOf(gap), smooth(parted) * 0.56];
  let parted = 0, liveMix = 0;                     // hoe ver de boeken opzij zijn; hoe ver het echte brein de voorlopige versie vervangt
  // Het vlies voor het brein. Wijs je de kast aan of kies je hem, dan loopt er een rimpel vanaf je muis (of het midden).
  let felt = 0, poked = -9, poke = [0, 0];
  function film(v) {
    const now = outs[GAP];
    if (phase === 'look' && [0.02, 0.62].some((x) => felt < x && now >= x)) {
      const d = v.target.map((q, i) => q - v.pos[i]), a = Math.atan2(d[0], d[2]) - mouse.x * 2 * aspect() * v.tan * (hovered === GAP ? 1 : 0), run = (gap.side * (WALL + 0.35) - v.pos[0]) / Math.sin(a);
      const up = hovered === GAP ? d[1] - mouse.y * 2 * v.tan : 0;
      poke = [clamp(v.pos[2] + Math.cos(a) * run - gap.z, -1.2, 1.2), clamp(v.pos[1] + up * run, -1.2, 1.2)];
      if (!(run > 0)) poke = [0, 0];
      poked = clock;
    }
    felt = now;
    return [narrow.matches ? 0.65 : 1, now, v.tear || 0, clock - poked];     // op een telefoon is het brein klein en flets, dus een dunner vlies
  }
  const inside = (v) => Object.assign(v, { inside: true, film: film(v), poke, cells, brain: brainEye(), live: liveMix, shine: v.behind ? 1 : 1 + (narrow.matches ? 0.9 : 0.25) * (1 - parted) + 0.45 * outs[GAP] * (1 - parted), zoom: v.zoom ?? behindAll(), gap: gapNow(), books: books.map((_, i) => bookAt(i, outs[i], clock, i === chosen ? smooth(clamp(outs[i] * 1.6 - 0.6)) : 0)) });

  function lookView() {
    const idle = calm.matches || still ? 0 : 1, k = smooth(open);
    if (!touched && idle) { look.yaw = Math.sin(t * 0.45) * (wide() ? 0.34 : 0.78); }                  // even om je heen kijken, tot je het zelf doet
    const yaw = look.yaw - mouse.sx * 0.16 * idle, pitch = look.pitch - mouse.sy * 0.10 * idle;
    const v = { pos: [EYE[0] + Math.sin(clock * 0.31) * 0.02, EYE[1] + Math.sin(clock * 0.23) * 0.03, EYE[2]], shift: [0, 0], tan: lookTan(), roll: Math.sin(clock * 0.17) * 0.012, fade: 1 };
    parted = 0;
    v.target = ahead(v.pos, yaw, pitch);
    if (k > 0) {
      const s = shotOf(shown), a = angles(s.pos, s.target);
      v.pos = lerp3(v.pos, s.pos, k);
      v.target = ahead(v.pos, yaw + wrap(a.yaw - yaw) * k, lerp(pitch, a.pitch, k));
      v.shift = lerp3(v.shift, s.shift, k); v.tan = lerp(v.tan, s.tan, k); v.roll = lerp(v.roll, s.roll, k);
      if (shown === GAP) v.zoom = behindAll() * (upClose() / behindAll()) ** k;
    }
    return inside(v);
  }
  // k: 0 = voor de kast, 1 = precies het beeld waarmee de demo begint
  function flightView(k) {
    const a = shotOf(GAP), e = smooth(k), line = smooth(clamp(k / 0.45));             // eerst recht voor de kast, dan erdoor
    parted = smooth(clamp(k / 0.42));
    const v = { shift: lerp3(a.shift, [0, 0], line), tan: lerp(a.tan, demoTan, e), roll: Math.sin(Math.PI * e) * 0.5, fade: 1, zoom: upClose() ** (1 - e) };
    v.pos = [lerp(a.pos[0], gap.side * (WALL + 1.6), e ** 1.25), a.pos[1], a.pos[2]];
    v.target = [v.pos[0] + gap.side, v.pos[1], v.pos[2]];
    v.rush = Math.sin(Math.PI * e) ** 2 * 0.55;
    v.behind = v.pos[0] * gap.side > WALL;
    v.tear = 1.5 * smooth(clamp((k - 0.26) / 0.38));                                // het vlies scheurt open net voor je erdoor vliegt
    v.keep = 0.5;
    return inside(v);
  }
  // Het open boek: suck 0 = ervoor, 1 = precies op de bladzijde.
  function bookView() {
    const v = lookView(), b = v.books[chosen], f = books[chosen], n = b.axes.slice(6, 9);
    if (leaf > 0) v.world = { book: chosen, leaf: leaf * 2.5, scale: PAGE, kind: f.world, ink: f.ink, mark: f.mark };
    if (suck > 0) {
      const k = suck ** 2.6, dir = v.target.map((q, i) => q - v.pos[i]), l = Math.hypot(...dir);
      v.pos = v.pos.map((q, i) => lerp(q, b.pos[i] + n[i] * 0.074, k));
      const turn_ = smooth(clamp(suck * 1.5));
      v.target = v.pos.map((q, i) => q + lerp(dir[i] / l, -n[i], turn_));
      v.roll = lerp(v.roll, 0, turn_) + Math.sin(Math.PI * suck) * 0.5;
      v.tan = lerp(v.tan, 0.5, suck) + Math.sin(Math.PI * suck) * 0.15;
      v.rush = suck ** 3 * 0.75;
      v.keep = 0.4;
    }
    return v;
  }
  let loud = 1;
  function worldView(p, rush = 0) {
    loud = lerp(loud, phase === 'world' && p > -0.25 && Math.abs(goal - p) < 0.3 ? 0.42 : 1, calm.matches ? 1 : 0.06);
    const idle = calm.matches || still || phone() ? 0 : 1, f = books[chosen], arrived = clamp(p + 1);
    const c = world.camera(p, mouse.sx * 0.10 * idle * arrived, -mouse.sy * 0.07 * idle * arrived);
    c.x += Math.sin(clock * 0.4) * 0.02 * idle; c.y += Math.sin(clock * 0.31) * 0.02 * idle;
    world.draw(p, c);
    const pos = [c.x, c.y, c.z], cp = Math.cos(c.pitch);
    return { pos, target: pos, shift: [0, 0], tan: 0.5, roll: 0, fade: 1, rush, keep: rush > 0.02 ? 0.45 : undefined,
      world: { pos, target: [pos[0] + Math.sin(c.yaw) * cp, pos[1] + Math.sin(c.pitch), pos[2] - Math.cos(c.yaw) * cp], roll: 0, kind: f.world, ink: f.ink, mark: f.mark, loud: loud } };
  }
  function outView() {
    const s = outside(), k = calm.matches ? 1 : clamp(t / ORBIT), v = orbit(s.exit, s.end, 1 - (1 - k) ** 3);
    const yaw = -look.yaw + Math.sin(clock * 0.05) * 0.05, c = Math.cos(yaw), n = Math.sin(yaw);
    const x = v.pos[0] * c - v.pos[2] * n, z = v.pos[0] * n + v.pos[2] * c, flat = Math.hypot(x, z), R = Math.hypot(flat, v.pos[1]);
    const el = clamp(Math.atan2(v.pos[1], flat) + look.pitch, -1.35, 1.35);
    v.pos = [(x / flat) * Math.cos(el) * R, Math.sin(el) * R, (z / flat) * Math.cos(el) * R];
    v.fade = calm.matches ? 1 : clamp(t / 0.7);
    v.disk = glare(R);
    v.inside = false;
    return (orbiting = v);
  }

  let shown = 0;
  function view(s) {
    t += s;
    if (phase === 'wait') return fallView(0, outside().start);
    if (phase === 'fall') {
      if (t < 0 && orbiting) { const v = orbit(orbiting, outside().start, smooth(1 + t / ROUND)); return { ...v, inside: false, fade: 1, disk: glare(Math.hypot(...v.pos)), stars: 1 }; }
      if (t < 0) return fallView(0, outside().start);
      if (t < FALL) { const v = fallView(t / FALL, outside().start); if (orbiting) v.stars = 1; return v; }
      if (!built) t = Math.min(t, FALL + SILENCE * 0.9);         // de kasten zijn nog niet klaar: nog even donker
      if (t < FALL + SILENCE) return { ...fallView(1, outside().start), fade: 0, rush: 0 };
      const d = (t - FALL - SILENCE) / DIVE;
      if (d > 0.8 && !landed) { landed = true; sound.play('setMood', 'shelves', 3); }
      if (d < 1) return inside(diveView(d));
      land();
    }
    if (phase === 'look' && chosen >= 0 && open >= 1) { if (chosen === GAP) goIn(); else if (outs[chosen] > 0.93) openBook(); }
    if (phase === 'book') {
      leaf = smooth(clamp(t / OPEN));
      if (loaded === null && t > OPEN * 0.95 && !calm.matches) t = OPEN * 0.95;        // nog even wachten tot de bladzijden er zijn
      suck = clamp((t - OPEN * 0.8) / SUCK);
      if (loaded === false) { location.href = `/${books[chosen].id}/`; loaded = 0; }
      if (suck >= 1 && loaded) { enterWorld(); return worldView(at, 0.7); }
      return bookView();
    }
    if (phase === 'world') {
      if (at < 0) {                                // met een vaart binnen, en afremmen bij de eerste bladzijde
        const k = clamp(t / INTO);
        at = k >= 1 ? 0 : -world.START * (1 - k) ** 2.6;
        world.shade(clamp((k - 0.12) * 3));
        return worldView(at, 0.75 * (1 - k) ** 3);
      }
      const gapTo = goal - at, before = at;
      at = calm.matches || Math.abs(gapTo) < 0.0008 ? goal : at + Math.sign(gapTo) * Math.min(Math.abs(gapTo), s * Math.min(1.15, 0.05 + Math.abs(gapTo) * 3.2, 0.12 + Math.abs(at - Math.round(at - Math.sign(gapTo) * 0.499)) * 6));
      world.shade(1);
      if (at !== before) dirty = true;
      return worldView(at, clamp((Math.abs(at - before) / Math.max(s, 0.004) - 0.5) * 0.25));
    }
    if (phase === 'unbook') {
      const away = 0.9;
      if (t < away) {                              // achteruit het boek uit
        const k = t / away;
        world.shade(clamp(1 - k * 2.2));
        return worldView(lerp(rushing, -world.START, k ** 2.2), k ** 2 * 0.75);
      }
      suck = 1 - clamp((t - away) / 1.0); leaf = smooth(1 - clamp((t - away - 0.45) / 0.8));
      if (!world.gone) { world.close(); world.gone = true; root.classList.remove('reading'); }
      if (t > away + 1.3) { world.gone = false; suck = leaf = 0; phase = 'look'; putBack(); return lookView(); }
      return bookView();
    }
    if (phase === 'in') {
      const k = clamp(t / FLIGHT);
      if (k >= 1 && (ready || t > FLIGHT + 12)) arrive();
      return flightView(k);
    }
    if (phase === 'brain') return flightView(1);
    if (phase === 'back') {
      const k = 1 - clamp(t / (FLIGHT * 0.7));
      if (k <= 0) { parted = 0; phase = 'look'; chosen = GAP; putBack(); if (weak) dropFrame(); return lookView(); }
      return flightView(k);
    }
    if (phase === 'leave') {
      const k = clamp(t / LEAVE), v = lookView();
      if (k >= 1) { phase = 'out'; t = 0; look.yaw = look.pitch = look.vy = look.vp = 0; sound.play('boom'); if (calm.matches) contact(); return outView(); }
      const up = k * k * k;
      v.pos = [v.pos[0], v.pos[1] + up * 34, v.pos[2]];
      v.target = ahead(v.pos, look.yaw, lerp(look.pitch, 1.25, smooth(k)));
      v.roll = up * 2.2; v.rush = up * 0.8; v.fade = clamp((1 - k) / 0.12); v.keep = 0.4;
      return v;
    }
    if (phase === 'out') {
      if (panel.hidden && t > ORBIT * 0.55 && !calm.matches) contact();
      return outView();
    }
    return lookView();
  }

  // ---------------------------------------------------------------- waar staan de boeken op het scherm
  function place(v) {
    const w = canvas.clientWidth, h = canvas.clientHeight, yaw = Math.atan2(v.target[0] - v.pos[0], v.target[2] - v.pos[2]);
    const pitch = Math.asin(clamp((v.target[1] - v.pos[1]) / Math.hypot(...v.target.map((q, i) => q - v.pos[i])), -1, 1));
    let best = -1, close = 9;
    inSight = Math.abs(wrap(Math.atan2(gap.side, 0) - yaw)) < Math.atan(v.tan * w / h) + 1.0;
    finds.forEach((f, i) => {
      // Alles wat bepaalt of een boek is aangewezen, gaat uit van zijn plek in de kast. Zou het uitgeschoven boek zelf tellen,
      // dan schuift het onder je muis vandaan, valt terug, en begint het opnieuw.
      const rest = i === GAP ? faceOf(f) : bookAt(i, 0, clock).pos, s = space.locate(v, rest), a = angles(v.pos, rest), turn_ = wrap(a.yaw - yaw), tag = tags[i];
      const seenNow = !s.hidden && Math.abs(turn_) < 1.3 && s.x > 0.03 && s.x < 0.97 && s.y > 0.02 && s.y < 0.98;
      tag.classList.toggle('off', !seenNow);
      tag.classList.toggle('seen', seen.has(i));
      tag.classList.toggle('open', chosen === i);
      let x, y, bw, bh;
      if (seenNow) {
        const spot = (p) => { const size = p.unit * h; return { x: p.x * w, y: p.y * h, w: Math.max(48, size * (i === GAP ? 2.5 : chosen === i ? 0.6 : 0.34)), h: Math.max(48, size * (i === GAP ? 2.6 : 0.86)) }; };
        const out = i === GAP ? s : space.locate(v, v.books[i].pos), slot = spot(s), book = out.hidden ? slot : spot(out);
        ({ x, y, w: bw, h: bh } = book);
        // de knop volgt het boek, maar de lege plek in de kast blijft er ook bij horen (.find::after)
        const over = (d, a, b) => Math.min(0, d * (slot[a] - book[a]) - (slot[b] - book[b]) / 2);
        tag.style.setProperty('--hit', `${over(1, 'y', 'h')}px ${over(-1, 'x', 'w')}px ${over(-1, 'y', 'h')}px ${over(1, 'x', 'w')}px`);
        const off = Math.hypot(turn_, a.pitch - pitch) - (aim === i ? 0.03 : 0);      // wat al is aangewezen, blijft dat net iets langer
        if (off < (i === GAP ? 0.38 : 0.2) && off < close) { close = off; best = i; }
      } else {                                      // ernaast: een streepje aan de kant waar je heen moet draaien
        const left = turn_ > 0;
        tag.classList.toggle('on-left', left);
        bw = 44; bh = 60;
        x = left ? 24 + edge[3] : w - 24 - edge[1];
        y = h * clamp(0.5 - (a.pitch - pitch) * 0.45, 0.16, 0.76);
        for (let j = 0; j < i; j++) if (tags[j].classList.contains('off') && tags[j].side === left && Math.abs(tags[j].y - y) < 62) y = tags[j].y + 62;
        tag.side = left; tag.y = y;
      }
      tag.style.width = `${bw}px`; tag.style.height = `${bh}px`;
      tag.style.transform = `translate(${x - bw / 2}px,${y - bh / 2}px)`;
    });
    // de streepjes mogen niet onder de knoppen zakken
    for (const left of [true, false]) {
      let most = h - edge[2] - (phone() && !low.matches ? 140 : 92);
      for (const tag of tags.filter((b) => b.classList.contains('off') && b.side === left).sort((a, b) => b.y - a.y)) {
        if (tag.y > most) { tag.y = most; tag.style.transform = `translate(${(left ? 24 + edge[3] : w - 24 - edge[1]) - 22}px,${most - 30}px)`; }
        most = tag.y - 62;
      }
    }
    const focused = tags.findIndex((b) => b.matches(':focus-visible'));
    const over = hovered >= 0 && !tags[hovered].classList.contains('off') ? hovered : -1;
    const now = chosen >= 0 ? -1 : drag && moved > 7 ? best : over >= 0 ? over : focused >= 0 && !look.vy ? focused : best;
    if (now !== aim) {
      aim = now; dirty = true;
      tags.forEach((b, i) => b.classList.toggle('aim', i === aim));
      if (aim >= 0) sound.play('touch', aim);
    }
  }

  // ---------------------------------------------------------------- tempo en scherpte
  let last = 0, running = false, ema = 16, frames = 0, stuck = 0, resting = false;
  const levels = [1, 0.85, 0.7, 0.58, 0.48, 0.38, 0.3];
  const tried = new Set();
  let level = weak ? 4 : phone() ? 2 : 1;
  // Te traag? Dan minder beeldpunten. Loopt het soepel, dan één keer proberen of het scherper kan.
  function tune(ms) {
    if (ms > 250 && ++stuck < 4) return;           // een losse hapering telt niet, vier achter elkaar wel
    if (ms <= 250) stuck = 0;
    if (phase === 'wait' || resting) ms /= 2;      // daar tekenen we de helft van de beelden
    ema += (ms - ema) * 0.06;
    if (++frames < (ema > 60 ? 12 : 45)) return;   // veel te traag: niet zo lang wachten
    if (ema > 24 && level < levels.length - 1) level = Math.min(level + (ema > 60 ? 2 : 1), levels.length - 1);
    else if (phase !== 'wait' && ema < 17.6 && frames > 120 && level > 0 && !tried.has(level - 1)) tried.add(--level);
    else return;
    frames = 0; ema = 16;
    space.setScale(levels[level]);
  }
  // Schuift een waarde naar zijn doel; waar zolang hij nog onderweg is.
  const ease = (now, to, s, rate) => (calm.matches || Math.abs(to - now) < 0.002 ? to : now + (to - now) * (1 - Math.exp(-s * rate)));

  function frame(now) {
    if (phase === 'off' || phase === 'vr') { running = false; return; }
    requestAnimationFrame(frame);
    // Op een telefoon ook als je stilhangt: dat scheelt de helft van de accu.
    resting = finger.matches && !drag && !look.to && !look.vy && !look.vp && !(tilt.on && phase === 'look') && ((phase === 'look' && touched && chosen < 0 && open === 0) || (phase === 'world' && at === goal && at >= 0) || (phase === 'out' && t > ORBIT));
    if ((phase === 'wait' || resting) && now - last < 30) return;           // de schijf draait traag: 30 beelden per seconde is genoeg
    const ms = last ? now - last : 16, s = Math.min(ms, 60) / 1000;
    last = now;
    if (phase === 'brain' && t > 1.2) { t = 2; return; }      // het brein tekent nu zelf
    if (free()) turn(s);
    const before = look.yaw;

    finds.forEach((_, i) => {
      const to = i === chosen || (i === GAP && ['in', 'brain', 'back'].includes(phase)) ? 1 : i === aim && chosen < 0 && phase === 'look' ? (i === GAP ? 0.6 : 0.30) : 0;
      const v = ease(outs[i], to, s, to === 1 ? 2.6 : 5);
      if (v !== outs[i]) { outs[i] = v; dirty = true; }
    });
    if (chosen >= 0) shown = chosen;
    if (drawn >= 3 && liveMix < 1) { liveMix = Math.min(1, liveMix + s / 1.2); dirty = true; }
    const near = chosen >= 0 ? 1 : 0;
    if (open !== near) { open = calm.matches ? near : clamp(open + Math.sign(near - open) * s / 1.25); dirty = true; }
    const sx = ease(mouse.sx, mouse.x, s, 3), sy = ease(mouse.sy, mouse.y, s, 3);
    if (!still && !calm.matches && (sx !== mouse.sx || sy !== mouse.sy)) { mouse.sx = sx; mouse.sy = sy; dirty = true; }

    const warm = ease(hot, phase === 'wait' && entry.matches(':hover,:focus-visible,[aria-busy]') ? 1 : 0, s, 5);
    if (warm !== hot) { hot = warm; dirty = true; }
    const busy = phase !== 'look' && !(phase === 'wait' && still) && !(phase === 'out' && t > ORBIT) && !(phase === 'world' && at === goal);
    if (dirty || busy) settle = 24;                            // een stilstaand beeld nog even laten uitmiddelen
    if (still && settle-- <= 0) return;
    if (!still || busy) clock += s;
    if (!still) tune(ms);
    const moving = dirty || busy;
    dirty = false;

    const v = view(s);
    v.keep ??= moving ? 0.6 : 0.88;
    v.steps = phone() ? 120 : 170;
    if (calm.matches) v.rush = 0;
    if (hot && !v.inside) v.disk *= 1 + 0.45 * hot;            // de 3D-knop aanwijzen: de schijf gloeit op
    space.render(v, clock);
    if (phase === 'look') {
      place(v);
      sound.play('motion', calm.matches ? 0 : Math.min(0.5, (Math.abs(look.vy) + Math.abs(before - look.yaw)) * 0.14 + (open > 0 && open < 1 ? Math.sin(Math.PI * open) * 0.25 : 0)));
    } else if (phase === 'leave') sound.play('motion', t / LEAVE);
    else if (phase === 'world') sound.play('motion', at < 0 ? clamp(1 - t / INTO) : 0);
    else if (phase === 'out') sound.play('motion', clamp(1 - t / ORBIT) * 0.5);
    else sound.play('motion', 0);
  }

  function setStill(v) { still = v; pause.textContent = v ? 'Play' : 'Pause'; dirty = true; }
  pause.addEventListener('click', () => setStill(!still));
  calm.addEventListener('change', () => setStill(calm.matches));
  // Een telefoon kan de tekening weggooien als je even in een andere app zit. Laad dan opnieuw, op dezelfde plek.
  // Gebeurt het kort achter elkaar, dan kan dit apparaat het niet aan en wordt het 2D.
  canvas.addEventListener('webglcontextlost', () => {
    if (phase === 'off') return;
    let before = 0;
    try { before = +sessionStorage.getItem('lost'); sessionStorage.setItem('lost', Date.now()); } catch { before = Date.now(); }
    if (Date.now() - before < 60000) { stop(); no3d(); return; }
    if (phase !== 'wait') history.replaceState(null, '', `#${chosen >= 0 ? finds[chosen].id : phase === 'out' ? 'contact' : 'shelves'}`);
    const again = () => { if (!document.hidden) location.reload(); };
    addEventListener('visibilitychange', again); again();
  });

  function stop() { sound.play('stopFall'); swing(false); clear(); phase = 'off'; dropFrame(); root.classList.remove('live'); }

  let width = 0, edge = [0, 0, 0, 0];             // edge: de veilige randen bij een inkeping in het scherm (boven, rechts, onder, links)
  function measure() {
    const pad = getComputedStyle($('finds'));
    edge = ['Top', 'Right', 'Bottom', 'Left'].map((k) => parseFloat(pad[`padding${k}`]) || 0);
    // Op een telefoon verandert alleen de hoogte als de adresbalk verdwijnt; het beeld is daar al op gemaakt.
    if (innerWidth !== width || canvas.clientHeight !== measure.h) { width = innerWidth; measure.h = canvas.clientHeight; space.setScale(levels[level]); }
    dirty = true;
  }
  addEventListener('resize', () => { if (phase !== 'off' && phase !== 'vr') { measure(); if (world.ready) world.measure(); } });
  setStill(calm.matches);

  // ---------------------------------------------------------------- VR
  // Zolang de bril op is, tekent xr.js. Daarna gaan we hier op dezelfde plek verder.
  function toHeadset() {
    const from = { hole: phase === 'wait', id: chosen >= 0 ? finds[chosen].id : phase === 'out' ? 'contact' : '', page: phase === 'world' ? goal : -1 };
    sound.play('stopFall'); sound.play('motion', 0);
    clear();
    phase = 'vr';
    root.classList.add('busy');
    history.replaceState(null, '', location.pathname);
    return from;
  }
  function fromHeadset({ id = '', page = -1, yaw = 0, pitch = 0 }) {
    if (id === 'contact') { land(); return goOut(); }
    land(id);
    if (page >= 0 && chosen >= 0 && chosen !== GAP) { outs[chosen] = open = 1; shown = chosen; resume = page; openBook(); t = OPEN + SUCK; }
    else if (!id) { look.yaw = yaw; look.pitch = clamp(pitch, -1.05, 1.05); touched = true; }
  }

  return {
    ready: space.ready, space, toHeadset, fromHeadset,
    wait,
    fall,
    enter: (id) => (id === 'contact' ? (land(), goOut()) : land(id)),
    stop,
  };
}
