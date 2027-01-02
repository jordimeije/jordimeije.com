// In een boek: de projectpagina wordt uit elkaar gehaald en als bladzijden in een 3D-ruimte gehangen.
// De teksten en beelden komen uit <project>/index.html, dus 2D en 3D blijven gelijk.

const STEP = 7, READ = 4;                          // afstand tussen twee bladzijden, en van je oog tot de bladzijde
const START = 1.6;                                 // zo ver voor de eerste bladzijde kom je binnen
const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Waar je hangt als je bladzijde i leest: de gang slingert een beetje.
// NARROW: telefoon rechtop, alles onder elkaar. LOW: telefoon op zijn kant. Dezelfde maten staan in home.css.
export const NARROW = '(max-width: 760px) and (min-height: 561px), (max-width: 760px) and (orientation: portrait)';
export const LOW = '(max-height: 560px) and (max-width: 1000px) and (orientation: landscape)';
const small = matchMedia(NARROW), low = matchMedia(LOW);
const seat = (i) => ({ x: Math.sin(i * 1.9) * (small.matches ? 0.4 : 0.8), y: Math.cos(i * 1.3) * 0.35 - 0.35, z: -(i + START) * STEP, yaw: i <= -START ? 0 : Math.sin(i * 1.7 + 0.6) * 0.16 });

const pages = new Map();
export const fetchPage = (id) => {
  if (!pages.has(id)) pages.set(id, fetch(`/${id}/`).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((t) => new DOMParser().parseFromString(t, 'text/html'))
    .catch((e) => { pages.delete(id); throw e; }));
  return pages.get(id);
};

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };

export function createWorld({ stage, sound }) {
  const box = el('div', 'world'), scene = el('div', 'scene');
  box.hidden = true;
  box.append(scene);
  stage.append(box);
  let stations = [], P = 800, asked = 0;

  // Elke sectie van de pagina wordt een bladzijde met losse stukken: kaarten met tekst en schermen met beeld.
  function build(doc) {
    const root = document.importNode(doc.querySelector('main'), true), list = [];
    const screens = (from) => [...from.querySelectorAll('img')].map((img) => { img.loading = 'eager'; return el('div', `screen${img.width > img.height ? ' broad' : ''}`, img); });
    const card = (...kids) => el('div', 'card', ...kids);
    for (const s of root.children) {
      const is = (c) => s.classList.contains(c);
      if (is('hero')) {
        const say = s.querySelector('.say'); say.className = 'title';
        const go = say.querySelector('.go');
        list.push(['hero', say, ...screens(s)]);
        go?.querySelectorAll('a').forEach((a) => a.classList.add('btn'));
      } else if (is('row')) list.push([is('flip') ? 'flip' : is('big') ? 'big' : 'row', ...(is('flip') ? [card(...s.querySelector('.txt').childNodes), ...screens(s)] : [...screens(s), card(...s.querySelector('.txt').childNodes)])]);
      else if (is('film')) { const c = card(...s.querySelector('.in').childNodes); c.classList.add('cinema'); list.push(['film', c]); }
      else if (is('try')) { const c = card(...s.querySelector('.in').childNodes); c.classList.add('game'); list.push(['try', c]); }
      else if (is('know')) list.push(['know', ...[...s.querySelectorAll('.in > div')].map((d) => card(...d.childNodes))]);
    }
    scene.replaceChildren(...list.map(([kind, ...kids]) => {
      const st = el('section', `station ${kind}`, ...kids);
      st.tabIndex = -1;
      kids.forEach((k, n) => k.style.setProperty('--n', n));
      st.setAttribute('aria-label', st.querySelector('h1,h2,h3').textContent);
      return st;
    }));
    scene.querySelectorAll('a[href^="http"]').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
    scene.querySelectorAll('video').forEach((v) => {
      v.preload = 'metadata';
      v.addEventListener('play', () => sound.duck(true));
      for (const e of ['pause', 'ended', 'emptied']) v.addEventListener(e, () => sound.duck(false));
    });
    stations = [...scene.children];
  }

  // Geeft false als het boek intussen alweer dicht is.
  async function open(id) {
    const mine = ++asked, doc = await fetchPage(id);
    if (mine !== asked) return false;
    const look = doc.body.style;
    for (const k of ['--field', '--on', '--mark', '--tint']) box.style.setProperty(k, look.getPropertyValue(k));
    build(doc);
    box.hidden = false;
    measure();
    if (id === 'pi-trainer') {
      const { playPi } = await import('./pi.js');
      if (mine !== asked) return false;
      playPi(scene, (n, good) => sound.play(good ? 'digit' : 'wrong', n));
    }
    if (id === 'happy-doomsday') {
      const { playDays } = await import('./days.js');
      if (mine !== asked) return false;
      playDays(scene, (day, good) => sound.play(good ? 'digit' : 'wrong', day));
    }
    return true;
  }
  // Past een bladzijde niet op het scherm, dan hangt hij iets verder weg; een lange kaart kan zelf schuiven.
  // Op een telefoon hangt hij precies in het vrije stuk boven de knoppen, of boven het toetsenbord (see).
  let see = null;
  function measure(visible = see) {
    see = visible;
    P = box.clientHeight || innerHeight;
    box.style.perspective = `${P}px`;
    const U = P / READ, phone = small.matches || low.matches, edge = getComputedStyle(box);
    const top = see ? see.top + 8 : parseFloat(edge.paddingTop), under = see ? see.top + see.height - 8 : P - parseFloat(edge.paddingBottom);
    const room = phone ? Math.max(120, under - top) : box.clientHeight - 170;
    if (phone) box.style.setProperty('--room', `${room}px`);
    stations.forEach((s, i) => {
      const hidden = s.hidden;
      s.hidden = false;                            // een verborgen bladzijde heeft geen hoogte
      const at = seat(i), far = clamp(s.offsetHeight / room, 1, phone ? 1.16 : 1.35), lift = phone ? ((P - top - under) / 2 / U) * far : 0.1;
      s.querySelectorAll('.card').forEach(more);
      s.hidden = hidden;
      const x = at.x + Math.sin(at.yaw) * READ * far, z = at.z - Math.cos(at.yaw) * READ * far;
      s.style.transform = `translate(-50%,-50%) translate3d(${x * U}px,${-(at.y + lift) * U}px,${z * U}px) rotateY(${-at.yaw}rad)`;
    });
  }

  // Is er onderaan de kaart nog meer te lezen? Dan loopt hij daar zacht weg.
  function more(c) { c.classList.toggle('more', c.scrollHeight - c.clientHeight - c.scrollTop > 6); }
  box.addEventListener('scroll', (e) => { if (e.target.classList?.contains('card')) more(e.target); }, { capture: true, passive: true });

  // p = bij welke bladzijde je bent; -START is nog net op de drempel.
  function camera(p, mx = 0, my = 0) {
    const i = Math.floor(p), k = smooth(p - i), a = seat(i < 0 ? -START : i), b = seat(i + 1);
    if (p < 0) {                                   // binnenkomst: van de drempel naar de eerste bladzijde
      const t = (p + START) / START, s = seat(0);
      return { x: s.x * smooth(clamp(t)), y: s.y * smooth(clamp(t)), z: -(p + START) * STEP, yaw: s.yaw * smooth(clamp(t)) + mx, pitch: my };
    }
    return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), yaw: lerp(a.yaw, b.yaw, k) + mx, pitch: my };
  }
  function draw(p, c) {
    const U = P / READ, now = Math.round(clamp(p, 0, stations.length - 1));
    scene.style.transform = `translateZ(${P}px) rotateX(${c.pitch}rad) rotateY(${c.yaw}rad) translate3d(${-c.x * U}px,${c.y * U}px,${-c.z * U}px)`;
    stations.forEach((s, i) => {
      const q = p - i, shown = q > -1.05 && q < 0.92;
      if (s.hidden === shown) s.hidden = !shown;
      if (s.inert !== (i !== now || p < -0.4)) s.inert = !s.inert;
      if (!shown) return;
      s.style.setProperty('--q', q > 0 ? smooth(clamp(q * 1.25)).toFixed(4) : 0);           // weg: de bladzijde slaat om
      s.style.setProperty('--in', q < 0 ? (-q).toFixed(4) : 0);                             // komt aan: de stukken schuiven samen
      s.style.setProperty('--o', (q < 0 ? clamp(1.3 + q * 1.5) : 1 - clamp((q - 0.38) / 0.4)).toFixed(3));
    });
  }
  return {
    open, measure, camera, draw, START,
    get count() { return stations.length; },
    get ready() { return stations.length > 0; },
    leave(i) { stations[i]?.querySelectorAll('video').forEach((v) => v.pause()); },
    focus(i) { stations[i]?.focus({ preventScroll: true }); },
    close() { asked++; scene.querySelectorAll('video').forEach((v) => v.pause()); sound.duck(false); scene.replaceChildren(); stations = []; box.hidden = true; },
    shade(v) { box.style.opacity = v; },
  };
}
